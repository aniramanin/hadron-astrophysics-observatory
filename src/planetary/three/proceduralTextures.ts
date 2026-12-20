import * as THREE from 'three';

export interface ProceduralPlanetMaps {
  map: THREE.CanvasTexture;
  bumpMap?: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
  cloudsMap?: THREE.CanvasTexture;
  ringMap?: THREE.CanvasTexture;
}

function hash3(ix: number, iy: number, iz: number): number {
  let n = ix * 374761393 + iy * 668265263 + iz * 2147483647;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

function noise3(x: number, y: number, z: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = smooth(x - ix);
  const fy = smooth(y - iy);
  const fz = smooth(z - iz);

  const c000 = hash3(ix, iy, iz);
  const c100 = hash3(ix + 1, iy, iz);
  const c010 = hash3(ix, iy + 1, iz);
  const c110 = hash3(ix + 1, iy + 1, iz);
  const c001 = hash3(ix, iy, iz + 1);
  const c101 = hash3(ix + 1, iy, iz + 1);
  const c011 = hash3(ix, iy + 1, iz + 1);
  const c111 = hash3(ix + 1, iy + 1, iz + 1);

  const x00 = lerp(c000, c100, fx);
  const x10 = lerp(c010, c110, fx);
  const x01 = lerp(c001, c101, fx);
  const x11 = lerp(c011, c111, fx);

  return lerp(lerp(x00, x10, fy), lerp(x01, x11, fy), fz);
}

function fbm3(x: number, y: number, z: number, octaves = 5): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i++) {
    value += amp * noise3(x * freq, y * freq, z * freq);
    freq *= 2.04;
    amp *= 0.5;
  }
  return value;
}

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

function mixRGB(
  c1: [number, number, number],
  c2: [number, number, number],
  t: number
): [number, number, number] {
  const k = Math.max(0, Math.min(1, t));
  return [lerp(c1[0], c2[0], k), lerp(c1[1], c2[1], k), lerp(c1[2], c2[2], k)];
}

function makeCanvasTexture(
  width: number,
  height: number,
  isColor: boolean,
  maxAnisotropy: number,
  paintPixel: (
    u: number,
    v: number,
    sx: number,
    sy: number,
    sz: number,
    lat: number,
    lon: number
  ) => [number, number, number, number]
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(width, height);
  const data = img.data;

  for (let py = 0; py < height; py++) {
    const v = py / (height - 1);
    const lat = (0.5 - v) * Math.PI;
    const cosLat = Math.cos(lat);
    const sinLat = Math.sin(lat);

    for (let px = 0; px < width; px++) {
      const u = px / (width - 1);
      const lon = u * Math.PI * 2;
      const sx = cosLat * Math.cos(lon);
      const sy = sinLat;
      const sz = cosLat * Math.sin(lon);

      const [r, g, b, a] = paintPixel(u, v, sx, sy, sz, lat, lon);
      const idx = (py * width + px) * 4;
      data[idx] = clamp255(r);
      data[idx + 1] = clamp255(g);
      data[idx + 2] = clamp255(b);
      data[idx + 3] = clamp255(a);
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = maxAnisotropy;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

interface Crater {
  x: number;
  y: number;
  z: number;
  r: number;
  depth: number;
}

function generateCraters(count: number, seed: number): Crater[] {
  const craters: Crater[] = [];
  for (let i = 0; i < count; i++) {
    const h1 = hash3(i, seed, 11);
    const h2 = hash3(i, seed, 29);
    const h3 = hash3(i, seed, 47);
    const theta = h1 * Math.PI * 2;
    const z = h2 * 2 - 1;
    const rad = Math.sqrt(1 - z * z);
    craters.push({
      x: rad * Math.cos(theta),
      y: z,
      z: rad * Math.sin(theta),
      r: 0.03 + Math.pow(h3, 2.2) * 0.18,
      depth: 0.4 + h3 * 0.6,
    });
  }
  return craters;
}

function evalCraters(sx: number, sy: number, sz: number, craters: Crater[]): number {
  let height = 0;
  for (let i = 0; i < craters.length; i++) {
    const c = craters[i];
    const dx = sx - c.x;
    const dy = sy - c.y;
    const dz = sz - c.z;
    const dSq = dx * dx + dy * dy + dz * dz;
    const rSq = c.r * c.r;
    if (dSq < rSq * 1.45) {
      const d = Math.sqrt(dSq) / c.r;
      if (d < 0.82) {
        const bowl = (d / 0.82) * (d / 0.82) - 1;
        height += bowl * 0.55 * c.depth;
      } else if (d < 1.2) {
        const rim = 1 - Math.abs((d - 0.96) / 0.24);
        height += Math.max(0, rim) * 0.35 * c.depth;
      }
    }
  }
  return height;
}

export function createPlanetMaps(
  bodyId: string,
  maxAnisotropy: number,
  isSoftwareGl: boolean
): ProceduralPlanetMaps {
  const W = isSoftwareGl ? 384 : 768;
  const H = isSoftwareGl ? 192 : 384;

  switch (bodyId) {
    case 'mercury': {
      const craters = generateCraters(85, 101);
      const map = makeCanvasTexture(W, H, true, maxAnisotropy, (_u, _v, sx, sy, sz) => {
        const base = fbm3(sx * 4.5 + 3, sy * 4.5, sz * 4.5, 5);
        const micro = fbm3(sx * 16, sy * 16, sz * 16, 3);
        const cr = evalCraters(sx, sy, sz, craters);
        const lum = Math.max(0.15, Math.min(0.95, 0.44 + (base - 0.5) * 0.38 + (micro - 0.5) * 0.16 + cr * 0.35));
        const col = mixRGB([92, 86, 82], [186, 178, 170], lum);
        return [col[0], col[1], col[2], 255];
      });
      const bumpMap = makeCanvasTexture(W, H, false, maxAnisotropy, (_u, _v, sx, sy, sz) => {
        const micro = fbm3(sx * 12, sy * 12, sz * 12, 4);
        const cr = evalCraters(sx, sy, sz, craters);
        const g = clamp255((0.5 + (micro - 0.5) * 0.4 + cr * 0.7) * 255);
        return [g, g, g, 255];
      });
      return { map, bumpMap };
    }

    case 'venus': {
      const map = makeCanvasTexture(W, H, true, maxAnisotropy, (_u, _v, sx, sy, sz, lat) => {
        const swirl = fbm3(sx * 3.2 + sy * 1.5, sy * 7.5, sz * 3.2 - sy * 1.5, 5);
        const chevron = Math.sin(lat * 9.0 + swirl * 5.2 + Math.cos(lat) * 2.0) * 0.5 + 0.5;
        const t = chevron * 0.55 + swirl * 0.45;
        const col = mixRGB([176, 128, 66], [244, 218, 152], t);
        return [col[0], col[1], col[2], 255];
      });
      return { map };
    }

    case 'earth': {
      const map = makeCanvasTexture(W, H, true, maxAnisotropy, (_u, _v, sx, sy, sz, lat) => {
        const cont = fbm3(sx * 2.4 + 4.1, sy * 2.4 + 1.3, sz * 2.4 + 2.7, 5);
        const detail = fbm3(sx * 10.5, sy * 10.5, sz * 10.5, 4);
        const elev = cont + (detail - 0.5) * 0.22;
        const absLat = Math.abs(lat) / (Math.PI / 2);

        if (absLat + (detail - 0.5) * 0.1 > 0.83) {
          return [238, 244, 250, 255];
        }

        if (elev < 0.515) {
          const depth = Math.max(0, Math.min(1, (0.515 - elev) / 0.22));
          const col = mixRGB([26, 108, 168], [7, 29, 68], depth);
          return [col[0], col[1], col[2], 255];
        }

        const landHeight = Math.min(1, (elev - 0.515) / 0.25);
        const moisture = fbm3(sx * 3.5 + 9, sy * 3.5 + 4, sz * 3.5 + 7, 3);
        const aridity = Math.exp(-Math.pow((absLat - 0.26) * 5.5, 2)) * (1 - moisture * 0.65);

        let landCol = mixRGB([42, 104, 52], [86, 124, 62], moisture);
        landCol = mixRGB(landCol, [196, 174, 126], Math.min(1, aridity * 1.4));
        if (landHeight > 0.62) {
          landCol = mixRGB(landCol, [142, 134, 124], (landHeight - 0.62) / 0.38);
        }
        if (landHeight > 0.88) {
          landCol = mixRGB(landCol, [240, 244, 248], (landHeight - 0.88) / 0.12);
        }
        return [landCol[0], landCol[1], landCol[2], 255];
      });

      const roughnessMap = makeCanvasTexture(W, H, false, maxAnisotropy, (_u, _v, sx, sy, sz, lat) => {
        const cont = fbm3(sx * 2.4 + 4.1, sy * 2.4 + 1.3, sz * 2.4 + 2.7, 5);
        const detail = fbm3(sx * 10.5, sy * 10.5, sz * 10.5, 4);
        const elev = cont + (detail - 0.5) * 0.22;
        const absLat = Math.abs(lat) / (Math.PI / 2);
        const isIce = absLat + (detail - 0.5) * 0.1 > 0.83;
        const rough = !isIce && elev < 0.515 ? 58 : 225;
        return [rough, rough, rough, 255];
      });

      const bumpMap = makeCanvasTexture(W, H, false, maxAnisotropy, (_u, _v, sx, sy, sz) => {
        const cont = fbm3(sx * 2.4 + 4.1, sy * 2.4 + 1.3, sz * 2.4 + 2.7, 5);
        const detail = fbm3(sx * 10.5, sy * 10.5, sz * 10.5, 4);
        const elev = cont + (detail - 0.5) * 0.22;
        const h = elev < 0.515 ? 0 : Math.min(1, (elev - 0.515) / 0.3);
        const g = clamp255(h * 255);
        return [g, g, g, 255];
      });

      const cloudsMap = makeCanvasTexture(W, H, true, maxAnisotropy, (_u, _v, sx, sy, sz) => {
        const w1 = fbm3(sx * 3.8 + 12.1, sy * 4.4, sz * 3.8 + 5.2, 5);
        const w2 = fbm3(sx * 9.5 + 3.0, sy * 9.5, sz * 9.5, 3);
        const density = Math.max(0, (w1 * 0.72 + w2 * 0.28 - 0.48) * 3.1);
        const alpha = Math.min(1, density) * 230;
        return [248, 250, 255, alpha];
      });

      return { map, roughnessMap, bumpMap, cloudsMap };
    }

    case 'mars': {
      const craters = generateCraters(50, 303);
      const map = makeCanvasTexture(W, H, true, maxAnisotropy, (_u, _v, sx, sy, sz, lat) => {
        const terrain = fbm3(sx * 3.4 + 7.2, sy * 3.4, sz * 3.4 + 1.9, 5);
        const fine = fbm3(sx * 12, sy * 12, sz * 12, 3);
        const cr = evalCraters(sx, sy, sz, craters);
        const absLat = Math.abs(lat) / (Math.PI / 2);

        if (absLat + (fine - 0.5) * 0.08 > 0.89) {
          return [242, 236, 232, 255];
        }

        const basalt = Math.max(0, Math.min(1, terrain + (fine - 0.5) * 0.25 + cr * 0.25));
        let col = mixRGB([112, 52, 34], [204, 104, 58], basalt);
        col = mixRGB(col, [224, 146, 98], Math.max(0, (basalt - 0.65) * 2.2));
        return [col[0], col[1], col[2], 255];
      });
      const bumpMap = makeCanvasTexture(W, H, false, maxAnisotropy, (_u, _v, sx, sy, sz) => {
        const terrain = fbm3(sx * 5, sy * 5, sz * 5, 4);
        const cr = evalCraters(sx, sy, sz, craters);
        const g = clamp255((0.45 + terrain * 0.45 + cr * 0.55) * 255);
        return [g, g, g, 255];
      });
      return { map, bumpMap };
    }

    case 'jupiter': {
      const map = makeCanvasTexture(W, H, true, maxAnisotropy, (u, _v, sx, sy, sz, lat) => {
        const turb = fbm3(sx * 4.5, sy * 14.0, sz * 4.5, 5);
        const eddy = fbm3(sx * 11.0 + turb * 2.0, sy * 22.0, sz * 11.0, 3);
        const bandCoord = lat * 12.5 + (turb - 0.5) * 2.2 + (eddy - 0.5) * 0.6;
        const band = Math.sin(bandCoord) * 0.5 + 0.5;
        const subBand = Math.cos(bandCoord * 2.3 + 0.8) * 0.5 + 0.5;

        let col = mixRGB([164, 112, 74], [234, 214, 184], band);
        col = mixRGB(col, [198, 144, 96], subBand * 0.45);

        const spotLat = -0.38;
        const spotLon = 0.35 * Math.PI * 2;
        const dLat = (lat - spotLat) / 0.14;
        let dLon = Math.abs(u * Math.PI * 2 - spotLon);
        if (dLon > Math.PI) dLon = Math.PI * 2 - dLon;
        dLon /= 0.27;
        const spotDist = dLat * dLat + dLon * dLon;
        if (spotDist < 1.0) {
          const swirl = 1.0 - spotDist;
          const ring = Math.sin(spotDist * 10.0 + eddy * 4.0) * 0.2 + 0.8;
          col = mixRGB(col, [196, 78, 48], swirl * ring * 0.92);
        }

        return [col[0], col[1], col[2], 255];
      });
      return { map };
    }

    case 'saturn': {
      const map = makeCanvasTexture(W, H, true, maxAnisotropy, (_u, _v, sx, sy, sz, lat) => {
        const turb = fbm3(sx * 3.5, sy * 12.0, sz * 3.5, 4);
        const band = Math.sin(lat * 15.0 + (turb - 0.5) * 1.2) * 0.5 + 0.5;
        const fine = Math.cos(lat * 28.0 + turb) * 0.5 + 0.5;
        let col = mixRGB([194, 168, 118], [240, 222, 174], band * 0.72 + fine * 0.28);
        const pole = Math.max(0, (Math.abs(lat) / (Math.PI / 2) - 0.76) / 0.24);
        col = mixRGB(col, [132, 138, 126], pole * 0.55);
        return [col[0], col[1], col[2], 255];
      });

      const ringCanvas = document.createElement('canvas');
      ringCanvas.width = 512;
      ringCanvas.height = 32;
      const rCtx = ringCanvas.getContext('2d')!;
      const rImg = rCtx.createImageData(512, 32);
      for (let x = 0; x < 512; x++) {
        const t = x / 511;
        let alpha = 0;
        let col: [number, number, number] = [215, 198, 165];

        const fineRipple = 0.85 + 0.15 * Math.sin(t * 210) * Math.cos(t * 73);

        if (t > 0.04 && t < 0.22) {
          alpha = 0.24 * Math.sin(((t - 0.04) / 0.18) * Math.PI) * fineRipple;
          col = [152, 138, 118];
        } else if (t >= 0.22 && t < 0.59) {
          const bNorm = (t - 0.22) / 0.37;
          alpha = (0.76 + 0.2 * Math.sin(bNorm * 22)) * fineRipple;
          col = mixRGB([212, 194, 158], [242, 232, 206], Math.sin(bNorm * Math.PI));
        } else if (t >= 0.59 && t < 0.66) {
          alpha = 0.06;
          col = [110, 102, 92];
        } else if (t >= 0.66 && t < 0.94) {
          if (t > 0.865 && t < 0.882) {
            alpha = 0.08;
          } else {
            alpha = (0.56 + 0.12 * Math.cos(t * 95)) * fineRipple;
          }
          col = [204, 188, 160];
        } else if (t >= 0.96 && t < 0.985) {
          alpha = 0.32;
          col = [225, 214, 192];
        }

        const aByte = clamp255(alpha * 255);
        for (let y = 0; y < 32; y++) {
          const idx = (y * 512 + x) * 4;
          rImg.data[idx] = col[0];
          rImg.data[idx + 1] = col[1];
          rImg.data[idx + 2] = col[2];
          rImg.data[idx + 3] = aByte;
        }
      }
      rCtx.putImageData(rImg, 0, 0);
      const ringMap = new THREE.CanvasTexture(ringCanvas);
      ringMap.colorSpace = THREE.SRGBColorSpace;
      ringMap.anisotropy = maxAnisotropy;
      ringMap.needsUpdate = true;

      return { map, ringMap };
    }

    case 'uranus': {
      const map = makeCanvasTexture(W, H, true, maxAnisotropy, (_u, _v, sx, sy, sz, lat) => {
        const subtle = fbm3(sx * 3, sy * 8, sz * 3, 3);
        const band = Math.sin(lat * 8 + subtle * 0.6) * 0.5 + 0.5;
        const col = mixRGB([112, 206, 218], [176, 236, 242], band * 0.6 + subtle * 0.4);
        return [col[0], col[1], col[2], 255];
      });
      const ringCanvas = document.createElement('canvas');
      ringCanvas.width = 256;
      ringCanvas.height = 16;
      const rCtx = ringCanvas.getContext('2d')!;
      const rImg = rCtx.createImageData(256, 16);
      for (let x = 0; x < 256; x++) {
        const t = x / 255;
        const ringPulse =
          Math.exp(-Math.pow((t - 0.25) * 28, 2)) * 0.35 +
          Math.exp(-Math.pow((t - 0.55) * 32, 2)) * 0.4 +
          Math.exp(-Math.pow((t - 0.82) * 24, 2)) * 0.55;
        const aByte = clamp255(ringPulse * 140);
        for (let y = 0; y < 16; y++) {
          const idx = (y * 256 + x) * 4;
          rImg.data[idx] = 175;
          rImg.data[idx + 1] = 215;
          rImg.data[idx + 2] = 228;
          rImg.data[idx + 3] = aByte;
        }
      }
      rCtx.putImageData(rImg, 0, 0);
      const ringMap = new THREE.CanvasTexture(ringCanvas);
      ringMap.colorSpace = THREE.SRGBColorSpace;
      ringMap.needsUpdate = true;
      return { map, ringMap };
    }

    case 'neptune': {
      const map = makeCanvasTexture(W, H, true, maxAnisotropy, (u, _v, sx, sy, sz, lat) => {
        const turb = fbm3(sx * 4.5, sy * 12, sz * 4.5, 4);
        const band = Math.sin(lat * 11 + turb * 1.8) * 0.5 + 0.5;
        let col = mixRGB([26, 62, 168], [62, 124, 232], band * 0.7 + turb * 0.3);

        const cirrus = Math.max(0, fbm3(sx * 8 + 4, sy * 28, sz * 8, 3) - 0.66) * 3.5;
        col = mixRGB(col, [215, 232, 255], Math.min(0.85, cirrus));

        const dLat = (lat + 0.35) / 0.16;
        let dLon = Math.abs(u * Math.PI * 2 - 2.6);
        if (dLon > Math.PI) dLon = Math.PI * 2 - dLon;
        dLon /= 0.25;
        const d = dLat * dLat + dLon * dLon;
        if (d < 1.0) {
          col = mixRGB(col, [16, 36, 108], (1 - d) * 0.78);
        }
        return [col[0], col[1], col[2], 255];
      });
      return { map };
    }

    case 'pluto': {
      const craters = generateCraters(40, 777);
      const map = makeCanvasTexture(W, H, true, maxAnisotropy, (u, _v, sx, sy, sz, lat) => {
        const n = fbm3(sx * 4, sy * 4, sz * 4, 4);
        const cr = evalCraters(sx, sy, sz, craters);
        let col = mixRGB([112, 84, 72], [204, 186, 170], Math.max(0, Math.min(1, n + cr * 0.25)));

        const dLat = (lat - 0.15) / 0.35;
        let dLon = Math.abs(u * Math.PI * 2 - 3.0);
        if (dLon > Math.PI) dLon = Math.PI * 2 - dLon;
        dLon /= 0.42;
        if (dLat * dLat + dLon * dLon < 1.0) {
          col = mixRGB(col, [238, 228, 214], (1 - (dLat * dLat + dLon * dLon)) * 0.85);
        }
        return [col[0], col[1], col[2], 255];
      });
      return { map };
    }

    default:
      return {
        map: makeCanvasTexture(256, 128, true, maxAnisotropy, () => [180, 180, 180, 255]),
      };
  }
}

export function createMoonMap(moonId: string, maxAnisotropy: number): THREE.CanvasTexture {
  const W = 256;
  const H = 128;
  const craters = generateCraters(45, moonId.length * 97);

  return makeCanvasTexture(W, H, true, maxAnisotropy, (_u, _v, sx, sy, sz) => {
    const n = fbm3(sx * 4.5, sy * 4.5, sz * 4.5, 4);
    const cr = evalCraters(sx, sy, sz, craters);

    if (moonId === 'io') {
      const col = mixRGB([194, 118, 28], [244, 218, 78], Math.max(0, Math.min(1, n + cr * 0.3)));
      return [col[0], col[1], col[2], 255];
    }
    if (moonId === 'europa') {
      const cracks = Math.abs(fbm3(sx * 10, sy * 10, sz * 10, 3) - 0.5) < 0.035 ? 0.4 : 0;
      const col = mixRGB([224, 222, 214], [148, 116, 94], Math.min(1, cracks + (1 - n) * 0.25));
      return [col[0], col[1], col[2], 255];
    }
    if (moonId === 'titan') {
      const col = mixRGB([194, 134, 48], [236, 184, 92], n);
      return [col[0], col[1], col[2], 255];
    }
    const lum = Math.max(0.18, Math.min(0.92, n * 0.72 + cr * 0.35 + 0.16));
    const col = mixRGB([96, 98, 104], [210, 212, 216], lum);
    return [col[0], col[1], col[2], 255];
  });
}
