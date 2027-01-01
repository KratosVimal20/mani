import { Component, ElementRef, afterNextRender, effect, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { Store } from './core/store';
import { NAV, ic } from './core/icons';
import { askNow } from './core/install';
import { DialogHost } from './dialogs';
import { Login } from './auth';
import { Setup } from './setup';
import { Connect, connectRequest } from './connect';

/** Startup splash: a ribbon folds into the M and rises as its arrow, then "Managing Assets Needs Intelligence" becomes MANI under it. Plays once per session. */
@Component({
  selector: 'app-splash',
  template: `@if (on()) {<div id="splash" aria-hidden="true" #sp (click)="finish()">
    <div class="sp-box">
    <svg class="sp-mark" viewBox="5.3 30 238.7 198"><defs>
    <linearGradient id="sp-gl" gradientUnits="userSpaceOnUse" x1="0" y1="90" x2="0" y2="222"><stop class="l1"/><stop class="l2" offset=".5"/><stop class="l2" offset="1"/></linearGradient>
    <linearGradient id="sp-gr" gradientUnits="userSpaceOnUse" x1="181.3" y1="142" x2="227.3" y2="182"><stop class="r1"/><stop class="r2" offset="1"/></linearGradient>
    <linearGradient id="sp-gs" gradientUnits="userSpaceOnUse" x1="124.6" y1="182" x2="236.8" y2="36.2"><stop class="s1"/><stop class="s2" offset=".3"/><stop class="s3" offset="1"/></linearGradient>
    <linearGradient id="sp-gd" gradientUnits="userSpaceOnUse" x1="53.9" y1="90" x2="124.6" y2="182"><stop class="d1"/><stop class="d2" offset="1"/></linearGradient>
    <linearGradient id="sp-gw" x1="0" x2="1" y1="0" y2="0"><stop stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".5"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <mask id="sp-ml" maskUnits="userSpaceOnUse" x="0" y="0" width="260" height="260"><path pathLength="1" stroke-width="44" d="M48 223V86"/></mask>
    <mask id="sp-md" maskUnits="userSpaceOnUse" x="0" y="0" width="260" height="260"><path pathLength="1" stroke-width="46" d="M41.7 74.1L136.8 197.9"/></mask>
    <mask id="sp-ms" maskUnits="userSpaceOnUse" x="0" y="0" width="260" height="260"><path pathLength="1" stroke-width="60" d="M112.4 197.9L201.4 82.1"/></mask>
    <mask id="sp-mr" maskUnits="userSpaceOnUse" x="0" y="0" width="260" height="260"><path pathLength="1" stroke-width="44" d="M201.3 78V224"/></mask>
    <clipPath id="sp-ct"><path d="M79.7 90L150.5 182H280V-20H79.7Z"/></clipPath>
    <clipPath id="sp-cm"><path d="M28 90L68 141L68 222L28 222ZM181.3 134L221.3 82L221.3 222L181.3 222Z"/><path d="M98.8 182L150.5 182L216.5 96.2L239.9 114.2L236.8 36.2L160.6 53.2L184 71.2Z"/><path d="M28 90L79.7 90L150.5 182L98.8 182Z"/></clipPath></defs>
    <path mask="url(#sp-ml)" fill="url(#sp-gl)" d="M28 90L68 141L68 222L28 222Z"/>
    <path mask="url(#sp-mr)" fill="url(#sp-gr)" d="M181.3 134L221.3 82L221.3 222L181.3 222Z"/>
    <path mask="url(#sp-ms)" fill="url(#sp-gs)" d="M98.8 182L150.5 182L218.9 93L186.4 68Z"/>
    <g clip-path="url(#sp-ct)"><g class="sp-tip"><path class="sp-head" fill="url(#sp-gs)" d="M239.9 114.2L236.8 36.2L160.6 53.2Z"/></g></g>
    <path mask="url(#sp-md)" fill="url(#sp-gd)" d="M28 90L79.7 90L150.5 182L98.8 182Z"/>
    <g clip-path="url(#sp-cm)"><g class="sp-shine"><path transform="skewX(-20)" fill="url(#sp-gw)" d="M60 20H150V240H60Z"/></g></g></svg>
    <div class="sp-line">
    <div class="sp-words"><i style="--w:31.6"></i><span>anaging</span><i style="--w:25;--gap:.085em"></i><span>ssets</span><i style="--w:18.2"></i><span>eeds</span><i style="--w:3.2"></i><span>ntelligence</span></div>
    <svg class="sp-name" viewBox="0 0 109 19"><g><path d="M1.7 19V0L15.8 15L29.9 0V19"/></g><g><path d="M43.6 19L54.1 -1L64.4 19"/></g><g><path d="M77.5 19V0L92 19V0"/></g><g><path d="M107.3 0V19"/></g></svg>
    </div></div></div>}`
})
export class Splash {
  on = signal(false);
  sp = viewChild<ElementRef<HTMLElement>>('sp');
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
      this.place();
      setTimeout(() => document.body.classList.remove('splashing'), 2350);
      setTimeout(() => this.finish(), 2750);
    });
  }
  /** Where each capital starts (its place in the sentence) and ends (under the legs of the M), so that they all move at once. */
  private place() {
    const box = this.sp()?.nativeElement; if (!box) return;
    const q = <T extends Element>(s: string) => box.querySelector<T>(s)!, mark = q<SVGElement>('.sp-mark').getBoundingClientRect(), words = q<HTMLElement>('.sp-words'), name = q<SVGElement>('.sp-name');
    const px = mark.width / 238.7, legs = 193.3 * px, k = legs / 109, size = () => parseFloat(getComputedStyle(words).fontSize); // the M is 238.7 units wide with its arrow, the legs 193.3, MANI 109
    words.style.fontSize = size() * 2 * legs / words.getBoundingClientRect().width + 'px'; // twice as wide as the M, on every screen and with every font
    const line = q('.sp-line').getBoundingClientRect(), caps = [...words.querySelectorAll('i')].map(i => i.getBoundingClientRect()), u = size() * 0.0369;
    const left = mark.left - line.left + 22.7 * px, base = caps[0].bottom - line.top, top = base - 19 * u - (19 * k - 19 * u) * 0.35;
    name.style.cssText = `left:${left}px;top:${top}px;width:${legs}px;height:${19 * k}px`;
    name.querySelectorAll('g').forEach((g, i) => {
      const s = u / k;
      g.style.setProperty('--s', String(s));
      g.style.setProperty('--x', (caps[i].left - line.left - left) / k - s * [0, 41.9, 75.8, 105.8][i] + 'px');
      g.style.setProperty('--y', (base - top) / k - s * 19 + 'px');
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
  constructor() {
    // On a phone: once the person is logged in and has seen their home page for a moment, suggest the home screen.
    effect(stop => {
      if (!this.store.user() || this.store.setupOn() || this.connecting() || !askNow()) return;
      const wait = () => setTimeout(() => {
        if (document.hidden || document.body.classList.contains('splashing')) timer = wait(); // not seen yet
        else if (!this.store.dialog() && !this.store.question() && askNow()) this.store.open('install'); // busy with something else: next time
      }, 1500);
      let timer = wait();
      stop(() => clearTimeout(timer));
    });
  }
  /** Is one of these pages open? One phone tab can stand for several pages. */
  on(...pages: string[]) { return pages.includes(this.url().split(/[/?]/)[1]); }
  search() {
    const box = document.querySelector<HTMLInputElement>('.searchbox input');
    if (box) return box.focus();
    this.store.ui.focusQ = true; this.store.go('transactions');
  }
}
