import assert from 'node:assert/strict';
import { once } from 'node:events';
import { Readable, Writable } from 'node:stream';
import { test } from 'node:test';
import { openAIProvider } from '../backend/openai.ts';
import { createGenerationServer } from '../backend/server.ts';
import { validateHero } from '../src/schema/generation.ts';

const hug = { mode: 'hug' };
const draft = {
  project: { name: 'Night Call Jazz' },
  tokens: { colors: [{ id: 'ivory', value: '#F8F1D8' }] },
  root: {
    type: 'frame', id: 'poster-hero', name: 'Centered typographic hero',
    width: { mode: 'fixed', value: 1440 }, height: hug, direction: 'vertical', align: 'center',
    justify: 'center', gap: 24, padding: { top: 80, right: 64, bottom: 80, left: 64 },
    children: [{
      type: 'text', id: 'jazz-title', name: 'Festival headline', width: hug, height: hug,
      content: 'Jazz after dark', font: { family: 'Inter', style: 'Bold' },
      fontSize: 88, lineHeight: 98, color: 'ivory',
    }],
  },
};
const brief = { prompt: 'A late-night jazz festival', direction: 'Centered poster composition' };

function mockResponse(content, status = 'completed') {
  return Response.json({ status, output: [{ type: 'message', content }] });
}

test('the OpenAI adapter sends a strict Responses API schema and reads output text', async () => {
  const provider = openAIProvider('mock-key', 'mock-model', async (url, init) => {
    assert.equal(url, 'https://api.openai.com/v1/responses');
    assert.equal(init.headers.Authorization, 'Bearer mock-key');
    const body = JSON.parse(init.body);
    assert.equal(body.model, 'mock-model');
    assert.equal(body.store, false);
    assert.equal(body.text.format.strict, true);
    assert.equal(body.text.format.schema.type, 'object');
    assert.deepEqual(body.text.format.schema.$defs.frame.properties.children.items, { $ref: '#/$defs/node' });
    assert.match(body.instructions, /Auto Layout/);
    assert.deepEqual(JSON.parse(body.input), brief);
    return mockResponse([{ type: 'output_text', text: JSON.stringify({ ...draft, root: { ...draft.root, fill: null } }) }]);
  });
  assert.deepEqual(await provider.generate(brief, new AbortController().signal), draft);
});

test('the OpenAI adapter handles refusal, truncation, malformed output and network failure', async () => {
  const signal = new AbortController().signal;
  const cases = [
    [async () => mockResponse([{ type: 'refusal' }]), /declined/],
    [async () => mockResponse([], 'incomplete'), /did not finish/],
    [async () => mockResponse([{ type: 'output_text', text: 'broken' }]), /unreadable/],
    [async () => { throw new Error('fake network outage'); }, /Could not connect/],
  ];
  for (const [fetch, message] of cases) {
    await assert.rejects(openAIProvider('mock-key', 'mock-model', fetch).generate(brief, signal), message);
  }
});

test('the local backend validates briefs and provider designs and accepts a retry', async (t) => {
  let calls = 0;
  const server = createGenerationServer({
    async generate(input) {
      assert.deepEqual(input, brief);
      calls++;
      return calls === 1 ? { ...draft, root: { ...draft.root, width: { mode: 'fixed', value: 200 } } } : draft;
    },
  });
  let send;
  if (process.env.TEST_LOOPBACK === '1') {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => new Promise((resolve) => server.close(resolve)));
    const url = `http://127.0.0.1:${server.address().port}/generate`;
    send = (payload, origin = 'null') => fetch(url, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin },
      body: JSON.stringify(payload),
    });
  } else {
    send = async (payload, origin = 'null') => {
      const req = Object.assign(Readable.from([Buffer.from(JSON.stringify(payload))]), {
        headers: { host: 'localhost:3847', 'content-type': 'application/json', origin },
        socket: { localPort: 3847 }, url: '/generate', method: 'POST',
      });
      const headers = new Headers();
      const chunks = [];
      const res = Object.assign(new Writable({
        write(chunk, _encoding, callback) { chunks.push(chunk); callback(); },
      }), {
        setHeader(name, value) { headers.set(name, value); },
        writeHead(status, fields) {
          this.status = status;
          for (const [name, value] of Object.entries(fields)) headers.set(name, value);
          return this;
        },
      });
      const complete = once(res, 'finish');
      server.emit('request', req, res);
      await complete;
      return new Response(Buffer.concat(chunks), { status: res.status, headers });
    };
  }
  assert.equal((await send(brief, 'https://unrelated.example')).status, 403);
  assert.equal((await send({ prompt: ' ' })).status, 400);
  assert.equal(calls, 0);
  assert.equal((await send(brief)).status, 502);
  const response = await send(brief);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('access-control-allow-origin'), 'null');
  const design = validateHero(await response.json());
  assert.equal(design.root.children[0].name, 'Festival headline');
  assert.equal(calls, 2);
});

test('OpenAI 429 codes give specific recovery advice and send only one request', async (t) => {
  const apiKey = 'mock-private-key';
  const logging = t.mock.method(console, 'warn', () => {});
  const cases = [
    ['credit_balance_exhausted', 'insufficient_quota', /prepaid credits left/],
    ['organization_spend_limit_exceeded', 'insufficient_quota', /organization reached its spend limit/],
    ['project_spend_limit_exceeded', 'insufficient_quota', /project reached its spend limit/],
    ['organization_usage_limit_exceeded', 'insufficient_quota', /approved usage limit/],
    ['insufficient_quota', 'insufficient_quota', /insufficient quota/],
    ['rate_limit_exceeded', 'rate_limit_error', /Wait at least 12 seconds/],
    ['slow_down', 'rate_limit_error', /Wait at least 12 seconds/],
    [null, null, /without a recognized cause/],
  ];
  for (const [code, type, expected] of cases) {
    let calls = 0;
    const provider = openAIProvider(apiKey, 'mock-model', async () => {
      calls++;
      return Response.json(
        { error: { code, type, message: `Provider detail ${apiKey} sk-mock-other-key` } },
        { status: 429, headers: { 'Retry-After': '12', 'x-request-id': 'req_mock' } },
      );
    });
    await assert.rejects(provider.generate(brief, new AbortController().signal), (error) => {
      assert.equal(error.status, 429);
      assert.match(error.message, expected);
      if (type === 'insufficient_quota') assert.doesNotMatch(error.message, /12 seconds/);
      return true;
    });
    assert.equal(calls, 1);
    assert.deepEqual(logging.mock.calls.at(-1).arguments[1], {
      status: 429, code, type, message: 'Provider detail [redacted] [redacted]',
      model: 'mock-model', retryAfter: '12', requestId: 'req_mock',
    });
  }
});

test('non-JSON OpenAI 429 preserves available HTTP diagnostics', async (t) => {
  const logging = t.mock.method(console, 'warn', () => {});
  const provider = openAIProvider('mock-key', 'mock-model',
    async () => new Response('gateway error', { status: 429 }));
  await assert.rejects(provider.generate(brief, new AbortController().signal), /without a recognized cause/);
  assert.deepEqual(logging.mock.calls[0].arguments[1], {
    status: 429, code: null, type: null, message: null, model: 'mock-model', retryAfter: null, requestId: null,
  });
});
