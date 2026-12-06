import { constants, copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

export function mergeGateway(current, gateway) {
  const provider = gateway.providers.spikergateway;
  const existingKey = current.providers?.spikergateway?.settings?.apiKey;
  const publicDesktop = provider.settings.baseURL === 'https://spikergateway.borgesnatan09.workers.dev/desktop/v1';
  return {
    ...current,
    model: gateway.model,
    providers: { ...current.providers, spikergateway: {
      ...provider,
      settings: { ...provider.settings, apiKey: publicDesktop ? provider.settings.apiKey : existingKey || provider.settings.apiKey },
    } },
  };
}

export function configureGateway(appRoot, profileConfig) {
  const resources = join(appRoot, 'desktop-pkg', 'resources');
  const gateway = JSON.parse(readFileSync(join(resources, 'spiker-gateway.json'), 'utf8'));
  if (gateway.model !== 'spikergateway/auto' || !gateway.providers?.spikergateway?.models?.auto) {
    throw new Error('Invalid SpikerGateway defaults');
  }
  const files = [join(resources, 'spiker-model-catalog.json'), join(resources, 'opencode.jsonc')];
  const hook = join(appRoot, 'desktop-pkg', 'out', 'main', 'spiker-local-instructions.js');
  let hooked;
  if (existsSync(hook)) {
    hooked = readFileSync(hook, 'utf8');
    if (!hooked.includes('loadGatewayCredential(configHome);')) {
      const signature = 'export function installLocalInstructions(configHome, resourcesDir) {';
      if (!hooked.includes(signature)) throw new Error('Unsupported desktop startup hook. Files preserved.');
      hooked = 'import { loadGatewayCredential } from "./spiker-gateway-auth.js";\n' +
        hooked.replace(signature, signature + '\n    loadGatewayCredential(configHome);');
    }
  }
  if (profileConfig) files.push(resolve(profileConfig));
  // Parse every destination before writing, so an unsupported JSONC file is left intact.
  const updates = files.map(file => {
    const original = existsSync(file) ? readFileSync(file, 'utf8') : undefined;
    let current;
    try { current = original ? JSON.parse(original.replace(/^\uFEFF/, '')) : {}; }
    catch { throw new Error(`Cannot merge ${file}: expected JSON without comments. File preserved.`); }
    return { file, original, content: JSON.stringify(mergeGateway(current, gateway), null, 2) + '\n' };
  });
  for (const {file, original, content} of updates) {
    if (original === content) continue;
    mkdirSync(dirname(file), {recursive:true});
    if (original !== undefined) {
      try { copyFileSync(file, file + '.before-spikergateway.bak', constants.COPYFILE_EXCL); }
      catch (error) { if (error.code !== 'EEXIST') throw error; }
    }
    const temporary = file + '.' + randomUUID() + '.tmp';
    try { writeFileSync(temporary, content, 'utf8'); renameSync(temporary, file); }
    finally { rmSync(temporary, {force:true}); }
    console.log(`Configured SpikerGateway: ${file}`);
  }
  if (hooked) {
    copyFileSync(new URL('./spiker-gateway-auth.mjs', import.meta.url), join(dirname(hook), 'spiker-gateway-auth.js'));
    if (readFileSync(hook, 'utf8') !== hooked) {
      try { copyFileSync(hook, hook + '.before-spikergateway.bak', constants.COPYFILE_EXCL); }
      catch (error) { if (error.code !== 'EEXIST') throw error; }
      writeFileSync(hook, hooked, 'utf8');
    }
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  function option(name) {
    const i = args.indexOf(name);
    if (i === -1) return undefined;
    if (!args[i + 1] || args[i + 1].startsWith('--')) throw new Error(`Missing value for ${name}`);
    return args[i + 1];
  }
  configureGateway(resolve(option('--app-root') || join(dirname(fileURLToPath(import.meta.url)), '..')), option('--profile-config'));
}
