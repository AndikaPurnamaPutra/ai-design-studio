import { progressMessage, requestEnvelope, statusMessage, type PluginProgress, type PluginRequest, type PluginStatus } from '../messages.ts';

export function requestHero(
  requestId: number,
  host: Pick<Window, 'addEventListener' | 'removeEventListener' | 'parent'> = window,
  timeoutMs = 30_000,
  brief?: Extract<PluginRequest, { type: 'generate-design' }>['brief'],
  onProgress?: (stage: PluginProgress['stage']) => void,
): Promise<PluginStatus> {
  return new Promise((resolve) => {
    function finish(status: PluginStatus) {
      clearTimeout(timeout);
      host.removeEventListener('message', receive);
      resolve(status);
    }

    function fail(message: string) {
      finish({ type: 'error', requestId, message });
    }

    function receive(event: MessageEvent) {
      // Figma exposes replies through data.pluginMessage. The sender window
      // is not part of that contract.
      const payload: unknown = event.data?.pluginMessage;
      const envelope = requestEnvelope.safeParse(payload);
      if (!envelope.success || envelope.data.requestId !== requestId) return;

      const progress = progressMessage.safeParse(payload);
      if (progress.success) {
        onProgress?.(progress.data.stage);
        return;
      }

      const result = statusMessage.safeParse(payload);
      if (!result.success) {
        console.warn('[FORMA UI] Invalid completion reply', requestId, result.error.issues);
        fail('The plugin returned an invalid generation result.');
        return;
      }
      console.debug('[FORMA UI] Received completion', requestId, result.data.type);
      finish(result.data);
    }

    const timeout = setTimeout(() => {
      console.warn('[FORMA UI] Completion timed out', requestId);
      fail('No completion reply arrived. Check the canvas before generating again.');
    }, timeoutMs);

    host.addEventListener('message', receive);
    try {
      console.debug('[FORMA UI] Requesting generation', requestId);
      const request: PluginRequest = brief
        ? { type: 'generate-design', requestId, brief }
        : { type: 'generate-forma', requestId };
      host.parent.postMessage({ pluginMessage: request }, '*');
    } catch (error) {
      console.error('[FORMA UI] Could not send generation request', requestId, error);
      fail('Could not send the generation request.');
    }
  });
}
