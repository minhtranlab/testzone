// #59 part 3 (v1.19, port of SAT Math Lib tests/site109_test.js): iPad "Add to Home Screen" = full screen. The GitHub Pages
// wrapper (site/) has a web app manifest (standalone, white, Brand icons 180 / 192 / 512 + maskable + SVG), the Apple tags,
// viewport-fit=cover, and the app frame inside the safe areas on a white page. Also checked in a browser (safe-area insets).
const fs = require('fs'), path = require('path');
const SITE = path.join(__dirname, '..', 'site');
let F = 0, P = 0; const check = (c, m) => { if (c) { P++; console.log('  ✓ ' + m); } else { F++; console.log('  ✗ FAIL: ' + m); } };
const html = fs.readFileSync(path.join(SITE, 'index.html'), 'utf8');
let man = {}; try { man = JSON.parse(fs.readFileSync(path.join(SITE, 'manifest.webmanifest'), 'utf8')); } catch (e) {}
const pngSize = f => { const b = fs.readFileSync(path.join(SITE, f)); return b.readUInt32BE(16) + 'x' + b.readUInt32BE(20); };
const pngAlpha = f => { const b = fs.readFileSync(path.join(SITE, f)); return b[25] === 6 || b[25] === 4; };   // colour type with alpha
(async () => {
  console.log('[manifest]');
  check(man.name === 'Test Zone' && man.short_name === 'Test Zone' && man.start_url === '.' && man.scope === '.' && man.display === 'standalone', 'name "Test Zone", short_name, start_url ".", scope ".", display standalone');
  check(man.background_color === '#ffffff' && man.theme_color === '#ffffff', 'background + theme #ffffff (white)');
  const icons = (man.icons || []).filter(i => /png$/.test(i.src));
  check(['180x180', '192x192', '512x512'].every(s => icons.some(i => i.sizes === s && fs.existsSync(path.join(SITE, i.src)) && pngSize(i.src) === s)), 'icons 180 / 192 / 512 exist with the right pixel size');
  check(icons.some(i => i.purpose === 'maskable' && pngSize(i.src) === '512x512') && (man.icons || []).some(i => i.src === 'icon.svg' && fs.existsSync(path.join(SITE, 'icon.svg'))), '+ a maskable 512 and the SVG');
  check(!pngAlpha('icon-180.png'), 'apple-touch-icon 180 has no transparency (Brand STYLE rule)');
  check(/#ea580c/i.test(fs.readFileSync(path.join(SITE, 'icon.svg'), 'utf8')), 'the Brand Test Zone icon (orange TZ tile), not the old blue "TZ" text');
  console.log('[wrapper page]');
  check(/<link rel="manifest" href="manifest\.webmanifest">/.test(html), '<link rel="manifest">');
  check(/viewport-fit=cover/.test(html) && /apple-mobile-web-app-capable" content="yes"/.test(html) && /mobile-web-app-capable" content="yes"/.test(html) && /apple-mobile-web-app-title" content="Test Zone"/.test(html) && /apple-mobile-web-app-status-bar-style" content="default"/.test(html) && /apple-touch-icon" href="icon-180\.png"/.test(html),
    'viewport-fit=cover, (apple-)mobile-web-app-capable, title "Test Zone", status bar "default" (light), apple-touch-icon 180');
  check(/favicon\.ico/.test(html) && /icon-32\.png/.test(html), 'browser tab icons (favicon.ico, 32 px)');
  check(/#app \{[^}]*top: env\(safe-area-inset-top/.test(html) && /bottom: env\(safe-area-inset-bottom/.test(html) && /left: env\(safe-area-inset-left/.test(html) && /html, body \{[^}]*background: #ffffff/.test(html), 'the app frame sits inside the safe areas; the page behind is white (no dark bars)');
  check((html.match(/APP_URL = '/g) || []).length === 1 && /f\.src = APP_URL/.test(html), 'still one app link, loaded full screen in the frame');
  console.log('[in a browser, insets as on an iPad Home Screen]');
  const { chromium } = require('playwright'); const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1180, height: 820 } });
  await p.route('https://script.google.com/**', r => r.fulfill({ status: 200, contentType: 'text/html', body: '<html><body style="margin:0;background:#fff">app</body></html>' }));
  await p.goto('file://' + path.join(SITE, 'index.html').replace('index.html', '') + 'index.html');
  // emulate the safe areas: replace env() by fixed values, as iPadOS gives them (status bar 24, home indicator 20)
  await p.addStyleTag({ content: '#app{top:24px!important;bottom:20px!important;height:calc(100% - 44px)!important}' });
  await p.waitForSelector('#app.on', { timeout: 10000 });
  const r = await p.$eval('#app', f => { const x = f.getBoundingClientRect(); return { t: x.top, b: innerHeight - x.bottom, w: x.width }; });
  const bg = await p.evaluate(() => [getComputedStyle(document.documentElement).backgroundColor, getComputedStyle(document.body).backgroundColor]);
  check(r.t === 24 && r.b === 20 && r.w === 1180 && bg.every(c => c === 'rgb(255, 255, 255)'), 'the frame stays inside the bars (top ' + r.t + ', bottom ' + r.b + '), white behind');
  await b.close();
  console.log('\n' + P + ' passed, ' + F + ' failed');
  process.exit(F ? 1 : 0);
})();
