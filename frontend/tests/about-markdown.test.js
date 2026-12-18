/* eslint-disable @typescript-eslint/no-require-imports -- Node regression tests use the CommonJS TypeScript loader. */
require('./dom-setup.js');
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const React = require('react');
const { createRoot } = require('react-dom/client');
const { renderToStaticMarkup } = require('react-dom/server');
const AboutMarkdown = require('../src/components/AboutMarkdown.tsx').default;
const LegacyAboutMarkdown = require('../src/app/legacy/LegacyAboutMarkdown.tsx').default;
const card = fs.readFileSync(path.join(__dirname, 'fixtures/about-card.html'), 'utf8');

function render(content, Component = AboutMarkdown) {
  const container = document.createElement('div');
  container.innerHTML = renderToStaticMarkup(React.createElement(Component, { content }));
  return container;
}

for (const Component of [AboutMarkdown, LegacyAboutMarkdown]) {
  test(`${Component.name} keeps a tab-indented Gravatar card intact between Markdown blocks`, () => {
    const view = render('## Hello\n\n' + card + '\n**After**\n\n- [x] Done', Component);
    assert.equal(view.querySelector('h2#hello')?.textContent, 'Hello');
    assert.equal(view.querySelector(':scope > p strong')?.textContent, 'After');
    assert.equal(view.querySelector('input[type=checkbox]')?.disabled, true);
    assert.equal(view.querySelector('style, script, pre') === null, true);
    assert.doesNotMatch(view.textContent, /display: none|pastedScriptRan/);
    assert.match(view.querySelector('.gravatar-hovercard__header-image')?.getAttribute('style') || '', /2\.gravatar\.com.*29% 100% \/ 105% auto no-repeat/);
    assert.equal(view.querySelector('.gravatar-hovercard__profile-color')?.style.background, 'rgb(26, 26, 46)');
    const avatar = view.querySelector('img.gravatar-hovercard__avatar');
    assert.equal(avatar?.getAttribute('src'), '/aimi.webp?s=256&d=initials');
    assert.equal(avatar?.width, 104);
    const social = view.querySelector('[data-service-name=github]');
    assert.equal(social?.target, '_blank');
    assert.equal(social?.rel, 'noopener noreferrer nofollow');
    assert.equal(social?.querySelector('svg') === null, true);
    assert.equal(view.querySelector('.gravatar-hovercard__drawer-close svg')?.getAttribute('viewBox'), '0 0 24 24');
    assert.equal(view.querySelector('svg path')?.getAttribute('fill'), '#101517');
    assert.equal(view.querySelector('[data-drawer-name=contact]')?.hidden, true);
    assert.equal(view.querySelector('.gravatar-hovercard__drawer-item-link')?.href, 'mailto:hello@example.org');
  });
}

test('About filters unsafe markup, attributes, styles and URLs while keeping safe HTML and code examples', () => {
  const view = render([
    '<details open><summary>About</summary><mark>Safe</mark></details>',
    '<div class="gravatar-hovercard fixed" onclick="alert(1)" data-other="secret">',
    '<div class="gravatar-hovercard__profile-color" style="background: rgb(1,2,3);position:fixed"></div>',
    '<div class="gravatar-hovercard__header-image" style="background: url(https://gravatar.com.example.org/x) 0% 0% / 100% auto no-repeat;"></div>',
    '<div class="gravatar-hovercard__header-image" style="background: url(javascript:alert(1))"></div>',
    '<a href="jav&#x61;script:alert(1)" target="bad" rel="opener">unsafe</a>',
    '<img src="data:image/svg+xml,bad" onerror="bad()" srcset="bad">',
    '<button class="gravatar-hovercard__button" data-target-drawer="other" formaction="/bad">Bad</button>',
    '<svg onload="bad()"><use href="/bad"/><path d="M0 0Z" fill="url(https://example.org/bad)"/></svg>',
    '<iframe src="/bad">unsafe iframe</iframe><object>unsafe object</object><script>bad()</script></div>',
    '', '```html', card.trim(), '```',
  ].join('\n'));
  assert.equal(view.querySelector('details[open] mark')?.textContent, 'Safe');
  assert.equal(view.querySelector('script, style, iframe, object, use, .fixed, div[style], [onclick], [onload], [onerror], [data-other], [srcset], button, path[fill], a[href], img[src]') === null, true);
  assert.equal(view.querySelectorAll('.gravatar-hovercard').length, 1);
  assert.equal(view.querySelector('pre code')?.textContent, card);
  assert.doesNotMatch(view.textContent, /unsafe iframe|unsafe object|bad\(\)/);
});

test('contact controls are local to each card, support Escape and restore focus', async t => {
  const container = document.body.appendChild(document.createElement('div'));
  const root = createRoot(container);
  t.after(async () => {
    await React.act(async () => root.unmount());
    container.remove();
  });
  await React.act(async () => root.render(React.createElement(AboutMarkdown, { content: card + '\n' + card })));
  const drawers = container.querySelectorAll('.gravatar-hovercard__drawer');
  const button = container.querySelectorAll('.gravatar-hovercard__button')[1];
  const close = drawers[1].querySelector('button');
  assert.equal(button.getAttribute('aria-controls'), drawers[1].id);
  for (const action of [
    () => close.click(),
    () => drawers[1].querySelector('.gravatar-hovercard__drawer-backdrop').click(),
    () => close.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })),
  ]) {
    await React.act(async () => button.click());
    assert.equal(drawers[0].hidden, true);
    assert.equal(drawers[1].hidden, false);
    assert.equal(document.activeElement === close, true);
    await React.act(async () => { action(); });
    assert.equal(drawers[1].hidden, true);
    assert.equal(document.activeElement === button, true);
  }
});

test('about keeps Markdown links, footnotes, tables and legacy rich Markdown usable', () => {
  const view = render('[Blog](/posts) and a note[^one]\n\n| A | B |\n| - | - |\n| 1 | 2 |\n\n[^one]: Note.');
  assert.equal(view.querySelector('a[href="/posts"]')?.target, '_blank');
  assert.equal(view.querySelectorAll('table td').length, 2);
  const footnotes = view.querySelectorAll('[data-footnote-ref], [data-footnote-backref]');
  assert.equal(footnotes.length, 2);
  for (const link of footnotes) assert.equal(view.querySelector(link.hash) !== null, true, link.hash);
  const legacy = render('$x + y$\n\n> [!NOTE]\n> Example\n\n```js\nconst a = 2;\n```', LegacyAboutMarkdown);
  assert.equal(legacy.querySelectorAll('.katex, .markdown-alert-note, .hljs-keyword').length, 3);
});
