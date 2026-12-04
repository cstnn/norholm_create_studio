import { Font, FontLoader } from 'three/examples/jsm/loaders/FontLoader.js';
import type { NameplateFontId } from '../../types/map';
import condensedJson from './condensed.json';
import monoJson from './mono.json';
import sansJson from './sans.json';
import serifJson from './serif.json';

const loader = new FontLoader();
const fontCache = new Map<NameplateFontId, Font>();

const FONT_DATA: Record<NameplateFontId, unknown> = {
  sans: sansJson,
  condensed: condensedJson,
  serif: serifJson,
  mono: monoJson,
};

export function getNameplateFont(id: NameplateFontId): Font {
  let font = fontCache.get(id);
  if (!font) {
    font = loader.parse(FONT_DATA[id] as Parameters<FontLoader['parse']>[0]);
    fontCache.set(id, font);
  }
  return font;
}
