/* eslint-disable @typescript-eslint/no-explicit-any */
import { Component, ElementRef, afterNextRender, computed, inject, input, signal, viewChild } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { Store } from './core/store';
import { CURRENCIES, PERIODS, longDate, periodRange, shortDate } from './core/util';
import { ic, ico } from './core/icons';
import { donut, gauge, hatchBars, line, waveChart } from './core/charts';
import { TrustPipe } from './shared';
import { PlanCard } from './plans';
import { PushState, pushState } from './core/push';

/* ---------------- small shared pieces ---------------- */

/** One frosted wallet card; w = null means "all wallets". The host is transparent to layout so the card itself is the flex/grid child. */
@Component({
  selector: 'app-wallet-card',
  host: { style: 'display:contents' },
  template: `@if (store.rev() >= 0) { @let d = store.walletCardData(w(), period());
    <div class="wglass" [class.front]="front()" [class.sel]="sel()" [style.--wc]="w() ? w().color : '#7a8fa6'">
      <div class="wg-top"><span class="wg-name"><span class="wg-ico"><i [class]="ico(w() ? w().icon : 'wallet')"></i></span>{{ w() ? w().name : 'All wallets' }}</span><span class="wg-cur">{{ d.cur }}</span></div>
      <div class="wg-lbl">Your balance</div>
      <div class="wg-bal"><span [innerHTML]="store.fmtBal(d.bal, d.cur)"></span><button type="button" class="eye" aria-label="Show or hide balance" (click)="eye($event)"><i [class]="ic(store.hideOn() ? 'eyeOff' : 'eye')"></i></button></div>
      <div class="wg-bot"><div><span class="wg-lbl">Income</span><b [innerHTML]="store.hideOn() ? '••••' : store.fmtH(d.inc, d.cur)"></b></div><div><span class="wg-lbl">Expenses</span><b [innerHTML]="store.hideOn() ? '••••' : store.fmtH(d.exp, d.cur)"></b></div></div>
    </div> }`
})
export class WalletCard {
  store = inject(Store); ico = ico; ic = ic;
  w = input<any>(null);
  period = input('month');
  front = input(false);
  sel = input(false);
  eye(e: Event) { e.stopPropagation(); this.store.toggleHide(); }
}

/** Transactions grouped by day. */
@Component({
  selector: 'app-tx-list',
  template: `@if (store.rev() >= 0) {
    @for (g of groups(); track g.label) {
      <div class="tx-day">{{ g.label }}</div>
      @for (t of g.items; track t.id) { @let v = vm(t);
        <div class="tx" (click)="store.open('tx', { tx: t })">
          <div class="dot" [style.color]="v.color"><i [class]="v.icon"></i></div>
          <div class="info"><b>{{ v.title }}</b><small>{{ v.sub }}</small>@for (l of t.labels || []; track l) {<span class="chip">#{{ l }}</span>}</div>
          <div class="amtc"><div class="amt" [innerHTML]="v.amt"></div><small [class]="'tag ' + t.type">{{ v.tag }}</small></div>
        </div> }
    } @empty {<div class="empty">{{ empty() }}</div>} }`
})
export class TxList {
  store = inject(Store);
  list = input.required<any[]>();
  empty = input('No transactions yet.');
  limit = input(0);
  groups = computed(() => { const l = this.list(); return this.store.txGroups(this.limit() ? l.slice(0, this.limit()) : l); });
  vm(t: any) {
    const st = this.store, w = st.wById(t.walletId);
    if (t.type === 'transfer') {
      const b = st.wById(t.toWalletId);
      return { color: 'var(--muted)', icon: ic('swap'), title: t.note || 'Transfer', sub: `${w?.name || '?'} → ${b?.name || '?'}`, amt: st.fmtH(t.amount, w?.currency), tag: 'Transfer' };
    }
    const c = st.cById(t.catId), cname = c ? c.name : 'Uncategorized';
    return { color: c ? c.color : 'var(--muted)', icon: ico(c ? c.icon : 'tag'), title: t.note || cname, sub: (t.note ? cname + ' · ' : '') + (w?.name || '?'), amt: (t.type === 'income' ? '+' : '−') + st.fmtH(t.amount, w?.currency), tag: t.type === 'income' ? 'Income' : 'Expense' };
  }
}

/** Budgets, Goals and Recurring share one phone tab ("Plan"); this switches between them. Desktops use the side navigation. */
@Component({
  selector: 'app-plan-tabs',
  imports: [RouterLink, RouterLinkActive],
  template: `<nav class="ptabs" aria-label="Plan"><a routerLink="/budgets" routerLinkActive="on">Budgets</a><a routerLink="/goals" routerLinkActive="on">Goals</a><a routerLink="/recurring" routerLinkActive="on">Recurring</a></nav>`
})
export class PlanTabs {}

/* ---------------- Home ---------------- */
@Component({
  selector: 'app-overview',
  imports: [RouterLink, WalletCard, TxList, PlanCard],
  template: `@if (store.rev() >= 0) {
  <div class="hello"><div class="sub">{{ greeting }}</div><h1>{{ store.displayName() }}</h1></div>
  <div class="cardscroll" #cs (scroll)="onScroll(cs)">
    @for (id of ids(); track id) {<app-wallet-card [w]="id === 'all' ? null : store.wById(id)" period="month" [sel]="id === ui.wallet" (click)="pick(id, cs)" />}
  </div>
  <div class="dots">@for (id of ids(); track id) {<i [class.on]="id === ui.wallet"></i>}</div>
  <div class="hgrid"><div>
    <div class="quick">
      <button type="button" class="circbtn" (click)="quick('expense')"><span><i [class]="ic('out')"></i></span>Expense</button>
      <button type="button" class="circbtn" (click)="quick('income')"><span><i [class]="ic('in')"></i></span>Income</button>
      <button type="button" class="circbtn" (click)="quick('transfer')"><span><i [class]="ic('swap')"></i></span>Transfer</button>
      <button type="button" class="circbtn" (click)="store.go('wallets')"><span><i [class]="ic('wallet')"></i></span>Wallets</button></div>
    @for (g of store.plansToday(); track g.id) {<section class="card tap" (click)="store.open('goalDetail', g.id)"><div class="sec"><h2>{{ g.plan.rules.at(-1).rhythm === 'weekly' ? 'This week' : 'Today' }}</h2><span class="sub">{{ g.name }}</span></div><app-plan-card [goal]="g" /></section>}
    <section class="card"><div class="sec"><h2>Recent activity</h2><a class="more" routerLink="/transactions">See all</a></div>
      <app-tx-list [list]="store.lastTxs(ui.wallet, 6)" /></section>
  </div><div>
    <section class="card tap" (click)="limitClick()">
      @let lim = limit();
      <div class="sec"><h2>{{ lim ? lim.name + ' budget' : 'Budget' }}</h2><span class="sub">{{ lim ? 'This ' + lim.period : '' }}</span></div>
      @if (lim) { @let sp = store.budgetSpent(lim); @let pct = lim.amount ? sp / lim.amount * 100 : 0;
        <div><span class="bigval" [innerHTML]="store.fmtH(sp)"></span> <span class="sub">of {{ store.fmt(lim.amount) }}</span></div>
        <div class="strip" [class.over]="pct > 100"><i [style.width.%]="min(100, pct)"></i></div>
        <div class="sub sm">{{ pct > 100 ? store.fmt(sp - lim.amount) + ' over budget' : store.fmt(lim.amount - sp) + ' left' }}</div>
      } @else {<div class="sub">Set a spending limit and see here how much is left. Tap to create one.</div>}
    </section>
    @if (soon().length) {<section class="card"><div class="sec"><h2>Coming up</h2><a class="more" routerLink="/recurring">See all</a></div>
      @for (x of soon(); track $index) {<div class="list-row"><div class="dot"><i [class]="ico(x.icon)"></i></div><div class="grow"><b>{{ x.name }}</b><div class="sub sm">{{ store.dueWord(x.date) }} · {{ day(x.date) }}</div></div><div [class]="'amt ' + x.cls">{{ x.amt }}</div></div>}</section>}
    <section class="card"><div class="sec"><h2>Saving goals</h2>@if (store.S.goals.length) {<a class="more" routerLink="/goals">See all</a>}</div>
      @for (g of store.goalsToShow(); track g.id) { @let i = store.goalInfo(g);
        <div class="tap goalrow" (click)="store.open('goalDetail', g.id)"><div class="row"><b><span [style.color]="g.color"><i [class]="ico(g.icon)"></i></span>{{ g.name }}</b><span class="sub">{{ i.pct.toFixed(0) }}%</span></div>
          <div class="strip"><i [style.width.%]="min(100, i.pct)" [style.background]="i.pct >= 100 ? 'var(--income)' : g.color"></i></div><div class="sub sm">{{ store.fmt(i.saved) }} of {{ store.fmt(g.target) }}</div></div>
      } @empty {<div class="sub">Save up for something and watch it grow here.</div><button type="button" class="btn sm" style="margin-top:12px" (click)="store.open('goalForm')">New goal</button>}
    </section>
  </div></div> }`
})
export class Overview {
  store = inject(Store); ui = this.store.ui; ic = ic; ico = ico; min = Math.min;
  cs = viewChild<ElementRef<HTMLElement>>('cs');
  private timer: any;
  day = shortDate; soon = () => this.store.upcomingSchedules();
  greeting = ((h: number) => h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening')(new Date().getHours());
  ids = computed(() => { this.store.rev(); return ['all', ...this.store.S.wallets.map((x: any) => x.id)] as string[]; });
  limit = () => this.store.S.budgets.find((x: any) => x.period === 'month') || this.store.S.budgets[0];
  constructor() {
    afterNextRender(() => {
      const sc = this.cs()?.nativeElement; if (!sc) return;
      const cards = this.cards(sc), i = Math.max(0, this.ids().indexOf(this.ui.wallet));
      sc.style.scrollBehavior = 'auto'; if (cards[i]) sc.scrollLeft = this.posOf(cards[i]);
    });
  }
  private cards = (sc: HTMLElement) => [...sc.querySelectorAll<HTMLElement>('.wglass')];
  private posOf = (c: HTMLElement) => c.offsetLeft - 18;
  onScroll(sc: HTMLElement) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      const cards = this.cards(sc); let best = 0, bd = 1e9;
      cards.forEach((c, i) => { const d = Math.abs(this.posOf(c) - sc.scrollLeft); if (d < bd) { bd = d; best = i; } });
      const id = this.ids()[best];
      if (id && id !== this.ui.wallet) { this.ui.wallet = id; this.store.render(); }
    }, 140);
  }
  pick(id: string, sc: HTMLElement) {
    if (id === this.ui.wallet) return this.store.go('wallets');
    if (sc.scrollWidth > sc.clientWidth + 2) { const c = this.cards(sc)[this.ids().indexOf(id)]; sc.style.scrollBehavior = 'smooth'; sc.scrollLeft = this.posOf(c); } // phone: swipe to it
    else { this.ui.wallet = id; this.store.render(); } // desktop: all cards are on screen, so just pick it
  }
  quick(type: string) { this.store.open('tx', { pre: { type } }); }
  limitClick() { if (this.store.S.budgets.length) this.store.go('budgets'); else this.store.open('budget'); }
}

/* ---------------- Transactions ---------------- */
@Component({
  selector: 'app-transactions',
  imports: [TxList],
  template: `@if (store.rev() >= 0) { @let list = store.filtered({ wallet: ui.fWallet, period: ui.ptype || 'all', cat: ui.fCat, type: ui.fType, q: ui.q }); @let s = store.sums(list);
  <div class="head"><div><h1>Activity</h1><div class="sub">{{ list.length }} shown · <span class="inc">{{ store.fmt(s.inc) }}</span> in · <span class="exp">{{ store.fmt(s.exp) }}</span> out</div></div></div>
  <div class="searchrow"><div class="searchbox"><i [class]="ic('search')"></i><input #q type="search" placeholder="Search note, category, label…" [value]="ui.q" autocomplete="off" (input)="setQ(q.value)"></div>
    <button type="button" class="ibtn" [class.on]="ui.showFilters" aria-label="Filters" [attr.aria-expanded]="ui.showFilters" (click)="toggle()"><i [class]="ic('filter')"></i>@if (store.activeFilters()) {<b class="fcount">{{ store.activeFilters() }}</b>}</button></div>
  @if (ui.showFilters) {<div class="card fpanel"><div class="fgrid">
    <div><label>Wallet</label><select (change)="set('fWallet', $event)"><option value="all">All wallets</option>@for (w of store.S.wallets; track w.id) {<option [value]="w.id" [selected]="w.id === ui.fWallet">{{ w.name }}</option>}</select></div>
    <div><label>Period</label><select (change)="set('ptype', $event)"><option value="" [selected]="!ui.ptype">All time</option>@for (p of periods; track p[0]) {<option [value]="p[0]" [selected]="p[0] === ui.ptype">{{ p[1] }}</option>}</select></div>
    <div><label>Type</label><select (change)="set('fType', $event)"><option value="">All types</option><option value="expense" [selected]="ui.fType === 'expense'">Expenses</option><option value="income" [selected]="ui.fType === 'income'">Income</option><option value="transfer" [selected]="ui.fType === 'transfer'">Transfers</option></select></div>
    <div><label>Category</label><select (change)="set('fCat', $event)"><option value="">All categories</option>@for (c of store.S.categories; track c.id) {<option [value]="c.id" [selected]="c.id === ui.fCat">{{ c.name }}</option>}</select></div></div>
    <div style="text-align:right;margin-top:12px"><button type="button" class="pill white" (click)="clear()">Clear filters</button></div></div>}
  <div class="card"><app-tx-list [list]="list" [empty]="store.S.txs.length ? 'Nothing matches your search or filters.' : 'No transactions yet.'" /></div> }`
})
export class Transactions {
  store = inject(Store); ui = this.store.ui; ic = ic;
  periods = PERIODS.filter((p: any) => p[0] !== 'all');
  q = viewChild<ElementRef<HTMLInputElement>>('q');
  constructor() { afterNextRender(() => { if (this.ui.focusQ) { this.ui.focusQ = false; this.q()?.nativeElement.focus(); } }); }
  setQ(v: string) { this.ui.q = v; this.store.render(); }
  toggle() { this.ui.showFilters = !this.ui.showFilters; this.store.render(); }
  set(k: 'fWallet' | 'ptype' | 'fType' | 'fCat', e: Event) { this.ui[k] = (e.target as HTMLSelectElement).value; this.store.render(); }
  clear() { Object.assign(this.ui, { fWallet: 'all', ptype: '', fType: '', fCat: '' }); this.store.render(); }
}

/* ---------------- Budgets ---------------- */
@Component({
  selector: 'app-budgets',
  imports: [PlanTabs],
  template: `@if (store.rev() >= 0) {
  <app-plan-tabs /><div class="head"><div><h1>Budgets</h1><div class="sub">Track spending limits by category</div></div><button type="button" class="btn primary" (click)="store.open('budget')">New budget</button></div>
  <div class="grid g2">
    @for (b of store.S.budgets; track b.id) { @let spent = store.budgetSpent(b); @let pct = b.amount ? spent / b.amount * 100 : 0; @let left = b.amount - spent;
      <div class="card" style="cursor:pointer" (click)="store.open('budget', b)"><div class="row"><div><b>{{ b.name }}</b><div class="sub" style="font-size:13px">{{ names(b) }} · {{ b.period }}</div></div><div style="text-align:right;flex:none"><b>{{ store.fmt(b.amount) }}</b></div></div>
        <div class="strip" [class.over]="pct > 100"><i [style.width.%]="min(100, pct)"></i></div>
        <div class="row" style="font-size:13px"><span [class.exp]="pct > 100">Spent {{ store.fmt(spent) }} ({{ pct.toFixed(0) }}%)</span><span style="text-align:right" [class.exp]="left < 0" [class.sub]="left >= 0">{{ left >= 0 ? store.fmt(left) + ' left' : store.fmt(-left) + ' over' }}</span></div></div>
    } @empty {<div class="card empty" style="grid-column:1/-1">No budgets yet. Create one to see progress here.</div>}
  </div> }`
})
export class Budgets {
  store = inject(Store); min = Math.min;
  names = (b: any) => b.catIds.length ? b.catIds.map((id: string) => this.store.cById(id)?.name).filter(Boolean).join(', ') : 'All expenses';
}

/* ---------------- Saving goals ---------------- */
@Component({
  selector: 'app-goals',
  imports: [PlanTabs],
  template: `@if (store.rev() >= 0) { @let S = store.S;
  <app-plan-tabs /><div class="head"><div><h1>Saving goals</h1><div class="sub">Set targets and track your progress</div></div><button type="button" class="btn primary" (click)="store.open('goalForm')">New goal</button></div>
  @if (S.goals.length) { @let ts = total(); @let tt = target();
    <div class="card"><div class="sub">Total saved</div><div class="bigval">{{ store.fmt(ts) }}</div><div class="strip"><i [style.width.%]="tt ? min(100, ts / tt * 100) : 0"></i></div><div class="sub" style="font-size:12px">of {{ store.fmt(tt) }} across {{ S.goals.length }} goal{{ S.goals.length > 1 ? 's' : '' }}</div></div> }
  <div class="grid g2">
    @for (g of S.goals; track g.id) { @let i = store.goalInfo(g);
      <div class="card" style="cursor:pointer" (click)="store.open('goalDetail', g.id)"><div class="row" style="gap:12px"><div class="dot" [style.background]="g.color + '22'" [style.color]="g.color" style="flex:none"><i [class]="ico(g.icon)"></i></div>
        <div style="min-width:0"><b>{{ g.name }}</b><div class="sub" style="font-size:12px">{{ i.note }}</div>@if (i.auto) {<div class="sub" style="font-size:12px;display:flex;gap:4px;align-items:center;margin-top:2px"><i [class]="ic('repeat')"></i> {{ i.auto }}</div>}</div>
        <b style="flex:none;text-align:right">{{ i.pct.toFixed(0) }}%</b></div>
        <div class="strip"><i [style.width.%]="min(100, i.pct)" [style.background]="i.pct >= 100 ? 'var(--income)' : g.color"></i></div>
        <div class="row" style="font-size:13px"><span>{{ store.fmt(i.saved) }}</span><span class="sub" style="text-align:right">of {{ store.fmt(g.target) }}</span></div></div>
    } @empty {<div class="card empty" style="grid-column:1/-1">No goals yet. Create one, like “Holiday fund”.</div>}
  </div> }`
})
export class Goals {
  store = inject(Store); ic = ic; ico = ico; min = Math.min;
  total = () => this.store.S.goals.reduce((a: number, g: any) => a + this.store.goalSaved(g), 0);
  target = () => this.store.S.goals.reduce((a: number, g: any) => a + g.target, 0);
}

/* ---------------- Wallets ---------------- */
@Component({
  selector: 'app-wallets',
  imports: [WalletCard, TxList],
  template: `@if (store.rev() >= 0) { @let cur = current();
  <div class="head"><div><h1>Wallets</h1><div class="sub">Total {{ store.hideOn() ? '••••••' : store.fmt(store.totalBalance()) }}</div></div><button type="button" class="btn primary" (click)="store.open('wallet')">New wallet</button></div>
  <div class="wwrap"><div class="wtrack" #track (scroll)="onScroll()">
    @for (x of store.S.wallets; track x.id) {<app-wallet-card [w]="x" period="month" [sel]="x.id === cur.id" (click)="tap(x)" />}
  </div></div>
  @if (store.S.wallets.length > 1) {<div class="wdots">@for (x of store.S.wallets; track x.id) {<button type="button" [class.on]="x.id === cur.id" [attr.aria-label]="'Show ' + x.name" (click)="goTo(x.id)"></button>}</div>}
  <div class="quick">
    <button type="button" class="circbtn" (click)="store.open('tx', { pre: { walletId: cur.id } })"><span><i [class]="ic('plus')"></i></span>Add</button>
    <button type="button" class="circbtn" (click)="store.open('tx', { pre: { type: 'transfer', walletId: cur.id } })"><span><i [class]="ic('swap')"></i></span>Transfer</button>
    <button type="button" class="circbtn" (click)="store.open('wallet', cur)"><span><i [class]="ic('edit')"></i></span>Edit</button>
    <button type="button" class="circbtn" (click)="store.toggleHide()"><span><i [class]="ic(store.hideOn() ? 'eyeOff' : 'eye')"></i></span>{{ store.hideOn() ? 'Show' : 'Hide' }}</button></div>
  <section class="card"><div class="sec"><h2>{{ cur.name }} activity</h2><button type="button" class="more" (click)="activity(cur)">See all</button></div><app-tx-list [list]="store.lastTxs(cur.id, 6)" /></section> }`
})
export class Wallets {
  store = inject(Store); ic = ic; ico = ico;
  track = viewChild<ElementRef<HTMLElement>>('track');
  constructor() { afterNextRender(() => this.scrollToSel(false)); }
  current() { const ws = this.store.S.wallets, c = this.store.wById(this.store.ui.wSel) || ws[0]; this.store.ui.wSel = c.id; return c; }
  private slides() { return Array.from(this.track()?.nativeElement.querySelectorAll<HTMLElement>('.wglass') ?? []); }
  private scrollToSel(smooth: boolean) {
    const t = this.track()?.nativeElement, i = this.store.S.wallets.findIndex((w: any) => w.id === this.store.ui.wSel), s = this.slides()[Math.max(i, 0)];
    if (t && s) t.scrollTo({ left: s.offsetLeft + s.offsetWidth / 2 - t.clientWidth / 2, behavior: smooth ? 'smooth' : 'instant' });
  }
  /** While swiping, whichever card is nearest the middle becomes the selected wallet. */
  onScroll() {
    const t = this.track()?.nativeElement; if (!t) return;
    const mid = t.scrollLeft + t.clientWidth / 2, ws = this.store.S.wallets;
    let best = 0, dist = Infinity;
    this.slides().forEach((s, i) => { const d = Math.abs(s.offsetLeft + s.offsetWidth / 2 - mid); if (d < dist) { dist = d; best = i; } });
    if (ws[best] && ws[best].id !== this.store.ui.wSel) { this.store.ui.wSel = ws[best].id; this.store.render(); }
  }
  goTo(id: string) { this.store.ui.wSel = id; this.store.render(); this.scrollToSel(true); }
  /** Tapping the centred card edits it; tapping a card peeking in from the side brings it to the middle. */
  tap(w: any) { if (w.id === this.store.ui.wSel) this.store.open('wallet', w); else this.goTo(w.id); }
  activity(cur: any) { this.store.ui.fWallet = cur.id; this.store.go('transactions'); }
}

/* ---------------- Categories ---------------- */
@Component({
  selector: 'app-categories',
  template: `@if (store.rev() >= 0) {
  <div class="head"><div><h1>Categories</h1></div></div>
  <div class="grid g2">
    @for (type of types; track type) {
      <div class="card"><div class="head" style="margin-bottom:6px"><h2 style="margin:0">{{ type === 'expense' ? 'Expense' : 'Income' }} categories</h2><button type="button" class="btn sm" (click)="store.open('cat', { type })">+ Add</button></div>
        @for (c of of(type); track c.id) {<div class="list-row" style="cursor:pointer" (click)="store.open('cat', { cat: c })"><div class="dot" [style.background]="c.color + '22'" [style.color]="c.color"><i [class]="ico(c.icon)"></i></div><div class="grow">{{ c.name }}</div></div>}
      </div>
    }
  </div> }`
})
export class Categories {
  store = inject(Store); ico = ico; types = ['expense', 'income'];
  of = (type: string) => this.store.S.categories.filter((c: any) => c.type === type);
}

/* ---------------- Recurring ---------------- */
@Component({
  selector: 'app-recurring',
  imports: [PlanTabs],
  template: `@if (store.rev() >= 0) { @let S = store.S;
  <app-plan-tabs /><div class="head"><div><h1>Recurring</h1><div class="sub">Added automatically when they are due</div></div></div>
  <div class="card">
    @for (r of S.recurring; track r.id) { @let c = store.cById(r.catId); @let w = store.wById(r.walletId);
      <div class="list-row"><div class="dot" [style.background]="c ? c.color + '22' : 'var(--soft)'" [style.color]="c ? c.color : 'var(--muted)'"><i [class]="ico(c ? c.icon : 'tag')"></i></div>
        <div class="grow"><b>{{ c?.name || 'Uncategorized' }}</b>@if (r.paused) {<span class="chip">Paused</span>}<div class="sub" style="font-size:13px">{{ w?.name || '?' }} · {{ r.freq }} · {{ r.paused ? 'paused' : 'next ' + day(r.next) }}{{ r.note ? ' · ' + r.note : '' }}</div></div>
        <div [class]="'amt ' + (r.type === 'income' ? 'inc' : 'exp')" style="font-weight:700">{{ r.type === 'income' ? '+' : '−' }}{{ store.fmt(r.amount, w?.currency) }}</div>
        <span class="acts">
          @if (!r.paused) { @if (store.canUndo(r)) {<button type="button" class="btn sm" (click)="store.undoSkip(r)">Undo skip</button>} @else {<button type="button" class="btn sm" (click)="store.skipNext(r)">Skip</button>} }
          @if (store.snoozeOpts(r).length) {<button type="button" class="btn sm" (click)="store.open('snooze', { s: r, title: c?.name || 'Recurring' })">Snooze</button>}
          <button type="button" class="btn sm" (click)="store.togglePause(r)">{{ r.paused ? 'Resume' : 'Pause' }}</button>
          <button type="button" class="btn sm danger" (click)="stop(r)">Stop</button></span></div>
    } @empty {<div class="empty">Nothing repeats yet. Choose “Repeat” when you add a transaction, like rent or salary.</div>}
  </div>
  @if (goalsAuto().length) {<div class="sec"><h2>Saving goals</h2></div>
    <div class="card">@for (g of goalsAuto(); track g.id) {
      <div class="list-row"><div class="dot" [style.background]="g.color + '22'" [style.color]="g.color"><i [class]="ico(g.icon)"></i></div>
        <div class="grow"><b>{{ g.name }}</b>@if (g.auto.paused) {<span class="chip">Paused</span>}<div class="sub" style="font-size:13px">{{ g.auto.freq }} · {{ g.auto.paused ? 'paused' : 'next ' + day(g.auto.next) }}{{ g.walletId && g.auto.mv ? ' · from ' + (store.wById(g.walletId)?.name || 'wallet') : '' }}</div></div>
        <div class="amt" style="font-weight:700">+{{ store.fmt(g.auto.amount) }}</div>
        <span class="acts">
          @if (!g.auto.paused) { @if (store.canUndo(g.auto)) {<button type="button" class="btn sm" (click)="store.undoSkip(g.auto)">Undo skip</button>} @else {<button type="button" class="btn sm" (click)="store.skipNext(g.auto)">Skip</button>} }
          @if (store.snoozeOpts(g.auto).length) {<button type="button" class="btn sm" (click)="store.open('snooze', { s: g.auto, title: g.name })">Snooze</button>}
          <button type="button" class="btn sm" (click)="store.togglePause(g.auto)">{{ g.auto.paused ? 'Resume' : 'Pause' }}</button>
          <button type="button" class="btn sm danger" (click)="stopGoal(g)">Stop</button></span></div>
    }</div>} }`
})
export class Recurring {
  store = inject(Store); ico = ico; day = longDate;
  goalsAuto = () => this.store.S.goals.filter((g: any) => g.auto);
  async stop(r: any) { if (!await this.store.ask('Stop repeating this? Transactions already added stay.', 'Stop')) return; this.store.S.recurring = this.store.S.recurring.filter((x: any) => x.id !== r.id); this.store.commit(); }
  async stopGoal(g: any) { if (!await this.store.ask('Stop automatic saving for this goal? Past contributions stay.', 'Stop')) return; g.auto = null; this.store.commit(); }
}

/* ---------------- Analytics ---------------- */
const argMax = (a: number[]) => a.reduce((b, v, i) => v > a[b] ? i : b, 0);
const grade = (s: number) => s >= 80 ? 'Excellent' : s >= 60 ? 'Good' : s >= 35 ? 'Fair' : 'Poor';

@Component({
  selector: 'app-reports',
  imports: [TrustPipe],
  template: `@if (store.rev() >= 0) { @let r = d();
  <div class="head"><h1>Analytics</h1><select class="pill" (change)="setWallet($event)"><option value="all">All wallets</option>@for (x of store.S.wallets; track x.id) {<option [value]="x.id" [selected]="x.id === ui.wallet">{{ x.name }}</option>}</select></div>
  <div class="card"><div class="sec" style="margin-top:0"><h2 class="lt">My Income</h2><select class="pill" (change)="setP('pInc', $event)">@for (p of periods; track p[0]) {<option [value]="p[0]" [selected]="p[0] === ui.pInc">{{ p[1] }}</option>}</select></div>
    <div class="bignum" [innerHTML]="store.fmtH(r.cI.inc)"></div>
    <div class="chg">@if (r.chI.badge) {<span class="badge" [class.up]="r.chI.good" [class.down]="!r.chI.good">{{ r.chI.badge }}</span>}<span>{{ r.chI.text }}</span></div>
    <div class="chartbox" (pointermove)="hover($event, 'inc')" (pointerdown)="hover($event, 'inc')" [innerHTML]="r.incSvg | trust"></div></div>
  <div class="card"><div class="sec" style="margin-top:0"><h2 class="lt">My Expenses</h2><select class="pill" (change)="setP('pExp', $event)">@for (p of periods; track p[0]) {<option [value]="p[0]" [selected]="p[0] === ui.pExp">{{ p[1] }}</option>}</select></div>
    <div class="bignum">−<span [innerHTML]="store.fmtH(r.cE.exp)"></span></div>
    <div class="chg">@if (r.chE.badge) {<span class="badge" [class.up]="r.chE.good" [class.down]="!r.chE.good">{{ r.chE.badge }}</span>}<span>{{ r.chE.text }}</span></div>
    <div class="chartbox" (pointermove)="hover($event, 'exp')" (pointerdown)="hover($event, 'exp')" [innerHTML]="r.expSvg | trust"></div>
    <div class="sub" style="font-size:12px;margin-top:6px"><b style="color:var(--text)">━</b> Expenses &nbsp; <span>━</span> Income</div></div>
  <div class="card"><div class="sec" style="margin-top:0"><h2>Top categories</h2><span class="sub" style="font-size:12px">{{ r.pname }}</span></div>
    @for (c of r.cats; track c.label) {<div class="list-row"><div class="dot" [style.color]="c.color"><i [class]="ico(c.icon)"></i></div><div class="grow">{{ c.label }}</div><b style="font-weight:500" [innerHTML]="store.fmtH(c.value)"></b></div>}
    @empty {<div class="empty">No expenses in this period.</div>}</div>
  <div class="card"><div class="sec" style="margin-top:0"><h2>Cash flow health</h2><span class="sub" style="font-size:12px">{{ r.pname }}</span></div><div [innerHTML]="r.gaugeSvg | trust"></div>
    <div class="mini3"><div><span class="ico"><i [class]="ic('in')"></i></span>Income<b>{{ r.incG }}</b></div><div><span class="ico"><i [class]="ic('out')"></i></span>Expenses<b>{{ r.expG }}</b></div><div><span class="ico"><i [class]="ic('wallet')"></i></span>Savings<b>{{ r.saveG }}</b></div></div></div>
  <div class="card"><div class="sec" style="margin-top:0"><h2>By category</h2><div class="seg"><button type="button" [class.on]="ui.rType === 'expense'" (click)="setType('expense')">Expenses</button><button type="button" [class.on]="ui.rType === 'income'" (click)="setType('income')">Income</button></div></div>
    <div class="chartwrap"><div [innerHTML]="r.donutSvg | trust"></div><div style="flex:1;min-width:200px"><div class="legend">
      @for (x of r.cd; track x.label) {<div><span class="lico" [style.background]="x.color + '22'" [style.color]="x.color"><i [class]="ico(x.icon)"></i></span><span>{{ x.label }}</span><span>{{ store.fmt(x.value) }} · {{ (x.value / r.cdTotal * 100).toFixed(0) }}%</span></div>}</div></div></div></div>
  <div class="card"><h2>Balance over time</h2><div [innerHTML]="r.lineSvg | trust"></div></div>
  <div class="card"><h2>Top labels (expenses)</h2>
    @if (r.labs.length) {<table>@for (l of r.labs; track l[0]) {<tr><td>#{{ l[0] }}</td><td style="text-align:right">{{ store.fmt(l[1]) }}</td></tr>}</table>} @else {<div class="empty">Add labels to transactions to see them here.</div>}</div> }`
})
export class Reports {
  store = inject(Store); ui = this.store.ui; ic = ic; ico = ico; periods = PERIODS;
  selI = signal<number | null>(null);
  selE = signal<number | null>(null);

  d = computed(() => {
    const st = this.store; st.rev();
    const w = this.ui.wallet, pI = this.ui.pInc, pE = this.ui.pExp, fmt = (n: number) => st.fmt(n);
    const sI = st.buildSeries(pI, w), sE = st.buildSeries(pE, w);
    const incVals = sI.map(x => x.a), incLabels = st.axisLabels(pI, sI);
    const expVals = sE.map(x => x.b), expInc = sE.map(x => x.a), expLabels = st.axisLabels(pE, sE);
    const iSel = this.selI() ?? argMax(incVals), eSel = this.selE() ?? argMax(expVals);
    const [a1, b1] = periodRange(pI), [a2, b2] = periodRange(pE);
    const cI = st.sums(st.listIn(a1, b1, w)), vI = st.prevSums(pI, w);
    const listE = st.listIn(a2, b2, w), cE = st.sums(listE), vE = st.prevSums(pE, w);
    const cats = st.catData(cE.byCat).slice(0, 6);
    const net = cE.inc - cE.exp, rate = cE.inc > 0 ? net / cE.inc : (cE.exp > 0 ? -1 : 0);
    const score = Math.max(0, Math.min(100, Math.round(rate / 0.4 * 100)));
    const incG = cE.inc > 0 ? (vE && vE.inc > cE.inc ? 'Good' : 'Excellent') : 'None';
    const expG = cE.inc > 0 ? (cE.exp <= cE.inc * .5 ? 'Excellent' : cE.exp <= cE.inc * .8 ? 'Good' : cE.exp <= cE.inc ? 'Fair' : 'Poor') : (cE.exp ? 'Poor' : 'None');
    const bc: Record<string, number> = {}; listE.filter((t: any) => t.type === this.ui.rType).forEach((t: any) => bc[t.catId] = (bc[t.catId] || 0) + st.txMain(t));
    const cd = st.catData(bc);
    const lab: Record<string, number> = {}; listE.filter((t: any) => t.type === 'expense').forEach((t: any) => (t.labels || []).forEach((l: string) => lab[l] = (lab[l] || 0) + st.txMain(t)));
    return {
      cI, cE, cats, cd, cdTotal: cd.reduce((a, x) => a + x.value, 0) || 1, incG, expG, saveG: grade(score),
      chI: st.chg(cI.inc, vI?.inc, true, pI), chE: st.chg(cE.exp, vE?.exp, false, pE),
      pname: ((PERIODS.find((x: any) => x[0] === pE) || [])[1] as string) || '',
      labs: Object.entries(lab).sort((x, y) => y[1] - x[1]),
      incSvg: hatchBars(incVals, incLabels, iSel, fmt), expSvg: waveChart(expVals, expInc, expLabels, eSel, fmt),
      gaugeSvg: gauge(score, grade(score)), donutSvg: donut(cd, fmt), lineSvg: line(st.balanceSeries(w)),
      nInc: incVals.length, nExp: expVals.length
    };
  });

  hover(e: PointerEvent, kind: 'inc' | 'exp') {
    const svg = (e.currentTarget as HTMLElement).querySelector('svg'); if (!svg) return;
    const n = kind === 'inc' ? this.d().nInc : this.d().nExp; if (n < 1) return;
    const rc = svg.getBoundingClientRect(), x = (e.clientX - rc.left) / rc.width;
    const i = Math.max(0, Math.min(n - 1, kind === 'inc' ? Math.floor(x * n) : Math.round(x * (n - 1))));
    (kind === 'inc' ? this.selI : this.selE).set(i);
  }
  setWallet(e: Event) { this.ui.wallet = (e.target as HTMLSelectElement).value; this.selI.set(null); this.selE.set(null); this.store.render(); }
  setP(k: 'pInc' | 'pExp', e: Event) { this.ui[k] = (e.target as HTMLSelectElement).value; (k === 'pInc' ? this.selI : this.selE).set(null); this.store.render(); }
  setType(t: string) { this.ui.rType = t; this.store.render(); }
}

/* ---------------- Settings ---------------- */
@Component({
  selector: 'app-settings',
  template: `@if (store.rev() >= 0) { @let S = store.S;
  <div class="head"><h1>Settings</h1></div>
  <section class="card who"><span class="avatar">{{ store.initial() }}</span><div><b>{{ store.displayName() }}</b><div class="sub">{{ store.user()?.email }}</div></div></section>
  <h2 class="set-t">Preferences</h2>
  <section class="card set">
    <div class="srow"><span>Name</span><input aria-label="Name" [value]="S.settings.name || ''" placeholder="Your name" maxlength="60" (change)="setName($event)"></div>
    <div class="srow"><span>Main currency</span><select aria-label="Main currency" (change)="setCur($event)">@for (c of currencies; track c) {<option [value]="c" [selected]="c === store.main()">{{ c }}</option>}</select></div>
    <div class="srow"><span>Appearance</span><div class="seg"><button type="button" [class.on]="S.settings.theme !== 'dark'" (click)="setTheme('light')">Light</button><button type="button" [class.on]="S.settings.theme === 'dark'" (click)="setTheme('dark')">Dark</button></div></div>
  </section>
  @if (used().length) {<h2 class="set-t">Exchange rates</h2>
  <section class="card set">@for (c of used(); track c) {<div class="srow"><span>1 {{ c }} in {{ store.main() }}</span><input type="number" inputmode="decimal" step="0.0001" min="0" [attr.aria-label]="'1 ' + c + ' in ' + store.main()" [value]="S.settings.rates[c] || ''" placeholder="1" (change)="setRate(c, $event)"></div>}</section>
  <p class="sub set-n">Used to add up wallets in other currencies. Rates don’t update by themselves.</p>}
  <h2 class="set-t nodesk">Manage</h2>
  <section class="card set nodesk">
    <button type="button" class="mi" (click)="store.go('wallets')"><i [class]="ic('wallet')"></i>Wallets<i [class]="ic('next')"></i></button>
    <button type="button" class="mi" (click)="store.go('categories')"><i [class]="ic('tag')"></i>Categories<i [class]="ic('next')"></i></button>
  </section>
  @if (push() !== 'unsupported') {<h2 class="set-t">Bill reminders</h2>
  @if (push() === 'install') {<section class="card set"><ol class="can steps"><li>Open MANI in Safari</li><li>Tap Share, then “Add to Home Screen”</li><li>Open MANI from its new icon and log in</li><li>Turn on reminders here</li></ol></section>
  <p class="sub set-n">iPhones only allow notifications from apps on the home screen.</p>}
  @else {<section class="card set"><div class="srow"><span>On this device</span><div class="seg"><button type="button" [class.on]="push() !== 'on'" [disabled]="pushBusy()" (click)="remind(false)">Off</button><button type="button" [class.on]="push() === 'on'" [disabled]="pushBusy()" (click)="remind(true)">On</button></div></div></section>
  <p class="sub set-n">{{ pushBusy() ? 'One moment, this can take up to half a minute…' : push() === 'blocked' ? 'Notifications are blocked. Allow them for MANI in your device settings first.' : 'A notification in the morning, the day before a repeating payment is due and on the day.' }}</p>}}
  @if (mcpUrl()) {<h2 class="set-t">Use MANI from Claude</h2>
  <section class="card set">
    <div class="srow"><code>{{ mcpUrl() }}</code><button type="button" class="btn sm" (click)="copyUrl()">Copy</button></div>
    @for (a of apps(); track a.id) {<div class="srow"><span>{{ a.name }}<br><span class="sub sm">Since {{ day(a.since) }}</span></span><button type="button" class="btn sm" (click)="disconnect(a)">Disconnect</button></div>}
  </section>
  <p class="sub set-n">In Claude, add a custom connector with this address, then log in and allow it. Claude can look things up, add transactions and correct them. It cannot delete.</p>}
  <h2 class="set-t">Your data</h2>
  <section class="card set">
    <button type="button" class="mi" (click)="store.exportCsv()"><i [class]="ic('down')"></i>Export transactions (CSV)</button>
    <button type="button" class="mi" (click)="pickFile('csv', file)"><i [class]="ic('up')"></i>Import transactions (CSV)</button>
    <button type="button" class="mi" (click)="store.exportJson()"><i [class]="ic('down')"></i>Download my data</button>
    <button type="button" class="mi" (click)="pickFile('json', file)"><i [class]="ic('up')"></i>Restore from a download</button>
    <a class="mi" href="privacy.html" target="_blank" rel="noopener"><i [class]="ic('shield')"></i>Privacy policy<i [class]="ic('next')"></i></a>
    <input type="file" hidden #file (change)="read(file)">
  </section>
  <p class="sub set-n">“Download my data” saves everything in one file, which you can also restore from. CSV columns: date, type, wallet, category, amount, note, labels.</p>
  <h2 class="set-t">Account</h2>
  <section class="card set"><button type="button" class="mi danger" (click)="store.open('deleteAccount')"><i [class]="ic('trash')"></i>Delete my account</button></section> }`
})
export class Settings {
  store = inject(Store); currencies = CURRENCIES; ic = ic; day = longDate;
  private mode = '';
  mcpUrl = signal(''); apps = signal<{ id: string; name: string; since: string }[]>([]);
  push = signal<PushState>('unsupported'); pushBusy = signal(false);
  constructor() { this.loadApps(); this.loadPush(); }
  private loadPush() { pushState().then(s => this.push.set(s), () => {}); }
  async remind(on: boolean) {
    if (on === (this.push() === 'on') || this.push() === 'blocked') return;
    this.pushBusy.set(true);
    try {
      if (!on) { await this.store.remindersOff(); this.store.toast('Reminders are off'); }
      else if (await this.store.remindersOn()) this.store.toast('Reminders are on');
      else this.store.toast('Notifications were not allowed');
    } catch { this.store.toast('Could not turn on reminders. Try again.'); }
    this.pushBusy.set(false); this.loadPush();
  }
  private loadApps() { this.store.connectedApps().then(r => { this.mcpUrl.set(r.url); this.apps.set(r.apps); }, () => {}); } // offline: the section just stays hidden
  copyUrl() { navigator.clipboard.writeText(this.mcpUrl()).then(() => this.store.toast('Copied'), () => this.store.toast('Select the address and copy it')); }
  async disconnect(a: { id: string; name: string }) {
    if (!await this.store.ask(`Disconnect ${a.name}? It can no longer see or change anything here.`, 'Disconnect')) return;
    try { await this.store.disconnectApp(a.id); this.store.toast('Disconnected'); } catch { this.store.toast('Could not disconnect. Try again.'); }
    this.loadApps();
  }
  used = () => [...new Set(this.store.S.wallets.map((w: any) => w.currency))].filter(c => c !== this.store.main()) as string[];
  val = (e: Event) => (e.target as HTMLInputElement).value;
  setName(e: Event) { this.store.S.settings.name = this.val(e).trim(); this.store.commit(); }
  setCur(e: Event) { this.store.S.settings.currency = this.val(e); this.store.commit(); }
  setTheme(t: string) { if (t !== (this.store.S.settings.theme || 'light')) this.store.toggleTheme(); }
  setRate(c: string, e: Event) { this.store.S.settings.rates[c] = +this.val(e) || 0; this.store.commit(); this.store.toast('Rate saved'); }
  pickFile(mode: string, f: HTMLInputElement) { this.mode = mode; f.accept = '.' + mode; f.value = ''; f.click(); }
  read(f: HTMLInputElement) {
    const file = f.files?.[0]; if (!file) return;
    const rd = new FileReader(); rd.onload = () => { const t = String(rd.result); if (this.mode === 'csv') this.store.importCsv(t); else this.store.importJson(t); }; rd.readAsText(file);
  }
}
