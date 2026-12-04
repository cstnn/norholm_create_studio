import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { fitPerspectiveBounds } from '../../../cameraFit';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ChevronDown,
  ChevronUp,
  Eye,
  Grid3X3,
  Layers,
  RotateCcw,
  Scissors,
  X,
} from 'lucide-react';
import type {
  BackPlateGeometryData,
  BandGeometryData,
  CameraPreset,
  ColorBand,
  FrameGeometryData,
  PictureTileData,
  PrintSettings,
  ProcessingStatus,
  StandPartGeometryData,
  ViewMode,
} from '../types/studio';
import { renderQuantizedPreview } from '../utils/imageQuantizer';

interface Viewport3DProps {
  bandGeometries: BandGeometryData[];
  tiles?: PictureTileData[];
  frameGeometry: FrameGeometryData | null;
  backPlateGeometry: BackPlateGeometryData | null;
  standParts?: StandPartGeometryData[];
  quantizedGrid: Uint8Array;
  gridW: number;
  gridH: number;
  bands: ColorBand[];
  settings: PrintSettings;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  isolatedBandIndex?: number | null;
  onClearIsolation?: () => void;
  processingStatus?: ProcessingStatus;
  fitKey?: string | null;
  onCancelProcessing?: () => void;
}

interface BandMeshEntry {
  mesh: THREE.Mesh;
  bandIndex: number;
  baseX: number;
  baseZ: number;
  col: number;
  row: number;
  cols: number;
  rows: number;
}

interface BackPlateMeshEntry {
  mesh: THREE.Mesh;
  baseX: number;
  baseY: number;
  baseZ: number;
  col: number;
  row: number;
  cols: number;
  rows: number;
}

function makeVividPreviewColor(hex: string): THREE.Color {
  const c = new THREE.Color(hex);
  const hsl = { h: 0, s: 0, l: 0 };
  c.getHSL(hsl);
  if (hsl.s > 0.04) {
    hsl.s = Math.min(1, hsl.s * 1.16);
  }
  c.setHSL(hsl.h, hsl.s, hsl.l);
  return c;
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createPeiPlateTexture(
  maxAnisotropy: number,
  widthMm: number,
  heightMm: number
): THREE.CanvasTexture {
  const sizeW = 1024;
  const sizeH = Math.max(512, Math.round((1024 * heightMm) / widthMm));
  const canvas = document.createElement('canvas');
  canvas.width = sizeW;
  canvas.height = sizeH;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#171A21';
  ctx.fillRect(0, 0, sizeW, sizeH);

  for (let i = 0; i < 6500; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
    const y = (Math.sin(i * 78.233) * 43758.5453) % 1;
    const px = Math.abs(x) * sizeW;
    const py = Math.abs(y) * sizeH;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.16)';
    ctx.fillRect(px, py, 2, 2);
  }

  const pxPerMmX = sizeW / widthMm;
  const pxPerMmY = sizeH / heightMm;

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.lineWidth = 1;
  for (let mm = 0; mm <= widthMm; mm += 10) {
    const pos = mm * pxPerMmX;
    ctx.beginPath();
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos, sizeH);
    ctx.stroke();
  }
  for (let mm = 0; mm <= heightMm; mm += 10) {
    const pos = mm * pxPerMmY;
    ctx.beginPath();
    ctx.moveTo(0, pos);
    ctx.lineTo(sizeW, pos);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
  ctx.lineWidth = 1.5;
  for (let mm = 0; mm <= widthMm; mm += 50) {
    const pos = mm * pxPerMmX;
    ctx.beginPath();
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos, sizeH);
    ctx.stroke();
  }
  for (let mm = 0; mm <= heightMm; mm += 50) {
    const pos = mm * pxPerMmY;
    ctx.beginPath();
    ctx.moveTo(0, pos);
    ctx.lineTo(sizeW, pos);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(59, 130, 246, 0.45)';
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, sizeW - 4, sizeH - 4);

  ctx.fillStyle = 'rgba(148, 163, 184, 0.6)';
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.fillText('0 mm', 14, sizeH - 16);
  ctx.fillText(`${widthMm} × ${heightMm} mm PEI`, 14, 28);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

function getCameraPreset(
  preset: CameraPreset,
  widthMm: number,
  heightMm: number
): { pos: [number, number, number]; target: [number, number, number] } {
  const s = Math.max(widthMm, heightMm) / 200;
  if (preset === 'top') {
    return { pos: [0, 275 * s, 0.5], target: [0, 0, 0] };
  }
  if (preset === 'side') {
    return { pos: [0, 36 * s, 250 * s], target: [0, 4, 0] };
  }
  return { pos: [154 * s, 174 * s, 184 * s], target: [0, 2, 0] };
}

export const Viewport3D: React.FC<Viewport3DProps> = ({
  bandGeometries,
  tiles = [],
  frameGeometry,
  backPlateGeometry,
  standParts = [],
  quantizedGrid,
  gridW,
  gridH,
  bands,
  settings,
  viewMode,
  onViewModeChange,
  isolatedBandIndex = null,
  onClearIsolation,
  processingStatus,
  fitKey,
  onCancelProcessing,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const canvas2dRef = useRef<HTMLCanvasElement | null>(null);

  const [explodeMm, setExplodeMm] = useState(0);
  const [spreadParts, setSpreadParts] = useState(false);
  const [showGridPlate, setShowGridPlate] = useState(true);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [webglUnavailable, setWebglUnavailable] = useState(false);
  const [stageBackground, setStageBackground] = useState<'graphite'|'light'|'forest'>('graphite');
  const lastArtworkRef = useRef<string | null | undefined>(undefined);

  const hasMultiTile = tiles.length > 1;
  const tileCols = hasMultiTile ? tiles[0].cols : 1;
  const tileRows = hasMultiTile ? tiles[0].rows : 1;

  const sceneRef = useRef<{
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    controls: OrbitControls;
    keyLight: THREE.DirectionalLight;
    reliefGroup: THREE.Group;
    plateGroup: THREE.Group;
    plateTopMesh: THREE.Mesh;
    plateTex: THREE.CanvasTexture;
    bezelMesh: THREE.Mesh;
    bandEntries: BandMeshEntry[];
    backPlateEntries: BackPlateMeshEntry[];
    standMeshes: THREE.Mesh[];
    seamLines: THREE.LineSegments | null;
    frameMesh: THREE.Mesh | null;
    backOffsetY: number;
    frameBaseY: number;
    frameIsFrontTray: boolean;
    bandCount: number;
    targetExplode: number;
    currentExplode: number;
    targetGap: number;
    currentGap: number;
    camAnim: {
      active: boolean;
      targetPos: THREE.Vector3;
      targetLook: THREE.Vector3;
    };
    requestRender: () => void;
    isSoftwareGl: boolean;
  } | null>(null);
  const manualCameraRef = useRef(false);
  const fitSizeRef = useRef({ width: settings.pictureWidthMm, height: settings.pictureHeightMm });
  fitSizeRef.current = { width: settings.pictureWidthMm, height: settings.pictureHeightMm };
  const lastFitSizeRef = useRef('');
  const fitCurrentView = () => {
    const st = sceneRef.current;
    const element = mountRef.current;
    if (!st || !element) return;
    const bounds = new THREE.Box3();
    st.reliefGroup.updateMatrixWorld(true);
    bounds.union(new THREE.Box3().setFromObject(st.reliefGroup));
    bounds.union(new THREE.Box3().setFromObject(st.plateTopMesh));
    bounds.union(new THREE.Box3().setFromObject(st.bezelMesh));
    st.camAnim.active = false;
    fitPerspectiveBounds(st.camera, st.controls, bounds,
      { width: element.clientWidth, height: element.clientHeight },
      { padding: .12, bottomReservePx: 110, minDistance: 170 });
    st.requestRender();
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);

    renderer.setSize(width, height);
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.14;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const onContextLost = (e: Event) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#353C3A');
    scene.fog = new THREE.Fog('#353C3A', 1000, 2400);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.26;
    pmrem.dispose();

    const initPreset = getCameraPreset(
      'iso',
      settings.pictureWidthMm,
      settings.pictureHeightMm
    );
    const camera = new THREE.PerspectiveCamera(40, width / height, 0.5, 4200);
    camera.position.set(...initPreset.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI / 2 - 0.02;
    controls.minDistance = 50;
    controls.maxDistance = 1800;
    controls.target.set(...initPreset.target);
    controls.update();

    const hemiLight = new THREE.HemisphereLight(0xdce8ff, 0x161922, 0.42);
    scene.add(hemiLight);

    const initBound = Math.max(
      200,
      Math.max(settings.pictureWidthMm, settings.pictureHeightMm) * 0.72
    );
    const keyLight = new THREE.DirectionalLight(0xfff7ee, 1.95);
    keyLight.position.set(240, 360, 210);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 20;
    keyLight.shadow.camera.far = 1600;
    keyLight.shadow.camera.left = -initBound;
    keyLight.shadow.camera.right = initBound;
    keyLight.shadow.camera.top = initBound;
    keyLight.shadow.camera.bottom = -initBound;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x9ec5ff, 0.45);
    rimLight.position.set(-240, 140, -220);
    scene.add(rimLight);

    const plateGroup = new THREE.Group();
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const plateTex = createPeiPlateTexture(
      maxAniso,
      settings.pictureWidthMm,
      settings.pictureHeightMm
    );

    const plateTopGeo = new THREE.BoxGeometry(
      settings.pictureWidthMm,
      0.6,
      settings.pictureHeightMm
    );
    const plateTopMat = new THREE.MeshStandardMaterial({
      map: plateTex,
      roughness: 0.68,
      metalness: 0.22,
      envMapIntensity: 0.35,
    });
    const plateTopMesh = new THREE.Mesh(plateTopGeo, plateTopMat);
    plateTopMesh.position.set(0, -0.31, 0);
    plateTopMesh.receiveShadow = !isSoftwareGl;
    plateGroup.add(plateTopMesh);

    const bezelGeo = new THREE.BoxGeometry(
      settings.pictureWidthMm + 4,
      0.3,
      settings.pictureHeightMm + 4
    );
    const bezelMat = new THREE.MeshStandardMaterial({
      color: 0x1e222b,
      roughness: 0.42,
      metalness: 0.68,
      envMapIntensity: 0.4,
    });
    const bezelMesh = new THREE.Mesh(bezelGeo, bezelMat);
    bezelMesh.position.set(0, -0.77, 0);
    plateGroup.add(bezelMesh);

    const floorGeo = new THREE.PlaneGeometry(3600, 3600);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x353c3a,
      roughness: 0.95,
      metalness: 0.0,
      envMapIntensity: 0.1,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.name = 'studio-floor';
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.95;
    floor.receiveShadow = !isSoftwareGl;
    plateGroup.add(floor);

    scene.add(plateGroup);

    const reliefGroup = new THREE.Group();
    scene.add(reliefGroup);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let lastTime = performance.now();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const applyOffsets = (st: NonNullable<typeof sceneRef.current>) => {
      const hasBack = st.backPlateEntries.length > 0;
      const stepOffset = hasBack ? 1 : 0;

      for (const entry of st.backPlateEntries) {
        const gx = (entry.col - (entry.cols - 1) * 0.5) * st.currentGap;
        const gz = (entry.row - (entry.rows - 1) * 0.5) * st.currentGap;
        entry.mesh.position.set(entry.baseX + gx, entry.baseY, entry.baseZ + gz);
      }

      for (const entry of st.bandEntries) {
        const gx = (entry.col - (entry.cols - 1) * 0.5) * st.currentGap;
        const gz = (entry.row - (entry.rows - 1) * 0.5) * st.currentGap;
        entry.mesh.position.set(
          entry.baseX + gx,
          st.backOffsetY + (entry.bandIndex + stepOffset) * st.currentExplode,
          entry.baseZ + gz
        );
      }

      if (st.seamLines) {
        st.seamLines.visible = st.currentGap < 0.15;
        st.seamLines.position.y =
          st.backOffsetY +
          Math.max(0, st.bandCount - 1 + stepOffset) * st.currentExplode;
      }

      if (st.frameMesh) {
        st.frameMesh.position.y = st.frameIsFrontTray
          ? st.frameBaseY
          : st.frameBaseY +
            st.backOffsetY +
            (st.bandCount + stepOffset) * st.currentExplode;
      }
    };

    const requestRender = () => {
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame(() => {
        renderDirty = false;
        const st = sceneRef.current;
        if (!st) {
          renderBusy = false;
          return;
        }
        const now = performance.now();
        const delta = Math.min(0.1, (now - lastTime) / 1000);
        lastTime = now;

        let needsMore = false;

        const explodeDiff = Math.abs(st.currentExplode - st.targetExplode);
        const gapDiff = Math.abs(st.currentGap - st.targetGap);
        if (explodeDiff > 0.005 || gapDiff > 0.005) {
          st.currentExplode = THREE.MathUtils.damp(
            st.currentExplode,
            st.targetExplode,
            10,
            delta
          );
          st.currentGap = THREE.MathUtils.damp(
            st.currentGap,
            st.targetGap,
            10,
            delta
          );
          applyOffsets(st);
          needsMore = true;
        } else if (
          st.currentExplode !== st.targetExplode ||
          st.currentGap !== st.targetGap
        ) {
          st.currentExplode = st.targetExplode;
          st.currentGap = st.targetGap;
          applyOffsets(st);
        }

        if (st.camAnim.active) {
          camera.position.x = THREE.MathUtils.damp(
            camera.position.x,
            st.camAnim.targetPos.x,
            8,
            delta
          );
          camera.position.y = THREE.MathUtils.damp(
            camera.position.y,
            st.camAnim.targetPos.y,
            8,
            delta
          );
          camera.position.z = THREE.MathUtils.damp(
            camera.position.z,
            st.camAnim.targetPos.z,
            8,
            delta
          );
          controls.target.x = THREE.MathUtils.damp(
            controls.target.x,
            st.camAnim.targetLook.x,
            8,
            delta
          );
          controls.target.y = THREE.MathUtils.damp(
            controls.target.y,
            st.camAnim.targetLook.y,
            8,
            delta
          );
          controls.target.z = THREE.MathUtils.damp(
            controls.target.z,
            st.camAnim.targetLook.z,
            8,
            delta
          );

          if (
            camera.position.distanceTo(st.camAnim.targetPos) < 0.25 &&
            controls.target.distanceTo(st.camAnim.targetLook) < 0.1
          ) {
            camera.position.copy(st.camAnim.targetPos);
            controls.target.copy(st.camAnim.targetLook);
            st.camAnim.active = false;
          } else {
            needsMore = true;
          }
        }

        const controlsChanged = controls.update();
        if (controlsChanged && controls.enableDamping) {
          needsMore = true;
        }

        renderer.render(scene, camera);

        const done = () => {
          renderBusy = false;
          if (renderDirty || needsMore) {
            requestRender();
          }
        };

        if (isSoftwareGl) {
          afterDraw(done);
        } else {
          done();
        }
      });
    };

    sceneRef.current = {
      scene,
      camera,
      renderer,
      controls,
      keyLight,
      reliefGroup,
      plateGroup,
      plateTopMesh,
      plateTex,
      bezelMesh,
      bandEntries: [],
      backPlateEntries: [],
      standMeshes: [],
      seamLines: null,
      frameMesh: null,
      backOffsetY: 0,
      frameBaseY: 0,
      frameIsFrontTray: false,
      bandCount: bands.length,
      targetExplode: 0,
      currentExplode: 0,
      targetGap: 0,
      currentGap: 0,
      camAnim: {
        active: false,
        targetPos: new THREE.Vector3(),
        targetLook: new THREE.Vector3(),
      },
      requestRender,
      isSoftwareGl,
    };

    const onControlStart = () => {
      manualCameraRef.current = true;
      if (sceneRef.current) {
        sceneRef.current.camAnim.active = false;
      }
    };
    const onControlChange = () => requestRender();

    controls.addEventListener('start', onControlStart);
    controls.addEventListener('change', onControlChange);

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(100, entry.contentRect.width);
        const h = Math.max(100, entry.contentRect.height);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        fitCurrentView();
        requestRender();
      }
    });
    resizeObserver.observe(container);
    fitCurrentView();
    requestRender();

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', onControlStart);
      controls.removeEventListener('change', onControlChange);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);

      plateTopMesh.geometry.dispose();
      (plateTopMesh.material as THREE.Material).dispose();
      sceneRef.current?.plateTex.dispose();
      bezelMesh.geometry.dispose();
      (bezelMesh.material as THREE.Material).dispose();
      floorGeo.dispose();
      floorMat.dispose();
      envTex.dispose();
      renderer.dispose();
      sceneRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update dynamic build plate geometry & texture whenever rectangular dimensions change
  useEffect(() => {
    const st = sceneRef.current;
    if (!st) return;
    const W = settings.pictureWidthMm;
    const H = settings.pictureHeightMm;

    const maxAniso = st.renderer.capabilities.getMaxAnisotropy();
    const newTex = createPeiPlateTexture(maxAniso, W, H);
    const mat = st.plateTopMesh.material as THREE.MeshStandardMaterial;
    mat.map = newTex;
    mat.needsUpdate = true;
    st.plateTex.dispose();
    st.plateTex = newTex;

    st.plateTopMesh.geometry.dispose();
    st.plateTopMesh.geometry = new THREE.BoxGeometry(W, 0.6, H);

    st.bezelMesh.geometry.dispose();
    st.bezelMesh.geometry = new THREE.BoxGeometry(W + 4, 0.3, H + 4);

    const bound = Math.max(200, Math.max(W, H) * 0.72);
    st.keyLight.shadow.camera.left = -bound;
    st.keyLight.shadow.camera.right = bound;
    st.keyLight.shadow.camera.top = bound;
    st.keyLight.shadow.camera.bottom = -bound;
    st.keyLight.shadow.camera.updateProjectionMatrix();

    const fitKey = `${settings.pictureWidthMm}x${settings.pictureHeightMm}`;
    if (fitKey !== lastFitSizeRef.current) {
      lastFitSizeRef.current = fitKey;
      manualCameraRef.current = false;
      fitCurrentView();
    }
    st.requestRender();
  }, [settings.pictureWidthMm, settings.pictureHeightMm]);

  useEffect(() => {
    const st = sceneRef.current;
    if (!st) return;
    const color = stageBackground === 'light' ? 0xe9ebe6 : stageBackground === 'forest' ? 0x29483d : 0x353c3a;
    st.scene.background = new THREE.Color(color);
    st.scene.fog = new THREE.Fog(color, 1000, 2400);
    const floor = st.scene.getObjectByName('studio-floor') as THREE.Mesh | undefined;
    if (floor) (floor.material as THREE.MeshStandardMaterial).color.setHex(color);
    st.requestRender();
  }, [stageBackground]);

  // Update 3D band meshes (single or tiled), independent frame, and back plate
  useEffect(() => {
    const st = sceneRef.current;
    if (!st) return;

    for (const entry of st.bandEntries) {
      st.reliefGroup.remove(entry.mesh);
      entry.mesh.geometry.dispose();
      if (Array.isArray(entry.mesh.material)) {
        entry.mesh.material.forEach((mat) => mat.dispose());
      } else {
        entry.mesh.material.dispose();
      }
    }
    st.bandEntries = [];

    for (const entry of st.backPlateEntries) {
      st.reliefGroup.remove(entry.mesh);
      entry.mesh.geometry.dispose();
      if (Array.isArray(entry.mesh.material)) {
        entry.mesh.material.forEach((mat) => mat.dispose());
      } else {
        entry.mesh.material.dispose();
      }
    }
    st.backPlateEntries = [];

    for (const sMesh of st.standMeshes) {
      st.reliefGroup.remove(sMesh);
      sMesh.geometry.dispose();
      if (Array.isArray(sMesh.material)) {
        sMesh.material.forEach((mat) => mat.dispose());
      } else {
        sMesh.material.dispose();
      }
    }
    st.standMeshes = [];

    if (st.seamLines) {
      st.reliefGroup.remove(st.seamLines);
      st.seamLines.geometry.dispose();
      (st.seamLines.material as THREE.Material).dispose();
      st.seamLines = null;
    }

    if (st.frameMesh) {
      st.reliefGroup.remove(st.frameMesh);
      st.frameMesh.geometry.dispose();
      if (Array.isArray(st.frameMesh.material)) {
        st.frameMesh.material.forEach((mat) => mat.dispose());
      } else {
        st.frameMesh.material.dispose();
      }
      st.frameMesh = null;
    }

    const W = settings.pictureWidthMm;
    const H = settings.pictureHeightMm;
    let maxPanelZ = 0;

    const isFrontTray = frameGeometry?.style === 'front-tray';
    const trayBackMm =
      isFrontTray && frameGeometry
        ? Number(
            Math.max(
              0,
              frameGeometry.totalHeightMm - frameGeometry.pocketDepthMm
            ).toFixed(4)
          )
        : 0;
    const showBackPlate =
      Boolean(backPlateGeometry) && settings.frameShowInPreview;
    const backOffsetY =
      showBackPlate && backPlateGeometry
        ? backPlateGeometry.thicknessMm
        : isFrontTray && settings.frameShowInPreview
          ? trayBackMm
          : 0;
    st.backOffsetY = backOffsetY;
    const stepOffset = showBackPlate || (isFrontTray && settings.frameShowInPreview) ? 1 : 0;

    const activeTiles: PictureTileData[] =
      tiles.length > 0
        ? tiles
        : bandGeometries.length > 0
          ? [
              {
                tileIndex: 0,
                col: 0,
                row: 0,
                cols: 1,
                rows: 1,
                label: 'Full',
                originXMm: 0,
                originYMm: 0,
                widthMm: W,
                heightMm: H,
                bandGeometries,
                backPlateGeometry,
              },
            ]
          : [];

    const activeGap = activeTiles.length > 1 && spreadParts ? 5 : 0;
    st.targetGap = activeGap;
    st.currentGap = activeGap;

    for (const tile of activeTiles) {
      const baseX = -W * 0.5 + tile.originXMm;
      const baseZ = H * 0.5 - tile.originYMm;
      const gx = (tile.col - (tile.cols - 1) * 0.5) * st.currentGap;
      const gz = (tile.row - (tile.rows - 1) * 0.5) * st.currentGap;

      const tileBack = tile.backPlateGeometry ?? backPlateGeometry;
      if (showBackPlate && tileBack) {
        const bGeo = new THREE.BufferGeometry();
        bGeo.setAttribute(
          'position',
          new THREE.BufferAttribute(tileBack.positions, 3)
        );
        bGeo.setAttribute(
          'normal',
          new THREE.BufferAttribute(tileBack.normals, 3)
        );
        bGeo.setIndex(new THREE.BufferAttribute(tileBack.indices, 1));
        bGeo.computeBoundingSphere();

        const bMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(tileBack.hex),
          roughness: 0.45,
          metalness: 0.04,
          envMapIntensity: 0.25,
        });

        const bMesh = new THREE.Mesh(bGeo, bMat);
        let bpBaseY = 0;
        let bpBaseZ = baseZ;
        if (tileBack.hasIntegratedBoss) {
          bMesh.rotation.x = Math.PI / 2;
          bpBaseY = backOffsetY;
          bpBaseZ = baseZ - tileBack.heightMm;
        } else {
          bMesh.rotation.x = -Math.PI / 2;
        }
        bMesh.position.set(baseX + gx, bpBaseY, bpBaseZ + gz);
        bMesh.castShadow = !st.isSoftwareGl;
        bMesh.receiveShadow = !st.isSoftwareGl;

        st.reliefGroup.add(bMesh);
        st.backPlateEntries.push({
          mesh: bMesh,
          baseX,
          baseY: bpBaseY,
          baseZ: bpBaseZ,
          col: tile.col,
          row: tile.row,
          cols: tile.cols,
          rows: tile.rows,
        });
      }

      tile.bandGeometries.forEach((band, idx) => {
        maxPanelZ = Math.max(maxPanelZ, band.zEndMm);
        if (band.triangleCount === 0) return;

        const geo = new THREE.BufferGeometry();
        geo.setAttribute(
          'position',
          new THREE.BufferAttribute(band.positions, 3)
        );
        geo.setAttribute('normal', new THREE.BufferAttribute(band.normals, 3));
        geo.setIndex(new THREE.BufferAttribute(band.indices, 1));
        geo.computeBoundingSphere();

        const mat = new THREE.MeshStandardMaterial({
          color: makeVividPreviewColor(band.hex),
          roughness: 0.34,
          metalness: 0.02,
          envMapIntensity: 0.24,
        });

        const mesh = new THREE.Mesh(geo, mat);
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.set(
          baseX + gx,
          backOffsetY + (idx + stepOffset) * st.currentExplode,
          baseZ + gz
        );
        mesh.castShadow = !st.isSoftwareGl;
        mesh.receiveShadow = !st.isSoftwareGl;

        st.reliefGroup.add(mesh);
        st.bandEntries.push({
          mesh,
          bandIndex: idx,
          baseX,
          baseZ,
          col: tile.col,
          row: tile.row,
          cols: tile.cols,
          rows: tile.rows,
        });
      });
    }

    st.bandCount = bandGeometries.length;

    // Draw crisp seam overlay lines across cut boundaries when multi-part split is active
    if (activeTiles.length > 1) {
      const seamPts: number[] = [];
      const lineY = maxPanelZ + 0.12;
      const seenX = new Set<number>();
      const seenZ = new Set<number>();

      for (const tile of activeTiles) {
        if (tile.col > 0) {
          const wx = Number((-W * 0.5 + tile.originXMm).toFixed(3));
          if (!seenX.has(wx)) {
            seenX.add(wx);
            seamPts.push(wx, lineY, -H * 0.5, wx, lineY, H * 0.5);
          }
        }
        if (tile.row > 0) {
          const wz = Number((H * 0.5 - (tile.originYMm + tile.heightMm)).toFixed(3));
          if (!seenZ.has(wz)) {
            seenZ.add(wz);
            seamPts.push(-W * 0.5, lineY, wz, W * 0.5, lineY, wz);
          }
        }
      }

      if (seamPts.length > 0) {
        const lineGeo = new THREE.BufferGeometry();
        lineGeo.setAttribute(
          'position',
          new THREE.Float32BufferAttribute(seamPts, 3)
        );
        const lineMat = new THREE.LineBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.85,
        });
        const lines = new THREE.LineSegments(lineGeo, lineMat);
        lines.visible = st.currentGap < 0.15;
        lines.position.y =
          backOffsetY +
          Math.max(0, st.bandCount - 1 + stepOffset) * st.currentExplode;
        st.reliefGroup.add(lines);
        st.seamLines = lines;
      }
    }

    let lowestLocalY = 0;

    if (frameGeometry && settings.frameShowInPreview && activeGap === 0) {
      const fGeo = new THREE.BufferGeometry();
      fGeo.setAttribute(
        'position',
        new THREE.BufferAttribute(frameGeometry.positions, 3)
      );
      fGeo.setAttribute(
        'normal',
        new THREE.BufferAttribute(frameGeometry.normals, 3)
      );
      fGeo.setIndex(new THREE.BufferAttribute(frameGeometry.indices, 1));
      fGeo.computeBoundingSphere();

      const fMat = new THREE.MeshStandardMaterial({
        color: makeVividPreviewColor(frameGeometry.hex),
        roughness: 0.36,
        metalness: 0.06,
        envMapIntensity: 0.28,
      });

      const fMesh = new THREE.Mesh(fGeo, fMat);
      const halfOutX = frameGeometry.outerWidthMm * 0.5;
      const halfOutY = frameGeometry.outerHeightMm * 0.5;
      if (isFrontTray) {
        fMesh.rotation.x = -Math.PI / 2;
        st.frameBaseY = 0;
        st.frameIsFrontTray = true;
        fMesh.position.set(-halfOutX, 0, halfOutY);
      } else {
        fMesh.rotation.x = Math.PI / 2;
        const frameBaseY = maxPanelZ + frameGeometry.lipHeightMm;
        st.frameBaseY = frameBaseY;
        st.frameIsFrontTray = false;
        fMesh.position.set(
          -halfOutX,
          frameBaseY + backOffsetY + (st.bandCount + stepOffset) * st.currentExplode,
          -halfOutY
        );
        const frameLowestY =
          frameBaseY + backOffsetY - frameGeometry.totalHeightMm;
        lowestLocalY = Math.min(lowestLocalY, frameLowestY);
      }
      fMesh.castShadow = !st.isSoftwareGl;
      fMesh.receiveShadow = !st.isSoftwareGl;

      st.reliefGroup.add(fMesh);
      st.frameMesh = fMesh;
    } else {
      st.frameIsFrontTray = false;
    }

    // Render optional Rest Foot / Shelf Stand parts
    const showStandParts =
      standParts.length > 0 &&
      activeGap === 0 &&
      (settings.frameShowInPreview || settings.frameStyle === 'none');
    if (showStandParts) {
      st.reliefGroup.position.y = 0;
      for (const part of standParts) {
        if (part.triangleCount === 0) continue;
        const sGeo = new THREE.BufferGeometry();
        sGeo.setAttribute(
          'position',
          new THREE.BufferAttribute(part.positions, 3)
        );
        sGeo.setAttribute(
          'normal',
          new THREE.BufferAttribute(part.normals, 3)
        );
        sGeo.setIndex(new THREE.BufferAttribute(part.indices, 1));
        sGeo.computeBoundingSphere();

        const sMat = new THREE.MeshStandardMaterial({
          color: makeVividPreviewColor(part.hex),
          roughness: 0.38,
          metalness: 0.08,
          envMapIntensity: 0.26,
        });

        const sMesh = new THREE.Mesh(sGeo, sMat);
        const t = part.previewTransform;
        sMesh.rotation.set(t.rotX, t.rotY, t.rotZ, 'XYZ');
        sMesh.position.set(t.xMm, t.yMm, t.zMm);
        sMesh.castShadow = !st.isSoftwareGl;
        sMesh.receiveShadow = !st.isSoftwareGl;

        st.reliefGroup.add(sMesh);
        st.standMeshes.push(sMesh);

        sMesh.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(sMesh);
        if (Number.isFinite(box.min.y)) {
          lowestLocalY = Math.min(lowestLocalY, box.min.y);
        }
      }
    }

    for (const bpEntry of st.backPlateEntries) {
      bpEntry.mesh.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(bpEntry.mesh);
      if (Number.isFinite(box.min.y)) {
        lowestLocalY = Math.min(lowestLocalY, box.min.y);
      }
    }

    st.reliefGroup.position.y = lowestLocalY < 0 ? -lowestLocalY : 0;
    if (st.bandEntries.length > 0 && fitKey !== lastArtworkRef.current) {
      lastArtworkRef.current = fitKey;
      manualCameraRef.current = false;
      fitCurrentView();
    }

    st.requestRender();
  }, [
    bandGeometries,
    fitKey,
    tiles,
    frameGeometry,
    backPlateGeometry,
    standParts,
    settings.pictureWidthMm,
    settings.pictureHeightMm,
    settings.frameStyle,
    settings.frameShowInPreview,
    spreadParts,
  ]);

  // Apply instant opacity/highlight updates when user isolates an individual color region
  useEffect(() => {
    const st = sceneRef.current;
    if (!st) return;

    const isolating =
      isolatedBandIndex !== null &&
      isolatedBandIndex >= 0 &&
      isolatedBandIndex < bands.length;

    for (const entry of st.bandEntries) {
      const mat = entry.mesh.material as THREE.MeshStandardMaterial;
      const isSelected = !isolating || entry.bandIndex === isolatedBandIndex;
      mat.transparent = !isSelected;
      mat.opacity = isSelected ? 1.0 : 0.14;
      mat.depthWrite = isSelected;
      mat.emissive.setHex(isolating && isSelected ? 0x111827 : 0x000000);
      mat.needsUpdate = true;
    }

    for (const entry of st.backPlateEntries) {
      const mat = entry.mesh.material as THREE.MeshStandardMaterial;
      mat.transparent = isolating;
      mat.opacity = isolating ? 0.12 : 1.0;
      mat.depthWrite = !isolating;
      mat.needsUpdate = true;
    }

    if (st.frameMesh) {
      const mat = st.frameMesh.material as THREE.MeshStandardMaterial;
      mat.transparent = isolating;
      mat.opacity = isolating ? 0.12 : 1.0;
      mat.depthWrite = !isolating;
      mat.needsUpdate = true;
    }

    for (const sMesh of st.standMeshes) {
      const mat = sMesh.material as THREE.MeshStandardMaterial;
      mat.transparent = isolating;
      mat.opacity = isolating ? 0.12 : 1.0;
      mat.depthWrite = !isolating;
      mat.needsUpdate = true;
    }

    st.requestRender();
  }, [isolatedBandIndex, bandGeometries, tiles, frameGeometry, backPlateGeometry, standParts, bands.length]);

  useEffect(() => {
    const st = sceneRef.current;
    if (!st) return;
    st.targetExplode = explodeMm;
    st.requestRender();
  }, [explodeMm]);

  useEffect(() => {
    const st = sceneRef.current;
    if (!st) return;
    st.plateGroup.visible = showGridPlate;
    st.requestRender();
  }, [showGridPlate]);

  useEffect(() => {
    if (viewMode === '3d') return;
    const canvas = canvas2dRef.current;
    if (!canvas) return;
    renderQuantizedPreview(
      canvas,
      quantizedGrid,
      gridW,
      gridH,
      bands,
      settings.pictureWidthMm,
      settings.pictureHeightMm,
      settings.frameStyle,
      settings.frameWidthMm,
      isolatedBandIndex
    );
  }, [
    viewMode,
    quantizedGrid,
    gridW,
    gridH,
    bands,
    settings.pictureWidthMm,
    settings.pictureHeightMm,
    settings.frameStyle,
    settings.frameWidthMm,
    isolatedBandIndex,
  ]);

  const setCameraPreset = (preset: CameraPreset) => {
    const st = sceneRef.current;
    if (!st) return;
    const cfg = getCameraPreset(
      preset,
      settings.pictureWidthMm,
      settings.pictureHeightMm
    );
    manualCameraRef.current = true;
    st.camAnim.targetPos.set(...cfg.pos);
    st.camAnim.targetLook.set(...cfg.target);
    st.camAnim.active = true;
    st.requestRender();
  };

  return (
    <div className="relative flex-1 h-full w-full bg-[#0B0D11] overflow-hidden select-none">
      <div className="studio-preview-actions"><button type="button" onClick={() => { manualCameraRef.current = false; fitCurrentView(); }}>Fit model</button><label>View <select aria-label="CAD background" value={stageBackground} onChange={event => setStageBackground(event.target.value as typeof stageBackground)}><option value="graphite">Graphite</option><option value="light">Light studio</option><option value="forest">Forest</option></select></label></div>
      {viewMode !== '3d' && (
        <div
          className={
            viewMode === '2d'
              ? 'absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#0B0D11] p-6'
              : 'absolute top-4 left-4 z-20 w-64 rounded-xl bg-[#13161C] border border-white/10 p-3 shadow-2xl'
          }
        >
          <div className="flex items-center justify-between w-full mb-2">
            <span className="text-xs font-medium text-slate-300">
              Quantized {settings.pictureWidthMm} × {settings.pictureHeightMm}{' '}
              mm Grid
            </span>
            <span className="font-mono text-[11px] text-slate-400">
              {gridW}×{gridH}
            </span>
          </div>
          <div
            className={
              viewMode === '2d'
                ? 'relative w-full max-w-[520px] max-h-[68vh] rounded-lg overflow-hidden border border-white/10 bg-[#171A21]'
                : 'relative w-full rounded-lg overflow-hidden border border-white/10 bg-[#171A21]'
            }
            style={{
              aspectRatio: `${settings.pictureWidthMm} / ${settings.pictureHeightMm}`,
            }}
          >
            <canvas
              ref={canvas2dRef}
              className="w-full h-full [image-rendering:pixelated]"
            />
          </div>
          {viewMode === '2d' && (
            <button
              type="button"
              onClick={() => onViewModeChange('3d')}
              className="mt-4 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-xs font-medium text-white transition-colors cursor-pointer"
            >
              Return to 3D Relief
            </button>
          )}
        </div>
      )}

      <div ref={mountRef} className="w-full h-full" />

      {webglUnavailable && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0B0D11] p-8 text-center">
          <div className="max-w-sm space-y-2">
            <p className="text-sm font-medium text-slate-200">
              3D WebGL viewport unavailable in this browser context.
            </p>
            <p className="text-xs text-slate-400">
              Switch to 2D Artwork view or export the multi-color .3mf directly
              to inspect in Bambu Studio, OrcaSlicer, or PrusaSlicer.
            </p>
          </div>
        </div>
      )}

      <div className="pointer-events-none absolute top-4 right-4 z-10 flex items-center gap-3 rounded-lg bg-[#13161C]/95 border border-white/10 px-3 py-1.5 text-xs text-slate-300">
        <span className="font-mono tabular-nums">
          {settings.pictureWidthMm} × {settings.pictureHeightMm} mm
        </span>
        {hasMultiTile && (
          <>
            <span className="text-white/20" aria-hidden="true">
              ·
            </span>
            <span className="font-mono text-sky-400 tabular-nums">
              {tiles.length} parts ({tileCols}×{tileRows})
            </span>
          </>
        )}
        <span className="text-white/20" aria-hidden="true">
          ·
        </span>
        <span className="font-mono tabular-nums">
          Nozzle {settings.nozzleSizeMm.toFixed(1)} mm
        </span>
      </div>

      {/* Active Color Region Isolation Bar */}
      {isolatedBandIndex !== null && bands[isolatedBandIndex] && (
        <div className="absolute top-4 left-4 z-30 flex items-center gap-2.5 rounded-lg bg-[#13161C]/95 border border-blue-500/40 px-3 py-1.5 text-xs text-slate-200 shadow-lg">
          <Eye className="w-3.5 h-3.5 text-blue-400 shrink-0" />
          <span
            className="w-3 h-3 rounded-sm border border-white/25 shrink-0"
            style={{ backgroundColor: bands[isolatedBandIndex].hex }}
          />
          <span className="font-medium truncate max-w-[160px]">
            Band {isolatedBandIndex + 1}: {bands[isolatedBandIndex].name}
          </span>
          {onClearIsolation && (
            <button
              type="button"
              onClick={onClearIsolation}
              className="ml-1 rounded px-1.5 py-0.5 bg-white/10 hover:bg-white/20 text-[11px] font-medium text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              Show All
            </button>
          )}
        </div>
      )}

      {/* Non-blocking Web Worker Processing Bar with Cancel */}
      {processingStatus?.active && (
        <div className="absolute top-14 right-4 z-30 w-64 rounded-lg bg-[#13161C]/95 border border-blue-500/35 p-2.5 shadow-xl space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <span className="text-slate-200 font-medium truncate">
              {processingStatus.stage}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <span className="font-mono text-blue-400 tabular-nums">
                {processingStatus.progress}%
              </span>
              {onCancelProcessing && (
                <button
                  type="button"
                  onClick={onCancelProcessing}
                  title="Cancel active worker job"
                  className="flex items-center gap-0.5 rounded bg-white/10 hover:bg-red-500/30 px-1.5 py-0.5 text-[10px] font-medium text-slate-200 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <X className="w-2.5 h-2.5" />
                  Cancel
                </button>
              )}
            </div>
          </div>
          <div className="h-1 w-full rounded bg-white/10 overflow-hidden">
            <div
              className="h-full bg-blue-500 transition-[width] duration-150"
              style={{ width: `${Math.max(6, processingStatus.progress)}%` }}
            />
          </div>
        </div>
      )}

      <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center max-w-[94%]">
        <button
          type="button"
          onClick={() => setDockCollapsed((c) => !c)}
          className="mb-1.5 flex items-center gap-1.5 rounded-md bg-[#13161C] border border-white/10 px-3 py-1 text-[11px] font-medium text-slate-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              Show Controls
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              Hide Controls
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div className="flex flex-wrap items-center justify-center gap-3 rounded-xl bg-[#13161C] border border-white/10 px-4 py-2.5 shadow-xl">
            <div className="flex items-center gap-1 rounded-lg bg-[#0B0D11] p-1 border border-white/5">
              {(['3d', 'split', '2d'] as ViewMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onViewModeChange(mode)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    viewMode === mode
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {mode === '3d'
                    ? '3D Relief'
                    : mode === 'split'
                      ? 'Split'
                      : '2D Grid'}
                </button>
              ))}
            </div>

            <div className="h-5 w-px bg-white/10 hidden sm:block" />

            <div className="flex items-center gap-2.5">
              <Layers className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="text-xs text-slate-300 whitespace-nowrap">
                Explode
              </span>
              <input
                type="range"
                min={0}
                max={12}
                step={0.5}
                value={explodeMm}
                onChange={(e) => setExplodeMm(parseFloat(e.target.value))}
                aria-label="Explode color bands vertically"
                className="studio-slider w-24"
              />
              <span className="font-mono text-xs text-slate-400 w-12 text-right tabular-nums">
                {explodeMm.toFixed(1)}mm
              </span>
            </div>

            {hasMultiTile && (
              <>
                <div className="h-5 w-px bg-white/10 hidden sm:block" />
                <button
                  type="button"
                  onClick={() => setSpreadParts((v) => !v)}
                  title="Separate cut tile parts in 3D view"
                  className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    spreadParts
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-300 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <Scissors className="w-3.5 h-3.5" />
                  {spreadParts ? 'Assemble Cuts' : 'Spread Parts'}
                </button>
              </>
            )}

            <div className="h-5 w-px bg-white/10 hidden sm:block" />

            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'iso', label: 'Iso' },
                  { id: 'top', label: 'Top' },
                  { id: 'side', label: 'Profile' },
                ] as Array<{ id: CameraPreset; label: string }>
              ).map((cam) => (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => setCameraPreset(cam.id)}
                  className="px-2.5 py-1 rounded-md text-xs font-medium text-slate-300 hover:text-white hover:bg-white/5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {cam.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setExplodeMm(0);
                  setSpreadParts(false);
                  setCameraPreset('iso');
                }}
                title="Reset view"
                className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setShowGridPlate((v) => !v)}
                title={`Toggle ${settings.pictureWidthMm}×${settings.pictureHeightMm}mm build plate`}
                className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                  showGridPlate
                    ? 'text-blue-400 bg-blue-500/10'
                    : 'text-slate-400 hover:text-white hover:bg-white/5'
                }`}
              >
                <Grid3X3 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
