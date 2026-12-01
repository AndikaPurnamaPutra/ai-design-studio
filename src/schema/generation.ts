import { validateDesign } from './design.ts';
import { z } from './validation.ts';

export const GENERATION_URL = 'http://localhost:3847/generate';
export const MAX_PROMPT = 3000;
export const MAX_DIRECTION = 1000;

export const generationBrief = z.strictObject({
  prompt: z.string().trim().min(1).max(MAX_PROMPT),
  direction: z.string().trim().max(MAX_DIRECTION).optional(),
});
export type GenerationBrief = z.infer<typeof generationBrief>;

export const generationFailure = z.object({ error: z.string().min(1).max(300) });

export function validateHero(input: unknown) {
  const design = validateDesign(input);
  if (design.root.width.mode !== 'fixed' || design.root.width.value !== 1440) {
    throw new Error('The hero must have a fixed width of 1440 px.');
  }
  if (design.assets.some(({ id }) => id !== 'placeholder')) {
    throw new Error('Only the bundled placeholder is available.');
  }
  return design;
}
