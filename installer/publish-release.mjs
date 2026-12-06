import { spawnSync } from "node:child_process";
import { createHash, createPrivateKey, createPublicKey, sign } from "node:crypto";
import { createReadStream, readFileSync } from "node:fs";
import { stat, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const repo = "natsongamesoficial551/SpikerCode";
const api = `https://api.github.com/repos/${repo}`;
const directory = dirname(fileURLToPath(import.meta.url));
const desktop = join(directory, "..", "desktop-pkg");
const { version } = JSON.parse(readFileSync(join(desktop, "package.json"), "utf8"));
if (!/^(?:0|[1-9]\d{0,7})\.(?:0|[1-9]\d{0,7})\.(?:0|[1-9]\d{0,7})$/.test(version)) throw Error("Versão inválida.");

function option(name) {
  const index = process.argv.indexOf(name);
  if (index === -1) return undefined;
  const value = process.argv[index + 1];
  if (!value || value.startsWith("--")) throw Error(`Informe um valor para ${name}.`);
  return value;
}
const allowUnsignedInstaller = process.argv.includes("--allow-unsigned-installer");
const installer = resolve(option("--installer") ?? join(directory, "dist", `SpikerCode-${version}-Setup.exe`));
if (basename(installer) !== `SpikerCode-${version}-Setup.exe`) throw Error("Nome do instalador incompatível com a versão.");
const manifestFile = join(dirname(installer), "update.json");
const checksumFile = join(dirname(installer), `${basename(installer)}.sha256`);
const git = spawnSync("git", ["credential", "fill"], {
  input: "protocol=https\nhost=github.com\nusername=natsongamesoficial551\n\n",
  env: { ...process.env, GCM_INTERACTIVE: "Never", GIT_TERMINAL_PROMPT: "0" },
  encoding: "utf8",
});
const token = /^password=(.+)$/m.exec(git.stdout ?? "")?.[1].trim();
if (!token) throw Error("Não há uma credencial do GitHub disponível no Gerenciador de Credenciais do Git.");

const shell = spawnSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command",
  '$ErrorActionPreference="Stop"; Add-Type -AssemblyName System.Security; ' +
  (allowUnsignedInstaller ? '' :
    '$sig=Get-AuthenticodeSignature -LiteralPath $env:SPIKER_RELEASE_INSTALLER; ' +
    'if($sig.Status -ne "Valid" -or !$sig.TimeStamperCertificate){throw "O instalador precisa de assinatura Authenticode válida com carimbo de tempo."}; ') +
  '$key=[IO.File]::ReadAllBytes((Join-Path $env:LOCALAPPDATA "SpikerCode-release-signing/key.dpapi")); ' +
  '$private=[Security.Cryptography.ProtectedData]::Unprotect($key,$null,"CurrentUser"); ' +
  '[Convert]::ToBase64String($private); ' +
  '(Get-Item -LiteralPath $env:SPIKER_RELEASE_INSTALLER).VersionInfo.ProductVersion.Trim()',
], { encoding: "utf8", env: { ...process.env, SPIKER_RELEASE_INSTALLER: installer } });
if (shell.status !== 0) throw Error("Confira a chave do atualizador, a versão do instalador e a assinatura Authenticode quando exigida.");
const [encodedPrivateKey, installerVersion] = shell.stdout.trim().split(/\r?\n/);
if (installerVersion !== version) throw Error("A versão do instalador difere da versão no aplicativo.");
const privateKey = createPrivateKey({ key: Buffer.from(encodedPrivateKey, "base64"), format: "der", type: "pkcs8" });
const expectedKey = createPublicKey(privateKey).export({ format: "pem", type: "spki" }).trim();
if (!readFileSync(join(desktop, "out", "main", "spiker-updates.js"), "utf8").includes(expectedKey)) {
  throw Error("A chave usada para publicar difere da chave pública do atualizador.");
}

const { size } = await stat(installer);
const sha256 = await digest(installer);
const signature = sign(null, Buffer.from(JSON.stringify([version, sha256, size])), privateKey).toString("base64");
await writeFile(manifestFile, JSON.stringify({ version, sha256, size, signature }, null, 2) + "\n");
await writeFile(checksumFile, `${sha256}  ${basename(installer)}\n`);

const tag = `v${version}`;
const headers = { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" };
const notesFile = option("--notes-file");
const notes = notesFile ? readFileSync(notesFile, "utf8") : process.argv[2];
if (!notes?.trim()) throw Error("Informe as notas da versão como argumento.");

async function digest(path) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest("hex");
}

async function github(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { ...headers, ...options.headers },
    redirect: "error",
    signal: AbortSignal.timeout(options.body instanceof Uint8Array || options.duplex ? 30 * 60_000 : 60_000),
  });
  const body = await response.json();
  if (!response.ok) throw Error(`GitHub respondeu com HTTP ${response.status}: ${body.message ?? "erro na publicação"}`);
  return body;
}

function json(method, body) {
  return { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) };
}

let release = (await github(`${api}/releases?per_page=100`)).find(candidate => candidate.tag_name === tag);
if (release && !release.draft) throw Error(`${tag} já está publicada.`);
if (!release) {
  release = await github(`${api}/releases`, json("POST", {
    tag_name: tag, name: `SpikerCode ${version}`, body: notes, draft: true, prerelease: false,
    ...(option("--target-commit") ? { target_commitish: option("--target-commit") } : {}),
  }));
}
console.log(`Rascunho ${tag} pronto. Enviando arquivos.`);

for (const [path, type] of [[installer, "application/octet-stream"], [manifestFile, "application/json"], [checksumFile, "text/plain"]]) {
  const name = basename(path);
  const length = (await stat(path)).size;
  const hash = path === installer ? sha256 : await digest(path);
  const present = release.assets.find(asset => asset.name === name);
  if (present?.state === "uploaded" && present.size === length && present.digest === `sha256:${hash}`) continue;
  if (present) throw Error(`${name} já existe no rascunho com outro conteúdo.`);
  const upload = new URL(release.upload_url.split("{")[0]);
  if (upload.origin !== "https://uploads.github.com" || !upload.pathname.startsWith(`/repos/${repo}/releases/`)) {
    throw Error("URL de envio inesperada.");
  }
  upload.searchParams.set("name", name);
  const uploadBody = createReadStream(path);
  const progress = setInterval(() => {
    console.log(`${name}: ${Math.floor(100 * uploadBody.bytesRead / length)}% lido para envio.`);
  }, 30_000);
  progress.unref();
  let asset;
  try {
    asset = await github(upload, {
      method: "POST", headers: { "Content-Type": type, "Content-Length": String(length) },
      duplex: "half", body: uploadBody,
    });
  } finally {
    clearInterval(progress);
    uploadBody.destroy();
  }
  if (asset.state !== "uploaded" || asset.size !== length || asset.digest !== `sha256:${hash}`) {
    throw Error(`O GitHub não confirmou a integridade de ${name}.`);
  }
  console.log(`${name} verificado no GitHub.`);
}

const published = await github(`${api}/releases/${release.id}`, json("PATCH", { draft: false, make_latest: "true" }));
if (published.draft || published.prerelease) throw Error("O GitHub não marcou a versão como pública.");
console.log(published.html_url);
