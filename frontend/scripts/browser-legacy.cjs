'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { OUT } = require('./browser-environment.cjs');
const { expect } = require('@playwright/test');
const { navigateAdmin } = require('./browser-admin-controls.cjs');

const testFingerprint = '0123 4567 89ab cdef 0123 4567 89ab cdef 0123 4567';

async function verifyAboutFingerprint(visitor, engine, mobile) {
  const section = visitor.getByRole('region', { name: 'GPG 公钥指纹' });
  const toggle = section.getByRole('button', { name: 'GPG 公钥指纹' });
  const copy = section.getByRole('button', { name: '复制指纹' });
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(section).toContainText(testFingerprint.toUpperCase());
  for (const viewport of [mobile, { width: 1280, height: 900 }]) {
    await visitor.setViewportSize(viewport);
    await visitor.waitForLoadState('networkidle');
    await section.evaluate(element => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await expect(copy).toBeVisible();
    assert.ok(await visitor.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    await visitor.screenshot({ path: path.join(OUT, `${engine}-about-${viewport.width}-fingerprint.png`), animations: 'disabled' });
  }
  await toggle.click();
  await expect(copy).toBeHidden();
  await toggle.press('Enter');
  await expect(copy).toBeVisible();
  await visitor.setViewportSize(mobile);
}

async function verifyAboutCard(visitor, site) {
  const engine = visitor.context().browser().browserType().name();
  const mobile = visitor.viewportSize();
  const errors = [];
  const log = message => {
    if (['error', 'warning'].includes(message.type())) errors.push(message.text().slice(0, 180));
  };
  visitor.on('console', log);
  // Supply a local cover without allowing a request to the real Gravatar service.
  const cover = 'https://2.gravatar.com/userimage/12/cover?size=1024';
  await visitor.route(cover, route => route.fulfill({ path: path.join(__dirname, '../public/legacy-jinshanling.webp') }));
  for (const [route, viewport] of [['/about', mobile], ['/legacy/about', { width: 1280, height: 900 }]]) {
    // Resize after navigating. Switching the modern header to desktop starts
    // prefetch requests that would be interrupted by the following navigation.
    await visitor.goto(site + route);
    await visitor.setViewportSize(viewport);
    await visitor.waitForLoadState('networkidle');
    await expect(visitor).toHaveURL(site + route);
    await expect(visitor).toHaveTitle(/朝花夕拾录/);
    await expect(visitor.locator('nextjs-portal, [data-nextjs-dialog]')).toHaveCount(0);
    if (route === '/about') await verifyAboutFingerprint(visitor, engine, mobile);
    else await expect(visitor.getByText('GPG 公钥指纹')).toHaveCount(0);
    const card = visitor.locator('.gravatar-hovercard');
    await expect(card.locator('.gravatar-hovercard__name')).toHaveText('Tano');
    await expect(card.locator('.gravatar-hovercard__header-image')).toHaveCSS('background-image', /gravatar/);
    await expect(card.locator('script, style, pre')).toHaveCount(0);
    assert.equal(await visitor.evaluate(() => !!window.pastedScriptRan), false);
    assert.ok(await visitor.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
    const open = card.getByRole('button', { name: 'Contact', exact: true });
    const email = card.getByRole('link', { name: 'hello@example.org' });
    await expect(email).toBeHidden();
    const capture = state => card.screenshot({ path: path.join(OUT, `${engine}-about-${viewport.width}-${state}.png`), animations: 'disabled' });
    await card.evaluate(element => element.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await capture('card');
    await card.evaluate(element => element.scrollIntoView({ block: 'end', behavior: 'instant' }));
    await open.click();
    await expect(email).toHaveAttribute('href', 'mailto:hello@example.org');
    const close = card.getByRole('button', { name: '关闭联系方式' });
    await expect(close).toBeFocused();
    if (route === '/about') {
      await expect.poll(() => card.evaluate(element => window.innerHeight - element.getBoundingClientRect().bottom)).toBeGreaterThan(72);
    }
    await capture('contact');
    await visitor.keyboard.press('Escape');
    await expect(open).toBeFocused();
    await open.click();
    await close.click();
    await expect(email).toBeHidden();
    await open.click();
    await card.locator('.gravatar-hovercard__drawer-backdrop').click({ position: { x: 20, y: 20 } });
    await expect(open).toHaveAttribute('aria-expanded', 'false');
  }
  await visitor.unroute(cover);
  visitor.off('console', log);
  await visitor.setViewportSize(mobile);
  assert.deepEqual(errors, []);
}

async function verifyLegacyPortal(admin, visitor, site, articleSlug, protectedSlug, adminPassword) {
  const legacy = visitor.getByTestId('legacy-shell');
  await visitor.bringToFront();
  await visitor.goto(site);
  await expect(visitor.locator('[data-site-footer]')).toBeVisible();
  await visitor.waitForLoadState('networkidle');
  await expect(visitor.getByRole('link', { name: '旧版入口', exact: true })).toHaveCount(0);
  for (const path of ['/legacy', '/legacy/archive', '/legacy/login', `/legacy/posts/${articleSlug}`]) {
    const response = await visitor.request.get(site + path);
    assert.equal(response.status(), 404);
    assert.doesNotMatch(await response.text(), /data-testid="legacy-shell"/);
  }

  async function setAvailability(settingsPage, enabled) {
    await settingsPage.bringToFront();
    await navigateAdmin(settingsPage, site, '/admin/settings');
    const fingerprint = settingsPage.getByLabel('GPG 公钥指纹', { exact: true });
    await expect(fingerprint).toHaveValue(enabled ? '' : testFingerprint.replaceAll(' ', '').toUpperCase());
    await fingerprint.fill(enabled ? testFingerprint : '');
    const card = fs.readFileSync(path.join(__dirname, '../tests/fixtures/about-card.html'), 'utf8');
    await settingsPage.getByLabel('关于页面', { exact: true }).fill(enabled ? '**About**\n\n' + card : '');
    await settingsPage.getByRole('button', { name: '外观设置', exact: true }).click();
    const toggle = settingsPage.getByRole('checkbox', { name: '开放旧版界面', exact: true });
    const save = settingsPage.getByRole('button', { name: '保存设置', exact: true });
    await expect(toggle).toBeChecked({ checked: !enabled });
    await toggle.setChecked(enabled);
    const saved = settingsPage.waitForResponse(response => response.request().method() === 'PUT'
      && new URL(response.url()).pathname === '/api/v1/admin/config' && response.ok());
    await save.click();
    await saved;
    await expect(settingsPage.getByText('设置已保存', { exact: true })).toBeVisible();
  }

  await setAvailability(admin, true);
  // Release the editor tab before WebKit starts the portal and login flows.
  // The session from the legacy login will switch the portal off again.
  await admin.waitForLoadState('networkidle');
  await admin.close();
  await visitor.bringToFront();
  await visitor.evaluate(() => window.dispatchEvent(new Event('focus')));
  await visitor.getByRole('link', { name: '旧版入口', exact: true }).click();
  await expect(legacy).toBeVisible();
  await expect(visitor.getByRole('heading', { name: '最新文章', exact: true })).toBeVisible();
  await expect(visitor.locator('[data-site-footer]')).toHaveCount(0);
  const notice = visitor.getByRole('group', { name: '旧版发布提示', exact: true });
  const releaseLink = notice.getByRole('link', { name: '旧版门户上线', exact: true });
  await expect(releaseLink).toHaveAttribute('href', '/legacy/about#legacy-edition');
  await expect(notice.getByRole('button')).toHaveCount(0);
  await releaseLink.focus();
  await expect(releaseLink).toHaveCSS('animation-play-state', 'paused');
  await releaseLink.blur();

  const keyword = visitor.getByRole('textbox', { name: '搜索文章', exact: true });
  await keyword.fill('Protected browser article');
  await visitor.getByRole('button', { name: '搜索', exact: true }).click();
  await expect(visitor.getByRole('heading', { name: '文章检索', exact: true })).toBeVisible();
  await visitor.locator(`a[href="/legacy/posts/${protectedSlug}"]`).click();
  const password = visitor.getByLabel('请输入文章密码');
  await expect(password).toBeVisible();
  await expect(visitor.getByText('UNLOCKED-BROWSER-BODY', { exact: true })).toHaveCount(0);
  await visitor.waitForLoadState('networkidle');
  await password.fill('browser-secret');
  await visitor.getByRole('button', { name: '阅读文章', exact: true }).click();
  await expect(visitor.getByText('UNLOCKED-BROWSER-BODY', { exact: true })).toBeVisible();
  assert.ok(await visitor.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));

  await verifyAboutCard(visitor, site);
  const login = await visitor.context().newPage();
  try {
    await login.bringToFront();
    await login.goto(site + '/legacy/login');
    await expect(login.getByRole('heading', { name: '用户登录', exact: true })).toBeVisible();
    await login.waitForLoadState('networkidle');
    await login.getByLabel('用户名或邮箱', { exact: true }).fill('admin');
    await login.getByLabel('密码', { exact: true }).fill(adminPassword);
    await login.getByRole('button', { name: '登录', exact: true }).click();
    await login.waitForURL(site + '/admin');
    await expect(login.locator('a[href="/admin/posts"]:visible').first()).toBeVisible({ timeout: 15000 });
    await login.waitForLoadState('networkidle');
    await login.getByRole('button', { name: '打开导航', exact: true }).click();
    await setAvailability(login, false);
    await login.waitForLoadState('networkidle');
  } finally {
    await login.close();
  }

  await visitor.bringToFront();
  await visitor.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(legacy).toHaveCount(0);
  await expect(visitor.getByRole('heading', { name: '页面不见了', exact: true })).toBeVisible();
  for (const path of ['/legacy', '/legacy/posts', '/legacy/archive', '/legacy/gallery', '/legacy/links', '/legacy/about', '/legacy/login', `/legacy/posts/${articleSlug}`]) {
    assert.equal((await visitor.request.get(site + path)).status(), 404);
  }
  await visitor.goto(site);
  await visitor.waitForLoadState('networkidle');
  await expect(visitor.getByRole('link', { name: '旧版入口', exact: true })).toHaveCount(0);
  await visitor.goto(site + '/about');
  await expect(visitor.getByRole('navigation', { name: '联系我' })).toBeVisible();
  await expect(visitor.getByText('GPG 公钥指纹')).toHaveCount(0);
}

module.exports = { verifyLegacyPortal };
