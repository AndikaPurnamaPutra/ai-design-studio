import { bridgeAction } from '../bridge';
import { createBridgeController } from './bridge';
import { formaAssets } from '../fixtures/assets';
import forma from '../fixtures/forma.json';
import { generateRequest, requestEnvelope, type PluginProgress, type PluginStatus } from '../messages';
import { fetchHero } from './generate';
import { renderDesign } from './render';

figma.showUI(__html__, { width: 320, height: 560, themeColors: true });

const bridge = createBridgeController();
figma.on('selectionchange', () => bridge.selection());
figma.on('currentpagechange', () => bridge.selection());
let busy = false;
function send(status: PluginStatus | PluginProgress) {
  try {
    figma.ui.postMessage(status);
    console.log('[FORMA main] Sent reply', status.requestId, status.type);
  } catch (error) {
    console.error('[FORMA main] Could not send reply', status.requestId, status.type, error);
  }
}

figma.ui.onmessage = async (message: unknown) => {
  const action = bridgeAction.safeParse(message);
  if (action.success) {
    await bridge.handle(action.data);
    return;
  }
  const request = generateRequest.safeParse(message);
  if (!request.success) {
    console.warn('[FORMA main] Rejected invalid generation request');
    const envelope = requestEnvelope.safeParse(message);
    if (envelope.success) {
      send({ type: 'error', requestId: envelope.data.requestId, message: 'Unrecognized plugin request.' });
    }
    return;
  }

  const { requestId } = request.data;
  if (busy) {
    send({ type: 'error', requestId, message: 'A generation is already in progress.' });
    return;
  }

  busy = true;
  let status: PluginStatus;
  try {
    console.log('[FORMA main] Generating hero', requestId);
    let design: unknown = forma;
    if (request.data.type === 'generate-design') {
      const pageId = figma.currentPage.id;
      send({ type: 'progress', requestId, stage: 'generating' });
      design = await fetchHero(request.data.brief);
      if (figma.currentPage.id !== pageId) {
        throw new Error('The active page changed. Generate again on the intended page.');
      }
      send({ type: 'progress', requestId, stage: 'rendering' });
    }
    const { warnings } = await renderDesign(design, formaAssets);
    status = { type: 'success', requestId, warnings };
  } catch (error) {
    console.error('[FORMA main] Generation failed', requestId, error);
    status = {
      type: 'error',
      requestId,
      message: error instanceof Error && error.message ? error.message : 'An unexpected error stopped generation.',
    };
  } finally {
    busy = false;
  }
  send(status);
};
