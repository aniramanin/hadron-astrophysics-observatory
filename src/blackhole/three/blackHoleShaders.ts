import * as THREE from 'three';

/**
 * 3D Equatorial Relativistic Accretion Disk ShaderMaterial.
 * Computes view-dependent Doppler beaming in 3D world space using Three.js `cameraPosition`.
 */
export function createAccretionDiskMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uInnerRadius: { value: 1.5 },
      uOuterRadius: { value: 7.5 },
      uSpin: { value: 0.5 },
      uOpacity: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec2 vLocalXZ;

      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPosition.xyz;
        vLocalXZ = position.xz;
        gl_Position = projectionMatrix * viewMatrix * worldPosition;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uInnerRadius;
      uniform float uOuterRadius;
      uniform float uSpin;
      uniform float uOpacity;

      varying vec3 vWorldPos;
      varying vec2 vLocalXZ;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float val = 0.0;
        float amp = 0.5;
        for (int i = 0; i < 4; i++) {
          val += amp * noise(p);
          p *= 2.04;
          amp *= 0.5;
        }
        return val;
      }

      void main() {
        float r = length(vLocalXZ);
        if (r < uInnerRadius || r > uOuterRadius) discard;

        float normR = (r - uInnerRadius) / max(0.001, (uOuterRadius - uInnerRadius));
        float angle = atan(vLocalXZ.y, vLocalXZ.x);

        float omega = (0.75 + uSpin * 0.85) / pow(max(0.45, r / uInnerRadius), 1.25);
        float twistedAngle = angle + uTime * omega + 5.2 / max(0.35, normR + 0.25);

        float bands = sin(normR * 34.0 + fbm(vec2(normR * 7.0, twistedAngle * 2.0)) * 4.5) * 0.5 + 0.5;
        float turb = fbm(vec2(normR * 10.0 - uTime * 0.15, twistedAngle * 3.0));
        float fine = fbm(vec2(normR * 22.0, twistedAngle * 6.0));
        float density = mix(bands, turb, 0.6) * (0.6 + 0.55 * fine);

        float innerEdge = smoothstep(0.0, 0.08, normR);
        float outerEdge = 1.0 - smoothstep(0.55, 1.0, normR);
        float alpha = density * innerEdge * outerEdge;

        vec3 tangentDir = normalize(vec3(-vLocalXZ.y, 0.0, vLocalXZ.x));
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float doppler = dot(tangentDir, viewDir) * (0.45 + uSpin * 0.42);

        float beaming = clamp(pow(1.0 + doppler * 0.72, 2.4), 0.25, 2.6);

        vec3 hotInner = vec3(1.0, 0.94, 0.82);
        vec3 midAmber = vec3(0.98, 0.58, 0.14);
        vec3 coolOuter = vec3(0.62, 0.16, 0.05);
        vec3 blueShiftTint = vec3(0.75, 0.92, 1.0);

        vec3 baseColor = mix(hotInner, midAmber, smoothstep(0.0, 0.45, normR));
        baseColor = mix(baseColor, coolOuter, smoothstep(0.4, 1.0, normR));
        baseColor = mix(baseColor, blueShiftTint * 1.15, clamp(doppler * 0.65, 0.0, 0.48));

        vec3 finalColor = baseColor * beaming * (1.05 - normR * 0.35);
        gl_FragColor = vec4(finalColor, clamp(alpha * 1.35 * uOpacity, 0.0, 0.96));
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
}

/**
 * Gravitationally lensed secondary photon halo shader (faces the camera on an upright quad/ring)
 * to create the upper and lower light-bending arches around the event horizon shadow in 3D.
 */
export function createLensedHaloMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uHorizonScale: { value: 1.0 },
      uSpin: { value: 0.5 },
      uOpacity: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uHorizonScale;
      uniform float uSpin;
      uniform float uOpacity;

      varying vec2 vUv;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        vec2 p = vUv;
        p.x -= uSpin * 0.045;
        float r = length(p);

        float ringCenter = 0.44 * uHorizonScale;
        float ringWidth = 0.085 * uHorizonScale;
        float distFromRing = abs(r - ringCenter);

        float mainArc = exp(-pow(distFromRing / max(0.015, ringWidth), 2.0));
        float sharpPhotonEdge = exp(-pow(abs(r - ringCenter * 0.92) / (0.018 * uHorizonScale), 2.0));

        float angle = atan(p.y, p.x);
        float swirl = noise(vec2(r * 16.0, angle * 3.0 - uTime * 0.7)) * 0.45 + 0.55;

        float polarMask = 0.45 + 0.55 * abs(sin(angle));
        float dopplerSide = 1.0 - p.x * (0.55 + uSpin * 0.35);

        vec3 amberGlow = vec3(0.98, 0.62, 0.16) * mainArc * swirl * polarMask;
        vec3 photonRim = vec3(1.0, 0.95, 0.84) * sharpPhotonEdge * 1.15;

        vec3 color = (amberGlow + photonRim) * clamp(dopplerSide, 0.45, 1.55);
        float alpha = clamp((mainArc * 0.62 * swirl + sharpPhotonEdge * 0.8) * uOpacity, 0.0, 0.95);
        if (r < ringCenter * 0.85) {
          alpha *= smoothstep(ringCenter * 0.78, ringCenter * 0.88, r);
        }

        gl_FragColor = vec4(color, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/**
 * 3D Event Horizon Silhouette + Thin Fresnel Photon Ring Shell.
 */
export function createPhotonShellMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uRimColor: { value: new THREE.Color('#fde68a') },
    },
    vertexShader: /* glsl */ `
      varying vec3 vNormalWorld;
      varying vec3 vWorldPos;
      void main() {
        vNormalWorld = normalize(mat3(modelMatrix) * normal);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uRimColor;
      varying vec3 vNormalWorld;
      varying vec3 vWorldPos;

      void main() {
        vec3 viewDir = normalize(cameraPosition - vWorldPos);
        float ndotv = clamp(dot(viewDir, vNormalWorld), 0.0, 1.0);
        float fresnel = pow(1.0 - ndotv, 5.5);
        gl_FragColor = vec4(uRimColor * fresnel * 1.35, fresnel * 0.85);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}
