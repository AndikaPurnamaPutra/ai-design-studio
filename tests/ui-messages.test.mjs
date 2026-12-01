import assert from 'node:assert/strict';
import { test } from 'node:test';
import { requestHero } from '../src/ui/generate.ts';

function makeHost(postMessage = () => {}) {
  let listener;
  return {
    parent: { postMessage },
    addEventListener(type, fn) {
      assert.equal(type, 'message');
      assert.equal(listener, undefined);
      listener = fn;
    },
    removeEventListener(type, fn) {
      assert.equal(type, 'message');
      assert.equal(listener, fn);
      listener = undefined;
    },
    receive(pluginMessage) {
      listener?.(new MessageEvent('message', { data: { pluginMessage } }));
    },
    get listening() {
      return listener !== undefined;
    },
  };
}

test('the UI ignores stale replies and surfaces a malformed matching completion', async () => {
  const host = makeHost();
  const pending = requestHero(2, host);
  host.receive({ type: 'success', requestId: 1, warnings: [] });
  assert.equal(host.listening, true);
  host.receive({ type: 'success', requestId: 2, warnings: 'invalid' });
  assert.match((await pending).message, /invalid generation result/);
  assert.equal(host.listening, false);
});

test('a missing reply times out and clears the listener', async () => {
  const host = makeHost();
  assert.match((await requestHero(1, host, 1)).message, /No completion reply/);
  assert.equal(host.listening, false);
});

test('a synchronous send failure clears the listener', async () => {
  const host = makeHost(() => { throw new Error('Mock transport failure'); });
  assert.match((await requestHero(1, host)).message, /Could not send/);
  assert.equal(host.listening, false);
});
