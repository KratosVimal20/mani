import test from 'node:test';
import assert from 'node:assert/strict';
import { WEEK, browserOf, mayAsk, sharePlace } from './install-rules.ts';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ', ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) ';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15';

test('each phone browser gets its own steps, computers get none', () => {
  const is = (ua: string, os: string, app: string, ipad = false) => assert.deepEqual(browserOf(ua, ipad), { os, app });
  is(IPHONE + 'Version/26.0 Mobile/15E148 Safari/604.1', 'iphone', 'safari');
  is(IPHONE + 'CriOS/143.0.0.0 Mobile/15E148 Safari/604.1', 'iphone', 'chrome');
  is(IPHONE + 'FxiOS/140.0 Mobile/15E148 Safari/605.1.15', 'iphone', 'other');
  is(IPHONE + 'Mobile/15E148 Instagram 400.0', 'iphone', 'other');
  is(MAC, 'iphone', 'safari', true);
  is(ANDROID + 'Chrome/143.0.0.0 Mobile Safari/537.36', 'android', 'chrome');
  is(ANDROID + 'SamsungBrowser/29.0 Chrome/136.0.0.0 Mobile Safari/537.36', 'android', 'other');
  is('Mozilla/5.0 (Android 15; Mobile; rv:140.0) Gecko/140.0 Firefox/140.0', 'android', 'other');
  assert.equal(browserOf(MAC), null);
  assert.equal(browserOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36'), null);
});

test('the steps start where this Safari keeps Share', () => {
  const safari = (v: string) => IPHONE + `Version/${v} Mobile/15E148 Safari/604.1`;
  assert.equal(sharePlace(safari('27.1')), 'menu');
  assert.equal(sharePlace(safari('28.0')), 'menu');
  assert.equal(sharePlace(safari('26.3')), 'dots');
  assert.equal(sharePlace(safari('18.6')), 'bar');
  assert.equal(sharePlace(MAC, true), 'bar');
  assert.equal(sharePlace(IPHONE + 'Mobile/15E148 Instagram 400.0'), 'menu');
});

test('"Not now" waits a week, "Don’t ask again" is forever', () => {
  const now = 1_800_000_000_000, later = String(now + WEEK);
  assert.equal(mayAsk(null, now), true);
  assert.equal(mayAsk(later, now + WEEK - 1), false);
  assert.equal(mayAsk(later, now + WEEK), true);
  assert.equal(mayAsk('never', now + 100 * WEEK), false);
});
