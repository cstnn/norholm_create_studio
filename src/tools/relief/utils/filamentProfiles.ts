import type {
  ColorBand,
  FilamentProfile,
  FilamentProfileId,
  FilamentSwatch,
} from '../types/studio';

export const FILAMENT_PROFILES: FilamentProfile[] = [
  {
    id: 'bambu-pla-basic',
    name: 'Bambu PLA Basic',
    vendor: 'Bambu Lab',
    materialType: 'PLA',
    filamentIdCode: 'GFA00',
    settingsId: 'Bambu PLA Basic @BBL X1C',
    densityGPerCm3: 1.24,
    swatches: [
      { id: 'bbl-black', name: 'PLA Basic Black', hex: '#141519', tdMm: 0.6 },
      { id: 'bbl-slate', name: 'PLA Basic Blue Grey', hex: '#5B6578', tdMm: 1.8 },
      { id: 'bbl-cobalt', name: 'PLA Basic Cobalt Blue', hex: '#1D4ED8', tdMm: 2.2 },
      { id: 'bbl-cyan', name: 'PLA Basic Cyan', hex: '#0891B2', tdMm: 2.6 },
      { id: 'bbl-forest', name: 'PLA Basic Bambu Green', hex: '#1E6B43', tdMm: 2.0 },
      { id: 'bbl-sage', name: 'PLA Basic Mistletoe', hex: '#5E8A58', tdMm: 2.4 },
      { id: 'bbl-red', name: 'PLA Basic Red', hex: '#C82829', tdMm: 2.1 },
      { id: 'bbl-orange', name: 'PLA Basic Orange', hex: '#EB6A20', tdMm: 2.8 },
      { id: 'bbl-gold', name: 'PLA Basic Gold', hex: '#E5A93B', tdMm: 3.0 },
      { id: 'bbl-brown', name: 'PLA Basic Brown', hex: '#7A4227', tdMm: 1.4 },
      { id: 'bbl-beige', name: 'PLA Basic Beige', hex: '#E6CFAF', tdMm: 3.4 },
      { id: 'bbl-white', name: 'PLA Basic Jade White', hex: '#F4F4EF', tdMm: 3.8 },
    ],
  },
  {
    id: 'bambu-pla-matte',
    name: 'Matte PLA (Gallery)',
    vendor: 'Bambu Lab',
    materialType: 'PLA Matte',
    filamentIdCode: 'GFA01',
    settingsId: 'Bambu PLA Matte @BBL X1C',
    densityGPerCm3: 1.31,
    swatches: [
      { id: 'mat-charcoal', name: 'Matte Charcoal', hex: '#181A1F', tdMm: 0.5 },
      { id: 'mat-navy', name: 'Matte Marine Blue', hex: '#1F3A5F', tdMm: 1.4 },
      { id: 'mat-iceblue', name: 'Matte Ice Blue', hex: '#6DA4D4', tdMm: 2.4 },
      { id: 'mat-olive', name: 'Matte Dark Green', hex: '#38572B', tdMm: 1.6 },
      { id: 'mat-scarlet', name: 'Matte Scarlet Red', hex: '#C43B33', tdMm: 1.9 },
      { id: 'mat-terracotta', name: 'Matte Terracotta', hex: '#C9633B', tdMm: 2.1 },
      { id: 'mat-mandarin', name: 'Matte Mandarin Orange', hex: '#EA7D34', tdMm: 2.5 },
      { id: 'mat-yellow', name: 'Matte Lemon Yellow', hex: '#ECC346', tdMm: 3.2 },
      { id: 'mat-latte', name: 'Matte Latte Brown', hex: '#A47551', tdMm: 2.0 },
      { id: 'mat-ash', name: 'Matte Ash Grey', hex: '#8F96A3', tdMm: 2.2 },
      { id: 'mat-desert', name: 'Matte Desert Tan', hex: '#E4C5A3', tdMm: 3.1 },
      { id: 'mat-ivory', name: 'Matte Ivory White', hex: '#F3EFE4', tdMm: 3.5 },
    ],
  },
  {
    id: 'silk-metallic-pla',
    name: 'Silk & Metallic PLA',
    vendor: 'Generic',
    materialType: 'PLA Silk',
    filamentIdCode: 'GFL98',
    settingsId: 'Generic PLA Silk @BBL X1C',
    densityGPerCm3: 1.24,
    swatches: [
      { id: 'slk-obsidian', name: 'Silk Obsidian', hex: '#171922', tdMm: 0.7 },
      { id: 'slk-graphite', name: 'Metallic Iron Grey', hex: '#4B5563', tdMm: 1.2 },
      { id: 'slk-silver', name: 'Silk Silver', hex: '#B4BCC8', tdMm: 2.0 },
      { id: 'slk-gold', name: 'Silk Champagne Gold', hex: '#D4A847', tdMm: 2.2 },
      { id: 'slk-copper', name: 'Silk Copper Bronze', hex: '#B86239', tdMm: 1.8 },
      { id: 'slk-ruby', name: 'Silk Ruby Red', hex: '#B92B3A', tdMm: 2.0 },
      { id: 'slk-sapphire', name: 'Silk Sapphire Blue', hex: '#2356A8', tdMm: 2.1 },
      { id: 'slk-emerald', name: 'Silk Emerald', hex: '#1F7A5B', tdMm: 2.0 },
      { id: 'slk-pearl', name: 'Silk Pearl White', hex: '#F5F2EB', tdMm: 3.2 },
    ],
  },
  {
    id: 'petg-hf',
    name: 'PETG HF (Durable)',
    vendor: 'Bambu Lab',
    materialType: 'PETG',
    filamentIdCode: 'GFG02',
    settingsId: 'Bambu PETG HF @BBL X1C',
    densityGPerCm3: 1.27,
    swatches: [
      { id: 'petg-black', name: 'PETG HF Black', hex: '#16181D', tdMm: 0.8 },
      { id: 'petg-grey', name: 'PETG HF Grey', hex: '#6B7280', tdMm: 2.0 },
      { id: 'petg-blue', name: 'PETG HF Lake Blue', hex: '#2264B3', tdMm: 2.5 },
      { id: 'petg-green', name: 'PETG HF Forest Green', hex: '#246E49', tdMm: 2.2 },
      { id: 'petg-red', name: 'PETG HF Red', hex: '#C9302C', tdMm: 2.3 },
      { id: 'petg-orange', name: 'PETG HF Orange', hex: '#EC7024', tdMm: 2.9 },
      { id: 'petg-yellow', name: 'PETG HF Yellow', hex: '#EAB32B', tdMm: 3.3 },
      { id: 'petg-white', name: 'PETG HF White', hex: '#F4F4EF', tdMm: 3.9 },
    ],
  },
];

export function getFilamentProfile(
  profileId?: FilamentProfileId
): FilamentProfile {
  return (
    FILAMENT_PROFILES.find((p) => p.id === profileId) ?? FILAMENT_PROFILES[0]
  );
}

function hexToRgbLocal(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function rgbToLabLocal(r: number, g: number, b: number): [number, number, number] {
  const toLin = (c: number) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  const lr = toLin(r);
  const lg = toLin(g);
  const lb = toLin(b);
  const x = (lr * 0.4124564 + lg * 0.3575761 + lb * 0.1804375) / 0.95047;
  const y = lr * 0.2126729 + lg * 0.7151522 + lb * 0.072175;
  const z = (lr * 0.0193339 + lg * 0.119192 + lb * 0.9503041) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

function labDistanceSq(
  lab1: [number, number, number],
  lab2: [number, number, number]
): number {
  const dl = lab1[0] - lab2[0];
  const da = lab1[1] - lab2[1];
  const db = lab1[2] - lab2[2];
  return dl * dl + 1.45 * (da * da + db * db);
}

/**
 * Finds the nearest distinct swatch from a FilamentProfile in CIELAB space,
 * avoiding duplicate swatch assignments when unique swatches remain.
 */
export function findNearestFilamentSwatch(
  hex: string,
  profile: FilamentProfile,
  excludeIds?: Set<string>
): FilamentSwatch {
  const targetLab = rgbToLabLocal(...hexToRgbLocal(hex));
  let best = profile.swatches[0];
  let bestDist = Infinity;

  for (const sw of profile.swatches) {
    if (excludeIds?.has(sw.id)) continue;
    const d = labDistanceSq(targetLab, rgbToLabLocal(...hexToRgbLocal(sw.hex)));
    if (d < bestDist) {
      bestDist = d;
      best = sw;
    }
  }

  if (bestDist === Infinity) {
    for (const sw of profile.swatches) {
      const d = labDistanceSq(targetLab, rgbToLabLocal(...hexToRgbLocal(sw.hex)));
      if (d < bestDist) {
        bestDist = d;
        best = sw;
      }
    }
  }
  return best;
}

/**
 * Maps an existing color stack (typically 4 AMS-compatible bands or 2-8 bands)
 * cleanly onto real filament swatches from the selected Material Profile.
 */
export function snapBandsToFilamentProfile(
  bands: ColorBand[],
  profile: FilamentProfile
): ColorBand[] {
  const used = new Set<string>();
  return bands.map((band) => {
    const sw = findNearestFilamentSwatch(band.hex, profile, used);
    used.add(sw.id);
    return {
      ...band,
      name: sw.name,
      hex: sw.hex,
      filamentId: sw.id,
    };
  });
}
