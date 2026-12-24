import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { HttpError } from '../lib/http.js';
import { parseOrThrow } from '../lib/validation.js';
import { buildUserPayload } from '../lib/entitlements.js';

const BCRYPT_ROUNDS = 11;

const profileSchema = z.object({
  name: z
    .string({ error: 'Enter the name you want shown in your workspace.' })
    .trim()
    .min(2, 'Enter the name you want shown in your workspace.')
    .max(60, 'Keep your name under 60 characters.'),
});

const passwordSchema = z.object({
  currentPassword: z.string().optional(),
  newPassword: z
    .string({ error: 'Choose a new password.' })
    .min(8, 'Use at least 8 characters.')
    .max(72, 'Use 72 characters or fewer.')
    .refine((value) => /[a-zA-Z]/.test(value) && /[0-9]/.test(value), 'Include at least one letter and one number.'),
});

export async function getProfile(req, res) {
  res.json({ user: await buildUserPayload(req.user) });
}

export async function updateProfile(req, res) {
  const data = parseOrThrow(profileSchema, req.body);
  const user = await prisma.user.update({ where: { id: req.user.id }, data: { name: data.name } });
  res.json({ user: await buildUserPayload(user) });
}

export async function updatePassword(req, res) {
  const data = parseOrThrow(passwordSchema, req.body);

  if (req.user.passwordHash) {
    if (!data.currentPassword) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Enter your current password.', {
        currentPassword: 'Enter your current password.',
      });
    }
    const ok = await bcrypt.compare(data.currentPassword, req.user.passwordHash);
    if (!ok) {
      throw new HttpError(400, 'INVALID_CURRENT_PASSWORD', 'Your current password doesn’t match. Try again.');
    }
  }

  const passwordHash = await bcrypt.hash(data.newPassword, BCRYPT_ROUNDS);
  const user = await prisma.user.update({ where: { id: req.user.id }, data: { passwordHash } });
  res.json({ user: await buildUserPayload(user) });
}
