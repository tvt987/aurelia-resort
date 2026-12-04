import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { formatMoney } from '../engines/booking';
import type { Currency, Locale } from '../engines/catalog';
import {
  CATAMARAN_MOORING,
  COVE_LANTERN_TRIGGER_HOUR,
  COVE_MAX_HOUR,
  COVE_MIN_HOUR,
  COVE_TIME_PRESETS,
  PIER_ANCHOR,
  clampNumber,
  computeCameraPose,
  computeCatamaranKinematics,
  computeEstateYieldSummary,
  computePhuQuocAtmosphere,
  computeShorelineZ,
  computeTerrainHeight,
  dampCameraPose,
  type CoveCameraPose,
  type CoveCameraPreset,
  type PhuQuocAtmosphere,
  type PhuQuocVilla3DNode,
  type SeaBreezeMode,
} from '../engines/phuQuocCove3dEngine';
import {
  createFpsTelemetryMeter,
  getReducedMotionScale,
  shouldRunAnimationLoop,
  WAVE9_STAGE_CONTROL_EVENT,
  type Wave9StageControlDetail,
} from '../engines/wave9Studio';
import {
  ArrowRightIcon,
  CompassIcon,
  EyeHorizonIcon,
  LanternIcon,
  LockShieldIcon,
  MapPinIcon,
  OrbitIcon,
  StarlightIcon,
  SunIcon,
  SunsetIcon,
  WavesIcon,
} from './Icons';

export interface PhuQuocCove3DStageProps {
  locale: Locale;
  currency: Currency;
  villas: PhuQuocVilla3DNode[];
  selectedVillaId: string;
  hour: number;
  breeze: SeaBreezeMode;
  cameraPreset: CoveCameraPreset;
  onSelectVilla: (villaId: string) => void;
  onReserveVillaLock: (villaId: string) => void;
  onHourChange: (hour: number) => void;
  onBreezeChange: (breeze: SeaBreezeMode) => void;
  onCameraPresetChange: (preset: CoveCameraPreset) => void;
}

interface VillaRigRefs {
  villaId: string;
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  poolMat: THREE.MeshStandardMaterial;
  windowMat: THREE.MeshStandardMaterial;
  lanternMat: THREE.MeshStandardMaterial;
  statusDotMat: THREE.MeshStandardMaterial;
  lanternLight: THREE.PointLight;
  poolLight: THREE.PointLight;
  baseY: number;
}

interface PalmRig {
  group: THREE.Group;
  phase: number;
  baseRotX: number;
  baseRotZ: number;
}

const SKY_VERTEX_SHADER = `
  varying vec3 vWorldPosition;
  void main() {
    vec4 worldPosition = modelMatrix * vec4(position, 1.0);
    vWorldPosition = worldPosition.xyz;
    gl_Position = projectionMatrix * viewMatrix * worldPosition;
  }
`;

const SKY_FRAGMENT_SHADER = `
  uniform vec3 uZenithColor;
  uniform vec3 uMidColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunDirection;
  uniform vec3 uSunColor;
  uniform float uSunVisible;
  uniform float uTime;
  varying vec3 vWorldPosition;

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

  void main() {
    vec3 dir = normalize(vWorldPosition);
    float h = clamp(dir.y, 0.0, 1.0);

    vec3 col = mix(uHorizonColor, uMidColor, smoothstep(0.0, 0.24, h));
    col = mix(col, uZenithColor, smoothstep(0.18, 0.82, h));

    // Soft coastal high-altitude cloud wisps
    if (h > 0.04) {
      vec2 cloudUv = dir.xz / (h + 0.22) * 1.45 + vec2(uTime * 0.008, -uTime * 0.004);
      float c1 = noise(cloudUv * 2.1);
      float c2 = noise(cloudUv * 4.7 + 3.4);
      float cloud = smoothstep(0.56, 0.88, c1 * 0.65 + c2 * 0.35) * smoothstep(0.04, 0.22, h) * (1.0 - smoothstep(0.55, 0.95, h));
      vec3 cloudTint = mix(vec3(1.0, 0.98, 0.95), uHorizonColor * 1.18, 0.55);
      col = mix(col, cloudTint, cloud * 0.34);
    }

    // Solar disc + atmospheric golden/crimson Mie halo
    vec3 sunDir = normalize(uSunDirection);
    float sunDot = max(dot(dir, sunDir), 0.0);
    float halo = pow(sunDot, 10.0) * 0.42 + pow(sunDot, 72.0) * 0.55;
    float disc = smoothstep(0.9985, 0.99945, sunDot);
    col += uSunColor * halo * uSunVisible;
    col = mix(col, mix(uSunColor, vec3(1.0, 0.98, 0.92), 0.65), disc * uSunVisible);

    gl_FragColor = vec4(col, 1.0);
  }
`;

const OCEAN_VERTEX_SHADER = `
  uniform float uTime;
  uniform float uWaveAmp;
  uniform float uWaveFreq;
  uniform float uWaveSpeed;
  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vWaveHeight;

  void main() {
    vec4 worldPos = modelMatrix * vec4(position, 1.0);
    float x = worldPos.x;
    float z = worldPos.z;

    float k1 = uWaveFreq * 0.85;
    float k2 = uWaveFreq * 0.65;
    float p1 = x * k1 + z * k2 + uTime * uWaveSpeed;
    float p2 = x * (uWaveFreq * 0.45) - z * (uWaveFreq * 1.15) + uTime * uWaveSpeed * 1.25;
    float p3 = (x - z) * (uWaveFreq * 0.72) - uTime * uWaveSpeed * 0.85;

    float h = (sin(p1) * 0.50 + cos(p2) * 0.32 + sin(p3) * 0.18) * uWaveAmp;

    // Damp waves smoothly right near shallow shoreline for silky Bai Kem swash
    float shoreApprox = 3.15 + 0.025 * (x - 1.2) * (x - 1.2) + 1.15 * sin(x * 0.13);
    float offshoreFactor = smoothstep(-0.5, 4.5, z - shoreApprox);
    h *= (0.28 + 0.72 * offshoreFactor);

    worldPos.y += h;

    float dHdx = (cos(p1) * 0.50 * k1 - sin(p2) * 0.32 * (uWaveFreq * 0.45) + cos(p3) * 0.18 * (uWaveFreq * 0.72)) * uWaveAmp * (0.35 + 0.65 * offshoreFactor);
    float dHdz = (cos(p1) * 0.50 * k2 + sin(p2) * 0.32 * (uWaveFreq * 1.15) - cos(p3) * 0.18 * (uWaveFreq * 0.72)) * uWaveAmp * (0.35 + 0.65 * offshoreFactor);

    vNormal = normalize(vec3(-dHdx * 2.2, 1.0, -dHdz * 2.2));
    vWorldPos = worldPos.xyz;
    vWaveHeight = h;

    gl_Position = projectionMatrix * viewMatrix * worldPos;
  }
`;

const OCEAN_FRAGMENT_SHADER = `
  uniform float uTime;
  uniform vec3 uDeepColor;
  uniform vec3 uShallowColor;
  uniform vec3 uSpecularColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uSunDirection;
  uniform float uFresnelPower;
  uniform float uFoamIntensity;
  uniform float uLanternIntensity;
  uniform float uSunIntensity;
  varying vec3 vWorldPos;
  varying vec3 vNormal;
  varying float vWaveHeight;

  float shoreZAt(float x) {
    float crescent = 3.15 + 0.025 * (x - 1.2) * (x - 1.2);
    float curve = 1.15 * sin(x * 0.13);
    float westJut = 4.6 * exp(-pow((x + 15.5) / 5.4, 2.0));
    float eastArm = 2.8 * exp(-pow((x - 15.8) / 5.2, 2.0));
    return crescent + curve + westJut + eastArm;
  }

  void main() {
    vec3 V = normalize(cameraPosition - vWorldPos);
    // Add crisp micro-ripple perturbation so water glints like real tropical sea
    float rippleX = sin(vWorldPos.x * 2.4 + uTime * 1.8) * cos(vWorldPos.z * 2.9 - uTime * 1.3) * 0.045;
    float rippleZ = cos(vWorldPos.x * 3.1 - uTime * 1.5) * sin(vWorldPos.z * 2.1 + uTime * 1.9) * 0.045;
    vec3 N = normalize(vNormal + vec3(rippleX, 0.0, rippleZ));

    float shoreDist = vWorldPos.z - shoreZAt(vWorldPos.x);
    float depthBlend = smoothstep(0.2, 16.5, shoreDist);

    // Crystal shallow Bai Kem turquoise blending into deep Gulf sapphire
    vec3 baseWater = mix(uShallowColor, uDeepColor, depthBlend);

    // Subtle sunlit underwater caustic shimmer in shallow sandbar zone
    float caustic = sin(vWorldPos.x * 1.9 + uTime * 1.2) * sin(vWorldPos.z * 2.2 - uTime * 0.9);
    baseWater += uShallowColor * 0.12 * smoothstep(10.0, 0.0, shoreDist) * (0.5 + 0.5 * caustic) * clamp(uSunIntensity * 0.55, 0.12, 1.0);

    // Schlick Fresnel reflection of sky horizon
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), uFresnelPower);
    vec3 color = mix(baseWater, uHorizonColor * 0.95, clamp(fresnel * 0.72, 0.0, 0.78));

    // Crisp sun/moon specular glitter path across the cove
    vec3 L = normalize(uSunDirection);
    vec3 H = normalize(L + V);
    float ndh = max(dot(N, H), 0.0);
    float glitterSharp = pow(ndh, 190.0) * (1.25 + uSunIntensity * 0.4);
    float glitterBroad = pow(ndh, 24.0) * 0.36;
    color += uSpecularColor * (glitterSharp + glitterBroad);

    // Delicate lacy white shoreline surf foam along Bai Kem crescent
    float foamBand = smoothstep(2.4, 0.05, shoreDist) * smoothstep(-0.7, 0.18, shoreDist);
    float surfWave = 0.55 + 0.45 * sin(shoreDist * 4.2 - uTime * 2.1 + vWorldPos.x * 0.45);
    float crestFoam = smoothstep(0.11, 0.23, vWaveHeight) * 0.32;
    float foam = clamp(foamBand * surfWave * uFoamIntensity + crestFoam * uFoamIntensity, 0.0, 0.92);
    vec3 foamColor = mix(vec3(0.95, 0.97, 0.98), uHorizonColor * 1.15, 0.25);
    color = mix(color, foamColor, foam * 0.78);

    // Warm 2700K reflection shimmer around the over-water pier & shoreline villas after 18:15
    if (uLanternIntensity > 0.02 && shoreDist > 0.0) {
      float rippleNoise = 0.65 + 0.35 * sin(vWorldPos.x * 3.8 + uTime * 2.1) * cos(vWorldPos.z * 4.2 - uTime * 1.9);
      float pierDist = length(vWorldPos.xz - vec2(10.2, 13.8));
      float pierGlow = exp(-pierDist * pierDist * 0.032) * uLanternIntensity * rippleNoise;
      float walkDist = length(vWorldPos.xz - vec2(9.8, 9.5));
      float walkGlow = exp(-walkDist * walkDist * 0.055) * uLanternIntensity * rippleNoise;
      float villaGlow = exp(-length(vWorldPos.xz - vec2(-2.2, 5.2)) * 0.24) * uLanternIntensity * 0.38 * rippleNoise;
      color += vec3(1.0, 0.74, 0.38) * (pierGlow * 0.62 + walkGlow * 0.45 + villaGlow);
    }

    // Distance atmospheric horizon blend
    float camDist = length(vWorldPos.xz - cameraPosition.xz);
    float fogFactor = smoothstep(38.0, 128.0, camDist);
    color = mix(color, uHorizonColor, fogFactor * 0.88);

    gl_FragColor = vec4(color, 0.94);
  }
`;

function createTerrainMesh(): THREE.Mesh {
  const width = 82;
  const depth = 58;
  const segX = 120;
  const segZ = 88;
  const geo = new THREE.PlaneGeometry(width, depth, segX, segZ);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    // Offset Z slightly north so land covers -34..+24 cleanly
    const z = pos.getZ(i) - 5.0;
    pos.setZ(i, z);
    const y = computeTerrainHeight(x, z);
    pos.setY(i, y);
  }
  geo.computeVertexNormals();

  const norm = geo.attributes.normal;
  const colors = new Float32Array(pos.count * 3);
  const cSubmerged = new THREE.Color('#d2e4dc');
  const cWetSand = new THREE.Color('#e3d3b1');
  const cDrySand = new THREE.Color('#f5ebd2');
  const cBasalt = new THREE.Color('#7f7464');
  const cLimestone = new THREE.Color('#a49782');
  const cLushLight = new THREE.Color('#5a915d');
  const cLushDeep = new THREE.Color('#2d6043');
  const cTmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ny = norm.getY(i);
    const shoreZ = computeShorelineZ(x);
    const inland = shoreZ - z;

    if (y < -0.18) {
      cTmp.copy(cSubmerged);
    } else if (y < 0.25) {
      cTmp.copy(cSubmerged).lerp(cWetSand, clampNumber((y + 0.18) / 0.43, 0, 1));
    } else if (y < 1.22 && inland < 4.5 && x > -11.5) {
      cTmp.copy(cWetSand).lerp(cDrySand, clampNumber((y - 0.25) / 0.97, 0, 1));
    } else if (ny < 0.80 || (x < -9.5 && y > 0.3 && y < 4.4 && inland < 3.6)) {
      const rockMix = clampNumber((y - 0.8) / 5.5, 0, 1);
      cTmp.copy(cBasalt).lerp(cLimestone, rockMix);
    } else {
      const foliageWave = 0.5 + 0.5 * Math.sin(x * 0.37 + z * 0.29);
      cTmp.copy(cLushDeep).lerp(cLushLight, foliageWave * 0.72);
      if (y < 1.85 && inland < 6.0) {
        cTmp.lerp(cDrySand, clampNumber((1.85 - y) / 0.9, 0, 0.55));
      }
    }

    colors[i * 3] = cTmp.r;
    colors[i * 3 + 1] = cTmp.g;
    colors[i * 3 + 2] = cTmp.b;
  }

  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.88,
    metalness: 0.02,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  return mesh;
}

function createCoastalBoulders(): THREE.Group {
  const group = new THREE.Group();
  const boulderMat = new THREE.MeshStandardMaterial({
    color: '#7c7162',
    roughness: 0.94,
    metalness: 0.03,
    flatShading: true,
  });

  // Sculpted angular granite/basalt coastal outcrops along Phu Quoc headland & reef point
  const baseGeo = new THREE.IcosahedronGeometry(1, 1);
  const posAttr = baseGeo.attributes.position;
  for (let i = 0; i < posAttr.count; i++) {
    const vx = posAttr.getX(i);
    const vy = posAttr.getY(i);
    const vz = posAttr.getZ(i);
    const jag = 0.78 + 0.32 * Math.abs(Math.sin(vx * 3.7 + vy * 2.9 - vz * 4.1));
    posAttr.setXYZ(i, vx * jag, vy * (vy > 0 ? jag * 0.86 : jag * 0.65), vz * jag);
  }
  baseGeo.computeVertexNormals();

  const placements: Array<[number, number, number, number, number]> = [
    [-16.8, 7.8, 1.95, 1.05, 1.55],
    [-14.6, 8.9, 1.55, 0.82, 1.25],
    [-12.1, 6.4, 1.25, 0.68, 1.05],
    [-9.6, 4.9, 0.92, 0.48, 0.85],
    [-18.6, 3.6, 2.1, 1.25, 1.65],
    [13.8, 8.2, 1.45, 0.72, 1.15],
    [15.6, 6.8, 1.68, 0.88, 1.35],
    [12.4, 7.5, 0.95, 0.48, 0.82],
  ];

  placements.forEach(([x, z, sx, sy, sz], idx) => {
    const mesh = new THREE.Mesh(baseGeo, boulderMat);
    const groundY = computeTerrainHeight(x, z);
    mesh.position.set(x, Math.max(-0.25, groundY) + sy * 0.16, z);
    mesh.scale.set(sx, sy, sz);
    mesh.rotation.set(idx * 0.35, idx * 1.2, idx * 0.2);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
  });

  return group;
}

function createDistantArchipelagoIslets(): THREE.Group {
  const group = new THREE.Group();
  const islandSpecs = [
    { x: -38, z: 54, rx: 14, ry: 4.8, rz: 7.5, color: '#2b594b' },
    { x: -24, z: 62, rx: 7.5, ry: 2.6, rz: 4.5, color: '#336153' },
    { x: 35, z: 58, rx: 13.5, ry: 4.2, rz: 6.8, color: '#2f5d4e' },
  ];

  for (const spec of islandSpecs) {
    const geo = new THREE.ConeGeometry(1, 1, 9);
    const mat = new THREE.MeshStandardMaterial({
      color: spec.color,
      roughness: 0.95,
      metalness: 0.0,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(spec.x, spec.ry * 0.38 - 0.4, spec.z);
    mesh.scale.set(spec.rx, spec.ry, spec.rz);
    group.add(mesh);
  }

  return group;
}

function createSwayingPalms(): { group: THREE.Group; rigs: PalmRig[] } {
  const group = new THREE.Group();
  const rigs: PalmRig[] = [];

  const trunkMat = new THREE.MeshStandardMaterial({ color: '#83674b', roughness: 0.9 });
  const coconutMat = new THREE.MeshStandardMaterial({ color: '#5c4123', roughness: 0.82 });
  const frondMatA = new THREE.MeshStandardMaterial({
    color: '#2c6f3e',
    roughness: 0.68,
    side: THREE.DoubleSide,
  });
  const frondMatB = new THREE.MeshStandardMaterial({
    color: '#468f4f',
    roughness: 0.66,
    side: THREE.DoubleSide,
  });

  const trunkSegGeo = new THREE.CylinderGeometry(0.085, 0.14, 0.95, 6);
  const coconutGeo = new THREE.SphereGeometry(0.11, 7, 6);
  // Gracefully arched inner + drooping outer tropical coconut palm frond segments
  const frondBaseGeo = new THREE.ConeGeometry(0.38, 1.35, 4);
  frondBaseGeo.scale(1.0, 1.0, 0.14);
  frondBaseGeo.translate(0, 0.66, 0);

  const frondTipGeo = new THREE.ConeGeometry(0.30, 1.25, 4);
  frondTipGeo.scale(1.0, 1.0, 0.12);
  frondTipGeo.translate(0, 0.62, 0);

  const coords: Array<[number, number, number]> = [
    [-7.6, 2.5, 1.05],
    [-2.0, 2.2, 1.12],
    [-0.4, 1.9, 0.96],
    [6.1, 2.3, 1.1],
    [7.4, 3.1, 0.98],
    [13.4, 3.8, 1.08],
    [14.2, 0.5, 1.15],
    [8.2, -1.8, 1.02],
    [5.4, -4.4, 1.18],
    [0.6, -4.8, 1.14],
    [-3.2, -4.2, 1.06],
    [-11.8, -1.6, 1.0],
    [-13.8, 4.6, 0.92],
    [-10.2, -9.2, 1.15],
    [-4.6, -9.4, 1.18],
    [-17.8, -1.2, 1.04],
    [-18.2, -7.8, 1.12],
    [1.8, -8.5, 1.1],
    [9.4, -6.5, 1.08],
    [12.2, -3.4, 1.04],
    [16.2, 4.2, 0.96],
    [-8.8, 3.6, 0.94],
  ];

  coords.forEach(([x, z, scale], idx) => {
    const y = computeTerrainHeight(x, z);
    if (y < 0.35) return;

    const palmGroup = new THREE.Group();
    palmGroup.position.set(x, y - 0.12, z);
    palmGroup.scale.setScalar(scale);

    const leanAngle = ((idx % 5) - 2) * 0.068;
    const leanDir = (idx * 1.73) % (Math.PI * 2);

    // 4-segment gracefully curved coconut trunk
    let curY = 0;
    let curX = 0;
    let curZ = 0;
    for (let s = 0; s < 4; s++) {
      const seg = new THREE.Mesh(trunkSegGeo, trunkMat);
      const t = s / 3;
      const segScale = 1 - t * 0.26;
      seg.scale.set(segScale, 1, segScale);
      seg.position.set(curX, curY + 0.45, curZ);
      seg.rotation.z = Math.cos(leanDir) * leanAngle * (s + 1);
      seg.rotation.x = Math.sin(leanDir) * leanAngle * (s + 1);
      seg.castShadow = true;
      palmGroup.add(seg);

      curY += 0.85;
      curX += Math.sin(seg.rotation.z) * -0.4;
      curZ += Math.sin(seg.rotation.x) * 0.4;
    }

    // Lush 360-degree arched coconut crown using proper YXZ rotation order!
    const crown = new THREE.Group();
    crown.position.set(curX, curY + 0.05, curZ);

    // Cluster of 3 coconuts tucked under the canopy
    for (let c = 0; c < 3; c++) {
      const ca = (c / 3) * Math.PI * 2;
      const coco = new THREE.Mesh(coconutGeo, coconutMat);
      coco.position.set(Math.cos(ca) * 0.16, -0.1, Math.sin(ca) * 0.16);
      crown.add(coco);
    }

    const frondCount = 9;
    for (let f = 0; f < frondCount; f++) {
      const angle = (f / frondCount) * Math.PI * 2 + idx * 0.35;
      const mat = f % 2 === 0 ? frondMatA : frondMatB;

      // Radial arm rotated around Y FIRST, then arched gracefully outward around X
      const frondArm = new THREE.Group();
      frondArm.rotation.order = 'YXZ';
      frondArm.rotation.y = angle;

      const baseLeaf = new THREE.Mesh(frondBaseGeo, mat);
      baseLeaf.rotation.x = 0.86 + (f % 3) * 0.14;
      baseLeaf.castShadow = true;
      frondArm.add(baseLeaf);

      const tipLeaf = new THREE.Mesh(frondTipGeo, mat);
      tipLeaf.position.set(0, 1.24, 0);
      tipLeaf.rotation.x = 0.58; // Natural tropical outward droop!
      baseLeaf.add(tipLeaf);

      crown.add(frondArm);
    }
    palmGroup.add(crown);

    const baseRotX = Math.sin(leanDir) * 0.04;
    const baseRotZ = Math.cos(leanDir) * 0.04;
    palmGroup.rotation.set(baseRotX, idx * 0.9, baseRotZ);

    group.add(palmGroup);
    rigs.push({
      group: palmGroup,
      phase: idx * 0.77,
      baseRotX,
      baseRotZ,
    });
  });

  return { group, rigs };
}

function createOverWaterPier(): {
  group: THREE.Group;
  lanternMat: THREE.MeshStandardMaterial;
  pierLight: THREE.PointLight;
} {
  const group = new THREE.Group();
  const teakMat = new THREE.MeshStandardMaterial({ color: '#8a5d3b', roughness: 0.78 });
  const pilingMat = new THREE.MeshStandardMaterial({ color: '#5c3f28', roughness: 0.9 });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#b58d52', roughness: 0.35, metalness: 0.7 });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: '#ffe3b3',
    emissive: new THREE.Color('#ffb85c'),
    emissiveIntensity: 0,
    roughness: 0.25,
  });

  const dx = PIER_ANCHOR.endX - PIER_ANCHOR.startX;
  const dz = PIER_ANCHOR.endZ - PIER_ANCHOR.startZ;
  const length = Math.hypot(dx, dz);
  const angleY = Math.atan2(dx, dz);

  const walkwayGroup = new THREE.Group();
  walkwayGroup.position.set(PIER_ANCHOR.startX, PIER_ANCHOR.deckY, PIER_ANCHOR.startZ);
  walkwayGroup.rotation.y = angleY;

  // Main wooden teak deck walkway
  const deckGeo = new THREE.BoxGeometry(PIER_ANCHOR.width, 0.14, length);
  const deck = new THREE.Mesh(deckGeo, teakMat);
  deck.position.set(0, 0, length * 0.5);
  deck.castShadow = true;
  deck.receiveShadow = true;
  walkwayGroup.add(deck);

  // End sunset gazebo platform (hexagonal reef jetty)
  const endDeckGeo = new THREE.CylinderGeometry(2.15, 2.25, 0.18, 6);
  const endDeck = new THREE.Mesh(endDeckGeo, teakMat);
  endDeck.position.set(0, 0.02, length + 1.2);
  endDeck.castShadow = true;
  endDeck.receiveShadow = true;
  walkwayGroup.add(endDeck);

  // Subtle open pergola beams over sunset jetty
  const pillarGeo = new THREE.CylinderGeometry(0.06, 0.07, 1.85, 6);
  const roofRingGeo = new THREE.CylinderGeometry(2.05, 2.2, 0.12, 6);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const p = new THREE.Mesh(pillarGeo, pilingMat);
    p.position.set(Math.cos(a) * 1.72, 0.96, length + 1.2 + Math.sin(a) * 1.72);
    p.castShadow = true;
    walkwayGroup.add(p);
  }
  const gazeboRoof = new THREE.Mesh(roofRingGeo, teakMat);
  gazeboRoof.position.set(0, 1.9, length + 1.2);
  gazeboRoof.castShadow = true;
  walkwayGroup.add(gazeboRoof);

  // Pilings & warm 2700K brass bollard lanterns along both edges of pier
  const pilingGeo = new THREE.CylinderGeometry(0.09, 0.11, 2.4, 7);
  const bollardGeo = new THREE.CylinderGeometry(0.055, 0.065, 0.42, 6);
  const globeGeo = new THREE.SphereGeometry(0.095, 10, 8);

  const pairs = 5;
  for (let i = 1; i <= pairs; i++) {
    const zPos = (i / pairs) * length;
    for (const side of [-1, 1]) {
      const piling = new THREE.Mesh(pilingGeo, pilingMat);
      piling.position.set(side * (PIER_ANCHOR.width * 0.42), -1.1, zPos);
      walkwayGroup.add(piling);

      const post = new THREE.Mesh(bollardGeo, brassMat);
      post.position.set(side * (PIER_ANCHOR.width * 0.44), 0.25, zPos);
      walkwayGroup.add(post);

      const globe = new THREE.Mesh(globeGeo, lanternMat);
      globe.position.set(side * (PIER_ANCHOR.width * 0.44), 0.5, zPos);
      walkwayGroup.add(globe);
    }
  }

  // Hanging central lantern under the sunset jetty gazebo
  const centerGlobe = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), lanternMat);
  centerGlobe.position.set(0, 1.62, length + 1.2);
  walkwayGroup.add(centerGlobe);

  const pierLight = new THREE.PointLight('#ffba66', 0, 18, 1.6);
  pierLight.position.set(0, 1.7, length + 0.8);
  walkwayGroup.add(pierLight);

  group.add(walkwayGroup);
  return { group, lanternMat, pierLight };
}

function createWhiteCatamaran(): {
  group: THREE.Group;
  cabinGlowMat: THREE.MeshStandardMaterial;
} {
  const group = new THREE.Group();
  const hullWhite = new THREE.MeshStandardMaterial({ color: '#fbf9f5', roughness: 0.28, metalness: 0.08 });
  const trimNavy = new THREE.MeshStandardMaterial({ color: '#1b3d52', roughness: 0.35, metalness: 0.15 });
  const deckTeak = new THREE.MeshStandardMaterial({ color: '#a8764b', roughness: 0.72 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#1d3642', roughness: 0.12, metalness: 0.65 });
  const sailCream = new THREE.MeshStandardMaterial({
    color: '#fdf9f0',
    roughness: 0.68,
    side: THREE.DoubleSide,
  });
  const cabinGlowMat = new THREE.MeshStandardMaterial({
    color: '#ffe5b8',
    emissive: new THREE.Color('#ffbd68'),
    emissiveIntensity: 0,
    roughness: 0.2,
  });

  // Twin slender pontoon hulls
  const hullGeo = new THREE.BoxGeometry(0.46, 0.44, 3.9);
  const bowGeo = new THREE.ConeGeometry(0.26, 0.85, 4);
  bowGeo.rotateX(Math.PI / 2);

  for (const side of [-0.78, 0.78]) {
    const hull = new THREE.Mesh(hullGeo, hullWhite);
    hull.position.set(side, 0.16, 0);
    hull.castShadow = true;
    group.add(hull);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.08, 3.8), trimNavy);
    stripe.position.set(side, 0.04, 0);
    group.add(stripe);

    const bow = new THREE.Mesh(bowGeo, hullWhite);
    bow.position.set(side, 0.16, 2.32);
    bow.rotation.y = Math.PI / 4;
    group.add(bow);
  }

  // Bridging teak deck & forward trampoline net
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(1.88, 0.14, 2.9), deckTeak);
  bridge.position.set(0, 0.42, -0.2);
  bridge.castShadow = true;
  group.add(bridge);

  // Sleek panoramic salon cabin
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.56, 1.85), hullWhite);
  cabin.position.set(0, 0.74, -0.35);
  cabin.castShadow = true;
  group.add(cabin);

  const cabinWindow = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.24, 1.55), glassMat);
  cabinWindow.position.set(0, 0.78, -0.26);
  group.add(cabinWindow);

  // Warm stern cabin lantern
  const sternLamp = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), cabinGlowMat);
  sternLamp.position.set(0, 0.92, -1.35);
  group.add(sternLamp);

  // Aluminum mast & elegant sculpted mainsail
  const mast = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.05, 4.5, 8),
    new THREE.MeshStandardMaterial({ color: '#d8dde0', metalness: 0.75, roughness: 0.25 })
  );
  mast.position.set(0, 2.75, 0.35);
  mast.castShadow = true;
  group.add(mast);

  const boom = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.03, 2.05, 6),
    new THREE.MeshStandardMaterial({ color: '#d8dde0', metalness: 0.75, roughness: 0.25 })
  );
  boom.rotation.x = Math.PI / 2;
  boom.position.set(0, 1.38, -0.65);
  group.add(boom);

  // Triangular sculpted mainsail catching sunset light
  const sailShape = new THREE.Shape();
  sailShape.moveTo(0, 0);
  sailShape.lineTo(1.85, 0.12);
  sailShape.quadraticCurveTo(0.95, 1.95, 0.05, 3.55);
  sailShape.closePath();
  const sailGeo = new THREE.ShapeGeometry(sailShape);
  sailGeo.rotateY(Math.PI / 2);
  const sail = new THREE.Mesh(sailGeo, sailCream);
  sail.position.set(0.03, 1.42, 0.32);
  sail.castShadow = true;
  group.add(sail);

  group.position.set(CATAMARAN_MOORING.baseX, 0.18, CATAMARAN_MOORING.baseZ);
  group.rotation.y = CATAMARAN_MOORING.baseYawRad;

  return { group, cabinGlowMat };
}

function createArchitecturalVillaRig(node: PhuQuocVilla3DNode): VillaRigRefs {
  const group = new THREE.Group();
  group.position.set(node.position.x, node.position.y, node.position.z);
  group.rotation.y = node.yawRad;

  const { width, depth, height, wings } = node.pavilionScale;
  const travertineMat = new THREE.MeshStandardMaterial({ color: '#f5efe3', roughness: 0.76, metalness: 0.02 });
  const limestoneDeckMat = new THREE.MeshStandardMaterial({ color: '#ebe2d0', roughness: 0.82 });
  const plinthMat = new THREE.MeshStandardMaterial({ color: '#9c8f7b', roughness: 0.9 });
  const teakMat = new THREE.MeshStandardMaterial({ color: '#784c2e', roughness: 0.68 });
  const bronzeMat = new THREE.MeshStandardMaterial({ color: '#383028', roughness: 0.42, metalness: 0.55 });
  const linenMat = new THREE.MeshStandardMaterial({ color: '#faf6ee', roughness: 0.85 });

  const windowMat = new THREE.MeshStandardMaterial({
    color: '#253b45',
    emissive: new THREE.Color('#ffbe6b'),
    emissiveIntensity: 0.04,
    roughness: 0.14,
    metalness: 0.45,
  });

  const poolMat = new THREE.MeshStandardMaterial({
    color: '#1ee0e8',
    emissive: new THREE.Color('#19d8e6'),
    emissiveIntensity: 0.32,
    roughness: 0.12,
    metalness: 0.15,
  });

  const lanternMat = new THREE.MeshStandardMaterial({
    color: '#ffe5b8',
    emissive: new THREE.Color('#ffbd62'),
    emissiveIntensity: 0.08,
    roughness: 0.22,
  });

  const statusColor =
    node.occupancyStatus === 'Available'
      ? '#2ec48c'
      : node.occupancyStatus === 'Locked 409'
        ? '#d96338'
        : '#d5ae72';
  const statusDotMat = new THREE.MeshStandardMaterial({
    color: statusColor,
    emissive: new THREE.Color(statusColor),
    emissiveIntensity: 0.55,
    roughness: 0.25,
  });

  // Grounded deep basalt stone foundation plinth + cantilevered cliffside columns so zero edges ever float
  const deckWidth = width + 0.95;
  const deckDepth = depth + 2.35;
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(deckWidth * 0.94, 5.8, deckDepth * 0.92), plinthMat);
  plinth.position.set(0, -3.0, 0.48);
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  // Architectural limestone corner piers accentuating cantilevered terrace engineering
  const cornerPierGeo = new THREE.BoxGeometry(0.42, 4.6, 0.42);
  for (const sx of [-1, 1]) {
    const pierCol = new THREE.Mesh(cornerPierGeo, travertineMat);
    pierCol.position.set(sx * (deckWidth * 0.44), -2.4, deckDepth * 0.44 + 0.42);
    pierCol.castShadow = true;
    group.add(pierCol);
  }

  // Sunlit limestone terrace slab
  const terrace = new THREE.Mesh(new THREE.BoxGeometry(deckWidth, 0.22, deckDepth), limestoneDeckMat);
  terrace.position.set(0, 0, 0.62);
  terrace.castShadow = true;
  terrace.receiveShadow = true;
  group.add(terrace);

  // Glowing cyan infinity pool inset along front ocean-facing rim (+Z)
  const poolW = Math.min(deckWidth - 0.55, Math.max(2.3, (node.poolLengthM / 14) * 3.15));
  const poolD = Math.max(1.15, (node.poolWidthM / 4.5) * 1.32);
  const poolRim = new THREE.Mesh(new THREE.BoxGeometry(poolW + 0.24, 0.24, poolD + 0.22), travertineMat);
  poolRim.position.set(0, 0.06, deckDepth * 0.5 - poolD * 0.5 + 0.42);
  poolRim.castShadow = true;
  group.add(poolRim);

  const poolWater = new THREE.Mesh(new THREE.BoxGeometry(poolW, 0.27, poolD), poolMat);
  poolWater.position.set(0, 0.08, deckDepth * 0.5 - poolD * 0.5 + 0.44);
  group.add(poolWater);

  // Infinity waterfall glass edge glinting toward sea
  const infinityEdge = new THREE.Mesh(
    new THREE.BoxGeometry(poolW, 0.34, 0.06),
    new THREE.MeshStandardMaterial({
      color: '#4decf2',
      emissive: new THREE.Color('#20d6e0'),
      emissiveIntensity: 0.25,
      roughness: 0.08,
      transparent: true,
      opacity: 0.85,
    })
  );
  infinityEdge.position.set(0, -0.02, deckDepth * 0.5 + 0.44);
  group.add(infinityEdge);

  // Architectural white-stone & teak pavilions scaled by bedroom count
  const addPavilion = (px: number, pz: number, pw: number, pd: number, ph: number) => {
    const body = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, pd), travertineMat);
    body.position.set(px, ph * 0.5 + 0.1, pz);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // Panoramic bronze-framed ocean-facing glass facade
    const glass = new THREE.Mesh(new THREE.BoxGeometry(pw * 0.82, ph * 0.72, 0.08), windowMat);
    glass.position.set(px, ph * 0.48 + 0.1, pz + pd * 0.5 + 0.01);
    group.add(glass);

    // Vertical bronze mullion dividers
    for (const mOffset of [-0.26, 0.26]) {
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.05, ph * 0.74, 0.1), bronzeMat);
      mullion.position.set(px + pw * mOffset, ph * 0.48 + 0.1, pz + pd * 0.5 + 0.02);
      group.add(mullion);
    }

    // Overhanging Indochine teak slab roof + pitched tropical crown
    const eave = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.65, 0.14, pd + 0.65), teakMat);
    eave.position.set(px, ph + 0.16, pz);
    eave.castShadow = true;
    group.add(eave);

    const roofCrown = new THREE.Mesh(
      new THREE.ConeGeometry(Math.max(pw, pd) * 0.68, ph * 0.42, 4),
      teakMat
    );
    roofCrown.rotation.y = Math.PI / 4;
    roofCrown.scale.set(pw / Math.max(pw, pd), 1, pd / Math.max(pw, pd));
    roofCrown.position.set(px, ph + 0.22 + ph * 0.21, pz);
    roofCrown.castShadow = true;
    group.add(roofCrown);
  };

  if (wings === 1) {
    addPavilion(0, -0.68, width * 0.88, depth * 0.74, height);
  } else if (wings === 2) {
    // Dual master pavilions framing central deck
    addPavilion(-width * 0.26, -0.62, width * 0.42, depth * 0.72, height);
    addPavilion(width * 0.26, -0.62, width * 0.42, depth * 0.72, height);
    // Open teak connecting pergola
    const pergola = new THREE.Mesh(new THREE.BoxGeometry(width * 0.26, 0.1, depth * 0.52), teakMat);
    pergola.position.set(0, height * 0.86, -0.58);
    pergola.castShadow = true;
    group.add(pergola);
  } else {
    // Grand 3-pavilion peninsula / imperial crown compound
    addPavilion(0, -0.95, width * 0.46, depth * 0.68, height * 1.08);
    addPavilion(-width * 0.34, -0.45, width * 0.28, depth * 0.62, height * 0.88);
    addPavilion(width * 0.34, -0.45, width * 0.28, depth * 0.62, height * 0.88);
  }

  // Sun loungers & cream resort parasol beside infinity pool
  for (const side of [-1, 1]) {
    const lounger = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.14, 0.92), linenMat);
    lounger.position.set(side * (poolW * 0.32), 0.16, 0.32);
    group.add(lounger);
  }
  const parasolPole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.05, 6), teakMat);
  parasolPole.position.set(deckWidth * 0.37, 0.62, 0.45);
  group.add(parasolPole);
  const parasolTop = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.24, 8), linenMat);
  parasolTop.position.set(deckWidth * 0.37, 1.15, 0.45);
  parasolTop.castShadow = true;
  group.add(parasolTop);

  // Pair of warm 2700K architectural terrace lanterns
  const lanternGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.24, 8);
  for (const side of [-1, 1]) {
    const lantern = new THREE.Mesh(lanternGeo, lanternMat);
    lantern.position.set(side * (deckWidth * 0.44), 0.34, deckDepth * 0.42);
    group.add(lantern);
  }

  // Subtle architectural status beacon gem atop roofline edge
  const statusOrb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), statusDotMat);
  statusOrb.position.set(0, height + 1.15, -0.45);
  group.add(statusOrb);

  // Real warm 2700K point light & cyan underwater pool light (active after 18:15!)
  const lanternLight = new THREE.PointLight('#ffbb66', 0, 14, 1.6);
  lanternLight.position.set(0, height * 0.72, 0.35);
  group.add(lanternLight);

  const poolLight = new THREE.PointLight('#2aeef7', 0, 10, 1.7);
  poolLight.position.set(0, 0.45, deckDepth * 0.5 - poolD * 0.35 + 0.4);
  group.add(poolLight);

  // Generous invisible raycast hit volume so clicking any villa feels effortless
  const hitMesh = new THREE.Mesh(
    new THREE.BoxGeometry(deckWidth + 1.2, height + 2.4, deckDepth + 1.2),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  hitMesh.position.set(0, height * 0.45, 0.4);
  hitMesh.userData = { villaId: node.villaId };
  group.add(hitMesh);

  return {
    villaId: node.villaId,
    group,
    hitMesh,
    poolMat,
    windowMat,
    lanternMat,
    statusDotMat,
    lanternLight,
    poolLight,
    baseY: node.position.y,
  };
}

function createSelectionBeacon(): THREE.Group {
  const group = new THREE.Group();
  const goldOuter = new THREE.Mesh(
    new THREE.TorusGeometry(3.25, 0.065, 10, 48),
    new THREE.MeshStandardMaterial({
      color: '#e5be75',
      emissive: new THREE.Color('#d5ae72'),
      emissiveIntensity: 0.78,
      roughness: 0.25,
      metalness: 0.85,
    })
  );
  goldOuter.rotation.x = Math.PI / 2;
  group.add(goldOuter);

  const goldInner = new THREE.Mesh(
    new THREE.TorusGeometry(2.72, 0.032, 8, 42),
    new THREE.MeshStandardMaterial({
      color: '#f8e2b0',
      emissive: new THREE.Color('#f0c97e'),
      emissiveIntensity: 0.6,
      roughness: 0.2,
      metalness: 0.8,
      transparent: true,
      opacity: 0.75,
    })
  );
  goldInner.rotation.x = Math.PI / 2;
  goldInner.position.y = 0.08;
  group.add(goldInner);

  return group;
}

function createStarfield(): THREE.Points {
  const count = 420;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    // Deterministic golden-angle hemisphere distribution
    const u = ((i * 0.6180339887) % 1);
    const theta = u * Math.PI * 2;
    const phi = Math.acos(0.14 + (((i * 0.381966011) % 1) * 0.85));
    const r = 138;
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.cos(phi);
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: '#fffdf5',
    size: 2.35,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    sizeAttenuation: true,
  });
  return new THREE.Points(geo, mat);
}

export default function PhuQuocCove3DStage({
  locale,
  currency,
  villas,
  selectedVillaId,
  hour,
  breeze,
  cameraPreset,
  onSelectVilla,
  onReserveVillaLock,
  onHourChange,
  onBreezeChange,
  onCameraPresetChange,
}: PhuQuocCove3DStageProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState<boolean>(false);
  const [hoveredVillaId, setHoveredVillaId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [focusSelectedInOrbit, setFocusSelectedInOrbit] = useState<boolean>(false);
  const [justLockedCode, setJustLockedCode] = useState<string | null>(null);
  const [isSimPaused, setIsSimPaused] = useState<boolean>(false);

  const atmosphere = useMemo(() => computePhuQuocAtmosphere(hour, breeze), [hour, breeze]);
  const selectedVilla = useMemo(
    () => villas.find((v) => v.villaId === selectedVillaId) ?? villas[0],
    [villas, selectedVillaId]
  );
  const yieldSummary = useMemo(() => computeEstateYieldSummary(villas), [villas]);

  // Mutable refs for 60fps loop without recreating WebGL context
  const atmosphereRef = useRef<PhuQuocAtmosphere>(atmosphere);
  const villasRef = useRef<PhuQuocVilla3DNode[]>(villas);
  const selectedVillaRef = useRef<PhuQuocVilla3DNode>(selectedVilla);
  const cameraPresetRef = useRef<CoveCameraPreset>(cameraPreset);
  const focusSelectedRef = useRef<boolean>(focusSelectedInOrbit);
  const onSelectVillaRef = useRef(onSelectVilla);
  const localeRef = useRef<Locale>(locale);
  const isSimPausedRef = useRef<boolean>(false);
  const reducedMotionRef = useRef<boolean>(false);
  const fpsTextRef = useRef<HTMLSpanElement | null>(null);
  const fpsDotRef = useRef<HTMLSpanElement | null>(null);
  const syncLoopStateRef = useRef<(() => void) | null>(null);

  const orbitOffsetRef = useRef({ azimuth: 0, pitch: 0, zoom: 1 });
  const dragStateRef = useRef({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
  });

  useEffect(() => {
    atmosphereRef.current = atmosphere;
  }, [atmosphere]);

  useEffect(() => {
    villasRef.current = villas;
  }, [villas]);

  useEffect(() => {
    selectedVillaRef.current = selectedVilla;
  }, [selectedVilla]);

  useEffect(() => {
    cameraPresetRef.current = cameraPreset;
    // Reset orbit offsets gently when switching camera presets for dramatic clean framing
    orbitOffsetRef.current = { azimuth: 0, pitch: 0, zoom: 1 };
    if (cameraPreset !== 'cove_orbit') {
      setFocusSelectedInOrbit(false);
    }
  }, [cameraPreset]);

  useEffect(() => {
    focusSelectedRef.current = focusSelectedInOrbit;
  }, [focusSelectedInOrbit]);

  useEffect(() => {
    onSelectVillaRef.current = onSelectVilla;
  }, [onSelectVilla]);

  useEffect(() => {
    localeRef.current = locale;
  }, [locale]);

  useEffect(() => {
    isSimPausedRef.current = isSimPaused;
    syncLoopStateRef.current?.();
  }, [isSimPaused]);

  useEffect(() => {
    const onStudioControl = (event: Event) => {
      const detail = (event as CustomEvent<Wave9StageControlDetail>).detail;
      if (!detail) return;
      if (detail.action === 'toggle-pause') {
        const next = !isSimPausedRef.current;
        isSimPausedRef.current = next;
        syncLoopStateRef.current?.();
        setIsSimPaused(next);
      } else if (detail.action === 'reset-camera') {
        orbitOffsetRef.current = { azimuth: 0, pitch: 0, zoom: 1 };
        setFocusSelectedInOrbit(false);
        onCameraPresetChange('cove_orbit');
      }
    };
    window.addEventListener(WAVE9_STAGE_CONTROL_EVENT, onStudioControl);
    return () => window.removeEventListener(WAVE9_STAGE_CONTROL_EVENT, onStudioControl);
  }, [onCameraPresetChange]);

  const handleSelectVillaDirect = useCallback(
    (villaId: string, zoomInOrbit: boolean) => {
      onSelectVilla(villaId);
      setFocusSelectedInOrbit(zoomInOrbit);
      orbitOffsetRef.current = { azimuth: 0, pitch: 0, zoom: 1 };
    },
    [onSelectVilla]
  );

  const handleReserveClick = useCallback(() => {
    setJustLockedCode(selectedVilla.code);
    onReserveVillaLock(selectedVilla.villaId);
    window.setTimeout(() => setJustLockedCode(null), 3200);
  }, [onReserveVillaLock, selectedVilla.code, selectedVilla.villaId]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    const initWidth = Math.max(300, container.clientWidth);
    const initHeight = Math.max(260, container.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(initWidth, initHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'pan-y';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const fog = new THREE.FogExp2(atmosphereRef.current.fogHex, atmosphereRef.current.fogDensity);
    scene.fog = fog;

    const initialPose = computeCameraPose({
      preset: cameraPresetRef.current,
      selectedVilla: selectedVillaRef.current,
      focusSelectedInOrbit: focusSelectedRef.current,
    });
    const camera = new THREE.PerspectiveCamera(initialPose.fov, initWidth / initHeight, 0.25, 280);
    camera.position.set(initialPose.position.x, initialPose.position.y, initialPose.position.z);
    camera.lookAt(initialPose.target.x, initialPose.target.y, initialPose.target.z);

    let currentPose: CoveCameraPose = {
      position: { ...initialPose.position },
      target: { ...initialPose.target },
      fov: initialPose.fov,
    };

    // Atmospheric Sky Dome
    const skyUniforms = {
      uZenithColor: { value: new THREE.Color(atmosphereRef.current.skyZenithHex) },
      uMidColor: { value: new THREE.Color(atmosphereRef.current.skyMidHex) },
      uHorizonColor: { value: new THREE.Color(atmosphereRef.current.skyHorizonHex) },
      uSunDirection: {
        value: new THREE.Vector3(
          atmosphereRef.current.sunPosition.x,
          atmosphereRef.current.sunPosition.y,
          atmosphereRef.current.sunPosition.z
        ).normalize(),
      },
      uSunColor: { value: new THREE.Color(atmosphereRef.current.sunColorHex) },
      uSunVisible: { value: 1.0 },
      uTime: { value: 0 },
    };
    const skyMesh = new THREE.Mesh(
      new THREE.SphereGeometry(165, 32, 24),
      new THREE.ShaderMaterial({
        vertexShader: SKY_VERTEX_SHADER,
        fragmentShader: SKY_FRAGMENT_SHADER,
        uniforms: skyUniforms,
        side: THREE.BackSide,
        depthWrite: false,
      })
    );
    scene.add(skyMesh);

    const stars = createStarfield();
    scene.add(stars);

    // Sun Directional Light + Sea Bounce Fill + Hemisphere Ambient
    const sunLight = new THREE.DirectionalLight('#fff6e5', atmosphereRef.current.sunIntensity);
    sunLight.position.set(
      atmosphereRef.current.sunPosition.x,
      atmosphereRef.current.sunPosition.y,
      atmosphereRef.current.sunPosition.z
    );
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 155;
    sunLight.shadow.camera.left = -28;
    sunLight.shadow.camera.right = 28;
    sunLight.shadow.camera.top = 24;
    sunLight.shadow.camera.bottom = -24;
    sunLight.shadow.bias = -0.0005;
    scene.add(sunLight);

    const seaFillLight = new THREE.DirectionalLight('#7fd8e0', 0.45);
    seaFillLight.position.set(16, 12, 34);
    scene.add(seaFillLight);

    const hemiLight = new THREE.HemisphereLight(
      atmosphereRef.current.hemisphereSkyHex,
      atmosphereRef.current.hemisphereGroundHex,
      atmosphereRef.current.ambientIntensity
    );
    scene.add(hemiLight);

    // Sculpted Bai Kem Terrain + Basalt Boulders + Distant An Thoi Islets
    const terrain = createTerrainMesh();
    scene.add(terrain);

    const boulders = createCoastalBoulders();
    scene.add(boulders);

    const islets = createDistantArchipelagoIslets();
    scene.add(islets);

    // Custom Animated Shimmering Turquoise Ocean Surface
    const oceanUniforms = {
      uTime: { value: 0 },
      uWaveAmp: { value: atmosphereRef.current.waveAmplitude },
      uWaveFreq: { value: atmosphereRef.current.waveFrequency },
      uWaveSpeed: { value: atmosphereRef.current.waveSpeed },
      uDeepColor: { value: new THREE.Color(atmosphereRef.current.oceanDeepHex) },
      uShallowColor: { value: new THREE.Color(atmosphereRef.current.oceanShallowHex) },
      uSpecularColor: { value: new THREE.Color(atmosphereRef.current.oceanSpecularHex) },
      uHorizonColor: { value: new THREE.Color(atmosphereRef.current.skyHorizonHex) },
      uSunDirection: {
        value: new THREE.Vector3(
          atmosphereRef.current.sunPosition.x,
          atmosphereRef.current.sunPosition.y,
          atmosphereRef.current.sunPosition.z
        ).normalize(),
      },
      uFresnelPower: { value: atmosphereRef.current.oceanFresnelPower },
      uFoamIntensity: { value: atmosphereRef.current.foamIntensity },
      uLanternIntensity: { value: atmosphereRef.current.lanternIntensity },
      uSunIntensity: { value: atmosphereRef.current.sunIntensity },
    };
    const oceanGeo = new THREE.PlaneGeometry(210, 160, 128, 100);
    oceanGeo.rotateX(-Math.PI / 2);
    const oceanMesh = new THREE.Mesh(
      oceanGeo,
      new THREE.ShaderMaterial({
        vertexShader: OCEAN_VERTEX_SHADER,
        fragmentShader: OCEAN_FRAGMENT_SHADER,
        uniforms: oceanUniforms,
        transparent: true,
      })
    );
    oceanMesh.position.set(0, 0, 56);
    scene.add(oceanMesh);

    // Swaying Tropical Coconut Palms
    const { group: palmGroup, rigs: palmRigs } = createSwayingPalms();
    scene.add(palmGroup);

    // Wooden Over-Water Pier with dusk lanterns
    const pier = createOverWaterPier();
    scene.add(pier.group);

    // Gently Bobbing 52ft White Catamaran
    const catamaran = createWhiteCatamaran();
    scene.add(catamaran.group);

    // 6 Clickable Architectural White-Stone & Teak 3D Villas
    const villaRigs: VillaRigRefs[] = villasRef.current.map((v) => {
      const rig = createArchitecturalVillaRig(v);
      scene.add(rig.group);
      return rig;
    });
    const hitMeshes = villaRigs.map((r) => r.hitMesh);

    // Refined Warm-Gold Selection Beacon Ring
    const beacon = createSelectionBeacon();
    beacon.position.set(
      selectedVillaRef.current.position.x,
      selectedVillaRef.current.position.y + 0.25,
      selectedVillaRef.current.position.z
    );
    scene.add(beacon);

    // Raycaster & Pointer Interaction
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();

    const getIntersectedVillaId = (clientX: number, clientY: number): string | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(hitMeshes, false);
      if (hits.length === 0) return null;
      const vid = hits[0].object.userData?.villaId;
      return typeof vid === 'string' ? vid : null;
    };

    const handlePointerDown = (e: PointerEvent) => {
      dragStateRef.current = {
        active: true,
        moved: false,
        startX: e.clientX,
        startY: e.clientY,
        lastX: e.clientX,
        lastY: e.clientY,
      };
    };

    const handlePointerMove = (e: PointerEvent) => {
      const drag = dragStateRef.current;
      if (drag.active) {
        const totalDist = Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY);
        if (totalDist > 6) {
          drag.moved = true;
          setIsDragging(true);
          const dx = e.clientX - drag.lastX;
          const dy = e.clientY - drag.lastY;
          orbitOffsetRef.current.azimuth = clampNumber(
            orbitOffsetRef.current.azimuth - dx * 0.0055,
            -1.05,
            1.05
          );
          orbitOffsetRef.current.pitch = clampNumber(
            orbitOffsetRef.current.pitch + dy * 0.0042,
            -0.42,
            0.48
          );
        }
        drag.lastX = e.clientX;
        drag.lastY = e.clientY;
        return;
      }

      const hovered = getIntersectedVillaId(e.clientX, e.clientY);
      setHoveredVillaId(hovered);
    };

    const handlePointerUp = (e: PointerEvent) => {
      const drag = dragStateRef.current;
      if (drag.active && !drag.moved) {
        const hitVillaId = getIntersectedVillaId(e.clientX, e.clientY);
        if (hitVillaId) {
          onSelectVillaRef.current(hitVillaId);
          if (cameraPresetRef.current === 'cove_orbit') {
            setFocusSelectedInOrbit(true);
          }
          orbitOffsetRef.current = { azimuth: 0, pitch: 0, zoom: 1 };
        }
      }
      drag.active = false;
      drag.moved = false;
      setIsDragging(false);
    };

    const handlePointerLeave = () => {
      dragStateRef.current.active = false;
      setIsDragging(false);
      setHoveredVillaId(null);
    };

    const handleWheel = (e: WheelEvent) => {
      if (cameraPresetRef.current === 'terrace_pov') return;
      e.preventDefault();
      orbitOffsetRef.current.zoom = clampNumber(
        orbitOffsetRef.current.zoom + e.deltaY * 0.0007,
        0.66,
        1.38
      );
    };

    const domEl = renderer.domElement;
    domEl.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    domEl.addEventListener('pointerleave', handlePointerLeave);
    domEl.addEventListener('wheel', handleWheel, { passive: false });

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(300, Math.floor(entry.contentRect.width));
      const h = Math.max(260, Math.floor(entry.contentRect.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // Main 60fps / 120Hz Lifecycle-Gated Real-Time Render Loop
    let rafId = 0;
    let lastTimeMs = performance.now();
    let elapsedSec = 0;
    let isTabVisible = !document.hidden;
    let isInViewport = true;
    const beaconTargetVec = new THREE.Vector3();
    const fpsMeter = createFpsTelemetryMeter(500);
    fpsMeter.reset(lastTimeMs);

    const reducedMotionQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    reducedMotionRef.current = Boolean(reducedMotionQuery?.matches);
    const onReducedMotionChange = (ev: MediaQueryListEvent) => {
      reducedMotionRef.current = ev.matches;
    };
    reducedMotionQuery?.addEventListener('change', onReducedMotionChange);

    const pauseLoop = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (fpsTextRef.current) {
        fpsTextRef.current.textContent = fpsMeter.formatPaused(localeRef.current);
      }
      if (fpsDotRef.current) {
        fpsDotRef.current.style.backgroundColor = '#dfba74';
      }
    };

    const resumeLoop = () => {
      if (
        rafId !== 0 ||
        !shouldRunAnimationLoop({
          tabVisible: isTabVisible,
          inViewport: isInViewport,
          userPaused: isSimPausedRef.current,
        })
      ) {
        return;
      }
      lastTimeMs = performance.now();
      fpsMeter.reset(lastTimeMs);
      if (fpsDotRef.current) {
        fpsDotRef.current.style.backgroundColor = '#2ec48c';
      }
      rafId = window.requestAnimationFrame(animate);
    };

    const syncLoopState = () => {
      if (
        shouldRunAnimationLoop({
          tabVisible: isTabVisible,
          inViewport: isInViewport,
          userPaused: isSimPausedRef.current,
        })
      ) {
        resumeLoop();
      } else {
        pauseLoop();
      }
    };
    syncLoopStateRef.current = syncLoopState;

    const onVisibilityChange = () => {
      isTabVisible = !document.hidden;
      syncLoopState();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    const intersectionObserver =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(
            (entries) => {
              const entry = entries[0];
              if (!entry) return;
              isInViewport = entry.isIntersecting;
              syncLoopState();
            },
            { threshold: 0.05 }
          )
        : null;
    intersectionObserver?.observe(container);

    const animate = (nowMs: number) => {
      if (
        !shouldRunAnimationLoop({
          tabVisible: isTabVisible,
          inViewport: isInViewport,
          userPaused: isSimPausedRef.current,
        })
      ) {
        rafId = 0;
        return;
      }
      rafId = window.requestAnimationFrame(animate);
      const dt = Math.min((nowMs - lastTimeMs) / 1000, 0.05);
      const safeDt = Math.max(0.001, dt);
      lastTimeMs = nowMs;
      const motionScale = getReducedMotionScale(reducedMotionRef.current);
      elapsedSec += safeDt * motionScale;

      const fpsSample = fpsMeter.sample(nowMs);
      if (fpsSample && fpsTextRef.current) {
        fpsTextRef.current.textContent = fpsSample.label;
      }

      const atm = atmosphereRef.current;
      const activeVilla = selectedVillaRef.current;
      const currentVillas = villasRef.current;

      // Update Sky Dome & Fog
      skyUniforms.uTime.value = elapsedSec;
      skyUniforms.uZenithColor.value.set(atm.skyZenithHex);
      skyUniforms.uMidColor.value.set(atm.skyMidHex);
      skyUniforms.uHorizonColor.value.set(atm.skyHorizonHex);
      skyUniforms.uSunDirection.value
        .set(atm.sunPosition.x, atm.sunPosition.y, atm.sunPosition.z)
        .normalize();
      skyUniforms.uSunColor.value.set(atm.sunColorHex);
      skyUniforms.uSunVisible.value = atm.hour <= 18.45 ? 1.0 : 0.32;

      fog.color.set(atm.fogHex);
      fog.density = atm.fogDensity;

      // Update Starfield
      const starMat = stars.material as THREE.PointsMaterial;
      starMat.opacity = atm.starOpacity;
      stars.rotation.y = elapsedSec * 0.004;

      // Update Lighting & Tone Exposure
      sunLight.position.set(atm.sunPosition.x, atm.sunPosition.y, atm.sunPosition.z);
      sunLight.color.set(atm.sunColorHex);
      sunLight.intensity = atm.lanternsActive ? atm.moonIntensity * 1.15 : atm.sunIntensity;

      hemiLight.color.set(atm.hemisphereSkyHex);
      hemiLight.groundColor.set(atm.hemisphereGroundHex);
      hemiLight.intensity = atm.ambientIntensity;

      seaFillLight.intensity = atm.lanternsActive ? 0.25 : 0.45;
      renderer.toneMappingExposure = atm.phase === 'crimson_sunset' ? 1.18 : atm.lanternsActive ? 1.1 : 1.12;

      // Update Ocean Shader Uniforms
      oceanUniforms.uTime.value = elapsedSec;
      oceanUniforms.uWaveAmp.value = atm.waveAmplitude * (reducedMotionRef.current ? 0.3 : 1);
      oceanUniforms.uWaveFreq.value = atm.waveFrequency;
      oceanUniforms.uWaveSpeed.value = atm.waveSpeed;
      oceanUniforms.uDeepColor.value.set(atm.oceanDeepHex);
      oceanUniforms.uShallowColor.value.set(atm.oceanShallowHex);
      oceanUniforms.uSpecularColor.value.set(atm.oceanSpecularHex);
      oceanUniforms.uHorizonColor.value.set(atm.skyHorizonHex);
      oceanUniforms.uSunDirection.value
        .set(atm.sunPosition.x, atm.sunPosition.y, atm.sunPosition.z)
        .normalize();
      oceanUniforms.uFresnelPower.value = atm.oceanFresnelPower;
      oceanUniforms.uFoamIntensity.value = atm.foamIntensity;
      oceanUniforms.uLanternIntensity.value = atm.lanternIntensity;
      oceanUniforms.uSunIntensity.value = atm.sunIntensity;

      // Animate Gently Bobbing White Catamaran
      const catPose = computeCatamaranKinematics(elapsedSec, atm);
      catamaran.group.position.set(catPose.x, catPose.y, catPose.z);
      catamaran.group.rotation.set(catPose.pitchRad, catPose.yawRad, catPose.rollRad);
      catamaran.cabinGlowMat.emissiveIntensity = atm.lanternIntensity * 1.8;

      // Animate Pier 2700K Bollard Lanterns
      pier.lanternMat.emissiveIntensity = atm.lanternIntensity * 3.2;
      pier.pierLight.intensity = atm.lanternIntensity * 6.8;

      // Animate Swaying Coconut Palm Trees
      for (const palm of palmRigs) {
        const sway = Math.sin(elapsedSec * atm.waveSpeed * 1.15 + palm.phase) * atm.palmSwayAmp * motionScale;
        const swaySecondary =
          Math.cos(elapsedSec * atm.waveSpeed * 0.8 + palm.phase * 1.3) * atm.palmSwayAmp * 0.55 * motionScale;
        palm.group.rotation.z = palm.baseRotZ + sway;
        palm.group.rotation.x = palm.baseRotX + swaySecondary;
      }

      // Update 6 Villas: Underwater Cyan Infinity Pools, 2700K Warm Lanterns & Live Status Gems
      for (const rig of villaRigs) {
        const node = currentVillas.find((v) => v.villaId === rig.villaId);
        const isSelected = rig.villaId === activeVilla.villaId;
        const poolShimmer = 0.08 * Math.sin(elapsedSec * 2.2 + rig.baseY);

        rig.poolMat.color.set(atm.poolWaterHex);
        rig.poolMat.emissiveIntensity =
          atm.poolUnderlightIntensity * (isSelected ? 1.95 : 1.55) + poolShimmer;

        rig.windowMat.emissiveIntensity =
          0.08 + atm.lanternIntensity * (isSelected ? 2.1 : 1.65);
        rig.lanternMat.emissiveIntensity = 0.12 + atm.lanternIntensity * 3.1;
        rig.lanternLight.intensity = atm.lanternIntensity * (isSelected ? 6.2 : 4.2);
        rig.poolLight.intensity = atm.lanternsActive ? atm.poolUnderlightIntensity * 4.2 : 0;

        if (node) {
          const stColor =
            node.occupancyStatus === 'Available'
              ? '#2ec48c'
              : node.occupancyStatus === 'Locked 409'
                ? '#e06438'
                : '#dfba74';
          rig.statusDotMat.color.set(stColor);
          rig.statusDotMat.emissive.set(stColor);
        }
      }

      // Smooth Warm-Gold Selection Beacon Ring hovering around active villa
      const targetBeaconX = activeVilla.position.x;
      const targetBeaconY = activeVilla.position.y + 0.14 + Math.sin(elapsedSec * 2.1) * 0.08;
      const targetBeaconZ = activeVilla.position.z + 0.65;
      beaconTargetVec.set(targetBeaconX, targetBeaconY, targetBeaconZ);
      beacon.position.lerp(beaconTargetVec, 1 - Math.exp(-7 * safeDt));
      beacon.rotation.y = elapsedSec * 0.55;
      const beaconScale = Math.max(0.85, activeVilla.pavilionScale.width / 3.5);
      beacon.scale.setScalar(beaconScale);
      beacon.visible = cameraPresetRef.current !== 'terrace_pov';

      // Smooth Exponential Camera Damping toward Preset / Selected Villa
      const desiredPose = computeCameraPose({
        preset: cameraPresetRef.current,
        selectedVilla: activeVilla,
        focusSelectedInOrbit: focusSelectedRef.current,
        orbitAzimuthOffsetRad: orbitOffsetRef.current.azimuth,
        orbitPitchOffsetRad: orbitOffsetRef.current.pitch,
        orbitZoomScale: orbitOffsetRef.current.zoom,
      });

      currentPose = dampCameraPose(currentPose, desiredPose, safeDt, 4.4);
      camera.position.set(currentPose.position.x, currentPose.position.y, currentPose.position.z);
      camera.lookAt(currentPose.target.x, currentPose.target.y, currentPose.target.z);
      if (Math.abs(camera.fov - currentPose.fov) > 0.05) {
        camera.fov = currentPose.fov;
        camera.updateProjectionMatrix();
      }

      renderer.render(scene, camera);
    };

    syncLoopState();

    return () => {
      syncLoopStateRef.current = null;
      window.cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      intersectionObserver?.disconnect();
      reducedMotionQuery?.removeEventListener('change', onReducedMotionChange);
      resizeObserver.disconnect();
      domEl.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      domEl.removeEventListener('pointerleave', handlePointerLeave);
      domEl.removeEventListener('wheel', handleWheel);

      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
      renderer.dispose();
      if (domEl.parentNode === container) {
        container.removeChild(domEl);
      }
    };
  }, []);

  const isEveningBackdrop = atmosphere.hour >= 17.3;
  const surfaceGlassClass = isEveningBackdrop
    ? 'border-[#f5e9d4]/24 bg-[#111c2b]/82 text-[#faf7f2]'
    : 'border-[#e2d8c7]/88 bg-[#faf7f2]/90 text-[#1c1917]';
  const mutedInkClass = isEveningBackdrop ? 'text-[#d4cab8]' : 'text-[#5c5349]';
  const savingsAccentColor = isEveningBackdrop ? '#7ef0c7' : '#1b5e46';

  const formatCompactMoney = useCallback(
    (vnd: number) => {
      if (currency === 'USD') {
        return formatMoney(vnd, 'USD', locale);
      }
      const millions = vnd / 1_000_000;
      const formatted = millions >= 10 ? millions.toFixed(1) : millions.toFixed(2);
      return locale === 'vi' ? `${formatted} tr ₫` : `${formatted}M ₫`;
    },
    [currency, locale]
  );

  const statusBadgeStyle = (status: PhuQuocVilla3DNode['occupancyStatus']) => {
    if (status === 'Available') {
      return {
        bg: isEveningBackdrop ? 'rgba(44, 158, 120, 0.24)' : '#e4f4ed',
        color: isEveningBackdrop ? '#7ef0c7' : '#1f5e48',
        border: isEveningBackdrop ? 'rgba(126, 240, 199, 0.35)' : '#b4decb',
      };
    }
    if (status === 'Locked 409') {
      return {
        bg: isEveningBackdrop ? 'rgba(214, 96, 52, 0.28)' : '#fdece5',
        color: isEveningBackdrop ? '#ffb194' : '#a4431d',
        border: isEveningBackdrop ? 'rgba(255, 177, 148, 0.4)' : '#f2c3b0',
      };
    }
    return {
      bg: isEveningBackdrop ? 'rgba(213, 174, 114, 0.24)' : '#f8f0df',
      color: isEveningBackdrop ? '#f2d39b' : '#8a6220',
      border: isEveningBackdrop ? 'rgba(242, 211, 155, 0.38)' : '#e6d0a4',
    };
  };

  const activeBadge = statusBadgeStyle(selectedVilla.occupancyStatus);

  const cameraButtons: Array<{
    id: CoveCameraPreset;
    label: string;
    Icon: typeof OrbitIcon;
  }> = [
    { id: 'cove_orbit', label: 'COVE ORBIT', Icon: OrbitIcon },
    { id: 'terrace_pov', label: 'TERRACE POV', Icon: EyeHorizonIcon },
    { id: 'aerial_masterplan', label: 'AERIAL', Icon: CompassIcon },
  ];

  return (
    <div
      data-testid="phu-quoc-cove-3d-stage"
      data-hour={atmosphere.hour}
      data-phase={atmosphere.phase}
      data-breeze={breeze}
      data-camera={cameraPreset}
      className="relative w-full overflow-hidden"
    >
      {/* Primary 60fps Three.js WebGL Stage */}
      <div className="relative h-[360px] w-full sm:h-[460px] lg:h-[635px] xl:h-[660px]">
        <div
          ref={containerRef}
          data-testid="cove-3d-canvas-host"
          aria-label="Interactive 3D Bai Kem Phu Quoc Tropical Ocean Cove and Villas"
          className="h-full w-full"
          style={{
            cursor: isDragging ? 'grabbing' : hoveredVillaId ? 'pointer' : 'grab',
            background: `linear-gradient(180deg, ${atmosphere.skyZenithHex} 0%, ${atmosphere.skyHorizonHex} 58%, ${atmosphere.oceanShallowHex} 100%)`,
          }}
        />

        {webglError && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#faf7f2] p-6 text-center text-sm text-[#1c1917]">
            <div>
              <div className="font-display text-2xl font-semibold">
                Aurelia Bai Kem 3D Coastal Twin
              </div>
              <p className="mt-2 text-xs text-[#564f47]">
                WebGL graphics acceleration is unavailable in this browser session. Interactive villa selection remains active below.
              </p>
            </div>
          </div>
        )}

        {/* Subtle Top & Bottom Edge Gradients ONLY for crisp legibility — preserves bright coastal cove center */}
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-28 transition-opacity duration-500"
          style={{
            background: isEveningBackdrop
              ? 'linear-gradient(to bottom, rgba(10, 20, 34, 0.56), transparent)'
              : 'linear-gradient(to bottom, rgba(15, 38, 48, 0.34), transparent)',
          }}
        />
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-32 transition-opacity duration-500"
          style={{
            background: isEveningBackdrop
              ? 'linear-gradient(to top, rgba(9, 18, 30, 0.72), transparent)'
              : 'linear-gradient(to top, rgba(14, 34, 42, 0.36), transparent)',
          }}
        />

        {/* TOP-LEFT: Sun-Drenched Coastal Editorial Title & Live Microclimate Telemetry */}
        <div className="pointer-events-none absolute top-3.5 left-3.5 right-3.5 z-10 flex items-start justify-between gap-3 sm:top-5 sm:left-6 sm:right-6">
          <div className="pointer-events-auto max-w-md lg:max-w-lg">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#faf7f2]/35 bg-[#162730]/58 px-2.5 py-1 text-[10px] font-semibold tracking-[0.16em] text-[#faf7f2] uppercase backdrop-blur-md">
                <MapPinIcon className="h-3 w-3 text-[#e7c482]" />
                <span>BAI KEM PHU QUOC · v5.0</span>
              </span>
              <span
                data-testid="cove-atmosphere-telemetry"
                className="font-mono-num inline-flex items-center gap-1.5 rounded-full border border-[#e7c482]/40 bg-[#162730]/58 px-2.5 py-1 text-[10px] font-medium tracking-[0.1em] text-[#f5ebd4] uppercase backdrop-blur-md"
              >
                {atmosphere.lanternsActive ? (
                  <LanternIcon className="h-3 w-3 text-[#ffbe6b]" />
                ) : atmosphere.phase === 'crimson_sunset' ? (
                  <SunsetIcon className="h-3 w-3 text-[#ff9b5e]" />
                ) : (
                  <SunIcon className="h-3 w-3 text-[#ffe19c]" />
                )}
                <span>
                  {atmosphere.timeLabel} {atmosphere.phaseLabel[locale]} · {atmosphere.airTempC}°C
                </span>
              </span>
              {/* Throttled 500ms Live FPS / Frame-Time Telemetry Pill */}
              <span
                data-testid="fps-telemetry-pill"
                aria-label={locale === 'vi' ? 'Thông số khung hình 3D trực tiếp' : 'Live 3D FPS and Frame-Time telemetry'}
                className="font-mono-num inline-flex items-center gap-1.5 rounded-full border border-[#faf7f2]/35 bg-[#162730]/62 px-2.5 py-1 text-[10px] font-semibold text-[#faf7f2] backdrop-blur-md"
              >
                <span
                  ref={fpsDotRef}
                  className="h-1.5 w-1.5 shrink-0 rounded-full"
                  style={{ backgroundColor: isSimPaused ? '#dfba74' : '#2ec48c' }}
                />
                <span ref={fpsTextRef}>60 FPS · 16.7ms</span>
              </span>
              <button
                type="button"
                onClick={() => setIsSimPaused((prev) => !prev)}
                aria-pressed={isSimPaused}
                data-testid="cove-3d-pause-toggle"
                title={locale === 'vi' ? 'Tạm dừng / Chạy 3D (Space)' : 'Play / Pause 3D (Space)'}
                className="font-mono-num inline-flex cursor-pointer items-center rounded-full border border-[#faf7f2]/35 bg-[#162730]/62 px-2.5 py-1 text-[10px] font-semibold tracking-[0.08em] text-[#faf7f2] uppercase backdrop-blur-md transition-colors hover:border-[#e7c482]"
              >
                {isSimPaused ? (locale === 'vi' ? 'CHẠY' : 'PLAY') : (locale === 'vi' ? 'DỪNG' : 'PAUSE')}
              </button>
            </div>

            <h1 className="font-display mt-2 text-2xl leading-[1.06] font-semibold tracking-[-0.01em] text-[#faf7f2] drop-shadow-[0_2px_14px_rgba(10,24,32,0.52)] sm:text-4xl lg:text-[46px]">
              {locale === 'vi' ? 'Vịnh Bãi Kem 3D & Biệt Thự Hồ Bơi Vô Cực' : 'Sunlit Limestone & Coral Cove Twin'}
            </h1>
            <p className="mt-1 hidden max-w-md text-xs leading-relaxed text-[#f5efe3]/92 drop-shadow-[0_1px_8px_rgba(10,24,32,0.55)] sm:block">
              {locale === 'vi'
                ? 'Nhấn trực tiếp biệt thự 3D để lướt tới hồ bơi vô cực, kiểm tra tầm nhìn biển & đặt trực tiếp tiết kiệm 18% phí OTA.'
                : 'Click any 3D villa on the cove to glide to its infinity pool, inspect Ocean Sightline & reserve direct with 18% OTA savings.'}
            </p>
          </div>

          {/* TOP-RIGHT (Desktop Floating Dock): Camera Presets + Sea Breeze + Estate Yield */}
          <div className="pointer-events-auto hidden flex-col items-end gap-2 lg:flex">
            {/* Camera Presets */}
            <div
              role="group"
              aria-label="3D Camera Viewpoints"
              className={`inline-flex items-center gap-1 rounded-full border p-1 shadow-lg backdrop-blur-md transition-colors ${surfaceGlassClass}`}
            >
              {cameraButtons.map(({ id, label, Icon }) => {
                const active = cameraPreset === id;
                return (
                  <button
                    key={id}
                    type="button"
                    data-testid={`camera-preset-${id}`}
                    aria-pressed={active}
                    onClick={() => onCameraPresetChange(id)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-[10px] font-semibold tracking-[0.11em] uppercase transition-all"
                    style={{
                      backgroundColor: active ? '#b4532a' : 'transparent',
                      color: active ? '#faf7f2' : undefined,
                    }}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            {/* Sea Breeze Toggle + Live Direct-Booking Yield Pill */}
            <div className="flex items-center gap-2">
              <div
                role="group"
                aria-label="Sea Wave Physics"
                className={`inline-flex items-center gap-1 rounded-full border p-1 shadow-md backdrop-blur-md transition-colors ${surfaceGlassClass}`}
              >
                {(
                  [
                    { id: 'calm' as const, label: 'CALM GLASS SEA' },
                    { id: 'breeze' as const, label: 'TROPICAL BREEZE' },
                  ]
                ).map((mode) => {
                  const active = breeze === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      data-testid={`sea-breeze-${mode.id}`}
                      aria-pressed={active}
                      onClick={() => onBreezeChange(mode.id)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-semibold tracking-[0.09em] uppercase transition-all"
                      style={{
                        backgroundColor: active ? '#1e5b63' : 'transparent',
                        color: active ? '#faf7f2' : undefined,
                      }}
                    >
                      <WavesIcon className="h-3 w-3 shrink-0" />
                      <span>{mode.label}</span>
                    </button>
                  );
                })}
              </div>

              <div
                data-testid="live-direct-yield-hud"
                className={`flex items-center gap-3 rounded-full border px-3.5 py-1.5 shadow-md backdrop-blur-md transition-colors ${surfaceGlassClass}`}
              >
                <div className="leading-tight">
                  <div className={`text-[9px] font-semibold tracking-[0.14em] uppercase ${mutedInkClass}`}>
                    {locale === 'vi' ? 'RevPAR Trực Tiếp' : 'Direct RevPAR'}
                  </div>
                  <div className="font-mono-num text-xs font-semibold">
                    {formatMoney(yieldSummary.estateRevParVnd, currency, locale)}
                  </div>
                </div>
                <div className="h-5 w-px bg-current opacity-20" />
                <div className="leading-tight">
                  <div className={`text-[9px] font-semibold tracking-[0.14em] uppercase ${mutedInkClass}`}>
                    {locale === 'vi' ? 'Tiết Kiệm 18% OTA/Đêm' : '18% OTA Saved / N'}
                  </div>
                  <div
                    className="font-mono-num text-xs font-semibold"
                    style={{ color: savingsAccentColor }}
                  >
                    +{formatCompactMoney(yieldSummary.nightlyOtaSavingsVnd)}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* DESKTOP BOTTOM FLOATING OVERLAYS: Left = Golden-Hour Scrubber + Villa Strip; Right = Selected Villa Telemetry HUD */}
        <div className="pointer-events-none absolute inset-x-6 bottom-5 z-10 hidden items-end justify-between gap-4 lg:flex">
          {/* Bottom-Left: Golden-Hour Sunset & Starlit Lantern Scrubber + 6-Villa Quick Strip */}
          <div className="pointer-events-auto flex max-w-[620px] flex-col gap-2">
            {/* 6 Clickable Villa Quick Selector Chips */}
            <div className="flex flex-wrap items-center gap-1.5">
              {villas.map((v) => {
                const active = v.villaId === selectedVilla.villaId;
                return (
                  <button
                    key={v.villaId}
                    type="button"
                    data-testid={`cove-villa-chip-${v.code}`}
                    onClick={() => handleSelectVillaDirect(v.villaId, cameraPreset === 'cove_orbit')}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold tracking-[0.08em] uppercase shadow-sm backdrop-blur-md transition-all ${
                      active
                        ? 'border-[#e5be75] bg-[#1c1917]/90 text-[#faf7f2]'
                        : surfaceGlassClass
                    }`}
                  >
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{
                        backgroundColor:
                          v.occupancyStatus === 'Available'
                            ? '#2ec48c'
                            : v.occupancyStatus === 'Locked 409'
                              ? '#e06438'
                              : '#d5ae72',
                      }}
                    />
                    <span className="font-mono-num">{v.code}</span>
                    <span className="max-w-[110px] truncate font-normal normal-case opacity-90">
                      {v.name[locale].split(' ').slice(0, 2).join(' ')}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Golden-Hour Sunset & Starlit Lantern Scrubber Card */}
            <div
              data-testid="golden-hour-scrubber-panel"
              className={`rounded-2xl border px-4 py-3 shadow-xl backdrop-blur-xl transition-colors ${surfaceGlassClass}`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-semibold tracking-[0.16em] uppercase">
                    {locale === 'vi' ? 'Ánh Sáng & Đèn Lồng Bãi Kem' : 'Phu Quoc Solar & Lantern Scrubber'}
                  </span>
                  {atmosphere.lanternsActive && (
                    <span
                      data-testid="lanterns-active-badge"
                      className="font-mono-num inline-flex items-center gap-1 rounded-full bg-[#ffbe6b]/25 px-2 py-0.5 text-[9px] font-semibold text-[#ffcf8a]"
                    >
                      <LanternIcon className="h-3 w-3" />
                      2700K POOLS &amp; LANTERNS ON
                    </span>
                  )}
                </div>
                <span className="font-mono-num text-xs font-semibold">
                  {atmosphere.timeLabel} · {atmosphere.sunElevationDeg > 0 ? `${atmosphere.sunElevationDeg.toFixed(0)}°` : 'MOON'}
                </span>
              </div>

              <div className="mt-2 flex items-center gap-3">
                <span className={`font-mono-num text-[10px] ${mutedInkClass}`}>06:30</span>
                <input
                  type="range"
                  aria-label="Phu Quoc Solar Hour Scrubber"
                  data-testid="cove-hour-slider"
                  min={COVE_MIN_HOUR}
                  max={COVE_MAX_HOUR}
                  step={0.05}
                  value={hour}
                  onChange={(e) => onHourChange(Number(e.target.value))}
                  className="h-1.5 flex-1 cursor-pointer accent-[#b4532a]"
                />
                <span className={`font-mono-num text-[10px] ${mutedInkClass}`}>21:00</span>
              </div>

              <div className="mt-2.5 flex items-center gap-1.5">
                {COVE_TIME_PRESETS.map((preset) => {
                  const active = Math.abs(hour - preset.hour) < 0.25;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      data-testid={`time-preset-${preset.id}`}
                      onClick={() => onHourChange(preset.hour)}
                      className="inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[10px] font-semibold tracking-[0.04em] transition-all"
                      style={{
                        backgroundColor: active ? '#b4532a' : 'transparent',
                        borderColor: active
                          ? '#b4532a'
                          : isEveningBackdrop
                            ? 'rgba(245, 233, 212, 0.24)'
                            : 'rgba(200, 187, 166, 0.9)',
                        color: active ? '#faf7f2' : undefined,
                      }}
                    >
                      {preset.id === 'starlit_lanterns' ? (
                        <StarlightIcon className="h-3 w-3 shrink-0" />
                      ) : preset.id === 'crimson_sunset' ? (
                        <SunsetIcon className="h-3 w-3 shrink-0" />
                      ) : (
                        <SunIcon className="h-3 w-3 shrink-0" />
                      )}
                      <span>{preset.label[locale]}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Bottom-Right: Selected 3D Villa Telemetry & 1-Click RESERVE VILLA (409 LOCK) */}
          <div
            data-testid="selected-villa-3d-hud"
            className={`pointer-events-auto w-[388px] rounded-2xl border p-4 shadow-2xl backdrop-blur-xl transition-colors ${surfaceGlassClass}`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-mono-num shrink-0 whitespace-nowrap rounded bg-[#b4532a] px-2 py-0.5 text-[10px] font-semibold text-[#faf7f2]">
                    {selectedVilla.code}
                  </span>
                  <span className={`truncate text-[10px] font-semibold tracking-[0.12em] uppercase ${mutedInkClass}`}>
                    {selectedVilla.zone[locale]} · +{selectedVilla.terrainElevationM}m ASL
                  </span>
                </div>
                <h2 className="font-display mt-1 text-xl leading-tight font-semibold">
                  {selectedVilla.name[locale]}
                </h2>
              </div>

              <span
                data-testid="selected-villa-status-badge"
                className="font-mono-num shrink-0 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase"
                style={{
                  backgroundColor: activeBadge.bg,
                  color: activeBadge.color,
                  borderColor: activeBadge.border,
                }}
              >
                {selectedVilla.occupancyStatus}
              </span>
            </div>

            {/* 3 Architectural & Financial Telemetry Pills */}
            <div className="mt-3 grid grid-cols-3 gap-2">
              <div
                className="rounded-xl border px-2.5 py-2"
                style={{
                  borderColor: isEveningBackdrop ? 'rgba(245,233,212,0.16)' : '#e2d8c7',
                  backgroundColor: isEveningBackdrop ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.75)',
                }}
              >
                <div className={`text-[9px] font-semibold tracking-[0.12em] uppercase ${mutedInkClass}`}>
                  {locale === 'vi' ? 'Tầm Nhìn Biển' : 'Sightline'}
                </div>
                <div data-testid="hud-sightline-score" className="font-mono-num mt-0.5 text-sm font-bold">
                  {selectedVilla.sightlineScore}
                  <span className="text-[10px] font-normal opacity-70">/100</span>
                </div>
              </div>

              <div
                className="rounded-xl border px-2.5 py-2"
                style={{
                  borderColor: isEveningBackdrop ? 'rgba(245,233,212,0.16)' : '#e2d8c7',
                  backgroundColor: isEveningBackdrop ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.75)',
                }}
              >
                <div className={`text-[9px] font-semibold tracking-[0.12em] uppercase ${mutedInkClass}`}>
                  {locale === 'vi' ? 'RevPAR / Đêm' : 'Nightly RevPAR'}
                </div>
                <div className="font-mono-num mt-0.5 text-sm font-bold">
                  {formatCompactMoney(selectedVilla.nightlyRevParVnd)}
                </div>
              </div>

              <div
                className="rounded-xl border px-2.5 py-2"
                style={{
                  borderColor: isEveningBackdrop ? 'rgba(126,240,199,0.34)' : '#bfe0d2',
                  backgroundColor: isEveningBackdrop ? 'rgba(44,158,120,0.18)' : '#edf8f3',
                }}
              >
                <div
                  className="text-[9px] font-semibold tracking-[0.12em] uppercase"
                  style={{ color: savingsAccentColor }}
                >
                  {locale === 'vi' ? 'Tiết Kiệm 18%' : '18% OTA Saved'}
                </div>
                <div
                  className="font-mono-num mt-0.5 text-sm font-bold"
                  style={{ color: savingsAccentColor }}
                >
                  {formatCompactMoney(selectedVilla.otaSavingsPerNightVnd)}
                </div>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between gap-2 text-[11px]">
              <span className={mutedInkClass}>
                {selectedVilla.poolLengthM}m Pool · {selectedVilla.sunsetBearing} · {selectedVilla.areaSqm}m²
              </span>
              <span className="font-mono-num font-semibold">
                {formatMoney(selectedVilla.directRateVnd, currency, locale)}/N
              </span>
            </div>

            <div className="mt-3 flex items-center gap-2">
              <button
                type="button"
                data-testid="reserve-villa-409-btn"
                onClick={handleReserveClick}
                className="btn-terracotta inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3.5 py-2.5 text-[11px] font-semibold tracking-[0.1em] uppercase shadow-md"
              >
                <LockShieldIcon className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {justLockedCode === selectedVilla.code
                    ? `409 LOCKED · ${selectedVilla.code}`
                    : 'RESERVE VILLA (409 LOCK)'}
                </span>
                <ArrowRightIcon className="h-3.5 w-3.5 shrink-0" />
              </button>
              <button
                type="button"
                data-testid="terrace-pov-shortcut-btn"
                onClick={() =>
                  onCameraPresetChange(cameraPreset === 'terrace_pov' ? 'cove_orbit' : 'terrace_pov')
                }
                title="Toggle Infinity Terrace Eye-Level POV"
                className="inline-flex cursor-pointer items-center justify-center rounded-xl border px-3 py-2.5 text-[10px] font-semibold tracking-[0.08em] uppercase transition-colors"
                style={{
                  borderColor: isEveningBackdrop ? 'rgba(245,233,212,0.28)' : '#c8bba6',
                }}
              >
                <EyeHorizonIcon className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* MOBILE / TABLET DEDICATED COASTAL CONTROL DOCK (< lg): Zero canvas overlap, zero horizontal overflow */}
      <div
        className="border-t px-4 py-4 sm:px-6 lg:hidden"
        style={{
          borderColor: 'var(--border-hairline)',
          backgroundColor: 'var(--bg-canvas)',
        }}
      >
        <div className="mx-auto flex max-w-2xl flex-col gap-3">
          {/* Mobile Camera + Wave Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              className="inline-flex flex-wrap items-center gap-1 rounded-xl border p-1"
              style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-surface)' }}
            >
              {cameraButtons.map(({ id, label, Icon }) => {
                const active = cameraPreset === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onCameraPresetChange(id)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1.5 text-[10px] font-semibold tracking-[0.08em] uppercase"
                    style={{
                      backgroundColor: active ? 'var(--accent-terracotta)' : 'transparent',
                      color: active ? '#faf7f2' : 'var(--ink-secondary)',
                    }}
                  >
                    <Icon className="h-3 w-3" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => onBreezeChange(breeze === 'calm' ? 'breeze' : 'calm')}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[10px] font-semibold tracking-[0.08em] uppercase"
              style={{
                borderColor: 'var(--border-strong)',
                backgroundColor: 'var(--bg-surface)',
                color: 'var(--ink-primary)',
              }}
            >
              <WavesIcon className="h-3.5 w-3.5 text-[#1e6a73]" />
              <span>{breeze === 'calm' ? 'CALM GLASS SEA' : 'TROPICAL BREEZE'}</span>
            </button>
          </div>

          {/* Mobile Golden-Hour Scrubber */}
          <div className="surface-card rounded-2xl p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold tracking-[0.14em] text-[var(--ink-muted)] uppercase">
                {locale === 'vi' ? 'Ánh Sáng Bãi Kem' : 'Solar & Lantern Scrubber'}
              </span>
              <span className="font-mono-num text-xs font-semibold text-[var(--ink-primary)]">
                {atmosphere.timeLabel} · {atmosphere.hour >= COVE_LANTERN_TRIGGER_HOUR ? '2700K ON' : `${atmosphere.airTempC}°C`}
              </span>
            </div>
            <input
              type="range"
              aria-label="Mobile Phu Quoc Solar Hour Scrubber"
              min={COVE_MIN_HOUR}
              max={COVE_MAX_HOUR}
              step={0.05}
              value={hour}
              onChange={(e) => onHourChange(Number(e.target.value))}
              className="mt-2 h-1.5 w-full cursor-pointer accent-[#b4532a]"
            />
            <div className="mt-2.5 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
              {COVE_TIME_PRESETS.map((preset) => {
                const active = Math.abs(hour - preset.hour) < 0.25;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onHourChange(preset.hour)}
                    className="cursor-pointer rounded-lg border px-2 py-1.5 text-[10px] font-semibold"
                    style={{
                      backgroundColor: active ? 'var(--accent-terracotta)' : 'var(--bg-elevated)',
                      borderColor: active ? 'var(--accent-terracotta)' : 'var(--border-hairline)',
                      color: active ? '#faf7f2' : 'var(--ink-primary)',
                    }}
                  >
                    {preset.label[locale]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Mobile 6-Villa Strip */}
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
            {villas.map((v) => {
              const active = v.villaId === selectedVilla.villaId;
              return (
                <button
                  key={v.villaId}
                  type="button"
                  onClick={() => handleSelectVillaDirect(v.villaId, cameraPreset === 'cove_orbit')}
                  className="flex cursor-pointer items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold"
                  style={{
                    backgroundColor: active ? 'var(--ink-primary)' : 'var(--bg-surface)',
                    borderColor: active ? 'var(--ink-primary)' : 'var(--border-hairline)',
                    color: active ? 'var(--bg-canvas)' : 'var(--ink-primary)',
                  }}
                >
                  <span className="font-mono-num">{v.code}</span>
                </button>
              );
            })}
          </div>

          {/* Mobile Selected Villa Telemetry & 409 Lock CTA */}
          <div className="surface-card rounded-2xl p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-semibold tracking-[0.14em] text-[var(--ink-muted)] uppercase">
                  {selectedVilla.code} · {selectedVilla.zone[locale]}
                </div>
                <div className="font-display mt-0.5 text-xl font-semibold text-[var(--ink-primary)]">
                  {selectedVilla.name[locale]}
                </div>
              </div>
              <span
                className="font-mono-num shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold"
                style={{
                  borderColor: 'var(--border-strong)',
                  color: 'var(--ink-primary)',
                }}
              >
                {selectedVilla.occupancyStatus}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              <div className="surface-elevated rounded-xl p-2">
                <div className="text-[9px] font-semibold text-[var(--ink-muted)] uppercase">Sightline</div>
                <div className="font-mono-num text-sm font-bold text-[var(--ink-primary)]">
                  {selectedVilla.sightlineScore}/100
                </div>
              </div>
              <div className="surface-elevated rounded-xl p-2">
                <div className="text-[9px] font-semibold text-[var(--ink-muted)] uppercase">RevPAR</div>
                <div className="font-mono-num text-xs font-bold text-[var(--ink-primary)]">
                  {formatCompactMoney(selectedVilla.nightlyRevParVnd)}
                </div>
              </div>
              <div className="surface-elevated rounded-xl p-2">
                <div className="text-[9px] font-semibold text-[var(--accent-sage)] uppercase">18% Saved</div>
                <div className="font-mono-num text-xs font-bold text-[var(--accent-sage)]">
                  {formatCompactMoney(selectedVilla.otaSavingsPerNightVnd)}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleReserveClick}
              className="btn-terracotta mt-3 inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold tracking-[0.1em] uppercase"
            >
              <LockShieldIcon className="h-3.5 w-3.5" />
              <span>RESERVE VILLA (409 LOCK)</span>
              <ArrowRightIcon className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
