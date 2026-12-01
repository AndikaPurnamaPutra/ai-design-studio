import { documentData, nodeData } from '../src/schema/design.ts';
import { z } from '../src/schema/validation.ts';

type Schema = z.core.JSONSchema.BaseSchema;

function strictSchema(schema: Schema | boolean): Schema {
  if (typeof schema === 'boolean') throw new Error('Unexpected boolean schema.');
  const { $schema, oneOf, anyOf, properties, items, ...rest } = schema;
  const variants = oneOf ?? anyOf;
  if (variants) return { ...rest, anyOf: variants.map(strictSchema) };
  if (properties) {
    return {
      ...rest, type: 'object', additionalProperties: false,
      required: Object.keys(properties),
      properties: Object.fromEntries(Object.entries(properties).map(([key, child]) => [key, strictSchema(child)])),
    };
  }
  if (items && !Array.isArray(items)) return { ...rest, items: strictSchema(items) };
  const { const: literal, default: _default, ...keywords } = rest;
  return literal === undefined ? keywords : { ...keywords, enum: [literal] };
}

// Provider adapters keep the original POC contract; POC 04B styling fields stay Blueprint/MCP-only.
const styling = ['opacity', 'minWidth', 'maxWidth', 'minHeight', 'maxHeight', 'radius', 'stroke', 'clip', 'wrap', 'wrapGap',
  'letterSpacing', 'textCase', 'textAlign', 'textAlignVertical', 'position', 'runs', 'fillOpacity', 'gradient', 'backgroundBlur', 'rotation', 'grid', 'component'];
const original = <T extends z.ZodObject>(schema: T) =>
  schema.omit(Object.fromEntries(styling.filter((key) => key in schema.shape).map((key) => [key, true])) as never) as T;
const [rawFrame, ...rawLeaves] = nodeData.options;
const frame = original(rawFrame);
// Provider adapters keep their original node set; icons are MCP-only.
const leaves = rawLeaves.filter((leaf) => leaf.shape.type.value !== 'icon').map(original);
const frameSchema = strictSchema(z.toJSONSchema(frame.extend({
  fill: frame.shape.fill.unwrap().nullable(),
  align: frame.shape.align.removeDefault(),
  justify: frame.shape.justify.removeDefault(),
})));
frameSchema.properties!.children = { type: 'array', items: { $ref: '#/$defs/node' } };

// The root is a frame at desktop width. Nested frames retain every sizing mode.
const rootSchema: Schema = {
  ...frameSchema,
  properties: {
    ...frameSchema.properties!,
    width: {
      type: 'object', additionalProperties: false, required: ['mode', 'value'],
      properties: { mode: { type: 'string', enum: ['fixed'] }, value: { type: 'number', enum: [1440] } },
    },
  },
};
const metadata = strictSchema(z.toJSONSchema(documentData.pick({ project: true, tokens: true })));
export const heroSchema = {
  ...metadata,
  properties: { ...metadata.properties, root: rootSchema },
  required: [...metadata.required!, 'root'],
  $defs: {
    frame: frameSchema,
    node: { anyOf: [{ $ref: '#/$defs/frame' }, ...leaves.map((leaf) => strictSchema(z.toJSONSchema(leaf)))] },
  },
};
