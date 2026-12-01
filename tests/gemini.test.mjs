import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ApiError } from '@google/genai';
import { chooseProvider } from '../backend/choose-provider.ts';
import { geminiProvider } from '../backend/gemini.ts';
import { validateHero } from '../src/schema/generation.ts';

const brief = { prompt: 'An editorial ceramics hero', direction: 'Warm and sculptural' };
const model = 'gemini-3.1-flash-lite';

test('Gemini is the default and a missing key never selects OpenAI', async () => {
  const selected = chooseProvider({ OPENAI_API_KEY: 'mock-openai-key' });
  assert.equal(selected.name, 'gemini');
  await assert.rejects(selected.provider.generate(brief, new AbortController().signal), /Set GEMINI_API_KEY/);
  assert.equal(chooseProvider({ AI_PROVIDER: 'openai' }).name, 'openai');
  assert.throws(() => chooseProvider({ AI_PROVIDER: 'typo' }), /Set AI_PROVIDER/);
});

test('Gemini uses the existing brief, system prompt, and a bounded schema compatible with the renderer', async () => {
  const { assets, version, ...draft } = JSON.parse(readFileSync(new URL('../src/fixtures/forma.json', import.meta.url)));
  draft.root.children[0].fill = null;
  const signal = new AbortController().signal;
  const provider = geminiProvider('mock-key', model, async ({ model: requested, contents, config }) => {
    assert.equal(requested, model);
    assert.deepEqual(JSON.parse(contents), brief);
    assert.match(config.systemInstruction, /Auto Layout/);
    assert.equal(config.abortSignal, signal);
    assert.equal(config.responseMimeType, 'application/json');
    const schema = config.responseJsonSchema;
    assert.deepEqual(schema.properties.root.properties.width.properties.value.enum, [1440]);
    assert.doesNotMatch(JSON.stringify(schema), /"(?:minimum|maximum|maxItems)":/);
    const resolve = ({ $ref }) => schema.$defs[$ref.split('/').at(-1)];
    let children = schema.properties.root.properties.children;
    for (let i = 0; i < 4; i++) {
      children = resolve(children.items).anyOf[1].properties.children;
    }
    assert.deepEqual(resolve(children.items).anyOf.map((node) => node.properties.type.enum[0]), ['text', 'rectangle', 'image']);
    return { text: JSON.stringify(draft), candidates: [{ finishReason: 'STOP' }] };
  });
  const candidate = await provider.generate(brief, signal);
  assert.equal(validateHero({ ...candidate, assets, version }).project.name, 'FORMA');
  candidate.root.children[0].id = candidate.root.id;
  assert.throws(() => validateHero({ ...candidate, assets, version }), /Duplicate node ID/);
});

test('Gemini reports quota, temporary limits, timeouts, and invalid design results without retrying', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const cases = [
    [new ApiError({ status: 429, message: 'GenerateRequestsPerDay' }), 429, /quota is exhausted/],
    [new ApiError({ status: 429, message: 'RESOURCE_EXHAUSTED' }), 429, /wait before trying again/],
    [new DOMException('deadline', 'TimeoutError'), 504, /timed out/],
    [new Error('connection lost'), 502, /backend connection/],
    [{ text: 'not JSON' }, 502, /invalid design JSON/],
    [{ text: '{}', candidates: [{ finishReason: 'MAX_TOKENS' }] }, 502, /output tokens/],
    [{ promptFeedback: { blockReason: 'SAFETY' } }, 422, /blocked this brief/],
  ];
  for (const [result, status, message] of cases) {
    let calls = 0;
    const provider = geminiProvider('mock-key', model, async () => {
      calls++;
      if (result instanceof Error) throw result;
      return result;
    });
    await assert.rejects(provider.generate(brief, new AbortController().signal), (error) => {
      assert.equal(error.status, status);
      assert.match(error.message, message);
      return true;
    });
    assert.equal(calls, 1);
  }
});

test('the official SDK serializes the JSON schema and makes one attempt on HTTP 429', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const transport = t.mock.method(globalThis, 'fetch', async () => Response.json({
    error: { code: 429, status: 'RESOURCE_EXHAUSTED', message: 'GenerateRequestsPerDay' },
  }, { status: 429 }));
  const provider = geminiProvider('mock-key', model);
  await assert.rejects(provider.generate(brief, new AbortController().signal), /quota is exhausted/);
  assert.equal(transport.mock.callCount(), 1);
  const [url, init] = transport.mock.calls[0].arguments;
  assert.match(String(url), /generativelanguage\.googleapis\.com.*gemini-3\.1-flash-lite:generateContent/);
  const { generationConfig } = JSON.parse(init.body);
  assert.equal(generationConfig.responseMimeType, 'application/json');
  assert.equal(generationConfig.responseJsonSchema.properties.root.type, 'object');
});

test('Gemini retries 503 twice with exponential delays and logs redacted provider diagnostics', async (t) => {
  const log = t.mock.method(console, 'warn', () => {});
  const failure = new ApiError({ status: 503, message: JSON.stringify({
    error: { code: 503, status: 'UNAVAILABLE', message: 'High demand. mock-private-key AIzaMockOtherKey' },
  }) });
  let calls = 0;
  const provider = geminiProvider('mock-private-key', model, async () => {
    calls++;
    throw failure;
  });
  await assert.rejects(provider.generate(brief, new AbortController().signal), /HTTP 503/);
  assert.equal(calls, 3);
  const diagnostics = log.mock.calls.map(({ arguments: args }) => args[1]);
  assert.deepEqual(diagnostics.map(({ retryDelayMs }) => retryDelayMs), [500, 1000, null]);
  for (const [index, diagnostic] of diagnostics.entries()) {
    assert.equal(diagnostic.model, model);
    assert.equal(diagnostic.attempt, index + 1);
    assert.equal(diagnostic.httpStatus, 503);
    assert.equal(diagnostic.providerCode, 503);
    assert.equal(diagnostic.providerStatus, 'UNAVAILABLE');
    assert.equal(diagnostic.message, 'High demand. [redacted] [redacted]');
    assert.ok(diagnostic.durationMs >= 0);
  }
});

test('Gemini stops a pending 503 retry on cancellation', async (t) => {
  const controller = new AbortController();
  t.mock.method(console, 'warn', () => controller.abort());
  let calls = 0;
  const provider = geminiProvider('mock-key', model, async () => {
    calls++;
    throw new ApiError({ status: 503, message: 'Unavailable' });
  });
  await assert.rejects(provider.generate(brief, controller.signal), /timed out or was canceled/);
  assert.equal(calls, 1);
});

test('Gemini reports schema complexity errors without retrying', async (t) => {
  t.mock.method(console, 'warn', () => {});
  let calls = 0;
  const provider = geminiProvider('mock-key', model, async () => {
    calls++;
    throw new ApiError({ status: 400, message: 'The specified schema produces a constraint that has too many states for serving.' });
  });
  await assert.rejects(provider.generate(brief, new AbortController().signal), /schema as too complex/);
  assert.equal(calls, 1);
});
