import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Store } from './core/store';

/** Shown instead of the app until someone is logged in. */
@Component({
  selector: 'app-login',
  imports: [FormsModule],
  template: `<div class="auth"><form class="auth-card card" (submit)="submit($event)">
    <svg class="logo" viewBox="4 18 98 42" role="img" aria-label="MANI"><path d="M10.2 53.5V34.5L24.5 49.5L48 26M40 25H48.5V33.5M38.5 37V53.5M45 53.5L55.5 33.5L65.8 53.5M72.2 53.5V34.5L86.7 53.5V34.5M96 34.5V53.5"/></svg>
    <h1>{{ register() ? 'Create your account' : 'Welcome back' }}</h1>
    <div class="sub">{{ register() ? 'Your money data stays separate from everyone else’s.' : 'Log in to see your wallets and spending.' }}</div>
    @if (register()) {<label>Your name</label><input name="name" [(ngModel)]="name" autocomplete="name" maxlength="60" placeholder="Shown in the greeting">}
    <label>Email</label><input name="email" type="email" [(ngModel)]="email" required autocomplete="email" placeholder="you@example.com">
    <label>Password</label><input name="password" type="password" [(ngModel)]="password" required [minlength]="register() ? 8 : 1" maxlength="72" [autocomplete]="register() ? 'new-password' : 'current-password'" [placeholder]="register() ? 'At least 8 characters' : ''">
    @if (error()) {<div class="auth-error" role="alert">{{ error() }}</div>}
    <button class="btn primary block" [disabled]="busy()">{{ busy() ? 'Please wait…' : register() ? 'Create account' : 'Log in' }}</button>
    <div class="sub auth-switch">{{ register() ? 'Already have an account?' : 'New here?' }} <a (click)="toggle()">{{ register() ? 'Log in' : 'Create an account' }}</a></div>
  </form></div>`
})
export class Login {
  store = inject(Store);
  register = signal(false);
  busy = signal(false);
  error = signal('');
  name = ''; email = ''; password = '';

  toggle() { this.register.update(v => !v); this.error.set(''); }

  async submit(e: Event) {
    e.preventDefault();
    if (this.busy()) return;
    this.busy.set(true); this.error.set('');
    try {
      await this.store.authenticate(this.register() ? 'register' : 'login', this.email.trim(), this.password, this.name);
      this.password = '';
    } catch (err) {
      this.error.set((err as Error).message);
    } finally {
      this.busy.set(false);
    }
  }
}
