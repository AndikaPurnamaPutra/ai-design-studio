import { geminiProvider } from './gemini.ts';
import { openAIProvider } from './openai.ts';

export function chooseProvider(env: NodeJS.ProcessEnv) {
  const name = env.AI_PROVIDER?.trim().toLowerCase() || 'gemini';
  switch (name) {
    case 'gemini':
      return {
        name,
        provider: geminiProvider(env.GEMINI_API_KEY?.trim() ?? '', env.GEMINI_MODEL?.trim() || 'gemini-3.1-flash-lite'),
      };
    case 'openai':
      return {
        name,
        provider: openAIProvider(env.OPENAI_API_KEY?.trim() ?? '', env.OPENAI_MODEL?.trim() || 'gpt-4.1-mini'),
      };
    default:
      throw new Error('Set AI_PROVIDER to gemini or openai.');
  }
}
