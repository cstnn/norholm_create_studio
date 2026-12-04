/**
 * ThreeCanvas.tsx
 * Pure 3D WebGL Viewport powered by modular TileSystemGeneratorBackend.buildPreviewScene().
 * Handles PBR studio lighting, OrbitControls, Raycasting, smooth vertical exploded lift,
 * and dynamic bounding-box dimension markers.
 */

import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  AngledCylSiblingPattern,
  ArcReliefPatternType,
  BauhausShapeType,
  CameraPreset,
  CellData,
  DiscFieldSiblingPattern,
  GridConfig,
  HilbertSiblingPattern,
  LatticePatternType,
  PerforatedSiblingPattern,
  RibbonPatternType,
  ToolMode,
  VoronoiSiblingPattern,
  WaveSiblingPattern,
  WeaveSiblingPattern,
} from '../types/grid';
import { DEFAULT_LIGHT_GRAY, getActiveTierIndices } from '../utils/cadPrimitives';
import { getTileSystem } from '../systems/registry';
import { geometryWorkerClient } from '../engine/geometryWorkerClient';
import { PrintabilityValidationResult } from '../engine/parameterValidator';
import { Eye, Layers, Loader2, Paintbrush, Palette } from 'lucide-react';

interface ThreeCanvasProps {
  config: GridConfig;
  cells: CellData[];
  onCellClick: (cellId: string) => void;
  onHoverCellChange: (cell: CellData | null) => void;
  onToolModeChange: (mode: ToolMode) => void;
  onConfigChange?: (updates: Partial<GridConfig>) => void;
  onPrintabilityChange?: (result: PrintabilityValidationResult) => void;
  cameraPresetTrigger?: CameraPreset | null;
  onCameraPresetHandled?: () => void;
}

export const ThreeCanvas: React.FC<ThreeCanvasProps> = ({
  config,
  cells,
  onCellClick,
  onHoverCellChange,
  onToolModeChange,
  onConfigChange,
  onPrintabilityChange,
  cameraPresetTrigger,
  onCameraPresetHandled,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const requestRef = useRef<number | null>(null);
  const gridRef = useRef<THREE.GridHelper | null>(null);
  const manualCameraRef = useRef(false);
  const lastCompositionRef = useRef('');
  const [stageBackground, setStageBackground] = useState<'graphite'|'light'|'forest'>('graphite');
  const fitComposition = () => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    const container = containerRef.current;
    if (!camera || !controls || !container) return;
    const span = Math.max(boundsRef.current.width, boundsRef.current.depth, configRef.current.dimensions.width, configRef.current.dimensions.depth);
    const aspect = Math.max(.45, container.clientWidth / Math.max(1, container.clientHeight));
    const distance = Math.min(1800, Math.max(260, span * 2.6 / Math.min(1, aspect)));
    controls.target.set(0, Math.min(20, span * .1), 0);
    camera.position.copy(new THREE.Vector3(1, 1.15, 1.35).normalize().multiplyScalar(distance));
    controls.update();
  };

  // Tracked scene objects for lifecycle, raycasting, and smooth exploded lift
  const managedMeshesRef = useRef<THREE.Mesh[]>([]);
  const raycastMeshesRef = useRef<Map<string, THREE.Mesh>>(new Map());
  const explodedMeshesRef = useRef<THREE.Mesh[]>([]);
  const boundsRef = useRef<{ width: number; depth: number }>({ width: 200, depth: 200 });
  const dimensionGroupRef = useRef<THREE.Group | null>(null);
  const [isComputingMesh, setIsComputingMesh] = useState(false);

  // Hover state
  const hoveredCellIdRef = useRef<string | null>(null);
  const [hoveredInfo, setHoveredInfo] = useState<{
    id: string;
    col: number;
    row: number;
    height: number;
    tierIndex: number;
    patternType?: string;
  } | null>(null);

  // Latest props in refs for render loop and event handlers
  const cellsRef = useRef(cells);
  cellsRef.current = cells;
  const configRef = useRef(config);
  configRef.current = config;
  const onCellClickRef = useRef(onCellClick);
  onCellClickRef.current = onCellClick;
  const onHoverCellChangeRef = useRef(onHoverCellChange);
  onHoverCellChangeRef.current = onHoverCellChange;
  const onPrintabilityChangeRef = useRef(onPrintabilityChange);
  onPrintabilityChangeRef.current = onPrintabilityChange;

  // 1. Initialize Scene, Camera, Renderer, Controls
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const probeCanvas = document.createElement('canvas');
      const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x353c3a);
    scene.fog = new THREE.FogExp2(0x353c3a, 0.0004);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      45,
      container.clientWidth / container.clientHeight,
      1,
      2000
    );
    camera.position.set(160, 180, 220);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.86;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.maxPolarAngle = Math.PI / 2 - 0.02;
    controls.minDistance = 30;
    controls.maxDistance = 2000;
    controls.target.set(0, 10, 0);
    controlsRef.current = controls;
    const onManualCamera = () => { manualCameraRef.current = true; };
    controls.addEventListener('start', onManualCamera);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    const keyLight = new THREE.DirectionalLight(0xfff7ed, 1.7);
    keyLight.position.set(150, 220, 120);
    keyLight.castShadow = !isSoftwareGl;
    if (keyLight.castShadow) {
      keyLight.shadow.mapSize.width = 2048;
      keyLight.shadow.mapSize.height = 2048;
      keyLight.shadow.camera.near = 10;
      keyLight.shadow.camera.far = 600;
      const d = 160;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0004;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const hemiLight = new THREE.HemisphereLight(0xdfe9e5, 0x38423e, 0.65);
    scene.add(hemiLight);

    const rimLight = new THREE.DirectionalLight(0xe0ebe6, 0.65);
    rimLight.position.set(-180, 100, -180);
    scene.add(rimLight);

    const ambLight = new THREE.AmbientLight(0xffffff, 0.35);
    scene.add(ambLight);

    const groundSize = 800;
    const gridHelper = new THREE.GridHelper(groundSize, 80, 0x58645e, 0x424d48);
    gridHelper.position.y = -0.05;
    scene.add(gridHelper);
    gridRef.current = gridHelper;

    const shadowGeo = new THREE.PlaneGeometry(groundSize, groundSize);
    const shadowMat = new THREE.ShadowMaterial({ opacity: 0.35 });
    const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -0.02;
    shadowPlane.receiveShadow = true;
    scene.add(shadowPlane);

    const dimGroup = new THREE.Group();
    scene.add(dimGroup);
    dimensionGroupRef.current = dimGroup;

    const handleResize = () => {
      if (!container || !renderer || !camera) return;
      const width = container.clientWidth;
      const height = container.clientHeight;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
      if (!manualCameraRef.current) fitComposition();
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);
    window.addEventListener('resize', handleResize);

    let isRunning = true;
    const animate = () => {
      if (!isRunning) return;
      requestRef.current = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      isRunning = false;
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
      resizeObserver.disconnect();
      window.removeEventListener('resize', handleResize);
      controls.removeEventListener('start', onManualCamera);
      controls.dispose();
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  useEffect(() => {
    const color = stageBackground === 'light' ? 0xe9ebe6 : stageBackground === 'forest' ? 0x29483d : 0x353c3a;
    if (sceneRef.current) {
      sceneRef.current.background = new THREE.Color(color);
      sceneRef.current.fog = new THREE.FogExp2(color, 0.0004);
    }
    if (gridRef.current) gridRef.current.visible = stageBackground !== 'light';
  }, [stageBackground]);

  // 2. Camera Preset Transitions
  useEffect(() => {
    if (!cameraPresetTrigger || !cameraRef.current || !controlsRef.current) return;
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    const maxDim = Math.max(
      boundsRef.current.width,
      boundsRef.current.depth,
      config.dimensions.width,
      config.dimensions.depth
    );

    switch (cameraPresetTrigger) {
      case 'iso':
        camera.position.set(maxDim * 1.2, maxDim * 1.3, maxDim * 1.5);
        controls.target.set(0, 10, 0);
        break;
      case 'top':
        camera.position.set(0, maxDim * 2.2, 0.001);
        controls.target.set(0, 0, 0);
        break;
      case 'front':
        camera.position.set(0, maxDim * 0.4, maxDim * 1.8);
        controls.target.set(0, 15, 0);
        break;
      case 'side':
        camera.position.set(maxDim * 1.8, maxDim * 0.4, 0);
        controls.target.set(0, 15, 0);
        break;
    }
    manualCameraRef.current = true;
    controls.update();
    if (onCameraPresetHandled) onCameraPresetHandled();
  }, [cameraPresetTrigger, config.dimensions, onCameraPresetHandled]);

  const structuralSignature = useMemo(() => {
    const { explodedLift: _omit, showWireframe: _wf, showDimensions: _dim, ...rest } = config;
    return JSON.stringify({ cfg: rest, cells });
  }, [config, cells]);

  // 3. Rebuild 3D Meshes asynchronously inside Geometry Web Worker
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    let cancelled = false;
    const activeConfig = configRef.current;
    const activeCells = cellsRef.current;

    const timer = window.setTimeout(() => {
      if (!cancelled) setIsComputingMesh(true);
    }, 80);

    geometryWorkerClient
      .buildPreview(activeConfig, activeCells)
      .then((result) => {
        window.clearTimeout(timer);
        if (cancelled) {
          result.previewScene.meshes.forEach((m) => m.geometry.dispose());
          return;
        }
        setIsComputingMesh(false);
        onPrintabilityChangeRef.current?.(result.printability);

        // Dispose all previous managed meshes & deduplicated materials
        const disposedMaterials = new Set<THREE.Material>();
        managedMeshesRef.current.forEach((mesh) => {
          scene.remove(mesh);
          mesh.geometry.dispose();
          if (Array.isArray(mesh.material)) {
            mesh.material.forEach((m) => disposedMaterials.add(m));
          } else {
            disposedMaterials.add(mesh.material);
          }
        });
        disposedMaterials.forEach((m) => m.dispose());

        managedMeshesRef.current = [];
        raycastMeshesRef.current.clear();
        explodedMeshesRef.current = [];
        hoveredCellIdRef.current = null;

        const { previewScene } = result;
        const latestCfg = configRef.current;
        boundsRef.current = {
          width: previewScene.boundsWidth,
          depth: previewScene.boundsDepth,
        };

        const isDebug = Boolean(latestCfg.showConnectorDebug);

        const baseMaterial = new THREE.MeshStandardMaterial({
          color: 0x1e293b,
          metalness: 0.35,
          roughness: 0.4,
          wireframe: latestCfg.showWireframe,
          transparent: isDebug,
          opacity: isDebug ? 0.22 : 1.0,
          depthWrite: !isDebug,
        });

        previewScene.meshes.forEach((spec) => {
          let material: THREE.Material;
          let renderOrder = 0;

          if (spec.material.kind === 'base') {
            material = baseMaterial;
            renderOrder = isDebug ? 1 : 0;
          } else if (spec.material.kind === 'hitbox') {
            material = new THREE.MeshBasicMaterial({
              transparent: true,
              opacity: 0.0,
              depthWrite: false,
            });
          } else if (spec.material.kind === 'debug-male') {
            material = new THREE.MeshStandardMaterial({
              color: 0xff00ff,
              emissive: 0x6b006b,
              emissiveIntensity: 0.45,
              roughness: 0.25,
              metalness: 0.1,
              wireframe: latestCfg.showWireframe,
            });
            renderOrder = 3;
          } else if (spec.material.kind === 'debug-female') {
            material = new THREE.MeshStandardMaterial({
              color: 0xfacc15,
              emissive: 0x713f12,
              emissiveIntensity: 0.35,
              roughness: 0.3,
              metalness: 0.05,
              side: THREE.DoubleSide,
              polygonOffset: true,
              polygonOffsetFactor: -1,
              polygonOffsetUnits: -1,
              wireframe: latestCfg.showWireframe,
            });
            renderOrder = 2;
          } else {
            material = new THREE.MeshStandardMaterial({
              color: new THREE.Color(spec.material.color || DEFAULT_LIGHT_GRAY),
              metalness: spec.material.metalness ?? 0.15,
              roughness: spec.material.roughness ?? 0.35,
              wireframe: latestCfg.showWireframe,
              side: spec.material.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
              transparent: isDebug,
              opacity: isDebug ? 0.22 : 1.0,
              depthWrite: !isDebug,
            });
            renderOrder = isDebug ? 1 : 0;
          }

          const mesh = new THREE.Mesh(spec.geometry, material);
          const baseY = spec.baseY ?? spec.position[1];
          const yPos =
            spec.explodedBehavior === 'vertical'
              ? baseY + latestCfg.explodedLift
              : spec.position[1];
          mesh.position.set(spec.position[0], yPos, spec.position[2]);
          if (spec.rotation) {
            mesh.rotation.set(spec.rotation[0], spec.rotation[1], spec.rotation[2]);
          }
          mesh.renderOrder = renderOrder;
          mesh.castShadow = isDebug ? false : (spec.castShadow ?? false);
          mesh.receiveShadow = isDebug ? false : (spec.receiveShadow ?? false);
          mesh.userData = {
            ...(spec.userData || {}),
            explodedBehavior: spec.explodedBehavior ?? 'fixed',
            baseY,
          };

          scene.add(mesh);
          managedMeshesRef.current.push(mesh);

          if (spec.userData && typeof spec.userData.cellId === 'string') {
            raycastMeshesRef.current.set(spec.userData.cellId, mesh);
          }
          if (spec.explodedBehavior === 'vertical') {
            explodedMeshesRef.current.push(mesh);
          }
        });

        updateDimensionHelpers(latestCfg, previewScene.boundsWidth, previewScene.boundsDepth);
        const signature = `${previewScene.boundsWidth}x${previewScene.boundsDepth}:${cellsRef.current.length}`;
        if (signature !== lastCompositionRef.current) {
          lastCompositionRef.current = signature;
          manualCameraRef.current = false;
          fitComposition();
        }
      })
      .catch((err: unknown) => {
        window.clearTimeout(timer);
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (!cancelled) {
          setIsComputingMesh(false);
        }
      });

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [structuralSignature]);

  // 3b. Instant wireframe & dimension toggle without worker rebuild
  useEffect(() => {
    managedMeshesRef.current.forEach((mesh) => {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        if ('wireframe' in m && typeof m.wireframe === 'boolean') {
          m.wireframe = config.showWireframe;
        }
      });
    });
    updateDimensionHelpers(config, boundsRef.current.width, boundsRef.current.depth);
  }, [config.showWireframe, config.showDimensions]);

  // 4. Smooth Exploded Lift without rebuilding non-lifted meshes
  useEffect(() => {
    explodedMeshesRef.current.forEach((mesh) => {
      const baseY =
        typeof mesh.userData.baseY === 'number'
          ? mesh.userData.baseY
          : config.dimensions.floorHeight;
      mesh.position.y = baseY + config.explodedLift;
    });
  }, [config.explodedLift, config.mode, config.dimensions.floorHeight]);

  // 5. Dimension Markers Helper
  const updateDimensionHelpers = (
    cfg: GridConfig,
    actualWidth: number,
    actualDepth: number
  ) => {
    const dimGroup = dimensionGroupRef.current;
    if (!dimGroup) return;

    while (dimGroup.children.length > 0) {
      const obj = dimGroup.children[0];
      dimGroup.remove(obj);
      if ((obj as THREE.Line).geometry) (obj as THREE.Line).geometry.dispose();
      if ((obj as THREE.Line).material) ((obj as THREE.Line).material as THREE.Material).dispose();
    }

    if (!cfg.showDimensions) return;

    const halfW = actualWidth / 2;
    const halfD = actualDepth / 2;
    const lineY = 1.0;
    const offset = 14;

    const lineMaterial = new THREE.LineBasicMaterial({
      color: 0x06b6d4,
      linewidth: 2,
      depthTest: false,
    });

    const widthPoints = [
      new THREE.Vector3(-halfW, lineY, halfD + offset),
      new THREE.Vector3(halfW, lineY, halfD + offset),
      new THREE.Vector3(-halfW, lineY, halfD + offset - 4),
      new THREE.Vector3(-halfW, lineY, halfD + offset + 4),
      new THREE.Vector3(halfW, lineY, halfD + offset - 4),
      new THREE.Vector3(halfW, lineY, halfD + offset + 4),
    ];
    const widthGeom = new THREE.BufferGeometry().setFromPoints(widthPoints);
    const widthLine = new THREE.LineSegments(widthGeom, lineMaterial);
    widthLine.renderOrder = 999;
    dimGroup.add(widthLine);

    const depthPoints = [
      new THREE.Vector3(halfW + offset, lineY, -halfD),
      new THREE.Vector3(halfW + offset, lineY, halfD),
      new THREE.Vector3(halfW + offset - 4, lineY, -halfD),
      new THREE.Vector3(halfW + offset + 4, lineY, -halfD),
      new THREE.Vector3(halfW + offset - 4, lineY, halfD),
      new THREE.Vector3(halfW + offset + 4, lineY, halfD),
    ];
    const depthGeom = new THREE.BufferGeometry().setFromPoints(depthPoints);
    const depthLine = new THREE.LineSegments(depthGeom, lineMaterial);
    depthLine.renderOrder = 999;
    dimGroup.add(depthLine);
  };

  // 6. Raycasting Interaction
  const raycaster = useRef(new THREE.Raycaster());
  const mouse = useRef(new THREE.Vector2());
  const isPointerDownRef = useRef(false);
  const pointerDownPosRef = useRef({ x: 0, y: 0 });

  const getIntersectedMesh = useCallback(
    (e: React.PointerEvent<HTMLDivElement>): THREE.Mesh | null => {
      const container = containerRef.current;
      const camera = cameraRef.current;
      if (!container || !camera) return null;

      const rect = container.getBoundingClientRect();
      mouse.current.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.current.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.current.setFromCamera(mouse.current, camera);
      const meshes = Array.from(raycastMeshesRef.current.values());
      const intersects = raycaster.current.intersectObjects(meshes, false);

      if (intersects.length > 0) {
        return intersects[0].object as THREE.Mesh;
      }
      return null;
    },
    []
  );

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const hitMesh = getIntersectedMesh(e);

    if (hitMesh && hitMesh.userData.cellId) {
      const cellId = hitMesh.userData.cellId as string;
      if (hoveredCellIdRef.current !== cellId) {
        if (hoveredCellIdRef.current) {
          const prevMesh = raycastMeshesRef.current.get(hoveredCellIdRef.current);
          if (prevMesh && (prevMesh.material as THREE.MeshStandardMaterial).emissive) {
            (prevMesh.material as THREE.MeshStandardMaterial).emissive.setHex(0x000000);
          }
        }

        hoveredCellIdRef.current = cellId;

        if ((hitMesh.material as THREE.MeshStandardMaterial).emissive) {
          (hitMesh.material as THREE.MeshStandardMaterial).emissive.setHex(0x1e3a5f);
        }

        const cell = cellsRef.current.find((c) => c.id === cellId) || null;
        onHoverCellChangeRef.current(cell);

        setHoveredInfo({
          id: cellId,
          col: hitMesh.userData.col,
          row: hitMesh.userData.row,
          height: hitMesh.userData.height,
          tierIndex: hitMesh.userData.tierIndex ?? 0,
          patternType:
            (hitMesh.userData.patternType as string | undefined) ??
            (hitMesh.userData.arcPattern as string | undefined) ??
            (hitMesh.userData.ribbonPattern as string | undefined) ??
            (hitMesh.userData.bauhausShape as string | undefined),
        });
      }
    } else if (hoveredCellIdRef.current) {
      const prevMesh = raycastMeshesRef.current.get(hoveredCellIdRef.current);
      if (prevMesh && (prevMesh.material as THREE.MeshStandardMaterial).emissive) {
        (prevMesh.material as THREE.MeshStandardMaterial).emissive.setHex(0x000000);
      }
      hoveredCellIdRef.current = null;
      onHoverCellChangeRef.current(null);
      setHoveredInfo(null);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    isPointerDownRef.current = true;
    pointerDownPosRef.current = { x: e.clientX, y: e.clientY };
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPointerDownRef.current) return;
    isPointerDownRef.current = false;

    const dx = Math.abs(e.clientX - pointerDownPosRef.current.x);
    const dy = Math.abs(e.clientY - pointerDownPosRef.current.y);
    if (dx > 5 || dy > 5) return;

    const hitMesh = getIntersectedMesh(e);
    if (hitMesh && hitMesh.userData.cellId) {
      onCellClickRef.current(hitMesh.userData.cellId as string);
    }
  };

  const system = getTileSystem(config.panelSystem);
  const telemetry = system.generator.computeTelemetry(config, cells);
  const activeTiers = getActiveTierIndices(config);
  const activeHeightsText = activeTiers.map((t) => `${config.heightTiers[t]}mm`).join(' → ');

  const isRotationSystem = system.configurator.colorStrategyMode === 'by-angle';
  const isHexRotation = config.panelSystem === 'hexslat' || config.panelSystem === 'hexagon';
  const rotationStepDeg = isHexRotation ? 60 : 90;
  const rotationMod = isHexRotation ? 6 : 4;
  const hoveredAngleDeg = hoveredInfo
    ? ((hoveredInfo.tierIndex ?? 0) % rotationMod) * rotationStepDeg
    : 0;

  const nextHeight = hoveredInfo
    ? (() => {
        const currentIdx = activeTiers.indexOf(hoveredInfo.tierIndex);
        const nextIdx =
          currentIdx === -1 ? activeTiers[0] : activeTiers[(currentIdx + 1) % activeTiers.length];
        return config.heightTiers[nextIdx];
      })()
    : null;

  return (
    <div
      ref={containerRef}
      className="relative w-full h-full cursor-crosshair overflow-hidden touch-none"
      onPointerMove={handlePointerMove}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      onPointerLeave={() => {
        if (hoveredCellIdRef.current) {
          const prevMesh = raycastMeshesRef.current.get(hoveredCellIdRef.current);
          if (prevMesh && (prevMesh.material as THREE.MeshStandardMaterial).emissive) {
            (prevMesh.material as THREE.MeshStandardMaterial).emissive.setHex(0x000000);
          }
          hoveredCellIdRef.current = null;
          onHoverCellChangeRef.current(null);
          setHoveredInfo(null);
        }
      }}
    >
      <label className="studio-stage-select absolute top-24 right-4 z-20 rounded-md bg-white px-2 py-1 text-xs text-zinc-800 border border-zinc-200">Stage <select value={stageBackground} onChange={event => setStageBackground(event.target.value as 'graphite'|'light'|'forest')} aria-label="CAD background"><option value="graphite">Graphite</option><option value="light">Light studio</option><option value="forest">Forest</option></select></label>
      {/* Interactive Tool Switcher for grid-cell systems */}
      {telemetry.supportsInteractiveClick && (
        <div className="absolute top-20 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2 pointer-events-auto max-w-[92vw]">
          <div className="flex items-center gap-1.5 p-1 bg-slate-900/95 border border-slate-700/80 rounded-xl shadow-2xl backdrop-blur-md">
            <button
              onClick={() => onToolModeChange('height')}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                config.toolMode === 'height'
                  ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/30'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>
                {config.panelSystem === 'topo' ||
                config.panelSystem === 'ashlar' ||
                (config.panelSystem === 'voronoi' && config.voronoiContinuityMode === 'global') ||
                (config.panelSystem === 'perforated' && config.perforatedContinuityMode === 'global') ||
                (config.panelSystem === 'discfield' && config.discContinuityMode === 'global') ||
                (config.panelSystem === 'angledcyl' && config.acContinuityMode === 'global') ||
                (config.panelSystem === 'hilbert' && config.hilbertContinuityMode !== 'rotatable') ||
                (config.panelSystem === 'weave' && config.weaveContinuityMode === 'global')
                  ? 'Inspect Tile Elevation'
                  : isRotationSystem
                  ? isHexRotation
                    ? 'Click to Rotate Tile (+60°)'
                    : config.panelSystem === 'angled'
                    ? 'Click to Rotate Tile Slope'
                    : 'Click to Rotate Tile (+90°)'
                  : 'Click to Resize Block Height'}
              </span>
            </button>

            {(config.panelSystem === 'lattice' ||
              config.panelSystem === 'arcrelief' ||
              config.panelSystem === 'ribbon' ||
              config.panelSystem === 'bauhaus' ||
              config.panelSystem === 'wave' ||
              config.panelSystem === 'voronoi' ||
              config.panelSystem === 'perforated' ||
              config.panelSystem === 'discfield' ||
              config.panelSystem === 'angledcyl' ||
              config.panelSystem === 'hilbert' ||
              config.panelSystem === 'weave') && (
              <button
                onClick={() => {
                  if (config.panelSystem === 'wave' && onConfigChange) {
                    onConfigChange({ toolMode: 'pattern', waveContinuityMode: 'rotatable' });
                  } else if (config.panelSystem === 'voronoi' && onConfigChange) {
                    onConfigChange({ toolMode: 'pattern', voronoiContinuityMode: 'rotatable' });
                  } else if (config.panelSystem === 'perforated' && onConfigChange) {
                    onConfigChange({ toolMode: 'pattern', perforatedContinuityMode: 'rotatable' });
                  } else if (config.panelSystem === 'discfield' && onConfigChange) {
                    onConfigChange({ toolMode: 'pattern', discContinuityMode: 'rotatable' });
                  } else if (config.panelSystem === 'angledcyl' && onConfigChange) {
                    onConfigChange({ toolMode: 'pattern', acContinuityMode: 'rotatable' });
                  } else if (config.panelSystem === 'hilbert' && onConfigChange) {
                    onConfigChange({ toolMode: 'pattern', hilbertContinuityMode: 'rotatable' });
                  } else if (config.panelSystem === 'weave' && onConfigChange) {
                    onConfigChange({ toolMode: 'pattern', weaveContinuityMode: 'rotatable' });
                  } else {
                    onToolModeChange('pattern');
                  }
                }}
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  config.toolMode === 'pattern'
                    ? 'bg-amber-400 text-slate-950 shadow-md shadow-amber-500/30'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                <Paintbrush className="w-3.5 h-3.5" />
                <span>{config.panelSystem === 'bauhaus' ? 'Assign Shape' : 'Paint Pattern'}</span>
              </button>
            )}

            <button
              onClick={() => onToolModeChange('paint')}
              className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                config.toolMode === 'paint'
                  ? 'bg-cyan-500 text-slate-950 shadow-md shadow-cyan-500/30'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Palette className="w-3.5 h-3.5" />
              <span>Click to Paint Color</span>
            </button>
          </div>

          {config.panelSystem === 'lattice' && config.toolMode === 'pattern' && onConfigChange ? (
            <div className="flex items-center gap-1.5 p-1 bg-slate-950/90 border border-amber-500/40 rounded-lg shadow-lg text-[11px] font-mono">
              <span className="px-2 text-amber-300 font-semibold">Motif:</span>
              {(['diagonal', 'chevron', 'arc', 'straight'] as LatticePatternType[]).map((pat) => (
                <button
                  key={pat}
                  onClick={() => onConfigChange({ latticeActivePattern: pat })}
                  className={`px-2.5 py-1 rounded capitalize transition-colors cursor-pointer ${
                    (config.latticeActivePattern ?? 'arc') === pat
                      ? 'bg-amber-400 text-slate-950 font-bold'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  {pat === 'arc' ? 'Quarter-Arc' : pat}
                </button>
              ))}
            </div>
          ) : config.panelSystem === 'arcrelief' && config.toolMode === 'pattern' && onConfigChange ? (
            <div className="flex items-center gap-1.5 p-1 bg-slate-950/90 border border-amber-500/40 rounded-lg shadow-lg text-[11px] font-mono">
              <span className="px-2 text-amber-300 font-semibold">Motif:</span>
              {(['quarter', 'twin', 'arch', 'straight'] as ArcReliefPatternType[]).map((pat) => (
                <button
                  key={pat}
                  onClick={() => onConfigChange({ arcActivePattern: pat })}
                  className={`px-2.5 py-1 rounded capitalize transition-colors cursor-pointer ${
                    (config.arcActivePattern ?? 'quarter') === pat
                      ? 'bg-amber-400 text-slate-950 font-bold'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  {pat === 'quarter'
                    ? 'Quarter-Arc'
                    : pat === 'twin'
                    ? 'Twin-Arc'
                    : pat === 'arch'
                    ? 'Edge Arch'
                    : 'Parallel Rib'}
                </button>
              ))}
            </div>
          ) : config.panelSystem === 'ribbon' && config.toolMode === 'pattern' && onConfigChange ? (
            <div className="flex items-center gap-1.5 p-1 bg-slate-950/90 border border-emerald-500/40 rounded-lg shadow-lg text-[11px] font-mono">
              <span className="px-2 text-emerald-300 font-semibold">Motif:</span>
              {(['ribbon', 'fan', 'split', 'straight'] as RibbonPatternType[]).map((pat) => (
                <button
                  key={pat}
                  onClick={() => onConfigChange({ ribbonActivePattern: pat })}
                  className={`px-2.5 py-1 rounded capitalize transition-colors cursor-pointer ${
                    (config.ribbonActivePattern ?? 'ribbon') === pat
                      ? 'bg-emerald-400 text-slate-950 font-bold'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  {pat === 'ribbon'
                    ? 'Curved Ribbon'
                    : pat === 'fan'
                    ? 'Corner Fan'
                    : pat === 'split'
                    ? 'Split Flute'
                    : 'Straight'}
                </button>
              ))}
            </div>
          ) : config.panelSystem === 'bauhaus' && config.toolMode === 'pattern' && onConfigChange ? (
            <div className="flex flex-wrap items-center justify-center gap-1 p-1 bg-slate-950/90 border border-amber-500/40 rounded-lg shadow-lg text-[11px] font-mono">
              <span className="px-2 text-amber-300 font-semibold">Block:</span>
              {(['circle', 'semicircle', 'quarter', 'triangle', 'rectangle', 'bars'] as BauhausShapeType[]).map(
                (shp) => (
                  <button
                    key={shp}
                    onClick={() => onConfigChange({ bauhausActiveShape: shp })}
                    className={`px-2 py-1 rounded capitalize transition-colors cursor-pointer ${
                      (config.bauhausActiveShape ?? 'quarter') === shp
                        ? 'bg-amber-400 text-slate-950 font-bold'
                        : 'text-slate-300 hover:text-white hover:bg-slate-800'
                    }`}
                  >
                    {shp === 'quarter'
                      ? 'Quarter-Circle'
                      : shp === 'bars'
                      ? 'Parallel Bars'
                      : shp}
                  </button>
                )
              )}
            </div>
          ) : config.panelSystem === 'wave' && config.toolMode === 'pattern' && onConfigChange ? (
            <div className="flex flex-wrap items-center justify-center gap-1 p-1 bg-slate-950/90 border border-amber-500/40 rounded-lg shadow-lg text-[11px] font-mono">
              <span className="px-2 text-amber-300 font-semibold">Motif:</span>
              {(['diagonal', 'ripple', 'cross', 'flow'] as WaveSiblingPattern[]).map((pat) => (
                <button
                  key={pat}
                  onClick={() =>
                    onConfigChange({ waveActivePattern: pat, waveContinuityMode: 'rotatable' })
                  }
                  className={`px-2.5 py-1 rounded capitalize transition-colors cursor-pointer ${
                    (config.waveActivePattern ?? 'diagonal') === pat
                      ? 'bg-amber-400 text-slate-950 font-bold'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  {pat === 'ripple'
                    ? 'Corner Ripple'
                    : pat === 'cross'
                    ? 'Cross-Wave'
                    : pat === 'flow'
                    ? 'S-Curve Flow'
                    : 'Diagonal'}
                </button>
              ))}
            </div>
          ) : config.panelSystem === 'voronoi' && config.toolMode === 'pattern' && onConfigChange ? (
            <div className="flex flex-wrap items-center justify-center gap-1 p-1 bg-slate-950/90 border border-amber-500/40 rounded-lg shadow-lg text-[11px] font-mono">
              <span className="px-2 text-amber-300 font-semibold">Motif:</span>
              {(['shard', 'canyon', 'basalt', 'organic'] as VoronoiSiblingPattern[]).map((pat) => (
                <button
                  key={pat}
                  onClick={() =>
                    onConfigChange({ voronoiActivePattern: pat, voronoiContinuityMode: 'rotatable' })
                  }
                  className={`px-2.5 py-1 rounded capitalize transition-colors cursor-pointer ${
                    (config.voronoiActivePattern ?? 'shard') === pat
                      ? 'bg-amber-400 text-slate-950 font-bold'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  {pat === 'shard'
                    ? 'Crystalline Shard'
                    : pat === 'canyon'
                    ? 'Ridged Canyon'
                    : pat === 'basalt'
                    ? 'Basalt Cluster'
                    : 'Organic Pebble'}
                </button>
              ))}
            </div>
          ) : config.panelSystem === 'perforated' && config.toolMode === 'pattern' && onConfigChange ? (
            <div className="flex flex-wrap items-center justify-center gap-1 p-1 bg-slate-950/90 border border-cyan-500/40 rounded-lg shadow-lg text-[11px] font-mono">
              <span className="px-2 text-cyan-300 font-semibold">Motif:</span>
              {(['diagonal', 'corner', 'radial', 'split'] as PerforatedSiblingPattern[]).map((pat) => (
                <button
                  key={pat}
                  onClick={() =>
                    onConfigChange({ perforatedActivePattern: pat, perforatedContinuityMode: 'rotatable' })
                  }
                  className={`px-2.5 py-1 rounded capitalize transition-colors cursor-pointer ${
                    (config.perforatedActivePattern ?? 'diagonal') === pat
                      ? 'bg-cyan-400 text-slate-950 font-bold'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  {pat === 'diagonal'
                    ? 'Diagonal Sweep'
                    : pat === 'corner'
                    ? 'Corner Flare'
                    : pat === 'radial'
                    ? 'Center Halo'
                    : 'Twin Band Wave'}
                </button>
              ))}
            </div>
          ) : config.panelSystem === 'discfield' && config.toolMode === 'pattern' && onConfigChange ? (
            <div className="flex flex-wrap items-center justify-center gap-1 p-1 bg-slate-950/90 border border-amber-500/40 rounded-lg shadow-lg text-[11px] font-mono">
              <span className="px-2 text-amber-300 font-semibold">Motif:</span>
              {(['composed', 'accent', 'clustered', 'cadence'] as DiscFieldSiblingPattern[]).map((pat) => (
                <button
                  key={pat}
                  onClick={() =>
                    onConfigChange({ discActivePattern: pat, discContinuityMode: 'rotatable' })
                  }
                  className={`px-2.5 py-1 rounded capitalize transition-colors cursor-pointer ${
                    (config.discActivePattern ?? 'composed') === pat
                      ? 'bg-amber-400 text-slate-950 font-bold'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  {pat === 'composed'
                    ? 'Composed Drift'
                    : pat === 'accent'
                    ? 'Diagonal Accent'
                    : pat === 'clustered'
                    ? 'Clustered Pocket'
                    : 'Ordered Cadence'}
                </button>
              ))}
            </div>
          ) : config.panelSystem === 'angledcyl' && config.toolMode === 'pattern' && onConfigChange ? (
            <div className="flex flex-wrap items-center justify-center gap-1 p-1 bg-slate-950/90 border border-cyan-500/40 rounded-lg shadow-lg text-[11px] font-mono">
              <span className="px-2 text-cyan-300 font-semibold">Motif:</span>
              {(['uniform', 'chevron', 'spiral', 'radial'] as AngledCylSiblingPattern[]).map((pat) => (
                <button
                  key={pat}
                  onClick={() =>
                    onConfigChange({ acActivePattern: pat, acContinuityMode: 'rotatable' })
                  }
                  className={`px-2.5 py-1 rounded capitalize transition-colors cursor-pointer ${
                    (config.acActivePattern ?? 'uniform') === pat
                      ? 'bg-cyan-400 text-slate-950 font-bold'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  {pat === 'uniform'
                    ? 'Uniform Slope'
                    : pat === 'chevron'
                    ? 'Chevron Sweep'
                    : pat === 'spiral'
                    ? 'Pinwheel Spiral'
                    : 'Radial Outward'}
                </button>
              ))}
            </div>
          ) : config.panelSystem === 'hilbert' && config.toolMode === 'pattern' && onConfigChange ? (
            <div className="flex flex-wrap items-center justify-center gap-1 p-1 bg-slate-950/90 border border-cyan-500/40 rounded-lg shadow-lg text-[11px] font-mono">
              <span className="px-2 text-cyan-300 font-semibold">Motif:</span>
              {(['hilbert', 'corner-loop', 'double-u', 'straight-u'] as HilbertSiblingPattern[]).map((pat) => (
                <button
                  key={pat}
                  onClick={() =>
                    onConfigChange({ hilbertActivePattern: pat, hilbertContinuityMode: 'rotatable' })
                  }
                  className={`px-2.5 py-1 rounded capitalize transition-colors cursor-pointer ${
                    (config.hilbertActivePattern ?? 'hilbert') === pat
                      ? 'bg-cyan-400 text-slate-950 font-bold'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  {pat === 'hilbert'
                    ? 'Full Hilbert'
                    : pat === 'corner-loop'
                    ? 'Corner Loop'
                    : pat === 'double-u'
                    ? 'Double-U'
                    : 'Straight-U'}
                </button>
              ))}
            </div>
          ) : config.panelSystem === 'weave' && config.toolMode === 'pattern' && onConfigChange ? (
            <div className="flex flex-wrap items-center justify-center gap-1 p-1 bg-slate-950/90 border border-amber-500/40 rounded-lg shadow-lg text-[11px] font-mono">
              <span className="px-2 text-amber-300 font-semibold">Motif:</span>
              {(['basket', 'corner', 'crossing', 'diagonal'] as WeaveSiblingPattern[]).map((pat) => (
                <button
                  key={pat}
                  onClick={() =>
                    onConfigChange({ weaveActivePattern: pat, weaveContinuityMode: 'rotatable' })
                  }
                  className={`px-2.5 py-1 rounded capitalize transition-colors cursor-pointer ${
                    (config.weaveActivePattern ?? 'basket') === pat
                      ? 'bg-amber-400 text-slate-950 font-bold'
                      : 'text-slate-300 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  {pat === 'basket'
                    ? 'Basketweave'
                    : pat === 'corner'
                    ? 'Corner Weave'
                    : pat === 'crossing'
                    ? 'Over-Under'
                    : 'Diagonal'}
                </button>
              ))}
            </div>
          ) : (
            <div className="px-4 py-1.5 bg-slate-950/85 border border-slate-800/80 rounded-full text-xs text-slate-200 shadow-lg flex items-center gap-2 backdrop-blur-sm text-center">
              <span className="w-2 h-2 rounded-full bg-cyan-400 shrink-0" />
              {config.toolMode === 'paint' ? (
                <span>Click any 3D tile to apply the active filament color</span>
              ) : config.panelSystem === 'topo' ||
                config.panelSystem === 'ashlar' ||
                (config.panelSystem === 'voronoi' && config.voronoiContinuityMode === 'global') ||
                (config.panelSystem === 'perforated' && config.perforatedContinuityMode === 'global') ||
                (config.panelSystem === 'discfield' && config.discContinuityMode === 'global') ||
                (config.panelSystem === 'angledcyl' && config.acContinuityMode === 'global') ||
                (config.panelSystem === 'hilbert' && config.hilbertContinuityMode !== 'rotatable') ||
                (config.panelSystem === 'weave' && config.weaveContinuityMode === 'global') ? (
                <span>Hover tiles to inspect relief elevation, or switch to Paint Color</span>
              ) : isRotationSystem ? (
                <span>
                  {isHexRotation
                    ? 'Click any 3D tile to cycle its orientation (0° → 60° → 120° → 180° → 240° → 300°)'
                    : 'Click any 3D tile to cycle its orientation (0° → 90° → 180° → 270°)'}
                </span>
              ) : (
                <span>
                  Click any 3D block to cycle its height:{' '}
                  <strong className="text-cyan-300">{activeHeightsText}</strong>
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* CAD Cursor Telemetry Tooltip */}
      {hoveredInfo && (
        <div className="absolute top-36 right-6 pointer-events-none bg-slate-900/95 border border-slate-700/80 px-4 py-3 rounded-xl shadow-2xl text-xs font-mono tabular-nums text-slate-200">
          <div className="text-cyan-400 font-bold mb-1 flex items-center justify-between gap-4">
            <span>
              {isHexRotation
                ? `Hex Tile #${hoveredInfo.col}`
                : `${isRotationSystem ? 'Tile' : 'Block'} [${hoveredInfo.col + 1}, ${hoveredInfo.row + 1}]`}
            </span>
            <span className="text-[10px] uppercase tracking-wider text-slate-400 px-1.5 py-0.5 rounded bg-slate-800">
              {isRotationSystem ? `${hoveredAngleDeg}°` : `Tier ${hoveredInfo.tierIndex + 1}`}
            </span>
          </div>
          {hoveredInfo.patternType && (
            <div className="flex items-center justify-between gap-4 text-amber-300 my-0.5">
              <span className="text-slate-400">Pattern:</span>
              <span className="font-bold capitalize">
                {hoveredInfo.patternType === 'quarter' && config.panelSystem === 'bauhaus'
                  ? 'Quarter-Circle'
                  : hoveredInfo.patternType === 'arc' || hoveredInfo.patternType === 'quarter'
                  ? 'Quarter-Arc'
                  : hoveredInfo.patternType === 'twin'
                  ? 'Twin-Arc'
                  : hoveredInfo.patternType === 'arch'
                  ? 'Edge Arch'
                  : hoveredInfo.patternType === 'ribbon'
                  ? 'Curved Ribbon'
                  : hoveredInfo.patternType === 'fan'
                  ? 'Corner Fan'
                  : hoveredInfo.patternType === 'split'
                  ? 'Split Flute'
                  : hoveredInfo.patternType === 'bars'
                  ? 'Parallel Bars'
                  : hoveredInfo.patternType === 'flow'
                  ? 'S-Curve Flow'
                  : hoveredInfo.patternType === 'multi'
                  ? 'Multi-Wave'
                  : hoveredInfo.patternType === 'corner-loop'
                  ? 'Corner Loop'
                  : hoveredInfo.patternType === 'double-u'
                  ? 'Double-U'
                  : hoveredInfo.patternType === 'straight-u'
                  ? 'Straight-U'
                  : hoveredInfo.patternType === 'hilbert'
                  ? 'Full Hilbert'
                  : hoveredInfo.patternType === 'basket'
                  ? 'Basketweave'
                  : hoveredInfo.patternType === 'crossing'
                  ? 'Over-Under'
                  : hoveredInfo.patternType === 'ripple'
                  ? config.waveContinuityMode === 'rotatable'
                    ? 'Corner Ripple'
                    : 'Radial Ripple'
                  : hoveredInfo.patternType}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between gap-4 text-slate-300 my-1">
            <span>{isRotationSystem || config.panelSystem === 'topo' ? 'Max Height:' : 'Current Height:'}</span>
            <span className="text-white font-bold text-sm">{hoveredInfo.height} mm</span>
          </div>
          {config.toolMode === 'paint' ? (
            <div className="text-[11px] text-slate-400 pt-1.5 border-t border-slate-800 font-sans">
              Click to apply selected color
            </div>
          ) : config.panelSystem === 'topo' ||
            config.panelSystem === 'ashlar' ||
            (config.panelSystem === 'voronoi' && config.voronoiContinuityMode === 'global') ||
            (config.panelSystem === 'perforated' && config.perforatedContinuityMode === 'global') ||
            (config.panelSystem === 'discfield' && config.discContinuityMode === 'global') ||
            (config.panelSystem === 'angledcyl' && config.acContinuityMode === 'global') ||
            (config.panelSystem === 'hilbert' && config.hilbertContinuityMode !== 'rotatable') ||
            (config.panelSystem === 'weave' && config.weaveContinuityMode === 'global') ? (
            <div className="text-[11px] text-emerald-300 pt-1.5 border-t border-slate-800 font-sans">
              {config.panelSystem === 'voronoi'
                ? 'Continuous global Voronoi terrain tile'
                : config.panelSystem === 'perforated'
                ? 'Continuous global perforated gradient tile'
                : config.panelSystem === 'discfield'
                ? 'Continuous global disc field tile'
                : config.panelSystem === 'angledcyl'
                ? 'Continuous global angled cylinder tile'
                : config.panelSystem === 'ashlar'
                ? 'Split-face running bond masonry tile'
                : config.panelSystem === 'hilbert'
                ? 'Continuous global Hilbert curve tile'
                : config.panelSystem === 'weave'
                ? 'Continuous global over-under weave tile'
                : 'Continuous global contour tile'}
            </div>
          ) : config.toolMode === 'pattern' &&
            (config.panelSystem === 'lattice' ||
              config.panelSystem === 'arcrelief' ||
              config.panelSystem === 'ribbon' ||
              config.panelSystem === 'bauhaus' ||
              config.panelSystem === 'wave' ||
              config.panelSystem === 'voronoi' ||
              config.panelSystem === 'perforated' ||
              config.panelSystem === 'discfield' ||
              config.panelSystem === 'angledcyl' ||
              config.panelSystem === 'hilbert' ||
              config.panelSystem === 'weave') ? (
            <div className="text-[11px] text-amber-300 pt-1.5 border-t border-slate-800 font-sans">
              Click to assign{' '}
              <strong className="capitalize">
                {config.panelSystem === 'arcrelief'
                  ? config.arcActivePattern ?? 'quarter'
                  : config.panelSystem === 'ribbon'
                  ? config.ribbonActivePattern ?? 'ribbon'
                  : config.panelSystem === 'bauhaus'
                  ? config.bauhausActiveShape ?? 'quarter'
                  : config.panelSystem === 'wave'
                  ? config.waveActivePattern ?? 'diagonal'
                  : config.panelSystem === 'voronoi'
                  ? config.voronoiActivePattern ?? 'shard'
                  : config.panelSystem === 'perforated'
                  ? config.perforatedActivePattern ?? 'diagonal'
                  : config.panelSystem === 'discfield'
                  ? config.discActivePattern ?? 'composed'
                  : config.panelSystem === 'angledcyl'
                  ? config.acActivePattern ?? 'uniform'
                  : config.panelSystem === 'hilbert'
                  ? config.hilbertActivePattern ?? 'hilbert'
                  : config.panelSystem === 'weave'
                  ? config.weaveActivePattern ?? 'basket'
                  : config.latticeActivePattern ?? 'arc'}
              </strong>{' '}
              {config.panelSystem === 'bauhaus' ? 'block' : 'motif'}
            </div>
          ) : isRotationSystem ? (
            <div className="text-[11px] text-cyan-300 pt-1.5 border-t border-slate-800 flex items-center gap-1.5 font-sans">
              <span>
                Click to rotate +{rotationStepDeg}° (next: {(hoveredAngleDeg + rotationStepDeg) % 360}°)
              </span>
            </div>
          ) : (
            <div className="text-[11px] text-cyan-300 pt-1.5 border-t border-slate-800 flex items-center gap-1.5 font-sans">
              <span>
                Click to change to <strong className="text-white">{nextHeight} mm</strong>
              </span>
            </div>
          )}
        </div>
      )}
      {/* Connector Fit Debug Quick Toggle & M/F Legend */}
      {onConfigChange && (
        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2 pointer-events-auto">
          {config.showConnectorDebug && (
            <div className="flex items-center gap-4 px-3.5 py-2 bg-slate-900 border border-slate-700 rounded-xl shadow-xl text-xs text-slate-200">
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-sm bg-[#ff00ff] border border-white/30 shrink-0" />
                <span>Male Connector / Key</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-3 h-3 rounded-sm bg-[#facc15] border border-white/30 shrink-0" />
                <span>Female Socket / Pocket</span>
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={() => onConfigChange({ showConnectorDebug: !config.showConnectorDebug })}
            className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold border shadow-lg cursor-pointer transition-colors ${
              config.showConnectorDebug
                ? 'bg-fuchsia-600 text-white border-fuchsia-400'
                : 'bg-slate-900 text-slate-200 border-slate-700 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>{config.showConnectorDebug ? 'Fit Debug: ON (X-Ray)' : 'Fit Debug (M/F)'}</span>
          </button>
        </div>
      )}

      {isComputingMesh && (
        <div className="fixed bottom-14 left-6 z-20 flex items-center gap-2 px-3 py-1.5 bg-slate-900/95 border border-cyan-500/40 rounded-lg text-[11px] font-mono text-cyan-300 shadow-lg backdrop-blur-sm pointer-events-none">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-400" />
          <span>Generating CAD Geometry...</span>
        </div>
      )}
    </div>
  );
};
