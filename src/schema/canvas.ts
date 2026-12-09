// Canvas reading and structured editing (shared by the MCP server, the bridge and the plugin).
// Edits are typed operations validated on both sides; no generated code is ever executed.
import { z } from './validation.ts';

export const MAX_INSPECT_NODES = 160;
export const MAX_INSPECT_DEPTH = 6;
export const MAX_TEXT_PREVIEW = 160;
export const MAX_EDITS = 40;

const nodeId = z.string().min(1).max(80);
const hex = z.string().regex(/^#[0-9A-Fa-f]{6}$/);

export const inspectQuery = z.strictObject({
  nodeId: nodeId.optional(),
  depth: z.number().int().min(1).max(MAX_INSPECT_DEPTH).optional(),
});

export type InspectedNode = {
  id: string; type: string; name: string; x: number; y: number; w: number; h: number; owned?: boolean;
  layout?: { mode: 'H' | 'V'; gap: number; pad: [number, number, number, number]; wrap?: boolean; align?: 'center' | 'end' | 'baseline'; justify?: 'center' | 'end' | 'space-between' };
  absolute?: boolean; fill?: string; radius?: number | [number, number, number, number]; stroke?: string; opacity?: number; clip?: boolean; hidden?: boolean;
  text?: { chars: string; font: string; size: number | 'mixed' };
  children?: InspectedNode[]; more?: number;
};

const num = z.number().finite().min(-100_000).max(100_000);
export const inspectedNode: z.ZodType<InspectedNode> = z.lazy(() => z.strictObject({
  id: nodeId, type: z.string().max(40), name: z.string().max(100), x: num, y: num, w: num, h: num,
  owned: z.boolean().optional(),
  layout: z.strictObject({
    mode: z.enum(['H', 'V']), gap: num, pad: z.tuple([num, num, num, num]), wrap: z.boolean().optional(),
    align: z.enum(['center', 'end', 'baseline']).optional(), justify: z.enum(['center', 'end', 'space-between']).optional(),
  }).optional(),
  absolute: z.boolean().optional(),
  fill: z.string().max(40).optional(), radius: z.union([num, z.tuple([num, num, num, num])]).optional(),
  stroke: z.string().max(80).optional(), opacity: z.number().min(0).max(1).optional(),
  clip: z.boolean().optional(), hidden: z.boolean().optional(),
  text: z.strictObject({ chars: z.string().max(MAX_TEXT_PREVIEW + 1), font: z.string().max(120), size: z.union([num, z.literal('mixed')]) }).optional(),
  children: z.array(inspectedNode).max(MAX_INSPECT_NODES).optional(),
  more: z.number().int().min(0).optional(),
}));

export const inspectResult = z.strictObject({
  page: z.string().max(200),
  frames: z.array(inspectedNode).max(MAX_INSPECT_NODES).optional(),
  node: inspectedNode.optional(),
  truncated: z.boolean().optional(),
});

const pad = z.number().min(0).max(1000);
const corner = z.number().min(0).max(1000);
const weight = z.number().min(0).max(100);

export const editOp = z.discriminatedUnion('op', [
  z.strictObject({ op: z.literal('text'), id: nodeId, text: z.string().min(1).max(4000) }),
  z.strictObject({ op: z.literal('fill'), id: nodeId, color: hex, opacity: z.number().min(0).max(1).optional() }),
  z.strictObject({ op: z.literal('opacity'), id: nodeId, value: z.number().min(0).max(1) }),
  z.strictObject({ op: z.literal('fontSize'), id: nodeId, size: z.number().min(1).max(1000) }),
  z.strictObject({ op: z.literal('move'), id: nodeId, x: num, y: num }),
  z.strictObject({ op: z.literal('resize'), id: nodeId, width: z.number().min(1).max(10_000).optional(), height: z.number().min(1).max(10_000).optional() })
    .refine((o) => o.width !== undefined || o.height !== undefined, 'resize needs width or height'),
  z.strictObject({ op: z.literal('rename'), id: nodeId, name: z.string().trim().min(1).max(100) }),
  z.strictObject({ op: z.literal('remove'), id: nodeId }),
  // Layout guide on a frame; columns 0 removes every layout grid.
  // Auto Layout spacing and alignment, the same words as the blueprint (pad is one value or [top, right, bottom, left]).
  z.strictObject({
    op: z.literal('layout'), id: nodeId, gap: z.number().min(0).max(1000).optional(), pad: z.union([pad, z.tuple([pad, pad, pad, pad])]).optional(),
    align: z.enum(['start', 'center', 'end']).optional(), justify: z.enum(['start', 'center', 'end', 'space-between']).optional(),
  }).refine((o) => o.gap !== undefined || o.pad !== undefined || o.align !== undefined || o.justify !== undefined, 'layout needs gap, pad, align or justify'),
  // Move a layer to another position among its siblings (0 is first, the top of a vertical stack).
  z.strictObject({ op: z.literal('order'), id: nodeId, index: z.number().int().min(0).max(999) }),
  // One radius or [top-left, top-right, bottom-right, bottom-left].
  z.strictObject({ op: z.literal('radius'), id: nodeId, radius: z.union([corner, z.tuple([corner, corner, corner, corner])]) }),
  // Weight 0 removes the stroke; a layer without a stroke needs a color.
  z.strictObject({
    op: z.literal('stroke'), id: nodeId, color: hex.optional(), opacity: z.number().min(0).max(1).optional(),
    weight: z.union([weight, z.tuple([weight, weight, weight, weight])]).optional(), align: z.enum(['inside', 'center', 'outside']).optional(),
  }).refine((o) => o.color !== undefined || o.weight !== undefined || o.opacity !== undefined || o.align !== undefined, 'stroke needs color, weight, opacity or align'),
  // Recolour every shape of an icon or vector group (fills and strokes that are set).
  z.strictObject({ op: z.literal('recolor'), id: nodeId, color: hex, opacity: z.number().min(0).max(1).optional() }),
  z.strictObject({ op: z.literal('grid'), id: nodeId, columns: z.number().int().min(0).max(24), gutter: z.number().min(0).max(200).optional(), margin: z.number().min(0).max(400).optional(), baseline: z.number().int().min(2).max(64).optional() }),
]);
export type EditOp = z.infer<typeof editOp>;
export const editList = z.array(editOp).min(1).max(MAX_EDITS);

export const editResult = z.strictObject({
  applied: z.number().int().min(0).max(MAX_EDITS),
  warnings: z.array(z.string().max(300)).max(MAX_EDITS).optional(),
});
