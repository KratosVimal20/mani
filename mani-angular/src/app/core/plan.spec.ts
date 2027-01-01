import test from 'node:test';
import assert from 'node:assert/strict';
import { countsAsIncome, planState, type PlanInput, type PlanRule, type PlanTx } from './plan.ts';

const START = '2026-12-30'; // a Wednesday
const at = (n: number) => new Date(Date.parse(START) + n * 864e5).toISOString().slice(0, 10);
const rule = (o: Partial<PlanRule> = {}): PlanRule => ({ from: START, rhythm: 'daily', word: 'grab', limit: 30, skip: ['rent'], ...o });
const tx = (day: number, type: string, amount: number, o: Partial<PlanTx> = {}): PlanTx => ({ date: at(day), type, amount, catId: 'food', cat: 'Food', labels: type === 'income' ? ['Grab'] : [], note: '', fixed: false, ...o });
/** An iPhone for 4,250 in 85 days: 50 a day. */
const run = (today: number, txs: PlanTx[] = [], o: Partial<PlanInput> = {}, r: Partial<PlanRule> = {}) =>
  planState({ target: 4250, deadline: '2027-03-25', plan: { start: START, prior: [], rules: [rule(r)], pauses: [] }, contribs: [], auto: 0, txs, today: at(today), ...o });
const near = (a: number, b: number, what = '') => assert.ok(Math.abs(a - b) < 0.006, `${what} expected ${b}, got ${a}`);
const spendAll = (n: number) => Array.from({ length: n }, (_, d) => tx(d, 'expense', 30)); // exactly the limit, so only income counts

test('the first day asks for an even share', () => {
  const s = run(0);
  near(s.target, 50); near(s.todo, 50); near(s.spendMax, 30); near(s.lead, 0);
  assert.equal(s.status, 'running');
});

test('unspent money lowers what is needed, overspending raises it', () => {
  const s = run(0, [tx(0, 'expense', 10)]);
  near(s.todo, 50, 'nothing is certain until the day is over'); near(s.enough, 30);
  near(run(0, [tx(0, 'expense', 45)]).todo, 65);
  near(run(0, [tx(0, 'expense', 10), tx(0, 'income', 30)]).enough, 0);
});

test('being ahead gives lighter days and rest days', () => {
  const good = [...spendAll(4), tx(0, 'income', 70)];
  near(run(1, good).target, 30); near(run(1, good).lead, 20);
  near(run(2, [...good, tx(1, 'income', 30)]).target, 50);
  const great = [...spendAll(4), tx(0, 'income', 150)];
  near(run(1, great).target, 0); near(run(2, great).target, 0); near(run(3, great).target, 50);
});

test('a missed day is spread over all the days left', () => {
  const s = run(1, spendAll(1));
  near(s.target, 4250 / 84); near(s.more, 4250 / 84 - 50); near(s.lead, 0);
  near(run(7, spendAll(7)).target, 4250 / 78);
});

test('money saved by spending less carries over', () => near(run(1, [tx(0, 'expense', 10), tx(0, 'income', 50)]).target, 30));

test('meeting every target reaches the goal in time, whatever happened before', () => {
  let seed = 7; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 40; i++) {
    const txs = spendAll(85);
    for (let d = 0; d < 85; d++) { const t = run(d, txs).todo, m = d === 84 ? t : rnd() < .3 ? 0 : t * rnd() * 2; if (m > 0) txs.push(tx(d, 'income', m)); }
    const s = run(84, txs); near(s.todo, 0); assert.ok(s.waiting > 4249.99, String(s.waiting)); assert.equal(s.status, 'enough');
  }
});

test('a goal without extra income means spending less', () => {
  const s = run(0, [], { target: 850 }, { word: '' });
  near(s.spendMax, 20); assert.equal(s.impossible, false);
  assert.equal(run(0, [], {}, { word: '' }).impossible, true);
  near(run(1, [tx(0, 'expense', 20)], { target: 850 }, { word: '' }).target, 10);
  near(run(1, [tx(0, 'expense', 5)], { target: 850 }, { word: '' }).spendMax, 30);
});

test('fixed bills, skipped categories, transfers and other income do not count', () => {
  const s = run(0, [tx(0, 'expense', 900, { catId: 'rent' }), tx(0, 'expense', 55, { fixed: true }), tx(0, 'transfer', 100), tx(0, 'income', 4000, { labels: [], cat: 'Salary' })]);
  near(s.spent, 0); near(s.made, 0);
});

test('income is recognised by label, category or note', () => {
  const t = (o: Partial<PlanTx>) => countsAsIncome(tx(0, 'income', 1, { labels: [], ...o }), 'Grab');
  assert.ok(t({ labels: ['grab'] })); assert.ok(t({ cat: 'GRAB' })); assert.ok(t({ note: 'Money from grab, Friday' }));
  assert.ok(!t({ note: 'grabbed a refund' })); assert.ok(!t({ labels: ['grab bonus'] }));
  assert.ok(!countsAsIncome(tx(0, 'expense', 1), 'grab')); assert.ok(!countsAsIncome(tx(0, 'income', 1), ''));
});

test('automatic saving is taken off first', () => {
  near(run(0, [], { auto: 2400 }).target, 1850 / 85);
  near(run(4, spendAll(4), { auto: 2400, contribs: [{ id: 'a', date: at(4), amount: 800, auto: true }] }).target, 1850 / 81);
  assert.equal(run(0, [], { auto: 4250 }).status, 'enough');
});

test('putting counted money into the goal does not count it twice', () => {
  const txs = [...spendAll(1), tx(0, 'income', 70)];
  const s = run(1, txs, { contribs: [{ id: 'a', date: at(1), amount: 70, counted: 70 }] });
  near(s.waiting, 0); near(s.target, 30);
  const gift = run(1, txs, { contribs: [{ id: 'a', date: at(1), amount: 100, counted: 0 }] });
  near(gift.waiting, 70); near(gift.todo, 0);
});

test('money that was in the goal before the plan only makes the share smaller', () => {
  const plan = { start: START, prior: ['old'], rules: [rule()], pauses: [] };
  near(run(0, [], { plan, contribs: [{ id: 'old', date: START, amount: 850 }] }).target, 40);
});

test('some days can carry more', () => {
  const s = (n: number) => run(n, [], { target: 350, deadline: at(7) }, { limit: 0, days: [2, 2, 2, 2, 2, 7, 7] });
  near(s(0).target, 350 / 24 * 2); // Wednesday
  const weekend = run(3, [tx(0, 'income', 29.17), tx(1, 'income', 29.17), tx(2, 'income', 29.16)], { target: 350, deadline: at(7) }, { limit: 0, days: [2, 2, 2, 2, 2, 7, 7] });
  near(weekend.target, 102.08, 'Saturday');
  near(run(0, [], { target: 100, deadline: at(2) }, { limit: 0, days: [0, 0, 0, 0, 0, 1, 1] }).target, 100, 'no usable day left');
});

test('adding hours later does not multiply the target', () => {
  const plan = { start: START, prior: [], rules: [rule(), rule({ from: at(1), days: [2, 2, 2, 2, 2, 7, 7] })], pauses: [] };
  const s = run(1, [...spendAll(1), tx(0, 'income', 50)], { plan }); assert.ok(s.target < 50 && s.target > 20, String(s.target)); near(s.time, 2);
});

test('chosen amounts are asked for as they are, holidays like a Sunday', () => {
  const earn = [30, 30, 30, 30, 30, 100, 100], o = { target: 500, deadline: '2027-02-02', plan: { start: START, prior: [], rules: [rule({ earn })], pauses: [] as any[], holidays: ['2027-01-01'] } };
  const met: PlanTx[] = [];
  for (let d = 0; d < 34; d++) { // Wednesday 30 December to Monday 1 February
    const want = d === 2 || (d + 2) % 7 > 4 ? 100 : 30; near(run(d, met, o).target, want, 'day ' + d);
    met.push(tx(d, 'expense', 30), tx(d, 'income', want));
  }
  near(run(33, met, o).waiting, 23 * 30 + 11 * 100); assert.equal(run(33, met, o).status, 'enough');
  const missed = run(1, spendAll(1), o); near(missed.target, 30 * (1 + 30 / 1760), 'a missed day is spread'); assert.ok(missed.target < 31);
  near(run(1, [...spendAll(1), tx(0, 'income', 50)], o).target, 10, 'ahead');
  near(run(1, [tx(0, 'income', 30), tx(0, 'expense', 30), tx(1, 'expense', 5)], o).enough, 5);
  o.plan.pauses.push({ from: at(1), to: at(4) });
  near(run(5, [...spendAll(5), tx(0, 'income', 30)], o).target, 30, 'paused days are not caught up');
});

test('overspending does not shrink the limit that is shown', () => near(run(0, [tx(0, 'expense', 35)], { target: 850 }, { word: '' }).spendMax, 20));

test('a week has one target and one limit', () => {
  const w = { rhythm: 'weekly' as const, limit: 210 }, o = { target: 850 };
  const s = run(2, [tx(0, 'expense', 100)], o, w); // Wednesday to Sunday: 5 days
  near(s.target, 50); near(s.limit, 150); near(s.todo, 50, 'a big shop early in the week is fine'); near(s.spent, 100);
  near(run(2, [tx(0, 'expense', 170)], o, w).todo, 70);
  const next = run(5, [tx(0, 'expense', 150), tx(1, 'income', 50)], o, w);
  near(next.target, 70); near(next.limit, 210); assert.equal(next.history.length, 1); assert.equal(next.history[0].to, at(4));
});

test('deadline only looks at the whole goal', () => near(run(30, [tx(3, 'income', 250)], {}, { rhythm: 'deadline', limit: 0 }).todo, 4000));

test('paused days ask for nothing and forgive spending', () => {
  const plan = { start: START, prior: [], rules: [rule()], pauses: [{ from: at(1) }] as any[] };
  const txs = [...spendAll(1), tx(0, 'income', 50), tx(1, 'expense', 500), tx(2, 'expense', 500)];
  const s = run(2, txs, { plan }); assert.equal(s.status, 'paused'); near(s.todo, 0); near(s.waiting, 50);
  plan.pauses[0].to = at(2);
  const on = run(3, txs, { plan }); assert.equal(on.status, 'running'); near(on.target, 4200 / 82);
  near(run(3, txs, { plan, deadline: at(87) }).target, 50, 'with the deadline moved as well');
});

test('editing changes the coming days, not the finished ones', () => {
  const plan = { start: START, prior: [], rules: [rule(), rule({ from: at(1), limit: 100, word: 'tutoring' })], pauses: [] };
  const s = run(1, [tx(0, 'expense', 10), tx(0, 'income', 50), tx(1, 'income', 40)], { plan });
  near(s.target, 30); near(s.made, 0, 'grab no longer counts'); near(s.limit, 100); near(s.waiting, 70);
});

test('a pause does not change the days before it', () => {
  const plan = { start: START, prior: [], rules: [rule()], pauses: [{ from: at(1), to: at(10) }] };
  const s = run(11, [...spendAll(12), tx(0, 'income', 50)], { plan });
  near(s.history.at(-1)!.target, 50); near(s.target, 4200 / 74); near(s.waiting, 50); assert.ok(s.history[0].paused);
});

test('changing the goal spreads the rest again and keeps the finished days', () => {
  const was = { target: 4250, deadline: '2027-03-25', auto: 0 };
  const plan = { start: START, prior: [], rules: [rule({ was }), rule({ from: at(40) })], pauses: [] };
  const txs = [...spendAll(41), ...Array.from({ length: 40 }, (_, d) => tx(d, 'income', 50))];
  const s = run(40, txs, { plan, deadline: at(125) });
  near(s.target, 2250 / 85); near(s.lead, 0); near(s.history[0].target, 50); near(s.history.at(-1)!.target, 50);
  near(run(40, txs, { plan, auto: 1400 }).target, 850 / 45, 'automatic saving set up later');
  near(run(40, txs, { plan, target: 2000 }).todo, 0); assert.equal(run(40, txs, { plan, target: 2000 }).status, 'enough');
});

test('after the deadline it says so', () => { const s = run(90, spendAll(85)); assert.equal(s.status, 'late'); near(s.target, 0); near(s.waiting, 0, 'unspent money after the deadline does not count'); });
test('a finished day without any spending entered is marked', () => assert.deepEqual(run(2, [tx(0, 'expense', 1)]).history.map(h => h.empty), [true, false]));
test('long plans are quick', () => { const t = performance.now(); run(3000, spendAll(3000), { deadline: at(9000) }); assert.ok(performance.now() - t < 250); });

/* ---------------- catching up ---------------- */
/** 30 on weekdays, 100 on weekend days and on 1 January; RM 8.79 was missed on 31 December. */
const own = (catchUps: any[] = [], r: Partial<PlanRule> = {}) => ({ target: 500, deadline: '2027-02-02', plan: { start: START, prior: [], rules: [rule({ earn: [30, 30, 30, 30, 30, 100, 100], ...r })], pauses: [] as any[], holidays: ['2027-01-01'], catchUps } });
const short = [tx(0, 'expense', 0.001), tx(1, 'expense', 8.79)];
const full = (day: number, n: number) => [tx(day, 'expense', 30), tx(day, 'income', n)];

test('a missed amount is spread until the person chooses', () => {
  const s = run(2, short, own());
  assert.equal(s.ask, true); near(s.missed, 8.79, 'missed'); near(s.target, 100 + s.more); near(s.more, 8.79 * 100 / 1730, 'a share for each day'); assert.equal(s.by, '');
  const later = run(3, [...short, ...full(2, s.target)], own()); // not answered yet: still asked, for what is left
  assert.equal(later.ask, true); near(later.missed, 8.79 - s.more); near(later.target, 100 + 8.79 * 100 / 1730);
});

test('finish by tomorrow puts it on today and tomorrow', () => {
  const o = own([{ on: at(2), by: at(3) }]), s = run(2, short, o);
  assert.equal(s.ask, false); near(s.target, 104.395); near(s.more, 4.395); assert.equal(s.by, at(3));
  const sat = run(3, [...short, ...full(2, 104.395)], o); near(sat.target, 104.395); near(sat.missed, 4.395);
  const sun = run(4, [...short, ...full(2, 104.395), ...full(3, 104.395)], o); near(sun.target, 100); near(sun.more, 0); near(sun.missed, 0); assert.equal(sun.by, '');
});

test('a day can be picked, and the answer can be changed later', () => {
  const s = run(2, short, own([{ on: at(2), by: at(5) }])); // Friday 100, Saturday 100, Sunday 100, Monday 30
  near(s.more, 8.79 * 100 / 330); assert.equal(s.by, at(5));
  const o = own([{ on: at(2), by: at(5) }, { on: at(3), by: '' }]), t = run(3, [...short, ...full(2, s.target)], o);
  near(t.missed, 8.79 * 230 / 330); near(t.more, 8.79 * 230 / 330 * 100 / 1630); assert.equal(t.by, ''); assert.equal(t.ask, false);
});

test('missing again asks again, and keeps what was already agreed', () => {
  const o = own([{ on: at(2), by: at(5) }]), s = run(3, [...short, ...full(2, 50)], o), first = 8.79 * 100 / 330;
  assert.equal(s.ask, true); near(s.missed, 50 + 8.79); near(s.more, first + (50 + first) * 100 / 1630);
});

test('always the next day, or always spread, never asks', () => {
  const next = run(2, short, own([], { miss: 'next' })); assert.equal(next.ask, false); near(next.target, 108.79); near(next.more, 8.79);
  near(run(3, [...short, ...full(2, 108.79)], own([], { miss: 'next' })).target, 100);
  const spread = run(2, short, own([], { miss: 'spread' })); assert.equal(spread.ask, false); near(spread.more, 8.79 * 100 / 1730);
  const rest = own([], { miss: 'next', earn: [30, 30, 30, 30, 0, 0, 100] }); rest.plan.holidays = []; // Friday and Saturday are free
  near(run(2, short, rest).target, 0); near(run(4, [...short, ...spendAll(4).slice(2)], rest).target, 108.79);
});

test('being ahead is used up before anything has to be caught up', () => {
  const o = own([{ on: at(2), by: at(3) }]);
  near(run(3, [...short, ...full(2, 108.79)], o).target, 100); near(run(3, [...short, ...full(2, 108.79)], o).missed, 0);
});

test('a pause moves the catching up, and does not forget it', () => {
  const o = own([{ on: at(2), by: at(3) }]); o.plan.pauses.push({ from: at(2), to: at(5) });
  const s = run(6, [...short, ...spendAll(6).slice(2)], o); near(s.target, 38.79); near(s.more, 8.79); // Tuesday
  const plain = own(); plain.plan.pauses.push({ from: at(2), to: at(5) });
  near(run(6, [...short, ...spendAll(6).slice(2)], plain).missed, 8.79, 'chosen amounts keep what was missed before the pause');
  near(run(6, spendAll(6), { plan: { start: START, prior: [], rules: [rule()], pauses: [{ from: at(1), to: at(5) }] } }).missed, 50, 'an even share does too');
});

test('an even share and a week work the same way', () => {
  const plan = { start: START, prior: [], rules: [rule()], pauses: [], catchUps: [{ on: at(1), by: at(2) }] };
  near(run(1, spendAll(1), { plan }).target, 75); near(run(1, spendAll(1), { plan }).more, 25);
  const weekly = { start: START, prior: [], rules: [rule({ rhythm: 'weekly', limit: 210 })], pauses: [], catchUps: [{ on: at(5), by: at(18) }] }, lost = [tx(0, 'expense', 150)]; // the first week is Wednesday to Sunday
  const s = run(5, lost, { plan: weekly, target: 850 }); near(s.more, 25, 'half of it in each of two weeks'); near(s.missed, 50); near(s.target, 95);
});

test('choosing other amounts keeps what was missed', () => {
  const o = own([{ on: at(2), by: at(3) }]); o.plan.rules.push(rule({ from: at(2), earn: [50, 50, 50, 50, 50, 100, 100] }));
  near(run(2, short, o).target, 104.395); near(run(2, short, { ...o, plan: { ...o.plan, catchUps: [] } }).missed, 8.79); assert.equal(run(2, short, { ...o, plan: { ...o.plan, catchUps: [] } }).ask, true);
});

test('no question when there is no later day to choose', () => {
  const o = { target: 90, deadline: at(3), plan: { start: START, prior: [], rules: [rule()], pauses: [] } };
  assert.equal(run(1, spendAll(1), o).ask, true); near(run(2, spendAll(2), o).target, 90); assert.equal(run(2, spendAll(2), o).ask, false);
});

test('whatever is missed and chosen, doing what is asked reaches the goal exactly', () => {
  let seed = 7; const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % n; };
  for (let i = 0; i < 150; i++) {
    const miss = (['ask', 'spread', 'next'] as const)[rnd(3)], kind = rnd(3), days = 34, chosen = kind === 0;
    const o: any = { target: 900, deadline: at(days), plan: { start: START, prior: [], rules: [rule({ miss, rhythm: kind === 2 ? 'weekly' : 'daily', ...(chosen ? { earn: [20, 30, 0, 30, 30, 50, 10] } : {}) })], pauses: rnd(3) ? [] : [{ from: at(9), to: at(9 + rnd(6)) }], catchUps: [] } };
    const txs: PlanTx[] = []; let s = run(0, txs, o);
    for (let d = 0; d < days; d++) {
      txs.push(tx(d, 'expense', kind === 2 ? 30 / 7 : 30)); // the whole limit, so only income counts
      if (d < 20 && !rnd(4)) { o.plan.catchUps = o.plan.catchUps.filter((x: any) => x.on !== at(d)); o.plan.catchUps.push({ on: at(d), by: rnd(3) ? at(d + 1 + rnd(8)) : '' }); }
      s = run(d, txs, o);
      assert.ok(s.more >= -0.001 && s.more <= s.target + 0.001 && s.missed >= 0, `round ${i}, day ${d}`);
      const made = d < 20 ? [0, s.todo / 2, s.todo, s.todo + 15][rnd(4)] : s.todo;
      if (made > 0) txs.push(tx(d, 'income', made));
    }
    s = run(days, txs, o);
    const want = chosen ? 0 : 900 - s.waiting; // chosen amounts do not have to add up to the goal
    assert.ok(Math.abs(want) < 0.5 || want < 0, `round ${i} (${miss}, ${kind}) misses ${want}`); assert.ok(s.missed < 0.01, `round ${i} still owes ${s.missed}`);
  }
});
