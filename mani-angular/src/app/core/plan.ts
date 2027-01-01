/* A saving goal's plan: what to do today, and whether the person is ahead. No app state and no imports, so it is easy to test.

   The goal's missing money is spread over the days left, as a line that rises a bit every day.
   - Ahead of the line: the line stays, so the lead is used up first and the next days get lighter, down to zero.
   - Behind the line: the person chooses. The line is drawn again from today, so the gap is spread over all the days left (also
     as long as they have not answered), or the line stays and the gap comes on top, until the day they picked or on the next day.
   It is also drawn again after a pause and when the goal itself changes.

   The server has the same calculation for AI apps (Plan.java in mani-backend). Change both together. */

export type Rhythm = 'daily' | 'weekly' | 'deadline';
/** What the plan works towards; auto = all automatic saving, past and still to come. */
export interface PlanGoal { target: number; deadline: string; auto: number }
/** Settings from a certain day on. An edit adds a new rule, so finished days keep the settings they were lived with. */
export interface PlanRule {
  from: string; rhythm: Rhythm;
  word: string;     // income with this label, category or note counts; empty = no extra income
  limit: number;    // daily spending (per week if weekly), without fixed bills; 0 = no limit
  skip: string[];   // expense categories that are not daily spending
  days?: number[];  // how much can be done on Monday … Sunday, for example hours; missing = every day the same
  earn?: number[];  // amounts the person chose to make on Monday … Sunday, instead of an even share of the goal
  was?: PlanGoal;   // the goal as it was under this rule, if it changed later
  miss?: 'ask' | 'spread' | 'next'; // what happens with money that was missed; missing = ask
}
/** The person's answer, given on a day, for everything missed until then. by: finish by this day; empty = spread it. at: when, so the newest answer wins. */
export interface CatchUp { on: string; by: string; at?: number }
export interface Plan { start: string; prior: string[]; rules: PlanRule[]; pauses: { from: string; to?: string }[]; holidays?: string[]; goal?: PlanGoal; catchUps?: CatchUp[] } // holidays count as a Sunday
export interface PlanTx { date: string; type: string; amount: number; catId: string; cat: string; labels: string[]; note: string; fixed: boolean }
/** counted: how much of this contribution the plan had already counted as income or saved spending. */
export interface PlanContrib { id: string; date: string; amount: number; auto?: boolean; counted?: number }
export interface PlanInput { target: number; deadline: string; plan: Plan; contribs: PlanContrib[]; auto: number; txs: PlanTx[]; today: string }
export interface PlanPeriod { from: string; to: string; target: number; made: number; paused: boolean; empty: boolean } // empty: there is a limit, but no spending was entered
export interface PlanState {
  rule: PlanRule; status: 'running' | 'paused' | 'enough' | 'late';
  target: number;    // to earn, save or put aside in this day or week
  made: number;      // of that, done so far (spending over the limit counts against it)
  todo: number;      // still to do now
  limit: number;     // spending limit of this day or week, 0 = none
  spendMax: number;  // the limit, minus the target when there is no extra income
  spent: number;
  enough: number;    // what is still to do if nothing more is spent
  lead: number;      // money ahead of the plan when this day or week began
  leadNext: number;  // money ahead for the next one, if it ended now
  more: number;      // how much of the target is catching up
  missed: number;    // all that was still to catch up when this day or week began
  by: string;        // the day it has to be caught up by, empty = spread over all the days left
  ask: boolean;      // the person has not said yet how to catch up
  last: string;      // the last day that counts
  impossible: boolean; // spending less is not enough by itself
  time: number;      // hours planned for this day or week, 0 = not given
  waiting: number;   // counted by the plan but not yet put into the goal
  history: PlanPeriod[]; // finished days or weeks, newest first
}

const DAY = 864e5;
const num = (d: string) => { const [y, m, x] = d.split('-').map(Number); return Math.round(Date.UTC(y, m - 1, x) / DAY); };
const str = (n: number) => new Date(n * DAY).toISOString().slice(0, 10);
const weekday = (n: number) => (n + 3) % 7; // 0 = Monday; day 0 (1 January 1970) was a Thursday
const words = (s: string) => ' ' + s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' ';

export function countsAsIncome(t: PlanTx, word: string): boolean {
  const w = words(word);
  return t.type === 'income' && !!w.trim() && ([...t.labels, t.cat].some(x => words(x) === w) || words(t.note).includes(w));
}

export function planState(p: PlanInput): PlanState {
  const { plan } = p, now = num(p.today), start = Math.min(num(plan.start), now);
  const rules = plan.rules.map(r => ({ r, from: num(r.from), target: r.was?.target ?? p.target, auto: r.was?.auto ?? p.auto, end: num(r.was?.deadline ?? p.deadline) - 1 })); // the money must be there on the deadline
  const at = (d: number) => rules.filter(x => x.from <= d).pop() || rules[0], ruleAt = (d: number) => at(d).r;
  const pauses = plan.pauses.map(x => [num(x.from), x.to ? num(x.to) : now] as const);
  const paused = (d: number) => pauses.some(([a, b]) => d >= a && d <= b);
  const holidays = new Set((plan.holidays || []).map(num));
  const can = (d: number) => { const r = ruleAt(d); return Math.max(0, (r.earn || r.days)?.[holidays.has(d) ? 6 : weekday(d)] ?? 1); };
  const sums = [0]; // sums[i]: what the first i days can carry, so any stretch is one subtraction
  for (let d = start, last = Math.max(now, ...rules.map(x => x.end)); d <= last; d++) sums.push(sums[sums.length - 1] + can(d));
  const weights = (a: number, b: number) => a > b ? 0 : sums[b - start + 1] - sums[a - start];

  const income = new Map<number, number>(), spending = new Map<number, number>(), given = new Map<number, number>();
  const add = (m: Map<number, number>, d: number, n: number) => m.set(d, (m.get(d) || 0) + n);
  for (const t of p.txs) {
    const d = num(t.date); if (d < start || d > now) continue;
    const r = ruleAt(d);
    if (countsAsIncome(t, r.word)) add(income, d, t.amount);
    else if (t.type === 'expense' && !t.fixed && !r.skip.includes(t.catId)) add(spending, d, t.amount);
  }
  let progress = 0, moved = 0;
  for (const c of p.contribs) {
    if (c.auto) continue; // part of p.auto
    if (plan.prior.includes(c.id)) progress += c.amount;
    else { const n = Math.min(c.counted || 0, Math.max(0, c.amount)); moved += n; add(given, Math.min(now, Math.max(start, num(c.date))), c.amount - n); }
  }
  const sum = (m: Map<number, number>, a: number, b: number) => { let s = 0; for (let d = a; d <= Math.min(b, now); d++) s += m.get(d) || 0; return s; };

  let planned = progress, rate: number | null = null, counted = 0, goal = '', redraw = true, chosen = 0, out!: PlanState;
  let usual = 0, owed = 0, asking = false, own = false, extras: { left: number; to: number }[] = []; // usual: the rate without anything missed; owed: missed and not caught up yet; extras: what comes on top, until a day
  const history: PlanPeriod[] = [];
  for (let a = start; a <= now;) {
    const { r: rule, target: total, auto, end } = at(a), change = Math.min(...rules.map(x => x.from).filter(f => f > a), Infinity) - 1;
    let b = a;
    if (a <= end && rule.rhythm !== 'daily') b = Math.max(a, Math.min(end, change, rule.rhythm === 'weekly' ? a + 6 - weekday(a) : Infinity));
    const active: number[] = []; let off = 0; // days of this period that are not paused, and what the paused ones could have carried
    for (let d = a; d <= b; d++) if (!paused(d)) active.push(d); else if (d <= end) off += weights(d, d);
    const all = weights(a, end) - off, mine = weights(a, Math.min(b, end)) - off, key = [rule.earn ? '' : total - auto, end, rule.days, rule.earn].join('|');
    if (key !== goal) {
      if (rule.earn && own) redraw = true; // other chosen amounts: what was missed stays
      else { rate = null; owed = 0; asking = false; extras = []; } // an even share takes it in
      goal = key; own = !!rule.earn;
    }
    if (rule.earn && (rate === null || redraw)) chosen = progress + all + owed; // the chosen amounts of all days left; paused days drop out
    const cover = rule.earn ? chosen : total - auto, left = Math.max(0, cover - progress), missed = owed, gap = rate === null ? 0 : planned - progress;
    const answer = (plan.catchUps || []).filter(x => num(x.on) >= a && num(x.on) <= b).pop();
    const fresh = rate === null || redraw; // drawn without the paused days of this period
    if (fresh) usual = all ? Math.max(0, left - owed) / all : 0;
    if (answer && owed > 0.005) { extras = answer.by ? [{ left: owed, to: num(answer.by) }] : []; asking = false; rate = null; }
    else if (gap > 0.005) { if (rule.miss === 'next') extras.push({ left: gap, to: a }); else asking = true; }
    if (rate === null || redraw || gap > 0.005) { rate = all ? Math.max(0, left - extras.reduce((s, x) => s + x.left, 0)) / all : 0; planned = progress; }
    redraw = active.length <= b - a;
    const unanswered = asking, lead = Math.max(0, progress - planned);
    let first = a, more = Math.max(0, rate - usual) * mine;
    while (first < end && (!can(first) || paused(first))) first++;
    const free = (to: number) => { let n = weights(a, to); for (let d = a; d <= Math.min(b, to); d++) if (paused(d)) n -= can(d); return n; };
    for (const x of extras) {
      x.to = Math.min(end, Math.max(x.to, first)); // a day without work, or a pause, moves it to the next day that has some
      const whole = free(x.to), part = whole > 0 ? x.left * free(Math.min(b, x.to)) / whole : 0;
      x.left -= part; more += part; planned += part;
    }
    const by = extras.length ? str(Math.max(...extras.map(x => x.to))) : '';
    extras = extras.filter(x => x.left > 1e-9);
    if (all) planned += rate * mine; else if (a <= end && !paused(a)) planned = progress + left; // no usable day is left before the deadline
    const target = Math.min(left, Math.max(0, planned - progress));

    const open = b >= now;
    const perDay = rule.rhythm === 'deadline' || a > end ? 0 : rule.rhythm === 'weekly' ? rule.limit / 7 : rule.limit, limit = perDay * active.length;
    const spent = limit ? active.reduce((s, d) => s + (d <= now ? spending.get(d) || 0 : 0), 0) : 0, unspent = limit - spent;
    const result = sum(income, a, b) + (open ? Math.min(0, unspent) : unspent), put = sum(given, a, b), made = result + put;
    counted += result; progress += made;
    owed = Math.max(0, cover - progress - usual * (weights(b + 1, end) + (fresh ? 0 : off)));
    if (owed <= 0.005) { owed = 0; asking = false; }

    if (!open) history.unshift({ from: str(a), to: str(b), target, made, paused: !active.length, empty: limit > 0 && active.every(d => !spending.has(d)) });
    else {
      const extra = !!rule.word.trim(), todo = Math.max(0, target - made), missing = total - p.contribs.reduce((s, c) => s + c.amount, 0);
      out = {
        rule, target, made, todo, limit, spent, lead, more: Math.min(more, target), missed, by, last: str(end), history, waiting: counted - moved, time: rule.days ? mine : 0,
        status: missing <= 0.005 || cover - progress <= 0.005 ? 'enough' : now > end ? 'late' : paused(now) ? 'paused' : 'running',
        spendMax: extra ? limit : Math.max(0, limit - Math.max(0, target - put)), impossible: !extra && limit > 0 && todo > limit + 0.005,
        enough: Math.max(0, todo - Math.max(0, unspent)), leadNext: Math.max(0, progress - planned), ask: false
      };
      out.ask = unanswered && (rule.miss || 'ask') === 'ask' && missed > 0.005 && out.status === 'running' && b < end;
    }
    a = b + 1;
  }
  return out;
}
