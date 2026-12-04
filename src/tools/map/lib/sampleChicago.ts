import type {
  BuildingFeature,
  NormalizedMapData,
  Point2D,
  PolygonFeature,
  PolylineFeature,
} from '../types/map';
import { buildSampleChicagoElevationGrid } from './elevation';
import { clipPolygonToRect, clipPolylineToRect } from './geo';

function rectPoly(cx: number, cy: number, w: number, h: number, angleDeg = 0): Point2D[] {
  const hw = w / 2;
  const hh = h / 2;
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const corners: Point2D[] = [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ];
  return corners.map(([x, y]) => [cx + x * cos - y * sin, cy + x * sin + y * cos]);
}

function octagonPoly(cx: number, cy: number, r: number): Point2D[] {
  const pts: Point2D[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + Math.PI / 8;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return pts;
}

/**
 * Generates an instant offline-ready architectural model of Downtown Chicago Loop & Riverwalk
 * inspired by the reference 3D-printed framed city map, clipped cleanly to the active frame bounds.
 */
export function buildSampleChicagoData(
  halfWidthMeters = 600,
  halfHeightMeters = 600,
): NormalizedMapData {
  const minX = -halfWidthMeters;
  const maxX = halfWidthMeters;
  const minY = -halfHeightMeters;
  const maxY = halfHeightMeters;

  // Chicago River main branch + South Branch + North Branch junction (Wolf Point)
  const rawWater: Point2D[][] = [
    // South Branch curving up to Wolf Point, then Main Branch heading East
    [
      [-340, -680],
      [-295, -450],
      [-265, -200],
      [-245, 70],
      [-240, 225],
      [-110, 265],
      [110, 275],
      [340, 285],
      [680, 295],
      [680, 385],
      [340, 375],
      [105, 365],
      [-135, 355],
      [-265, 330],
      [-335, 480],
      [-410, 680],
      [-485, 680],
      [-405, 450],
      [-345, 290],
      [-340, 120],
      [-355, -180],
      [-385, -460],
      [-425, -680],
    ],
  ];

  // Grant Park / Millennium Park / Riverwalk Plaza green zones
  const rawParks: Point2D[][] = [
    // Millennium Park western edge on East side of Michigan Ave
    [
      [420, -280],
      [680, -280],
      [680, 210],
      [420, 210],
    ],
    // Riverwalk & Wolf Point pocket park
    [
      [-235, 228],
      [-95, 260],
      [-95, 278],
      [-235, 248],
    ],
    // Lakeshore / Riverbend green strip
    [
      [140, 382],
      [340, 382],
      [340, 445],
      [140, 445],
    ],
    // South River plaza park
    [
      [-480, -140],
      [-365, -140],
      [-365, 40],
      [-480, 40],
    ],
  ];

  const rawBuildings: Array<{ pts: Point2D[]; h: number; minH?: number }> = [];

  // Iconic Willis (Sears) Tower (stepped 3x3 bundled tube massing + twin spires!)
  const wx = -155;
  const wy = -125;
  const cell = 20;
  // Base 3x3 footprint (50 floors ~ 195m)
  for (let gx = -1; gx <= 1; gx++) {
    for (let gy = -1; gy <= 1; gy++) {
      let h = 195;
      if ((gx === 0 && gy === 0) || (gx === 0 && gy === 1) || (gx === -1 && gy === 0)) {
        h = 395;
      } else if (gx === 1 && gy === 0) {
        h = 330;
      } else if (gx === 0 && gy === -1) {
        h = 280;
      }
      if (gx === 0 && gy === 0) h = 442;
      rawBuildings.push({
        pts: rectPoly(wx + gx * cell, wy + gy * cell, cell - 0.8, cell - 0.8),
        h,
      });
    }
  }
  // Twin antennas
  rawBuildings.push({ pts: rectPoly(wx - 5, wy + 2, 3.2, 3.2), h: 527, minH: 440 });
  rawBuildings.push({ pts: rectPoly(wx + 5, wy + 2, 3.2, 3.2), h: 527, minH: 440 });

  // Trump International Hotel & Tower (stepped setbacks north of river)
  rawBuildings.push({ pts: rectPoly(195, 435, 62, 36), h: 165 });
  rawBuildings.push({ pts: rectPoly(198, 435, 44, 30), h: 270 });
  rawBuildings.push({ pts: rectPoly(202, 435, 24, 22), h: 365 });
  rawBuildings.push({ pts: rectPoly(205, 435, 4, 4), h: 423, minH: 360 });

  // Aon Center & Two Prudential Plaza near Millennium Park
  rawBuildings.push({ pts: rectPoly(355, 115, 52, 46), h: 346 });
  rawBuildings.push({ pts: rectPoly(348, 35, 42, 42), h: 265 });
  rawBuildings.push({ pts: rectPoly(348, 35, 20, 20), h: 303, minH: 260 });

  // 311 South Wacker Drive (octagonal crown)
  rawBuildings.push({ pts: rectPoly(-155, -215, 46, 46), h: 268 });
  rawBuildings.push({ pts: octagonPoly(-155, -215, 16), h: 293, minH: 265 });

  // Marina City Twin Corn-Cob Towers on the North riverbank
  rawBuildings.push({ pts: octagonPoly(20, 412, 19), h: 179 });
  rawBuildings.push({ pts: octagonPoly(68, 412, 19), h: 179 });

  // Merchandise Mart across Wolf Point
  rawBuildings.push({ pts: rectPoly(-145, 418, 128, 72), h: 105 });
  rawBuildings.push({ pts: rectPoly(-145, 418, 32, 32), h: 140 });

  // Civic Opera Building on South Branch East Bank
  rawBuildings.push({ pts: rectPoly(-205, 55, 48, 86), h: 145 });
  rawBuildings.push({ pts: rectPoly(-192, 55, 26, 44), h: 175 });

  // River Point & 150 N Riverside (tapered West Bank towers)
  rawBuildings.push({ pts: rectPoly(-310, 175, 44, 52), h: 224 });
  rawBuildings.push({ pts: rectPoly(-315, 72, 40, 56), h: 228 });
  rawBuildings.push({ pts: rectPoly(-318, -32, 46, 52), h: 192 });

  // Deterministic Loop Grid Blocks (Wacker -> Michigan, Van Buren -> Kinzie)
  const blockCols = [-90, -10, 70, 150, 230, 310];
  const blockRows = [-340, -255, -170, -85, 0, 85, 168];

  let seed = 17;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (const bx of blockCols) {
    for (const by of blockRows) {
      // Skip Willis block & Aon block
      if (bx === -90 && (by === -85 || by === -170)) continue;
      if (bx === 310 && (by === 85 || by === 0)) continue;

      const subCount = rand() > 0.35 ? 2 : 1;
      if (subCount === 1) {
        const w = 48 + rand() * 14;
        const h = 46 + rand() * 16;
        const elev = 42 + rand() * 145 + (bx > 100 && by > 60 ? 55 : 0);
        rawBuildings.push({ pts: rectPoly(bx, by, w, h), h: elev });
      } else {
        const splitX = rand() > 0.5;
        if (splitX) {
          rawBuildings.push({
            pts: rectPoly(bx - 16, by, 26 + rand() * 6, 54 + rand() * 8),
            h: 38 + rand() * 120,
          });
          rawBuildings.push({
            pts: rectPoly(bx + 17, by + (rand() - 0.5) * 6, 25 + rand() * 6, 48 + rand() * 10),
            h: 55 + rand() * 155,
          });
        } else {
          rawBuildings.push({
            pts: rectPoly(bx, by - 16, 54 + rand() * 8, 26 + rand() * 5),
            h: 45 + rand() * 130,
          });
          rawBuildings.push({
            pts: rectPoly(bx + (rand() - 0.5) * 6, by + 16, 50 + rand() * 8, 25 + rand() * 6),
            h: 60 + rand() * 140,
          });
        }
      }
    }
  }

  // West Loop & North River urban infill blocks
  const outerBlocks: Array<[number, number, number, number, number]> = [
    [-465, 195, 58, 52, 75],
    [-465, 115, 62, 54, 110],
    [-465, -245, 60, 56, 68],
    [-465, -340, 62, 58, 52],
    [-310, -345, 52, 58, 92],
    [-220, -345, 56, 54, 118],
    [-20, 445, 64, 52, 130],
    [125, 445, 58, 48, 148],
    [290, 445, 68, 56, 175],
    [390, 445, 62, 54, 142],
    [455, 315, 56, 48, 128],
    [465, 445, 58, 52, 162],
    [-465, 395, 68, 58, 86],
    [-270, 435, 64, 58, 112],
    [-190, 525, 62, 52, 88],
    [-80, 525, 68, 52, 74],
    [30, 525, 66, 52, 95],
    [145, 525, 62, 54, 120],
    [265, 525, 66, 52, 136],
    [385, 525, 62, 54, 108],
    [-195, -455, 64, 54, 72],
    [-90, -455, 62, 54, 84],
    [15, -455, 64, 52, 95],
    [125, -455, 62, 54, 105],
    [235, -455, 60, 52, 88],
  ];
  for (const [cx, cy, w, h, elev] of outerBlocks) {
    rawBuildings.push({ pts: rectPoly(cx, cy, w, h), h: elev });
  }

  // Street grid centerlines + bridges over Chicago River
  const rawRoads: Array<{ pts: Point2D[]; w: number }> = [
    // East-West streets
    { pts: [[-680, -295], [405, -295]], w: 8 },
    { pts: [[-680, -212], [405, -212]], w: 8 },
    { pts: [[-680, -128], [405, -128]], w: 9 },
    { pts: [[-680, -42], [405, -42]], w: 8 },
    { pts: [[-680, 42], [405, 42]], w: 9 },
    { pts: [[-680, 128], [405, 128]], w: 8 },
    { pts: [[-245, 212], [405, 212]], w: 11 }, // Wacker Dr
    { pts: [[-680, 395], [680, 395]], w: 10 }, // Kinzie / River North
    { pts: [[-680, 490], [680, 490]], w: 8 },
    // North-South streets + river bridges
    { pts: [[-415, -680], [-415, 680]], w: 9 },
    { pts: [[-255, -680], [-255, 225]], w: 10 }, // S Wacker
    { pts: [[-132, -680], [-132, 680]], w: 9 }, // Franklin / Orleans bridge
    { pts: [[-50, -680], [-50, 680]], w: 9 },   // Wells bridge
    { pts: [[30, -680], [30, 680]], w: 10 },    // LaSalle bridge
    { pts: [[110, -680], [110, 680]], w: 9 },   // Clark bridge
    { pts: [[190, -680], [190, 680]], w: 9 },   // Dearborn bridge
    { pts: [[270, -680], [270, 680]], w: 10 },  // State St bridge
    { pts: [[398, -680], [398, 680]], w: 13 },  // Michigan Ave bridge
  ];

  const buildings: BuildingFeature[] = [];
  rawBuildings.forEach((b, idx) => {
    const clipped = clipPolygonToRect(b.pts, minX, maxX, minY, maxY);
    if (clipped.length >= 3) {
      buildings.push({
        id: `sample-b-${idx}`,
        outer: clipped,
        heightMeters: b.h,
        minHeightMeters: b.minH ?? 0,
      });
    }
  });

  const water: PolygonFeature[] = [];
  rawWater.forEach((poly, idx) => {
    const clipped = clipPolygonToRect(poly, minX, maxX, minY, maxY);
    if (clipped.length >= 3) {
      water.push({ id: `sample-w-${idx}`, outer: clipped });
    }
  });

  const parks: PolygonFeature[] = [];
  rawParks.forEach((poly, idx) => {
    const clipped = clipPolygonToRect(poly, minX, maxX, minY, maxY);
    if (clipped.length >= 3) {
      parks.push({ id: `sample-p-${idx}`, outer: clipped });
    }
  });

  const roads: PolylineFeature[] = [];
  rawRoads.forEach((r, idx) => {
    const runs = clipPolylineToRect(r.pts, minX, maxX, minY, maxY);
    runs.forEach((run, j) => {
      roads.push({ id: `sample-r-${idx}-${j}`, points: run, widthMeters: r.w });
    });
  });

  return {
    centerLat: 41.8825,
    centerLng: -87.6345,
    halfWidthMeters,
    halfHeightMeters,
    buildings,
    water,
    parks,
    roads,
    elevationGrid: buildSampleChicagoElevationGrid(halfWidthMeters, halfHeightMeters),
    sourceLabel: 'Architectural Sample · Chicago Loop',
  };
}
