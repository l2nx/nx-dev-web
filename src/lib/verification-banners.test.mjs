import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { bannerHref, bannerHtml, bannerSrc, isCode, parseFragment, parseManifest } from './verification-banners.mjs';

const CODE = '7c1e4b9a0f2d5e83b6a14c09d7e2f351';

const manifest = () => ({
  version: 1,
  langs: ['ru', 'en', 'uk', 'es'],
  categories: {
    vote: {
      target: 'vote',
      alt: {
        ru: 'Голосуйте за нас на L2NX.TOP',
        en: 'Vote for us on L2NX.TOP',
        uk: 'Голосуйте за нас на L2NX.TOP',
        es: 'Vota por nosotros en L2NX.TOP',
      },
    },
    top: {
      target: 'project',
      alt: { ru: 'Топ', en: 'Top "best" & <more>', uk: 'Топ', es: 'Top' },
    },
  },
  banners: [
    { category: 'vote', variant: 'narrow-button', theme: 'dark', width: 96, height: 34, recommended: true },
    { category: 'top', variant: 'wide', theme: 'light', width: 468, height: 60, extra: 'ignored' },
  ],
});

describe('parseManifest', () => {
  test('accepts a valid manifest and keeps unknown fields', () => {
    const parsed = parseManifest(manifest());
    assert.equal(parsed.banners.length, 2);
    assert.equal(parsed.banners[1].extra, 'ignored');
  });

  const rejects = (name, mutate, message) =>
    test(`rejects ${name}`, () => {
      const json = manifest();
      mutate(json);
      assert.throws(() => parseManifest(json), message);
    });

  rejects(
    'version other than 1',
    (json) => {
      json.version = 2;
    },
    /version must be 1/,
  );
  rejects(
    'an unknown language',
    (json) => {
      json.langs.push('de');
    },
    /unknown language "de"/,
  );
  rejects(
    'a target outside vote and project',
    (json) => {
      json.categories.top.target = 'home';
    },
    /category "top": target/,
  );
  rejects(
    'a category without alt for a language',
    (json) => {
      delete json.categories.vote.alt.uk;
    },
    /category "vote": no alt for "uk"/,
  );
  rejects(
    'a banner of an unknown category, naming the record',
    (json) => {
      json.banners[1].category = 'logo';
    },
    /banners\[1\] .*"logo".*unknown category/,
  );
  rejects(
    'an unknown theme',
    (json) => {
      json.banners[0].theme = 'blue';
    },
    /banners\[0\] .*theme/,
  );
  rejects(
    'non-integer sizes',
    (json) => {
      json.banners[0].width = 96.5;
    },
    /banners\[0\] .*width and height/,
  );
  rejects(
    'a bad variant',
    (json) => {
      json.banners[0].variant = '../x';
    },
    /banners\[0\] .*bad variant/,
  );
});

describe('bannerHref', () => {
  test('ru vote has no language prefix', () => {
    assert.equal(
      bannerHref({ lang: 'ru', target: 'vote', slug: 'myproject', code: CODE }),
      `https://l2nx.top/projects/myproject/vote?b=${CODE}`,
    );
  });
  test('en vote has the language prefix', () => {
    assert.equal(
      bannerHref({ lang: 'en', target: 'vote', slug: 'myproject', code: CODE }),
      `https://l2nx.top/en/projects/myproject/vote?b=${CODE}`,
    );
  });
  test('uk top links to the project page with the prefix', () => {
    assert.equal(
      bannerHref({ lang: 'uk', target: 'project', slug: 'myproject', code: CODE }),
      `https://l2nx.top/uk/projects/myproject?b=${CODE}`,
    );
  });
  test('ru logo links to the project page without the prefix', () => {
    assert.equal(
      bannerHref({ lang: 'ru', target: 'project', slug: 'myproject', code: CODE }),
      `https://l2nx.top/projects/myproject?b=${CODE}`,
    );
  });
});

describe('bannerHtml', () => {
  const json = parseManifest(manifest());

  test('builds the canonical three-line snippet', () => {
    assert.equal(
      bannerHtml({ manifest: json, banner: json.banners[0], lang: 'en', code: CODE, slug: 'myproject', ui: 'en' }),
      `<a href="https://l2nx.top/en/projects/myproject/vote?b=${CODE}" target="_blank" rel="noopener">\n` +
        '  <img src="https://static.l2nx.top/banners/en/vote/narrow-button/banner-dark.webp" width="96" height="34" alt="Vote for us on L2NX.TOP">\n' +
        '</a>',
    );
  });

  test('escapes alt as an attribute', () => {
    const html = bannerHtml({ manifest: json, banner: json.banners[1], lang: 'en', code: CODE, slug: 's', ui: 'en' });
    assert.match(html, / alt="Top &quot;best&quot; &amp; &lt;more&gt;">/);
  });

  test('puts ru placeholders when code and slug are missing', () => {
    const html = bannerHtml({ manifest: json, banner: json.banners[0], lang: 'ru', code: null, slug: null, ui: 'ru' });
    assert.match(html, /href="https:\/\/l2nx\.top\/projects\/<slug>\/vote\?b=<код>"/);
  });

  test('puts en placeholders when code and slug are missing', () => {
    const html = bannerHtml({ manifest: json, banner: json.banners[0], lang: 'ru', code: null, slug: null, ui: 'en' });
    assert.match(html, /href="https:\/\/l2nx\.top\/projects\/<slug>\/vote\?b=<code>"/);
  });

  test('bannerSrc points at the WebP of the banner language', () => {
    assert.equal(bannerSrc(json.banners[1], 'es'), 'https://static.l2nx.top/banners/es/top/wide/banner-light.webp');
  });
});

describe('isCode', () => {
  test('normalises case and surrounding spaces', () => {
    assert.equal(isCode(` ${CODE.toUpperCase()} `), CODE);
  });
  test('rejects 31 and 33 characters', () => {
    assert.equal(isCode(CODE.slice(1)), null);
    assert.equal(isCode(`${CODE}0`), null);
  });
  test('rejects non-hex characters', () => {
    assert.equal(isCode(`${CODE.slice(1)}g`), null);
  });
});

describe('parseFragment', () => {
  test('reads code and slug from the email link', () => {
    assert.deepEqual(parseFragment(`#code=${CODE}&slug=myproject`), { code: CODE, slug: 'myproject' });
  });
  test('keeps the raw code for the field', () => {
    assert.deepEqual(parseFragment(`#code=${CODE.toUpperCase()}`), { code: CODE.toUpperCase(), slug: null });
  });
  test('ignores a slug outside the tenant slug rule', () => {
    for (const slug of ['My-Project', '-x', 'x-', 'a_b', 'a'.repeat(64)]) {
      assert.equal(parseFragment(`#code=${CODE}&slug=${slug}`).slug, null, slug);
    }
    assert.equal(parseFragment(`#slug=${'a'.repeat(63)}`).slug, 'a'.repeat(63));
  });
  test('handles an empty fragment', () => {
    assert.deepEqual(parseFragment(''), { code: null, slug: null });
  });
});
