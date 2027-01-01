import React from 'react';
import { Award } from 'lucide-react';
import { ACHIEVEMENTS_CATALOG } from '../utils/progressionRegistry';

const TITLE_BY_ID = new Map(ACHIEVEMENTS_CATALOG.map((item) => [item.id, item.title]));

interface UserTitlesBadgesProps {
  titleIds?: string[];
  max?: number;
  size?: 'xs' | 'sm';
  className?: string;
}

export const UserTitlesBadges: React.FC<UserTitlesBadgesProps> = ({
  titleIds,
  max = 3,
  size = 'xs',
  className = '',
}) => {
  const safeIds = Array.isArray(titleIds)
    ? Array.from(new Set(titleIds.filter((id) => TITLE_BY_ID.has(id)))).slice(0, max)
    : [];

  if (safeIds.length === 0) return null;

  const sizeCls =
    size === 'sm'
      ? 'px-2 py-0.5 text-[10px] gap-1'
      : 'px-1.5 py-0.5 text-[9.5px] gap-0.5';

  return (
    <span className={`inline-flex flex-wrap items-center gap-1 ${className}`}>
      {safeIds.map((id) => {
        const label = TITLE_BY_ID.get(id);
        if (!label) return null;
        return (
          <span
            key={id}
            title={label}
            className={`inline-flex shrink-0 items-center rounded-full border border-[#f2ca68]/55 bg-[linear-gradient(135deg,rgba(88,42,140,0.88)_0%,rgba(44,16,80,0.92)_100%)] font-extrabold text-[#ffe49a] shadow-[0_2px_8px_rgba(242,202,104,0.18)] whitespace-nowrap ${sizeCls}`}
          >
            <Award className="h-2.5 w-2.5 shrink-0 text-amber-300" aria-hidden="true" />
            <span>{label}</span>
          </span>
        );
      })}
    </span>
  );
};
