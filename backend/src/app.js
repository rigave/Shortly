import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import compression from 'compression';
import morgan from 'morgan';

import { env } from './config/env.js';
import { configurePassport } from './config/passport.js';
import { prisma } from './lib/prisma.js';
import { asyncHandler } from './lib/http.js';
import { apiLimiter } from './middleware/rateLimit.js';
import { apiNotFound, errorHandler, notFoundHandler } from './middleware/error.js';
import { billingWebhookHandler } from './controllers/billing.controller.js';
import { resolveShortLink } from './controllers/redirect.controller.js';

import configRoutes from './routes/config.routes.js';
import authRoutes from './routes/auth.routes.js';
import linksRoutes from './routes/links.routes.js';
import dashboardRoutes from './routes/dashboard.routes.js';
import analyticsRoutes from './routes/analytics.routes.js';
import billingRoutes from './routes/billing.routes.js';
import userRoutes from './routes/user.routes.js';

const app = express();

app.disable('x-powered-by');
// Render puts one proxy in front of the API; Vercel adds another hop for rewrites.
app.set('trust proxy', env.isProd ? 2 : 1);

configurePassport();

app.use(
  helmet({
    contentSecurityPolicy: env.isProd ? undefined : false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  }),
);

app.use(
  cors({
    origin(origin, callback) {
      // No Origin header: curl, server-to-server, same-origin navigations.
      if (!origin) {
        callback(null, true);
        return;
      }
      callback(null, env.clientOrigins.includes(origin));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type'],
    maxAge: 86400,
  }),
);

// Razorpay signs the exact raw bytes of the webhook, so this route must run
// before express.json(). It also skips the general API rate limiter.
app.post(
  '/api/billing/webhook',
  express.raw({ type: '*/*', limit: '256kb' }),
  asyncHandler(billingWebhookHandler),
);

app.use(compression());
app.use(cookieParser());
if (env.logRequests) {
  app.use(morgan(env.isProd ? 'combined' : 'dev'));
}
app.use(express.json({ limit: '32kb' }));

const healthHandler = asyncHandler(async (req, res) => {
  await prisma.$queryRaw`SELECT 1`;
  res.json({
    ok: true,
    service: 'shortly-api',
    time: new Date().toISOString(),
  });
});

app.get('/health', healthHandler);
app.get('/api/health', healthHandler);

// Everything under /api shares a generous rate limit; auth and link creation
// have stricter limits applied on their own routes.
app.use('/api', apiLimiter);

app.use('/api', configRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/links', linksRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/billing', billingRoutes);
app.use('/api/user', userRoutes);

// Unknown API routes always answer with JSON, never with the landing HTML.
app.use('/api', apiNotFound);

// Short links live at the root of the API host: https://go.example.com/{slug}
app.get('/:slug([A-Za-z0-9_-]{1,64})', resolveShortLink);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
