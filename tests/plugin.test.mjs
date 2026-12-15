import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import { buildSync } from 'esbuild';
import { requestHero } from '../src/ui/generate.ts';
import { compileBlueprint } from '../mcp/blueprint.ts';
import demo from './fixtures/expressive-blueprint.json' with { type: 'json' };
import composition from './fixtures/composition-blueprint.json' with { type: 'json' };

const [{ text: bundle }] = buildSync({
  entryPoints: ['src/main/index.ts'],
  bundle: true,
  format: 'iife',
  target: 'es2019',
  loader: { '.png': 'binary' },
  write: false,
}).outputFiles;

function startPlugin({ failOnAppend = false, missingSerif = false, failFirstZoom = false, deliver = () => {}, fetch, pluginId, storage } = {}) {
  const messages = [];
  const handlers = {};
  const loaded = new Set();
  let nextId = 0;
  let requestId = 0;
  const exportScales = [];
  const images = [];
  function container(type) {
    return {
      id: String(nextId++), type, children: [],
      insertChild(index, node) {
        // Like Figma: a child already here is inserted before the sibling now at index, then leaves its old place.
        if (node.parent === this && !node.removed) {
          const before = this.children[index];
          if (before === node) return;
          this.children.splice(this.children.indexOf(node), 1);
          this.children.splice(before === undefined ? this.children.length : this.children.indexOf(before), 0, node);
          return;
        }
        node.remove();
        node.removed = false;
        node.parent = this;
        this.children.splice(index, 0, node);
      },
      appendChild(node) {
        if (failOnAppend && node.name === (typeof failOnAppend === 'string' ? failOnAppend : 'Hero headline')) throw new Error('Mock append failure');
        node.remove();
        node.removed = false;
        node.parent = this;
        this.children.push(node);
      },
    };
  }
  const page = { ...container('PAGE'), name: 'Approved page' };
  function createNode(type) {
    const node = {
      ...container(type),
      width: 100, height: 100, visible: true, x: 0, y: 0, layoutGrids: [],
      resize(width, height) { this.width = width; this.height = height; },
      getRangeAllFontNames() { return [this.fontName]; },
      remove() {
        this.parent.children.splice(this.parent.children.indexOf(this), 1);
        this.removed = true;
      },
      resizeWithoutConstraints(width, height) {
        this.width = width;
        this.height = height;
      },
      get absoluteBoundingBox() {
        return { x: this.x ?? 0, y: this.y ?? 0, width: this.width, height: this.height };
      },
      set layoutSizingHorizontal(mode) {
        if (mode === 'FILL') assert.match(this.parent.layoutMode, /^(HORIZONTAL|VERTICAL)$/);
        if (mode === 'FILL') assert.notEqual(this.positioning, 'ABSOLUTE', 'absolute children cannot fill');
      },
      get layoutPositioning() { return this.positioning ?? 'AUTO'; },
      set layoutPositioning(mode) {
        assert.match(this.parent.layoutMode, /^(HORIZONTAL|VERTICAL)$/, 'absolute positioning needs an Auto Layout parent');
        this.positioning = mode;
      },
      ranges: [],
      // Development plugins without a manifest ID cannot use plugin data; the mock enforces that.
      data: new Map(),
      setPluginData(key, value) {
        if (!pluginId) throw new Error('in setPluginData: Cannot set private plugin data in a plugin without an ID.');
        assert.equal(typeof value, 'string');
        this.data.set(key, value);
      },
      getPluginData(key) {
        if (!pluginId) throw new Error('in getPluginData: Cannot get private plugin data in a plugin without an ID.');
        return this.data.get(key) ?? '';
      },
      ...Object.fromEntries(['FontName', 'FontSize', 'LineHeight', 'Fills', 'LetterSpacing', 'TextCase', 'TextDecoration'].map((kind) => [`setRange${kind}`, function (start, end, value) {
        assert.ok(start >= 0 && end <= this.content.length && start < end, 'range within characters');
        if (kind === 'FontName') assert.ok(loaded.has(JSON.stringify(value)), 'range font loaded');
        this.ranges.push([kind, start, end, JSON.parse(JSON.stringify(value))]);
      }])),
      get characters() { return this.content ?? ''; },
      set characters(value) {
        assert.ok(loaded.has(JSON.stringify(this.fontName)));
        this.content = value;
      },
    };
    node.parent = page;
    page.children.push(node);
    return node;
  }
  const existing = createNode('RECTANGLE');
  existing.name = 'Existing user layer';
  page.selection = [existing];
  const figma = {
    currentPage: page,
    mixed: Symbol('mixed'),
    async getNodeByIdAsync(id) {
      const find = (n) => n.id === id ? n : (n.children ?? []).map(find).find(Boolean);
      return find(page) ?? null;
    },
    root: { id: 'document', name: 'Mock document' },
    async listAvailableFontsAsync() { return [{ fontName: { family: 'Inter', style: 'Regular' } }]; },
    base64Encode(bytes) { return Buffer.from(bytes).toString('base64'); },
    viewport: {
      center: { x: 0, y: 0 },
      scrollAndZoomIntoView() {
        if (failFirstZoom) {
          failFirstZoom = false;
          throw new Error('Mock viewport failure');
        }
      },
    },
    async loadFontAsync(font) {
      if (missingSerif && font.family === 'Playfair Display') throw new Error('Mock font failure');
      loaded.add(JSON.stringify(font));
    },
    base64Decode(data) { return new Uint8Array(Buffer.from(data, 'base64')); },
    createImage(bytes) {
      assert.equal(bytes[0], 137);
      assert.equal(bytes[1], 80);
      images.push(bytes.length);
      return { hash: images.length === 1 ? 'image-placeholder' : `image-${images.length}` };
    },
    createNodeFromSvg(svg) {
      assert.match(svg, /^<svg/);
      const vector = { type: 'VECTOR', fills: [{ type: 'SOLID', color: { r: 0, g: 0, b: 0 } }], strokes: [] };
      return Object.assign(createNode('FRAME'), {
        width: 256, height: 256, svg, vector,
        rescale(scale) { this.width *= scale; this.height *= scale; this.scale = scale; },
        findAll(filter) { return [vector].filter(filter); },
      });
    },
    createFrame: () => Object.assign(createNode('FRAME'), {
      async exportAsync(options) { exportScales.push(options.constraint.value); return new Uint8Array([137, 80, 78, 71]); },
    }),
    createText: () => createNode('TEXT'),
    createRectangle: () => createNode('RECTANGLE'),
    createComponentFromNode(node) {
      node.type = 'COMPONENT';
      const copy = (source, type) => {
        const clone = createNode(type ?? source.type);
        for (const [key, value] of Object.entries(source)) {
          const own = Object.getOwnPropertyDescriptor(source, key);
          if (['id', 'children', 'parent', 'removed', 'type'].includes(key) || typeof value === 'function' || own.get) continue;
          clone[key] = value;
        }
        for (const child of source.children ?? []) clone.appendChild(copy(child));
        return clone;
      };
      node.createInstance = () => Object.assign(copy(node, 'INSTANCE'), { mainComponent: node });
      return node;
    },
    variables: {
      collections: [], items: new Map(), next: 0,
      async getLocalVariableCollectionsAsync() { return this.collections.filter((c) => !c.removed); },
      async getVariableByIdAsync(id) { const v = this.items.get(id); return v && !v.removed ? v : null; },
      createVariableCollection(name) {
        const collection = { id: `VariableCollectionId:${this.next++}`, name, defaultModeId: 'mode-1', variableIds: [], remove() { this.removed = true; } };
        this.collections.push(collection);
        return collection;
      },
      createVariable(name, collection, resolvedType) {
        const variable = { id: `VariableID:${this.next++}`, name, resolvedType, valuesByMode: {}, setValueForMode(mode, value) { this.valuesByMode[mode] = value; }, remove() { this.removed = true; } };
        this.items.set(variable.id, variable);
        collection.variableIds.push(variable.id);
        return variable;
      },
      setBoundVariableForPaint(paint, field, variable) {
        assert.equal(field, 'color');
        return { ...paint, boundVariables: { color: { type: 'VARIABLE_ALIAS', id: variable.id } } };
      },
    },
    pluginId,
    ...(storage ? { clientStorage: {
      async getAsync(key) { return storage.get(key); },
      async setAsync(key, value) { storage.set(key, structuredClone(value)); },
      async deleteAsync(key) { storage.delete(key); },
    } } : {}),
    showUI() {},
    // Event handlers the plugin registers (selectionchange, currentpagechange), fired by tests with emit().
    on(event, handler) { (handlers[event] ??= []).push(handler); },
    ui: { postMessage(message) { messages.push(message); deliver(message); } },
  };
  runInNewContext(bundle, { Error, figma, fetch, setTimeout, clearTimeout, __html__: '<html></html>' }, { contextCodeGeneration: { strings: false } });
  return { figma, page, existing, messages, exportScales, images, emit: (event) => (handlers[event] ?? []).forEach((handler) => handler()), request: (message = { type: 'generate-forma', requestId: ++requestId }) => figma.ui.onmessage(message) };
}

test('bundled main rejects unexpected messages without mutating the page', async () => {
  const { page, existing, messages, request } = startPlugin();
  await request({ type: 'generate-forma', requestId: 1, extra: true });
  assert.equal(messages[0].type, 'error');
  assert.deepEqual(page.children, [existing]);
});

test('bundled main creates separate trees and reports a font fallback', async () => {
  const { page, existing, messages, request } = startPlugin({ missingSerif: true });
  await request();
  await request();
  assert.equal(messages[0].type, 'success');
  assert.match(messages[0].warnings[0], /Playfair Display/);
  assert.equal(messages[1].type, 'success');
  assert.equal(page.children[0], existing);
  assert.equal(page.children.length, 3);
  const [, first, second] = page.children;
  assert.equal(first.width, 1440);
  assert.ok(second.x > first.x);
  assert.equal(page.selection[0], second);
  const image = first.children[2].children[1].children[0];
  assert.equal(image.fills[0].type, 'IMAGE');
  assert.equal(image.fills[0].imageHash, 'image-placeholder');
});

test('bundled main removes new nodes after an append failure', async () => {
  const { page, existing, messages, request } = startPlugin({ failOnAppend: true });
  await request();
  assert.equal(messages[0].type, 'error');
  assert.match(messages[0].message, /Mock append failure/);
  assert.deepEqual(page.children, [existing]);
  assert.deepEqual(page.selection, [existing]);
});


test('main completion reaches the UI without a parent event source and allows a second generation', async () => {
  const host = new EventTarget();
  const { page, request } = startPlugin({
    deliver(pluginMessage) {
      host.dispatchEvent(new MessageEvent('message', { data: { pluginMessage } }));
    },
  });
  host.parent = { postMessage: ({ pluginMessage }) => { void request(pluginMessage); } };

  assert.equal((await requestHero(1, host)).type, 'success');
  assert.equal((await requestHero(2, host)).type, 'success');
  assert.equal(page.children.length, 3);
});

test('an exception after node creation reaches the UI, rolls back, and permits a retry', async () => {
  const host = new EventTarget();
  const { page, existing, request } = startPlugin({
    failFirstZoom: true,
    deliver(pluginMessage) {
      host.dispatchEvent(new MessageEvent('message', { data: { pluginMessage } }));
    },
  });
  host.parent = { postMessage: ({ pluginMessage }) => { void request(pluginMessage); } };

  const failure = await requestHero(1, host);
  assert.equal(failure.type, 'error');
  assert.equal(failure.message, 'Mock viewport failure');
  assert.deepEqual(page.children, [existing]);
  assert.equal((await requestHero(2, host)).type, 'success');
});


test('AI progress stays pending through network and rendering, and a failure permits an AI retry', async () => {
  const host = new EventTarget();
  const fixture = JSON.parse(readFileSync(new URL('../src/fixtures/forma.json', import.meta.url)));
  fixture.root.name = 'AI composition / Desktop hero';
  let calls = 0;
  const { page, existing, request } = startPlugin({
    async fetch(url, init) {
      assert.equal(url, 'http://localhost:3847/generate');
      assert.equal(JSON.parse(init.body).direction, 'Centered');
      calls++;
      if (calls === 1) throw new Error('Local backend unavailable');
      if (calls === 2) return { ok: true, json: async () => ({ root: {} }) };
      return { ok: true, json: async () => fixture };
    },
    deliver(pluginMessage) {
      host.dispatchEvent(new MessageEvent('message', { data: { pluginMessage } }));
    },
  });
  host.parent = { postMessage: ({ pluginMessage }) => { void request(pluginMessage); } };
  const brief = { prompt: 'Music festival hero', direction: 'Centered' };
  const stages = [];
  const generate = (id) => requestHero(id, host, 1000, brief, (stage) => stages.push(stage));
  assert.match((await generate(1)).message, /Could not reach the local backend/);
  assert.match((await generate(2)).message, /invalid design/);
  assert.deepEqual(page.children, [existing]);
  assert.equal((await generate(3)).type, 'success');
  assert.deepEqual(stages, ['generating', 'generating', 'generating', 'rendering']);
  assert.equal(page.children[1].name, fixture.root.name);
});


test('plugin bridge renders a real mock frame, limits preview ownership, and disconnects', async () => {
  const fixture = JSON.parse(readFileSync(new URL('../src/fixtures/forma.json', import.meta.url)));
  const identity = { sessionId: randomUUID(), token: '1'.repeat(32) };
  const output = [];
  let nextCommand = { type: 'create_design', design: fixture };
  const respond = (payload, ok = true) => ({ ok, json: async () => payload });

  const plugin = startPlugin({
    async fetch(url, init) {
      const path = new URL(url).pathname;
      const data = JSON.parse(init.body);
      if (path === '/connect') {
        assert.equal(data.page, 'Approved page');
        return respond({ ...identity, resume: '3'.repeat(32) });
      }
      assert.equal(data.token, identity.token);
      if (path === '/poll') {
        const envelope = nextCommand
          ? { requestId: randomUUID(), deadline: Date.now() + 10_000, command: nextCommand } : null;
        nextCommand = undefined;
        return respond({ command: envelope });
      }
      if (path === '/result') {
        output.push(data.result);
        if (output.length === 1) nextCommand = { type: 'export_design_preview', nodeId: plugin.existing.id };
        if (output.length === 2) nextCommand = { type: 'export_design_preview', nodeId: output[0].output.nodeId };
        if (output.length === 3) nextCommand = { type: 'export_design_preview', nodeId: output[0].output.nodeId, maxEdge: 1200 };
        if (output.length === 4) nextCommand = { type: 'get_available_fonts', query: { families: ['Inter'] } };
      }
      return respond({});
    },
  });
  try {
    await plugin.request({ type: 'bridge-connect', code: '2'.repeat(32) });
    assert.equal(plugin.page.children.length, 2);
    assert.equal(output[0].output.nodeId, plugin.page.children[1].id);
    for (let index = 0; output.length < 5 && index < 100; index++) {
      await new Promise((resolve) => setTimeout(resolve, 40));
    }
    assert.match(output[1].message, /limited to frames created in this session/);
    assert.equal(output[2].output.png, 'iVBORw==');
    assert.deepEqual(plugin.exportScales, [720 / 1440, 1200 / 1440]);
    assert.deepEqual(output[4].output, { families: [{ family: 'Inter', styles: ['Regular'] }] });
    assert.equal(plugin.messages.at(-1).activity, 'get_available_fonts completed.');
  } finally {
    await plugin.request({ type: 'bridge-disconnect' });
  }
  assert.equal(plugin.messages.at(-1).status, 'disconnected');
});

test('a lost session reconnects with the resume token; Disconnect forgets it', async () => {
  const calls = [];
  let polls = 0;
  const respond = (payload, ok = true) => ({ ok, json: async () => payload });
  const plugin = startPlugin({
    async fetch(url, init) {
      const path = new URL(url).pathname;
      const data = JSON.parse(init.body);
      calls.push([path, data]);
      if (path === '/connect') return respond({ sessionId: randomUUID(), token: '1'.repeat(32), resume: '3'.repeat(32) });
      if (path === '/resume') return respond({ sessionId: randomUUID(), token: '4'.repeat(32) });
      if (path === '/poll') return ++polls === 1 ? respond({ error: 'Session expired or disconnected.' }, false) : respond({ command: null });
      return respond({});
    },
  });
  void plugin.request({ type: 'bridge-connect', code: '2'.repeat(32) });
  for (let i = 0; i < 100 && !calls.some(([path]) => path === '/resume'); i++) await new Promise((r) => setTimeout(r, 20));
  const resume = calls.find(([path]) => path === '/resume');
  assert.ok(resume, 'plugin tried to resume');
  assert.deepEqual(resume[1], { resume: '3'.repeat(32), document: plugin.messages.length ? resume[1].document : '', page: 'Approved page' });
  for (let i = 0; i < 50 && plugin.messages.at(-1).status !== 'connected'; i++) await new Promise((r) => setTimeout(r, 20));
  assert.equal(plugin.messages.at(-1).status, 'connected');
  await plugin.request({ type: 'bridge-disconnect' });
  assert.equal(plugin.messages.at(-1).status, 'disconnected');
  assert.ok(calls.some(([path, data]) => path === '/disconnect' && data.token === '4'.repeat(32)));
});

test('the plugin reports whether it can remember the session between runs', async () => {
  const noId = startPlugin();
  await noId.request({ type: 'bridge-status' });
  assert.equal(noId.messages.filter((m) => m.type === 'bridge-state').at(-1).persistent, false);
  const withId = startPlugin({ pluginId: '1234567890', storage: new Map() });
  await withId.request({ type: 'bridge-status' });
  assert.equal(withId.messages.filter((m) => m.type === 'bridge-state').at(-1).persistent, true);
});

test('the saved resume token carries its 12-hour expiry', async () => {
  const storage = new Map();
  const respond = (payload, ok = true) => ({ ok, json: async () => payload });
  const plugin = startPlugin({
    pluginId: '1234567890', storage,
    async fetch(url) {
      const path = new URL(url).pathname;
      if (path === '/connect') return respond({ sessionId: randomUUID(), token: '1'.repeat(32), resume: '3'.repeat(32) });
      if (path === '/poll') return respond({ command: null });
      return respond({});
    },
  });
  const before = Date.now();
  await plugin.request({ type: 'bridge-connect', code: '2'.repeat(32) });
  try {
    const saved = [...storage.values()].find((v) => v && typeof v === 'object' && v.token === '3'.repeat(32));
    assert.ok(saved, 'resume token saved');
    assert.ok(saved.expiresAt >= before + 12 * 60 * 60 * 1000 - 1000 && saved.expiresAt <= Date.now() + 12 * 60 * 60 * 1000);
  } finally {
    await plugin.request({ type: 'bridge-disconnect' });
  }
});

test('changing page before the pre-mutation check prevents a bridge render', async () => {
  const fixture = JSON.parse(readFileSync(new URL('../src/fixtures/forma.json', import.meta.url)));
  const plugin = startPlugin({
    async fetch(url) {
      switch (new URL(url).pathname) {
        case '/connect': return { ok: true, json: async () => ({ sessionId: randomUUID(), token: '1'.repeat(32), resume: '3'.repeat(32) }) };
        case '/poll': return { ok: true, json: async () => ({
          command: { requestId: randomUUID(), deadline: Date.now() + 10_000, command: { type: 'create_design', design: fixture } },
        }) };
        case '/check': plugin.figma.currentPage = { id: 'another-page', name: 'Other page' }; break;
      }
      return { ok: true, json: async () => ({}) };
    },
  });
  await plugin.request({ type: 'bridge-connect', code: '2'.repeat(32) });
  assert.deepEqual(plugin.page.children, [plugin.existing]);
  assert.equal(plugin.messages.at(-1).status, 'disconnected');
});

async function renderThroughBridge(design, options = {}) {
  const identity = { sessionId: randomUUID(), token: '1'.repeat(32) };
  const output = [];
  let pending = { type: 'create_design', design, ...(options.images ? { images: options.images } : {}), ...(options.icons ? { icons: options.icons } : {}) };
  const respond = (payload) => ({ ok: true, json: async () => payload });
  const plugin = startPlugin({
    ...options,
    async fetch(url, init) {
      const path = new URL(url).pathname;
      if (path === '/connect') return respond({ ...identity, resume: '3'.repeat(32) });
      if (path === '/poll') {
        const command = pending ? { requestId: randomUUID(), deadline: Date.now() + 10_000, command: pending } : null;
        pending = undefined;
        return respond({ command });
      }
      if (path === '/result') output.push(JSON.parse(init.body).result);
      return respond({});
    },
  });
  await plugin.request({ type: 'bridge-connect', code: '2'.repeat(32) });
  for (let i = 0; !output.length && i < 50; i++) await new Promise((resolve) => setTimeout(resolve, 20));
  await plugin.request({ type: 'bridge-disconnect' });
  return { plugin, result: output[0] };
}

const find = (node, name) => node.name === name ? node : (node.children ?? []).map((child) => find(child, name)).find(Boolean);

test('POC 04B properties map to native Figma node properties', async () => {
  const { plugin, result } = await renderThroughBridge(compileBlueprint(demo));
  assert.equal(result.ok ?? true, true, result.message);
  const root = plugin.page.children[1];
  const header = find(root, 'Header');
  assert.deepEqual([header.strokeTopWeight, header.strokeRightWeight, header.strokeBottomWeight, header.strokeLeftWeight, header.strokeAlign], [0, 0, 2, 0, 'INSIDE']);
  assert.equal(header.strokes[0].type, 'SOLID');
  const eyebrow = find(root, 'Specimen 04b');
  assert.deepEqual([{ ...eyebrow.letterSpacing }, eyebrow.textCase, eyebrow.textAutoResize], [{ unit: 'PERCENT', value: 12 }, 'UPPER', 'WIDTH_AND_HEIGHT']);
  assert.equal(find(root, 'Native properties').opacity, 0.6);
  const display = find(root, 'Tracked, cased and aligned type.');
  assert.deepEqual([display.letterSpacing.value, display.maxWidth, display.textAutoResize], [-2, 720, 'HEIGHT']);
  const plate = find(root, 'Clipped plate');
  assert.deepEqual([plate.clipsContent, plate.cornerRadius], [true, 24]);
  assert.equal(find(root, 'Media row').clipsContent, false);
  const note = find(root, 'Centred note');
  assert.deepEqual([note.textAlignHorizontal, note.textAlignVertical, note.textAutoResize, note.minWidth], ['CENTER', 'CENTER', 'NONE', 200]);
  const index = find(root, 'Wrapped index');
  assert.deepEqual([index.layoutMode, index.layoutWrap, index.itemSpacing, index.counterAxisSpacing], ['HORIZONTAL', 'WRAP', 12, 12]);
  const plaster = find(root, 'Cell plaster');
  assert.deepEqual([plaster.topLeftRadius, plaster.topRightRadius, plaster.bottomRightRadius, plaster.bottomLeftRadius], [0, 12, 0, 12]);
  assert.deepEqual([plaster.strokeWeight, plaster.strokeAlign], [1, 'INSIDE']);
  assert.equal(find(root, 'Cell oak').strokeAlign, 'CENTER');
  assert.deepEqual([find(root, 'Cell steel').strokeWeight, find(root, 'Cell steel').strokeAlign], [1.5, 'OUTSIDE']);
  assert.equal(find(root, 'terrazzo').textCase, 'TITLE');
  const rule = find(root, 'Faded rule');
  assert.deepEqual([rule.opacity, rule.cornerRadius], [0.2, 2]);
});

test('legacy documents set no POC 04B properties on rendered nodes', async () => {
  const fixture = JSON.parse(readFileSync(new URL('../src/fixtures/forma.json', import.meta.url)));
  const { plugin } = await renderThroughBridge(fixture);
  const seen = new Set();
  (function walk(node) {
    for (const key of ['opacity', 'strokes', 'cornerRadius', 'layoutWrap', 'letterSpacing', 'textCase', 'textAlignHorizontal', 'minWidth', 'maxWidth']) if (key in node) seen.add(key);
    (node.children ?? []).forEach(walk);
  })(plugin.page.children[1]);
  assert.deepEqual([...seen], []);
  assert.equal(plugin.page.children[1].clipsContent, false);
});

test('a failure after styled nodes exist rolls back every new layer', async () => {
  const { plugin, result } = await renderThroughBridge(compileBlueprint(demo), { failOnAppend: 'Faded rule' });
  assert.match(result.message, /Mock append failure/);
  assert.deepEqual(plugin.page.children, [plugin.existing]);
});

test('POC 04C absolute children keep flow siblings, order, constraints and overflow', async () => {
  const { plugin, result } = await renderThroughBridge(compileBlueprint(composition));
  assert.equal(result.ok ?? true, true, result.message);
  const root = plugin.page.children[1];
  assert.deepEqual(root.children.map((child) => [child.name, child.layoutPositioning]), [
    ['Backdrop block', 'ABSOLUTE'], ['Built for weather, light and silence.', 'AUTO'],
    ['Æsthetic notes — 東京 🌊 read the brief', 'AUTO'], ['Plate frame', 'AUTO'],
    ['Caption pinned', 'ABSOLUTE'], ['Overflow tab', 'ABSOLUTE'],
  ]);
  const backdrop = root.children[0];
  assert.deepEqual([backdrop.x, backdrop.y, backdrop.width, backdrop.height, { ...backdrop.constraints }], [540, 0, 420, 300, { horizontal: 'MAX', vertical: 'MIN' }]);
  const tab = find(root, 'Overflow tab');
  assert.deepEqual([tab.x, tab.y, root.clipsContent], [880, 24, false]);
  const plate = find(root, 'Plate frame');
  const numeral = find(plate, 'Clipped numeral');
  assert.deepEqual([plate.clipsContent, numeral.x, numeral.y, numeral.layoutPositioning, { ...numeral.constraints }], [true, -24, 140, 'ABSOLUTE', { horizontal: 'MIN', vertical: 'MAX' }]);
  assert.equal(find(root, 'Caption pinned').constraints.horizontal, 'MAX');
});

test('POC 04C runs become native range styles on one text node with loaded fonts', async () => {
  const { plugin } = await renderThroughBridge(compileBlueprint(composition));
  const root = plugin.page.children[1];
  const headline = root.children[1];
  assert.equal(headline.content, 'Built for weather, light and silence.');
  assert.deepEqual(headline.ranges.map(([kind, start, end]) => [kind, start, end]), [
    ['Fills', 10, 17], ['FontName', 29, 36], ['FontSize', 29, 36], ['LetterSpacing', 29, 36],
  ]);
  const unicode = root.children[2];
  assert.equal(unicode.content.slice(17, 19), '東京');
  assert.equal(unicode.content.slice(19, 23), ' 🌊 ');
  assert.deepEqual(unicode.ranges.filter(([kind]) => kind === 'TextCase' || kind === 'TextDecoration'), [['TextCase', 17, 19, 'UPPER'], ['TextDecoration', 23, 37, 'UNDERLINE']]);
  assert.deepEqual(unicode.ranges.find(([kind]) => kind === 'LetterSpacing')[3], { unit: 'PERCENT', value: 10 });
});

test('a missing run font falls back to Inter Regular with a warning', async () => {
  const design = compileBlueprint({ version: 1, name: 'Fallback', palette: { ink: '#111111' }, root: { kind: 'stack', width: 400, children: [
    { kind: 'text', font: { family: 'Inter', style: 'Regular' }, fontSize: 16, lineHeight: 24, color: 'ink', text: ['Plain ', { text: 'serif', font: { family: 'Playfair Display', style: 'Italic' } }] },
  ] } });
  const { plugin, result } = await renderThroughBridge(design, { missingSerif: true });
  assert.match(JSON.stringify(result), /Used Inter Regular for Playfair Display Italic/);
  assert.deepEqual(plugin.page.children[1].children[0].ranges[0], ['FontName', 6, 11, { family: 'Inter', style: 'Regular' }]);
});

test('a failure after absolute and run-styled nodes rolls back every layer', async () => {
  const { plugin, result } = await renderThroughBridge(compileBlueprint(composition), { failOnAppend: 'Caption pinned' });
  assert.match(result.message, /Mock append failure/);
  assert.deepEqual(plugin.page.children, [plugin.existing]);
});

// POC 05A: library images arrive as bytes beside the design and become native image fills.
const { encodePng } = await import('../scripts/synthetic-png.mjs');
const portrait = encodePng(30, 40, (x, y) => [200, 120 + (y % 9), 80]);
const wide = encodePng(64, 36, (x) => [40, 80, 100 + (x % 7)]);
const A = 'asset-aaaaaaaaaaaa', B = 'asset-bbbbbbbbbbbb';
const imageBlueprint = {
  version: 1, name: 'Image fills', palette: { paper: '#F4EFE7', ink: '#13213C' },
  root: { kind: 'stack', width: 960, pad: 24, gap: 16, fill: 'paper', children: [
    { kind: 'image', name: 'Clinician portrait', asset: A, height: 420, radius: 8, opacity: 0.9 },
    { kind: 'stack', axis: 'horizontal', name: 'Strip', gap: 12, children: [
      { kind: 'image', name: 'Horizon fit', asset: B, width: 300, height: 160, crop: 'fit' },
      { kind: 'image', name: 'Portrait repeat', asset: A, width: 120, height: 160 },
      { kind: 'image', name: 'Bundled placeholder', height: 160 },
    ] },
    { kind: 'text', name: 'Caption', text: 'Photograph: synthetic study', font: { family: 'Inter', style: 'Regular' }, fontSize: 14, lineHeight: 20, color: 'ink' },
  ] },
};
const imageBytes = { [A]: portrait.toString('base64'), [B]: wide.toString('base64') };

test('library images render as native image fills with crop, sizing, radius and opacity', async () => {
  const { plugin, result } = await renderThroughBridge(compileBlueprint(imageBlueprint), { images: imageBytes });
  assert.equal(result.type, 'create_design', result.message);
  const root = plugin.page.children.at(-1);
  const hero = find(root, 'Clinician portrait');
  assert.equal(hero.type, 'RECTANGLE');
  assert.equal(hero.fills[0].type, 'IMAGE');
  assert.equal(hero.fills[0].scaleMode, 'FILL');
  assert.equal(hero.height, 420);
  assert.equal(hero.cornerRadius, 8);
  assert.equal(hero.opacity, 0.9);
  assert.equal(find(root, 'Horizon fit').fills[0].scaleMode, 'FIT');
  assert.deepEqual([find(root, 'Horizon fit').width, find(root, 'Horizon fit').height], [300, 160]);
  // Repeated asset IDs share one Figma image; the placeholder stays available beside library images.
  assert.equal(find(root, 'Portrait repeat').fills[0].imageHash, hero.fills[0].imageHash);
  assert.notEqual(find(root, 'Horizon fit').fills[0].imageHash, hero.fills[0].imageHash);
  assert.equal(plugin.images.length, 3);
  assert.ok(plugin.images.includes(portrait.length) && plugin.images.includes(wide.length));
});

test('invalid or missing image bytes fail before any layer is created', async () => {
  const design = compileBlueprint(imageBlueprint);
  const bad = await renderThroughBridge(design, { images: { ...imageBytes, [B]: Buffer.from('not an image at all, honestly').toString('base64') } });
  assert.equal(bad.result.type, 'error');
  assert.match(bad.result.message, /asset-bbbbbbbbbbbb.*Unsupported image format/);
  assert.deepEqual(bad.plugin.page.children, [bad.plugin.existing]);
  const missing = await renderThroughBridge(design, { images: { [A]: imageBytes[A] } });
  assert.match(missing.result.message, /Image "asset-bbbbbbbbbbbb" was not supplied/);
  assert.deepEqual(missing.plugin.page.children, [missing.plugin.existing]);
});

test('a failure after image layers exist rolls back every new layer', async () => {
  const { plugin, result } = await renderThroughBridge(compileBlueprint(imageBlueprint), { images: imageBytes, failOnAppend: 'Caption' });
  assert.equal(result.type, 'error');
  assert.deepEqual(plugin.page.children, [plugin.existing]);
});

// SVG icons: named Phosphor icons arrive as checked markup and become recoloured native vectors.
const crown = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="currentColor"><path d="M0 0h256v256H0z"/></svg>';
const iconBlueprint = {
  version: 1, name: 'Icons', palette: { paper: '#F4F5FC', amber: '#FF9900', ink: '#000000' },
  root: { kind: 'stack', width: 600, pad: 20, gap: 8, fill: 'paper', children: [
    { kind: 'icon', name: 'Crown', icon: 'crown-simple', size: 16, color: 'amber' },
    { kind: 'icon', icon: 'crown-simple', size: 32, color: 'ink', x: 300, y: 10 },
    { kind: 'text', name: 'After icons', text: 'Label', font: { family: 'Inter', style: 'Regular' }, fontSize: 14, lineHeight: 18, color: 'ink' },
  ] },
};

test('icons render as native vectors, scaled and recoloured from the palette', async () => {
  const { plugin, result } = await renderThroughBridge(compileBlueprint(iconBlueprint), { icons: { 'crown-simple:regular': crown } });
  assert.equal(result.type, 'create_design', result.message);
  const root = plugin.page.children.at(-1);
  const icon = find(root, 'Crown');
  assert.equal(icon.svg, crown);
  assert.deepEqual([icon.width, icon.height, icon.scale], [16, 16, 16 / 256]);
  assert.deepEqual({ ...icon.vector.fills[0].color }, { r: 1, g: 0.6, b: 0 });
  assert.equal(icon.fills.length, 0);
  const placed = root.children[1];
  assert.equal(placed.positioning, 'ABSOLUTE');
  assert.deepEqual([placed.x, placed.y, placed.width], [300, 10, 32]);
});

test('missing or unsafe icon markup fails before any layer is created', async () => {
  const design = compileBlueprint(iconBlueprint);
  const missing = await renderThroughBridge(design, {});
  assert.match(missing.result.message, /Icon "crown-simple:regular" was not supplied/);
  assert.deepEqual(missing.plugin.page.children, [missing.plugin.existing]);
  const unsafe = await renderThroughBridge(design, { icons: { 'crown-simple:regular': '<svg><script>alert(1)</script></svg>' } });
  assert.match(unsafe.result.message, /disallowed <script>/);
  assert.deepEqual(unsafe.plugin.page.children, [unsafe.plugin.existing]);
});

test('a failure after icon layers exist rolls back every layer', async () => {
  const { plugin, result } = await renderThroughBridge(compileBlueprint(iconBlueprint), { icons: { 'crown-simple:regular': crown }, failOnAppend: 'After icons' });
  assert.equal(result.type, 'error');
  assert.deepEqual(plugin.page.children, [plugin.existing]);
});

// POC 06: glass (fill opacity + background blur) and gradient scrims become native paints and effects.
test('fill opacity, gradients and background blur map to native Figma paints and effects', async () => {
  const blueprint = { version: 1, name: 'Glass', palette: { ink: '#000000', white: '#FFFFFF', blue: '#3EA9D0' }, root: { kind: 'stack', width: 600, fill: 'blue', children: [
    { kind: 'stack', name: 'Glass chip', fill: 'white', fillOpacity: 0.25, blur: 9.5, pad: 12, children: [
      { kind: 'text', name: 'Chip label', text: 'Sportcenter', font: { family: 'Inter', style: 'Regular' }, fontSize: 14, lineHeight: 17, color: 'white' },
    ] },
    { kind: 'rect', name: 'Scrim', height: 200, gradient: { stops: [{ color: 'ink', opacity: 0 }, { color: 'ink', opacity: 0.2 }] } },
  ] } };
  const { plugin, result } = await renderThroughBridge(compileBlueprint(blueprint));
  assert.equal(result.type, 'create_design', result.message);
  const root = plugin.page.children.at(-1);
  const glass = find(root, 'Glass chip');
  assert.equal(glass.fills[0].opacity, 0.25);
  assert.equal(glass.opacity, undefined, 'children stay opaque');
  assert.deepEqual({ ...glass.effects[0] }, { type: 'BACKGROUND_BLUR', blurType: 'NORMAL', radius: 9.5, visible: true });
  const scrim = find(root, 'Scrim');
  assert.equal(scrim.fills[0].type, 'GRADIENT_LINEAR');
  assert.equal(JSON.stringify(scrim.fills[0].gradientStops.map((s) => [s.position, s.color.a])), '[[0,0],[1,0.2]]');
  const [[a, b, c], [d, e, f]] = scrim.fills[0].gradientTransform;
  assert.deepEqual([a, b, c, d, e, f].map((v) => Math.round(v * 1000) / 1000 + 0), [0, 1, 0, -1, 0, 1]);
  assert.equal(find(root, 'Chip label').opacity, undefined);
});

// Drop shadows: one or two native DROP_SHADOW effects coloured from the palette, before any background blur.
test('shadow maps to native drop-shadow effects', async () => {
  const blueprint = { version: 1, name: 'Shadow', palette: { ink: '#102030', white: '#FFFFFF' }, root: { kind: 'stack', width: 600, fill: 'white', children: [
    { kind: 'stack', name: 'Tile', fill: 'white', width: 88, height: 88, blur: 4, shadow: [{ color: 'ink', opacity: 0.08, y: 16, blur: 32 }, { color: 'ink', opacity: 0.1, y: 1, blur: 2, spread: -1 }], children: [] },
    { kind: 'rect', name: 'Sheet', fill: 'white', height: 40, shadow: { color: 'ink' } },
  ] } };
  const { plugin, result } = await renderThroughBridge(compileBlueprint(blueprint));
  assert.equal(result.type, 'create_design', result.message);
  const root = plugin.page.children.at(-1);
  const tile = find(root, 'Tile');
  assert.equal(JSON.stringify(tile.effects.map((e) => e.type)), '["DROP_SHADOW","DROP_SHADOW","BACKGROUND_BLUR"]');
  assert.equal(JSON.stringify([tile.effects[0].offset, tile.effects[0].radius, tile.effects[0].color.a]), '[{"x":0,"y":16},32,0.08]');
  assert.equal(Math.round(tile.effects[0].color.b * 255), 0x30);
  assert.equal(JSON.stringify([find(root, 'Sheet').effects[0].offset, find(root, 'Sheet').effects[0].radius]), '[{"x":0,"y":8},24]');
  assert.throws(() => compileBlueprint({ ...blueprint, root: { ...blueprint.root, children: [{ kind: 'rect', fill: 'white', shadow: { color: 'nope' } }] } }), /unknown color token "nope"/);
  assert.throws(() => compileBlueprint({ ...blueprint, root: { ...blueprint.root, children: [{ kind: 'rect', fill: 'white', shadow: [{ color: 'ink' }, { color: 'ink' }, { color: 'ink' }] }] } }), /shadow/);
});

// Priority 3: rotation around the centre and translucent strokes.
test('rotate and strokeOpacity map to Figma rotation and stroke paint opacity', async () => {
  const blueprint = { version: 1, name: 'Rotate', palette: { ink: '#000000', white: '#FFFFFF' }, root: { kind: 'stack', width: 600, height: 400, fill: 'white', children: [
    { kind: 'rect', name: 'Tilted', fill: 'ink', width: 100, height: 20, x: 100, y: 100, rotate: 90 },
    { kind: 'rect', name: 'Card', fill: 'white', height: 40, stroke: 'ink', strokeOpacity: 0.12 },
  ] } };
  const { plugin, result } = await renderThroughBridge(compileBlueprint(blueprint));
  assert.equal(result.type, 'create_design', result.message);
  const root = plugin.page.children.at(-1);
  const tilted = find(root, 'Tilted');
  assert.deepEqual([tilted.rotation, tilted.x, tilted.y], [-90, 160, 60]);
  assert.equal(find(root, 'Card').strokes[0].opacity, 0.12);
});

// Priority 5: palette colours become (or reuse) local colour variables bound to every paint.
test('variables: palette colours become a bound variable collection, reused on the next render', async () => {
  const blueprint = (name, ink) => ({ version: 1, name, variables: 'Atelier', palette: { ink, paper: '#FFFFFF' }, root: { kind: 'stack', width: 600, fill: 'paper', stroke: 'ink', children: [
    { kind: 'text', name: 'Title', text: 'Hello', font: { family: 'Inter', style: 'Regular' }, fontSize: 20, lineHeight: 24, color: 'ink' },
  ] } });
  const { plugin, result } = await renderThroughBridge(compileBlueprint(blueprint('One', '#000000')));
  assert.equal(result.type, 'create_design', result.message);
  const vars = plugin.figma.variables;
  assert.deepEqual(vars.collections.map((c) => c.name), ['Atelier']);
  const byName = new Map([...vars.items.values()].map((v) => [v.name, v]));
  assert.deepEqual([...byName.keys()].sort(), ['color/ink', 'color/paper']);
  const root = plugin.page.children.at(-1);
  assert.equal(root.fills[0].boundVariables.color.id, byName.get('color/paper').id);
  assert.equal(root.strokes[0].boundVariables.color.id, byName.get('color/ink').id);
  assert.equal(find(root, 'Title').fills[0].boundVariables.color.id, byName.get('color/ink').id);
  assert.equal(byName.get('color/ink').valuesByMode['mode-1'].r, 0);
});

test('variables: translucent fills and strokes keep their opacity (unbound), opaque paints stay bound', async () => {
  const blueprint = { version: 1, name: 'Glass', variables: 'Brand', palette: { ink: '#000000', white: '#FFFFFF' }, root: { kind: 'stack', width: 600, fill: 'ink', children: [
    { kind: 'stack', name: 'Glass card', fill: 'white', fillOpacity: 0.18, stroke: 'white', strokeOpacity: 0.28, children: [] },
  ] } };
  const { plugin, result } = await renderThroughBridge(compileBlueprint(blueprint));
  assert.equal(result.type, 'create_design', result.message);
  const root = plugin.page.children.at(-1);
  const card = find(root, 'Glass card');
  assert.equal(card.fills[0].opacity, 0.18);
  assert.equal(card.fills[0].boundVariables, undefined);
  assert.equal(card.strokes[0].opacity, 0.28);
  assert.ok(root.fills[0].boundVariables, 'opaque fills stay bound to the variable');
});

test('variables are reused without overwriting, and new ones roll back with a failed render', async () => {
  const bp = (name, palette) => compileBlueprint({ version: 1, name, variables: 'Atelier', palette, root: { kind: 'stack', name, width: 600, fill: 'ink', children: [
    { kind: 'rect', name: name === 'Fail' ? 'Boom' : 'Block', fill: Object.keys(palette).at(-1), height: 10 },
  ] } });
  const { plugin, outputs } = await runSequence([
    () => ({ type: 'create_design', design: bp('One', { ink: '#000000' }) }),
    () => ({ type: 'create_design', design: bp('Two', { ink: '#FF0000' }) }),
    () => ({ type: 'create_design', design: bp('Fail', { ink: '#000000', accent: '#C2522B' }) }),
  ], { failOnAppend: 'Boom' });
  assert.equal(outputs[0].type, 'create_design', outputs[0].message);
  assert.match(outputs[1].output.warnings[0], /Kept the existing value of variable "color\/ink"/);
  assert.equal(outputs[2].type, 'error');
  const vars = plugin.figma.variables;
  assert.equal(vars.collections.filter((c) => !c.removed).length, 1);
  const live = [...vars.items.values()].filter((v) => !v.removed).map((v) => v.name);
  assert.deepEqual(live, ['color/ink'], 'the accent variable from the failed render was removed');
  assert.equal([...vars.items.values()].find((v) => v.name === 'color/ink').valuesByMode['mode-1'].r, 0, 'existing value kept');
});

// Priority 5: native main components beside the design, instances with per-instance text.
test('figmaComponents: stack components become main components; uses become instances with their own text', async () => {
  const font = { font: { family: 'Inter', style: 'Regular' }, fontSize: 14, lineHeight: 18, color: 'ink' };
  const blueprint = { version: 1, name: 'Events', figmaComponents: true, palette: { ink: '#000000', paper: '#FFFFFF' },
    components: {
      tag: { kind: 'stack', name: 'Tag', pad: 4, children: [{ kind: 'text', key: 'label', text: 'Tag', ...font }] },
      row: { kind: 'stack', axis: 'horizontal', children: [{ kind: 'text', key: 'title', text: 'Event', ...font }, { kind: 'use', component: 'tag' }] },
    },
    root: { kind: 'stack', width: 600, fill: 'paper', children: [
      { kind: 'use', component: 'row', texts: { title: 'Board games' } },
      { kind: 'use', component: 'row', texts: { title: ['Open ', { text: 'studio', underline: true }] }, overrides: { fill: 'paper' } },
    ] } };
  const { plugin, result } = await renderThroughBridge(compileBlueprint(blueprint));
  assert.equal(result.type, 'create_design', result.message);
  const [root, library] = plugin.page.children.slice(-2).sort((a) => a.name.endsWith('Components') ? 1 : -1);
  assert.equal(library.name, 'Events — Components');
  assert.deepEqual(library.children.map((c) => c.name), ['Components header', 'tag — card', 'row — card']);
  const [, tagCard] = library.children;
  assert.deepEqual(tagCard.children.map((c) => c.name), ['Component name', 'Plate']);
  assert.equal(tagCard.children[0].characters, 'tag');
  assert.equal(tagCard.children[1].fills[0].color.r, 1, 'the plate is the paper the component is used on');
  const mainsOf = (frame) => (frame.children ?? []).flatMap((c) => c.type === 'COMPONENT' ? [c] : mainsOf(c));
  assert.deepEqual(mainsOf(library).map((c) => c.name), ['tag', 'row']);
  assert.equal(library.x, root.x + root.width + 120);
  const [first, second] = root.children;
  assert.deepEqual([first.type, second.type], ['INSTANCE', 'INSTANCE']);
  assert.equal(first.mainComponent, mainsOf(library)[1]);
  assert.equal(first.children[0].characters, 'Board games');
  assert.equal(second.children[0].characters, 'Open studio');
  assert.equal(second.fills[0].color.r, 1, 'root override applied to the instance');
  assert.equal(mainsOf(library)[1].children[0].characters, 'Event', 'the main component keeps its default text');
  assert.equal(first.children[1].type, 'INSTANCE', 'nested component stays an instance');
});

test('figmaComponents: a failed render removes the main components and the Components frame', async () => {
  const font = { font: { family: 'Inter', style: 'Regular' }, fontSize: 14, lineHeight: 18, color: 'ink' };
  const blueprint = { version: 1, name: 'Fails', figmaComponents: true, palette: { ink: '#000000' },
    components: { row: { kind: 'stack', children: [{ kind: 'text', key: 'title', text: 'Event', ...font }] } },
    root: { kind: 'stack', width: 600, children: [{ kind: 'use', component: 'row' }, { kind: 'rect', name: 'Boom', fill: 'ink', height: 4 }] } };
  const { plugin, result } = await renderThroughBridge(compileBlueprint(blueprint), { failOnAppend: 'Boom' });
  assert.equal(result.type, 'error');
  assert.deepEqual(plugin.page.children, [plugin.existing]);
});

test('figmaComponents: appended sections share one Components frame and reuse identical mains', async () => {
  const font = { font: { family: 'Inter', style: 'Regular' }, fontSize: 14, lineHeight: 18, color: 'ink' };
  const stat = { kind: 'stack', name: 'Stat', children: [{ kind: 'text', key: 'value', text: '00', ...font }] };
  const statV2 = { kind: 'stack', name: 'Stat', pad: 8, children: [{ kind: 'text', key: 'value', text: '00', ...font }] };
  const row = { kind: 'stack', name: 'Row', axis: 'horizontal', children: [{ kind: 'text', key: 'title', text: 'Row', ...font }] };
  const section = (name, components, uses) => compileBlueprint({ version: 1, name, figmaComponents: true, palette: { ink: '#000000' }, components,
    root: { kind: 'stack', name, width: 600, children: uses.map(([component, value]) => ({ kind: 'use', component, texts: { [component === 'row' ? 'title' : 'value']: value } })) } });
  const { plugin, outputs } = await runSequence([
    () => ({ type: 'create_design', design: section('Page', { stat }, [['stat', '1']]) }),
    (out) => ({ type: 'create_design', design: section('Two', { stat, row }, [['stat', '2'], ['row', 'R']]), appendTo: out[0].output.nodeId }),
    (out) => ({ type: 'create_design', design: section('Three', { stat: statV2 }, [['stat', '3']]), appendTo: out[1].output.pageId }),
  ]);
  for (const out of outputs) assert.equal(out.type, 'create_design', out.message);
  const libraries = plugin.page.children.filter((n) => n.name.endsWith('— Components'));
  assert.deepEqual(libraries.map((n) => n.name), ['Page — Components']);
  const deep = (frame) => (frame.children ?? []).flatMap((c) => c.type === 'COMPONENT' ? [c] : deep(c));
  const mains = deep(libraries[0]);
  assert.deepEqual(mains.map((n) => n.name), ['stat', 'row', 'stat 2']);
  const page = plugin.page.children.find((n) => n.name === 'Page — page');
  const [one, two, three] = page.children;
  assert.equal(one.children[0].mainComponent, two.children[0].mainComponent, 'identical main reused');
  assert.equal(three.children[0].mainComponent, mains[2], 'changed structure gets its own main');
  assert.equal(two.children[0].children[0].characters, '2');
});

// replace: swap a section in place; the old one is removed only after the new one renders.
test('replace swaps a middle section in place and a top-level frame at its position', async () => {
  const { plugin, outputs } = await runSequence([
    () => ({ type: 'create_design', design: section('A') }),
    (out) => ({ type: 'create_design', design: section('B'), appendTo: out[0].output.nodeId }),
    (out) => ({ type: 'create_design', design: section('C'), appendTo: out[1].output.pageId }),
    (out) => ({ type: 'create_design', design: section('B2'), replace: out[1].output.nodeId }),
    () => ({ type: 'create_design', design: section('Solo') }),
    (out, p) => { const solo = p.page.children.find((n) => n.name === 'Solo'); solo.x = 777; solo.y = 333; return { type: 'create_design', design: section('Solo2'), replace: out[4].output.nodeId }; },
    (out) => ({ type: 'create_design', design: section('Boom'), replace: out[5].output.nodeId }),
    (out) => ({ type: 'create_design', design: section('X'), replace: out[1].output.pageId }),
  ], { failOnAppend: 'Boom block' });
  for (const out of outputs.slice(0, 6)) assert.equal(out.type, 'create_design', out.message);
  const page = plugin.page.children.find((n) => n.name === 'A — page');
  assert.deepEqual(page.children.map((n) => n.name), ['A', 'B2', 'C']);
  const solo = plugin.page.children.find((n) => n.name === 'Solo2');
  assert.deepEqual([solo.x, solo.y], [777, 333]);
  assert.equal(plugin.page.children.some((n) => n.name === 'Solo'), false);
  assert.equal(outputs[6].type, 'error', 'a failed replacement keeps the original');
  assert.ok(plugin.page.children.some((n) => n.name === 'Solo2'));
  assert.equal(plugin.page.children.some((n) => n.name === 'Boom'), false);
  assert.match(outputs[7].message, /not a whole page container/);
});

test('appendTo a middle section inserts directly below it; appendTo the page adds at the end', async () => {
  const { plugin, outputs } = await runSequence([
    () => ({ type: 'create_design', design: section('Hero') }),
    (out) => ({ type: 'create_design', design: section('Leagues'), appendTo: out[0].output.nodeId }),
    (out) => ({ type: 'create_design', design: section('Footer'), appendTo: out[1].output.pageId }),
    (out) => ({ type: 'create_design', design: section('Membership'), appendTo: out[1].output.nodeId }),
    (out) => ({ type: 'create_design', design: section('Legal'), appendTo: out[1].output.pageId }),
  ]);
  for (const out of outputs) assert.equal(out.type, 'create_design', out.message);
  const page = plugin.page.children.find((n) => n.name === 'Hero — page');
  assert.deepEqual(page.children.map((n) => n.name), ['Hero', 'Leagues', 'Membership', 'Footer', 'Legal']);
});

// Layout guides: Blueprint grid renders Figma layout grids; edit_design can add, change or remove them.
test('grid renders a column layout guide (and baseline) and the grid edit changes or removes it', async () => {
  const blueprint = { version: 1, name: 'Grid', palette: { ink: '#000000' }, root: { kind: 'stack', width: 1440, fill: 'ink', grid: { columns: 12, gutter: 20, margin: 40, baseline: 8 }, children: [] } };
  const { plugin, outputs } = await runSequence([
    () => ({ type: 'create_design', design: compileBlueprint(blueprint) }),
    (out) => ({ type: 'edit_design', edits: [{ op: 'grid', id: out[0].output.nodeId, columns: 6, gutter: 24, margin: 80 }] }),
    (out) => ({ type: 'edit_design', edits: [{ op: 'grid', id: out[0].output.nodeId, columns: 0 }] }),
  ]);
  for (const out of outputs) assert.notEqual(out.type, 'error', out.message);
  const root = plugin.page.children.find((n) => n.name === 'Grid');
  assert.equal(root.layoutGrids.length, 0, 'columns 0 removes the guides');
});

test('grid edit sets columns on a session frame', async () => {
  const { plugin, outputs } = await runSequence([
    () => ({ type: 'create_design', design: compileBlueprint({ version: 1, name: 'G2', palette: { ink: '#000000' }, root: { kind: 'stack', width: 1440, fill: 'ink', grid: { columns: 12, gutter: 20, margin: 40, baseline: 8 }, children: [] } }) }),
  ]);
  const root = plugin.page.children.find((n) => n.name === 'G2');
  assert.equal(JSON.stringify(root.layoutGrids.map((g) => g.pattern)), '["COLUMNS","GRID"]');
  assert.equal(JSON.stringify([root.layoutGrids[0].count, root.layoutGrids[0].gutterSize, root.layoutGrids[0].offset, root.layoutGrids[1].sectionSize]), '[12,20,40,8]');
  assert.equal(outputs[0].type, 'create_design');
});

// Append sections: later designs stack below a session frame inside one page container.
async function runSequence(steps, options = {}) {
  const identity = { sessionId: randomUUID(), token: '1'.repeat(32) };
  const outputs = [];
  let index = 0;
  let waiting = false;
  const respond = (payload) => ({ ok: true, json: async () => payload });
  const plugin = startPlugin({
    ...options,
    async fetch(url, init) {
      const path = new URL(url).pathname;
      if (path === '/connect') return respond({ ...identity, resume: '3'.repeat(32) });
      if (path === '/poll') {
        if (waiting || index >= steps.length) return respond({ command: null });
        waiting = true;
        const command = steps[index++](outputs, plugin);
        return respond({ command: { requestId: randomUUID(), deadline: Date.now() + 10_000, command } });
      }
      if (path === '/result') { outputs.push(JSON.parse(init.body).result); waiting = false; }
      return respond({});
    },
  });
  await plugin.request({ type: 'bridge-connect', code: '2'.repeat(32) });
  for (let i = 0; outputs.length < steps.length && i < 600; i++) await new Promise((resolve) => setTimeout(resolve, 20));
  await plugin.request({ type: 'bridge-disconnect' });
  return { plugin, outputs };
}
const section = (name, height = 300) => compileBlueprint({ version: 1, name, palette: { paper: '#EEEAE3' },
  root: { kind: 'stack', name, width: 1440, height, fill: 'paper', children: [{ kind: 'rect', name: `${name} block`, fill: 'paper', height: 10 }] } });

test('appendTo wraps a session frame in one page container and stacks sections below it', async () => {
  const { plugin, outputs } = await runSequence([
    () => ({ type: 'create_design', design: section('Hero', 900) }),
    ([hero]) => ({ type: 'create_design', design: section('Work'), appendTo: hero.output.nodeId }),
    ([, work]) => ({ type: 'create_design', design: section('Studio'), appendTo: work.output.pageId }),
  ]);
  assert.deepEqual(outputs.map((o) => o.type), ['create_design', 'create_design', 'create_design']);
  const [hero, work, studio] = outputs.map((o) => o.output);
  assert.equal(hero.pageId, undefined);
  assert.equal(work.pageId, studio.pageId, 'one page container is reused');
  const wrapper = plugin.page.children.find((n) => n.id === work.pageId);
  assert.match(wrapper.name, /— page$/);
  assert.equal(wrapper.layoutMode, 'VERTICAL');
  assert.deepEqual(wrapper.children.map((n) => n.name), ['Hero', 'Work', 'Studio']);
  assert.equal(plugin.page.children.filter((n) => n.name === 'Hero').length, 0, 'the hero moved into the container');
});

test('appendTo rejects frames outside the session and rolls back a failed append, restoring the original frame', async () => {
  const { plugin, outputs } = await runSequence([
    () => ({ type: 'create_design', design: section('Hero', 900) }),
    (_, mock) => ({ type: 'create_design', design: section('Stray'), appendTo: mock.existing.id }),
    ([hero]) => ({ type: 'create_design', design: section('Broken'), appendTo: hero.output.nodeId }),
  ], { failOnAppend: 'Broken block' });
  assert.match(outputs[1].message, /appendTo must be a frame created in this session/);
  assert.equal(outputs[2].type, 'error');
  const hero = plugin.page.children.find((n) => n.name === 'Hero');
  assert.ok(hero, 'hero is back on the page');
  assert.equal(plugin.page.children.some((n) => / — page$/.test(n.name ?? '')), false, 'no container left behind');
  assert.equal(plugin.page.children.some((n) => n.name === 'Broken' || n.name === 'Stray'), false);
});

test('appendTo refuses a section wider than the page', async () => {
  const wide = compileBlueprint({ version: 1, name: 'Wide', root: { kind: 'stack', name: 'Wide', width: 1600, children: [] } });
  const { plugin, outputs } = await runSequence([
    () => ({ type: 'create_design', design: section('Hero', 900) }),
    ([hero]) => ({ type: 'create_design', design: wide, appendTo: hero.output.nodeId }),
  ]);
  assert.match(outputs[1].message, /1600 px wide but the page is 1440 px/);
  assert.ok(plugin.page.children.find((n) => n.name === 'Hero'));
});

// Canvas reading and structured edits (priority 1 and 2).
const editable = compileBlueprint({ version: 1, name: 'Editable', palette: { paper: '#EEEAE3', ink: '#151412' },
  root: { kind: 'stack', name: 'Editable', width: 800, height: 400, fill: 'paper', pad: 20, gap: 10, children: [
    { kind: 'text', name: 'Headline', text: 'Old headline', font: { family: 'Inter', style: 'Regular' }, fontSize: 40, lineHeight: 44, color: 'ink' },
    { kind: 'rect', name: 'Swatch', fill: 'ink', width: 40, height: 40 },
    { kind: 'rect', name: 'Floating', fill: 'ink', width: 20, height: 20, x: 600, y: 300 },
  ] } });
const findName = (root, name) => find(root, name);

test('inspect_design lists page frames and describes a layer tree with ownership', async () => {
  const { plugin, outputs } = await runSequence([
    () => ({ type: 'create_design', design: editable }),
    () => ({ type: 'inspect_design', query: {} }),
    ([made]) => ({ type: 'inspect_design', query: { nodeId: made.output.nodeId, depth: 2 } }),
    (_, mock) => ({ type: 'inspect_design', query: { nodeId: mock.existing.id } }),
  ]);
  const list = outputs[1].output;
  assert.equal(list.page, 'Approved page');
  assert.deepEqual(list.frames.map((f) => [f.name ?? '', f.owned]).filter(([n]) => n === 'Editable'), [['Editable', true]]);
  const tree = outputs[2].output.node;
  assert.equal(tree.owned, true);
  assert.equal(tree.layout.mode, 'V');
  assert.equal(tree.fill, '#EEEAE3');
  const headline = tree.children.find((c) => c.name === 'Headline');
  assert.equal(headline.text.chars, 'Old headline');
  assert.equal(headline.text.font, 'Inter Regular');
  assert.equal(tree.children.find((c) => c.name === 'Floating').absolute, true);
  assert.equal(outputs[3].output.node.owned, false, 'pre-existing layers are readable but not owned');
});

test('edit_design applies typed edits to session layers and refuses others without partial changes', async () => {
  const ids = {};
  const { plugin, outputs } = await runSequence([
    () => ({ type: 'create_design', design: editable }),
    ([made], mock) => {
      const root = mock.page.children.find((n) => n.id === made.output.nodeId);
      for (const name of ['Headline', 'Swatch', 'Floating']) ids[name] = findName(root, name).id;
      return { type: 'edit_design', edits: [
        { op: 'text', id: ids.Headline, text: 'New headline' },
        { op: 'fontSize', id: ids.Headline, size: 56 },
        { op: 'fill', id: ids.Swatch, color: '#C2522B', opacity: 0.5 },
        { op: 'move', id: ids.Floating, x: 10, y: 12 },
        { op: 'rename', id: ids.Swatch, name: 'Accent swatch' },
      ] };
    },
    () => ({ type: 'edit_design', edits: [{ op: 'text', id: ids.Headline, text: 'Should not apply' }, { op: 'move', id: ids.Headline, x: 0, y: 0 }] }),
    (_, mock) => ({ type: 'edit_design', edits: [{ op: 'rename', id: mock.existing.id, name: 'Hijack' }] }),
    () => ({ type: 'edit_design', edits: [{ op: 'remove', id: ids.Floating }] }),
  ]);
  assert.equal(outputs[1].type, 'edit_design', outputs[1].message);
  assert.equal(outputs[1].output.applied, 5);
  const root = plugin.page.children.find((n) => n.name === 'Editable');
  const headline = findName(root, 'Headline');
  assert.equal(headline.content, 'New headline');
  assert.equal(headline.fontSize, 56);
  const swatch = findName(root, 'Accent swatch');
  assert.equal(swatch.fills[0].opacity, 0.5);
  assert.match(outputs[2].message, /placed by Auto Layout/);
  assert.equal(headline.content, 'New headline', 'a refused batch changes nothing');
  assert.match(outputs[3].message, /not created in this session/);
  assert.notEqual(plugin.existing.name, 'Hijack');
  assert.equal(outputs[4].output.applied, 1);
  assert.equal(findName(root, 'Floating'), undefined);
});

test('a text edit keeps each line of a two-colour headline in its own colour', async () => {
  const ink = [{ type: 'SOLID', color: { r: 0, g: 0, b: 0 } }];
  const grey = [{ type: 'SOLID', color: { r: 0.5, g: 0.5, b: 0.5 } }];
  let id;
  const { plugin, outputs } = await runSequence([
    () => ({ type: 'create_design', design: editable }),
    ([made], mock) => {
      const headline = findName(mock.page.children.find((n) => n.id === made.output.nodeId), 'Headline');
      id = headline.id;
      headline.content = 'Know\nlater.';
      headline.fills = mock.figma.mixed;
      headline.getStyledTextSegments = () => [
        { start: 0, end: 5, fills: ink, fontName: headline.fontName, fontSize: 64 },
        { start: 5, end: 11, fills: grey, fontName: headline.fontName, fontSize: 64 },
      ];
      headline.ranges = [];
      return { type: 'edit_design', edits: [{ op: 'text', id, text: 'See profit\nbefore closing.' }] };
    },
  ]);
  assert.equal(outputs[1].output?.applied, 1, outputs[1].message);
  const headline = findName(plugin.page.children.find((n) => n.name === 'Editable'), 'Headline');
  assert.equal(headline.content, 'See profit\nbefore closing.');
  const fills = headline.ranges.filter(([kind]) => kind === 'Fills').map(([, start, end, value]) => [start, end, value[0].color.r]);
  assert.deepEqual(fills, [[0, 11, 0], [11, 26, 0.5]]);
});

// Layout, order, radius, stroke and icon-colour edits (protocol 12).
const tuned = compileBlueprint({ version: 1, name: 'Tuned', palette: { paper: '#EEEAE3', ink: '#151412' },
  root: { kind: 'stack', name: 'Tuned', width: 800, fill: 'paper', pad: 20, gap: 10, children: [
    { kind: 'rect', name: 'First', fill: 'ink', width: 40, height: 40, radius: 4, stroke: 'ink', strokeWidth: 1 },
    { kind: 'rect', name: 'Second', fill: 'ink', width: 40, height: 40 },
    { kind: 'icon', name: 'Mark', icon: 'crown-simple', size: 24, color: 'ink' },
  ] } });

test('edit_design changes layout, order, radius, stroke and icon colour, and a failing batch undoes them', async () => {
  const ids = {};
  const { plugin, outputs } = await runSequence([
    () => ({ type: 'create_design', design: tuned, icons: { 'crown-simple:regular': crown } }),
    ([made], mock) => {
      const root = mock.page.children.find((n) => n.id === made.output.nodeId);
      ids.root = root.id;
      for (const name of ['First', 'Second', 'Mark']) ids[name] = find(root, name).id;
      return { type: 'edit_design', edits: [
        { op: 'layout', id: ids.root, gap: 24, pad: [8, 16, 8, 16], align: 'center', justify: 'space-between' },
        { op: 'order', id: ids.Second, index: 0 },
        { op: 'order', id: ids.Mark, index: 0 },
        { op: 'order', id: ids.Mark, index: 2 },
        { op: 'radius', id: ids.First, radius: 12 },
        { op: 'stroke', id: ids.First, color: '#C2522B', weight: 2, align: 'outside' },
        { op: 'recolor', id: ids.Mark, color: '#00804B' },
      ] };
    },
    () => ({ type: 'inspect_design', query: { nodeId: ids.root, depth: 1 } }),
    () => ({ type: 'edit_design', edits: [
      { op: 'layout', id: ids.root, gap: 99 },
      { op: 'stroke', id: ids.First, weight: 0 },
      { op: 'order', id: ids.First, index: 9 },
    ] }),
    () => ({ type: 'edit_design', edits: [{ op: 'recolor', id: ids.root, color: '#000000' }] }),
  ]);
  assert.equal(outputs[1].output?.applied, 7, outputs[1].message);
  const root = plugin.page.children.find((n) => n.id === ids.root);
  assert.deepEqual([root.itemSpacing, root.paddingTop, root.paddingRight, root.counterAxisAlignItems, root.primaryAxisAlignItems], [24, 8, 16, 'CENTER', 'SPACE_BETWEEN']);
  assert.deepEqual(root.children.map((n) => n.name), ['Second', 'First', 'Mark']);
  const first = find(root, 'First');
  assert.equal(first.cornerRadius, 12);
  const plain = (value) => JSON.parse(JSON.stringify(value)); // values from the plugin's sandbox realm
  assert.deepEqual(plain([first.strokes[0].color, first.strokeWeight, first.strokeAlign]), [{ r: 194 / 255, g: 82 / 255, b: 43 / 255 }, 2, 'OUTSIDE']);
  assert.deepEqual(plain(find(root, 'Mark').vector.fills[0].color), { r: 0, g: 128 / 255, b: 75 / 255 });
  const tree = outputs[2].output.node;
  assert.deepEqual([tree.layout.align, tree.layout.justify], ['center', 'space-between']);
  assert.equal(tree.children.find((c) => c.name === 'First').stroke, '#C2522B 2 outside');
  assert.match(outputs[3].message, /index 9 is past the last of 3/);
  assert.equal(root.itemSpacing, 24, 'a refused batch changes nothing');
  assert.equal(first.strokes.length, 1);
  assert.match(outputs[4].message, /no vector shapes to recolour/);
});

test('a failure part-way through a batch undoes layout, order and stroke edits', async () => {
  const ids = {};
  const { plugin, outputs } = await runSequence([
    () => ({ type: 'create_design', design: tuned, icons: { 'crown-simple:regular': crown } }),
    ([made], mock) => {
      const root = mock.page.children.find((n) => n.id === made.output.nodeId);
      ids.root = root.id;
      for (const name of ['First', 'Second']) ids[name] = find(root, name).id;
      // The stroke is a gradient, so an opacity-only change fails after the earlier edits ran.
      find(root, 'Second').strokes = [{ type: 'GRADIENT_LINEAR', gradientStops: [] }];
      return { type: 'edit_design', edits: [
        { op: 'layout', id: ids.root, gap: 40, align: 'end' },
        { op: 'order', id: ids.Second, index: 0 },
        { op: 'stroke', id: ids.First, weight: 0 },
        { op: 'stroke', id: ids.Second, opacity: 0.5 },
      ] };
    },
  ]);
  assert.match(outputs[1].message, /not a solid colour/);
  const root = plugin.page.children.find((n) => n.id === ids.root);
  assert.equal(root.itemSpacing, 10);
  assert.notEqual(root.counterAxisAlignItems, 'MAX');
  assert.deepEqual(root.children.map((n) => n.name), ['First', 'Second', 'Mark']);
  assert.equal(find(root, 'First').strokes.length, 1);
});

test('create_design keeps the blueprint on the root and get_blueprint returns it with later edits', async () => {
  const ids = {};
  const source = { kind: 'blueprint', json: JSON.stringify({ version: 1, name: 'Tuned' }) };
  const { outputs } = await runSequence([
    () => ({ type: 'create_design', design: tuned, icons: { 'crown-simple:regular': crown }, source }),
    ([made], mock) => {
      const root = mock.page.children.find((n) => n.id === made.output.nodeId);
      ids.root = root.id;
      ids.First = find(root, 'First').id;
      ids.Second = find(root, 'Second').id;
      return { type: 'edit_design', edits: [{ op: 'radius', id: ids.First, radius: 8 }, { op: 'remove', id: ids.Second }] };
    },
    () => ({ type: 'get_blueprint', query: { nodeId: ids.First } }),
    (_, mock) => ({ type: 'get_blueprint', query: { nodeId: mock.existing.id } }),
  ], { pluginId: '1234567890' });
  assert.equal(outputs[0].output.warnings, undefined, JSON.stringify(outputs[0]));
  assert.equal(outputs[1].output?.applied, 2, outputs[1].message);
  const record = outputs[2].output;
  assert.equal(record.nodeId, ids.root, 'a child resolves to its section');
  assert.equal(record.kind, 'blueprint');
  assert.equal(record.source, source.json);
  assert.deepEqual(record.edits.map((e) => [e.path, e.op.op]), [['First', 'radius'], ['Second', 'remove']]);
  assert.match(outputs[3].message, /limited to layers created in this session/);
});

test('without plugin storage the design still renders, with a warning, and get_blueprint explains', async () => {
  let rootId;
  const { outputs } = await runSequence([
    () => ({ type: 'create_design', design: section('Plain'), source: { kind: 'blueprint', json: '{}' } }),
    ([made]) => { rootId = made.output.nodeId; return { type: 'get_blueprint', query: { nodeId: rootId } }; },
  ]);
  assert.equal(outputs[0].type, 'create_design');
  assert.match(outputs[0].output.warnings.join(' '), /did not allow the blueprint/);
  assert.match(outputs[1].message, /No blueprint is stored/);
});

test('a canvas selection change tells the UI what could be handed over, by name only', async () => {
  const { page, existing, messages, emit } = startPlugin();
  emit('selectionchange');
  // Messages come from the plugin's own realm: compare their JSON.
  const last = () => JSON.parse(JSON.stringify(messages.filter((m) => m.type === 'bridge-selection').at(-1)));
  // A rectangle is not a frame: named, with the reason, nothing editable.
  assert.deepEqual(last(), { type: 'bridge-selection', count: 1, names: ['Existing user layer'], owned: 0, reason: 'Only frames can be handed to the AI.' });
  page.selection = [];
  emit('selectionchange');
  assert.deepEqual(last(), { type: 'bridge-selection', count: 0, names: [], owned: 0 });
  assert.equal(existing.name, 'Existing user layer'); // nothing was changed
});

test('the working state names the frame from the command, not from the user selection', async () => {
  const ids = {};
  const { plugin } = await runSequence([
    () => ({ type: 'create_design', design: editable }),
    ([made], mock) => {
      const root = mock.page.children.find((n) => n.id === made.output.nodeId);
      ids.headline = findName(root, 'Headline').id;
      mock.page.selection = [mock.existing]; // the user clicks a different layer meanwhile
      return { type: 'edit_design', edits: [{ op: 'text', id: ids.headline, text: 'Named target' }] };
    },
    (_, mock) => { mock.page.selection = [mock.existing]; return { type: 'import_canvas_image' }; },
  ]);
  const states = plugin.messages.filter((m) => m.type === 'bridge-state').map((m) => JSON.parse(JSON.stringify(m)));
  const running = (kind) => states.find((m) => m.activity === `Running ${kind}…`);
  // The edit names the session frame it changes (the root), not the selected user layer.
  assert.deepEqual(running('edit_design').target, { name: 'Editable', rel: 'in' });
  // Saving the selected image is the one command that uses the selection, and says so.
  assert.deepEqual(running('import_canvas_image').target, { name: 'Existing user layer', rel: 'selected' });
  assert.equal(running('create_design').target, undefined);
});

test('Undo takes back only the frames the user handed over; the AI keeps its own', async () => {
  const identity = { sessionId: randomUUID(), token: '1'.repeat(32) };
  const queue = [{ type: 'create_design', design: editable }];
  const results = [];
  const respond = (payload) => ({ ok: true, json: async () => payload });
  const plugin = startPlugin({
    async fetch(url, init) {
      const path = new URL(url).pathname;
      if (path === '/connect') return respond({ ...identity, resume: '3'.repeat(32) });
      if (path === '/poll') {
        const command = queue.shift();
        return respond({ command: command ? { requestId: randomUUID(), deadline: Date.now() + 10_000, command } : null });
      }
      if (path === '/result') results.push(JSON.parse(init.body).result);
      return respond({});
    },
  });
  const json = (m) => JSON.parse(JSON.stringify(m));
  const states = () => plugin.messages.filter((m) => m.type === 'bridge-state').map(json);
  const handed = () => json(plugin.messages.filter((m) => m.type === 'bridge-handed').at(-1));
  try {
    await plugin.request({ type: 'bridge-connect', code: '2'.repeat(32) });
    for (let i = 0; results.length < 1 && i < 200; i++) await new Promise((resolve) => setTimeout(resolve, 20));
    const aiFrames = states().at(-1).frames;
    assert.ok(aiFrames >= 1);
    // The AI's own frame is never listed as handed over.
    assert.deepEqual(handed(), { type: 'bridge-handed', frames: [], last: [] });

    const mine = plugin.figma.createFrame();
    mine.name = 'My hero';
    mine.layoutMode = 'NONE';
    plugin.page.selection = [mine];
    await plugin.request({ type: 'bridge-adopt' });
    assert.deepEqual(handed(), { type: 'bridge-handed', frames: [{ id: mine.id, name: 'My hero' }], last: [mine.id] });
    assert.equal(states().at(-1).frames, aiFrames + 1);

    // Only IDs from the handed list are accepted: releasing the AI's frame changes nothing.
    const aiRoot = results[0].output.nodeId;
    await plugin.request({ type: 'bridge-release', ids: [aiRoot] });
    assert.equal(states().at(-1).frames, aiFrames + 1);

    await plugin.request({ type: 'bridge-release', ids: [mine.id] });
    assert.deepEqual(handed(), { type: 'bridge-handed', frames: [], last: [] });
    assert.equal(states().at(-1).frames, aiFrames);
    assert.equal(states().at(-1).activity, 'Took back 1 frame from the AI.');
    // After Undo the frame is private again: an edit is refused.
    queue.push({ type: 'edit_design', edits: [{ op: 'text', id: mine.id, text: 'x' }] });
    for (let i = 0; results.length < 2 && i < 200; i++) await new Promise((resolve) => setTimeout(resolve, 20));
    assert.match(results[1].message, /session|owned|read-only/i);
    assert.equal(mine.name, 'My hero');
  } finally {
    await plugin.request({ type: 'bridge-disconnect' });
  }
});
