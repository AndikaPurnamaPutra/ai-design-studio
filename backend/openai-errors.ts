import { z } from '../src/schema/validation.ts';
import { GenerationError } from './provider.ts';

const errorEnvelope = z.object({ error: z.object({
  code: z.string().nullish(),
  type: z.string().nullish(),
  message: z.string().nullish(),
}) });

function retryHint(header: string | null): string {
  if (header && /^\d{1,9}$/.test(header)) {
    const seconds = Number(header);
    return ` Wait at least ${seconds} ${seconds === 1 ? 'second' : 'seconds'} before trying again.`;
  }
  if (header && /^[A-Z][a-z]{2}, \d{2} [A-Z][a-z]{2} \d{4} \d{2}:\d{2}:\d{2} GMT$/.test(header)
    && Number.isFinite(Date.parse(header))) {
    return ` Try again after ${header}.`;
  }
  return ' Wait briefly before trying again.';
}

export async function openAIResponseError(response: Response, model: string, apiKey: string) {
  function redact(value: string | null | undefined): string | null {
    return value?.replaceAll(apiKey, '[redacted]')
      .replace(/\bsk-[^\s"'<>]+/gi, '[redacted]')
      .replace(/[\u0000-\u001f\u007f]/g, ' ')
      .slice(0, 1000) ?? null;
  }

  const parsed = errorEnvelope.safeParse(await response.json().catch(() => undefined));
  const error = parsed.success ? parsed.data.error : undefined;
  const code = error?.code;
  const type = error?.type;
  const retryAfter = redact(response.headers.get('retry-after'));
  console.warn('[design backend] OpenAI request failed', {
    status: response.status, code: redact(code), type: redact(type), message: redact(error?.message),
    model: redact(model), retryAfter, requestId: redact(response.headers.get('x-request-id')),
  });

  if (response.status === 429) {
    switch (code) {
      case 'credit_balance_exhausted':
        return new GenerationError(429, 'Your OpenAI API organization has no prepaid credits left. Add credits in API Billing before trying again.');
      case 'organization_spend_limit_exceeded':
        return new GenerationError(429, 'Your OpenAI API organization reached its spend limit. Ask the organization owner to adjust the limit or wait for it to reset.');
      case 'billing_hard_limit_reached':
        return new GenerationError(429, 'Your OpenAI API account reached a billing hard limit. Check the enforced spending limits in the API dashboard before trying again.');
      case 'project_spend_limit_exceeded':
        return new GenerationError(429, 'Your OpenAI API project reached its spend limit. Ask the project owner to adjust the limit or wait for it to reset.');
      case 'organization_usage_limit_exceeded':
        return new GenerationError(429, 'Your OpenAI API organization reached its approved usage limit. Request a higher limit in the API dashboard or contact OpenAI Support.');
    }
    if (code === 'insufficient_quota' || code === 'usage_limit_exceeded' || type === 'insufficient_quota') {
      return new GenerationError(429, 'Your OpenAI API account has insufficient quota. Check billing, available credits, and usage limits for the organization and project tied to the backend key.');
    }
    if (code === 'rate_limit_exceeded' || code === 'slow_down' || type === 'rate_limit_error') {
      return new GenerationError(429, 'OpenAI temporarily limited the request rate.' + retryHint(retryAfter));
    }
    return new GenerationError(429, 'OpenAI returned HTTP 429 without a recognized cause. Check the backend console for details before trying again.');
  }
  if (response.status === 401 || response.status === 403) {
    return new GenerationError(502, 'OpenAI rejected the backend credentials or model access.');
  }
  return new GenerationError(502, 'OpenAI could not generate a design. Check the backend console and model configuration.');
}
