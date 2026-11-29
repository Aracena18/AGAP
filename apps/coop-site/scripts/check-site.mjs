/* global document, window */
import { createServer } from 'node:http';
import { readFile, stat, mkdir } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import assert from 'node:assert/strict';
import { chromium, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const distDir = resolve('apps/coop-site/dist');
const shotDir = resolve('/tmp/dccpec-preview');
await mkdir(shotDir, { recursive: true });

const mimeTypes = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

const server = createServer(async (req, res) => {
  const urlPath = decodeURIComponent((req.url ?? '/').split('?')[0]);
  const cleanRel = urlPath.replace(/^\/+/, '');
  let target = resolve(distDir, cleanRel);
  if (!target.startsWith(distDir)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  const info = await stat(target).catch(() => null);
  if (info?.isDirectory()) target = join(target, 'index.html');
  else if (!info && !extname(target)) {
    const htmlCandidate = join(distDir, cleanRel, 'index.html');
    if (await stat(htmlCandidate).catch(() => null)) target = htmlCandidate;
  }
  const data = await readFile(target).catch(() => null);
  if (!data) {
    const notFound = await readFile(join(distDir, '404.html'));
    res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' });
    res.end(notFound);
    return;
  }
  res.writeHead(200, { 'content-type': mimeTypes[extname(target)] ?? 'application/octet-stream' });
  res.end(data);
});

await new Promise((r) => server.listen(0, '127.0.0.1', r));
const addr = server.address();
const baseUrl = `http://127.0.0.1:${addr.port}`;

const browser = await chromium.launch();
try {
  const pageErrors = [];
  const consoleErrors = [];
  const apiRequests = [];
  const failedResponses = [];

  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await context.newPage();
  page.on('pageerror', (e) => pageErrors.push(e.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('request', (req) => {
    if (req.url().includes('/api/')) apiRequests.push(req.url());
  });
  page.on('response', (res) => {
    if (res.status() >= 400 && !res.url().endsWith('/nonexistent')) {
      failedResponses.push(`${res.status()} ${res.url()}`);
    }
  });

  const routes = ['/', '/membership/', '/privacy/'];
  for (const route of routes) {
    for (const width of [1366, 768, 320]) {
      await page.setViewportSize({ width, height: 768 });
      await page.goto(`${baseUrl}${route}`, { waitUntil: 'networkidle' });

      const noOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
      assert(noOverflow, `Horizontal overflow detected on ${route} at ${width}px`);

      const brokenImgs = await page.evaluate(() =>
        Array.from(document.querySelectorAll('img')).filter((img) => img.loading !== 'lazy' && (!img.complete || img.naturalWidth === 0)).map((i) => i.src),
      );
      assert.deepEqual(brokenImgs, [], `Broken eager images on ${route}: ${brokenImgs}`);

      const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
      assert.deepEqual(axe.violations, [], `Accessibility violations on ${route} at ${width}px: ${JSON.stringify(axe.violations, null, 2)}`);
    }
  }

  // Capture review screenshots
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(shotDir, 'home-1366.png'), fullPage: true });
  await page.screenshot({ path: join(shotDir, 'home-1366-header.png'), clip: { x: 0, y: 0, width: 1366, height: 120 } });
  await page.locator('#about').scrollIntoViewIfNeeded();
  await page.locator('#about').screenshot({ path: join(shotDir, 'about-1366.png') });

  // Test FAQ <details> interaction on Home
  const faq = page.locator('#faq details').first();
  await faq.locator('summary').click();
  assert.equal(await faq.getAttribute('open'), '');

  // Test Scrollspy transitions active state cleanly from Home -> Services -> Contact
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  const homeNav = page.locator('#site-menu a[href="#home"]');
  const servicesNav = page.locator('#site-menu a[href="#services"]');
  const contactNav = page.locator('#site-menu a[href="#contact"]');
  await expect(homeNav).toHaveAttribute('aria-current', 'page');

  await servicesNav.click();
  await expect(servicesNav).toHaveAttribute('aria-current', 'location');
  await expect(homeNav).not.toHaveAttribute('aria-current', /./);

  await contactNav.click();
  await expect(contactNav).toHaveAttribute('aria-current', 'location');
  await expect(servicesNav).not.toHaveAttribute('aria-current', /./);

  await page.goto(`${baseUrl}/membership/`, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(shotDir, 'membership-1366.png'), fullPage: true });

  // Test mobile menu popover interaction & capture mobile screenshot
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${baseUrl}/`, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(shotDir, 'home-390.png'), fullPage: true });
  await page.locator('#about').scrollIntoViewIfNeeded();
  await page.locator('#about').screenshot({ path: join(shotDir, 'about-390.png') });
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));

  const menuBtn = page.getByRole('button', { name: 'Menu' });
  await menuBtn.click();
  await expect(menuBtn).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('#site-menu')).toBeVisible();
  await page.waitForFunction(() => window.getComputedStyle(document.querySelector('#site-menu')).opacity === '1');
  await page.screenshot({ path: join(shotDir, 'home-390-menu.png') });
  await page.keyboard.press('Escape');
  await expect(menuBtn).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('#site-menu')).toBeHidden();

  // Verify 404 route on a separate page so intentional 404 status doesn't pollute valid-route console errors
  const notFoundPage = await context.newPage();
  const res404 = await notFoundPage.goto(`${baseUrl}/nonexistent`);
  assert.equal(res404?.status(), 404);
  assert(await notFoundPage.getByRole('heading', { name: /couldn’t find/i }).isVisible());
  await notFoundPage.close();

  // Verify static HTML readability without JS
  const noJsCtx = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1366, height: 768 } });
  const noJsPage = await noJsCtx.newPage();
  await noJsPage.goto(`${baseUrl}/`);
  assert(await noJsPage.getByRole('heading', { name: /Where better tomorrow begins/i }).isVisible());
  assert(await noJsPage.locator('main a[href="https://www.agap.software/#/member"]').first().isVisible());
  await noJsPage.getByRole('button', { name: 'Menu' }).click();
  await expect(noJsPage.locator('#site-menu')).toBeVisible();
  await noJsCtx.close();

  assert.deepEqual(pageErrors, [], `Page errors: ${pageErrors}`);
  assert.deepEqual(consoleErrors, [], `Console errors: ${consoleErrors}`);
  assert.deepEqual(apiRequests, [], `Unexpected /api requests: ${apiRequests}`);
  assert.deepEqual(failedResponses, [], `Failed HTTP responses: ${failedResponses}`);

  console.log('PASS: @agap/coop-site static build, no-JS HTML, WCAG 2.2 AA, 320/768/1366 reflow, 404, popover, and FAQ checks passed.');
  console.log(`Screenshots written to ${shotDir}`);
} finally {
  await browser.close();
  server.close();
}
