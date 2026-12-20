import * as THREE from 'three';

/**
 * Approximate Planckian RGB color from effective blackbody temperature T [K] (1000 K - 40000 K).
 * Based on Tanner Helland / Charity blackbody locus approximation for physically grounded star colors.
 */
export function temperatureToColor(kelvin: number, target = new THREE.Color()): THREE.Color {
  const t = Math.min(40000, Math.max(1000, kelvin)) / 100;
  let r: number;
  let g: number;
  let b: number;

  if (t <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(t) - 161.1195681661;
    b = t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * Math.pow(t - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(t - 60, -0.0755148492);
    b = 255;
  }

  target.setRGB(
    Math.min(1, Math.max(0, r / 255)),
    Math.min(1, Math.max(0, g / 255)),
    Math.min(1, Math.max(0, b / 255)),
    THREE.SRGBColorSpace
  );
  return target;
}

/**
 * Procedural 2D CanvasTexture for rocky asteroid / planetary albedo & roughness maps (zero 404).
 */
export function createProceduralRegolithTexture(
  seedColorHex: string,
  accentHex: string,
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = seedColorHex;
  ctx.fillRect(0, 0, 256, 256);

  // Deterministic pseudo-random craters & dust bands
  let s = 1337;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  for (let i = 0; i < 120; i++) {
    const x = rand() * 256;
    const y = rand() * 256;
    const r = 2 + rand() * 14;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = i % 3 === 0 ? accentHex : 'rgba(15, 23, 42, 0.25)';
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

/**
 * Procedural Stellar Photosphere Shader (granulation turbulence + limb darkening).
 */
export function createStellarShaderMaterial(tempK: number): THREE.ShaderMaterial {
  const baseColor = temperatureToColor(tempK);
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: baseColor.clone() },
      uActivity: { value: 0.45 },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vPosition;
      varying vec3 vViewDir;
      void main() {
        vPosition = position;
        vNormal = normalize(normalMatrix * normal);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uActivity;
      varying vec3 vNormal;
      varying vec3 vPosition;
      varying vec3 vViewDir;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }

      float noise(vec3 x) {
        vec3 i = floor(x);
        vec3 f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
              mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
          mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
              mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
      }

      void main() {
        vec3 p = normalize(vPosition) * 6.5 + vec3(uTime * 0.18, -uTime * 0.12, uTime * 0.1);
        float n = noise(p) * 0.6 + noise(p * 2.3) * 0.3 + noise(p * 5.1) * 0.1;
        float mu = max(0.0, dot(normalize(vNormal), normalize(vViewDir)));
        // Eddington linear limb darkening I(mu) = I0 * (1 - u*(1 - mu))
        float limb = 0.42 + 0.58 * pow(mu, 0.65);
        vec3 hotSpot = mix(uColor * 0.65, uColor * 1.45 + vec3(0.15), n);
        vec3 rimGlow = uColor * pow(1.0 - mu, 3.0) * uActivity;
        gl_FragColor = vec4(hotSpot * limb + rimGlow, 1.0);
      }
    `,
  });
}

/**
 * Relativistic Accretion Disk Shader with Shakura-Sunyaev radial temperature gradient
 * and relativistic Doppler beaming asymmetry (approaching side brighter/bluer).
 */
export function createAccretionDiskMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uSpin: { value: 0.9 },
      uIscoNorm: { value: 0.25 },
      uMdot: { value: 0.1 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vLocalPos;
      void main() {
        vUv = uv;
        vLocalPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uSpin;
      uniform float uIscoNorm;
      uniform float uMdot;
      varying vec2 vUv;
      varying vec3 vLocalPos;

      void main() {
        float r = length(vLocalPos.xy);
        float rMin = max(0.12, uIscoNorm);
        float rMax = 0.52;
        if (r < rMin || r > rMax) discard;

        float rNorm = (r - rMin) / (rMax - rMin);
        float angle = atan(vLocalPos.y, vLocalPos.x);

        // Keplerian differential angular shear omega ~ r^(-1.5)
        float shear = angle + uTime * (0.8 + uSpin * 1.4) / pow(max(0.15, r), 1.35);
        float spiral = 0.55 + 0.45 * sin(shear * 3.0 + r * 28.0) * cos(shear * 2.0 - r * 16.0);

        // Shakura-Sunyaev temperature decay T ~ r^(-3/4) * (1 - sqrt(r_in/r))^(1/4)
        float innerDrop = pow(max(0.0, 1.0 - sqrt(rMin / max(r, rMin + 0.001))), 0.25);
        float tempProfile = pow(rMin / r, 0.75) * innerDrop;

        // Relativistic Doppler beaming: approaching (-x) side boosted
        float doppler = 1.0 + 0.48 * (0.4 + 0.6 * uSpin) * (-vLocalPos.x / max(0.05, r));

        vec3 hotInner = vec3(0.75, 0.92, 1.0);
        vec3 warmMid = vec3(1.0, 0.58, 0.18);
        vec3 coolOuter = vec3(0.65, 0.14, 0.08);
        vec3 col = mix(coolOuter, warmMid, smoothstep(0.0, 0.55, tempProfile));
        col = mix(col, hotInner, smoothstep(0.45, 0.95, tempProfile));

        float fadeEdge = smoothstep(0.0, 0.08, rNorm) * (1.0 - smoothstep(0.75, 1.0, rNorm));
        float intensity = (0.35 + 1.4 * uMdot) * (0.5 + 0.7 * spiral) * doppler * fadeEdge;
        gl_FragColor = vec4(col * intensity, clamp(intensity * 0.9, 0.0, 0.95));
      }
    `,
  });
}

/**
 * Spherical CMB Acoustic Anisotropy / Ionization Shell Shader.
 */
export function createCmbAnisotropyMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 0.42 },
    },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uOpacity;
      varying vec3 vDir;

      void main() {
        float theta = acos(clamp(vDir.y, -1.0, 1.0));
        float phi = atan(vDir.z, vDir.x);
        // Superposition of spherical harmonic-like multipoles (l ~ 6, 12, 24)
        float m1 = sin(6.0 * theta + 0.4 * cos(5.0 * phi)) * cos(5.0 * phi + 0.1 * uTime);
        float m2 = sin(13.0 * theta - 2.0 * phi) * cos(11.0 * phi);
        float m3 = cos(23.0 * vDir.x + 19.0 * vDir.y - 21.0 * vDir.z);
        float deltaT = 0.45 * m1 + 0.35 * m2 + 0.2 * m3;

        vec3 cold = vec3(0.08, 0.25, 0.75);
        vec3 mid = vec3(0.18, 0.68, 0.75);
        vec3 hot = vec3(0.95, 0.42, 0.16);
        vec3 col = deltaT < 0.0
          ? mix(mid, cold, clamp(-deltaT, 0.0, 1.0))
          : mix(mid, hot, clamp(deltaT, 0.0, 1.0));
        gl_FragColor = vec4(col, uOpacity);
      }
    `,
  });
}
