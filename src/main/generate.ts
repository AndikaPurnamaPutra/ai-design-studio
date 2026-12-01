import { GENERATION_URL, generationFailure, validateHero, type GenerationBrief } from '../schema/generation';

export async function fetchHero(brief: GenerationBrief) {
  let timer: number | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('The local backend timed out. Try again.')), 100_000);
  });

  async function request() {
    let response: FetchResponse;
    try {
      response = await fetch(GENERATION_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(brief),
        redirect: 'error',
      });
    } catch {
      throw new Error('Could not reach the local backend. Run npm run backend and try again.');
    }
    const data: unknown = await response.json().catch(() => undefined);
    if (!response.ok) {
      const failure = generationFailure.safeParse(data);
      throw new Error(failure.success ? failure.data.error : `The local backend returned HTTP ${response.status}.`);
    }
    try {
      return validateHero(data);
    } catch {
      throw new Error('The backend returned an invalid design. Try again.');
    }
  }

  try {
    return await Promise.race([request(), deadline]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
