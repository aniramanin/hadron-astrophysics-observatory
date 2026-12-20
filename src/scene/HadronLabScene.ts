import * as THREE from 'three';
import * as xb from 'xrblocks';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { SimulationModuleId, SimulationOutput } from '../types.ts';
import { SIMULATION_MODULES, getDefaultParams } from '../engine/physicsRegistry.ts';
import { solveKeplerEquation } from '../engine/physics/planetaryPhysics.ts';
import {
  createCmbAnisotropyMaterial,
  createProceduralRegolithTexture,
  createStellarShaderMaterial,
  temperatureToColor,
} from './astroShaders.ts';

// Module-scope scratch math helpers (zero GC inside update loop)
const _v1 = new THREE.Vector3();
const _m4 = new THREE.Matrix4();
const _q1 = new THREE.Quaternion();
const _c1 = new THREE.Color();

export class HadronLabScene extends xb.Script {
  private activeModule: SimulationModuleId = SimulationModuleId.COSMOLOGY;
  private params: Record<string, Record<string, number>> = {};
  private lastOutput: SimulationOutput | null = null;
  private onStateChange?: (moduleId: SimulationModuleId, output: SimulationOutput) => void;

  // Scene & Observatory Lighting Rig
  private labRoot = new THREE.Group();
  private starfieldMesh: THREE.InstancedMesh | null = null;
  private rigGroup = new THREE.Group();
  private disposables: Array<{ dispose: () => void }> = [];

  // Module-specific dynamic references for 60fps simulation animation
  private stellarMat: THREE.ShaderMaterial | null = null;
  private cmbMat: THREE.ShaderMaterial | null = null;

  private galacticStars: THREE.InstancedMesh | null = null;
  private galacticRadii: Float32Array = new Float32Array(0);
  private galacticAngles: Float32Array = new Float32Array(0);
  private galacticSpeeds: Float32Array = new Float32Array(0);
  private galacticHeights: Float32Array = new Float32Array(0);

  private cosmosGrid: THREE.Group | null = null;
  private cosmosGalaxies: THREE.InstancedMesh | null = null;
  private cosmosBasePositions: Float32Array = new Float32Array(0);

  private planetGroup: THREE.Group | null = null;
  private planetOrbitParams = { a: 0.42, e: 0.0167, speed: 0.7 };
  private planetPhase = 0;

  private neoBodyGroup: THREE.Group | null = null;
  private neoEarthGroup: THREE.Group | null = null;
  private neoOrbitParams = { a: 0.42, e: 0.42, incRad: 0.2 };
  private neoPhase = 0;
  private earthPhase = 0;

  // Camera Orbit Controls for Universe Exploration
  private controls: OrbitControls | null = null;

  private elapsed = 0;
  private isSoftwareGl = false;

  constructor(
    onStateChange?: (moduleId: SimulationModuleId, output: SimulationOutput) => void
  ) {
    super();
    this.onStateChange = onStateChange;
    for (const key of Object.keys(SIMULATION_MODULES)) {
      this.params[key] = getDefaultParams(key as SimulationModuleId);
    }
  }

  init() {
    this.detectSoftwareWebGL();
    this.configureRendererAndEnvironment();
    this.setupLightingAndStarfield();

    this.labRoot.name = 'Astrophysics Specimen Rig';
    this.labRoot.position.set(0, 1.38, -1.55);
    this.labRoot.add(this.rigGroup);
    this.add(this.labRoot);

    this.setupCameraAndControls();
    this.setActiveModule(this.activeModule);
  }

  private detectSoftwareWebGL() {
    try {
      const gl = document.createElement('canvas').getContext('webgl2');
      if (!gl) {
        this.isSoftwareGl = true;
        return;
      }
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      this.isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      this.isSoftwareGl = false;
    }
  }

  private configureRendererAndEnvironment() {
    const renderer = xb.core?.renderer;
    const scene = xb.core?.scene;
    if (renderer && renderer instanceof THREE.WebGLRenderer) {
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
      renderer.setPixelRatio(
        this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
      );
    }
    if (scene) {
      scene.background = new THREE.Color(0x000000);
      scene.environment = null;
      scene.fog = new THREE.FogExp2(0x000000, 0.025);
    }
  }

  private setupCameraAndControls() {
    const camera = xb.core?.camera;
    const renderer = xb.core?.renderer;
    if (camera instanceof THREE.PerspectiveCamera) {
      camera.fov = 52;
      camera.position.set(0, 1.56, -0.25);
      camera.lookAt(this.labRoot.position);
      camera.updateProjectionMatrix();
    }
    if (camera && renderer?.domElement) {
      this.controls = new OrbitControls(camera, renderer.domElement);
      this.controls.target.copy(this.labRoot.position);
      this.controls.enableDamping = true;
      this.controls.dampingFactor = 0.06;
      this.controls.enablePan = true;
      this.controls.minDistance = 0.45;
      this.controls.maxDistance = 6.5;
      this.controls.update();
    }
  }

  private setupLightingAndStarfield() {
    // Cool cosmic fill + warm key directional light
    const hemi = new THREE.HemisphereLight(0xd1fae5, 0x050908, 1.6);
    this.add(hemi);

    const key = new THREE.DirectionalLight(0xfff1e0, 2.5);
    key.position.set(2.5, 4.0, 2.2);
    this.add(key);

    const rim = new THREE.DirectionalLight(0x11c4a0, 1.2);
    rim.position.set(-3.0, -1.5, -2.5);
    this.add(rim);

    // Instanced deep-sky Planck starfield (900 stars, zero-GC instancing)
    const starCount = 900;
    const starGeo = new THREE.IcosahedronGeometry(0.016, 0);
    const starMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const stars = new THREE.InstancedMesh(starGeo, starMat, starCount);
    stars.xb = { pointerEvents: 'none' };

    let seed = 42;
    const rand = () => {
      seed = (seed * 48271) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < starCount; i++) {
      const u = rand() * 2 - 1;
      const theta = rand() * Math.PI * 2;
      const rad = 6 + rand() * 20;
      const s = Math.sqrt(Math.max(0, 1 - u * u));
      _v1.set(rad * s * Math.cos(theta), rad * u + 1.38, rad * s * Math.sin(theta) - 1.55);
      const scale = 0.45 + rand() * 1.45;
      _m4.makeTranslation(_v1.x, _v1.y, _v1.z).scale(_v1.set(scale, scale, scale));
      stars.setMatrixAt(i, _m4);
      const temp = 3000 + rand() * 15000;
      temperatureToColor(temp, _c1);
      stars.setColorAt(i, _c1);
    }
    stars.instanceMatrix.needsUpdate = true;
    if (stars.instanceColor) stars.instanceColor.needsUpdate = true;
    stars.computeBoundingSphere();

    this.starfieldMesh = stars;
    this.disposables.push(starGeo, starMat);
    this.add(stars);
  }


  public getActiveModule(): SimulationModuleId {
    return this.activeModule;
  }

  public getModuleParams(moduleId: SimulationModuleId): Record<string, number> {
    return { ...(this.params[moduleId] ?? getDefaultParams(moduleId)) };
  }

  public getLastOutput(): SimulationOutput | null {
    return this.lastOutput;
  }

  public setActiveModule(moduleId: SimulationModuleId): SimulationOutput | null {
    const simId = SIMULATION_MODULES[moduleId]
      ? moduleId
      : this.activeModule;
    this.activeModule = simId;
    const cfg = SIMULATION_MODULES[simId];
    if (!cfg) return null;

    const output = cfg.compute(this.params[simId]);
    this.lastOutput = output;
    this.rebuildRig(simId, this.params[simId], output);
    this.onStateChange?.(simId, output);
    return output;
  }

  public setViewportSuppressed(suppressed: boolean): void {
    this.labRoot.visible = !suppressed;
    if (this.controls) {
      this.controls.enabled = !suppressed;
    }
  }

  public updateModuleParam(
    moduleId: SimulationModuleId,
    paramId: string,
    value: number
  ): SimulationOutput | null {
    if (!this.params[moduleId]) {
      this.params[moduleId] = getDefaultParams(moduleId);
    }
    this.params[moduleId][paramId] = value;
    if (moduleId === this.activeModule) {
      return this.setActiveModule(moduleId);
    }
    const cfg = SIMULATION_MODULES[moduleId];
    return cfg ? cfg.compute(this.params[moduleId]) : null;
  }

  public applyPreset(
    moduleId: SimulationModuleId,
    presetParams: Record<string, number>
  ): SimulationOutput | null {
    this.params[moduleId] = { ...presetParams };
    return this.setActiveModule(moduleId);
  }


  private clearRig() {
    this.stellarMat = null;
    this.cmbMat = null;
    this.galacticStars = null;
    this.cosmosGrid = null;
    this.cosmosGalaxies = null;
    this.planetGroup = null;
    this.neoBodyGroup = null;
    this.neoEarthGroup = null;

    this.rigGroup.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      if (mesh.material) {
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material.dispose();
        }
      }
    });
    this.rigGroup.clear();
  }

  private rebuildRig(
    moduleId: SimulationModuleId,
    params: Record<string, number>,
    output: SimulationOutput
  ) {
    this.clearRig();

    if (
      moduleId === SimulationModuleId.BLACK_HOLE ||
      moduleId === SimulationModuleId.STELLAR ||
      moduleId === SimulationModuleId.TELESCOPE ||
      moduleId === SimulationModuleId.PLANETARY
    ) {
      this.labRoot.visible = false;
      if (this.controls) this.controls.enabled = false;
      return;
    }

    this.labRoot.visible = true;
    if (this.controls) this.controls.enabled = true;

    switch (moduleId) {
      case SimulationModuleId.COSMOLOGY:
        this.buildCosmologyRig(params);
        break;
      case SimulationModuleId.GALACTIC:
        this.buildGalacticRig(params);
        break;
      case SimulationModuleId.ISM:
        this.buildIsmRig(params);
        break;
      case SimulationModuleId.NEO:
        this.buildNeoRig(params);
        break;
      default:
        this.buildStellarRig(params, output);
        break;
    }
  }

  private buildStellarRig(
    params: Record<string, number>,
    output: SimulationOutput
  ) {
    const teff = output.quantities.find((q) => q.id === 'Teff')?.siValue ?? 5772;
    const rSolar = output.quantities.find((q) => q.id === 'R')?.astroValue ?? 1.0;
    const visualR = THREE.MathUtils.clamp(0.18 + Math.log10(1 + rSolar) * 0.14, 0.16, 0.42);
    const starColor = temperatureToColor(teff);

    // 1. Convective Photosphere
    this.stellarMat = createStellarShaderMaterial(teff);
    const photo = new THREE.Mesh(
      new THREE.SphereGeometry(visualR, 48, 48),
      this.stellarMat
    );
    this.rigGroup.add(photo);

    // 2. Radiative / Fusion Core Marker
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(visualR * 0.28, 24, 24),
      new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.45 })
    );
    this.rigGroup.add(core);

    // 3. Hydrostatic Equilibrium Shell Wireframe
    const hydroShell = new THREE.Mesh(
      new THREE.SphereGeometry(visualR * 1.12, 24, 16),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        wireframe: true,
        transparent: true,
        opacity: 0.16,
      })
    );
    this.rigGroup.add(hydroShell);

    // 4. Chromospheric Corona Halo
    const corona = new THREE.Mesh(
      new THREE.SphereGeometry(visualR * 1.24, 32, 32),
      new THREE.MeshBasicMaterial({
        color: starColor,
        transparent: true,
        opacity: 0.14,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.rigGroup.add(corona);

    // 5-7. Magnetic Dipole Flux Loops (TubeGeometry)
    const loopMat = new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: starColor,
      emissiveIntensity: 0.6,
      roughness: 0.35,
      metalness: 0.4,
      transparent: true,
      opacity: 0.65,
    });
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2;
      const pts: THREE.Vector3[] = [];
      for (let t = 0; t <= 16; t++) {
        const theta = (t / 16) * Math.PI;
        const r = visualR * (0.95 + 0.52 * Math.pow(Math.sin(theta), 2));
        pts.push(
          new THREE.Vector3(
            r * Math.sin(theta) * Math.cos(ang),
            r * Math.cos(theta),
            r * Math.sin(theta) * Math.sin(ang)
          )
        );
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.005, 8, false), loopMat);
      this.rigGroup.add(tube);
    }

    // 8. Equatorial Caliper Ring
    const caliper = new THREE.Mesh(
      new THREE.TorusGeometry(visualR * 1.32, 0.004, 10, 64),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.85, roughness: 0.25 })
    );
    caliper.rotation.x = Math.PI / 2;
    this.rigGroup.add(caliper);

    // Suppress unused warning
    void params;
  }

  private buildCosmologyRig(params: Record<string, number>) {
    // 1. CMB Last-Scattering Spherical Harmonic Shell
    this.cmbMat = createCmbAnisotropyMaterial();
    const cmbSphere = new THREE.Mesh(new THREE.SphereGeometry(0.52, 48, 32), this.cmbMat);
    this.rigGroup.add(cmbSphere);

    // 2. Comoving FLRW Coordinate Lattice
    const lattice = new THREE.Group();
    const boxWire = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(0.62, 0.62, 0.62)),
      new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.35 })
    );
    lattice.add(boxWire);
    this.cosmosGrid = lattice;
    this.rigGroup.add(lattice);

    // 3. Instanced Hubble-Flow Galaxies (96 clusters)
    const count = 96;
    const galGeo = new THREE.OctahedronGeometry(0.012, 1);
    const galMat = new THREE.MeshStandardMaterial({
      color: 0x93c5fd,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.6,
      roughness: 0.3,
    });
    const inst = new THREE.InstancedMesh(galGeo, galMat, count);
    this.cosmosBasePositions = new Float32Array(count * 3);

    let seed = 901;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < count; i++) {
      const px = (rand() - 0.5) * 0.55;
      const py = (rand() - 0.5) * 0.55;
      const pz = (rand() - 0.5) * 0.55;
      this.cosmosBasePositions[i * 3] = px;
      this.cosmosBasePositions[i * 3 + 1] = py;
      this.cosmosBasePositions[i * 3 + 2] = pz;
      _m4.makeTranslation(px, py, pz);
      inst.setMatrixAt(i, _m4);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    this.cosmosGalaxies = inst;
    this.rigGroup.add(inst);

    // 4. Redshift Horizon Ring scaled by target z
    const zScale = THREE.MathUtils.clamp(0.18 + (params.redshiftZ ?? 1.5) * 0.025, 0.18, 0.48);
    const zRing = new THREE.Mesh(
      new THREE.TorusGeometry(zScale, 0.004, 8, 64),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b })
    );
    zRing.rotation.x = Math.PI / 2;
    this.rigGroup.add(zRing);
  }

  private buildGalacticRig(params: Record<string, number>) {
    const mHalo = params.haloVirialMass12 ?? 1.3;
    const mDisk = params.diskMass10 ?? 6.0;
    const rdKpc = params.diskScaleKpc ?? 3.0;

    // 1. Hernquist Central Bulge
    const bulge = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 24, 24),
      new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.75,
        roughness: 0.4,
      })
    );
    bulge.scale.set(1.2, 0.75, 1.2);
    this.rigGroup.add(bulge);

    // 2. NFW Dark Matter Halo Translucent Envelope
    const haloRadius = THREE.MathUtils.clamp(0.32 + mHalo * 0.05, 0.3, 0.54);
    const haloMesh = new THREE.Mesh(
      new THREE.SphereGeometry(haloRadius, 28, 20),
      new THREE.MeshBasicMaterial({
        color: 0x8b5cf6,
        wireframe: true,
        transparent: true,
        opacity: 0.14,
      })
    );
    this.rigGroup.add(haloMesh);

    // 3. Instanced Rotating Disk Stars (360 particles obeying differential v_c(r))
    const nStars = 360;
    const starGeo = new THREE.SphereGeometry(0.006, 6, 6);
    const starMat = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });
    const inst = new THREE.InstancedMesh(starGeo, starMat, nStars);

    this.galacticRadii = new Float32Array(nStars);
    this.galacticAngles = new Float32Array(nStars);
    this.galacticSpeeds = new Float32Array(nStars);
    this.galacticHeights = new Float32Array(nStars);

    let seed = 77;
    const rand = () => {
      seed = (seed * 48271) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    for (let i = 0; i < nStars; i++) {
      const arm = i % 2;
      const r = 0.06 + Math.pow(rand(), 0.75) * 0.38;
      const spiralBase = arm * Math.PI + r * 8.5 + (rand() - 0.5) * 0.65;
      const y = (rand() - 0.5) * 0.025 * Math.exp(-r * 4);
      // Angular speed omega = v_c(r) / r (NFW keeps v_c ~ flat instead of r^-0.5 Keplerian drop)
      const vcFlat = 0.25 + 0.15 * Math.sqrt(mHalo + mDisk * 0.05) * (1 - Math.exp(-r / (rdKpc * 0.04)));
      this.galacticRadii[i] = r;
      this.galacticAngles[i] = spiralBase;
      this.galacticSpeeds[i] = vcFlat / Math.max(0.06, r);
      this.galacticHeights[i] = y;

      _m4.makeTranslation(r * Math.cos(spiralBase), y, r * Math.sin(spiralBase));
      inst.setMatrixAt(i, _m4);
      _c1.setHSL(0.56 - r * 0.35, 0.85, 0.65);
      inst.setColorAt(i, _c1);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();

    this.galacticStars = inst;
    this.rigGroup.add(inst);
  }

  private buildPlanetaryRig(
    params: Record<string, number>,
    output: SimulationOutput
  ) {
    const a_AU = params.semiMajorAU ?? 1.0;
    const e = params.eccentricity ?? 0.0167;
    const mStar = params.starMassSolar ?? 1.0;
    const visualA = 0.36;
    this.planetOrbitParams = {
      a: visualA,
      e,
      speed: THREE.MathUtils.clamp(0.75 / Math.pow(a_AU, 0.75), 0.2, 2.2),
    };

    // 1. Host Star
    this.stellarMat = createStellarShaderMaterial(4200 + mStar * 1500);
    const star = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 32, 32),
      this.stellarMat
    );
    this.rigGroup.add(star);

    // 2. Keplerian Elliptical Orbit Path
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 128; i++) {
      const M = (i / 128) * Math.PI * 2;
      const E = solveKeplerEquation(M, e);
      const x = visualA * (Math.cos(E) - e);
      const z = visualA * Math.sqrt(1 - e * e) * Math.sin(E);
      pts.push(new THREE.Vector3(x, 0, z));
    }
    const orbitLine = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: 0x38bdf8 })
    );
    this.rigGroup.add(orbitLine);

    // 3. Habitable Zone Reference Annulus
    const hzInner = output.quantities.find((q) => q.id === 'hz')?.astroValue ?? 0.95;
    const scaleRatio = visualA / Math.max(0.02, a_AU);
    const hzR = THREE.MathUtils.clamp(hzInner * scaleRatio, 0.1, 0.55);
    const hzRing = new THREE.Mesh(
      new THREE.RingGeometry(hzR * 0.92, hzR * 1.25, 64),
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    hzRing.rotation.x = -Math.PI / 2;
    this.rigGroup.add(hzRing);

    // 4. Composite Planet + Atmosphere + Axial Spin Ring
    const planetRoot = new THREE.Group();
    const regolithTex = createProceduralRegolithTexture('#1d4ed8', '#38bdf8');
    const pRadius = THREE.MathUtils.clamp(0.02 + (params.planetRadiusEarth ?? 1) * 0.003, 0.02, 0.055);
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(pRadius, 28, 28),
      new THREE.MeshStandardMaterial({
        map: regolithTex,
        roughness: 0.55,
        metalness: 0.15,
      })
    );
    const atmo = new THREE.Mesh(
      new THREE.SphereGeometry(pRadius * 1.18, 24, 24),
      new THREE.MeshBasicMaterial({
        color: 0x60a5fa,
        transparent: true,
        opacity: 0.25,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const eqRing = new THREE.Mesh(
      new THREE.TorusGeometry(pRadius * 1.45, 0.002, 8, 32),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.4, metalness: 0.6 })
    );
    eqRing.rotation.x = Math.PI / 2 - 0.35;
    planetRoot.add(body, atmo, eqRing);
    this.planetGroup = planetRoot;
    this.rigGroup.add(planetRoot);
  }

  private buildIsmRig(params: Record<string, number>) {
    const T_K = params.gasTempK ?? 8500;
    const tau0 = params.opticalDepthMax ?? 1.2;

    // 1. Central Ionizing O/B Star
    this.stellarMat = createStellarShaderMaterial(Math.max(12000, T_K * 2.5));
    const star = new THREE.Mesh(new THREE.SphereGeometry(0.055, 24, 24), this.stellarMat);
    this.rigGroup.add(star);

    // 2. Strömgren H II Ionization Front Shell
    const hII = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 36, 36),
      new THREE.MeshBasicMaterial({
        color: T_K > 3000 ? 0x38bdf8 : 0x6366f1,
        transparent: true,
        opacity: 0.18,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    this.rigGroup.add(hII);

    // 3. Outer Hα / [O III] Radiative Shell
    const outerShell = new THREE.Mesh(
      new THREE.SphereGeometry(0.41, 32, 24),
      new THREE.MeshBasicMaterial({
        color: 0xf43f5e,
        wireframe: true,
        transparent: true,
        opacity: 0.15,
      })
    );
    this.rigGroup.add(outerShell);

    // 4. Molecular Dust Clumps (InstancedMesh)
    const nClumps = 160;
    const clumpGeo = new THREE.DodecahedronGeometry(0.022, 1);
    const clumpMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.85,
      metalness: 0.05,
      transparent: true,
      opacity: THREE.MathUtils.clamp(0.3 + tau0 * 0.1, 0.3, 0.9),
    });
    const inst = new THREE.InstancedMesh(clumpGeo, clumpMat, nClumps);
    let seed = 313;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
    for (let i = 0; i < nClumps; i++) {
      const r = 0.22 + rand() * 0.28;
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(2 * rand() - 1);
      _v1.set(
        r * Math.sin(phi) * Math.cos(theta),
        r * Math.cos(phi) * 0.65,
        r * Math.sin(phi) * Math.sin(theta)
      );
      const s = 0.6 + rand() * 1.1;
      _m4.makeTranslation(_v1.x, _v1.y, _v1.z).scale(_v1.set(s, s * 0.7, s));
      inst.setMatrixAt(i, _m4);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    this.rigGroup.add(inst);
  }

  private buildNeoRig(params: Record<string, number>) {
    const a_AU = params.semiMajorAU ?? 1.45;
    const e = params.eccentricity ?? 0.42;
    const incDeg = params.inclinationDeg ?? 12;
    const incRad = THREE.MathUtils.degToRad(incDeg);
    const scale = 0.28;
    this.neoOrbitParams = { a: a_AU * scale, e, incRad };

    // 1. Sun Focus
    const sun = new THREE.Mesh(
      new THREE.SphereGeometry(0.05, 24, 24),
      new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
    );
    this.rigGroup.add(sun);

    // 2. Earth Reference Orbit (1 AU)
    const ePts: THREE.Vector3[] = [];
    for (let i = 0; i <= 96; i++) {
      const th = (i / 96) * Math.PI * 2;
      ePts.push(new THREE.Vector3(scale * Math.cos(th), 0, scale * Math.sin(th)));
    }
    this.rigGroup.add(
      new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints(ePts),
        new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65 })
      )
    );

    // 3. Earth Marker Group
    const earthGrp = new THREE.Group();
    const earthBody = new THREE.Mesh(
      new THREE.SphereGeometry(0.022, 20, 20),
      new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.5, metalness: 0.1 })
    );
    const earthAtmo = new THREE.Mesh(
      new THREE.SphereGeometry(0.026, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0x60a5fa, transparent: true, opacity: 0.3 })
    );
    earthGrp.add(earthBody, earthAtmo);
    this.neoEarthGroup = earthGrp;
    this.rigGroup.add(earthGrp);

    // 4. Inclined NEO Orbit Line
    const neoPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 128; i++) {
      const M = (i / 128) * Math.PI * 2;
      const E = solveKeplerEquation(M, e);
      const x = a_AU * scale * (Math.cos(E) - e);
      const zFlat = a_AU * scale * Math.sqrt(1 - e * e) * Math.sin(E);
      const y = zFlat * Math.sin(incRad);
      const z = zFlat * Math.cos(incRad);
      neoPts.push(new THREE.Vector3(x, y, z));
    }
    this.rigGroup.add(
      new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints(neoPts),
        new THREE.LineBasicMaterial({ color: 0xf43f5e })
      )
    );

    // 5. Composite Irregular Impactor + Dust Coma + Ion Tail
    const neoGrp = new THREE.Group();
    const regTex = createProceduralRegolithTexture('#64748b', '#a1a1a1');
    const rockGeo = new THREE.IcosahedronGeometry(0.026, 2);
    const posAttr = rockGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vy = posAttr.getY(i);
      const vz = posAttr.getZ(i);
      const warp = 1 + 0.18 * Math.sin(vx * 90 + vy * 70) * Math.cos(vz * 80);
      posAttr.setXYZ(i, vx * warp, vy * warp * 0.78, vz * warp);
    }
    rockGeo.computeVertexNormals();
    const rock = new THREE.Mesh(
      rockGeo,
      new THREE.MeshStandardMaterial({ map: regTex, roughness: 0.85, metalness: 0.2 })
    );
    const coma = new THREE.Mesh(
      new THREE.SphereGeometry(0.04, 16, 16),
      new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: e > 0.55 ? 0.28 : 0.08,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    neoGrp.add(rock, coma);
    this.neoBodyGroup = neoGrp;
    this.rigGroup.add(neoGrp);
  }

  update() {
    const dt = Math.min(0.05, xb.getDeltaTime() || 0.016);
    this.elapsed += dt;

    if (this.stellarMat) {
      this.stellarMat.uniforms.uTime.value = this.elapsed;
    }
    if (this.cmbMat) {
      this.cmbMat.uniforms.uTime.value = this.elapsed;
    }

    // Galactic differential rotation animation
    if (this.galacticStars) {
      const n = this.galacticRadii.length;
      for (let i = 0; i < n; i++) {
        this.galacticAngles[i] += this.galacticSpeeds[i] * dt * 0.25;
        const r = this.galacticRadii[i];
        const a = this.galacticAngles[i];
        _m4.makeTranslation(r * Math.cos(a), this.galacticHeights[i], r * Math.sin(a));
        this.galacticStars.setMatrixAt(i, _m4);
      }
      this.galacticStars.instanceMatrix.needsUpdate = true;
    }

    // Cosmology Hubble-flow expansion pulse
    if (this.cosmosGrid && this.cosmosGalaxies && this.cosmosBasePositions.length > 0) {
      const aFactor = 0.75 + 0.35 * ((this.elapsed * 0.14) % 1.0);
      this.cosmosGrid.scale.setScalar(aFactor);
      const count = this.cosmosBasePositions.length / 3;
      for (let i = 0; i < count; i++) {
        _m4.makeTranslation(
          this.cosmosBasePositions[i * 3] * aFactor,
          this.cosmosBasePositions[i * 3 + 1] * aFactor,
          this.cosmosBasePositions[i * 3 + 2] * aFactor
        );
        this.cosmosGalaxies.setMatrixAt(i, _m4);
      }
      this.cosmosGalaxies.instanceMatrix.needsUpdate = true;
    }

    // Planetary Keplerian orbit motion
    if (this.planetGroup) {
      this.planetPhase = (this.planetPhase + dt * this.planetOrbitParams.speed) % (Math.PI * 2);
      const E = solveKeplerEquation(this.planetPhase, this.planetOrbitParams.e);
      const px = this.planetOrbitParams.a * (Math.cos(E) - this.planetOrbitParams.e);
      const pz =
        this.planetOrbitParams.a *
        Math.sqrt(1 - this.planetOrbitParams.e * this.planetOrbitParams.e) *
        Math.sin(E);
      this.planetGroup.position.set(px, 0, pz);
      this.planetGroup.rotation.y += dt * 1.1;
    }

    // NEO & Earth motion
    if (this.neoBodyGroup && this.neoEarthGroup) {
      this.earthPhase = (this.earthPhase + dt * 0.65) % (Math.PI * 2);
      this.neoPhase = (this.neoPhase + dt * 0.48) % (Math.PI * 2);
      this.neoEarthGroup.position.set(0.28 * Math.cos(this.earthPhase), 0, 0.28 * Math.sin(this.earthPhase));

      const E = solveKeplerEquation(this.neoPhase, this.neoOrbitParams.e);
      const x = this.neoOrbitParams.a * (Math.cos(E) - this.neoOrbitParams.e);
      const zFlat =
        this.neoOrbitParams.a *
        Math.sqrt(1 - this.neoOrbitParams.e * this.neoOrbitParams.e) *
        Math.sin(E);
      this.neoBodyGroup.position.set(
        x,
        zFlat * Math.sin(this.neoOrbitParams.incRad),
        zFlat * Math.cos(this.neoOrbitParams.incRad)
      );
      this.neoBodyGroup.rotation.x += dt * 1.4;
      this.neoBodyGroup.rotation.y += dt * 0.9;
    }

    if (this.controls) {
      this.controls.update();
    }
    this.rigGroup.rotation.y += dt * 0.08;
    void _q1;
  }

  dispose() {
    this.controls?.dispose();
    this.controls = null;
    this.clearRig();
    if (this.starfieldMesh) {
      this.starfieldMesh.geometry.dispose();
      (this.starfieldMesh.material as THREE.Material).dispose();
    }
    for (const d of this.disposables) d.dispose();
    this.disposables = [];
  }
}
