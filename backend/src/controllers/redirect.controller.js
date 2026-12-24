import { prisma } from '../lib/prisma.js';
import { asyncHandler, parseCookiesHeader } from '../lib/http.js';
import { extractClickMeta, isBot, recordClick } from '../lib/clickTracking.js';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function pageShell({ title, heading, body }) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${escapeHtml(title)}</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px; background: #F6F4FC; color: #2B2B2B; font-family: "Trebuchet MS", "Segoe UI", sans-serif; text-align: center; }
  main { width: 100%; max-width: 470px; padding: 40px 32px; border: 2px solid #2B2B2B; border-radius: 24px; background: #FEFDFF; box-shadow: 6px 6px 0 #8D75E8; }
  .mark { display: inline-flex; align-items: center; gap: 8px; margin-bottom: 20px; padding: 6px 14px 6px 8px; border-radius: 999px; background: #2B2B2B; color: #FFE45C; font-size: 13px; font-weight: 700; }
  .mark span { display: inline-grid; place-items: center; width: 24px; height: 24px; border-radius: 8px; background: #FFE45C; color: #2B2B2B; font-size: 14px; }
  h1 { margin: 0 0 10px; font-size: 30px; line-height: 1.08; letter-spacing: -0.02em; }
  p { margin: 0; color: #5C586E; font-size: 16px; line-height: 1.55; }
  p + p { margin-top: 10px; }
  .chip { display: inline-block; margin-top: 20px; padding: 6px 12px; border: 1.5px dashed #2B2B2B; border-radius: 10px; background: #FFF6CC; color: #2B2B2B; font-size: 13px; font-weight: 600; overflow-wrap: anywhere; }
</style>
</head>
<body>
<main>
  <div class="mark" aria-hidden="true"><span>S</span>Shortly</div>
  <h1>${escapeHtml(heading)}</h1>
  ${body}
</main>
</body>
</html>`;
}

function sendPage(res, status, payload) {
  res.status(status).type('html').set('Cache-Control', 'no-store').send(pageShell(payload));
}

export const resolveShortLink = asyncHandler(async (req, res) => {
  const rawSlug = String(req.params.slug || '').trim().toLowerCase();
  if (!rawSlug || rawSlug.length > 64) {
    sendPage(res, 404, {
      title: 'Link not found - Shortly',
      heading: 'Nothing lives at this address.',
      body: '<p>This is the Shortly link server. Double-check the address, or head back to the app to make your own short link.</p>',
    });
    return;
  }

  const link = await prisma.link.findUnique({ where: { slug: rawSlug } });

  if (!link) {
    sendPage(res, 404, {
      title: 'Link not found - Shortly',
      heading: 'Nothing lives at this address.',
      body: `<p>The short link <strong>/${escapeHtml(rawSlug)}</strong> does not exist. It may have been deleted or renamed.</p><p class="chip">Check the address for typos</p>`,
    });
    return;
  }

  if (!link.isActive) {
    sendPage(res, 410, {
      title: 'Link paused - Shortly',
      heading: 'This link is taking a break.',
      body: `<p>The owner paused <strong>/${escapeHtml(link.slug)}</strong>, so it is not redirecting right now. If you still need the page, ask them for an updated link.</p><p class="chip">Paused by its owner</p>`,
    });
    return;
  }

  const userAgent = req.get('user-agent') || '';
  if (!isBot(userAgent)) {
    try {
      const meta = extractClickMeta(req, userAgent);
      // Fire-and-forget so analytics never adds latency to the redirect.
      recordClick(link, meta);
    } catch (error) {
      console.error('[shortly] Click metadata failed:', error?.message || error);
    }
  }

  res.set('Cache-Control', 'no-store');
  res.redirect(302, link.longUrl);
});

export { pageShell, escapeHtml, parseCookiesHeader };
