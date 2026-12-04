import {
  COASTAL_LANDMARKS,
  COVE_SIGHTLINE_OBSTACLES,
} from '../data/villas18';
import type {
  SightlineEvaluation,
  SkylineAabbObstacle,
  Vec3Tuple,
} from '../graphics/spatialToolsOverlay';
import type {
  CoastalLandmarkId,
  ResortSeasonId,
  VillaInventoryItem,
} from '../types/resortContract';

function intersectRayAabbLocal(
  origin: Vec3Tuple,
  dir: Vec3Tuple,
  maxDist: number,
  boxMin: Vec3Tuple,
  boxMax: Vec3Tuple,
): number | null {
  let tMin = 0.001;
  let tMax = maxDist;
  for (let axis = 0; axis < 3; axis++) {
    const o = origin[axis];
    const d = dir[axis];
    const bMin = boxMin[axis];
    const bMax = boxMax[axis];
    if (Math.abs(d) < 1e-8) {
      if (o < bMin || o > bMax) return null;
    } else {
      const invD = 1 / d;
      let t1 = (bMin - o) * invD;
      let t2 = (bMax - o) * invD;
      if (t1 > t2) {
        const tmp = t1;
        t1 = t2;
        t2 = tmp;
      }
      tMin = Math.max(tMin, t1);
      tMax = Math.min(tMax, t2);
      if (tMin > tMax) return null;
    }
  }
  return tMin;
}

function evaluateRayAabbSightline(
  origin: Vec3Tuple,
  target: Vec3Tuple,
  obstacles: readonly SkylineAabbObstacle[],
  ignoreObstacleId?: string,
): SightlineEvaluation {
  const dx = target[0] - origin[0];
  const dy = target[1] - origin[1];
  const dz = target[2] - origin[2];
  const distanceMeters = Math.hypot(dx, dy, dz);
  const invLen = distanceMeters > 1e-6 ? 1 / distanceMeters : 0;
  const dir: Vec3Tuple = [dx * invLen, dy * invLen, dz * invLen];
  const horizDist = Math.hypot(dx, dz);
  const elevationDeg = (Math.atan2(dy, Math.max(horizDist, 1e-6)) * 180) / Math.PI;
  const azimuthRaw = (Math.atan2(dx, -dz) * 180) / Math.PI;
  const azimuthDeg = (azimuthRaw + 360) % 360;

  let nearestHit = Infinity;
  let blocker: SkylineAabbObstacle | null = null;
  let partialHit = false;

  for (const obs of obstacles) {
    if (ignoreObstacleId && obs.id === ignoreObstacleId) continue;
    const centerHit = intersectRayAabbLocal(origin, dir, distanceMeters, obs.min, obs.max);
    if (centerHit !== null && centerHit < nearestHit) {
      nearestHit = centerHit;
      blocker = obs;
    } else {
      const perpX = -dir[2] * 2.5;
      const perpZ = dir[0] * 2.5;
      const leftHit = intersectRayAabbLocal(
        [origin[0] + perpX, origin[1], origin[2] + perpZ],
        dir,
        distanceMeters,
        obs.min,
        obs.max,
      );
      const rightHit = intersectRayAabbLocal(
        [origin[0] - perpX, origin[1], origin[2] - perpZ],
        dir,
        distanceMeters,
        obs.min,
        obs.max,
      );
      if (leftHit !== null || rightHit !== null) partialHit = true;
    }
  }

  if (blocker) {
    return {
      status: 'OBSTRUCTED',
      distanceMeters,
      azimuthDeg,
      elevationDeg,
      blockingObstacleId: blocker.id,
      blockingObstacleName: blocker.name,
      clearanceRatio: distanceMeters > 0 ? Math.min(1, nearestHit / distanceMeters) : 0,
    };
  }
  return {
    status: partialHit ? 'PARTIAL' : 'CLEAR',
    distanceMeters,
    azimuthDeg,
    elevationDeg,
    blockingObstacleId: null,
    blockingObstacleName: null,
    clearanceRatio: partialHit ? 0.72 : 1.0,
  };
}

const PHU_QUOC_LAT_DEG = 10.04;

const SEASON_DECLINATION_DEG: Readonly<Record<ResortSeasonId, number>> = {
  vernal: 0.0,
  summer: 23.44,
  autumnal: -2.0,
  winter: -23.44,
};

export interface PhuQuocSolarState {
  readonly localHour: number;
  readonly season: ResortSeasonId;
  readonly solarAltitudeDeg: number;
  readonly solarAzimuthDeg: number;
  readonly directSunHit: boolean;
  readonly exteriorFacadeIrradianceWm2: number;
  readonly interiorSolarGainWm2: number;
  readonly uvIndex: number;
}

/**
 * Physically deterministic solar geometry for Bai Kem, Phu Quoc (10.04 deg N)
 * mirrored identically in .NET 10 Aurelia.Domain and golden_vectors.json.
 */
export function computePhuQuocSolarState(
  localHour: number,
  season: ResortSeasonId,
  facadeAzimuthDeg: number,
): PhuQuocSolarState {
  const declRad = (SEASON_DECLINATION_DEG[season] * Math.PI) / 180;
  const latRad = (PHU_QUOC_LAT_DEG * Math.PI) / 180;
  // Local solar noon at Phu Quoc (104.03 deg E in UTC+7 zone) is 12:04 -> 12.07h
  const hourAngleRad = ((localHour - 12.07) * 15 * Math.PI) / 180;

  const sinAlt = Math.max(
    -1,
    Math.min(
      1,
      Math.sin(latRad) * Math.sin(declRad) +
        Math.cos(latRad) * Math.cos(declRad) * Math.cos(hourAngleRad),
    ),
  );
  const altRad = Math.asin(sinAlt);
  const solarAltitudeDeg = Number(((altRad * 180) / Math.PI).toFixed(2));

  const cosAlt = Math.max(Math.cos(altRad), 1e-4);
  const cosAz = Math.max(
    -1,
    Math.min(
      1,
      (Math.sin(declRad) - Math.sin(latRad) * sinAlt) / (Math.cos(latRad) * cosAlt),
    ),
  );
  let solarAzimuthDeg = (Math.acos(cosAz) * 180) / Math.PI;
  if (hourAngleRad > 0) {
    solarAzimuthDeg = 360 - solarAzimuthDeg;
  }
  solarAzimuthDeg = Number(solarAzimuthDeg.toFixed(1));

  const azDiffDeg = Math.abs((((solarAzimuthDeg - facadeAzimuthDeg + 540) % 360) - 180));
  const directSunHit = solarAltitudeDeg > 1.5 && azDiffDeg < 88;

  let exteriorFacadeIrradianceWm2 = 0;
  let interiorSolarGainWm2 = 0;
  let uvIndex = 0;

  if (solarAltitudeDeg > 0) {
    const airMass = 1 / (Math.sin(altRad) + 0.15 * Math.pow(solarAltitudeDeg + 3.885, -1.253));
    const dni = 960 * Math.pow(0.72, Math.pow(Math.min(airMass, 12), 0.678));
    const incidenceCos = directSunHit
      ? Math.max(0, Math.cos(altRad) * Math.cos((azDiffDeg * Math.PI) / 180))
      : 0;
    const diffuse = 95 * Math.sin(altRad);
    exteriorFacadeIrradianceWm2 = Math.round(dni * incidenceCos + diffuse);
    // Triple-louver teak overhang + SHGC 0.28 Low-E coastal glazing
    interiorSolarGainWm2 = Math.round(exteriorFacadeIrradianceWm2 * 0.24);
    uvIndex = Number((11.4 * Math.pow(Math.sin(altRad), 1.25)).toFixed(1));
  }

  return {
    localHour: Number(localHour.toFixed(2)),
    season,
    solarAltitudeDeg,
    solarAzimuthDeg,
    directSunHit,
    exteriorFacadeIrradianceWm2,
    interiorSolarGainWm2,
    uvIndex,
  };
}

export interface CoastalMicroclimateTelemetry {
  readonly villaCode: string;
  readonly elevationM: number;
  readonly tideHeightM: number;
  readonly tidePhase: 'RISING' | 'HIGH' | 'FALLING' | 'LOW';
  readonly significantWaveHeightM: number;
  readonly wavePeriodSec: number;
  readonly seaSurfaceTempC: number;
  readonly airTempC: number;
  readonly coastalWindMs: number;
  readonly exteriorSurfDb: number;
  readonly interiorSanctuaryDb: number;
  readonly uvIndex: number;
  readonly solarAltitudeDeg: number;
  readonly solarAzimuthDeg: number;
}

/**
 * Physically coherent Bai Kem microclimate, semidiurnal tide, ocean wave,
 * coastal wind shear, and elevation surf-acoustic sanctuary model.
 * Invariants verified identically in Vitest & .NET 10 xUnit:
 *  - exteriorSurfDb decreases monotonically with elevationM (36m quieter than 4m)
 *  - coastalWindMs increases monotonically with elevationM (power-law shear z^0.24)
 *  - breeze mode strictly elevates coastalWindMs and significantWaveHeightM vs calm
 */
export function computeCoastalMicroclimate(
  villa: VillaInventoryItem,
  hours: number,
  season: ResortSeasonId,
  breeze: 'calm' | 'breeze',
): CoastalMicroclimateTelemetry {
  const solar = computePhuQuocSolarState(hours, season, villa.sunsetAzimuthDeg);

  // Gulf of Thailand mixed semidiurnal tide model (M2 12.42h + diurnal K1 23.93h)
  const omegaM2 = (2 * Math.PI) / 12.42;
  const omegaK1 = (2 * Math.PI) / 23.93;
  const tideRaw = 0.88 + 0.42 * Math.sin(omegaM2 * hours - 0.65) + 0.18 * Math.cos(omegaK1 * hours - 1.2);
  const tideSlope =
    0.42 * omegaM2 * Math.cos(omegaM2 * hours - 0.65) -
    0.18 * omegaK1 * Math.sin(omegaK1 * hours - 1.2);
  const tideHeightM = Number(tideRaw.toFixed(2));
  const tidePhase: CoastalMicroclimateTelemetry['tidePhase'] =
    tideHeightM >= 1.22
      ? 'HIGH'
      : tideHeightM <= 0.56
        ? 'LOW'
        : tideSlope >= 0
          ? 'RISING'
          : 'FALLING';

  // Significant wave height & period modulated by sheltered Bai Kem bay + breeze
  const significantWaveHeightM = Number((breeze === 'breeze' ? 0.68 : 0.24).toFixed(2));
  const wavePeriodSec = Number((breeze === 'breeze' ? 6.4 : 4.8).toFixed(1));

  // Power-law coastal wind shear v(z) = v10 * (z / 10)^0.24
  const v10 = breeze === 'breeze' ? 6.2 : 2.6;
  const zClamped = Math.max(2, villa.elevationM);
  const coastalWindMs = Number((v10 * Math.pow(zClamped / 10, 0.24)).toFixed(2));

  // Acoustic surf decay with elevation ASL: base 58.5 dB at 4m beach -> drops with log10(elev)
  const breezeNoiseBump = breeze === 'breeze' ? 4.8 : 0.0;
  const lagoonShielding = villa.viewType === 'lagoon' ? -3.4 : 0.0;
  const exteriorSurfDb = Number(
    (
      58.5 +
      breezeNoiseBump +
      lagoonShielding -
      11.2 * Math.log10(Math.max(4, villa.elevationM) / 4)
    ).toFixed(1),
  );
  // Indochine acoustic teak doors + double-glazed Low-E sanctuary enclosure (36 dB STC)
  const interiorSanctuaryDb = Number(Math.max(21.0, exteriorSurfDb - 34.0).toFixed(1));

  // Sea surface & ambient air temperature (environmental lapse -0.0065 C/m + diurnal curve)
  const seaSurfaceTempC = season === 'summer' ? 29.8 : season === 'winter' ? 27.6 : 28.9;
  const diurnalTemp = 26.2 + 4.4 * Math.max(0, Math.sin(((hours - 6.5) / 12.5) * Math.PI));
  const airTempC = Number((diurnalTemp - villa.elevationM * 0.018).toFixed(1));

  return {
    villaCode: villa.code,
    elevationM: villa.elevationM,
    tideHeightM,
    tidePhase,
    significantWaveHeightM,
    wavePeriodSec,
    seaSurfaceTempC,
    airTempC,
    coastalWindMs,
    exteriorSurfDb,
    interiorSanctuaryDb,
    uvIndex: solar.uvIndex,
    solarAltitudeDeg: solar.solarAltitudeDeg,
    solarAzimuthDeg: solar.solarAzimuthDeg,
  };
}

export interface VillaLandmarkProbeResult {
  readonly landmarkId: Exclude<CoastalLandmarkId, 'ALL' | null>;
  readonly nameEn: string;
  readonly nameVi: string;
  readonly originWorld: Vec3Tuple;
  readonly targetWorld: Vec3Tuple;
  readonly evaluation: SightlineEvaluation;
}

export interface VillaSightlineSummary {
  readonly villaCode: string;
  readonly clearCount: number;
  readonly totalCount: number;
  readonly clearancePct: number;
  readonly probes: readonly VillaLandmarkProbeResult[];
}

export function getVillaTerraceOrigin(villa: VillaInventoryItem): Vec3Tuple {
  const yawRad = (villa.yawDeg * Math.PI) / 180;
  const fwdX = Math.sin(yawRad);
  const fwdZ = Math.cos(yawRad);
  const offset = villa.pavilionDims.depth * 0.5 + 1.6;
  return [
    Number((villa.worldPos[0] + fwdX * offset).toFixed(2)),
    Number((villa.worldPos[1] + 2.0).toFixed(2)),
    Number((villa.worldPos[2] + fwdZ * offset).toFixed(2)),
  ];
}

export function probeCoastalSightlinesForVilla(villa: VillaInventoryItem): VillaSightlineSummary {
  const origin = getVillaTerraceOrigin(villa);
  const selfObsId = `obs-villa-${villa.code}`;

  const probes: VillaLandmarkProbeResult[] = COASTAL_LANDMARKS.map((lm) => ({
    landmarkId: lm.id,
    nameEn: lm.nameEn,
    nameVi: lm.nameVi,
    originWorld: origin,
    targetWorld: lm.worldPos,
    evaluation: evaluateRayAabbSightline(origin, lm.worldPos, COVE_SIGHTLINE_OBSTACLES, selfObsId),
  }));

  const clearCount = probes.filter((p) => p.evaluation.status === 'CLEAR').length;
  const clearancePct = Math.round(
    (probes.reduce((acc, p) => acc + p.evaluation.clearanceRatio, 0) / probes.length) * 100,
  );

  return {
    villaCode: villa.code,
    clearCount,
    totalCount: probes.length,
    clearancePct,
    probes,
  };
}
