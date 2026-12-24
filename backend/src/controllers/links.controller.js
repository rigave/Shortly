import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { HttpError } from '../lib/http.js';
import { parseOrThrow } from '../lib/validation.js';
import { loadEntitlements, serializeLink } from '../lib/entitlements.js';
import { generateUniqueSlug, isReservedSlug, SLUG_REGEX } from '../lib/slugs.js';
import { isHttpUrl, normalizeUrl, shortOriginHost } from '../lib/urls.js';

const SLUG_MESSAGE = 'Use 3 to 32 lowercase letters, numbers or single hyphens. Start and end with a letter or number.';

const createLinkSchema = z.object({
  longUrl: z
    .string({ error: 'Paste a long link to shorten.' })
    .trim()
    .min(1, 'Paste a long link to shorten.')
    .max(2048, 'That link is longer than 2,048 characters. Use a shorter destination.')
    .refine(isHttpUrl, 'Enter a full http or https link, like https://example.com/page.'),
  slug: z
    .string()
    .trim()
    .refine((value) => SLUG_REGEX.test(value.toLowerCase()), SLUG_MESSAGE)
    .optional(),
});

const updateLinkSchema = z
  .object({
    slug: z
      .string()
      .trim()
      .refine((value) => SLUG_REGEX.test(value.toLowerCase()), SLUG_MESSAGE)
      .optional(),
    isActive: z.boolean({ error: 'Send a true or false value for the link status.' }).optional(),
  })
  .refine((value) => value.slug !== undefined || value.isActive !== undefined, {
    message: 'Send a new back-half or a status change.',
  });

const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).catch(1),
  limit: z.coerce.number().int().min(1).max(100).catch(8),
  status: z.enum(['all', 'active', 'paused']).catch('all'),
  q: z.string().trim().max(100).optional().catch(undefined),
});

function validationError(details, message) {
  return new HttpError(400, 'VALIDATION_ERROR', message, details);
}

export async function listLinks(req, res) {
  const query = listQuerySchema.parse(req.query ?? {});
  const where = { userId: req.user.id };

  if (query.status === 'active') where.isActive = true;
  else if (query.status === 'paused') where.isActive = false;

  if (query.q) {
    where.OR = [
      { slug: { contains: query.q, mode: 'insensitive' } },
      { longUrl: { contains: query.q, mode: 'insensitive' } },
      { title: { contains: query.q, mode: 'insensitive' } },
    ];
  }

  const [total, links] = await Promise.all([
    prisma.link.count({ where }),
    prisma.link.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    }),
  ]);

  res.json({
    links: links.map(serializeLink),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      pages: Math.max(1, Math.ceil(total / query.limit)),
    },
  });
}

export async function createLink(req, res) {
  const data = parseOrThrow(createLinkSchema, req.body);

  const { entitlements } = await loadEntitlements(req.user);
  if (!entitlements.canCreateLink) {
    if (entitlements.blockReason === 'LINK_LIMIT_REACHED') {
      throw new HttpError(
        403,
        'LINK_LIMIT_REACHED',
        `You’ve created all ${entitlements.linkLimit} links included in your trial. Upgrade to Shortly Pro for unlimited links.`,
      );
    }
    const message =
      req.user.plan === 'PRO'
        ? 'Your Shortly Pro plan has ended. Existing links keep redirecting. Upgrade to keep creating new links.'
        : 'Your free trial has ended. Existing links keep redirecting. Upgrade to Shortly Pro to create new links.';
    throw new HttpError(403, 'TRIAL_EXPIRED', message);
  }

  const longUrl = normalizeUrl(data.longUrl);
  let target;
  try {
    target = new URL(longUrl);
  } catch {
    throw validationError({ longUrl: 'Enter a full http or https link, like https://example.com/page.' }, 'That link could not be read. Check the address and try again.');
  }
  if (target.host.toLowerCase() === shortOriginHost()) {
    throw validationError(
      { longUrl: 'That address is already a Shortly link. Paste the destination you want people to reach.' },
      'That address is already a Shortly link. Paste the destination you want people to reach.',
    );
  }

  let slug;
  if (data.slug) {
    slug = data.slug.toLowerCase();
    if (isReservedSlug(slug)) {
      throw validationError(
        { slug: 'That back-half is reserved. Pick another word or number.' },
        'That back-half is reserved. Pick another word or number.',
      );
    }
    const taken = await prisma.link.findUnique({ where: { slug }, select: { id: true } });
    if (taken) {
      throw new HttpError(409, 'SLUG_TAKEN', 'That back-half is already taken. Try another.', {
        slug: 'That back-half is already taken. Try another.',
      });
    }
  } else {
    slug = await generateUniqueSlug(prisma);
  }

  let link;
  try {
    link = await prisma.link.create({
      data: { userId: req.user.id, slug, longUrl },
    });
  } catch (error) {
    if (error?.code === 'P2002') {
      throw new HttpError(409, 'SLUG_TAKEN', 'That back-half is already taken. Try another.', {
        slug: 'That back-half is already taken. Try another.',
      });
    }
    throw error;
  }

  res.status(201).json({ link: serializeLink(link) });
}

export async function updateLink(req, res) {
  const data = parseOrThrow(updateLinkSchema, req.body);
  const link = await prisma.link.findFirst({ where: { id: req.params.id, userId: req.user.id } });
  if (!link) {
    throw new HttpError(404, 'LINK_NOT_FOUND', 'That link could not be found. It may have been deleted.');
  }

  const updates = {};
  if (data.slug !== undefined) {
    const slug = data.slug.toLowerCase();
    if (isReservedSlug(slug)) {
      throw validationError(
        { slug: 'That back-half is reserved. Pick another word or number.' },
        'That back-half is reserved. Pick another word or number.',
      );
    }
    if (slug !== link.slug) {
      const taken = await prisma.link.findUnique({ where: { slug }, select: { id: true } });
      if (taken && taken.id !== link.id) {
        throw new HttpError(409, 'SLUG_TAKEN', 'That back-half is already taken. Try another.', {
          slug: 'That back-half is already taken. Try another.',
        });
      }
      updates.slug = slug;
    }
  }
  if (data.isActive !== undefined) updates.isActive = data.isActive;

  if (Object.keys(updates).length === 0) {
    res.json({ link: serializeLink(link) });
    return;
  }

  let updated;
  try {
    updated = await prisma.link.update({ where: { id: link.id }, data: updates });
  } catch (error) {
    if (error?.code === 'P2002') {
      throw new HttpError(409, 'SLUG_TAKEN', 'That back-half is already taken. Try another.', {
        slug: 'That back-half is already taken. Try another.',
      });
    }
    throw error;
  }

  res.json({ link: serializeLink(updated) });
}

export async function deleteLink(req, res) {
  const result = await prisma.link.deleteMany({ where: { id: req.params.id, userId: req.user.id } });
  if (result.count === 0) {
    throw new HttpError(404, 'LINK_NOT_FOUND', 'That link could not be found. It may already have been deleted.');
  }
  res.status(204).end();
}
