import React from 'react';
import { Chicken } from '../game/types';

interface ChickenAvatarProps {
  chicken: Chicken;
  size?: number;
  className?: string;
}

/**
 * Richly shaded vector avian portrait driven directly by the chicken's decoded DNA visuals.
 */
export const ChickenAvatar: React.FC<ChickenAvatarProps> = ({
  chicken,
  size = 56,
  className = '',
}) => {
  const { visuals, breedTier } = chicken;
  const isRare = breedTier === 'Exotic' || breedTier === 'Mythic';
  const uid = React.useId().replace(/:/g, '');

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={className}
      role="img"
      aria-label={`${chicken.name}, ${chicken.breedName}`}
    >
      <defs>
        <radialGradient id={`bg-${uid}`} cx="50%" cy="42%" r="60%">
          <stop offset="0%" stopColor="#232938" />
          <stop offset="100%" stopColor="#0f1219" />
        </radialGradient>
        <linearGradient id={`body-${uid}`} x1="0" y1="0" x2="0.8" y2="1">
          <stop offset="0%" stopColor={visuals.primaryColor} />
          <stop offset="100%" stopColor="#1a1c24" />
        </linearGradient>
        <linearGradient id={`wing-${uid}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor={visuals.secondaryColor} />
          <stop offset="100%" stopColor={visuals.primaryColor} />
        </linearGradient>
        <linearGradient id={`gold-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="55%" stopColor="#e59a38" />
          <stop offset="100%" stopColor="#78350f" />
        </linearGradient>
      </defs>

      {/* Framed Dark Slate Medallion */}
      <rect
        x="1.5"
        y="1.5"
        width="61"
        height="61"
        rx="8"
        fill={`url(#bg-${uid})`}
        stroke={isRare ? '#e59a38' : '#363e50'}
        strokeWidth="2"
      />

      {/* Rare DNA Aura Halo */}
      {isRare && visuals.auraColor && (
        <circle cx="32" cy="33" r="22" fill={visuals.auraColor} opacity="0.2" />
      )}

      {/* Ground Contact Shadow */}
      <ellipse cx="31" cy="55" rx="16" ry="3.5" fill="#07080c" opacity="0.75" />

      {/* Talons & Spurs */}
      <g stroke="#b45309" strokeWidth="2.4" strokeLinecap="round">
        <line x1="26" y1="45" x2="25" y2="54" />
        <line x1="35" y1="45" x2="36" y2="54" />
        <line x1="22" y1="54" x2="28" y2="54" />
        <line x1="33" y1="54" x2="40" y2="54" />
      </g>

      {/* Sweeping Tail Plumes */}
      <g stroke="#0b0d12" strokeWidth="1.2" strokeLinejoin="round">
        <path
          d="M20 36 C10 31, 7 21, 13 15 C16 21, 19 26, 24 31 Z"
          fill={`url(#wing-${uid})`}
        />
        {(visuals.tailPlume === 'phoenix' || visuals.tailPlume === 'swept' || visuals.tailPlume === 'voltaic') && (
          <path
            d="M18 40 C7 38, 5 28, 9 22 C13 27, 16 32, 22 36 Z"
            fill={visuals.secondaryColor}
          />
        )}
      </g>

      {/* Sculpted Feathered Body & Breast */}
      <path
        d="M19 36 C19 26, 26 22, 34 22 C43 22, 47 29, 46 38 C45 46, 38 49, 29 49 C22 49, 19 43, 19 36 Z"
        fill={`url(#body-${uid})`}
        stroke="#0b0d12"
        strokeWidth="1.5"
      />

      {/* Armored Vanguard Collar */}
      <path
        d="M35 27 C41 28, 45 33, 45 39 C41 41, 37 39, 35 34 Z"
        fill={`url(#gold-${uid})`}
        stroke="#0b0d12"
        strokeWidth="1.1"
      />

      {/* Layered Wing Pinions */}
      <path
        d="M23 32 C29 30, 36 33, 37 39 C34 43, 26 44, 22 39 Z"
        fill={`url(#wing-${uid})`}
        stroke="#0b0d12"
        strokeWidth="1.3"
      />

      {/* Neck & Head */}
      <path
        d="M32 26 C32 18, 36 14, 41 14 C46 14, 49 18, 48 24 C47 29, 42 31, 36 30 Z"
        fill={visuals.primaryColor}
        stroke="#0b0d12"
        strokeWidth="1.4"
      />

      {/* Genetic Crest / Crown */}
      {visuals.crestStyle === 'crown' || visuals.crestStyle === 'halo' ? (
        <polygon
          points="36,15 38,8 41,12 44,7 47,12 49,9 48,16"
          fill={`url(#gold-${uid})`}
          stroke="#0b0d12"
          strokeWidth="1.1"
        />
      ) : (
        <path
          d="M36 15 C36 9, 40 7, 42 11 C44 7, 48 9, 47 15 Z"
          fill={visuals.crestStyle === 'crystal' ? '#38bdf8' : visuals.combColor}
          stroke="#0b0d12"
          strokeWidth="1.1"
        />
      )}

      {/* Curved Raptor Beak & Wattle */}
      <path
        d="M47 19 L56 22 L47 25 Z"
        fill={`url(#gold-${uid})`}
        stroke="#0b0d12"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path
        d="M46 24 C48 28, 45 31, 43 28 Z"
        fill={visuals.combColor}
        stroke="#0b0d12"
        strokeWidth="1"
      />

      {/* Glossy Eye with Specular Highlight */}
      <circle cx="43.5" cy="19.5" r="2.3" fill="#090b10" />
      <circle cx="44.2" cy="18.8" r="0.85" fill="#ffffff" />
    </svg>
  );
};
