import type { StarterArtwork } from '../types/studio';

export const STARTER_ARTWORKS: StarterArtwork[] = [
  {
    id: 'alpine-sunset',
    title: 'Alpine Horizon',
    colorCount: 4,
    stylePreset: 'poster',
    colors: [
      { name: 'Obsidian Night PLA', hex: '#141824', layers: 4 },
      { name: 'Slate Cobalt PLA', hex: '#2D5A88', layers: 4 },
      { name: 'Terracotta Amber PLA', hex: '#D96B27', layers: 4 },
      { name: 'Warm Ivory PLA', hex: '#F6E7C1', layers: 3 },
    ],
    rationale:
      'Obsidian Night forms the rigid shadow baseplate, Slate Cobalt builds mid-depth mountain ridges, Terracotta Amber adds warm sunset atmosphere, and Warm Ivory crowns the sun disc and snow highlights.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400">
  <rect width="400" height="400" fill="#141824"/>
  <rect x="0" y="0" width="400" height="235" fill="#2D5A88"/>
  <path d="M0 165 Q200 130 400 165 L400 235 L0 235 Z" fill="#D96B27"/>
  <circle cx="200" cy="142" r="56" fill="#F6E7C1"/>
  <path d="M0 245 L95 148 L175 215 L260 120 L345 198 L400 155 L400 400 L0 400 Z" fill="#141824"/>
  <path d="M95 148 L128 182 L106 188 L88 172 L65 182 Z" fill="#F6E7C1"/>
  <path d="M260 120 L300 168 L272 174 L252 154 L224 166 Z" fill="#F6E7C1"/>
  <path d="M0 280 L130 228 L225 276 L325 222 L400 265 L400 400 L0 400 Z" fill="#2D5A88"/>
  <path d="M0 328 Q110 302 200 328 T400 322 L400 400 L0 400 Z" fill="#141824"/>
  <path d="M115 350 L285 350 L265 362 L135 362 Z" fill="#D96B27"/>
  <path d="M150 374 L250 374 L235 384 L165 384 Z" fill="#F6E7C1"/>
</svg>`,
  },
  {
    id: 'woodcut-owl',
    title: 'Nocturne Owl',
    colorCount: 2,
    stylePreset: 'woodcut',
    colors: [
      { name: 'Matte Charcoal PLA', hex: '#141519', layers: 5 },
      { name: 'Ivory White PLA', hex: '#F4F4EF', layers: 4 },
    ],
    rationale:
      'Matte Charcoal establishes a deep negative-space baseplate so crisp Ivory White woodcut feathers, eyes, and crescent moon pop cleanly at high relief contrast.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400">
  <rect width="400" height="400" fill="#141519"/>
  <circle cx="318" cy="78" r="42" fill="#F4F4EF"/>
  <circle cx="334" cy="68" r="34" fill="#141519"/>
  <circle cx="80" cy="74" r="6" fill="#F4F4EF"/>
  <circle cx="135" cy="52" r="4" fill="#F4F4EF"/>
  <circle cx="62" cy="145" r="5" fill="#F4F4EF"/>
  <path d="M40 342 Q200 308 360 342 L360 364 Q200 330 40 364 Z" fill="#F4F4EF"/>
  <path d="M126 112 L152 84 L176 106 Q200 100 224 106 L248 84 L274 112 Q298 168 282 246 Q256 306 200 326 Q144 306 118 246 Q102 168 126 112 Z" fill="#F4F4EF"/>
  <circle cx="168" cy="146" r="28" fill="#141519"/>
  <circle cx="232" cy="146" r="28" fill="#141519"/>
  <circle cx="168" cy="146" r="14" fill="#F4F4EF"/>
  <circle cx="232" cy="146" r="14" fill="#F4F4EF"/>
  <circle cx="168" cy="146" r="6" fill="#141519"/>
  <circle cx="232" cy="146" r="6" fill="#141519"/>
  <path d="M190 166 L210 166 L200 188 Z" fill="#141519"/>
  <path d="M148 202 Q200 190 252 202 Q256 266 200 304 Q144 266 148 202 Z" fill="#141519"/>
  <path d="M164 218 L182 232 L164 246 Z M200 218 L218 232 L200 246 Z M236 218 L218 232 L236 246 Z" fill="#F4F4EF"/>
  <path d="M174 256 L192 270 L174 284 Z M226 256 L208 270 L226 284 Z" fill="#F4F4EF"/>
</svg>`,
  },
  {
    id: 'koi-ripples',
    title: 'Koi & Ripples',
    colorCount: 3,
    stylePreset: 'stencil',
    colors: [
      { name: 'Deep Navy PLA', hex: '#102136', layers: 4 },
      { name: 'Vermilion Coral PLA', hex: '#E04D36', layers: 4 },
      { name: 'Cream Silk PLA', hex: '#F7F3E6', layers: 4 },
    ],
    rationale:
      'Deep Navy creates the tranquil pond foundation, Vermilion Coral raises the twin koi silhouettes and lily pads, and Cream Silk accentuates ripples and dorsal highlights.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400">
  <rect width="400" height="400" fill="#102136"/>
  <circle cx="200" cy="200" r="162" fill="none" stroke="#F7F3E6" stroke-width="6"/>
  <circle cx="200" cy="200" r="132" fill="none" stroke="#E04D36" stroke-width="5"/>
  <circle cx="96" cy="96" r="34" fill="#E04D36"/>
  <path d="M96 96 L130 84 L130 108 Z" fill="#102136"/>
  <circle cx="304" cy="306" r="30" fill="#E04D36"/>
  <path d="M304 306 L274 294 L274 318 Z" fill="#102136"/>
  <path d="M150 130 Q188 86 226 112 Q242 152 204 196 Q178 228 194 268 L162 288 L174 254 Q138 220 144 172 Z" fill="#F7F3E6"/>
  <path d="M168 136 Q192 122 208 144 Q194 176 168 168 Z" fill="#E04D36"/>
  <path d="M250 270 Q212 314 174 288 Q158 248 196 204 Q222 172 206 132 L238 112 L226 146 Q262 180 256 228 Z" fill="#E04D36"/>
  <path d="M232 264 Q208 278 192 256 Q206 224 232 232 Z" fill="#F7F3E6"/>
  <circle cx="176" cy="118" r="5" fill="#102136"/>
  <circle cx="224" cy="282" r="5" fill="#102136"/>
</svg>`,
  },
  {
    id: 'bauhaus-moon',
    title: 'Bauhaus Eclipse',
    colorCount: 4,
    stylePreset: 'poster',
    colors: [
      { name: 'Graphite Black PLA', hex: '#17191E', layers: 4 },
      { name: 'Cobalt Blue PLA', hex: '#2859B8', layers: 4 },
      { name: 'Signal Ochre PLA', hex: '#E5A93B', layers: 4 },
      { name: 'Alabaster PLA', hex: '#F3EFE4', layers: 3 },
    ],
    rationale:
      'Graphite anchors the grid architecture, Cobalt Blue establishes broad geometric balance, Signal Ochre lifts warm focal arcs, and Alabaster finishes crisp top planes.',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400">
  <rect width="400" height="400" fill="#17191E"/>
  <rect x="36" y="36" width="156" height="156" fill="#2859B8"/>
  <circle cx="114" cy="114" r="54" fill="#F3EFE4"/>
  <circle cx="134" cy="114" r="38" fill="#17191E"/>
  <rect x="208" y="36" width="156" height="328" fill="#F3EFE4"/>
  <path d="M208 200 A156 156 0 0 1 364 356 L208 356 Z" fill="#E5A93B"/>
  <circle cx="286" cy="114" r="46" fill="#2859B8"/>
  <rect x="36" y="208" width="156" height="156" fill="#E5A93B"/>
  <path d="M36 364 L192 208 L192 364 Z" fill="#17191E"/>
  <rect x="64" y="236" width="52" height="52" fill="#F3EFE4"/>
</svg>`,
  },
];
