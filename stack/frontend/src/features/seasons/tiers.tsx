import { Award, Circle, Crown, Gem, Medal, type LucideIcon } from 'lucide-react';
import type { SeasonTier } from '@/lib/api/types';

/** A tier's icon: the same icon in every place a tier is shown. */
export const TIER_ICON: Record<SeasonTier, LucideIcon> = {
  master: Crown,
  diamond: Gem,
  gold: Award,
  silver: Medal,
  bronze: Circle,
};

/** A tier with its icon and name, for lists and profiles. The icon is decorative: the name carries the meaning. */
export function TierBadge({ tier, label }: { tier: SeasonTier; label: string }) {
  const Icon = TIER_ICON[tier];
  return (
    <span className="inline-flex items-center gap-1.5 text-text">
      <Icon size={16} aria-hidden="true" />
      {label}
    </span>
  );
}
