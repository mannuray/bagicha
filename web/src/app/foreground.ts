import { App } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';

/**
 * Calls `cb` whenever the app comes back to the front: the phone app's resume,
 * or a browser tab becoming visible again. Returns the unsubscribe.
 */
export function onForeground(cb: () => void): () => void {
  const onVisible = () => {
    if (document.visibilityState === 'visible') cb();
  };
  document.addEventListener('visibilitychange', onVisible);
  const resume = Capacitor.isNativePlatform() ? App.addListener('resume', cb) : null;
  return () => {
    document.removeEventListener('visibilitychange', onVisible);
    void resume?.then((h) => h.remove());
  };
}
