import { heroSchema } from './structured-schema.ts';
import type { z } from '../src/schema/validation.ts';

type Schema = z.core.JSONSchema.BaseSchema;

function supportedSchema(schema: Schema | boolean): Schema {
  if (typeof schema === 'boolean') throw new Error('Unexpected boolean schema.');
  // Renderer validation enforces these bounds after generation. Compiling
  // numeric matchers and long arrays inside the grammar costs serving states.
  const {
    minLength: _min, maxLength: _max, pattern: _pattern, minimum: _minimum, maximum: _maximum,
    maxItems: _maxItems, properties, anyOf, items, ...rest
  } = schema;
  return {
    ...rest,
    ...(properties && { properties: Object.fromEntries(Object.entries(properties).map(
      ([key, value]) => [key, supportedSchema(value)],
    )) }),
    ...(anyOf && { anyOf: anyOf.map(supportedSchema) }),
    ...(items && !Array.isArray(items) && { items: supportedSchema(items) }),
  };
}

function withChildren(frame: Schema, children: string): Schema {
  return {
    ...frame,
    properties: { ...frame.properties, children: { type: 'array', items: { $ref: `#/$defs/${children}` } } },
  };
}

// Keep the provider schema acyclic. The deepest level contains leaf nodes.
const definition = heroSchema.$defs.node.anyOf;
const definitions: Record<string, Schema> = {
  leaf: { anyOf: definition.slice(1).map(supportedSchema) },
};
let children = 'leaf';
for (let depth = 5; depth >= 2; depth--) {
  const name = `node${depth}`;
  definitions[name] = {
    anyOf: [
      { $ref: '#/$defs/leaf' },
      withChildren(supportedSchema(heroSchema.$defs.frame), children),
    ],
  };
  children = name;
}

const { $defs: _originalDefinitions, ...document } = heroSchema;
const schema = supportedSchema(document);
export const geminiHeroSchema = {
  ...schema,
  properties: { ...schema.properties, root: withChildren(supportedSchema(document.properties.root), children) },
  $defs: definitions,
};
