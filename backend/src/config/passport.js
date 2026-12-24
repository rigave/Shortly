import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { env } from './env.js';
import { prisma } from '../lib/prisma.js';
import { addDays, TRIAL_DAYS } from './constants.js';

let configured = false;

async function findOrCreateGoogleUser(profile) {
  const googleId = profile.id;
  const email = profile.emails?.[0]?.value?.trim().toLowerCase() || '';
  const name = profile.displayName?.trim() || email.split('@')[0] || 'Shortly user';
  const avatarUrl = profile.photos?.[0]?.value || null;
  const normalizedName = name.length >= 2 ? name.slice(0, 60) : `${name} `;

  if (!email) return null;

  const byGoogleId = await prisma.user.findUnique({ where: { googleId } });
  if (byGoogleId) {
    if (avatarUrl && byGoogleId.avatarUrl !== avatarUrl) {
      return prisma.user.update({ where: { id: byGoogleId.id }, data: { avatarUrl } });
    }
    return byGoogleId;
  }

  const byEmail = await prisma.user.findUnique({ where: { email } });
  if (byEmail) {
    if (byEmail.googleId && byEmail.googleId !== googleId) {
      // The email is already linked to a different Google account.
      return null;
    }
    return prisma.user.update({
      where: { id: byEmail.id },
      data: {
        googleId,
        avatarUrl: byEmail.avatarUrl || avatarUrl,
      },
    });
  }

  const now = new Date();
  try {
    return await prisma.user.create({
      data: {
        name: normalizedName,
        email,
        googleId,
        avatarUrl,
        plan: 'FREE',
        trialEndsAt: addDays(now, TRIAL_DAYS),
        trialDaysTotal: TRIAL_DAYS,
      },
    });
  } catch (error) {
    if (error?.code === 'P2002') {
      return prisma.user.findUnique({ where: { email } });
    }
    throw error;
  }
}

export function configurePassport() {
  if (configured || !env.googleAuthEnabled) return passport;
  configured = true;

  passport.use(
    new GoogleStrategy(
      {
        clientID: env.google.clientId,
        clientSecret: env.google.clientSecret,
        callbackURL: env.google.callbackUrl,
        scope: ['profile', 'email'],
      },
      async (accessToken, refreshToken, profile, done) => {
        try {
          const user = await findOrCreateGoogleUser(profile);
          if (!user) {
            done(null, false, { message: 'google_account_unavailable' });
            return;
          }
          done(null, user);
        } catch (error) {
          done(error);
        }
      },
    ),
  );

  return passport;
}

export default passport;
