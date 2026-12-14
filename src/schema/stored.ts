// A section's stored source blueprint and the typed edits applied to it since (see src/main/stored-blueprint.ts).
import { editOp } from './canvas.ts';
import { z } from './validation.ts';

/** Kept below Figma's per-layer plugin-data budget together with the edit log. */
export const MAX_SOURCE_CHARS = 70_000;
export const MAX_EDIT_LOG = 100;
export const MAX_EDIT_LOG_CHARS = 20_000;

const nodeId = z.string().min(1).max(80);
export const sourceInput = z.strictObject({ kind: z.enum(['blueprint', 'design']), json: z.string().min(2).max(MAX_SOURCE_CHARS) });
export const blueprintQuery = z.strictObject({ nodeId });
const entry = z.strictObject({ at: z.string().max(40), path: z.string().max(1000), op: editOp });
export const blueprintRecord = z.strictObject({
  nodeId, name: z.string().max(200), kind: z.enum(['blueprint', 'design']),
  source: z.string().max(MAX_SOURCE_CHARS), savedAt: z.string().max(40),
  edits: z.array(entry).max(MAX_EDIT_LOG),
});
export type EditLogEntry = z.infer<typeof entry>;
export type BlueprintRecord = z.infer<typeof blueprintRecord>;
