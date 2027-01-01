import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Store } from './core/store';
import { connectRequest } from './connect';

/** Neon Auth's emailed reset link comes back to ?reset=1&token=… (or &error=… when the link is no longer good). Read once, at load. */
const QUERY = new URLSearchParams(location.search);
const IS_RESET = QUERY.has('reset');
const RESET_TOKEN = IS_RESET ? QUERY.get('token') || '' : '';

/** Google sign-in comes back as #/google?token=…&state=… (or ?error=1). Read once, before the router rewrites the address. */
const GOOGLE = location.hash.startsWith('#/google?') ? new URLSearchParams(location.hash.slice(location.hash.indexOf('?') + 1)) : null;
if (GOOGLE) history.replaceState(null, '', location.pathname + '#/overview'); // drop the token from the address bar

type Mode = 'login' | 'register' | 'forgot' | 'reset';

/** Shown instead of the app until someone is logged in. Also handles creating an account and resetting a forgotten password. */
@Component({
  selector: 'app-login',
  imports: [FormsModule],
  template: `<div class="auth"><form class="auth-card card" (submit)="submit($event)">
    <svg class="logo" viewBox="4 18 98 42" role="img" aria-label="MANI"><path d="M10.2 53.5V34.5L24.5 49.5L48 26M40 25H48.5V33.5M38.5 37V53.5M45 53.5L55.5 33.5L65.8 53.5M72.2 53.5V34.5L86.7 53.5V34.5M96 34.5V53.5"/></svg>
    <h1>{{ title() }}</h1>
    <div class="sub">{{ subtitle() }}</div>
    @if (mode() === 'register') {<label>Your name</label><input name="name" [(ngModel)]="name" autocomplete="name" maxlength="60" placeholder="Shown in the greeting">}
    @if (mode() !== 'reset') {<label>Email</label><input name="email" type="email" [(ngModel)]="email" required autocomplete="email" placeholder="you@example.com">}
    @if (mode() !== 'forgot') {
      <label>{{ mode() === 'reset' ? 'New password' : 'Password' }}</label>
      <input name="password" type="password" [(ngModel)]="password" required [minlength]="mode() === 'login' ? 1 : 8" maxlength="72" [autocomplete]="mode() === 'login' ? 'current-password' : 'new-password'" [placeholder]="mode() === 'login' ? '' : 'At least 8 characters'">
    }
    @if (mode() === 'reset') {<label>Repeat the new password</label><input name="again" type="password" [(ngModel)]="again" required maxlength="72" autocomplete="new-password">}
    @if (mode() === 'login') {<div class="auth-forgot"><a (click)="go('forgot')">Forgot password?</a></div>}
    @if (error()) {<div class="auth-error" role="alert">{{ error() }}</div>}
    @if (notice()) {<div class="auth-notice" role="status">{{ notice() }}</div>}
    <button class="btn primary block" [disabled]="busy()">{{ busy() ? 'Please wait…' : button() }}</button>
    @if (mode() === 'login' || mode() === 'register') {<button type="button" class="btn block auth-google" [disabled]="busy()" (click)="google()">Continue with Google</button>}
    <div class="sub auth-switch">
      @switch (mode()) {
        @case ('login') {New here? <a (click)="go('register')">Create an account</a>}
        @case ('register') {Already have an account? <a (click)="go('login')">Log in</a>}
        @default {<a (click)="go('login')">Back to log in</a>}
      }
    </div>
    <div class="sub auth-legal">@if (mode() === 'register') {By creating an account, you agree to our <a href="privacy.html">privacy policy</a>.} @else {<a href="privacy.html">Privacy policy</a>}</div>
  </form></div>`
})
export class Login {
  store = inject(Store);
  mode = signal<Mode>(RESET_TOKEN ? 'reset' : IS_RESET ? 'forgot' : 'login');
  busy = signal(false);
  error = signal(IS_RESET && !RESET_TOKEN ? 'This reset link is invalid or has expired. Ask for a new one.' : '');
  notice = signal('');
  name = ''; email = ''; password = ''; again = '';

  title = () => ({ login: 'Welcome back', register: 'Create your account', forgot: 'Forgot your password?', reset: 'Choose a new password' })[this.mode()];
  subtitle = () => ({
    login: connectRequest() ? 'Log in to connect an app to your MANI account.' : 'Log in to see your wallets and spending.',
    register: 'Your money data stays separate from everyone else’s.',
    forgot: 'Enter your email and we’ll send you a link to reset it.',
    reset: 'Pick a password you haven’t used before.'
  })[this.mode()];
  button = () => ({ login: 'Log in', register: 'Create account', forgot: 'Send reset link', reset: 'Save new password' })[this.mode()];

  constructor() {
    if (!GOOGLE) return;
    if (GOOGLE.get('error') === 'deleted') { this.error.set('This account was deleted. You can get it back within 30 days of deleting it: write to the address in the privacy policy.'); return; }
    this.busy.set(true);
    this.store.finishGoogle(GOOGLE.get('token') || '', GOOGLE.get('state') || '')
      .catch(err => this.error.set((err as Error).message))
      .finally(() => this.busy.set(false));
  }

  google() { this.busy.set(true); this.store.signInWithGoogle(); }

  go(m: Mode) { this.mode.set(m); this.error.set(''); this.notice.set(''); this.password = ''; this.again = ''; }

  async submit(e: Event) {
    e.preventDefault();
    if (this.busy()) return;
    this.busy.set(true); this.error.set(''); this.notice.set('');
    try {
      const m = this.mode();
      if (m === 'forgot') {
        await this.store.forgotPassword(this.email.trim());
        this.notice.set('If that email has an account, a reset link is on its way. It expires after a while, so use it soon.');
      } else if (m === 'reset') {
        if (this.password !== this.again) throw new Error('the two passwords do not match');
        await this.store.resetPassword(RESET_TOKEN, this.password);
        history.replaceState(null, '', location.pathname + '#/overview'); // drop the used token from the address bar
        this.go('login');
        this.notice.set('Password changed. Log in with your new password.');
      } else {
        await this.store.authenticate(m, this.email.trim(), this.password, this.name);
        this.password = '';
      }
    } catch (err) {
      this.error.set((err as Error).message);
    } finally {
      this.busy.set(false);
    }
  }
}
