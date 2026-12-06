import {
  KILO, OVH, HORDE, codingModels, CATALOG_TTL, GatewayError, requiredFeatures,
  retryDelay, meaningful, frameData, normalizeReasoning, prefixModel, preflight, buildPayload,
} from './core.mjs';
import { freePayload, readFreeRoutes } from './free-routes.mjs';

const providers = {
  kilo: { url: KILO, headers: {} },
  ovh: { url: OVH, headers: {} },
  horde: {
    url: HORDE,
    headers: { Authorization: 'Bearer 0000000000', 'Client-Agent': 'LocalCodingGateway:1.0:workers' },
  },
};
const activeProviders = [...new Set(codingModels.map(([provider]) => provider))];
const NVIDIA_URL = 'https://integrate.api.nvidia.com/v1';
const nvidiaModels = [
  { model: 'nvidia/nemotron-3.5-super-vl-120b-a12b', features: ['tools', 'vision'] },
  { model: 'nvidia/nemotron-3-ultra-550b-a55b', features: ['tools'] },
].map(route => ({ ...route, id: 'nim/' + route.model, provider: 'nim' }));
const MAX_BODY = 2 * 1024 * 1024;
const MAX_ATTEMPTS = 6;
const encoder = new TextEncoder();
const clientHeaders = { 'User-Agent': 'GatewayIA-Codigo/1.0' };

function json(data, status = 200, headers = {}) {
  return Response.json(data, { status, headers: {
    'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers,
  } });
}

async function enforceLimit(binding, key) {
  if (!binding) throw new GatewayError(503, 'rate_limiter_unavailable', 'Request limiter unavailable.');
  if (!(await binding.limit({ key })).success) {
    throw new GatewayError(429, 'gateway_rate_limit', 'Gateway request limit reached. Try again shortly.', 60);
  }
}

async function authorize(request, expected) {
  const header = request.headers.get('Authorization');
  if (!expected || !header || header.length > 512 || !/^Bearer /i.test(header)) {
    throw new GatewayError(401, 'unauthorized', 'Supply a valid gateway bearer token.');
  }
  const [given, valid] = await Promise.all([header.slice(7), expected].map(value =>
    crypto.subtle.digest('SHA-256', encoder.encode(value))));
  if (!crypto.subtle.timingSafeEqual(given, valid)) {
    throw new GatewayError(401, 'unauthorized', 'Supply a valid gateway bearer token.');
  }
}

function validateRequest(body) {
  if (body?.functions !== undefined || body?.function_call !== undefined) {
    throw new GatewayError(400, 'legacy_functions', 'Use tools and tool_choice.');
  }
  if (['models', 'provider', 'route', 'fallbacks'].some(field => body?.[field] !== undefined)) {
    throw new GatewayError(400, 'routing_override', 'Select a gateway model using model.');
  }
  if (!body || !Array.isArray(body.messages) || !body.messages.length ||
      !body.messages.every(message => typeof message?.role === 'string') ||
      (body.model !== undefined && (typeof body.model !== 'string' || !body.model.trim())) ||
      (body.stream !== undefined && typeof body.stream !== 'boolean') ||
      (body.tools != null && !Array.isArray(body.tools))) {
    throw new GatewayError(400, 'invalid_request', 'Supply messages and valid model, stream and tools fields.');
  }
  return body;
}

async function readRequest(request) {
  if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    throw new GatewayError(415, 'json_required', 'Send Content-Type: application/json.');
  }
  if (!request.body) throw new GatewayError(400, 'invalid_request', 'Supply a JSON body.');
  const oversized = new GatewayError(413, 'body_too_large', 'Request exceeds 2 MiB.');
  if (Number(request.headers.get('Content-Length')) > MAX_BODY) throw oversized;
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let content = '';
  let total = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_BODY) {
        await reader.cancel().catch(() => {});
        throw oversized;
      }
      content += decoder.decode(value, { stream: true });
    }
    content += decoder.decode();
  } finally {
    reader.releaseLock();
  }
  let body;
  try {
    body = JSON.parse(content);
  } catch {
    throw new GatewayError(400, 'invalid_json', 'Request body is not valid JSON.');
  }
  return validateRequest(body);
}

function freeKilo(model) {
  return model.isFree === true && model.pricing?.prompt != null && model.pricing?.completion != null &&
    Object.entries(model.pricing).every(([field, value]) => field === 'discount' || Number(value) === 0);
}

function errorBody(failure) {
  return { error: { message: failure.message, type: failure.code, code: failure.code,
    ...(failure.retryAfter ? { retry_after_seconds: failure.retryAfter } : {}),
  } };
}

function relayStream(iterator, pending, headers, cleanup, model, reportStreamError) {
  let position = 0;
  let cancelled = false;
  return new Response(new ReadableStream({
    async pull(controller) {
      try {
        let item = pending[position];
        if (item) position++;
        else {
          const next = await iterator.next();
          if (cancelled) return;
          if (next.done) throw new GatewayError(502, 'upstream_stream_interrupted', 'Provider closed the stream early.');
          item = { frame: next.value, event: frameData(next.value) };
        }
        let { frame, event } = item;
        if (model && event && event !== '[DONE]') {
          if (Array.isArray(event.choices)) event.model = model;
          for (const choice of event.choices ?? []) normalizeReasoning(choice.delta);
          frame = 'data: ' + JSON.stringify(event);
        }
        controller.enqueue(encoder.encode(frame + '\n\n'));
        if (event === '[DONE]') {
          controller.close();
          cleanup();
          await iterator.return();
        }
      } catch (error) {
        cleanup();
        if (cancelled) return;
        controller.enqueue(encoder.encode('data: ' + JSON.stringify(errorBody(reportStreamError(error))) + '\n\n'));
        controller.close();
        await iterator.return();
      }
    },
    async cancel() {
      cancelled = true;
      cleanup();
      await iterator.return();
    },
  }), {
    headers: { ...headers, 'Content-Type': 'text/event-stream; charset=utf-8',
      'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store, no-transform' },
  });
}

export function createWorker({ upstream = (url, options) => globalThis.fetch(url, options) } = {}) {
  // Only settled, filtered metadata is shared by invocations.
  const catalogs = new Map();
  const cooldowns = new Map();

  function rateLimited(route, seconds, remember = true) {
    const retryAfter = Math.ceil(remember ? Math.max(route.provider === 'openrouter' ? 15 : 1, seconds) : seconds);
    if (remember) cooldowns.set(route.id, Date.now() + retryAfter * 1000);
    return new GatewayError(429, 'provider_rate_limit', `Provider rate limit reached. Retry in ${retryAfter}s.`, retryAfter);
  }

  async function catalog(name, signal) {
    const previous = catalogs.get(name);
    if (previous?.expires > Date.now()) return previous;
    const provider = providers[name];
    let next;
    try {
      const response = await upstream(provider.url + '/models', {
        headers: { ...clientHeaders, ...provider.headers }, redirect: 'manual',
        signal: AbortSignal.any([signal, AbortSignal.timeout(4_000)]),
      });
      if (!response.ok) {
        await response.body?.cancel();
        throw new Error('Catalog HTTP ' + response.status);
      }
      const list = (await response.json()).data;
      if (!Array.isArray(list)) throw new Error('Invalid model list.');
      const ids = new Set(list.filter(model => typeof model?.id === 'string' &&
        (name !== 'kilo' || freeKilo(model))).map(model => model.id));
      next = { ids, status: 'ok', expires: Date.now() + (name === 'horde' ? 60_000 : CATALOG_TTL) };
    } catch (error) {
      next = { ids: previous?.ids ?? new Set(), status: previous?.ids.size ? 'stale' : 'unavailable',
        issue: String(error.message).slice(0, 140),
        expires: Date.now() + 20_000 };
    }
    if (!signal.aborted) catalogs.set(name, next);
    return next;
  }

  async function available(names, signal) {
    const entries = await Promise.all(names.map(async name => [name, await catalog(name, signal)]));
    const current = Object.fromEntries(entries);
    return codingModels.filter(([name, model]) => current[name]?.ids.has(model))
      .map(([provider, model, features, explicitOnly = false]) => ({
        id: provider + '/' + model, provider, model, features: features ? features.split(' ') : [],
        explicitOnly,
      }));
  }

  async function* withFreeFallback(models, features, signal) {
    yield* models;
    if (signal.aborted) return;
    const backups = await available(['kilo'], signal);
    yield* backups.filter(route => route.model.endsWith(':free') && !route.explicitOnly &&
      features.every(feature => route.features.includes(feature)));
  }

  async function complete(body, signal, nvidiaKey, freeRoutes) {
    const requested = body.model ?? 'auto';
    const automatic = requested === 'auto';
    const deadline = AbortSignal.timeout(90_000);
    const routingSignal = AbortSignal.any([signal, deadline]);
    const features = requiredFeatures(body);
    const requiresTool = body.tool_choice === 'required' || Boolean(body.tool_choice?.function?.name);
    const names = automatic ? activeProviders : [...new Set(codingModels
      .filter(([provider, model]) => requested === model || requested === provider + '/' + model)
      .map(([provider]) => provider))];
    const privateModels = nvidiaKey ? nvidiaModels : [];
    const direct = [...privateModels, ...freeRoutes].find(model => model.id === requested);
    const useFreeFallback = Boolean(direct?.upstream);
    if (!nvidiaKey && nvidiaModels.some(model => model.id === requested)) {
      throw new GatewayError(404, 'private_model', 'This model uses the private base URL /private/v1 and its own API key.');
    }
    let models = direct ? [direct] : await available(names, routingSignal);
    if (automatic) models = [...models.filter(model => !model.explicitOnly), ...privateModels];
    if (!automatic) {
      const exact = models.find(model => model.id === requested) ?? models.find(model => model.model === requested);
      if (!exact) throw new GatewayError(404, 'model_not_found', 'Model unavailable. See GET /v1/models.');
      models = [exact];
    }
    models = models.filter(model => features.every(feature => model.features.includes(feature)));
    if (!models.length) {
      throw new GatewayError(automatic ? 503 : 400, 'no_eligible_model', 'No available model supports this request.');
    }

    const reserveHorde = automatic && models.some(route => route.provider === 'horde');
    const allowRetry = automatic || useFreeFallback;
    const candidates = useFreeFallback ? withFreeFallback(models, features, routingSignal) : models;
    const waits = [];
    let attempts = 0;
    let lastError;
    for await (const route of candidates) {
      if (routingSignal.aborted || attempts >= MAX_ATTEMPTS + privateModels.length) break;
      if (reserveHorde && attempts === MAX_ATTEMPTS - 1 && route.provider !== 'horde') continue;
      const wait = Math.ceil(((cooldowns.get(route.id) ?? 0) - Date.now()) / 1000);
      if (wait > 0) {
        if (!allowRetry) throw rateLimited(route, wait, false);
        waits.push(wait);
        continue;
      }
      attempts++;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), useFreeFallback ? (route.upstream ? 15_000 : 20_000) : 35_000);
      const abortRouting = () => controller.abort();
      routingSignal.addEventListener('abort', abortRouting, { once: true });
      let streamTimer;
      let streaming = false;
      const cleanup = () => {
        clearTimeout(timer);
        clearTimeout(streamTimer);
        routingSignal.removeEventListener('abort', abortRouting);
        controller.abort();
      };
      try {
        const provider = route.upstream ?? (route.provider === 'nim'
          ? { url: NVIDIA_URL, headers: { Authorization: 'Bearer ' + nvidiaKey } }
          : providers[route.provider]);
        const upstreamSignal = AbortSignal.any([signal, controller.signal]);
        const response = await upstream(provider.url + '/chat/completions', {
          method: 'POST', signal: upstreamSignal, redirect: 'manual',
          headers: {
            ...clientHeaders,
            ...provider.headers,
            'Content-Type': 'application/json',
            Accept: body.stream ? 'text/event-stream' : 'application/json',
          },
          body: JSON.stringify(useFreeFallback ? freePayload(body, route) : buildPayload(body, route)),
        });
        if (!response.ok) {
          if (response.status < 400) {
            await response.body?.cancel();
            throw new GatewayError(502, 'unexpected_redirect', 'Provider redirected the request.');
          }
          const details = await response.json().catch(() => ({}));
          const error = details?.error ?? details;
          if (response.status === 429) {
            throw new GatewayError(429, 'provider_rate_limit', 'Provider rate limit reached.', retryDelay(response, error));
          }
          const transient = [401, 403, 404, 408].includes(response.status) || response.status >= 500;
          throw new GatewayError(response.status, transient ? 'provider_unavailable' : 'provider_rejected_request',
            'Provider returned HTTP ' + response.status);
        }
        const headers = { 'X-Gateway-Provider': route.provider, 'X-Gateway-Model': route.id,
          ...(useFreeFallback && route.id !== requested ? { 'X-Gateway-Requested-Model': requested } : {}),
        };
        if (body.stream) {
          const { iterator, pending } = await preflight(response, requiresTool);
          clearTimeout(timer);
          routingSignal.removeEventListener('abort', abortRouting);
          streamTimer = setTimeout(() => controller.abort(), 5 * 60_000);
          const result = relayStream(iterator, pending, headers, cleanup, useFreeFallback ? route.id : undefined, error => {
            if (error?.status === 429) return rateLimited(route, error.retryAfter);
            return error instanceof GatewayError ? error :
              new GatewayError(502, 'upstream_stream_interrupted', 'Provider stream was interrupted.');
          });
          streaming = true;
          return result;
        }
        const data = await response.json();
        if (!Array.isArray(data?.choices) || !data.choices.some(choice => meaningful(choice, requiresTool))) {
          throw new GatewayError(502, 'empty_completion', 'Provider returned no usable answer.');
        }
        if (useFreeFallback) data.model = route.id;
        else prefixModel(data, route.provider);
        for (const choice of data.choices) normalizeReasoning(choice.message);
        return json(data, 200, headers);
      } catch (error) {
        if (error?.status === 429) {
          lastError = rateLimited(route, error.retryAfter);
          waits.push(lastError.retryAfter);
        } else lastError = error instanceof GatewayError ? error : controller.signal.aborted
          ? new GatewayError(504, 'upstream_timeout', 'Provider timed out.')
          : new GatewayError(502, 'upstream_failure', 'Provider connection or response failed.');
        if (!allowRetry || lastError.code === 'provider_rejected_request' || lastError.status === 400) throw lastError;
      } finally {
        if (!streaming) cleanup();
      }
    }
    if (deadline.aborted) throw new GatewayError(504, 'gateway_timeout', 'No provider answered within the routing deadline.');
    if (waits.length && (!lastError || lastError.status === 429)) {
      if (useFreeFallback && lastError?.status === 429) throw lastError;
      if (useFreeFallback) throw rateLimited(direct, Math.min(...waits), false);
      throw new GatewayError(429, 'rate_limit_exceeded', 'Available providers are rate limited.', Math.min(...waits));
    }
    if (useFreeFallback && lastError) throw lastError;
    throw new GatewayError(503, 'providers_unavailable', 'No eligible provider answered. Try another model.');
  }

  return {
    async fetch(request, env = {}) {
      const url = new URL(request.url);
      const { pathname } = url;
      const privateRoute = pathname.startsWith('/private/v1/');
      const desktopRoute = pathname.startsWith('/desktop/v1/');
      const path = privateRoute ? pathname.slice('/private'.length) : desktopRoute ? pathname.slice('/desktop'.length) : pathname;
      const client = request.headers.get('CF-Connecting-IP') ?? 'unknown';
      try {
        if (url.protocol !== 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
          throw new GatewayError(426, 'https_required', 'Use the HTTPS gateway URL.');
        }
        await enforceLimit(env.EDGE_RATE_LIMIT, client);
        if (privateRoute) {
          await authorize(request, env.NVIDIA_API_KEY && env.NVIDIA_GATEWAY_TOKEN);
        }
        if (request.method === 'GET' && (path === '/' || path === '/health')) {
          return json({
            status: 'ok', platform: 'cloudflare-workers', endpoints: ['/v1/models', '/v1/chat/completions'],
            providers: Object.fromEntries(activeProviders.map(name => {
              const state = catalogs.get(name);
              return [name, { status: state?.status ?? 'unchecked', issue: state?.issue }];
            })),
          });
        }
        if (request.method === 'GET' && path === '/v1/models') {
          const [models, freeRoutes] = await Promise.all([
            available(activeProviders, request.signal), readFreeRoutes(env),
          ]);
          models.push(...freeRoutes);
          if (privateRoute) models.push(...nvidiaModels);
          return json({
            object: 'list',
            data: [
              ...(models.some(model => !model.explicitOnly) ? [{ id: 'auto', object: 'model', created: 0, owned_by: 'gateway' }] : []),
              ...models.map(model => ({
                id: model.id, object: 'model', created: 0, owned_by: model.provider,
                supported_features: model.features, streaming: true,
              })),
            ],
          });
        }
        if (request.method === 'POST' && path === '/v1/chat/completions') {
          if (!privateRoute && !desktopRoute) await authorize(request, env.GATEWAY_TOKEN);
          await enforceLimit(env.CHAT_RATE_LIMIT, client);
          await enforceLimit(env.SHARED_RATE_LIMIT, privateRoute ? 'private-chat' : 'public-chat');
          const body = await readRequest(request);
          const usesFreeRoute = body.model?.startsWith('openrouter/') || body.model?.startsWith('beatapi/');
          return await complete(body, request.signal, privateRoute ? env.NVIDIA_API_KEY : undefined,
            usesFreeRoute ? await readFreeRoutes(env) : []);
        }
        throw new GatewayError(404, 'not_found', 'Endpoint not found.');
      } catch (error) {
        const failure = error instanceof GatewayError ? error :
          new GatewayError(500, 'internal_error', 'Gateway could not process the request.');
        return json(errorBody(failure),
          failure.status, failure.retryAfter ? { 'Retry-After': String(failure.retryAfter) } : {});
      }
    },
  };
}

export default createWorker();
