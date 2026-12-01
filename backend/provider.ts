import type { GenerationBrief } from '../src/schema/generation.ts';

export interface DesignProvider {
  /** Return a candidate with project, tokens and root fields. The server validates it. */
  generate(brief: GenerationBrief, signal: AbortSignal): Promise<unknown>;
}

export class GenerationError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}
