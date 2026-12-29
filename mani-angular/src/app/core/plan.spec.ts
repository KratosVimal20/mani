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
