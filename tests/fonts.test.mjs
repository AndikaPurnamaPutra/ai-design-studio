import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fontQuery, lookupFonts } from '../src/schema/fonts.ts';

test('filters the complete font list, groups styles, reports missing families and checks exact names', () => {
  const available = Array.from({ length: 1_001 }, (_, i) => ({ family: 'Decoy ' + i, style: 'Regular' }));
  available.push({ family: 'Sample', style: 'Regular' }, { family: 'Sample', style: 'Bold' }, { family: 'Sample', style: 'Bold' });
  assert.deepEqual(lookupFonts(available, fontQuery.parse({ families: ['Sample', 'Missing'] })), {
    families: [{ family: 'Sample', styles: ['Bold', 'Regular'] }], missing: ['Missing'],
  });
  const shared = { family: 'Sample', style: 'Bold' };
  assert.deepEqual(lookupFonts(available, fontQuery.parse({ checks: [shared, { ...shared, style: 'bold' }] })), {
    checks: [{ ...shared, available: true }, { ...shared, style: 'bold', available: false }],
  });
  assert.equal(lookupFonts(available, fontQuery.parse({ prefix: 'de' })).families.length, 6);
  assert.equal(lookupFonts(available, fontQuery.parse({ prefix: 'de', limit: 20 })).truncated, true);
  assert.throws(() => fontQuery.parse({ families: ['Sample'], prefix: 'Sa' }));
  assert.throws(() => fontQuery.parse({}));
});
