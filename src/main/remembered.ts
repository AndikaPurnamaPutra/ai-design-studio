// Which agent-created frames the plugin remembers across runs (pure: no Figma globals).

export const MAX_REMEMBERED = 200;

/** container: a page container; inPage: a section inside one. Both outlive single variants. */
export type Remembered = { id: string; name: string; container?: boolean; inPage?: boolean };

/**
 * Trims the remembered list to `max`, oldest first, but keeps page containers and their sections
 * before loose frames: a page built early must not be forgotten because many variants came after it.
 * The original order is preserved.
 */
export function keepRemembered(items: Remembered[], max = MAX_REMEMBERED): Remembered[] {
  const pinned = items.filter((item) => item.container || item.inPage);
  const keep = new Set(pinned.slice(-max));
  const loose = items.filter((item) => !keep.has(item) && !item.container && !item.inPage);
  const room = max - keep.size;
  if (room > 0) for (const item of loose.slice(-room)) keep.add(item);
  return items.filter((item) => keep.has(item));
}
