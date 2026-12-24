import { env } from './config/env.js';
import { prisma } from './lib/prisma.js';

async function start() {
  if (!env.databaseUrl) {
    console.error('[shortly] DATABASE_URL is missing. Copy backend/.env.example to backend/.env and set it.');
    process.exit(1);
  }

  try {
    await prisma.$connect();
  } catch (error) {
    console.error('[shortly] Could not connect to PostgreSQL. Check DATABASE_URL and that the database is awake.');
    console.error(`[shortly] ${error?.message || error}`);
    process.exit(1);
  }

  const { default: app } = await import('./app.js');

  const server = app.listen(env.port, () => {
    const features = [
      `env=${env.nodeEnv}`,
      `short=${env.shortBaseUrl}`,
      `client=${env.clientUrl}`,
      `payments=${env.paymentsMock ? 'mock' : env.razorpayConfigured ? 'razorpay' : 'not configured'}`,
      `googleAuth=${env.googleAuthEnabled ? 'on' : 'off'}`,
    ];
    console.log(`[shortly] API listening on http://localhost:${env.port} (${features.join(', ')})`);
  });

  let closing = false;
  const shutdown = (signal) => {
    if (closing) return;
    closing = true;
    console.log(`[shortly] ${signal} received, shutting down.`);
    const forceExit = setTimeout(() => process.exit(1), 10_000);
    forceExit.unref();
    server.close(async () => {
      await prisma.$disconnect().catch(() => {});
      process.exit(0);
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

start().catch((error) => {
  console.error('[shortly] Failed to start:', error);
  process.exit(1);
});
