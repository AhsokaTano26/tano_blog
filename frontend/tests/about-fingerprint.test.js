/* eslint-disable @typescript-eslint/no-require-imports -- Node tests use the TypeScript loader. */
require('./dom-setup.js');
const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { act } = React;
const { createRoot } = require('react-dom/client');
const { api } = require('../src/lib/api.ts');
const About = require('../src/app/about/page.tsx').default;

async function mount(t, config) {
  t.mock.method(api, 'getAboutConfig', async () => ({ config }));
  t.mock.method(api, 'getPosts', async () => ({ total: 1 }));
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  t.after(async () => { await act(async () => root.unmount()); host.remove(); });
  await act(async () => root.render(React.createElement(About)));
  return host;
}

for (const value of [undefined, '', '   ', '0123456789ABCDEF', 'x'.repeat(40)]) {
  test('About does not substitute a fingerprint for ' + JSON.stringify(value), async t => {
    const host = await mount(t, { about_gpg_fingerprint: value, about_content: '**About**' });
    assert.doesNotMatch(host.textContent, /GPG|复制指纹/);
    assert.equal(host.querySelector('strong')?.textContent, 'About');
  });
}

test('a configured fingerprint can stand alone without contacts or About text', async t => {
  const host = await mount(t, { about_gpg_fingerprint: 'abcd'.repeat(10) });
  assert.match(host.textContent, /GPG 公钥指纹/);
  assert.doesNotMatch(host.textContent, /管理员还没有填写/);
});

for (const groups of [10, 16]) {
  test('About displays, collapses and copies a ' + groups * 4 + '-digit fingerprint between contacts and content', async t => {
    const expected = 'AB12'.repeat(groups);
    const host = await mount(t, {
      profile_contacts: JSON.stringify([{ type: 'email', value: 'test@example.org' }]),
      about_gpg_fingerprint: 'aB12 '.repeat(groups),
      about_content: '**About**',
    });
    const section = host.querySelector('nav + section');
    assert.equal(section?.nextElementSibling?.querySelector('strong')?.textContent, 'About');
    const toggle = section.querySelector('button[aria-expanded]');
    const value = document.getElementById(toggle.getAttribute('aria-controls'));
    assert.equal(toggle.getAttribute('aria-expanded'), 'true');
    assert.equal(value.textContent.trim().split(/\s+/).join(' '), expected.match(/.{4}/g).join(' '));
    await act(async () => toggle.click());
    assert.equal(toggle.getAttribute('aria-expanded'), 'false');
    assert.equal(value.hidden, true);
    assert.equal(section.querySelectorAll('button:not([hidden])').length, 1);
    await act(async () => toggle.click());
    assert.equal(value.hidden, false);

    let copied;
    const old = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async text => { copied = text; } } });
    t.after(() => { if (old) Object.defineProperty(navigator, 'clipboard', old); else delete navigator.clipboard; });
    const copy = [...section.querySelectorAll('button')].find(button => button.textContent === '复制指纹');
    await act(async () => copy.click());
    assert.equal(copied, expected);
    assert.match(section.textContent, /已复制/);
    navigator.clipboard.writeText = async () => { throw new Error('denied'); };
    await act(async () => copy.click());
    assert.doesNotMatch(section.textContent, /已复制/);
    assert.match(section.textContent, /手动复制/);
    assert.equal(window.getSelection().toString().replace(/\s/g, ''), expected);
    const manualCopy = new Event('copy', { bubbles: true, cancelable: true });
    const data = new Map();
    Object.defineProperty(manualCopy, 'clipboardData', { value: { setData: (type, text) => data.set(type, text) } });
    value.dispatchEvent(manualCopy);
    assert.equal(data.get('text/plain'), expected);
    assert.equal(manualCopy.defaultPrevented, true);
  });
}
