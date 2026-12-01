import { GENERATION_URL } from '../src/schema/generation.ts';
import { chooseProvider } from './choose-provider.ts';
import { createGenerationServer } from './server.ts';

const { name, provider } = chooseProvider(process.env);
const url = new URL(GENERATION_URL);
createGenerationServer(provider)
  .listen(Number(url.port), url.hostname, () => console.log(`Design backend listening at ${url.origin} (${name})`));
