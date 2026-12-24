import { HttpError } from '../lib/http.js';
import { env } from '../config/env.js';

export function apiNotFound(req, res) {
  res.status(404).json({
    error: { code: 'NOT_FOUND', message: 'That API route does not exist.' },
  });
}

export function pageNotFound(req, res) {
  const accept = req.get('accept') || '';
  if (req.method === 'GET' && accept.includes('text/html')) {
    res.status(404).type('html').send(notFoundHtml());
    return;
  }
  res.status(404).json({
    error: { code: 'NOT_FOUND', message: 'That page does not exist on this server.' },
  });
}

export function notFoundHandler(req, res) {
  if (req.path.startsWith('/api/')) {
    apiNotFound(req, res);
    return;
  }
  pageNotFound(req, res);
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    next(error);
    return;
  }

  if (error instanceof HttpError) {
    const payload = { error: { code: error.code, message: error.message } };
    if (error.details) payload.error.details = error.details;
    res.status(error.status).json(payload);
    return;
  }

  if (error?.type === 'entity.parse.failed') {
    res.status(400).json({
      error: { code: 'INVALID_JSON', message: 'The request body could not be read. Send valid JSON.' },
    });
    return;
  }

  if (error?.type === 'entity.too.large') {
    res.status(413).json({
      error: { code: 'PAYLOAD_TOO_LARGE', message: 'That request is too large to process.' },
    });
    return;
  }

  if (error?.code === 'P2002') {
    res.status(409).json({
      error: { code: 'CONFLICT', message: 'That value is already in use. Try a different one.' },
    });
    return;
  }

  if (!env.isProd) {
    console.error('[shortly] Unhandled error:', error);
  } else {
    console.error('[shortly] Unhandled error:', error?.message || error);
  }

  res.status(500).json({
    error: { code: 'INTERNAL_ERROR', message: 'Something went wrong on our side. Try again in a moment.' },
  });
}

function notFoundHtml() {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Page not found · Shortly</title>
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #F6F4FC; color: #2B2B2B; font-family: "Trebuchet MS", sans-serif; text-align: center; padding: 24px; }
  main { max-width: 460px; padding: 36px 28px; border: 2px solid #2B2B2B; border-radius: 24px; background: #FEFDFF; box-shadow: 6px 6px 0 #8D75E8; }
  h1 { margin: 0 0 8px; font-size: 2rem; line-height: 1.05; }
  p { margin: 0; color: #5C586E; line-height: 1.55; }
</style>
</head>
<body>
<main>
  <h1>Nothing lives at this address.</h1>
  <p>This is the Shortly link server. Short links look like <strong>go.domain.com/your-word</strong>. Check the address or head back to the app.</p>
</main>
</body>
</html>`;
}
