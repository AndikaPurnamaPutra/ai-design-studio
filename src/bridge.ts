import { fontQuery, fontResult } from './schema/fonts.ts';
import { editList, editResult, inspectQuery, inspectResult } from './schema/canvas.ts';
import { blueprintQuery, blueprintRecord, sourceInput } from './schema/stored.ts';
import { ICON_KEY, MAX_DESIGN_ICONS, MAX_ICON_SVG } from './schema/icons.ts';
import { ASSET_ID, MAX_DESIGN_ASSETS, MAX_DESIGN_ASSET_BYTES, MAX_ENCODED_ASSET, MAX_ENCODED_IMPORT } from './schema/image.ts';
import { z } from './schema/validation.ts';

export const BRIDGE_URL = 'http://localhost:3848';
export const COMMAND_TIMEOUT_MS = 20_000;
/** How long one approval lets the plugin reconnect without a new code. */
export const RESUME_MS = 12 * 60 * 60 * 1000;
export const MAX_PREVIEW_BYTES = 1_500_000;
/** Largest /agent/execute body: a design plus its attached library images in base64. */
export const MAX_EXECUTE_BYTES = Math.ceil(MAX_DESIGN_ASSET_BYTES / 3) * 4 + 2_100_000;
/** Largest plugin /result body: an imported canvas image in base64 plus its envelope. */
export const MAX_RESULT_BYTES = MAX_ENCODED_IMPORT + 100_000;
export const DEFAULT_PREVIEW_EDGE = 720;
export const previewEdge = z.number().int().min(320).max(1440);

const id = z.uuid();
const token = z.string().regex(/^[0-9a-f]{32}$/);
const nodeId = z.string().min(1).max(80);
const name = z.string().min(1).max(200);
export const connectInput = z.strictObject({ code: token, document: name, page: name });
export const credentials = z.strictObject({ sessionId: id, token });
// The approval reply adds a resume token the plugin can use to reconnect without a new code.
export const approval = credentials.extend({ resume: token });
export const resumeInput = z.strictObject({ resume: token, document: name, page: name });
export const commandInput = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('get_available_fonts'), query: fontQuery }),
  z.strictObject({
    type: z.literal('create_design'), design: z.record(z.string(), z.unknown()),
    // Library image bytes resolved by the MCP server from asset IDs; never authored by the AI.
    images: z.record(z.string().regex(ASSET_ID), z.string().min(4).max(MAX_ENCODED_ASSET).regex(/^[A-Za-z0-9+/]+={0,2}$/))
      .refine((images) => Object.keys(images).length <= MAX_DESIGN_ASSETS, `At most ${MAX_DESIGN_ASSETS} images per design.`)
      .refine((images) => Object.values(images).reduce((sum, data) => sum + data.length * 3 / 4, 0) <= MAX_DESIGN_ASSET_BYTES, 'Design images exceed the byte budget.')
      .optional(),
    // Session frame to append below as a new section (see renderDesign).
    appendTo: nodeId.optional(),
    // Session frame or section to replace in place, after the new design renders (see renderDesign).
    replace: nodeId.optional(),
    // Phosphor SVG markup keyed by "name:weight", resolved by the MCP server from icon names.
    icons: z.record(z.string().regex(ICON_KEY), z.string().min(10).max(MAX_ICON_SVG))
      .refine((icons) => Object.keys(icons).length <= MAX_DESIGN_ICONS, `At most ${MAX_DESIGN_ICONS} icons per design.`)
      .optional(),
    // The blueprint (or legacy design) as the AI sent it, kept on the rendered root for get_blueprint.
    source: sourceInput.optional(),
  }),
  z.strictObject({ type: z.literal('export_design_preview'), nodeId, maxEdge: previewEdge.optional() }),
  z.strictObject({ type: z.literal('inspect_design'), query: inspectQuery }),
  z.strictObject({ type: z.literal('edit_design'), edits: editList }),
  z.strictObject({ type: z.literal('get_blueprint'), query: blueprintQuery }),
  // Takes no node ID: the plugin reads only the image the user has selected on the approved page.
  z.strictObject({ type: z.literal('import_canvas_image') }),
]);
export const commandEnvelope = z.strictObject({
  requestId: id, deadline: z.number().int(), command: commandInput,
});
export const pollReply = z.strictObject({ command: commandEnvelope.nullable() });
const outputs = {
  inspect_design: inspectResult,
  edit_design: editResult,
  get_blueprint: blueprintRecord,
  get_available_fonts: fontResult,
  create_design: z.strictObject({ nodeId, pageId: nodeId.optional(), warnings: z.array(z.string().max(300)).max(200).optional() }),
  export_design_preview: z.strictObject({
    nodeId,
    png: z.string().min(1).max(MAX_PREVIEW_BYTES * 4 / 3).regex(/^[A-Za-z0-9+/]+={0,2}$/),
  }),
  import_canvas_image: z.strictObject({
    name: z.string().max(200),
    data: z.string().min(4).max(MAX_ENCODED_IMPORT).regex(/^[A-Za-z0-9+/]+={0,2}$/),
  }),
};
export const commandResult = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('get_available_fonts'), output: outputs.get_available_fonts }),
  z.strictObject({ type: z.literal('create_design'), output: outputs.create_design }),
  z.strictObject({ type: z.literal('export_design_preview'), output: outputs.export_design_preview }),
  z.strictObject({ type: z.literal('inspect_design'), output: outputs.inspect_design }),
  z.strictObject({ type: z.literal('edit_design'), output: outputs.edit_design }),
  z.strictObject({ type: z.literal('get_blueprint'), output: outputs.get_blueprint }),
  z.strictObject({ type: z.literal('import_canvas_image'), output: outputs.import_canvas_image }),
  z.strictObject({ type: z.literal('error'), message: z.string().min(1).max(500) }),
]);
export const receipt = credentials.extend({ requestId: id });
export const resultInput = receipt.extend({ result: commandResult });
export const bridgeAction = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('bridge-connect'), code: token }),
  z.strictObject({ type: z.literal('bridge-disconnect') }),
  z.strictObject({ type: z.literal('bridge-status') }),
  z.strictObject({ type: z.literal('bridge-adopt') }),
  // Takes back frames the user handed over (top-level IDs from bridge-handed); the AI's own frames are never released.
  z.strictObject({ type: z.literal('bridge-release'), ids: z.array(nodeId).min(1).max(100) }),
]);
export const bridgeState = z.strictObject({
  type: z.literal('bridge-state'),
  status: z.enum(['disconnected', 'connecting', 'connected']),
  sessionId: id.optional(),
  page: name.optional(),
  activity: z.string().max(500).optional(),
  error: z.string().max(500).optional(),
  // false: the plugin runs without a manifest ID, so Figma cannot keep its token or frame list after it closes.
  persistent: z.boolean().optional(),
  // Shown in the plugin so the user sees what is shared: the file, how many frames the AI may edit, and
  // until when the plugin reconnects by itself (epoch ms).
  document: name.optional(),
  frames: z.number().int().min(0).max(100_000).optional(),
  // The layer the running (or last) command works on, named from the IDs in the command, never from the user's
  // selection; "selected" marks the one command that does use the selection (saving the selected image).
  target: z.strictObject({ name, rel: z.enum(['in', 'below', 'replacing', 'selected']) }).optional(),
  until: z.number().int().optional(),
});

// What is selected on the canvas, so the plugin can say what "Hand selection to AI" would hand over.
export const bridgeSelection = z.strictObject({
  type: z.literal('bridge-selection'),
  count: z.number().int().min(0).max(100_000),
  names: z.array(z.string().max(80)).max(3),
  // Selected frames the AI may already edit.
  owned: z.number().int().min(0).max(100_000),
  // Set when the selection cannot be handed over, in plain words.
  reason: z.string().max(200).optional(),
});

// The frames the user handed over, for the panel's list and Undo. Names only.
export const bridgeHanded = z.strictObject({
  type: z.literal('bridge-handed'),
  frames: z.array(z.strictObject({ id: nodeId, name: z.string().max(80) })).max(100),
  // The latest hand-over, which Undo takes back.
  last: z.array(nodeId).max(100),
});

export type BridgeAction = z.infer<typeof bridgeAction>;
export type BridgeHanded = z.infer<typeof bridgeHanded>;
export type BridgeSelection = z.infer<typeof bridgeSelection>;
export type BridgeState = z.infer<typeof bridgeState>;
export type BridgeCommand = z.infer<typeof commandInput>;
export type CommandEnvelope = z.infer<typeof commandEnvelope>;
export type BridgeCredentials = z.infer<typeof credentials>;
export type ResultInput = z.infer<typeof resultInput>;
