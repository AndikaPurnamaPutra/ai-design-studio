import {
  BRIDGE_URL, DEFAULT_PREVIEW_EDGE, MAX_PREVIEW_BYTES, RESUME_MS, approval, commandResult, credentials, pollReply,
  type BridgeAction, type BridgeCommand, type BridgeCredentials, type BridgeHanded, type BridgeSelection, type BridgeState, type CommandEnvelope, type ResultInput,
} from '../bridge';
import { lookupFonts } from '../schema/fonts';
import { formaAssets } from '../fixtures/assets';
import { MAX_IMPORT_BYTES, inspectImage } from '../schema/image';
import { adoptPageContainer, isPageContainer, releasePageContainer, renderDesign } from './render';
import { applyEdits, inspectCanvas } from './canvas';
import { readBlueprint, recordEdits, saveSource } from './stored-blueprint';
import { MAX_REMEMBERED, keepRemembered, type Remembered } from './remembered';
import { adoption, handOver, keepHanded, type AdoptNode, type Handed } from './adopt';

type Session = {
  identity: BridgeCredentials;
  documentId: string;
  page: PageNode;
  frames: Map<string, FrameNode>;
};

function within<T>(operation: Promise<T>, milliseconds: number, message: string): Promise<T> {
  let timer: number | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), Math.max(0, milliseconds));
  });
  return Promise.race([operation, timeout]).finally(() => {
    if (timer !== undefined) clearTimeout(timer);
  });
}

/** The bridge answered with an error (as opposed to being unreachable). */
class Rejected extends Error {}

const RESUME_RETRY_MS = 2_000;
const RESUME_RETRY_MAX_MS = 15_000;
// expiresAt mirrors the bridge grant; tokens saved by older builds lack it and get a full window.
type Resume = { token: string; document: string; pageId: string; page: string; expiresAt?: number };

/** clientStorage is best effort: development plugins without a manifest ID may not support it. */
async function stored<T>(key: string): Promise<T | undefined> {
  try { return await figma.clientStorage.getAsync(key) as T | undefined; } catch { return undefined; }
}
async function store(key: string, value: unknown) {
  try { if (value === undefined) await figma.clientStorage.deleteAsync(key); else await figma.clientStorage.setAsync(key, value); } catch { /* unavailable */ }
}
/** Without a manifest ID, Figma cannot keep clientStorage across runs, so the token and frame list die with the plugin. */
async function canPersist() {
  if (!figma.pluginId) return false;
  try {
    await figma.clientStorage.setAsync('persist-check', 1);
    return (await figma.clientStorage.getAsync('persist-check')) === 1;
  } catch { return false; }
}

async function post(route: string, body: object): Promise<unknown> {
  const operation = async () => {
    let response: FetchResponse;
    try {
      response = await fetch(BRIDGE_URL + route, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body), redirect: 'error',
      });
    } catch {
      throw new Error('Cannot reach the local bridge. Check the MCP client and relaunch the plugin if needed.');
    }
    const data: unknown = await response.json().catch(() => undefined);
    if (!response.ok) {
      const message = data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
        ? data.error.slice(0, 500) : 'The local bridge rejected the request.';
      throw new Rejected(message);
    }
    return data;
  };
  return within(operation(), 4000, 'The local bridge did not respond. Reconnect in Figma.');
}

/** A layer is owned when it, or an ancestor, is a root or page container the agent created (this run or remembered). */
function owns(current: Session, node: BaseNode) {
  for (let n: BaseNode | null = node; n && n.type !== 'PAGE'; n = n.parent) {
    const frame = current.frames.get(n.id);
    if (frame && !frame.removed) return true;
  }
  return false;
}

export function createBridgeController() {
  let session: Session | undefined;
  let connectionAttempt = 0;
  let pollTimer: number | undefined;
  let state: BridgeState = { type: 'bridge-state', status: 'disconnected' };
  // Frames the agent created, kept across sessions while the plugin runs and remembered per document.
  const owned = new Map<string, FrameNode>();
  let resume: Resume | undefined;
  let persistent: boolean | undefined;
  const docName = () => figma.root.name.slice(0, 200) || 'Figma Design';
  const ownedKey = () => `owned:${docName()}`;
  // Frames the user handed over (not the AI's own), so each hand-over can be taken back; newest last.
  const handedKey = () => `handed:${docName()}`;
  let handed: Handed[] = [];
  let lastHanded: string[] = [];
  let sentHanded = '';

  async function remember() {
    const items: Remembered[] = [];
    for (const [id, frame] of owned) {
      if (frame.removed) continue;
      const inPage = frame.parent?.type === 'FRAME' && isPageContainer(frame.parent.id);
      items.push({ id, name: frame.name, ...(isPageContainer(id) ? { container: true } : {}), ...(inPage ? { inPage: true } : {}) });
    }
    await store(ownedKey(), keepRemembered(items));
  }

  /** Restores remembered frames that still exist with the same name; anything else stays read-only. */
  const restored = (async () => {
    const items = await stored<Remembered[]>(ownedKey());
    for (const item of Array.isArray(items) ? items.slice(-MAX_REMEMBERED) : []) {
      if (!item || typeof item.id !== 'string' || typeof item.name !== 'string') continue;
      const node = await figma.getNodeByIdAsync(item.id).catch(() => null);
      if (!node || node.type !== 'FRAME' || node.removed || node.name !== item.name) continue;
      owned.set(node.id, node);
      if (item.container) adoptPageContainer(node.id);
    }
    const savedHanded = await stored<Handed[]>(handedKey());
    if (Array.isArray(savedHanded)) {
      handed = keepHanded(savedHanded.filter((group) => group && typeof group.id === 'string' && typeof group.name === 'string'
        && Array.isArray(group.ids) && Array.isArray(group.containers)), new Set(owned.keys()));
    }
    const saved = await stored<Resume>('resume');
    if (saved && typeof saved.token === 'string' && /^[0-9a-f]{32}$/.test(saved.token)) resume = saved;
    persistent = await canPersist();
  })();

  function setResume(next: Resume | undefined) {
    resume = next;
    void store('resume', next);
  }

  /** Lists the user's hand-overs for the panel (names only), with the latest one for Undo. */
  function postHanded() {
    handed = keepHanded(handed, new Set(owned.keys()));
    lastHanded = lastHanded.filter((id) => handed.some((group) => group.id === id));
    const message = { type: 'bridge-handed', frames: handed.map(({ id, name }) => ({ id, name })), last: lastHanded } satisfies BridgeHanded;
    const text = JSON.stringify(message);
    if (text === sentHanded) return; // Sent only when the list changes.
    sentHanded = text;
    figma.ui.postMessage(message);
  }

  function update(next: Omit<BridgeState, 'type' | 'document' | 'frames' | 'until'>) {
    let frames = 0;
    for (const frame of owned.values()) if (!frame.removed) frames++;
    const live = next.status !== 'disconnected';
    state = {
      type: 'bridge-state', ...next, ...(persistent === undefined ? {} : { persistent }),
      ...(live ? { document: docName(), frames, ...(resume?.expiresAt ? { until: Math.round(resume.expiresAt) } : {}) } : {}),
    };
    figma.ui.postMessage(state);
    postHanded();
  }

  function disconnect(error?: string) {
    connectionAttempt++;
    if (pollTimer !== undefined) clearTimeout(pollTimer);
    const previous = session;
    session = undefined;
    if (previous) void post('/disconnect', previous.identity).catch(() => {});
    update({ status: 'disconnected', error });
  }

  /** The user pressed Disconnect: revoke the session and forget the resume token. */
  function userDisconnect() {
    setResume(undefined);
    disconnect();
  }

  /** The session was lost (bridge or AI client restart): reconnect with the resume token if it fits this page. */
  function lost(error: string) {
    connectionAttempt++;
    if (pollTimer !== undefined) clearTimeout(pollTimer);
    session = undefined;
    if (resume && resume.document === docName() && resume.pageId === figma.currentPage.id) void reconnect();
    else update({ status: 'disconnected', error });
  }

  async function start(identity: BridgeCredentials, attempt: number) {
    const page = figma.currentPage;
    if (attempt !== connectionAttempt || page.id !== (resume?.pageId ?? page.id)) {
      void post('/disconnect', identity).catch(() => {});
      return;
    }
    const current: Session = { identity, documentId: figma.root.id, page, frames: owned };
    session = current;
    update({ status: 'connected', sessionId: identity.sessionId, page: page.name.slice(0, 200) || 'Page', activity: 'Waiting for a command.' });
    await poll(current);
  }

  /** Keeps trying for as long as the grant lives: the AI client may be closed for a while. Backs off to 15 s. */
  async function reconnect() {
    const attempt = ++connectionAttempt;
    const until = resume?.expiresAt ?? Date.now() + RESUME_MS;
    const page = figma.currentPage;
    let wait = RESUME_RETRY_MS;
    update({ status: 'connecting', page: page.name.slice(0, 200) || 'Page', activity: 'Reconnecting…' });
    while (attempt === connectionAttempt && resume && Date.now() < until) {
      if (figma.currentPage.id !== resume.pageId) break;
      try {
        const identity = credentials.parse(await post('/resume', { resume: resume.token, document: resume.document, page: resume.page }));
        await start(identity, attempt);
        return;
      } catch (error) {
        if (error instanceof Rejected) {
          setResume(undefined);
          if (attempt === connectionAttempt) disconnect(error.message);
          return;
        }
      }
      await new Promise((resolve) => setTimeout(resolve, wait));
      wait = Math.min(wait * 2, RESUME_RETRY_MAX_MS);
      if (attempt === connectionAttempt) update({ status: 'connecting', page: page.name.slice(0, 200) || 'Page', activity: 'Waiting for the AI client…' });
    }
    if (attempt === connectionAttempt) disconnect('Could not reconnect. Pair again with a new code.');
  }


  function check(current: Session, deadline = Infinity) {
    if (session !== current || figma.root.id !== current.documentId || figma.currentPage.id !== current.page.id) {
      throw new Error('The approved Figma page is no longer active. Reconnect on the intended page.');
    }
    if (Date.now() >= deadline) throw new Error('The command expired. Check the canvas before retrying.');
  }

  async function execute(current: Session, envelope: CommandEnvelope): Promise<ResultInput['result']> {
    const { command, deadline, requestId } = envelope;
    check(current, deadline);
    switch (command.type) {
      case 'get_available_fonts': {
        const available = await figma.listAvailableFontsAsync();
        check(current, deadline);
        return { type: command.type, output: lookupFonts(available.map(({ fontName }) => fontName), command.query) };
      }
      case 'create_design': {
        // Library images arrive as bytes keyed by asset ID; each is checked before Figma decodes it.
        const assets = new Map(formaAssets);
        for (const [id, data] of Object.entries(command.images ?? {})) {
          const bytes = figma.base64Decode(data);
          try { inspectImage(bytes); } catch (error) { throw new Error(`Image "${id}": ${(error as Error).message}`); }
          assets.set(id, bytes);
        }
        const icons = new Map(Object.entries(command.icons ?? {}));
        // Appending is limited to frames (or page containers) created in this session on the approved page.
        let appendTo: FrameNode | undefined;
        if (command.appendTo) {
          appendTo = current.frames.get(command.appendTo);
          if (!appendTo || appendTo.removed || (appendTo.parent?.id !== current.page.id && appendTo.parent?.parent?.id !== current.page.id)) {
            throw new Error('appendTo must be a frame created in this session on the approved page.');
          }
        }
        let replace: FrameNode | undefined;
        if (command.replace) {
          if (command.appendTo) throw new Error('Use either appendTo or replace, not both.');
          replace = current.frames.get(command.replace);
          const parent = replace?.parent;
          const inContainer = parent?.type === 'FRAME' && isPageContainer(parent.id) && parent.parent?.id === current.page.id;
          if (!replace || replace.removed || isPageContainer(replace.id) || !(parent?.id === current.page.id || inContainer)) {
            throw new Error('replace must be a root or section created in this session on the approved page (not a whole page container).');
          }
        }
        const { root, page, library, warnings } = await renderDesign(command.design, assets, async () => {
          check(current, deadline);
          await post('/check', { ...current.identity, requestId });
          check(current, deadline);
        }, icons, appendTo, (name) => {
          // Reuse a Components frame the agent created for this page, if it is still on the approved page.
          for (const frame of current.frames.values()) {
            if (!frame.removed && frame.name === name && frame.parent?.id === current.page.id) return frame;
          }
          return undefined;
        }, replace);
        if (command.source) {
          const warning = saveSource(root, command.source);
          if (warning) warnings.push(warning);
        }
        if (replace) current.frames.delete(replace.id);
        current.frames.set(root.id, root);
        if (page) current.frames.set(page.id, page);
        if (library) current.frames.set(library.id, library);
        await remember();
        return { type: command.type, output: { nodeId: root.id, ...(page ? { pageId: page.id } : {}), ...(warnings.length ? { warnings } : {}) } };
      }
      case 'inspect_design': {
        const output = await inspectCanvas(current.page, (node) => owns(current, node), command.query);
        check(current, deadline);
        return { type: command.type, output };
      }
      case 'edit_design': {
        const output = await applyEdits(current.page, (node) => owns(current, node), command.edits, async () => {
          check(current, deadline);
          await post('/check', { ...current.identity, requestId });
          check(current, deadline);
        }, recordEdits);
        await remember(); // Renames and removals change what can be restored later.
        return { type: command.type, output };
      }
      case 'get_blueprint': {
        const node = await figma.getNodeByIdAsync(command.query.nodeId);
        let onPage = false;
        for (let n: BaseNode | null = node; n; n = n.parent) if (n.id === current.page.id) { onPage = true; break; }
        if (!node || !onPage || !owns(current, node)) throw new Error('get_blueprint is limited to layers created in this session on the approved page.');
        const output = readBlueprint(node);
        if (!output) throw new Error('No blueprint is stored on this layer or its parents. Sections rendered before protocol 12, or by a plugin without storage, have none; inspect_design instead.');
        return { type: command.type, output };
      }
      case 'import_canvas_image': {
        // Only the user's own selection on the approved page: no node IDs from the agent.
        const selection = current.page.selection;
        if (selection.length !== 1) throw new Error('Select exactly one image layer on the approved page, then ask again.');
        const node = selection[0];
        const fills = 'fills' in node && Array.isArray(node.fills) ? node.fills as readonly Paint[] : [];
        const fill = [...fills].reverse().find((p): p is ImagePaint => p.type === 'IMAGE' && p.visible !== false && !!p.imageHash);
        if (!fill) throw new Error('The selected layer has no image fill. Select the image itself (for example, one placed by the Lummi plugin).');
        const image = figma.getImageByHash(fill.imageHash!);
        if (!image) throw new Error('Figma could not read that image.');
        let bytes = await image.getBytesAsync();
        check(current, deadline);
        if (bytes.length > MAX_IMPORT_BYTES && 'exportAsync' in node) {
          // Very large originals (for example 8K PNGs): export the selected layer as a JPEG up to 4096 px instead.
          const edge = Math.max(node.width, node.height, 1);
          bytes = await node.exportAsync({ format: 'JPG', constraint: { type: 'SCALE', value: Math.min(3, 4096 / edge) } });
          check(current, deadline);
        }
        if (bytes.length > MAX_IMPORT_BYTES) throw new Error(`The image is larger than ${MAX_IMPORT_BYTES / 1_000_000} MB.`);
        inspectImage(bytes, false); // PNG, JPEG or GIF only
        return { type: command.type, output: { name: node.name.slice(0, 200), data: figma.base64Encode(bytes) } };
      }
      case 'export_design_preview': {
        // Session roots, and any frame inside them (such as one section of a page container).
        const found = await figma.getNodeByIdAsync(command.nodeId);
        let onPage = false;
        for (let n: BaseNode | null = found; n; n = n.parent) if (n.id === current.page.id) { onPage = true; break; }
        const node = found && found.type === 'FRAME' && !found.removed && onPage && owns(current, found) ? found : undefined;
        if (!node) {
          throw new Error('Preview is limited to frames created in this session on the approved page.');
        }
        const scale = Math.min(1, (command.maxEdge ?? DEFAULT_PREVIEW_EDGE) / Math.max(node.width, node.height, 1));
        if (scale < 0.01) throw new Error('The frame is too large for a preview.');
        const bytes = await node.exportAsync({ format: 'PNG', constraint: { type: 'SCALE', value: scale } });
        check(current, deadline);
        if (bytes.length > MAX_PREVIEW_BYTES) throw new Error('The PNG exceeds the preview size limit. Retry with a smaller maxEdge.');
        return { type: command.type, output: { nodeId: node.id, png: figma.base64Encode(bytes) } };
      }
    }
  }

  /** Names what a command works on, from its own node IDs (the nearest session frame or section), for the UI. */
  async function describe(current: Session, command: BridgeCommand): Promise<BridgeState['target']> {
    const named = async (id: string) => {
      const node = await figma.getNodeByIdAsync(id).catch(() => null);
      let at: BaseNode | null = node;
      while (at && !current.frames.has(at.id) && at.parent && at.parent.type !== 'PAGE') at = at.parent;
      return (at ?? node)?.name.slice(0, 200) || undefined;
    };
    const target = async (id: string | undefined, rel: 'in' | 'below' | 'replacing') => {
      const name = id ? await named(id) : undefined;
      return name ? { name, rel } : undefined;
    };
    switch (command.type) {
      case 'create_design':
        if (command.replace) return target(command.replace, 'replacing');
        return command.appendTo ? target(command.appendTo, isPageContainer(command.appendTo) ? 'in' : 'below') : undefined;
      case 'edit_design': return target(command.edits[0]?.id, 'in');
      case 'inspect_design': return target(command.query.nodeId, 'in');
      case 'get_blueprint': return target(command.query.nodeId, 'in');
      case 'export_design_preview': return target(command.nodeId, 'in');
      case 'import_canvas_image': {
        const picked = current.page.selection;
        return { name: picked.length === 1 ? picked[0].name.slice(0, 200) || 'Image' : `${picked.length} layers`, rel: 'selected' };
      }
      default: return undefined;
    }
  }

  async function poll(current: Session) {
    try {
      check(current);
      const { command } = pollReply.parse(await post('/poll', current.identity));
      check(current);
      if (command) {
        const context = { status: 'connected' as const, sessionId: current.identity.sessionId, page: current.page.name.slice(0, 200) || 'Page' };
        const target = await describe(current, command.command).catch(() => undefined);
        update({ ...context, activity: `Running ${command.command.type}…`, ...(target ? { target } : {}) });
        let result: ResultInput['result'];
        try {
          result = commandResult.parse(await within(
            execute(current, command), command.deadline - Date.now(), 'Figma command timed out.',
          ));
        } catch (error) {
          result = { type: 'error', message: error instanceof Error && error.message ? error.message.slice(0, 500) : 'Figma command failed.' };
        }
        check(current);
        await post('/result', { ...current.identity, requestId: command.requestId, result });
        check(current);
        update({
          ...context, activity: `${command.command.type} ${result.type === 'error' ? 'failed' : 'completed'}.`, ...(target ? { target } : {}),
          error: result.type === 'error' ? result.message : undefined,
        });
      }
      pollTimer = setTimeout(() => { void poll(current); }, 750);
    } catch (error) {
      if (session === current) lost(error instanceof Error ? error.message : 'The bridge disconnected.');
    }
  }

  // Reopening the plugin on the same page reconnects with a saved resume token.
  void restored.then(() => {
    if (state.status === 'disconnected' && resume && resume.document === docName() && resume.pageId === figma.currentPage.id) void reconnect();
  });

  /** Tells the UI what is selected and whether it could be handed over. Names only; nothing is changed. */
  function selection() {
    const nodes = figma.currentPage.selection;
    const pageId = session?.page.id ?? figma.currentPage.id;
    let reason: string | undefined;
    if (nodes.length > 0) {
      if (session && figma.currentPage.id !== session.page.id) reason = 'Open the connected page first.';
      else {
        try { adoption(nodes as unknown as AdoptNode[], pageId); } catch (error) { reason = error instanceof Error ? error.message.slice(0, 200) : 'This selection cannot be handed over.'; }
      }
    }
    figma.ui.postMessage({
      type: 'bridge-selection',
      count: nodes.length,
      names: nodes.slice(0, 3).map((node) => node.name.slice(0, 80)),
      owned: nodes.filter((node) => owned.has(node.id)).length,
      ...(reason ? { reason } : {}),
    } satisfies BridgeSelection);
  }

  return {
    selection,
    async handle(action: BridgeAction) {
      if (action.type === 'bridge-status') {
        await restored; // The UI asks once on open; answer with the persistence check included.
        figma.ui.postMessage({ ...state, ...(persistent === undefined ? {} : { persistent }) });
        selection();
        sentHanded = ''; // A reopened panel needs the list again.
        postHanded();
        return;
      }
      if (action.type === 'bridge-disconnect') {
        userDisconnect();
        return;
      }
      if (action.type === 'bridge-release') {
        // The user takes back frames they handed over. Only their own hand-overs: the AI's frames stay editable.
        const taking = handed.filter((group) => action.ids.includes(group.id));
        for (const group of taking) {
          for (const id of group.ids) owned.delete(id);
          for (const id of group.containers) releasePageContainer(id);
        }
        handed = handed.filter((group) => !taking.includes(group)); // postHanded drops them from lastHanded too.
        await remember();
        await store(handedKey(), handed);
        selection();
        update({ status: state.status, sessionId: state.sessionId, page: state.page, error: undefined, activity: `Took back ${taking.length} frame${taking.length === 1 ? '' : 's'} from the AI.` });
        return;
      }
      if (action.type === 'bridge-adopt') {
        // The user, not the agent, hands selected frames over: only from the plugin UI, only on the approved page.
        const current = session;
        try {
          if (!current) throw new Error('Connect first, then select the frame to hand over.');
          if (figma.currentPage.id !== current.page.id) throw new Error('Open the connected page first.');
          const picked = figma.currentPage.selection as unknown as AdoptNode[];
          const adopted = adoption(picked, current.page.id);
          const { frames, containers } = adopted;
          const names = new Map(figma.currentPage.selection.map((node) => [node.id, node.name]));
          const groups = handOver(adopted, picked, names, new Set(owned.keys()), new Set(containers.filter(isPageContainer)));
          for (const frame of frames) current.frames.set(frame.id, frame as unknown as FrameNode);
          for (const id of containers) adoptPageContainer(id);
          for (const frame of frames) if (frame.parent?.id === current.page.id && !containers.includes(frame.id)) releasePageContainer(frame.id);
          await remember();
          handed = keepHanded([...handed, ...groups], new Set(owned.keys()));
          lastHanded = groups.map((group) => group.id);
          await store(handedKey(), handed);
          selection(); // The handed frames now count as editable.
          update({ status: state.status, sessionId: state.sessionId, page: state.page, error: undefined, activity: `Handed ${frames.length} frame${frames.length === 1 ? '' : 's'} to the AI.` });
        } catch (error) {
          update({ status: state.status, sessionId: state.sessionId, page: state.page, activity: state.activity, error: error instanceof Error ? error.message : 'Could not hand over the selection.' });
        }
        return;
      }
      if (state.status !== 'disconnected') return;
      await restored;
      const attempt = ++connectionAttempt;
      const document = figma.root;
      const page = figma.currentPage;
      // First pairing, not a reconnect: the UI keeps the code field and shows that the code is being checked.
      update({ status: 'connecting', page: page.name.slice(0, 200) || 'Page', activity: 'Checking the code…' });
      try {
        const names = { document: document.name.slice(0, 200) || 'Figma Design', page: page.name.slice(0, 200) || 'Page' };
        const { resume: token, ...identity } = approval.parse(await post('/connect', { code: action.code, ...names }));
        setResume({ token, document: names.document, page: names.page, pageId: page.id, expiresAt: Date.now() + RESUME_MS });
        if (attempt !== connectionAttempt || figma.currentPage.id !== page.id || figma.root.id !== document.id) {
          void post('/disconnect', identity).catch(() => {});
          if (attempt === connectionAttempt) disconnect('The active page changed. Connect again on the intended page.');
          return;
        }
        await start(identity, attempt);
      } catch (error) {
        if (attempt === connectionAttempt) disconnect(error instanceof Error ? error.message : 'Could not connect.');
      }
    },
  };
}
