import { Component, ElementRef, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { Store } from './core/store';
import { NAV, ic } from './core/icons';
import { DialogHost } from './dialogs';
import { Login } from './auth';
import { Setup } from './setup';
import { Connect, connectRequest } from './connect';

/** Startup splash: "Managing Assets Needs Intelligence" collapses to MANI, which becomes the logo. Plays once per session. */
@Component({
  selector: 'app-splash',
  template: `@if (on()) {<div id="splash" aria-hidden="true" #sp (click)="finish()">
    <div class="sp-words" #words role="presentation">
      <span class="w" style="--gp:2.8"><svg class="g" viewBox="8.6 18 31.6 42"><path d="M10.2 53.5V34.5L24.5 49.5L48 26"/><path class="head" d="M40 25H48.5V33.5"/><path d="M38.5 37V53.5"/></svg><span class="r">anaging</span></span>
      <span class="w" style="--gp:2.4"><svg class="g" viewBox="43 18 25 42"><path d="M45 53.5L55.5 33.5L65.8 53.5"/></svg><span class="r">ssets</span></span>
      <span class="w" style="--gp:5.8"><svg class="g" viewBox="70.4 18 18.2 42"><path d="M72.2 53.5V34.5L86.7 53.5V34.5"/></svg><span class="r">eeds</span></span>
      <span class="w" style="--gp:0"><svg class="g" viewBox="94.4 18 3.2 42"><path d="M96 34.5V53.5"/></svg><span class="r">ntelligence</span></span>
    </div></div>}`
})
export class Splash {
  on = signal(false);
  words = viewChild<ElementRef<HTMLElement>>('words');
  constructor() {
    let play = false;
    try {
      play = !sessionStorage.getItem('mani_splash') && !matchMedia('(prefers-reduced-motion: reduce)').matches;
      sessionStorage.setItem('mani_splash', '1');
    } catch { /* storage blocked: skip the splash */ }
    if (!play) return;
    document.body.classList.add('splashing');
    this.on.set(true);
    afterNextRender(() => {
      const words = this.words()?.nativeElement; if (!words) return;
      words.querySelectorAll<HTMLElement>('.r').forEach(r => { r.style.maxWidth = r.scrollWidth + 'px'; });
      words.querySelectorAll<HTMLElement>('.w').forEach((w, i) => { w.style.setProperty('--k', String(i)); w.querySelector<HTMLElement>('.r')!.style.setProperty('--k', String(i)); });
      /* scale the finished row (the logo, 89 units wide) up to a comfortable size */
      const u = parseFloat(getComputedStyle(words).fontSize) * 0.0369;
      words.style.setProperty('--gs', (Math.min(innerWidth * 0.62, 250) / (89 * u)).toFixed(2));
      setTimeout(() => document.body.classList.remove('splashing'), 3900);
      setTimeout(() => this.finish(), 4700);
    });
  }
  finish() { this.on.set(false); document.body.classList.remove('splashing'); }
}

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, DialogHost, Splash, Login, Setup, Connect],
  host: { '(window:keydown.escape)': 'store.close()' },
  template: `<app-splash />
    @if (!store.user()) {<app-login />} @else if (store.setupOn()) {<app-setup />} @else if (connecting()) {<app-connect />} @else {
    <aside id="side">
      <a class="brand" routerLink="/overview" aria-label="MANI home"><svg class="logo" viewBox="4 18 98 42" role="img" aria-label="MANI"><path d="M10.2 53.5V34.5L24.5 49.5L48 26M40 25H48.5V33.5M38.5 37V53.5M45 53.5L55.5 33.5L65.8 53.5M72.2 53.5V34.5L86.7 53.5V34.5M96 34.5V53.5"/></svg></a>
      <nav aria-label="Main">@for (g of nav; track g[0]) {
        @if (g[0]) {<div class="side-t">{{ g[0] }}</div>}
        @for (d of g[1]; track d[0]) {<a [routerLink]="'/' + d[0]" routerLinkActive="active"><i [class]="ic(d[1])"></i>{{ d[2] }}</a>}
      }</nav>
      <button type="button" class="side-out" (click)="store.signOut()"><i [class]="ic('logout')"></i>Log out</button>
    </aside>
    <div id="app">
      <header id="top">
        <a class="brand" routerLink="/overview" aria-label="MANI home"><svg class="logo" viewBox="4 18 98 42" role="img" aria-label="MANI"><path d="M10.2 53.5V34.5L24.5 49.5L48 26M40 25H48.5V33.5M38.5 37V53.5M45 53.5L55.5 33.5L65.8 53.5M72.2 53.5V34.5L86.7 53.5V34.5M96 34.5V53.5"/></svg></a>
        <button type="button" class="topsearch" (click)="search()"><i [class]="ic('search')"></i>Search transactions</button>
        @if (store.rev() >= 0) {
          <button type="button" class="btn primary topadd" (click)="store.open('tx')"><i [class]="ic('plus')"></i>Add transaction</button>
          <button type="button" class="ibtn" aria-label="Alerts" (click)="store.open('alerts')"><i [class]="ic('bell')"></i>@if (store.overBudgets().length || store.upcomingSchedules().length) {<i class="pip"></i>}</button>
          <button type="button" class="avatar" aria-label="Account menu" (click)="store.open('menu')">{{ store.initial() }}</button>
        }
      </header>
      <main id="main"><router-outlet /></main>
    </div>
    <nav id="dock" aria-label="Main">
      <a routerLink="/overview" [class.active]="on('overview', 'wallets')"><i [class]="ic('home')"></i>Home</a>
      <a routerLink="/transactions" [class.active]="on('transactions')"><i [class]="ic('list')"></i>Activity</a>
      <button type="button" class="dock-add" aria-label="Add transaction" (click)="store.open('tx')"><i [class]="ic('plus')"></i></button>
      <a routerLink="/budgets" [class.active]="on('budgets', 'goals', 'recurring')"><i [class]="ic('target')"></i>Plan</a>
      <a routerLink="/reports" [class.active]="on('reports')"><i [class]="ic('stats')"></i>Analytics</a>
    </nav>
    <div id="modalRoot"><app-dialog-host /></div>
    }
    <div id="toast" [class.show]="store.toastOn()">{{ store.toastMsg() }}</div>`
})
export class App {
  store = inject(Store);
  ic = ic; nav = NAV; connecting = connectRequest;
  private router = inject(Router);
  private url = toSignal(this.router.events.pipe(filter(e => e instanceof NavigationEnd), map(e => e.urlAfterRedirects)), { initialValue: '' });
  /** Is one of these pages open? One phone tab can stand for several pages. */
  on(...pages: string[]) { return pages.includes(this.url().split(/[/?]/)[1]); }
  search() {
    const box = document.querySelector<HTMLInputElement>('.searchbox input');
    if (box) return box.focus();
    this.store.ui.focusQ = true; this.store.go('transactions');
  }
}
