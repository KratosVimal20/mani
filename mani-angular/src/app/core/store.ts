/* App state + all the money logic. One mutable state object `S` saved to localStorage; components re-render when `rev` ticks. */
import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { COLORS, CURRENCIES, KEY, PERIODS, PNAME, WK, addDays, csvCell, dayLabel, download, esc, iso, longDate, nextDate, parseCsv, parseD, periodRange, prevRange, shortDate, today, uid } from './util';
import { iconName } from './icons';
import { Slice } from './charts';
import { currentSubscription, subscribe, unsubscribe } from './push';
import { PlanRule, PlanState, planState } from './plan';

/* eslint-disable @typescript-eslint/no-explicit-any */
/** Where the Spring Boot API lives. Override in the browser with localStorage 'mani.api' (e.g. your Render URL). */
const DEFAULT_API = ['localhost', '127.0.0.1'].includes(location.hostname) ? 'http://localhost:8080/api' : 'https://mani-api-9a1s.onrender.com/api';
const API_URL = (localStorage.getItem('mani.api') || DEFAULT_API).replace(/\/$/, '');
const TOKEN_KEY = 'mani.token', USER_KEY = 'mani.user', DIRTY_KEY = 'mani.unsaved', REV_KEY = 'mani.rev';
const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone; // so Claude's "today" is the person's today
const UI = { wallet: 'all', period: 'month', ptype: '', fWallet: 'all', fCat: '', fType: '', q: '', rType: 'expense', pInc: 'week', pExp: 'month', wSel: '', focusQ: false, showFilters: false };
function readUser() { try { return localStorage.getItem(TOKEN_KEY) ? JSON.parse(localStorage.getItem(USER_KEY) || 'null') : null; } catch { return null; } }
export interface Dialog { kind: string; data?: any }

@Injectable({ providedIn: 'root' })
export class Store {
  private router = inject(Router);

  /** Bumped on every change so signal-aware templates re-render. */
  rev = signal(0);
  toastMsg = signal('');
  toastOn = signal(false);
  dialog = signal<Dialog | null>(null);

  S: any;
  ui = { ...UI };
  private toastTimer: any;

  constructor() {
    // The browser copy is only kept (and trusted) while someone is logged in.
    if (this.token) { try { this.S = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { this.S = null; } }
    if (!this.S || !this.S.wallets) this.S = this.defaults();
    if (!this.S.goals) this.S.goals = [];
    this.migrateIcons();
    if (this.token) localStorage.setItem(KEY, JSON.stringify(this.S)); // persists migrated icons right away
    this.applyTheme(); this.syncSetup();
    this.connect();
    // Coming back to the app picks up changes made on another device.
    document.addEventListener('visibilitychange', () => { if (!document.hidden && this.ready && !this.dirty && !this.dialog() && !this.setupOn()) this.connect(); });
  }

  /* ---------- login ---------- */
  user = signal<{ id: string; email: string; name: string } | null>(readUser());
  private get token(): string { return localStorage.getItem(TOKEN_KEY) || ''; }

  /** Logs in or creates an account, then loads that account's data. Throws an Error with a message fit to show. */
  async authenticate(mode: 'login' | 'register', email: string, password: string, name = '') {
    let r: Response;
    try {
      r = await fetch(API_URL + '/auth/' + mode, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, name }) });
    } catch { throw new Error('Cannot reach the server. Check that the API is running.'); }
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(body.error || 'Something went wrong (' + r.status + ')');
    await this.startSession(body.token, body.user, name);
  }

  /** Leaves the app for Google's sign-in page. The random state comes back with the token and proves we asked for it. */
  signInWithGoogle() {
    const state = crypto.randomUUID();
    sessionStorage.setItem('mani.google', state);
    location.assign(API_URL + '/auth/google?state=' + state);
  }
  /** Completes Google sign-in with the token the server sent back in the address. */
  async finishGoogle(token: string, state: string) {
    const expected = sessionStorage.getItem('mani.google');
    sessionStorage.removeItem('mani.google');
    if (!token || !expected || state !== expected) throw new Error('Google sign-in did not finish. Please try again.');
    let r: Response;
    try { r = await fetch(API_URL + '/auth/me', { headers: { Authorization: 'Bearer ' + token } }); }
    catch { throw new Error('Cannot reach the server. Check that the API is running.'); }
    if (!r.ok) throw new Error('Google sign-in did not finish. Please try again.');
    await this.startSession(token, await r.json());
  }

  private async startSession(token: string, user: { id: string; email: string; name: string }, name = '') {
    this.resetSession();
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem(USER_KEY, JSON.stringify(user));
    this.S = this.defaults();
    this.pendingName = (name || user.name || '').trim();
    if (this.pendingName) this.S.settings.name = this.pendingName;
    await this.connect(); // loads this account's data, or saves the fresh defaults for a brand-new account
    if (this.token) this.user.set(user); // shown only now, so the app opens with the real data in it
  }

  /** Asks the server to email a password reset link. It answers the same way whether or not the email has an account. */
  async forgotPassword(email: string) { await this.authCall('forgot', { email }); }
  /** Sets a new password using the token from the emailed link. */
  async resetPassword(token: string, password: string) { await this.authCall('reset', { token, password }); }
  private async authCall(path: string, payload: object) {
    let r: Response;
    try { r = await fetch(API_URL + '/auth/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) }); }
    catch { throw new Error('Cannot reach the server. Check that the API is running.'); }
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(body.error || 'Something went wrong (' + r.status + ')');
  }

  /** Closes the account on the server (its data is erased there after 30 days), then clears this browser. Throws an Error fit to show. */
  async deleteAccount(email: string) {
    clearTimeout(this.pushTimer);
    try { await this.req('/auth/delete', { method: 'POST', body: JSON.stringify({ email }) }); }
    catch (e) {
      if (this.dirty) this.queuePush(); // still here, so changes that were waiting must still be saved
      let why = 'Cannot reach the server. Nothing was deleted.';
      try { why = JSON.parse((e as Error).message).error; } catch { /* not an answer from the server */ }
      throw new Error(why);
    }
    this.logout();
    this.toast('Your account was deleted');
  }

  /* ---------- bill reminders on this device ---------- */
  async remindersOn(): Promise<boolean> {
    const s = await subscribe(this.req('/push').then(r => r.key));
    if (!s) return false;
    try { await this.req('/push', { method: 'POST', body: JSON.stringify({ ...s.toJSON(), hello: true }) }); }
    catch (e) { await unsubscribe(); throw e; }
    return true;
  }
  async remindersOff() {
    const endpoint = await unsubscribe();
    if (endpoint) await this.req('/push/off', { method: 'POST', body: JSON.stringify({ endpoint }) }).catch(() => {}); // the push service tells the server too
  }
  /** Devices sometimes get a new address, so tell the server the current one on every start. */
  private async renewReminders() {
    try { const s = await currentSubscription(); if (s) await this.req('/push', { method: 'POST', body: JSON.stringify(s) }); } catch { /* next start */ }
  }

  /* ---------- AI apps that may use this account ---------- */
  connectInfo(request: string): Promise<{ name: string; host: string; known?: boolean }> { return this.req('/oauth/request', { method: 'POST', body: JSON.stringify({ request }) }); }
  connectAnswer(request: string, answer: 'yes' | 'no'): Promise<{ redirect: string }> { return this.req('/oauth/decide', { method: 'POST', body: JSON.stringify({ request, answer }) }); }
  /** The address to connect to and the apps connected now. Without an address (offline) Settings hides the section. */
  aiApps = signal<{ url: string; apps: { id: string; name: string; since: string }[] }>({ url: '', apps: [] });
  loadAiApps() {
    const who = this.token;
    if (who && !document.hidden) this.req('/oauth/apps').then(r => { if (who === this.token) this.aiApps.set(r); }, () => {});
  }
  disconnectApp(id: string) { return this.req('/oauth/apps/' + id, { method: 'DELETE' }); }

  /** The Log out button: saves anything still waiting first, and asks before dropping changes that cannot be saved. */
  async signOut() {
    this.close();
    clearTimeout(this.pushTimer); clearTimeout(this.retryTimer);
    if (this.dirty) {
      try { await this.push(); }
      catch {
        if (!this.token) return; // the session had already ended
        if (!await this.ask('Your latest changes could not be saved because the server is not reachable. Log out and lose them?', 'Log out')) { this.ready = false; this.connect(); return; }
      }
    }
    this.logout();
  }

  logout(expired = false) {
    unsubscribe().catch(() => {}); // the next person on this device must not get this one's bills
    this.resetSession();
    localStorage.removeItem(TOKEN_KEY); localStorage.removeItem(USER_KEY); localStorage.removeItem(KEY);
    this.user.set(null);
    this.S = this.defaults(); this.applyTheme(); this.syncSetup();
    this.dialog.set(null); Object.assign(this.ui, UI);
    this.router.navigateByUrl('/overview');
    this.render();
    if (expired) this.toast('Your session ended. Please log in again.');
  }

  private resetSession() {
    clearTimeout(this.pushTimer); clearTimeout(this.retryTimer);
    this.ready = false; this.dirty = false; this.offline = false; this.ranSchedules = false; localStorage.removeItem(REV_KEY);
    this.aiApps.set({ url: '', apps: [] });
  }

  /* ---------- saving to the server ----------
     Happens by itself: the browser copy (localStorage) makes the app open instantly and work offline,
     the server copy is loaded on start, and every change is sent back shortly after it is made. */
  private ready = false;   // true once the first load from the server succeeded
  private offline = false; // so the "no connection" message shows once, not on every retry
  private edits = 0;
  /** Changes the server does not have yet. Remembered across restarts, so closing the app right after an edit loses nothing. */
  private get dirty() { return localStorage.getItem(DIRTY_KEY) === '1'; }
  private set dirty(v: boolean) { if (v) localStorage.setItem(DIRTY_KEY, '1'); else localStorage.removeItem(DIRTY_KEY); }
  private ranSchedules = false;
  private pendingName = '';       // the name typed at sign-up, applied if the account has none yet
  private pushTimer: any;
  private retryTimer: any;

  private async req(path: string, init: RequestInit = {}): Promise<any> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + this.token };
    const r = await fetch(API_URL + path, { ...init, headers });
    if (r.status === 401) { this.logout(true); throw new Error('not logged in'); }
    if (!r.ok) throw new Error(await r.text());
    return r.json();
  }
  private async push() {
    const n = this.edits;
    const r = await this.req('/state', { method: 'PUT', body: JSON.stringify({ ...this.S, rev: +(localStorage.getItem(REV_KEY) || 0) }) });
    if (n === this.edits) this.dirty = false; // otherwise something changed meanwhile and still has to go
    if (r.rev !== undefined) localStorage.setItem(REV_KEY, r.rev);
    if (r.kept?.length) { // added by an AI app since this page loaded; the server kept them, now show them too
      for (const t of r.kept) { const i = this.S.txs.findIndex((x: any) => x.id === t.id); if (i < 0) this.S.txs.push(t); else this.S.txs[i] = t; }
      localStorage.setItem(KEY, JSON.stringify(this.S)); this.render();
    }
    if (r.answers?.length) { // how to catch up on a plan, answered in a chat or on another device meanwhile
      for (const a of r.answers) { const g = this.gById(a.id); if (g?.plan) g.plan.catchUps = a.catchUps; }
      localStorage.setItem(KEY, JSON.stringify(this.S)); this.render();
    }
  }
  private lost() {
    this.ready = false;
    if (!this.offline) { this.offline = true; this.toast('No connection. Changes are kept on this device.'); }
    clearTimeout(this.retryTimer); this.retryTimer = setTimeout(() => this.connect(), 15000);
  }

  async connect() {
    if (!this.token) return;
    clearTimeout(this.retryTimer);
    try {
      const { rev, ...remote } = await this.req('/state');
      if (!this.dirty && !remote.wallets?.length) this.S.settings.setup = true; // brand-new account: show the first-run setup
      if (this.dirty || !remote.wallets?.length) await this.push(); // first run, or offline edits: this browser's data wins
      else {
        const d = this.defaults();
        this.S = { ...d, ...remote, settings: { ...d.settings, ...remote.settings } };
        this.migrateIcons(); this.applyTheme();
        if (rev !== undefined) localStorage.setItem(REV_KEY, rev);
        if (TZ && this.S.settings.tz !== TZ) { this.S.settings.tz = TZ; this.dirty = true; }
        if (this.pendingName && !this.S.settings.name) { this.S.settings.name = this.pendingName; this.dirty = true; }
        localStorage.setItem(KEY, JSON.stringify(this.S));
      }
      this.pendingName = ''; this.syncSetup();
      this.ready = true; this.offline = false;
      if (this.dirty) this.queuePush();
    } catch {
      if (!this.token) return; // logged out meanwhile
      this.lost();
    }
    if (!this.ranSchedules) { this.ranSchedules = true; this.renewReminders(); this.runRecurring(); this.runGoalAuto(); }
    this.render();
  }
  private queuePush() {
    this.edits++; this.dirty = true;
    if (!this.ready) return; // connect() sends it
    clearTimeout(this.pushTimer);
    this.pushTimer = setTimeout(async () => {
      try { await this.push(); } catch { if (this.token) this.lost(); }
    }, 700);
  }

  /* ---------- state ---------- */
  defaults(): any {
    const cat = (name: string, type: string, icon: string, color: string) => ({ id: uid(), name, type, icon, color });
    return {
      settings: { currency: 'USD', theme: 'light', rates: {}, tz: TZ },
      wallets: [{ id: uid(), name: 'Cash', currency: 'USD', start: 0, color: COLORS[0], icon: 'money' }],
      categories: [
        cat('Groceries', 'expense', 'shopping-cart', COLORS[0]), cat('Eating out', 'expense', 'hamburger', COLORS[5]), cat('Transport', 'expense', 'car', COLORS[1]),
        cat('Housing', 'expense', 'house', COLORS[9]), cat('Bills & utilities', 'expense', 'lightbulb', COLORS[6]), cat('Entertainment', 'expense', 'film-slate', COLORS[2]),
        cat('Health', 'expense', 'first-aid-kit', COLORS[4]), cat('Shopping', 'expense', 't-shirt', COLORS[3]), cat('Travel', 'expense', 'airplane-tilt', COLORS[7]), cat('Other', 'expense', 'receipt', COLORS[8]),
        cat('Salary', 'income', 'briefcase', COLORS[0]), cat('Gifts', 'income', 'gift', COLORS[3]), cat('Investments', 'income', 'chart-line-up', COLORS[1]), cat('Other income', 'income', 'money', COLORS[8])
      ],
      txs: [], budgets: [], recurring: [], goals: []
    };
  }
  migrateIcons() { [...this.S.categories, ...this.S.wallets, ...(this.S.goals || [])].forEach((x: any) => { x.icon = iconName(x.icon); }); }
  save() { if (!this.token) return; this.syncPlans(); localStorage.setItem(KEY, JSON.stringify(this.S)); this.queuePush(); }
  /** Save and re-render. */
  commit() { this.save(); this.render(); }
  render() { this.rev.update(n => n + 1); }
  applyTheme() {
    const dark = this.S.settings.theme === 'dark';
    document.body.classList.toggle('dark', dark);
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#0e1317' : '#dfe9ef'); // the phone's status bar
  }
  /** True while a brand-new account still has to pick its theme, currency and first wallet. */
  setupOn = signal(false);
  syncSetup() { this.setupOn.set(this.S.settings.setup === true); }
  /** Saves the first-run choices: name, theme, currency and the first wallet. */
  finishSetup(o: { name: string; theme: string; currency: string; wallet: string; icon: string; start: number }) {
    const S = this.S;
    S.settings.name = o.name.trim(); S.settings.theme = o.theme; S.settings.currency = o.currency;
    delete S.settings.setup;
    Object.assign(S.wallets[0], { name: o.wallet.trim() || 'Cash', currency: o.currency, start: o.start || 0, icon: o.icon });
    this.applyTheme(); this.syncSetup(); this.commit();
  }
  toast(msg: string) {
    this.toastMsg.set(msg); this.toastOn.set(true);
    clearTimeout(this.toastTimer); this.toastTimer = setTimeout(() => this.toastOn.set(false), 2200);
  }
  open(kind: string, data?: any) { this.dialog.set({ kind, data }); }
  close() { if (this.question()) this.answer(false); else this.dialog.set(null); }
  /** An in-app "are you sure?" box. Resolves to true when the person confirms. */
  question = signal<{ text: string; yes: string } | null>(null);
  private reply?: (ok: boolean) => void;
  ask(text: string, yes = 'Delete') { this.reply?.(false); this.question.set({ text, yes }); return new Promise<boolean>(r => { this.reply = r; }); }
  answer(ok: boolean) { const r = this.reply; this.reply = undefined; this.question.set(null); r?.(ok); }
  /** What to call the person: their chosen name, else the account's name, else the start of the email. */
  displayName = () => (this.S.settings.name || this.user()?.name || this.user()?.email?.split('@')[0] || '').trim() as string;
  initial = () => (this.displayName()[0] || 'M').toUpperCase();
  toggleTheme() { const s = this.S.settings; s.theme = s.theme === 'dark' ? 'light' : 'dark'; this.applyTheme(); this.commit(); }
  go(v: string) { this.router.navigateByUrl('/' + v); window.scrollTo(0, 0); }

  /* ---------- lookups & money ---------- */
  wById = (id: string) => this.S.wallets.find((w: any) => w.id === id);
  cById = (id: string) => this.S.categories.find((c: any) => c.id === id);
  gById = (id: string) => this.S.goals.find((g: any) => g.id === id);
  main = () => this.S.settings.currency as string;
  /** Number formatter for a currency; Malaysian ringgit always shows as "RM" whatever the browser locale. */
  private nf(cur?: string) {
    const currency = cur || this.main();
    return new Intl.NumberFormat(undefined, { style: 'currency', currency, ...(currency === 'MYR' ? { currencyDisplay: 'narrowSymbol' as const } : {}) });
  }
  fmt = (n: number, cur?: string): string => {
    try { return this.nf(cur).format(n); }
    catch { return (cur || '') + ' ' + n.toFixed(2); }
  };
  /** Money as HTML with lighter decimals (use with [innerHTML]). */
  fmtH = (n: number, cur?: string): string => {
    try {
      let html = '', dec = false;
      for (const p of this.nf(cur).formatToParts(n)) {
        if (p.type === 'decimal') dec = true;
        html += dec && (p.type === 'decimal' || p.type === 'fraction') ? `<span class="dec">${esc(p.value)}</span>` : esc(p.value);
      }
      return html;
    } catch { return esc(this.fmt(n, cur)); }
  };
  hideOn = () => !!this.S.settings.hide;
  fmtBal = (n: number, cur?: string) => this.hideOn() ? '••••••' : this.fmtH(n, cur);
  toggleHide() { this.S.settings.hide = !this.S.settings.hide; this.commit(); }
  /** How many units of the main currency one unit of `cur` is worth (user-set, offline). */
  rate = (cur: string) => cur === this.main() ? 1 : (+this.S.settings.rates[cur] || 1);
  toMain = (amt: number, cur: string) => amt * this.rate(cur);
  convert = (amt: number, from: string, to: string) => from === to ? amt : amt * this.rate(from) / this.rate(to);

  walletBalance(w: any): number {
    let b = +w.start || 0;
    for (const t of this.S.txs) {
      if (t.type === 'income' && t.walletId === w.id) b += t.amount;
      else if (t.type === 'expense' && t.walletId === w.id) b -= t.amount;
      else if (t.type === 'transfer') {
        if (t.walletId === w.id) b -= t.amount;
        if (t.toWalletId === w.id) b += t.toAmount;
      }
    }
    return b;
  }
  totalBalance() { return this.S.wallets.reduce((a: number, x: any) => a + this.toMain(this.walletBalance(x), x.currency), 0); }

  txMain(t: any) { const w = this.wById(t.walletId); return this.toMain(t.amount, w ? w.currency : this.main()); }
  sums(list: any[]) {
    let inc = 0, exp = 0; const byCat: Record<string, number> = {};
    for (const t of list) {
      if (t.type === 'income') inc += this.txMain(t);
      else if (t.type === 'expense') { const v = this.txMain(t); exp += v; byCat[t.catId] = (byCat[t.catId] || 0) + v; }
    }
    return { inc, exp, byCat };
  }
  filtered({ wallet = 'all', period = 'all', cat = '', type = '', q = '' }: any = {}) {
    const [a, b] = periodRange(period); q = q.toLowerCase();
    return this.S.txs.filter((t: any) => {
      if (t.date < a || t.date > b) return false;
      if (wallet !== 'all' && t.walletId !== wallet && t.toWalletId !== wallet) return false;
      if (cat && t.catId !== cat) return false;
      if (type && t.type !== type) return false;
      if (q) { const hay = ((t.note || '') + ' ' + (this.cById(t.catId)?.name || '') + ' ' + (t.labels || []).join(' ')).toLowerCase(); if (!hay.includes(q)) return false; }
      return true;
    }).sort((x: any, y: any) => y.date.localeCompare(x.date) || y.id.localeCompare(x.id));
  }
  listIn = (a: string, b: string, wallet: string) => this.S.txs.filter((t: any) => t.date >= a && t.date <= b && (wallet === 'all' || t.walletId === wallet || t.toWalletId === wallet));
  lastTxs(wallet: string, n: number) {
    return this.S.txs.filter((t: any) => wallet === 'all' || t.walletId === wallet || t.toWalletId === wallet)
      .sort((x: any, y: any) => y.date.localeCompare(x.date) || y.id.localeCompare(x.id)).slice(0, n);
  }
  /** Transactions grouped by day for the list views. */
  txGroups(list: any[]) {
    const out: { label: string; items: any[] }[] = []; let day = '';
    for (const t of list) { if (t.date !== day) { day = t.date; out.push({ label: dayLabel(day), items: [] }); } out[out.length - 1].items.push(t); }
    return out;
  }
  activeFilters = () => [this.ui.fWallet !== 'all', this.ui.ptype, this.ui.fType, this.ui.fCat].filter(Boolean).length;

  walletCardData(w: any, period: string) {
    const cur = w ? w.currency : this.main();
    const bal = w ? this.walletBalance(w) : this.totalBalance();
    const [a, b] = periodRange(period), s = this.sums(this.listIn(a, b, w ? w.id : 'all'));
    return { cur, bal, inc: this.convert(s.inc, this.main(), cur), exp: this.convert(s.exp, this.main(), cur) };
  }

  /* ---------- budgets ---------- */
  budgetSpent(b: any): number {
    const [s, e] = periodRange(b.period === 'week' ? 'week' : b.period === 'year' ? 'year' : 'month');
    return this.S.txs.filter((t: any) => t.type === 'expense' && t.date >= s && t.date <= e && (!b.catIds.length || b.catIds.includes(t.catId)) && (!b.walletIds?.length || b.walletIds.includes(t.walletId))).reduce((a: number, t: any) => a + this.txMain(t), 0);
  }
  overBudgets = () => this.S.budgets.filter((b: any) => this.budgetSpent(b) > b.amount);

  /* ---------- recurring + schedules (pause / skip / undo / snooze) ---------- */
  advance = (s: any) => { s.next = nextDate(s.base || s.next, s.freq); delete s.base; };
  skipToToday(d: string, freq: string) { let guard = 0; while (d < today() && guard++ < 2000) d = nextDate(d, freq); return d; }
  togglePause(s: any) {
    if (s.paused) { s.paused = false; if (s.next < today()) delete s.base; delete s.undo; s.next = this.skipToToday(s.next, s.freq); this.toast('Resumed · next ' + shortDate(s.next)); }
    else { s.paused = true; this.toast('Paused'); }
    this.commit();
  }
  canUndo = (s: any) => !s.paused && s.undo && s.undo >= today();
  skipNext(s: any) { s.undo = s.next; s.undoBase = s.base; this.advance(s); this.toast('Skipped · next ' + shortDate(s.next)); this.commit(); }
  undoSkip(s: any) {
    if (!this.canUndo(s)) return;
    s.next = s.undo; s.base = s.undoBase; if (s.base === undefined) delete s.base; delete s.undo; delete s.undoBase;
    this.toast('Skip undone · next ' + shortDate(s.next)); this.commit();
  }
  snoozeOpts = (s: any): [number, string][] => s.paused ? [] : ([[1, '1 day'], [3, '3 days'], [7, '1 week']] as [number, string][]).filter(([n]) => addDays(s.next, n) < nextDate(s.base || s.next, s.freq));
  snoozeFor(s: any, n: number) {
    s.undo = s.next; s.undoBase = s.base; s.base = s.base || s.next; s.next = addDays(s.next, n);
    this.toast('Snoozed · next ' + shortDate(s.next)); this.commit();
  }

  runRecurring() {
    let n = 0;
    for (const r of this.S.recurring) {
      if (r.paused) continue;
      let guard = 0;
      while (r.next <= today() && guard++ < 500) {
        delete r.undo; delete r.undoBase;
        if (this.wById(r.walletId)) { this.S.txs.push({ id: uid(), type: r.type, walletId: r.walletId, catId: r.catId, amount: r.amount, date: r.next, note: r.note, labels: r.labels || [] }); n++; }
        this.advance(r);
      }
    }
    if (n) { this.save(); setTimeout(() => this.toast(`${n} recurring transaction(s) added`), 300); }
  }
  /** Adds any automatic goal contributions that fell due; never goes past the target. */
  runGoalAuto() {
    let n = 0;
    for (const g of this.S.goals) {
      const a = g.auto; if (!a || a.paused) continue;
      let guard = 0;
      while (g.auto && a.next <= today() && guard++ < 500) {
        delete a.undo; delete a.undoBase;
        const left = g.target - this.goalSaved(g);
        if (left <= 0.005) { g.auto = null; break; }
        const amount = Math.round(Math.min(a.amount, left) * 100) / 100, w = g.walletId && this.wById(g.walletId);
        const c: any = { id: uid(), date: a.next, amount, note: 'Auto-save', auto: true };
        if (w && a.mv) {
          const t = { id: uid(), type: 'expense', walletId: w.id, catId: this.savCat('expense'), amount: Math.round(this.convert(amount, this.main(), w.currency) * 100) / 100, date: c.date, note: g.name + ' – Auto-save', labels: ['saving'] };
          this.S.txs.push(t); c.txId = t.id;
        }
        (g.contribs ||= []).push(c); n++;
        this.advance(a);
        if (g.target - this.goalSaved(g) <= 0.005) g.auto = null;
      }
    }
    if (n) { this.save(); setTimeout(() => this.toast(`${n} goal contribution${n > 1 ? 's' : ''} added`), 2600); }
  }
  savCat(type: string): string {
    const name = type === 'expense' ? 'Savings' : 'Savings withdrawal';
    let c = this.S.categories.find((x: any) => x.name === name && x.type === type);
    if (!c) { c = { id: uid(), name, type, icon: 'piggy-bank', color: COLORS[1] }; this.S.categories.push(c); }
    return c.id;
  }

  /** Schedules due in the next few days (paused ones are left out). */
  readonly SOON_DAYS = 3;
  upcomingSchedules() {
    const t = today(), end = addDays(t, this.SOON_DAYS), out: any[] = [];
    for (const r of this.S.recurring) if (!r.paused && r.next > t && r.next <= end) { const c = this.cById(r.catId), w = this.wById(r.walletId); out.push({ name: r.note || c?.name || 'Recurring', date: r.next, amt: (r.type === 'income' ? '+' : '−') + this.fmt(r.amount, w?.currency), cls: r.type === 'income' ? 'inc' : 'exp', icon: c ? c.icon : 'repeat' }); }
    for (const g of this.S.goals) { const a = g.auto; if (a && !a.paused && a.next > t && a.next <= end) out.push({ name: g.name + ' · saving', date: a.next, amt: '+' + this.fmt(a.amount), cls: '', icon: g.icon }); }
    return out.sort((x, y) => x.date.localeCompare(y.date));
  }
  dueWord = (d: string) => { const n = Math.round((parseD(d).getTime() - parseD(today()).getTime()) / 864e5); return n === 1 ? 'Tomorrow' : 'In ' + n + ' days'; };

  /* ---------- goals ---------- */
  goalSaved = (g: any) => (g.contribs || []).reduce((a: number, c: any) => a + c.amount, 0);
  autoInfo(g: any): string | null {
    const a = g.auto; if (!a) return null;
    const unit = ({ daily: 'day', weekly: 'week', monthly: 'month', yearly: 'year' } as any)[a.freq] || a.freq;
    if (a.paused) return `${this.fmt(a.amount)}/${unit} · paused`;
    let txt = `${this.fmt(a.amount)}/${unit} · next ${shortDate(a.next)}${a.base ? ' (snoozed)' : ''}`;
    const saved = this.goalSaved(g);
    if (g.deadline && saved < g.target) {
      let n = 0, d = a.next, guard = 0;
      while (d <= g.deadline && guard++ < 2000) { n++; d = nextDate(d, a.freq); }
      const proj = saved + n * a.amount;
      txt += proj >= g.target ? ' · on track' : ` · ${this.fmt(g.target - proj)} short by the deadline`;
    }
    return txt;
  }
  goalInfo(g: any) {
    const saved = this.goalSaved(g), left = Math.max(0, g.target - saved), pct = g.target ? saved / g.target * 100 : 0;
    let note: string;
    if (left <= 0) note = 'Goal reached 🎉';
    else if (g.deadline) {
      const days = Math.ceil((parseD(g.deadline).getTime() - parseD(today()).getTime()) / 864e5), when = parseD(g.deadline).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
      if (days < 0) note = `Deadline passed ${-days} day${days === -1 ? '' : 's'} ago · ${this.fmt(left)} to go`;
      else note = `${this.fmt(left / Math.max(1, Math.ceil(days / 30.44)))}/month to finish by ${when} (${days} day${days === 1 ? '' : 's'} left)`;
    } else note = `${this.fmt(left)} to go`;
    if (left > 0) note = this.planView(g)?.short || note;
    return { saved, left, pct, note, auto: this.autoInfo(g) };
  }
  goalsToShow() { const open = this.S.goals.filter((g: any) => this.goalInfo(g).pct < 100); return (open.length ? open : this.S.goals).slice(0, 3); }

  /* ---------- goal plans ---------- */
  /** All automatic saving for a goal: what was added so far and what is still due before the deadline. */
  private autoTotal(g: any) {
    let sum = (g.contribs || []).reduce((a: number, c: any) => a + (c.auto ? c.amount : 0), 0), guard = 0;
    const a = g.auto;
    if (a && !a.paused) for (let d = a.next, base = a.base || a.next; d <= g.deadline && guard++ < 2000; d = base = nextDate(base, a.freq)) sum += a.amount;
    return Math.round(sum * 100) / 100;
  }
  /** When a goal, its deadline or its automatic saving changes, finished days keep what they were planned with. */
  private syncPlans() {
    const t = today();
    for (const g of this.S.goals) {
      const p = g.plan; if (!p || !g.deadline) continue;
      const now = { target: g.target, deadline: g.deadline, auto: this.autoTotal(g) }, old = p.goal;
      if (old && (old.target !== now.target || old.deadline !== now.deadline || old.auto !== now.auto)) {
        const last = p.rules[p.rules.length - 1];
        if (last.from < t) p.rules.push({ ...last, from: t });
        for (const r of p.rules) if (r.from < t) r.was ||= old;
      }
      p.goal = now;
    }
  }
  /** A copy of the goal that follows this rule from today on. */
  withPlan(g: any, rule: PlanRule, holidays: string[] = g.plan?.holidays || []) {
    const t = today(), p = g.plan || { start: t, prior: (g.contribs || []).map((c: any) => c.id), rules: [], pauses: [] };
    return { ...g, plan: { ...p, holidays, rules: [...p.rules.filter((r: any) => r.from < t), { ...rule, from: t }] } };
  }
  /** The other goal whose plan is still running: the same income must not count twice. */
  otherPlan = (g: any) => this.S.goals.find((x: any) => x.id !== g.id && x.plan && this.goalSaved(x) < x.target - 0.005);
  planPaused = (g: any) => (g.plan?.pauses || []).some((x: any) => !x.to);
  togglePlan(g: any) {
    const all = g.plan.pauses, open = all.find((x: any) => !x.to), t = today();
    if (!open) all.push({ from: t });
    else if (open.from >= t) all.splice(all.indexOf(open), 1);
    else open.to = addDays(t, -1);
    this.toast(open ? 'The plan is running again' : 'Plan paused'); this.commit();
  }
  planOf(g: any): PlanState | null {
    if (!g.plan || !g.deadline) return null;
    const goals = new Set(this.S.goals.flatMap((x: any) => (x.contribs || []).map((c: any) => c.txId))); // money moved into or out of a goal is not spending
    const bills = this.S.recurring.filter((r: any) => r.type === 'expense');
    const txs = this.S.txs.filter((t: any) => t.date >= g.plan.start && !goals.has(t.id)).map((t: any) => ({
      date: t.date, type: t.type, amount: this.txMain(t), catId: t.catId || '', cat: this.cById(t.catId)?.name || '', labels: t.labels || [], note: t.note || '',
      fixed: bills.some((r: any) => r.catId === t.catId && r.walletId === t.walletId && (r.note ? r.note === t.note : r.amount === t.amount))
    }));
    return planState({ target: g.target, deadline: g.deadline, plan: g.plan, contribs: g.contribs || [], auto: this.autoTotal(g), txs, today: today() });
  }
  /** What the plan says right now, in words. */
  planView(g: any) {
    const s = this.planOf(g); if (!s) return null;
    const f = (n: number) => this.fmt(n), some = (n: number) => n > 0.005, week = s.rule.rhythm === 'weekly', now = week ? 'this week' : 'today', word = s.rule.word.trim();
    const over = s.limit ? Math.max(0, s.spent - s.limit) : 0, need = s.target + over, ready = Math.max(0, Math.min(s.waiting, g.target - this.goalSaved(g)));
    const running = s.status === 'running', daily = running && s.rule.rhythm !== 'deadline', left = Math.max(0, g.target - this.goalSaved(g) - Math.max(0, s.waiting));
    const spend = daily && s.limit ? { max: s.spendMax, spent: s.spent } : null;
    // With a spending limit, what there is to earn follows what was really spent: money not spent yet needs no earning. full = if the whole limit is spent.
    const toGo = s.limit ? s.enough : s.todo, asked = s.limit ? Math.max(0, need - Math.max(0, s.limit - s.spent)) : need;
    const earn = daily && (word || !s.limit) && some(need) ? { need: asked, full: need, toGo, got: Math.max(0, asked - toGo), word, time: s.time } : null;
    const say: string[] = []; let short: string;
    if (s.status === 'paused') { short = 'Plan paused'; say.push('Paused. These days ask for nothing, and what you spend does not count against the plan.'); }
    else if (s.status === 'late') { short = `Deadline passed · ${f(left)} missing`; say.push(`The deadline has passed and ${f(left)} is still missing. Choose a new deadline to go on.`); }
    else if (s.status === 'enough' && s.rule.earn && some(left)) { short = 'All planned earnings made'; say.push(`You made everything you planned. ${f(left)} is still missing for this goal.`); }
    else if (s.status === 'enough') {
      short = some(ready) ? `${f(ready)} ready to put in` : 'Automatic saving covers the rest';
      say.push(some(left) ? 'Your automatic saving covers the rest of this goal.' : `You have made enough for this goal. Put the ${f(ready)} in to finish it.`);
    } else if (!daily) { short = `${f(s.todo)} to go by ${shortDate(g.deadline)}`; say.push(`${f(s.todo)} to go by ${longDate(g.deadline)}. No daily targets.`); }
    else {
      const done = !some(s.todo);
      short = earn && !done ? some(toGo) ? `${f(toGo)} to go ${now}` : `On track ${now}` : spend && !earn && some(s.target) ? `Spend at most ${f(spend.max)} ${now}` : `Done for ${now}`;
      if (s.impossible) say.push(`Spending less is not enough by itself: ${now} needs ${f(s.todo)} and your limit is ${f(s.limit)}. Add extra income, move the deadline or lower the goal.`);
      else if (done) say.push(some(s.target) || some(over) ? `Done for ${now}.` + (some(s.leadNext) ? ` You are ${f(s.leadNext)} ahead.` : '') : `You are ${f(s.leadNext)} ahead, so ${week ? 'this week is a rest week' : 'today is a rest day'}.`);
      else {
        if (some(over)) say.push(`You went ${f(over)} over your limit, so ${now} needs that much more.`);
        else if (some(s.lead)) say.push(`You are ${f(s.lead)} ahead, so ${now} is lighter.`);
        else if (some(s.more)) say.push(`${f(s.more)} was added ${now} to catch up.`);
        if (earn && s.limit && s.enough < s.todo - 0.005) say.push(`This follows what you spend. If you use your whole limit, it becomes ${f(s.todo)}.`);
        else if (spend && !earn) say.push(`That keeps ${f(s.target)} for ${g.name}.`);
      }
      if (s.history[0]?.empty) say.push(`No spending was entered ${week ? 'last week' : 'yesterday'}. Add it if something is missing.`);
    }
    return { s, spend, earn, note: say.join(' '), short, ready: Math.floor(ready * 100 + 1e-6) / 100, warn: s.impossible || s.status === 'late' };
  }
  /** A copy of the goal with this answer: finish what was missed by this day, or spread it over all the days left if empty. */
  withAnswer(g: any, by: string) {
    const on = today();
    return { ...g, plan: { ...g.plan, catchUps: [...(g.plan.catchUps || []).filter((x: any) => x.on !== on), { on, by, at: Date.now() }] } };
  }
  /** What was missed and the ways to catch up, each with what it means for today (or this week). Null if there is nothing to choose. */
  catchUp(g: any) {
    const s = this.planOf(g), t = today(); if (!s || s.status !== 'running' || s.missed <= 0.005) return null;
    const week = s.rule.rhythm === 'weekly', next = addDays(t, week ? 13 - (parseD(t).getDay() + 6) % 7 : 1), now = week ? 'this week' : 'today';
    if ((week ? addDays(next, -7) : t) >= s.last) return null; // the last day: nothing left to spread over
    const less = s.limit > 0 && !s.rule.word.trim(), day = (d: string) => d <= t ? 'today' : d === addDays(t, 1) ? 'tomorrow' : shortDate(d);
    const what = (by: string) => { const n = this.planOf(this.withAnswer(g, by))!.more; return n <= 0.005 ? `Nothing more ${now}` : less ? `Spend ${this.fmt(n)} less ${now}` : `${this.fmt(n)} more ${now}`; };
    const ways = [{ by: '', name: 'Spread until ' + shortDate(s.last), what: what('') }];
    if (next < s.last) ways.push({ by: next, name: week ? 'By next week' : 'By tomorrow', what: what(next) });
    return { ask: s.ask, missed: s.missed, by: s.by, ways, what, min: addDays(t, 1), max: s.last, now: s.by ? (s.by <= t ? 'today' : 'by ' + day(s.by)) : 'spread until ' + shortDate(s.last) };
  }
  chooseCatchUp(g: any, by: string, onGoal: boolean) {
    g.plan = this.withAnswer(g, by).plan; this.commit();
    this.toast(onGoal ? 'Saved' : 'Saved. You can change it on the goal’s page.');
  }
  /** Goals for the Today card on Home. */
  plansToday = () => this.S.goals.filter((g: any) => g.plan && g.deadline && g.plan.rules[g.plan.rules.length - 1].rhythm !== 'deadline' && this.goalSaved(g) < g.target - 0.005);

  /* ---------- analytics ---------- */
  chg(cur: number, prev: number | null | undefined, goodUp: boolean, p: string) {
    if (prev == null || !PNAME[p]) return { text: 'All time' };
    if (prev === 0) return { text: `No data ${PNAME[p]}` };
    const pct = (cur - prev) / prev * 100, up = pct >= 0;
    return { badge: `${up ? '▲' : '▼'} ${Math.abs(pct).toFixed(1)}%`, good: up === goodUp, text: `from ${PNAME[p]}` };
  }
  prevSums(p: string, wallet: string) { const r = prevRange(p); return r ? this.sums(this.listIn(r[0], r[1], wallet)) : null; }
  buildSeries(period: string, wallet: string) {
    const n = new Date(), [a, b] = periodRange(period);
    const list = this.listIn(a, b, wallet).filter((t: any) => t.type !== 'transfer');
    const out: { label: string; a: number; b: number }[] = [];
    if (period === 'year' || period === 'all') {
      const start = period === 'year' ? new Date(n.getFullYear(), 0, 1) : new Date(n.getFullYear(), n.getMonth() - 11, 1);
      for (let i = 0; i < 12; i++) {
        const d = new Date(start.getFullYear(), start.getMonth() + i, 1), key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        const x = { label: d.toLocaleDateString(undefined, { month: 'short' }), a: 0, b: 0 };
        list.forEach((t: any) => { if (t.date.startsWith(key)) x[t.type === 'income' ? 'a' : 'b'] += this.txMain(t); });
        out.push(x);
      }
    } else {
      const byDay: Record<string, { a: number; b: number }> = {};
      list.forEach((t: any) => { (byDay[t.date] ||= { a: 0, b: 0 })[t.type === 'income' ? 'a' : 'b'] += this.txMain(t); });
      const end = parseD(b > today() ? today() : b);
      for (const d = parseD(a); d <= end; d.setDate(d.getDate() + 1)) { const v = byDay[iso(d)] || { a: 0, b: 0 }; out.push({ label: String(d.getDate()), a: v.a, b: v.b }); }
    }
    return out;
  }
  axisLabels = (p: string, s: { label: string }[]) => p === 'week' ? s.map((_, i) => WK[i]) : s.map(x => x.label);
  catData(byCat: Record<string, number>): Slice[] {
    return Object.entries(byCat).map(([id, v]) => { const c = this.cById(id); return { label: c ? c.name : 'Uncategorized', icon: c ? c.icon : 'tag', value: v, color: c ? c.color : '#94a3b8' }; }).sort((a, b) => b.value - a.value);
  }
  balanceSeries(wallet: string) {
    const ws = wallet === 'all' ? this.S.wallets : this.S.wallets.filter((x: any) => x.id === wallet);
    let bal = ws.reduce((s: number, x: any) => s + this.toMain(+x.start || 0, x.currency), 0);
    const byDay: Record<string, number> = {};
    for (const t of this.S.txs) {
      let d = 0; const f = this.wById(t.walletId), g = this.wById(t.toWalletId);
      if (t.type === 'income' && ws.includes(f)) d = this.txMain(t);
      else if (t.type === 'expense' && ws.includes(f)) d = -this.txMain(t);
      else if (t.type === 'transfer') { if (ws.includes(f)) d -= this.toMain(t.amount, f.currency); if (ws.includes(g)) d += this.toMain(t.toAmount, g.currency); }
      if (d) byDay[t.date] = (byDay[t.date] || 0) + d;
    }
    return Object.keys(byDay).sort().map(k => ({ v: bal += byDay[k] }));
  }

  /* ---------- data in / out ---------- */
  exportCsv() {
    const rows: any[][] = [['date', 'type', 'wallet', 'category', 'amount', 'note', 'labels', 'to_wallet', 'to_amount']];
    [...this.S.txs].sort((a: any, b: any) => a.date.localeCompare(b.date)).forEach((t: any) => rows.push([t.date, t.type, this.wById(t.walletId)?.name, this.cById(t.catId)?.name || '', t.amount, t.note, (t.labels || []).join(';'), this.wById(t.toWalletId)?.name || '', t.toAmount ?? '']));
    download('mani-transactions.csv', rows.map(r => r.map(csvCell).join(',')).join('\n'), 'text/csv');
  }
  exportJson() { download('mani-backup.json', JSON.stringify(this.S, null, 2), 'application/json'); }
  importCsv(text: string) {
    const rows = parseCsv(text.replace(/^﻿/, '')); if (rows.length < 2) return this.toast('Empty file');
    const h = rows[0].map(x => x.trim().toLowerCase()), ix = (n: string) => h.indexOf(n);
    if (ix('date') < 0 || ix('amount') < 0) return this.toast('CSV needs date and amount columns');
    const S = this.S; let n = 0, skipped = 0;
    for (const r of rows.slice(1)) {
      const g = (k: string) => ix(k) >= 0 ? (r[ix(k)] || '').trim() : '';
      let amount = parseFloat(g('amount').replace(/[^0-9.\-]/g, '')); const date = g('date').slice(0, 10);
      if (!amount || !/^\d{4}-\d{2}-\d{2}$/.test(date)) { skipped++; continue; }
      let type = g('type').toLowerCase(); if (!['income', 'expense', 'transfer'].includes(type)) type = amount < 0 ? 'expense' : 'income';
      amount = Math.abs(amount);
      let w = S.wallets.find((x: any) => x.name.toLowerCase() === g('wallet').toLowerCase());
      if (!w) { if (g('wallet')) { w = { id: uid(), name: g('wallet'), currency: this.main(), start: 0, color: COLORS[S.wallets.length % COLORS.length], icon: 'wallet' }; S.wallets.push(w); } else w = S.wallets[0]; }
      const t: any = { id: uid(), type, walletId: w.id, amount, date, note: g('note'), labels: g('labels').split(/[;|]/).map(s => s.trim()).filter(Boolean) };
      if (type === 'transfer') {
        const to = S.wallets.find((x: any) => x.name.toLowerCase() === g('to_wallet').toLowerCase()); if (!to || to.id === w.id) { skipped++; continue; }
        t.toWalletId = to.id; t.toAmount = +g('to_amount') || this.convert(amount, w.currency, to.currency);
      } else {
        const cn = g('category') || 'Other'; let c = S.categories.find((x: any) => x.name.toLowerCase() === cn.toLowerCase() && x.type === type);
        if (!c) { c = { id: uid(), name: cn, type, icon: 'receipt', color: COLORS[S.categories.length % COLORS.length] }; S.categories.push(c); }
        t.catId = c.id;
      }
      S.txs.push(t); n++;
    }
    this.commit(); this.toast(`Imported ${n}${skipped ? `, skipped ${skipped}` : ''}`);
  }
  async importJson(text: string) {
    try {
      const d = JSON.parse(text); if (!d.wallets?.length || !d.txs || !d.categories) throw 0;
      if (!await this.ask('Replace everything in the app with this backup?', 'Replace')) return;
      const base = this.defaults();
      this.S = { ...base, ...d, settings: { ...base.settings, ...d.settings } }; Object.assign(this.ui, UI); this.migrateIcons(); this.applyTheme(); this.commit(); this.toast('Restored');
    } catch { this.toast('Invalid backup file'); }
  }
  reset() { this.S = this.defaults(); this.commit(); this.applyTheme(); this.toast('Reset'); }
  demo() {
    this.S = this.defaults(); const S = this.S; S.settings.currency = 'USD';
    const bank = { id: uid(), name: 'Checking', currency: 'USD', start: 2400, color: COLORS[1], icon: 'bank' };
    S.wallets.push(bank);
    const cat = (n: string) => S.categories.find((c: any) => c.name === n).id, cash = S.wallets[0].id;
    const rnd = (a: number, b: number) => Math.round((a + Math.random() * (b - a)) * 100) / 100;
    const now = new Date();
    for (let m = 0; m < 4; m++) {
      const d = (day: number) => iso(new Date(now.getFullYear(), now.getMonth() - m, day));
      const push = (type: string, w: string, c: string, amount: number, day: number, note: string) => { if (d(day) <= today()) S.txs.push({ id: uid(), type, walletId: w, catId: cat(c), amount, date: d(day), note, labels: [] }); };
      push('income', bank.id, 'Salary', 3200, 1, 'Monthly pay');
      push('expense', bank.id, 'Housing', 1100, 2, 'Rent');
      push('expense', bank.id, 'Bills & utilities', rnd(80, 140), 5, 'Electric & internet');
      for (let i = 0; i < 4; i++) push('expense', cash, 'Groceries', rnd(25, 90), 3 + i * 7, '');
      for (let i = 0; i < 3; i++) push('expense', cash, 'Eating out', rnd(12, 55), 6 + i * 8, '');
      push('expense', bank.id, 'Transport', rnd(30, 70), 10, 'Fuel');
      push('expense', bank.id, 'Entertainment', rnd(10, 45), 14, 'Streaming');
      push('expense', bank.id, 'Shopping', rnd(30, 150), 20, '');
    }
    S.txs.push({ id: uid(), type: 'transfer', walletId: bank.id, toWalletId: cash, amount: 200, toAmount: 200, date: iso(new Date(now.getFullYear(), now.getMonth(), 1)), note: 'Cash withdrawal', labels: [] });
    S.budgets.push({ id: uid(), name: 'Food', amount: 400, period: 'month', catIds: [cat('Groceries'), cat('Eating out')], walletIds: [] }, { id: uid(), name: 'Fun', amount: 60, period: 'month', catIds: [cat('Entertainment')], walletIds: [] });
    const dAgo = (n: number) => iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - n));
    S.goals.push(
      { id: uid(), name: 'Holiday fund', target: 2500, deadline: iso(new Date(now.getFullYear(), now.getMonth() + 5, 1)), icon: 'umbrella-simple', color: COLORS[7], walletId: '', contribs: [{ id: uid(), date: dAgo(40), amount: 600, note: 'Kick-off' }, { id: uid(), date: dAgo(10), amount: 350, note: '' }] },
      { id: uid(), name: 'Emergency fund', target: 5000, deadline: '', icon: 'shield-check', color: COLORS[0], walletId: '', contribs: [{ id: uid(), date: dAgo(60), amount: 1800, note: '' }] },
      { id: uid(), name: 'New laptop', target: 1200, deadline: '', icon: 'laptop', color: COLORS[2], walletId: '', contribs: [{ id: uid(), date: dAgo(20), amount: 1200, note: 'Done' }] });
    this.commit(); this.toast('Demo data loaded');
  }

  readonly CURRENCIES = CURRENCIES;
  readonly PERIODS = PERIODS;
}
