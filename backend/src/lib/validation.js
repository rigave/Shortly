import { HttpError } from './http.js';

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function issuesToDetails(issues) {
  const details = {};
  for (const issue of issues) {
    const key = issue.path && issue.path.length > 0 ? String(issue.path[0]) : 'form';
    if (!details[key]) details[key] = issue.message;
  }
  return details;
}

export function parseOrThrow(schema, data) {
  const parsed = schema.safeParse(data ?? {});
  if (!parsed.success) {
    const details = issuesToDetails(parsed.error.issues);
    const first = Object.values(details)[0];
    throw new HttpError(400, 'VALIDATION_ERROR', first || 'Please check the highlighted fields.', details);
  }
  return parsed.data;
}
