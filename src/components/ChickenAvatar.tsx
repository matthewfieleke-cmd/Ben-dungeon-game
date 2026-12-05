import React, { useMemo } from 'react';
import { Chicken } from '../game/types';
import { getChickenPixelRects } from '../game/pixelArt';

interface ChickenAvatarProps {
  chicken: Chicken;
  size?: number;
  className?: string;
}

/**
 * Crisp 16x16 Pixel-Art Battle Chicken portrait driven directly by its decoded DNA visuals.
 */
export const ChickenAvatar: React.FC<ChickenAvatarProps> = ({
  chicken,
  size = 56,
  className = '',
}) => {
  const { visuals, breedTier } = chicken;
  const isRare = breedTier === 'Exotic' || breedTier === 'Mythic';

  const pixelRects = useMemo(() => getChickenPixelRects(visuals), [visuals]);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 18 18"
      shapeRendering="crispEdges"
      className={`pixelated ${className}`}
      role="img"
      aria-label={`${chicken.name}, ${chicken.breedName}`}
    >
      {/* Crisp dark pixel pedestal frame */}
      <rect x="0" y="0" width="18" height="18" fill="#12151c" />
      <rect x="0" y="0" width="18" height="1" fill={isRare ? '#e59a38' : '#2d3442'} />
      <rect x="0" y="17" width="18" height="1" fill={isRare ? '#92400e' : '#1b2029'} />
      <rect x="0" y="0" width="1" height="18" fill={isRare ? '#c27a26' : '#252b36'} />
      <rect x="17" y="0" width="1" height="18" fill={isRare ? '#92400e' : '#1b2029'} />

      {/* Pixelated rare breed aura glow */}
      {isRare && visuals.auraColor && (
        <g opacity="0.28">
          <rect x="3" y="3" width="12" height="12" fill={visuals.auraColor} />
          <rect x="2" y="5" width="14" height="8" fill={visuals.auraColor} />
          <rect x="5" y="2" width="8" height="14" fill={visuals.auraColor} />
        </g>
      )}

      {/* Pixel ground shadow */}
      <rect x="4" y="15" width="10" height="1" fill="#090b0f" opacity="0.85" />
      <rect x="5" y="16" width="8" height="1" fill="#090b0f" opacity="0.55" />

      {/* Handcrafted 16x16 DNA-colored pixel chicken centered in 18x18 frame */}
      <g transform="translate(1, 1)">
        {pixelRects.map((r, i) => (
          <rect key={i} x={r.x} y={r.y} width={1} height={1} fill={r.color} />
        ))}
      </g>

      {/* Mythic corner pixel sparkles */}
      {breedTier === 'Mythic' && (
        <g fill="#fef08a">
          <rect x="2" y="2" width="1" height="1" />
          <rect x="15" y="3" width="1" height="1" />
          <rect x="14" y="14" width="1" height="1" />
        </g>
      )}
    </svg>
  );
};
