import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  CELESTIAL_BODIES,
  CelestialBodyData,
  ScaleMode,
} from '../data/solarSystemData.ts';
import {
  computeKeplerianState,
  dateToJ2000Days,
  generateOrbitPoints,
  getBodySceneRadius,
  REALISTIC_AU_UNITS,
} from '../three/keplerianMath.ts';
import {
  createMoonMap,
  createPlanetMaps,
  ProceduralPlanetMaps,
} from '../three/proceduralTextures.ts';
import {
  createAtmosphereMaterial,
  createMilkyWaySkyMaterial,
  createSunCoronaMaterial,
  createSunPhotosphereMaterial,
} from '../three/shaders.ts';

export interface LiveTelemetry {
  simDateMs: number;
  selectedBodyDistanceAU: number;
  selectedBodySpeedKms: number;
}

export interface SimulationSettings {
  isPlaying: boolean;
  daysPerSecond: number;
  direction: 1 | -1;
  scaleMode: ScaleMode;
  showOrbits: boolean;
  showLabels: boolean;
  showBelts: boolean;
  ambientBoost: boolean;
}

interface SolarSystemViewportProps {
  selectedBodyId: string;
  onSelectBody: (id: string) => void;
  settings: SimulationSettings;
  resetSignal: number;
  flyToSignal: number;
  onTelemetryUpdate: (telemetry: LiveTelemetry) => void;
}

interface PlanetRuntime {
  data: CelestialBodyData;
  rootGroup: THREE.Group;
  tiltGroup: THREE.Group;
  surfaceMesh: THREE.Mesh;
  cloudMesh?: THREE.Mesh;
  atmosphereMat?: THREE.ShaderMaterial;
  ringMesh?: THREE.Mesh;
  hitMesh: THREE.Mesh;
  orbitLine?: THREE.LineLoop;
  orbitMaterial?: THREE.LineBasicMaterial;
  maps?: ProceduralPlanetMaps;
  moons: {
    pivot: THREE.Group;
    mesh: THREE.Mesh;
    periodDays: number;
    didacticDist: number;
    realisticDist: number;
    didacticRadius: number;
    realisticRadius: number;
  }[];
  lastPos: THREE.Vector3;
  currentPos: THREE.Vector3;
  distanceAU: number;
  speedKms: number;
}

const _scratchVec3 = new THREE.Vector3();
const _deltaVec3 = new THREE.Vector3();
const _desiredCamPos = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _pointerNdc = new THREE.Vector2();
const _dummyObj = new THREE.Object3D();
const _colorScratch = new THREE.Color();

function createRadialRingGeometry(
  innerRadius: number,
  outerRadius: number,
  thetaSegments = 96
): THREE.RingGeometry {
  const geo = new THREE.RingGeometry(innerRadius, outerRadius, thetaSegments, 1);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const v3 = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v3.fromBufferAttribute(pos, i);
    const radius = v3.length();
    const u = (radius - innerRadius) / (outerRadius - innerRadius);
    const angle = (Math.atan2(v3.y, v3.x) + Math.PI) / (Math.PI * 2);
    uv.setXY(i, u, angle);
  }
  uv.needsUpdate = true;
  return geo;
}

function createStarSpriteTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.85)');
  grad.addColorStop(0.6, 'rgba(255,255,255,0.18)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function SolarSystemViewport({
  selectedBodyId,
  onSelectBody,
  settings,
  resetSignal,
  flyToSignal,
  onTelemetryUpdate,
}: SolarSystemViewportProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const labelsLayerRef = useRef<HTMLDivElement | null>(null);
  const labelRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [hoveredBody, setHoveredBody] = useState<{
    name: string;
    categoryLabel: string;
    x: number;
    y: number;
  } | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const selectedIdRef = useRef(selectedBodyId);
  selectedIdRef.current = selectedBodyId;

  const onSelectBodyRef = useRef(onSelectBody);
  onSelectBodyRef.current = onSelectBody;

  const onTelemetryRef = useRef(onTelemetryUpdate);
  onTelemetryRef.current = onTelemetryUpdate;

  const simDateMsRef = useRef<number>(Date.now());
  const flyTransitionRef = useRef<{ active: boolean; bodyId: string }>({
    active: false,
    bodyId: selectedBodyId,
  });

  const sceneRefs = useRef<{
    applyScaleMode?: (mode: ScaleMode) => void;
    applyVisibility?: (s: SimulationSettings) => void;
    snapToBody?: (id: string) => void;
  }>({});

  useEffect(() => {
    if (resetSignal > 0) {
      simDateMsRef.current = Date.now();
    }
  }, [resetSignal]);

  useEffect(() => {
    flyTransitionRef.current = { active: true, bodyId: selectedBodyId };
  }, [selectedBodyId, flyToSignal]);

  useEffect(() => {
    sceneRefs.current.applyScaleMode?.(settings.scaleMode);
    flyTransitionRef.current = { active: true, bodyId: selectedIdRef.current };
  }, [settings.scaleMode]);

  useEffect(() => {
    sceneRefs.current.applyVisibility?.(settings);
  }, [settings.showOrbits, settings.showBelts, settings.ambientBoost, settings.showLabels]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#04060a');

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.05, 16000);
    camera.position.set(0, 72, 138);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTexture;
    scene.environmentIntensity = settingsRef.current.ambientBoost ? 0.28 : 0.06;
    pmremGenerator.dispose();

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 0.25;
    controls.maxDistance = 6500;
    controls.rotateSpeed = 0.72;
    controls.zoomSpeed = 1.05;
    controls.panSpeed = 0.8;

    const handleControlsStart = () => {
      flyTransitionRef.current.active = false;
    };
    controls.addEventListener('start', handleControlsStart);

    const sunLight = new THREE.PointLight('#fff4de', 3.4, 0, 0);
    sunLight.position.set(0, 0, 0);
    if (!isSoftwareGl) {
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(1024, 1024);
      sunLight.shadow.bias = -0.0005;
    }
    scene.add(sunLight);

    const hemiFill = new THREE.HemisphereLight(
      '#93c5fd',
      '#090d16',
      settingsRef.current.ambientBoost ? 0.58 : 0.16
    );
    scene.add(hemiFill);

    const skyGeo = new THREE.SphereGeometry(4800, 48, 32);
    const skyMat = createMilkyWaySkyMaterial();
    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    scene.add(skyDome);

    const starCount = isSoftwareGl ? 1800 : 4200;
    const starPositions = new Float32Array(starCount * 3);
    const starColors = new Float32Array(starCount * 3);
    const spectralPalette = [
      new THREE.Color('#9bb8ff'),
      new THREE.Color('#cad8ff'),
      new THREE.Color('#f8f7ff'),
      new THREE.Color('#fff2d6'),
      new THREE.Color('#ffd2a1'),
      new THREE.Color('#ffcc6f'),
    ];

    for (let i = 0; i < starCount; i++) {
      const u = Math.random();
      const v = Math.random();
      const theta = 2 * Math.PI * u;
      const phi = Math.acos(2 * v - 1);
      const r = 2400 + Math.random() * 1800;

      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi);
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

      const baseSpec =
        spectralPalette[Math.floor(Math.pow(Math.random(), 1.15) * spectralPalette.length)];
      const brightness = 0.45 + Math.pow(Math.random(), 1.8) * 0.55;
      starColors[i * 3] = baseSpec.r * brightness;
      starColors[i * 3 + 1] = baseSpec.g * brightness;
      starColors[i * 3 + 2] = baseSpec.b * brightness;
    }

    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    starGeo.setAttribute('color', new THREE.BufferAttribute(starColors, 3));
    const starSprite = createStarSpriteTexture();
    const starMat = new THREE.PointsMaterial({
      size: isSoftwareGl ? 7.5 : 8.5,
      map: starSprite,
      vertexColors: true,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
    });
    const starPoints = new THREE.Points(starGeo, starMat);
    scene.add(starPoints);

    const unitSphereGeo = new THREE.SphereGeometry(1, isSoftwareGl ? 36 : 64, isSoftwareGl ? 24 : 48);
    const moonSphereGeo = new THREE.SphereGeometry(1, 20, 16);
    const hitSphereGeo = new THREE.SphereGeometry(1, 14, 10);
    const hitInvisibleMat = new THREE.MeshBasicMaterial({ visible: false });

    const sunPhotosphereMat = createSunPhotosphereMaterial();
    const sunCoronaMat = createSunCoronaMaterial();

    const runtimes: PlanetRuntime[] = [];
    const hitTargets: THREE.Object3D[] = [];
    const disposableTextures: THREE.Texture[] = [starSprite, envTexture];
    const disposableMaterials: THREE.Material[] = [
      skyMat,
      starMat,
      hitInvisibleMat,
      sunPhotosphereMat,
      sunCoronaMat,
    ];
    const disposableGeometries: THREE.BufferGeometry[] = [
      skyGeo,
      starGeo,
      unitSphereGeo,
      moonSphereGeo,
      hitSphereGeo,
    ];

    const initialJ2000 = dateToJ2000Days(simDateMsRef.current);

    CELESTIAL_BODIES.forEach((body) => {
      const rootGroup = new THREE.Group();
      const tiltGroup = new THREE.Group();
      tiltGroup.rotation.z = THREE.MathUtils.degToRad(body.axialTiltDeg);
      rootGroup.add(tiltGroup);
      scene.add(rootGroup);

      let surfaceMesh: THREE.Mesh;
      let cloudMesh: THREE.Mesh | undefined;
      let atmosphereMat: THREE.ShaderMaterial | undefined;
      let ringMesh: THREE.Mesh | undefined;
      let maps: ProceduralPlanetMaps | undefined;

      if (body.id === 'sun') {
        surfaceMesh = new THREE.Mesh(unitSphereGeo, sunPhotosphereMat);
        tiltGroup.add(surfaceMesh);

        const coronaInner = new THREE.Mesh(unitSphereGeo, sunCoronaMat);
        coronaInner.scale.setScalar(1.22);
        rootGroup.add(coronaInner);

        const coronaOuterMat = createSunCoronaMaterial();
        coronaOuterMat.uniforms.uColorInner.value.set('#FB923C');
        coronaOuterMat.uniforms.uColorOuter.value.set('#9A3412');
        const coronaOuter = new THREE.Mesh(unitSphereGeo, coronaOuterMat);
        coronaOuter.scale.setScalar(1.52);
        rootGroup.add(coronaOuter);
        disposableMaterials.push(coronaOuterMat);
      } else {
        maps = createPlanetMaps(body.id, maxAnisotropy, isSoftwareGl);
        disposableTextures.push(maps.map);
        if (maps.bumpMap) disposableTextures.push(maps.bumpMap);
        if (maps.roughnessMap) disposableTextures.push(maps.roughnessMap);
        if (maps.cloudsMap) disposableTextures.push(maps.cloudsMap);
        if (maps.ringMap) disposableTextures.push(maps.ringMap);

        const planetMat = new THREE.MeshStandardMaterial({
          map: maps.map,
          bumpMap: maps.bumpMap,
          bumpScale: body.id === 'mercury' ? 0.045 : 0.03,
          roughnessMap: maps.roughnessMap,
          roughness: maps.roughnessMap ? 1.0 : body.category === 'terrestrial' ? 0.85 : 0.72,
          metalness: 0.04,
        });
        disposableMaterials.push(planetMat);

        surfaceMesh = new THREE.Mesh(unitSphereGeo, planetMat);
        if (!isSoftwareGl) {
          surfaceMesh.castShadow = true;
          surfaceMesh.receiveShadow = true;
        }
        tiltGroup.add(surfaceMesh);

        if (maps.cloudsMap) {
          const cloudMat = new THREE.MeshStandardMaterial({
            map: maps.cloudsMap,
            transparent: true,
            opacity: body.id === 'venus' ? 0.55 : 0.88,
            depthWrite: false,
            roughness: 0.9,
          });
          disposableMaterials.push(cloudMat);
          cloudMesh = new THREE.Mesh(unitSphereGeo, cloudMat);
          cloudMesh.scale.setScalar(1.018);
          tiltGroup.add(cloudMesh);
        }

        if (body.hasAtmosphere && body.atmosphereColor) {
          atmosphereMat = createAtmosphereMaterial(
            body.atmosphereColor,
            body.atmosphereIntensity ?? 0.65
          );
          disposableMaterials.push(atmosphereMat);
          const atmoMesh = new THREE.Mesh(unitSphereGeo, atmosphereMat);
          atmoMesh.scale.setScalar(1.12);
          tiltGroup.add(atmoMesh);
        }

        if (body.hasRings && maps.ringMap) {
          const innerM = body.ringInnerMultiplier ?? 1.32;
          const outerM = body.ringOuterMultiplier ?? 2.35;
          const ringGeo = createRadialRingGeometry(innerM, outerM, 96);
          disposableGeometries.push(ringGeo);

          const ringMat = new THREE.MeshStandardMaterial({
            map: maps.ringMap,
            transparent: true,
            side: THREE.DoubleSide,
            depthWrite: false,
            roughness: 0.85,
            metalness: 0.05,
          });
          disposableMaterials.push(ringMat);

          ringMesh = new THREE.Mesh(ringGeo, ringMat);
          ringMesh.rotation.x = Math.PI / 2;
          if (!isSoftwareGl) {
            ringMesh.receiveShadow = true;
            ringMesh.castShadow = true;
          }
          tiltGroup.add(ringMesh);
        }
      }

      const hitMesh = new THREE.Mesh(hitSphereGeo, hitInvisibleMat);
      hitMesh.layers.set(1);
      hitMesh.userData.bodyId = body.id;
      rootGroup.add(hitMesh);
      hitTargets.push(hitMesh);

      const moonRuntimes: PlanetRuntime['moons'] = [];
      body.moons.forEach((m) => {
        const pivot = new THREE.Group();
        pivot.rotation.z = THREE.MathUtils.degToRad(m.inclinationDeg);
        rootGroup.add(pivot);

        const moonTex = createMoonMap(m.id, maxAnisotropy);
        disposableTextures.push(moonTex);

        const moonMat = new THREE.MeshStandardMaterial({
          map: moonTex,
          roughness: 0.9,
          metalness: 0.02,
        });
        disposableMaterials.push(moonMat);

        const mesh = new THREE.Mesh(moonSphereGeo, moonMat);
        if (!isSoftwareGl) {
          mesh.castShadow = true;
          mesh.receiveShadow = true;
        }
        pivot.add(mesh);

        moonRuntimes.push({
          pivot,
          mesh,
          periodDays: m.orbitalPeriodDays,
          didacticDist: m.didacticDistance,
          realisticDist: Math.max(0.35, m.semiMajorAxisKm * 0.0000018),
          didacticRadius: m.didacticRadius,
          realisticRadius: Math.max(0.025, m.radiusKm * 0.000022),
        });
      });

      let orbitLine: THREE.LineLoop | undefined;
      let orbitMaterial: THREE.LineBasicMaterial | undefined;
      if (body.semiMajorAxisAU > 0) {
        const pts = generateOrbitPoints(body, settingsRef.current.scaleMode, 256);
        const orbitGeo = new THREE.BufferGeometry().setFromPoints(pts);
        orbitMaterial = new THREE.LineBasicMaterial({
          color: body.orbitColor,
          transparent: true,
          opacity: body.id === selectedIdRef.current ? 0.78 : 0.24,
        });
        orbitLine = new THREE.LineLoop(orbitGeo, orbitMaterial);
        orbitLine.visible = settingsRef.current.showOrbits;
        scene.add(orbitLine);
        disposableGeometries.push(orbitGeo);
        disposableMaterials.push(orbitMaterial);
      }

      const initialState = computeKeplerianState(
        body,
        initialJ2000,
        settingsRef.current.scaleMode,
        new THREE.Vector3()
      );
      rootGroup.position.copy(initialState.position);

      runtimes.push({
        data: body,
        rootGroup,
        tiltGroup,
        surfaceMesh,
        cloudMesh,
        atmosphereMat,
        ringMesh,
        hitMesh,
        orbitLine,
        orbitMaterial,
        maps,
        moons: moonRuntimes,
        lastPos: initialState.position.clone(),
        currentPos: initialState.position.clone(),
        distanceAU: initialState.trueDistanceAU,
        speedKms: initialState.orbitalSpeedKms,
      });
    });

    const asteroidGeo = new THREE.DodecahedronGeometry(1, 0);
    const asteroidMat = new THREE.MeshStandardMaterial({
      roughness: 0.92,
      metalness: 0.08,
    });
    disposableGeometries.push(asteroidGeo);
    disposableMaterials.push(asteroidMat);

    const MAIN_BELT_COUNT = isSoftwareGl ? 600 : 1400;
    const KUIPER_COUNT = isSoftwareGl ? 350 : 800;

    const mainBeltMesh = new THREE.InstancedMesh(asteroidGeo, asteroidMat, MAIN_BELT_COUNT);
    const kuiperBeltMesh = new THREE.InstancedMesh(asteroidGeo, asteroidMat, KUIPER_COUNT);

    const asteroidGroup = new THREE.Group();
    asteroidGroup.add(mainBeltMesh);
    asteroidGroup.add(kuiperBeltMesh);
    asteroidGroup.visible = settingsRef.current.showBelts;
    scene.add(asteroidGroup);

    const mainSeeds = Array.from({ length: MAIN_BELT_COUNT }, (_, i) => ({
      angle: Math.random() * Math.PI * 2,
      au: 2.15 + Math.random() * 1.15,
      didacticR: 63 + Math.random() * 17,
      yOffset: (Math.random() - 0.5) * 3.4,
      scale: 0.09 + Math.pow(Math.random(), 2.5) * 0.28,
      rx: Math.random() * Math.PI,
      ry: Math.random() * Math.PI,
      tint: 0.45 + Math.random() * 0.35,
      id: i,
    }));

    const kuiperSeeds = Array.from({ length: KUIPER_COUNT }, () => ({
      angle: Math.random() * Math.PI * 2,
      au: 33 + Math.random() * 14,
      didacticR: 196 + Math.random() * 34,
      yOffset: (Math.random() - 0.5) * 8.5,
      scale: 0.12 + Math.pow(Math.random(), 2.2) * 0.35,
      rx: Math.random() * Math.PI,
      ry: Math.random() * Math.PI,
      tint: 0.55 + Math.random() * 0.35,
    }));

    const populateBelts = (mode: ScaleMode) => {
      mainSeeds.forEach((s, i) => {
        const rad = mode === 'didactic' ? s.didacticR : s.au * REALISTIC_AU_UNITS;
        const yOff = mode === 'didactic' ? s.yOffset : s.yOffset * 2.5;
        const sc = mode === 'didactic' ? s.scale : s.scale * 0.45;
        _dummyObj.position.set(Math.cos(s.angle) * rad, yOff, Math.sin(s.angle) * rad);
        _dummyObj.rotation.set(s.rx, s.ry, 0);
        _dummyObj.scale.set(sc * 1.2, sc * 0.8, sc);
        _dummyObj.updateMatrix();
        mainBeltMesh.setMatrixAt(i, _dummyObj.matrix);
        _colorScratch.setRGB(s.tint * 0.72, s.tint * 0.66, s.tint * 0.6);
        mainBeltMesh.setColorAt(i, _colorScratch);
      });
      mainBeltMesh.instanceMatrix.needsUpdate = true;
      if (mainBeltMesh.instanceColor) mainBeltMesh.instanceColor.needsUpdate = true;
      mainBeltMesh.computeBoundingSphere();

      kuiperSeeds.forEach((s, i) => {
        const rad = mode === 'didactic' ? s.didacticR : s.au * REALISTIC_AU_UNITS;
        const yOff = mode === 'didactic' ? s.yOffset : s.yOffset * 3.5;
        const sc = mode === 'didactic' ? s.scale : s.scale * 0.5;
        _dummyObj.position.set(Math.cos(s.angle) * rad, yOff, Math.sin(s.angle) * rad);
        _dummyObj.rotation.set(s.rx, s.ry, 0);
        _dummyObj.scale.set(sc, sc * 0.9, sc * 1.15);
        _dummyObj.updateMatrix();
        kuiperBeltMesh.setMatrixAt(i, _dummyObj.matrix);
        _colorScratch.setRGB(s.tint * 0.62, s.tint * 0.72, s.tint * 0.85);
        kuiperBeltMesh.setColorAt(i, _colorScratch);
      });
      kuiperBeltMesh.instanceMatrix.needsUpdate = true;
      if (kuiperBeltMesh.instanceColor) kuiperBeltMesh.instanceColor.needsUpdate = true;
      kuiperBeltMesh.computeBoundingSphere();
    };

    const applyScaleMode = (mode: ScaleMode) => {
      const jDays = dateToJ2000Days(simDateMsRef.current);
      runtimes.forEach((rt) => {
        const radius = getBodySceneRadius(rt.data, mode);
        const oblate = rt.data.oblateness ?? 0;
        rt.tiltGroup.scale.set(radius, radius * (1 - oblate), radius);

        const hitScale = mode === 'didactic' ? Math.max(1.35, 2.2 / Math.max(radius, 0.7)) : 5.5;
        rt.hitMesh.scale.setScalar(hitScale);

        if (rt.orbitLine) {
          const pts = generateOrbitPoints(rt.data, mode, 256);
          rt.orbitLine.geometry.setFromPoints(pts);
          rt.orbitLine.geometry.computeBoundingSphere();
        }

        rt.moons.forEach((m) => {
          const dist = mode === 'didactic' ? m.didacticDist : m.realisticDist;
          const mRad = mode === 'didactic' ? m.didacticRadius : m.realisticRadius;
          m.mesh.scale.setScalar(mRad);
          m.mesh.position.set(dist, 0, 0);
        });

        computeKeplerianState(rt.data, jDays, mode, rt.currentPos);
        rt.rootGroup.position.copy(rt.currentPos);
        rt.lastPos.copy(rt.currentPos);
      });

      populateBelts(mode);
    };

    applyScaleMode(settingsRef.current.scaleMode);

    sceneRefs.current.applyScaleMode = applyScaleMode;
    sceneRefs.current.applyVisibility = (s: SimulationSettings) => {
      asteroidGroup.visible = s.showBelts;
      hemiFill.intensity = s.ambientBoost ? 0.58 : 0.16;
      scene.environmentIntensity = s.ambientBoost ? 0.28 : 0.06;
      runtimes.forEach((rt) => {
        if (rt.orbitLine) {
          rt.orbitLine.visible = s.showOrbits;
        }
      });
      if (labelsLayerRef.current) {
        labelsLayerRef.current.style.opacity = s.showLabels ? '1' : '0';
      }
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);

    let pointerDownPos = { x: 0, y: 0 };
    let lastHoverCheck = 0;

    const updateMouseNDC = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      return rect;
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      const dx = e.clientX - pointerDownPos.x;
      const dy = e.clientY - pointerDownPos.y;
      if (dx * dx + dy * dy > 36) return;

      updateMouseNDC(e.clientX, e.clientY);
      raycaster.setFromCamera(_pointerNdc, camera);
      const hits = raycaster.intersectObjects(hitTargets, false);
      if (hits.length > 0) {
        const hitId = hits[0].object.userData.bodyId as string | undefined;
        if (hitId) {
          onSelectBodyRef.current(hitId);
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverCheck < 50) return;
      lastHoverCheck = now;

      const rect = updateMouseNDC(e.clientX, e.clientY);
      raycaster.setFromCamera(_pointerNdc, camera);
      const hits = raycaster.intersectObjects(hitTargets, false);
      if (hits.length > 0) {
        const hitId = hits[0].object.userData.bodyId as string;
        const found = CELESTIAL_BODIES.find((b) => b.id === hitId);
        if (found) {
          renderer.domElement.style.cursor = 'pointer';
          setHoveredBody({
            name: found.name,
            categoryLabel: found.categoryLabel,
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
          });
          return;
        }
      }
      renderer.domElement.style.cursor = 'grab';
      setHoveredBody(null);
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      if (w <= 0 || h <= 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    let frameId = 0;
    let disposed = false;
    let lastTickMs = performance.now();
    let lastTelemetryPushMs = 0;
    const startTimeMs = lastTickMs;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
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

    const tick = () => {
      if (disposed) return;

      const now = performance.now();
      const dt = Math.min(0.1, (now - lastTickMs) / 1000);
      lastTickMs = now;
      const elapsedSec = (now - startTimeMs) / 1000;

      const curSettings = settingsRef.current;

      let simDaysDelta = 0;
      if (curSettings.isPlaying) {
        simDaysDelta = curSettings.daysPerSecond * curSettings.direction * dt;
        simDateMsRef.current += simDaysDelta * 86400000;
      }

      const j2000Days = dateToJ2000Days(simDateMsRef.current);

      sunPhotosphereMat.uniforms.uTime.value = elapsedSec;
      sunCoronaMat.uniforms.uTime.value = elapsedSec;

      if (curSettings.isPlaying) {
        asteroidGroup.rotation.y += simDaysDelta * 0.0038;
      }

      const activeId = selectedIdRef.current;
      let selectedRuntime: PlanetRuntime | undefined;

      for (let i = 0; i < runtimes.length; i++) {
        const rt = runtimes[i];
        rt.lastPos.copy(rt.currentPos);

        const state = computeKeplerianState(
          rt.data,
          j2000Days,
          curSettings.scaleMode,
          rt.currentPos
        );
        rt.rootGroup.position.copy(rt.currentPos);
        rt.distanceAU = state.trueDistanceAU;
        rt.speedKms = state.orbitalSpeedKms;

        const rotDays = rt.data.rotationPeriodHours / 24;
        if (rotDays !== 0) {
          const rawSpin = (simDaysDelta / rotDays) * Math.PI * 2;
          const clampedSpin =
            Math.abs(rawSpin) > 0.35
              ? Math.sign(rawSpin) * 0.35 + dt * 0.6 * Math.sign(rawSpin)
              : rawSpin;
          rt.surfaceMesh.rotation.y += curSettings.isPlaying ? clampedSpin : dt * 0.04;
          if (rt.cloudMesh) {
            rt.cloudMesh.rotation.y += curSettings.isPlaying ? clampedSpin * 1.12 : dt * 0.055;
          }
        }

        for (let mIdx = 0; mIdx < rt.moons.length; mIdx++) {
          const moon = rt.moons[mIdx];
          const moonAngle = (j2000Days / moon.periodDays) * Math.PI * 2;
          moon.pivot.rotation.y = moonAngle;
        }

        if (rt.orbitMaterial) {
          const isTarget = rt.data.id === activeId;
          rt.orbitMaterial.opacity = isTarget ? 0.88 : 0.22;
        }

        if (rt.data.id === activeId) {
          selectedRuntime = rt;
        }
      }

      if (selectedRuntime) {
        _deltaVec3.subVectors(selectedRuntime.currentPos, selectedRuntime.lastPos);
        camera.position.add(_deltaVec3);
        controls.target.add(_deltaVec3);

        if (flyTransitionRef.current.active && flyTransitionRef.current.bodyId === activeId) {
          const bodyRadius = getBodySceneRadius(selectedRuntime.data, curSettings.scaleMode);
          const viewDist =
            selectedRuntime.data.id === 'sun'
              ? curSettings.scaleMode === 'didactic'
                ? 115
                : 68
              : Math.max(bodyRadius * 4.4, 2.2);

          _scratchVec3.copy(selectedRuntime.currentPos);
          if (selectedRuntime.data.id !== 'sun') {
            const dirToSun = _desiredCamPos
              .set(0, 0, 0)
              .sub(selectedRuntime.currentPos)
              .normalize();
            const sideAngle = 0.65;
            const cosA = Math.cos(sideAngle);
            const sinA = Math.sin(sideAngle);
            const ox = dirToSun.x * cosA - dirToSun.z * sinA;
            const oz = dirToSun.x * sinA + dirToSun.z * cosA;
            _desiredCamPos.set(
              selectedRuntime.currentPos.x + ox * viewDist,
              selectedRuntime.currentPos.y + viewDist * 0.36,
              selectedRuntime.currentPos.z + oz * viewDist
            );
          } else {
            _desiredCamPos.set(0, viewDist * 0.56, viewDist * 1.15);
          }

          controls.target.x = THREE.MathUtils.damp(
            controls.target.x,
            selectedRuntime.currentPos.x,
            5.5,
            dt
          );
          controls.target.y = THREE.MathUtils.damp(
            controls.target.y,
            selectedRuntime.currentPos.y,
            5.5,
            dt
          );
          controls.target.z = THREE.MathUtils.damp(
            controls.target.z,
            selectedRuntime.currentPos.z,
            5.5,
            dt
          );

          camera.position.x = THREE.MathUtils.damp(camera.position.x, _desiredCamPos.x, 4.2, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, _desiredCamPos.y, 4.2, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, _desiredCamPos.z, 4.2, dt);

          if (
            camera.position.distanceTo(_desiredCamPos) < 0.08 &&
            controls.target.distanceTo(selectedRuntime.currentPos) < 0.04
          ) {
            flyTransitionRef.current.active = false;
          }
        } else {
          controls.target.lerp(selectedRuntime.currentPos, 0.25);
        }
      }

      controls.update();

      if (curSettings.showLabels && labelsLayerRef.current) {
        const cw = renderer.domElement.clientWidth;
        const ch = renderer.domElement.clientHeight;
        for (let i = 0; i < runtimes.length; i++) {
          const rt = runtimes[i];
          const el = labelRefs.current[rt.data.id];
          if (!el) continue;

          const bodyRadius = getBodySceneRadius(rt.data, curSettings.scaleMode);
          _projVec.copy(rt.currentPos);
          _projVec.y += bodyRadius * 1.35 + (rt.data.id === 'sun' ? 2.5 : 0.6);
          _projVec.project(camera);

          if (_projVec.z > 1 || _projVec.z < -1) {
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
          } else {
            const sx = (_projVec.x * 0.5 + 0.5) * cw;
            const sy = (-_projVec.y * 0.5 + 0.5) * ch;
            el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
            el.style.opacity = '1';
            el.style.pointerEvents = 'auto';
          }
        }
      }

      if (now - lastTelemetryPushMs > 125 && selectedRuntime) {
        lastTelemetryPushMs = now;
        onTelemetryRef.current({
          simDateMs: simDateMsRef.current,
          selectedBodyDistanceAU: selectedRuntime.distanceAU,
          selectedBodySpeedKms: selectedRuntime.speedKms,
        });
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
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);

      resizeObserver.disconnect();
      controls.removeEventListener('start', handleControlsStart);
      controls.dispose();
      window.removeEventListener('resize', onResize);

      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      disposableGeometries.forEach((g) => g.dispose());
      disposableMaterials.forEach((m) => m.dispose());
      disposableTextures.forEach((t) => t.dispose());
      renderer.dispose();

      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#05070B]">
      <div ref={containerRef} className="w-full h-full" />

      <div
        ref={labelsLayerRef}
        className="pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-200"
        style={{ opacity: settings.showLabels ? 1 : 0 }}
      >
        {CELESTIAL_BODIES.map((body) => {
          const isSelected = body.id === selectedBodyId;
          return (
            <button
              key={body.id}
              ref={(el) => {
                labelRefs.current[body.id] = el;
              }}
              type="button"
              onClick={() => onSelectBody(body.id)}
              className={`absolute top-0 left-0 px-2 py-0.5 text-[11px] font-medium tracking-wide whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-400 ${
                isSelected
                  ? 'text-amber-300 bg-[#0B101B]/95 border border-amber-400/50 rounded'
                  : 'text-slate-300/90 hover:text-white bg-[#05070B]/75 border border-white/10 rounded'
              }`}
            >
              {body.name}
            </button>
          );
        })}
      </div>

      {hoveredBody && (
        <div
          className="pointer-events-none absolute z-30 px-2.5 py-1.5 rounded bg-[#0B101B]/95 border border-slate-700/80 text-xs shadow-lg"
          style={{
            left: hoveredBody.x + 14,
            top: hoveredBody.y - 10,
          }}
        >
          <div className="font-medium text-slate-100">{hoveredBody.name}</div>
          <div className="text-[11px] text-slate-400">{hoveredBody.categoryLabel}</div>
        </div>
      )}

      {contextLost && (
        <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#05070B] text-slate-200">
          <div className="max-w-sm border border-slate-800 bg-[#0B101B] p-6 rounded-lg text-center">
            <h2 className="font-display text-lg font-semibold mb-2">
              Contexto 3D interrompido
            </h2>
            <p className="text-sm text-slate-400">
              A GPU suspendeu temporariamente a renderização WebGL. Aguarde a restauração automática ou recarregue a página.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
