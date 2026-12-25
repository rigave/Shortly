import { env } from './config/env.js';
import { prisma } from './lib/prisma.js';

function describeDatabaseTarget() {
  try {
    const url = new URL(env.databaseUrl);
    return `${url.hostname}${url.port ? `:${url.port}` : ''}${url.pathname}`;
  } catch {
    return 'the configured DATABASE_URL host';
  }
}

function databaseHints(code) {
  if (code === 'P1000') return 'Authentication failed: check the username and password in DATABASE_URL.';
  if (code === 'P1001') {
    return 'Cannot reach the database: check the host and port in DATABASE_URL, make sure the Neon project is not deleted, and keep ?sslmode=require at the end. Never wrap the value in quotes.';
  }
  if (code === 'P1002') return 'The database timed out: Neon may be waking up, or the host is unreachable. Redeploy once Neon is active.';
  if (code === 'P1017') return 'The database closed the connection: usually a TLS/SSL or network issue. Copy the full Neon connection string with ?sslmode=require.';
  return 'Check DATABASE_URL in Render → Environment (Neon → Connect → Connection pooling off → copy the direct string).';
}

async function start() {
  if (!env.databaseUrl) {
    console.error('[shortly] DATABASE_URL is missing. Add your Neon/PostgreSQL connection string to Render → Environment (or backend/.env locally).');
    process.exit(1);
  }

  try {
    await prisma.$connect();
  } catch (error) {
    const code = error?.code || error?.errorCode;
    console.error(`[shortly] Could not connect to PostgreSQL at ${describeDatabaseTarget()}.`);
    console.error(`[shortly] ${databaseHints(code)}`);
    console.error(`[shortly] ${code ? `(${code}) ` : ''}${error?.message || error}`);
    process.exit(1);
  }

  try {
    await prisma.$queryRaw`SELECT 1 FROM "User" LIMIT 1`;
  } catch (error) {
    console.error(`[shortly] Connected to PostgreSQL at ${describeDatabaseTarget()}, but the Shortly tables are missing or out of date.`);
    console.error('[shortly] Apply the committed migration with the same DATABASE_URL: npx prisma migrate deploy');
    console.error('[shortly] On Render, use Start Command "npm start" (it runs prisma migrate deploy before the server).');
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
