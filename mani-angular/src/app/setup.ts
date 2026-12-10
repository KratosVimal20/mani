import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Store } from './core/store';
import { ico } from './core/icons';
import { CURRENCIES } from './core/util';

const NAMES: Record<string, string> = {
  USD: 'US dollar', EUR: 'Euro', GBP: 'British pound', INR: 'Indian rupee', JPY: 'Japanese yen', CAD: 'Canadian dollar', AUD: 'Australian dollar', CHF: 'Swiss franc',
  CNY: 'Chinese yuan', MXN: 'Mexican peso', BRL: 'Brazilian real', SEK: 'Swedish krona', NZD: 'New Zealand dollar', SGD: 'Singapore dollar', MYR: 'Malaysian ringgit (RM)',
  AED: 'UAE dirham', ZAR: 'South African rand'
};

/** First-run setup for a brand-new account: name, look, currency and the first wallet. */
@Component({
  selector: 'app-setup',
  imports: [FormsModule],
  template: `<div class="auth"><form class="auth-card card setup" (submit)="done($event)">
    <div class="setup-step">Let&rsquo;s set things up</div>
    <h1>Welcome to MANI</h1>
    <div class="sub">Pick how you want it to look and what you spend in. You can change all of this later in Settings.</div>

    <label>What should we call you?</label>
    <input name="name" [(ngModel)]="name" maxlength="60" autocomplete="name" placeholder="Your name">

    <label>Look</label>
    <div class="pick two">
      <button type="button" [class.on]="theme() === 'light'" (click)="setTheme('light')"><i [class]="ic('sun')"></i>Light</button>
      <button type="button" [class.on]="theme() === 'dark'" (click)="setTheme('dark')"><i [class]="ic('moon')"></i>Dark</button>
    </div>

    <label>Main currency</label>
    <select name="currency" [(ngModel)]="currency">@for (c of currencies; track c) {<option [value]="c">{{ c }} - {{ names[c] }}</option>}</select>

    <label>Your first wallet</label>
    <div class="pick">@for (w of kinds; track w[0]) {<button type="button" [class.on]="icon() === w[0]" (click)="pickKind(w)"><i [class]="ic(w[0])"></i>{{ w[1] }}</button>}</div>
    <input name="wallet" [(ngModel)]="wallet" maxlength="40" placeholder="Wallet name">
    <label>How much is in it now?</label>
    <input name="start" type="number" step="0.01" [(ngModel)]="start" placeholder="0">

    <button class="btn primary block">Start using MANI</button>
    <div class="sub auth-switch"><a (click)="skip()">Skip for now</a></div>
  </form></div>`
})
export class Setup {
  store = inject(Store);
  ic = ico; currencies = CURRENCIES; names = NAMES;
  kinds: [string, string][] = [['money', 'Cash'], ['bank', 'Bank'], ['credit-card', 'Card'], ['piggy-bank', 'Savings']];
  name = this.store.S.settings.name || '';
  currency = this.guessCurrency();
  wallet = 'Cash'; start: number | null = null;
  theme = signal<string>(matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  icon = signal('money');

  constructor() { this.setTheme(this.theme()); }

  /** Pre-selects the currency that matches the browser's region, when we offer it. */
  private guessCurrency(): string {
    const map: Record<string, string> = { MY: 'MYR', SG: 'SGD', IN: 'INR', GB: 'GBP', JP: 'JPY', CA: 'CAD', AU: 'AUD', CH: 'CHF', CN: 'CNY', MX: 'MXN', BR: 'BRL', SE: 'SEK', NZ: 'NZD', AE: 'AED', ZA: 'ZAR', DE: 'EUR', FR: 'EUR', ES: 'EUR', IT: 'EUR', NL: 'EUR' };
    const region = (navigator.language || '').split('-')[1]?.toUpperCase();
    return (region && map[region]) || 'USD';
  }

  setTheme(t: string) { this.theme.set(t); this.store.S.settings.theme = t; this.store.applyTheme(); }
  pickKind(w: [string, string]) {
    if (['Cash', 'Bank', 'Card', 'Savings'].includes(this.wallet)) this.wallet = w[1];
    this.icon.set(w[0]);
  }
  done(e: Event) {
    e.preventDefault();
    this.store.finishSetup({ name: this.name, theme: this.theme(), currency: this.currency, wallet: this.wallet, icon: this.icon(), start: +(this.start ?? 0) });
  }
  skip() {
    this.store.finishSetup({ name: this.name, theme: this.theme(), currency: this.store.main(), wallet: 'Cash', icon: 'money', start: 0 });
  }
}
