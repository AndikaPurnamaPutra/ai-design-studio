import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { bridgeState, type BridgeAction, type BridgeState } from '../bridge';
import type { PluginStatus } from '../messages';
import { requestHero } from './generate';

function send(action: BridgeAction) {
  parent.postMessage({ pluginMessage: action }, '*');
}

function App() {
  const [bridge, setBridge] = useState<BridgeState>({ type: 'bridge-state', status: 'disconnected' });
  const [code, setCode] = useState('');
  const [demo, setDemo] = useState<PluginStatus | 'working' | null>(null);
  const nextRequestId = useRef(0);

  useEffect(() => {
    function receive(event: MessageEvent) {
      const state = bridgeState.safeParse(event.data?.pluginMessage);
      if (!state.success) return;
      setBridge(state.data);
      if (state.data.status === 'connected') setCode('');
    }
    window.addEventListener('message', receive);
    send({ type: 'bridge-status' });
    return () => window.removeEventListener('message', receive);
  }, []);

  async function runDemo() {
    const requestId = ++nextRequestId.current;
    setDemo('working');
    try {
      setDemo(await requestHero(requestId));
    } catch {
      setDemo({ type: 'error', requestId, message: 'Could not run the FORMA demo.' });
    }
  }

  return (
    <main>
      <h1>Design Studio</h1>
      <div role="status" className="status">
        <strong>{bridge.status === 'connected' ? 'Connected' : bridge.status === 'connecting' ? 'Connecting…' : 'Disconnected'}</strong>
        {bridge.page && <p>Page: {bridge.page}</p>}
        {bridge.sessionId && <p>Session: <code title={bridge.sessionId}>{bridge.sessionId.slice(0, 8)}</code></p>}
        {bridge.activity && <p>{bridge.activity}</p>}
        {bridge.error && <p className="error">{bridge.error}</p>}
      </div>
      {bridge.status === 'disconnected' ? (
        <form onSubmit={(event) => {
          event.preventDefault();
          if (/^[0-9a-f]{32}$/.test(code.trim())) send({ type: 'bridge-connect', code: code.trim() });
        }}>
          <label htmlFor="code">Approval code</label>
          <input id="code" type="password" autoComplete="off" value={code} maxLength={32}
            onChange={(event) => setCode(event.target.value)} />
          <p>Get a code from your agent with <code>get_connection_status</code>.</p>
          <button disabled={!/^[0-9a-f]{32}$/.test(code.trim())}>Approve and connect</button>
        </form>
      ) : <button onClick={() => send({ type: 'bridge-disconnect' })}>Disconnect</button>}
      <div className="demo">
        <button type="button" disabled={demo === 'working'} onClick={() => void runDemo()}>Generate FORMA hero</button>
        <div role="status">
          {demo === 'working' && 'Building the hero…'}
          {demo && demo !== 'working' && (demo.type === 'success'
            ? <p>Hero added and selected.{demo.warnings.length > 0 && ' ' + demo.warnings.join(' ')}</p>
            : <p className="error">{demo.message}</p>)}
        </div>
      </div>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
