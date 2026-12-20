import * as THREE from 'three';

export interface SpacetimeWellRig {
  group: THREE.Group;
  updateGeometry: (rPlusScene: number) => void;
  dispose: () => void;
}

/**
 * Builds a 3D Flamm's Paraboloid spacetime curvature funnel beneath the equatorial plane.
 */
export function createSpacetimeWell(maxRadiusScene = 13.5): SpacetimeWellRig {
  const group = new THREE.Group();

  const radialSegments = 42;
  const ringSegments = 18;
  const ringCount = ringSegments;
  const spokeCount = 24;

  const totalVertices = ringCount * radialSegments * 2 + spokeCount * (ringSegments - 1) * 2;
  const positionArray = new Float32Array(totalVertices * 3);
  const colorArray = new Float32Array(totalVertices * 3);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positionArray, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colorArray, 3));

  const material = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });

  const lineSegments = new THREE.LineSegments(geometry, material);
  group.add(lineSegments);

  const cOuter = new THREE.Color('#1e293b');
  const cMid = new THREE.Color('#0284c7');
  const cInner = new THREE.Color('#f59e0b');
  const tmpColor = new THREE.Color();

  const computeDepthY = (r: number, rHorizon: number): number => {
    const safeR = Math.max(rHorizon * 1.001, r);
    const depth = -2.8 * Math.sqrt(rHorizon) * (1.0 / Math.pow(safeR / rHorizon, 0.68));
    return Math.max(-5.2, depth) - 0.35;
  };

  const updateGeometry = (rPlusScene: number) => {
    const posAttr = geometry.getAttribute('position') as THREE.BufferAttribute;
    const colAttr = geometry.getAttribute('color') as THREE.BufferAttribute;
    let ptr = 0;

    const rStart = Math.max(0.55, rPlusScene * 1.03);
    const getRadiusForRing = (ringIdx: number) => {
      const t = ringIdx / (ringCount - 1);
      return rStart + Math.pow(t, 1.55) * (maxRadiusScene - rStart);
    };

    const writeVertex = (x: number, y: number, z: number, tNorm: number) => {
      posAttr.setXYZ(ptr, x, y, z);
      if (tNorm < 0.28) {
        tmpColor.copy(cInner).lerp(cMid, tNorm / 0.28);
      } else {
        tmpColor.copy(cMid).lerp(cOuter, (tNorm - 0.28) / 0.72);
      }
      colAttr.setXYZ(ptr, tmpColor.r, tmpColor.g, tmpColor.b);
      ptr++;
    };

    for (let rIdx = 0; rIdx < ringCount; rIdx++) {
      const r = getRadiusForRing(rIdx);
      const y = computeDepthY(r, rPlusScene);
      const tNorm = rIdx / (ringCount - 1);

      for (let s = 0; s < radialSegments; s++) {
        const a0 = (s / radialSegments) * Math.PI * 2;
        const a1 = ((s + 1) / radialSegments) * Math.PI * 2;
        writeVertex(Math.cos(a0) * r, y, Math.sin(a0) * r, tNorm);
        writeVertex(Math.cos(a1) * r, y, Math.sin(a1) * r, tNorm);
      }
    }

    for (let sp = 0; sp < spokeCount; sp++) {
      const angle = (sp / spokeCount) * Math.PI * 2;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);

      for (let rIdx = 0; rIdx < ringCount - 1; rIdx++) {
        const r0 = getRadiusForRing(rIdx);
        const r1 = getRadiusForRing(rIdx + 1);
        const y0 = computeDepthY(r0, rPlusScene);
        const y1 = computeDepthY(r1, rPlusScene);
        const t0 = rIdx / (ringCount - 1);
        const t1 = (rIdx + 1) / (ringCount - 1);

        writeVertex(cosA * r0, y0, sinA * r0, t0);
        writeVertex(cosA * r1, y1, sinA * r1, t1);
      }
    }

    posAttr.needsUpdate = true;
    colAttr.needsUpdate = true;
    geometry.computeBoundingSphere();
  };

  updateGeometry(1.0);

  return {
    group,
    updateGeometry,
    dispose: () => {
      geometry.dispose();
      material.dispose();
    },
  };
}
