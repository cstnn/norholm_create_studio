/**
 * Client-Side 3MF (3D Manufacturing Format) Exporter with Color Support
 * Creates standard PKZip packages containing [Content_Types].xml, _rels/.rels, and 3D/3dmodel.model.
 * Fully compatible with Bambu Studio, OrcaSlicer, PrusaSlicer, and Cura with per-part color preservation.
 */

import * as THREE from 'three';
import { buildZipArchiveSync } from './zipExporter';
import { triggerBinaryDownload } from './browserDownload';

export interface PartToExport {
  name: string;
  mesh: THREE.Mesh;
  hexColor: string;
}

/**
 * Serializes multiple Three.js meshes into a color-aware 3MF binary buffer.
 */
export function build3MFBytes(parts: PartToExport[]): Uint8Array {
  const encoder = new TextEncoder();

  // 1. Build [Content_Types].xml
  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodelxml"/>
</Types>`;

  // 2. Build _rels/.rels
  const relsXml = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>
</Relationships>`;

  // 3. Build unique color palette
  const uniqueColors: string[] = [];
  parts.forEach((p) => {
    const col = p.hexColor.toUpperCase();
    if (!uniqueColors.includes(col)) {
      uniqueColors.push(col);
    }
  });

  let modelXml = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:m="http://schemas.microsoft.com/3dmanufacturing/material/2015/02">
  <metadata name="Title">NORHOLM Modular Wall Panel</metadata>
  <metadata name="Application">NORHOLM Modular Wall Panel Studio</metadata>
  <resources>
    <m:colorgroup id="1">
`;

  uniqueColors.forEach((hex) => {
    const formatted = hex.startsWith('#') ? hex.slice(1) : hex;
    modelXml += `      <m:color color="#${formatted}FF"/>\n`;
  });

  modelXml += `    </m:colorgroup>\n`;

  // Object XMLs
  let nextObjectId = 2;
  const buildItems: number[] = [];

  for (const part of parts) {
    const mesh = part.mesh;
    const geom = mesh.geometry;
    if (!geom) continue;

    mesh.updateWorldMatrix(true, false);
    const matrix = mesh.matrixWorld;

    const posAttr = geom.getAttribute('position');
    if (!posAttr) continue;

    const objId = nextObjectId++;
    buildItems.push(objId);

    const colorIdx = uniqueColors.indexOf(part.hexColor.toUpperCase());
    const pidAttr = colorIdx !== -1 ? ` pid="1" pindex="${colorIdx}"` : '';

    modelXml += `    <object id="${objId}" name="${part.name}" type="model"${pidAttr}>\n`;
    modelXml += `      <mesh>\n`;
    modelXml += `        <vertices>\n`;

    const _v = new THREE.Vector3();
    const vertexMap = new Map<string, number>();
    const localVertices: THREE.Vector3[] = [];
    const triangles: [number, number, number][] = [];

    const getVertexIndex = (x: number, y: number, z: number): number => {
      // Precision rounding to 3 decimal places to merge duplicate vertices
      const key = `${x.toFixed(3)},${y.toFixed(3)},${z.toFixed(3)}`;
      const existing = vertexMap.get(key);
      if (existing !== undefined) return existing;
      const idx = localVertices.length;
      localVertices.push(new THREE.Vector3(x, y, z));
      vertexMap.set(key, idx);
      return idx;
    };

    const index = geom.getIndex();
    if (index) {
      for (let i = 0; i < index.count; i += 3) {
        _v.fromBufferAttribute(posAttr, index.getX(i)).applyMatrix4(matrix);
        const iA = getVertexIndex(_v.x, _v.y, _v.z);

        _v.fromBufferAttribute(posAttr, index.getX(i + 1)).applyMatrix4(matrix);
        const iB = getVertexIndex(_v.x, _v.y, _v.z);

        _v.fromBufferAttribute(posAttr, index.getX(i + 2)).applyMatrix4(matrix);
        const iC = getVertexIndex(_v.x, _v.y, _v.z);

        if (iA !== iB && iB !== iC && iA !== iC) {
          triangles.push([iA, iB, iC]);
        }
      }
    } else {
      for (let i = 0; i < posAttr.count; i += 3) {
        _v.fromBufferAttribute(posAttr, i).applyMatrix4(matrix);
        const iA = getVertexIndex(_v.x, _v.y, _v.z);

        _v.fromBufferAttribute(posAttr, i + 1).applyMatrix4(matrix);
        const iB = getVertexIndex(_v.x, _v.y, _v.z);

        _v.fromBufferAttribute(posAttr, i + 2).applyMatrix4(matrix);
        const iC = getVertexIndex(_v.x, _v.y, _v.z);

        if (iA !== iB && iB !== iC && iA !== iC) {
          triangles.push([iA, iB, iC]);
        }
      }
    }

    localVertices.forEach((v) => {
      modelXml += `          <vertex x="${v.x.toFixed(4)}" y="${v.z.toFixed(4)}" z="${v.y.toFixed(4)}"/>\n`;
    });

    modelXml += `        </vertices>\n`;
    modelXml += `        <triangles>\n`;

    triangles.forEach(([v1, v2, v3]) => {
      // Swapping v2 and v3 compensates for the Y/Z axis swap (reflection), preserving outward normals
      modelXml += `          <triangle v1="${v1}" v2="${v3}" v3="${v2}"/>\n`;
    });

    modelXml += `        </triangles>\n`;
    modelXml += `      </mesh>\n`;
    modelXml += `    </object>\n`;
  }

  modelXml += `  </resources>\n`;
  modelXml += `  <build>\n`;

  buildItems.forEach((id) => {
    modelXml += `    <item objectid="${id}"/>\n`;
  });

  modelXml += `  </build>\n`;
  modelXml += `</model>`;

  // Create 3MF PKZip container
  return buildZipArchiveSync([
    { filename: '[Content_Types].xml', data: encoder.encode(contentTypesXml) },
    { filename: '_rels/.rels', data: encoder.encode(relsXml) },
    { filename: '3D/3dmodel.model', data: encoder.encode(modelXml) },
  ]);
}

/**
 * Exports multiple Three.js meshes to a color-aware 3MF file and triggers download.
 */
export function exportTo3MF(parts: PartToExport[], filename: string = 'modular_grid.3mf'): void {
  const zipBuffer = build3MFBytes(parts);
  triggerBinaryDownload(
    zipBuffer,
    filename,
    'application/vnd.ms-package.3dmanufacturing-3dmodelxml'
  );
}
