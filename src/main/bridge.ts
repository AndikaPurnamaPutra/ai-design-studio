import {
  BRIDGE_URL, DEFAULT_PREVIEW_EDGE, MAX_PREVIEW_BYTES, commandResult, credentials, pollReply,
  type BridgeAction, type BridgeCredentials, type BridgeState, type CommandEnvelope, type ResultInput,
} from '../bridge';
import { lookupFonts } from '../schema/fonts';
import { formaAssets } from '../fixtures/assets';
import { inspectImage } from '../schema/image';
import { renderDesign } from './render';
import { applyEdits, inspectCanvas } from './canvas';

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
      throw new Error(message);
    }
    return data;
  };
  return within(operation(), 4000, 'The local bridge did not respond. Reconnect in Figma.');
}

/** A layer is session-owned when it, or an ancestor, is a root or page container created in this session. */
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

  function update(next: Omit<BridgeState, 'type'>) {
    state = { type: 'bridge-state', ...next };
    figma.ui.postMessage(state);
  }

  function disconnect(error?: string) {
    connectionAttempt++;
    if (pollTimer !== undefined) clearTimeout(pollTimer);
    const previous = session;
    session = undefined;
    if (previous) void post('/disconnect', previous.identity).catch(() => {});
    update({ status: 'disconnected', error });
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
        const { root, page, warnings } = await renderDesign(command.design, assets, async () => {
          check(current, deadline);
          await post('/check', { ...current.identity, requestId });
          check(current, deadline);
        }, icons, appendTo);
        current.frames.set(root.id, root);
        if (page) current.frames.set(page.id, page);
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
        });
        return { type: command.type, output };
      }
      case 'export_design_preview': {
        const node = current.frames.get(command.nodeId);
        if (!node || node.removed || node.parent?.id !== current.page.id) {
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

  async function poll(current: Session) {
    try {
      check(current);
      const { command } = pollReply.parse(await post('/poll', current.identity));
      check(current);
      if (command) {
        const context = { status: 'connected' as const, sessionId: current.identity.sessionId, page: current.page.name.slice(0, 200) || 'Page' };
        update({ ...context, activity: `Running ${command.command.type}…` });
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
          ...context, activity: `${command.command.type} ${result.type === 'error' ? 'failed' : 'completed'}.`,
          error: result.type === 'error' ? result.message : undefined,
        });
      }
      pollTimer = setTimeout(() => { void poll(current); }, 750);
    } catch (error) {
      if (session === current) disconnect(error instanceof Error ? error.message : 'The bridge disconnected.');
    }
  }

  return {
    async handle(action: BridgeAction) {
      if (action.type === 'bridge-status') {
        figma.ui.postMessage(state);
        return;
      }
      if (action.type === 'bridge-disconnect') {
        disconnect();
        return;
      }
      if (state.status !== 'disconnected') return;
      const attempt = ++connectionAttempt;
      const document = figma.root;
      const page = figma.currentPage;
      update({ status: 'connecting', page: page.name.slice(0, 200) || 'Page' });
      try {
        const identity = credentials.parse(await post('/connect', {
          code: action.code, document: document.name.slice(0, 200) || 'Figma Design', page: page.name.slice(0, 200) || 'Page',
        }));
        if (attempt !== connectionAttempt || figma.currentPage.id !== page.id || figma.root.id !== document.id) {
          void post('/disconnect', identity).catch(() => {});
          if (attempt === connectionAttempt) disconnect('The active page changed. Connect again on the intended page.');
          return;
        }
        const current = { identity, documentId: document.id, page, frames: new Map<string, FrameNode>() };
        session = current;
        update({ status: 'connected', sessionId: identity.sessionId, page: page.name.slice(0, 200) || 'Page', activity: 'Waiting for a command.' });
        await poll(current);
      } catch (error) {
        if (attempt === connectionAttempt) disconnect(error instanceof Error ? error.message : 'Could not connect.');
      }
    },
  };
}
