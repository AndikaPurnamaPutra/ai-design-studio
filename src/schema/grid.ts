// Layout guides: Figma layout grids (columns, optional baseline) on frames. Shared by schema, renderer and edits.
import { z } from './validation.ts';

export const layoutGrid = z.strictObject({
  columns: z.number().int().min(1).max(24),
  gutter: z.number().min(0).max(200),
  margin: z.number().min(0).max(400),
  // Optional square baseline grid in pixels (e.g. 8).
  baseline: z.number().int().min(2).max(64).optional(),
});
export type LayoutGridSpec = z.infer<typeof layoutGrid>;

/** Figma layout grids for a spec: stretched columns (soft red, like Figma's default) and an optional baseline. */
export function layoutGrids(spec: LayoutGridSpec) {
  const grids: object[] = [{
    pattern: 'COLUMNS', alignment: 'STRETCH', count: spec.columns, gutterSize: spec.gutter, offset: spec.margin,
    visible: true, color: { r: 1, g: 0.25, b: 0.25, a: 0.1 },
  }];
  if (spec.baseline) grids.push({ pattern: 'GRID', sectionSize: spec.baseline, visible: true, color: { r: 0.2, g: 0.5, b: 1, a: 0.08 } });
  return grids;
}

/** A warning when a grid gives fractional columns at this frame width (designers expect whole pixels). */
export function gridWarning(name: string, width: number, spec: LayoutGridSpec): string | undefined {
  const column = (width - 2 * spec.margin - (spec.columns - 1) * spec.gutter) / spec.columns;
  if (column <= 0) return `Layout guide on "${name}": the margins and gutters leave no room for ${spec.columns} columns.`;
  if (Math.abs(column - Math.round(column)) > 0.001) {
    return `Layout guide on "${name}": columns are ${Math.round(column * 100) / 100} px; pick a preset with whole-pixel columns (grid knowledge module).`;
  }
  return undefined;
}
