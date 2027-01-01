/** The plain rules behind the home screen suggestion, without anything from the browser, so they can be tested. */
export type Browser = { os: 'iphone' | 'android'; app: 'safari' | 'chrome' | 'other' };
/** Where Safari keeps Share: behind the page menu left of the address (iOS 27 and later), behind three dots right of it (iOS 26), or in plain sight (older, and iPads). */
export type SharePlace = 'menu' | 'dots' | 'bar';
export const WEEK = 7 * 24 * 3600 * 1000;

/** Which phone and browser this is, or null on a computer. iPads say they are a Mac, hence the second argument. */
export function browserOf(ua: string, ipad = false): Browser | null {
  if (ipad || /iPhone|iPad|iPod/.test(ua)) return { os: 'iphone', app: /CriOS/.test(ua) ? 'chrome' : /Version\/.*Safari/.test(ua) && !/FxiOS|EdgiOS|OPT\/|OPiOS|DuckDuckGo|GSA\//.test(ua) ? 'safari' : 'other' };
  if (/Android/.test(ua)) return { os: 'android', app: /Chrome\//.test(ua) && !/SamsungBrowser|EdgA|OPR\/|; wv\)|Firefox/.test(ua) ? 'chrome' : 'other' };
  return null;
}

/** Goes by Safari's own version: since iOS 26 iPhones no longer tell websites their real iOS version. Unknown means another app, so the newest Safari is the best guess. */
export function sharePlace(ua: string, ipad = false): SharePlace {
  if (ipad || /iPad/.test(ua)) return 'bar';
  const v = Number(/Version\/(\d+)/.exec(ua)?.[1] || 99);
  return v >= 27 ? 'menu' : v === 26 ? 'dots' : 'bar';
}

export const mayAsk = (saved: string | null, now: number) => saved !== 'never' && !(Number(saved) > now);
