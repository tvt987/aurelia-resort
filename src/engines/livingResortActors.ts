import * as THREE from 'three';
import type { DisposableRegistry } from '../graphics/proceduralPbrFoundry';
import type { LivingResortChoreography } from './resortActivityDirector';

export interface LivingResortActorsRig {
  readonly rootGroup: THREE.Group;
  readonly superyachtGroup: THREE.Group;
  readonly seaplaneGroup: THREE.Group;
  readonly cabanaTerraceGroup: THREE.Group;
  readonly update: (
    choreography: LivingResortChoreography,
    dt: number,
    blendSpeed?: number,
  ) => void;
}

interface ArticulatedHumanHandle {
  readonly root: THREE.Group;
  readonly torsoPivot: THREE.Group;
  readonly headPivot: THREE.Group;
  readonly leftArmPivot: THREE.Group;
  readonly rightArmPivot: THREE.Group;
  readonly leftLegPivot: THREE.Group;
  readonly rightLegPivot: THREE.Group;
}

interface HumanDesignOptions {
  readonly scale?: number;
  readonly skinHex: string;
  readonly hairHex: string;
  readonly topHex: string;
  readonly bottomHex: string;
  readonly accentHex?: string;
  readonly shoeHex?: string;
  readonly isDress?: boolean;
  readonly hasBun?: boolean;
  readonly hasSunHat?: boolean;
  readonly sunHatBandHex?: string;
  readonly isConcierge?: boolean;
  readonly hasTray?: boolean;
  readonly hasDrinkGlass?: boolean;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function dampAngle(current: number, target: number, alpha: number): number {
  let diff = target - current;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}

function buildLoftedHull(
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
      pushTri(ring0[p], ring0[pNext], ring1[pNext], [u0, v0], [u1, v0], [u1, v1]);
      pushTri(ring0[p], ring1[pNext], ring1[p], [u0, v0], [u1, v1], [u0, v1]);
    }
  }

  if (closeEnds) {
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

function createRadialGlowTexture(registry: DisposableRegistry): THREE.DataTexture {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const ny = (y / (size - 1)) * 2 - 1;
    for (let x = 0; x < size; x++) {
      const nx = (x / (size - 1)) * 2 - 1;
      const r2 = nx * nx + ny * ny;
      const core = Math.exp(-r2 * 5.2);
      const aura = Math.exp(-r2 * 2.1) * 0.48;
      const falloff = r2 >= 1 ? 0 : Math.max(0, 1 - r2) * (core + aura);
      const idx = (y * size + x) * 4;
      data[idx] = Math.min(255, Math.round(255 * Math.min(1, falloff * 1.18)));
      data[idx + 1] = Math.min(255, Math.round(206 * Math.min(1, falloff * 1.05)));
      data[idx + 2] = Math.min(255, Math.round(112 * Math.min(1, falloff)));
      data[idx + 3] = Math.min(255, Math.round(255 * Math.min(1, falloff)));
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return registry.track(tex);
}

/**
 * Shared reusable primitive geometries for sculpted articulated 3D human actors
 * so all 7 living characters share clean GPU buffers with minimal draw overhead.
 */
interface SharedHumanGeos {
  readonly head: THREE.BufferGeometry;
  readonly hairCap: THREE.BufferGeometry;
  readonly hairBun: THREE.BufferGeometry;
  readonly ear: THREE.BufferGeometry;
  readonly sclera: THREE.BufferGeometry;
  readonly iris: THREE.BufferGeometry;
  readonly catchlight: THREE.BufferGeometry;
  readonly brow: THREE.BufferGeometry;
  readonly nose: THREE.BufferGeometry;
  readonly smile: THREE.BufferGeometry;
  readonly neck: THREE.BufferGeometry;
  readonly torso: THREE.BufferGeometry;
  readonly dressSkirt: THREE.BufferGeometry;
  readonly shoulder: THREE.BufferGeometry;
  readonly armLimb: THREE.BufferGeometry;
  readonly hand: THREE.BufferGeometry;
  readonly legLimb: THREE.BufferGeometry;
  readonly shoe: THREE.BufferGeometry;
  readonly sunHatBrim: THREE.BufferGeometry;
  readonly sunHatCrown: THREE.BufferGeometry;
  readonly sunHatBand: THREE.BufferGeometry;
  readonly sash: THREE.BufferGeometry;
  readonly button: THREE.BufferGeometry;
}

function createSharedHumanGeos(registry: DisposableRegistry): SharedHumanGeos {
  const head = new THREE.SphereGeometry(0.114, 14, 12);
  head.scale(0.95, 1.06, 0.98);

  // Strictly <= PI*0.48 cap, tilted backward in assembly so front face (+Z) is 100% open & bright!
  const hairCap = new THREE.SphereGeometry(0.123, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.47);
  const hairBun = new THREE.SphereGeometry(0.068, 10, 8);
  const ear = new THREE.SphereGeometry(0.022, 6, 6);
  ear.scale(0.55, 1.15, 0.85);

  const sclera = new THREE.SphereGeometry(0.019, 8, 8);
  const iris = new THREE.SphereGeometry(0.012, 8, 8);
  const catchlight = new THREE.SphereGeometry(0.0046, 6, 6);
  const brow = new THREE.BoxGeometry(0.032, 0.0075, 0.009);
  const nose = new THREE.SphereGeometry(0.014, 8, 6);
  nose.scale(0.85, 1.15, 1.1);
  const smile = new THREE.TorusGeometry(0.023, 0.0055, 6, 12, Math.PI * 0.82);

  const neck = new THREE.CylinderGeometry(0.042, 0.048, 0.085, 8);
  const torso = new THREE.CylinderGeometry(0.145, 0.112, 0.37, 10);
  torso.scale(1.06, 1.0, 0.68);

  const dressSkirt = new THREE.CylinderGeometry(0.112, 0.215, 0.42, 12);
  dressSkirt.scale(1.04, 1.0, 0.78);

  const shoulder = new THREE.SphereGeometry(0.052, 8, 8);
  const armLimb = new THREE.CylinderGeometry(0.04, 0.031, 0.33, 8);
  const hand = new THREE.SphereGeometry(0.037, 8, 8);
  const legLimb = new THREE.CylinderGeometry(0.052, 0.036, 0.44, 8);
  const shoe = new THREE.BoxGeometry(0.072, 0.046, 0.13);

  const sunHatBrim = new THREE.CylinderGeometry(0.24, 0.26, 0.016, 16);
  const sunHatCrown = new THREE.CylinderGeometry(0.105, 0.125, 0.085, 14);
  const sunHatBand = new THREE.CylinderGeometry(0.128, 0.129, 0.022, 14);

  const sash = new THREE.BoxGeometry(0.26, 0.042, 0.195);
  const button = new THREE.SphereGeometry(0.011, 6, 6);

  return {
    head: registry.track(head),
    hairCap: registry.track(hairCap),
    hairBun: registry.track(hairBun),
    ear: registry.track(ear),
    sclera: registry.track(sclera),
    iris: registry.track(iris),
    catchlight: registry.track(catchlight),
    brow: registry.track(brow),
    nose: registry.track(nose),
    smile: registry.track(smile),
    neck: registry.track(neck),
    torso: registry.track(torso),
    dressSkirt: registry.track(dressSkirt),
    shoulder: registry.track(shoulder),
    armLimb: registry.track(armLimb),
    hand: registry.track(hand),
    legLimb: registry.track(legLimb),
    shoe: registry.track(shoe),
    sunHatBrim: registry.track(sunHatBrim),
    sunHatCrown: registry.track(sunHatCrown),
    sunHatBand: registry.track(sunHatBand),
    sash: registry.track(sash),
    button: registry.track(button),
  };
}

/**
 * Builds a sculpted expressive 3D resort person with strictly open bright +Z face,
 * backward-tilted hair dome, distinct 3D sclera/iris/catchlight eyes, arched eyebrows,
 * nose, warm smiling mouth, tailored linen/concierge attire, and clean limb pivots.
 * Feet rest accurately at local y = 0.
 */
function buildSculptedResortPerson(
  registry: DisposableRegistry,
  geos: SharedHumanGeos,
  sharedMats: {
    readonly scleraMat: THREE.MeshStandardMaterial;
    readonly irisMat: THREE.MeshStandardMaterial;
    readonly catchlightMat: THREE.MeshStandardMaterial;
    readonly smileMat: THREE.MeshStandardMaterial;
    readonly goldTrimMat: THREE.MeshStandardMaterial;
    readonly strawMat: THREE.MeshStandardMaterial;
    readonly glassDrinkMat: THREE.MeshStandardMaterial;
  },
  opts: HumanDesignOptions,
): ArticulatedHumanHandle {
  const root = new THREE.Group();
  root.scale.setScalar(opts.scale ?? 1.24);

  const skinMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: opts.skinHex,
      roughness: 0.56,
      metalness: 0.02,
    }),
  );
  const hairMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: opts.hairHex,
      roughness: 0.72,
      metalness: 0.06,
    }),
  );
  const topMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: opts.topHex,
      roughness: 0.68,
      metalness: 0.04,
    }),
  );
  const bottomMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: opts.bottomHex,
      roughness: 0.72,
      metalness: 0.04,
    }),
  );
  const shoeMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: opts.shoeHex ?? '#4a3525',
      roughness: 0.62,
      metalness: 0.08,
    }),
  );

  // Legs (grounded precisely at y = 0)
  const buildLeg = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.078, 0.48, 0);
    const legMesh = new THREE.Mesh(geos.legLimb, opts.isDress ? skinMat : bottomMat);
    legMesh.position.set(0, -0.22, 0);
    legMesh.castShadow = true;
    pivot.add(legMesh);

    const shoeMesh = new THREE.Mesh(geos.shoe, shoeMat);
    shoeMesh.position.set(0, -0.456, 0.022);
    pivot.add(shoeMesh);
    return pivot;
  };

  const leftLegPivot = buildLeg(-1);
  const rightLegPivot = buildLeg(1);
  root.add(leftLegPivot, rightLegPivot);

  // Torso Pivot at hips (y = 0.48) so welcoming bows pivot naturally
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 0.48, 0);
  root.add(torsoPivot);

  const torsoMesh = new THREE.Mesh(geos.torso, topMat);
  torsoMesh.position.set(0, 0.2, 0);
  torsoMesh.castShadow = true;
  torsoPivot.add(torsoMesh);

  if (opts.isDress) {
    const skirt = new THREE.Mesh(geos.dressSkirt, bottomMat);
    skirt.position.set(0, -0.04, 0);
    skirt.castShadow = true;
    torsoPivot.add(skirt);
  }

  if (opts.isConcierge) {
    // Champagne-gold concierge sash + double-breasted uniform buttons
    const sashMesh = new THREE.Mesh(geos.sash, sharedMats.goldTrimMat);
    sashMesh.position.set(0, 0.21, 0.005);
    sashMesh.rotation.z = -0.58;
    torsoPivot.add(sashMesh);

    for (let b = 0; b < 3; b++) {
      const btnL = new THREE.Mesh(geos.button, sharedMats.goldTrimMat);
      btnL.position.set(-0.036, 0.27 - b * 0.068, 0.098);
      const btnR = new THREE.Mesh(geos.button, sharedMats.goldTrimMat);
      btnR.position.set(0.036, 0.27 - b * 0.068, 0.098);
      torsoPivot.add(btnL, btnR);
    }
  } else if (opts.accentHex) {
    const accentMat = registry.track(
      new THREE.MeshStandardMaterial({ color: opts.accentHex, roughness: 0.55 }),
    );
    const belt = new THREE.Mesh(geos.sash, accentMat);
    belt.position.set(0, 0.035, 0);
    belt.scale.set(0.92, 0.72, 0.85);
    torsoPivot.add(belt);
  }

  const neckMesh = new THREE.Mesh(geos.neck, skinMat);
  neckMesh.position.set(0, 0.415, 0);
  torsoPivot.add(neckMesh);

  // Arms
  const buildArm = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.175, 0.355, 0);

    const shoulderMesh = new THREE.Mesh(geos.shoulder, topMat);
    pivot.add(shoulderMesh);

    const upperArm = new THREE.Mesh(geos.armLimb, opts.isDress ? skinMat : topMat);
    upperArm.position.set(0, -0.165, 0);
    upperArm.castShadow = true;
    pivot.add(upperArm);

    const handMesh = new THREE.Mesh(geos.hand, skinMat);
    handMesh.position.set(0, -0.345, 0);
    pivot.add(handMesh);

    return pivot;
  };

  const leftArmPivot = buildArm(-1);
  const rightArmPivot = buildArm(1);
  torsoPivot.add(leftArmPivot, rightArmPivot);

  if (opts.hasTray) {
    // Gleaming brushed-brass resort cocktail tray & twin champagne flutes on right hand
    const trayGeo = registry.track(new THREE.CylinderGeometry(0.145, 0.135, 0.016, 14));
    const tray = new THREE.Mesh(trayGeo, sharedMats.goldTrimMat);
    tray.position.set(0, -0.34, 0.1);
    rightArmPivot.add(tray);

    const fluteGeo = registry.track(new THREE.CylinderGeometry(0.018, 0.014, 0.09, 8));
    for (const fx of [-0.045, 0.045]) {
      const flute = new THREE.Mesh(fluteGeo, sharedMats.glassDrinkMat);
      flute.position.set(fx, -0.29, 0.1);
      rightArmPivot.add(flute);
    }
  } else if (opts.hasDrinkGlass) {
    const glassGeo = registry.track(new THREE.CylinderGeometry(0.024, 0.018, 0.075, 8));
    const glass = new THREE.Mesh(glassGeo, sharedMats.glassDrinkMat);
    glass.position.set(0, -0.34, 0.045);
    rightArmPivot.add(glass);
  }

  // Head & Open Bright Expressive Face (+Z strictly open!)
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 0.45, 0);
  torsoPivot.add(headPivot);

  const headMesh = new THREE.Mesh(geos.head, skinMat);
  headMesh.position.set(0, 0.115, 0);
  headMesh.castShadow = true;
  headPivot.add(headMesh);

  // Ears on ±X
  for (const side of [-1, 1] as const) {
    const earMesh = new THREE.Mesh(geos.ear, skinMat);
    earMesh.position.set(side * 0.106, 0.112, -0.002);
    headPivot.add(earMesh);
  }

  // Hair cap tilted backward (-0.64 rad, z = -0.032) so forehead & entire +Z face are 100% open!
  const hairMesh = new THREE.Mesh(geos.hairCap, hairMat);
  hairMesh.position.set(0, 0.146, -0.032);
  hairMesh.rotation.x = -0.64;
  headPivot.add(hairMesh);

  if (opts.hasBun) {
    const bunMesh = new THREE.Mesh(geos.hairBun, hairMat);
    bunMesh.position.set(0, 0.125, -0.116);
    headPivot.add(bunMesh);
  }

  if (opts.hasSunHat) {
    // Wide woven straw resort hat seated cleanly high & tilted back off the forehead!
    const hatGroup = new THREE.Group();
    hatGroup.position.set(0, 0.215, -0.032);
    hatGroup.rotation.x = -0.28;
    const brim = new THREE.Mesh(geos.sunHatBrim, sharedMats.strawMat);
    const crown = new THREE.Mesh(geos.sunHatCrown, sharedMats.strawMat);
    crown.position.y = 0.046;
    const bandMat = registry.track(
      new THREE.MeshStandardMaterial({
        color: opts.sunHatBandHex ?? '#c2593a',
        roughness: 0.6,
      }),
    );
    const band = new THREE.Mesh(geos.sunHatBand, bandMat);
    band.position.y = 0.02;
    hatGroup.add(brim, crown, band);
    headPivot.add(hatGroup);
  }

  // Distinct 3D Eyes: white sclera + dark iris + bright white specular catchlight
  for (const side of [-1, 1] as const) {
    const ex = side * 0.036;
    const sclera = new THREE.Mesh(geos.sclera, sharedMats.scleraMat);
    sclera.position.set(ex, 0.128, 0.097);
    const iris = new THREE.Mesh(geos.iris, sharedMats.irisMat);
    iris.position.set(ex, 0.128, 0.109);
    const catchlight = new THREE.Mesh(geos.catchlight, sharedMats.catchlightMat);
    catchlight.position.set(ex + 0.005, 0.133, 0.118);

    // Arched expressive eyebrow above each eye
    const brow = new THREE.Mesh(geos.brow, hairMat);
    brow.position.set(ex, 0.156, 0.103);
    brow.rotation.z = side * -0.14;

    headPivot.add(sclera, iris, catchlight, brow);
  }

  // Refined Nose + Warm Smiling Mouth on +Z
  const nose = new THREE.Mesh(geos.nose, skinMat);
  nose.position.set(0, 0.109, 0.114);
  headPivot.add(nose);

  const smile = new THREE.Mesh(geos.smile, sharedMats.smileMat);
  smile.position.set(0, 0.089, 0.105);
  smile.rotation.z = Math.PI + 0.28;
  headPivot.add(smile);

  return {
    root,
    torsoPivot,
    headPivot,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
  };
}

/**
 * Builds the 88ft Pearl-White Teak-Deck Luxury Superyacht (`Aurelia Sovereign`):
 * - Multi-station lofted flared hull (bow along local -Z, tiered swim stern along +Z)
 * - Navy boot stripe, recessed panoramic glass hull windows, champagne-gold sheerline
 * - Warm Burmese teak foredeck, bow sunpad, aft cockpit & stepped swim platform
 * - Sculpted two-tier dark-glass saloon + warm emissive interior glow (0 PointLights!)
 * - Flybridge sun-deck, composite radar arch, dome & articulated teak boarding gangway
 * - Animated concentric foam wake rings & twin translucent V-wake stern ribbons
 */
function buildLuxurySuperyacht(registry: DisposableRegistry): {
  readonly group: THREE.Group;
  readonly cabinGlowMat: THREE.MeshStandardMaterial;
  readonly gangwayPivot: THREE.Group;
  readonly wakeRings: THREE.Mesh[];
  readonly wakeRingMats: THREE.MeshBasicMaterial[];
  readonly vWakeMesh: THREE.Mesh;
  readonly vWakeMat: THREE.MeshBasicMaterial;
} {
  const group = new THREE.Group();
  group.name = 'aurelia-88ft-luxury-superyacht';

  const pearlHullMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#faf8f3',
      roughness: 0.15,
      metalness: 0.12,
      envMapIntensity: 1.5,
    }),
  );
  const teakMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#c89b6a',
      roughness: 0.56,
      metalness: 0.05,
    }),
  );
  const navyTrimMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#17283a',
      roughness: 0.26,
      metalness: 0.45,
    }),
  );
  const glassMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#1b4361',
      roughness: 0.14,
      metalness: 0.45,
      envMapIntensity: 1.8,
    }),
  );
  const goldAccentMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#e4bd6f',
      roughness: 0.26,
      metalness: 0.86,
    }),
  );
  const linenMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#f5efe3',
      roughness: 0.78,
      metalness: 0.02,
    }),
  );
  const cabinGlowMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#ffecd0',
      emissive: new THREE.Color('#ffae48'),
      emissiveIntensity: 0.65,
      roughness: 0.25,
      metalness: 0.1,
    }),
  );

  // 1. Lofted 16-station curved superyacht hull (bow at z=-4.95, tiered stern at z=+4.65)
  const stationCount = 16;
  const stations: Array<Array<readonly [number, number, number]>> = [];
  for (let i = 0; i < stationCount; i++) {
    const u = i / (stationCount - 1);
    const z = -4.95 + u * 9.6;
    const bowCurve = Math.pow(Math.sin(Math.min(1, u / 0.46) * Math.PI * 0.5), 0.72);
    const aftTaper = u > 0.72 ? 1 - ((u - 0.72) / 0.28) * 0.16 : 1;
    const hb = Math.max(0.02, 1.38 * bowCurve * aftTaper);

    const sheerY = 0.86 + Math.pow(1 - u, 1.85) * 0.52;
    const sternStep = u > 0.9 ? (u - 0.9) / 0.1 : 0;
    const topY = sheerY - sternStep * 0.48;
    const keelY = -0.34 + Math.pow(1 - u, 2.8) * 0.24 + Math.pow(u, 3.2) * 0.16;
    const chineY = 0.12 + Math.pow(1 - u, 2.0) * 0.14;
    const midY = chineY + (topY - chineY) * 0.55;

    stations.push([
      [0, keelY, z],
      [hb * 0.58, keelY + (chineY - keelY) * 0.45, z],
      [hb * 0.98, chineY, z],
      [hb * 1.04, midY, z],
      [hb * 0.95, topY, z],
      [0, topY + 0.05, z],
      [-hb * 0.95, topY, z],
      [-hb * 1.04, midY, z],
      [-hb * 0.98, chineY, z],
      [-hb * 0.58, keelY + (chineY - keelY) * 0.45, z],
    ]);
  }
  const hullGeo = registry.track(buildLoftedHull(stations, true));
  const hullMesh = new THREE.Mesh(hullGeo, pearlHullMat);
  hullMesh.castShadow = true;
  hullMesh.receiveShadow = true;
  group.add(hullMesh);

  // 2. Navy waterline boot stripe + recessed side panoramic glazing + champagne-gold sheerline accent
  for (const side of [-1, 1] as const) {
    const bootGeo = registry.track(new THREE.BoxGeometry(0.07, 0.12, 6.2));
    const boot = new THREE.Mesh(bootGeo, navyTrimMat);
    boot.position.set(side * 1.36, 0.18, 0.35);
    group.add(boot);

    const hullWindowGeo = registry.track(new THREE.BoxGeometry(0.07, 0.24, 4.4));
    const hullWin = new THREE.Mesh(hullWindowGeo, glassMat);
    hullWin.position.set(side * 1.38, 0.62, 0.15);
    group.add(hullWin);

    const goldRibbonGeo = registry.track(new THREE.BoxGeometry(0.06, 0.055, 6.8));
    const goldRibbon = new THREE.Mesh(goldRibbonGeo, goldAccentMat);
    goldRibbon.position.set(side * 1.33, 0.9, 0.25);
    group.add(goldRibbon);
  }

  // 3. Warm Burmese Teak Foredeck, Aft Cockpit, & Stepped Stern Swim Platform
  const foredeckGeo = registry.track(new THREE.BoxGeometry(1.92, 0.08, 2.85));
  const foredeck = new THREE.Mesh(foredeckGeo, teakMat);
  foredeck.position.set(0, 1.06, -2.55);
  foredeck.receiveShadow = true;
  group.add(foredeck);

  const aftDeckGeo = registry.track(new THREE.BoxGeometry(2.38, 0.09, 2.35));
  const aftDeck = new THREE.Mesh(aftDeckGeo, teakMat);
  aftDeck.position.set(0, 0.94, 3.05);
  aftDeck.receiveShadow = true;
  group.add(aftDeck);

  const swimPlatformGeo = registry.track(new THREE.BoxGeometry(2.15, 0.09, 0.92));
  const swimPlatform = new THREE.Mesh(swimPlatformGeo, teakMat);
  swimPlatform.position.set(0, 0.42, 4.55);
  group.add(swimPlatform);

  // Bow cream-linen sunpad & aft cocktail sofa
  const bowSunpadGeo = registry.track(new THREE.BoxGeometry(1.42, 0.14, 1.48));
  const bowSunpad = new THREE.Mesh(bowSunpadGeo, linenMat);
  bowSunpad.position.set(0, 1.15, -2.55);
  group.add(bowSunpad);

  const aftSofaGeo = registry.track(new THREE.BoxGeometry(1.75, 0.28, 0.46));
  const aftSofa = new THREE.Mesh(aftSofaGeo, linenMat);
  aftSofa.position.set(0, 1.12, 3.65);
  group.add(aftSofa);

  // 4. Sculpted Main-Deck Swept Panoramic Glass Saloon + Warm 2700K Interior Glow Core
  const saloonStations = [
    { z: -1.85, botW: 1.05, topW: 0.86, botY: 0.98, topY: 1.42 },
    { z: -1.15, botW: 1.16, topW: 0.98, botY: 0.98, topY: 1.98 },
    { z: 0.45, botW: 1.2, topW: 1.02, botY: 0.98, topY: 2.02 },
    { z: 2.15, botW: 1.16, topW: 0.98, botY: 0.98, topY: 1.96 },
  ].map((s) => {
    const midY = (s.botY + s.topY) * 0.52;
    const midW = (s.botW + s.topW) * 0.51;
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
  const saloonGeo = registry.track(buildLoftedHull(saloonStations, true));
  const saloonMesh = new THREE.Mesh(saloonGeo, glassMat);
  saloonMesh.castShadow = true;
  group.add(saloonMesh);

  // Warm illuminated cabin interior strips + sleek pearl-white window mullions visible along both flanks
  const cabinGlowGeo = registry.track(new THREE.BoxGeometry(2.34, 0.24, 3.05));
  const cabinGlow = new THREE.Mesh(cabinGlowGeo, cabinGlowMat);
  cabinGlow.position.set(0, 1.44, 0.45);
  group.add(cabinGlow);

  const mullionGeo = registry.track(new THREE.BoxGeometry(2.26, 0.96, 0.14));
  for (const mz of [-0.75, 0.35, 1.45]) {
    const mullion = new THREE.Mesh(mullionGeo, pearlHullMat);
    mullion.position.set(0, 1.5, mz);
    mullion.rotation.x = -0.14;
    group.add(mullion);
  }

  // 5. Upper Flybridge Deck, White Hardtop Brow, Glass Helm & Aerodynamic Radar Arch
  const flyDeckGeo = registry.track(new THREE.BoxGeometry(2.22, 0.16, 4.15));
  const flyDeck = new THREE.Mesh(flyDeckGeo, pearlHullMat);
  flyDeck.position.set(0, 2.04, 0.58);
  flyDeck.castShadow = true;
  group.add(flyDeck);

  const flyTeakGeo = registry.track(new THREE.BoxGeometry(1.94, 0.05, 3.45));
  const flyTeak = new THREE.Mesh(flyTeakGeo, teakMat);
  flyTeak.position.set(0, 2.14, 0.72);
  group.add(flyTeak);

  const flyScreenGeo = registry.track(new THREE.BoxGeometry(1.56, 0.34, 0.68));
  const flyScreen = new THREE.Mesh(flyScreenGeo, glassMat);
  flyScreen.position.set(0, 2.28, -0.78);
  flyScreen.rotation.x = -0.35;
  group.add(flyScreen);

  const flyLoungeGeo = registry.track(new THREE.BoxGeometry(1.48, 0.2, 1.28));
  const flyLounge = new THREE.Mesh(flyLoungeGeo, linenMat);
  flyLounge.position.set(0, 2.24, 1.55);
  group.add(flyLounge);

  // Swept Composite Radar Arch & Satcom Dome
  const archLeftGeo = registry.track(new THREE.BoxGeometry(0.14, 0.95, 0.32));
  const archL = new THREE.Mesh(archLeftGeo, pearlHullMat);
  archL.position.set(-0.92, 2.52, 0.42);
  archL.rotation.x = 0.24;
  const archR = new THREE.Mesh(archLeftGeo, pearlHullMat);
  archR.position.set(0.92, 2.52, 0.42);
  archR.rotation.x = 0.24;
  const archBarGeo = registry.track(new THREE.BoxGeometry(2.04, 0.12, 0.36));
  const archBar = new THREE.Mesh(archBarGeo, pearlHullMat);
  archBar.position.set(0, 2.98, 0.56);
  const satDomeGeo = registry.track(new THREE.SphereGeometry(0.22, 10, 8));
  satDomeGeo.scale(1, 0.78, 1);
  const satDome = new THREE.Mesh(satDomeGeo, pearlHullMat);
  satDome.position.set(0, 3.16, 0.56);
  const mastNeedleGeo = registry.track(new THREE.CylinderGeometry(0.015, 0.028, 0.85, 6));
  const mastNeedle = new THREE.Mesh(mastNeedleGeo, goldAccentMat);
  mastNeedle.position.set(0.42, 3.4, 0.58);
  group.add(archL, archR, archBar, satDome, mastNeedle);

  // Warm upper flybridge accent glow bar
  const flyGlowGeo = registry.track(new THREE.BoxGeometry(1.76, 0.06, 0.14));
  const flyGlow = new THREE.Mesh(flyGlowGeo, cabinGlowMat);
  flyGlow.position.set(0, 2.9, 0.56);
  group.add(flyGlow);

  // 6. Articulated Teak & Brass Boarding Gangway (extends from port -X onto west edge of T-head pier!)
  const gangwayPivot = new THREE.Group();
  gangwayPivot.position.set(-1.18, 0.86, -1.05);
  const plankGeo = registry.track(new THREE.BoxGeometry(1.55, 0.07, 0.64));
  const plank = new THREE.Mesh(plankGeo, teakMat);
  plank.position.set(-0.78, 0, 0);
  gangwayPivot.add(plank);
  for (const gz of [-0.28, 0.28]) {
    const railGeo = registry.track(new THREE.BoxGeometry(1.55, 0.035, 0.035));
    const rail = new THREE.Mesh(railGeo, goldAccentMat);
    rail.position.set(-0.78, 0.36, gz);
    const postGeo = registry.track(new THREE.CylinderGeometry(0.018, 0.018, 0.36, 6));
    const post1 = new THREE.Mesh(postGeo, goldAccentMat);
    post1.position.set(-0.22, 0.18, gz);
    const post2 = new THREE.Mesh(postGeo, goldAccentMat);
    post2.position.set(-1.38, 0.18, gz);
    gangwayPivot.add(rail, post1, post2);
  }
  group.add(gangwayPivot);

  // 7. Animated Concentric Water Wake Rings & Twin V-Wake Foam Ribbons (ZERO PointLights!)
  const wakeRings: THREE.Mesh[] = [];
  const wakeRingMats: THREE.MeshBasicMaterial[] = [];
  const ringGeo = registry.track(new THREE.RingGeometry(0.92, 1.08, 28));
  ringGeo.rotateX(-Math.PI / 2);

  for (let i = 0; i < 4; i++) {
    const mat = registry.track(
      new THREE.MeshBasicMaterial({
        color: '#e6fffd',
        transparent: true,
        opacity: 0.36,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    const ring = new THREE.Mesh(ringGeo, mat);
    ring.position.set(0, 0.045, 1.4 + i * 1.15);
    ring.renderOrder = 2;
    group.add(ring);
    wakeRings.push(ring);
    wakeRingMats.push(mat);
  }

  // Twin trailing V-wake seafoam plane behind stern
  const vWakePositions = new Float32Array([
    // Port foam plume
    -0.55, 0.05, 4.35, -1.25, 0.05, 4.45, -3.45, 0.05, 10.9,
    -0.55, 0.05, 4.35, -3.45, 0.05, 10.9, -1.65, 0.05, 10.8,
    // Starboard foam plume
    0.55, 0.05, 4.35, 3.45, 0.05, 10.9, 1.25, 0.05, 4.45,
    0.55, 0.05, 4.35, 1.65, 0.05, 10.8, 3.45, 0.05, 10.9,
  ]);
  const vWakeGeo = registry.track(new THREE.BufferGeometry());
  vWakeGeo.setAttribute('position', new THREE.BufferAttribute(vWakePositions, 3));
  vWakeGeo.computeVertexNormals();
  const vWakeMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: '#e8fffe',
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const vWakeMesh = new THREE.Mesh(vWakeGeo, vWakeMat);
  vWakeMesh.renderOrder = 2;
  group.add(vWakeMesh);

  return {
    group,
    cabinGlowMat,
    gangwayPivot,
    wakeRings,
    wakeRingMats,
    vWakeMesh,
    vWakeMat,
  };
}

/**
 * Builds the sleek Coastal Amphibious Seaplane (`Aurelia Air`) with twin pontoons,
 * pearl-white & turquoise-gold livery, swept high wings, spinning nose propeller,
 * and subtle wingtip navigation beacons (ZERO PointLights).
 * Local +Z is forward nose!
 */
function buildCoastalSeaplane(registry: DisposableRegistry): {
  readonly group: THREE.Group;
  readonly propPivot: THREE.Group;
} {
  const group = new THREE.Group();
  group.name = 'aurelia-coastal-seaplane';

  const bodyMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#faf8f4',
      roughness: 0.22,
      metalness: 0.18,
    }),
  );
  const tealLiveryMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#0f9488',
      roughness: 0.3,
      metalness: 0.22,
    }),
  );
  const goldMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#e4bd6f',
      roughness: 0.28,
      metalness: 0.84,
    }),
  );
  const glassMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#0e2234',
      roughness: 0.08,
      metalness: 0.88,
    }),
  );
  const strutMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#334155',
      roughness: 0.42,
      metalness: 0.68,
    }),
  );

  // Tapered fuselage (nose along +Z)
  const midFusGeo = registry.track(new THREE.CylinderGeometry(0.32, 0.36, 2.3, 12));
  midFusGeo.rotateX(Math.PI / 2);
  const midFus = new THREE.Mesh(midFusGeo, bodyMat);
  midFus.position.set(0, 0.12, 0.35);
  group.add(midFus);

  const noseGeo = registry.track(new THREE.CylinderGeometry(0.14, 0.32, 0.95, 12));
  noseGeo.rotateX(Math.PI / 2);
  const nose = new THREE.Mesh(noseGeo, tealLiveryMat);
  nose.position.set(0, 0.1, 1.95);
  group.add(nose);

  const tailConeGeo = registry.track(new THREE.CylinderGeometry(0.35, 0.11, 2.25, 10));
  tailConeGeo.rotateX(Math.PI / 2);
  const tailCone = new THREE.Mesh(tailConeGeo, bodyMat);
  tailCone.position.set(0, 0.16, -1.88);
  group.add(tailCone);

  // Side livery stripe + dark panoramic cockpit windscreen
  const stripeGeo = registry.track(new THREE.BoxGeometry(0.73, 0.09, 3.1));
  const stripe = new THREE.Mesh(stripeGeo, goldMat);
  stripe.position.set(0, 0.1, -0.05);
  group.add(stripe);

  const windshieldGeo = registry.track(new THREE.BoxGeometry(0.56, 0.24, 0.86));
  const windshield = new THREE.Mesh(windshieldGeo, glassMat);
  windshield.position.set(0, 0.34, 1.05);
  windshield.rotation.x = 0.24;
  group.add(windshield);

  // High-mounted swept aero wings (wingspan 6.8 units)
  const wingGeo = registry.track(new THREE.BoxGeometry(6.8, 0.09, 0.96));
  const wing = new THREE.Mesh(wingGeo, bodyMat);
  wing.position.set(0, 0.52, 0.32);
  group.add(wing);

  const wingTipStripeGeo = registry.track(new THREE.BoxGeometry(6.84, 0.095, 0.2));
  const wingTipStripe = new THREE.Mesh(wingTipStripeGeo, tealLiveryMat);
  wingTipStripe.position.set(0, 0.525, 0.65);
  group.add(wingTipStripe);

  // Vertical tail fin & horizontal tailplane
  const vTailGeo = registry.track(new THREE.BoxGeometry(0.08, 1.15, 0.86));
  const vTail = new THREE.Mesh(vTailGeo, tealLiveryMat);
  vTail.position.set(0, 0.72, -2.65);
  vTail.rotation.x = -0.22;
  const hTailGeo = registry.track(new THREE.BoxGeometry(2.15, 0.06, 0.52));
  const hTail = new THREE.Mesh(hTailGeo, bodyMat);
  hTail.position.set(0, 0.34, -2.72);
  group.add(vTail, hTail);

  // Twin hydrodynamic catamaran floats (pontoons) + V-struts
  const floatBodyGeo = registry.track(new THREE.CylinderGeometry(0.14, 0.18, 3.45, 10));
  floatBodyGeo.rotateX(Math.PI / 2);
  const floatTipGeo = registry.track(new THREE.ConeGeometry(0.14, 0.58, 10));
  floatTipGeo.rotateX(Math.PI / 2);
  const strutGeo = registry.track(new THREE.CylinderGeometry(0.025, 0.025, 0.96, 6));

  for (const side of [-1, 1] as const) {
    const fx = side * 0.78;
    const flt = new THREE.Mesh(floatBodyGeo, bodyMat);
    flt.position.set(fx, -0.68, 0.18);
    const tip = new THREE.Mesh(floatTipGeo, tealLiveryMat);
    tip.position.set(fx, -0.68, 2.18);
    group.add(flt, tip);

    for (const sz of [-0.55, 0.9]) {
      const st = new THREE.Mesh(strutGeo, strutMat);
      st.position.set(fx * 0.62, -0.28, sz);
      st.rotation.z = side * 0.42;
      group.add(st);
    }

    // Wing bracing strut
    const wStrutGeo = registry.track(new THREE.CylinderGeometry(0.022, 0.022, 1.65, 6));
    const wStrut = new THREE.Mesh(wStrutGeo, strutMat);
    wStrut.position.set(side * 1.15, 0.24, 0.32);
    wStrut.rotation.z = side * -1.16;
    group.add(wStrut);
  }

  // Wingtip navigation beacons (red port + green starboard, MeshBasicMaterial = 0 PointLights)
  const navGeo = registry.track(new THREE.SphereGeometry(0.065, 6, 6));
  const portBeacon = new THREE.Mesh(
    navGeo,
    registry.track(new THREE.MeshBasicMaterial({ color: '#ff5252' })),
  );
  portBeacon.position.set(3.42, 0.53, 0.45);
  const stbdBeacon = new THREE.Mesh(
    navGeo,
    registry.track(new THREE.MeshBasicMaterial({ color: '#34d399' })),
  );
  stbdBeacon.position.set(-3.42, 0.53, 0.45);
  group.add(portBeacon, stbdBeacon);

  // Nose spinning propeller hub + blurred disc
  const propPivot = new THREE.Group();
  propPivot.position.set(0, 0.1, 2.48);
  const spinnerGeo = registry.track(new THREE.ConeGeometry(0.13, 0.28, 10));
  spinnerGeo.rotateX(Math.PI / 2);
  propPivot.add(new THREE.Mesh(spinnerGeo, goldMat));

  const bladeGeo = registry.track(new THREE.BoxGeometry(0.08, 1.38, 0.025));
  const blade1 = new THREE.Mesh(bladeGeo, strutMat);
  const blade2 = new THREE.Mesh(bladeGeo, strutMat);
  blade2.rotation.z = Math.PI / 2;
  propPivot.add(blade1, blade2);

  const discGeo = registry.track(new THREE.CircleGeometry(0.72, 18));
  const discMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: '#e2e8f0',
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  propPivot.add(new THREE.Mesh(discGeo, discMat));
  group.add(propPivot);

  return { group, propPivot };
}

/**
 * Builds the Overwater Infinity Pool Cabana Terrace adjoining the east side of the
 * Beach Club (x=18.6, y=0.94, z=14.0, rotY=-0.18), complete with:
 * - Marine pilings grounded into the coral seabed
 * - Slatted Burmese teak boardwalk & travertine coping
 * - Glowing turquoise saltwater infinity pool + animated concentric water ripple rings
 * - Twin Indochine teak & cream-linen draped cabanas with daybeds & coral cushions
 */
function buildPoolsideCabanaTerrace(registry: DisposableRegistry): {
  readonly group: THREE.Group;
  readonly poolRipple1: THREE.Mesh;
  readonly poolRipple2: THREE.Mesh;
  readonly poolWaterMat: THREE.MeshStandardMaterial;
  readonly cabanaMat: THREE.MeshStandardMaterial;
} {
  const group = new THREE.Group();
  group.name = 'aurelia-infinity-pool-cabana-terrace';
  group.position.set(18.6, 0.94, 14.0);
  group.rotation.y = -0.18;

  const travertineMat = registry.track(
    new THREE.MeshStandardMaterial({ color: '#f2eadc', roughness: 0.68, metalness: 0.04 }),
  );
  const teakMat = registry.track(
    new THREE.MeshStandardMaterial({ color: '#cca072', roughness: 0.56, metalness: 0.05 }),
  );
  const darkTeakMat = registry.track(
    new THREE.MeshStandardMaterial({ color: '#583f2d', roughness: 0.64, metalness: 0.06 }),
  );
  const basaltMat = registry.track(
    new THREE.MeshStandardMaterial({ color: '#33414a', roughness: 0.36, metalness: 0.14 }),
  );
  const cabanaMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#fcf8ef',
      roughness: 0.72,
      metalness: 0.02,
      side: THREE.DoubleSide,
    }),
  );
  const cushionCoralMat = registry.track(
    new THREE.MeshStandardMaterial({ color: '#c86244', roughness: 0.74, metalness: 0.02 }),
  );
  const poolWaterMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#22e3ea',
      emissive: new THREE.Color('#0c8ca4'),
      emissiveIntensity: 0.42,
      roughness: 0.14,
      metalness: 0.2,
    }),
  );

  // Connecting boardwalk bridge to existing Beach Club (-X side)
  const bridge = new THREE.Mesh(registry.track(new THREE.BoxGeometry(1.75, 0.16, 2.2)), teakMat);
  bridge.position.set(-2.95, -0.04, -0.25);
  bridge.receiveShadow = true;
  group.add(bridge);

  // Main Travertine & Slatted Teak Overwater Cabana Platform
  const platformBase = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(5.3, 0.34, 4.95)),
    travertineMat,
  );
  platformBase.position.set(0, -0.17, 0);
  platformBase.castShadow = true;
  platformBase.receiveShadow = true;
  group.add(platformBase);

  const platformTeak = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(4.95, 0.06, 4.58)),
    teakMat,
  );
  platformTeak.position.set(0, 0.03, 0);
  platformTeak.receiveShadow = true;
  group.add(platformTeak);

  // Marine Pilings anchored cleanly into the seabed (zero floating deck!)
  const pilingGeo = registry.track(new THREE.CylinderGeometry(0.11, 0.13, 3.8, 8));
  const pilingCoords: ReadonlyArray<readonly [number, number]> = [
    [-2.2, -2.0],
    [0.0, -2.0],
    [2.2, -2.0],
    [-2.2, 2.0],
    [0.0, 2.0],
    [2.2, 2.0],
    [-3.1, -0.9],
    [-3.1, 0.5],
  ];
  for (const [px, pz] of pilingCoords) {
    const p = new THREE.Mesh(pilingGeo, darkTeakMat);
    p.position.set(px, -2.05, pz);
    group.add(p);
  }

  // Seaward Saltwater Infinity Plunge Pool (+Z edge of platform)
  const poolBasin = new THREE.Mesh(
    registry.track(new THREE.BoxGeometry(4.05, 0.18, 2.02)),
    basaltMat,
  );
  poolBasin.position.set(0.1, 0.06, 1.28);
  group.add(poolBasin);

  const poolWater = new THREE.Mesh(
    registry.track(new THREE.PlaneGeometry(3.82, 1.82)),
    poolWaterMat,
  );
  poolWater.rotation.x = -Math.PI / 2;
  poolWater.position.set(0.1, 0.165, 1.28);
  group.add(poolWater);

  // Animated concentric wading ripple rings inside the infinity pool
  const rippleGeo = registry.track(new THREE.RingGeometry(0.24, 0.31, 20));
  rippleGeo.rotateX(-Math.PI / 2);
  const rippleMat = registry.track(
    new THREE.MeshBasicMaterial({
      color: '#d8ffff',
      transparent: true,
      opacity: 0.58,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  const poolRipple1 = new THREE.Mesh(rippleGeo, rippleMat);
  poolRipple1.position.set(0.25, 0.178, 0.72);
  const poolRipple2 = new THREE.Mesh(rippleGeo, rippleMat);
  poolRipple2.position.set(0.25, 0.178, 0.72);
  group.add(poolRipple1, poolRipple2);

  // Twin Sculpted Indochine Teak & Cream-Linen Cabanas (-Z side overlooking infinity pool)
  const postGeo = registry.track(new THREE.CylinderGeometry(0.048, 0.054, 1.92, 8));
  const beamGeo = registry.track(new THREE.BoxGeometry(1.85, 0.075, 1.65));
  const canopyGeo = registry.track(new THREE.ConeGeometry(1.38, 0.44, 4));
  canopyGeo.rotateY(Math.PI / 4);
  const daybedBaseGeo = registry.track(new THREE.BoxGeometry(1.48, 0.2, 1.32));
  const mattressGeo = registry.track(new THREE.BoxGeometry(1.38, 0.12, 1.22));
  const pillowGeo = registry.track(new THREE.BoxGeometry(0.48, 0.12, 0.24));
  const drapeGeo = registry.track(new THREE.CylinderGeometry(0.08, 0.14, 1.65, 6));

  for (const cx of [-1.25, 1.25]) {
    const cab = new THREE.Group();
    cab.position.set(cx, 0.06, -1.02);

    for (const [ox, oz] of [
      [-0.82, -0.72],
      [0.82, -0.72],
      [-0.82, 0.72],
      [0.82, 0.72],
    ] as const) {
      const post = new THREE.Mesh(postGeo, darkTeakMat);
      post.position.set(ox, 0.96, oz);
      post.castShadow = true;
      cab.add(post);

      // Soft tied-back linen corner drapes
      const drape = new THREE.Mesh(drapeGeo, cabanaMat);
      drape.position.set(ox * 0.9, 0.95, oz * 0.9);
      cab.add(drape);
    }

    const eaves = new THREE.Mesh(beamGeo, darkTeakMat);
    eaves.position.set(0, 1.9, 0);
    cab.add(eaves);

    const canopy = new THREE.Mesh(canopyGeo, cabanaMat);
    canopy.position.set(0, 2.15, 0);
    canopy.castShadow = true;
    cab.add(canopy);

    const daybed = new THREE.Mesh(daybedBaseGeo, teakMat);
    daybed.position.set(0, 0.1, 0);
    const mattress = new THREE.Mesh(mattressGeo, cabanaMat);
    mattress.position.set(0, 0.25, 0);
    const pillow1 = new THREE.Mesh(pillowGeo, cushionCoralMat);
    pillow1.position.set(-0.34, 0.36, -0.38);
    pillow1.rotation.x = 0.25;
    const pillow2 = new THREE.Mesh(pillowGeo, cushionCoralMat);
    pillow2.position.set(0.34, 0.36, -0.38);
    pillow2.rotation.x = 0.25;
    cab.add(daybed, mattress, pillow1, pillow2);

    group.add(cab);
  }

  return { group, poolRipple1, poolRipple2, poolWaterMat, cabanaMat };
}

interface FloatingLanternSeed {
  readonly baseX: number;
  readonly baseY: number;
  readonly baseZ: number;
  readonly kind: 'sky' | 'water';
  readonly phase: number;
  readonly speed: number;
  readonly radius: number;
  readonly riseSpan: number;
  readonly scale: number;
}

/**
 * Builds the 36-Lantern Floating Gala System (20 rising sky lanterns + 16 floating water lotus lanterns)
 * in 3 lean InstancedMesh draw calls with additive golden bloom halos (ZERO PointLights!).
 */
function buildLanternGalaSystem(registry: DisposableRegistry): {
  readonly group: THREE.Group;
  readonly bodyInst: THREE.InstancedMesh;
  readonly rimInst: THREE.InstancedMesh;
  readonly haloInst: THREE.InstancedMesh;
  readonly bodyMat: THREE.MeshStandardMaterial;
  readonly haloMat: THREE.MeshBasicMaterial;
  readonly seeds: readonly FloatingLanternSeed[];
} {
  const group = new THREE.Group();
  group.name = 'aurelia-floating-lantern-gala';

  const rand = seededRand(20261218);
  const seeds: FloatingLanternSeed[] = [];

  // 20 Rising Golden Sky Lanterns hovering above the pier, Beach Club, moored yacht & oceanfront villas
  for (let i = 0; i < 20; i++) {
    const band = i % 3;
    const baseX =
      band === 0
        ? 9.2 + rand() * 11.5 // Pier & Beach Club corridor
        : band === 1
          ? 2.0 + rand() * 14.5 // Superyacht & lagoon foreground
          : -8.5 + rand() * 18.0; // Oceanfront villas arc
    const baseZ =
      band === 0
        ? 10.5 + rand() * 11.5
        : band === 1
          ? 16.5 + rand() * 9.5
          : 2.5 + rand() * 9.5;
    seeds.push({
      baseX,
      baseY: 2.1 + rand() * 2.2,
      baseZ,
      kind: 'sky',
      phase: rand() * Math.PI * 2,
      speed: 0.42 + rand() * 0.38,
      radius: 0.55 + rand() * 0.85,
      riseSpan: 3.4 + rand() * 3.8,
      scale: 0.85 + rand() * 0.45,
    });
  }

  // 16 Floating Water Lotus Lanterns drifting softly on the turquoise lagoon around the pier & cabanas
  const waterSpots: ReadonlyArray<readonly [number, number]> = [
    [9.4, 16.8],
    [10.2, 18.4],
    [15.4, 17.6],
    [16.6, 18.8],
    [16.2, 20.8],
    [14.8, 21.8],
    [9.6, 21.2],
    [8.2, 19.6],
    [17.4, 16.8],
    [19.2, 17.5],
    [21.4, 16.2],
    [21.8, 13.8],
    [15.8, 10.8],
    [8.6, 12.8],
    [7.2, 14.6],
    [11.4, 24.8],
  ];
  for (let i = 0; i < waterSpots.length; i++) {
    const [wx, wz] = waterSpots[i];
    seeds.push({
      baseX: wx,
      baseY: 0.14,
      baseZ: wz,
      kind: 'water',
      phase: rand() * Math.PI * 2,
      speed: 0.65 + rand() * 0.35,
      radius: 0.26 + rand() * 0.22,
      riseSpan: 0,
      scale: 0.72 + rand() * 0.25,
    });
  }

  const bodyGeo = registry.track(new THREE.CylinderGeometry(0.24, 0.15, 0.46, 8));
  const rimGeo = registry.track(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 8));

  // Crossed 2-plane additive glow halo
  const p1 = new THREE.PlaneGeometry(1.75, 1.75);
  const p2 = new THREE.PlaneGeometry(1.75, 1.75);
  p2.rotateY(Math.PI / 2);
  const haloPos = new Float32Array(p1.attributes.position.count * 2 * 3);
  const haloUv = new Float32Array(p1.attributes.uv.count * 2 * 2);
  const p1ni = p1.toNonIndexed();
  const p2ni = p2.toNonIndexed();
  const totalHaloVerts = p1ni.attributes.position.count + p2ni.attributes.position.count;
  const hPosArr = new Float32Array(totalHaloVerts * 3);
  const hUvArr = new Float32Array(totalHaloVerts * 2);
  let off = 0;
  for (const g of [p1ni, p2ni]) {
    const gp = g.attributes.position;
    const gu = g.attributes.uv;
    for (let k = 0; k < gp.count; k++) {
      hPosArr[(off + k) * 3] = gp.getX(k);
      hPosArr[(off + k) * 3 + 1] = gp.getY(k);
      hPosArr[(off + k) * 3 + 2] = gp.getZ(k);
      hUvArr[(off + k) * 2] = gu.getX(k);
      hUvArr[(off + k) * 2 + 1] = gu.getY(k);
    }
    off += gp.count;
    g.dispose();
  }
  p1.dispose();
  p2.dispose();
  void haloPos;
  void haloUv;

  const haloGeo = registry.track(new THREE.BufferGeometry());
  haloGeo.setAttribute('position', new THREE.BufferAttribute(hPosArr, 3));
  haloGeo.setAttribute('uv', new THREE.BufferAttribute(hUvArr, 2));

  const bodyMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#ffdf9a',
      emissive: new THREE.Color('#ff9d2e'),
      emissiveIntensity: 1.2,
      roughness: 0.35,
      metalness: 0.05,
    }),
  );
  const rimMat = registry.track(
    new THREE.MeshStandardMaterial({
      color: '#8c6239',
      roughness: 0.4,
      metalness: 0.72,
    }),
  );
  const haloTex = createRadialGlowTexture(registry);
  const haloMat = registry.track(
    new THREE.MeshBasicMaterial({
      map: haloTex,
      color: '#ffc668',
      transparent: true,
      opacity: 0.35,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );

  const count = seeds.length;
  const bodyInst = new THREE.InstancedMesh(bodyGeo, bodyMat, count);
  const rimInst = new THREE.InstancedMesh(rimGeo, rimMat, count);
  const haloInst = new THREE.InstancedMesh(haloGeo, haloMat, count);
  haloInst.renderOrder = 5;

  group.add(bodyInst, rimInst, haloInst);

  return { group, bodyInst, rimInst, haloInst, bodyMat, haloMat, seeds };
}

/**
 * Mounts the complete Wave 18 Living World into the Phu Quoc Cove 3D Scene:
 * - Sculpted 88ft Pearl-White Teak-Deck Superyacht + wake rings + retractable pier gangway
 * - Coastal Amphibious Seaplane gliding across the turquoise bay sky
 * - Overwater Infinity Pool Cabana Terrace adjoining the Beach Club
 * - 7 Sculpted Expressive Articulated 3D Humans (Head Concierge, VIP Couple, 3 Pool Guests, Resort Butler)
 * - 36 Floating Golden Sky & Water Lanterns
 * ZERO PointLights, 100% DisposableRegistry-tracked, zero per-frame allocations!
 */
export function buildLivingResortActors(
  scene: THREE.Scene,
  registry: DisposableRegistry,
): LivingResortActorsRig {
  const rootGroup = new THREE.Group();
  rootGroup.name = 'aurelia-living-world-actors';
  scene.add(rootGroup);

  // 1. Luxury Superyacht & Coastal Seaplane
  const superyacht = buildLuxurySuperyacht(registry);
  rootGroup.add(superyacht.group);

  const seaplane = buildCoastalSeaplane(registry);
  rootGroup.add(seaplane.group);

  // 2. Overwater Infinity Pool Cabana Terrace
  const cabanaTerrace = buildPoolsideCabanaTerrace(registry);
  rootGroup.add(cabanaTerrace.group);

  // 3. Sculpted Articulated 3D Resort Characters (Open bright faces, hair tilted cleanly back!)
  const humanGeos = createSharedHumanGeos(registry);
  const sharedHumanMats = {
    scleraMat: registry.track(
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.22, metalness: 0.02 }),
    ),
    irisMat: registry.track(
      new THREE.MeshStandardMaterial({ color: '#1b1410', roughness: 0.16, metalness: 0.1 }),
    ),
    catchlightMat: registry.track(
      new THREE.MeshStandardMaterial({
        color: '#ffffff',
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity: 0.45,
        roughness: 0.1,
      }),
    ),
    smileMat: registry.track(
      new THREE.MeshStandardMaterial({ color: '#c85a50', roughness: 0.48, metalness: 0.02 }),
    ),
    goldTrimMat: registry.track(
      new THREE.MeshStandardMaterial({ color: '#e4bd6f', roughness: 0.28, metalness: 0.85 }),
    ),
    strawMat: registry.track(
      new THREE.MeshStandardMaterial({ color: '#ebd7aa', roughness: 0.78, metalness: 0.02 }),
    ),
    glassDrinkMat: registry.track(
      new THREE.MeshStandardMaterial({
        color: '#fff3d6',
        emissive: new THREE.Color('#f6b95c'),
        emissiveIntensity: 0.24,
        roughness: 0.12,
        metalness: 0.25,
      }),
    ),
  };

  // (a) Uniformed Head Concierge waiting on the wooden T-head pier
  const headConcierge = buildSculptedResortPerson(registry, humanGeos, sharedHumanMats, {
    scale: 1.32,
    skinHex: '#edc19c',
    hairHex: '#1f1916',
    topHex: '#faf5ea', // Crisp ivory Indochine concierge jacket
    bottomHex: '#1d2d3e', // Tailored coastal navy trousers
    shoeHex: '#2c1e15',
    isConcierge: true,
  });
  rootGroup.add(headConcierge.root);

  // (b) VIP Couple strolling down the wooden pier toward Beach Club & overwater villas
  const vipMale = buildSculptedResortPerson(registry, humanGeos, sharedHumanMats, {
    scale: 1.32,
    skinHex: '#f1c7a4',
    hairHex: '#33241b',
    topHex: '#f7f3ea', // Crisp white resort linen shirt
    bottomHex: '#c9b393', // Warm sand linen trousers
    accentHex: '#7a5436',
    shoeHex: '#63432b',
  });
  rootGroup.add(vipMale.root);

  const vipFemale = buildSculptedResortPerson(registry, humanGeos, sharedHumanMats, {
    scale: 1.26,
    skinHex: '#f5ccb0',
    hairHex: '#2a1d17',
    topHex: '#d96348', // Signature Aurelia sunset-coral resort sundress
    bottomHex: '#d96348',
    shoeHex: '#d9b589',
    isDress: true,
    hasBun: true,
    hasSunHat: true,
    sunHatBandHex: '#e4bd6f',
  });
  rootGroup.add(vipFemale.root);

  // (c) Poolside Cabana & Infinity Pool Living Cast (mounted cleanly inside cabanaTerrace local frame!)
  // Guest 1 reclining comfortably in Cabana 1 (local x = -1.25, z = -1.02)
  const cabanaGuest1 = buildSculptedResortPerson(registry, humanGeos, sharedHumanMats, {
    scale: 1.2,
    skinHex: '#eec09d',
    hairHex: '#3c2a1e',
    topHex: '#42a5a2', // Turquoise resort tunic
    bottomHex: '#f4efe6',
    shoeHex: '#d6bc98',
    hasDrinkGlass: true,
  });
  cabanaGuest1.root.position.set(-1.25, -0.15, -1.16);
  cabanaGuest1.root.rotation.set(0, 0.15, 0);
  cabanaGuest1.torsoPivot.rotation.x = -0.58; // Lounging reclined against cabana cushions
  cabanaGuest1.leftLegPivot.rotation.x = -1.48; // Legs stretched forward along daybed
  cabanaGuest1.rightLegPivot.rotation.x = -1.42;
  cabanaTerrace.group.add(cabanaGuest1.root);

  // Guest 2 lounging peacefully in Cabana 2 (local x = +1.25, z = -1.02)
  const cabanaGuest2 = buildSculptedResortPerson(registry, humanGeos, sharedHumanMats, {
    scale: 1.18,
    skinHex: '#f4cab0',
    hairHex: '#231915',
    topHex: '#f2b866', // Warm amber linen resort wear
    bottomHex: '#faf4e8',
    isDress: true,
    hasBun: true,
  });
  cabanaGuest2.root.position.set(1.25, -0.14, -1.16);
  cabanaGuest2.root.rotation.set(0, -0.18, 0);
  cabanaGuest2.torsoPivot.rotation.x = -0.52;
  cabanaGuest2.leftLegPivot.rotation.x = -1.46;
  cabanaGuest2.rightLegPivot.rotation.x = -1.36;
  cabanaTerrace.group.add(cabanaGuest2.root);

  // Guest 3 seated gracefully on infinity pool rim dipping feet into glowing turquoise water!
  const wadingGuest = buildSculptedResortPerson(registry, humanGeos, sharedHumanMats, {
    scale: 1.2,
    skinHex: '#f0c4a2',
    hairHex: '#3c281c',
    topHex: '#e06c53', // Coral resort swimwear top
    bottomHex: '#e06c53',
    hasSunHat: true,
    sunHatBandHex: '#14b8a6',
    isDress: true,
  });
  wadingGuest.root.position.set(0.25, -0.32, 0.32);
  wadingGuest.root.rotation.set(0, 0.08, 0);
  wadingGuest.leftLegPivot.rotation.x = -1.02;
  wadingGuest.rightLegPivot.rotation.x = -1.02;
  cabanaTerrace.group.add(wadingGuest.root);

  // Resort Butler beside the teak boardwalk carrying gleaming brass champagne tray
  const poolsideButler = buildSculptedResortPerson(registry, humanGeos, sharedHumanMats, {
    scale: 1.24,
    skinHex: '#ebc09a',
    hairHex: '#1c1714',
    topHex: '#fbf8f1',
    bottomHex: '#1f3042',
    isConcierge: true,
    hasTray: true,
  });
  poolsideButler.root.position.set(-2.05, 0.06, 0.12);
  poolsideButler.root.rotation.y = 1.22;
  cabanaTerrace.group.add(poolsideButler.root);

  // 4. 36 Floating Golden Sky & Water Lanterns
  const lanternGala = buildLanternGalaSystem(registry);
  rootGroup.add(lanternGala.group);

  // Pre-allocated scratch transforms (ZERO allocations inside per-frame update!)
  const scratchObj = new THREE.Object3D();
  let initialized = false;
  let curYachtX = 12.65;
  let curYachtY = 0.05;
  let curYachtZ = 22.95;
  let curYachtYaw = -Math.PI * 0.5 + 0.12;
  let curGangway = 0;

  let curMaleX = 12.2;
  let curMaleZ = 18.2;
  let curMaleYaw = Math.PI;
  let curFemaleX = 12.8;
  let curFemaleZ = 18.2;
  let curFemaleYaw = Math.PI;
  let curConciergeYaw = -0.72;

  const update: LivingResortActorsRig['update'] = (choreo, dt, blendSpeed = 5.2) => {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    const alpha = initialized ? 1 - Math.exp(-blendSpeed * safeDt) : 1.0;
    initialized = true;

    // 1. Luxury Superyacht smooth transform + gangway extension + animated wake ripples
    curYachtX += (choreo.yacht.x - curYachtX) * alpha;
    curYachtY += (choreo.yacht.y - curYachtY) * alpha;
    curYachtZ += (choreo.yacht.z - curYachtZ) * alpha;
    curYachtYaw = dampAngle(curYachtYaw, choreo.yacht.yawRad, alpha);
    curGangway += (choreo.yacht.gangwayExtension - curGangway) * alpha;

    superyacht.group.position.set(curYachtX, curYachtY, curYachtZ);
    superyacht.group.rotation.set(
      choreo.yacht.pitchRad,
      curYachtYaw,
      choreo.yacht.rollRad,
    );
    superyacht.cabinGlowMat.emissiveIntensity = choreo.yacht.cabinGlowIntensity;

    // Retractable boarding passarelle gangway slides & lowers cleanly onto pier edge
    const gScale = Math.max(0.001, curGangway);
    superyacht.gangwayPivot.visible = curGangway > 0.05;
    superyacht.gangwayPivot.scale.set(gScale, 1, 1);
    superyacht.gangwayPivot.rotation.z = (1 - curGangway) * 0.25;

    // Concentric wake ripples expanding smoothly behind & around yacht hull
    const wPhase = choreo.lanterns.driftPhaseSec;
    for (let i = 0; i < superyacht.wakeRings.length; i++) {
      const cycle = (wPhase * 0.58 + i / superyacht.wakeRings.length) % 1;
      const ring = superyacht.wakeRings[i];
      const mat = superyacht.wakeRingMats[i];
      const sx = 1.15 + cycle * 2.45;
      const sz = 2.6 + cycle * 4.4;
      ring.scale.set(sx, 1, sz);
      ring.position.z = 0.6 + cycle * 5.2;
      mat.opacity = Math.sin(cycle * Math.PI) * 0.44 * choreo.yacht.wakeIntensity;
    }

    superyacht.vWakeMat.opacity = 0.36 * choreo.yacht.wakeIntensity;
    superyacht.vWakeMesh.scale.set(
      0.85 + choreo.yacht.wakeIntensity * 0.35,
      1,
      0.65 + choreo.yacht.wakeIntensity * 0.65,
    );

    // 2. Coastal Amphibious Seaplane glide & spinning propeller
    seaplane.group.position.set(choreo.seaplane.x, choreo.seaplane.y, choreo.seaplane.z);
    seaplane.group.rotation.set(
      choreo.seaplane.pitchRad,
      choreo.seaplane.yawRad,
      choreo.seaplane.bankRad,
      'YXZ',
    );
    seaplane.propPivot.rotation.z = choreo.seaplane.propSpinRad;

    // 3. Uniformed Head Concierge on wooden T-head pier
    curConciergeYaw = dampAngle(curConciergeYaw, choreo.concierge.yawRad, alpha);
    headConcierge.root.position.set(
      choreo.concierge.x,
      choreo.concierge.y,
      choreo.concierge.z,
    );
    headConcierge.root.rotation.y = curConciergeYaw;
    headConcierge.torsoPivot.rotation.x = choreo.concierge.bowPitchRad;
    headConcierge.torsoPivot.scale.set(1, choreo.concierge.breatheScaleY, 1);
    headConcierge.headPivot.rotation.set(
      choreo.concierge.headNodRad,
      choreo.concierge.headTurnRad,
      0,
    );
    headConcierge.rightArmPivot.rotation.set(
      choreo.concierge.rightArmWaveRad,
      0,
      -0.44 + Math.sin(wPhase * 5.2) * 0.2,
    );
    headConcierge.leftArmPivot.rotation.set(
      choreo.concierge.leftArmGestureRad,
      0,
      0.22,
    );

    // 4. VIP Couple strolling smoothly along the timber pier
    curMaleX += (choreo.vipMale.x - curMaleX) * alpha;
    curMaleZ += (choreo.vipMale.z - curMaleZ) * alpha;
    curMaleYaw = dampAngle(curMaleYaw, choreo.vipMale.yawRad, alpha);
    vipMale.root.position.set(curMaleX, choreo.vipMale.y + choreo.vipMale.walkBobY, curMaleZ);
    vipMale.root.rotation.y = curMaleYaw;
    const mSwing = Math.sin(choreo.vipMale.stridePhaseRad) * choreo.vipMale.strideAmplitude;
    vipMale.leftLegPivot.rotation.x = mSwing;
    vipMale.rightLegPivot.rotation.x = -mSwing;
    vipMale.leftArmPivot.rotation.x = -mSwing * 0.65;
    vipMale.rightArmPivot.rotation.set(
      choreo.vipMale.waveArmRad !== 0 ? choreo.vipMale.waveArmRad : mSwing * 0.65,
      0,
      choreo.vipMale.waveArmRad !== 0 ? -0.38 + Math.sin(wPhase * 4.5) * 0.16 : -0.06,
    );
    vipMale.headPivot.rotation.set(
      choreo.phaseId === 'lantern-gala' ? -0.24 : 0.02,
      choreo.vipMale.headTurnRad,
      0,
    );

    curFemaleX += (choreo.vipFemale.x - curFemaleX) * alpha;
    curFemaleZ += (choreo.vipFemale.z - curFemaleZ) * alpha;
    curFemaleYaw = dampAngle(curFemaleYaw, choreo.vipFemale.yawRad, alpha);
    vipFemale.root.position.set(
      curFemaleX,
      choreo.vipFemale.y + choreo.vipFemale.walkBobY,
      curFemaleZ,
    );
    vipFemale.root.rotation.y = curFemaleYaw;
    const fSwing = Math.sin(choreo.vipFemale.stridePhaseRad) * choreo.vipFemale.strideAmplitude;
    vipFemale.leftLegPivot.rotation.x = fSwing;
    vipFemale.rightLegPivot.rotation.x = -fSwing;
    vipFemale.leftArmPivot.rotation.x = -fSwing * 0.6;
    vipFemale.rightArmPivot.rotation.set(
      choreo.vipFemale.waveArmRad !== 0 ? choreo.vipFemale.waveArmRad : fSwing * 0.6,
      0,
      choreo.vipFemale.waveArmRad !== 0 ? -0.4 + Math.sin(wPhase * 5.0) * 0.18 : -0.08,
    );
    vipFemale.headPivot.rotation.set(
      choreo.phaseId === 'lantern-gala' ? -0.28 : 0.02,
      choreo.vipFemale.headTurnRad,
      0,
    );

    // 5. Poolside Cabana Guests, Wading Guest, Butler & Infinity Pool Water Ripples
    cabanaGuest1.rightArmPivot.rotation.set(choreo.poolside.cabanaGuestDrinkLiftRad, 0, -0.18);
    cabanaGuest1.leftArmPivot.rotation.set(-0.35, 0, 0.22);
    cabanaGuest1.headPivot.rotation.set(0.18, choreo.poolside.cabanaGuestHeadTurnRad, 0);

    cabanaGuest2.headPivot.rotation.set(0.14 + choreo.poolside.cabanaGuest2ReadNodRad, -0.18, 0);
    cabanaGuest2.leftArmPivot.rotation.set(-0.55, 0, 0.15);
    cabanaGuest2.rightArmPivot.rotation.set(-0.55, 0, -0.15);

    wadingGuest.leftLegPivot.rotation.x = -0.96 + choreo.poolside.wadingGuestKickRad;
    wadingGuest.rightLegPivot.rotation.x = -0.96 - choreo.poolside.wadingGuestKickRad;
    wadingGuest.rightArmPivot.rotation.set(
      choreo.poolside.wadingGuestWaveRad,
      0,
      -0.25 + Math.sin(wPhase * 4.2) * 0.16,
    );
    wadingGuest.headPivot.rotation.set(-0.12, Math.sin(wPhase * 1.1) * 0.25, 0);

    poolsideButler.torsoPivot.rotation.x = choreo.poolside.butlerBowRad;
    poolsideButler.rightArmPivot.rotation.set(-1.18 + choreo.poolside.butlerTraySwayRad, 0, -0.14);
    poolsideButler.leftArmPivot.rotation.set(-0.22, 0, 0.18);
    poolsideButler.headPivot.rotation.set(0.06, Math.sin(wPhase * 0.9) * 0.15, 0);

    const rp1 = (choreo.poolside.poolRipplePhase * 0.55) % 1;
    const rp2 = (choreo.poolside.poolRipplePhase * 0.55 + 0.5) % 1;
    cabanaTerrace.poolRipple1.scale.setScalar(0.75 + rp1 * 2.2);
    cabanaTerrace.poolRipple2.scale.setScalar(0.75 + rp2 * 2.2);
    cabanaTerrace.poolWaterMat.emissiveIntensity =
      0.38 + choreo.lanterns.intensity01 * 0.55;

    // 6. 36 Floating Golden Sky & Water Lanterns (Single-Loop Zero-Allocation InstancedMesh Update!)
    lanternGala.bodyMat.emissiveIntensity = choreo.lanterns.emissiveIntensity;
    lanternGala.haloMat.opacity = choreo.lanterns.haloOpacity;

    const skyRise = choreo.lanterns.skyLanternRiseFactor;
    const galaScaleBoost = 0.72 + choreo.lanterns.intensity01 * 0.48;

    for (let i = 0; i < lanternGala.seeds.length; i++) {
      const s = lanternGala.seeds[i];
      if (s.kind === 'sky') {
        if (skyRise < 0.04) {
          scratchObj.position.set(s.baseX, -20, s.baseZ);
          scratchObj.scale.setScalar(0.0001);
          scratchObj.rotation.set(0, 0, 0);
          scratchObj.updateMatrix();
          lanternGala.bodyInst.setMatrixAt(i, scratchObj.matrix);
          lanternGala.rimInst.setMatrixAt(i, scratchObj.matrix);
          lanternGala.haloInst.setMatrixAt(i, scratchObj.matrix);
          continue;
        }
        const cycle = (wPhase * 0.075 * s.speed + s.phase / (Math.PI * 2)) % 1;
        const lx = s.baseX + Math.sin(wPhase * s.speed + s.phase) * s.radius;
        const lz = s.baseZ + Math.cos(wPhase * s.speed * 0.8 + s.phase) * s.radius;
        const ly = s.baseY + cycle * s.riseSpan * skyRise;
        const fadeEdge = Math.sin(cycle * Math.PI);
        const sc = s.scale * galaScaleBoost * (0.45 + 0.55 * fadeEdge) * skyRise;

        scratchObj.position.set(lx, ly, lz);
        scratchObj.rotation.set(
          Math.sin(wPhase * 1.1 + s.phase) * 0.06,
          wPhase * 0.35 + s.phase,
          Math.cos(wPhase * 0.9 + s.phase) * 0.06,
        );
        scratchObj.scale.setScalar(sc);
        scratchObj.updateMatrix();
        lanternGala.bodyInst.setMatrixAt(i, scratchObj.matrix);

        scratchObj.position.set(lx, ly - 0.24 * sc, lz);
        scratchObj.updateMatrix();
        lanternGala.rimInst.setMatrixAt(i, scratchObj.matrix);

        scratchObj.position.set(lx, ly, lz);
        scratchObj.scale.setScalar(sc * (0.95 + choreo.lanterns.intensity01 * 0.75));
        scratchObj.updateMatrix();
        lanternGala.haloInst.setMatrixAt(i, scratchObj.matrix);
      } else {
        // Floating water lotus lantern gently bobbing on lagoon surface
        const lx = s.baseX + Math.sin(wPhase * 0.45 + s.phase) * s.radius;
        const lz = s.baseZ + Math.cos(wPhase * 0.38 + s.phase) * s.radius;
        const ly = s.baseY + Math.sin(wPhase * 1.7 + s.phase) * 0.035;
        const sc = s.scale * (0.85 + choreo.lanterns.intensity01 * 0.35);

        scratchObj.position.set(lx, ly, lz);
        scratchObj.rotation.set(0, wPhase * 0.2 + s.phase, 0);
        scratchObj.scale.set(sc * 1.15, sc * 0.52, sc * 1.15);
        scratchObj.updateMatrix();
        lanternGala.bodyInst.setMatrixAt(i, scratchObj.matrix);

        scratchObj.position.set(lx, ly - 0.08 * sc, lz);
        scratchObj.scale.set(sc * 1.35, sc * 0.4, sc * 1.35);
        scratchObj.updateMatrix();
        lanternGala.rimInst.setMatrixAt(i, scratchObj.matrix);

        scratchObj.position.set(lx, ly + 0.08, lz);
        scratchObj.scale.setScalar(sc * (0.65 + choreo.lanterns.intensity01 * 0.65));
        scratchObj.updateMatrix();
        lanternGala.haloInst.setMatrixAt(i, scratchObj.matrix);
      }
    }
    lanternGala.bodyInst.instanceMatrix.needsUpdate = true;
    lanternGala.rimInst.instanceMatrix.needsUpdate = true;
    lanternGala.haloInst.instanceMatrix.needsUpdate = true;
  };

  return {
    rootGroup,
    superyachtGroup: superyacht.group,
    seaplaneGroup: seaplane.group,
    cabanaTerraceGroup: cabanaTerrace.group,
    update,
  };
}
