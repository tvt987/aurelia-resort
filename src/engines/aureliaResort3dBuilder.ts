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
  readonly finialInstIdx: number;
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
  readonly lanternHaloMat: THREE.MeshBasicMaterial;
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
    readonly superyachtWake?: readonly [number, number, number, number];
    readonly lanternBoost?: number;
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
 * Merges an array of BufferGeometries into a single lean non-indexed BufferGeometry
 * so complex sculpted architectural & nautical parts render in 1 draw call.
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
 * Procedural watertight lofted mesh from an ordered sequence of closed 3D cross-section rings.
 * Stations advance from -Z to +Z; ring vertices wind counter-clockwise when viewed from +Z,
 * guaranteeing strictly outward-facing normals on every side quad and end cap.
 */
function buildLoftedMeshGeometry(
  stations: ReadonlyArray<ReadonlyArray<readonly [number, number, number]>>,
  closeEnds = true,
): THREE.BufferGeometry {
  const sCount = stations.length;
  const rCount = stations[0].length;
  const positions: number[] = [];
  const uvs: number[] = [];

  const pushTri = (
    a: readonly [number, number, number],
    b: readonly [number, number, number],
    c: readonly [number, number, number],
    ua: readonly [number, number],
    ub: readonly [number, number],
    uc: readonly [number, number],
  ) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    uvs.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
  };

  for (let s = 0; s < sCount - 1; s++) {
    const v0 = s / (sCount - 1);
    const v1 = (s + 1) / (sCount - 1);
    const ring0 = stations[s];
    const ring1 = stations[s + 1];
    for (let p = 0; p < rCount; p++) {
      const pNext = (p + 1) % rCount;
      const u0 = p / rCount;
      const u1 = (p + 1) / rCount;
      const a = ring0[p];
      const b = ring1[p];
      const c = ring1[pNext];
      const d = ring0[pNext];
      // Outward winding: (A, D, C) and (A, C, B)
      pushTri(a, d, c, [u0, v0], [u1, v0], [u1, v1]);
      pushTri(a, c, b, [u0, v0], [u1, v1], [u0, v1]);
    }
  }

  if (closeEnds) {
    // Bow cap (faces -Z)
    const first = stations[0];
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (const pt of first) {
      cx += pt[0];
      cy += pt[1];
      cz += pt[2];
    }
    const bowC: readonly [number, number, number] = [cx / rCount, cy / rCount, cz / rCount];
    for (let p = 0; p < rCount; p++) {
      const pNext = (p + 1) % rCount;
      pushTri(bowC, first[pNext], first[p], [0.5, 0], [1, 0], [0, 0]);
    }

    // Stern cap (faces +Z)
    const last = stations[sCount - 1];
    cx = 0;
    cy = 0;
    cz = 0;
    for (const pt of last) {
      cx += pt[0];
      cy += pt[1];
      cz += pt[2];
    }
    const sternC: readonly [number, number, number] = [cx / rCount, cy / rCount, cz / rCount];
    for (let p = 0; p < rCount; p++) {
      const pNext = (p + 1) % rCount;
      pushTri(sternC, last[p], last[pNext], [0.5, 1], [0, 1], [1, 1]);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Creates a soft warm radial-Gaussian lantern glow DataTexture (64x64)
 * for additive lantern bloom halos with ZERO PointLights (60 FPS guaranteed).
 */
function createLanternHaloTexture(registry: DisposableRegistry): THREE.DataTexture {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const ny = (y / (size - 1)) * 2 - 1;
    for (let x = 0; x < size; x++) {
      const nx = (x / (size - 1)) * 2 - 1;
      const r2 = nx * nx + ny * ny;
      const core = Math.exp(-r2 * 5.8);
      const aura = Math.exp(-r2 * 2.4) * 0.45;
      const falloff = r2 >= 1 ? 0 : Math.max(0, 1 - r2) * (core + aura);
      const idx = (y * size + x) * 4;
      data[idx] = Math.min(255, Math.round(255 * Math.min(1, falloff * 1.15)));
      data[idx + 1] = Math.min(255, Math.round(205 * Math.min(1, falloff * 1.05)));
      data[idx + 2] = Math.min(255, Math.round(118 * Math.min(1, falloff)));
      data[idx + 3] = Math.min(255, Math.round(255 * Math.min(1, falloff)));
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return registry.track(tex);
}

/**
 * Neutral high-luminance coastal sand & granite micro-grain albedo map so
 * vertex colors stay radiant (powder-white Bai Kem sand + vivid emerald jungle)
 * instead of being darkened by dark mud estuary textures.
 */
function createCoastalMicroGrainTexture(registry: DisposableRegistry): THREE.DataTexture {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  const rnd = seededRand(88421);
  for (let i = 0; i < size * size; i++) {
    const n = 228 + Math.floor(rnd() * 27);
    const idx = i * 4;
    data[idx] = n;
    data[idx + 1] = Math.min(255, n - 2);
    data[idx + 2] = Math.min(255, n - 5);
    data[idx + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 12);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.needsUpdate = true;
  return registry.track(tex);
}

/**
 * Crossed 3-plane additive glow volume so warm brass lantern halos look spherical
 * from every camera orbit angle in 1 single InstancedMesh draw call.
 */
function createCrossedGlowGeometry(radius = 0.65): THREE.BufferGeometry {
  const p1 = new THREE.PlaneGeometry(radius * 2, radius * 2);
  const p2 = new THREE.PlaneGeometry(radius * 2, radius * 2);
  p2.rotateY(Math.PI * 0.5);
  const p3 = new THREE.PlaneGeometry(radius * 2, radius * 2);
  p3.rotateX(Math.PI * 0.5);
  const merged = mergeGeometriesSimple([p1, p2, p3]);
  p1.dispose();
  p2.dispose();
  p3.dispose();
  return merged;
}

/**
 * True 4-sided Flared Concave Amanoi / Bill Bensley Indochine Hipped Pavilion Roof:
 * bell-cast concave hipped slopes sweeping into deep overhanging eaves with delicate
 * upturned corner kicks, crisp downward eave fascia thickness, and a raised hipped ridge cap!
 * Completely eliminates boxy orange A-frame tent roofs.
 */
function createAmanoiHippedRoofGeometry(
  width: number,
  depth: number,
  ridgeHeight: number,
  eaveOverhang = 0.78,
): THREE.BufferGeometry {
  const eaveHalfW = width * 0.5 + eaveOverhang;
  const eaveHalfD = depth * 0.5 + eaveOverhang;
  // Classic Indochine hipped ridge length along X
  const ridgeHalfW = Math.max(0.24, eaveHalfW - eaveHalfD * 0.78);
  const ridgeHalfD = 0.045;
  const rings = 5;
  const fasciaDrop = 0.13;

  const positions: number[] = [];
  const uvs: number[] = [];

  const pushQuad = (
    a: readonly [number, number, number],
    b: readonly [number, number, number],
    c: readonly [number, number, number],
    d: readonly [number, number, number],
    u0: number,
    u1: number,
    v0: number,
    v1: number,
  ) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    uvs.push(u0, v0, u1, v0, u1, v1);
    positions.push(a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2]);
    uvs.push(u0, v0, u1, v1, u0, v1);
  };

  // Sample 8-point chamfered perimeter at each ring t in [0..1] (0=eave, 1=ridge)
  // Corners at indices 0, 2, 4, 6 get a subtle upward Indochine eave sweep!
  const ringPts = (t: number, yOffset = 0): Array<readonly [number, number, number]> => {
    const hw = eaveHalfW + (ridgeHalfW - eaveHalfW) * t;
    const hd = eaveHalfD + (ridgeHalfD - eaveHalfD) * t;
    // Concave bell-cast Indochine slope profile (flares wider & gentler near eaves)
    const baseY = ridgeHeight * Math.pow(t, 1.44) + yOffset;
    const cornerKick = (1 - t) * (1 - t) * 0.09;
    // Counter-clockwise when viewed from +Y (top-down): FL -> FR -> BR -> BL
    return [
      [-hw, baseY + cornerKick, hd], // 0: Front-Left (+Z, -X)
      [0, baseY, hd], // 1: Front-Mid
      [hw, baseY + cornerKick, hd], // 2: Front-Right (+Z, +X)
      [hw, baseY, 0], // 3: Right-Mid
      [hw, baseY + cornerKick, -hd], // 4: Back-Right (-Z, +X)
      [0, baseY, -hd], // 5: Back-Mid
      [-hw, baseY + cornerKick, -hd], // 6: Back-Left (-Z, -X)
      [-hw, baseY, 0], // 7: Left-Mid
    ];
  };

  const sampled: Array<Array<readonly [number, number, number]>> = [];
  for (let r = 0; r <= rings; r++) {
    sampled.push(ringPts(r / rings, 0));
  }

  // Outer sloped shingle planes (outward-upward winding)
  for (let r = 0; r < rings; r++) {
    const v0 = (r / rings) * 2.2;
    const v1 = ((r + 1) / rings) * 2.2;
    const low = sampled[r];
    const high = sampled[r + 1];
    for (let i = 0; i < 8; i++) {
      const iNext = (i + 1) % 8;
      const u0 = i * 0.6;
      const u1 = (i + 1) * 0.6;
      // low[i] -> low[iNext] -> high[iNext] -> high[i] faces OUTWARD & UPWARD
      pushQuad(low[i], low[iNext], high[iNext], high[i], u0, u1, v0, v1);
    }
  }

  // Sculpted downward eave rim + closed underside soffit lip so eaves have true depth
  const eaveTop = sampled[0];
  const eaveBot = ringPts(0.03, -fasciaDrop);
  for (let i = 0; i < 8; i++) {
    const iNext = (i + 1) % 8;
    // Outer fascia band facing outward
    pushQuad(eaveBot[i], eaveBot[iNext], eaveTop[iNext], eaveTop[i], 0, 1, 0, 0.2);
  }
  // Underside ceiling closure (faces -Y)
  const centerUnder: readonly [number, number, number] = [0, 0.04, 0];
  for (let i = 0; i < 8; i++) {
    const iNext = (i + 1) % 8;
    positions.push(
      centerUnder[0], centerUnder[1], centerUnder[2],
      eaveBot[iNext][0], eaveBot[iNext][1], eaveBot[iNext][2],
      eaveBot[i][0], eaveBot[i][1], eaveBot[i][2],
    );
    uvs.push(0.5, 0.5, 1, 0, 0, 0);
  }

  // Top ridge cap closure
  const top = sampled[rings];
  pushQuad(top[0], top[2], top[4], top[6], 0, 1, 0, 1);

  const roofShell = new THREE.BufferGeometry();
  roofShell.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  roofShell.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  roofShell.computeVertexNormals();

  // Sculpted raised ridge spine beam + twin upturned Indochine ridge finials
  const ridgeBeam = new THREE.BoxGeometry(ridgeHalfW * 2.08, 0.12, 0.16);
  ridgeBeam.translate(0, ridgeHeight + 0.04, 0);
  const finialL = new THREE.ConeGeometry(0.11, 0.28, 4);
  finialL.rotateY(Math.PI * 0.25);
  finialL.rotateZ(0.28);
  finialL.translate(-ridgeHalfW - 0.04, ridgeHeight + 0.14, 0);
  const finialR = new THREE.ConeGeometry(0.11, 0.28, 4);
  finialR.rotateY(Math.PI * 0.25);
  finialR.rotateZ(-0.28);
  finialR.translate(ridgeHalfW + 0.04, ridgeHeight + 0.14, 0);

  const merged = mergeGeometriesSimple([roofShell, ridgeBeam, finialL, finialR]);
  roofShell.dispose();
  ridgeBeam.dispose();
  finialL.dispose();
  finialR.dispose();
  return merged;
}

/**
 * Battered (tapered) chamfered volcanic stone retaining foundation base
 * with an architectural recessed shadow-line reveal below the cantilevered deck.
 * Replaces chunky brown rectangular stair-block boxes!
 */
function createBatteredStonePlinthGeometry(): THREE.BufferGeometry {
  const chamferRing = (hw: number, hd: number, y: number): Array<readonly [number, number, number]> => {
    const c = 0.09;
    return [
      [-hw + c, y, hd],
      [hw - c, y, hd],
      [hw, y, hd - c],
      [hw, y, -hd + c],
      [hw - c, y, -hd],
      [-hw + c, y, -hd],
      [-hw, y, -hd + c],
      [-hw, y, hd - c],
    ];
  };

  // Taper wider toward cliffside bedrock (-0.5) and slightly inset at shadow reveal (+0.45)
  const r0 = chamferRing(0.57, 0.57, -0.5);
  const r1 = chamferRing(0.51, 0.51, 0.28);
  const r2 = chamferRing(0.46, 0.46, 0.36);
  const r3 = chamferRing(0.46, 0.46, 0.5);

  // Build outward-facing quads between vertical rings
  const positions: number[] = [];
  const uvs: number[] = [];
  const rings = [r0, r1, r2, r3];
  for (let s = 0; s < rings.length - 1; s++) {
    const low = rings[s];
    const high = rings[s + 1];
    for (let i = 0; i < 8; i++) {
      const n = (i + 1) % 8;
      const a = low[i];
      const b = low[n];
      const c = high[n];
      const d = high[i];
      positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      uvs.push(i * 0.5, s * 0.5, (i + 1) * 0.5, s * 0.5, (i + 1) * 0.5, (s + 1) * 0.5);
      positions.push(a[0], a[1], a[2], c[0], c[1], c[2], d[0], d[1], d[2]);
      uvs.push(i * 0.5, s * 0.5, (i + 1) * 0.5, (s + 1) * 0.5, i * 0.5, (s + 1) * 0.5);
    }
  }
  // Top cap (+Y)
  for (let i = 0; i < 8; i++) {
    const n = (i + 1) % 8;
    positions.push(0, 0.5, 0, r3[i][0], r3[i][1], r3[i][2], r3[n][0], r3[n][1], r3[n][2]);
    uvs.push(0.5, 0.5, 0, 1, 1, 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpted teak + white-linen reclined poolside sun-lounger with angled backrest & cushion.
 */
function createSunLoungerGeometry(): THREE.BufferGeometry {
  const baseFrame = new THREE.BoxGeometry(0.46, 0.1, 1.08);
  baseFrame.translate(0, 0.08, 0);
  const mattress = new THREE.BoxGeometry(0.42, 0.07, 0.72);
  mattress.translate(0, 0.16, 0.15);
  const backrest = new THREE.BoxGeometry(0.42, 0.07, 0.4);
  backrest.rotateX(0.46);
  backrest.translate(0, 0.25, -0.34);
  const pillow = new THREE.BoxGeometry(0.32, 0.06, 0.14);
  pillow.rotateX(0.46);
  pillow.translate(0, 0.34, -0.44);
  const merged = mergeGeometriesSimple([baseFrame, mattress, backrest, pillow]);
  baseFrame.dispose();
  mattress.dispose();
  backrest.dispose();
  pillow.dispose();
  return merged;
}

/**
 * Sculpted 8-ribbed cream-linen resort beach/pool umbrella with wind-vent top cap,
 * slender timber mast, and honed travertine weighted base.
 */
function createResortUmbrellaGeometry(): THREE.BufferGeometry {
  const canopyMain = new THREE.ConeGeometry(0.84, 0.26, 8, 2);
  // Subtle scalloped overhang curve
  const p = canopyMain.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const x = p.getX(i);
    const z = p.getZ(i);
    const r = Math.hypot(x, z);
    if (r > 0.05 && y < 0.06) {
      p.setY(i, y + 0.045 * Math.sin(r * 2.2));
    }
  }
  canopyMain.computeVertexNormals();

  const ventCap = new THREE.ConeGeometry(0.28, 0.11, 8);
  ventCap.translate(0, 0.15, 0);
  const finial = new THREE.SphereGeometry(0.045, 6, 5);
  finial.translate(0, 0.22, 0);
  const mast = new THREE.CylinderGeometry(0.028, 0.036, 1.24, 6);
  mast.translate(0, -0.6, 0);
  const foot = new THREE.CylinderGeometry(0.18, 0.21, 0.08, 8);
  foot.translate(0, -1.2, 0);

  const merged = mergeGeometriesSimple([canopyMain, ventCap, finial, mast, foot]);
  canopyMain.dispose();
  ventCap.dispose();
  finial.dispose();
  mast.dispose();
  foot.dispose();
  return merged;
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
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const t = clampNumber(y / 5.15, 0, 1);
    const center = curve.getPoint(t);
    const radiusScale = 1.26 - t * 0.64 + Math.sin(t * 28) * 0.04;
    pos.setX(i, center.x + (pos.getX(i) - center.x) * radiusScale);
    pos.setZ(i, center.z + (pos.getZ(i) - center.z) * radiusScale);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Sculpted 11-frond arching tropical coconut palm crown with natural V-folded pinnate ribbons.
 */
function createPalmCrownGeometry(): THREE.BufferGeometry {
  const fronds: THREE.BufferGeometry[] = [];
  const frondCount = 11;
  const segs = 5;

  for (let f = 0; f < frondCount; f++) {
    const angle = (f / frondCount) * Math.PI * 2 + (f % 2) * 0.19;
    const tierLift = f % 3 === 0 ? 0.42 : f % 3 === 1 ? 0.22 : 0.08;
    const len = 2.15 + (f % 3) * 0.24;
    const positions: number[] = [];
    const uvs: number[] = [];

    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const px = -sinA;
    const pz = cosA;

    const spinePt = (t: number): [number, number, number, number] => {
      const r = t * len;
      const y = tierLift + Math.sin(t * Math.PI * 0.88) * 0.72 - t * t * 0.98;
      const width = Math.sin(Math.pow(t, 0.66) * Math.PI) * 0.39;
      return [cosA * r, y, sinA * r, width];
    };

    for (let s = 0; s < segs; s++) {
      const t0 = s / segs;
      const t1 = (s + 1) / segs;
      const [x0, y0, z0, w0] = spinePt(t0);
      const [x1, y1, z1, w1] = spinePt(t1);
      const vFold0 = w0 * 0.34;
      const vFold1 = w1 * 0.34;

      const lx0 = x0 + px * w0;
      const ly0 = y0 - vFold0;
      const lz0 = z0 + pz * w0;
      const lx1 = x1 + px * w1;
      const ly1 = y1 - vFold1;
      const lz1 = z1 + pz * w1;

      positions.push(x0, y0, z0, lx0, ly0, lz0, lx1, ly1, lz1);
      positions.push(x0, y0, z0, lx1, ly1, lz1, x1, y1, z1);
      uvs.push(0.5, t0, 0, t0, 0, t1, 0.5, t0, 0, t1, 0.5, t1);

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
 * Multi-canopy sculpted tropical botanical foliage / Frangipani tree canopy cluster.
 */
function createBotanicalCanopyGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const specs: Array<[number, number, number, number, number, number]> = [
    [0, 0.56, 0, 1.15, 0.62, 1.04],
    [0.64, 0.44, 0.36, 0.78, 0.5, 0.72],
    [-0.58, 0.48, -0.26, 0.84, 0.54, 0.78],
    [0.14, 0.84, -0.18, 0.66, 0.42, 0.64],
  ];
  for (const [cx, cy, cz, sx, sy, sz] of specs) {
    const g = new THREE.SphereGeometry(1, 8, 6);
    g.scale(sx, sy, sz);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i);
      const vy = p.getY(i);
      const vz = p.getZ(i);
      const n = 1 + 0.16 * Math.sin(vx * 3.4 + vz * 2.9) * Math.cos(vy * 4.1);
      p.setXYZ(i, vx * n + cx, vy * n + cy, vz * n + cz);
    }
    g.computeVertexNormals();
    parts.push(g);
  }
  return mergeGeometriesSimple(parts);
}

/**
 * Organic weathered Phu Quoc coastal volcanic granite/basalt boulder cluster:
 * smooth water-worn multi-lobe coastal rock formations with natural stratification.
 */
function createCoastalVolcanicBoulderGeometry(): THREE.BufferGeometry {
  const lobes: THREE.BufferGeometry[] = [];
  const specs: Array<[number, number, number, number, number, number, number]> = [
    [0.0, 0.38, 0.0, 1.75, 0.92, 1.32, 0.3],
    [1.08, 0.22, 0.42, 1.15, 0.68, 0.95, 1.4],
    [-0.95, 0.28, -0.35, 1.24, 0.76, 1.02, 2.7],
    [0.25, 0.84, -0.12, 0.95, 0.55, 0.82, 4.1],
  ];
  for (const [cx, cy, cz, rx, ry, rz, phase] of specs) {
    const g = new THREE.SphereGeometry(1, 10, 7);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i);
      const vy = p.getY(i);
      const vz = p.getZ(i);
      // Flatten underside & sculpt wave-cut granite cleavage planes
      const flatBot = vy < -0.25 ? -0.25 + (vy + 0.25) * 0.35 : vy;
      const strata = 0.08 * Math.sin(flatBot * 8.5 + phase);
      const rockNoise =
        0.88 +
        0.16 * Math.sin(vx * 2.8 + phase) * Math.cos(vz * 2.5 - phase) +
        0.09 * Math.cos((vx - vz) * 4.2 + flatBot * 3.1);
      p.setXYZ(
        i,
        vx * rx * (rockNoise + strata) + cx,
        flatBot * ry * rockNoise + cy,
        vz * rz * (rockNoise - strata * 0.5) + cz,
      );
    }
    g.computeVertexNormals();
    lobes.push(g);
  }
  return mergeGeometriesSimple(lobes);
}

/**
 * Sculpted Lagoon 55 / Sunreef 60 hydrodynamic composite twin hull using 15 cross-section stations:
 * reverse-raked wave-piercing bow stem, flared chine, gracefully rising bow sheerline,
 * tumbled-in topside, and integrated dual-step stern transom.
 */
function createLoftedCatamaranHullGeometry(): THREE.BufferGeometry {
  const stationCount = 15;
  const stations: Array<Array<readonly [number, number, number]>> = [];

  for (let i = 0; i < stationCount; i++) {
    const u = i / (stationCount - 1); // 0 = sharp bow (-3.95), 1 = swim transom (+3.35)
    const z = -3.95 + u * 7.3;

    // Smooth yacht hull half-beam envelope: razor entry -> full mid-aft beam -> refined transom
    const bowEntry = Math.pow(Math.sin(Math.min(1, u / 0.58) * Math.PI * 0.5), 0.78);
    const aftTaper = u > 0.62 ? 1 - ((u - 0.62) / 0.38) * 0.14 : 1;
    const hb = Math.max(0.014, 0.57 * bowEntry * aftTaper);

    // Reverse-raked bow sheer sweeps gracefully upward from stern (0.68) to proud bow (1.02)
    const sheerY = 0.66 + Math.pow(1 - u, 1.65) * 0.36;
    // Slight stern transom stepdown right at the aft swim platform
    const sternStep = u > 0.92 ? (u - 0.92) / 0.08 : 0;
    const topY = sheerY - sternStep * 0.34;
    const keelY = -0.3 + Math.pow(1 - u, 3.0) * 0.18 + Math.pow(u, 3.5) * 0.16;
    const chineY = 0.09 + Math.pow(1 - u, 2.2) * 0.1;
    const midY = chineY + (topY - chineY) * 0.54;

    // 10-point CCW cross-section (viewed from +Z toward -Z -> strictly outward normals)
    stations.push([
      [0, keelY, z],
      [hb * 0.52, keelY + (chineY - keelY) * 0.42, z],
      [hb * 0.96, chineY, z],
      [hb * 1.04, midY, z],
      [hb * 0.91, topY, z],
      [0, topY + 0.055, z],
      [-hb * 0.91, topY, z],
      [-hb * 1.0, midY, z],
      [-hb * 0.92, chineY, z],
      [-hb * 0.5, keelY + (chineY - keelY) * 0.42, z],
    ]);
  }

  return buildLoftedMeshGeometry(stations, true);
}

/**
 * Curved aerodynamic wrap-around panoramic glasshouse saloon (swept raked windscreen,
 * flared side glazing, tapered coachroof lines — ZERO Lego box!).
 */
function createSweptSaloonGlassGeometry(): THREE.BufferGeometry {
  // 5 longitudinal stations from forward windscreen base (-1.45) to aft glass sliding bulkhead (+1.28)
  const specs: Array<{ z: number; botW: number; topW: number; botY: number; topY: number }> = [
    { z: -1.48, botW: 1.18, topW: 0.96, botY: 0.76, topY: 1.08 }, // Raked bow nose glass
    { z: -0.92, botW: 1.32, topW: 1.14, botY: 0.76, topY: 1.62 }, // Top of swept windshield
    { z: -0.05, botW: 1.36, topW: 1.18, botY: 0.76, topY: 1.67 }, // Mid saloon wide beam
    { z: 0.85, botW: 1.34, topW: 1.15, botY: 0.76, topY: 1.64 }, // Aft saloon
    { z: 1.26, botW: 1.26, topW: 1.08, botY: 0.76, topY: 1.58 }, // Sliding cockpit glass doors
  ];

  const stations = specs.map((s) => {
    const midY = (s.botY + s.topY) * 0.52;
    const midW = (s.botW + s.topW) * 0.515;
    return [
      [0, s.botY, s.z],
      [s.botW, s.botY, s.z],
      [midW, midY, s.z],
      [s.topW, s.topY, s.z],
      [0, s.topY + 0.04, s.z],
      [-s.topW, s.topY, s.z],
      [-midW, midY, s.z],
      [-s.botW, s.botY, s.z],
    ] as ReadonlyArray<readonly [number, number, number]>;
  });

  return buildLoftedMeshGeometry(stations, true);
}

/**
 * Sculpted curved composite Lagoon/Sunreef bimini hardtop & flybridge visor roof
 * with aerodynamic crown camber and swept aft overhang shading the teak cockpit.
 */
function createCurvedBiminiRoofGeometry(): THREE.BufferGeometry {
  const specs: Array<{ z: number; hw: number; baseY: number; thick: number; camber: number }> = [
    { z: -1.16, hw: 1.04, baseY: 1.56, thick: 0.08, camber: 0.07 }, // Swept aerodynamic front visor
    { z: -0.55, hw: 1.38, baseY: 1.61, thick: 0.12, camber: 0.11 },
    { z: 0.45, hw: 1.46, baseY: 1.64, thick: 0.13, camber: 0.12 },
    { z: 1.62, hw: 1.44, baseY: 1.63, thick: 0.11, camber: 0.10 },
    { z: 2.52, hw: 1.30, baseY: 1.58, thick: 0.07, camber: 0.06 }, // Graceful aft cockpit overhang
  ];

  const stations = specs.map((s) => [
    [0, s.baseY, s.z],
    [s.hw * 0.72, s.baseY - 0.01, s.z],
    [s.hw, s.baseY + s.thick * 0.2, s.z],
    [s.hw * 0.96, s.baseY + s.thick * 0.85, s.z],
    [s.hw * 0.5, s.baseY + s.thick + s.camber * 0.72, s.z],
    [0, s.baseY + s.thick + s.camber, s.z],
    [-s.hw * 0.5, s.baseY + s.thick + s.camber * 0.72, s.z],
    [-s.hw * 0.96, s.baseY + s.thick * 0.85, s.z],
    [-s.hw, s.baseY + s.thick * 0.2, s.z],
    [-s.hw * 0.72, s.baseY - 0.01, s.z],
  ] as ReadonlyArray<readonly [number, number, number]>);

  return buildLoftedMeshGeometry(stations, true);
}

/**
 * Billowing 3D Square-Top Racing/Cruising Mainsail (Lagoon/Sunreef roach profile)
 * OR Overlapping Curved Genoa Jib aligned to exact forestay vector, plus optional
 * sculpted horizontal dark-graphite sail batten strips!
 */
function createSculptedMainsailAndBattens(
  footLen: number,
  hoistHeight: number,
  headWidth: number,
  camberDepth: number,
): { sailGeo: THREE.BufferGeometry; battensGeo: THREE.BufferGeometry } {
  const segU = 10;
  const segV = 14;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const evalPoint = (u: number, v: number): [number, number, number] => {
    const y = v * hoistHeight;
    // Convex Lagoon square-top roach curve along leech (NOT a flat straight triangle!)
    const linearChord = footLen * (1 - v) + headWidth * v;
    const roachBoost = Math.sin(v * Math.PI) * footLen * 0.16;
    const chord = linearChord + roachBoost;
    const z = u * chord;
    // Asymmetric NACA-like wind aerofoil belly (peak draft ~38% aft of mast luff)
    const draftShape = Math.sin(Math.pow(u, 0.78) * Math.PI);
    const twistAngle = v * 0.14;
    const belly = draftShape * Math.sin(Math.pow(v, 0.62) * Math.PI * 0.92 + 0.12) * camberDepth;
    const x = belly * Math.cos(twistAngle) + u * chord * Math.sin(twistAngle) * 0.22;
    return [x, y, z];
  };

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV;
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU;
      const [x, y, z] = evalPoint(u, v);
      positions.push(x, y, z);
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

  const sailGeo = new THREE.BufferGeometry();
  sailGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  sailGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  sailGeo.setIndex(indices);
  sailGeo.computeVertexNormals();

  // 4 crisp curved dark-graphite horizontal full-length sail battens hugging the exact sail belly
  const battenGeos: THREE.BufferGeometry[] = [];
  const battenLevels = [0.22, 0.44, 0.66, 0.86];
  for (const bv of battenLevels) {
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 8; k++) {
      const bu = k / 8;
      const [bx, by, bz] = evalPoint(bu, bv);
      pts.push(new THREE.Vector3(bx, by, bz));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    battenGeos.push(new THREE.TubeGeometry(curve, 8, 0.022, 4, false));
  }
  const battensGeo = mergeGeometriesSimple(battenGeos);
  for (const g of battenGeos) g.dispose();

  return { sailGeo, battensGeo };
}

/**
 * Billowing 3D Overlapping Genoa Jib aligned cleanly along the raked forestay
 * from bowsprit tack to masthead halyard.
 */
function createSculptedJibGeometry(
  tackPos: readonly [number, number, number],
  headPos: readonly [number, number, number],
  clewPos: readonly [number, number, number],
  camberDepth: number,
): THREE.BufferGeometry {
  const segU = 8;
  const segV = 12;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iv = 0; iv <= segV; iv++) {
    const v = iv / segV; // 0 = foot, 1 = masthead
    const luffX = tackPos[0] + (headPos[0] - tackPos[0]) * v;
    const luffY = tackPos[1] + (headPos[1] - tackPos[1]) * v;
    const luffZ = tackPos[2] + (headPos[2] - tackPos[2]) * v;

    const leechX = clewPos[0] + (headPos[0] - clewPos[0]) * v;
    const leechY = clewPos[1] + (headPos[1] - clewPos[1]) * v;
    const leechZ = clewPos[2] + (headPos[2] - clewPos[2]) * v;

    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU; // 0 = forestay luff, 1 = aft leech
      const px = luffX + (leechX - luffX) * u;
      const py = luffY + (leechY - luffY) * u;
      const pz = luffZ + (leechZ - luffZ) * u;
      const belly =
        Math.sin(Math.pow(u, 0.8) * Math.PI) * Math.sin(Math.pow(v, 0.72) * Math.PI) * camberDepth;
      positions.push(px + belly, py, pz);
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
 * Helper to build a slender 3D structural strut / rigging wire between two 3D points.
 */
function createStrutGeometry(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  rTop: number,
  rBot = rTop,
  radialSegs = 6,
): THREE.BufferGeometry {
  const vA = new THREE.Vector3(a[0], a[1], a[2]);
  const vB = new THREE.Vector3(b[0], b[1], b[2]);
  const diff = new THREE.Vector3().subVectors(vB, vA);
  const len = diff.length();
  const geo = new THREE.CylinderGeometry(rTop, rBot, len, radialSegs);
  const quat = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    diff.normalize(),
  );
  geo.applyQuaternion(quat);
  const mid = new THREE.Vector3().addVectors(vA, vB).multiplyScalar(0.5);
  geo.translate(mid.x, mid.y, mid.z);
  return geo;
}

/**
 * Builds the flagship Lagoon 55 / Sunreef 60 Luxury Twin-Hull Sailing Catamaran (`Aurelia Horizon`):
 * - Multi-station lofted twin composite hulls with reverse-raked wave-piercing bows & stern steps
 * - Recessed dark-tinted panoramic hull glazing strips + navy boot-stripe
 * - Open forward bowsprit, crossbeam & dark woven trampoline mesh between twin bows
 * - Sculpted warm Burmese teak aft cockpit, L-lounge sofa & dining table
 * - Forward-raked wrap-around dark glass saloon + sculpted cambered white bimini hardtop & C-pillars
 * - Tapered metallic mast with 2 pairs of swept spreaders, boom, shrouds & forestay
 * - Billowing 3D square-top mainsail + genoa jib with curved dark-graphite sail battens
 * - Sparkling translucent twin-V surface bow-wave & foam ribbon
 */
function buildSculptedCatamaran(
  registry: DisposableRegistry,
  teakMat: THREE.MeshStandardMaterial,
  bronzeMat: THREE.MeshStandardMaterial,
  cabinLightMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'aurelia-55ft-lagoon-catamaran';

  const hullMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#f8f6f1',
      roughness: 0.16,
      metalness: 0.1,
      envMapIntensity: 1.45,
    }),
  );
  const trimDarkMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#1b2838',
      roughness: 0.28,
      metalness: 0.48,
    }),
  );
  const glassMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#0c1f2e',
      roughness: 0.06,
      metalness: 0.88,
      envMapIntensity: 2.0,
    }),
  );
  const mastAlloyMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#d8dde3',
      roughness: 0.24,
      metalness: 0.86,
      envMapIntensity: 1.5,
    }),
  );
  const sailMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#fdfbf5',
      roughness: 0.44,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
  );
  const cushionMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#f3ede0',
      roughness: 0.76,
      metalness: 0.02,
    }),
  );
  const trampolineMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#25313c',
      roughness: 0.86,
      metalness: 0.08,
    }),
  );

  const hullOffsetX = 1.42;

  // 1. White Composite Twin Hulls + Sculpted Curved Bimini Hardtop + Aft C-Pillars + Flybridge Console (1 draw call!)
  const singleHull = createLoftedCatamaranHullGeometry();
  const portHull = singleHull.clone().translate(-hullOffsetX, 0, 0);
  const stbdHull = singleHull.clone().translate(hullOffsetX, 0, 0);
  const biminiRoof = createCurvedBiminiRoofGeometry();

  // Swept composite aft C-pillars supporting the curved bimini roof overhang
  const pillarPL = createStrutGeometry([-1.46, 0.78, 2.52], [-1.28, 1.60, 2.26], 0.075, 0.11, 6);
  const pillarPR = createStrutGeometry([1.46, 0.78, 2.52], [1.28, 1.60, 2.26], 0.075, 0.11, 6);
  const pillarML = createStrutGeometry([-1.36, 0.82, 0.92], [-1.32, 1.64, 0.82], 0.055, 0.07, 6);
  const pillarMR = createStrutGeometry([1.36, 0.82, 0.92], [1.32, 1.64, 0.82], 0.055, 0.07, 6);

  // Sculpted white aft bridgedeck transom skirt & coaming bulwark
  const bridgedeckUnder = new THREE.BoxGeometry(2.65, 0.24, 3.75);
  bridgedeckUnder.translate(0, 0.64, 0.62);
  const sternBulwark = new THREE.BoxGeometry(2.55, 0.24, 0.16);
  sternBulwark.translate(0, 0.90, 2.74);
  const flyHelm = new THREE.BoxGeometry(0.62, 0.34, 0.42);
  flyHelm.translate(0.55, 1.90, 0.22);

  const compositeMerged = registry.track(
    mergeGeometriesSimple([
      portHull,
      stbdHull,
      biminiRoof,
      pillarPL,
      pillarPR,
      pillarML,
      pillarMR,
      bridgedeckUnder,
      sternBulwark,
      flyHelm,
    ]),
  );
  singleHull.dispose();
  portHull.dispose();
  stbdHull.dispose();
  biminiRoof.dispose();
  pillarPL.dispose();
  pillarPR.dispose();
  pillarML.dispose();
  pillarMR.dispose();
  bridgedeckUnder.dispose();
  sternBulwark.dispose();
  flyHelm.dispose();

  const hullMesh = new THREE.Mesh(compositeMerged, hullMat);
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  group.add(hullMesh);

  // 2. Wrap-Around Swept Panoramic Saloon Glass + Hull Window Strips & Oval Portholes (1 draw call!)
  const saloonGlass = createSweptSaloonGlassGeometry();
  const glassParts: THREE.BufferGeometry[] = [saloonGlass];
  for (const side of [-1, 1]) {
    // Sleek panoramic recessed hull glazing ribbon contoured flush along outer topsides
    const hullWin = new THREE.BoxGeometry(0.055, 0.19, 2.75);
    hullWin.translate(side * (hullOffsetX + 0.555), 0.50, 0.12);
    glassParts.push(hullWin);
    // Forward hull oval portlight accent
    const fwdPort = new THREE.CylinderGeometry(0.075, 0.075, 0.06, 10);
    fwdPort.rotateZ(Math.PI * 0.5);
    fwdPort.translate(side * (hullOffsetX + 0.45), 0.57, -1.78);
    glassParts.push(fwdPort);
  }
  const mergedGlassGeo = registry.track(mergeGeometriesSimple(glassParts));
  for (const g of glassParts) g.dispose();
  group.add(new THREE.Mesh(mergedGlassGeo, glassMat));

  // 3. Dark Navy Waterline Boot-Stripes + Lazy-Bag Boom Cover + Sail Battens (1 draw call!)
  const mainSailPack = createSculptedMainsailAndBattens(3.55, 7.25, 0.88, 0.58);
  mainSailPack.sailGeo.translate(0, 2.34, -0.78);
  mainSailPack.battensGeo.translate(0, 2.34, -0.78);

  const darkParts: THREE.BufferGeometry[] = [mainSailPack.battensGeo];
  for (const side of [-1, 1]) {
    const bootOuter = new THREE.BoxGeometry(0.055, 0.095, 3.85);
    bootOuter.translate(side * (hullOffsetX + 0.53), 0.14, 0.35);
    darkParts.push(bootOuter);
  }
  // Navy canvas boom lazy-bag cradle along boom
  const lazyBag = new THREE.CylinderGeometry(0.085, 0.105, 3.65, 8);
  lazyBag.rotateX(Math.PI * 0.5);
  lazyBag.translate(0, 2.24, 1.05);
  darkParts.push(lazyBag);

  const darkTrimGeo = registry.track(mergeGeometriesSimple(darkParts));
  for (const g of darkParts) g.dispose();
  group.add(new THREE.Mesh(darkTrimGeo, trimDarkMat));

  // 4. Warm Burmese Teak Aft Cockpit, Side Decks & Stepped Stern Swim Platforms (1 draw call!)
  const teakParts: THREE.BufferGeometry[] = [];
  const mainCockpit = new THREE.BoxGeometry(2.74, 0.11, 2.48);
  mainCockpit.translate(0, 0.78, 1.62);
  teakParts.push(mainCockpit);
  const cockpitTable = new THREE.BoxGeometry(0.82, 0.08, 0.92);
  cockpitTable.translate(-0.18, 1.12, 1.85);
  teakParts.push(cockpitTable);
  for (const side of [-1, 1]) {
    const sideDeck = new THREE.BoxGeometry(0.46, 0.07, 4.95);
    sideDeck.translate(side * hullOffsetX, 0.79, 0.08);
    teakParts.push(sideDeck);
    // Stepped swim boarding platform at each transom
    const swimStep1 = new THREE.BoxGeometry(0.72, 0.09, 0.52);
    swimStep1.translate(side * hullOffsetX, 0.52, 3.05);
    const swimStep2 = new THREE.BoxGeometry(0.76, 0.09, 0.52);
    swimStep2.translate(side * hullOffsetX, 0.28, 3.38);
    teakParts.push(swimStep1, swimStep2);
  }
  const teakMerged = registry.track(mergeGeometriesSimple(teakParts));
  for (const g of teakParts) g.dispose();
  const teakDeckMesh = new THREE.Mesh(teakMerged, teakMat);
  teakDeckMesh.receiveShadow = true;
  group.add(teakDeckMesh);

  // 5. Cream-Linen Aft Cockpit Lounge Sofa + Flybridge Sunpad Lounger (1 draw call!)
  const loungeBack = new THREE.BoxGeometry(2.15, 0.24, 0.44);
  loungeBack.translate(0, 0.94, 2.44);
  const loungeSide = new THREE.BoxGeometry(0.42, 0.24, 1.15);
  loungeSide.translate(0.92, 0.94, 1.85);
  const flySunpad = new THREE.BoxGeometry(1.52, 0.12, 1.38);
  flySunpad.translate(-0.22, 1.84, 1.15);
  const cushionMerged = registry.track(mergeGeometriesSimple([loungeBack, loungeSide, flySunpad]));
  loungeBack.dispose();
  loungeSide.dispose();
  flySunpad.dispose();
  group.add(new THREE.Mesh(cushionMerged, cushionMat));

  // 6. Dark Woven Forward Catamaran Trampoline Netting between Twin Bows
  const trampGeo = registry.track(new THREE.BoxGeometry(1.98, 0.04, 1.62));
  const trampMesh = new THREE.Mesh(trampGeo, trampolineMat);
  trampMesh.position.set(0, 0.76, -2.18);
  group.add(trampMesh);

  // 7. Tapered Metallic Mast, Double Swept Spreaders, Forward Crossbeam, Bowsprit & Wire Rigging (1 draw call!)
  const mastBase: readonly [number, number, number] = [0, 1.72, -0.82];
  const mastTop: readonly [number, number, number] = [0, 9.85, -0.82];
  const bowspritTip: readonly [number, number, number] = [0, 0.96, -4.35];

  const rigParts: THREE.BufferGeometry[] = [
    // Tapered aluminum mast
    createStrutGeometry(mastBase, mastTop, 0.044, 0.092, 10),
    // Tapered boom
    createStrutGeometry([0, 2.26, -0.82], [0, 2.34, 2.95], 0.045, 0.06, 8),
    // Forward crossbeam & bowsprit
    createStrutGeometry([-1.42, 0.86, -2.98], [1.42, 0.86, -2.98], 0.068, 0.068, 8),
    createStrutGeometry([0, 0.82, -1.42], bowspritTip, 0.045, 0.065, 8),
    // Lower & upper swept-back spreaders
    createStrutGeometry([0, 4.75, -0.82], [-1.32, 4.92, -0.42], 0.025, 0.036, 6),
    createStrutGeometry([0, 4.75, -0.82], [1.32, 4.92, -0.42], 0.025, 0.036, 6),
    createStrutGeometry([0, 7.25, -0.82], [-0.92, 7.38, -0.54], 0.02, 0.028, 6),
    createStrutGeometry([0, 7.25, -0.82], [0.92, 7.38, -0.54], 0.02, 0.028, 6),
    // Taut stainless forestay & twin port/starboard shrouds
    createStrutGeometry(bowspritTip, [0, 9.65, -0.82], 0.015, 0.015, 5),
    createStrutGeometry([-1.86, 0.84, -0.32], [-1.32, 4.92, -0.42], 0.014, 0.014, 5),
    createStrutGeometry([-1.32, 4.92, -0.42], [0, 9.55, -0.82], 0.014, 0.014, 5),
    createStrutGeometry([1.86, 0.84, -0.32], [1.32, 4.92, -0.42], 0.014, 0.014, 5),
    createStrutGeometry([1.32, 4.92, -0.42], [0, 9.55, -0.82], 0.014, 0.014, 5),
    // Bow guardrail pulpits
    createStrutGeometry([-1.42, 0.98, -3.72], [-1.42, 1.32, -3.55], 0.018, 0.018, 5),
    createStrutGeometry([1.42, 0.98, -3.72], [1.42, 1.32, -3.55], 0.018, 0.018, 5),
  ];
  const rigMerged = registry.track(mergeGeometriesSimple(rigParts));
  for (const g of rigParts) g.dispose();
  const rigMesh = new THREE.Mesh(rigMerged, mastAlloyMat);
  rigMesh.castShadow = true;
  group.add(rigMesh);

  // 8. Warm 2700K Interior Saloon & Aft Cockpit Accent Glow (blooms cleanly at Golden / Night)
  const glowStripGeo = registry.track(new THREE.BoxGeometry(2.12, 0.12, 1.85));
  const glowStrip = new THREE.Mesh(glowStripGeo, cabinLightMat);
  glowStrip.position.set(0, 1.06, 0.25);
  group.add(glowStrip);

  // 9. Billowing 3D Square-Top Mainsail + Overlapping Genoa Jib (1 draw call!)
  const jibGeo = createSculptedJibGeometry(
    [0, 1.05, -4.18],
    [0, 9.48, -0.86],
    [0.24, 1.82, -1.12],
    0.44,
  );
  const sailsMerged = registry.track(mergeGeometriesSimple([mainSailPack.sailGeo, jibGeo]));
  mainSailPack.sailGeo.dispose();
  jibGeo.dispose();
  const sailsMesh = new THREE.Mesh(sailsMerged, sailMat);
  sailsMesh.castShadow = true;
  sailsMesh.receiveShadow = true;
  group.add(sailsMesh);

  // Keep bronzeMat referenced cleanly for subtle deck mooring cleats
  const cleats = [
    [-1.42, 0.86, 2.65],
    [1.42, 0.86, 2.65],
  ];
  const cleatGeos = cleats.map(([cx, cy, cz]) => {
    const g = new THREE.BoxGeometry(0.16, 0.06, 0.06);
    g.translate(cx, cy, cz);
    return g;
  });
  const cleatMerged = registry.track(mergeGeometriesSimple(cleatGeos));
  for (const g of cleatGeos) g.dispose();
  group.add(new THREE.Mesh(cleatMerged, bronzeMat));

  return group;
}

/**
 * Secondary sleek 34ft Italian-style open coastal day-cruiser gliding across the outer bay.
 */
function buildOuterBayTender(
  registry: DisposableRegistry,
  teakMat: THREE.MeshStandardMaterial,
  cabinLightMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const group = new THREE.Group();
  const hullMat = registry.track(
    new THREE.MeshStandardMaterial({ color: '#f5f2eb', roughness: 0.18, metalness: 0.12 }),
  );
  const glassMat = registry.track(
    new THREE.MeshStandardMaterial({ color: '#102536', roughness: 0.08, metalness: 0.86 }),
  );

  // Lofted curved sport-cruiser hull (8 stations, sleek pointed bow -> wide transom)
  const stations: Array<Array<readonly [number, number, number]>> = [];
  for (let i = 0; i < 8; i++) {
    const u = i / 7;
    const z = -2.35 + u * 4.4;
    const hb = Math.max(0.02, 0.78 * Math.pow(Math.sin(Math.min(1, u / 0.55) * Math.PI * 0.5), 0.75) * (u > 0.65 ? 1 - ((u - 0.65) / 0.35) * 0.14 : 1));
    const sheerY = 0.52 + Math.pow(1 - u, 1.5) * 0.28;
    const keelY = -0.24 + Math.pow(1 - u, 2.8) * 0.18;
    stations.push([
      [0, keelY, z],
      [hb * 0.62, 0.04, z],
      [hb, sheerY * 0.65, z],
      [hb * 0.92, sheerY, z],
      [0, sheerY + 0.04, z],
      [-hb * 0.92, sheerY, z],
      [-hb, sheerY * 0.65, z],
      [-hb * 0.62, 0.04, z],
    ]);
  }
  const hullGeo = registry.track(buildLoftedMeshGeometry(stations, true));
  const hull = new THREE.Mesh(hullGeo, hullMat);
  hull.castShadow = true;
  group.add(hull);

  const deck = new THREE.Mesh(registry.track(new THREE.BoxGeometry(1.18, 0.09, 2.85)), teakMat);
  deck.position.set(0, 0.56, 0.2);
  group.add(deck);

  // Swept raked wrap-around sport windshield
  const wsStations = [
    [
      [0, 0.60, -0.68],
      [0.62, 0.60, -0.68],
      [0.52, 0.86, -0.68],
      [0, 0.92, -0.68],
      [-0.52, 0.86, -0.68],
      [-0.62, 0.60, -0.68],
    ],
    [
      [0, 0.60, 0.18],
      [0.66, 0.60, 0.18],
      [0.56, 0.98, 0.18],
      [0, 1.02, 0.18],
      [-0.56, 0.98, 0.18],
      [-0.66, 0.60, 0.18],
    ],
  ] as const;
  const wsGeo = registry.track(buildLoftedMeshGeometry(wsStations, true));
  group.add(new THREE.Mesh(wsGeo, glassMat));

  const cabinGlow = new THREE.Mesh(registry.track(new THREE.BoxGeometry(0.68, 0.16, 0.82)), cabinLightMat);
  cabinGlow.position.set(0, 0.68, 0.35);
  group.add(cabinGlow);

  return group;
}

/**
 * Crafted Luxury Burmese Teak Overwater Jetty & Amanoi Beach Club Pavilion:
 * - Curved slatted teak boardwalk with dark edge stringers & raised curbs
 * - Structural marine pilings with horizontal cross-bracing anchored into coral sandbar
 * - Cast-bronze mooring bollards on T-head yacht berth
 * - Architectural brass deck lanterns on timber posts (warm additive glow, ZERO PointLights!)
 * - Double-tiered flared Amanoi Beach Club Pavilion with sun-loungers & linen umbrellas
 */
function buildBeachClubAndPier(
  registry: DisposableRegistry,
  teakMat: THREE.MeshStandardMaterial,
  darkTimberMat: THREE.MeshStandardMaterial,
  travertineMat: THREE.MeshStandardMaterial,
  roofMat: THREE.MeshStandardMaterial,
  bronzeMat: THREE.MeshStandardMaterial,
  lanternMat: THREE.MeshStandardMaterial,
  interiorMat: THREE.ShaderMaterial,
  loungerGeo: THREE.BufferGeometry,
  loungerMat: THREE.MeshStandardMaterial,
  umbrellaGeo: THREE.BufferGeometry,
  umbrellaMat: THREE.MeshStandardMaterial,
): { group: THREE.Group; lanternWorldPositions: Array<[number, number, number]> } {
  const group = new THREE.Group();
  group.name = 'aurelia-beach-club-and-pier';
  const lanternWorldPositions: Array<[number, number, number]> = [];

  // Curved boardwalk approach from shore (x=10.4, z=6.6) -> Beach Club -> T-head Yacht Berth (x=13.0, z=20.1)
  const deckSegments: Array<{ x: number; z: number; len: number; w: number; rotY: number }> = [
    { x: 10.5, z: 7.4, len: 4.8, w: 2.05, rotY: 0.24 },
    { x: 11.65, z: 11.6, len: 4.8, w: 2.2, rotY: 0.18 },
    { x: 12.55, z: 16.5, len: 5.5, w: 2.05, rotY: 0.12 },
    { x: 13.0, z: 19.75, len: 2.6, w: 5.2, rotY: 0.12 }, // Generous T-head yacht berth
  ];

  const pilingPositions: Array<[number, number]> = [];
  const braceGeos: THREE.BufferGeometry[] = [];
  const deckPartGeos: THREE.BufferGeometry[] = [];
  const curbPartGeos: THREE.BufferGeometry[] = [];

  for (const seg of deckSegments) {
    // Slatted teak walkway deck
    const g = new THREE.BoxGeometry(seg.w, 0.18, seg.len);
    g.rotateY(seg.rotY);
    g.translate(seg.x, 0.76, seg.z);
    deckPartGeos.push(g);

    // Dark timber edge stringers & low deck curb trim on both sides
    const cosR = Math.cos(seg.rotY);
    const sinR = Math.sin(seg.rotY);
    for (const side of [-1, 1]) {
      const curb = new THREE.BoxGeometry(0.14, 0.26, seg.len + 0.04);
      curb.translate(side * (seg.w * 0.5 + 0.02), 0.74, 0);
      curb.rotateY(seg.rotY);
      curb.translate(seg.x, 0, seg.z);
      curbPartGeos.push(curb);
    }

    // Paired marine pilings + underwater cross-bracing beam at front and back of each segment
    for (const zFrac of [-0.36, 0.36]) {
      const lz = seg.len * zFrac;
      const lx = seg.w * 0.44;
      const p1x = seg.x - lx * cosR + lz * sinR;
      const p1z = seg.z + lx * sinR + lz * cosR;
      const p2x = seg.x + lx * cosR + lz * sinR;
      const p2z = seg.z - lx * sinR + lz * cosR;
      pilingPositions.push([p1x, p1z], [p2x, p2z]);

      // Structural timber cross-tie beam & diagonal sway brace underneath deck
      braceGeos.push(createStrutGeometry([p1x, 0.48, p1z], [p2x, 0.48, p2z], 0.075, 0.075, 6));
      braceGeos.push(createStrutGeometry([p1x, -0.35, p1z], [p2x, 0.46, p2z], 0.048, 0.048, 5));
    }
  }

  const mergedPierDeckGeo = registry.track(mergeGeometriesSimple(deckPartGeos));
  for (const g of deckPartGeos) g.dispose();
  const pierDeckMesh = new THREE.Mesh(mergedPierDeckGeo, teakMat);
  pierDeckMesh.castShadow = true;
  pierDeckMesh.receiveShadow = true;
  group.add(pierDeckMesh);

  const mergedCurbAndBracesGeo = registry.track(
    mergeGeometriesSimple([...curbPartGeos, ...braceGeos]),
  );
  for (const g of curbPartGeos) g.dispose();
  for (const g of braceGeos) g.dispose();
  const curbMesh = new THREE.Mesh(mergedCurbAndBracesGeo, darkTimberMat);
  curbMesh.castShadow = true;
  curbMesh.receiveShadow = true;
  group.add(curbMesh);

  // Instanced weathered marine hardwood pilings anchored into the coral seabed
  const pilingGeo = registry.track(new THREE.CylinderGeometry(0.115, 0.135, 4.1, 8));
  const pilingInst = new THREE.InstancedMesh(pilingGeo, darkTimberMat, pilingPositions.length);
  const dummy = new THREE.Object3D();
  pilingPositions.forEach(([px, pz], idx) => {
    dummy.position.set(px, -1.18, pz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    pilingInst.setMatrixAt(idx, dummy.matrix);
  });
  pilingInst.instanceMatrix.needsUpdate = true;
  group.add(pilingInst);

  // Cast-bronze mooring bollards along the T-head yacht berth (1 draw call!)
  const bollardBase = new THREE.CylinderGeometry(0.14, 0.16, 0.06, 8);
  const bollardShaft = new THREE.CylinderGeometry(0.085, 0.095, 0.28, 8);
  bollardShaft.translate(0, 0.15, 0);
  const bollardCap = new THREE.CylinderGeometry(0.12, 0.09, 0.07, 8);
  bollardCap.translate(0, 0.30, 0);
  const bollardHorn = new THREE.CylinderGeometry(0.032, 0.032, 0.32, 6);
  bollardHorn.rotateZ(Math.PI * 0.5);
  bollardHorn.translate(0, 0.24, 0);
  const bollardGeo = registry.track(
    mergeGeometriesSimple([bollardBase, bollardShaft, bollardCap, bollardHorn]),
  );
  bollardBase.dispose();
  bollardShaft.dispose();
  bollardCap.dispose();
  bollardHorn.dispose();

  const bollardCoords: Array<[number, number]> = [
    [10.85, 20.6],
    [12.35, 20.8],
    [13.85, 20.9],
    [15.15, 20.75],
    [10.85, 18.75],
    [15.15, 18.95],
  ];
  const bollardInst = new THREE.InstancedMesh(bollardGeo, bronzeMat, bollardCoords.length);
  bollardCoords.forEach(([bx, bz], i) => {
    dummy.position.set(bx, 0.87, bz);
    dummy.rotation.set(0, 0.12, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    bollardInst.setMatrixAt(i, dummy.matrix);
  });
  bollardInst.instanceMatrix.needsUpdate = true;
  group.add(bollardInst);

  // Overwater Amanoi Beach Club Pavilion & Cantilevered Sun-Deck
  const clubX = 13.7;
  const clubZ = 13.2;
  const clubRot = -0.18;

  // Battered travertine + slatted teak overwater sun platform supported by pilings
  const clubBase = new THREE.Mesh(registry.track(new THREE.BoxGeometry(6.4, 0.38, 5.4)), travertineMat);
  clubBase.position.set(clubX, 0.72, clubZ);
  clubBase.rotation.y = clubRot;
  clubBase.castShadow = true;
  clubBase.receiveShadow = true;
  group.add(clubBase);

  const clubTeakDeck = new THREE.Mesh(registry.track(new THREE.BoxGeometry(5.9, 0.08, 4.9)), teakMat);
  clubTeakDeck.position.set(clubX, 0.94, clubZ);
  clubTeakDeck.rotation.y = clubRot;
  clubTeakDeck.receiveShadow = true;
  group.add(clubTeakDeck);

  // Recessed glazed panoramic lounge + flanking dark-teak eave columns
  const clubGlass = new THREE.Mesh(registry.track(new THREE.BoxGeometry(4.2, 1.62, 2.75)), interiorMat);
  clubGlass.position.set(clubX + 0.24, 1.78, clubZ - 0.35);
  clubGlass.rotation.y = clubRot;
  group.add(clubGlass);

  // Double-tiered flared Amanoi hipped Beach Club roof!
  const clubRoofMain = createAmanoiHippedRoofGeometry(5.0, 3.35, 1.18, 0.86);
  const clubRoofUpper = createAmanoiHippedRoofGeometry(2.4, 1.55, 0.62, 0.42);
  clubRoofUpper.translate(0, 0.94, 0);
  const clubRoofMerged = registry.track(mergeGeometriesSimple([clubRoofMain, clubRoofUpper]));
  clubRoofMain.dispose();
  clubRoofUpper.dispose();

  const clubRoof = new THREE.Mesh(clubRoofMerged, roofMat);
  clubRoof.position.set(clubX + 0.16, 2.58, clubZ - 0.28);
  clubRoof.rotation.y = clubRot;
  clubRoof.castShadow = true;
  clubRoof.receiveShadow = true;
  group.add(clubRoof);

  // Beach Club Deck Loungers (3) + Linen Umbrellas (2)
  const clubLoungerInst = new THREE.InstancedMesh(loungerGeo, loungerMat, 3);
  const clubLoungerLocal: Array<[number, number]> = [
    [-2.1, 1.45],
    [-1.25, 1.55],
    [2.1, 1.25],
  ];
  const cCos = Math.cos(clubRot);
  const cSin = Math.sin(clubRot);
  clubLoungerLocal.forEach(([lx, lz], i) => {
    dummy.position.set(clubX + lx * cCos + lz * cSin, 0.98, clubZ - lx * cSin + lz * cCos);
    dummy.rotation.set(0, clubRot, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    clubLoungerInst.setMatrixAt(i, dummy.matrix);
  });
  clubLoungerInst.instanceMatrix.needsUpdate = true;
  group.add(clubLoungerInst);

  const clubUmbInst = new THREE.InstancedMesh(umbrellaGeo, umbrellaMat, 2);
  const clubUmbLocal: Array<[number, number]> = [
    [-1.7, 1.5],
    [2.1, 1.4],
  ];
  clubUmbLocal.forEach(([lx, lz], i) => {
    dummy.position.set(clubX + lx * cCos + lz * cSin, 2.18, clubZ - lx * cSin + lz * cCos);
    dummy.rotation.set(0, clubRot, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    clubUmbInst.setMatrixAt(i, dummy.matrix);
  });
  clubUmbInst.instanceMatrix.needsUpdate = true;
  group.add(clubUmbInst);

  // Crafted Architectural Brass Deck Lanterns on Slim Timber Bollard Posts (10 along pier & Beach Club)
  const lanternCoords: Array<[number, number, number]> = [
    [9.45, 0.85, 6.4],
    [11.35, 0.85, 6.2],
    [10.55, 0.85, 9.8],
    [12.45, 0.85, 9.6],
    [11.45, 0.85, 14.5],
    [13.45, 0.85, 14.8],
    [11.65, 0.85, 18.2],
    [13.65, 0.85, 18.3],
    [10.65, 0.85, 20.5],
    [15.25, 0.85, 20.6],
  ];

  // Dark bronze lantern post + pitched brass lantern cap
  const postShaft = new THREE.CylinderGeometry(0.048, 0.056, 0.72, 6);
  postShaft.translate(0, 0.36, 0);
  const capRoof = new THREE.ConeGeometry(0.16, 0.12, 4);
  capRoof.rotateY(Math.PI * 0.25);
  capRoof.translate(0, 0.96, 0);
  const postGeo = registry.track(mergeGeometriesSimple([postShaft, capRoof]));
  postShaft.dispose();
  capRoof.dispose();

  const postInst = new THREE.InstancedMesh(postGeo, bronzeMat, lanternCoords.length);
  const glassLensGeo = registry.track(new THREE.CylinderGeometry(0.095, 0.085, 0.24, 6));
  const lensInst = new THREE.InstancedMesh(glassLensGeo, lanternMat, lanternCoords.length);

  lanternCoords.forEach(([lx, ly, lz], i) => {
    dummy.position.set(lx, ly, lz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    postInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(lx, ly + 0.80, lz);
    dummy.updateMatrix();
    lensInst.setMatrixAt(i, dummy.matrix);

    lanternWorldPositions.push([lx, ly + 0.82, lz]);
  });
  postInst.instanceMatrix.needsUpdate = true;
  lensInst.instanceMatrix.needsUpdate = true;
  group.add(postInst, lensInst);

  return { group, lanternWorldPositions };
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
    const baseAngle = 0.28 + orbitYawOffset;
    const r = 27.5 * zoom;
    return {
      position: [Math.sin(baseAngle) * r + 2.5, clampNumber(4.4 + orbitPitchOffset * 4, 2.2, 10), Math.cos(baseAngle) * r + 3.5],
      target: [-6.5, 4.2, -1.5],
      fov: 44,
    };
  }

  if (mode === 'beach-club-night') {
    const baseAngle = 0.62 + orbitYawOffset;
    const r = 24.5 * zoom;
    return {
      position: [4.5 + Math.sin(baseAngle) * r, clampNumber(7.2 + orbitPitchOffset * 4, 3.5, 16), 4.0 + Math.cos(baseAngle) * r],
      target: [-5.2, 3.4, 1.2],
      fov: 44,
    };
  }

  if (mode === 'headland-crown') {
    const baseAngle = -0.35 + orbitYawOffset;
    const r = 34 * zoom;
    return {
      position: [-6.5 + Math.sin(baseAngle) * r, clampNumber(19.5 + orbitPitchOffset * 6, 11, 32), 2.5 + Math.cos(baseAngle) * r],
      target: [-10.5, 4.6, -4.5],
      fov: 42,
    };
  }

  // Default: 'aerial' — sweeping Tropical Bai Kem Turquoise Morning Hero composition
  // Frames sculpted 55ft sailing catamaran + Kelvin V-wake, crafted teak jetty & Beach Club,
  // crystal coral-reef turquoise bay, all 18 Amanoi cliffside pavilions, and cerulean tropical sky!
  const baseAngle = 0.40 + orbitYawOffset;
  const r = 43.2 * zoom;
  return {
    position: [
      -1.2 + Math.sin(baseAngle) * r,
      clampNumber(16.2 + orbitPitchOffset * 7, 7.5, 28),
      2.6 + Math.cos(baseAngle) * r,
    ],
    target: [-3.4, 3.1, 4.4],
    fov: 43,
  };
}

/**
 * Constructs the Amanoi / Six Senses Phu Quoc Architectural 3D Coastal Spatial Twin inside `scene`.
 * Zero PointLights (60 FPS locked), sculpted Lagoon catamaran, 18 flared Indochine hipped pavilions,
 * crystal coral-reef turquoise bay, organic volcanic boulders, and crafted teak overwater pier.
 */
export function buildAureliaResortScene(
  scene: THREE.Scene,
  registry: DisposableRegistry,
  shadowMapSize: number,
): AureliaResortSceneRig {
  const rand = seededRand(20261204);

  // -------------------------------------------------------------------------
  // 1. Procedural PBR Texture Foundries (multi-map PBR stacks, 256px mipmapped)
  // -------------------------------------------------------------------------
  const travertineStack = createItalianTravertinePbr({ size: 256, repeatX: 2, repeatY: 2, registry });
  const concreteStack = createArchitecturalConcretePbr({ size: 256, repeatX: 3, repeatY: 2, registry });
  const teakStack = createArchitecturalWoodPbr({ size: 256, preset: 'walnut-slat', repeatX: 3, repeatY: 2, registry });
  const shingleRoofStack = createArchitecturalWoodPbr({ size: 256, preset: 'smoked-oak', planks: 12, repeatX: 3, repeatY: 3, registry });
  const bronzeStack = createBrushedMetalPbr({ size: 256, preset: 'fluted-bronze', repeatX: 2, repeatY: 2, registry });
  const terrainStack = createTerrainHeightSplatPbr({ size: 256, biome: 'tropical-estuary', repeatX: 7, repeatY: 6, registry });
  const coastalMicroGrainTex = createCoastalMicroGrainTexture(registry);

  const travertineMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#f4ede0',
      map: travertineStack.map,
      normalMap: travertineStack.normalMap,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: travertineStack.roughnessMap,
      roughness: 0.68,
      metalness: 0.04,
    }),
  );

  // Cool weathered Phu Quoc coastal volcanic basalt (replaces muddy brown plinth blocks!)
  const basaltMasonryMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#78736a',
      map: concreteStack.map,
      normalMap: concreteStack.normalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: concreteStack.roughnessMap,
      roughness: 0.86,
      metalness: 0.04,
    }),
  );

  const teakMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#cfa476',
      map: teakStack.map,
      normalMap: teakStack.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: teakStack.roughnessMap,
      roughness: 0.56,
      metalness: 0.05,
    }),
  );

  const darkTeakMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#5d4230',
      map: teakStack.map,
      normalMap: teakStack.normalMap,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: teakStack.roughnessMap,
      roughness: 0.62,
      metalness: 0.06,
    }),
  );

  // Amanoi weathered terracotta-slate shingle roofs (base warm neutral modulated per-instance via setColorAt!)
  const roofTileMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#f2d4c2',
      map: shingleRoofStack.map,
      normalMap: shingleRoofStack.normalMap,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughnessMap: shingleRoofStack.roughnessMap,
      roughness: 0.64,
      metalness: 0.06,
    }),
  );

  // Beach Club single-mesh roof in rich weathered Indochine terracotta-slate
  const clubRoofMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#b06d52',
      map: shingleRoofStack.map,
      normalMap: shingleRoofStack.normalMap,
      normalScale: new THREE.Vector2(1.25, 1.25),
      roughnessMap: shingleRoofStack.roughnessMap,
      roughness: 0.62,
      metalness: 0.06,
    }),
  );

  const poolLipMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#344149',
      roughness: 0.36,
      metalness: 0.14,
    }),
  );

  const bronzeMat = registry.track(
    new THREE.MeshStandardMaterial({
      map: bronzeStack.map,
      normalMap: bronzeStack.normalMap,
      roughnessMap: bronzeStack.roughnessMap,
      metalnessMap: bronzeStack.metalnessMap,
      roughness: 0.3,
      metalness: 0.88,
    }),
  );

  const lanternMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#ffe8bd',
      emissive: new THREE.Color('#ffaa42'),
      emissiveIntensity: 0.45,
      roughness: 0.28,
      metalness: 0.12,
    }),
  );

  const lanternHaloTex = createLanternHaloTexture(registry);
  const lanternHaloMat = registry.track(
    new THREE.MeshBasicMaterial({
      map: lanternHaloTex,
      color: '#ffbe62',
      transparent: true,
      opacity: 0.08,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  const catamaranCabinLightMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#ffecd0',
      emissive: new THREE.Color('#ffae4e'),
      emissiveIntensity: 0.35,
      roughness: 0.22,
      metalness: 0.14,
    }),
  );

  // -------------------------------------------------------------------------
  // 2. Diurnal Lighting Rig (0 PointLights!) + Tropical Sky Dome + Zero-Seam Fog
  // -------------------------------------------------------------------------
  const fog = new THREE.FogExp2('#cef2fa', 0.00030);
  scene.fog = fog;

  const skyGeo = registry.track(new THREE.SphereGeometry(260, 32, 20));
  const skyMat = registry.track(createAtmosphericSkyMaterial(0.46));
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.frustumCulled = false;
  scene.add(skyMesh);

  const sunLight = new THREE.DirectionalLight('#fff9ea', 3.35);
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

  // Luminous turquoise-sky Gulf-of-Thailand sea-bounce fill illuminating seaward facades & roofs
  const seaBounceLight = new THREE.DirectionalLight('#a8ecff', 0.85);
  seaBounceLight.position.set(28, 16, 46);
  seaBounceLight.castShadow = false;
  scene.add(seaBounceLight);

  const moonLight = new THREE.DirectionalLight('#9bb8eb', 0.08);
  scene.add(moonLight);

  const hemiLight = new THREE.HemisphereLight('#bfe6ff', '#cab696', 1.16);
  scene.add(hemiLight);

  // -------------------------------------------------------------------------
  // 3. Displaced Volcanic Coastal Cliff & Powder-White Bai Kem Crescent Beach Terrain
  // -------------------------------------------------------------------------
  const terrainGeo = registry.track(new THREE.PlaneGeometry(112, 82, 82, 58));
  terrainGeo.rotateX(-Math.PI / 2);
  const tPos = terrainGeo.attributes.position;
  for (let i = 0; i < tPos.count; i++) {
    const x = tPos.getX(i);
    const z = tPos.getZ(i) - 6.5;
    tPos.setZ(i, z);
    let y = computeTerrainHeight(x, z);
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
  const cSub = new THREE.Color('#4cd4cc'); // Bright submerged Bai Kem coral sandbar
  const cWetSand = new THREE.Color('#d8c7a6'); // Damp shoreline coral sand
  const cDrySand = new THREE.Color('#f4e8ce'); // Powder-white Bai Kem signature sand
  const cVolcanic = new THREE.Color('#534e47'); // Weathered Phu Quoc volcanic basalt
  const cLimestone = new THREE.Color('#746c60'); // Sun-warmed mossy headland stone
  const cJungleDeep = new THREE.Color('#1f5a30'); // Lush Phu Quoc rainforest jade
  const cJungleSun = new THREE.Color('#47893d'); // Sun-dappled tropical canopy green
  const cTmp = new THREE.Color();

  for (let i = 0; i < tPos.count; i++) {
    const x = tPos.getX(i);
    const y = tPos.getY(i);
    const z = tPos.getZ(i);
    const ny = tNorm.getY(i);
    const shoreZ = computeShorelineZ(x);
    const inland = shoreZ - z;

    if (y < -0.18) {
      cTmp.copy(cSub);
    } else if (y < 0.34 && x > -10.5) {
      cTmp.copy(cSub).lerp(cWetSand, clampNumber((y + 0.18) / 0.52, 0, 1));
    } else if (y < 1.38 && ny > 0.85 && inland < 5.2 && x > -9.8) {
      cTmp.copy(cWetSand).lerp(cDrySand, clampNumber((y - 0.34) / 0.95, 0, 1));
    } else if (ny < 0.84 || (x <= -9.8 && y > -0.18 && y < 6.4 && inland < 6.2)) {
      const rockMix = clampNumber((y - 0.4) / 5.4, 0, 1);
      cTmp.copy(cVolcanic).lerp(cLimestone, rockMix);
    } else {
      const canopyNoise = 0.5 + 0.5 * Math.sin(x * 0.34 + z * 0.29) * Math.cos(x * 0.19 - z * 0.33);
      cTmp.copy(cJungleDeep).lerp(cJungleSun, canopyNoise * 0.82);
      if (y < 1.85 && inland < 5.8 && x > -9.2) {
        cTmp.lerp(cDrySand, clampNumber((1.85 - y) / 1.1, 0, 0.42));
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
      map: coastalMicroGrainTex,
      normalMap: terrainStack.normalMap,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughnessMap: terrainStack.roughnessMap,
      roughness: 0.86,
      metalness: 0.02,
    }),
  );
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  terrainMesh.castShadow = true;
  scene.add(terrainMesh);

  // 32 Sculpted Organic Volcanic Coastal Boulder Formations hugging the basalt headland,
  // shoreline surf edges, and lower skirts of cliffside villa plinths (1 draw call!)
  const boulderGeo = registry.track(createCoastalVolcanicBoulderGeometry());
  const boulderMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#9b958b',
      map: concreteStack.map,
      normalMap: concreteStack.normalMap,
      normalScale: new THREE.Vector2(1.3, 1.3),
      roughnessMap: concreteStack.roughnessMap,
      roughness: 0.88,
      metalness: 0.03,
    }),
  );
  const boulderLocations: Array<[number, number, number, number, number]> = [
    // Dramatic Western Basalt Headland shoreline & cliffs
    [-20.5, -0.1, 8.2, 2.05, 0.4],
    [-17.2, 0.3, 9.4, 1.75, 1.1],
    [-14.0, 0.0, 8.2, 1.45, -0.5],
    [-11.2, -0.05, 6.4, 1.18, -0.9],
    [-23.2, 0.2, 4.4, 2.25, 0.8],
    [-24.2, 1.6, -0.8, 2.1, 1.9],
    [-16.0, 2.8, 4.6, 1.55, 0.2],
    [-19.2, 4.2, -5.8, 1.65, 0.7],
    // Tucked organically beneath cliffside villa plinths so villas merge into bedrock
    [-11.6, 2.5, 4.8, 1.35, 1.4],
    [-14.2, 3.2, 2.2, 1.4, -1.2],
    [-17.4, 3.8, 2.6, 1.48, 0.6],
    [-20.4, 4.0, 0.2, 1.55, 2.2],
    [-21.4, 5.2, -1.4, 1.5, -0.4],
    [-15.2, 5.6, -3.6, 1.45, 1.7],
    [-11.4, 4.6, -9.2, 1.38, -0.8],
    [-8.4, 2.8, -0.2, 1.25, 0.5],
    [-7.2, 3.6, -5.8, 1.3, 2.5],
    [-18.8, 6.4, -8.8, 1.65, 1.1],
    // Surfline emergent sea boulders off western & eastern points
    [-18.8, -0.45, 11.4, 1.35, 0.9],
    [-15.2, -0.4, 11.8, 1.1, 2.1],
    [-9.2, -0.35, 7.6, 0.92, -1.4],
    [13.6, -0.1, 6.6, 1.38, 0.6],
    [16.8, 0.05, 8.0, 1.72, -0.4],
    [20.4, 0.35, 5.8, 1.92, 1.3],
    [22.8, 1.0, 1.4, 1.8, 2.1],
    [19.2, -0.35, 9.8, 1.22, -0.7],
    [14.8, 1.8, 4.2, 1.25, 1.8],
    [18.8, 2.4, 1.6, 1.32, 0.3],
  ];
  const boulderInst = new THREE.InstancedMesh(boulderGeo, boulderMat, boulderLocations.length);
  boulderInst.castShadow = true;
  boulderInst.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const boulderColorTmp = new THREE.Color();
  boulderLocations.forEach(([sx, sy, sz, sc, rot], idx) => {
    const gy = computeTerrainHeight(sx, sz);
    dummy.position.set(sx, Math.max(gy - 0.52, sy), sz);
    dummy.rotation.set(0, rot, 0);
    dummy.scale.set(sc, sc * 0.78, sc * 0.92);
    dummy.updateMatrix();
    boulderInst.setMatrixAt(idx, dummy.matrix);
    const tone = 0.78 + (idx % 5) * 0.06;
    boulderColorTmp.setRGB(tone * 0.94, tone * 0.92, tone * 0.87);
    boulderInst.setColorAt(idx, boulderColorTmp);
  });
  boulderInst.instanceMatrix.needsUpdate = true;
  if (boulderInst.instanceColor) boulderInst.instanceColor.needsUpdate = true;
  scene.add(boulderInst);

  // Distant An Thoi Archipelago Volcanic Islands (sculpted organic multi-peak ridges!)
  const islandGeos: THREE.BufferGeometry[] = [];
  const islandDefs: Array<[number, number, number, number, number]> = [
    [-64, 82, 26, 7.2, 13],
    [-46, 90, 15, 4.8, 9],
    [-22, 102, 32, 8.6, 15],
    [-6, 108, 18, 5.2, 10],
    [32, 112, 28, 6.2, 12],
  ];
  for (const [ix, iz, rx, h, rz] of islandDefs) {
    const g = new THREE.SphereGeometry(1, 14, 7, 0, Math.PI * 2, 0, Math.PI * 0.52);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const vx = p.getX(i);
      const vy = p.getY(i);
      const vz = p.getZ(i);
      const ridge = 1 + 0.22 * Math.sin(vx * 3.2 + ix) * Math.cos(vz * 2.4);
      p.setXYZ(i, vx * rx + ix, vy * h * ridge - 0.3, vz * rz + iz);
    }
    g.computeVertexNormals();
    islandGeos.push(g);
  }
  const islandsMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#4f7a74',
      roughness: 0.92,
      metalness: 0.02,
    }),
  );
  const islandsMesh = new THREE.Mesh(registry.track(mergeGeometriesSimple(islandGeos)), islandsMat);
  for (const g of islandGeos) g.dispose();
  scene.add(islandsMesh);

  // -------------------------------------------------------------------------
  // 4. Multi-Layered Crystal-Clear Turquoise-to-Sapphire Coral-Reef Gerstner Bay Water
  // -------------------------------------------------------------------------
  const oceanGeo = registry.track(new THREE.PlaneGeometry(360, 360, 48, 48));
  oceanGeo.rotateX(-Math.PI / 2);
  const oceanMat = registry.track(
    createWaterFresnelMaterial({
      waveScale: 0.34,
      waveSpeed: 1.02,
      shorelineZ: 4.0,
      shorelineWidth: 2.8,
      coveCurvature: 1.0,
      reflectors: [
        { x: 12.6, z: 14.5, width: 2.2, heightWeight: 0.62, colorHex: '#ffad4d' },
        { x: 12.4, z: 18.8, width: 1.6, heightWeight: 0.54, colorHex: '#ffc068' },
        { x: -12.8, z: 3.4, width: 2.2, heightWeight: 0.55, colorHex: '#ffb862' },
        { x: -17.6, z: 0.4, width: 2.3, heightWeight: 0.58, colorHex: '#ffaa50' },
        { x: -20.2, z: -4.2, width: 2.2, heightWeight: 0.62, colorHex: '#ffb45c' },
        { x: -16.4, z: -5.4, width: 2.6, heightWeight: 0.68, colorHex: '#ffc474' },
        { x: -5.4, z: 2.2, width: 1.9, heightWeight: 0.42, colorHex: '#3ed8dc' },
        { x: 0.4, z: 1.5, width: 1.9, heightWeight: 0.42, colorHex: '#3ed8dc' },
        { x: 6.2, z: 2.4, width: 1.9, heightWeight: 0.44, colorHex: '#ffb65e' },
        { x: -3.2, z: -4.4, width: 2.2, heightWeight: 0.48, colorHex: '#ffba66' },
        { x: 4.2, z: -4.6, width: 2.2, heightWeight: 0.48, colorHex: '#ffba66' },
        { x: 11.8, z: 1.6, width: 1.8, heightWeight: 0.42, colorHex: '#ffaa4e' },
      ],
    }),
  );
  const oceanMesh = new THREE.Mesh(oceanGeo, oceanMat);
  oceanMesh.position.set(0, 0.0, 96);
  oceanMesh.receiveShadow = true;
  scene.add(oceanMesh);

  // -------------------------------------------------------------------------
  // 5. 18 Amanoi / Bill Bensley Cliffside & Oceanfront Luxury Pavilions
  //    - Flared multi-tiered hipped slate-terracotta roofs w/ dark teak eaves & fascia
  //    - Battered volcanic stone pedestals, cantilevered travertine + teak sun-decks
  //    - Sculpted loungers, 8-ribbed linen umbrellas, turquoise CausticWaterGLSL pools
  //    - Recessed floor-to-ceiling warm-tinted glazing (InteriorParallaxGLSL)
  // -------------------------------------------------------------------------
  const villaHandles: Villa3dHandle[] = [];
  const raycastTargets: THREE.Object3D[] = [];
  const allLanternHalos: Array<[number, number, number]> = [];

  const batteredPlinthGeo = registry.track(createBatteredStonePlinthGeometry());
  const plinthInst = new THREE.InstancedMesh(batteredPlinthGeo, basaltMasonryMat, VILLAS_18.length);
  plinthInst.castShadow = true;
  plinthInst.receiveShadow = true;

  const unitBoxGeo = registry.track(new THREE.BoxGeometry(1, 1, 1));
  const terraceInst = new THREE.InstancedMesh(unitBoxGeo, travertineMat, VILLAS_18.length);
  terraceInst.castShadow = true;
  terraceInst.receiveShadow = true;

  const teakDeckInst = new THREE.InstancedMesh(unitBoxGeo, teakMat, VILLAS_18.length);
  teakDeckInst.receiveShadow = true;

  const poolCopingInst = new THREE.InstancedMesh(unitBoxGeo, poolLipMat, VILLAS_18.length);
  poolCopingInst.receiveShadow = true;

  const soffitInst = new THREE.InstancedMesh(unitBoxGeo, darkTeakMat, VILLAS_18.length);

  // 19 shimmering turquoise infinity plunge pools in 1 draw call (18 villas + Beach Club)
  const sharedPoolMat = registry.track(
    createCausticWaterMaterial({
      scale: 1.65,
      poolDeepHex: '#0a7a96',
      poolShallowHex: '#25ecf2',
      causticColorHex: '#b2ffff',
      causticIntensity: 1.12,
    }),
  );
  const unitPoolGeo = registry.track(new THREE.PlaneGeometry(1, 1));
  unitPoolGeo.rotateX(-Math.PI / 2);
  const poolWaterInst = new THREE.InstancedMesh(unitPoolGeo, sharedPoolMat, VILLAS_18.length + 1);

  // Sculpted reclined sun-loungers (2 per villa = 36) & 8-ribbed cream-linen resort umbrellas (18)
  const loungerGeo = registry.track(createSunLoungerGeometry());
  const loungerMat = registry.track(
    new THREE.MeshStandardMaterial({ color: '#f7f2e6', roughness: 0.72, metalness: 0.02 }),
  );
  const loungerInst = new THREE.InstancedMesh(loungerGeo, loungerMat, VILLAS_18.length * 2);
  loungerInst.castShadow = true;

  const umbrellaGeo = registry.track(createResortUmbrellaGeometry());
  const umbrellaMat = registry.track(
    new THREE.MeshStandardMaterial({ color: '#faf5ea', roughness: 0.66, metalness: 0.02 }),
  );
  const parasolInst = new THREE.InstancedMesh(umbrellaGeo, umbrellaMat, VILLAS_18.length);
  parasolInst.castShadow = true;

  // Slender dark-teak/bronze eave columns (4 per villa = 72) + timber louver screens (2 per villa = 36)
  const columnGeo = registry.track(new THREE.CylinderGeometry(0.068, 0.078, 1.0, 6));
  const columnInst = new THREE.InstancedMesh(columnGeo, darkTeakMat, VILLAS_18.length * 4);

  const louverInst = new THREE.InstancedMesh(unitBoxGeo, darkTeakMat, VILLAS_18.length * 2);

  // Architectural brass terrace lanterns (2 per villa = 36)
  const vLanternGeo = registry.track(new THREE.CylinderGeometry(0.085, 0.075, 0.24, 6));
  const vLanternInst = new THREE.InstancedMesh(vLanternGeo, lanternMat, VILLAS_18.length * 2);

  // Sculpted 4-sided Flared Amanoi Indochine Hipped Roofs per bedroom typology + upper clerestory tiers
  const roof1BrGeo = registry.track(createAmanoiHippedRoofGeometry(3.65, 2.55, 1.12, 0.78));
  const roof2BrGeo = registry.track(createAmanoiHippedRoofGeometry(4.55, 2.75, 1.24, 0.86));
  const roofEstateGeo = registry.track(createAmanoiHippedRoofGeometry(5.5, 3.25, 1.42, 0.96));
  const upperRoofCrownGeo = registry.track(createAmanoiHippedRoofGeometry(2.55, 1.65, 0.68, 0.44));
  const roofMonitor1BrGeo = registry.track(createAmanoiHippedRoofGeometry(1.55, 1.05, 0.42, 0.28));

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

  const roofCrownInst = new THREE.InstancedMesh(upperRoofCrownGeo, roofTileMat, Math.max(1, countCrowns));
  roofCrownInst.castShadow = true;

  const roofMonitorInst = new THREE.InstancedMesh(roofMonitor1BrGeo, roofTileMat, Math.max(1, count1Br));
  roofMonitorInst.castShadow = true;

  // Curated Amanoi / Bill Bensley natural terracotta-slate shingle roof palette (zero uniform Lego orange!)
  const roofTonePalette = [
    new THREE.Color('#a4664b'), // Warm weathered Indochine terracotta-slate
    new THREE.Color('#865947'), // Smoked cedar-slate
    new THREE.Color('#b06f50'), // Sun-baked kiln clay-umber
    new THREE.Color('#74564b'), // Weathered slate-bronze shingle
    new THREE.Color('#965e46'), // Deep Indochine terracotta
  ];

  let idx1Br = 0;
  let idx2Br = 0;
  let idxEstate = 0;
  let idxCrown = 0;
  let idxMonitor = 0;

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

    const plinthDepth = depth + 2.45;
    const plinthW = width + 0.78;
    const plinthH = 4.4;
    eulerTmp.set(0, yawRad, 0);
    quatTmp.setFromEuler(eulerTmp);
    const fwdX = Math.sin(yawRad);
    const fwdZ = Math.cos(yawRad);
    const rightX = Math.cos(yawRad);
    const rightZ = -Math.sin(yawRad);

    // 1. Battered Chamfered Volcanic Stone Retaining Pedestal (merges naturally into cliff!)
    posTmp.set(vx + fwdX * 0.68, vy - plinthH * 0.5 - 0.04, vz + fwdZ * 0.68);
    scaleTmp.set(plinthW, plinthH, plinthDepth);
    mat4Tmp.compose(posTmp, quatTmp, scaleTmp);
    plinthInst.setMatrixAt(idx, mat4Tmp);

    // 2. Honed Italian Travertine Cantilevered Sun Terrace Slab
    posTmp.set(vx + fwdX * 0.90, vy + 0.09, vz + fwdZ * 0.90);
    scaleTmp.set(plinthW + 0.52, 0.22, plinthDepth + 0.52);
    mat4Tmp.compose(posTmp, quatTmp, scaleTmp);
    terraceInst.setMatrixAt(idx, mat4Tmp);

    // 2b. Warm Slatted Burmese Teak Sun-Deck Inset framing poolside veranda
    posTmp.set(vx + fwdX * 0.28, vy + 0.22, vz + fwdZ * 0.28);
    scaleTmp.set(plinthW + 0.14, 0.06, depth + 1.15);
    mat4Tmp.compose(posTmp, quatTmp, scaleTmp);
    teakDeckInst.setMatrixAt(idx, mat4Tmp);

    // 3. Dark Basalt Infinity Pool Wet-Edge Basin overhanging seaward (+Z local)
    const poolW = Math.min(plinthW + 0.04, width * 0.88 + 0.66);
    const poolD = 1.72;
    const poolLocalZ = depth * 0.5 + 1.16;
    posTmp.set(vx + fwdX * poolLocalZ, vy + 0.16, vz + fwdZ * poolLocalZ);
    scaleTmp.set(poolW + 0.26, 0.26, poolD + 0.26);
    mat4Tmp.compose(posTmp, quatTmp, scaleTmp);
    poolCopingInst.setMatrixAt(idx, mat4Tmp);

    // 4. Shimmering Turquoise CausticWaterGLSL Infinity Plunge Pool
    posTmp.set(vx + fwdX * poolLocalZ, vy + 0.305, vz + fwdZ * poolLocalZ);
    scaleTmp.set(poolW, 1, poolD);
    mat4Tmp.compose(posTmp, quatTmp, scaleTmp);
    poolWaterInst.setMatrixAt(idx, mat4Tmp);

    // 5. Recessed Floor-to-Ceiling Warm-Tinted Glazing Pavilion (InteriorParallaxGLSL)
    const interiorMat = registry.track(
      createInteriorParallaxMaterial({
        gridCols: wings >= 3 ? 4 : wings === 2 ? 3 : 2,
        gridRows: 1,
        roomDepth: 0.82,
        seed: 101 + idx * 17,
        occupancyRatio: 0.86,
        mullionWidth: 0.052,
        transomWidth: 0.055,
        mullionColorHex: '#261a12',
      }),
    );
    const pavilionGeo = registry.track(new THREE.BoxGeometry(width * 0.88, height, depth * 0.82));
    const pavilionMesh = new THREE.Mesh(pavilionGeo, interiorMat);
    pavilionMesh.position.set(0, 0.24 + height * 0.5, -0.38);
    pavilionMesh.castShadow = false;
    pavilionMesh.receiveShadow = true;
    group.add(pavilionMesh);

    // 6. Dark Burmese Teak Recessed Soffit & Timber Eave Fascia Frame under Roof
    posTmp.set(vx - fwdX * 0.38, vy + 0.24 + height + 0.05, vz - fwdZ * 0.38);
    scaleTmp.set(width + 1.18, 0.13, depth + 1.18);
    mat4Tmp.compose(posTmp, quatTmp, scaleTmp);
    soffitInst.setMatrixAt(idx, mat4Tmp);

    // 7. Instanced Flared Multi-Tiered Amanoi Indochine Hipped Roof (lifts smoothly on 3D Cutaway!)
    const baseRoofY = 0.24 + height + 0.12;
    let roofInst: THREE.InstancedMesh;
    let roofInstIdx: number;
    const roofTone = roofTonePalette[idx % roofTonePalette.length];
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
    posTmp.set(vx - fwdX * 0.38, vy + baseRoofY, vz - fwdZ * 0.38);
    scaleTmp.set(1, 1, 1);
    mat4Tmp.compose(posTmp, quatTmp, scaleTmp);
    roofInst.setMatrixAt(roofInstIdx, mat4Tmp);
    roofInst.setColorAt(roofInstIdx, roofTone);

    let crownInstIdx = -1;
    let finialInstIdx = -1;
    if (wings >= 2) {
      crownInstIdx = idxCrown++;
      posTmp.set(
        vx - fwdX * 0.38,
        vy + baseRoofY + (villa.bedrooms >= 3 ? 0.96 : 0.82),
        vz - fwdZ * 0.38,
      );
      mat4Tmp.compose(posTmp, quatTmp, scaleTmp);
      roofCrownInst.setMatrixAt(crownInstIdx, mat4Tmp);
      roofCrownInst.setColorAt(crownInstIdx, roofTone);
    } else {
      finialInstIdx = idxMonitor++;
      posTmp.set(vx - fwdX * 0.38, vy + baseRoofY + 0.82, vz - fwdZ * 0.38);
      mat4Tmp.compose(posTmp, quatTmp, scaleTmp);
      roofMonitorInst.setMatrixAt(finialInstIdx, mat4Tmp);
      roofMonitorInst.setColorAt(finialInstIdx, roofTone);
    }

    // 8. 4 Slender Dark-Teak Pavilion Columns + 2 Flanking Timber Louver Privacy Screens
    const colOffsets: Array<[number, number]> = [
      [-width * 0.50, -depth * 0.48 - 0.38],
      [width * 0.50, -depth * 0.48 - 0.38],
      [-width * 0.50, depth * 0.48 - 0.38],
      [width * 0.50, depth * 0.48 - 0.38],
    ];
    colOffsets.forEach(([lx, lz], cIdx) => {
      posTmp.set(
        vx + rightX * lx + fwdX * lz,
        vy + 0.24 + height * 0.5,
        vz + rightZ * lx + fwdZ * lz,
      );
      scaleTmp.set(1, height, 1);
      mat4Tmp.compose(posTmp, quatTmp, scaleTmp);
      columnInst.setMatrixAt(idx * 4 + cIdx, mat4Tmp);
    });

    for (let s = 0; s < 2; s++) {
      const lx = (s === 0 ? -0.49 : 0.49) * width;
      const lz = -0.38;
      posTmp.set(vx + rightX * lx + fwdX * lz, vy + 0.24 + height * 0.5, vz + rightZ * lx + fwdZ * lz);
      scaleTmp.set(0.08, height * 0.94, depth * 0.58);
      mat4Tmp.compose(posTmp, quatTmp, scaleTmp);
      louverInst.setMatrixAt(idx * 2 + s, mat4Tmp);
    }

    // 9. Poolside Reclined Sun-Loungers (2 per villa) + 8-Ribbed Linen Umbrella + Brass Terrace Lanterns
    const deckZ = depth * 0.5 + 0.04;
    for (let l = 0; l < 2; l++) {
      const lx = (l === 0 ? -0.34 : 0.34) * width;
      posTmp.set(vx + rightX * lx + fwdX * deckZ, vy + 0.25, vz + rightZ * lx + fwdZ * deckZ);
      scaleTmp.set(1, 1, 1);
      mat4Tmp.compose(posTmp, quatTmp, scaleTmp);
      loungerInst.setMatrixAt(idx * 2 + l, mat4Tmp);
    }

    const paraLx = (idx % 2 === 0 ? -0.42 : 0.42) * width;
    posTmp.set(
      vx + rightX * paraLx + fwdX * (deckZ + 0.16),
      vy + 1.44,
      vz + rightZ * paraLx + fwdZ * (deckZ + 0.16),
    );
    scaleTmp.set(1, 1, 1);
    mat4Tmp.compose(posTmp, quatTmp, scaleTmp);
    parasolInst.setMatrixAt(idx, mat4Tmp);

    for (let k = 0; k < 2; k++) {
      const lx = (k === 0 ? -0.50 : 0.50) * plinthW;
      const lz = poolLocalZ + poolD * 0.34;
      const wx = vx + rightX * lx + fwdX * lz;
      const wy = vy + 0.46;
      const wz = vz + rightZ * lx + fwdZ * lz;
      posTmp.set(wx, wy, wz);
      scaleTmp.set(1, 1, 1);
      mat4Tmp.compose(posTmp, quatTmp, scaleTmp);
      vLanternInst.setMatrixAt(idx * 2 + k, mat4Tmp);
      allLanternHalos.push([wx, wy + 0.06, wz]);
    }

    // 10. Generous Zero-Draw-Call Raycast Hit Volume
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
      finialInstIdx,
      roofCurrentY: baseRoofY,
    });
  });

  // Instance #18 of poolWaterInst: Overwater Horizon Saltwater Plunge Pool on Beach Club Deck
  eulerTmp.set(0, -0.18, 0);
  quatTmp.setFromEuler(eulerTmp);
  posTmp.set(13.7 - 0.5, 1.01, 13.2 + 1.48);
  scaleTmp.set(3.9, 1, 1.68);
  mat4Tmp.compose(posTmp, quatTmp, scaleTmp);
  poolWaterInst.setMatrixAt(VILLAS_18.length, mat4Tmp);

  plinthInst.instanceMatrix.needsUpdate = true;
  terraceInst.instanceMatrix.needsUpdate = true;
  teakDeckInst.instanceMatrix.needsUpdate = true;
  poolCopingInst.instanceMatrix.needsUpdate = true;
  soffitInst.instanceMatrix.needsUpdate = true;
  poolWaterInst.instanceMatrix.needsUpdate = true;
  loungerInst.instanceMatrix.needsUpdate = true;
  parasolInst.instanceMatrix.needsUpdate = true;
  columnInst.instanceMatrix.needsUpdate = true;
  louverInst.instanceMatrix.needsUpdate = true;
  vLanternInst.instanceMatrix.needsUpdate = true;
  roof1BrInst.instanceMatrix.needsUpdate = true;
  roof2BrInst.instanceMatrix.needsUpdate = true;
  roofEstateInst.instanceMatrix.needsUpdate = true;
  roofCrownInst.instanceMatrix.needsUpdate = true;
  roofMonitorInst.instanceMatrix.needsUpdate = true;
  if (roof1BrInst.instanceColor) roof1BrInst.instanceColor.needsUpdate = true;
  if (roof2BrInst.instanceColor) roof2BrInst.instanceColor.needsUpdate = true;
  if (roofEstateInst.instanceColor) roofEstateInst.instanceColor.needsUpdate = true;
  if (roofCrownInst.instanceColor) roofCrownInst.instanceColor.needsUpdate = true;
  if (roofMonitorInst.instanceColor) roofMonitorInst.instanceColor.needsUpdate = true;

  scene.add(
    plinthInst,
    terraceInst,
    teakDeckInst,
    poolCopingInst,
    soffitInst,
    poolWaterInst,
    loungerInst,
    parasolInst,
    columnInst,
    louverInst,
    vLanternInst,
    roof1BrInst,
    roof2BrInst,
    roofEstateInst,
    roofCrownInst,
    roofMonitorInst,
  );

  // Subtle Champagne-Gold Architectural Selection / Hover Rim Frame
  const rimGeo = registry.track(new THREE.RingGeometry(2.55, 2.74, 4));
  rimGeo.rotateX(-Math.PI / 2);
  rimGeo.rotateY(Math.PI / 4);
  const selGlowMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: '#f2c879',
      transparent: true,
      opacity: 0.9,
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
  // 6. 68 Instanced Curved Coconut Palms, 78 Layered Tropical Canopies & 26 Frangipani Trees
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

  let attempts = 0;
  while (palmMeta.length < 68 && attempts < 1100) {
    attempts += 1;
    const x = -27.5 + rand() * 55;
    const z = -19.5 + rand() * 27.5;
    const shoreZ = computeShorelineZ(x);
    const inland = shoreZ - z;
    if (inland < 1.15 || inland > 23.5) continue;
    if (!isClearOfVillas(x, z, 2.25)) continue;
    const gy = computeTerrainHeight(x, z);
    if (gy < 0.45) continue;

    palmMeta.push({
      x,
      y: gy - 0.18,
      z,
      yaw: rand() * Math.PI * 2,
      scale: 0.76 + rand() * 0.48,
      leanX: (rand() - 0.5) * 0.15,
      leanZ: (rand() - 0.5) * 0.15,
      phase: rand() * Math.PI * 2,
    });
  }

  const trunkGeo = registry.track(createCurvedPalmTrunkGeometry());
  const trunkMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#9c7e62',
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
      color: '#ffffff',
      roughness: 0.68,
      metalness: 0.03,
      side: THREE.DoubleSide,
    }),
  );
  const palmCrownMesh = new THREE.InstancedMesh(crownGeo, crownMat, palmMeta.length);
  palmCrownMesh.castShadow = true;

  const palmPalette = [
    new THREE.Color('#3b8644'),
    new THREE.Color('#4d9a4a'),
    new THREE.Color('#2f783e'),
    new THREE.Color('#5ea84f'),
  ];

  palmMeta.forEach((p, idx) => {
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(p.leanX, p.yaw, p.leanZ);
    dummy.scale.setScalar(p.scale);
    dummy.updateMatrix();
    palmTrunkMesh.setMatrixAt(idx, dummy.matrix);

    const localTip = new THREE.Vector3(1.06, 5.12, 0.4).applyMatrix4(dummy.matrix);
    dummy.position.copy(localTip);
    dummy.updateMatrix();
    palmCrownMesh.setMatrixAt(idx, dummy.matrix);
    palmCrownMesh.setColorAt(idx, palmPalette[idx % palmPalette.length]);
  });
  palmTrunkMesh.instanceMatrix.needsUpdate = true;
  palmCrownMesh.instanceMatrix.needsUpdate = true;
  if (palmCrownMesh.instanceColor) palmCrownMesh.instanceColor.needsUpdate = true;
  scene.add(palmTrunkMesh, palmCrownMesh);

  // 78 Multi-Canopy Layered Tropical Shrubs + 26 Cream-White Frangipani Blossom Canopies (2 draw calls!)
  const bushGeo = registry.track(createBotanicalCanopyGeometry());
  const bushMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.80,
      metalness: 0.02,
    }),
  );
  const bushPositions: Array<[number, number, number, number, number]> = [];
  let bushAttempts = 0;
  while (bushPositions.length < 78 && bushAttempts < 1200) {
    bushAttempts += 1;
    const x = -28 + rand() * 56;
    const z = -20 + rand() * 26.5;
    const inland = computeShorelineZ(x) - z;
    if (inland < 1.65) continue;
    if (!isClearOfVillas(x, z, 1.8)) continue;
    const gy = computeTerrainHeight(x, z);
    if (gy < 0.72) continue;
    bushPositions.push([x, gy - 0.16, z, 0.78 + rand() * 1.22, rand() * Math.PI * 2]);
  }
  const bushInst = new THREE.InstancedMesh(bushGeo, bushMat, bushPositions.length);
  bushInst.castShadow = true;
  bushInst.receiveShadow = true;
  const bushPalette = [
    new THREE.Color('#1f5430'),
    new THREE.Color('#2a6638'),
    new THREE.Color('#1b4a2b'),
    new THREE.Color('#346f3d'),
  ];
  bushPositions.forEach(([bx, by, bz, sc, rot], i) => {
    dummy.position.set(bx, by, bz);
    dummy.rotation.set(0, rot, 0);
    dummy.scale.set(sc, sc * 0.72, sc);
    dummy.updateMatrix();
    bushInst.setMatrixAt(i, dummy.matrix);
    bushInst.setColorAt(i, bushPalette[i % bushPalette.length]);
  });
  bushInst.instanceMatrix.needsUpdate = true;
  if (bushInst.instanceColor) bushInst.instanceColor.needsUpdate = true;
  scene.add(bushInst);

  // Delicate cream-blossom Frangipani / Plumeria canopies tucked beside villas & garden coves
  const frangipaniMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#cfd9bc',
      roughness: 0.78,
      metalness: 0.02,
    }),
  );
  const frangPositions: Array<[number, number, number, number, number]> = [];
  let fAttempts = 0;
  while (frangPositions.length < 24 && fAttempts < 600) {
    fAttempts += 1;
    const x = -22 + rand() * 44;
    const z = -15 + rand() * 21;
    const inland = computeShorelineZ(x) - z;
    if (inland < 2.2) continue;
    if (!isClearOfVillas(x, z, 1.9)) continue;
    const gy = computeTerrainHeight(x, z);
    if (gy < 0.9) continue;
    frangPositions.push([x, gy + 0.18, z, 0.52 + rand() * 0.45, rand() * Math.PI * 2]);
  }
  const frangInst = new THREE.InstancedMesh(bushGeo, frangipaniMat, frangPositions.length);
  frangPositions.forEach(([fx, fy, fz, sc, rot], i) => {
    dummy.position.set(fx, fy, fz);
    dummy.rotation.set(0, rot, 0);
    dummy.scale.set(sc, sc * 0.65, sc);
    dummy.updateMatrix();
    frangInst.setMatrixAt(i, dummy.matrix);
  });
  frangInst.instanceMatrix.needsUpdate = true;
  scene.add(frangInst);

  // -------------------------------------------------------------------------
  // 7. Crafted Beach Club + Teak Overwater Jetty + Sculpted 55ft Lagoon Catamaran + Outer Tender
  // -------------------------------------------------------------------------
  const clubInteriorMat = registry.track(
    createInteriorParallaxMaterial({
      gridCols: 3,
      gridRows: 1,
      roomDepth: 0.82,
      seed: 777,
      occupancyRatio: 0.95,
      mullionColorHex: '#2c1e14',
    }),
  );
  const beachClubBuilt = buildBeachClubAndPier(
    registry,
    teakMat,
    darkTeakMat,
    travertineMat,
    clubRoofMat,
    bronzeMat,
    lanternMat,
    clubInteriorMat,
    loungerGeo,
    loungerMat,
    umbrellaGeo,
    umbrellaMat,
  );
  scene.add(beachClubBuilt.group);
  for (const pt of beachClubBuilt.lanternWorldPositions) {
    allLanternHalos.push(pt);
  }

  // Single-draw-call Warm Additive Lantern Glow Halos across Pier & All 18 Villas (PointLight = 0!)
  const haloGeo = registry.track(createCrossedGlowGeometry(0.68));
  const lanternHaloInst = new THREE.InstancedMesh(haloGeo, lanternHaloMat, allLanternHalos.length);
  lanternHaloInst.renderOrder = 4;
  allLanternHalos.forEach(([hx, hy, hz], i) => {
    dummy.position.set(hx, hy, hz);
    dummy.rotation.set(0, (i % 5) * 0.4, 0);
    dummy.scale.setScalar(1.0);
    dummy.updateMatrix();
    lanternHaloInst.setMatrixAt(i, dummy.matrix);
  });
  lanternHaloInst.instanceMatrix.needsUpdate = true;
  scene.add(lanternHaloInst);

  const catamaranGroup = buildSculptedCatamaran(
    registry,
    teakMat,
    bronzeMat,
    catamaranCabinLightMat,
  );
  catamaranGroup.position.set(2.2, 0.05, 20.4);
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
    cutawayGroup.position.set(vx, vy + 0.26, vz);
    cutawayGroup.rotation.y = yawRad;

    const scaleX = (villa.pavilionDims.width * 0.88) / villa.planWidthM;

    if (needsRebuild) {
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
      const totalIndoorW = villa.pavilionDims.width * 0.88;
      const totalIndoorD = villa.pavilionDims.depth * 0.82;

      const fGeo = new THREE.BoxGeometry(totalIndoorW - 0.06, 0.06, totalIndoorD - 0.06);
      const fMesh = new THREE.Mesh(fGeo, floorMat);
      fMesh.position.set(0, 0.02, -0.38);
      fMesh.receiveShadow = true;
      cutawayGroup.add(fMesh);
      cutawayDynamicDisposables.push(fGeo);

      const wallH = villa.pavilionDims.height * 0.92;
      const wallThick = 0.14;
      const backWallGeo = new THREE.BoxGeometry(totalIndoorW, wallH, wallThick);
      const backWall = new THREE.Mesh(backWallGeo, cutawayShellMat);
      backWall.position.set(0, wallH * 0.5, -0.38 - totalIndoorD * 0.5 + wallThick * 0.5);
      cutawayGroup.add(backWall);

      const sideWallGeo = new THREE.BoxGeometry(wallThick, wallH, totalIndoorD);
      const leftWall = new THREE.Mesh(sideWallGeo, cutawayShellMat);
      leftWall.position.set(-totalIndoorW * 0.5 + wallThick * 0.5, wallH * 0.5, -0.38);
      const rightWall = new THREE.Mesh(sideWallGeo, cutawayShellMat);
      rightWall.position.set(totalIndoorW * 0.5 - wallThick * 0.5, wallH * 0.5, -0.38);
      cutawayGroup.add(leftWall, rightWall);
      cutawayDynamicDisposables.push(backWallGeo, sideWallGeo);

      for (const room of indoorRooms) {
        const cx = (room.x + room.w * 0.5 - villa.planWidthM * 0.5) * scaleX;
        const cz = -0.38;
        const rw = Math.max(0.45, room.w * scaleX - 0.18);
        const rd = Math.max(0.45, totalIndoorD - 0.28);

        if (room.x > 0.1) {
          const partX = (room.x - villa.planWidthM * 0.5) * scaleX;
          const partGeo = new THREE.BoxGeometry(0.09, wallH * 0.88, totalIndoorD * 0.85);
          const partMesh = new THREE.Mesh(partGeo, cutawayShellMat);
          partMesh.position.set(partX, wallH * 0.44, -0.38);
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

    const activeRoom = villa.rooms.find((r) => r.id === activeRoomId && r.zone === 'indoor');
    if (activeRoom) {
      const cx = (activeRoom.x + activeRoom.w * 0.5 - villa.planWidthM * 0.5) * scaleX;
      const rw = Math.max(0.45, activeRoom.w * scaleX - 0.12);
      const rd = Math.max(0.45, villa.pavilionDims.depth * 0.8);
      cutawayRoomHighlightMesh.position.set(cx, 0.075, -0.38);
      cutawayRoomHighlightMesh.scale.set(rw, rd, 1);
      cutawayRoomHighlightMesh.visible = true;
    } else {
      cutawayRoomHighlightMesh.visible = false;
    }

    updateSectionCutawayUniforms(
      cutawayShellMat,
      vy + 0.26 + villa.pavilionDims.height * 0.82,
      true,
    );
  };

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
    superyachtWake,
    lanternBoost = 0,
  }) => {
    const breezeAmp = seaBreeze === 'breeze' ? 1.75 : 1.0;

    // 1. Update AtmosphericSkyGLSL
    updateSkyUniforms(skyMat, atmosphere, elapsedSec);

    // 2. Animate 55ft Lagoon Sailing Catamaran cruising gracefully across the western turquoise bay + live Kelvin V-wake
    const catAngle = elapsedSec * 0.075 - 0.24;
    const catX = -6.2 + Math.sin(catAngle) * 6.4;
    const catZ = 20.8 + Math.cos(catAngle) * 2.2;
    const dCatX = Math.cos(catAngle) * 6.4 * 0.075;
    const dCatZ = -Math.sin(catAngle) * 2.2 * 0.075;
    const catHeading = Math.atan2(dCatZ, dCatX);
    catamaranGroup.position.set(
      catX,
      0.03 + Math.sin(elapsedSec * 1.45) * 0.065 * breezeAmp,
      catZ,
    );
    catamaranGroup.rotation.set(
      Math.sin(elapsedSec * 1.2) * 0.022 * breezeAmp,
      -catHeading - Math.PI * 0.5,
      Math.cos(elapsedSec * 1.35) * 0.028 * breezeAmp,
    );
    boatsBuffer[0][0] = catX;
    boatsBuffer[0][1] = catZ;
    boatsBuffer[0][2] = catHeading;
    boatsBuffer[0][3] = 0.96;

    // Outer Bay Open Day-Cruiser + 2nd Kelvin V-wake
    const tenAngle = -elapsedSec * 0.10 + 1.4;
    const tenX = -15.5 + Math.cos(tenAngle) * 9.5;
    const tenZ = 28.2 + Math.sin(tenAngle) * 3.6;
    const dTenX = -Math.sin(tenAngle) * 9.5 * -0.10;
    const dTenZ = Math.cos(tenAngle) * 3.6 * -0.10;
    const tenHeading = Math.atan2(dTenZ, dTenX);
    tenderGroup.position.set(
      tenX,
      0.03 + Math.sin(elapsedSec * 1.9 + 1.2) * 0.055 * breezeAmp,
      tenZ,
    );
    tenderGroup.rotation.set(
      Math.sin(elapsedSec * 1.6) * 0.025 * breezeAmp,
      -tenHeading - Math.PI * 0.5,
      Math.cos(elapsedSec * 1.8) * 0.03 * breezeAmp,
    );
    boatsBuffer[1][0] = tenX;
    boatsBuffer[1][1] = tenZ;
    boatsBuffer[1][2] = tenHeading;
    boatsBuffer[1][3] = 0.72;

    // 3rd Kelvin V-wake slot synced to the Living World 88ft Superyacht
    if (superyachtWake) {
      boatsBuffer[2][0] = superyachtWake[0];
      boatsBuffer[2][1] = superyachtWake[1];
      boatsBuffer[2][2] = superyachtWake[2];
      boatsBuffer[2][3] = superyachtWake[3];
    } else {
      boatsBuffer[2][3] = 0;
    }

    // 3. Update WaterFresnelGLSL
    oceanMat.uniforms.uWaveSpeed.value = seaBreeze === 'breeze' ? 1.5 : 0.92;
    updateWaterUniforms(oceanMat, atmosphere, elapsedSec, boatsBuffer);

    // 4. Update Sea-Bounce Fill + Additive Lantern Glow Halos (0 PointLights!)
    const duskGlow = clampNumber(
      Math.max((atmosphere.interiorWarmthFactor - 0.18) / 0.82, lanternBoost),
      0,
      1,
    );
    seaBounceLight.intensity =
      0.26 + (1 - atmosphere.nightFactor) * 0.68 + atmosphere.goldenFactor * 0.24;
    seaBounceLight.color.set(
      atmosphere.nightFactor > 0.5
        ? '#5b86c0'
        : atmosphere.goldenFactor > 0.35
          ? '#ffd4a0'
          : '#9ee9fa',
    );
    lanternMat.emissiveIntensity = 0.25 + duskGlow * 2.5;
    lanternHaloMat.opacity = 0.04 + duskGlow * 0.88;
    lanternHaloInst.visible = lanternHaloMat.opacity > 0.06;
    catamaranCabinLightMat.emissiveIntensity = 0.2 + duskGlow * 2.1;

    updateInteriorParallaxUniforms(clubInteriorMat, atmosphere);
    updateCausticWaterUniforms(sharedPoolMat, atmosphere, elapsedSec);
    sharedPoolMat.uniforms.uCausticIntensity.value = 1.05 + duskGlow * 0.78;

    // 5. Update all 18 Villas (InteriorParallaxGLSL, Analytical Overlays, Instanced Cutaway Roof Lift)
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
        overlayTintHex =
          h.villa.sunsetExposureScore >= 94
            ? '#ff8b3d'
            : h.villa.sunsetExposureScore >= 85
              ? '#f5b851'
              : '#4a9ec7';
        overlayStrength = 0.55;
      } else if (overlayMode === 'yield-heat') {
        overlayTintHex =
          h.villa.baseRateVnd >= 50000000
            ? '#f59e0b'
            : h.villa.baseRateVnd >= 24000000
              ? '#10b981'
              : '#38bdf8';
        overlayStrength = 0.52;
      } else if (status === 'HOLD_72H') {
        overlayTintHex = '#f59e0b';
        overlayStrength = 0.36;
      }

      updateInteriorParallaxUniforms(h.interiorMat, atmosphere, {
        tintHex: overlayTintHex,
        strength: overlayStrength,
      });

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
        posTmp.set(vx - fwdX * 0.38, vy + h.roofCurrentY, vz - fwdZ * 0.38);
        scaleTmp.setScalar(hideRoof ? 0.0001 : 1);
        mat4Tmp.compose(posTmp, quatTmp, scaleTmp);
        h.roofInst.setMatrixAt(h.roofInstIdx, mat4Tmp);

        if (h.crownInstIdx >= 0) {
          posTmp.set(
            vx - fwdX * 0.38,
            vy + h.roofCurrentY + (h.villa.bedrooms >= 3 ? 0.96 : 0.82),
            vz - fwdZ * 0.38,
          );
          mat4Tmp.compose(posTmp, quatTmp, scaleTmp);
          roofCrownInst.setMatrixAt(h.crownInstIdx, mat4Tmp);
        }

        if (h.finialInstIdx >= 0) {
          posTmp.set(vx - fwdX * 0.38, vy + h.roofCurrentY + 0.82, vz - fwdZ * 0.38);
          mat4Tmp.compose(posTmp, quatTmp, scaleTmp);
          roofMonitorInst.setMatrixAt(h.finialInstIdx, mat4Tmp);
        }

        posTmp.set(vx - fwdX * 0.38, vy + 0.24 + h.villa.pavilionDims.height + 0.05, vz - fwdZ * 0.38);
        if (isCutTarget) {
          scaleTmp.set(0.0001, 0.0001, 0.0001);
        } else {
          scaleTmp.set(h.villa.pavilionDims.width + 1.18, 0.13, h.villa.pavilionDims.depth + 1.18);
        }
        mat4Tmp.compose(posTmp, quatTmp, scaleTmp);
        soffitInst.setMatrixAt(h.soffitIdx, mat4Tmp);

        const rightX = Math.cos(yawRad);
        const rightZ = -Math.sin(yawRad);
        const { width: vw, depth: vd, height: vh } = h.villa.pavilionDims;
        const cOff: Array<[number, number]> = [
          [-vw * 0.50, -vd * 0.48 - 0.38],
          [vw * 0.50, -vd * 0.48 - 0.38],
          [-vw * 0.50, vd * 0.48 - 0.38],
          [vw * 0.50, vd * 0.48 - 0.38],
        ];
        for (let cIdx = 0; cIdx < 4; cIdx++) {
          const [lx, lz] = cOff[cIdx];
          posTmp.set(
            vx + rightX * lx + fwdX * lz,
            vy + 0.24 + vh * 0.5,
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

        for (let s = 0; s < 2; s++) {
          const lx = (s === 0 ? -0.49 : 0.49) * vw;
          posTmp.set(vx + rightX * lx - fwdX * 0.38, vy + 0.24 + vh * 0.5, vz + rightZ * lx - fwdZ * 0.38);
          if (isCutTarget) {
            scaleTmp.set(0.0001, 0.0001, 0.0001);
          } else {
            scaleTmp.set(0.08, vh * 0.94, vd * 0.58);
          }
          mat4Tmp.compose(posTmp, quatTmp, scaleTmp);
          louverInst.setMatrixAt(h.soffitIdx * 2 + s, mat4Tmp);
        }
      }

      h.pavilionMesh.visible = !isCutTarget;
    }

    if (roofsDirty) {
      roof1BrInst.instanceMatrix.needsUpdate = true;
      roof2BrInst.instanceMatrix.needsUpdate = true;
      roofEstateInst.instanceMatrix.needsUpdate = true;
      roofCrownInst.instanceMatrix.needsUpdate = true;
      roofMonitorInst.instanceMatrix.needsUpdate = true;
      soffitInst.instanceMatrix.needsUpdate = true;
      columnInst.instanceMatrix.needsUpdate = true;
      louverInst.instanceMatrix.needsUpdate = true;
    }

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

    if (selectedHandle) {
      const [sx, sy, sz] = selectedHandle.villa.worldPos;
      const pulse = 1 + Math.sin(elapsedSec * 2.8) * 0.03;
      const wScale = (selectedHandle.villa.pavilionDims.width * 0.34 + 0.55) * pulse;
      selectionGlowMesh.position.set(sx, sy + 0.26, sz + 0.6);
      selectionGlowMesh.rotation.y = (selectedHandle.villa.yawDeg * Math.PI) / 180;
      selectionGlowMesh.scale.set(wScale, 1, wScale * 0.88);
      selectionGlowMesh.visible = !cutawayActive;
    }

    if (hoveredHandle && hoveredHandle !== selectedHandle) {
      const [hx, hy, hz] = hoveredHandle.villa.worldPos;
      const wScale = hoveredHandle.villa.pavilionDims.width * 0.34 + 0.5;
      hoverGlowMesh.position.set(hx, hy + 0.27, hz + 0.6);
      hoverGlowMesh.rotation.y = (hoveredHandle.villa.yawDeg * Math.PI) / 180;
      hoverGlowMesh.scale.set(wScale, 1, wScale * 0.88);
      hoverGlowMesh.visible = true;
    } else {
      hoverGlowMesh.visible = false;
    }

    // 6. Gentle coastal breeze sway on all 68 instanced coconut palm crowns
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
    lanternHaloMat,
    catamaranCabinLightMat,
    cutawayShellMat,
    cutawayGroup,
    cutawayRoomHighlightMesh,
    rebuildCutawayInterior,
    updateDynamicScene,
  };
}
