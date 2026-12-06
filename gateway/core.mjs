const KILO = 'https://api.kilo.ai/api/gateway';
const OVH = 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1';
const HORDE = 'https://oai.aihorde.net/v1';
const CATALOG_TTL = 5 * 60_000;
const MAX_BODY = 4 * 1024 * 1024;

// Ranked for coding. The fourth field marks models that require explicit selection.
const codingModels = [
  ['kilo', 'nvidia/nemotron-3.5-super-vl:free', 'tools vision json'],
  ['kilo', 'recursive/flint-v1.1:free', 'tools json'],
  ['kilo', 'nvidia/nemotron-3-ultra-550b-a55b:free', 'tools'],
  ['kilo', 'reflection/beam-contributor', 'tools', true],
  ['kilo', 'stealth/glyph-cluster', 'tools', true],
];

class GatewayError extends Error {
  constructor(status, code, message, retryAfter = 0) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

function requiredFeatures(body) {
  const features = new Set();
  if (body.tools?.length || body.tool_choice && body.tool_choice !== 'none' ||
      body.messages.some(message => message.role === 'tool' || message.tool_calls?.length)) features.add('tools');
  if (body.response_format?.type && body.response_format.type !== 'text') features.add('json');
  for (const message of body.messages) {
    if (!Array.isArray(message.content)) continue;
    for (const part of message.content) {
      if (part?.type === 'text') continue;
      if (part?.type === 'image_url') features.add('vision');
      else throw new GatewayError(400, 'unsupported_content', 'Only text and image_url content parts are supported.');
    }
  }
  return [...features];
}

function retryDelay(response, details) {
  const header = response?.headers.get('retry-after');
  if (header && /^\d+$/.test(header)) return Number(header);
  if (header && Number.isFinite(Date.parse(header))) return Math.max(0, Math.ceil((Date.parse(header) - Date.now()) / 1000));
  const reported = details?.retry_after_seconds ?? details?.metadata?.retry_after_seconds;
  return Number.isFinite(reported) && reported >= 0 ? reported : 30;
}

function meaningful(choice, requireTool) {
  const message = choice?.delta ?? choice?.message;
  if (requireTool) return Boolean(message?.tool_calls?.length);
  return Boolean(message?.content || message?.tool_calls?.length || message?.refusal);
}

async function* sseFrames(stream) {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      let boundary;
      while ((boundary = /\r?\n\r?\n/.exec(buffer))) {
        const frame = buffer.slice(0, boundary.index);
        buffer = buffer.slice(boundary.index + boundary[0].length);
        yield frame;
      }
      if (buffer.length > MAX_BODY) throw new Error('Oversized SSE event.');
      if (done) {
        if (buffer.trim()) yield buffer;
        return;
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

function frameData(frame) {
  const data = frame.split(/\r?\n/).filter(line => line.startsWith('data:'))
    .map(line => line.slice(5).replace(/^ /, '')).join('\n');
  if (data === '[DONE]') return data;
  if (!data) return null;
  let event;
  try {
    event = JSON.parse(data);
  } catch {
    throw new GatewayError(502, 'invalid_stream', 'Provider sent an invalid SSE event.');
  }
  if (event?.error || event?.type === 'error') {
    const error = event.error ?? event;
    if (Number(error.code) === 429 || Number(error.status) === 429 ||
        error.code === 'rate_limit_exceeded' || error.type === 'rate_limit_exceeded') {
      throw new GatewayError(429, 'provider_rate_limit', 'Provider rate limit reached.', retryDelay(null, error));
    }
    throw new GatewayError(502, 'upstream_stream_error', 'Provider returned an error during streaming.');
  }
  return event;
}

function normalizeReasoning(message) {
  if (message && typeof message.reasoning === 'string' && message.reasoning_content == null) {
    message.reasoning_content = message.reasoning;
  }
}

function prefixModel(data, provider) {
  if (typeof data.model === 'string' && data.model) data.model = provider + '/' + data.model;
}

async function preflight(response, requireTool) {
  if (!response.headers.get('content-type')?.includes('text/event-stream') || !response.body) {
    throw new GatewayError(502, 'invalid_stream', 'Provider did not return an SSE stream.');
  }
  const iterator = sseFrames(response.body);
  const pending = [];
  let buffered = 0;
  let ready = false;
  try {
    while (true) {
      const { value: frame, done } = await iterator.next();
      if (done) break;
      const event = frameData(frame);
      if (event === '[DONE]') break;
      pending.push({ frame, event });
      buffered += frame.length;
      if (event?.choices?.some(choice => meaningful(choice, requireTool))) {
        ready = true;
        return { iterator, pending };
      }
      if (buffered > MAX_BODY) break;
    }
    throw new GatewayError(502, 'empty_stream', 'Provider ended the stream without a usable answer.');
  } finally {
    if (!ready) await iterator.return();
  }
}

function buildPayload(body, route) {
  const { max_completion_tokens: maxCompletionTokens, ...payload } = body;
  payload.model = route.model;
  if (maxCompletionTokens != null && payload.max_tokens == null) payload.max_tokens = maxCompletionTokens;
  if (route.provider === 'horde') {
    payload.horde = {
      availability_mode: 'fail_fast',
      conformance: 'best_effort',
      context_fit: 'grow',
    };
  }
  return payload;
}

export { KILO, OVH, HORDE, codingModels, CATALOG_TTL, GatewayError, requiredFeatures, retryDelay, meaningful, frameData, normalizeReasoning, prefixModel, preflight, buildPayload };
