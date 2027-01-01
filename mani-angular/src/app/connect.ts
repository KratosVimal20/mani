import { Component, inject, signal } from '@angular/core';
import { Store } from './core/store';

/** AI apps send people here as #/connect?request=…. Kept for this tab, because logging in with Google leaves the page and comes back. */
const KEY = 'mani.connect';
if (location.hash.startsWith('#/connect?')) {
  sessionStorage.setItem(KEY, new URLSearchParams(location.hash.slice(location.hash.indexOf('?') + 1)).get('request') || '');
  history.replaceState(null, '', location.pathname + '#/overview');
}
export const connectRequest = signal(sessionStorage.getItem(KEY) || '');

/** Asks the logged-in person whether an AI app may use their account. */
@Component({
  selector: 'app-connect',
  template: `<div class="auth"><div class="auth-card card">
    <svg class="logo" viewBox="4 18 98 42" role="img" aria-label="MANI"><path d="M10.2 53.5V34.5L24.5 49.5L48 26M40 25H48.5V33.5M38.5 37V53.5M45 53.5L55.5 33.5L65.8 53.5M72.2 53.5V34.5L86.7 53.5V34.5M96 34.5V53.5"/></svg>
    @if (name()) {
      <h1>Connect {{ name() }}?</h1>
      <div class="sub">to {{ store.user()?.email }}</div>
      @if (unknown()) {<div class="can warn" role="alert"><b>MANI doesn’t know this app.</b> Check that the address above belongs to the app you are using. If you don’t recognise it, don’t allow it.</div>}
      <ul class="can"><li>See your wallets, transactions, budgets and goals</li><li>Add transactions and correct them</li><li>It cannot delete anything or see your password</li></ul>
      <div class="sub">Only allow this if you just started it yourself. The company behind the app will see the data it reads. You can disconnect it any time in Settings.</div>
      @if (error()) {<div class="auth-error" role="alert">{{ error() }}</div>}
      @if (unknown()) {<button type="button" class="btn primary block" [disabled]="busy()" (click)="answer('no')">Don’t allow</button>
      <button type="button" class="btn block auth-google" [disabled]="busy()" (click)="answer('yes')">{{ busy() ? 'Please wait…' : 'Allow anyway' }}</button>}
      @else {<button type="button" class="btn primary block" [disabled]="busy()" (click)="answer('yes')">{{ busy() ? 'Please wait…' : 'Allow' }}</button>
      <button type="button" class="btn block auth-google" [disabled]="busy()" (click)="answer('no')">Don’t allow</button>}
      <div class="sub auth-switch">Not you? <a (click)="store.logout()">Use another account</a></div>
    } @else if (error()) {
      <h1>Not connected</h1><div class="auth-error" role="alert">{{ error() }}</div>
      <button type="button" class="btn primary block" (click)="leave()">Open MANI</button>
    } @else {<div class="sub">Please wait…</div>}
  </div></div>`
})
export class Connect {
  store = inject(Store);
  name = signal(''); unknown = signal(false); error = signal(''); busy = signal(false);

  constructor() {
    if (window.top !== window.self) { this.error.set('Open MANI in its own tab to connect.'); return; } // another site must not hide this page under its own buttons
    this.store.connectInfo(connectRequest()).then(i => { this.unknown.set(i.known === false); this.name.set(i.name); }, e => this.error.set(this.why(e)));
  }
  leave() { sessionStorage.removeItem(KEY); connectRequest.set(''); }
  async answer(a: 'yes' | 'no') {
    this.busy.set(true); this.error.set('');
    try {
      const { redirect } = await this.store.connectAnswer(connectRequest(), a);
      sessionStorage.removeItem(KEY);
      location.assign(redirect);
    } catch (e) { this.error.set(this.why(e)); this.busy.set(false); }
  }
  private why(e: unknown) {
    try { return JSON.parse((e as Error).message).error as string; } catch { return 'Cannot reach the server. Go back to the app and try again.'; }
  }
}
