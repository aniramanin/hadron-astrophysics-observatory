import { localeTag } from '../../i18n/i18n.ts';
import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Eye, Layers, RotateCcw, Sparkles } from 'lucide-react';
import type { InternalLayer, PhaseId, PhaseMetrics, StellarPhaseDefinition } from '../data/stellarPhysics.ts';
import {
  createAccretionDiskMaterial,
  createCoronaMaterial,
  createNebulaShellMaterial,
  createPhotosphereMaterial,
} from '../shaders/stellarShaders.ts';

interface StarCanvasStageProps {
  phase: StellarPhaseDefinition;
  metrics: PhaseMetrics;
  initialMass: number;
  viewMode: 'external' | 'cutaway';
  onViewModeChange: (mode: 'external' | 'cutaway') => void;
  isPlaying: boolean;
}

interface PalettePreset {
  core: string;
  mid: string;
  edge: string;
  corona: string;
}

function getBlackbodyPalette(tempK: number, phaseId: PhaseId): PalettePreset {
  if (phaseId === 'supernova') {
    return { core: '#FFFFFF', mid: '#7DD3FC', edge: '#F59E0B', corona: '#38BDF8' };
  }
  if (phaseId === 'neutron_star') {
    return { core: '#FFFFFF', mid: '#BAE6FD', edge: '#38BDF8', corona: '#818CF8' };
  }
  if (phaseId === 'white_dwarf') {
    return { core: '#FFFFFF', mid: '#E0F2FE', edge: '#7DD3FC', corona: '#38BDF8' };
  }
  if (phaseId === 'protostar') {
    return { core: '#FEF08A', mid: '#FB923C', edge: '#C2410C', corona: '#F97316' };
  }
  if (tempK >= 22000) {
    return { core: '#FFFFFF', mid: '#93C5FD', edge: '#3B82F6', corona: '#60A5FA' };
  }
  if (tempK >= 9500) {
    return { core: '#FFFFFF', mid: '#DBEAFE', edge: '#60A5FA', corona: '#93C5FD' };
  }
  if (tempK >= 6800) {
    return { core: '#FFFFFF', mid: '#FEF9C3', edge: '#BAE6FD', corona: '#E0F2FE' };
  }
  if (tempK >= 5200) {
    return { core: '#FFFBEB', mid: '#FCD34D', edge: '#EA580C', corona: '#F59E0B' };
  }
  if (tempK >= 3900) {
    return { core: '#FEF3C7', mid: '#FB923C', edge: '#C2410C', corona: '#F97316' };
  }
  return { core: '#FDE68A', mid: '#EF4444', edge: '#7F1D1D', corona: '#DC2626' };
}

function getTargetRadius(phaseId: PhaseId, mass: number): number {
  switch (phaseId) {
    case 'nebula':
      return 0.42;
    case 'protostar':
      return 0.92 + Math.min(0.25, mass * 0.008);
    case 'main_sequence': {
      const mScale = 0.65 + (Math.log10(mass + 0.12) + 1) * 0.3;
      return Math.max(0.58, Math.min(1.38, mScale));
    }
    case 'blue_dwarf':
      return 0.52;
    case 'subgiant_red_giant':
      return 1.62;
    case 'helium_burning_agb':
      return 1.72;
    case 'planetary_nebula':
      return 0.22;
    case 'white_dwarf':
      return 0.42;
    case 'black_dwarf':
      return 0.4;
    case 'supergiant':
      return 1.92;
    case 'supernova':
      return 0.35;
    case 'neutron_star':
      return 0.3;
    case 'black_hole':
      return 0.62;
  }
}

function createSoftParticleTexture(): THREE.CanvasTexture {
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.28, 'rgba(255, 255, 255, 0.75)');
    grad.addColorStop(0.65, 'rgba(255, 255, 255, 0.15)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export const StarCanvasStage: React.FC<StarCanvasStageProps> = ({
  phase,
  metrics,
  initialMass,
  viewMode,
  onViewModeChange,
  isPlaying,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [hoveredLayer, setHoveredLayer] = useState<InternalLayer | null>(null);
  const [selectedLayerIndex, setSelectedLayerIndex] = useState<number>(0);
  const [webglLost, setWebglLost] = useState<boolean>(false);

  // Mutable ref holding latest props for the persistent 3D loop
  const stateRef = useRef({
    phaseId: phase.id,
    metrics,
    initialMass,
    viewMode,
    isPlaying,
    hoveredLayerName: null as string | null,
    selectedLayerIndex: 0,
  });

  stateRef.current = {
    phaseId: phase.id,
    metrics,
    initialMass,
    viewMode,
    isPlaying,
    hoveredLayerName: hoveredLayer?.name ?? null,
    selectedLayerIndex,
  };

  // Expose camera reset callback via ref
  const resetCameraFnRef = useRef<(() => void) | null>(null);
  const rebuildCutawayFnRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    setSelectedLayerIndex(0);
    setHoveredLayer(null);
    if (rebuildCutawayFnRef.current) {
      rebuildCutawayFnRef.current();
    }
  }, [phase.id, initialMass, viewMode]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Software WebGL guard
    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return false;
      }
    })();

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#050811');

    const camera = new THREE.PerspectiveCamera(
      42,
      Math.max(1, mount.clientWidth) / Math.max(1, mount.clientHeight),
      0.1,
      180
    );
    camera.position.set(0.4, 1.3, 5.2);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    mount.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 2.4;
    controls.maxDistance = 11.5;
    controls.target.set(0, 0, 0);

    resetCameraFnRef.current = () => {
      camera.position.set(0.4, 1.3, 5.2);
      controls.target.set(0, 0, 0);
      controls.update();
    };

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglLost(true);
    };
    const handleContextRestored = () => {
      setWebglLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    // Subtle studio lights for cutaway interior meshes
    const hemiLight = new THREE.HemisphereLight('#BAE6FD', '#0C1210', 1.1);
    scene.add(hemiLight);
    const keyLight = new THREE.DirectionalLight('#FFFBEB', 1.6);
    keyLight.position.set(4, 5, 6);
    scene.add(keyLight);

    const particleTex = createSoftParticleTexture();

    // 1. Deep-Space 3D Starfield (2,400 stars)
    const starCount = 2400;
    const starPos = new Float32Array(starCount * 3);
    const starCol = new Float32Array(starCount * 3);
    let seed = 9187;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    const starTintA = new THREE.Color('#BAE6FD');
    const starTintB = new THREE.Color('#FDE68A');
    const starTintC = new THREE.Color('#F8FAFC');
    for (let i = 0; i < starCount; i++) {
      const u = rand();
      const v = rand();
      const theta = 2 * Math.PI * u;
      const phi = Math.acos(2 * v - 1);
      const dist = 36 + rand() * 34;
      starPos[i * 3] = dist * Math.sin(phi) * Math.cos(theta);
      starPos[i * 3 + 1] = dist * Math.sin(phi) * Math.sin(theta);
      starPos[i * 3 + 2] = dist * Math.cos(phi);

      const pick = rand();
      const c = pick < 0.28 ? starTintA : pick < 0.56 ? starTintB : starTintC;
      const bright = 0.45 + rand() * 0.55;
      starCol[i * 3] = c.r * bright;
      starCol[i * 3 + 1] = c.g * bright;
      starCol[i * 3 + 2] = c.b * bright;
    }
    const bgStarsGeo = new THREE.BufferGeometry();
    bgStarsGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    bgStarsGeo.setAttribute('color', new THREE.BufferAttribute(starCol, 3));
    const bgStarsMat = new THREE.PointsMaterial({
      size: 0.24,
      map: particleTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const bgStars = new THREE.Points(bgStarsGeo, bgStarsMat);
    scene.add(bgStars);

    // 2. External Star Group
    const externalGroup = new THREE.Group();
    scene.add(externalGroup);

    // Main 3D Photosphere
    const starGeo = new THREE.SphereGeometry(1, 72, 72);
    const starMat = createPhotosphereMaterial();
    const starMesh = new THREE.Mesh(starGeo, starMat);
    externalGroup.add(starMesh);

    // Volumetric Fresnel Corona
    const coronaGeo = new THREE.SphereGeometry(1.28, 56, 56);
    const coronaMat = createCoronaMaterial();
    const coronaMesh = new THREE.Mesh(coronaGeo, coronaMat);
    externalGroup.add(coronaMesh);

    // Accretion Disk (Protostar & Black Hole)
    const diskGeo = new THREE.PlaneGeometry(5.6, 5.6, 1, 1);
    const diskMat = createAccretionDiskMaterial();
    const diskMesh = new THREE.Mesh(diskGeo, diskMat);
    diskMesh.rotation.x = -Math.PI * 0.46;
    externalGroup.add(diskMesh);

    // Black Hole Gravitational Lensing Halo (curved light bent over/under shadow)
    const lensRingGeo = new THREE.PlaneGeometry(3.2, 3.2, 1, 1);
    const lensRingMat = createAccretionDiskMaterial();
    lensRingMat.uniforms.uDopplerStrength.value = 0.15;
    lensRingMat.uniforms.uOpacity.value = 0.72;
    const lensRingMesh = new THREE.Mesh(lensRingGeo, lensRingMat);
    lensRingMesh.rotation.y = 0.12;
    externalGroup.add(lensRingMesh);

    // Nebula / Planetary / Supernova 3D Volumetric Shells
    const nebulaOuterGeo = new THREE.SphereGeometry(2.15, 56, 56);
    const nebulaOuterMat = createNebulaShellMaterial();
    const nebulaOuterMesh = new THREE.Mesh(nebulaOuterGeo, nebulaOuterMat);
    externalGroup.add(nebulaOuterMesh);

    const nebulaInnerGeo = new THREE.SphereGeometry(1.38, 48, 48);
    const nebulaInnerMat = createNebulaShellMaterial();
    const nebulaInnerMesh = new THREE.Mesh(nebulaInnerGeo, nebulaInnerMat);
    externalGroup.add(nebulaInnerMesh);

    // Bipolar Jets / Pulsar Lighthouse Cones
    const jetsGroup = new THREE.Group();
    const jetConeGeo = new THREE.ConeGeometry(0.45, 3.6, 32, 1, true);
    const jetMat = new THREE.MeshBasicMaterial({
      color: '#38BDF8',
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const jetTop = new THREE.Mesh(jetConeGeo, jetMat);
    jetTop.position.y = 1.8;
    jetTop.rotation.x = Math.PI;
    const jetBottom = new THREE.Mesh(jetConeGeo, jetMat);
    jetBottom.position.y = -1.8;
    jetsGroup.add(jetTop, jetBottom);
    externalGroup.add(jetsGroup);

    // Pulsar Magnetic Dipole Field Loops
    const dipoleGroup = new THREE.Group();
    const dipoleMat = new THREE.MeshBasicMaterial({
      color: '#818CF8',
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const dipoleGeos: THREE.TorusGeometry[] = [];
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const torGeo = new THREE.TorusGeometry(0.85, 0.014, 12, 48);
      dipoleGeos.push(torGeo);
      const loop = new THREE.Mesh(torGeo, dipoleMat);
      loop.position.set(Math.cos(ang) * 0.85, 0, Math.sin(ang) * 0.85);
      loop.rotation.y = -ang;
      dipoleGroup.add(loop);
    }
    externalGroup.add(dipoleGroup);

    // 3D Solar Prominence Loops (magnetic plasma arcs erupting from limb)
    const prominenceGroup = new THREE.Group();
    const promMat = new THREE.MeshBasicMaterial({
      color: '#F97316',
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const promGeos: THREE.TorusGeometry[] = [];
    const promConfigs = [
      { pos: [0.94, 0.25, 0.15], rot: [0.4, 0.2, -0.3], r: 0.22 },
      { pos: [-0.88, -0.35, 0.28], rot: [-0.3, 0.7, 0.5], r: 0.26 },
      { pos: [0.18, 0.85, -0.45], rot: [0.9, -0.4, 0.1], r: 0.19 },
    ];
    promConfigs.forEach((cfg) => {
      const g = new THREE.TorusGeometry(cfg.r, 0.016, 10, 32, Math.PI);
      promGeos.push(g);
      const mesh = new THREE.Mesh(g, promMat);
      mesh.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
      mesh.rotation.set(cfg.rot[0], cfg.rot[1], cfg.rot[2]);
      prominenceGroup.add(mesh);
    });
    externalGroup.add(prominenceGroup);

    // Dynamic Particle Swarm (Nebula infall / Supernova ejecta / Solar wind)
    const swarmCount = 720;
    const swarmPositions = new Float32Array(swarmCount * 3);
    const swarmSeeds = new Float32Array(swarmCount * 3);
    for (let i = 0; i < swarmCount; i++) {
      const u = rand();
      const v = rand();
      const theta = 2 * Math.PI * u;
      const phi = Math.acos(2 * v - 1);
      swarmSeeds[i * 3] = theta;
      swarmSeeds[i * 3 + 1] = phi;
      swarmSeeds[i * 3 + 2] = rand();
    }
    const swarmGeo = new THREE.BufferGeometry();
    swarmGeo.setAttribute('position', new THREE.BufferAttribute(swarmPositions, 3));
    const swarmMat = new THREE.PointsMaterial({
      size: 0.14,
      map: particleTex,
      color: '#38BDF8',
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const swarmPoints = new THREE.Points(swarmGeo, swarmMat);
    externalGroup.add(swarmPoints);

    // 3. 3D Cutaway Cross-Section Group (90° sliced octant revealing concentric shells)
    const cutawayGroup = new THREE.Group();
    scene.add(cutawayGroup);
    let cutawayInteractables: THREE.Mesh[] = [];
    let cutawayDisposables: { dispose: () => void }[] = [];

    const buildCutaway = () => {
      while (cutawayGroup.children.length > 0) {
        cutawayGroup.remove(cutawayGroup.children[0]);
      }
      cutawayDisposables.forEach((d) => d.dispose());
      cutawayDisposables = [];
      cutawayInteractables = [];

      const layers = [...stateRef.current.metrics.layers].sort(
        (a, b) => a.radiusFraction - b.radiusFraction
      );
      const baseR = 1.65;

      layers.forEach((layer, idx) => {
        const r = Math.max(0.22, baseR * layer.radiusFraction);
        const layerGroup = new THREE.Group();

        const isCore = idx === 0;
        const mat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(layer.color),
          emissive: new THREE.Color(layer.color),
          emissiveIntensity: isCore ? 0.95 : 0.35,
          roughness: 0.42,
          metalness: 0.08,
          side: THREE.DoubleSide,
        });
        cutawayDisposables.push(mat);

        const shellGeo = isCore
          ? new THREE.SphereGeometry(r, 40, 32)
          : new THREE.SphereGeometry(r, 48, 36, Math.PI * 0.5, Math.PI * 1.5, 0, Math.PI);
        cutawayDisposables.push(shellGeo);

        const shellMesh = new THREE.Mesh(shellGeo, mat);
        shellMesh.userData.layer = layer;
        layerGroup.add(shellMesh);
        cutawayInteractables.push(shellMesh);

        if (!isCore) {
          const prevR = Math.max(0.2, baseR * layers[idx - 1].radiusFraction);
          const ringGeo = new THREE.RingGeometry(prevR, r, 40, 1, -Math.PI / 2, Math.PI);
          cutawayDisposables.push(ringGeo);

          const capA = new THREE.Mesh(ringGeo, mat);
          capA.userData.layer = layer;
          layerGroup.add(capA);
          cutawayInteractables.push(capA);

          const capB = new THREE.Mesh(ringGeo, mat);
          capB.rotation.y = -Math.PI / 2;
          capB.userData.layer = layer;
          layerGroup.add(capB);
          cutawayInteractables.push(capB);
        }

        cutawayGroup.add(layerGroup);
      });

      cutawayGroup.rotation.set(0.22, -Math.PI * 0.25, 0);
    };

    rebuildCutawayFnRef.current = buildCutaway;
    buildCutaway();

    // 3D Raycasting for Cutaway Layer Inspection
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let lastRaycastMs = 0;

    const handlePointerMove = (e: PointerEvent) => {
      if (stateRef.current.viewMode !== 'cutaway') return;
      const now = performance.now();
      if (now - lastRaycastMs < 40) return;
      lastRaycastMs = now;

      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(cutawayInteractables, false);
      if (hits.length > 0) {
        const hitLayer = hits[0].object.userData.layer as InternalLayer | undefined;
        if (hitLayer) {
          setHoveredLayer(hitLayer);
          return;
        }
      }
      setHoveredLayer(null);
    };

    const handlePointerClick = (e: MouseEvent) => {
      if (stateRef.current.viewMode !== 'cutaway') return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(cutawayInteractables, false);
      if (hits.length > 0) {
        const hitLayer = hits[0].object.userData.layer as InternalLayer | undefined;
        if (hitLayer) {
          const idx = stateRef.current.metrics.layers.findIndex((l) => l.name === hitLayer.name);
          if (idx >= 0) setSelectedLayerIndex(idx);
        }
      }
    };

    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('click', handlePointerClick);

    // ResizeObserver for responsive container
    const handleResize = () => {
      if (!mount) return;
      const w = Math.max(100, mount.clientWidth);
      const h = Math.max(100, mount.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(mount);

    // Pre-compile shaders on hardware GPU
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Animation Loop (paced safely for software WebGL)
    const clock = new THREE.Clock();
    let frameId = 0;
    let currentScale = getTargetRadius(stateRef.current.phaseId, stateRef.current.initialMass);
    let simTime = 0;

    const _cCore = new THREE.Color();
    const _cMid = new THREE.Color();
    const _cEdge = new THREE.Color();
    const _cCorona = new THREE.Color();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!sync) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      const delta = Math.min(0.1, clock.getDelta());
      const { phaseId, metrics: m, initialMass: mass, viewMode: mode, hoveredLayerName, selectedLayerIndex: selIdx } =
        stateRef.current;

      if (!prefersReducedMotion) {
        simTime += delta;
      }

      controls.update();

      bgStars.rotation.y = simTime * 0.008;

      const isCutaway = mode === 'cutaway';
      externalGroup.visible = !isCutaway;
      cutawayGroup.visible = isCutaway;

      if (isCutaway) {
        const activeName =
          hoveredLayerName ?? m.layers[selIdx]?.name ?? m.layers[0]?.name;
        cutawayGroup.children.forEach((childGroup) => {
          childGroup.children.forEach((meshObj) => {
            const mesh = meshObj as THREE.Mesh;
            const mat = mesh.material as THREE.MeshStandardMaterial;
            const lyr = mesh.userData.layer as InternalLayer | undefined;
            if (lyr && mat) {
              const isHighlighted = lyr.name === activeName;
              mat.emissiveIntensity = isHighlighted ? 1.15 : 0.25;
            }
          });
        });
      } else {
        const targetR = getTargetRadius(phaseId, mass);
        currentScale = THREE.MathUtils.damp(currentScale, targetR, 5.5, delta);

        const palette = getBlackbodyPalette(m.surfaceTempK, phaseId);
        _cCore.set(palette.core);
        _cMid.set(palette.mid);
        _cEdge.set(palette.edge);
        _cCorona.set(palette.corona);

        starMat.uniforms.uTime.value = simTime;
        starMat.uniforms.uCoreColor.value.copy(_cCore);
        starMat.uniforms.uMidColor.value.copy(_cMid);
        starMat.uniforms.uEdgeColor.value.copy(_cEdge);
        starMat.uniforms.uIsBlackHole.value = phaseId === 'black_hole' ? 1.0 : 0.0;
        starMat.uniforms.uIsBlackDwarf.value = phaseId === 'black_dwarf' ? 1.0 : 0.0;

        const isGiant =
          phaseId === 'subgiant_red_giant' ||
          phaseId === 'helium_burning_agb' ||
          phaseId === 'supergiant';
        starMat.uniforms.uGranuleScale.value = isGiant ? 2.4 : phaseId === 'white_dwarf' ? 7.5 : 4.8;
        starMat.uniforms.uDisplacement.value = isGiant ? 0.042 : phaseId === 'protostar' ? 0.025 : 0.008;
        starMat.uniforms.uSpotIntensity.value = phaseId === 'white_dwarf' ? 0.1 : 0.42;

        const pulse =
          phaseId === 'helium_burning_agb'
            ? 1 + 0.045 * Math.sin(simTime * 2.2)
            : phaseId === 'supergiant'
              ? 1 + 0.018 * Math.sin(simTime * 1.4)
              : 1;

        starMesh.visible = phaseId !== 'nebula';
        starMesh.scale.setScalar(currentScale * pulse);
        starMesh.rotation.y = simTime * (phaseId === 'neutron_star' ? 3.2 : 0.12);

        const showCorona =
          phaseId !== 'nebula' && phaseId !== 'black_dwarf' && phaseId !== 'black_hole';
        coronaMesh.visible = showCorona;
        coronaMesh.scale.setScalar(currentScale * pulse * 1.04);
        coronaMat.uniforms.uTime.value = simTime;
        coronaMat.uniforms.uColor.value.copy(_cCorona);
        coronaMat.uniforms.uIntensity.value =
          phaseId === 'supernova' ? 1.5 : isGiant ? 1.15 : 0.85;

        const showProminences =
          phaseId === 'main_sequence' ||
          phaseId === 'subgiant_red_giant' ||
          phaseId === 'helium_burning_agb' ||
          phaseId === 'supergiant' ||
          phaseId === 'protostar';
        prominenceGroup.visible = showProminences;
        if (showProminences) {
          prominenceGroup.scale.setScalar(currentScale * pulse);
          prominenceGroup.rotation.y = simTime * 0.12;
          promMat.color.copy(_cCorona);
          promMat.opacity = isGiant ? 0.62 : 0.45;
        }

        const showDisk = phaseId === 'protostar' || phaseId === 'black_hole';
        diskMesh.visible = showDisk;
        lensRingMesh.visible = phaseId === 'black_hole';
        if (showDisk) {
          diskMat.uniforms.uTime.value = simTime * (phaseId === 'black_hole' ? 1.6 : 0.5);
          if (phaseId === 'black_hole') {
            diskMat.uniforms.uInnerColor.value.set('#FEF3C7');
            diskMat.uniforms.uOuterColor.value.set('#EA580C');
            diskMat.uniforms.uDopplerStrength.value = 0.62;
            diskMat.uniforms.uOpacity.value = 0.96;
            diskMesh.scale.setScalar(0.95);
            lensRingMesh.lookAt(camera.position);
            lensRingMat.uniforms.uTime.value = simTime * 1.6;
            lensRingMat.uniforms.uInnerColor.value.set('#FDE68A');
            lensRingMat.uniforms.uOuterColor.value.set('#F97316');
          } else {
            diskMat.uniforms.uInnerColor.value.set('#FDBA74');
            diskMat.uniforms.uOuterColor.value.set('#7C2D12');
            diskMat.uniforms.uDopplerStrength.value = 0.12;
            diskMat.uniforms.uOpacity.value = 0.72;
            diskMesh.scale.setScalar(0.82);
          }
        }

        const showNebula =
          phaseId === 'nebula' || phaseId === 'planetary_nebula' || phaseId === 'supernova';
        nebulaOuterMesh.visible = showNebula;
        nebulaInnerMesh.visible = showNebula;
        if (showNebula) {
          nebulaOuterMat.uniforms.uTime.value = simTime;
          nebulaInnerMat.uniforms.uTime.value = simTime * 1.25;
          if (phaseId === 'nebula') {
            nebulaOuterMat.uniforms.uColorA.value.set('#6366F1');
            nebulaOuterMat.uniforms.uColorB.value.set('#EC4899');
            nebulaOuterMat.uniforms.uOpacity.value = 0.58;
            nebulaOuterMesh.scale.setScalar(1.05);

            nebulaInnerMat.uniforms.uColorA.value.set('#38BDF8');
            nebulaInnerMat.uniforms.uColorB.value.set('#F59E0B');
            nebulaInnerMat.uniforms.uOpacity.value = 0.55;
            nebulaInnerMesh.scale.setScalar(0.75);
          } else if (phaseId === 'planetary_nebula') {
            nebulaOuterMat.uniforms.uColorA.value.set('#F43F5E');
            nebulaOuterMat.uniforms.uColorB.value.set('#FB923C');
            nebulaOuterMat.uniforms.uOpacity.value = 0.65;
            nebulaOuterMesh.scale.set(1.05, 0.92, 1.05);

            nebulaInnerMat.uniforms.uColorA.value.set('#22D3EE');
            nebulaInnerMat.uniforms.uColorB.value.set('#38BDF8');
            nebulaInnerMat.uniforms.uOpacity.value = 0.72;
            nebulaInnerMesh.scale.set(0.72, 0.82, 0.72);
          } else {
            const snCycle = (simTime * 0.25) % 1;
            nebulaOuterMat.uniforms.uColorA.value.set('#38BDF8');
            nebulaOuterMat.uniforms.uColorB.value.set('#F59E0B');
            nebulaOuterMat.uniforms.uOpacity.value = 0.85 * (1 - snCycle * 0.45);
            nebulaOuterMesh.scale.setScalar(0.7 + snCycle * 0.9);

            nebulaInnerMat.uniforms.uColorA.value.set('#FFFFFF');
            nebulaInnerMat.uniforms.uColorB.value.set('#38BDF8');
            nebulaInnerMat.uniforms.uOpacity.value = 0.78;
            nebulaInnerMesh.scale.setScalar(0.5 + snCycle * 0.55);
          }
        }

        const showJets = phaseId === 'protostar' || phaseId === 'neutron_star';
        jetsGroup.visible = showJets;
        dipoleGroup.visible = phaseId === 'neutron_star';
        if (phaseId === 'protostar') {
          jetsGroup.rotation.set(0, 0, 0.14);
          jetMat.color.set('#38BDF8');
          jetMat.opacity = 0.28;
        } else if (phaseId === 'neutron_star') {
          const spinTilt = 0.48;
          jetsGroup.rotation.set(0, simTime * 4.5, spinTilt);
          dipoleGroup.rotation.set(0, simTime * 4.5, spinTilt);
          jetMat.color.set('#7DD3FC');
          jetMat.opacity = 0.44;
        }

        const showSwarm =
          phaseId === 'nebula' ||
          phaseId === 'planetary_nebula' ||
          phaseId === 'supernova' ||
          phaseId === 'protostar';
        swarmPoints.visible = showSwarm;
        if (showSwarm) {
          const posAttr = swarmGeo.getAttribute('position') as THREE.BufferAttribute;
          const arr = posAttr.array as Float32Array;
          for (let i = 0; i < swarmCount; i++) {
            const theta = swarmSeeds[i * 3];
            const phi = swarmSeeds[i * 3 + 1];
            const offset = swarmSeeds[i * 3 + 2];

            let r = 1.5;
            let spinAngle = theta;
            if (phaseId === 'nebula') {
              const prog = (simTime * 0.14 + offset) % 1;
              r = 2.6 * (1 - prog * 0.88);
              spinAngle = theta + prog * 1.8;
            } else if (phaseId === 'protostar') {
              const prog = (simTime * 0.22 + offset) % 1;
              r = 2.4 * (1 - prog * 0.65);
              spinAngle = theta + simTime * (1.2 / Math.max(0.5, r));
            } else if (phaseId === 'planetary_nebula') {
              const prog = (simTime * 0.1 + offset) % 1;
              r = 0.6 + prog * 1.9;
            } else {
              const prog = (simTime * 0.35 + offset) % 1;
              r = 0.3 + prog * 2.8;
            }

            const yCompress = phaseId === 'protostar' ? 0.18 : 1.0;
            arr[i * 3] = r * Math.sin(phi) * Math.cos(spinAngle);
            arr[i * 3 + 1] = r * Math.cos(phi) * yCompress;
            arr[i * 3 + 2] = r * Math.sin(phi) * Math.sin(spinAngle);
          }
          posAttr.needsUpdate = true;
          swarmMat.color.set(
            phaseId === 'supernova'
              ? '#FBBF24'
              : phaseId === 'planetary_nebula'
                ? '#22D3EE'
                : phaseId === 'protostar'
                  ? '#FB923C'
                  : '#93C5FD'
          );
        }
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('click', handlePointerClick);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      bgStarsGeo.dispose();
      bgStarsMat.dispose();
      starGeo.dispose();
      starMat.dispose();
      coronaGeo.dispose();
      coronaMat.dispose();
      diskGeo.dispose();
      diskMat.dispose();
      lensRingGeo.dispose();
      lensRingMat.dispose();
      nebulaOuterGeo.dispose();
      nebulaOuterMat.dispose();
      nebulaInnerGeo.dispose();
      nebulaInnerMat.dispose();
      jetConeGeo.dispose();
      jetMat.dispose();
      dipoleGeos.forEach((g) => g.dispose());
      dipoleMat.dispose();
      promGeos.forEach((g) => g.dispose());
      promMat.dispose();
      swarmGeo.dispose();
      swarmMat.dispose();
      particleTex.dispose();
      cutawayDisposables.forEach((d) => d.dispose());

      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, []);

  const activeLayer = hoveredLayer ?? metrics.layers[selectedLayerIndex] ?? metrics.layers[0];

  return (
    <div className="flex flex-col border border-slate-800/90 bg-[#070B0A] rounded-xl overflow-hidden">
      {/* Stage Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 border-b border-slate-800/80 bg-[#0A100E]">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <span>Estágio {phase.orderIndex}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-amber-400">{metrics.spectralClass}</span>
            <span aria-hidden="true">·</span>
            <span>Massa inicial {initialMass.toFixed(2).replace('.', ',')} M☉</span>
          </div>
          <h2 className="text-lg font-semibold text-slate-100 truncate mt-0.5">{phase.title}</h2>
        </div>

        {/* View Mode Switch (External vs 3D Cutaway) */}
        <div className="flex items-center gap-1 p-1 bg-[#040706] border border-slate-800 rounded-lg shrink-0">
          <button
            type="button"
            onClick={() => onViewModeChange('external')}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'external'
                ? 'bg-slate-800 text-slate-100'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Vista Externa 3D</span>
          </button>
          <button
            type="button"
            onClick={() => onViewModeChange('cutaway')}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'cutaway'
                ? 'bg-amber-500 text-slate-950 font-semibold'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Corte Interno 3D</span>
          </button>
        </div>
      </div>

      {/* Main Interactive 3D WebGL Viewport */}
      <div className="relative w-full h-[400px] sm:h-[460px] lg:h-[500px] bg-[#050811]">
        <div
          ref={mountRef}
          className={`w-full h-full ${viewMode === 'cutaway' ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'}`}
        />

        {webglLost && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#040706]/90 text-sm text-slate-300">
            Contexto gráfico WebGL suspenso temporariamente.
          </div>
        )}

        {/* Top-Left Scientific HUD Readout */}
        <div className="pointer-events-none absolute top-4 left-4 flex flex-col gap-1 text-xs font-mono tabular-nums bg-[#040706]/90 border border-slate-800/90 px-3 py-2 rounded-lg">
          <div className="text-slate-400">
            T<sub className="text-[10px]">sup</sub>:{' '}
            <span className="text-slate-100 font-medium">
              {metrics.surfaceTempK > 0 ? `${metrics.surfaceTempK.toLocaleString(localeTag())} K` : '< 10⁻⁷ K (Horizonte)'}
            </span>
          </div>
          <div className="text-slate-400">
            Raio:{' '}
            <span className="text-slate-100 font-medium">
              {metrics.radiusSolar >= 1000
                ? `${metrics.radiusSolar.toExponential(1)} R☉`
                : `${metrics.radiusSolar} R☉`}
            </span>
          </div>
          <div className="text-slate-400">
            Idade:{' '}
            <span className="text-amber-400 font-medium">{metrics.ageElapsedLabel}</span>
          </div>
        </div>

        {/* Top-Right Controls & Camera Reset */}
        <div className="absolute top-4 right-4 flex flex-col items-end gap-2">
          <div className="pointer-events-none text-right text-xs font-mono tabular-nums bg-[#040706]/90 border border-slate-800/90 px-3 py-2 rounded-lg">
            {viewMode === 'cutaway' ? (
              <>
                <div className="text-amber-400 font-medium">Corte Esférico 3D</div>
                <div className="text-slate-400 mt-0.5">Arraste para girar · Clique na camada</div>
              </>
            ) : (
              <>
                <div className="text-slate-300 font-medium">Simulação 3D em Tempo Real</div>
                <div className="text-sky-400 mt-0.5">Arraste para orbitar · Role para zoom</div>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => resetCameraFnRef.current?.()}
            className="flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium bg-[#040706]/90 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-slate-100 rounded-md transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Centralizar Câmera</span>
          </button>
        </div>

        {/* Bottom-Left Active Layer Inspector (when in Cutaway mode) */}
        {viewMode === 'cutaway' && activeLayer && (
          <div className="absolute bottom-4 left-4 right-4 sm:right-auto sm:max-w-md bg-[#070B0A]/95 border border-slate-700/90 px-4 py-3 rounded-lg">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span
                  className="w-3 h-3 rounded-sm shrink-0 border border-white/30"
                  style={{ backgroundColor: activeLayer.color }}
                />
                <span className="text-sm font-semibold text-slate-100">{activeLayer.name}</span>
              </div>
              <span className="text-xs font-mono text-amber-400 tabular-nums shrink-0">
                {activeLayer.temperatureLabel}
              </span>
            </div>
            <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">{activeLayer.description}</p>
            <div className="text-[11px] font-mono text-slate-400 mt-1.5">
              Composição: {activeLayer.composition}
            </div>
          </div>
        )}
      </div>

      {/* Cutaway Interactive Layer Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-t border-slate-800/80 bg-[#0A100E]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-400 mr-1">Camadas internas:</span>
          {metrics.layers.map((layer, index) => {
            const isSelected = viewMode === 'cutaway' && activeLayer?.name === layer.name;
            return (
              <button
                key={layer.name}
                type="button"
                onClick={() => {
                  onViewModeChange('cutaway');
                  setSelectedLayerIndex(index);
                  setHoveredLayer(null);
                }}
                className={`flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  isSelected
                    ? 'bg-slate-800 border-amber-500/70 text-slate-100'
                    : 'bg-[#040706] border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                }`}
              >
                <span
                  className="w-2.5 h-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: layer.color }}
                />
                <span>{layer.name}</span>
              </button>
            );
          })}
        </div>

        {viewMode === 'external' && (
          <button
            type="button"
            onClick={() => onViewModeChange('cutaway')}
            className="flex items-center gap-1.5 text-xs text-amber-400 hover:text-amber-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Abrir corte 3D</span>
          </button>
        )}
      </div>
    </div>
  );
};
