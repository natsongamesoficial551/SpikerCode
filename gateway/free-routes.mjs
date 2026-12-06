import { GatewayError } from './core.mjs';

const freeProviders = {
  openrouter: { url: 'https://openrouter.ai/api/v1', suffix: ':free', features: ['tools', 'vision', 'json'] },
  beatapi: { url: 'https://api.beatapi.io/v1', suffix: '-free', features: ['tools'] },
};
const allowedFields = [
  'messages', 'tools', 'tool_choice', 'parallel_tool_calls', 'stream', 'stream_options',
  'max_tokens', 'max_completion_tokens', 'temperature', 'top_p', 'stop', 'seed',
  'frequency_penalty', 'presence_penalty', 'response_format', 'reasoning_effort',
];
const encoder = new TextEncoder();
const context = encoder.encode('spikergateway:free-routes:v1');

function bytes(base64) {
  return Uint8Array.from(atob(base64), char => char.charCodeAt(0));
}

export async function readFreeRoutes(env) {
  if (!env.UPSTREAM_AES_KEY && !env.UPSTREAM_BOX) return [];
  const rawKey = bytes(env.UPSTREAM_AES_KEY);
  const box = bytes(env.UPSTREAM_BOX);
  if (rawKey.length !== 32 || box.length <= 28) throw new Error('Invalid free route envelope.');
  const key = await crypto.subtle.importKey('raw', rawKey, 'AES-GCM', false, ['decrypt']);
  const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: box.subarray(0, 12), additionalData: context },
    key, box.subarray(12));
  const entries = JSON.parse(new TextDecoder().decode(plaintext));
  return Object.entries(freeProviders).map(([provider, config]) => {
    const { model, token } = entries[provider];
    if (typeof model !== 'string' || !/^[a-z0-9][a-z0-9./:_-]*$/i.test(model) || !model.endsWith(config.suffix) ||
        typeof token !== 'string' || !/^[!-~]+$/.test(token)) throw new Error('Invalid free route.');
    return { id: provider + '/' + model, model, provider, features: config.features, explicitOnly: true,
      upstream: { url: config.url, headers: { Authorization: 'Bearer ' + token } } };
  });
}

export function freePayload(body, route) {
  const payload = { model: route.model };
  for (const field of allowedFields) {
    if (Object.hasOwn(body, field)) payload[field] = body[field];
  }
  // Permit client-side functions only. Provider-hosted tools can have separate fees.
  if (Array.isArray(payload.tools) && payload.tools.some(tool => tool?.type !== 'function')) {
    throw new GatewayError(400, 'unsupported_tool', 'Free routes accept only client-side function tools.');
  }
  if (payload.max_completion_tokens != null && payload.max_tokens == null) {
    payload.max_tokens = payload.max_completion_tokens;
  }
  delete payload.max_completion_tokens;
  if (route.provider === 'openrouter') {
    payload.provider = { allow_fallbacks: false, max_price: { prompt: 0, completion: 0, request: 0, image: 0, audio: 0 } };
    // Explicitly disable default plugins, including account-level defaults.
    payload.plugins = [{ id: 'web', enabled: false }, { id: 'file-parser', enabled: false },
      { id: 'response-healing', enabled: false }, { id: 'auto-router', enabled: false }];
  }
  return payload;
}
