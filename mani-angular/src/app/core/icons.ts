/* Phosphor Light icons (MIT), bundled in public/assets/phosphor. Icons are stored by name, e.g. "shopping-cart". */

export const ICONS = ['shopping-cart', 'shopping-bag', 'basket', 'storefront', 'hamburger', 'pizza', 'fork-knife', 'coffee', 'wine', 'beer-stein', 'ice-cream', 'cooking-pot', 'car', 'taxi', 'bus', 'train', 'airplane-tilt', 'gas-pump', 'bicycle', 'house', 'bed', 'couch', 'lightbulb', 'drop', 'flame', 'wifi-high', 'device-mobile', 'television', 'laptop', 'film-slate', 'game-controller', 'music-notes', 'headphones', 'ticket', 'heartbeat', 'pill', 'first-aid-kit', 'tooth', 'graduation-cap', 'book-open', 't-shirt', 'sneaker', 'handbag', 'gift', 'briefcase', 'money', 'coins', 'bank', 'credit-card', 'wallet', 'piggy-bank', 'chart-line-up', 'trend-up', 'receipt', 'paw-print', 'barbell', 'wrench', 'hammer', 'baby', 'scissors', 'flower-tulip', 'tree', 'plant', 'umbrella-simple', 'sun', 'diamond', 'shield-check', 'target', 'globe', 'camera', 'palette', 'confetti', 'hand-heart', 'users', 'calendar', 'percent', 'tag', 'star'];
export const GOAL_ICONS = ['umbrella-simple', 'house', 'car', 'laptop', 'graduation-cap', 'diamond', 'airplane-tilt', 'shield-check', 'gift', 'device-mobile', 'piggy-bank', 'target', 'baby', 'camera', 'heartbeat', 'bicycle', 'barbell', 'book-open', 'plant', 'star'];
export const WALLET_ICONS = ['wallet', 'money', 'bank', 'credit-card', 'piggy-bank', 'coins', 'chart-line-up', 'house', 'briefcase', 'handbag', 'diamond', 'globe'];

/* Old versions stored emoji; map them to icon names so saved data upgrades itself. */
const EMOJI_ICON: Record<string, string> = { '🛒': 'shopping-cart', '🍔': 'hamburger', '☕': 'coffee', '🚗': 'car', '🏠': 'house', '💡': 'lightbulb', '📱': 'device-mobile', '🎬': 'film-slate', '✈': 'airplane-tilt', '🏥': 'first-aid-kit', '🎓': 'graduation-cap', '👕': 't-shirt', '🎁': 'gift', '💼': 'briefcase', '💰': 'money', '📈': 'chart-line-up', '🐶': 'paw-print', '🏋': 'barbell', '🍷': 'wine', '🔧': 'wrench', '👶': 'baby', '💳': 'credit-card', '🏦': 'bank', '🧾': 'receipt', '💵': 'money', '👛': 'wallet', '🪙': 'coins', '🐷': 'piggy-bank', '🏖': 'umbrella-simple', '💻': 'laptop', '💍': 'diamond', '🛡': 'shield-check', '🎯': 'target' };
export const iconName = (v: unknown): string => /^[a-z0-9-]+$/.test(String(v || '')) ? String(v) : (EMOJI_ICON[String(v || '').replace(/️/g, '')] || 'tag');
/** CSS classes for an icon, for use in [class]. */
export const ico = (v: unknown) => `ph-light ph-${iconName(v)}`;

/* UI icon names used by the shell. */
const IC: Record<string, string> = { home: 'house', list: 'receipt', wallet: 'wallet', target: 'target', flow: 'chart-line-up', menu: 'text-align-left', bell: 'bell', plus: 'plus', in: 'arrow-down-left', out: 'arrow-up-right', swap: 'arrows-left-right', clock: 'clock-counter-clockwise', tag: 'tag', repeat: 'repeat', gear: 'gear-six', moon: 'moon', goal: 'piggy-bank', spark: 'sparkle', eye: 'eye', eyeOff: 'eye-slash', search: 'magnifying-glass', filter: 'sliders-horizontal', more: 'dots-three-vertical', edit: 'pencil-simple', stats: 'chart-bar', sun: 'sun', logout: 'sign-out', next: 'caret-right', down: 'download-simple', up: 'upload-simple', shield: 'shield-check', trash: 'trash' };
export const ic = (n: string) => `ph-light ph-${IC[n] || 'circle'}`;

/** Side navigation on desktops: [group title, [route, icon, label][]]. */
export const NAV: [string, [string, string, string][]][] = [
  ['', [['overview', 'home', 'Home'], ['transactions', 'list', 'Activity'], ['reports', 'stats', 'Analytics']]],
  ['Plan', [['budgets', 'target', 'Budgets'], ['goals', 'goal', 'Goals'], ['recurring', 'repeat', 'Recurring']]],
  ['Manage', [['wallets', 'wallet', 'Wallets'], ['categories', 'tag', 'Categories'], ['settings', 'gear', 'Settings']]]
];

/* Every icon in the bundled Phosphor Light stylesheet (falls back to the curated list). */
let all: string[] | undefined;
export function allIcons(): string[] {
  if (all) return all;
  try {
    const sheet = [...document.styleSheets].find(s => /phosphor/.test(s.href || ''));
    const text = [...(sheet!.cssRules as unknown as CSSStyleRule[])].map(r => r.selectorText || '').join(' ');
    all = [...new Set((text.match(/\.ph-light\.ph-[a-z0-9-]+/g) || []).map(s => s.slice(13)))].sort();
  } catch { all = []; }
  if (all.length < 50) all = [...ICONS];
  return all;
}

/* Friendly search words that are not literally in an icon's name. */
const ICON_WORDS: Record<string, string> = {
  food: 'fork-knife hamburger pizza cooking-pot bread cookie carrot ice-cream coffee bowl-food', grocer: 'shopping-cart basket shopping-bag storefront carrot', restaurant: 'fork-knife hamburger pizza wine',
  drink: 'wine beer-stein coffee martini cheers', car: 'car taxi gas-pump car-profile', transport: 'car bus train taxi bicycle motorcycle airplane-tilt subway boat', fuel: 'gas-pump', travel: 'airplane-tilt suitcase globe map-trifold compass',
  home: 'house house-line bed couch key lamp', rent: 'house key buildings', bill: 'lightbulb receipt drop wifi-high phone flame plug', utilit: 'lightbulb drop flame plug wifi-high',
  money: 'money coins wallet bank piggy-bank currency-dollar cash-register', cash: 'money coins wallet', salary: 'briefcase money bank hand-coins', income: 'trend-up money hand-coins briefcase', saving: 'piggy-bank vault coins target',
  invest: 'chart-line-up trend-up chart-pie-slice coins bank', health: 'heartbeat first-aid-kit pill stethoscope tooth heart', medic: 'pill first-aid-kit stethoscope syringe', fitness: 'barbell person-simple-run heartbeat bicycle', gym: 'barbell person-simple-run heartbeat', dumbbell: 'barbell',
  school: 'graduation-cap book-open backpack student pencil', educat: 'graduation-cap book-open student', kid: 'baby baby-carriage balloon horse', pet: 'paw-print dog cat bone fish',
  fun: 'film-slate game-controller music-notes ticket confetti popcorn headphones', movie: 'film-slate popcorn television ticket', game: 'game-controller dice-five', music: 'music-notes headphones guitar',
  shop: 'shopping-bag shopping-cart handbag t-shirt storefront sneaker', cloth: 't-shirt sneaker handbag dress pants', gift: 'gift confetti cake heart hand-heart', phone: 'device-mobile phone phone-call',
  work: 'briefcase laptop buildings suitcase-simple', tax: 'receipt percent bank scroll', insur: 'shield-check umbrella-simple shield', subscr: 'repeat calendar-check television play-circle',
  beauty: 'scissors sparkle flower-tulip hair-dryer', garden: 'plant tree flower-tulip leaf', holiday: 'umbrella-simple sun airplane-tilt beach-ball suitcase confetti', charity: 'hand-heart heart hand-coins'
};
export function searchIcons(q: string): string[] | null {
  const toks = q.toLowerCase().trim().split(/[\s-]+/).filter(Boolean);
  if (!toks.length) return null;
  const list = allIcons(), have = new Set(list), out: string[] = [];
  const add = (n: string) => { if (have.has(n) && !out.includes(n)) out.push(n); };
  const q1 = toks.join('');
  if (q1.length >= 3) Object.entries(ICON_WORDS).forEach(([k, v]) => { if (k.startsWith(q1) || q1.startsWith(k)) v.split(' ').forEach(add); });
  list.filter(n => toks.every(t => n.includes(t))).sort((a, b) => (+b.startsWith(toks[0]) - +a.startsWith(toks[0])) || a.length - b.length).forEach(add);
  return out;
}
