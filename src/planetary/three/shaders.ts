import * as THREE from 'three';

const NOISE_GLSL = `
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i  = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289(i);
  vec4 p = permute(permute(permute(
             i.z + vec4(0.0, i1.z, i2.z, 1.0))
           + i.y + vec4(0.0, i1.y, i2.y, 1.0))
           + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}

float fbm(vec3 p) {
  float val = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 5; i++) {
    val += amp * snoise(p);
    p *= 2.05;
    amp *= 0.5;
  }
  return val;
}
`;

export function createSunPhotosphereMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vLocalPos;
      varying vec3 vWorldPos;

      void main() {
        vLocalPos = normalize(position);
        vNormal = normalize(mat3(modelMatrix) * normal);
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec3 vNormal;
      varying vec3 vLocalPos;
      varying vec3 vWorldPos;

      ${NOISE_GLSL}

      void main() {
        vec3 p = vLocalPos * 3.8;
        float t = uTime * 0.08;

        float n1 = fbm(p + vec3(t, -t * 0.6, t * 0.4));
        float n2 = fbm(p * 2.6 - vec3(t * 1.4, t * 0.8, -t));
        float granulation = clamp(0.5 + 0.5 * (n1 * 0.65 + n2 * 0.35), 0.0, 1.0);

        float spotNoise = snoise(vLocalPos * 2.4 + vec3(0.0, t * 0.2, 0.0));
        float latBand = exp(-pow((abs(vLocalPos.y) - 0.25) * 4.5, 2.0));
        float sunspots = smoothstep(0.54, 0.72, spotNoise * (0.65 + 0.35 * latBand));

        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float ndotv = clamp(dot(normalize(vNormal), viewDir), 0.0, 1.0);
        float limb = pow(ndotv, 0.48);

        vec3 coreWhite = vec3(1.0, 0.97, 0.86);
        vec3 midGold = vec3(1.0, 0.66, 0.14);
        vec3 deepOrange = vec3(0.82, 0.24, 0.04);
        vec3 umbra = vec3(0.28, 0.06, 0.01);

        vec3 baseCol = mix(deepOrange, midGold, smoothstep(0.18, 0.62, granulation));
        baseCol = mix(baseCol, coreWhite, smoothstep(0.62, 0.94, granulation));
        baseCol = mix(baseCol, umbra, sunspots * 0.82);

        vec3 finalCol = baseCol * mix(0.45, 1.35, limb);
        float rimFlare = pow(1.0 - ndotv, 3.2) * 0.55;
        finalCol += vec3(1.0, 0.48, 0.12) * rimFlare;

        gl_FragColor = vec4(finalCol, 1.0);
      }
    `,
    toneMapped: true,
  });
}

export function createSunCoronaMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColorInner: { value: new THREE.Color('#FDB813') },
      uColorOuter: { value: new THREE.Color('#EA580C') },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      void main() {
        vNormal = normalize(mat3(modelMatrix) * normal);
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColorInner;
      uniform vec3 uColorOuter;
      varying vec3 vNormal;
      varying vec3 vWorldPos;

      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float ndotv = clamp(dot(-normalize(vNormal), viewDir), 0.0, 1.0);
        float glow = pow(ndotv, 2.8);
        vec3 col = mix(uColorOuter, uColorInner, pow(ndotv, 1.5));
        float flicker = 0.94 + 0.06 * sin(uTime * 1.3 + vWorldPos.x * 0.3);
        gl_FragColor = vec4(col * 1.15 * flicker, glow * 0.72);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
  });
}

/**
 * Day-night aware Rayleigh-style Fresnel atmospheric limb halo.
 */
export function createAtmosphereMaterial(
  colorHex: string,
  intensity = 0.75
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(colorHex) },
      uIntensity: { value: intensity },
      uSunPosition: { value: new THREE.Vector3(0, 0, 0) },
    },
    vertexShader: `
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;
      void main() {
        vWorldNormal = normalize(mat3(modelMatrix) * normal);
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uIntensity;
      uniform vec3 uSunPosition;
      varying vec3 vWorldNormal;
      varying vec3 vWorldPos;

      void main() {
        vec3 normal = normalize(vWorldNormal);
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        vec3 sunDir = normalize(uSunPosition - vWorldPos);

        float ndotv = clamp(dot(-normal, viewDir), 0.0, 1.0);
        float rim = pow(ndotv, 2.8) * smoothstep(0.0, 0.45, ndotv);

        float sunDot = dot(-normal, sunDir);
        float daySide = smoothstep(-0.35, 0.45, sunDot);

        float terminator = exp(-pow(sunDot * 3.0, 2.0)) * 0.35;
        vec3 scatterCol = mix(uColor, vec3(1.0, 0.58, 0.28), terminator * 0.42);

        float alpha = rim * (0.1 + 0.9 * daySide) * uIntensity;
        gl_FragColor = vec4(scatterCol, clamp(alpha, 0.0, 0.85));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
  });
}

/**
 * Subtle Milky Way galactic band sky dome behind the 3D starfield.
 */
export function createMilkyWaySkyMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying vec3 vDir;
      ${NOISE_GLSL}

      void main() {
        vec3 galNormal = normalize(vec3(0.45, 0.82, -0.35));
        float planeDist = abs(dot(vDir, galNormal));
        float band = exp(-pow(planeDist * 4.8, 2.0));

        float dust = fbm(vDir * 6.5);
        float rift = smoothstep(-0.15, 0.4, snoise(vDir * 11.0));
        float density = band * (0.45 + 0.55 * dust) * (1.0 - 0.42 * rift * band);

        vec3 deepSpace = vec3(0.012, 0.016, 0.028);
        vec3 bandCool = vec3(0.055, 0.082, 0.145);
        vec3 bandWarm = vec3(0.11, 0.088, 0.072);

        float coreGlow = smoothstep(0.2, 1.0, dot(vDir, normalize(vec3(-0.7, 0.2, -0.68))));
        vec3 galCol = mix(bandCool, bandWarm, coreGlow * 0.65);

        vec3 col = deepSpace + galCol * clamp(density, 0.0, 1.0) * 0.62;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
  });
}
