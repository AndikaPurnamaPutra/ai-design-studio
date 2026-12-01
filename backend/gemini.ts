import { setTimeout as delay } from 'node:timers/promises';
import { ApiError, GoogleGenAI, type GenerateContentParameters, type GenerateContentResponse } from '@google/genai';
import { z } from '../src/schema/validation.ts';
import { geminiHeroSchema } from './gemini-schema.ts';
import { designInstructions } from './prompt.ts';
import { GenerationError, type DesignProvider } from './provider.ts';

type GenerateContent = (request: GenerateContentParameters) => Promise<GenerateContentResponse>;

const retryDelaysMs = [500, 1000] as const;
const errorDetails = z.object({ error: z.object({
  code: z.union([z.number(), z.string()]).optional(),
  status: z.string().optional(),
  message: z.string().optional(),
}) });

function logFailure(error: unknown, apiKey: string, model: string, attempt: number, started: number, retryDelayMs?: number) {
  const apiError = error instanceof ApiError ? error : undefined;
  let detail: z.infer<typeof errorDetails>['error'] | undefined;
  if (apiError) {
    try {
      const result = errorDetails.safeParse(JSON.parse(apiError.message));
      if (result.success) detail = result.data.error;
    } catch {
      // Plain-text SDK messages are still useful after redaction.
    }
  }
  function redact(value: string | undefined) {
    return value?.replaceAll(apiKey, '[redacted]').replace(/AIza[\w-]+/g, '[redacted]')
      .replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 600) ?? null;
  }
  console.warn('[design backend] Gemini request failed', {
    model: redact(model), attempt, durationMs: Math.round(performance.now() - started),
    httpStatus: apiError?.status ?? null,
    providerCode: typeof detail?.code === 'number' ? detail.code : redact(detail?.code),
    providerStatus: redact(detail?.status),
    message: redact(detail?.message ?? (error instanceof Error ? error.message : undefined)),
    retryDelayMs: retryDelayMs ?? null,
  });
}

async function requestWithBackoff(
  generate: GenerateContent, request: GenerateContentParameters, apiKey: string, signal: AbortSignal,
) {
  for (let attempt = 1; ; attempt++) {
    signal.throwIfAborted();
    const started = performance.now();
    try {
      const response = await generate(request);
      signal.throwIfAborted();
      return response;
    } catch (error) {
      const retryDelay = !signal.aborted && error instanceof ApiError && error.status === 503
        ? retryDelaysMs[attempt - 1] : undefined;
      logFailure(error, apiKey, request.model, attempt, started, retryDelay);
      if (retryDelay === undefined) throw error;
      await delay(retryDelay, undefined, { signal });
    }
  }
}

function geminiError(error: unknown, signal: AbortSignal): GenerationError {
  if (signal.aborted || (error instanceof Error && ['AbortError', 'TimeoutError'].includes(error.name))) {
    return new GenerationError(504, 'The Gemini request timed out or was canceled. Try again.');
  }
  if (error instanceof ApiError) {
    switch (error.status) {
      case 429:
        if (/per.?day|daily|billing|\blimit:\s*0\b/i.test(error.message)) {
          return new GenerationError(429, 'Gemini project quota is exhausted or unavailable. Check the project’s free-tier limits in Google AI Studio and wait for the quota to reset if applicable.');
        }
        return new GenerationError(429, 'Gemini hit a rate or quota limit. Check the project’s limits in Google AI Studio. If it is a per-minute limit, wait before trying again.');
      case 401:
      case 403:
        return new GenerationError(502, 'Gemini denied access. Check GEMINI_API_KEY and the project’s Gemini API access.');
      case 400:
        if (/schema.*(?:too many states|too complex)/i.test(error.message)) {
          return new GenerationError(502, 'Gemini rejected the structured design schema as too complex (HTTP 400). Check the backend diagnostics.');
        }
        return new GenerationError(502, 'Gemini rejected the generation request (HTTP 400). Check the backend diagnostics.');
      case 404:
        return new GenerationError(502, 'Gemini rejected the request. Verify GEMINI_MODEL and its structured-output support in Google AI Studio.');
      case 408:
      case 504:
        return new GenerationError(504, 'The Gemini request timed out. Try again.');
      case 503:
        return new GenerationError(502, 'Gemini is temporarily unavailable (HTTP 503). Wait before trying again. If it persists, check the backend diagnostics.');
    }
  }
  return new GenerationError(502, 'Could not complete the Gemini request. Check the backend connection and try again.');
}

export function geminiProvider(apiKey: string, model: string, generateContent?: GenerateContent): DesignProvider {
  const client = apiKey && !generateContent
    ? new GoogleGenAI({ apiKey, vertexai: false, httpOptions: { retryOptions: { attempts: 1 } } })
    : undefined;

  return {
    async generate(brief, signal) {
      if (!apiKey) throw new GenerationError(503, 'Set GEMINI_API_KEY in .env and restart the backend.');
      let response: GenerateContentResponse;
      try {
        const request: GenerateContentParameters = {
          model, contents: JSON.stringify(brief),
          config: {
            systemInstruction: designInstructions,
            responseMimeType: 'application/json',
            responseJsonSchema: geminiHeroSchema,
            maxOutputTokens: 8000,
            abortSignal: signal,
          },
        };
        const generate = generateContent ?? ((input) => client!.models.generateContent(input));
        response = await requestWithBackoff(generate, request, apiKey, signal);
      } catch (error) {
        throw geminiError(error, signal);
      }

      const finish = response.candidates?.[0]?.finishReason;
      if (finish === 'MAX_TOKENS') throw new GenerationError(502, 'Gemini ran out of output tokens. Try a simpler brief.');
      if (response.promptFeedback?.blockReason || finish === 'SAFETY') {
        throw new GenerationError(422, 'Gemini blocked this brief. Revise it and try again.');
      }
      const text = response.text;
      if (!text?.trim() || (finish && finish !== 'STOP')) {
        throw new GenerationError(502, 'Gemini returned no complete design. Try again.');
      }
      try {
        return JSON.parse(text, (key, value) => key === 'fill' && value === null ? undefined : value) as unknown;
      } catch {
        throw new GenerationError(502, 'Gemini returned invalid design JSON. Try again.');
      }
    },
  };
}
