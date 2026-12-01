import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { documentData } from '../src/schema/design.ts';
import { GENERATION_URL, generationBrief, validateHero } from '../src/schema/generation.ts';
import { GenerationError, type DesignProvider } from './provider.ts';

const { pathname, host } = new URL(GENERATION_URL);
const allowedOrigins = new Set(['null', 'https://www.figma.com', 'https://figma.com']);
const draftSchema = documentData.pick({ project: true, tokens: true, root: true });
const assets = [{
  id: 'placeholder',
  source: 'Original geometric placeholder bundled with this project',
  license: 'Original project asset',
}];

function reply(res: ServerResponse, status: number, body: unknown) {
  if (res.destroyed) return;
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

async function readBrief(req: IncomingMessage) {
  if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json') {
    throw new GenerationError(415, 'Send a JSON design brief.');
  }
  const chunks: Buffer[] = [];
  let bytes = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    bytes += chunk.length;
    if (bytes > 16_384) {
      req.resume();
      throw new GenerationError(413, 'The design brief is too large.');
    }
    chunks.push(chunk);
  }
  let input: unknown;
  try {
    input = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new GenerationError(400, 'The design brief is not valid JSON.');
  }
  const brief = generationBrief.safeParse(input);
  if (!brief.success) throw new GenerationError(400, 'Enter a design prompt within the length limits.');
  return brief.data;
}

export function createGenerationServer(provider: DesignProvider) {
  let busy = false;
  return createServer({ requestTimeout: 15_000 }, async (req, res) => {
    // Restrict the unauthenticated endpoint to local requests and known Figma origins.
    const origin = req.headers.origin;
    const address = req.socket.localPort;
    if (![host, `localhost:${address}`, `127.0.0.1:${address}`].includes(req.headers.host ?? '')
      || (origin && !allowedOrigins.has(origin))) {
      reply(res, 403, { error: 'This endpoint accepts local Figma requests.' });
      return;
    }
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
    }
    if (req.url !== pathname) {
      reply(res, 404, { error: 'Unknown endpoint.' });
      return;
    }
    if (req.method === 'OPTIONS') {
      res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      res.writeHead(204).end();
      return;
    }
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST, OPTIONS');
      reply(res, 405, { error: 'Use POST to generate a design.' });
      return;
    }

    try {
      const brief = await readBrief(req);
      if (busy) throw new GenerationError(409, 'A design generation is already in progress.');
      busy = true;
      const client = new AbortController();
      const disconnect = () => client.abort();
      res.once('close', disconnect);
      try {
        const signal = AbortSignal.any([client.signal, AbortSignal.timeout(90_000)]);
        const candidate = await provider.generate(brief, signal);
        let design;
        try {
          const draft = draftSchema.parse(candidate);
          design = validateHero({ ...draft, version: '0.1', assets });
        } catch (error) {
          console.warn('[design backend] Rejected generated design', error instanceof Error ? error.message : '');
          throw new GenerationError(502, 'The AI returned an invalid design. Revise the brief or try again.');
        }
        reply(res, 200, design);
      } finally {
        res.off('close', disconnect);
        busy = false;
      }
    } catch (error) {
      if (error instanceof GenerationError) {
        reply(res, error.status, { error: error.message });
      } else {
        console.error('[design backend] Unexpected generation failure');
        reply(res, 502, { error: 'Generation failed. Check the backend console and try again.' });
      }
    }
  });
}
