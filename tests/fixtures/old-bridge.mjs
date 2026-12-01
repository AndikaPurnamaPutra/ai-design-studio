// Stand-in for an older bridge version (protocol 1) used by the replacement loopback tests.
// Usage: node old-bridge.mjs <port> <stateFile> <protocol> [writeState=1]
import { createHmac, randomBytes } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { createServer } from 'node:http';

const [port, stateFile, protocol, writeState = '1'] = process.argv.slice(2);
const secret = randomBytes(32).toString('hex');
const server = createServer((request, response) => {
  let body = '';
  request.on('data', (c) => { body += c; });
  request.on('end', () => {
    const nonce = JSON.parse(body || '{}').nonce ?? '';
    response.setHeader('Content-Type', 'application/json');
    response.end(JSON.stringify({ service: 'ai-design-studio-bridge', protocol: Number(protocol), pid: process.pid, proof: createHmac('sha256', secret).update(nonce).digest('hex') }));
  });
});
server.listen(Number(port), '127.0.0.1', () => {
  if (writeState === '1') writeFileSync(stateFile, JSON.stringify({ pid: process.pid, port: Number(port), protocol: Number(protocol), secret, startedAt: Date.now() }), { mode: 0o600 });
  console.log('ready');
});
process.on('SIGTERM', () => process.exit(0));
