export const ALL_BUNDLE_FLAG = '__AI_QUEUE_ALL_BUNDLE__';
export const ALL_BUNDLE_MARKER = 'data-ai-queue-all';

export function shouldBootstrapProvider() {
  return (
    globalThis[ALL_BUNDLE_FLAG] === true ||
    !globalThis.document?.documentElement?.hasAttribute(ALL_BUNDLE_MARKER)
  );
}
