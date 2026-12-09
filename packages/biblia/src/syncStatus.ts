import type { AccountRecorderStatus } from './repo';

export interface SyncStatusAccount {
  state(): { signedIn: boolean; expired?: boolean };
  subscribe(listener: () => void): () => void;
}

export interface SyncStatusRecorder {
  status(): AccountRecorderStatus;
  subscribeStatus(listener: (status: AccountRecorderStatus) => void): () => void;
  flush(): Promise<unknown>;
}

export interface SyncStatusOptions {
  doc: Document;
  account: SyncStatusAccount;
  recorder: SyncStatusRecorder;
  now?: () => number;
  /** The reader's name in the notice (an author edition's own name); Biblia's when absent. */
  appName?: string;
}

export interface SyncStatusView {
  element: HTMLElement;
  destroy(): void;
}

const countText = (count: number): string => `${count} pending ${count === 1 ? 'item' : 'items'}`;

/**
 * A compact, live sync notice for the standalone Biblia account edition. It is NOT a bar of its own: until 2026-10-27 it sat sticky above
 * every page ("Uploads complete · Last sent at …" over the reading), and the owner asked for it to live in Settings only. The app places the
 * element in the Settings page's Account card (app.ts renderSettings, `BibliaDeps.syncStatus`); it keeps rendering itself wherever it is.
 */
export function createSyncStatus(options: SyncStatusOptions): SyncStatusView {
  const { doc, account, recorder } = options;
  const now = options.now ?? Date.now;
  const appName = options.appName ?? 'Biblia';
  const element = doc.createElement('aside');
  element.className = 'sync-status';
  element.setAttribute('role', 'status');
  element.setAttribute('aria-live', 'polite');
  element.setAttribute('aria-atomic', 'true');
  element.hidden = true;

  const message = doc.createElement('span');
  message.className = 'sync-status__message';
  const action = doc.createElement('button');
  action.type = 'button';
  action.className = 'btn sync-status__action';
  action.textContent = 'Sync now';
  action.hidden = true;

  const signIn = doc.createElement('a');
  signIn.className = 'sync-status__signin';
  signIn.href = '#/account';
  signIn.textContent = 'Sign in';
  signIn.hidden = true;
  element.append(message, action, signIn);

  let latest = recorder.status();
  let destroyed = false;
  let pendingBeforeExpiry = 0;

  const render = (): void => {
    if (destroyed) return;
    const state = account.state();
    const expired = !!state.expired;
    const signedIn = state.signedIn;
    const pending = Math.max(0, latest.pending);
    if (signedIn && !expired) {
      if (pending > 0) pendingBeforeExpiry = pending;
      else pendingBeforeExpiry = 0;
    }
    const visiblePending = expired ? Math.max(pending, pendingBeforeExpiry) : pending;
    let text = '';
    let showAction = false;
    let showSignIn = false;

    if (expired) {
      text = visiblePending > 0
        ? `Your sign-in expired. ${countText(visiblePending)} are safe on this device; sign in again to sync them.`
        : `Your sign-in expired. Sign in again to sync your ${appName} activity.`;
      showSignIn = true;
    } else if (!signedIn) {
      text = '';
    } else if (latest.retrying) {
      text = pending > 0 ? `Sending ${countText(pending)}…` : `Syncing your ${appName} activity…`;
      showAction = pending > 0;
    } else if (pending > 0) {
      if (latest.retryAt !== undefined) {
        const seconds = Math.max(1, Math.ceil((latest.retryAt - now()) / 1000));
        text = `${countText(pending)} saved on this device. Trying again in about ${seconds} seconds.`;
      } else {
        text = `${countText(pending)} saved on this device. They will sync when the connection returns.`;
      }
      showAction = true;
    } else if (latest.lastError) {
      text = 'Sync could not finish yet. Your activity is safe on this device.';
    } else if (latest.lastSuccessAt !== undefined) {
      text = `Uploads complete · Last sent at ${new Date(latest.lastSuccessAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}.`;
    }

    message.textContent = text;
    action.hidden = !showAction;
    signIn.hidden = !showSignIn;
    element.hidden = text.length === 0;
  };

  const onClick = (): void => { void recorder.flush().catch(() => undefined); };
  action.addEventListener('click', onClick);
  const unsubscribeStatus = recorder.subscribeStatus((status) => { latest = status; render(); });
  const unsubscribeAccount = account.subscribe(render);
  render();

  return {
    element,
    destroy() {
      if (destroyed) return;
      destroyed = true;
      unsubscribeStatus();
      unsubscribeAccount();
      action.removeEventListener('click', onClick);
      element.remove();
    },
  };
}
