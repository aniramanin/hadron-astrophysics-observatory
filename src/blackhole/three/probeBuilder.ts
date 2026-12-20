import * as THREE from 'three';

export interface ProbeRig {
  group: THREE.Group;
  hitProxy: THREE.Mesh;
  selectionRing: THREE.Mesh;
  selectionMat: THREE.MeshBasicMaterial;
  beaconMat: THREE.MeshStandardMaterial;
  plumeMesh: THREE.Mesh;
  plumeMat: THREE.MeshBasicMaterial;
  dispose: () => void;
}

/**
 * Builds a composite 7-part articulated 3D Relativistic Telemetry Probe (`THREE.Group`).
 * Uses PBR materials with varied roughness/metalness, LatheGeometry parabolic dish & thruster bell.
 */
export function createTelemetryProbe(): ProbeRig {
  const group = new THREE.Group();
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];

  const goldFoilMat = new THREE.MeshStandardMaterial({
    color: 0xd99b26,
    metalness: 0.92,
    roughness: 0.24,
  });
  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.88,
    roughness: 0.32,
  });
  const darkCarbonMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    metalness: 0.35,
    roughness: 0.65,
  });
  const solarCellMat = new THREE.MeshStandardMaterial({
    color: 0x164e63,
    metalness: 0.72,
    roughness: 0.18,
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0x06b6d4,
    emissive: new THREE.Color(0x06b6d4),
    emissiveIntensity: 1.6,
    roughness: 0.2,
    metalness: 0.1,
  });
  const plumeMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.75,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  materials.push(goldFoilMat, titaniumMat, darkCarbonMat, solarCellMat, beaconMat, plumeMat);

  // 1. Primary Hexagonal Gold-Foil Bus
  const busGeo = new THREE.CylinderGeometry(0.16, 0.18, 0.34, 6);
  geometries.push(busGeo);
  const busMesh = new THREE.Mesh(busGeo, goldFoilMat);
  busMesh.rotation.x = Math.PI / 2;
  group.add(busMesh);

  // 2. Forward Titanium Collar & Instrument Ring
  const collarGeo = new THREE.CylinderGeometry(0.13, 0.16, 0.09, 16);
  geometries.push(collarGeo);
  const collarMesh = new THREE.Mesh(collarGeo, darkCarbonMat);
  collarMesh.rotation.x = Math.PI / 2;
  collarMesh.position.z = 0.2;
  group.add(collarMesh);

  // 3. Parabolic High-Gain Communications Dish (LatheGeometry)
  const dishPoints: THREE.Vector2[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const r = t * 0.26;
    const y = t * t * 0.09;
    dishPoints.push(new THREE.Vector2(r, y));
  }
  const dishGeo = new THREE.LatheGeometry(dishPoints, 24);
  geometries.push(dishGeo);
  const dishMesh = new THREE.Mesh(dishGeo, titaniumMat);
  dishMesh.material.side = THREE.DoubleSide;
  dishMesh.rotation.x = Math.PI / 2;
  dishMesh.position.z = 0.24;
  group.add(dishMesh);

  // 4. Dish Feed Horn Mast & Receiver Tip
  const mastGeo = new THREE.CylinderGeometry(0.014, 0.02, 0.16, 8);
  geometries.push(mastGeo);
  const mastMesh = new THREE.Mesh(mastGeo, titaniumMat);
  mastMesh.rotation.x = Math.PI / 2;
  mastMesh.position.z = 0.32;
  group.add(mastMesh);

  // 5. Articulated Solar / Radiator Wing Arrays
  const strutGeo = new THREE.BoxGeometry(0.86, 0.022, 0.04);
  const panelGeo = new THREE.BoxGeometry(0.32, 0.014, 0.16);
  geometries.push(strutGeo, panelGeo);

  const strutMesh = new THREE.Mesh(strutGeo, titaniumMat);
  group.add(strutMesh);

  for (const side of [-1, 1]) {
    const panel = new THREE.Mesh(panelGeo, solarCellMat);
    panel.position.set(side * 0.34, 0, 0);
    group.add(panel);

    const outerTrim = new THREE.Mesh(
      new THREE.BoxGeometry(0.02, 0.018, 0.17),
      goldFoilMat
    );
    geometries.push(outerTrim.geometry);
    outerTrim.position.set(side * 0.5, 0, 0);
    group.add(outerTrim);
  }

  // 6. Optical Relativistic Clock Beacon Dome
  const beaconGeo = new THREE.SphereGeometry(0.065, 16, 16);
  geometries.push(beaconGeo);
  const beaconMesh = new THREE.Mesh(beaconGeo, beaconMat);
  beaconMesh.position.set(0, 0.18, 0);
  group.add(beaconMesh);

  // 7. Aft Ion Thruster Nozzle Bell (LatheGeometry) & Plasma Plume
  const nozzlePoints = [
    new THREE.Vector2(0.04, 0),
    new THREE.Vector2(0.075, -0.05),
    new THREE.Vector2(0.11, -0.13),
  ];
  const nozzleGeo = new THREE.LatheGeometry(nozzlePoints, 18);
  geometries.push(nozzleGeo);
  const nozzleMesh = new THREE.Mesh(nozzleGeo, darkCarbonMat);
  nozzleMesh.material.side = THREE.DoubleSide;
  nozzleMesh.rotation.x = Math.PI / 2;
  nozzleMesh.position.z = -0.17;
  group.add(nozzleMesh);

  const plumeGeo = new THREE.ConeGeometry(0.085, 0.38, 16, 1, true);
  geometries.push(plumeGeo);
  const plumeMesh = new THREE.Mesh(plumeGeo, plumeMat);
  plumeMesh.rotation.x = -Math.PI / 2;
  plumeMesh.position.z = -0.46;
  group.add(plumeMesh);

  // 8. Invisible Raycast Hit Sphere for 3D direct grabbing
  const hitGeo = new THREE.SphereGeometry(0.95, 12, 12);
  const hitMat = new THREE.MeshBasicMaterial({
    visible: false,
  });
  geometries.push(hitGeo);
  materials.push(hitMat);
  const hitProxy = new THREE.Mesh(hitGeo, hitMat);
  group.add(hitProxy);

  // 9. Interactive Selection Halo Ring
  const selGeo = new THREE.RingGeometry(0.62, 0.72, 32);
  selGeo.rotateX(-Math.PI / 2);
  const selectionMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  geometries.push(selGeo);
  materials.push(selectionMat);
  const selectionRing = new THREE.Mesh(selGeo, selectionMat);
  group.add(selectionRing);

  group.scale.setScalar(0.85);

  return {
    group,
    hitProxy,
    selectionRing,
    selectionMat,
    beaconMat,
    plumeMesh,
    plumeMat,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
