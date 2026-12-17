// The snippet must stay byte-identical to the one in the verification email.

export const MANIFEST_URL = 'https://static.l2nx.top/banners/banners.json';

const BANNERS_BASE = 'https://static.l2nx.top/banners';
const TOP_BASE = 'https://l2nx.top';
const LANGS = ['ru', 'en', 'uk', 'es'];
const TARGETS = ['vote', 'project'];
const THEMES = ['dark', 'light'];
const VARIANT = /^[a-z0-9-]+$/;
const CODE = /^[0-9a-f]{32}$/;
// Tenant slug rule of the platform.
const SLUG = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/;
const SLUG_MAX = 63;

const PLACEHOLDERS = {
  en: { code: '<code>', slug: '<slug>' },
  ru: { code: '<код>', slug: '<slug>' },
};

/**
 * @typedef {'ru' | 'en' | 'uk' | 'es'} BannerLang
 * @typedef {{ target: 'vote' | 'project', alt: Record<string, string> }} BannerCategory
 * @typedef {{ category: string, variant: string, theme: 'dark' | 'light', width: number, height: number, recommended?: boolean }} Banner
 * @typedef {{ version: 1, langs: BannerLang[], categories: Record<string, BannerCategory>, banners: Banner[] }} Manifest
 */

const isPositiveInt = (value) => Number.isInteger(value) && value > 0;

/** @returns {Manifest} */
export function parseManifest(json) {
  const fail = (reason) => {
    throw new Error(`Invalid banner manifest ${MANIFEST_URL}: ${reason}`);
  };
  if (json?.version !== 1) fail(`version must be 1, got ${JSON.stringify(json?.version)}`);
  const { langs, categories, banners } = json;
  if (!Array.isArray(langs) || langs.length === 0) fail('langs must be a non-empty array');
  for (const lang of langs) if (!LANGS.includes(lang)) fail(`unknown language "${lang}"`);
  if (categories === null || typeof categories !== 'object') fail('categories must be an object');
  for (const [name, category] of Object.entries(categories)) {
    if (!TARGETS.includes(category?.target)) fail(`category "${name}": target must be one of ${TARGETS.join(', ')}`);
    for (const lang of langs) {
      if (typeof category.alt?.[lang] !== 'string' || category.alt[lang] === '') {
        fail(`category "${name}": no alt for "${lang}"`);
      }
    }
  }
  if (!Array.isArray(banners) || banners.length === 0) fail('banners must be a non-empty array');
  banners.forEach((banner, index) => {
    const record = `banners[${index}] ${JSON.stringify(banner)}`;
    if (!Object.hasOwn(categories, banner?.category)) fail(`${record}: unknown category`);
    if (typeof banner.variant !== 'string' || !VARIANT.test(banner.variant)) fail(`${record}: bad variant`);
    if (!THEMES.includes(banner.theme)) fail(`${record}: theme must be one of ${THEMES.join(', ')}`);
    if (!isPositiveInt(banner.width) || !isPositiveInt(banner.height)) {
      fail(`${record}: width and height must be positive integers`);
    }
  });
  return json;
}

/** @type {Promise<Manifest> | undefined} */
let manifestPromise;

/**
 * One fetch per build: the en and ru pages share it.
 * @returns {Promise<Manifest>}
 */
export function loadManifest() {
  manifestPromise ??= fetchManifest().then(parseManifest, (cause) => {
    throw new Error(`Banner manifest ${MANIFEST_URL}: ${cause.message}`, { cause });
  });
  return manifestPromise;
}

async function fetchManifest() {
  // A host that accepts the connection and never answers would otherwise hold the build for minutes.
  const response = await fetch(MANIFEST_URL, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

export function bannerSrc(banner, lang) {
  return `${BANNERS_BASE}/${lang}/${banner.category}/${banner.variant}/banner-${banner.theme}.webp`;
}

/** `ru` is the storefront's default locale and has no prefix. */
export function bannerHref({ lang, target, slug, code }) {
  const prefix = lang === 'ru' ? '' : `/${lang}`;
  const page = target === 'vote' ? '/vote' : '';
  return `${TOP_BASE}${prefix}/projects/${slug}${page}?b=${code}`;
}

const escapeAttribute = (value) =>
  value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/** `code` / `slug` null → the placeholder in the `ui` language of the page. */
export function bannerHtml({ manifest, banner, lang, code, slug, ui }) {
  const category = manifest.categories[banner.category];
  const href = bannerHref({
    lang,
    target: category.target,
    slug: slug ?? PLACEHOLDERS[ui].slug,
    code: code ?? PLACEHOLDERS[ui].code,
  });
  return [
    `<a href="${href}" target="_blank" rel="noopener">`,
    `  <img src="${bannerSrc(banner, lang)}" width="${banner.width}" height="${banner.height}" alt="${escapeAttribute(category.alt[lang])}">`,
    '</a>',
  ].join('\n');
}

/** Normalised code, or null when it is not 32 hex characters. */
export function isCode(value) {
  const code = value.trim().toLowerCase();
  return CODE.test(code) ? code : null;
}

/** Reads `#code=…&slug=…`; the code is returned raw (the component normalises it), an invalid slug is dropped. */
export function parseFragment(hash) {
  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const slug = params.get('slug');
  return {
    code: params.get('code'),
    slug: slug !== null && slug.length <= SLUG_MAX && SLUG.test(slug) ? slug : null,
  };
}
