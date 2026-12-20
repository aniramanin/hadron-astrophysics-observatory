import * as THREE from 'three';

const NOISE_GLSL = `
// 3D Simplex Noise (Ashima Arts) - seamless on 3D spheres without polar pinching
vec4 permute(vec4 x) { return mod(((x * 34.0) + 1.0) * x, 289.0); }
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

  i = mod(i, 289.0);
  vec4 p = permute(permute(permute(
             i.z + vec4(0.0, i1.z, i2.z, 1.0))
           + i.y + vec4(0.0, i1.y, i2.y, 1.0))
           + i.x + vec4(0.0, i1.x, i2.x, 1.0));

  float n_ = 1.0 / 7.0;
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
  p0 *= norm.x;
  p1 *= norm.y;
  p2 *= norm.z;
  p3 *= norm.w;

  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}

float fbm(vec3 p) {
  float val = 0.0;
  float amp = 0.5;
  float freq = 1.0;
  for (int i = 0; i < 5; i++) {
    val += amp * snoise(p * freq);
    freq *= 2.05;
    amp *= 0.5;
  }
  return val;
}
`;

export function createPhotosphereMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uCoreColor: { value: new THREE.Color('#FFFBEB') },
      uMidColor: { value: new THREE.Color('#F59E0B') },
      uEdgeColor: { value: new THREE.Color('#EA580C') },
      uGranuleScale: { value: 4.5 },
      uDisplacement: { value: 0.015 },
      uSpotIntensity: { value: 0.35 },
      uIsBlackHole: { value: 0.0 },
      uIsBlackDwarf: { value: 0.0 },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uGranuleScale;
      uniform float uDisplacement;
      varying vec3 vNormalDir;
      varying vec3 vObjPos;
      varying vec3 vViewPos;

      ${NOISE_GLSL}

      void main() {
        vObjPos = normalize(position);
        float boil = fbm(vObjPos * uGranuleScale + vec3(uTime * 0.14, -uTime * 0.11, uTime * 0.09));
        vec3 displaced = position + normal * (boil * uDisplacement);

        vec4 mvPosition = modelViewMatrix * vec4(displaced, 1.0);
        vViewPos = -mvPosition.xyz;
        vNormalDir = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uCoreColor;
      uniform vec3 uMidColor;
      uniform vec3 uEdgeColor;
      uniform float uGranuleScale;
      uniform float uSpotIntensity;
      uniform float uIsBlackHole;
      uniform float uIsBlackDwarf;

      varying vec3 vNormalDir;
      varying vec3 vObjPos;
      varying vec3 vViewPos;

      ${NOISE_GLSL}

      void main() {
        vec3 N = normalize(vNormalDir);
        vec3 V = normalize(vViewPos);
        float mu = clamp(dot(N, V), 0.0, 1.0);

        if (uIsBlackHole > 0.5) {
          // Pitch-black event horizon with razor-thin relativistic photon ring at grazing angle
          float photonRing = pow(1.0 - mu, 7.5);
          vec3 ringColor = mix(vec3(0.0), vec3(1.0, 0.78, 0.35), photonRing * 1.4);
          gl_FragColor = vec4(ringColor, 1.0);
          return;
        }

        if (uIsBlackDwarf > 0.5) {
          // Cold crystalline carbon-oxygen sphere catching subtle ambient starlight
          float crust = fbm(vObjPos * 7.0);
          float rim = pow(1.0 - mu, 2.5);
          vec3 coldCol = mix(vec3(0.03, 0.04, 0.07), vec3(0.14, 0.19, 0.28), smoothstep(-0.2, 0.6, crust));
          coldCol += vec3(0.18, 0.25, 0.38) * rim * 0.65;
          gl_FragColor = vec4(coldCol, 1.0);
          return;
        }

        // Animated 3D convective plasma cells + fine granulation
        vec3 samplePos = vObjPos * uGranuleScale;
        float flow = uTime * 0.16;
        vec3 q = vec3(
          fbm(samplePos + vec3(0.0, flow, 0.0)),
          fbm(samplePos + vec3(5.2, 1.3, -flow)),
          fbm(samplePos + vec3(-2.8, flow * 0.6, 3.1))
        );
        float convection = fbm(samplePos + 1.6 * q + vec3(uTime * 0.08));
        float fineCells = snoise(vObjPos * (uGranuleScale * 3.8) + q * 2.0 + uTime * 0.25);

        // Normalize turbulence 0..1
        float plasma = clamp(convection * 0.5 + 0.5 + fineCells * 0.16, 0.0, 1.0);

        // Cool magnetic sunspots / dark convective lanes
        float spots = smoothstep(0.28, 0.56, plasma);
        float hotFaculae = smoothstep(0.68, 0.96, plasma);

        vec3 surfaceColor = mix(uEdgeColor * 0.42, uMidColor, mix(1.0, spots, uSpotIntensity));
        surfaceColor = mix(surfaceColor, uCoreColor, hotFaculae * 0.92);

        // Physical Eddington-style limb darkening
        float limb = pow(mu, 0.48);
        vec3 finalColor = mix(uEdgeColor * 0.72, surfaceColor * 1.25, limb);

        // Subtle hot chromosphere rim highlight
        float chromo = pow(1.0 - mu, 4.2) * 0.55;
        finalColor += uMidColor * chromo;

        gl_FragColor = vec4(finalColor, 1.0);
      }
    `,
  });
}

export function createCoronaMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColor: { value: new THREE.Color('#F59E0B') },
      uIntensity: { value: 1.0 },
    },
    vertexShader: `
      varying vec3 vNormalDir;
      varying vec3 vViewPos;
      varying vec3 vObjPos;

      void main() {
        vObjPos = normalize(position);
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPosition.xyz;
        vNormalDir = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uIntensity;
      varying vec3 vNormalDir;
      varying vec3 vViewPos;
      varying vec3 vObjPos;

      ${NOISE_GLSL}

      void main() {
        vec3 N = normalize(vNormalDir);
        vec3 V = normalize(vViewPos);
        float ndotv = abs(dot(N, V));

        // Soft atmospheric falloff concentrated near silhouette
        float fresnel = pow(1.0 - ndotv, 3.2);
        float streamers = fbm(vObjPos * 4.2 + vec3(uTime * 0.22, -uTime * 0.15, uTime * 0.1));
        float rays = clamp(0.65 + streamers * 0.65, 0.15, 1.35);

        float alpha = fresnel * rays * uIntensity * 0.65;
        gl_FragColor = vec4(uColor * (1.2 + fresnel * 0.6), clamp(alpha, 0.0, 0.92));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
  });
}

export function createAccretionDiskMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uInnerColor: { value: new THREE.Color('#FEF3C7') },
      uOuterColor: { value: new THREE.Color('#EA580C') },
      uDopplerStrength: { value: 0.55 },
      uOpacity: { value: 0.95 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vLocalPos;
      varying vec3 vViewDir;

      void main() {
        vUv = uv;
        vLocalPos = position;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uInnerColor;
      uniform vec3 uOuterColor;
      uniform float uDopplerStrength;
      uniform float uOpacity;
      varying vec2 vUv;
      varying vec3 vLocalPos;

      ${NOISE_GLSL}

      void main() {
        float r = length(vLocalPos.xy);
        // Normalized disk band 0.34 .. 1.0
        float innerEdge = smoothstep(0.32, 0.40, r);
        float outerEdge = 1.0 - smoothstep(0.76, 1.0, r);
        float mask = innerEdge * outerEdge;
        if (mask <= 0.005) discard;

        float angle = atan(vLocalPos.y, vLocalPos.x);
        // Keplerian differential rotation: inner rings spin faster
        float spin = uTime * (1.8 / max(0.35, r));
        vec3 spiralCoord = vec3(cos(angle + spin * 0.45) * r * 5.0, sin(angle + spin * 0.45) * r * 5.0, uTime * 0.25);

        float bands = sin(r * 38.0 - angle * 2.0 + fbm(spiralCoord) * 4.5) * 0.5 + 0.5;
        float turb = fbm(spiralCoord * 1.7) * 0.5 + 0.5;
        float density = mix(0.45, 1.15, bands * 0.55 + turb * 0.45);

        // Relativistic Doppler beaming (brighter on approaching left/right side)
        float doppler = 1.0 + uDopplerStrength * (-vLocalPos.x / max(0.4, r));

        float radialHeat = 1.0 - smoothstep(0.36, 0.92, r);
        vec3 col = mix(uOuterColor, uInnerColor, pow(radialHeat, 0.75));
        col *= density * doppler;

        gl_FragColor = vec4(col, clamp(mask * density * uOpacity, 0.0, 1.0));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

export function createNebulaShellMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color('#38BDF8') },
      uColorB: { value: new THREE.Color('#F43F5E') },
      uScale: { value: 3.2 },
      uOpacity: { value: 0.68 },
      uEdgeBias: { value: 1.5 },
    },
    vertexShader: `
      uniform float uTime;
      uniform float uScale;
      varying vec3 vNormalDir;
      varying vec3 vViewPos;
      varying vec3 vObjPos;

      ${NOISE_GLSL}

      void main() {
        vObjPos = normalize(position);
        float disp = fbm(vObjPos * (uScale * 0.7) + uTime * 0.08) * 0.14;
        vec3 pos = position + normal * disp;
        vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalDir = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      uniform float uScale;
      uniform float uOpacity;
      uniform float uEdgeBias;
      varying vec3 vNormalDir;
      varying vec3 vViewPos;
      varying vec3 vObjPos;

      ${NOISE_GLSL}

      void main() {
        vec3 N = normalize(vNormalDir);
        vec3 V = normalize(vViewPos);
        float mu = abs(dot(N, V));

        // Shell limb brightening (optically thin glowing gas looks brightest along tangent edges)
        float shellRim = pow(1.0 - mu, uEdgeBias);
        float filament = fbm(vObjPos * uScale + vec3(uTime * 0.07, -uTime * 0.05, 0.0));
        float wisps = smoothstep(-0.3, 0.65, filament);

        vec3 col = mix(uColorB, uColorA, smoothstep(-0.2, 0.45, snoise(vObjPos * 2.2 - uTime * 0.05)));
        float alpha = (0.18 + shellRim * 0.95) * wisps * uOpacity;

        gl_FragColor = vec4(col * 1.35, clamp(alpha, 0.0, 0.9));
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}
