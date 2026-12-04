/**
 * SystemIcons.tsx
 * Architectural line-drawing style SVG icons for each tile system catalogue card.
 */

import React from 'react';

export const ElevationSystemIcon: React.FC<{ className?: string }> = ({
  className = 'w-20 h-20 sm:w-24 sm:h-24 stroke-cyan-400 fill-none group-hover:scale-105 transition-transform duration-300',
}) => (
  <svg
    viewBox="0 0 160 160"
    className={className}
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
  >
    {/* 2x2 Multi-Height Modular Block Matrix Blueprint */}
    <rect x="20" y="20" width="120" height="120" rx="4" fill="rgba(148, 163, 184, 0.08)" stroke="currentColor" strokeWidth="2.4" />
    <line x1="80" y1="20" x2="80" y2="140" stroke="currentColor" strokeWidth="1.4" opacity="0.45" strokeDasharray="3 3" />
    <line x1="20" y1="80" x2="140" y2="80" stroke="currentColor" strokeWidth="1.4" opacity="0.45" strokeDasharray="3 3" />

    {/* 4x4 Stepped Elevation Blocks with Inner Bevel Crown & Varied Height Tones */}
    {[
      [1, 3, 2, 0],
      [2, 0, 3, 1],
      [0, 2, 1, 3],
      [3, 1, 0, 2],
    ].map((rowTiers, r) =>
      rowTiers.map((tier, c) => {
        const x = 25 + c * 28.5;
        const y = 25 + r * 28.5;
        const size = 24.5;
        const inset = 3.2 + (3 - tier) * 0.9;
        const isPeak = tier === 3;
        const isHigh = tier === 2;
        const isMid = tier === 1;
        return (
          <g key={`el-${r}-${c}`}>
            <rect
              x={x}
              y={y}
              width={size}
              height={size}
              rx="2"
              fill={
                isPeak
                  ? 'rgba(245, 158, 11, 0.28)'
                  : isHigh
                  ? 'rgba(56, 189, 248, 0.24)'
                  : isMid
                  ? 'rgba(148, 163, 184, 0.18)'
                  : 'rgba(148, 163, 184, 0.08)'
              }
              stroke={isPeak ? 'rgba(245, 158, 11, 0.95)' : 'currentColor'}
              strokeWidth={isPeak ? '1.6' : '1.3'}
            />
            <rect
              x={x + inset}
              y={y + inset}
              width={size - inset * 2}
              height={size - inset * 2}
              rx="1"
              fill={
                isPeak
                  ? 'rgba(245, 158, 11, 0.35)'
                  : isHigh
                  ? 'rgba(56, 189, 248, 0.22)'
                  : 'rgba(241, 245, 249, 0.12)'
              }
              stroke={isPeak ? 'rgba(245, 158, 11, 0.9)' : 'currentColor'}
              strokeWidth="1"
              opacity={isPeak ? 1 : 0.72}
            />
          </g>
        );
      })
    )}

    {/* Plus-Cross Socket Connector Joinery Indicators */}
    <g stroke="#38bdf8" strokeWidth="2.2" strokeLinecap="round">
      <line x1="47.5" y1="51.5" x2="55.5" y2="51.5" />
      <line x1="51.5" y1="47.5" x2="51.5" y2="55.5" />
      <line x1="104.5" y1="108.5" x2="112.5" y2="108.5" />
      <line x1="108.5" y1="104.5" x2="108.5" y2="112.5" />
    </g>
  </svg>
);

export const AngledSystemIcon: React.FC<{ className?: string }> = ({
  className = 'w-20 h-20 sm:w-24 sm:h-24 stroke-cyan-400 fill-none group-hover:scale-105 transition-transform duration-300',
}) => (
  <svg
    viewBox="0 0 160 160"
    className={className}
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
  >
    {/* 2x2 Angled-Cut Directional Wedge Blueprint */}
    <rect x="20" y="20" width="120" height="120" rx="4" fill="rgba(148, 163, 184, 0.08)" stroke="currentColor" strokeWidth="2.4" />
    <line x1="80" y1="20" x2="80" y2="140" stroke="currentColor" strokeWidth="1.4" opacity="0.45" strokeDasharray="3 3" />
    <line x1="20" y1="80" x2="140" y2="80" stroke="currentColor" strokeWidth="1.4" opacity="0.45" strokeDasharray="3 3" />

    {/* 4x4 Sloped Wedge Blocks with Directional Slope Shading & Crest Lines */}
    {[
      [0, 1, 0, 1],
      [3, 2, 3, 2],
      [0, 1, 0, 1],
      [3, 2, 3, 2],
    ].map((rowDirs, r) =>
      rowDirs.map((dir, c) => {
        const x = 25 + c * 28.5;
        const y = 25 + r * 28.5;
        const s = 24.5;
        const cx = x + s / 2;
        const cy = y + s / 2;
        const isAccent = (r + c) % 3 === 0;
        const rot = dir * 90;
        return (
          <g key={`ang-${r}-${c}`} transform={`rotate(${rot} ${cx} ${cy})`}>
            <rect
              x={x}
              y={y}
              width={s}
              height={s}
              rx="2"
              fill={isAccent ? 'rgba(245, 158, 11, 0.14)' : 'rgba(56, 189, 248, 0.12)'}
              stroke={isAccent ? 'rgba(245, 158, 11, 0.95)' : 'currentColor'}
              strokeWidth={isAccent ? '1.6' : '1.3'}
            />
            {/* High-Side Slope Wedge Crest */}
            <polygon
              points={`${x + 2},${y + 2} ${x + s - 2},${y + 2} ${x + s - 2},${y + 9.5} ${x + 2},${y + 9.5}`}
              fill={isAccent ? 'rgba(245, 158, 11, 0.34)' : 'rgba(56, 189, 248, 0.28)'}
            />
            <line
              x1={x + 4}
              y1={y + 9.5}
              x2={x + s - 4}
              y2={y + 9.5}
              stroke={isAccent ? 'rgba(245, 158, 11, 0.95)' : 'currentColor'}
              strokeWidth="1.2"
              opacity="0.85"
            />
            <line
              x1={cx}
              y1={y + 13}
              x2={cx}
              y2={y + 20}
              stroke={isAccent ? 'rgba(245, 158, 11, 0.85)' : 'currentColor'}
              strokeWidth="1.2"
              opacity="0.6"
            />
          </g>
        );
      })
    )}

    {/* Plus-Cross Socket Joinery Indicators */}
    <g stroke="#38bdf8" strokeWidth="2.2" strokeLinecap="round">
      <line x1="76" y1="51.5" x2="84" y2="51.5" />
      <line x1="80" y1="47.5" x2="80" y2="55.5" />
      <line x1="47.5" y1="80" x2="55.5" y2="80" />
      <line x1="51.5" y1="76" x2="51.5" y2="84" />
    </g>
  </svg>
);

export const TriangleSystemIcon: React.FC<{ className?: string }> = ({
  className = 'w-20 h-20 sm:w-24 sm:h-24 stroke-cyan-400 fill-none group-hover:scale-105 transition-transform duration-300',
}) => (
  <svg
    viewBox="0 0 160 160"
    className={className}
    strokeWidth="2.5"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <polygon points="80,18 145,130 15,130" stroke="currentColor" strokeWidth="2.5" />
    <polygon points="80,130 112.5,74 47.5,74" stroke="currentColor" strokeWidth="2" fill="rgba(6, 182, 212, 0.12)" />
    <line x1="80" y1="18" x2="80" y2="74" stroke="currentColor" strokeDasharray="3 3" opacity="0.6" />
    <line x1="145" y1="130" x2="96" y2="102" stroke="currentColor" strokeDasharray="3 3" opacity="0.6" />
    <line x1="15" y1="130" x2="64" y2="102" stroke="currentColor" strokeDasharray="3 3" opacity="0.6" />
    <polygon points="80,18 112.5,74 47.5,74" fill="rgba(6, 182, 212, 0.05)" />
    <polygon points="47.5,74 80,130 15,130" fill="rgba(6, 182, 212, 0.15)" />
    <polygon points="112.5,74 145,130 80,130" fill="rgba(6, 182, 212, 0.2)" />
    <line x1="80" y1="92" x2="80" y2="104" stroke="currentColor" strokeWidth="3" />
    <line x1="80" y1="92" x2="69" y2="86" stroke="currentColor" strokeWidth="3" />
    <line x1="80" y1="92" x2="91" y2="86" stroke="currentColor" strokeWidth="3" />
    <circle cx="80" cy="92" r="3.5" fill="currentColor" />
    <circle cx="80" cy="30" r="3" stroke="currentColor" strokeWidth="1.5" />
    <circle cx="30" cy="120" r="3" stroke="currentColor" strokeWidth="1.5" />
    <circle cx="130" cy="120" r="3" stroke="currentColor" strokeWidth="1.5" />
  </svg>
);

export const HexagonSystemIcon: React.FC<{ className?: string }> = ({
  className = 'w-20 h-20 sm:w-24 sm:h-24 stroke-cyan-400 fill-none group-hover:scale-105 transition-transform duration-300',
}) => (
  <svg
    viewBox="0 0 160 160"
    className={className}
    strokeWidth="2.5"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <polygon points="80,15 136,47 136,113 80,145 24,113 24,47" stroke="currentColor" strokeWidth="2.5" />
    <polygon points="80,27 125,53 125,107 80,133 35,107 35,53" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 3" opacity="0.6" />
    <line x1="80" y1="80" x2="35" y2="53" stroke="currentColor" strokeWidth="2" />
    <line x1="80" y1="80" x2="125" y2="53" stroke="currentColor" strokeWidth="2" />
    <line x1="80" y1="80" x2="125" y2="107" stroke="currentColor" strokeWidth="2" />
    <line x1="80" y1="80" x2="80" y2="133" stroke="currentColor" strokeWidth="2" />
    <line x1="80" y1="80" x2="35" y2="107" stroke="currentColor" strokeWidth="2" />
    <line x1="80" y1="80" x2="80" y2="27" stroke="currentColor" strokeWidth="2" />
    <polygon points="80,80 35,53 80,27" fill="rgba(6, 182, 212, 0.25)" />
    <polygon points="80,80 80,27 125,53" fill="rgba(6, 182, 212, 0.12)" />
    <polygon points="80,80 125,53 125,107" fill="rgba(6, 182, 212, 0.35)" />
    <polygon points="80,80 125,107 80,133" fill="rgba(6, 182, 212, 0.18)" />
    <polygon points="80,80 80,133 35,107" fill="rgba(6, 182, 212, 0.08)" />
    <polygon points="80,80 35,107 35,53" fill="rgba(6, 182, 212, 0.3)" />
  </svg>
);

export const OrigamiSystemIcon: React.FC<{ className?: string }> = ({
  className = 'w-20 h-20 sm:w-24 sm:h-24 stroke-cyan-400 fill-none group-hover:scale-105 transition-transform duration-300',
}) => (
  <svg
    viewBox="0 0 160 160"
    className={className}
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {/* 2x2 Rotated Origami Square Tiles Showing Seamless Symmetric Midpoint Ridges */}
    <rect x="20" y="20" width="120" height="120" stroke="currentColor" strokeWidth="2.4" />
    <line x1="80" y1="20" x2="80" y2="140" stroke="currentColor" strokeWidth="1.6" opacity="0.7" />
    <line x1="20" y1="80" x2="140" y2="80" stroke="currentColor" strokeWidth="1.6" opacity="0.7" />

    {/* Top-Left Tile (0°) */}
    <polygon points="20,20 50,20 45,39" fill="rgba(6, 182, 212, 0.14)" stroke="currentColor" strokeWidth="1.4" />
    <polygon points="50,20 80,20 58,46 45,39" fill="rgba(6, 182, 212, 0.32)" stroke="currentColor" strokeWidth="1.4" />
    <polygon points="43,53 58,46 80,50 50,80" fill="rgba(6, 182, 212, 0.22)" stroke="currentColor" strokeWidth="1.4" />
    <polygon points="20,50 45,39 43,53 20,80" fill="rgba(6, 182, 212, 0.08)" stroke="currentColor" strokeWidth="1.4" />
    <polygon points="45,39 58,46 43,53" fill="rgba(245, 158, 11, 0.35)" stroke="currentColor" strokeWidth="1.6" />

    {/* Top-Right Tile (90° CW) */}
    <polygon points="110,20 140,20 140,50 118,45" fill="rgba(6, 182, 212, 0.18)" stroke="currentColor" strokeWidth="1.4" />
    <polygon points="140,50 140,80 112,58 118,45" fill="rgba(6, 182, 212, 0.36)" stroke="currentColor" strokeWidth="1.4" />
    <polygon points="105,43 118,45 112,58" fill="rgba(245, 158, 11, 0.35)" stroke="currentColor" strokeWidth="1.6" />
    <polygon points="80,50 105,43 112,58 110,80" fill="rgba(6, 182, 212, 0.12)" stroke="currentColor" strokeWidth="1.4" />

    {/* Bottom-Left Tile (270° CW) */}
    <polygon points="20,110 42,115 48,102 20,80" fill="rgba(6, 182, 212, 0.28)" stroke="currentColor" strokeWidth="1.4" />
    <polygon points="42,115 55,117 48,102" fill="rgba(245, 158, 11, 0.35)" stroke="currentColor" strokeWidth="1.6" />
    <polygon points="50,80 80,110 55,117 48,102" fill="rgba(6, 182, 212, 0.16)" stroke="currentColor" strokeWidth="1.4" />

    {/* Bottom-Right Tile (180°) */}
    <polygon points="102,114 115,121 117,107" fill="rgba(245, 158, 11, 0.35)" stroke="currentColor" strokeWidth="1.6" />
    <polygon points="80,110 110,80 117,107 102,114" fill="rgba(6, 182, 212, 0.24)" stroke="currentColor" strokeWidth="1.4" />
    <polygon points="115,121 140,110 140,140 110,140" fill="rgba(6, 182, 212, 0.34)" stroke="currentColor" strokeWidth="1.4" />

    {/* Dual Ducktail Key Bridge Indicator at Center Seam */}
    <polygon points="73,46 80,49 87,46 87,54 80,51 73,54" fill="rgba(56, 189, 248, 0.45)" stroke="currentColor" strokeWidth="1.5" />
    <polygon points="46,73 49,80 46,87 54,87 51,80 54,73" fill="rgba(56, 189, 248, 0.45)" stroke="currentColor" strokeWidth="1.5" />
  </svg>
);

export const FlutedSystemIcon: React.FC<{ className?: string }> = ({
  className = 'w-20 h-20 sm:w-24 sm:h-24 stroke-cyan-400 fill-none group-hover:scale-105 transition-transform duration-300',
}) => (
  <svg
    viewBox="0 0 160 160"
    className={className}
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {/* Outer 2x2 Tile Boundary */}
    <rect x="20" y="20" width="120" height="120" stroke="currentColor" strokeWidth="2.4" />
    <line x1="80" y1="20" x2="80" y2="140" stroke="currentColor" strokeWidth="1.8" />
    <line x1="20" y1="80" x2="140" y2="80" stroke="currentColor" strokeWidth="1.8" />

    {/* Top-Left Quadrant: Vertical Acoustic Ribs */}
    <rect x="20" y="20" width="60" height="60" fill="rgba(6, 182, 212, 0.10)" />
    {[27.5, 35, 42.5, 50, 57.5, 65, 72.5].map((x) => (
      <line key={`tl-${x}`} x1={x} y1="22" x2={x} y2="78" stroke="currentColor" strokeWidth="1.6" />
    ))}

    {/* Top-Right Quadrant: Horizontal Acoustic Ribs */}
    <rect x="80" y="20" width="60" height="60" fill="rgba(6, 182, 212, 0.22)" />
    {[27.5, 35, 42.5, 50, 57.5, 65, 72.5].map((y) => (
      <line key={`tr-${y}`} x1="82" y1={y} x2="138" y2={y} stroke="currentColor" strokeWidth="1.6" />
    ))}

    {/* Bottom-Left Quadrant: Horizontal Acoustic Ribs */}
    <rect x="20" y="80" width="60" height="60" fill="rgba(6, 182, 212, 0.22)" />
    {[87.5, 95, 102.5, 110, 117.5, 125, 132.5].map((y) => (
      <line key={`bl-${y}`} x1="22" y1={y} x2="78" y2={y} stroke="currentColor" strokeWidth="1.6" />
    ))}

    {/* Bottom-Right Quadrant: Vertical Acoustic Ribs */}
    <rect x="80" y="80" width="60" height="60" fill="rgba(6, 182, 212, 0.14)" />
    {[87.5, 95, 102.5, 110, 117.5, 125, 132.5].map((x) => (
      <line key={`br-${x}`} x1={x} y1="82" x2={x} y2="138" stroke="currentColor" strokeWidth="1.6" />
    ))}

    {/* Sawtooth Cross-Section Highlight on Top Edge */}
    <polyline
      points="20,20 23.75,15 27.5,20 31.25,15 35,20 38.75,15 42.5,20 46.25,15 50,20 53.75,15 57.5,20 61.25,15 65,20 68.75,15 72.5,20 76.25,15 80,20"
      stroke="rgba(245, 158, 11, 0.9)"
      strokeWidth="1.5"
      fill="none"
    />

    {/* Dual Ducktail Key Bridge Indicators */}
    <polygon points="73,46 80,49 87,46 87,54 80,51 73,54" fill="rgba(56, 189, 248, 0.55)" stroke="currentColor" strokeWidth="1.5" />
    <polygon points="46,73 49,80 46,87 54,87 51,80 54,73" fill="rgba(56, 189, 248, 0.55)" stroke="currentColor" strokeWidth="1.5" />
  </svg>
);

export const HexSlattedSystemIcon: React.FC<{ className?: string }> = ({
  className = 'w-20 h-20 sm:w-24 sm:h-24 stroke-cyan-400 fill-none group-hover:scale-105 transition-transform duration-300',
}) => (
  <svg
    viewBox="0 0 160 160"
    className={className}
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {/* Flat-Top Regular Hexagon Outer Perimeter */}
    <polygon
      points="142,80 111,26 49,26 18,80 49,134 111,134"
      fill="rgba(245, 158, 11, 0.08)"
      stroke="currentColor"
      strokeWidth="2.5"
    />

    {/* Right 1/3 Triangle Wing: Vertical Slats */}
    <polygon points="80,80 111,26 142,80 111,134" fill="rgba(6, 182, 212, 0.14)" stroke="none" />
    <line x1="90" y1="63" x2="90" y2="97" stroke="currentColor" strokeWidth="1.5" />
    <line x1="100" y1="45" x2="100" y2="115" stroke="currentColor" strokeWidth="1.5" />
    <line x1="110" y1="28" x2="110" y2="132" stroke="currentColor" strokeWidth="1.5" />
    <line x1="120" y1="42" x2="120" y2="118" stroke="currentColor" strokeWidth="1.5" />
    <line x1="130" y1="59" x2="130" y2="101" stroke="currentColor" strokeWidth="1.5" />

    {/* Top-Left 2/3 Wing: Horizontal Slats */}
    {[35, 44, 53, 62, 71].map((y) => {
      const t = (80 - y) / 54;
      const xStart = 18 + t * 31;
      const xEnd = 80 + t * 31;
      return <line key={`th-${y}`} x1={xStart} y1={y} x2={xEnd} y2={y} stroke="currentColor" strokeWidth="1.5" />;
    })}

    {/* Mirrored Bottom-Left 2/3 Wing: Horizontal Slats */}
    {[89, 98, 107, 116, 125].map((y) => {
      const t = (y - 80) / 54;
      const xStart = 18 + t * 31;
      const xEnd = 80 + t * 31;
      return <line key={`bh-${y}`} x1={xStart} y1={y} x2={xEnd} y2={y} stroke="currentColor" strokeWidth="1.5" />;
    })}

    {/* Horizontal Mirror Axis + 60° Mitre Seams */}
    <line x1="18" y1="80" x2="80" y2="80" stroke="rgba(245, 158, 11, 0.95)" strokeWidth="2" />
    <line x1="80" y1="80" x2="111" y2="26" stroke="rgba(245, 158, 11, 0.95)" strokeWidth="2" />
    <line x1="80" y1="80" x2="111" y2="134" stroke="rgba(245, 158, 11, 0.95)" strokeWidth="2" />

    {/* Edge Dual Ducktail Slot Indicators */}
    <polygon points="75,22 80,25 85,22 85,29 80,26 75,29" fill="rgba(56, 189, 248, 0.65)" stroke="currentColor" strokeWidth="1.2" />
    <polygon points="75,131 80,134 85,131 85,138 80,135 75,138" fill="rgba(56, 189, 248, 0.65)" stroke="currentColor" strokeWidth="1.2" />
  </svg>
);

export const LatticeSystemIcon: React.FC<{ className?: string }> = ({
  className = 'w-20 h-20 sm:w-24 sm:h-24 stroke-cyan-400 fill-none group-hover:scale-105 transition-transform duration-300',
}) => (
  <svg
    viewBox="0 0 160 160"
    className={className}
    strokeWidth="2.0"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {/* 3x2 Modular Fin Lattice Wall Frame */}
    <rect x="14" y="36" width="132" height="88" fill="rgba(6, 182, 212, 0.06)" stroke="currentColor" strokeWidth="2.4" />
    <line x1="58" y1="36" x2="58" y2="124" stroke="currentColor" strokeWidth="1.6" opacity="0.65" />
    <line x1="102" y1="36" x2="102" y2="124" stroke="currentColor" strokeWidth="1.6" opacity="0.65" />
    <line x1="14" y1="80" x2="146" y2="80" stroke="currentColor" strokeWidth="1.6" opacity="0.65" />

    {/* Top-Left: Diagonal Fins */}
    <line x1="25" y1="36" x2="14" y2="47" stroke="currentColor" strokeWidth="1.5" />
    <line x1="39" y1="36" x2="14" y2="61" stroke="currentColor" strokeWidth="1.5" />
    <line x1="53" y1="36" x2="14" y2="75" stroke="currentColor" strokeWidth="1.5" />
    <line x1="58" y1="45" x2="23" y2="80" stroke="currentColor" strokeWidth="1.5" />
    <line x1="58" y1="59" x2="37" y2="80" stroke="currentColor" strokeWidth="1.5" />

    {/* Top-Center & Bottom-Center: Flowing Concentric Quarter-Arcs */}
    <path d="M58,68 A12,12 0 0,1 70,80" stroke="rgba(245, 158, 11, 0.9)" strokeWidth="1.7" />
    <path d="M58,56 A24,24 0 0,1 82,80" stroke="rgba(245, 158, 11, 0.9)" strokeWidth="1.7" />
    <path d="M58,44 A36,36 0 0,1 94,80" stroke="rgba(245, 158, 11, 0.9)" strokeWidth="1.7" />

    <path d="M90,80 A12,12 0 0,0 102,92" stroke="rgba(245, 158, 11, 0.9)" strokeWidth="1.7" />
    <path d="M78,80 A24,24 0 0,0 102,104" stroke="rgba(245, 158, 11, 0.9)" strokeWidth="1.7" />
    <path d="M66,80 A36,36 0 0,0 102,116" stroke="rgba(245, 158, 11, 0.9)" strokeWidth="1.7" />

    {/* Top-Right: Chevron Bend Fins */}
    <polyline points="113,36 113,69 146,69" stroke="currentColor" strokeWidth="1.5" />
    <polyline points="124,36 124,58 146,58" stroke="currentColor" strokeWidth="1.5" />
    <polyline points="135,36 135,47 146,47" stroke="currentColor" strokeWidth="1.5" />

    {/* Bottom-Left: Straight Horizontal Fins */}
    <line x1="16" y1="91" x2="56" y2="91" stroke="currentColor" strokeWidth="1.5" />
    <line x1="16" y1="102" x2="56" y2="102" stroke="currentColor" strokeWidth="1.5" />
    <line x1="16" y1="113" x2="56" y2="113" stroke="currentColor" strokeWidth="1.5" />

    {/* Bottom-Right: Mirrored Diagonal Fins */}
    <line x1="102" y1="91" x2="113" y2="80" stroke="currentColor" strokeWidth="1.5" />
    <line x1="102" y1="105" x2="127" y2="80" stroke="currentColor" strokeWidth="1.5" />
    <line x1="102" y1="119" x2="141" y2="80" stroke="currentColor" strokeWidth="1.5" />
    <line x1="111" y1="124" x2="146" y2="89" stroke="currentColor" strokeWidth="1.5" />
    <line x1="125" y1="124" x2="146" y2="103" stroke="currentColor" strokeWidth="1.5" />

    {/* 4-Way Interior Cross (+) Connectors */}
    <path d="M53,80 L63,80 M58,75 L58,85" stroke="#38bdf8" strokeWidth="2.8" />
    <path d="M97,80 L107,80 M102,75 L102,85" stroke="#38bdf8" strokeWidth="2.8" />

    {/* 2-Way Exterior Boundary (T) Clips */}
    <path d="M53,36 L63,36 M58,36 L58,42" stroke="#f59e0b" strokeWidth="2.6" />
    <path d="M97,36 L107,36 M102,36 L102,42" stroke="#f59e0b" strokeWidth="2.6" />
    <path d="M53,124 L63,124 M58,124 L58,118" stroke="#f59e0b" strokeWidth="2.6" />
    <path d="M97,124 L107,124 M102,124 L102,118" stroke="#f59e0b" strokeWidth="2.6" />
  </svg>
);

export const ArcReliefSystemIcon: React.FC<{ className?: string }> = ({
  className = 'w-20 h-20 sm:w-24 sm:h-24 stroke-cyan-400 fill-none group-hover:scale-105 transition-transform duration-300',
}) => (
  <svg
    viewBox="0 0 160 160"
    className={className}
    strokeWidth="2.0"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {/* 2x2 Concentric Embossed Relief Square Tiles */}
    <rect x="20" y="20" width="120" height="120" fill="rgba(6, 182, 212, 0.06)" stroke="currentColor" strokeWidth="2.4" />
    <line x1="80" y1="20" x2="80" y2="140" stroke="currentColor" strokeWidth="1.7" opacity="0.7" />
    <line x1="20" y1="80" x2="140" y2="80" stroke="currentColor" strokeWidth="1.7" opacity="0.7" />

    {/* Top-Left Tile: Quarter-Arc centered at (80, 80) */}
    <path d="M65,80 A15,15 0 0,1 80,65" stroke="currentColor" strokeWidth="1.8" />
    <path d="M50,80 A30,30 0 0,1 80,50" stroke="currentColor" strokeWidth="1.8" />
    <path d="M35,80 A45,45 0 0,1 80,35" stroke="currentColor" strokeWidth="1.8" />
    <path d="M22,74 A58,58 0 0,1 74,22" stroke="currentColor" strokeWidth="1.6" opacity="0.6" />

    {/* Top-Right Tile: Edge Semi-Arch centered at (80, 50) + parallel tangent */}
    <path d="M80,65 A15,15 0 0,1 95,80" stroke="rgba(245, 158, 11, 0.9)" strokeWidth="1.8" />
    <path d="M80,50 A30,30 0 0,1 110,80" stroke="rgba(245, 158, 11, 0.9)" strokeWidth="1.8" />
    <path d="M80,35 A45,45 0 0,1 125,80" stroke="rgba(245, 158, 11, 0.9)" strokeWidth="1.8" />
    <path d="M86,22 A58,58 0 0,1 138,74" stroke="rgba(245, 158, 11, 0.6)" strokeWidth="1.6" />

    {/* Bottom-Left Tile: Parallel Fluted Ribs flowing into Quarter-Arc */}
    <line x1="22" y1="95" x2="78" y2="95" stroke="currentColor" strokeWidth="1.8" />
    <line x1="22" y1="110" x2="78" y2="110" stroke="currentColor" strokeWidth="1.8" />
    <line x1="22" y1="125" x2="78" y2="125" stroke="currentColor" strokeWidth="1.8" />

    {/* Bottom-Right Tile: Twin Opposing Corner Arcs */}
    <path d="M80,95 A15,15 0 0,0 95,80" stroke="currentColor" strokeWidth="1.8" />
    <path d="M80,110 A30,30 0 0,0 110,80" stroke="currentColor" strokeWidth="1.8" />
    <path d="M80,125 A45,45 0 0,0 125,80" stroke="currentColor" strokeWidth="1.8" />
    <path d="M125,140 A15,15 0 0,1 140,125" stroke="rgba(245, 158, 11, 0.85)" strokeWidth="1.8" />
    <path d="M110,140 A30,30 0 0,1 140,110" stroke="rgba(245, 158, 11, 0.85)" strokeWidth="1.8" />

    {/* Dual Ducktail Bowtie Joinery Keys along seams */}
    <polygon points="73,46 80,49 87,46 87,54 80,51 73,54" fill="rgba(56, 189, 248, 0.65)" stroke="#38bdf8" strokeWidth="1.4" />
    <polygon points="46,103 49,110 46,117 54,117 51,110 54,103" transform="translate(0,-30)" fill="rgba(56, 189, 248, 0.65)" stroke="#38bdf8" strokeWidth="1.4" />
  </svg>
);

export const RibbonSystemIcon: React.FC<{ className?: string }> = ({
  className = 'w-20 h-20 sm:w-24 sm:h-24 stroke-cyan-400 fill-none group-hover:scale-105 transition-transform duration-300',
}) => (
  <svg
    viewBox="0 0 160 160"
    className={className}
    strokeWidth="2.0"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {/* 2x2 Recessed Smooth Stone Base + Raised Fluted Tracks */}
    <rect x="20" y="20" width="120" height="120" fill="rgba(148, 163, 184, 0.08)" stroke="currentColor" strokeWidth="2.4" />
    <line x1="80" y1="20" x2="80" y2="140" stroke="currentColor" strokeWidth="1.6" opacity="0.55" />
    <line x1="20" y1="80" x2="140" y2="80" stroke="currentColor" strokeWidth="1.6" opacity="0.55" />

    {/* Top-Left: Curved 90° Ribbon Track (inner & outer negative space visible) */}
    <path d="M36,80 A44,44 0 0,1 80,36 L80,64 A16,16 0 0,0 64,80 Z" fill="rgba(245, 158, 11, 0.16)" stroke="none" />
    <path d="M62,80 A18,18 0 0,1 80,62" stroke="currentColor" strokeWidth="1.3" />
    <path d="M55,80 A25,25 0 0,1 80,55" stroke="currentColor" strokeWidth="1.3" />
    <path d="M48,80 A32,32 0 0,1 80,48" stroke="currentColor" strokeWidth="1.3" />
    <path d="M41,80 A39,39 0 0,1 80,41" stroke="currentColor" strokeWidth="1.3" />
    <path d="M34,80 A46,46 0 0,1 80,34" stroke="currentColor" strokeWidth="1.3" />

    {/* Top-Right: Straight Centered Fluted Track */}
    <rect x="80" y="34" width="60" height="32" fill="rgba(6, 182, 212, 0.16)" stroke="none" />
    {[38, 44, 50, 56, 62].map((y) => (
      <line key={`rt-${y}`} x1="82" y1={y} x2="138" y2={y} stroke="rgba(245, 158, 11, 0.9)" strokeWidth="1.3" />
    ))}

    {/* Bottom-Left: Perpendicular Split Flute T-Junction */}
    <rect x="34" y="80" width="32" height="60" fill="rgba(6, 182, 212, 0.16)" stroke="none" />
    {[38, 44, 50, 56, 62].map((x) => (
      <line key={`sv-${x}`} x1={x} y1="82" x2={x} y2="138" stroke="currentColor" strokeWidth="1.3" />
    ))}
    {[98, 104, 110, 116, 122].map((y) => (
      <line key={`sh-${y}`} x1="21" y1={y} x2="33" y2={y} stroke="rgba(245, 158, 11, 0.9)" strokeWidth="1.3" />
    ))}

    {/* Bottom-Right: Corner Quarter Fan Island */}
    <path d="M80,140 L80,98 A42,42 0 0,1 122,140 Z" fill="rgba(245, 158, 11, 0.16)" stroke="none" />
    <path d="M80,130 A10,10 0 0,1 90,140" stroke="currentColor" strokeWidth="1.3" />
    <path d="M80,122 A18,18 0 0,1 98,140" stroke="currentColor" strokeWidth="1.3" />
    <path d="M80,114 A26,26 0 0,1 106,140" stroke="currentColor" strokeWidth="1.3" />
    <path d="M80,106 A34,34 0 0,1 114,140" stroke="currentColor" strokeWidth="1.3" />
    <path d="M80,98 A42,42 0 0,1 122,140" stroke="currentColor" strokeWidth="1.3" />

    {/* Edge Dual Ducktail Bowtie Joinery Indicators */}
    <polygon points="73,46 80,49 87,46 87,54 80,51 73,54" fill="rgba(56, 189, 248, 0.7)" stroke="#38bdf8" strokeWidth="1.3" />
    <polygon points="46,73 49,80 46,87 54,87 51,80 54,73" fill="rgba(56, 189, 248, 0.7)" stroke="#38bdf8" strokeWidth="1.3" />
  </svg>
);

export const BauhausSystemIcon: React.FC<{ className?: string }> = ({
  className = 'w-20 h-20 sm:w-24 sm:h-24 stroke-cyan-400 fill-none group-hover:scale-105 transition-transform duration-300',
}) => (
  <svg
    viewBox="0 0 160 160"
    className={className}
    strokeWidth="2.0"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {/* 2x2 Architectural Building-Block Grid */}
    <rect x="20" y="20" width="120" height="120" fill="rgba(148, 163, 184, 0.08)" stroke="currentColor" strokeWidth="2.4" />
    <line x1="80" y1="20" x2="80" y2="140" stroke="currentColor" strokeWidth="1.5" opacity="0.55" />
    <line x1="20" y1="80" x2="140" y2="80" stroke="currentColor" strokeWidth="1.5" opacity="0.55" />

    {/* Top-Left: Quarter-Circle Wedge */}
    <path
      d="M27,73 L27,29 A44,44 0 0,1 71,73 Z"
      fill="rgba(245, 158, 11, 0.25)"
      stroke="rgba(245, 158, 11, 0.95)"
      strokeWidth="1.8"
    />

    {/* Top-Right: Normalized Circle (r=0.25) */}
    <circle
      cx="110"
      cy="50"
      r="16"
      fill="rgba(56, 189, 248, 0.25)"
      stroke="#38bdf8"
      strokeWidth="1.8"
    />

    {/* Bottom-Left: 4 Parallel Bars */}
    {[30, 41, 52, 63].map((x) => (
      <rect
        key={`bb-${x}`}
        x={x}
        y="90"
        width="6.5"
        height="40"
        rx="1"
        fill="rgba(56, 189, 248, 0.25)"
        stroke="currentColor"
        strokeWidth="1.4"
      />
    ))}

    {/* Bottom-Right: Right Triangle */}
    <polygon
      points="89,131 131,131 131,89"
      fill="rgba(245, 158, 11, 0.25)"
      stroke="rgba(245, 158, 11, 0.95)"
      strokeWidth="1.8"
    />

    {/* Edge Dual Ducktail Bowtie Joinery Indicators */}
    <polygon points="73,46 80,49 87,46 87,54 80,51 73,54" fill="rgba(56, 189, 248, 0.75)" stroke="#38bdf8" strokeWidth="1.3" />
    <polygon points="46,73 49,80 46,87 54,87 51,80 54,73" fill="rgba(56, 189, 248, 0.75)" stroke="#38bdf8" strokeWidth="1.3" />
  </svg>
);

export const WaveSystemIcon: React.FC<{ className?: string }> = ({
  className = 'w-20 h-20 sm:w-24 sm:h-24 stroke-cyan-400 fill-none group-hover:scale-105 transition-transform duration-300',
}) => (
  <svg
    viewBox="0 0 160 160"
    className={className}
    strokeWidth="2.0"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {/* 2x2 Continuous Wave Field & Rotating Pinwheel Matrix */}
    <rect x="20" y="20" width="120" height="120" fill="rgba(6, 182, 212, 0.06)" stroke="currentColor" strokeWidth="2.4" />
    <line x1="80" y1="20" x2="80" y2="140" stroke="currentColor" strokeWidth="1.5" opacity="0.55" />
    <line x1="20" y1="80" x2="140" y2="80" stroke="currentColor" strokeWidth="1.5" opacity="0.55" />

    {/* Sweeping Continuous Sine Wave Contours */}
    <path d="M22,42 Q50,24 80,40 T138,38" stroke="currentColor" strokeWidth="1.7" />
    <path d="M22,60 Q50,42 80,58 T138,56" stroke="rgba(245, 158, 11, 0.9)" strokeWidth="1.8" />
    <path d="M22,78 Q50,60 80,76 T138,74" stroke="currentColor" strokeWidth="1.7" />
    <path d="M22,98 Q50,80 80,96 T138,94" stroke="rgba(245, 158, 11, 0.9)" strokeWidth="1.8" />
    <path d="M22,118 Q50,100 80,116 T138,114" stroke="currentColor" strokeWidth="1.7" />
    <path d="M22,134 Q50,120 80,132 T138,130" stroke="currentColor" strokeWidth="1.5" opacity="0.7" />

    {/* Edge Dual Ducktail Bowtie Joinery Indicators */}
    <polygon points="73,46 80,49 87,46 87,54 80,51 73,54" fill="rgba(56, 189, 248, 0.75)" stroke="#38bdf8" strokeWidth="1.3" />
    <polygon points="46,73 49,80 46,87 54,87 51,80 54,73" fill="rgba(56, 189, 248, 0.75)" stroke="#38bdf8" strokeWidth="1.3" />
  </svg>
);

export const TopoSystemIcon: React.FC<{ className?: string }> = ({
  className = 'w-20 h-20 sm:w-24 sm:h-24 stroke-cyan-400 fill-none group-hover:scale-105 transition-transform duration-300',
}) => (
  <svg
    viewBox="0 0 160 160"
    className={className}
    strokeWidth="2.0"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {/* 2x2 Continuous Topographic Contour Tile Grid */}
    <rect x="20" y="20" width="120" height="120" fill="rgba(16, 185, 129, 0.06)" stroke="currentColor" strokeWidth="2.4" />
    <line x1="80" y1="20" x2="80" y2="140" stroke="currentColor" strokeWidth="1.4" opacity="0.5" />
    <line x1="20" y1="80" x2="140" y2="80" stroke="currentColor" strokeWidth="1.4" opacity="0.5" />

    {/* Nested Organic Contour Terraces Spanning Tile Borders */}
    <path
      d="M22,68 C40,34 62,22 96,24 C122,26 136,44 138,72 C140,104 118,132 84,136 C52,138 26,112 22,68 Z"
      fill="rgba(16, 185, 129, 0.08)"
      stroke="currentColor"
      strokeWidth="1.4"
    />
    <path
      d="M32,68 C46,42 66,32 94,34 C114,36 126,52 126,72 C126,96 108,118 82,120 C56,122 36,96 32,68 Z"
      fill="rgba(16, 185, 129, 0.14)"
      stroke="currentColor"
      strokeWidth="1.5"
    />
    <path
      d="M44,68 C54,48 70,42 90,44 C106,46 114,56 114,72 C114,88 100,104 80,104 C60,104 48,86 44,68 Z"
      fill="rgba(56, 189, 248, 0.18)"
      stroke="#38bdf8"
      strokeWidth="1.6"
    />
    {/* Primary Crest Peak */}
    <path
      d="M58,64 C64,52 76,50 86,52 C96,54 100,62 98,70 C96,80 86,86 74,84 C62,82 54,74 58,64 Z"
      fill="rgba(245, 158, 11, 0.25)"
      stroke="rgba(245, 158, 11, 0.95)"
      strokeWidth="1.7"
    />
    <ellipse cx="78" cy="66" rx="10" ry="7" fill="rgba(245, 158, 11, 0.42)" stroke="rgba(245, 158, 11, 1)" strokeWidth="1.6" />

    {/* Secondary Peak Contour Island */}
    <path
      d="M94,108 C102,98 118,98 128,108 C134,116 130,128 118,132 C104,134 90,120 94,108 Z"
      fill="rgba(56, 189, 248, 0.16)"
      stroke="currentColor"
      strokeWidth="1.4"
    />
    <ellipse cx="112" cy="116" rx="8" ry="5.5" fill="rgba(245, 158, 11, 0.35)" stroke="rgba(245, 158, 11, 0.9)" strokeWidth="1.4" />

    {/* Edge Dual Ducktail Bowtie Joinery Indicators */}
    <polygon points="73,46 80,49 87,46 87,54 80,51 73,54" fill="rgba(56, 189, 248, 0.78)" stroke="#38bdf8" strokeWidth="1.3" />
    <polygon points="46,73 49,80 46,87 54,87 51,80 54,73" fill="rgba(56, 189, 248, 0.78)" stroke="#38bdf8" strokeWidth="1.3" />
  </svg>
);

export const VoronoiSystemIcon: React.FC<{ className?: string }> = ({
  className = 'w-20 h-20 sm:w-24 sm:h-24 stroke-cyan-400 fill-none group-hover:scale-105 transition-transform duration-300',
}) => (
  <svg
    viewBox="0 0 160 160"
    className={className}
    strokeWidth="2.0"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    {/* 2x2 Voronoi Terrain Tile Matrix */}
    <rect x="20" y="20" width="120" height="120" fill="rgba(245, 158, 11, 0.05)" stroke="currentColor" strokeWidth="2.4" />
    <line x1="80" y1="20" x2="80" y2="140" stroke="currentColor" strokeWidth="1.3" opacity="0.45" strokeDasharray="3 3" />
    <line x1="20" y1="80" x2="140" y2="80" stroke="currentColor" strokeWidth="1.3" opacity="0.45" strokeDasharray="3 3" />

    {/* Crystalline Clipped Voronoi Facet Cells */}
    <polygon points="20,20 56,20 48,54 20,62" fill="rgba(56, 189, 248, 0.16)" stroke="currentColor" strokeWidth="1.5" />
    <polygon points="56,20 98,20 104,48 74,66 48,54" fill="rgba(245, 158, 11, 0.22)" stroke="rgba(245, 158, 11, 0.95)" strokeWidth="1.6" />
    <polygon points="98,20 140,20 140,62 104,48" fill="rgba(56, 189, 248, 0.12)" stroke="currentColor" strokeWidth="1.5" />
    <polygon points="20,62 48,54 74,66 64,104 20,98" fill="rgba(56, 189, 248, 0.10)" stroke="currentColor" strokeWidth="1.5" />
    <polygon points="74,66 104,48 140,62 140,98 106,108 64,104" fill="rgba(245, 158, 11, 0.14)" stroke="currentColor" strokeWidth="1.6" />
    <polygon points="20,98 64,104 54,140 20,140" fill="rgba(245, 158, 11, 0.18)" stroke="rgba(245, 158, 11, 0.85)" strokeWidth="1.5" />
    <polygon points="64,104 106,108 98,140 54,140" fill="rgba(56, 189, 248, 0.16)" stroke="currentColor" strokeWidth="1.5" />
    <polygon points="106,108 140,98 140,140 98,140" fill="rgba(56, 189, 248, 0.22)" stroke="#38bdf8" strokeWidth="1.6" />

    {/* Crystalline Apex Radial Facet Lines */}
    <line x1="74" y1="66" x2="77" y2="43" stroke="rgba(245, 158, 11, 0.7)" strokeWidth="1.2" />
    <line x1="104" y1="48" x2="77" y2="43" stroke="rgba(245, 158, 11, 0.7)" strokeWidth="1.2" />
    <line x1="48" y1="54" x2="77" y2="43" stroke="rgba(245, 158, 11, 0.7)" strokeWidth="1.2" />
    <circle cx="77" cy="43" r="2.2" fill="rgba(245, 158, 11, 1)" />

    <line x1="64" y1="104" x2="108" y2="82" stroke="currentColor" strokeWidth="1.1" opacity="0.6" />
    <line x1="106" y1="108" x2="108" y2="82" stroke="currentColor" strokeWidth="1.1" opacity="0.6" />
    <circle cx="108" cy="82" r="2.0" fill="#38bdf8" />

    {/* Edge Dual Ducktail Bowtie Joinery Indicators */}
    <polygon points="73,46 80,49 87,46 87,54 80,51 73,54" fill="rgba(56, 189, 248, 0.8)" stroke="#38bdf8" strokeWidth="1.3" />
    <polygon points="46,73 49,80 46,87 54,87 51,80 54,73" fill="rgba(56, 189, 248, 0.8)" stroke="#38bdf8" strokeWidth="1.3" />
  </svg>
);

export const PerforatedSystemIcon: React.FC<{ className?: string }> = ({ className = 'w-12 h-12' }) => (
  <svg
    viewBox="0 0 160 160"
    className={className}
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
  >
    {/* 2x2 Rotatable Perforated Gradient Tile Matrix */}
    <rect x="20" y="20" width="120" height="120" fill="rgba(56, 189, 248, 0.06)" stroke="currentColor" strokeWidth="2.4" />
    <line x1="80" y1="20" x2="80" y2="140" stroke="currentColor" strokeWidth="1.4" opacity="0.5" strokeDasharray="3 3" />
    <line x1="20" y1="80" x2="140" y2="80" stroke="currentColor" strokeWidth="1.4" opacity="0.5" strokeDasharray="3 3" />

    {/* Graduated Perforation Grid Circles (4x4 across 2x2 emblem) */}
    {[0, 1, 2, 3, 4, 5].map((r) =>
      [0, 1, 2, 3, 4, 5].map((c) => {
        const cx = 31 + c * 19.6;
        const cy = 31 + r * 19.6;
        const t = (c + (5 - r)) / 10;
        const rad = 1.6 + t * 5.6;
        const isLarge = t > 0.55;
        return (
          <circle
            key={`pg-${r}-${c}`}
            cx={cx}
            cy={cy}
            r={rad}
            fill={isLarge ? 'rgba(56, 189, 248, 0.25)' : 'rgba(245, 158, 11, 0.22)'}
            stroke={isLarge ? '#38bdf8' : 'currentColor'}
            strokeWidth={isLarge ? '1.6' : '1.2'}
          />
        );
      })
    )}

    {/* Edge Dual Ducktail Bowtie Joinery Indicators */}
    <polygon points="73,46 80,49 87,46 87,54 80,51 73,54" fill="rgba(56, 189, 248, 0.85)" stroke="#38bdf8" strokeWidth="1.3" />
    <polygon points="46,73 49,80 46,87 54,87 51,80 54,73" fill="rgba(56, 189, 248, 0.85)" stroke="#38bdf8" strokeWidth="1.3" />
  </svg>
);

export const DiscFieldSystemIcon: React.FC<{ className?: string }> = ({
  className = 'w-20 h-20 sm:w-24 sm:h-24 stroke-cyan-400 fill-none group-hover:scale-105 transition-transform duration-300',
}) => (
  <svg
    viewBox="0 0 160 160"
    className={className}
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
  >
    {/* 2x2 Rotatable Parametric Disc Field Panel */}
    <rect x="20" y="20" width="120" height="120" rx="4" fill="rgba(148, 163, 184, 0.08)" stroke="currentColor" strokeWidth="2.4" />
    <line x1="80" y1="20" x2="80" y2="140" stroke="currentColor" strokeWidth="1.3" opacity="0.45" strokeDasharray="3 3" />
    <line x1="20" y1="80" x2="140" y2="80" stroke="currentColor" strokeWidth="1.3" opacity="0.45" strokeDasharray="3 3" />

    {/* Composed Disc Array with Subtle Jitter, Size Classes & Multi-Tone Depth */}
    {[
      { cx: 34, cy: 35, r: 7.4, tone: 'mid' },
      { cx: 53, cy: 33, r: 7.8, tone: 'light' },
      { cx: 70, cy: 36, r: 7.2, tone: 'dark' },
      { cx: 90, cy: 34, r: 8.6, tone: 'accent' },
      { cx: 109, cy: 36, r: 7.5, tone: 'light' },
      { cx: 127, cy: 34, r: 7.2, tone: 'mid' },

      { cx: 36, cy: 54, r: 8.4, tone: 'accent' },
      { cx: 55, cy: 56, r: 7.2, tone: 'dark' },
      { cx: 71, cy: 52, r: 7.5, tone: 'light' },
      { cx: 91, cy: 55, r: 7.3, tone: 'mid' },
      { cx: 108, cy: 53, r: 8.8, tone: 'accent' },
      { cx: 126, cy: 56, r: 7.4, tone: 'light' },

      { cx: 33, cy: 73, r: 7.2, tone: 'light' },
      { cx: 52, cy: 74, r: 7.6, tone: 'mid' },
      { cx: 70, cy: 71, r: 8.4, tone: 'accent' },
      { cx: 89, cy: 73, r: 7.4, tone: 'dark' },
      { cx: 127, cy: 74, r: 7.5, tone: 'mid' },

      { cx: 35, cy: 92, r: 7.5, tone: 'dark' },
      { cx: 54, cy: 91, r: 8.6, tone: 'accent' },
      { cx: 72, cy: 94, r: 7.2, tone: 'light' },
      { cx: 91, cy: 92, r: 7.6, tone: 'mid' },
      { cx: 109, cy: 94, r: 7.3, tone: 'dark' },
      { cx: 126, cy: 91, r: 8.4, tone: 'accent' },

      { cx: 34, cy: 111, r: 7.8, tone: 'light' },
      { cx: 53, cy: 113, r: 7.3, tone: 'mid' },
      { cx: 71, cy: 110, r: 7.5, tone: 'dark' },
      { cx: 90, cy: 112, r: 8.5, tone: 'accent' },
      { cx: 108, cy: 110, r: 7.4, tone: 'light' },

      { cx: 36, cy: 128, r: 7.3, tone: 'mid' },
      { cx: 55, cy: 127, r: 7.5, tone: 'light' },
      { cx: 91, cy: 129, r: 7.2, tone: 'mid' },
      { cx: 109, cy: 127, r: 7.6, tone: 'dark' },
      { cx: 127, cy: 128, r: 7.4, tone: 'light' },
    ].map((d, idx) => (
      <g key={`df-${idx}`}>
        <circle
          cx={d.cx + 1.1}
          cy={d.cy + 1.4}
          r={d.r}
          fill="rgba(15, 23, 42, 0.35)"
        />
        <circle
          cx={d.cx}
          cy={d.cy}
          r={d.r}
          fill={
            d.tone === 'accent'
              ? 'rgba(245, 158, 11, 0.28)'
              : d.tone === 'light'
              ? 'rgba(241, 245, 249, 0.24)'
              : d.tone === 'mid'
              ? 'rgba(56, 189, 248, 0.20)'
              : 'rgba(148, 163, 184, 0.22)'
          }
          stroke={d.tone === 'accent' ? 'rgba(245, 158, 11, 0.95)' : 'currentColor'}
          strokeWidth={d.tone === 'accent' ? '1.6' : '1.3'}
        />
      </g>
    ))}

    {/* Edge Dual Ducktail Bowtie Joinery Indicators */}
    <polygon points="73,46 80,49 87,46 87,54 80,51 73,54" fill="rgba(56, 189, 248, 0.85)" stroke="#38bdf8" strokeWidth="1.3" />
    <polygon points="46,73 49,80 46,87 54,87 51,80 54,73" fill="rgba(56, 189, 248, 0.85)" stroke="#38bdf8" strokeWidth="1.3" />
  </svg>
);

export const AngledCylinderSystemIcon: React.FC<{ className?: string }> = ({
  className = 'w-20 h-20 sm:w-24 sm:h-24 stroke-cyan-400 fill-none group-hover:scale-105 transition-transform duration-300',
}) => (
  <svg
    viewBox="0 0 160 160"
    className={className}
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
  >
    {/* 2x2 Aligned Angled-Cut Cylinder Array Blueprint */}
    <rect x="20" y="20" width="120" height="120" rx="4" fill="rgba(148, 163, 184, 0.08)" stroke="currentColor" strokeWidth="2.4" />
    <line x1="80" y1="20" x2="80" y2="140" stroke="currentColor" strokeWidth="1.3" opacity="0.45" strokeDasharray="3 3" />
    <line x1="20" y1="80" x2="140" y2="80" stroke="currentColor" strokeWidth="1.3" opacity="0.45" strokeDasharray="3 3" />

    {/* Strictly Aligned 6x6 Equal-Spaced Rows & Columns of Angled-Cut Cylinders */}
    {[31.5, 50, 68.5, 91.5, 110, 128.5].map((cy, r) =>
      [31.5, 50, 68.5, 91.5, 110, 128.5].map((cx, c) => {
        const quadX = c >= 3 ? 1 : 0;
        const quadY = r >= 3 ? 1 : 0;
        const tileRot =
          quadX === 0 && quadY === 0
            ? 0
            : quadX === 1 && quadY === 0
            ? 90
            : quadX === 1 && quadY === 1
            ? 180
            : 270;
        const isAccent = (r + c) % 4 === 0;
        return (
          <g key={`ac-${r}-${c}`} transform={`rotate(${tileRot} ${cx} ${cy})`}>
            <circle
              cx={cx + 0.9}
              cy={cy + 1.1}
              r={6.4}
              fill="rgba(15, 23, 42, 0.35)"
            />
            <circle
              cx={cx}
              cy={cy}
              r={6.4}
              fill={isAccent ? 'rgba(245, 158, 11, 0.18)' : 'rgba(56, 189, 248, 0.16)'}
              stroke={isAccent ? 'rgba(245, 158, 11, 0.95)' : 'currentColor'}
              strokeWidth={isAccent ? '1.5' : '1.25'}
            />
            {/* Slanted Cut Plane Highlight & Ridge Line */}
            <path
              d={`M ${cx - 4.4},${cy - 1.2} A 5.2,5.2 0 0,1 ${cx + 4.4},${cy - 1.2} L ${cx + 3.2},${cy - 3.6} A 4.4,4.4 0 0,0 ${cx - 3.2},${cy - 3.6} Z`}
              fill={isAccent ? 'rgba(245, 158, 11, 0.45)' : 'rgba(241, 245, 249, 0.28)'}
            />
            <line
              x1={cx - 3.6}
              y1={cy - 1.4}
              x2={cx + 3.6}
              y2={cy - 1.4}
              stroke={isAccent ? 'rgba(245, 158, 11, 0.95)' : 'currentColor'}
              strokeWidth="1"
              opacity="0.85"
            />
          </g>
        );
      })
    )}

    {/* Edge Dual Ducktail Bowtie Joinery Indicators */}
    <polygon points="73,46 80,49 87,46 87,54 80,51 73,54" fill="rgba(56, 189, 248, 0.85)" stroke="#38bdf8" strokeWidth="1.3" />
    <polygon points="46,73 49,80 46,87 54,87 51,80 54,73" fill="rgba(56, 189, 248, 0.85)" stroke="#38bdf8" strokeWidth="1.3" />
  </svg>
);

export const HilbertSystemIcon: React.FC<{ className?: string }> = ({
  className = 'w-20 h-20 sm:w-24 sm:h-24 stroke-cyan-400 fill-none group-hover:scale-105 transition-transform duration-300',
}) => (
  <svg viewBox="0 0 160 160" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="20" y="20" width="120" height="120" rx="4" fill="rgba(56, 189, 248, 0.06)" stroke="currentColor" strokeWidth="2.4" />
    <line x1="80" y1="20" x2="80" y2="140" stroke="currentColor" strokeWidth="1.3" opacity="0.45" strokeDasharray="3 3" />
    <line x1="20" y1="80" x2="140" y2="80" stroke="currentColor" strokeWidth="1.3" opacity="0.45" strokeDasharray="3 3" />

    {/* Order-2 Continuous Serpentine Hilbert Path across 4 Quadrant Tiles */}
    <path
      d="M 29,69 L 29,51 L 47,51 L 47,69 L 65,69 L 65,51 L 65,33 L 47,33 L 29,33 L 29,33 M 65,33 L 89,33 L 89,51 L 107,51 L 107,33 L 127,33 L 127,51 L 107,51 L 107,69 L 127,69 L 127,89 L 107,89 L 107,107 L 127,107 L 127,127 L 107,127 L 107,111 L 89,111 L 89,127 L 71,127 L 71,109 L 53,109 L 53,127 L 31,127 L 31,109 L 49,109 L 49,91 L 31,91"
      stroke="rgba(15, 23, 42, 0.55)"
      strokeWidth="9.5"
      strokeLinecap="square"
      strokeLinejoin="miter"
    />
    <path
      d="M 29,69 L 29,51 L 47,51 L 47,69 L 65,69 L 65,33 L 89,33 L 89,51 L 107,51 L 107,33 L 127,33 L 127,51 L 107,51 L 107,69 L 127,69 L 127,91 L 107,91 L 107,109 L 127,109 L 127,127 L 107,127 L 107,111 L 89,111 L 89,127 L 69,127 L 69,109 L 51,109 L 51,127 L 31,127 L 31,109 L 49,109 L 49,91 L 31,91"
      stroke="currentColor"
      strokeWidth="5.4"
      strokeLinecap="square"
      strokeLinejoin="miter"
    />
    <path
      d="M 29,69 L 29,51 L 47,51 L 47,69 L 65,69 L 65,33 L 89,33 L 89,51 L 107,51 L 107,33 L 127,33 L 127,51 L 107,51 L 107,69 L 127,69 L 127,91 L 107,91 L 107,109 L 127,109 L 127,127 L 107,127 L 107,111 L 89,111 L 89,127 L 69,127 L 69,109 L 51,109 L 51,127 L 31,127 L 31,109 L 49,109 L 49,91 L 31,91"
      stroke="rgba(245, 158, 11, 0.9)"
      strokeWidth="1.6"
      strokeLinecap="square"
      strokeLinejoin="miter"
    />

    <polygon points="73,46 80,49 87,46 87,54 80,51 73,54" fill="rgba(56, 189, 248, 0.85)" stroke="#38bdf8" strokeWidth="1.3" />
    <polygon points="46,73 49,80 46,87 54,87 51,80 54,73" fill="rgba(56, 189, 248, 0.85)" stroke="#38bdf8" strokeWidth="1.3" />
  </svg>
);

export const ScallopSystemIcon: React.FC<{ className?: string }> = ({
  className = 'w-20 h-20 sm:w-24 sm:h-24 stroke-cyan-400 fill-none group-hover:scale-105 transition-transform duration-300',
}) => (
  <svg viewBox="0 0 160 160" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="20" y="20" width="120" height="120" rx="4" fill="rgba(56, 189, 248, 0.06)" stroke="currentColor" strokeWidth="2.4" />
    <line x1="80" y1="20" x2="80" y2="140" stroke="currentColor" strokeWidth="1.3" opacity="0.45" strokeDasharray="3 3" />
    <line x1="20" y1="80" x2="140" y2="80" stroke="currentColor" strokeWidth="1.3" opacity="0.45" strokeDasharray="3 3" />

    {/* Top-Left & Bottom-Right Vertical Concave Scallop Coves */}
    {[26, 39.5, 53, 66.5].map((x, idx) => (
      <g key={`sv-tl-${idx}`}>
        <rect x={x} y="25" width="9.5" height="50" rx="4.75" fill="rgba(56, 189, 248, 0.20)" stroke="currentColor" strokeWidth="1.4" />
        <line x1={x + 4.75} y1="29" x2={x + 4.75} y2="71" stroke="#38bdf8" strokeWidth="1.2" opacity="0.65" />
        <rect x={x + 60} y="85" width="9.5" height="50" rx="4.75" fill="rgba(56, 189, 248, 0.20)" stroke="currentColor" strokeWidth="1.4" />
        <line x1={x + 64.75} y1="89" x2={x + 64.75} y2="131" stroke="#38bdf8" strokeWidth="1.2" opacity="0.65" />
      </g>
    ))}

    {/* Top-Right & Bottom-Left Horizontal Concave Scallop Coves */}
    {[26, 39.5, 53, 66.5].map((y, idx) => (
      <g key={`sv-tr-${idx}`}>
        <rect x="85" y={y} width="50" height="9.5" rx="4.75" fill="rgba(245, 158, 11, 0.18)" stroke="rgba(245, 158, 11, 0.9)" strokeWidth="1.4" />
        <rect x="25" y={y + 60} width="50" height="9.5" rx="4.75" fill="rgba(245, 158, 11, 0.18)" stroke="rgba(245, 158, 11, 0.9)" strokeWidth="1.4" />
      </g>
    ))}

    <polygon points="73,46 80,49 87,46 87,54 80,51 73,54" fill="rgba(56, 189, 248, 0.85)" stroke="#38bdf8" strokeWidth="1.3" />
    <polygon points="46,73 49,80 46,87 54,87 51,80 54,73" fill="rgba(56, 189, 248, 0.85)" stroke="#38bdf8" strokeWidth="1.3" />
  </svg>
);

export const MicroHexSystemIcon: React.FC<{ className?: string }> = ({
  className = 'w-20 h-20 sm:w-24 sm:h-24 stroke-cyan-400 fill-none group-hover:scale-105 transition-transform duration-300',
}) => (
  <svg viewBox="0 0 160 160" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="20" y="20" width="120" height="120" rx="4" fill="rgba(16, 185, 129, 0.06)" stroke="currentColor" strokeWidth="2.4" />
    <line x1="80" y1="20" x2="80" y2="140" stroke="currentColor" strokeWidth="1.3" opacity="0.45" strokeDasharray="3 3" />
    <line x1="20" y1="80" x2="140" y2="80" stroke="currentColor" strokeWidth="1.3" opacity="0.45" strokeDasharray="3 3" />

    {/* Staggered Micro-Hex Basalt Columns */}
    {[0, 1, 2, 3, 4, 5].map((r) =>
      [0, 1, 2, 3, 4, 5].map((c) => {
        const cx = 31 + c * 18.2 + (r % 2 === 1 ? 9 : 0);
        const cy = 32 + r * 18.8;
        if (cx > 133 || cy > 133) return null;
        const rad = 8.4;
        const pts = Array.from({ length: 6 }, (_, k) => {
          const a = Math.PI / 6 + (k * Math.PI) / 3;
          return `${(cx + rad * Math.cos(a)).toFixed(1)},${(cy + rad * Math.sin(a)).toFixed(1)}`;
        }).join(' ');
        const isHigh = (r * 7 + c * 11) % 3 === 0;
        return (
          <polygon
            key={`mh-${r}-${c}`}
            points={pts}
            fill={isHigh ? 'rgba(245, 158, 11, 0.25)' : 'rgba(56, 189, 248, 0.16)'}
            stroke={isHigh ? 'rgba(245, 158, 11, 0.95)' : 'currentColor'}
            strokeWidth={isHigh ? '1.5' : '1.2'}
          />
        );
      })
    )}

    <polygon points="73,46 80,49 87,46 87,54 80,51 73,54" fill="rgba(56, 189, 248, 0.85)" stroke="#38bdf8" strokeWidth="1.3" />
    <polygon points="46,73 49,80 46,87 54,87 51,80 54,73" fill="rgba(56, 189, 248, 0.85)" stroke="#38bdf8" strokeWidth="1.3" />
  </svg>
);

export const AshlarSystemIcon: React.FC<{ className?: string }> = ({
  className = 'w-20 h-20 sm:w-24 sm:h-24 stroke-cyan-400 fill-none group-hover:scale-105 transition-transform duration-300',
}) => (
  <svg viewBox="0 0 160 160" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="20" y="20" width="120" height="120" rx="4" fill="rgba(245, 158, 11, 0.06)" stroke="currentColor" strokeWidth="2.4" />
    {/* Staggered Running Bond Stone Blocks */}
    {[
      { x: 24, y: 24, w: 34, h: 19, hi: false },
      { x: 61, y: 24, w: 42, h: 19, hi: true },
      { x: 106, y: 24, w: 30, h: 19, hi: false },
      { x: 24, y: 47, w: 22, h: 19, hi: true },
      { x: 49, y: 47, w: 46, h: 19, hi: false },
      { x: 98, y: 47, w: 38, h: 19, hi: true },
      { x: 24, y: 70, w: 44, h: 19, hi: false },
      { x: 71, y: 70, w: 33, h: 19, hi: true },
      { x: 107, y: 70, w: 29, h: 19, hi: false },
      { x: 24, y: 93, w: 29, h: 19, hi: true },
      { x: 56, y: 93, w: 45, h: 19, hi: false },
      { x: 104, y: 93, w: 32, h: 19, hi: false },
      { x: 24, y: 116, w: 38, h: 19, hi: false },
      { x: 65, y: 116, w: 39, h: 19, hi: true },
      { x: 107, y: 116, w: 29, h: 19, hi: false },
    ].map((b, i) => (
      <g key={`ash-${i}`}>
        <rect
          x={b.x}
          y={b.y}
          width={b.w}
          height={b.h}
          rx="1.5"
          fill={b.hi ? 'rgba(245, 158, 11, 0.24)' : 'rgba(56, 189, 248, 0.14)'}
          stroke={b.hi ? 'rgba(245, 158, 11, 0.95)' : 'currentColor'}
          strokeWidth="1.4"
        />
        <line x1={b.x + 3} y1={b.y + 4} x2={b.x + b.w - 3} y2={b.y + b.h - 4} stroke="currentColor" strokeWidth="0.9" opacity="0.35" />
      </g>
    ))}
    <line x1="80" y1="20" x2="80" y2="140" stroke="currentColor" strokeWidth="1.3" opacity="0.45" strokeDasharray="3 3" />
    <line x1="20" y1="80" x2="140" y2="80" stroke="currentColor" strokeWidth="1.3" opacity="0.45" strokeDasharray="3 3" />
    <polygon points="73,46 80,49 87,46 87,54 80,51 73,54" fill="rgba(56, 189, 248, 0.85)" stroke="#38bdf8" strokeWidth="1.3" />
    <polygon points="46,73 49,80 46,87 54,87 51,80 54,73" fill="rgba(56, 189, 248, 0.85)" stroke="#38bdf8" strokeWidth="1.3" />
  </svg>
);

export const LouverSystemIcon: React.FC<{ className?: string }> = ({
  className = 'w-20 h-20 sm:w-24 sm:h-24 stroke-cyan-400 fill-none group-hover:scale-105 transition-transform duration-300',
}) => (
  <svg viewBox="0 0 160 160" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="20" y="20" width="120" height="120" rx="4" fill="rgba(56, 189, 248, 0.06)" stroke="currentColor" strokeWidth="2.4" />
    <line x1="80" y1="20" x2="80" y2="140" stroke="currentColor" strokeWidth="1.3" opacity="0.45" strokeDasharray="3 3" />
    <line x1="20" y1="80" x2="140" y2="80" stroke="currentColor" strokeWidth="1.3" opacity="0.45" strokeDasharray="3 3" />

    {/* Twisted Kinetic Ribbon Fin Blades */}
    {[29, 39, 49, 59, 69, 90, 100, 110, 120, 130].map((x, idx) => {
      const wave = Math.sin(idx * 0.7) * 4.5;
      const isRight = idx >= 5;
      return (
        <path
          key={`lv-${idx}`}
          d={`M ${x},26 Q ${x + wave},52 ${x - wave},80 Q ${x + wave},108 ${x},134`}
          stroke={isRight ? 'rgba(245, 158, 11, 0.9)' : 'currentColor'}
          strokeWidth="3.2"
          strokeLinecap="round"
        />
      );
    })}

    <polygon points="73,46 80,49 87,46 87,54 80,51 73,54" fill="rgba(56, 189, 248, 0.85)" stroke="#38bdf8" strokeWidth="1.3" />
    <polygon points="46,73 49,80 46,87 54,87 51,80 54,73" fill="rgba(56, 189, 248, 0.85)" stroke="#38bdf8" strokeWidth="1.3" />
  </svg>
);

export const WeaveSystemIcon: React.FC<{ className?: string }> = ({
  className = 'w-20 h-20 sm:w-24 sm:h-24 stroke-cyan-400 fill-none group-hover:scale-105 transition-transform duration-300',
}) => (
  <svg viewBox="0 0 160 160" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="20" y="20" width="120" height="120" rx="4" fill="rgba(245, 158, 11, 0.06)" stroke="currentColor" strokeWidth="2.4" />
    {/* Interlocking Over-Under Basketweave Straps */}
    {[0, 1, 2, 3].map((r) =>
      [0, 1, 2, 3].map((c) => {
        const x = 24 + c * 28.5;
        const y = 24 + r * 28.5;
        const overH = (r + c) % 2 === 0;
        return (
          <g key={`wv-${r}-${c}`}>
            {overH ? (
              <>
                <rect x={x + 6} y={y} width="14" height="26" fill="rgba(56, 189, 248, 0.14)" stroke="currentColor" strokeWidth="1.2" />
                <rect x={x} y={y + 6} width="26" height="14" fill="rgba(245, 158, 11, 0.25)" stroke="rgba(245, 158, 11, 0.95)" strokeWidth="1.5" />
              </>
            ) : (
              <>
                <rect x={x} y={y + 6} width="26" height="14" fill="rgba(56, 189, 248, 0.14)" stroke="currentColor" strokeWidth="1.2" />
                <rect x={x + 6} y={y} width="14" height="26" fill="rgba(56, 189, 248, 0.25)" stroke="#38bdf8" strokeWidth="1.5" />
              </>
            )}
          </g>
        );
      })
    )}
    <line x1="80" y1="20" x2="80" y2="140" stroke="currentColor" strokeWidth="1.3" opacity="0.45" strokeDasharray="3 3" />
    <line x1="20" y1="80" x2="140" y2="80" stroke="currentColor" strokeWidth="1.3" opacity="0.45" strokeDasharray="3 3" />
    <polygon points="73,46 80,49 87,46 87,54 80,51 73,54" fill="rgba(56, 189, 248, 0.85)" stroke="#38bdf8" strokeWidth="1.3" />
    <polygon points="46,73 49,80 46,87 54,87 51,80 54,73" fill="rgba(56, 189, 248, 0.85)" stroke="#38bdf8" strokeWidth="1.3" />
  </svg>
);

export const FacetsSystemIcon: React.FC<{ className?: string }> = ({
  className = 'w-20 h-20 sm:w-24 sm:h-24 stroke-cyan-400 fill-none group-hover:scale-105 transition-transform duration-300',
}) => (
  <svg viewBox="0 0 160 160" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="20" y="20" width="120" height="120" rx="4" fill="rgba(16, 185, 129, 0.06)" stroke="currentColor" strokeWidth="2.4" />
    {/* Crumpled Low-Poly Triangle Shard Network */}
    <polygon points="20,20 62,20 44,54" fill="rgba(56, 189, 248, 0.20)" stroke="currentColor" strokeWidth="1.4" />
    <polygon points="62,20 102,20 80,48 44,54" fill="rgba(245, 158, 11, 0.22)" stroke="rgba(245, 158, 11, 0.9)" strokeWidth="1.5" />
    <polygon points="102,20 140,20 116,58 80,48" fill="rgba(56, 189, 248, 0.14)" stroke="currentColor" strokeWidth="1.4" />
    <polygon points="20,20 44,54 20,76" fill="rgba(245, 158, 11, 0.16)" stroke="currentColor" strokeWidth="1.4" />
    <polygon points="44,54 80,48 64,90 20,76" fill="rgba(56, 189, 248, 0.25)" stroke="#38bdf8" strokeWidth="1.5" />
    <polygon points="80,48 116,58 96,94 64,90" fill="rgba(245, 158, 11, 0.28)" stroke="rgba(245, 158, 11, 0.95)" strokeWidth="1.6" />
    <polygon points="116,58 140,20 140,86 96,94" fill="rgba(56, 189, 248, 0.16)" stroke="currentColor" strokeWidth="1.4" />
    <polygon points="20,76 64,90 50,140 20,140" fill="rgba(56, 189, 248, 0.14)" stroke="currentColor" strokeWidth="1.4" />
    <polygon points="64,90 96,94 90,140 50,140" fill="rgba(245, 158, 11, 0.20)" stroke="rgba(245, 158, 11, 0.9)" strokeWidth="1.4" />
    <polygon points="96,94 140,86 140,140 90,140" fill="rgba(56, 189, 248, 0.22)" stroke="#38bdf8" strokeWidth="1.5" />
    <line x1="80" y1="20" x2="80" y2="140" stroke="currentColor" strokeWidth="1.3" opacity="0.45" strokeDasharray="3 3" />
    <line x1="20" y1="80" x2="140" y2="80" stroke="currentColor" strokeWidth="1.3" opacity="0.45" strokeDasharray="3 3" />
    <polygon points="73,46 80,49 87,46 87,54 80,51 73,54" fill="rgba(56, 189, 248, 0.85)" stroke="#38bdf8" strokeWidth="1.3" />
    <polygon points="46,73 49,80 46,87 54,87 51,80 54,73" fill="rgba(56, 189, 248, 0.85)" stroke="#38bdf8" strokeWidth="1.3" />
  </svg>
);

export const HerringboneSystemIcon: React.FC<{ className?: string }> = ({
  className = 'w-20 h-20 sm:w-24 sm:h-24 stroke-cyan-400 fill-none group-hover:scale-105 transition-transform duration-300',
}) => (
  <svg viewBox="0 0 160 160" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="20" y="20" width="120" height="120" rx="4" fill="rgba(56, 189, 248, 0.06)" stroke="currentColor" strokeWidth="2.4" />
    <line x1="80" y1="20" x2="80" y2="140" stroke="currentColor" strokeWidth="1.3" opacity="0.45" strokeDasharray="3 3" />
    <line x1="20" y1="80" x2="140" y2="80" stroke="currentColor" strokeWidth="1.3" opacity="0.45" strokeDasharray="3 3" />

    {/* Accordion Chevron & Herringbone Fold Ridges */}
    {[34, 48, 62].map((y, idx) => (
      <g key={`hb-t-${idx}`}>
        <polyline points={`24,${y + 10} 50,${y - 4} 76,${y + 10}`} stroke="currentColor" strokeWidth="2.2" />
        <polyline points={`84,${y - 4} 110,${y + 10} 136,${y - 4}`} stroke="rgba(245, 158, 11, 0.95)" strokeWidth="2.2" />
      </g>
    ))}
    {[94, 108, 122].map((y, idx) => (
      <g key={`hb-b-${idx}`}>
        <polyline points={`24,${y - 4} 50,${y + 10} 76,${y - 4}`} stroke="rgba(245, 158, 11, 0.95)" strokeWidth="2.2" />
        <polyline points={`84,${y + 10} 110,${y - 4} 136,${y + 10}`} stroke="currentColor" strokeWidth="2.2" />
      </g>
    ))}

    <polygon points="73,46 80,49 87,46 87,54 80,51 73,54" fill="rgba(56, 189, 248, 0.85)" stroke="#38bdf8" strokeWidth="1.3" />
    <polygon points="46,73 49,80 46,87 54,87 51,80 54,73" fill="rgba(56, 189, 248, 0.85)" stroke="#38bdf8" strokeWidth="1.3" />
  </svg>
);

export const VoxelSystemIcon: React.FC<{ className?: string }> = ({
  className = 'w-20 h-20 sm:w-24 sm:h-24 stroke-cyan-400 fill-none group-hover:scale-105 transition-transform duration-300',
}) => (
  <svg viewBox="0 0 160 160" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="20" y="20" width="120" height="120" rx="4" fill="rgba(245, 158, 11, 0.06)" stroke="currentColor" strokeWidth="2.4" />
    {/* Stepped Micro-Voxel QRD Pillars */}
    {[0, 1, 2, 3, 4, 5].map((r) =>
      [0, 1, 2, 3, 4, 5].map((c) => {
        const x = 25 + c * 18.6;
        const y = 25 + r * 18.6;
        const level = ((c * c + r * r) % 7) / 6;
        return (
          <rect
            key={`vx-${r}-${c}`}
            x={x}
            y={y}
            width="15.5"
            height="15.5"
            rx="1.2"
            fill={
              level > 0.66
                ? 'rgba(245, 158, 11, 0.35)'
                : level > 0.33
                ? 'rgba(56, 189, 248, 0.24)'
                : 'rgba(148, 163, 184, 0.16)'
            }
            stroke={level > 0.66 ? 'rgba(245, 158, 11, 0.95)' : 'currentColor'}
            strokeWidth={level > 0.66 ? '1.5' : '1.1'}
          />
        );
      })
    )}
    <line x1="80" y1="20" x2="80" y2="140" stroke="currentColor" strokeWidth="1.3" opacity="0.45" strokeDasharray="3 3" />
    <line x1="20" y1="80" x2="140" y2="80" stroke="currentColor" strokeWidth="1.3" opacity="0.45" strokeDasharray="3 3" />
    <polygon points="73,46 80,49 87,46 87,54 80,51 73,54" fill="rgba(56, 189, 248, 0.85)" stroke="#38bdf8" strokeWidth="1.3" />
    <polygon points="46,73 49,80 46,87 54,87 51,80 54,73" fill="rgba(56, 189, 248, 0.85)" stroke="#38bdf8" strokeWidth="1.3" />
  </svg>
);


