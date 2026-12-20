import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  ArrowDownCircle,
  Eye,
  EyeOff,
  Magnet,
  Move,
  Orbit,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import {
  G_CONST,
  G_EARTH,
  ProbeMode,
  RelativisticTelemetry,
  SOLAR_MASS_KG,
  computeRelativisticTelemetry,
} from '../physics/relativity.ts';
import {
  createAccretionDiskMaterial,
  createLensedHaloMaterial,
  createPhotonShellMaterial,
} from '../three/blackHoleShaders.ts';
import { createTelemetryProbe } from '../three/probeBuilder.ts';
import { createSpacetimeWell } from '../three/spacetimeWell.ts';

export interface Vec3Pos {
  x: number;
  y: number;
  z: number;
}

interface BlackHole3DViewportProps {
  massSolar: number;
  spin: number;
  probePosRs: Vec3Pos;
  mode: ProbeMode;
  gravityPull: boolean;
  telemetry: RelativisticTelemetry;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onToggleGravityPull: () => void;
  onResetClocks: () => void;
  onRescueProbe: () => void;
  onChangeProbePosRs: (nextPos: Vec3Pos) => void;
}

type CameraPresetId = 'perspective' | 'equatorial' | 'polar' | 'follow';
type InteractionTool = 'orbit' | 'drag_probe';

const SCENE_UNITS_PER_RS = 2.0;
const TRAIL_POINT_COUNT = 120;
const PULL_STREAM_COUNT = 36;

const _eqPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _camDragPlane = new THREE.Plane();
const _camDir = new THREE.Vector3();
const _intersectPt = new THREE.Vector3();
const _mouseNDC = new THREE.Vector2();
const _targetCamPos = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _moveVec = new THREE.Vector3();
const _probeWorld = new THREE.Vector3();
const _prevProbeWorld = new THREE.Vector3();
const _velDir = new THREE.Vector3();
const _dragOffset = new THREE.Vector3();
const _toCenterDir = new THREE.Vector3();
const _pullQuat = new THREE.Quaternion();
const _yAxis = new THREE.Vector3(0, 1, 0);

function createCircleLoopGeometry(radius: number, segments = 96): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
  }
  return new THREE.BufferGeometry().setFromPoints(pts);
}

export const BlackHole3DViewport: React.FC<BlackHole3DViewportProps> = ({
  massSolar,
  spin,
  probePosRs,
  mode,
  gravityPull,
  telemetry,
  isPlaying,
  onTogglePlay,
  onToggleGravityPull,
  onResetClocks,
  onRescueProbe,
  onChangeProbePosRs,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);

  const [interactionTool, setInteractionTool] = useState<InteractionTool>('orbit');
  const [cameraPreset, setCameraPreset] = useState<CameraPresetId | null>('perspective');
  const [showOverlays, setShowOverlays] = useState<boolean>(true);
  const [showDisk, setShowDisk] = useState<boolean>(true);
  const [showSpacetimeWell, setShowSpacetimeWell] = useState<boolean>(true);
  const [showPullVector, setShowPullVector] = useState<boolean>(true);
  const [contextLost, setContextLost] = useState<boolean>(false);
  const [isHoveringProbe, setIsHoveringProbe] = useState<boolean>(false);
  const [isGrabbingProbe, setIsGrabbingProbe] = useState<boolean>(false);
  const [isThrusting, setIsThrusting] = useState<boolean>(false);
  const [infallSpeedC, setInfallSpeedC] = useState<number>(0);
  const [hoverInfo, setHoverInfo] = useState<{
    radiusRs: number;
    dilation: number;
  } | null>(null);

  const propsRef = useRef({
    massSolar,
    spin,
    probePosRs,
    mode,
    gravityPull,
    telemetry,
    isPlaying,
    showOverlays,
    showDisk,
    showSpacetimeWell,
    showPullVector,
    interactionTool,
    cameraPreset,
  });
  propsRef.current = {
    massSolar,
    spin,
    probePosRs,
    mode,
    gravityPull,
    telemetry,
    isPlaying,
    showOverlays,
    showDisk,
    showSpacetimeWell,
    showPullVector,
    interactionTool,
    cameraPreset,
  };

  const callbacksRef = useRef({
    onChangeProbePosRs,
    setCameraPreset,
    setIsHoveringProbe,
    setIsGrabbingProbe,
    setIsThrusting,
    setInfallSpeedC,
  });
  callbacksRef.current = {
    onChangeProbePosRs,
    setCameraPreset,
    setIsHoveringProbe,
    setIsGrabbingProbe,
    setIsThrusting,
    setInfallSpeedC,
  };

  const orbitAngleOffsetRef = useRef<number>(0);
  const velocityRsRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 0, 0));

  const cameraTransitionRef = useRef<{
    active: boolean;
    preset: CameraPresetId;
  }>({ active: false, preset: 'perspective' });

  const handleSelectCameraPreset = (preset: CameraPresetId) => {
    setCameraPreset(preset);
    cameraTransitionRef.current = { active: true, preset };
  };

  useEffect(() => {
    if (mode !== 'circular_orbit') {
      orbitAngleOffsetRef.current = 0;
    }
    if (mode !== 'free_3d') {
      velocityRsRef.current.set(0, 0, 0);
      setInfallSpeedC(0);
    }
  }, [mode]);

  const handleRescueClick = () => {
    velocityRsRef.current.set(0, 0, 0);
    orbitAngleOffsetRef.current = 0;
    setInfallSpeedC(0);
    onRescueProbe();
  };

  const localGravityG = (() => {
    const rMeters = Math.max(telemetry.rPlusMeters * 0.5, telemetry.radiusMeters);
    const newtonianG = (G_CONST * massSolar * SOLAR_MASS_KG) / (rMeters * rMeters);
    const relFactor = telemetry.timeDilationFactor > 0.01 ? 1 / telemetry.timeDilationFactor : 100;
    return (newtonianG * relFactor) / G_EARTH;
  })();

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const probeCanvas = document.createElement('canvas');
      const gl = probeCanvas.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.setClearColor(0x05070c, 1);

    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x05070c);
    scene.fog = new THREE.FogExp2(0x05070c, 0.0085);

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 260);
    camera.position.set(8.5, 4.6, 10.5);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmremGenerator.dispose();

    const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x0f172a, 0.75);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffedd5, 1.55);
    keyLight.position.set(8, 12, 6);
    scene.add(keyLight);

    const accretionCoreLight = new THREE.PointLight(0xf59e0b, 3.2, 28, 1.4);
    accretionCoreLight.position.set(0, 0.35, 0);
    scene.add(accretionCoreLight);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 2.2;
    controls.maxDistance = 38;
    controls.enablePan = true;
    controls.target.set(0, 0, 0);

    controls.addEventListener('start', () => {
      cameraTransitionRef.current.active = false;
      callbacksRef.current.setCameraPreset(null);
    });

    // Instanced 3D Starfield
    const starCount = 550;
    const starGeo = new THREE.OctahedronGeometry(0.11, 0);
    const starMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const starField = new THREE.InstancedMesh(starGeo, starMat, starCount);
    const dummy = new THREE.Object3D();
    const starColor = new THREE.Color();
    let seed = 13379;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    for (let i = 0; i < starCount; i++) {
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(2 * rand() - 1);
      const dist = 55 + rand() * 55;
      dummy.position.set(
        dist * Math.sin(phi) * Math.cos(theta),
        dist * Math.cos(phi),
        dist * Math.sin(phi) * Math.sin(theta)
      );
      const s = 0.45 + rand() * 1.15;
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      starField.setMatrixAt(i, dummy.matrix);

      const tintPick = rand();
      if (tintPick > 0.78) starColor.setHex(0xbae6fd);
      else if (tintPick > 0.52) starColor.setHex(0xfef3c7);
      else starColor.setHex(0xf8fafc);
      starField.setColorAt(i, starColor);
    }
    starField.instanceMatrix.needsUpdate = true;
    if (starField.instanceColor) starField.instanceColor.needsUpdate = true;
    starField.computeBoundingSphere();
    scene.add(starField);

    // Event Horizon Sphere & Fresnel Photon Shell
    const horizonGeo = new THREE.SphereGeometry(1, 48, 48);
    const horizonMat = new THREE.MeshBasicMaterial({ color: 0x000000 });
    const horizonMesh = new THREE.Mesh(horizonGeo, horizonMat);
    scene.add(horizonMesh);

    const photonShellGeo = new THREE.SphereGeometry(1.045, 48, 48);
    const photonShellMat = createPhotonShellMaterial();
    const photonShellMesh = new THREE.Mesh(photonShellGeo, photonShellMat);
    scene.add(photonShellMesh);

    const ergoGeo = new THREE.SphereGeometry(1, 24, 16);
    const ergoWireGeo = new THREE.WireframeGeometry(ergoGeo);
    const ergoMat = new THREE.LineBasicMaterial({
      color: 0x06b6d4,
      transparent: true,
      opacity: 0.2,
    });
    const ergoMesh = new THREE.LineSegments(ergoWireGeo, ergoMat);
    scene.add(ergoMesh);

    // Gravitationally Lensed Secondary Halo Quad
    const haloPlaneGeo = new THREE.PlaneGeometry(1, 1);
    const haloMat = createLensedHaloMaterial();
    const haloMesh = new THREE.Mesh(haloPlaneGeo, haloMat);
    haloMesh.renderOrder = 2;
    scene.add(haloMesh);

    // 3D Equatorial Relativistic Accretion Disk
    const diskGeo = new THREE.PlaneGeometry(24, 24, 1, 1);
    diskGeo.rotateX(-Math.PI / 2);
    const diskMat = createAccretionDiskMaterial();
    const diskMesh = new THREE.Mesh(diskGeo, diskMat);
    diskMesh.renderOrder = 3;
    scene.add(diskMesh);

    // 3D Boundary Rings
    const overlaysGroup = new THREE.Group();
    scene.add(overlaysGroup);

    const baseLoopGeo = createCircleLoopGeometry(1, 128);
    const makeRing = (color: number, opacity: number) => {
      const mat = new THREE.LineBasicMaterial({
        color,
        transparent: true,
        opacity,
      });
      const loop = new THREE.LineLoop(baseLoopGeo, mat);
      overlaysGroup.add(loop);
      return { loop, mat };
    };

    const rPlusRing = makeRing(0xf43f5e, 0.78);
    const rPhotonRing = makeRing(0xf59e0b, 0.68);
    const rIscoRing = makeRing(0x38bdf8, 0.52);

    const probeOrbitMat = new THREE.LineBasicMaterial({
      color: 0x06b6d4,
      transparent: true,
      opacity: 0.45,
    });
    const probeOrbitLoop = new THREE.LineLoop(baseLoopGeo, probeOrbitMat);
    scene.add(probeOrbitLoop);

    const elevGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 0, 0),
    ]);
    const elevMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.55,
    });
    const elevLine = new THREE.Line(elevGeo, elevMat);
    scene.add(elevLine);

    const footprintGeo = new THREE.RingGeometry(0.16, 0.22, 24);
    footprintGeo.rotateX(-Math.PI / 2);
    const footprintMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const footprintMesh = new THREE.Mesh(footprintGeo, footprintMat);
    scene.add(footprintMesh);

    // Spacetime Curvature Well
    const spacetimeWell = createSpacetimeWell(15.0);
    scene.add(spacetimeWell.group);

    // Telemetry Probe
    const probeRig = createTelemetryProbe();
    scene.add(probeRig.group);

    // Gravitational Pull Vector Arrow & Inward Gravity Stream
    const pullGroup = new THREE.Group();
    scene.add(pullGroup);

    const pullShaftGeo = new THREE.CylinderGeometry(0.032, 0.032, 1, 10);
    pullShaftGeo.translate(0, 0.5, 0);
    const pullMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    });
    const pullShaft = new THREE.Mesh(pullShaftGeo, pullMat);
    pullGroup.add(pullShaft);

    const pullConeGeo = new THREE.ConeGeometry(0.11, 0.28, 12);
    const pullCone = new THREE.Mesh(pullConeGeo, pullMat);
    pullGroup.add(pullCone);

    const streamPositions = new Float32Array(PULL_STREAM_COUNT * 3);
    const streamGeo = new THREE.BufferGeometry();
    streamGeo.setAttribute('position', new THREE.BufferAttribute(streamPositions, 3));
    const streamMat = new THREE.PointsMaterial({
      color: 0xf59e0b,
      size: 0.13,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const pullStreamPoints = new THREE.Points(streamGeo, streamMat);
    scene.add(pullStreamPoints);

    // Probe Trajectory Trail
    const trailPositions = new Float32Array(TRAIL_POINT_COUNT * 3);
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
    const trailMat = new THREE.LineBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.72,
    });
    const trailLine = new THREE.Line(trailGeo, trailMat);
    trailLine.frustumCulled = false;
    scene.add(trailLine);
    let trailCount = 0;
    const lastTrailPos = new THREE.Vector3(999, 999, 999);

    const resetTrail = (x: number, y: number, z: number) => {
      for (let i = 0; i < TRAIL_POINT_COUNT; i++) {
        trailPositions[i * 3] = x;
        trailPositions[i * 3 + 1] = y;
        trailPositions[i * 3 + 2] = z;
      }
      trailCount = 1;
      lastTrailPos.set(x, y, z);
      (trailGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    };

    const pushTrailPoint = (x: number, y: number, z: number) => {
      if (lastTrailPos.distanceToSquared(_probeWorld.set(x, y, z)) < 0.008) return;
      if (trailCount < TRAIL_POINT_COUNT) {
        for (let i = trailCount; i < TRAIL_POINT_COUNT; i++) {
          trailPositions[i * 3] = x;
          trailPositions[i * 3 + 1] = y;
          trailPositions[i * 3 + 2] = z;
        }
        trailCount++;
      } else {
        trailPositions.copyWithin(0, 3);
        const idx = (TRAIL_POINT_COUNT - 1) * 3;
        trailPositions[idx] = x;
        trailPositions[idx + 1] = y;
        trailPositions[idx + 2] = z;
      }
      lastTrailPos.set(x, y, z);
      (trailGeo.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const raycaster = new THREE.Raycaster();
    let dragMode: 'none' | 'camera_plane' | 'equatorial_plane' = 'none';
    let dragStartY = 0;
    let probeHovered = false;
    let lastHoverCheck = 0;
    const throwVel = new THREE.Vector3();
    const prevDragPos = new THREE.Vector3();
    let prevDragTs = performance.now();

    const updateMouseNDC = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _mouseNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _mouseNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(_mouseNDC, camera);
    };

    const clampPosRs = (x: number, y: number, z: number): Vec3Pos => {
      const r = Math.hypot(x, y, z);
      const maxR = 12.0;
      const minR = 0.06;
      if (r > maxR) {
        const s = maxR / r;
        return { x: x * s, y: y * s, z: z * s };
      }
      if (r < minR) {
        const s = minR / Math.max(1e-5, r);
        return { x: x * s, y: y * s, z: z * s };
      }
      return { x, y, z };
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      updateMouseNDC(e.clientX, e.clientY);

      const probeHits = raycaster.intersectObject(probeRig.hitProxy, false);
      if (probeHits.length > 0) {
        if (propsRef.current.mode === 'circular_orbit' && orbitAngleOffsetRef.current !== 0) {
          const curWorld = probeRig.group.position;
          callbacksRef.current.onChangeProbePosRs({
            x: curWorld.x / SCENE_UNITS_PER_RS,
            y: curWorld.y / SCENE_UNITS_PER_RS,
            z: curWorld.z / SCENE_UNITS_PER_RS,
          });
          orbitAngleOffsetRef.current = 0;
        }

        camera.getWorldDirection(_camDir);
        _camDragPlane.setFromNormalAndCoplanarPoint(_camDir.negate(), probeRig.group.position);

        if (raycaster.ray.intersectPlane(_camDragPlane, _intersectPt)) {
          _dragOffset.copy(probeRig.group.position).sub(_intersectPt);
        } else {
          _dragOffset.set(0, 0, 0);
        }

        velocityRsRef.current.set(0, 0, 0);
        throwVel.set(0, 0, 0);
        prevDragPos.copy(probeRig.group.position).divideScalar(SCENE_UNITS_PER_RS);
        prevDragTs = performance.now();
        resetTrail(
          probeRig.group.position.x,
          probeRig.group.position.y,
          probeRig.group.position.z
        );

        dragMode = 'camera_plane';
        dragStartY = probeRig.group.position.y;
        controls.enabled = false;
        callbacksRef.current.setIsGrabbingProbe(true);
        return;
      }

      if (propsRef.current.interactionTool === 'drag_probe' || e.shiftKey) {
        orbitAngleOffsetRef.current = 0;
        velocityRsRef.current.set(0, 0, 0);
        throwVel.set(0, 0, 0);
        const curY = probeRig.group.position.y;
        _eqPlane.constant = -curY;
        const hit = raycaster.ray.intersectPlane(_eqPlane, _intersectPt);
        if (hit) {
          dragMode = 'equatorial_plane';
          dragStartY = curY;
          controls.enabled = false;
          callbacksRef.current.setIsGrabbingProbe(true);
          const next = clampPosRs(
            _intersectPt.x / SCENE_UNITS_PER_RS,
            curY / SCENE_UNITS_PER_RS,
            _intersectPt.z / SCENE_UNITS_PER_RS
          );
          prevDragPos.set(next.x, next.y, next.z);
          prevDragTs = performance.now();
          resetTrail(
            next.x * SCENE_UNITS_PER_RS,
            next.y * SCENE_UNITS_PER_RS,
            next.z * SCENE_UNITS_PER_RS
          );
          callbacksRef.current.onChangeProbePosRs(next);
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      if (dragMode !== 'none') {
        updateMouseNDC(e.clientX, e.clientY);
        const now = performance.now();
        const dtDrag = Math.max(0.008, (now - prevDragTs) / 1000);

        let nextPos: Vec3Pos | null = null;
        if (dragMode === 'camera_plane') {
          if (e.shiftKey) {
            _eqPlane.constant = -dragStartY;
            if (raycaster.ray.intersectPlane(_eqPlane, _intersectPt)) {
              nextPos = clampPosRs(
                _intersectPt.x / SCENE_UNITS_PER_RS,
                dragStartY / SCENE_UNITS_PER_RS,
                _intersectPt.z / SCENE_UNITS_PER_RS
              );
            }
          } else if (raycaster.ray.intersectPlane(_camDragPlane, _intersectPt)) {
            _intersectPt.add(_dragOffset);
            nextPos = clampPosRs(
              _intersectPt.x / SCENE_UNITS_PER_RS,
              _intersectPt.y / SCENE_UNITS_PER_RS,
              _intersectPt.z / SCENE_UNITS_PER_RS
            );
          }
        } else if (dragMode === 'equatorial_plane') {
          _eqPlane.constant = -dragStartY;
          if (raycaster.ray.intersectPlane(_eqPlane, _intersectPt)) {
            nextPos = clampPosRs(
              _intersectPt.x / SCENE_UNITS_PER_RS,
              dragStartY / SCENE_UNITS_PER_RS,
              _intersectPt.z / SCENE_UNITS_PER_RS
            );
          }
        }

        if (nextPos) {
          throwVel.set(
            (nextPos.x - prevDragPos.x) / dtDrag,
            (nextPos.y - prevDragPos.y) / dtDrag,
            (nextPos.z - prevDragPos.z) / dtDrag
          );
          if (throwVel.length() > 4.5) throwVel.setLength(4.5);
          prevDragPos.set(nextPos.x, nextPos.y, nextPos.z);
          prevDragTs = now;
          callbacksRef.current.onChangeProbePosRs(nextPos);
        }
        return;
      }

      const now = performance.now();
      if (now - lastHoverCheck < 45) return;
      lastHoverCheck = now;

      updateMouseNDC(e.clientX, e.clientY);
      const probeHits = raycaster.intersectObject(probeRig.hitProxy, false);
      const nextHovered = probeHits.length > 0;
      if (nextHovered !== probeHovered) {
        probeHovered = nextHovered;
        callbacksRef.current.setIsHoveringProbe(nextHovered);
      }

      _eqPlane.constant = 0;
      const hit = raycaster.ray.intersectPlane(_eqPlane, _intersectPt);
      if (hit) {
        const r = Math.hypot(_intersectPt.x, _intersectPt.z) / SCENE_UNITS_PER_RS;
        if (r >= 0.2 && r <= 18) {
          const hoverCalc = computeRelativisticTelemetry(
            propsRef.current.massSolar,
            propsRef.current.spin,
            r,
            propsRef.current.mode
          );
          setHoverInfo({
            radiusRs: r,
            dilation: hoverCalc.timeDilationFactor,
          });
        } else {
          setHoverInfo(null);
        }
      } else {
        setHoverInfo(null);
      }
    };

    const onPointerUp = () => {
      if (dragMode !== 'none') {
        if (
          propsRef.current.mode === 'free_3d' &&
          performance.now() - prevDragTs < 120
        ) {
          velocityRsRef.current.copy(throwVel).multiplyScalar(0.55);
        }
        dragMode = 'none';
        controls.enabled = propsRef.current.interactionTool === 'orbit';
        callbacksRef.current.setIsGrabbingProbe(false);
      }
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const pressedKeys = new Set<string>();
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT')
      ) {
        return;
      }
      if (
        [
          'KeyW',
          'KeyA',
          'KeyS',
          'KeyD',
          'KeyQ',
          'KeyE',
          'KeyC',
          'ArrowUp',
          'ArrowDown',
          'ArrowLeft',
          'ArrowRight',
        ].includes(e.code)
      ) {
        pressedKeys.add(e.code);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      pressedKeys.delete(e.code);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    const resizeObserver = new ResizeObserver(() => {
      const w = Math.max(1, container.clientWidth);
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    let frameId = 0;
    let lastTime = performance.now();
    let simTime = 0;
    let probePhase = 0;
    let lastRPlusScene = -1;
    let lastHeadingYaw = 0;
    let lastUiSpeedReport = 0;
    let prevThrustState = false;

    function afterDraw(cb: () => void) {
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
    }

    function tick() {
      const now = performance.now();
      const delta = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const {
        spin: curSpin,
        probePosRs: curPosRs,
        mode: curMode,
        gravityPull: curGravityPull,
        telemetry: curTel,
        isPlaying: playing,
        showOverlays: overlaysVisible,
        showDisk: diskVisible,
        showSpacetimeWell: wellVisible,
        showPullVector: pullVisible,
        interactionTool: tool,
      } = propsRef.current;

      controls.enabled = dragMode === 'none' && tool === 'orbit';

      let thrustActive = false;
      _moveVec.set(0, 0, 0);
      if (pressedKeys.size > 0) {
        camera.getWorldDirection(_fwd);
        _fwd.y = 0;
        if (_fwd.lengthSq() < 1e-5) _fwd.set(0, 0, -1);
        _fwd.normalize();
        _right.crossVectors(_fwd, _up).normalize();

        if (pressedKeys.has('KeyW') || pressedKeys.has('ArrowUp')) _moveVec.add(_fwd);
        if (pressedKeys.has('KeyS') || pressedKeys.has('ArrowDown')) _moveVec.sub(_fwd);
        if (pressedKeys.has('KeyD') || pressedKeys.has('ArrowRight')) _moveVec.add(_right);
        if (pressedKeys.has('KeyA') || pressedKeys.has('ArrowLeft')) _moveVec.sub(_right);
        if (pressedKeys.has('KeyE')) _moveVec.add(_up);
        if (pressedKeys.has('KeyQ') || pressedKeys.has('KeyC')) _moveVec.sub(_up);

        if (_moveVec.lengthSq() > 0) {
          _moveVec.normalize();
          thrustActive = true;
        }
      }
      if (thrustActive !== prevThrustState) {
        prevThrustState = thrustActive;
        callbacksRef.current.setIsThrusting(thrustActive);
      }

      let activeX = curPosRs.x;
      let activeY = curPosRs.y;
      let activeZ = curPosRs.z;
      const curRadiusRs = Math.hypot(activeX, activeY, activeZ);

      if (curMode === 'free_3d' && dragMode === 'none' && playing) {
        if (curGravityPull && curRadiusRs > curTel.rPlusRs * 0.65) {
          const effR = Math.max(0.28, curRadiusRs - curTel.rPlusRs * 0.72);
          const gravAccelMag = 1.65 / (effR * effR);
          _toCenterDir.set(-activeX, -activeY, -activeZ).normalize();
          velocityRsRef.current.addScaledVector(_toCenterDir, gravAccelMag * delta);

          if (thrustActive) {
            velocityRsRef.current.addScaledVector(_moveVec, 4.8 * delta);
          }

          velocityRsRef.current.multiplyScalar(Math.pow(0.96, delta * 10));

          const speed = velocityRsRef.current.length();
          if (speed > 4.2) velocityRsRef.current.setLength(4.2);

          const coordRate =
            curRadiusRs > curTel.rPlusRs
              ? Math.max(0.22, Math.sqrt(curTel.timeDilationFactor))
              : 0.35;

          const next = clampPosRs(
            activeX + velocityRsRef.current.x * delta * coordRate,
            activeY + velocityRsRef.current.y * delta * coordRate,
            activeZ + velocityRsRef.current.z * delta * coordRate
          );
          activeX = next.x;
          activeY = next.y;
          activeZ = next.z;

          if (Math.hypot(activeX, activeY, activeZ) <= curTel.rPlusRs * 0.7) {
            velocityRsRef.current.set(0, 0, 0);
          }

          callbacksRef.current.onChangeProbePosRs(next);
          if (velocityRsRef.current.lengthSq() > 1e-4) {
            lastHeadingYaw = Math.atan2(
              velocityRsRef.current.x,
              velocityRsRef.current.z
            );
          }

          if (now - lastUiSpeedReport > 90) {
            lastUiSpeedReport = now;
            const speedFraction = Math.min(0.999, velocityRsRef.current.length() / 4.2);
            callbacksRef.current.setInfallSpeedC(speedFraction);
          }
        } else if (thrustActive) {
          const speed = 3.2 * delta;
          const next = clampPosRs(
            activeX + _moveVec.x * speed,
            activeY + _moveVec.y * speed,
            activeZ + _moveVec.z * speed
          );
          activeX = next.x;
          activeY = next.y;
          activeZ = next.z;
          callbacksRef.current.onChangeProbePosRs(next);
          lastHeadingYaw = Math.atan2(_moveVec.x, _moveVec.z);
        } else if (now - lastUiSpeedReport > 150) {
          lastUiSpeedReport = now;
          callbacksRef.current.setInfallSpeedC(0);
        }
      } else if (thrustActive && dragMode === 'none') {
        const speed = 3.2 * delta;
        const curX = probeRig.group.position.x / SCENE_UNITS_PER_RS;
        const curY = probeRig.group.position.y / SCENE_UNITS_PER_RS;
        const curZ = probeRig.group.position.z / SCENE_UNITS_PER_RS;
        orbitAngleOffsetRef.current = 0;

        const next = clampPosRs(
          curX + _moveVec.x * speed,
          curY + _moveVec.y * speed,
          curZ + _moveVec.z * speed
        );
        activeX = next.x;
        activeY = next.y;
        activeZ = next.z;
        callbacksRef.current.onChangeProbePosRs(next);
        lastHeadingYaw = Math.atan2(_moveVec.x, _moveVec.z);
      }

      if (playing) {
        simTime += delta;
        probePhase += delta * 2.4 * curTel.timeDilationFactor;

        if (curMode === 'circular_orbit' && curTel.isValid && dragMode === 'none') {
          const angularRate = 1.45 / Math.pow(Math.max(0.55, curRadiusRs), 1.35);
          orbitAngleOffsetRef.current += delta * angularRate;
        }
      }

      _prevProbeWorld.copy(probeRig.group.position);
      const baseAngle = Math.atan2(activeZ, activeX);
      const horizRScene = Math.hypot(activeX, activeZ) * SCENE_UNITS_PER_RS;
      const totalAngle =
        baseAngle + (curMode === 'circular_orbit' ? orbitAngleOffsetRef.current : 0);

      const px = Math.cos(totalAngle) * horizRScene;
      const py = activeY * SCENE_UNITS_PER_RS;
      const pz = Math.sin(totalAngle) * horizRScene;
      _probeWorld.set(px, py, pz);
      probeRig.group.position.copy(_probeWorld);

      if (playing && (curMode === 'free_3d' || curMode === 'circular_orbit')) {
        pushTrailPoint(px, py, pz);
        trailLine.visible = true;
      } else {
        trailLine.visible = false;
      }

      const rPlusScene = Math.max(0.45, curTel.rPlusRs * SCENE_UNITS_PER_RS);
      const rPhotonScene = curTel.rPhotonRs * SCENE_UNITS_PER_RS;
      const rIscoScene = curTel.rIscoRs * SCENE_UNITS_PER_RS;
      const rErgoScene = curTel.rErgoRs * SCENE_UNITS_PER_RS;

      horizonMesh.scale.setScalar(rPlusScene);
      photonShellMesh.scale.setScalar(rPlusScene * 1.045);

      ergoMesh.visible = overlaysVisible && curSpin > 0.02;
      ergoMesh.scale.set(rErgoScene, rErgoScene * (1 - 0.16 * curSpin), rErgoScene);

      spacetimeWell.group.visible = wellVisible;
      if (wellVisible && Math.abs(rPlusScene - lastRPlusScene) > 0.002) {
        lastRPlusScene = rPlusScene;
        spacetimeWell.updateGeometry(rPlusScene);
      }

      diskMesh.visible = diskVisible;
      haloMesh.visible = diskVisible;
      diskMat.uniforms.uTime.value = simTime;
      diskMat.uniforms.uInnerRadius.value = Math.max(rPlusScene * 1.15, rIscoScene * 0.88);
      diskMat.uniforms.uOuterRadius.value = Math.max(7.2, rIscoScene * 3.4);
      diskMat.uniforms.uSpin.value = curSpin;

      haloMesh.scale.setScalar(rPhotonScene * 4.4);
      haloMesh.quaternion.copy(camera.quaternion);
      haloMat.uniforms.uTime.value = simTime;
      haloMat.uniforms.uSpin.value = curSpin;

      overlaysGroup.visible = overlaysVisible;
      rPlusRing.loop.scale.setScalar(rPlusScene * 1.005);
      rPhotonRing.loop.scale.setScalar(rPhotonScene);
      rIscoRing.loop.scale.setScalar(rIscoScene);

      const stretchRatio =
        curRadiusRs > 0.05
          ? 1 + Math.min(0.65, Math.pow(curTel.rPlusRs / Math.max(curTel.rPlusRs * 0.9, curRadiusRs), 3) * 0.45)
          : 1;

      if (curMode === 'circular_orbit') {
        probeRig.group.rotation.set(0, -totalAngle, 0);
        probeRig.group.scale.set(0.85, 0.85, 0.85 * stretchRatio);
        probeRig.plumeMesh.visible = false;
        probeOrbitLoop.visible = true;
        probeOrbitLoop.position.y = py;
        probeOrbitLoop.scale.setScalar(Math.max(0.1, horizRScene));
        probeOrbitMat.color.setHex(curTel.isValid ? 0x06b6d4 : 0xf43f5e);
      } else if (curMode === 'stationary') {
        probeRig.group.lookAt(0, 0, 0);
        probeRig.group.rotateY(Math.PI);
        probeRig.group.scale.set(0.85, 0.85, 0.85 * stretchRatio);
        probeRig.plumeMesh.visible = curTel.isValid;
        const flicker = 0.85 + 0.3 * Math.sin(simTime * 28.0);
        probeRig.plumeMesh.scale.set(1, flicker, 1);
        probeOrbitLoop.visible = false;
      } else {
        _velDir.copy(_probeWorld).sub(_prevProbeWorld);
        if (_velDir.lengthSq() > 1e-5) {
          lastHeadingYaw = Math.atan2(_velDir.x, _velDir.z);
        }
        probeRig.group.rotation.set(0, lastHeadingYaw, 0);
        probeRig.group.scale.set(0.85, 0.85, 0.85 * stretchRatio);
        probeRig.plumeMesh.visible = thrustActive || dragMode !== 'none';
        const flicker = 0.85 + 0.3 * Math.sin(simTime * 28.0);
        probeRig.plumeMesh.scale.set(0.95, flicker * 0.95, 0.95);
        probeOrbitLoop.visible = false;
      }

      const distScene = _probeWorld.length();
      const shouldShowPull = pullVisible && distScene > 0.35;
      pullGroup.visible = shouldShowPull;
      pullStreamPoints.visible = shouldShowPull;

      if (shouldShowPull) {
        _toCenterDir.copy(_probeWorld).negate().normalize();
        _pullQuat.setFromUnitVectors(_yAxis, _toCenterDir);
        pullGroup.position.copy(_probeWorld);
        pullGroup.quaternion.copy(_pullQuat);

        const closeness = Math.min(1, curTel.rPlusRs / Math.max(curTel.rPlusRs * 0.8, curRadiusRs));
        const arrowLen = Math.min(
          Math.max(0.7, distScene * 0.52),
          0.85 + closeness * 2.6
        );
        const shaftLen = Math.max(0.25, arrowLen - 0.28);

        pullShaft.scale.set(1 + closeness * 0.7, shaftLen, 1 + closeness * 0.7);
        pullCone.position.set(0, shaftLen + 0.14, 0);
        pullCone.scale.setScalar(1 + closeness * 0.55);

        if (closeness > 0.65 || (curMode === 'free_3d' && curGravityPull)) {
          pullMat.color.setHex(closeness > 0.72 ? 0xf43f5e : 0xf59e0b);
          streamMat.color.setHex(closeness > 0.72 ? 0xf43f5e : 0xf59e0b);
        } else {
          pullMat.color.setHex(0x38bdf8);
          streamMat.color.setHex(0x38bdf8);
        }
        pullMat.opacity = 0.55 + 0.35 * Math.abs(Math.sin(simTime * 5.0));

        const streamAttr = streamGeo.getAttribute('position') as THREE.BufferAttribute;
        const speedMult = 0.8 + closeness * 2.2;
        for (let i = 0; i < PULL_STREAM_COUNT; i++) {
          const phase = ((i / PULL_STREAM_COUNT) + simTime * speedMult) % 1.0;
          const t = phase * phase;
          const curDist = THREE.MathUtils.lerp(distScene * 0.92, Math.max(0.3, rPlusScene * 0.95), t);
          streamAttr.setXYZ(
            i,
            -_toCenterDir.x * curDist + Math.sin(i * 7.1 + simTime * 4) * 0.045 * (1 - t),
            -_toCenterDir.y * curDist + Math.cos(i * 5.3 + simTime * 4) * 0.045 * (1 - t),
            -_toCenterDir.z * curDist + Math.sin(i * 3.7 + simTime * 4) * 0.045 * (1 - t)
          );
        }
        streamAttr.needsUpdate = true;
      }

      probeRig.selectionMat.opacity =
        dragMode !== 'none' ? 0.85 : probeHovered ? 0.55 : 0.0;
      probeRig.selectionMat.color.setHex(dragMode !== 'none' ? 0x06b6d4 : 0xf59e0b);

      const showElev = Math.abs(py) > 0.08;
      elevLine.visible = showElev;
      footprintMesh.visible = showElev;
      if (showElev) {
        const elevAttr = elevGeo.getAttribute('position') as THREE.BufferAttribute;
        elevAttr.setXYZ(0, px, py, pz);
        elevAttr.setXYZ(1, px, 0, pz);
        elevAttr.needsUpdate = true;
        footprintMesh.position.set(px, 0.01, pz);
      }

      const pulse = 0.5 + 0.5 * Math.sin(probePhase * Math.PI);
      if (!curTel.isValid) {
        probeRig.beaconMat.color.setHex(0xf43f5e);
        probeRig.beaconMat.emissive.setHex(0xf43f5e);
        probeRig.beaconMat.emissiveIntensity = 0.4;
      } else if (curTel.status === 'unstable_orbit' || curTel.status === 'ergosphere_hover') {
        probeRig.beaconMat.color.setHex(0xf59e0b);
        probeRig.beaconMat.emissive.setHex(0xf59e0b);
        probeRig.beaconMat.emissiveIntensity = 0.4 + pulse * 2.4;
      } else {
        probeRig.beaconMat.color.setHex(0x06b6d4);
        probeRig.beaconMat.emissive.setHex(0x06b6d4);
        probeRig.beaconMat.emissiveIntensity = 0.4 + pulse * 2.4;
      }

      if (cameraTransitionRef.current.active) {
        const preset = cameraTransitionRef.current.preset;
        const probeDistScene = curRadiusRs * SCENE_UNITS_PER_RS;
        if (preset === 'perspective') {
          _targetCamPos.set(8.5, 4.6, 10.5);
          _targetLookAt.set(0, 0, 0);
        } else if (preset === 'equatorial') {
          _targetCamPos.set(0.2, 0.55, Math.max(8.5, probeDistScene * 2.1));
          _targetLookAt.set(0, 0, 0);
        } else if (preset === 'polar') {
          _targetCamPos.set(0.01, Math.max(12.0, probeDistScene * 2.4), 0.01);
          _targetLookAt.set(0, 0, 0);
        } else if (preset === 'follow') {
          const offsetDist = Math.max(2.6, probeDistScene * 0.45);
          _targetCamPos.set(
            px + Math.cos(totalAngle + 0.4) * offsetDist,
            py + 1.4,
            pz + Math.sin(totalAngle + 0.4) * offsetDist
          );
          _targetLookAt.set(px * 0.72, py * 0.72, pz * 0.72);
        }

        const lambda = 4.5;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetCamPos.x, lambda, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetCamPos.y, lambda, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetCamPos.z, lambda, delta);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLookAt.x, lambda, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLookAt.y, lambda, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLookAt.z, lambda, delta);

        if (
          preset !== 'follow' &&
          camera.position.distanceTo(_targetCamPos) < 0.05 &&
          controls.target.distanceTo(_targetLookAt) < 0.05
        ) {
          cameraTransitionRef.current.active = false;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    frameId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      controls.dispose();
      starGeo.dispose();
      starMat.dispose();
      horizonGeo.dispose();
      horizonMat.dispose();
      photonShellGeo.dispose();
      photonShellMat.dispose();
      ergoGeo.dispose();
      ergoWireGeo.dispose();
      ergoMat.dispose();
      haloPlaneGeo.dispose();
      haloMat.dispose();
      diskGeo.dispose();
      diskMat.dispose();
      baseLoopGeo.dispose();
      rPlusRing.mat.dispose();
      rPhotonRing.mat.dispose();
      rIscoRing.mat.dispose();
      probeOrbitMat.dispose();
      elevGeo.dispose();
      elevMat.dispose();
      footprintGeo.dispose();
      footprintMat.dispose();
      pullShaftGeo.dispose();
      pullConeGeo.dispose();
      pullMat.dispose();
      streamGeo.dispose();
      streamMat.dispose();
      trailGeo.dispose();
      trailMat.dispose();
      spacetimeWell.dispose();
      probeRig.dispose();
      envRT.dispose();
      renderer.dispose();

      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const cursorClass = isGrabbingProbe
    ? 'cursor-grabbing'
    : isHoveringProbe
    ? 'cursor-grab'
    : interactionTool === 'drag_probe'
    ? 'cursor-crosshair'
    : 'cursor-grab active:cursor-grabbing';

  const radiusRs = Math.hypot(probePosRs.x, probePosRs.y, probePosRs.z);
  const isCaptured = radiusRs <= telemetry.rPlusRs;

  const formatPullG = (g: number) => {
    if (!Number.isFinite(g)) return '∞';
    if (g < 1000) return `${g.toFixed(1)} g`;
    return `${g.toExponential(2)} g`;
  };

  return (
    <div className="relative flex flex-col bg-[#0B0F18] border border-slate-800 rounded-lg overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 border-b border-slate-800 bg-[#0E131F]">
        <div className="flex items-center gap-3 text-xs font-mono tabular-nums text-slate-300">
          <span className="text-slate-400">Observatório 3D</span>
          <span aria-hidden="true" className="text-slate-600">·</span>
          <span>
            r₊ = <strong className="text-rose-400 font-medium">{telemetry.rPlusRs.toFixed(3)} r_s</strong>
          </span>
          <span aria-hidden="true" className="text-slate-600 hidden sm:inline">·</span>
          <span className="hidden sm:inline">
            Posição ({probePosRs.x.toFixed(2)}, {probePosRs.y.toFixed(2)}, {probePosRs.z.toFixed(2)})
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center p-0.5 bg-[#07090E] border border-slate-800 rounded">
            <button
              type="button"
              onClick={() => setInteractionTool('orbit')}
              className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                interactionTool === 'orbit'
                  ? 'bg-slate-800 text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
              title="Girar câmera 3D (clique direto na sonda para arrastá-la)"
            >
              <Orbit className="w-3.5 h-3.5" />
              <span>Câmera</span>
            </button>
            <button
              type="button"
              onClick={() => setInteractionTool('drag_probe')}
              className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                interactionTool === 'drag_probe'
                  ? 'bg-cyan-500/20 text-cyan-200'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
              title="Clicar em qualquer lugar para mover a sonda"
            >
              <Move className="w-3.5 h-3.5" />
              <span>Mover Sonda</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleGravityPull}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              gravityPull
                ? 'border-rose-500/60 bg-rose-500/15 text-rose-200'
                : 'border-slate-700 bg-slate-800/70 text-slate-300 hover:text-white'
            }`}
            title="Ativar ou pausar a queda gravitacional puxando a sonda em 3D"
          >
            <Magnet className="w-3.5 h-3.5" />
            <span>{gravityPull ? 'Gravidade: Puxando' : 'Puxar Sonda'}</span>
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded border border-slate-700 bg-slate-800/70 text-slate-200 hover:bg-slate-700/80 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isPlaying ? 'Pausar' : 'Simular'}</span>
          </button>

          <button
            type="button"
            onClick={onResetClocks}
            className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded border border-slate-700 bg-slate-800/70 text-slate-300 hover:text-white hover:bg-slate-700/80 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Zerar relógios acumulados"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setShowPullVector((v) => !v)}
            className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showPullVector
                ? 'border-rose-500/50 bg-rose-500/10 text-rose-300'
                : 'border-slate-700 bg-slate-800/70 text-slate-400 hover:text-slate-200'
            }`}
            title="Mostrar vetor e fluxo visual da atração gravitacional"
          >
            <ArrowDownCircle className="w-3.5 h-3.5" />
            <span>Vetor</span>
          </button>

          <button
            type="button"
            onClick={() => setShowOverlays((v) => !v)}
            className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showOverlays
                ? 'border-cyan-500/50 bg-cyan-500/10 text-cyan-300'
                : 'border-slate-700 bg-slate-800/70 text-slate-400 hover:text-slate-200'
            }`}
          >
            {showOverlays ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span>Limites</span>
          </button>

          <button
            type="button"
            onClick={() => setShowDisk((v) => !v)}
            className={`px-2 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showDisk
                ? 'border-amber-500/50 bg-amber-500/10 text-amber-300'
                : 'border-slate-700 bg-slate-800/70 text-slate-400 hover:text-slate-200'
            }`}
          >
            Disco
          </button>

          <button
            type="button"
            onClick={() => setShowSpacetimeWell((v) => !v)}
            className={`px-2 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showSpacetimeWell
                ? 'border-sky-500/50 bg-sky-500/10 text-sky-300'
                : 'border-slate-700 bg-slate-800/70 text-slate-400 hover:text-slate-200'
            }`}
          >
            Espaço-Tempo
          </button>
        </div>
      </div>

      <div className="relative w-full h-[430px] sm:h-[480px] lg:h-[520px] select-none">
        <div ref={mountRef} className={`w-full h-full ${cursorClass}`} />

        {contextLost && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#07090E]/95 text-sm text-slate-300">
            Contexto WebGL temporariamente suspenso. Aguardando restauração da GPU.
          </div>
        )}

        <div className="pointer-events-none absolute top-3 left-3 flex flex-col gap-1 text-[11px] font-mono tabular-nums bg-[#07090E]/90 border border-slate-800 rounded px-2.5 py-1.5 text-slate-300">
          <div>
            {isGrabbingProbe
              ? 'Arrastando sonda em 3D (solte em movimento para lançar)'
              : isHoveringProbe
              ? 'Clique e arraste a sonda livremente em 3D'
              : 'Arraste a sonda direto · WASD + Q/E pilotam · Gravidade puxa em Livre 3D'}
          </div>
          {hoverInfo && (
            <div className="text-slate-400">
              Plano Equatorial: r = {hoverInfo.radiusRs.toFixed(3)} r_s · dτ/dt ={' '}
              {hoverInfo.dilation.toFixed(4)}
            </div>
          )}
        </div>

        <div className="absolute top-3 right-3 flex flex-col items-end gap-1.5">
          <div
            className={`flex items-center gap-2 text-xs font-mono tabular-nums px-3 py-1.5 rounded border bg-[#07090E]/90 ${
              isCaptured
                ? 'border-rose-500/60 text-rose-300'
                : mode === 'free_3d' && gravityPull
                ? 'border-amber-500/60 text-amber-200'
                : 'border-slate-800 text-slate-300'
            }`}
          >
            <span>
              {isCaptured
                ? '✖ Capturada pelo Horizonte'
                : mode === 'free_3d' && gravityPull
                ? `▼ Puxando Sonda · ${formatPullG(localGravityG)}`
                : mode === 'stationary'
                ? `▲ Segurando vs. ${formatPullG(localGravityG)}`
                : `● Atração Centrípeta · ${formatPullG(localGravityG)}`}
            </span>
            {mode === 'free_3d' && gravityPull && !isCaptured && infallSpeedC > 0.01 && (
              <span className="text-rose-300">
                · v = {(infallSpeedC * 100).toFixed(0)}% c
              </span>
            )}
            {isThrusting && (
              <span className="text-cyan-300">· Propulsores Ativos</span>
            )}
          </div>

          {isCaptured && (
            <button
              type="button"
              onClick={handleRescueClick}
              className="px-3 py-1 text-xs font-medium rounded bg-rose-500/20 border border-rose-500/60 text-rose-100 hover:bg-rose-500/30 transition-colors cursor-pointer"
            >
              Resgatar Sonda para Zona Segura
            </button>
          )}
        </div>

        <div className="absolute bottom-3 right-3 flex flex-wrap items-center gap-1 p-1 rounded border border-slate-800 bg-[#07090E]/90">
          {(
            [
              { id: 'perspective', label: 'Perspectiva 3D' },
              { id: 'equatorial', label: 'Equador' },
              { id: 'polar', label: 'Topo Polar' },
              { id: 'follow', label: 'Acompanhar Sonda' },
            ] as const
          ).map((cam) => (
            <button
              key={cam.id}
              type="button"
              onClick={() => handleSelectCameraPreset(cam.id)}
              className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                cameraPreset === cam.id
                  ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
              }`}
            >
              {cam.label}
            </button>
          ))}
        </div>

        {showOverlays && (
          <div className="pointer-events-none hidden sm:flex absolute bottom-3 left-3 flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono bg-[#07090E]/90 border border-slate-800 rounded px-2.5 py-1.5 text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-0.5 bg-rose-500 inline-block" /> r₊ / Puxão
            </span>
            {spin > 0.02 && (
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-0.5 bg-cyan-400 inline-block" /> Ergosfera
              </span>
            )}
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-0.5 bg-amber-400 inline-block" /> Fótons
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-0.5 bg-sky-400 inline-block" /> ISCO / Rastro
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
