/* eslint-disable @typescript-eslint/no-explicit-any */
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Store } from './core/store';
import { COLORS, CURRENCIES, longDate, nextDate, parseD, shortDate, today, uid } from './core/util';
import { GOAL_ICONS, ICONS, WALLET_ICONS, ic, ico } from './core/icons';
import { AiAppsSheet } from './ai-apps';
import { InstallSheet } from './install';
import { ColorPicker, FormShell, IconPicker, QuestionBox, SheetShell } from './shared';
import { PlanCard, PlanForm } from './plans';

/* ---------------- delete account ---------------- */
@Component({
  selector: 'app-delete-account',
  imports: [FormsModule, FormShell],
  template: `<app-form-shell title="Delete your account?" [saveLabel]="busy() ? 'Deleting…' : 'Delete account'" [danger]="true" (save)="save()">
    <p>You will be logged out everywhere, and connected apps stop working. You have 30 days to change your mind: write to us and you get your account back. After that, everything is erased for good.</p>
    <button type="button" class="btn" (click)="store.exportJson()">Download my data first</button>
    <label>Type {{ store.user()?.email }} to confirm</label>
    <input [(ngModel)]="email" name="email" type="email" autocomplete="off" autocapitalize="off" required>
    @if (error()) {<div class="auth-error" role="alert">{{ error() }}</div>}
  </app-form-shell>`
})
export class DeleteAccount {
  store = inject(Store);
  email = ''; busy = signal(false); error = signal('');
  async save() {
    if (this.busy()) return;
    if (this.email.trim().toLowerCase() !== this.store.user()?.email.toLowerCase()) return this.error.set('That is not the email of this account.');
    this.busy.set(true); this.error.set('');
    try { await this.store.deleteAccount(this.email.trim()); } catch (e) { this.error.set((e as Error).message); this.busy.set(false); }
  }
}

/* ---------------- transaction ---------------- */
@Component({
  selector: 'app-tx-form',
  imports: [FormsModule, FormShell],
  template: `<app-form-shell [title]="isNew ? 'New transaction' : 'Edit transaction'" [deletable]="!isNew" (save)="save()" (remove)="remove()">
    <div class="seg" style="width:100%;display:flex">@for (x of types; track x) {<button type="button" style="flex:1" [class.on]="m.type === x" (click)="setType(x)">{{ cap(x) }}</button>}</div>
    <div class="amtrow"><span>{{ store.wById(m.walletId)?.currency }}</span><input class="amtin" [(ngModel)]="m.amount" name="amount" type="number" inputmode="decimal" step="0.01" min="0.01" placeholder="0.00" aria-label="Amount" required></div>
    <div class="row"><div><label>{{ m.type === 'transfer' ? 'From wallet' : 'Wallet' }}</label>
    <select [(ngModel)]="m.walletId" name="walletId">@for (w of S.wallets; track w.id) {<option [value]="w.id">{{ w.name }} ({{ w.currency }})</option>}</select></div>
    @if (m.type === 'transfer') {<div><label>To wallet</label><select [(ngModel)]="m.toWalletId" name="toWalletId">@for (w of S.wallets; track w.id) {<option [value]="w.id">{{ w.name }} ({{ w.currency }})</option>}</select></div>}
    @if (m.type !== 'transfer') {<div><label>Category</label><select [(ngModel)]="m.catId" name="catId"><option value="">Select…</option>@for (c of cats(); track c.id) {<option [value]="c.id">{{ c.name }}</option>}</select></div>}</div>
    <div class="row"><div><label>Date</label><input [(ngModel)]="m.date" name="date" type="date" required></div>
    @if (m.type === 'transfer') {<div><label>Received amount</label><input [(ngModel)]="m.toAmount" name="toAmount" type="number" step="0.01" min="0" placeholder="auto"></div>}
    @if (isNew && m.type !== 'transfer') {<div><label>Repeat</label><select [(ngModel)]="m.repeat" name="repeat"><option value="">Does not repeat</option><option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="yearly">Yearly</option></select></div>}</div>
    <label>Note</label><input [(ngModel)]="m.note" name="note" placeholder="Optional">
    <label>Labels (comma separated)</label><input [(ngModel)]="m.labels" name="labels" placeholder="e.g. vacation, work">
  </app-form-shell>`
})
export class TxForm {
  store = inject(Store);
  get S() { return this.store.S; } // always the current data, even if it was reloaded while this form is open
  types = ['expense', 'income', 'transfer'];
  src: any = this.store.dialog()?.data?.tx || null;
  isNew = !this.src;
  m: any;
  constructor() {
    const pre = this.store.dialog()?.data?.pre || {}, ui = this.store.ui, S = this.S;
    const t = this.src || { type: 'expense', walletId: ui.wallet !== 'all' ? ui.wallet : S.wallets[0].id, amount: null, date: today(), note: '', labels: [], catId: '', ...pre };
    this.m = { ...t, labels: (t.labels || []).join(', '), repeat: '', toWalletId: t.toWalletId || (S.wallets.find((w: any) => w.id !== t.walletId) || S.wallets[0]).id, toAmount: t.toAmount ?? null };
  }
  cap = (s: string) => s[0].toUpperCase() + s.slice(1);
  cats = () => this.S.categories.filter((c: any) => c.type === this.m.type);
  setType(x: string) { this.m.type = x; this.m.catId = ''; }
  save() {
    const S = this.S, st = this.store, m = this.m, amount = +m.amount;
    if (!(amount > 0)) return;
    const rec: any = { id: this.src?.id || uid(), type: m.type, walletId: m.walletId, amount, date: m.date, note: (m.note || '').trim(), labels: String(m.labels || '').split(',').map((s: string) => s.trim()).filter(Boolean) };
    if (m.type === 'transfer') {
      rec.toWalletId = m.toWalletId;
      if (rec.toWalletId === rec.walletId) return st.toast('Choose two different wallets');
      const given = +m.toAmount;
      rec.toAmount = given > 0 ? given : st.convert(amount, st.wById(rec.walletId).currency, st.wById(rec.toWalletId).currency);
    } else {
      rec.catId = m.catId;
      if (!rec.catId) return st.toast('Pick a category');
    }
    if (this.isNew) {
      const repeat = m.type !== 'transfer' && m.repeat, later = repeat && rec.date > today(); // a repeat that starts later is added on its date, not now
      if (!later) S.txs.push(rec);
      if (repeat) S.recurring.push({ id: uid(), type: m.type, walletId: rec.walletId, catId: rec.catId, amount, note: rec.note, labels: rec.labels, freq: repeat, next: later ? rec.date : nextDate(rec.date, repeat) });
    } else S.txs[S.txs.findIndex((x: any) => x.id === this.src.id)] = rec;
    st.runRecurring(); // a repeat that starts in the past may already have more due
    st.commit(); st.close(); st.toast('Saved');
  }
  remove() { this.S.txs = this.S.txs.filter((x: any) => x.id !== this.src.id); this.store.commit(); this.store.toast('Deleted'); }
}

/* ---------------- wallet ---------------- */
@Component({
  selector: 'app-wallet-form',
  imports: [FormsModule, FormShell, ColorPicker, IconPicker],
  template: `<app-form-shell [title]="isNew ? 'New wallet' : 'Edit wallet'" [deletable]="!isNew" [deleteText]="deleteText" (save)="save()" (remove)="remove()">
    <label>Name</label><input [(ngModel)]="m.name" name="name" required>
    <div class="row"><div><label>Currency</label><select [(ngModel)]="m.currency" name="currency">@for (c of currencies; track c) {<option [value]="c">{{ c }}</option>}</select></div>
      <div><label>Starting balance</label><input [(ngModel)]="m.start" name="start" type="number" step="0.01"></div></div>
    <label>Color</label><app-color-picker [colors]="colors" [(value)]="m.color" />
    <label>Icon</label><app-icon-picker [items]="icons" [(value)]="m.icon" />
  </app-form-shell>`
})
export class WalletForm {
  store = inject(Store); colors = COLORS; currencies = CURRENCIES; icons = WALLET_ICONS;
  src: any = this.store.dialog()?.data || null;
  isNew = !this.src;
  private used = this.src ? this.store.lastTxs(this.src.id, Infinity).length : 0;
  deleteText = `Delete this wallet${this.used ? ` and its ${this.used} transaction${this.used > 1 ? 's' : ''}` : ''}? This cannot be undone.`;
  m: any = { ...(this.src || { name: '', currency: this.store.main(), start: 0, color: COLORS[this.store.S.wallets.length % COLORS.length], icon: 'wallet' }) };
  save() {
    const S = this.store.S, rec = { id: this.src?.id || uid(), name: this.m.name.trim(), currency: this.m.currency, start: +this.m.start || 0, color: this.m.color, icon: this.m.icon };
    if (this.isNew) S.wallets.push(rec); else S.wallets[S.wallets.findIndex((x: any) => x.id === this.src.id)] = rec;
    this.store.commit(); this.store.close();
  }
  remove() {
    const S = this.store.S, w = this.src;
    if (S.wallets.length === 1) return this.store.toast('Keep at least one wallet');
    S.wallets = S.wallets.filter((x: any) => x.id !== w.id); S.txs = S.txs.filter((t: any) => t.walletId !== w.id && t.toWalletId !== w.id);
    S.recurring = S.recurring.filter((r: any) => r.walletId !== w.id); S.goals.forEach((g: any) => { if (g.walletId === w.id) g.walletId = ''; });
    S.budgets.forEach((b: any) => { b.walletIds = (b.walletIds || []).filter((i: string) => i !== w.id); });
    if (this.store.ui.wallet === w.id) this.store.ui.wallet = 'all';
    if (this.store.ui.fWallet === w.id) this.store.ui.fWallet = 'all';
    this.store.commit();
  }
}

/* ---------------- category ---------------- */
@Component({
  selector: 'app-cat-form',
  imports: [FormsModule, FormShell, ColorPicker, IconPicker],
  template: `<app-form-shell [title]="isNew ? 'New ' + m.type + ' category' : 'Edit category'" [deletable]="!isNew" [deleteText]="deleteText" (save)="save()" (remove)="remove()">
    <label>Name</label><input [(ngModel)]="m.name" name="name" required>
    <label>Color</label><app-color-picker [colors]="colors" [(value)]="m.color" />
    <label>Icon</label><app-icon-picker [items]="icons" [(value)]="m.icon" />
  </app-form-shell>`
})
export class CatForm {
  store = inject(Store); colors = COLORS; icons = ICONS;
  d: any = this.store.dialog()?.data || {};
  src: any = this.d.cat || null;
  isNew = !this.src;
  private used = this.src ? this.store.S.txs.filter((t: any) => t.catId === this.src.id).length : 0;
  deleteText = this.used ? `${this.used} transaction${this.used > 1 ? 's use' : ' uses'} this category and will become uncategorized. Delete it?` : 'Delete this category?';
  m: any = { ...(this.src || { name: '', type: this.d.type || 'expense', icon: ICONS[0], color: COLORS[1] }) };
  save() {
    const S = this.store.S, rec = { ...this.m, id: this.src?.id || uid(), name: this.m.name.trim() };
    if (this.isNew) S.categories.push(rec); else S.categories[S.categories.findIndex((x: any) => x.id === this.src.id)] = rec;
    this.store.commit(); this.store.close();
  }
  remove() {
    const S = this.store.S, c = this.src;
    if (this.store.ui.fCat === c.id) this.store.ui.fCat = '';
    S.categories = S.categories.filter((x: any) => x.id !== c.id); S.budgets.forEach((b: any) => b.catIds = b.catIds.filter((i: string) => i !== c.id));
    this.store.commit();
  }
}

/* ---------------- budget ---------------- */
@Component({
  selector: 'app-budget-form',
  imports: [FormsModule, FormShell],
  template: `<app-form-shell [title]="isNew ? 'New budget' : 'Edit budget'" [deletable]="!isNew" (save)="save()" (remove)="remove()">
    <label>Name</label><input [(ngModel)]="m.name" name="name" required placeholder="e.g. Food">
    <div class="row"><div><label>Limit ({{ store.main() }})</label><input [(ngModel)]="m.amount" name="amount" type="number" min="1" step="0.01" required></div>
      <div><label>Period</label><select [(ngModel)]="m.period" name="period"><option value="week">Weekly</option><option value="month">Monthly</option><option value="year">Yearly</option></select></div></div>
    <label>Categories (none = all expenses)</label>
    <div>@for (c of expCats; track c.id) {<label style="display:flex;gap:8px;align-items:center;margin:4px 0;color:var(--text)"><input type="checkbox" style="width:auto" [checked]="m.catIds.includes(c.id)" (change)="toggle(m.catIds, c.id)"><span [style.color]="c.color" style="display:grid"><i [class]="ico(c.icon)"></i></span> {{ c.name }}</label>}</div>
    <label>Wallets (none = all)</label>
    <div>@for (w of store.S.wallets; track w.id) {<label style="display:flex;gap:8px;align-items:center;margin:4px 0;color:var(--text)"><input type="checkbox" style="width:auto" [checked]="m.walletIds.includes(w.id)" (change)="toggle(m.walletIds, w.id)">{{ w.name }}</label>}</div>
  </app-form-shell>`
})
export class BudgetForm {
  store = inject(Store); ico = ico;
  src: any = this.store.dialog()?.data || null;
  isNew = !this.src;
  expCats = this.store.S.categories.filter((c: any) => c.type === 'expense');
  m: any = this.src ? { ...this.src, catIds: [...this.src.catIds], walletIds: [...(this.src.walletIds || [])] } : { name: '', amount: null, period: 'month', catIds: [], walletIds: [] };
  toggle(arr: string[], id: string) { const i = arr.indexOf(id); if (i < 0) arr.push(id); else arr.splice(i, 1); }
  save() {
    const S = this.store.S, rec = { id: this.src?.id || uid(), name: this.m.name.trim(), amount: +this.m.amount, period: this.m.period, catIds: this.m.catIds, walletIds: this.m.walletIds };
    if (this.isNew) S.budgets.push(rec); else S.budgets[S.budgets.findIndex((x: any) => x.id === this.src.id)] = rec;
    this.store.commit(); this.store.close();
  }
  remove() { this.store.S.budgets = this.store.S.budgets.filter((x: any) => x.id !== this.src.id); this.store.commit(); }
}

/* ---------------- saving goal ---------------- */
@Component({
  selector: 'app-goal-form',
  imports: [FormsModule, FormShell, ColorPicker, IconPicker],
  template: `<app-form-shell [title]="isNew ? 'New saving goal' : 'Edit goal'" [deletable]="!isNew" (save)="save()" (remove)="remove()">
    <label>Name</label><input [(ngModel)]="m.name" name="name" required placeholder="e.g. Holiday fund">
    <div class="row"><div><label>Target ({{ store.main() }})</label><input [(ngModel)]="m.target" name="target" type="number" min="1" step="0.01" required></div>
      <div><label>Deadline (optional)</label><input [(ngModel)]="m.deadline" name="deadline" type="date"></div></div>
    <label>Linked wallet (optional)</label><select [(ngModel)]="m.walletId" name="walletId"><option value="">None – track separately</option>@for (w of store.S.wallets; track w.id) {<option [value]="w.id">{{ w.name }}</option>}</select>
    <label>Color</label><app-color-picker [colors]="colors" [(value)]="m.color" />
    <label>Icon</label><app-icon-picker [items]="icons" [(value)]="m.icon" />
  </app-form-shell>`
})
export class GoalForm {
  store = inject(Store); colors = COLORS; icons = GOAL_ICONS;
  src: any = this.store.dialog()?.data || null;
  isNew = !this.src;
  m: any = { ...(this.src || { name: '', target: null, deadline: '', icon: GOAL_ICONS[0], color: COLORS[1], walletId: '', contribs: [] }) };
  save() {
    if (this.src?.plan && !this.m.deadline) return this.store.toast('The plan needs a deadline. Delete the plan first.');
    const S = this.store.S, g = this.src, rec = { ...(g || {}), id: g?.id || uid(), name: this.m.name.trim(), target: +this.m.target, deadline: this.m.deadline || '', walletId: this.m.walletId, color: this.m.color, icon: this.m.icon, contribs: g?.contribs || [] };
    if (this.isNew) S.goals.push(rec); else S.goals[S.goals.findIndex((x: any) => x.id === g.id)] = rec;
    this.store.commit();
    if (this.isNew) this.store.close(); else this.store.open('goalDetail', rec.id);
  }
  remove() { this.store.S.goals = this.store.S.goals.filter((x: any) => x.id !== this.src.id); this.store.commit(); }
}

/* ---------------- add / withdraw money ---------------- */
@Component({
  selector: 'app-contrib-form',
  imports: [FormsModule, FormShell],
  template: `<app-form-shell [title]="(sign > 0 ? 'Add to ' : 'Withdraw from ') + g.name" [saveLabel]="sign > 0 ? 'Add' : 'Withdraw'" (save)="save()">
    <label>Amount ({{ store.main() }})</label><input [(ngModel)]="m.amount" name="amount" type="number" step="0.01" min="0.01" [max]="sign < 0 ? saved : null" required>
    <label>Date</label><input [(ngModel)]="m.date" name="date" type="date" required>
    <label>Note</label><input [(ngModel)]="m.note" name="note" placeholder="Optional">
    @if (sign > 0) {<label>Repeat</label><select [(ngModel)]="m.repeat" name="repeat"><option value="">Does not repeat</option><option value="weekly">Every week</option><option value="monthly">Every month</option><option value="yearly">Every year</option></select>
      @if (g.auto) {<div class="sub" style="font-size:12px;margin-top:4px">Choosing a repeat replaces the current {{ g.auto.freq }} schedule.</div>}}
    @if (w) {<label style="display:flex;gap:8px;align-items:center;color:var(--text)"><input type="checkbox" style="width:auto" [(ngModel)]="m.mv" name="mv"> {{ sign > 0 ? 'Take from' : 'Return to' }} {{ w.name }}</label>
      <div class="sub" style="font-size:12px">Recorded in that wallet as a {{ sign > 0 ? '“Savings” expense' : '“Savings withdrawal” income' }}.{{ sign > 0 ? ' Repeating deposits follow the same setting.' : '' }}</div>}
    @if (waiting > 0 && !m.repeat) {<label style="display:flex;gap:8px;align-items:center;color:var(--text)"><input type="checkbox" style="width:auto" [(ngModel)]="m.counted" name="counted"> My plan already counted this money</label>
      <div class="sub" style="font-size:12px">{{ store.fmt(waiting) }} earned or not spent so far. Untick it for extra money, such as a gift.</div>}
  </app-form-shell>`
})
export class ContribForm {
  store = inject(Store);
  d: any = this.store.dialog()?.data;
  g: any = this.store.gById(this.d.goalId);
  sign: number = this.d.sign;
  w: any = this.g.walletId && this.store.wById(this.g.walletId);
  saved = this.store.goalSaved(this.g);
  /** What the goal's plan has counted but is not in the goal yet. */
  waiting: number = this.sign > 0 ? Math.max(0, Math.floor((this.store.planOf(this.g)?.waiting || 0) * 100 + 1e-6) / 100) : 0;
  m: any = { amount: this.d.amount ?? null, date: today(), note: '', repeat: '', mv: true, counted: true };
  save() {
    const st = this.store, g = this.g, sign = this.sign, amount = +this.m.amount;
    if (!(amount > 0)) return;
    if (sign < 0 && amount > this.saved + 1e-9) return st.toast('Only ' + st.fmt(this.saved) + ' saved so far');
    const c: any = { id: uid(), date: this.m.date, amount: sign * amount, note: (this.m.note || '').trim() };
    if (sign > 0 && this.m.repeat) c.auto = true; // the first of a series: a plan takes the whole series off first
    else if (this.waiting > 0 && this.m.counted) c.counted = Math.min(amount, this.waiting);
    const w = this.w, mv = !!(w && this.m.mv);
    if (mv) {
      const type = sign > 0 ? 'expense' : 'income';
      const t = { id: uid(), type, walletId: w.id, catId: st.savCat(type), amount: Math.round(st.convert(amount, st.main(), w.currency) * 100) / 100, date: c.date, note: g.name + (c.note ? ' – ' + c.note : ''), labels: ['saving'] };
      st.S.txs.push(t); c.txId = t.id;
    }
    (g.contribs ||= []).push(c);
    const rep = sign > 0 ? this.m.repeat : '';
    if (rep) { g.auto = { amount, freq: rep, next: nextDate(c.date, rep), mv }; st.runGoalAuto(); }
    st.commit(); st.toast(rep ? `Money added · repeating ${rep}` : sign > 0 ? 'Money added' : 'Withdrawn');
    st.open('goalDetail', g.id);
  }
}

/* ---------------- goal detail sheet ---------------- */
@Component({
  selector: 'app-goal-detail',
  imports: [SheetShell, PlanCard],
  template: `@if (store.rev() >= 0 && g(); as g) { @let i = store.goalInfo(g);
    <app-sheet-shell><span sheet-title><span [style.color]="g.color"><i [class]="ico(g.icon)"></i></span> {{ g.name }}</span>
      <div class="bigval">{{ store.fmt(i.saved) }}</div><div class="sub">of {{ store.fmt(g.target) }} · {{ i.pct.toFixed(0) }}%</div>
      <div class="strip"><i [style.width.%]="min(100, i.pct)" [style.background]="i.pct >= 100 ? 'var(--income)' : g.color"></i></div>
      <div class="sub" style="font-size:13px">{{ i.note }}</div>
      @if (g.auto) {<div class="list-row" style="margin-top:10px;border:1px solid var(--line);border-radius:16px;padding:10px 12px">
        <span style="font-size:20px;display:grid"><i [class]="ic('repeat')"></i></span>
        <div class="grow"><b style="font-weight:500">{{ g.auto.paused ? 'Auto-saving paused' : 'Auto-saving' }}</b><div class="sub" style="font-size:12px">{{ i.auto }}</div></div>
        <span class="acts">
          @if (!g.auto.paused) { @if (store.canUndo(g.auto)) {<button class="btn sm" (click)="store.undoSkip(g.auto)">Undo skip</button>} @else {<button class="btn sm" (click)="store.skipNext(g.auto)">Skip next</button>} }
          @if (store.snoozeOpts(g.auto).length) {<button class="btn sm" (click)="snooze(g)">Snooze</button>}
          <button class="btn sm" (click)="store.togglePause(g.auto)">{{ g.auto.paused ? 'Resume' : 'Pause' }}</button>
          <button class="btn sm danger" (click)="stop(g)">Stop</button>
        </span></div>}
      <div class="row" style="margin:14px 0"><button class="btn primary" (click)="store.open('contrib', { goalId: g.id, sign: 1 })">Add money</button><button class="btn" (click)="store.open('contrib', { goalId: g.id, sign: -1 })">Withdraw</button><button class="btn" (click)="store.open('goalForm', g)">Edit</button></div>
      @if (i.left > 0.005) { @if (g.plan && g.deadline) {<h2 style="font-size:14px">Plan</h2><div class="plan-box"><app-plan-card [goal]="g" [full]="true" /></div>}
        @else if (store.otherPlan(g); as o) {<div class="plan-box sub sm">MANI follows one plan at a time for now, and {{ o.name }} has one.</div>}
        @else {<div class="plan-box row"><div><b>Want a plan?</b><div class="sub sm">Know what to do each day to get there.</div></div><button type="button" class="btn sm" style="flex:none" (click)="store.open('planForm', g.id)">Make a plan</button></div>} }
      <h2 style="font-size:14px">History</h2>
      @for (c of hist(g); track c.id) {<div class="list-row"><div class="grow"><b [class]="c.amount >= 0 ? 'inc' : 'exp'">{{ c.amount >= 0 ? '+' : '−' }}{{ store.fmt(abs(c.amount)) }}</b>
        <div class="sub" style="font-size:12px">{{ day(c.date) }}{{ c.note ? ' · ' + c.note : '' }}{{ c.auto ? ' · auto' : '' }}{{ c.txId ? ' · wallet' : '' }}</div></div><button class="btn sm danger" (click)="rm(g, c)">Remove</button></div>}
      @empty {<div class="sub">Nothing yet. Add your first contribution.</div>}
    </app-sheet-shell> }`
})
export class GoalDetail {
  store = inject(Store); ico = ico; ic = ic; min = Math.min; abs = Math.abs; day = longDate;
  id: string = this.store.dialog()?.data;
  g = computed(() => { this.store.rev(); return this.store.gById(this.id); });
  hist = (g: any) => [...(g.contribs || [])].sort((a: any, b: any) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  snooze(g: any) { this.store.open('snooze', { s: g.auto, title: g.name, back: ['goalDetail', g.id] }); }
  async stop(g: any) { if (await this.store.ask('Stop automatic saving for this goal? Past contributions stay.', 'Stop')) { g.auto = null; this.store.commit(); } }
  async rm(g: any, c: any) {
    if (!await this.store.ask(c.txId ? 'Remove this entry and its wallet transaction?' : 'Remove this entry?', 'Remove')) return;
    if (c.txId) this.store.S.txs = this.store.S.txs.filter((t: any) => t.id !== c.txId);
    g.contribs = g.contribs.filter((x: any) => x.id !== c.id); this.store.commit();
  }
}

/* ---------------- recurring item ---------------- */
@Component({
  selector: 'app-schedule',
  imports: [SheetShell],
  template: `@if (r(); as r) { @let c = store.cById(r.catId); @let w = store.wById(r.walletId);
    <app-sheet-shell><span sheet-title>{{ name(r) }}</span>
      <div [class]="'bigval ' + (r.type === 'income' ? 'inc' : 'exp')">{{ r.type === 'income' ? '+' : '−' }}{{ store.fmt(r.amount, w?.currency) }}</div>
      <dl class="facts"><div><dt>{{ r.paused ? 'Status' : 'Next' }}</dt><dd>{{ r.paused ? 'Paused' : day(r.next) }}</dd></div><div><dt>Repeats</dt><dd>{{ every[r.freq] || r.freq }}</dd></div>
        <div><dt>Wallet</dt><dd>{{ w?.name || '?' }}</dd></div><div><dt>Category</dt><dd>{{ c?.name || 'Uncategorized' }}</dd></div></dl>
      @if (!r.paused) { @if (store.canUndo(r)) {<button type="button" class="mi" (click)="store.undoSkip(r)"><i [class]="ico('arrow-counter-clockwise')"></i>Undo, back to {{ short(r.undo) }}</button>}
        @else {<button type="button" class="mi" (click)="store.skipNext(r)"><i [class]="ico('skip-forward')"></i>Skip {{ short(r.next) }}</button>} }
      @if (store.snoozeOpts(r).length) {<button type="button" class="mi" (click)="store.open('snooze', { s: r, title: name(r), back: ['schedule', r.id] })"><i [class]="ico('clock-clockwise')"></i>Snooze</button>}
      <button type="button" class="mi" (click)="store.togglePause(r)"><i [class]="ico(r.paused ? 'play' : 'pause')"></i>{{ r.paused ? 'Resume' : 'Pause' }}</button>
      <button type="button" class="mi out" (click)="stop(r)"><i [class]="ico('stop-circle')"></i>Stop repeating</button>
    </app-sheet-shell> }`
})
export class ScheduleSheet {
  store = inject(Store); ico = ico; day = longDate; short = shortDate;
  every: Record<string, string> = { daily: 'Every day', weekly: 'Every week', monthly: 'Every month', yearly: 'Every year' };
  private id: string = this.store.dialog()?.data;
  r = computed(() => { this.store.rev(); return this.store.S.recurring.find((x: any) => x.id === this.id); }, { equal: () => false }); // the same object changes in place
  name = (r: any) => r.note || this.store.cById(r.catId)?.name || 'Uncategorized';
  async stop(r: any) {
    if (!await this.store.ask('Stop repeating this? Transactions already added stay.', 'Stop')) return;
    this.store.S.recurring = this.store.S.recurring.filter((x: any) => x.id !== r.id); this.store.close(); this.store.commit();
  }
}

/* ---------------- snooze / alerts / menu ---------------- */
@Component({
  selector: 'app-snooze',
  imports: [SheetShell],
  template: `<app-sheet-shell><span sheet-title>Snooze · {{ d.title }}</span>
    <div class="sub" style="margin-bottom:10px">Move the next occurrence back. Later ones stay on their usual dates.</div>
    @for (o of opts; track o[0]) {<button class="btn block" style="margin-bottom:8px" (click)="pick(o[0])">{{ o[1] }} · {{ day(o[0]) }}</button>}
  </app-sheet-shell>`
})
export class SnoozeSheet {
  store = inject(Store);
  d: any = this.store.dialog()?.data;
  opts = this.store.snoozeOpts(this.d.s);
  day(n: number) { const x = parseD(this.d.s.next); x.setDate(x.getDate() + n); return shortDate(`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`); }
  pick(n: number) { this.store.snoozeFor(this.d.s, n); if (this.d.back) this.store.open(this.d.back[0], this.d.back[1]); else this.store.close(); }
}

@Component({
  selector: 'app-alerts',
  imports: [SheetShell],
  template: `<app-sheet-shell><span sheet-title>Alerts</span>
    @if (up.length) {<div class="sec"><h2>Coming up</h2></div>
      @for (x of up; track $index) {<div class="list-row"><div class="dot" style="color:var(--muted)"><i [class]="ico(x.icon)"></i></div><div class="grow"><b>{{ x.name }}</b><div class="sub" style="font-size:13px">{{ store.dueWord(x.date) }} · {{ day(x.date) }}</div></div><div [class]="'amt ' + x.cls" style="font-weight:700">{{ x.amt }}</div></div>}}
    @if (over.length) { @if (up.length) {<div class="sec"><h2>Budgets</h2></div>}
      @for (b of over; track b.id) {<div class="list-row"><div class="grow"><b>{{ b.name }}</b><div class="sub">Over budget by {{ store.fmt(store.budgetSpent(b) - b.amount) }}</div></div></div>}}
    @if (!up.length && !over.length) {<div class="empty">You’re within all your budgets and nothing is due soon. 🎉</div>}
  </app-sheet-shell>`
})
export class AlertsSheet {
  store = inject(Store); ico = ico; day = shortDate;
  up = this.store.upcomingSchedules(); over = this.store.overBudgets();
}

@Component({
  selector: 'app-menu',
  imports: [SheetShell],
  template: `<app-sheet-shell [pop]="true">
    <div class="who"><span class="avatar">{{ store.initial() }}</span><div><b>{{ store.displayName() }}</b><div class="sub">{{ store.user()?.email }}</div></div></div>
    <button type="button" class="mi nodesk" (click)="go('wallets')"><i [class]="ic('wallet')"></i>Wallets</button>
    <button type="button" class="mi nodesk" (click)="go('categories')"><i [class]="ic('tag')"></i>Categories</button>
    <button type="button" class="mi" (click)="go('settings')"><i [class]="ic('gear')"></i>Settings</button>
    <button type="button" class="mi" (click)="theme()"><i [class]="ic(store.S.settings.theme === 'dark' ? 'sun' : 'moon')"></i>{{ store.S.settings.theme === 'dark' ? 'Light' : 'Dark' }} mode</button>
    <button type="button" class="mi out" (click)="store.signOut()"><i [class]="ic('logout')"></i>Log out</button>
  </app-sheet-shell>`
})
export class MenuSheet {
  store = inject(Store); ic = ic;
  go(v: string) { this.store.close(); this.store.go(v); }
  theme() { this.store.toggleTheme(); this.store.close(); }
}

/* ---------------- host: shows whichever dialog is open ---------------- */
@Component({
  selector: 'app-dialog-host',
  imports: [QuestionBox, DeleteAccount, TxForm, WalletForm, CatForm, BudgetForm, GoalForm, ContribForm, GoalDetail, PlanForm, ScheduleSheet, SnoozeSheet, AlertsSheet, MenuSheet, InstallSheet, AiAppsSheet],
  template: `@if (store.dialog(); as d) { @switch (d.kind) {
    @case ('tx') {<app-tx-form />} @case ('wallet') {<app-wallet-form />} @case ('cat') {<app-cat-form />} @case ('budget') {<app-budget-form />}
    @case ('goalForm') {<app-goal-form />} @case ('contrib') {<app-contrib-form />} @case ('goalDetail') {<app-goal-detail />} @case ('planForm') {<app-plan-form />}
    @case ('schedule') {<app-schedule />} @case ('snooze') {<app-snooze />} @case ('alerts') {<app-alerts />} @case ('menu') {<app-menu />} @case ('deleteAccount') {<app-delete-account />} @case ('install') {<app-install />} @case ('ai') {<app-ai-apps />} } }<app-question />`
})
export class DialogHost { store = inject(Store); }
