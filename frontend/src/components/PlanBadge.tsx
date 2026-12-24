import type { Entitlements } from '../types';

export function planLabel(entitlements: Entitlements): string {
  if (entitlements.status === 'ACTIVE') return 'Pro';
  if (entitlements.status === 'TRIAL') {
    return `Trial, ${entitlements.daysLeft} ${entitlements.daysLeft === 1 ? 'day' : 'days'} left`;
  }
  return entitlements.plan === 'PRO' ? 'Pro expired' : 'Trial ended';
}

export function PlanBadge({ entitlements }: { entitlements: Entitlements }) {
  return (
    <span className={`plan-badge plan-badge--${entitlements.status.toLowerCase()}`}>
      {planLabel(entitlements)}
    </span>
  );
}
