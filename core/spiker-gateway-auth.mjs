import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

// Reuse a credential from the private profile without embedding it in bundled resources.
export function loadGatewayCredential(configHome, environment = process.env) {
  if (environment.GATEWAY_TOKEN || !configHome) return;
  for (const name of ['opencode.jsonc', 'opencode.json']) {
    const file = join(configHome, 'opencode', name);
    if (!existsSync(file)) continue;
    try {
      const config = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
      const provider = config.providers?.spikergateway;
      const key = provider?.settings?.apiKey;
      if (provider?.settings?.baseURL !== 'https://spikergateway.borgesnatan09.workers.dev/v1') continue;
      if (typeof key === 'string' && key.trim() && !key.startsWith('{')) {
        environment.GATEWAY_TOKEN = key;
        return;
      }
    } catch { /* A commented or unreadable profile still supports the environment variable. */ }
  }
}
