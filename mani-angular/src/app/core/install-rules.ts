/** The plain rules behind the home screen suggestion, without anything from the browser, so they can be tested. */
export type Browser = { os: 'iphone' | 'android'; app: 'safari' | 'chrome' | 'other' };
export const WEEK = 7 * 24 * 3600 * 1000;

/** Which phone and browser this is, or null on a computer. iPads say they are a Mac, hence the second argument. */
export function browserOf(ua: string, ipad = false): Browser | null {
  if (ipad || /iPhone|iPad|iPod/.test(ua)) return { os: 'iphone', app: /CriOS/.test(ua) ? 'chrome' : /Version\/.*Safari/.test(ua) && !/FxiOS|EdgiOS|OPT\/|OPiOS|DuckDuckGo|GSA\//.test(ua) ? 'safari' : 'other' };
  if (/Android/.test(ua)) return { os: 'android', app: /Chrome\//.test(ua) && !/SamsungBrowser|EdgA|OPR\/|; wv\)|Firefox/.test(ua) ? 'chrome' : 'other' };
  return null;
}

export const mayAsk = (saved: string | null, now: number) => saved !== 'never' && !(Number(saved) > now);
