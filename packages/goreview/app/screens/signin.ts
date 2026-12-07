/**
 * #/signin — the optional account. Email and password go to the Repository service and nowhere else; the password is never stored or
 * logged. The bearer token is kept in this application's own storage only.
 *
 * The password goes to the address in config.json and nowhere else; no field on the page names or changes that address (2026-10-28).
 *
 * Three situations, one page:
 *   - inside the GoLearn extension (the on-device Repository answers): the account only keeps progress across devices. Everything works
 *     without it; signing in uploads what is already on this device once, says how many events, and switches to the account;
 *   - the hosted copy: it has no on-device Repository, so the account is where its data lives. The page says so instead of walling the app,
 *     and points to the extension, whose copy of GoReview works on the device;
 *   - signed in already: who, and that another sign-in switches accounts.
 */
import { recordTermsAcceptance } from './consent';
import type { AppContext } from '../context';
import { append, button, clear, field, h, p, setStatus, statusLine } from '../dom';
import { mountDeletionBanner } from './accountSecurity';
import type { View } from './view';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function render(el: HTMLElement, ctx: AppContext, view: View): Promise<void> {
  const [session, sync, mode] = await Promise.all([ctx.state.getSession(), ctx.syncView(), ctx.mode()]);
  if (!view.alive()) return;
  const expired = !!session && (sync.authExpired || Date.parse(session.expiresAt) <= ctx.deps.now().getTime());
  const hosted = mode === 'none';
  const links = ctx.deps.links ?? {};
  // the page in the home's look (the owner, 2026-11-17): under the photograph and the GoReview title, the home's column of warm tiles
  const page = h('div', { class: 'home signin', id: 'signin-home' });
  el.append(page);

  if (ctx.deps.mobile?.native && !ctx.deps.mobile.bridge) {
    append(page, [h('section', { class: 'card error', id: 'native-storage-unavailable' },
      h('h2', {}, 'GoReview needs to reconnect to secure storage'),
      p('Your sign-in is kept in iPhone Keychain. This app could not reach that storage. Close and reopen GoReview, then try again.'))]);
  }

  // the iPhone app's welcome: a dropdown under the sign-in form (the owner, 2026-11-17), closed until asked for; placed after the form below
  let about: HTMLElement | null = null;
  if (hosted && ctx.deps.edition === 'review') {
    // the iPhone app: there is no extension on a phone, so the account is the only way in, and it is the one GoLearn uses
    about = h('details', { class: 'signin-about', id: 'review-first-launch' },
      h('summary', { id: 'review-first-h' }, 'Welcome to GoReview'),
      p('GoReview shows what you read with GoLearn on the same account. Sign in with the account you use in GoLearn, or create one below: your words, your decks and your reviews appear here, and what you look up while reading on your computer arrives within seconds while GoReview is open.', 'signin-lede'),
      p('New here? Create an account below, then choose your language: everything is set up in GoReview, and GoLearn is not needed to start.', 'deck-caption'),
      p('Your reviews done here go back to the same account, so GoLearn sees them too. Nothing is shown until you sign in.', 'deck-caption'));
  } else if (hosted) {
    // no wall: the page says what this copy is and where the copy that needs no account lives
    append(page, [h('section', { class: 'deck-tile signin-tile', id: 'hosted-copy', 'aria-labelledby': 'hosted-h' },
      h('h2', { id: 'hosted-h', class: 'deck-kicker' }, 'This is the hosted copy of GoReview'),
      p('The hosted copy keeps your reviews and drafts on your account, so it needs one. New here? Create an account below, then choose your language: everything is set up here. The copy inside the GoLearn extension works on your own device with no account at all: it reads what you met while reading from the device, and keeps your reviews and drafts there.', 'signin-lede'),
      links.extension
        ? h('p', {}, h('a', { class: 'btn primary signin-pill', id: 'open-extension-copy', href: links.extension }, 'Open GoReview in the extension'))
        : p('To use it without an account, install the GoLearn extension and open GoReview from its setup page.', 'deck-caption'))]);
  } else if (!session) {
    append(page, [
      h('section', { class: 'deck-tile signin-tile', id: 'account-optional' },
        h('h2', { class: 'deck-kicker' }, 'Keep your progress across devices'),
        p('An account is optional. GoReview already works on this device: your reviews and drafts are kept here, and nothing leaves it. Sign in only if you want them on your other devices too.', 'signin-lede'),
        p('Signing in uploads what is on this device to your account once, then keeps the two in step. Signing out later brings you back to this device alone and removes nothing.', 'deck-caption'),
        h('p', {}, h('a', { class: 'signin-link', id: 'signin-not-now', href: '#/review' }, 'Not now'))),
    ]);
  }

  append(page, [
    hosted ? null : p(session ? 'GoReview reviews what you met while reading and keeps your drafts.' : 'Use the account you use in GoLearn. To create one, use GoLearn setup.', 'signin-note'),
    session
      ? h('p', { id: 'signed-in-as', class: expired ? 'error' : 'muted' }, expired ? `Your session for ${session.email} has expired. Sign in again; nothing on this device was lost.` : `Signed in as ${session.email}. Signing in with another account switches accounts: the cached profile and language are forgotten, and ${session.email}'s unsent events stay on this device under that account.`)
      : null,
    !hosted && !session && links.setup ? h('p', { class: 'muted signin-note' }, h('a', { href: links.setup, id: 'link-setup' }, 'GoLearn setup')) : null,
  ]);
  const email = h('input', { type: 'email', id: 'signin-email', name: 'email', autocomplete: 'email', required: true, value: session?.email ?? '' }) as HTMLInputElement;
  const password = h('input', { type: 'password', id: 'signin-password', name: 'password', autocomplete: 'current-password', required: true }) as HTMLInputElement;
  const status = statusLine();
  const submit = h('button', { type: 'submit', id: 'signin-submit', class: 'btn primary signin-pill' }, 'Sign in') as HTMLButtonElement;
  const next = h('p', { id: 'signin-next', hidden: true }, h('a', { class: 'btn primary signin-pill', id: 'signin-continue', href: '#/review' }, 'Continue to GoReview'));
  const unverified = h('div', { id: 'unverified-notice' });
  // Where there is no setup page to go to (the hosted copy, the iPhone app) the account is made here.
  const name = h('input', { type: 'text', id: 'signin-name', name: 'name', autocomplete: 'name', maxlength: 100 }) as HTMLInputElement;
  // shown from the start where an account can be made here, at the top of the form (the owner, 2026-11-17); used only for a new account
  const canCreate = hosted && !session;
  const nameField = field('Your name', name, 'For a new account only: the name shown on your account in GoLearn and GoReview.');
  nameField.hidden = !canCreate;
  const terms = h('p', { class: 'muted', id: 'terms-note', hidden: true }, 'By creating an account you accept the ', h('a', { href: '#/terms' }, 'Terms'), ' and the ', h('a', { href: '#/privacy' }, 'Privacy Policy'), '.');
  let creating = false;
  const heading = h('h2', { class: 'deck-title signin-title' }, 'Sign in');
  const toggle = button('Create an account', () => {
    creating = !creating;
    heading.textContent = creating ? 'Create an account' : 'Sign in';
    submit.textContent = creating ? 'Create the account' : 'Sign in';
    toggle.textContent = creating ? 'I already have an account' : 'Create an account';
    terms.hidden = !creating;
    password.setAttribute('autocomplete', creating ? 'new-password' : 'current-password');
  }, { id: 'signin-create-toggle', class: 'signin-link' }) as HTMLButtonElement;
  const form = h('form', { id: 'signin-form', novalidate: true, class: 'deck-tile signin-tile', 'data-deck': 'current' },
    h('p', { class: 'deck-kicker', 'aria-hidden': 'true' }, 'Your account'),
    heading,
    nameField, field('Email', email), field('Password', password), terms,
    h('div', { class: 'signin-actions' }, submit, canCreate ? toggle : null), status, unverified, next);
  const banner = h('div', { id: 'deletion-slot' });
  page.append(banner, form, ...(about ? [about] : []), forgotBlock(ctx, email), h('p', { class: 'signin-footnote', id: 'email-links-note' }, 'Links in confirmation and password-reset emails open GoLearn setup. ',
    links.setup ? h('a', { href: links.setup, id: 'link-setup-email' }, 'Open GoLearn setup') : null),
  h('p', { class: 'signin-footnote', id: 'legal-links' }, h('a', { href: '#/terms', id: 'link-terms' }, 'Terms'), ' · ', h('a', { href: '#/privacy', id: 'link-privacy-policy' }, 'Privacy Policy'), ' (drafts) · ', h('a', { href: '#/help', id: 'link-help' }, 'Help')));
  const repaintBanner = mountDeletionBanner(banner, ctx, view);

  form.addEventListener('submit', (ev) => {
    ev.preventDefault();
    void (async () => {
      const addr = email.value.trim();
      const secret = password.value;
      if (!EMAIL.test(addr)) { setStatus(status, 'Enter a valid email address.', 'error'); return; }
      if (!secret) { setStatus(status, 'Enter your password.', 'error'); return; }
      if (creating && secret.length < 10) { setStatus(status, 'Choose a password of at least 10 characters.', 'error'); return; }
      if (creating && !name.value.trim()) { setStatus(status, 'Enter your name.', 'error'); return; }
      submit.disabled = true;
      clear(unverified);
      setStatus(status, creating ? 'Creating the account…' : 'Signing in…', 'info');
      try {
        const r = await ctx.signIn({ email: addr, password: secret, ...(creating ? { create: true, displayName: name.value.trim() } : {}) });
        if (!r.ok) {
          setStatus(status, r.message, 'error');
          if (r.code === 'email-unverified') {
            const again = statusLine();
            append(unverified, [h('div', { class: 'row' }, button('Send the confirmation email again', () => {
              void (async () => {
                const { client } = await ctx.accountApi();
                setStatus(again, 'Sending…', 'info');
                const sent = await client.resendVerification(addr);
                setStatus(again, sent.ok ? `If ${addr} still needs confirming, a new email is on its way.` : sent.message || 'The service could not be reached. Try again.', sent.ok ? 'ok' : 'error');
              })();
            }, { id: 'unverified-resend', class: 'btn' })), again]);
          }
          return;
        }
        if (creating) await recordTermsAcceptance(ctx);
        const who = creating ? `Account created and signed in as ${addr}. Check your email to confirm the address.` : r.switched ? `Switched to ${addr}.` : `Signed in as ${addr}.`;
        // a deletion that is still scheduled is shown here, with its Cancel, before GoReview opens
        const { client } = await ctx.accountApi();
        const pending = await client.state();
        if (pending.ok && pending.data.scheduledPurgeAt) {
          setStatus(status, who, 'ok');
          await repaintBanner();
          next.hidden = false;
          return;
        }
        if (mode !== 'device') {
          setStatus(status, who, 'ok');
          // a build with the Library opens on the GoLearn home, any other on the review (app.ts sends #/home there)
          ctx.go('home');
          return;
        }
        // inside the extension the upload of the device's history is part of the step: say how many, then let the learner go on
        const count = r.uploaded === undefined ? '' : r.uploaded === 0 ? ' Nothing needed uploading from this device.' : ` Uploaded ${r.uploaded} event${r.uploaded === 1 ? '' : 's'} from this device to your account.`;
        setStatus(status, `${who}${count} Your progress is now synced to your account.`, 'ok');
        next.hidden = false;
      } finally {
        password.value = ''; // the password is never kept
        submit.disabled = false;
      }
    })();
  });
}

/**
 * “Forgot password?”: asks for the email address and has the service send a reset link (the link opens GoLearn setup). The answer is
 * always the same whether or not the address has an account, so the page never reveals which addresses do.
 */
function forgotBlock(ctx: AppContext, signInEmail: HTMLInputElement): HTMLElement {
  const email = h('input', { type: 'email', id: 'forgot-email', name: 'forgot-email', autocomplete: 'email' }) as HTMLInputElement;
  const out = statusLine();
  const box = h('details', { class: 'signin-forgot', id: 'forgot' },
    h('summary', { id: 'forgot-h' }, 'Forgot password?'),
    p('Enter the email address of your account and we will send you a link to choose a new password.', 'deck-caption'),
    field('Email', email),
    h('div', { class: 'signin-actions' }, button('Email me a reset link', () => {
      void (async () => {
        const addr = email.value.trim();
        if (!EMAIL.test(addr)) { setStatus(out, 'Enter a valid email address.', 'error'); return; }
        const { client } = await ctx.accountApi();
        setStatus(out, 'Sending…', 'info');
        const r = await client.forgotPassword(addr);
        if (r.ok || (r.status >= 400 && r.status < 500 && r.status !== 429)) setStatus(out, 'If that address has an account, an email is on its way.', 'ok');
        else setStatus(out, r.status === 0 ? 'The service could not be reached, so no email was sent. Try again.' : r.status === 429 ? 'Too many attempts. Wait a few minutes and try again.' : r.message || `The service answered ${r.status}.`, 'error');
      })();
    }, { id: 'forgot-submit', class: 'btn primary signin-pill' })), out);
  box.addEventListener('toggle', () => { if ((box as HTMLDetailsElement).open && !email.value) email.value = signInEmail.value.trim(); });
  return box;
}
