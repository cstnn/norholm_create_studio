import JSZip from 'jszip';
import * as THREE from 'three';
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';
import { generate3mfBlob } from './export3mf';
import type { MapSceneAssembly } from './geometryBuilder';
import {
  buildTileJoinerClipsGeometry,
  computeTileGridRects,
  sliceGroupToTileRect,
} from './tileSlicer';
import type {
  DimensionsConfig,
  FrameConfig,
  LayerStyleConfig,
  MapLocation,
  NudgeStepMeters,
  Print3mfOptions,
} from '../types/map';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function sanitizeSlug(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'cartoform-map'
  );
}

function preparePrintGroup(groups: THREE.Group[], zShiftOverride?: number): THREE.Group {
  const exportRoot = new THREE.Group();
  for (const g of groups) {
    if (!g.visible) continue;
    g.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const src = obj as THREE.Mesh;
        const clonedGeo = src.geometry.clone();
        src.updateMatrix();
        clonedGeo.applyMatrix4(src.matrix);
        clonedGeo.rotateX(Math.PI / 2);
        exportRoot.add(new THREE.Mesh(clonedGeo));
      }
    });
  }

  let offsetZ = zShiftOverride;
  if (offsetZ === undefined) {
    const box = new THREE.Box3().setFromObject(exportRoot);
    offsetZ = box.isEmpty() ? 0 : -box.min.z;
  }
  if (offsetZ !== 0) {
    exportRoot.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        (obj as THREE.Mesh).geometry.translate(0, 0, offsetZ);
      }
    });
  }
  return exportRoot;
}

function disposeGroup(group: THREE.Group) {
  group.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) {
      (obj as THREE.Mesh).geometry.dispose();
    }
  });
}

function groupHasMeshes(g: THREE.Object3D): boolean {
  let has = false;
  g.traverse((obj) => {
    if ((obj as THREE.Mesh).isMesh) has = true;
  });
  return has;
}

function computeGroupMinZAfterRotate(group: THREE.Group): number {
  const probe = preparePrintGroup([group], 0);
  const box = new THREE.Box3().setFromObject(probe);
  const minZ = box.isEmpty() ? 0 : box.min.z;
  disposeGroup(probe);
  return minZ;
}

export function exportCombinedStl(assembly: MapSceneAssembly, location: MapLocation) {
  const exporter = new STLExporter();
  const printGroup = preparePrintGroup([
    assembly.groups.base,
    assembly.groups.contours,
    assembly.groups.water,
    assembly.groups.parks,
    assembly.groups.roads,
    assembly.groups.buildings,
    assembly.groups.frame,
    assembly.groups.backplate,
    assembly.groups.restFoot,
    assembly.groups.nameplate,
    assembly.groups.emblems,
  ]);
  const buffer = exporter.parse(printGroup, { binary: true }) as DataView;
  disposeGroup(printGroup);
  const slug = sanitizeSlug(location.displayName);
  const bytes = new Uint8Array(buffer.byteLength);
  bytes.set(new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength));
  triggerDownload(new Blob([bytes], { type: 'application/octet-stream' }), `${slug}-combined.stl`);
}

export async function export3mf(
  assembly: MapSceneAssembly,
  location: MapLocation,
  dims: DimensionsConfig,
  layers: LayerStyleConfig,
  frame: FrameConfig,
  includeFrameSeparatePlate: boolean,
  printOptions?: Print3mfOptions,
) {
  const blob = await generate3mfBlob(
    assembly,
    location,
    dims,
    layers,
    frame,
    includeFrameSeparatePlate,
    printOptions,
  );
  const slug = sanitizeSlug(location.displayName);
  triggerDownload(blob, `${slug}.3mf`);
}

export async function exportMultiPartStlZip(
  assembly: MapSceneAssembly,
  location: MapLocation,
  dims: DimensionsConfig,
  frame: FrameConfig,
) {
  const exporter = new STLExporter();
  const zip = new JSZip();
  const slug = sanitizeSlug(location.displayName);

  const effectiveH =
    dims.mapShape === 'circle' || dims.mapShape === 'hexagon' ? dims.widthMm : dims.heightMm;
  const overSize350 = Math.max(dims.widthMm, effectiveH) > 350;
  const isRearFrame =
    !overSize350 &&
    (frame.style === 'rear-beveled' ||
      frame.style === 'rear-shadowbox' ||
      frame.style === 'rear-gallery');
  const isFrontTray = !overSize350 && frame.style === 'front-tray';
  const isPhysicalFrame = isRearFrame || isFrontTray;

  const mapZShift = -computeGroupMinZAfterRotate(assembly.groups.base);
  const nameplateZShift =
    frame.nameplate.enabled && groupHasMeshes(assembly.groups.nameplateBase)
      ? -computeGroupMinZAfterRotate(assembly.groups.nameplateBase)
      : 0;

  // Orient front emblems matching printGroups.frameFaceDown
  const frameFaceDownHeight = (() => {
    const b = new THREE.Box3().setFromObject(assembly.printGroups.frameFaceDown);
    return b.isEmpty() ? 0 : b.max.y;
  })();
  const flippedEmblemsGroup = new THREE.Group();
  if (
    isPhysicalFrame &&
    (frame.compassRose.enabled || frame.coordinateBadge.enabled) &&
    groupHasMeshes(assembly.groups.emblems)
  ) {
    assembly.groups.emblems.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const g = (obj as THREE.Mesh).geometry.clone();
        (obj as THREE.Mesh).updateMatrix();
        g.applyMatrix4((obj as THREE.Mesh).matrix);
        if (!isFrontTray) {
          g.rotateX(Math.PI);
          g.translate(0, frameFaceDownHeight, 0);
          const p = g.attributes.position;
          for (let i = 0; i < p.count; i++) {
            if (p.getY(i) < 0) p.setY(i, 0);
          }
        }
        flippedEmblemsGroup.add(new THREE.Mesh(g));
      }
    });
  }

  const parts: Array<{
    filename: string;
    groups: THREE.Group[];
    zShift: number;
    forceVisible?: boolean;
  }> = [
    {
      filename: '01-base-terrain-and-buildings.stl',
      groups: [assembly.groups.base, assembly.groups.buildings],
      zShift: mapZShift,
    },
    {
      filename: '02-contour-rings.stl',
      groups: [assembly.groups.contours],
      zShift: mapZShift,
    },
    {
      filename: '03-water-inlay.stl',
      groups: [assembly.groups.water],
      zShift: mapZShift,
    },
    {
      filename: '04-parks-inlay.stl',
      groups: [assembly.groups.parks],
      zShift: mapZShift,
    },
    {
      filename: '05-roads.stl',
      groups: [assembly.groups.roads],
      zShift: mapZShift,
    },
    {
      filename: isFrontTray
        ? '06-picture-frame-with-backplate.stl'
        : '06-picture-frame-face-down.stl',
      groups: [assembly.printGroups.frameFaceDown],
      zShift: 0,
      forceVisible: isPhysicalFrame && groupHasMeshes(assembly.printGroups.frameFaceDown),
    },
    {
      filename: '07-frame-compass-and-badge.stl',
      groups: [flippedEmblemsGroup],
      zShift: 0,
      forceVisible: isPhysicalFrame && groupHasMeshes(flippedEmblemsGroup),
    },
    {
      filename: '07b-back-plate-boss-up.stl',
      groups: [assembly.printGroups.backplateBossUp],
      zShift: 0,
      forceVisible:
        isRearFrame &&
        frame.backPlateEnabled &&
        groupHasMeshes(assembly.printGroups.backplateBossUp),
    },
    {
      filename: '08-nameplate-base.stl',
      groups: [assembly.groups.nameplateBase],
      zShift: nameplateZShift,
      forceVisible: frame.nameplate.enabled,
    },
    {
      filename: '09-nameplate-text.stl',
      groups: [assembly.groups.nameplateText],
      zShift: nameplateZShift,
      forceVisible: frame.nameplate.enabled,
    },
    {
      filename: '10-kickstand.stl',
      groups: [assembly.printGroups.restFootFlat],
      zShift: 0,
      forceVisible:
        !overSize350 &&
        frame.restFoot.style !== 'none' &&
        groupHasMeshes(assembly.printGroups.restFootFlat),
    },
    {
      filename: '11-pivot-hub.stl',
      groups: [assembly.printGroups.restFootHubsFlat],
      zShift: 0,
      forceVisible:
        !overSize350 &&
        frame.restFoot.style !== 'none' &&
        groupHasMeshes(assembly.printGroups.restFootHubsFlat),
    },
  ];

  for (const part of parts) {
    const active = part.groups.filter(
      (g) => (part.forceVisible || g.visible) && groupHasMeshes(g),
    );
    if (active.length === 0) continue;

    const exportPart = new THREE.Group();
    for (const g of active) {
      g.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const src = obj as THREE.Mesh;
          const clonedGeo = src.geometry.clone();
          src.updateMatrix();
          clonedGeo.applyMatrix4(src.matrix);
          clonedGeo.rotateX(Math.PI / 2);
          clonedGeo.translate(0, 0, part.zShift);
          exportPart.add(new THREE.Mesh(clonedGeo));
        }
      });
    }

    const buffer = exporter.parse(exportPart, { binary: true }) as DataView;
    const bytes = new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
    zip.file(part.filename, bytes);
    disposeGroup(exportPart);
  }
  disposeGroup(flippedEmblemsGroup);

  // If Multi-Tile Split is active (any cols/rows > 1), also bundle ready-to-print sliced tile STLs
  if (dims.tileSplitCols > 1 || dims.tileSplitRows > 1) {
    const mapTiles = computeTileGridRects(
      dims.widthMm,
      effectiveH,
      dims.tileSplitCols,
      dims.tileSplitRows,
      0,
      0.08,
    );

    const combinedMapGroup = new THREE.Group();
    const visibleSources = [
      assembly.groups.base,
      assembly.groups.contours,
      assembly.groups.water,
      assembly.groups.parks,
      assembly.groups.roads,
      assembly.groups.buildings,
    ];
    for (const srcGroup of visibleSources) {
      if (!srcGroup.visible) continue;
      srcGroup.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          const geo = m.geometry.clone();
          m.updateMatrix();
          geo.applyMatrix4(m.matrix);
          combinedMapGroup.add(new THREE.Mesh(geo));
        }
      });
    }

    for (const tile of mapTiles) {
      const sliced = sliceGroupToTileRect(
        combinedMapGroup,
        tile.xMin,
        tile.xMax,
        tile.zMin,
        tile.zMax,
      );
      if (!sliced) continue;
      sliced.translate(-tile.centerX, mapZShift, -tile.centerZ);
      sliced.rotateX(Math.PI / 2);
      const wrap = new THREE.Group();
      wrap.add(new THREE.Mesh(sliced));
      const buffer = exporter.parse(wrap, { binary: true }) as DataView;
      const bytes = new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
      zip.file(`tiles/${tile.label.toLowerCase().replace(/\s+/g, '-')}.stl`, bytes);
      sliced.dispose();
    }
    disposeGroup(combinedMapGroup);

    if (isPhysicalFrame && groupHasMeshes(assembly.printGroups.frameFaceDown)) {
      const frameTiles = computeTileGridRects(
        assembly.stats.outerWidthMm,
        assembly.stats.outerHeightMm,
        dims.tileSplitCols,
        dims.tileSplitRows,
        assembly.frameCenterZ,
        0.08,
      );
      for (const tile of frameTiles) {
        const slicedFrame = sliceGroupToTileRect(
          assembly.printGroups.frameFaceDown,
          tile.xMin,
          tile.xMax,
          tile.zMin,
          tile.zMax,
        );
        if (!slicedFrame) continue;
        slicedFrame.translate(-tile.centerX, 0, -tile.centerZ);
        slicedFrame.rotateX(Math.PI / 2);
        const wrap = new THREE.Group();
        wrap.add(new THREE.Mesh(slicedFrame));
        const buffer = exporter.parse(wrap, { binary: true }) as DataView;
        const bytes = new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
        zip.file(`tiles/${tile.label.toLowerCase().replace(/\s+/g, '-')}-frame.stl`, bytes);
        slicedFrame.dispose();
      }
    }

    if (dims.tileAlignmentKeys) {
      const clips = buildTileJoinerClipsGeometry(dims.tileSplitCols, dims.tileSplitRows);
      clips.rotateX(Math.PI / 2);
      const wrap = new THREE.Group();
      wrap.add(new THREE.Mesh(clips));
      const buffer = exporter.parse(wrap, { binary: true }) as DataView;
      const bytes = new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
      zip.file('tiles/tile-alignment-joiner-clips.stl', bytes);
      clips.dispose();
    }
  }

  const readme = [
    `CartoForm 3D Print Package`,
    `Location: ${location.displayName}`,
    `Coordinates: ${location.lat.toFixed(5)}, ${location.lng.toFixed(5)}`,
    `Shape: ${dims.mapShape} | Terrain: ${dims.terrainMode} (${dims.terrainExaggeration}x)`,
    `Map Panel Size: ${dims.widthMm} x ${effectiveH} mm (${dims.baseLayers} layers @ ${dims.layerHeightMm} mm = ${dims.baseThicknessMm.toFixed(2)} mm, Border Crop: ${dims.cropBufferMm} mm)`,
    `Coverage Span: ${dims.coverageMeters} m`,
    `Tile Split: ${dims.tileSplitCols}x${dims.tileSplitRows}`,
    `Frame System: ${
      overSize350
        ? 'Disabled (> 350 mm)'
        : isFrontTray
          ? `front-tray 1-Piece Frame+Back (${frame.borderWidthMm} mm rim, ${frame.frameClearanceMm.toFixed(2)} mm tray fit gap, ${frame.backplateThicknessMm.toFixed(1)} mm fused floor, ${frame.frameThicknessMm > 0 ? `${frame.frameThicknessMm.toFixed(1)} mm` : 'compact auto'} thickness, front-drop map mount)`
          : isRearFrame
            ? `${frame.style} (${frame.borderWidthMm} mm rim, ${frame.frameClearanceMm.toFixed(2)} mm rear fit gap, ${frame.frameThicknessMm > 0 ? `${frame.frameThicknessMm.toFixed(1)} mm` : 'compact auto'} thickness, printed viewing-face-down with 45 deg bevel)`
            : frame.style === 'base-border'
              ? `Base Border (${frame.borderWidthMm} mm flat margin on panel)`
              : 'None'
    }`,
    `Back Plate: ${
      isFrontTray
        ? `Integrated 1-piece fused (${frame.backplateThicknessMm.toFixed(1)} mm${frame.keyholeEnabled ? ' + keyhole' : ''})`
        : isRearFrame && frame.backPlateEnabled
          ? `Enabled (${frame.backplateThicknessMm.toFixed(1)} mm recessed rear plate${frame.keyholeEnabled ? ' + keyhole' : ''})`
          : 'Disabled'
    }`,
    `Kickstand: ${
      overSize350 || frame.restFoot.style === 'none'
        ? 'None'
        : `${frame.restFoot.style} (${frame.restFoot.count}x, ${frame.restFoot.tiltDeg} deg tilt, mount: ${isFrontTray && (frame.restFoot.style === 'swivel-wedge' || frame.restFoot.style === 'hinged-wing') ? 'adhesive-hub' : frame.restFoot.mount})`
    }`,
    `Name Plate: ${
      frame.nameplate.enabled
        ? `"${frame.nameplate.text}" (${frame.nameplate.font}, ${frame.nameplate.fontSizeMm} mm, +${frame.nameplate.textHeightMm} mm raised, separate plate)`
        : 'Disabled'
    }`,
  ].join('\n');
  zip.file('PRINT-SPEC.txt', readme);

  const blob = await zip.generateAsync({ type: 'blob' });
  triggerDownload(blob, `${slug}-multipart-stl.zip`);
}

export function exportObj(assembly: MapSceneAssembly, location: MapLocation) {
  const exporter = new OBJExporter();
  const printGroup = preparePrintGroup([
    assembly.groups.base,
    assembly.groups.contours,
    assembly.groups.water,
    assembly.groups.parks,
    assembly.groups.roads,
    assembly.groups.buildings,
    assembly.groups.frame,
    assembly.groups.backplate,
    assembly.groups.restFoot,
    assembly.groups.nameplate,
    assembly.groups.emblems,
  ]);
  const objText = exporter.parse(printGroup);
  disposeGroup(printGroup);
  const slug = sanitizeSlug(location.displayName);
  triggerDownload(new Blob([objText], { type: 'text/plain;charset=utf-8' }), `${slug}.obj`);
}

export function exportPngSnapshot(captureDataUrl: () => string | null, location: MapLocation) {
  const dataUrl = captureDataUrl();
  if (!dataUrl) return;
  const slug = sanitizeSlug(location.displayName);
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `${slug}-studio-render.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export interface ExportedCartoFormConfig {
  app: 'CartoForm';
  version: 1;
  exportedAt: string;
  location: MapLocation;
  activePresetId: string | null;
  dimensions: DimensionsConfig;
  layers: LayerStyleConfig;
  frame: FrameConfig;
  nudgeStepMeters: NudgeStepMeters;
  includeFrameSeparatePlate3mf: boolean;
  print3mfOptions: Print3mfOptions;
}

export function exportConfigurationJson(config: Omit<ExportedCartoFormConfig, 'app' | 'version' | 'exportedAt'>) {
  const payload: ExportedCartoFormConfig = {
    app: 'CartoForm',
    version: 1,
    exportedAt: new Date().toISOString(),
    ...config,
  };
  const slug = sanitizeSlug(config.location.displayName);
  triggerDownload(
    new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' }),
    `${slug}-config.json`,
  );
}

