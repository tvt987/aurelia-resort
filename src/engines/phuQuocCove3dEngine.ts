import { vndToUsd } from './booking';
import { VILLAS, type BilingualText, type VillaCategory } from './catalog';
import type { SavedReservation } from './passAndExport';

export type SeaBreezeMode = 'calm' | 'breeze';
export type CoveCameraPreset = 'cove_orbit' | 'terrace_pov' | 'aerial_masterplan';
export type Villa3dOccupancyStatus = 'Available' | 'Locked 409' | 'VIP Hold';
export type CoveSolarPhase =
  | 'dawn'
  | 'noon'
  | 'golden_hour'
  | 'crimson_sunset'
  | 'twilight'
  | 'starlit_lanterns';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface CoveTimePreset {
  id: 'dawn' | 'noon' | 'crimson_sunset' | 'starlit_lanterns';
  hour: number;
  timeLabel: string;
  label: BilingualText;
}

export const COVE_MIN_HOUR = 6.5; // 06:30 Dawn
export const COVE_DEFAULT_HOUR = 13.0; // 13:00 Turquoise Noon (sun-drenched signature coastal hero)
export const COVE_MAX_HOUR = 21.0; // 21:00 Starlit Lanterns
export const COVE_LANTERN_TRIGGER_HOUR = 18.25; // 18:15 automatic 2700K underwater pool + warm lantern ignition
export const OTA_COMMISSION_RATE = 0.18; // 18% Booking.com / Agoda commission benchmark

export const COVE_TIME_PRESETS: CoveTimePreset[] = [
  {
    id: 'dawn',
    hour: 6.5,
    timeLabel: '06:30',
    label: { en: '06:30 Dawn', vi: '06:30 Bình Minh' },
  },
  {
    id: 'noon',
    hour: 13.0,
    timeLabel: '13:00',
    label: { en: '13:00 Turquoise Noon', vi: '13:00 Nắng Ngọc Bích' },
  },
  {
    id: 'crimson_sunset',
    hour: 17.75,
    timeLabel: '17:45',
    label: { en: '17:45 Crimson Sunset', vi: '17:45 Hoàng Hôn Đỏ' },
  },
  {
    id: 'starlit_lanterns',
    hour: 20.5,
    timeLabel: '20:30',
    label: { en: '20:30 Starlit Lanterns', vi: '20:30 Đèn Lồng Đêm Sao' },
  },
];

export interface PhuQuocVilla3DNode {
  villaId: string;
  code: 'V-01' | 'V-02' | 'V-03' | 'V-04' | 'V-05' | 'V-06';
  name: BilingualText;
  tagline: BilingualText;
  zone: BilingualText;
  position: Vec3;
  terrainElevationM: number;
  poolOrientationDeg: number;
  poolOrientationRad: number;
  yawRad: number;
  poolLengthM: number;
  poolWidthM: number;
  pavilionScale: {
    width: number;
    depth: number;
    height: number;
    wings: number;
  };
  sightlineScore: number; // 0..100
  directRateVnd: number;
  directRateUsd: number;
  otaCommissionRate: number;
  otaGrossRateVnd: number;
  otaSavingsPerNightVnd: number;
  otaSavingsPerNightUsd: number;
  nightlyRevParVnd: number;
  occupancyStatus: Villa3dOccupancyStatus;
  availableUnits: number;
  bedrooms: number;
  areaSqm: number;
  sunsetBearing: string;
  directSunset: boolean;
  terraceEyePosition: Vec3;
  terraceLookTarget: Vec3;
  villa: VillaCategory;
}

export interface PhuQuocAtmosphere {
  hour: number;
  timeLabel: string;
  breeze: SeaBreezeMode;
  phase: CoveSolarPhase;
  phaseLabel: BilingualText;
  skyZenithHex: string;
  skyMidHex: string;
  skyHorizonHex: string;
  fogHex: string;
  fogDensity: number;
  sunElevationDeg: number;
  sunAzimuthDeg: number;
  sunPosition: Vec3;
  sunColorHex: string;
  sunIntensity: number;
  moonIntensity: number;
  hemisphereSkyHex: string;
  hemisphereGroundHex: string;
  ambientIntensity: number;
  oceanDeepHex: string;
  oceanShallowHex: string;
  oceanSpecularHex: string;
  oceanFresnelPower: number;
  foamIntensity: number;
  waveAmplitude: number;
  waveFrequency: number;
  waveSpeed: number;
  catamaranRollAmp: number;
  catamaranHeaveAmp: number;
  palmSwayAmp: number;
  lanternsActive: boolean;
  lanternIntensity: number; // 0..1
  lanternColorKelvin: number; // 2700K
  lanternColorHex: string;
  poolUnderlightIntensity: number; // 0..1
  poolWaterHex: string;
  starOpacity: number; // 0..1
  airTempC: number;
  waterTempC: number;
  windKnots: number;
}

export interface CoveCameraPose {
  position: Vec3;
  target: Vec3;
  fov: number;
}

export interface CatamaranKinematics {
  x: number;
  y: number;
  z: number;
  pitchRad: number;
  rollRad: number;
  yawRad: number;
}

export interface EstateCoveYieldSummary {
  totalVillas: number;
  availableCount: number;
  locked409Count: number;
  vipHoldCount: number;
  avgSightlineScore: number;
  averageDirectRateVnd: number;
  averageDirectRateUsd: number;
  estateRevParVnd: number;
  estateRevParUsd: number;
  nightlyOtaSavingsVnd: number;
  nightlyOtaSavingsUsd: number;
  monthlyOtaSavingsVnd: number;
}

interface VillaTerrainBlueprint {
  villaId: string;
  code: 'V-01' | 'V-02' | 'V-03' | 'V-04' | 'V-05' | 'V-06';
  zone: BilingualText;
  x: number;
  z: number;
  plinthBoostY: number;
  yawDeg: number; // 3D Y-rotation so infinity pool faces the bay/sunset cleanly
  poolOrientationDeg: number;
  poolWidthM: number;
  pavilionScale: {
    width: number;
    depth: number;
    height: number;
    wings: number;
  };
  horizonArcDeg: number;
  beachProximityScore: number;
  revParOccFactor: number;
}

const VILLA_3D_BLUEPRINTS: VillaTerrainBlueprint[] = [
  {
    villaId: 'oceanfront-pool',
    code: 'V-01',
    zone: { en: 'Coral Cove Shoreline', vi: 'Dải Cát Vịnh San Hô' },
    x: -4.8,
    z: 1.4,
    plinthBoostY: 0.45,
    yawDeg: 14,
    poolOrientationDeg: 268,
    poolWidthM: 4.2,
    pavilionScale: { width: 3.3, depth: 2.3, height: 1.35, wings: 1 },
    horizonArcDeg: 165,
    beachProximityScore: 100,
    revParOccFactor: 0.86,
  },
  {
    villaId: 'cliffside-horizon',
    code: 'V-02',
    zone: { en: 'Sunset Basalt Promontory', vi: 'Mũi Đá Bazan Hoàng Hôn' },
    x: -11.6,
    z: 1.8,
    plinthBoostY: 0.72,
    yawDeg: 32,
    poolOrientationDeg: 274,
    poolWidthM: 4.0,
    pavilionScale: { width: 3.5, depth: 2.3, height: 1.4, wings: 1 },
    horizonArcDeg: 215,
    beachProximityScore: 84,
    revParOccFactor: 0.91,
  },
  {
    villaId: 'lagoon-garden',
    code: 'V-03',
    zone: { en: 'Frangipani Botanical Cove', vi: 'Vịnh Vườn Sứ Trắng' },
    x: 10.6,
    z: 2.1,
    plinthBoostY: 0.42,
    yawDeg: -28,
    poolOrientationDeg: 252,
    poolWidthM: 3.6,
    pavilionScale: { width: 3.0, depth: 2.2, height: 1.28, wings: 1 },
    horizonArcDeg: 132,
    beachProximityScore: 90,
    revParOccFactor: 0.82,
  },
  {
    villaId: 'beachfront-two-bed',
    code: 'V-04',
    zone: { en: 'Bai Kem Crescent Beach', vi: 'Vòng Cung Cát Trắng Bãi Kem' },
    x: 2.9,
    z: 0.7,
    plinthBoostY: 0.48,
    yawDeg: -6,
    poolOrientationDeg: 264,
    poolWidthM: 4.8,
    pavilionScale: { width: 4.3, depth: 2.55, height: 1.48, wings: 2 },
    horizonArcDeg: 185,
    beachProximityScore: 98,
    revParOccFactor: 0.88,
  },
  {
    villaId: 'peninsula-three-bed',
    code: 'V-05',
    zone: { en: 'Upper Peninsula Terrace', vi: 'Bậc Thang Mũi Bán Đảo' },
    x: -7.5,
    z: -6.2,
    plinthBoostY: 0.65,
    yawDeg: 20,
    poolOrientationDeg: 270,
    poolWidthM: 5.0,
    pavilionScale: { width: 4.7, depth: 2.75, height: 1.62, wings: 3 },
    horizonArcDeg: 225,
    beachProximityScore: 80,
    revParOccFactor: 0.89,
  },
  {
    villaId: 'imperial-headland',
    code: 'V-06',
    zone: { en: 'Imperial Western Crown', vi: 'Đỉnh Hoàng Gia Cực Tây' },
    x: -15.2,
    z: -4.4,
    plinthBoostY: 0.85,
    yawDeg: 38,
    poolOrientationDeg: 278,
    poolWidthM: 5.6,
    pavilionScale: { width: 5.2, depth: 3.1, height: 1.82, wings: 3 },
    horizonArcDeg: 270,
    beachProximityScore: 86,
    revParOccFactor: 0.93,
  },
];

export const PIER_ANCHOR = {
  startX: 9.2,
  startZ: 5.6,
  endX: 10.6,
  endZ: 15.8,
  deckY: 0.62,
  width: 1.65,
} as const;

export const CATAMARAN_MOORING = {
  baseX: 4.4,
  baseZ: 15.6,
  baseYawRad: -0.48,
} as const;

export function clampNumber(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function lerpNumber(a: number, b: number, t: number): number {
  return a + (b - a) * clampNumber(t, 0, 1);
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clampNumber((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const value = parseInt(clean, 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

export function lerpHexColor(hexA: string, hexB: string, t: number): string {
  const k = clampNumber(t, 0, 1);
  const [r1, g1, b1] = hexToRgb(hexA);
  const [r2, g2, b2] = hexToRgb(hexB);
  const r = Math.round(r1 + (r2 - r1) * k);
  const g = Math.round(g1 + (g2 - g1) * k);
  const b = Math.round(b1 + (b2 - b1) * k);
  return (
    '#' +
    r.toString(16).padStart(2, '0') +
    g.toString(16).padStart(2, '0') +
    b.toString(16).padStart(2, '0')
  );
}

/**
 * Formats decimal hour (e.g. 17.75 -> "17:45") deterministically.
 */
export function formatHourToTimeLabel(hour: number): string {
  const clamped = clampNumber(hour, 0, 23.99);
  const totalMinutes = Math.round(clamped * 60);
  const hh = Math.floor(totalMinutes / 60);
  const mm = totalMinutes % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}

/**
 * Continuous shoreline contour Z(x) defining the iconic Bai Kem crescent beach
 * flanked by the western basalt headland (-X) and eastern coral cove (+X).
 */
export function computeShorelineZ(x: number): number {
  const crescent = 3.15 + 0.025 * (x - 1.2) * (x - 1.2);
  const coastalCurve = 1.15 * Math.sin(x * 0.13);
  const westHeadlandJut = 4.6 * Math.exp(-Math.pow((x + 15.5) / 5.4, 2));
  const eastCoveArm = 2.8 * Math.exp(-Math.pow((x - 15.8) / 5.2, 2));
  return crescent + coastalCurve + westHeadlandJut + eastCoveArm;
}

/**
 * Continuous 3D terrain elevation function shared identically by terrain geometry,
 * villa foundation plinths, swaying palms, stone pathways, and lantern poles.
 * Sea level is y = 0.0.
 */
export function computeTerrainHeight(x: number, z: number): number {
  const shoreZ = computeShorelineZ(x);
  const distInland = shoreZ - z; // > 0 on land, < 0 into open sea

  if (distInland < 0) {
    // Smooth sandy seabed sloping down to coral bay depth
    const depth = -3.4 * smoothstep(0, 14, -distInland);
    const reefRipple = 0.18 * Math.sin(x * 0.25) * Math.cos(z * 0.22) * smoothstep(0, 4, -distInland);
    return Number((depth + reefRipple).toFixed(3));
  }

  // Gentle powder-white Bai Kem beach slope rising into coastal terrace
  const beachSlope = 1.15 * smoothstep(0, 3.6, distInland);
  const inlandHill = 3.4 * smoothstep(3.2, 17.5, distInland);

  // Dramatic sculpted western basalt headland (-X) for Cliffside & Imperial villas
  const westBluffFactor = smoothstep(-5.5, -16.5, x) * smoothstep(-0.5, 4.5, distInland);
  const westHeadlandRidge = 5.15 * westBluffFactor;
  const imperialCrown =
    2.45 * Math.exp(-(Math.pow((x + 15.2) / 5.2, 2) + Math.pow((z + 4.8) / 5.8, 2)));

  // Soft eastern botanical bluff for Lagoon Garden villas
  const eastCoveKnoll =
    1.55 * Math.exp(-(Math.pow((x - 12.2) / 6.0, 2) + Math.pow((z - 1.2) / 6.5, 2)));

  // Natural terraced coastal undulations
  const undulation =
    (0.32 * Math.sin(x * 0.21 + 0.5) * Math.cos(z * 0.19) +
      0.16 * Math.sin(x * 0.45 - z * 0.35)) *
    smoothstep(1.2, 5.0, distInland);

  const height = beachSlope + inlandHill + westHeadlandRidge + imperialCrown + eastCoveKnoll + undulation;
  return Number(height.toFixed(3));
}

/**
 * Deterministic Ocean Sightline Score (0..100) reflecting real architectural factors:
 * terrain elevation ASL, unobstructed horizon viewing arc, direct western sunset axis,
 * and coastal shoreline proximity.
 */
export function computeOceanSightlineScore(params: {
  elevationM: number;
  horizonArcDeg: number;
  directSunset: boolean;
  beachProximityScore: number;
}): number {
  const baseCoastal = 30;
  const arcScore = Math.pow(clampNumber(params.horizonArcDeg / 270, 0, 1), 0.65) * 30;
  const elevScore = Math.sqrt(clampNumber(params.elevationM / 32, 0, 1)) * 14;
  const sunsetBonus = params.directSunset ? 13 : 5;
  const proximityBonus = clampNumber(params.beachProximityScore / 100, 0, 1) * 13;
  return Math.round(clampNumber(baseCoastal + arcScore + elevScore + sunsetBonus + proximityBonus, 0, 100));
}

/**
 * Maps all 6 real Aurelia resort villa categories onto the 3D Bai Kem coastal estate,
 * synchronizing live reservation lock status, dynamic nightly direct rate, RevPAR,
 * 18% OTA commission savings, and exact eye-level infinity terrace POV coordinates.
 */
export function buildPhuQuocCoveVillas(options?: {
  reservations?: SavedReservation[];
  lockedVillaIds?: string[];
  rateOverridesVnd?: Record<string, number>;
}): PhuQuocVilla3DNode[] {
  const reservations = options?.reservations ?? [];
  const lockedSet = new Set(options?.lockedVillaIds ?? []);
  const rateOverrides = options?.rateOverridesVnd ?? {};

  return VILLA_3D_BLUEPRINTS.map((bp) => {
    const villa = VILLAS.find((v) => v.id === bp.villaId) ?? VILLAS[0];
    const groundY = Math.max(0.85, computeTerrainHeight(bp.x, bp.z));
    const y = Number((groundY + bp.plinthBoostY).toFixed(3));
    const yawRad = (bp.yawDeg * Math.PI) / 180;
    const poolOrientationRad = (bp.poolOrientationDeg * Math.PI) / 180;

    // Count active non-cancelled reservations for this villa
    const activeBookedUnits = reservations.filter(
      (r) => r.villaId === villa.id && r.status !== 'cancelled'
    ).length;
    const remainingUnits = Math.max(0, villa.availableUnits - activeBookedUnits);

    let occupancyStatus: Villa3dOccupancyStatus = 'Available';
    if (lockedSet.has(villa.id) || remainingUnits === 0) {
      occupancyStatus = 'Locked 409';
    } else if (villa.id === 'imperial-headland' || (activeBookedUnits > 0 && remainingUnits === 1)) {
      occupancyStatus = 'VIP Hold';
    }

    const directRateVnd = Math.round(rateOverrides[villa.id] ?? villa.baseRateVnd);
    const directRateUsd = vndToUsd(directRateVnd);
    const otaSavingsPerNightVnd = Math.round(directRateVnd * OTA_COMMISSION_RATE);
    const otaSavingsPerNightUsd = vndToUsd(otaSavingsPerNightVnd);
    const otaGrossRateVnd = Math.round(directRateVnd / (1 - OTA_COMMISSION_RATE));
    const nightlyRevParVnd = Math.round(
      directRateVnd * (occupancyStatus === 'Locked 409' ? 0.96 : bp.revParOccFactor)
    );

    const sightlineScore = computeOceanSightlineScore({
      elevationM: villa.elevationM,
      horizonArcDeg: bp.horizonArcDeg,
      directSunset: villa.directSunset,
      beachProximityScore: bp.beachProximityScore,
    });

    // Forward direction (+Z rotated by yawRad) points from villa pavilion over its infinity pool to the sea
    const fwdX = Math.sin(yawRad);
    const fwdZ = Math.cos(yawRad);
    const rightX = Math.cos(yawRad);
    const rightZ = -Math.sin(yawRad);

    // Eye-level Terrace POV stands right beside the infinity pool rim looking diagonally across the glowing pool, bay & horizon sky
    const terraceEyePosition: Vec3 = {
      x: Number((bp.x + fwdX * 0.35 - rightX * (bp.pavilionScale.width * 0.36)).toFixed(3)),
      y: Number((y + 1.55).toFixed(3)),
      z: Number((bp.z + fwdZ * 0.35 - rightZ * (bp.pavilionScale.width * 0.36)).toFixed(3)),
    };
    const terraceLookTarget: Vec3 = {
      x: Number((bp.x + fwdX * 19.5 + rightX * 1.4).toFixed(3)),
      y: Number((Math.max(0.75, y * 0.44)).toFixed(3)),
      z: Number((bp.z + fwdZ * 19.5 + rightZ * 1.4).toFixed(3)),
    };

    return {
      villaId: villa.id,
      code: bp.code,
      name: villa.name,
      tagline: villa.tagline,
      zone: bp.zone,
      position: { x: bp.x, y, z: bp.z },
      terrainElevationM: villa.elevationM,
      poolOrientationDeg: bp.poolOrientationDeg,
      poolOrientationRad,
      yawRad,
      poolLengthM: villa.poolLengthM,
      poolWidthM: bp.poolWidthM,
      pavilionScale: bp.pavilionScale,
      sightlineScore,
      directRateVnd,
      directRateUsd,
      otaCommissionRate: OTA_COMMISSION_RATE,
      otaGrossRateVnd,
      otaSavingsPerNightVnd,
      otaSavingsPerNightUsd,
      nightlyRevParVnd,
      occupancyStatus,
      availableUnits: occupancyStatus === 'Locked 409' ? 0 : remainingUnits,
      bedrooms: villa.bedrooms,
      areaSqm: villa.areaSqm,
      sunsetBearing: villa.sunsetBearing,
      directSunset: villa.directSunset,
      terraceEyePosition,
      terraceLookTarget,
      villa,
    };
  });
}

interface AtmosphereKeyframe {
  hour: number;
  skyZenithHex: string;
  skyMidHex: string;
  skyHorizonHex: string;
  fogHex: string;
  fogDensity: number;
  sunColorHex: string;
  sunIntensity: number;
  moonIntensity: number;
  hemisphereSkyHex: string;
  hemisphereGroundHex: string;
  ambientIntensity: number;
  oceanDeepHex: string;
  oceanShallowHex: string;
  oceanSpecularHex: string;
  oceanFresnelPower: number;
  foamIntensity: number;
  poolWaterHex: string;
  starOpacity: number;
  airTempC: number;
}

const ATMOSPHERE_KEYFRAMES: AtmosphereKeyframe[] = [
  {
    // 06:30 Coral Dawn
    hour: 6.5,
    skyZenithHex: '#4f92be',
    skyMidHex: '#9ac7d9',
    skyHorizonHex: '#f6cca8',
    fogHex: '#eed5be',
    fogDensity: 0.0052,
    sunColorHex: '#ffd1a3',
    sunIntensity: 1.55,
    moonIntensity: 0.05,
    hemisphereSkyHex: '#cbe4f2',
    hemisphereGroundHex: '#d9c6ac',
    ambientIntensity: 0.72,
    oceanDeepHex: '#17657d',
    oceanShallowHex: '#46bfb9',
    oceanSpecularHex: '#ffe0b8',
    oceanFresnelPower: 3.1,
    foamIntensity: 0.72,
    poolWaterHex: '#35d0d4',
    starOpacity: 0.04,
    airTempC: 26,
  },
  {
    // 10:00 Sunlit Morning Lagoon
    hour: 10.0,
    skyZenithHex: '#2580c7',
    skyMidHex: '#76bde0',
    skyHorizonHex: '#d5f1f2',
    fogHex: '#d2eef0',
    fogDensity: 0.0038,
    sunColorHex: '#fff5e2',
    sunIntensity: 2.35,
    moonIntensity: 0.0,
    hemisphereSkyHex: '#d8f1ff',
    hemisphereGroundHex: '#e6dac5',
    ambientIntensity: 0.92,
    oceanDeepHex: '#0a6c8b',
    oceanShallowHex: '#24cbbd',
    oceanSpecularHex: '#fff9eb',
    oceanFresnelPower: 2.8,
    foamIntensity: 0.88,
    poolWaterHex: '#26dbe2',
    starOpacity: 0.0,
    airTempC: 29,
  },
  {
    // 13:00 Turquoise Noon (signature sun-drenched Bai Kem hero)
    hour: 13.0,
    skyZenithHex: '#1b76c2',
    skyMidHex: '#69bce2',
    skyHorizonHex: '#dbf5f6',
    fogHex: '#d4f0f3',
    fogDensity: 0.0034,
    sunColorHex: '#fff9ec',
    sunIntensity: 2.65,
    moonIntensity: 0.0,
    hemisphereSkyHex: '#e3f5ff',
    hemisphereGroundHex: '#ebe0cc',
    ambientIntensity: 1.0,
    oceanDeepHex: '#086384',
    oceanShallowHex: '#1dd2c4',
    oceanSpecularHex: '#ffffff',
    oceanFresnelPower: 2.6,
    foamIntensity: 0.94,
    poolWaterHex: '#1ee0e8',
    starOpacity: 0.0,
    airTempC: 31,
  },
  {
    // 16:30 Golden Afternoon
    hour: 16.5,
    skyZenithHex: '#316ea8',
    skyMidHex: '#94a6c4',
    skyHorizonHex: '#f8cb92',
    fogHex: '#f1caa0',
    fogDensity: 0.0048,
    sunColorHex: '#ffbe78',
    sunIntensity: 2.05,
    moonIntensity: 0.02,
    hemisphereSkyHex: '#ffdcb4',
    hemisphereGroundHex: '#b89472',
    ambientIntensity: 0.78,
    oceanDeepHex: '#115072',
    oceanShallowHex: '#2ca9a6',
    oceanSpecularHex: '#ffd08e',
    oceanFresnelPower: 3.4,
    foamIntensity: 0.8,
    poolWaterHex: '#2accd4',
    starOpacity: 0.02,
    airTempC: 29,
  },
  {
    // 17:45 Phu Quoc Crimson Sunset
    hour: 17.75,
    skyZenithHex: '#352b5e',
    skyMidHex: '#b34c62',
    skyHorizonHex: '#f6753b',
    fogHex: '#e07a52',
    fogDensity: 0.0046,
    sunColorHex: '#ff964d',
    sunIntensity: 2.15,
    moonIntensity: 0.14,
    hemisphereSkyHex: '#ffb580',
    hemisphereGroundHex: '#8a6850',
    ambientIntensity: 0.72,
    oceanDeepHex: '#183c5e',
    oceanShallowHex: '#2f7a88',
    oceanSpecularHex: '#ff9c4f',
    oceanFresnelPower: 3.7,
    foamIntensity: 0.72,
    poolWaterHex: '#2ee2ec',
    starOpacity: 0.24,
    airTempC: 27,
  },
  {
    // 18:25 Blue Hour Lantern Ignition
    hour: 18.4,
    skyZenithHex: '#14213e',
    skyMidHex: '#323a63',
    skyHorizonHex: '#7d4d5b',
    fogHex: '#2a3752',
    fogDensity: 0.0062,
    sunColorHex: '#d46d54',
    sunIntensity: 0.42,
    moonIntensity: 0.48,
    hemisphereSkyHex: '#5a73a1',
    hemisphereGroundHex: '#2c2926',
    ambientIntensity: 0.44,
    oceanDeepHex: '#0d233d',
    oceanShallowHex: '#1b5064',
    oceanSpecularHex: '#e69d78',
    oceanFresnelPower: 3.8,
    foamIntensity: 0.55,
    poolWaterHex: '#28ebf2',
    starOpacity: 0.65,
    airTempC: 26,
  },
  {
    // 20:30-21:00 Starlit Lanterns (luminous moonlit sapphire tropical night — glowing cyan infinity pools & 2700K lanterns)
    hour: 21.0,
    skyZenithHex: '#0d203d',
    skyMidHex: '#183761',
    skyHorizonHex: '#275078',
    fogHex: '#1b3859',
    fogDensity: 0.0044,
    sunColorHex: '#a8cdf8',
    sunIntensity: 0.25,
    moonIntensity: 1.15,
    hemisphereSkyHex: '#6390c4',
    hemisphereGroundHex: '#3b3024',
    ambientIntensity: 0.56,
    oceanDeepHex: '#0d294a',
    oceanShallowHex: '#1c6982',
    oceanSpecularHex: '#b8dcff',
    oceanFresnelPower: 3.1,
    foamIntensity: 0.56,
    poolWaterHex: '#36f5fb',
    starOpacity: 0.98,
    airTempC: 24,
  },
];

function resolveSolarPhase(hour: number): { phase: CoveSolarPhase; label: BilingualText } {
  if (hour < 8.75) {
    return { phase: 'dawn', label: { en: 'Coral Dawn', vi: 'Bình Minh San Hô' } };
  }
  if (hour < 15.5) {
    return { phase: 'noon', label: { en: 'Turquoise Noon', vi: 'Nắng Ngọc Bích' } };
  }
  if (hour < 17.2) {
    return { phase: 'golden_hour', label: { en: 'Golden Hour', vi: 'Giờ Vàng Bãi Kem' } };
  }
  if (hour < 18.25) {
    return {
      phase: 'crimson_sunset',
      label: { en: 'Phu Quoc Crimson Sunset', vi: 'Hoàng Hôn Đỏ Phú Quốc' },
    };
  }
  if (hour < 19.2) {
    return { phase: 'twilight', label: { en: 'Blue-Hour Lanterns', vi: 'Chạng Vạng Thắp Đèn' } };
  }
  return { phase: 'starlit_lanterns', label: { en: 'Starlit Lanterns', vi: 'Đêm Sao & Đèn Lồng' } };
}

/**
 * Pure deterministic tropical solar & ocean atmosphere engine for Bai Kem Phu Quoc.
 * Smoothly interpolates sky gradients, sun directional arc, ocean Fresnel colors,
 * wave amplitude/frequency, and triggers automatic 2700K underwater infinity-pool
 * + warm villa lantern lighting after 18:15 (18.25h).
 */
export function computePhuQuocAtmosphere(
  rawHour: number,
  breeze: SeaBreezeMode = 'calm'
): PhuQuocAtmosphere {
  const hour = clampNumber(rawHour, COVE_MIN_HOUR, COVE_MAX_HOUR);

  // Locate surrounding keyframes
  let prev = ATMOSPHERE_KEYFRAMES[0];
  let next = ATMOSPHERE_KEYFRAMES[ATMOSPHERE_KEYFRAMES.length - 1];
  for (let i = 0; i < ATMOSPHERE_KEYFRAMES.length - 1; i++) {
    if (hour >= ATMOSPHERE_KEYFRAMES[i].hour && hour <= ATMOSPHERE_KEYFRAMES[i + 1].hour) {
      prev = ATMOSPHERE_KEYFRAMES[i];
      next = ATMOSPHERE_KEYFRAMES[i + 1];
      break;
    }
  }
  const span = Math.max(0.0001, next.hour - prev.hour);
  const t = smoothstep(0, 1, (hour - prev.hour) / span);

  // Tropical solar arc: sunrise ~06:00 (East, +X) -> zenith ~12:30 -> sunset ~18:05 (WSW, -X/+Z)
  const dayProgress = clampNumber((hour - 6.0) / 12.1, 0, 1);
  const sunElevationDeg =
    hour <= 18.25
      ? Number((Math.max(1.5, Math.sin(dayProgress * Math.PI) * 76)).toFixed(2))
      : Number((-Math.min(28, (hour - 18.25) * 10)).toFixed(2));
  const sunAzimuthDeg = Number(lerpNumber(92, 266, dayProgress).toFixed(1));

  // Position sun (or moonlight proxy after twilight) along dramatic Bai Kem west-southwest sea arc
  const arcRadius = 78;
  const elevRad = (Math.max(4.5, sunElevationDeg) * Math.PI) / 180;
  // Map dayProgress 0 -> East (+X, slight +Z), 0.5 -> high overhead slightly south, 1.0 -> WSW (-X, +Z over sea!)
  const sunX = Number((Math.cos(dayProgress * Math.PI) * arcRadius * 0.92).toFixed(2));
  const sunY =
    hour <= 18.35
      ? Number((Math.sin(elevRad) * arcRadius).toFixed(2))
      : Number((26 + Math.sin((hour - 18.35) * 0.6) * 8).toFixed(2)); // Moonlit arc after 18:21
  const sunZ =
    hour <= 18.35
      ? Number((14 + Math.sin(dayProgress * Math.PI * 0.85) * 28 + dayProgress * 22).toFixed(2))
      : Number((34).toFixed(2));

  // Automatic 2700K underwater infinity-pool + warm lantern lighting after 18:15 (18.25h)
  const lanternsActive = hour >= COVE_LANTERN_TRIGGER_HOUR;
  const lanternIntensity = lanternsActive
    ? Number(clampNumber(0.55 + smoothstep(18.25, 19.35, hour) * 0.45, 0, 1).toFixed(3))
    : Number((smoothstep(17.5, 18.25, hour) * 0.22).toFixed(3));

  const poolUnderlightIntensity = lanternsActive
    ? Number(clampNumber(0.72 + smoothstep(18.25, 19.25, hour) * 0.28, 0, 1).toFixed(3))
    : Number((0.24 + smoothstep(17.2, 18.25, hour) * 0.34).toFixed(3));

  // Breeze physics modulation: CALM GLASS SEA vs TROPICAL BREEZE
  const isBreeze = breeze === 'breeze';
  const waveAmplitude = isBreeze ? 0.24 : 0.085;
  const waveFrequency = isBreeze ? 0.52 : 0.34;
  const waveSpeed = isBreeze ? 1.55 : 0.78;
  const catamaranRollAmp = isBreeze ? 0.068 : 0.024;
  const catamaranHeaveAmp = isBreeze ? 0.16 : 0.055;
  const palmSwayAmp = isBreeze ? 0.145 : 0.042;
  const windKnots = isBreeze ? 14 : 4;

  const { phase, label: phaseLabel } = resolveSolarPhase(hour);

  return {
    hour: Number(hour.toFixed(2)),
    timeLabel: formatHourToTimeLabel(hour),
    breeze,
    phase,
    phaseLabel,
    skyZenithHex: lerpHexColor(prev.skyZenithHex, next.skyZenithHex, t),
    skyMidHex: lerpHexColor(prev.skyMidHex, next.skyMidHex, t),
    skyHorizonHex: lerpHexColor(prev.skyHorizonHex, next.skyHorizonHex, t),
    fogHex: lerpHexColor(prev.fogHex, next.fogHex, t),
    fogDensity: Number(lerpNumber(prev.fogDensity, next.fogDensity, t).toFixed(5)),
    sunElevationDeg,
    sunAzimuthDeg,
    sunPosition: { x: sunX, y: sunY, z: sunZ },
    sunColorHex: lerpHexColor(prev.sunColorHex, next.sunColorHex, t),
    sunIntensity: Number(lerpNumber(prev.sunIntensity, next.sunIntensity, t).toFixed(3)),
    moonIntensity: Number(lerpNumber(prev.moonIntensity, next.moonIntensity, t).toFixed(3)),
    hemisphereSkyHex: lerpHexColor(prev.hemisphereSkyHex, next.hemisphereSkyHex, t),
    hemisphereGroundHex: lerpHexColor(prev.hemisphereGroundHex, next.hemisphereGroundHex, t),
    ambientIntensity: Number(lerpNumber(prev.ambientIntensity, next.ambientIntensity, t).toFixed(3)),
    oceanDeepHex: lerpHexColor(prev.oceanDeepHex, next.oceanDeepHex, t),
    oceanShallowHex: lerpHexColor(prev.oceanShallowHex, next.oceanShallowHex, t),
    oceanSpecularHex: lerpHexColor(prev.oceanSpecularHex, next.oceanSpecularHex, t),
    oceanFresnelPower: Number(lerpNumber(prev.oceanFresnelPower, next.oceanFresnelPower, t).toFixed(2)),
    foamIntensity: Number(
      clampNumber(lerpNumber(prev.foamIntensity, next.foamIntensity, t) + (isBreeze ? 0.15 : 0), 0, 1).toFixed(2)
    ),
    waveAmplitude,
    waveFrequency,
    waveSpeed,
    catamaranRollAmp,
    catamaranHeaveAmp,
    palmSwayAmp,
    lanternsActive,
    lanternIntensity,
    lanternColorKelvin: 2700,
    lanternColorHex: '#ffbe6b',
    poolUnderlightIntensity,
    poolWaterHex: lerpHexColor(prev.poolWaterHex, next.poolWaterHex, t),
    starOpacity: Number(lerpNumber(prev.starOpacity, next.starOpacity, t).toFixed(3)),
    airTempC: Math.round(lerpNumber(prev.airTempC, next.airTempC, t)),
    waterTempC: 28,
    windKnots,
  };
}

/**
 * Computes exact target camera pose for COVE ORBIT, INFINITY TERRACE POV, and AERIAL MASTERPLAN.
 * When a villa is selected in COVE ORBIT, the camera subtly glides toward that villa's cove sector
 * while keeping the whole crescent bay, infinity pool, pier & catamaran framed in view.
 */
export function computeCameraPose(params: {
  preset: CoveCameraPreset;
  selectedVilla: PhuQuocVilla3DNode;
  focusSelectedInOrbit?: boolean;
  orbitAzimuthOffsetRad?: number;
  orbitPitchOffsetRad?: number;
  orbitZoomScale?: number;
}): CoveCameraPose {
  const {
    preset,
    selectedVilla,
    focusSelectedInOrbit = false,
    orbitAzimuthOffsetRad = 0,
    orbitPitchOffsetRad = 0,
    orbitZoomScale = 1,
  } = params;

  const zoom = clampNumber(orbitZoomScale, 0.62, 1.48);

  if (preset === 'terrace_pov') {
    const yawDelta = clampNumber(orbitAzimuthOffsetRad, -0.85, 0.85);
    const pitchDelta = clampNumber(orbitPitchOffsetRad, -0.25, 0.28);
    const eye = selectedVilla.terraceEyePosition;
    const baseDx = selectedVilla.terraceLookTarget.x - eye.x;
    const baseDz = selectedVilla.terraceLookTarget.z - eye.z;
    const cosY = Math.cos(yawDelta);
    const sinY = Math.sin(yawDelta);
    const rotDx = baseDx * cosY - baseDz * sinY;
    const rotDz = baseDx * sinY + baseDz * cosY;

    return {
      position: { ...eye },
      target: {
        x: Number((eye.x + rotDx).toFixed(3)),
        y: Number((selectedVilla.terraceLookTarget.y + pitchDelta * 8.5).toFixed(3)),
        z: Number((eye.z + rotDz).toFixed(3)),
      },
      fov: 46,
    };
  }

  if (preset === 'aerial_masterplan') {
    const baseAzimuth = 0.14 + orbitAzimuthOffsetRad;
    const radius = 32 * zoom;
    const height = clampNumber(31 + orbitPitchOffsetRad * 14, 19, 44);
    const target: Vec3 = {
      x: Number(lerpNumber(-1.8, selectedVilla.position.x * 0.45, 0.35).toFixed(3)),
      y: 1.2,
      z: Number(lerpNumber(2.8, selectedVilla.position.z * 0.35 + 2.0, 0.35).toFixed(3)),
    };
    return {
      position: {
        x: Number((target.x + Math.sin(baseAzimuth) * radius * 0.72).toFixed(3)),
        y: Number(height.toFixed(3)),
        z: Number((target.z + Math.cos(baseAzimuth) * radius).toFixed(3)),
      },
      target,
      fov: 44,
    };
  }

  // COVE ORBIT (Default primary showcase framing Bai Kem crescent, turquoise sea, pier, catamaran & all 6 villas)
  if (focusSelectedInOrbit) {
    // Sweeps to a cinematic 3/4 coastal vantage showcasing the clicked villa's infinity pool AND sunset/bay sky
    const focusAzimuth = 0.56 + selectedVilla.yawRad * 0.32 + orbitAzimuthOffsetRad;
    const focusDist = 17.8 * zoom;
    const focusHeight = clampNumber(selectedVilla.position.y + 4.35 + orbitPitchOffsetRad * 10, 3.8, 20);
    const target: Vec3 = {
      x: Number((selectedVilla.position.x * 0.84 - 0.6).toFixed(3)),
      y: Number((selectedVilla.position.y + 1.15).toFixed(3)),
      z: Number((selectedVilla.position.z + 1.4).toFixed(3)),
    };
    return {
      position: {
        x: Number((target.x + Math.sin(focusAzimuth) * focusDist).toFixed(3)),
        y: Number(focusHeight.toFixed(3)),
        z: Number((target.z + Math.cos(focusAzimuth) * focusDist).toFixed(3)),
      },
      target,
      fov: 43,
    };
  }

  const baseAzimuth = 0.26 + orbitAzimuthOffsetRad;
  const radius = 34.5 * zoom;
  const elevY = clampNumber(14.8 + orbitPitchOffsetRad * 12, 5.2, 27);
  const target: Vec3 = {
    x: Number(lerpNumber(-1.8, selectedVilla.position.x * 0.22, 0.35).toFixed(3)),
    y: 2.35,
    z: 3.1,
  };

  return {
    position: {
      x: Number((target.x + Math.sin(baseAzimuth) * radius).toFixed(3)),
      y: Number(elevY.toFixed(3)),
      z: Number((target.z + Math.cos(baseAzimuth) * radius).toFixed(3)),
    },
    target,
    fov: 43,
  };
}

/**
 * Frame-rate independent exponential damping between current and target camera poses.
 */
export function dampCameraPose(
  current: CoveCameraPose,
  target: CoveCameraPose,
  dtSeconds: number,
  lambda = 4.6
): CoveCameraPose {
  const safeDt = clampNumber(dtSeconds, 0, 0.15);
  const alpha = 1 - Math.exp(-lambda * safeDt);
  return {
    position: {
      x: lerpNumber(current.position.x, target.position.x, alpha),
      y: lerpNumber(current.position.y, target.position.y, alpha),
      z: lerpNumber(current.position.z, target.position.z, alpha),
    },
    target: {
      x: lerpNumber(current.target.x, target.target.x, alpha),
      y: lerpNumber(current.target.y, target.target.y, alpha),
      z: lerpNumber(current.target.z, target.target.z, alpha),
    },
    fov: lerpNumber(current.fov, target.fov, alpha),
  };
}

/**
 * Deterministic Gerstner-inspired multi-harmonic ocean wave displacement at (x, z, t).
 */
export function computeOceanWaveHeight(
  x: number,
  z: number,
  timeSec: number,
  atmosphere: Pick<PhuQuocAtmosphere, 'waveAmplitude' | 'waveFrequency' | 'waveSpeed'>
): number {
  const { waveAmplitude, waveFrequency, waveSpeed } = atmosphere;
  const w1 = Math.sin(x * waveFrequency * 0.85 + z * waveFrequency * 0.65 + timeSec * waveSpeed);
  const w2 = Math.cos(x * waveFrequency * 0.45 - z * waveFrequency * 1.15 + timeSec * waveSpeed * 1.25);
  const w3 = Math.sin((x - z) * waveFrequency * 0.72 - timeSec * waveSpeed * 0.85);
  return Number(((w1 * 0.5 + w2 * 0.32 + w3 * 0.18) * waveAmplitude).toFixed(4));
}

/**
 * Gently bobbing 52ft white twin-hull catamaran kinematics moored off the over-water coral pier.
 */
export function computeCatamaranKinematics(
  timeSec: number,
  atmosphere: Pick<
    PhuQuocAtmosphere,
    'waveAmplitude' | 'waveFrequency' | 'waveSpeed' | 'catamaranRollAmp' | 'catamaranHeaveAmp'
  >
): CatamaranKinematics {
  const heave =
    computeOceanWaveHeight(CATAMARAN_MOORING.baseX, CATAMARAN_MOORING.baseZ, timeSec, atmosphere) * 0.75 +
    Math.sin(timeSec * atmosphere.waveSpeed * 0.9) * atmosphere.catamaranHeaveAmp;
  const rollRad = Math.sin(timeSec * atmosphere.waveSpeed * 1.05 + 0.6) * atmosphere.catamaranRollAmp;
  const pitchRad =
    Math.cos(timeSec * atmosphere.waveSpeed * 0.82) * atmosphere.catamaranRollAmp * 0.65;
  const yawDrift = Math.sin(timeSec * 0.28) * 0.06;

  return {
    x: Number((CATAMARAN_MOORING.baseX + Math.sin(timeSec * 0.24) * 0.14).toFixed(3)),
    y: Number((0.16 + heave).toFixed(3)),
    z: Number((CATAMARAN_MOORING.baseZ + Math.cos(timeSec * 0.21) * 0.12).toFixed(3)),
    pitchRad: Number(pitchRad.toFixed(4)),
    rollRad: Number(rollRad.toFixed(4)),
    yawRad: Number((CATAMARAN_MOORING.baseYawRad + yawDrift).toFixed(4)),
  };
}

/**
 * Live estate-wide direct-booking yield summary for the Hero 3D HUD.
 */
export function computeEstateYieldSummary(villas: PhuQuocVilla3DNode[]): EstateCoveYieldSummary {
  const totalVillas = villas.length;
  if (totalVillas === 0) {
    return {
      totalVillas: 0,
      availableCount: 0,
      locked409Count: 0,
      vipHoldCount: 0,
      avgSightlineScore: 0,
      averageDirectRateVnd: 0,
      averageDirectRateUsd: 0,
      estateRevParVnd: 0,
      estateRevParUsd: 0,
      nightlyOtaSavingsVnd: 0,
      nightlyOtaSavingsUsd: 0,
      monthlyOtaSavingsVnd: 0,
    };
  }

  let availableCount = 0;
  let locked409Count = 0;
  let vipHoldCount = 0;
  let sightlineSum = 0;
  let directRateSum = 0;
  let revParSum = 0;
  let nightlySavingsSum = 0;

  for (const v of villas) {
    if (v.occupancyStatus === 'Available') availableCount++;
    else if (v.occupancyStatus === 'Locked 409') locked409Count++;
    else vipHoldCount++;

    sightlineSum += v.sightlineScore;
    directRateSum += v.directRateVnd;
    revParSum += v.nightlyRevParVnd;
    nightlySavingsSum += v.otaSavingsPerNightVnd;
  }

  const averageDirectRateVnd = Math.round(directRateSum / totalVillas);
  const estateRevParVnd = Math.round(revParSum / totalVillas);

  return {
    totalVillas,
    availableCount,
    locked409Count,
    vipHoldCount,
    avgSightlineScore: Math.round(sightlineSum / totalVillas),
    averageDirectRateVnd,
    averageDirectRateUsd: vndToUsd(averageDirectRateVnd),
    estateRevParVnd,
    estateRevParUsd: vndToUsd(estateRevParVnd),
    nightlyOtaSavingsVnd: nightlySavingsSum,
    nightlyOtaSavingsUsd: vndToUsd(nightlySavingsSum),
    monthlyOtaSavingsVnd: nightlySavingsSum * 30,
  };
}
