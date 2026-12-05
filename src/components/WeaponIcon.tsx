import React from 'react';
import { LootItem } from '../game/types';
import { getWeaponArchetype, getWeaponEnchantment, WeaponArchetype } from '../game/weapons';

interface WeaponIconProps {
  item: LootItem | null | undefined;
  size?: number;
  className?: string;
}

/**
 * High-detail metallic shaded SVG weapon silhouette matched 1-to-1 with each of the 6 3D weapons.
 */
export const WeaponIcon: React.FC<WeaponIconProps> = ({ item, size = 28, className = '' }) => {
  const archetype: WeaponArchetype = getWeaponArchetype(item);
  const enchant = getWeaponEnchantment(item);
  const glow = enchant.element ? enchant.glowCss : '#e59a38';
  const uid = React.useId().replace(/:/g, '');

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`steel-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#f8fafc" />
          <stop offset="48%" stopColor="#94a3b8" />
          <stop offset="100%" stopColor="#334155" />
        </linearGradient>
        <linearGradient id={`brass-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fde68a" />
          <stop offset="55%" stopColor="#d97706" />
          <stop offset="100%" stopColor="#78350f" />
        </linearGradient>
      </defs>

      {archetype === 'ironblade' && (
        <g stroke="#090b10" strokeWidth="1.1" strokeLinejoin="round">
          <path d="M25.5 4.5 L27.5 6.5 L13.5 20.5 L11.5 18.5 Z" fill={`url(#steel-${uid})`} />
          <line x1="25" y1="7" x2="14" y2="18" stroke={glow} strokeWidth="1.1" />
          <path d="M8.5 16.5 L15.5 23.5" stroke={`url(#brass-${uid})`} strokeWidth="2.6" strokeLinecap="round" />
          <path d="M11 21 L6.5 25.5" stroke="#78350f" strokeWidth="2.8" strokeLinecap="round" />
          <circle cx="5.5" cy="26.5" r="2" fill={`url(#brass-${uid})`} />
        </g>
      )}

      {archetype === 'basalt_cleaver' && (
        <g stroke="#090b10" strokeWidth="1.1" strokeLinejoin="round">
          <path
            d="M22 3.5 L28 9.5 L16.5 21.5 L11.5 17.5 L14 13.5 L12.5 12 Z"
            fill="#3f4654"
          />
          <path d="M26.5 8.5 L28 9.5 L16.5 21.5 L15 20 Z" fill={`url(#steel-${uid})`} />
          <path d="M21 9 L15.5 15.5" stroke={glow} strokeWidth="1.5" strokeLinecap="round" />
          <path d="M12.5 19.5 L5.5 26.5" stroke="#6b3410" strokeWidth="3.2" strokeLinecap="round" />
          <rect x="11" y="17.5" width="4.5" height="2.4" transform="rotate(45 13 18.7)" fill={`url(#brass-${uid})`} />
        </g>
      )}

      {archetype === 'runed_halberd' && (
        <g stroke="#090b10" strokeWidth="1.1" strokeLinejoin="round">
          <line x1="5" y1="27" x2="25" y2="7" stroke="#854d0e" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M23 9 L28.5 3.5 L25 10 Z" fill={`url(#steel-${uid})`} />
          <path d="M19 9 C23 9, 26 13, 23 18 L16.5 13.5 Z" fill={`url(#steel-${uid})`} />
          <path d="M18 11 L13.5 8.5 L15.5 13 Z" fill={`url(#brass-${uid})`} />
          <circle cx="19.5" cy="12.5" r="1.4" fill={glow} stroke="none" />
        </g>
      )}

      {archetype === 'cinder_glaive' && (
        <g stroke="#090b10" strokeWidth="1.1" strokeLinejoin="round">
          <line x1="4.5" y1="27.5" x2="17.5" y2="14.5" stroke="#7f1d1d" strokeWidth="2.5" strokeLinecap="round" />
          <path
            d="M16.5 15.5 C20 11, 24.5 5.5, 28 3.5 C28.5 8.5, 24.5 14.5, 19 18 Z"
            fill={`url(#steel-${uid})`}
          />
          <path d="M27.2 4.8 C26.2 9.5, 23 13.8, 19.2 16.8" stroke={glow} strokeWidth="1.4" fill="none" />
          <ellipse cx="17" cy="15" rx="3.2" ry="1.6" transform="rotate(45 17 15)" fill={`url(#brass-${uid})`} />
        </g>
      )}

      {archetype === 'crypt_falchion' && (
        <g stroke="#090b10" strokeWidth="1.1" strokeLinejoin="round">
          <path
            d="M12 18.5 C16.5 13.5, 21.5 7, 27.5 4.5 C28 9.2, 23.5 15.5, 14.5 21 Z"
            fill={`url(#steel-${uid})`}
          />
          <path d="M13.5 19 C18.5 14.5, 23 9.5, 26.2 6.2" stroke={glow} strokeWidth="1.1" fill="none" />
          <path
            d="M10.5 17.5 L15.5 22.5 C13.5 25.8, 9.5 27.2, 6.8 25.5"
            fill="none"
            stroke={`url(#brass-${uid})`}
            strokeWidth="2"
            strokeLinecap="round"
          />
          <line x1="12" y1="20" x2="7" y2="25" stroke="#3b2314" strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="6" cy="26" r="1.8" fill="#dc2626" />
        </g>
      )}

      {archetype === 'voltaic_spear' && (
        <g stroke="#090b10" strokeWidth="1.1" strokeLinejoin="round">
          <line x1="4.5" y1="27.5" x2="20" y2="12" stroke="#475569" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M18.5 13.5 L28 4 L23.5 13.5 L20.5 15.5 L18.5 13.5 Z" fill={`url(#steel-${uid})`} />
          <path d="M18.5 13.5 L28 4 L18.5 8.5 Z" fill={`url(#steel-${uid})`} />
          <path d="M16.5 12 L13 11.5 M20 15.5 L20.5 19" stroke={`url(#brass-${uid})`} strokeWidth="1.8" strokeLinecap="round" />
          <line x1="19.5" y1="12.5" x2="26.5" y2="5.5" stroke={glow} strokeWidth="1.5" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
};
