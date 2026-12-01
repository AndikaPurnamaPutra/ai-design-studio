import { z } from '../src/schema/validation.ts';
import { openAIResponseError } from './openai-errors.ts';
import { designInstructions } from './prompt.ts';
import { GenerationError, type DesignProvider } from './provider.ts';
import { heroSchema } from './structured-schema.ts';

const responseShape = z.object({
  status: z.string(),
  output: z.array(z.object({
    type: z.string(),
    content: z.array(z.object({ type: z.string(), text: z.string().optional() })).optional(),
  })),
});

export function openAIProvider(apiKey: string, model: string, request = fetch): DesignProvider {
  return {
    async generate(brief, signal) {
      if (!apiKey) throw new GenerationError(503, 'Set OPENAI_API_KEY in .env and restart the backend.');
      let response: Response;
      try {
        response = await request('https://api.openai.com/v1/responses', {
          method: 'POST',
          headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model, store: false, max_output_tokens: 8000,
            instructions: designInstructions,
            input: JSON.stringify(brief),
            text: { format: { type: 'json_schema', name: 'desktop_hero', strict: true, schema: heroSchema } },
          }),
          signal,
        });
      } catch {
        if (signal.aborted) throw new GenerationError(504, 'The AI request timed out. Try again.');
        throw new GenerationError(502, 'Could not connect to OpenAI. Check the backend connection and try again.');
      }
      if (!response.ok) throw await openAIResponseError(response, model, apiKey);
      const result = responseShape.safeParse(await response.json());
      if (!result.success) throw new GenerationError(502, 'OpenAI returned an invalid response.');
      if (result.data.status !== 'completed') throw new GenerationError(502, 'OpenAI did not finish the design. Try a simpler brief.');
      const content = result.data.output.filter(({ type }) => type === 'message').flatMap((item) => item.content ?? []);
      if (content.some(({ type }) => type === 'refusal')) {
        throw new GenerationError(422, 'OpenAI declined this brief. Revise the prompt and try again.');
      }
      const text = content.find((item) => item.type === 'output_text')?.text;
      if (!text) throw new GenerationError(502, 'OpenAI returned no design data.');
      try {
        // Strict structured outputs express optional frame fills as null.
        return JSON.parse(text, (key, value) => key === 'fill' && value === null ? undefined : value) as unknown;
      } catch {
        throw new GenerationError(502, 'OpenAI returned unreadable design data.');
      }
    },
  };
}
