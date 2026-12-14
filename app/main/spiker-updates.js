import { spawn } from "node:child_process";
import { createHash, verify } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, readFile, rename, rm, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { app, BrowserWindow, dialog, ipcMain, shell } from "electron";

const releases = "https://github.com/natsongamesoficial551/SpikerCode/releases";
const publicKey = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAxTUTMZPcHV/62mEHO65nwZxF/QU4u41ktppNNqLEmaQ=
-----END PUBLIC KEY-----`;
const versionPattern = /^(?:0|[1-9]\d{0,7})\.(?:0|[1-9]\d{0,7})\.(?:0|[1-9]\d{0,7})$/;
const maxInstallerSize = 1536 * 1024 * 1024;
const prefix = "larpcode:";

export function newerVersion(candidate, current) {
  if (!versionPattern.test(candidate) || !versionPattern.test(current)) return false;
  const currentParts = current.split(".").map(Number);
  for (const [index, part] of candidate.split(".").map(Number).entries()) {
    if (part !== currentParts[index]) return part > currentParts[index];
  }
  return false;
}

export function installerName(version) {
  return `SpikerCode-${version}-Setup.exe`;
}

export function verifiedManifest(manifest, key = publicKey) {
  const { version, sha256, size, signature } = manifest ?? {};
  if (typeof version !== "string" || !versionPattern.test(version) ||
      typeof sha256 !== "string" || !/^[0-9a-f]{64}$/.test(sha256) ||
      !Number.isSafeInteger(size) || size < 1 || size > maxInstallerSize ||
      typeof signature !== "string" || !/^[A-Za-z0-9+/]{86}==$/.test(signature)) return;
  const message = Buffer.from(JSON.stringify([version, sha256, size]));
  if (verify(null, message, key, Buffer.from(signature, "base64"))) return { version, sha256, size };
}

async function githubAsset(url, signal) {
  for (let redirects = 0; redirects < 5; redirects++) {
    const { protocol, hostname, port, username, password } = new URL(url);
    if (protocol !== "https:" || port || username || password ||
        !["github.com", "release-assets.githubusercontent.com", "objects.githubusercontent.com"].includes(hostname)) {
      throw new Error("Origem da atualização inválida.");
    }
    const response = await fetch(url, { redirect: "manual", cache: "no-store", signal });
    if (response.status >= 300 && response.status < 400 && response.headers.has("location")) {
      url = new URL(response.headers.get("location"), url).href;
      await response.body?.cancel();
      continue;
    }
    return response;
  }
  throw new Error("O download excedeu o limite de redirecionamentos.");
}

async function latestManifest() {
  const response = await githubAsset(`${releases}/latest/download/update.json`, AbortSignal.timeout(15_000));
  if (response.status === 404) return;
  if (!response.ok || !response.body) throw new Error(`GitHub respondeu com HTTP ${response.status}.`);
  const chunks = [];
  let size = 0;
  for await (const chunk of Readable.fromWeb(response.body)) {
    size += chunk.length;
    if (size > 8192) throw new Error("Arquivo de versão acima do limite.");
    chunks.push(chunk);
  }
  const manifest = verifiedManifest(JSON.parse(Buffer.concat(chunks).toString("utf8")));
  if (!manifest) throw new Error("Assinatura da atualização inválida.");
  return manifest;
}

async function matchesInstaller(path, manifest) {
  const file = await stat(path).catch(() => null);
  if (!file?.isFile() || file.size !== manifest.size) return false;
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest("hex") === manifest.sha256;
}

async function downloadInstaller(path, manifest) {
  const temp = `${path}.part`;
  await rm(temp, { force: true });
  try {
    const signal = AbortSignal.timeout(30 * 60_000);
    const response = await githubAsset(`${releases}/download/v${manifest.version}/${installerName(manifest.version)}`, signal);
    if (!response.ok || !response.body) throw new Error(`Download retornou HTTP ${response.status}.`);
    const hash = createHash("sha256");
    let size = 0;
    const verifyChunks = new Transform({
      transform(chunk, _encoding, callback) {
        size += chunk.length;
        if (size > manifest.size) return callback(new Error("O tamanho do instalador é inválido."));
        hash.update(chunk);
        callback(null, chunk);
      },
    });
    await pipeline(Readable.fromWeb(response.body), verifyChunks, createWriteStream(temp, { flags: "wx" }), { signal });
    if (size !== manifest.size || hash.digest("hex") !== manifest.sha256) {
      throw new Error("O instalador não corresponde à versão assinada.");
    }
    await rename(temp, path);
  } finally {
    await rm(temp, { force: true });
  }
}

export function registerSpikerUpdates() {
  if (process.windowsStore) {
    ipcMain.handle(prefix + "app-version", () => app.getVersion());
    ipcMain.handle(prefix + "update-status", () => ({ ready: false }));
    ipcMain.handle(prefix + "update-confirm", () => ({ ok: false }));
    ipcMain.handle(prefix + "update-install", () => ({ ok: false }));
    ipcMain.handle(prefix + "update-check-install", async () => {
      try {
        await shell.openExternal("ms-windows-store://downloadsandupdates");
        return { ok: true };
      } catch {
        return { ok: false, message: "Abra a Microsoft Store para buscar atualizações." };
      }
    });
    return;
  }

  const installDir = globalThis.spikerPaths.install;
  const cache = join(globalThis.spikerPaths.profile, "updates");
  const installer = join(cache, "SpikerCode-Update.exe");
  let ready;
  let confirmedVersion;
  let checkPromise;
  let installing = false;
  const scope = process.platform === "win32" && !process.env.OPENCODE_DESKTOP_TEST_ROOT &&
    !process.env.ELECTRON_RENDERER_URL
    ? readFile(join(installDir, "spikercode-install-scope.txt"), "utf8").then(text => text.trim()).catch(() => "")
    : Promise.resolve("");

  const status = () => ready ? { ready: true, version: ready.version } : { ready: false };
  ipcMain.handle(prefix + "app-version", () => app.getVersion());
  ipcMain.handle(prefix + "update-status", status);
  ipcMain.handle(prefix + "update-confirm", async (event, requested) => {
    if (!ready || requested?.version !== ready.version || installing) return { ok: false };
    const parent = BrowserWindow.fromWebContents(event.sender);
    if (!parent) return { ok: false };
    const version = ready.version;
    const { response } = await dialog.showMessageBox(parent, {
      type: "question",
      title: "Atualização do SpikerCode",
      message: `Reiniciar para atualizar para a versão ${version}?`,
      detail: "Salve seu trabalho antes de continuar. O SpikerCode será reaberto após a instalação.",
      buttons: ["Reiniciar para atualizar", "Mais tarde"],
      defaultId: 1,
      cancelId: 1,
      noLink: true,
    });
    if (response !== 0 || ready?.version !== version) return { ok: false };
    confirmedVersion = version;
    return { ok: true };
  });
  async function installReady() {
    if (installing || !ready || confirmedVersion !== ready.version) return { ok: false };
    installing = true;
    confirmedVersion = undefined;
    try {
      if (!await matchesInstaller(installer, ready)) throw new Error("O instalador baixado foi alterado.");
      const mode = await scope;
      if (mode !== "allusers" && mode !== "currentuser") throw new Error("Instalação do SpikerCode inválida.");
      const child = spawn(installer, [
        "/SILENT", "/SUPPRESSMSGBOXES", "/NORESTART", "/NOCLOSEAPPLICATIONS",
        "/SPUPDATE=1", `/UPDATEPID=${process.pid}`, `/${mode.toUpperCase()}`, `/DIR=${installDir}`,
      ], { detached: true, stdio: "ignore", windowsHide: true });
      await new Promise((resolve, reject) => {
        child.once("spawn", resolve);
        child.once("error", reject);
      });
      child.unref();
      const quit = setTimeout(() => app.quit(), 300);
      quit.unref();
      return { ok: true };
    } catch (error) {
      installing = false;
      return { ok: false, message: error.message };
    }
  }
  ipcMain.handle(prefix + "update-install", installReady);
  ipcMain.handle(prefix + "update-check-install", async () => {
    try {
      await check();
      if (!ready) return { ok: true, upToDate: true };
      confirmedVersion = ready.version;
      return await installReady();
    } catch (error) {
      return { ok: false, message: error.message };
    }
  });

  async function checkOnce() {
    if (installing) return;
    try {
      const mode = await scope;
      if (mode !== "allusers" && mode !== "currentuser") throw new Error("Instalação do SpikerCode inválida.");
      const manifest = await latestManifest();
      if (!manifest) throw new Error("Nenhuma atualização publicada no GitHub.");
      if (!newerVersion(manifest.version, app.getVersion())) {
        ready = undefined;
        return;
      }
      if (ready?.version === manifest.version) return;
      ready = undefined;
      await mkdir(cache, { recursive: true });
      if (!await matchesInstaller(installer, manifest)) {
        await rm(installer, { force: true });
        await downloadInstaller(installer, manifest);
      }
      ready = manifest;
      for (const window of BrowserWindow.getAllWindows()) {
        if (!window.isDestroyed()) window.webContents.send(prefix + "update-ready", { version: ready.version });
      }
    } catch (error) {
      console.warn("[SpikerCode updates]", error.message);
      throw error;
    }
  }

  function check() {
    if (!checkPromise) checkPromise = checkOnce().finally(() => { checkPromise = undefined; });
    return checkPromise;
  }

  const backgroundCheck = () => { void check().catch(() => {}); };
  const startup = setTimeout(backgroundCheck, 15_000);
  const periodic = setInterval(backgroundCheck, 6 * 60 * 60_000);
  app.once("will-quit", () => {
    clearTimeout(startup);
    clearInterval(periodic);
  });
}

