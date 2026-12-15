import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from '../src/schema/validation.ts';
import { validateDesign } from '../src/schema/design.ts';
import { fontQuery, fontQueryFields } from '../src/schema/fonts.ts';
import { DEFAULT_PREVIEW_EDGE, MAX_PREVIEW_BYTES, previewEdge } from '../src/bridge.ts';
import { compileBlueprint } from './blueprint.ts';
import { blueprintExample, guidance } from './guidelines.ts';
import { KNOWLEDGE_MODULES, knowledge, knowledgeIndex } from './knowledge.ts';
import { DEFAULT_LIBRARY, getDesignReferences, loadLibrary, MAX_K } from './references.ts';
import { importReference, referenceImport } from './reference-import.ts';
import { resolveDesignIcons } from './icons.ts';
import { editList, inspectQuery, MAX_EDITS } from '../src/schema/canvas.ts';
import { blueprintQuery, MAX_SOURCE_CHARS } from '../src/schema/stored.ts';
import { assetPreview, assetQuery, DEFAULT_ASSETS, importImage, importMetadata, loadAssets, MAX_ASSET_K, resolveDesignAssets, searchAssets } from './assets.ts';
import type { BridgePort } from './session.ts';

const text = (value: object) => ({ content: [{ type: 'text' as const, text: JSON.stringify(value) }] });

export function createMcp(broker: BridgePort, options: { library?: URL; assets?: URL } = {}) {
  const assets = () => loadAssets(options.assets);
  const server = new McpServer({ name: 'ai-design-studio', version: '0.2.0' });
  server.registerTool('get_connection_status', {
    description: 'Check the approved Figma session or get an approval code. Share the code only with the person connecting. Set details for bridge diagnostics.',
    inputSchema: { details: z.boolean().optional() },
    annotations: { readOnlyHint: true },
  }, async ({ details }) => text(await broker.status(details ?? false)));

  server.registerTool('get_design_guidelines', {
    description: 'Get the Blueprint quick reference, or one module. Use index to list design-knowledge modules and when to load them.',
    inputSchema: { module: z.enum(['quick', 'layout', 'schema', 'examples', 'index', ...KNOWLEDGE_MODULES]).optional() },
  }, ({ module = 'quick' }) => {
    if (module === 'examples') return text({ blueprint: blueprintExample });
    if (module === 'index') return text({ modules: knowledgeIndex });
    if (module === 'quick' || module === 'layout' || module === 'schema') return text({ guidance: guidance[module] });
    return text({ module, text: knowledge.get(module)!.text });
  });

  // Read-only and local: never touches the bridge, so it needs no Figma approval. Callers pass only a brief.
  server.registerTool('get_design_references', {
    description: 'Get up to k (default 3) relevant visual-reference principles and the matching taste mode for a design brief. Call once per design task.',
    inputSchema: { brief: z.string().min(3).max(600), k: z.number().int().min(1).max(MAX_K).optional() },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, ({ brief, k }) => text(getDesignReferences({ brief, k }, loadLibrary(options.library))));

  // Read-only and local like references. Returns IDs and compact metadata, never paths or bytes.
  server.registerTool('search_assets', {
    description: 'Find licensed local images by subject, mood and art direction; aspect is width/height. Use returned IDs as image asset.',
    inputSchema: { ...assetQuery.shape, k: z.number().int().min(1).max(MAX_ASSET_K).optional() },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, (args) => text(searchAssets(args, assets())));

  server.registerTool('get_asset_preview', {
    description: 'Preview one asset when metadata cannot settle crop or mood.',
    inputSchema: { id: z.string().regex(/^asset-[0-9a-f]{12}$/) },
    annotations: { readOnlyHint: true, openWorldHint: false },
  }, ({ id }) => {
    const { mimeType, data, entry } = assetPreview(id, assets());
    return { content: [{ type: 'image', mimeType, data }], structuredContent: { id, size: `${entry.width}x${entry.height}` } };
  });

  server.registerTool('get_available_fonts', {
    description: 'Use families for exact names, prefix for search, or checks for exact family/style availability. Limit applies to prefix only.',
    inputSchema: fontQueryFields,
    annotations: { readOnlyHint: true },
  }, async (args, { signal }) => text((await broker.execute({ type: 'get_available_fonts', query: fontQuery.parse(args) }, signal)).output));

  server.registerTool('create_design', {
    description: 'Render native editable layers on the approved page. Supply either a v1 blueprint or a legacy v0.1 design. Set appendTo to a section or root ID from this session to insert the design directly below it, or to a pageId to add it at the end of the page, or replace to a section or root ID from this session to swap it in place (same position; the old one is removed only after the new one renders). The blueprint is kept on the new root for get_blueprint.',
    inputSchema: {
      appendTo: z.string().min(1).max(80).optional(),
      replace: z.string().min(1).max(80).optional(),
      blueprint: z.record(z.string(), z.unknown()).optional(),
      design: z.record(z.string(), z.unknown()).optional(),
    },
    annotations: { destructiveHint: false, idempotentHint: false },
  }, async ({ blueprint, design, appendTo, replace }, { signal }) => {
    if ((blueprint === undefined) === (design === undefined)) throw new Error('Supply exactly one of blueprint or design.');
    if (appendTo && replace) throw new Error('Use either appendTo or replace, not both.');
    const compiled = blueprint === undefined ? validateDesign(design) : compileBlueprint(blueprint);
    const { design: validated, images } = resolveDesignAssets(compiled, assets);
    const icons = resolveDesignIcons(validated);
    // The source as sent, so get_blueprint can return it later; too large a source is simply not kept.
    const json = JSON.stringify(blueprint ?? design);
    const source = json.length <= MAX_SOURCE_CHARS ? { kind: blueprint === undefined ? 'design' as const : 'blueprint' as const, json } : undefined;
    const result = await broker.execute({ type: 'create_design', design: validated, ...(images ? { images } : {}), ...(icons ? { icons } : {}), ...(appendTo ? { appendTo } : {}), ...(replace ? { replace } : {}), ...(source ? { source } : {}) }, signal);
    if (!source && result.type === 'create_design') {
      return text({ ...result.output, warnings: [...(result.output.warnings ?? []), 'The blueprint is too large to keep on the layer; get_blueprint will not find it.'] });
    }
    return text(result.output);
  });

  server.registerTool('inspect_design', {
    description: 'Read the approved page: no nodeId lists top-level frames; a nodeId returns its compact layer tree (depth 1-6, default 3). owned marks layers editable with edit_design.',
    inputSchema: inspectQuery.shape,
    annotations: { readOnlyHint: true },
  }, async (args, { signal }) => text((await broker.execute({ type: 'inspect_design', query: inspectQuery.parse(args) }, signal)).output));

  server.registerTool('edit_design', {
    description: 'Apply typed edits to layers created in this session: text, fill, opacity, fontSize, move (absolute or top-level only), resize, rename, remove, grid (layout guide: columns, gutter, margin, baseline; columns 0 removes), layout (Auto Layout gap, pad as one value or [top,right,bottom,left], align start|center|end, justify start|center|end|space-between), order (index among siblings, 0 first), radius (one value or [tl,tr,br,bl]), stroke (color, opacity, weight as one value or [t,r,b,l], align inside|center|outside; weight 0 removes), recolor (every vector shape of an icon or vector group). All-or-nothing; inspect_design first.',
    // A flat advertised shape keeps discovery small; each edit is then validated per operation by editList.
    inputSchema: {
      edits: z.array(z.object({
        op: z.enum(['text', 'fill', 'opacity', 'fontSize', 'move', 'resize', 'rename', 'remove', 'grid', 'layout', 'order', 'radius', 'stroke', 'recolor']), id: z.string().max(80),
        text: z.string().optional(), color: z.string().optional(), opacity: z.number().optional(), value: z.number().optional(),
        size: z.number().optional(), x: z.number().optional(), y: z.number().optional(),
        width: z.number().optional(), height: z.number().optional(), name: z.string().optional(),
        columns: z.number().optional(), gutter: z.number().optional(), margin: z.number().optional(), baseline: z.number().optional(),
        gap: z.number().optional(), pad: z.union([z.number(), z.array(z.number())]).optional(),
        align: z.string().optional(), justify: z.string().optional(), index: z.number().optional(),
        radius: z.union([z.number(), z.array(z.number())]).optional(), weight: z.union([z.number(), z.array(z.number())]).optional(),
      })).min(1).max(MAX_EDITS),
    },
    annotations: { destructiveHint: true, idempotentHint: false },
  }, async ({ edits }, { signal }) => {
    const checked = editList.parse(edits.map((edit) => Object.fromEntries(Object.entries(edit).filter(([, v]) => v !== undefined))));
    return text((await broker.execute({ type: 'edit_design', edits: checked }, signal)).output);
  });

  server.registerTool('get_blueprint', {
    description: 'Get the blueprint a session section or root was rendered from, plus the edit_design changes made to it since (in order, each with the layer path from the section). Start a rebuild from this: apply the logged edits to the blueprint, then create_design with replace. Changes made by hand in Figma are not logged; inspect_design shows the current layers.',
    inputSchema: blueprintQuery.shape,
    annotations: { readOnlyHint: true },
  }, async (args, { signal }) => {
    const result = await broker.execute({ type: 'get_blueprint', query: blueprintQuery.parse(args) }, signal);
    if (result.type !== 'get_blueprint') throw new Error('Unexpected blueprint response.');
    const { source, ...rest } = result.output;
    let parsed: unknown;
    try { parsed = JSON.parse(source); } catch { throw new Error('The stored blueprint is not valid JSON.'); }
    return text({ ...rest, [rest.kind]: parsed });
  });

  server.registerTool('import_canvas_image', {
    description: 'Save the image layer the user has selected on the approved page (for example, one placed by the Lummi plugin) into the local asset library. Give an honest title, source, licence and subjects; returns the asset ID and a preview.',
    inputSchema: importMetadata.shape,
    annotations: { destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, async (args, { signal }) => {
    const meta = importMetadata.parse(args);
    const result = await broker.execute({ type: 'import_canvas_image' }, signal);
    if (result.type !== 'import_canvas_image') throw new Error('Unexpected import response.');
    const root = options.assets ?? DEFAULT_ASSETS;
    const saved = importImage(root, Buffer.from(result.output.data, 'base64'), meta);
    const { mimeType, data } = assetPreview(saved.id, loadAssets(root));
    return {
      content: [{ type: 'text', text: JSON.stringify({ ...saved, layer: result.output.name }) }, { type: 'image', mimeType, data }],
      structuredContent: { ...saved, layer: result.output.name },
    };
  });

  server.registerTool('import_canvas_reference', {
    description: 'Save the image layer the user has selected on the approved page (for example, a screenshot of a website they like) into the private design-library inbox as a visual reference. Give a short title. Returns the reference ID and its status; a new reference must then be analysed (design-library/README.md) before get_design_references uses it.',
    inputSchema: referenceImport.shape,
    annotations: { destructiveHint: false, idempotentHint: true, openWorldHint: false },
  }, async (args, { signal }) => {
    const meta = referenceImport.parse(args);
    const result = await broker.execute({ type: 'import_canvas_image' }, signal);
    if (result.type !== 'import_canvas_image') throw new Error('Unexpected import response.');
    const saved = importReference(options.library ?? DEFAULT_LIBRARY, Buffer.from(result.output.data, 'base64'), meta);
    const output = { ...saved, layer: result.output.name };
    return { content: [{ type: 'text', text: JSON.stringify(output) }], structuredContent: output };
  });

  server.registerTool('export_design_preview', {
    description: 'Export an owned frame as PNG. Defaults to 720 px on the longest edge.',
    inputSchema: { nodeId: z.string().min(1).max(80), maxEdge: previewEdge.optional() },
    annotations: { readOnlyHint: true },
  }, async ({ nodeId, maxEdge }, { signal }) => {
    const result = await broker.execute({ type: 'export_design_preview', nodeId, maxEdge }, signal);
    if (result.type !== 'export_design_preview' || result.output.nodeId !== nodeId) throw new Error('Unexpected preview response.');
    const data = result.output.png;
    const png = Buffer.from(data, 'base64');
    if (png.length < 33 || png.length > MAX_PREVIEW_BYTES
      || png.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a'
      || png.readUInt32BE(8) !== 13 || png.toString('ascii', 12, 16) !== 'IHDR') {
      throw new Error('Figma returned an invalid PNG preview.');
    }
    const width = png.readUInt32BE(16);
    const height = png.readUInt32BE(20);
    if (!width || !height || Math.max(width, height) > (maxEdge ?? DEFAULT_PREVIEW_EDGE)) {
      throw new Error('Figma returned a preview outside the requested dimensions.');
    }
    return { content: [{ type: 'image', mimeType: 'image/png', data }], structuredContent: { width, height, bytes: png.length } };
  });
  return server;
}
