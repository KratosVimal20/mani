/* eslint-disable @typescript-eslint/no-explicit-any */
/* Goal plans: the card with today's target, and the form to make or change a plan. */
import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Store } from './core/store';
import { PlanRule, Rhythm } from './core/plan';
import { WK, addDays, dayLabel, longDate, parseD, shortDate, today } from './core/util';
import { ico } from './core/icons';
import { FormShell } from './shared';

/** What to spend and earn today (or this week). Shown on Home and, with more buttons, on the goal itself. */
@Component({
  selector: 'app-plan-card',
  template: `@if (view(); as v) { @let g = goal();
    @if (v.spend || v.earn) {<div class="rings-row">
      <div class="rings"><svg viewBox="0 0 120 120" aria-hidden="true">
        @for (r of rings(); track r.kind) {<g [class]="r.kind"><circle class="track" cx="60" cy="60" [attr.r]="r.r" />@if (r.pct > 0) {<circle class="fill" cx="60" cy="60" [attr.r]="r.r" pathLength="100" [attr.stroke-dasharray]="r.pct + ' 100'" />}</g>}</svg>
        <i [class]="v.s.todo > 0.005 ? ico(g.icon) : ico('check')" [style.color]="v.s.todo > 0.005 ? g.color : 'var(--income)'"></i></div>
      <div class="ring-facts">
        @if (v.spend; as x) { @let over = x.spent > x.max + 0.005;
          <div><span class="key spend" [class.over]="over">{{ over ? 'Over your limit' : 'Left to spend' }}</span><b [class.exp]="over" [innerHTML]="store.fmtH(over ? x.spent - x.max : x.max - x.spent)"></b><span class="sub sm">{{ store.fmt(x.spent) }} spent of {{ store.fmt(x.max) }}</span></div>}
        @if (v.earn; as x) { @let done = v.s.todo <= 0.005; @let none = !done && x.need <= 0.005;
          <div><span class="key earn">{{ x.word ? (done ? 'Earned from ' : 'Earn from ') + x.word : done ? 'Put aside' : 'To put aside' }}</span><b [innerHTML]="store.fmtH(done ? x.got : x.toGo)"></b>
            <span class="sub sm">{{ done ? 'Target reached' : none ? 'Nothing needed so far' : store.fmt(x.got) + ' of ' + store.fmt(x.need) + ' so far' }}{{ x.time && !done ? ' · ' + hours(x.time) : '' }}</span></div>}
      </div></div>}
    @if (!full() && week().length) {<div class="wk">@for (d of week(); track d.date) {<div [class]="d.state" role="img" [attr.aria-label]="d.tip" [title]="d.tip"><span>{{ d.name }}</span><i [style.--p]="d.pct">@if (d.icon) {<em [class]="ico(d.icon)"></em>}</i></div>}</div>}
    @if (v.note) {<p class="plan-note" [class.warn]="v.warn"><i [class]="ico(v.warn ? 'warning' : 'sparkle')"></i>{{ v.note }}</p>}
    @if (catchUp(); as c) { @if (c.ask || changing()) {<div class="catch" (click)="$event.stopPropagation()"><b>{{ c.ask ? 'You are ' + store.fmt(c.missed) + ' behind. How do you want to catch up?' : 'Catch up on ' + store.fmt(c.missed) }}</b>
      @for (w of c.ways; track w.by) {<button type="button" [class.on]="!c.ask && !picking() && c.by === w.by" (click)="choose(w.by)"><span>{{ w.name }}</span><span class="sub sm">{{ w.what }}</span></button>}
      @if (!picking()) {<button type="button" (click)="picking.set(true)"><span>Pick a date</span><span class="sub sm">Choose when to finish</span></button>}
      @else {<div class="catch-date"><input type="date" aria-label="Finish it by" [min]="c.min" [max]="c.max" [value]="date()" (input)="date.set($any($event.target).value)"><button type="button" class="btn primary" [disabled]="!dateOk()" (click)="choose(date())">Save</button></div>
        <div class="sub sm">{{ dateOk() ? c.what(date()) : 'Choose a day from ' + day(c.min) + ' to ' + day(c.max) + '.' }}</div>}
      @if (c.ask) {<div class="sub sm">Until you choose, it is spread.</div>}</div>}
    @else if (full()) {<div class="catch-now"><span class="sub sm">Catching up {{ store.fmt(c.missed) }}, {{ c.now }}</span><button type="button" class="btn sm" (click)="changing.set(true)">Change</button></div>} }
    <div class="plan-acts" (click)="$event.stopPropagation()">
      @if (v.s.status === 'paused') {<button type="button" class="btn sm" (click)="store.togglePlan(g)">Resume</button>}
      @if (v.s.status === 'running' && v.s.rule.word.trim()) {<button type="button" class="btn sm" [class.primary]="!full()" (click)="income(v.s.rule.word.trim())">Add {{ v.s.rule.word.trim() }} income</button>}
      @if (v.earn && !v.earn.word) {<button type="button" class="btn sm" [class.primary]="!full()" (click)="store.open('contrib', { goalId: g.id, sign: 1 })">Add money</button>}
      @if (v.s.status === 'late') {<button type="button" class="btn sm" (click)="store.open('goalForm', g)">Change deadline</button>}
      @if (v.ready > 0 && (full() || v.s.status === 'enough')) {<button type="button" class="btn sm" (click)="store.open('contrib', { goalId: g.id, sign: 1, amount: v.ready })">Put in {{ store.fmt(v.ready) }}</button>}
      @if (full()) {<button type="button" class="btn sm" (click)="store.open('planForm', g.id)">Change plan</button>
        @if (v.s.status === 'running') {<button type="button" class="btn sm" (click)="store.togglePlan(g)">Pause</button>}}
    </div>
    @if (full()) {
      @if (v.ready > 0 && v.s.status !== 'enough') {<div class="sub sm">Your plan made {{ store.fmt(v.ready) }} that is not in the goal yet. Put it in when you have really set it aside.</div>}
      @for (h of v.s.history.slice(0, 7); track h.from) {<div class="list-row"><div class="grow"><b>{{ h.from === h.to ? label(h.from) : day(h.from) + ' – ' + day(h.to) }}</b>@if (h.empty) {<div class="sub sm">No spending entered</div>}</div>
        @if (h.paused) {<span class="sub sm">Paused</span>} @else {<span class="sm" [class.inc]="h.made >= h.target - 0.005" [class.sub]="h.made < h.target - 0.005">{{ store.fmt(h.made) }} of {{ store.fmt(h.target) }}</span>}</div>}
    } }`
})
export class PlanCard {
  store = inject(Store); ico = ico; label = dayLabel; day = shortDate;
  goal = input.required<any>(); full = input(false);
  view = computed(() => { this.store.rev(); return this.store.planView(this.goal()); });
  /** What was missed and the ways to catch up. The question stays open until it is answered. */
  catchUp = computed(() => { this.store.rev(); return this.store.catchUp(this.goal()); });
  changing = signal(false); picking = signal(false); date = signal('');
  dateOk = computed(() => { const c = this.catchUp(), d = this.date(); return !!c && !!d && d >= c.min && d <= c.max; });
  choose(by: string) { this.changing.set(false); this.picking.set(false); this.date.set(''); this.store.chooseCatchUp(this.goal(), by, this.full()); }
  /** Outside: how much of the spending limit is left. Inside: how much is earned or put aside. Fuller is better for both. */
  rings = computed(() => {
    const v = this.view(), part = (a: number, b: number) => b > 0 ? Math.max(0, Math.min(100, a / b * 100)) : 0, out: { kind: string; pct: number }[] = [];
    if (v?.spend) out.push({ kind: v.spend.spent > v.spend.max + 0.005 ? 'over' : 'spend', pct: part(v.spend.max - v.spend.spent, v.spend.max) });
    if (v?.earn) out.push({ kind: 'earn', pct: part(v.earn.got, v.earn.need) });
    return out.map((r, i) => ({ ...r, r: 53 - i * 16 }));
  });
  /** Monday to Sunday with how each finished day went. Only for plans with a target every day. */
  week = computed(() => {
    const v = this.view(); if (!v || v.s.rule.rhythm !== 'daily' || v.s.status === 'late') return [];
    const t = today(), monday = addDays(t, -((parseD(t).getDay() + 6) % 7)), past = new Map(v.s.history.map(h => [h.from, h])), f = this.store.fmt;
    return WK.map((name, i) => {
      const date = addDays(monday, i), now = date === t, h = past.get(date), off = now ? v.s.status === 'paused' : h?.paused;
      const target = now ? v.s.target : h?.target || 0, made = now ? v.s.target - v.s.todo : h?.made || 0, met = !off && (now ? v.s.todo : h ? target - made : 1) <= 0.005;
      const how = off ? 'paused' : now ? met ? 'done' : 'today' : h ? `${f(made)} of ${f(target)}` : date > t ? 'still to come' : 'before the plan';
      return { date, name, pct: off || met || !target ? 0 : Math.max(0, Math.min(100, made / target * 100)), state: (now ? 'now ' : '') + (off ? 'off' : met ? 'met' : now || h ? 'part' : 'none'), icon: off ? 'pause' : met ? 'check' : '', tip: `${shortDate(date)}: ${how}` };
    });
  });
  hours = (n: number) => `${+n.toFixed(1)} hour${n === 1 ? '' : 's'}`;
  income(word: string) { this.store.open('tx', { pre: { type: 'income', labels: [word] } }); }
}

@Component({
  selector: 'app-plan-form',
  imports: [FormsModule, FormShell],
  template: `<app-form-shell [title]="(old ? 'Plan for ' : 'Make a plan for ') + g.name" [deletable]="!!old" deleteText="Delete this plan? The goal and the money in it stay." (save)="save()" (remove)="remove()">
    <div class="seg" style="width:100%;display:flex;margin-top:8px">@for (x of rhythms; track x[0]) {<button type="button" style="flex:1" [class.on]="m.rhythm === x[0]" (click)="setRhythm(x[0])">{{ x[1] }}</button>}</div>
    @if (g.deadline) {<div class="sub sm" style="margin-top:8px">{{ store.fmt(g.target) }} by {{ long(g.deadline) }}</div>}
    @else {<label>Deadline</label><input [(ngModel)]="m.deadline" name="deadline" type="date" [min]="tomorrow" required>}
    <label>Extra income that counts (optional)</label>
    <input [(ngModel)]="m.word" name="word" maxlength="40" list="plan-words" placeholder="e.g. Grab" autocomplete="off"><datalist id="plan-words">@for (w of words; track w) {<option [value]="w"></option>}</datalist>
    <div class="sub sm" style="margin-top:4px">Income with this label or category, or this word in the note.</div>
    @if (m.rhythm === 'daily' && m.word.trim()) {<label>Target per day</label><div class="seg" style="width:100%;display:flex"><button type="button" style="flex:1" [class.on]="!m.own" (click)="m.own = false">Worked out for me</button><button type="button" style="flex:1" [class.on]="m.own" (click)="m.own = true">I choose</button></div>
      @if (m.own) {<div class="row"><div><label>Weekday ({{ store.main() }})</label><input [(ngModel)]="m.earnDay" name="earnDay" type="number" min="0" step="0.01" placeholder="30"></div>
        <div><label>Weekend day ({{ store.main() }})</label><input [(ngModel)]="m.earnEnd" name="earnEnd" type="number" min="0" step="0.01" placeholder="100"></div></div>}
      @else {<div class="row"><div><label>Weekday hours</label><input [(ngModel)]="m.weekday" name="weekday" type="number" min="0" max="24" step="0.5" placeholder="2"></div>
      <div><label>Weekend hours</label><input [(ngModel)]="m.weekend" name="weekend" type="number" min="0" max="24" step="0.5" placeholder="7"></div></div>
      <div class="sub sm" style="margin-top:4px">Optional: how long you can do it each day. Longer days get a bigger target.</div>}
      @if (m.own || +(m.weekday || 0) + +(m.weekend || 0) > 0) {<label>Holidays that count as a weekend day (optional)</label><div class="row"><input [(ngModel)]="m.holiday" name="holiday" type="date" [min]="now"><button type="button" class="btn" style="flex:none" [disabled]="!m.holiday" (click)="addHoliday()">Add</button></div>
        @if (m.holidays.length) {<div class="tags" style="margin-top:8px">@for (d of m.holidays; track d) {<button type="button" class="on" [attr.aria-label]="'Remove ' + long(d)" (click)="dropHoliday(d)">{{ long(d) }} ×</button>}</div>}}}
    @if (m.rhythm !== 'deadline') {<label>Spending limit per {{ m.rhythm === 'weekly' ? 'week' : 'day' }} in {{ store.main() }} (optional)</label><input [(ngModel)]="m.limit" name="limit" type="number" min="0" step="0.01" placeholder="{{ m.rhythm === 'weekly' ? 'e.g. 210' : 'e.g. 30' }}">
      <div class="sub sm" style="margin-top:4px">What you don’t spend counts towards the goal. Recurring bills are left out by themselves.</div>
      @if (+(m.limit || 0) > 0) {<label>Also leave out</label><div class="tags">@for (c of cats; track c.id) {<button type="button" [class.on]="m.skip.includes(c.id)" [attr.aria-pressed]="m.skip.includes(c.id)" (click)="toggle(c.id)"><i [class]="ico(c.icon)"></i>{{ c.name }}</button>}</div>}}
    @if (m.rhythm !== 'deadline') {<label>When I miss {{ m.rhythm === 'weekly' ? 'a week' : 'a day' }}</label><div class="seg" style="width:100%;display:flex">@for (x of misses; track x[0]) {<button type="button" style="flex:1" [class.on]="m.miss === x[0]" [attr.aria-pressed]="m.miss === x[0]" (click)="m.miss = x[0]">{{ x[0] === 'next' ? m.rhythm === 'weekly' ? 'Next week' : 'Next day' : x[1] }}</button>}</div>
      <div class="sub sm" style="margin-top:4px">{{ m.miss === 'ask' ? 'You choose each time how to catch up.' : m.miss === 'spread' ? 'It is always shared out over all the days left.' : 'It is always added to the next ' + (m.rhythm === 'weekly' ? 'week.' : 'day.') }}</div>}
    @if (preview(); as p) {<div class="plan-preview" [class.warn]="p.warn"><b>{{ p.title }}</b>{{ p.text }}</div>}
    <div class="sub sm" style="margin-top:10px">{{ g.auto ? 'Your automatic saving is taken off first.' : 'Saving part of your salary too? Use Add money with a repeat on the goal, and the plan only covers the rest.' }}</div>
  </app-form-shell>`
})
export class PlanForm {
  store = inject(Store); ico = ico; long = longDate; now = today(); tomorrow = addDays(today(), 1);
  g: any = this.store.gById(this.store.dialog()?.data);
  old: PlanRule | undefined = this.g.plan?.rules.at(-1);
  rhythms: [Rhythm, string][] = [['daily', 'Every day'], ['weekly', 'Every week'], ['deadline', 'Deadline only']];
  misses: ['ask' | 'spread' | 'next', string][] = [['ask', 'Ask me'], ['spread', 'Spread it'], ['next', 'Next day']];
  private asked = !!this.store.planOf(this.g)?.ask; // something missed is still waiting for an answer
  cats = this.store.S.categories.filter((c: any) => c.type === 'expense' && c.name !== 'Savings');
  words = [...new Set<string>([...this.store.S.txs.flatMap((t: any) => t.type === 'income' ? t.labels || [] : []), ...this.store.S.categories.filter((c: any) => c.type === 'income' && c.name !== 'Savings withdrawal').map((c: any) => c.name)])];
  m: any = {
    rhythm: this.old?.rhythm || 'daily', word: this.old?.word || '', limit: this.old?.limit || null, deadline: '', weekday: this.old?.days?.[0] ?? null, weekend: this.old?.days?.[5] ?? null,
    own: !!this.old?.earn, earnDay: this.old?.earn?.[0] ?? null, earnEnd: this.old?.earn?.[5] ?? null, holiday: '', holidays: [...(this.g.plan?.holidays || [])], miss: this.old?.miss || 'ask',
    skip: this.old ? [...this.old.skip] : this.cats.filter((c: any) => ['Housing', 'Bills & utilities'].includes(c.name)).map((c: any) => c.id)
  };
  private limitFor: Rhythm = this.m.rhythm === 'weekly' ? 'weekly' : 'daily'; // whether the limit in the form is for a day or a week
  setRhythm(r: Rhythm) {
    this.m.rhythm = r;
    if (r === 'deadline' || r === this.limitFor) return;
    if (this.m.limit) this.m.limit = Math.round(this.m.limit * (r === 'weekly' ? 7 : 1 / 7) * 100) / 100;
    this.limitFor = r;
  }
  toggle(id: string) { const s = this.m.skip; if (s.includes(id)) s.splice(s.indexOf(id), 1); else s.push(id); }
  addHoliday() { const d = this.m.holiday; if (d && !this.m.holidays.includes(d)) this.m.holidays = [...this.m.holidays, d].sort(); this.m.holiday = ''; }
  dropHoliday(d: string) { this.m.holidays = this.m.holidays.filter((x: string) => x !== d); }
  private goal() {
    const m = this.m, a = Math.max(0, +(m.own ? m.earnDay : m.weekday) || 0), b = Math.max(0, +(m.own ? m.earnEnd : m.weekend) || 0), use = m.rhythm === 'daily' && m.word.trim() && a + b > 0;
    const rule: PlanRule = { from: today(), rhythm: m.rhythm, word: m.word.trim(), limit: m.rhythm === 'deadline' ? 0 : Math.max(0, +(m.limit || 0)), skip: [...m.skip], ...(use ? { [m.own ? 'earn' : 'days']: [a, a, a, a, a, b, b] } : {}), ...(m.rhythm !== 'deadline' && m.miss !== 'ask' ? { miss: m.miss } : {}) };
    const goal = this.store.withPlan({ ...this.g, deadline: this.g.deadline || m.deadline }, rule, m.holidays);
    return this.asked && rule.miss ? this.store.withAnswer(goal, rule.miss === 'next' ? today() : '') : goal; // the new setting also answers what is open now
  }
  /** What the plan would ask for today, while the form is being filled in. */
  preview() {
    const goal = this.goal(); if (!goal.deadline || goal.deadline <= today()) return null;
    const v = this.store.planView(goal)!, f = this.store.fmt, week = this.m.rhythm === 'weekly', parts: string[] = [];
    if (v.spend) parts.push(`spend at most ${f(v.spend.max)}`);
    if (v.earn) parts.push(`${v.earn.word ? 'earn' : 'put aside'} ${f(v.earn.full)}${v.earn.word ? ' from ' + v.earn.word : ''}`);
    return { title: v.s.rule.rhythm === 'deadline' ? '' : week ? 'Until Sunday: ' : 'Today: ', text: v.s.impossible || !parts.length ? v.note : parts.join(' and ') + '.', warn: v.warn };
  }
  save() {
    const goal = this.goal(), st = this.store;
    if (!goal.deadline || goal.deadline <= today()) return st.toast('Choose a deadline after today first');
    this.g.deadline = goal.deadline; this.g.plan = goal.plan; st.commit();
    st.toast(this.old ? 'Plan changed' : 'Plan made'); st.open('goalDetail', this.g.id);
  }
  remove() { delete this.g.plan; this.store.commit(); }
}
