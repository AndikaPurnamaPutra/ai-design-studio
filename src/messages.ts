import { generationBrief } from './schema/generation.ts';
import { z } from './schema/validation.ts';

export const requestEnvelope = z.object({ requestId: z.number().int().positive() });

export const generateRequest = z.discriminatedUnion('type', [
  z.strictObject({ ...requestEnvelope.shape, type: z.literal('generate-forma') }),
  z.strictObject({ ...requestEnvelope.shape, type: z.literal('generate-design'), brief: generationBrief }),
]);

export const progressMessage = z.strictObject({
  ...requestEnvelope.shape, type: z.literal('progress'), stage: z.enum(['generating', 'rendering']),
});

export const statusMessage = z.discriminatedUnion('type', [
  z.strictObject({ ...requestEnvelope.shape, type: z.literal('success'), warnings: z.array(z.string()) }),
  z.strictObject({ ...requestEnvelope.shape, type: z.literal('error'), message: z.string() }),
]);

export type PluginStatus = z.infer<typeof statusMessage>;
export type PluginRequest = z.input<typeof generateRequest>;
export type PluginProgress = z.infer<typeof progressMessage>;
