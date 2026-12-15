const EVENT = 'caretrail:cases-changed';

/** Notify listeners (e.g. the navbar bell) that case data changed. */
export function notifyCasesChanged(): void {
  window.dispatchEvent(new Event(EVENT));
}

export function onCasesChanged(handler: () => void): () => void {
  window.addEventListener(EVENT, handler);
  return () => window.removeEventListener(EVENT, handler);
}
