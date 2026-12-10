import { Component, ElementRef, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Store } from './core/store';
import { DOCK, ic } from './core/icons';
import { DialogHost } from './dialogs';
import { Login } from './auth';
import { Setup } from './setup';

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
  imports: [RouterOutlet, RouterLink, RouterLinkActive, DialogHost, Splash, Login, Setup],
  host: { '(window:keydown.escape)': 'store.close()' },
  template: `<app-splash />
    @if (!store.user()) {<app-login />} @else if (store.setupOn()) {<app-setup />} @else {
    <div id="app">
      <header id="top">
        <div class="brand" aria-label="MANI"><svg class="logo" viewBox="4 18 98 42" role="img" aria-label="MANI"><path d="M10.2 53.5V34.5L24.5 49.5L48 26M40 25H48.5V33.5M38.5 37V53.5M45 53.5L55.5 33.5L65.8 53.5M72.2 53.5V34.5L86.7 53.5V34.5M96 34.5V53.5"/></svg></div>
        @if (store.rev() >= 0) {
          <button type="button" class="ibtn" aria-label="Alerts" (click)="store.open('alerts')"><i [class]="ic('bell')"></i>@if (store.overBudgets().length || store.upcomingSchedules().length) {<i class="pip"></i>}</button>
          <button type="button" class="avatar" title="Menu" aria-label="Menu" (click)="store.open('menu')">{{ initial() }}</button>
        }
      </header>
      <main id="main"><router-outlet /></main>
    </div>
    <nav id="dock">@for (d of dock; track d[0]) {<a [routerLink]="'/' + d[0]" routerLinkActive="active"><span class="tile"><i [class]="ic(d[1])"></i></span>{{ d[2] }}</a>}</nav>
    <div id="modalRoot"><app-dialog-host /></div>
    }
    <div id="toast" [class.show]="store.toastOn()">{{ store.toastMsg() }}</div>`
})
export class App {
  store = inject(Store);
  ic = ic; dock = DOCK;
  initial() { return ((this.store.S.settings.name || this.store.user()?.name || this.store.user()?.email || '').trim()[0] || 'P').toUpperCase(); }
}
