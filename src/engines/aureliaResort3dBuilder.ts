import * as THREE from 'three';
import { VILLAS_18 } from '../data/villas18';
import {
  createArchitecturalConcretePbr,
  createArchitecturalWoodPbr,
  createBrushedMetalPbr,
  createItalianTravertinePbr,
  createTerrainHeightSplatPbr,
  type DisposableRegistry,
} from '../graphics/proceduralPbrFoundry';
import {
  createAtmosphericSkyMaterial,
  createCausticWaterMaterial,
  createInteriorParallaxMaterial,
  createSectionCutawayMaterial,
  createWaterFresnelMaterial,
  updateCausticWaterUniforms,
  updateInteriorParallaxUniforms,
  updateSectionCutawayUniforms,
  updateSkyUniforms,
  updateWaterUniforms,
} from '../graphics/glslShaderLibrary';
import type { DiurnalAtmosphereState } from '../graphics/proceduralPmrem';
import type {
  ActiveSuiteHold,
  CoveOverlayMode,
  InteriorAmbiancePreset,
  ResortCameraMode,
  VillaInventoryItem,
} from '../types/resortContract';
import { INTERIOR_AMBIANCE_PRESETS } from './villaCadEngine';
import { getEffectiveVillaStatus } from './villaInventoryEngine';
import { computeShorelineZ, computeTerrainHeight, clampNumber } from './phuQuocCove3dEngine';

export interface CameraGoalPose {
  readonly position: readonly [number, number, number];
  readonly target: readonly [number, number, number];
  readonly fov: number;
}

export interface Villa3dHandle {
  readonly villa: VillaInventoryItem;
  readonly group: THREE.Group;
  readonly pavilionMesh: THREE.Mesh;
  readonly hitMesh: THREE.Mesh;
  readonly interiorMat: THREE.ShaderMaterial;
  readonly baseRoofY: number;
  readonly soffitIdx: number;
  readonly roofInst: THREE.InstancedMesh;
  readonly roofInstIdx: number;
  readonly crownInstIdx: number;
  roofCurrentY: number;
}

export interface AureliaResortSceneRig {
  readonly skyMesh: THREE.Mesh;
  readonly skyMat: THREE.ShaderMaterial;
  readonly oceanMesh: THREE.Mesh;
  readonly oceanMat: THREE.ShaderMaterial;
  readonly sunLight: THREE.DirectionalLight;
  readonly seaBounceLight: THREE.DirectionalLight;
  readonly moonLight: THREE.DirectionalLight;
  readonly hemiLight: THREE.HemisphereLight;
  readonly coveAccentLight: THREE.PointLight;
  readonly beachClubLight: THREE.PointLight;
  readonly fog: THREE.FogExp2;
  readonly villaHandles: readonly Villa3dHandle[];
  readonly raycastTargets: THREE.Object3D[];
  readonly selectionGlowMesh: THREE.Mesh;
  readonly hoverGlowMesh: THREE.Mesh;
  readonly catamaranGroup: THREE.Group;
  readonly tenderGroup: THREE.Group;
  readonly palmCrownMesh: THREE.InstancedMesh;
  readonly palmMeta: ReadonlyArray<{
    readonly x: number;
    readonly y: number;
    readonly z: number;
    readonly yaw: number;
    readonly scale: number;
    readonly leanX: number;
    readonly leanZ: number;
    readonly phase: number;
  }>;
  readonly lanternMat: THREE.MeshStandardMaterial;
  readonly catamaranCabinLightMat: THREE.MeshStandardMaterial;
  readonly cutawayShellMat: THREE.ShaderMaterial;
  readonly cutawayGroup: THREE.Group;
  readonly cutawayRoomHighlightMesh: THREE.Mesh;
  rebuildCutawayInterior(
    villa: VillaInventoryItem,
    ambiance: InteriorAmbiancePreset,
    activeRoomId: string | null,
  ): void;
  updateDynamicScene(params: {
    readonly atmosphere: DiurnalAtmosphereState;
    readonly elapsedSec: number;
    readonly seaBreeze: 'calm' | 'breeze';
    readonly selectedCode: string;
    readonly hoveredCode: string | null;
    readonly filteredCodes: ReadonlySet<string>;
    readonly activeHolds: Readonly<Record<string, ActiveSuiteHold>>;
    readonly overlayMode: CoveOverlayMode;
    readonly cutawayActive: boolean;
    readonly dt: number;
  }): void;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Merges an array of BufferGeometries (all non-indexed, matching position/normal/uv)
 * into a single lean BufferGeometry so complex sculpted parts render in 1 draw call.
 */
function mergeGeometriesSimple(geos: readonly THREE.BufferGeometry[]): THREE.BufferGeometry {
  const nonIndexed = geos.map((g) => (g.index ? g.toNonIndexed() : g.clone()));
  let totalVerts = 0;
  for (const g of nonIndexed) {
    totalVerts += g.attributes.position.count;
  }

  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  const uv = new Float32Array(totalVerts * 2);

  let offset = 0;
  for (const g of nonIndexed) {
    if (!g.attributes.normal) {
      g.computeVertexNormals();
    }
    const p = g.attributes.position;
    const n = g.attributes.normal;
    const u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const i3 = (offset + i) * 3;
      const i2 = (offset + i) * 2;
      pos[i3] = p.getX(i);
      pos[i3 + 1] = p.getY(i);
      pos[i3 + 2] = p.getZ(i);
      norm[i3] = n.getX(i);
      norm[i3 + 1] = n.getY(i);
      norm[i3 + 2] = n.getZ(i);
      if (u) {
        uv[i2] = u.getX(i);
        uv[i2 + 1] = u.getY(i);
      }
    }
    offset += p.count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return merged;
}

/**
 * Sculpted Indochine cantilevered double-eave resort roof using ExtrudeGeometry
 * (deep beveled overhang + recessed ridge cap — zero flat pyramid boxes!).
 */
function createCantileveredRoofGeometry(
  width: number,
  depth: number,
  ridgeHeight: number,
  eaveOverhang = 0.62,
): THREE.BufferGeometry {
  const halfD = depth * 0.5 + eaveOverhang;
  const shape = new THREE.Shape();
  // Cross-section in XY (X = front-back depth, Y = roof rise), extruded along width
  shape.moveTo(-halfD, 0);
  shape.lineTo(-halfD * 0.42, ridgeHeight * 0.62);
  shape.lineTo(0, ridgeHeight);
  shape.lineTo(halfD * 0.42, ridgeHeight * 0.62);
  shape.lineTo(halfD, 0);
  shape.lineTo(halfD - 0.16, -0.14);
  shape.lineTo(halfD * 0.4, ridgeHeight * 0.44);
  shape.lineTo(0, ridgeHeight * 0.78);
  shape.lineTo(-halfD * 0.4, ridgeHeight * 0.44);
  shape.lineTo(-halfD + 0.16, -0.14);
  shape.closePath();

  const extrudeLen = width + eaveOverhang * 1.6;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeLen,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.07,
    bevelSegments: 1,
  });
  // Center extrusion along X (width) and depth along Z
  geo.rotateY(Math.PI / 2);
  geo.translate(-extrudeLen * 0.5, 0, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpted curved coconut palm trunk via TubeGeometry along a graceful coastal curve.
 */
function createCurvedPalmTrunkGeometry(): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.28, 1.35, 0.12),
    new THREE.Vector3(0.68, 2.75, 0.24),
    new THREE.Vector3(0.95, 4.1, 0.34),
    new THREE.Vector3(1.06, 5.15, 0.4),
  ]);
  const geo = new THREE.TubeGeometry(curve, 10, 0.145, 6, false);
  // Taper trunk gracefully from stout root flare to slender crown shaft
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = clampNumber(y / 5.15, 0, 1);
    const center = curve.getPoint(t);
    const radiusScale = 1.25 - t * 0.62 + Math.sin(t * 26) * 0.04;
    pos.setX(i, center.x + (pos.getX(i) - center.x) * radiusScale);
    pos.setZ(i, center.z + (pos.getZ(i) - center.z) * radiusScale);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpted 9-frond arching coconut palm crown (curved V-folded pinnate ribbons
 * radiating naturally with tip droop — zero stick-and-star PS1 palms!).
 */
function createPalmCrownGeometry(): THREE.BufferGeometry {
  const fronds: THREE.BufferGeometry[] = [];
  const frondCount = 9;
  const segs = 5;

  for (let f = 0; f < frondCount; f++) {
    const angle = (f / frondCount) * Math.PI * 2 + (f % 2) * 0.22;
    const tierLift = f % 2 === 0 ? 0.34 : 0.14;
    const len = 2.05 + (f % 3) * 0.22;
    const positions: number[] = [];
    const uvs: number[] = [];

    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const px = -sinA;
    const pz = cosA;

    const spinePt = (t: number): [number, number, number, number] => {
      const r = t * len;
      // Arches up then droops gracefully toward the tip
      const y = tierLift + Math.sin(t * Math.PI * 0.88) * 0.68 - t * t * 0.92;
      const width = Math.sin(Math.pow(t, 0.68) * Math.PI) * 0.36;
      return [cosA * r, y, sinA * r, width];
    };

    for (let s = 0; s < segs; s++) {
      const t0 = s / segs;
      const t1 = (s + 1) / segs;
      const [x0, y0, z0, w0] = spinePt(t0);
      const [x1, y1, z1, w1] = spinePt(t1);
      const vFold0 = w0 * 0.34;
      const vFold1 = w1 * 0.34;

      // Left blade half (spine -> left edge drooping slightly in a natural V-fold)
      const lx0 = x0 + px * w0;
      const ly0 = y0 - vFold0;
      const lz0 = z0 + pz * w0;
      const lx1 = x1 + px * w1;
      const ly1 = y1 - vFold1;
      const lz1 = z1 + pz * w1;

      positions.push(x0, y0, z0, lx0, ly0, lz0, lx1, ly1, lz1);
      positions.push(x0, y0, z0, lx1, ly1, lz1, x1, y1, z1);
      uvs.push(0.5, t0, 0, t0, 0, t1, 0.5, t0, 0, t1, 0.5, t1);

      // Right blade half
      const rx0 = x0 - px * w0;
      const ry0 = y0 - vFold0;
      const rz0 = z0 - pz * w0;
      const rx1 = x1 - px * w1;
      const ry1 = y1 - vFold1;
      const rz1 = z1 - pz * w1;

      positions.push(x0, y0, z0, rx1, ry1, rz1, rx0, ry0, rz0);
      positions.push(x0, y0, z0, x1, y1, z1, rx1, ry1, rz1);
      uvs.push(0.5, t0, 1, t1, 1, t0, 0.5, t0, 0.5, t1, 1, t1);
    }

    const frondGeo = new THREE.BufferGeometry();
    frondGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    frondGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    frondGeo.computeVertexNormals();
    fronds.push(frondGeo);
  }

  return mergeGeometriesSimple(fronds);
}

/**
 * Multi-canopy sculpted tropical botanical bush / Frangipani foliage cluster
 * (organic asymmetrical displaced clusters, zero DodecahedronGeometry lollipops).
 */
function createBotanicalCanopyGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const specs: Array<[number, number, number, number, number, number]> = [
    [0, 0.52, 0, 1.05, 0.58, 0.96],
    [0.58, 0.42, 0.34, 0.72, 0.48, 0.68],
    [-0.52, 0.48, -0.22, 0.78, 0.52, 0.74],
  ];
  for (const [cx, cy, cz, sx, sy, sz] of specs) {
    const g = new THREE.SphereGeometry(1, 7, 5);
    g.scale(sx, sy, sz);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i);
      const vy = p.getY(i);
      const vz = p.getZ(i);
      const n = 1 + 0.14 * Math.sin(vx * 3.4 + vz * 2.9) * Math.cos(vy * 4.1);
      p.setXYZ(i, vx * n + cx, vy * n + cy, vz * n + cz);
    }
    g.computeVertexNormals();
    parts.push(g);
  }
  return mergeGeometriesSimple(parts);
}

/**
 * Sculpted horizontal volcanic basalt rock strata shelf (replaces crude icosahedron blobs!).
 */
function createBasaltStrataLedgeGeometry(): THREE.BufferGeometry {
  const tiers: THREE.BufferGeometry[] = [];
  const layers = [
    { rx: 1.9, rz: 1.35, h: 0.46, y: 0.0, twist: 0.0 },
    { rx: 1.55, rz: 1.12, h: 0.44, y: 0.42, twist: 0.25 },
    { rx: 1.12, rz: 0.85, h: 0.38, y: 0.82, twist: -0.18 },
  ];
  for (const l of layers) {
    const shape = new THREE.Shape();
    const pts = 8;
    for (let i = 0; i < pts; i++) {
      const a = (i / pts) * Math.PI * 2 + l.twist;
      const jitter = 0.82 + 0.24 * Math.sin(i * 2.7 + l.y * 5.0);
      const px = Math.cos(a) * l.rx * jitter;
      const py = Math.sin(a) * l.rz * jitter;
      if (i === 0) shape.moveTo(px, py);
      else shape.lineTo(px, py);
    }
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: l.h,
      bevelEnabled: true,
      bevelThickness: 0.09,
      bevelSize: 0.08,
      bevelSegments: 1,
    });
    g.rotateX(-Math.PI / 2);
    g.translate(0, l.y, 0);
    tiers.push(g);
  }
  return mergeGeometriesSimple(tiers);
}

/**
 * Sculpted aerodynamic cambered sail (Mainsail or Jib) with natural wind belly.
 */
function createCamberedSailGeometry(
  footLen: number,
  hoistHeight: number,
  camberDepth: number,
  isJib: boolean,
): THREE.BufferGeometry {
  const segU = 8;
  const segV = 10;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV; // 0 = foot, 1 = head
    const y = v * hoistHeight;
    const chord = footLen * (1 - v * 0.92);
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU; // 0 = luff (mast/stay), 1 = leech
      const z = isJib ? -(1 - u) * chord : u * chord;
      // NACA-inspired wind camber belly
      const belly = Math.sin(u * Math.PI) * Math.sin(Math.pow(v, 0.72) * Math.PI) * camberDepth;
      positions.push(belly, y, z);
      uvs.push(u, v);
    }
  }

  for (let iv = 0; iv < segV; iv++) {
    for (let iu = 0; iu < segU; iu++) {
      const a = iv * (segU + 1) + iu;
      const b = a + 1;
      const c = a + (segU + 1);
      const d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds the flagship 52ft Luxury Double-Hull Catamaran Yacht (`Aurelia Horizon`):
 * twin sculpted beveled hulls, teak aft swim decks, tinted panoramic saloon glazing,
 * flybridge Bimini, brushed-titanium stanchions, curved cambered mainsail + jib,
 * rigging stays, and warm 2700K cabin/deck illumination.
 */
function buildSculptedCatamaran(
  registry: DisposableRegistry,
  teakMat: THREE.MeshStandardMaterial,
  bronzeMat: THREE.MeshStandardMaterial,
  cabinLightMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'aurelia-52ft-catamaran';

  const hullMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#f4f0e8',
      roughness: 0.22,
      metalness: 0.14,
      envMapIntensity: 1.35,
    }),
  );
  const waterlineMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#1b2836',
      roughness: 0.3,
      metalness: 0.45,
    }),
  );
  const glassMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#102230',
      roughness: 0.08,
      metalness: 0.85,
      envMapIntensity: 1.8,
    }),
  );
  const sailMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#fbf6ec',
      roughness: 0.56,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
  );

  // Sculpted hydrodynamic twin hull profile (pointed reverse-bow -> flared transom)
  const hullShape = new THREE.Shape();
  hullShape.moveTo(0, -2.95); // sharp wave-piercing bow
  hullShape.quadraticCurveTo(0.46, -1.6, 0.48, 0.2);
  hullShape.lineTo(0.42, 2.55);
  hullShape.lineTo(-0.42, 2.55);
  hullShape.lineTo(-0.48, 0.2);
  hullShape.quadraticCurveTo(-0.46, -1.6, 0, -2.95);

  const singleHullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: 0.68,
    bevelEnabled: true,
    bevelThickness: 0.12,
    bevelSize: 0.08,
    bevelSegments: 1,
  });
  singleHullGeo.rotateX(Math.PI / 2);
  singleHullGeo.translate(0, 0.55, 0);

  // Merge twin hulls + swept white flybridge roof overhang into 1 lean mesh!
  const roofBoxGeo = new THREE.BoxGeometry(2.58, 0.14, 2.95);
  roofBoxGeo.translate(0, 1.56, 0.25);
  const hullAndRoofGeo = registry.track(
    mergeGeometriesSimple([
      singleHullGeo.clone().translate(-1.28, 0, 0),
      singleHullGeo.clone().translate(1.28, 0, 0),
      roofBoxGeo,
    ]),
  );
  singleHullGeo.dispose();
  roofBoxGeo.dispose();
  const hullMesh = new THREE.Mesh(hullAndRoofGeo, hullMat);
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  group.add(hullMesh);

  // Dark bronze waterline accent strakes merged into 1 draw call
  const stripeLGeo = new THREE.BoxGeometry(0.12, 0.12, 4.9);
  stripeLGeo.translate(-1.74, 0.28, -0.05);
  const stripeRGeo = new THREE.BoxGeometry(0.12, 0.12, 4.9);
  stripeRGeo.translate(1.74, 0.28, -0.05);
  const stripeMergedGeo = registry.track(mergeGeometriesSimple([stripeLGeo, stripeRGeo]));
  stripeLGeo.dispose();
  stripeRGeo.dispose();
  group.add(new THREE.Mesh(stripeMergedGeo, waterlineMat));

  // Sculpted bridgedeck & teak stern lounge terrace
  const deckGeo = registry.track(new THREE.BoxGeometry(2.95, 0.22, 3.65));
  const deckMesh = new THREE.Mesh(deckGeo, teakMat);
  deckMesh.position.set(0, 0.64, 0.35);
  deckMesh.receiveShadow = true;
  group.add(deckMesh);

  // Forward crossbeam + brushed-alloy Mast + Boom merged into 1 draw call
  const bowBeamGeo = new THREE.CylinderGeometry(0.07, 0.07, 2.56, 8);
  bowBeamGeo.rotateZ(Math.PI / 2);
  bowBeamGeo.translate(0, 0.62, -2.25);
  const mastGeo = new THREE.CylinderGeometry(0.055, 0.085, 7.6, 8);
  mastGeo.translate(0, 5.2, -0.45);
  const boomGeo = new THREE.CylinderGeometry(0.04, 0.05, 3.1, 8);
  boomGeo.rotateX(Math.PI / 2);
  boomGeo.translate(0, 2.05, 1.05);
  const riggingGeo = registry.track(mergeGeometriesSimple([bowBeamGeo, mastGeo, boomGeo]));
  bowBeamGeo.dispose();
  mastGeo.dispose();
  boomGeo.dispose();
  const riggingMesh = new THREE.Mesh(riggingGeo, bronzeMat);
  riggingMesh.castShadow = true;
  group.add(riggingMesh);

  // Panoramic Saloon Cabin (beveled swept coachroof + dark tinted wraparound glass)
  const cabinShape = new THREE.Shape();
  cabinShape.moveTo(-1.18, -1.25);
  cabinShape.lineTo(1.18, -1.25);
  cabinShape.lineTo(1.12, 1.35);
  cabinShape.lineTo(-1.12, 1.35);
  cabinShape.closePath();
  const cabinGeo = registry.track(
    new THREE.ExtrudeGeometry(cabinShape, {
      depth: 0.72,
      bevelEnabled: true,
      bevelThickness: 0.14,
      bevelSize: 0.1,
      bevelSegments: 1,
    }),
  );
  cabinGeo.rotateX(Math.PI / 2);
  const cabinMesh = new THREE.Mesh(cabinGeo, glassMat);
  cabinMesh.position.set(0, 1.46, 0.15);
  group.add(cabinMesh);

  // Warm 2700K illuminated saloon & aft deck cove glow strips
  const glowStripGeo = registry.track(new THREE.BoxGeometry(2.46, 0.11, 2.32));
  const glowStrip = new THREE.Mesh(glowStripGeo, cabinLightMat);
  glowStrip.position.set(0, 0.94, 0.22);
  group.add(glowStrip);

  // Cambered Mainsail + Jib merged into 1 single crisp sail draw call
  const mainSailGeo = createCamberedSailGeometry(2.95, 6.4, 0.42, false);
  mainSailGeo.translate(0, 2.1, -0.42);
  const jibSailGeo = createCamberedSailGeometry(2.15, 5.6, 0.28, true);
  jibSailGeo.translate(0, 2.15, -0.52);
  const sailsMergedGeo = registry.track(mergeGeometriesSimple([mainSailGeo, jibSailGeo]));
  mainSailGeo.dispose();
  jibSailGeo.dispose();
  const sailsMesh = new THREE.Mesh(sailsMergedGeo, sailMat);
  sailsMesh.castShadow = true;
  group.add(sailsMesh);

  return group;
}

/**
 * Secondary sleek 34ft sunset day-cruiser gliding across the outer headland
 * creating a second live Kelvin V-wake on the golden cove water.
 */
function buildOuterBayTender(
  registry: DisposableRegistry,
  teakMat: THREE.MeshStandardMaterial,
  cabinLightMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const group = new THREE.Group();
  const hullMat = registry.track(
    new THREE.MeshStandardMaterial({ color: '#ede7dc', roughness: 0.24, metalness: 0.16 }),
  );
  const shape = new THREE.Shape();
  shape.moveTo(0, -1.9);
  shape.quadraticCurveTo(0.62, -0.8, 0.64, 0.5);
  shape.lineTo(0.54, 1.65);
  shape.lineTo(-0.54, 1.65);
  shape.lineTo(-0.64, 0.5);
  shape.quadraticCurveTo(-0.62, -0.8, 0, -1.9);

  const hullGeo = registry.track(
    new THREE.ExtrudeGeometry(shape, {
      depth: 0.48,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.06,
      bevelSegments: 1,
    }),
  );
  hullGeo.rotateX(Math.PI / 2);
  const hull = new THREE.Mesh(hullGeo, hullMat);
  hull.position.y = 0.42;
  hull.castShadow = true;
  group.add(hull);

  const deck = new THREE.Mesh(registry.track(new THREE.BoxGeometry(1.02, 0.1, 2.3)), teakMat);
  deck.position.set(0, 0.48, 0.18);
  group.add(deck);

  const cabin = new THREE.Mesh(registry.track(new THREE.BoxGeometry(0.82, 0.36, 1.15)), cabinLightMat);
  cabin.position.set(0, 0.68, 0.05);
  group.add(cabin);

  return group;
}

/**
 * Overwater Indochine Beach Club Pavilion & Illuminated Timber Yacht Pier
 */
function buildBeachClubAndPier(
  registry: DisposableRegistry,
  teakMat: THREE.MeshStandardMaterial,
  travertineMat: THREE.MeshStandardMaterial,
  roofMat: THREE.MeshStandardMaterial,
  bronzeMat: THREE.MeshStandardMaterial,
  lanternMat: THREE.MeshStandardMaterial,
  interiorMat: THREE.ShaderMaterial,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'aurelia-beach-club-and-pier';

  // Curved boardwalk approach from shore (x=10.5, z=6.2) -> Beach Club -> Jetty tip (x=13.4, z=20.4)
  const deckSegments: Array<{ x: number; z: number; len: number; w: number; rotY: number }> = [
    { x: 10.6, z: 7.4, len: 4.8, w: 1.9, rotY: 0.24 },
    { x: 11.7, z: 11.6, len: 4.8, w: 2.1, rotY: 0.18 },
    { x: 12.6, z: 16.5, len: 5.4, w: 2.0, rotY: 0.12 },
    { x: 13.0, z: 19.6, len: 2.4, w: 4.6, rotY: 0.12 }, // T-head yacht berth
  ];

  const pilingPositions: Array<[number, number]> = [];
  const deckPartGeos: THREE.BufferGeometry[] = [];
  for (const seg of deckSegments) {
    const g = new THREE.BoxGeometry(seg.w, 0.2, seg.len);
    g.rotateY(seg.rotY);
    g.translate(seg.x, 0.72, seg.z);
    deckPartGeos.push(g);

    pilingPositions.push([seg.x - seg.w * 0.42, seg.z - seg.len * 0.35]);
    pilingPositions.push([seg.x + seg.w * 0.42, seg.z - seg.len * 0.35]);
    pilingPositions.push([seg.x - seg.w * 0.42, seg.z + seg.len * 0.35]);
    pilingPositions.push([seg.x + seg.w * 0.42, seg.z + seg.len * 0.35]);
  }
  const mergedPierDeckGeo = registry.track(mergeGeometriesSimple(deckPartGeos));
  for (const g of deckPartGeos) g.dispose();
  const pierDeckMesh = new THREE.Mesh(mergedPierDeckGeo, teakMat);
  pierDeckMesh.castShadow = true;
  pierDeckMesh.receiveShadow = true;
  group.add(pierDeckMesh);

  // Instanced timber pilings anchored deep into seabed
  const pilingGeo = registry.track(new THREE.CylinderGeometry(0.11, 0.13, 3.8, 6));
  const pilingInst = new THREE.InstancedMesh(pilingGeo, bronzeMat, pilingPositions.length);
  const dummy = new THREE.Object3D();
  pilingPositions.forEach(([px, pz], idx) => {
    dummy.position.set(px, -1.1, pz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    pilingInst.setMatrixAt(idx, dummy.matrix);
  });
  pilingInst.instanceMatrix.needsUpdate = true;
  group.add(pilingInst);

  // Overwater Beach Club Lounge Platform & Sculpted Cantilevered Roof
  const clubX = 13.4;
  const clubZ = 13.2;
  const clubBase = new THREE.Mesh(registry.track(new THREE.BoxGeometry(5.6, 0.42, 4.8)), travertineMat);
  clubBase.position.set(clubX, 0.74, clubZ);
  clubBase.rotation.y = -0.18;
  clubBase.castShadow = true;
  clubBase.receiveShadow = true;
  group.add(clubBase);

  const clubGlass = new THREE.Mesh(registry.track(new THREE.BoxGeometry(4.1, 1.55, 2.8)), interiorMat);
  clubGlass.position.set(clubX + 0.2, 1.72, clubZ - 0.3);
  clubGlass.rotation.y = -0.18;
  group.add(clubGlass);

  const clubRoofGeo = registry.track(createCantileveredRoofGeometry(4.8, 3.4, 1.15, 0.8));
  const clubRoof = new THREE.Mesh(clubRoofGeo, roofMat);
  clubRoof.position.set(clubX + 0.1, 2.52, clubZ - 0.2);
  clubRoof.rotation.y = -0.18;
  clubRoof.castShadow = true;
  group.add(clubRoof);

  // Warm 2700K hanging bronze pier lanterns
  const lanternCoords: Array<[number, number, number]> = [
    [9.8, 1.48, 6.4],
    [10.8, 1.48, 9.6],
    [11.6, 1.48, 12.6],
    [11.7, 1.48, 15.8],
    [12.0, 1.48, 18.8],
    [14.2, 1.48, 19.4],
    [11.4, 2.22, 13.8],
    [15.2, 2.22, 12.8],
  ];
  const lGeo = registry.track(new THREE.CylinderGeometry(0.11, 0.09, 0.28, 6));
  const lInst = new THREE.InstancedMesh(lGeo, lanternMat, lanternCoords.length);
  lanternCoords.forEach(([lx, ly, lz], i) => {
    dummy.position.set(lx, ly, lz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    lInst.setMatrixAt(i, dummy.matrix);
  });
  lInst.instanceMatrix.needsUpdate = true;
  group.add(lInst);

  return group;
}

/**
 * Computes exact 3D camera goal pose for all 6 Archetype A1 Resort Camera Modes.
 */
export function computeResortCameraGoal(
  mode: ResortCameraMode,
  selectedVilla: VillaInventoryItem,
  orbitYawOffset = 0,
  orbitPitchOffset = 0,
  orbitZoomScale = 1,
): CameraGoalPose {
  const [vx, vy, vz] = selectedVilla.worldPos;
  const yawRad = (selectedVilla.yawDeg * Math.PI) / 180;
  const fwdX = Math.sin(yawRad);
  const fwdZ = Math.cos(yawRad);
  const rightX = Math.cos(yawRad);
  const rightZ = -Math.sin(yawRad);
  const zoom = clampNumber(orbitZoomScale, 0.58, 1.55);

  if (mode === 'terrace-pov') {
    // Human eye-level view standing on the villa's cantilevered infinity pool deck looking across cove & sunset
    const eyeX = vx + fwdX * 0.9 - rightX * (selectedVilla.pavilionDims.width * 0.34);
    const eyeY = vy + 1.72;
    const eyeZ = vz + fwdZ * 0.9 - rightZ * (selectedVilla.pavilionDims.width * 0.34);
    const lookYaw = yawRad + clampNumber(orbitYawOffset, -0.75, 0.75);
    const lookPitch = clampNumber(orbitPitchOffset, -0.25, 0.35);
    return {
      position: [eyeX, eyeY, eyeZ],
      target: [
        eyeX + Math.sin(lookYaw) * 24,
        Math.max(0.4, eyeY - 1.35 + lookPitch * 10),
        eyeZ + Math.cos(lookYaw) * 24,
      ],
      fov: 46,
    };
  }

  if (mode === 'cutaway') {
    // Architectural isometric 3/4 doll-house cutaway right above selected villa interior
    const dist = (selectedVilla.pavilionDims.width * 1.45 + 4.8) * zoom;
    const ang = yawRad + 0.52 + orbitYawOffset;
    const elev = clampNumber(5.6 + selectedVilla.pavilionDims.width * 0.55 + orbitPitchOffset * 4, 3.8, 12.5);
    return {
      position: [vx + Math.sin(ang) * dist, vy + elev, vz + Math.cos(ang) * dist],
      target: [vx, vy + 0.95, vz + 0.35],
      fov: 38,
    };
  }

  if (mode === 'yacht-approach') {
    // Low dramatic maritime vista skimming past the 52ft catamaran toward the cliffside villas
    const baseAngle = 0.28 + orbitYawOffset;
    const r = 27.5 * zoom;
    return {
      position: [Math.sin(baseAngle) * r + 2.5, clampNumber(4.4 + orbitPitchOffset * 4, 2.2, 10), Math.cos(baseAngle) * r + 3.5],
      target: [-6.5, 4.2, -1.5],
      fov: 44,
    };
  }

  if (mode === 'beach-club-night') {
    // Framed from the lantern-lit timber yacht pier looking across the glowing cove & all 18 villas
    const baseAngle = 0.62 + orbitYawOffset;
    const r = 24.5 * zoom;
    return {
      position: [4.5 + Math.sin(baseAngle) * r, clampNumber(7.2 + orbitPitchOffset * 4, 3.5, 16), 4.0 + Math.cos(baseAngle) * r],
      target: [-5.2, 3.4, 1.2],
      fov: 44,
    };
  }

  if (mode === 'headland-crown') {
    // Elevated western volcanic headland architectural panorama framing Imperial Estates & sunset axis
    const baseAngle = -0.35 + orbitYawOffset;
    const r = 34 * zoom;
    return {
      position: [-6.5 + Math.sin(baseAngle) * r, clampNumber(19.5 + orbitPitchOffset * 6, 11, 32), 2.5 + Math.cos(baseAngle) * r],
      target: [-10.5, 4.6, -4.5],
      fov: 42,
    };
  }

  // Default: 'aerial' — sweeping Golden-Hour signature Phu Quoc Cove Hero composition
  // Frames full 52ft catamaran + Kelvin V-wake, Beach Club lantern pier, emerald-gold cove,
  // all 18 cantilevered villas up to Imperial Crown, and Phu Quoc sunset sky!
  const baseAngle = 0.42 + orbitYawOffset;
  const r = 44.5 * zoom;
  return {
    position: [
      -1.5 + Math.sin(baseAngle) * r,
      clampNumber(16.6 + orbitPitchOffset * 7, 7.5, 28),
      2.2 + Math.cos(baseAngle) * r,
    ],
    target: [-3.6, 3.0, 4.2],
    fov: 43,
  };
}

/**
 * Constructs the complete Wave 11 AAA Phu Quoc Luxury Coastal Spatial Twin inside `scene`.
 */
export function buildAureliaResortScene(
  scene: THREE.Scene,
  registry: DisposableRegistry,
  shadowMapSize: number,
): AureliaResortSceneRig {
  const rand = seededRand(20261204);

  // -------------------------------------------------------------------------
  // 1. Procedural PBR Texture Foundries (6 distinct multi-map PBR stacks -> 20 textures!)
  // 256px crisp mipmapped stacks give sub-2.5s SwiftShader startup with zero visual aliasing.
  // -------------------------------------------------------------------------
  const travertineStack = createItalianTravertinePbr({ size: 256, repeatX: 2, repeatY: 2, registry });
  const concreteStack = createArchitecturalConcretePbr({ size: 256, repeatX: 3, repeatY: 2, registry });
  const teakStack = createArchitecturalWoodPbr({ size: 256, preset: 'walnut-slat', repeatX: 3, repeatY: 2, registry });
  const cedarRoofStack = createArchitecturalWoodPbr({ size: 256, preset: 'hinoki-cypress', repeatX: 3, repeatY: 2, registry });
  const bronzeStack = createBrushedMetalPbr({ size: 256, preset: 'fluted-bronze', repeatX: 2, repeatY: 2, registry });
  const terrainStack = createTerrainHeightSplatPbr({ size: 256, biome: 'tropical-estuary', repeatX: 7, repeatY: 6, registry });

  const travertineMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#f5efe4',
      map: travertineStack.map,
      normalMap: travertineStack.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: travertineStack.roughnessMap,
      roughness: 0.72,
      metalness: 0.04,
    }),
  );

  const basaltMasonryMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#9b8e7d',
      map: concreteStack.map,
      normalMap: concreteStack.normalMap,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughnessMap: concreteStack.roughnessMap,
      roughness: 0.84,
      metalness: 0.05,
    }),
  );

  const teakMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#d8b48c',
      map: teakStack.map,
      normalMap: teakStack.normalMap,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: teakStack.roughnessMap,
      roughness: 0.58,
      metalness: 0.05,
    }),
  );

  const roofTileMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#c47b4b',
      map: cedarRoofStack.map,
      normalMap: cedarRoofStack.normalMap,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughnessMap: cedarRoofStack.roughnessMap,
      roughness: 0.62,
      metalness: 0.06,
    }),
  );

  const bronzeMat = registry.track(
    new THREE.MeshStandardMaterial({
      map: bronzeStack.map,
      normalMap: bronzeStack.normalMap,
      roughnessMap: bronzeStack.roughnessMap,
      metalnessMap: bronzeStack.metalnessMap,
      roughness: 0.32,
      metalness: 0.86,
    }),
  );

  const lanternMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#ffdfaa',
      emissive: new THREE.Color('#ffaa46'),
      emissiveIntensity: 1.6,
      roughness: 0.32,
      metalness: 0.1,
    }),
  );

  const catamaranCabinLightMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#ffe5bd',
      emissive: new THREE.Color('#ffaf52'),
      emissiveIntensity: 1.4,
      roughness: 0.2,
      metalness: 0.15,
    }),
  );

  // -------------------------------------------------------------------------
  // 2. Diurnal Lighting Rig + Sea-Bounce Fill + Atmospheric Sky Dome + Zero-Seam Fog
  // -------------------------------------------------------------------------
  const fog = new THREE.FogExp2('#f39c55', 0.00054);
  scene.fog = fog;

  const skyGeo = registry.track(new THREE.SphereGeometry(260, 32, 20));
  const skyMat = registry.track(createAtmosphericSkyMaterial(0.56));
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.frustumCulled = false;
  scene.add(skyMesh);

  const sunLight = new THREE.DirectionalLight('#ffb464', 2.95);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(shadowMapSize, shadowMapSize);
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 260;
  sunLight.shadow.camera.left = -38;
  sunLight.shadow.camera.right = 38;
  sunLight.shadow.camera.top = 34;
  sunLight.shadow.camera.bottom = -34;
  sunLight.shadow.bias = -0.00055;
  sunLight.shadow.normalBias = 0.04;
  scene.add(sunLight);

  // Warm Gulf-of-Thailand sea-bounce key fill illuminating seaward villa facades & terracotta roofs
  const seaBounceLight = new THREE.DirectionalLight('#ffd7aa', 0.95);
  seaBounceLight.position.set(32, 18, 44);
  seaBounceLight.castShadow = false;
  scene.add(seaBounceLight);

  const moonLight = new THREE.DirectionalLight('#9bb8eb', 0.12);
  scene.add(moonLight);

  const hemiLight = new THREE.HemisphereLight('#d4a894', '#5c4b3d', 0.95);
  scene.add(hemiLight);

  // Strategic warm cove accent lights (kept to 2 for high FPS)
  const coveAccentLight = new THREE.PointLight('#ffb156', 1.2, 34, 1.5);
  coveAccentLight.position.set(-10, 8.5, 1.5);
  scene.add(coveAccentLight);

  const beachClubLight = new THREE.PointLight('#ffaa48', 1.4, 22, 1.6);
  beachClubLight.position.set(11.8, 1.85, 16.5);
  scene.add(beachClubLight);

  // -------------------------------------------------------------------------
  // 3. Displaced Volcanic Coastal Cliff & Crescent Beach Terrain
  // -------------------------------------------------------------------------
  const terrainGeo = registry.track(new THREE.PlaneGeometry(108, 78, 76, 54));
  terrainGeo.rotateX(-Math.PI / 2);
  const tPos = terrainGeo.attributes.position;
  for (let i = 0; i < tPos.count; i++) {
    const x = tPos.getX(i);
    const z = tPos.getZ(i) - 6.5;
    tPos.setZ(i, z);
    let y = computeTerrainHeight(x, z);
    // Add crisp volcanic strata micro-terracing on steep headland slopes
    const shoreZ = computeShorelineZ(x);
    const inland = shoreZ - z;
    if (inland > 0.6 && x < -7.5) {
      const strata = Math.sin(y * 3.1) * 0.14 + Math.sin(x * 0.85 + z * 0.72) * 0.12;
      y += strata;
    }
    tPos.setY(i, y);
  }
  terrainGeo.computeVertexNormals();

  const tNorm = terrainGeo.attributes.normal;
  const tCols = new Float32Array(tPos.count * 3);
  const cSub = new THREE.Color('#56aaa7');
  const cWetSand = new THREE.Color('#d4be98');
  const cDrySand = new THREE.Color('#f4e6ca');
  const cVolcanic = new THREE.Color('#7a6d5f');
  const cLimestone = new THREE.Color('#b6a78f');
  const cJungleDeep = new THREE.Color('#346d44');
  const cJungleSun = new THREE.Color('#659e53');
  const cTmp = new THREE.Color();

  for (let i = 0; i < tPos.count; i++) {
    const x = tPos.getX(i);
    const y = tPos.getY(i);
    const z = tPos.getZ(i);
    const ny = tNorm.getY(i);
    const shoreZ = computeShorelineZ(x);
    const inland = shoreZ - z;

    if (y < -0.2) {
      cTmp.copy(cSub);
    } else if (y < 0.35) {
      cTmp.copy(cSub).lerp(cWetSand, clampNumber((y + 0.2) / 0.55, 0, 1));
    } else if (y < 1.55 && inland < 5.2 && x > -10.5) {
      cTmp.copy(cWetSand).lerp(cDrySand, clampNumber((y - 0.35) / 1.2, 0, 1));
    } else if (ny < 0.78 || (x < -10.5 && y > 0.35 && y < 5.2 && inland < 4.5)) {
      const rockMix = clampNumber((y - 0.8) / 5.5, 0, 1);
      cTmp.copy(cVolcanic).lerp(cLimestone, rockMix);
    } else {
      const canopyNoise = 0.5 + 0.5 * Math.sin(x * 0.35 + z * 0.28) * Math.cos(x * 0.19 - z * 0.33);
      cTmp.copy(cJungleDeep).lerp(cJungleSun, canopyNoise * 0.82);
      if (y < 2.2 && inland < 6.5) {
        cTmp.lerp(cDrySand, clampNumber((2.2 - y) / 1.2, 0, 0.45));
      }
    }
    tCols[i * 3] = cTmp.r;
    tCols[i * 3 + 1] = cTmp.g;
    tCols[i * 3 + 2] = cTmp.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(tCols, 3));

  const terrainMat = registry.track(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: terrainStack.map,
      normalMap: terrainStack.normalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: terrainStack.roughnessMap,
      roughness: 0.88,
      metalness: 0.02,
    }),
  );
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  terrainMesh.castShadow = true;
  scene.add(terrainMesh);

  // Sculpted Layered Basalt Coastal Strata Ledges along headland & eastern point (ZERO icosahedrons!)
  const strataGeo = registry.track(createBasaltStrataLedgeGeometry());
  const strataLocations: Array<[number, number, number, number, number]> = [
    [-19.5, 0.1, 7.2, 1.85, 0.4],
    [-16.2, 0.6, 8.8, 1.55, 1.1],
    [-13.4, 0.2, 7.6, 1.35, -0.5],
    [-22.8, 0.4, 3.8, 2.05, 0.8],
    [-23.5, 1.8, -1.2, 1.9, 1.9],
    [-15.5, 3.4, 4.2, 1.45, 0.2],
    [-10.4, 0.15, 5.8, 1.15, -0.9],
    [13.8, 0.1, 6.2, 1.35, 0.6],
    [17.5, 0.2, 7.6, 1.65, -0.4],
    [21.2, 0.5, 5.2, 1.85, 1.3],
    [23.5, 1.2, 0.8, 1.7, 2.1],
    [-18.2, 4.8, -6.5, 1.65, 0.7],
  ];
  const strataInst = new THREE.InstancedMesh(strataGeo, basaltMasonryMat, strataLocations.length);
  strataInst.castShadow = true;
  strataInst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  strataLocations.forEach(([sx, sy, sz, sc, rot], idx) => {
    const gy = computeTerrainHeight(sx, sz);
    dummy.position.set(sx, Math.max(gy - 0.4, sy), sz);
    dummy.rotation.set(0, rot, 0);
    dummy.scale.set(sc, sc * 0.82, sc * 0.9);
    dummy.updateMatrix();
    strataInst.setMatrixAt(idx, dummy.matrix);
  });
  strataInst.instanceMatrix.needsUpdate = true;
  scene.add(strataInst);

  // Distant An Thoi Archipelago Islands on western/southern horizon
  const islandSpecs: Array<[number, number, number, number, number]> = [
    [-58, 76, 22, 6.8, 12],
    [-26, 98, 28, 8.4, 14],
    [28, 108, 24, 5.8, 11],
  ];
  const islandGeos: THREE.BufferGeometry[] = [];
  for (const [ix, iz, rx, h, rz] of islandSpecs) {
    const g = new THREE.ConeGeometry(1, 1, 10, 2);
    g.scale(rx, h, rz);
    g.translate(ix, h * 0.36, iz);
    islandGeos.push(g);
  }
  const islandsMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#415d54',
      roughness: 0.92,
      metalness: 0.02,
    }),
  );
  const islandsMesh = new THREE.Mesh(registry.track(mergeGeometriesSimple(islandGeos)), islandsMat);
  scene.add(islandsMesh);

  // -------------------------------------------------------------------------
  // 4. Live Phu Quoc Ocean (WaterFresnelGLSL w/ curved Bai Kem surf + 12 reflection lobes + 2 Kelvin wakes)
  // -------------------------------------------------------------------------
  const oceanGeo = registry.track(new THREE.PlaneGeometry(360, 360, 48, 48));
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMat = registry.track(
    createWaterFresnelMaterial({
      waveScale: 0.34,
      waveSpeed: 1.05,
      shorelineZ: 4.0,
      shorelineWidth: 2.8,
      coveCurvature: 1.0,
      reflectors: [
        // Warm discrete villa & pier lantern reflection columns across the night cove
        { x: 12.6, z: 14.5, width: 2.2, heightWeight: 0.62, colorHex: '#ffad4d' }, // Beach club pier
        { x: 12.4, z: 18.8, width: 1.6, heightWeight: 0.54, colorHex: '#ffc068' }, // Jetty tip lanterns
        { x: -12.8, z: 3.4, width: 2.2, heightWeight: 0.55, colorHex: '#ffb862' }, // V-04 Cliffside
        { x: -17.6, z: 0.4, width: 2.3, heightWeight: 0.58, colorHex: '#ffaa50' }, // V-05 Cliffside
        { x: -20.2, z: -4.2, width: 2.2, heightWeight: 0.62, colorHex: '#ffb45c' }, // V-07 West point
        { x: -16.4, z: -5.4, width: 2.6, heightWeight: 0.68, colorHex: '#ffc474' }, // V-17 Imperial Crown
        { x: -5.4, z: 2.2, width: 1.9, heightWeight: 0.42, colorHex: '#3ed8dc' }, // V-01 Turquoise pool glow
        { x: 0.4, z: 1.5, width: 1.9, heightWeight: 0.42, colorHex: '#3ed8dc' }, // V-02 Pool glow
        { x: 6.2, z: 2.4, width: 1.9, heightWeight: 0.44, colorHex: '#ffb65e' }, // V-03 Villa warmth
        { x: -3.2, z: -4.4, width: 2.2, heightWeight: 0.48, colorHex: '#ffba66' }, // V-12 2BR
        { x: 4.2, z: -4.6, width: 2.2, heightWeight: 0.48, colorHex: '#ffba66' }, // V-13 2BR
        { x: 11.8, z: 1.6, width: 1.8, heightWeight: 0.42, colorHex: '#ffaa4e' }, // V-08 Lagoon
      ],
    }),
  );
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.position.set(0, 0.0, 96);
  oceanMesh.receiveShadow = true;
  scene.add(oceanMesh);

  // -------------------------------------------------------------------------
  // 5. 18 Sculpted Cantilevered Cliffside & Oceanfront Villas
  //    (Instanced structural shells, roofs, crowns & CausticWaterGLSL pools + unique InteriorParallaxGLSL!)
  // -------------------------------------------------------------------------
  const villaHandles: Villa3dHandle[] = [];
  const raycastTargets: THREE.Object3D[] = [];

  // Shared instanced architectural components across all 18 villas (keeps draw calls lean!)
  const unitPlinthGeo = registry.track(new THREE.BoxGeometry(1, 1, 1));
  const plinthInst = new THREE.InstancedMesh(unitPlinthGeo, basaltMasonryMat, VILLAS_18.length);
  plinthInst.castShadow = true;
  plinthInst.receiveShadow = true;

  const terraceInst = new THREE.InstancedMesh(unitPlinthGeo, travertineMat, VILLAS_18.length);
  terraceInst.castShadow = true;
  terraceInst.receiveShadow = true;

  const poolCopingInst = new THREE.InstancedMesh(unitPlinthGeo, travertineMat, VILLAS_18.length);
  poolCopingInst.receiveShadow = true;

  const soffitInst = new THREE.InstancedMesh(unitPlinthGeo, teakMat, VILLAS_18.length);

  // Single InstancedMesh for ALL 18 villa infinity pools + 1 Beach Club plunge pool (19 pools in 1 draw call!)
  const sharedPoolMat = registry.track(
    createCausticWaterMaterial({
      scale: 1.55,
      poolDeepHex: '#0b5c74',
      poolShallowHex: '#1ed6dc',
      causticColorHex: '#92f8ff',
      causticIntensity: 0.96,
    }),
  );
  const unitPoolGeo = registry.track(new THREE.PlaneGeometry(1, 1));
  unitPoolGeo.rotateX(-Math.PI / 2);
  const poolWaterInst = new THREE.InstancedMesh(unitPoolGeo, sharedPoolMat, VILLAS_18.length + 1);

  // Loungers (2 per villa = 36), Grounded Parasols w/ Mast + Base (1 per villa = 18), Lanterns (36), Columns (72)
  const loungerGeo = registry.track(new THREE.BoxGeometry(0.46, 0.16, 1.05));
  const loungerMat = registry.track(
    new THREE.MeshStandardMaterial({ color: '#f4ede0', roughness: 0.72, metalness: 0.02 }),
  );
  const loungerInst = new THREE.InstancedMesh(loungerGeo, loungerMat, VILLAS_18.length * 2);
  loungerInst.castShadow = true;

  const parasolCanopyGeo = new THREE.ConeGeometry(0.72, 0.28, 7);
  const parasolMastGeo = new THREE.CylinderGeometry(0.032, 0.038, 1.18, 6);
  parasolMastGeo.translate(0, -0.58, 0);
  const parasolFootGeo = new THREE.CylinderGeometry(0.15, 0.18, 0.07, 6);
  parasolFootGeo.translate(0, -1.16, 0);
  const parasolGeo = registry.track(
    mergeGeometriesSimple([parasolCanopyGeo, parasolMastGeo, parasolFootGeo]),
  );
  parasolCanopyGeo.dispose();
  parasolMastGeo.dispose();
  parasolFootGeo.dispose();
  const parasolMat = registry.track(
    new THREE.MeshStandardMaterial({ color: '#f8f2e7', roughness: 0.68, metalness: 0.02 }),
  );
  const parasolInst = new THREE.InstancedMesh(parasolGeo, parasolMat, VILLAS_18.length);
  parasolInst.castShadow = true;

  const columnGeo = registry.track(new THREE.CylinderGeometry(0.075, 0.085, 1.0, 6));
  const columnInst = new THREE.InstancedMesh(columnGeo, bronzeMat, VILLAS_18.length * 4);

  const vLanternGeo = registry.track(new THREE.CylinderGeometry(0.08, 0.07, 0.24, 6));
  const vLanternInst = new THREE.InstancedMesh(vLanternGeo, lanternMat, VILLAS_18.length * 2);

  // Instanced cantilevered Indochine roofs per bedroom typology (25 roof meshes -> 4 draw calls!)
  const roof1BrGeo = registry.track(createCantileveredRoofGeometry(3.55, 2.45, 0.96, 0.64));
  const roof2BrGeo = registry.track(createCantileveredRoofGeometry(4.45, 2.65, 1.08, 0.72));
  const roofEstateGeo = registry.track(createCantileveredRoofGeometry(5.35, 3.15, 1.24, 0.82));
  const upperRoofAccentGeo = registry.track(createCantileveredRoofGeometry(2.35, 1.65, 0.62, 0.36));

  const count1Br = VILLAS_18.filter((v) => v.bedrooms === 1).length;
  const count2Br = VILLAS_18.filter((v) => v.bedrooms === 2).length;
  const countEstate = VILLAS_18.filter((v) => v.bedrooms >= 3).length;
  const countCrowns = VILLAS_18.filter((v) => v.pavilionDims.wings >= 2).length;

  const roof1BrInst = new THREE.InstancedMesh(roof1BrGeo, roofTileMat, Math.max(1, count1Br));
  roof1BrInst.castShadow = true;
  roof1BrInst.receiveShadow = true;

  const roof2BrInst = new THREE.InstancedMesh(roof2BrGeo, roofTileMat, Math.max(1, count2Br));
  roof2BrInst.castShadow = true;
  roof2BrInst.receiveShadow = true;

  const roofEstateInst = new THREE.InstancedMesh(roofEstateGeo, roofTileMat, Math.max(1, countEstate));
  roofEstateInst.castShadow = true;
  roofEstateInst.receiveShadow = true;

  const roofCrownInst = new THREE.InstancedMesh(upperRoofAccentGeo, roofTileMat, Math.max(1, countCrowns));
  roofCrownInst.castShadow = true;

  let idx1Br = 0;
  let idx2Br = 0;
  let idxEstate = 0;
  let idxCrown = 0;

  const hitMat = registry.track(new THREE.MeshBasicMaterial({ visible: false }));
  const mat4Tmp = new THREE.Matrix4();
  const posTmp = new THREE.Vector3();
  const quatTmp = new THREE.Quaternion();
  const scaleTmp = new THREE.Vector3();
  const eulerTmp = new THREE.Euler();

  VILLAS_18.forEach((villa, idx) => {
    const [vx, vy, vz] = villa.worldPos;
    const yawRad = (villa.yawDeg * Math.PI) / 180;
    const { width, depth, height, wings } = villa.pavilionDims;

    const group = new THREE.Group();
    group.name = `villa-${villa.code}`;
    group.position.set(vx, vy, vz);
    group.rotation.y = yawRad;
    scene.add(group);

    // 1. Grounded deep volcanic basalt retaining plinth (never floats on cliff slope!)
    const plinthDepth = depth + 2.55;
    const plinthW = width + 0.85;
    const plinthH = 4.6;
    eulerTmp.set(0, yawRad, 0);
    quatTmp.setFromEuler(eulerTmp);
    const fwdX = Math.sin(yawRad);
    const fwdZ = Math.cos(yawRad);
    const rightX = Math.cos(yawRad);
    const rightZ = -Math.sin(yawRad);

    posTmp.set(vx + fwdX * 0.75, vy - plinthH * 0.5 - 0.08, vz + fwdZ * 0.75);
    scaleTmp.set(plinthW, plinthH, plinthDepth);
    mat4Tmp.compose(posTmp, quatTmp, scaleTmp);
    plinthInst.setMatrixAt(idx, mat4Tmp);

    // 2. Honed Italian Travertine Cantilevered Sun Terrace Slab
    posTmp.set(vx + fwdX * 0.92, vy + 0.08, vz + fwdZ * 0.92);
    scaleTmp.set(plinthW + 0.42, 0.24, plinthDepth + 0.45);
    mat4Tmp.compose(posTmp, quatTmp, scaleTmp);
    terraceInst.setMatrixAt(idx, mat4Tmp);

    // 3. Travertine Infinity Pool Coping Basin overhanging seaward (+Z local)
    const poolW = Math.min(plinthW - 0.1, width * 0.84 + 0.6);
    const poolD = 1.65;
    const poolLocalZ = depth * 0.5 + 1.12;
    posTmp.set(vx + fwdX * poolLocalZ, vy + 0.16, vz + fwdZ * poolLocalZ);
    scaleTmp.set(poolW + 0.24, 0.28, poolD + 0.24);
    mat4Tmp.compose(posTmp, quatTmp, scaleTmp);
    poolCopingInst.setMatrixAt(idx, mat4Tmp);

    // 4. Instanced CausticWaterGLSL Cantilevered Infinity Pool Surface (Voronoi caustics!)
    posTmp.set(vx + fwdX * poolLocalZ, vy + 0.315, vz + fwdZ * poolLocalZ);
    scaleTmp.set(poolW, 1, poolD);
    mat4Tmp.compose(posTmp, quatTmp, scaleTmp);
    poolWaterInst.setMatrixAt(idx, mat4Tmp);

    // 5. Recessed Glazed Suite Pavilion using InteriorParallaxGLSL (5-plane lit luxury interiors!)
    const interiorMat = registry.track(
      createInteriorParallaxMaterial({
        gridCols: wings >= 3 ? 4 : wings === 2 ? 3 : 2,
        gridRows: 1,
        roomDepth: 0.78,
        seed: 101 + idx * 17,
        occupancyRatio: 0.84,
        mullionWidth: 0.055,
        transomWidth: 0.06,
        mullionColorHex: '#332216',
      }),
    );
    const pavilionGeo = registry.track(new THREE.BoxGeometry(width * 0.92, height, depth * 0.86));
    const pavilionMesh = new THREE.Mesh(pavilionGeo, interiorMat);
    pavilionMesh.position.set(0, 0.2 + height * 0.5, -0.35);
    pavilionMesh.castShadow = false;
    pavilionMesh.receiveShadow = true;
    group.add(pavilionMesh);

    // 6. Warm Burmese Teak Recessed Soffit Slab under Roof
    posTmp.set(vx - fwdX * 0.35, vy + 0.2 + height + 0.06, vz - fwdZ * 0.35);
    scaleTmp.set(width + 0.9, 0.12, depth + 0.95);
    mat4Tmp.compose(posTmp, quatTmp, scaleTmp);
    soffitInst.setMatrixAt(idx, mat4Tmp);

    // 7. Instanced Sculpted Cantilevered Double-Eave Roof (lifts smoothly when 3D Cutaway is activated!)
    const baseRoofY = 0.2 + height + 0.14;
    let roofInst: THREE.InstancedMesh;
    let roofInstIdx: number;
    if (villa.bedrooms >= 3) {
      roofInst = roofEstateInst;
      roofInstIdx = idxEstate++;
    } else if (villa.bedrooms === 2) {
      roofInst = roof2BrInst;
      roofInstIdx = idx2Br++;
    } else {
      roofInst = roof1BrInst;
      roofInstIdx = idx1Br++;
    }
    posTmp.set(vx - fwdX * 0.35, vy + baseRoofY, vz - fwdZ * 0.35);
    scaleTmp.set(1, 1, 1);
    mat4Tmp.compose(posTmp, quatTmp, scaleTmp);
    roofInst.setMatrixAt(roofInstIdx, mat4Tmp);

    let crownInstIdx = -1;
    if (wings >= 2) {
      crownInstIdx = idxCrown++;
      posTmp.set(
        vx - fwdX * 0.35,
        vy + baseRoofY + (villa.bedrooms >= 3 ? 0.92 : 0.76),
        vz - fwdZ * 0.35,
      );
      mat4Tmp.compose(posTmp, quatTmp, scaleTmp);
      roofCrownInst.setMatrixAt(crownInstIdx, mat4Tmp);
    }

    // 8. 4 Fluted Bronze Structural Pavilion Columns
    const colOffsets: Array<[number, number]> = [
      [-width * 0.48, -depth * 0.46 - 0.35],
      [width * 0.48, -depth * 0.46 - 0.35],
      [-width * 0.48, depth * 0.46 - 0.35],
      [width * 0.48, depth * 0.46 - 0.35],
    ];
    colOffsets.forEach(([lx, lz], cIdx) => {
      posTmp.set(
        vx + rightX * lx + fwdX * lz,
        vy + 0.2 + height * 0.5,
        vz + rightZ * lx + fwdZ * lz,
      );
      scaleTmp.set(1, height, 1);
      mat4Tmp.compose(posTmp, quatTmp, scaleTmp);
      columnInst.setMatrixAt(idx * 4 + cIdx, mat4Tmp);
    });

    // 9. Poolside Teak Sun Loungers (2 per villa) + Resort Parasol + Warm 2700K Terrace Lanterns
    const deckZ = depth * 0.5 + 0.08;
    for (let l = 0; l < 2; l++) {
      const lx = (l === 0 ? -0.34 : 0.34) * width;
      posTmp.set(vx + rightX * lx + fwdX * deckZ, vy + 0.28, vz + rightZ * lx + fwdZ * deckZ);
      scaleTmp.set(1, 1, 1);
      mat4Tmp.compose(posTmp, quatTmp, scaleTmp);
      loungerInst.setMatrixAt(idx * 2 + l, mat4Tmp);
    }

    const paraLx = -width * 0.42;
    posTmp.set(vx + rightX * paraLx + fwdX * (deckZ + 0.2), vy + 1.38, vz + rightZ * paraLx + fwdZ * (deckZ + 0.2));
    scaleTmp.set(1, 1, 1);
    mat4Tmp.compose(posTmp, quatTmp, scaleTmp);
    parasolInst.setMatrixAt(idx, mat4Tmp);

    for (let k = 0; k < 2; k++) {
      const lx = (k === 0 ? -0.5 : 0.5) * plinthW;
      const lz = poolLocalZ + poolD * 0.32;
      posTmp.set(vx + rightX * lx + fwdX * lz, vy + 0.44, vz + rightZ * lx + fwdZ * lz);
      scaleTmp.set(1, 1, 1);
      mat4Tmp.compose(posTmp, quatTmp, scaleTmp);
      vLanternInst.setMatrixAt(idx * 2 + k, mat4Tmp);
    }

    // 10. Generous Zero-Draw-Call Raycast Hit Volume (material.visible = false -> 0 draw calls!)
    const hitGeo = registry.track(
      new THREE.BoxGeometry(plinthW + 0.6, height + 1.9, plinthDepth + 0.8),
    );
    const hitMesh = new THREE.Mesh(hitGeo, hitMat);
    hitMesh.position.set(0, height * 0.55 + 0.4, 0.55);
    hitMesh.userData = { villaCode: villa.code };
    group.add(hitMesh);
    raycastTargets.push(hitMesh);

    villaHandles.push({
      villa,
      group,
      pavilionMesh,
      hitMesh,
      interiorMat,
      baseRoofY,
      soffitIdx: idx,
      roofInst,
      roofInstIdx,
      crownInstIdx,
      roofCurrentY: baseRoofY,
    });
  });

  // Instance #18 of poolWaterInst: Overwater Horizon Saltwater Plunge Pool on Beach Club West Deck
  eulerTmp.set(0, -0.18, 0);
  quatTmp.setFromEuler(eulerTmp);
  posTmp.set(13.4 - 0.5, 0.98, 13.2 + 1.35);
  scaleTmp.set(3.8, 1, 1.65);
  mat4Tmp.compose(posTmp, quatTmp, scaleTmp);
  poolWaterInst.setMatrixAt(VILLAS_18.length, mat4Tmp);

  plinthInst.instanceMatrix.needsUpdate = true;
  terraceInst.instanceMatrix.needsUpdate = true;
  poolCopingInst.instanceMatrix.needsUpdate = true;
  soffitInst.instanceMatrix.needsUpdate = true;
  poolWaterInst.instanceMatrix.needsUpdate = true;
  loungerInst.instanceMatrix.needsUpdate = true;
  parasolInst.instanceMatrix.needsUpdate = true;
  columnInst.instanceMatrix.needsUpdate = true;
  vLanternInst.instanceMatrix.needsUpdate = true;
  roof1BrInst.instanceMatrix.needsUpdate = true;
  roof2BrInst.instanceMatrix.needsUpdate = true;
  roofEstateInst.instanceMatrix.needsUpdate = true;
  roofCrownInst.instanceMatrix.needsUpdate = true;

  scene.add(
    plinthInst,
    terraceInst,
    poolCopingInst,
    soffitInst,
    poolWaterInst,
    loungerInst,
    parasolInst,
    columnInst,
    vLanternInst,
    roof1BrInst,
    roof2BrInst,
    roofEstateInst,
    roofCrownInst,
  );

  // Refined Champagne-Gold Architectural Selection / Hover Rim Frame (zero exterior neon stickers!)
  const rimGeo = registry.track(new THREE.RingGeometry(2.55, 2.74, 4));
  rimGeo.rotateX(-Math.PI / 2);
  rimGeo.rotateY(Math.PI / 4);
  const selGlowMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: '#f2c879',
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const selectionGlowMesh = new THREE.Mesh(rimGeo, selGlowMat);
  scene.add(selectionGlowMesh);

  const hoverGlowMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const hoverGlowMesh = new THREE.Mesh(rimGeo, hoverGlowMat);
  hoverGlowMesh.visible = false;
  scene.add(hoverGlowMesh);

  // -------------------------------------------------------------------------
  // 6. 60 Instanced Curved Coconut Palms & 64 Coastal Tropical Botanicals
  // -------------------------------------------------------------------------
  const palmMeta: Array<{
    x: number;
    y: number;
    z: number;
    yaw: number;
    scale: number;
    leanX: number;
    leanZ: number;
    phase: number;
  }> = [];

  const isClearOfVillas = (x: number, z: number, minPad: number): boolean => {
    for (const v of VILLAS_18) {
      if (Math.hypot(x - v.worldPos[0], z - v.worldPos[2]) < minPad + v.pavilionDims.width * 0.45) {
        return false;
      }
    }
    return true;
  };

  // Curated palm groves framing shoreline, cliffs & botanical lagoon (60 palms total >= 45+)
  let attempts = 0;
  while (palmMeta.length < 60 && attempts < 900) {
    attempts += 1;
    const x = -27 + rand() * 54;
    const z = -19 + rand() * 27;
    const shoreZ = computeShorelineZ(x);
    const inland = shoreZ - z;
    if (inland < 1.1 || inland > 23) continue;
    if (!isClearOfVillas(x, z, 2.35)) continue;
    const gy = computeTerrainHeight(x, z);
    if (gy < 0.45) continue;

    palmMeta.push({
      x,
      y: gy - 0.18,
      z,
      yaw: rand() * Math.PI * 2,
      scale: 0.74 + rand() * 0.48,
      leanX: (rand() - 0.5) * 0.14,
      leanZ: (rand() - 0.5) * 0.14,
      phase: rand() * Math.PI * 2,
    });
  }

  const trunkGeo = registry.track(createCurvedPalmTrunkGeometry());
  const trunkMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#96775c',
      map: teakStack.map,
      normalMap: teakStack.normalMap,
      roughness: 0.88,
      metalness: 0.02,
    }),
  );
  const palmTrunkMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, palmMeta.length);
  palmTrunkMesh.castShadow = true;

  const crownGeo = registry.track(createPalmCrownGeometry());
  const crownMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#4e8846',
      roughness: 0.72,
      metalness: 0.04,
      side: THREE.DoubleSide,
    }),
  );
  const palmCrownMesh = new THREE.InstancedMesh(crownGeo, crownMat, palmMeta.length);
  palmCrownMesh.castShadow = true;

  palmMeta.forEach((p, idx) => {
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(p.leanX, p.yaw, p.leanZ);
    dummy.scale.setScalar(p.scale);
    dummy.updateMatrix();
    palmTrunkMesh.setMatrixAt(idx, dummy.matrix);

    // Crown sits right atop curved trunk tip (1.06, 5.15, 0.4) in local trunk space
    const localTip = new THREE.Vector3(1.06, 5.12, 0.4).applyMatrix4(dummy.matrix);
    dummy.position.copy(localTip);
    dummy.updateMatrix();
    palmCrownMesh.setMatrixAt(idx, dummy.matrix);
  });
  palmTrunkMesh.instanceMatrix.needsUpdate = true;
  palmCrownMesh.instanceMatrix.needsUpdate = true;
  scene.add(palmTrunkMesh, palmCrownMesh);

  // 64 Multi-Canopy Tropical Shrubs & Frangipani Groves (ZERO Dodecahedron lollipops!)
  const bushGeo = registry.track(createBotanicalCanopyGeometry());
  const bushMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#3c7545',
      roughness: 0.82,
      metalness: 0.02,
    }),
  );
  const bushPositions: Array<[number, number, number, number, number]> = [];
  let bushAttempts = 0;
  while (bushPositions.length < 64 && bushAttempts < 900) {
    bushAttempts += 1;
    const x = -28 + rand() * 56;
    const z = -20 + rand() * 26;
    const inland = computeShorelineZ(x) - z;
    if (inland < 1.8) continue;
    if (!isClearOfVillas(x, z, 1.95)) continue;
    const gy = computeTerrainHeight(x, z);
    if (gy < 0.75) continue;
    bushPositions.push([x, gy - 0.15, z, 0.75 + rand() * 1.15, rand() * Math.PI * 2]);
  }
  const bushInst = new THREE.InstancedMesh(bushGeo, bushMat, bushPositions.length);
  bushInst.castShadow = true;
  bushInst.receiveShadow = true;
  bushPositions.forEach(([bx, by, bz, sc, rot], i) => {
    dummy.position.set(bx, by, bz);
    dummy.rotation.set(0, rot, 0);
    dummy.scale.set(sc, sc * 0.82, sc);
    dummy.updateMatrix();
    bushInst.setMatrixAt(i, dummy.matrix);
  });
  bushInst.instanceMatrix.needsUpdate = true;
  scene.add(bushInst);

  // -------------------------------------------------------------------------
  // 7. Beach Club Pavilion + Yacht Pier + Sculpted 52ft Catamaran + Outer Tender
  // -------------------------------------------------------------------------
  const clubInteriorMat = registry.track(
    createInteriorParallaxMaterial({
      gridCols: 3,
      gridRows: 1,
      roomDepth: 0.8,
      seed: 777,
      occupancyRatio: 0.95,
      mullionColorHex: '#3c291b',
    }),
  );
  const beachClubGroup = buildBeachClubAndPier(
    registry,
    teakMat,
    travertineMat,
    roofTileMat,
    bronzeMat,
    lanternMat,
    clubInteriorMat,
  );
  scene.add(beachClubGroup);

  const catamaranGroup = buildSculptedCatamaran(
    registry,
    teakMat,
    bronzeMat,
    catamaranCabinLightMat,
  );
  catamaranGroup.position.set(3.2, 0.05, 19.6);
  scene.add(catamaranGroup);

  const tenderGroup = buildOuterBayTender(registry, teakMat, catamaranCabinLightMat);
  tenderGroup.position.set(-14.5, 0.05, 26.5);
  scene.add(tenderGroup);

  // -------------------------------------------------------------------------
  // 8. Interactive 3D Solid-Poché Villa Cutaway Rig (SectionCutawayGLSL + Furnished Interior!)
  // -------------------------------------------------------------------------
  const cutawayShellMat = registry.track(
    createSectionCutawayMaterial({
      baseColorHex: '#e3d8c4',
      pocheColorHex: '#232830',
      rimColorHex: '#d8ae68',
      rimWidth: 0.14,
      cutHeight: 120,
      cutEnabled: false,
    }),
  );
  const cutawayGroup = new THREE.Group();
  cutawayGroup.name = 'aurelia-3d-cutaway-interior';
  cutawayGroup.visible = false;
  scene.add(cutawayGroup);

  const cutawayRoomHighlightMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: '#f2c879',
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const cutawayRoomHighlightMesh = new THREE.Mesh(
    registry.track(new THREE.PlaneGeometry(1, 1)),
    cutawayRoomHighlightMat,
  );
  cutawayRoomHighlightMesh.rotation.x = -Math.PI / 2;
  cutawayRoomHighlightMesh.visible = false;
  cutawayGroup.add(cutawayRoomHighlightMesh);

  const cutawayDynamicDisposables: Array<{ dispose(): void }> = [];
  registry.track({
    dispose: () => {
      for (const d of cutawayDynamicDisposables) {
        d.dispose();
      }
      cutawayDynamicDisposables.length = 0;
    },
  });
  let activeCutawayVillaCode = '';
  let activeCutawayAmbiance: InteriorAmbiancePreset = 'tropical-teak';

  const rebuildCutawayInterior = (
    villa: VillaInventoryItem,
    ambiance: InteriorAmbiancePreset,
    activeRoomId: string | null,
  ): void => {
    const needsRebuild =
      activeCutawayVillaCode !== villa.code || activeCutawayAmbiance !== ambiance;

    const [vx, vy, vz] = villa.worldPos;
    const yawRad = (villa.yawDeg * Math.PI) / 180;
    cutawayGroup.position.set(vx, vy + 0.24, vz);
    cutawayGroup.rotation.y = yawRad;

    const scaleX = (villa.pavilionDims.width * 0.92) / villa.planWidthM;

    if (needsRebuild) {
      // Remove previous dynamic meshes (preserve cutawayRoomHighlightMesh)
      for (let i = cutawayGroup.children.length - 1; i >= 0; i--) {
        const ch = cutawayGroup.children[i];
        if (ch !== cutawayRoomHighlightMesh) {
          cutawayGroup.remove(ch);
        }
      }
      for (const d of cutawayDynamicDisposables) {
        d.dispose();
      }
      cutawayDynamicDisposables.length = 0;

      const palette = INTERIOR_AMBIANCE_PRESETS[ambiance];
      const floorMat = new THREE.MeshStandardMaterial({
        color: palette.floorHex,
        map: teakStack.map,
        roughness: 0.62,
        metalness: 0.04,
      });
      const linenMat = new THREE.MeshStandardMaterial({
        color: palette.linenHex,
        roughness: 0.85,
        metalness: 0.01,
      });
      const woodMat = new THREE.MeshStandardMaterial({
        color: palette.timberHex,
        roughness: 0.52,
        metalness: 0.06,
      });
      const accentMat = new THREE.MeshStandardMaterial({
        color: palette.accentHex,
        roughness: 0.35,
        metalness: 0.65,
      });
      cutawayDynamicDisposables.push(floorMat, linenMat, woodMat, accentMat);

      const indoorRooms = villa.rooms.filter((r) => r.zone === 'indoor');
      const totalIndoorW = villa.pavilionDims.width * 0.92;
      const totalIndoorD = villa.pavilionDims.depth * 0.86;

      // Solid floor slab inside pavilion
      const fGeo = new THREE.BoxGeometry(totalIndoorW - 0.06, 0.06, totalIndoorD - 0.06);
      const fMesh = new THREE.Mesh(fGeo, floorMat);
      fMesh.position.set(0, 0.02, -0.35);
      fMesh.receiveShadow = true;
      cutawayGroup.add(fMesh);
      cutawayDynamicDisposables.push(fGeo);

      // Solid-Poché Perimeter Cutaway Walls using SectionCutawayGLSL
      const wallH = villa.pavilionDims.height * 0.92;
      const wallThick = 0.14;
      const backWallGeo = new THREE.BoxGeometry(totalIndoorW, wallH, wallThick);
      const backWall = new THREE.Mesh(backWallGeo, cutawayShellMat);
      backWall.position.set(0, wallH * 0.5, -0.35 - totalIndoorD * 0.5 + wallThick * 0.5);
      cutawayGroup.add(backWall);

      const sideWallGeo = new THREE.BoxGeometry(wallThick, wallH, totalIndoorD);
      const leftWall = new THREE.Mesh(sideWallGeo, cutawayShellMat);
      leftWall.position.set(-totalIndoorW * 0.5 + wallThick * 0.5, wallH * 0.5, -0.35);
      const rightWall = new THREE.Mesh(sideWallGeo, cutawayShellMat);
      rightWall.position.set(totalIndoorW * 0.5 - wallThick * 0.5, wallH * 0.5, -0.35);
      cutawayGroup.add(leftWall, rightWall);
      cutawayDynamicDisposables.push(backWallGeo, sideWallGeo);

      // Sculpted Furnished Interior synced 1:1 to villa.rooms[]
      for (const room of indoorRooms) {
        const cx = (room.x + room.w * 0.5 - villa.planWidthM * 0.5) * scaleX;
        const cz = -0.35;
        const rw = Math.max(0.45, room.w * scaleX - 0.18);
        const rd = Math.max(0.45, totalIndoorD - 0.28);

        // Interior solid-poché partition divider along room edge
        if (room.x > 0.1) {
          const partX = (room.x - villa.planWidthM * 0.5) * scaleX;
          const partGeo = new THREE.BoxGeometry(0.09, wallH * 0.88, totalIndoorD * 0.85);
          const partMesh = new THREE.Mesh(partGeo, cutawayShellMat);
          partMesh.position.set(partX, wallH * 0.44, -0.35);
          cutawayGroup.add(partMesh);
          cutawayDynamicDisposables.push(partGeo);
        }

        if (room.furnitureKind === 'master-bed' || room.furnitureKind === 'guest-bed') {
          const bedBaseGeo = new THREE.BoxGeometry(Math.min(0.95, rw * 0.58), 0.2, Math.min(1.05, rd * 0.55));
          const bedBase = new THREE.Mesh(bedBaseGeo, woodMat);
          bedBase.position.set(cx, 0.14, cz - 0.08);
          const duvetGeo = new THREE.BoxGeometry(Math.min(0.88, rw * 0.54), 0.12, Math.min(0.96, rd * 0.48));
          const duvet = new THREE.Mesh(duvetGeo, linenMat);
          duvet.position.set(cx, 0.28, cz - 0.04);
          const headGeo = new THREE.BoxGeometry(Math.min(1.02, rw * 0.64), 0.48, 0.09);
          const head = new THREE.Mesh(headGeo, accentMat);
          head.position.set(cx, 0.34, cz - rd * 0.36);
          cutawayGroup.add(bedBase, duvet, head);
          cutawayDynamicDisposables.push(bedBaseGeo, duvetGeo, headGeo);
        } else if (room.furnitureKind === 'bath-spa') {
          const tubGeo = new THREE.CylinderGeometry(0.32, 0.26, 0.28, 16);
          tubGeo.scale(1.25, 1, 0.8);
          const tub = new THREE.Mesh(tubGeo, linenMat);
          tub.position.set(cx, 0.18, cz);
          const brassTapGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.36, 8);
          const brassTap = new THREE.Mesh(brassTapGeo, accentMat);
          brassTap.position.set(cx + 0.34, 0.22, cz);
          cutawayGroup.add(tub, brassTap);
          cutawayDynamicDisposables.push(tubGeo, brassTapGeo);
        } else {
          // Salon / Cellar lounge sofa + travertine coffee table
          const sofaGeo = new THREE.BoxGeometry(Math.min(0.98, rw * 0.62), 0.26, 0.36);
          const sofa = new THREE.Mesh(sofaGeo, linenMat);
          sofa.position.set(cx, 0.16, cz - 0.22);
          const tableGeo = new THREE.BoxGeometry(Math.min(0.56, rw * 0.38), 0.14, 0.32);
          const table = new THREE.Mesh(tableGeo, accentMat);
          table.position.set(cx, 0.11, cz + 0.2);
          cutawayGroup.add(sofa, table);
          cutawayDynamicDisposables.push(sofaGeo, tableGeo);
        }
      }

      activeCutawayVillaCode = villa.code;
      activeCutawayAmbiance = ambiance;
    }

    // Highlight active CAD room inside 3D cutaway
    const activeRoom = villa.rooms.find((r) => r.id === activeRoomId && r.zone === 'indoor');
    if (activeRoom) {
      const cx = (activeRoom.x + activeRoom.w * 0.5 - villa.planWidthM * 0.5) * scaleX;
      const rw = Math.max(0.45, activeRoom.w * scaleX - 0.12);
      const rd = Math.max(0.45, villa.pavilionDims.depth * 0.82);
      cutawayRoomHighlightMesh.position.set(cx, 0.075, -0.35);
      cutawayRoomHighlightMesh.scale.set(rw, rd, 1);
      cutawayRoomHighlightMesh.visible = true;
    } else {
      cutawayRoomHighlightMesh.visible = false;
    }

    // Keep SectionCutawayGLSL slice plane precisely at wall top height so solid poché & brass rim gleam!
    updateSectionCutawayUniforms(
      cutawayShellMat,
      vy + 0.24 + villa.pavilionDims.height * 0.82,
      true,
    );
  };

  // Pre-build cutaway once for default villa so SectionCutawayGLSL shader is compiled and ready
  rebuildCutawayInterior(VILLAS_18[3], 'tropical-teak', 'master');

  // -------------------------------------------------------------------------
  // 9. Per-Frame Zero-Allocation Scene Update Loop
  // -------------------------------------------------------------------------
  const boatsBuffer: [
    [number, number, number, number],
    [number, number, number, number],
    [number, number, number, number],
  ] = [
    [0, 0, 0, 0],
    [0, 0, 0, 0],
    [0, 0, 0, 0],
  ];
  const scratchObj = new THREE.Object3D();
  const scratchTip = new THREE.Vector3();

  const updateDynamicScene: AureliaResortSceneRig['updateDynamicScene'] = ({
    atmosphere,
    elapsedSec,
    seaBreeze,
    selectedCode,
    hoveredCode,
    filteredCodes,
    activeHolds,
    overlayMode,
    cutawayActive,
    dt,
  }) => {
    const breezeAmp = seaBreeze === 'breeze' ? 1.75 : 1.0;

    // 1. Update AtmosphericSkyGLSL
    updateSkyUniforms(skyMat, atmosphere, elapsedSec);

    // 2. Animate 52ft Catamaran cruising gracefully across the turquoise bay + live Kelvin V-wake!
    const catAngle = elapsedSec * 0.085;
    const catX = 1.6 + Math.sin(catAngle) * 7.8;
    const catZ = 20.8 + Math.cos(catAngle) * 2.6;
    const dCatX = Math.cos(catAngle) * 7.8 * 0.085;
    const dCatZ = -Math.sin(catAngle) * 2.6 * 0.085;
    const catHeading = Math.atan2(dCatZ, dCatX);
    catamaranGroup.position.set(
      catX,
      0.04 + Math.sin(elapsedSec * 1.45) * 0.07 * breezeAmp,
      catZ,
    );
    catamaranGroup.rotation.set(
      Math.sin(elapsedSec * 1.2) * 0.024 * breezeAmp,
      -catHeading - Math.PI * 0.5,
      Math.cos(elapsedSec * 1.35) * 0.032 * breezeAmp,
    );
    boatsBuffer[0][0] = catX;
    boatsBuffer[0][1] = catZ;
    boatsBuffer[0][2] = catHeading;
    boatsBuffer[0][3] = 0.88;

    // Outer Bay Sunset Tender + 2nd Kelvin V-wake
    const tenAngle = -elapsedSec * 0.11 + 1.4;
    const tenX = -15.5 + Math.cos(tenAngle) * 9.5;
    const tenZ = 27.5 + Math.sin(tenAngle) * 3.8;
    const dTenX = -Math.sin(tenAngle) * 9.5 * -0.11;
    const dTenZ = Math.cos(tenAngle) * 3.8 * -0.11;
    const tenHeading = Math.atan2(dTenZ, dTenX);
    tenderGroup.position.set(
      tenX,
      0.03 + Math.sin(elapsedSec * 1.9 + 1.2) * 0.06 * breezeAmp,
      tenZ,
    );
    tenderGroup.rotation.set(
      Math.sin(elapsedSec * 1.6) * 0.028 * breezeAmp,
      -tenHeading - Math.PI * 0.5,
      Math.cos(elapsedSec * 1.8) * 0.035 * breezeAmp,
    );
    boatsBuffer[1][0] = tenX;
    boatsBuffer[1][1] = tenZ;
    boatsBuffer[1][2] = tenHeading;
    boatsBuffer[1][3] = 0.72;

    // 3. Update WaterFresnelGLSL (curved Bai Kem cove + specular sun trail + Kelvin wakes!)
    oceanMat.uniforms.uWaveSpeed.value = seaBreeze === 'breeze' ? 1.55 : 0.95;
    updateWaterUniforms(oceanMat, atmosphere, elapsedSec, boatsBuffer);

    // 4. Update Sea-Bounce Fill, Lantern & Cove Accent Lights (warm 2700K glow blooms Golden Hour -> Night!)
    const duskGlow = clampNumber(atmosphere.interiorWarmthFactor, 0.25, 1.0);
    seaBounceLight.intensity =
      0.24 + (1 - atmosphere.nightFactor) * 0.72 + atmosphere.goldenFactor * 0.28;
    seaBounceLight.color.set(
      atmosphere.nightFactor > 0.5 ? '#5b82b8' : atmosphere.goldenFactor > 0.35 ? '#ffd6a3' : '#d6eeff',
    );
    lanternMat.emissiveIntensity = 0.55 + duskGlow * 2.4;
    catamaranCabinLightMat.emissiveIntensity = 0.45 + duskGlow * 2.1;
    coveAccentLight.intensity = 0.4 + duskGlow * 2.4;
    beachClubLight.intensity = 0.6 + duskGlow * 3.1;

    // Update Beach Club interior + single shared InstancedMesh CausticWaterGLSL for all 19 pools!
    updateInteriorParallaxUniforms(clubInteriorMat, atmosphere);
    updateCausticWaterUniforms(sharedPoolMat, atmosphere, elapsedSec);
    sharedPoolMat.uniforms.uCausticIntensity.value = 0.88 + duskGlow * 0.85;

    // 5. Update all 18 Villas (InteriorParallaxGLSL, Analytical Overlays, Instanced Cutaway Roof Lift!)
    const nowMs = Date.now();
    const liftAlpha = 1 - Math.exp(-8.0 * Math.max(dt, 0.008));

    let selectedHandle: Villa3dHandle | null = null;
    let hoveredHandle: Villa3dHandle | null = null;
    let roofsDirty = false;

    for (const h of villaHandles) {
      const code = h.villa.code;
      const isSelected = code === selectedCode;
      const isHovered = code === hoveredCode;
      const isFilteredIn = filteredCodes.has(code);
      const status = getEffectiveVillaStatus(h.villa, activeHolds, nowMs);

      if (isSelected) selectedHandle = h;
      if (isHovered) hoveredHandle = h;

      // Analytical interior tint (lives strictly BEHIND Low-E glass mullions — ZERO neon exterior bricks!)
      let overlayTintHex: string | undefined;
      let overlayStrength = 0.0;
      if (!isFilteredIn) {
        overlayTintHex = '#101822';
        overlayStrength = 0.68;
      } else if (overlayMode === 'availability-glow') {
        overlayTintHex =
          status === 'HOLD_72H' ? '#f59e0b' : status === 'VIP_RESERVED' ? '#a855f7' : '#2dd4bf';
        overlayStrength = 0.52;
      } else if (overlayMode === 'sunset-exposure') {
        overlayTintHex = h.villa.sunsetExposureScore >= 94 ? '#ff8b3d' : h.villa.sunsetExposureScore >= 85 ? '#f5b851' : '#4a9ec7';
        overlayStrength = 0.55;
      } else if (overlayMode === 'yield-heat') {
        overlayTintHex = h.villa.baseRateVnd >= 50000000 ? '#f59e0b' : h.villa.baseRateVnd >= 24000000 ? '#10b981' : '#38bdf8';
        overlayStrength = 0.52;
      } else if (status === 'HOLD_72H') {
        // Subtle warm amber hearth glow inside active 72h hold suites
        overlayTintHex = '#f59e0b';
        overlayStrength = 0.36;
      }

      updateInteriorParallaxUniforms(h.interiorMat, atmosphere, {
        tintHex: overlayTintHex,
        strength: overlayStrength,
      });

      // Smooth 3D Cutaway Instanced Roof & Soffit Lift on selected villa
      const isCutTarget = cutawayActive && isSelected;
      const targetRoofY = isCutTarget ? h.baseRoofY + 6.5 : h.baseRoofY;
      const prevRoofY = h.roofCurrentY;
      h.roofCurrentY += (targetRoofY - h.roofCurrentY) * liftAlpha;
      if (Math.abs(targetRoofY - h.roofCurrentY) < 0.01) {
        h.roofCurrentY = targetRoofY;
      }

      if (Math.abs(h.roofCurrentY - prevRoofY) > 0.0005 || isCutTarget !== !h.pavilionMesh.visible) {
        roofsDirty = true;
        const [vx, vy, vz] = h.villa.worldPos;
        const yawRad = (h.villa.yawDeg * Math.PI) / 180;
        const fwdX = Math.sin(yawRad);
        const fwdZ = Math.cos(yawRad);
        eulerTmp.set(0, yawRad, 0);
        quatTmp.setFromEuler(eulerTmp);

        const hideRoof = isCutTarget && h.roofCurrentY > h.baseRoofY + 4.8;
        posTmp.set(vx - fwdX * 0.35, vy + h.roofCurrentY, vz - fwdZ * 0.35);
        scaleTmp.setScalar(hideRoof ? 0.0001 : 1);
        mat4Tmp.compose(posTmp, quatTmp, scaleTmp);
        h.roofInst.setMatrixAt(h.roofInstIdx, mat4Tmp);

        if (h.crownInstIdx >= 0) {
          posTmp.set(
            vx - fwdX * 0.35,
            vy + h.roofCurrentY + (h.villa.bedrooms >= 3 ? 0.92 : 0.76),
            vz - fwdZ * 0.35,
          );
          mat4Tmp.compose(posTmp, quatTmp, scaleTmp);
          roofCrownInst.setMatrixAt(h.crownInstIdx, mat4Tmp);
        }

        // Hide recessed teak soffit slab & perimeter columns when cutaway opens top of suite
        posTmp.set(vx - fwdX * 0.35, vy + 0.2 + h.villa.pavilionDims.height + 0.06, vz - fwdZ * 0.35);
        if (isCutTarget) {
          scaleTmp.set(0.0001, 0.0001, 0.0001);
        } else {
          scaleTmp.set(h.villa.pavilionDims.width + 0.9, 0.12, h.villa.pavilionDims.depth + 0.95);
        }
        mat4Tmp.compose(posTmp, quatTmp, scaleTmp);
        soffitInst.setMatrixAt(h.soffitIdx, mat4Tmp);

        const rightX = Math.cos(yawRad);
        const rightZ = -Math.sin(yawRad);
        const { width: vw, depth: vd, height: vh } = h.villa.pavilionDims;
        const cOff: Array<[number, number]> = [
          [-vw * 0.48, -vd * 0.46 - 0.35],
          [vw * 0.48, -vd * 0.46 - 0.35],
          [-vw * 0.48, vd * 0.46 - 0.35],
          [vw * 0.48, vd * 0.46 - 0.35],
        ];
        for (let cIdx = 0; cIdx < 4; cIdx++) {
          const [lx, lz] = cOff[cIdx];
          posTmp.set(
            vx + rightX * lx + fwdX * lz,
            vy + 0.2 + vh * 0.5,
            vz + rightZ * lx + fwdZ * lz,
          );
          if (isCutTarget) {
            scaleTmp.set(0.0001, 0.0001, 0.0001);
          } else {
            scaleTmp.set(1, vh, 1);
          }
          mat4Tmp.compose(posTmp, quatTmp, scaleTmp);
          columnInst.setMatrixAt(h.soffitIdx * 4 + cIdx, mat4Tmp);
        }
      }

      // Hide exterior interior-parallax box when Cutaway reveals the real sculpted 3D furnished suite!
      h.pavilionMesh.visible = !isCutTarget;
    }

    if (roofsDirty) {
      roof1BrInst.instanceMatrix.needsUpdate = true;
      roof2BrInst.instanceMatrix.needsUpdate = true;
      roofEstateInst.instanceMatrix.needsUpdate = true;
      roofCrownInst.instanceMatrix.needsUpdate = true;
      soffitInst.instanceMatrix.needsUpdate = true;
      columnInst.instanceMatrix.needsUpdate = true;
    }

    // Toggle Cutaway group visibility & sync sun light uniforms on SectionCutawayGLSL
    cutawayGroup.visible = cutawayActive;
    if (cutawayActive) {
      (cutawayShellMat.uniforms.uSunDirection.value as THREE.Vector3).set(
        atmosphere.sunDirection[0],
        atmosphere.sunDirection[1],
        atmosphere.sunDirection[2],
      );
      (cutawayShellMat.uniforms.uSunColor.value as THREE.Color).set(atmosphere.sunColorHex);
      (cutawayShellMat.uniforms.uAmbientColor.value as THREE.Color).set(atmosphere.ambientSkyHex);
    }

    // Position subtle champagne-gold architectural halo beneath selected & hovered villa terraces
    if (selectedHandle) {
      const [sx, sy, sz] = selectedHandle.villa.worldPos;
      const pulse = 1 + Math.sin(elapsedSec * 2.8) * 0.03;
      const wScale = (selectedHandle.villa.pavilionDims.width * 0.34 + 0.55) * pulse;
      selectionGlowMesh.position.set(sx, sy + 0.25, sz + 0.6);
      selectionGlowMesh.rotation.y = (selectedHandle.villa.yawDeg * Math.PI) / 180;
      selectionGlowMesh.scale.set(wScale, 1, wScale * 0.88);
      selectionGlowMesh.visible = !cutawayActive;
    }

    if (hoveredHandle && hoveredHandle !== selectedHandle) {
      const [hx, hy, hz] = hoveredHandle.villa.worldPos;
      const wScale = hoveredHandle.villa.pavilionDims.width * 0.34 + 0.5;
      hoverGlowMesh.position.set(hx, hy + 0.26, hz + 0.6);
      hoverGlowMesh.rotation.y = (hoveredHandle.villa.yawDeg * Math.PI) / 180;
      hoverGlowMesh.scale.set(wScale, 1, wScale * 0.88);
      hoverGlowMesh.visible = true;
    } else {
      hoverGlowMesh.visible = false;
    }

    // 6. Gentle coastal breeze sway on all 60 instanced coconut palm crowns
    const swayAmp = seaBreeze === 'breeze' ? 0.078 : 0.026;
    for (let i = 0; i < palmMeta.length; i++) {
      const p = palmMeta[i];
      const sw = Math.sin(elapsedSec * (seaBreeze === 'breeze' ? 2.1 : 1.15) + p.phase) * swayAmp;
      scratchObj.position.set(p.x, p.y, p.z);
      scratchObj.rotation.set(p.leanX + sw * 0.6, p.yaw, p.leanZ + sw);
      scratchObj.scale.setScalar(p.scale);
      scratchObj.updateMatrix();
      scratchTip.set(1.06, 5.12, 0.4).applyMatrix4(scratchObj.matrix);
      scratchObj.position.copy(scratchTip);
      scratchObj.updateMatrix();
      palmCrownMesh.setMatrixAt(i, scratchObj.matrix);
    }
    palmCrownMesh.instanceMatrix.needsUpdate = true;
  };

  return {
    skyMesh,
    skyMat,
    oceanMesh,
    oceanMat,
    sunLight,
    seaBounceLight,
    moonLight,
    hemiLight,
    coveAccentLight,
    beachClubLight,
    fog,
    villaHandles,
    raycastTargets,
    selectionGlowMesh,
    hoverGlowMesh,
    catamaranGroup,
    tenderGroup,
    palmCrownMesh,
    palmMeta,
    lanternMat,
    catamaranCabinLightMat,
    cutawayShellMat,
    cutawayGroup,
    cutawayRoomHighlightMesh,
    rebuildCutawayInterior,
    updateDynamicScene,
  };
}
