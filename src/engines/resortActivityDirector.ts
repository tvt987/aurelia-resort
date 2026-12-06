export type ResortLivingPhaseId =
  | 'yacht-arrival'
  | 'vip-welcome'
  | 'infinity-pool'
  | 'lantern-gala';

export interface LivingCameraFocusPose {
  readonly position: readonly [number, number, number];
  readonly target: readonly [number, number, number];
  readonly fov: number;
}

export interface ResortLivingPhaseSpec {
  readonly id: ResortLivingPhaseId;
  readonly stepNumber: 1 | 2 | 3 | 4;
  readonly labelEn: string;
  readonly labelVi: string;
  readonly captionEn: string;
  readonly captionVi: string;
  readonly durationSec: number;
  readonly suggestedHour: number | null;
  readonly cameraFocus: LivingCameraFocusPose | null;
}

export const RESORT_LIVING_PHASES: readonly ResortLivingPhaseSpec[] = [
  {
    id: 'yacht-arrival',
    stepNumber: 1,
    labelEn: 'Yacht Arrival',
    labelVi: 'Du Thuyền Cập Bến',
    captionEn: '88ft superyacht cruising into Bai Kem pier with wake ripples',
    captionVi: 'Du thuyền 88ft tiến vào cầu tàu Bãi Kem tạo sóng rẽ nước',
    durationSec: 11.0,
    suggestedHour: 10.5,
    cameraFocus: null,
  },
  {
    id: 'vip-welcome',
    stepNumber: 2,
    labelEn: 'VIP Welcome',
    labelVi: 'Đón Khách Bến Tàu',
    captionEn: 'Superyacht berthed at pier · Concierge greets arriving VIP couple',
    captionVi: 'Du thuyền cập bến · Quản gia đón đôi khách VIP dọc cầu tàu gỗ',
    durationSec: 11.0,
    suggestedHour: 10.5,
    cameraFocus: {
      position: [21.2, 6.4, 33.4],
      target: [10.8, 1.5, 19.6],
      fov: 44,
    },
  },
  {
    id: 'infinity-pool',
    stepNumber: 3,
    labelEn: 'Infinity Pool',
    labelVi: 'Thư Giãn Hồ Bơi',
    captionEn: 'Guests unwind at infinity pool cabanas while seaplane glides past',
    captionVi: 'Thư giãn chòi hồ bơi vô cực khi thủy phi cơ lướt qua vịnh',
    durationSec: 11.0,
    suggestedHour: 15.75,
    cameraFocus: {
      position: [25.6, 5.8, 23.4],
      target: [16.8, 1.75, 14.0],
      fov: 43,
    },
  },
  {
    id: 'lantern-gala',
    stepNumber: 4,
    labelEn: 'Lantern Gala',
    labelVi: 'Đêm Hoa Đăng',
    captionEn: 'Golden sky & water lanterns rise above the pier & ocean villas',
    captionVi: 'Hoa đăng vàng rực bay lên trên cầu tàu gỗ & biệt thự vịnh biển',
    durationSec: 12.0,
    suggestedHour: 19.35,
    cameraFocus: {
      position: [24.2, 9.6, 33.4],
      target: [10.2, 3.0, 15.6],
      fov: 44,
    },
  },
] as const;

export const DEFAULT_LIVING_PHASE: ResortLivingPhaseId = 'yacht-arrival';

export interface ResortActivityDirectorState {
  readonly activePhase: ResortLivingPhaseId;
  readonly autoCycle: boolean;
  readonly phaseElapsedSec: number;
  readonly totalElapsedSec: number;
  readonly cameraOverrideActive: boolean;
  readonly transitionCount: number;
}

export interface SuperyachtChoreographyPose {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yawRad: number;
  readonly pitchRad: number;
  readonly rollRad: number;
  readonly wakeIntensity: number;
  readonly cabinGlowIntensity: number;
  readonly gangwayExtension: number;
  readonly speedFactor: number;
}

export interface SeaplaneChoreographyPose {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yawRad: number;
  readonly pitchRad: number;
  readonly bankRad: number;
  readonly propSpinRad: number;
  readonly passProgress: number;
}

export interface ConciergeChoreographyPose {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yawRad: number;
  readonly bowPitchRad: number;
  readonly rightArmWaveRad: number;
  readonly leftArmGestureRad: number;
  readonly headNodRad: number;
  readonly headTurnRad: number;
  readonly breatheScaleY: number;
}

export interface WalkingGuestPose {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yawRad: number;
  readonly stridePhaseRad: number;
  readonly strideAmplitude: number;
  readonly walkBobY: number;
  readonly headTurnRad: number;
  readonly waveArmRad: number;
}

export interface PoolsideGuestsPose {
  readonly cabanaGuestDrinkLiftRad: number;
  readonly cabanaGuestHeadTurnRad: number;
  readonly cabanaGuest2ReadNodRad: number;
  readonly wadingGuestKickRad: number;
  readonly wadingGuestWaveRad: number;
  readonly butlerTraySwayRad: number;
  readonly butlerBowRad: number;
  readonly poolRipplePhase: number;
}

export interface LanternGalaPose {
  readonly intensity01: number;
  readonly skyLanternRiseFactor: number;
  readonly emissiveIntensity: number;
  readonly haloOpacity: number;
  readonly driftPhaseSec: number;
}

export interface LivingResortChoreography {
  readonly phaseId: ResortLivingPhaseId;
  readonly yacht: SuperyachtChoreographyPose;
  readonly seaplane: SeaplaneChoreographyPose;
  readonly concierge: ConciergeChoreographyPose;
  readonly vipMale: WalkingGuestPose;
  readonly vipFemale: WalkingGuestPose;
  readonly poolside: PoolsideGuestsPose;
  readonly lanterns: LanternGalaPose;
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function clampDt(rawDtSec: number, maxDt = 0.05): number {
  if (!Number.isFinite(rawDtSec) || rawDtSec <= 0) return 0;
  return rawDtSec > maxDt ? maxDt : rawDtSec;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp01(t);
}

function smoothstep01(t: number): number {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
}

export function getLivingPhaseSpec(phaseId: ResortLivingPhaseId): ResortLivingPhaseSpec {
  return (
    RESORT_LIVING_PHASES.find((p) => p.id === phaseId) ?? RESORT_LIVING_PHASES[0]
  );
}

export function getNextLivingPhaseId(current: ResortLivingPhaseId): ResortLivingPhaseId {
  const idx = RESORT_LIVING_PHASES.findIndex((p) => p.id === current);
  if (idx < 0) return RESORT_LIVING_PHASES[0].id;
  return RESORT_LIVING_PHASES[(idx + 1) % RESORT_LIVING_PHASES.length].id;
}

export function createInitialDirectorState(
  initialPhase: ResortLivingPhaseId = DEFAULT_LIVING_PHASE,
  autoCycle = false,
): ResortActivityDirectorState {
  return {
    activePhase: initialPhase,
    autoCycle,
    phaseElapsedSec: 0,
    totalElapsedSec: 0,
    cameraOverrideActive: initialPhase !== 'yacht-arrival',
    transitionCount: 0,
  };
}

export function selectLivingPhase(
  state: ResortActivityDirectorState,
  phaseId: ResortLivingPhaseId,
  activateCameraFocus = true,
): ResortActivityDirectorState {
  const changed = state.activePhase !== phaseId;
  return {
    ...state,
    activePhase: phaseId,
    phaseElapsedSec: changed ? 0 : state.phaseElapsedSec,
    cameraOverrideActive: activateCameraFocus && getLivingPhaseSpec(phaseId).cameraFocus !== null,
    transitionCount: changed ? state.transitionCount + 1 : state.transitionCount,
  };
}

export function toggleAutoCycle(
  state: ResortActivityDirectorState,
): ResortActivityDirectorState {
  return {
    ...state,
    autoCycle: !state.autoCycle,
  };
}

export function stepNextLivingPhase(
  state: ResortActivityDirectorState,
  activateCameraFocus = true,
): ResortActivityDirectorState {
  const nextId = getNextLivingPhaseId(state.activePhase);
  return selectLivingPhase(state, nextId, activateCameraFocus);
}

export function releaseLivingCameraOverride(
  state: ResortActivityDirectorState,
): ResortActivityDirectorState {
  if (!state.cameraOverrideActive) return state;
  return {
    ...state,
    cameraOverrideActive: false,
  };
}

export function advanceDirectorState(
  state: ResortActivityDirectorState,
  rawDtSec: number,
): ResortActivityDirectorState {
  const dt = clampDt(rawDtSec, 0.05);
  if (dt <= 0) return state;

  const nextTotal = state.totalElapsedSec + dt;
  const nextPhaseElapsed = state.phaseElapsedSec + dt;
  const spec = getLivingPhaseSpec(state.activePhase);

  if (state.autoCycle && nextPhaseElapsed >= spec.durationSec) {
    const nextPhase = getNextLivingPhaseId(state.activePhase);
    const nextSpec = getLivingPhaseSpec(nextPhase);
    return {
      activePhase: nextPhase,
      autoCycle: state.autoCycle,
      phaseElapsedSec: nextPhaseElapsed - spec.durationSec,
      totalElapsedSec: nextTotal,
      cameraOverrideActive: nextSpec.cameraFocus !== null,
      transitionCount: state.transitionCount + 1,
    };
  }

  return {
    ...state,
    phaseElapsedSec: nextPhaseElapsed,
    totalElapsedSec: nextTotal,
  };
}

/**
 * Evaluates a point along the wooden pier boardwalk centerline from the T-head
 * gangway landing (u=0) through the mid-jetty toward the Beach Club / shore villas (u=1).
 * Strictly aligned with `buildBeachClubAndPier` deck segments (top surface y = 0.85).
 */
export function samplePierWalkwayPoint(u: number): {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yawRad: number;
} {
  const t = clamp01(u);
  const waypoints: ReadonlyArray<readonly [number, number]> = [
    [11.35, 20.15], // West T-head gangway landing beside berthed superyacht
    [12.75, 19.75], // Crossing T-head deck toward welcoming Head Concierge (3/4 front to camera!)
    [12.68, 18.45], // Turning onto main timber pier walkway
    [12.42, 16.2],  // Outer boardwalk segment centerline
    [11.75, 13.6],  // Passing Beach Club pavilion terrace
    [10.85, 9.2],   // Shoreline garden approach
  ];

  const scaled = t * (waypoints.length - 1);
  const idx = Math.min(waypoints.length - 2, Math.floor(scaled));
  const localT = scaled - idx;
  const p0 = waypoints[idx];
  const p1 = waypoints[idx + 1];
  const x = p0[0] + (p1[0] - p0[0]) * localT;
  const z = p0[1] + (p1[1] - p0[1]) * localT;
  const dx = p1[0] - p0[0];
  const dz = p1[1] - p0[1];
  // Three.js +Z forward convention: atan2(dx, dz) rotates local +Z to face direction (dx, dz)
  const yawRad = Math.atan2(dx, dz);
  return { x, y: 0.85, z, yawRad };
}

/**
 * Pure deterministic Living Resort choreography solver driving:
 * 1. Sculpted 88ft Superyacht (lagoon approach -> T-head berth -> gala glow)
 * 2. Coastal Amphibious Seaplane (horizon glide -> scenic cove flypast)
 * 3. Head Concierge on wooden pier (waving -> welcoming bow -> host stance)
 * 4. VIP Couple walking down the wooden pier toward the Beach Club & villas
 * 5. Infinity Pool Cabana guests & butler
 * 6. 36 Floating Golden Sky & Water Lanterns
 */
export function evaluateLivingResortChoreography(
  state: ResortActivityDirectorState,
  seaBreeze: 'calm' | 'breeze' = 'calm',
  nightFactor = 0,
): LivingResortChoreography {
  const t = state.totalElapsedSec;
  const pSec = state.phaseElapsedSec;
  const phase = state.activePhase;
  const breezeAmp = seaBreeze === 'breeze' ? 1.55 : 1.0;

  // --- 1. Luxury Superyacht Kinematics ---
  // Berthed cleanly alongside the west-seaward face of the T-head pier (x=13.0, z=19.75)
  // so 100% of the 88ft hull, teak foredeck, bow sunpad & boarding gangway stay completely unclipped!
  const berthX = 9.85;
  const berthZ = 22.55;
  const berthYaw = -Math.PI * 0.5 + 0.14; // Sleek hull parallel to T-head, bow pointing ENE toward pier

  let yachtX = berthX;
  let yachtZ = berthZ;
  let yachtYaw = berthYaw;
  let wakeIntensity = 0.24;
  let gangwayExtension = 0.0;
  let speedFactor = 0.0;

  if (phase === 'yacht-arrival') {
    // Graceful approach glide RIGHT THROUGH the foreground-center turquoise bay toward the timber pier!
    const cycleT = (pSec % 10.5) / 10.5;
    const u = smoothstep01(clamp01(0.18 + cycleT * 0.82));
    const startX = 1.2;
    const startZ = 23.45;
    const ctrlX = 5.4;
    const ctrlZ = 23.0;
    const endX = 9.65;
    const endZ = 22.65;
    const inv = 1 - u;
    yachtX = inv * inv * startX + 2 * inv * u * ctrlX + u * u * endX;
    yachtZ = inv * inv * startZ + 2 * inv * u * ctrlZ + u * u * endZ;

    // Analytical quadratic Bezier tangent for true hydrodynamic heading
    const dxdU = 2 * inv * (ctrlX - startX) + 2 * u * (endX - ctrlX);
    const dzdU = 2 * inv * (ctrlZ - startZ) + 2 * u * (endZ - ctrlZ);
    // Yacht bow points along local -Z, so yaw = atan2(-dx, -dz) aligns bow with travel vector
    const approachYaw = Math.atan2(-dxdU, -dzdU);
    yachtYaw = lerp(approachYaw, berthYaw, smoothstep01((u - 0.72) / 0.28));
    wakeIntensity = lerp(1.0, 0.42, smoothstep01((u - 0.78) / 0.22));
    speedFactor = 1.0 - smoothstep01((u - 0.8) / 0.2) * 0.7;
    gangwayExtension = 0.0;
  } else if (phase === 'vip-welcome') {
    yachtX = berthX;
    yachtZ = berthZ;
    yachtYaw = berthYaw;
    wakeIntensity = 0.28;
    speedFactor = 0.08;
    gangwayExtension = 1.0;
  } else if (phase === 'infinity-pool') {
    yachtX = berthX;
    yachtZ = berthZ;
    yachtYaw = berthYaw;
    wakeIntensity = 0.22;
    speedFactor = 0.05;
    gangwayExtension = 0.6;
  } else {
    // lantern-gala
    yachtX = berthX;
    yachtZ = berthZ;
    yachtYaw = berthYaw;
    wakeIntensity = 0.25;
    speedFactor = 0.05;
    gangwayExtension = 0.85;
  }

  const yachtBobY = 0.05 + Math.sin(t * 1.45 + 0.4) * 0.055 * breezeAmp;
  const yachtPitch =
    Math.sin(t * 1.25) * 0.018 * breezeAmp - speedFactor * 0.022;
  const yachtRoll = Math.cos(t * 1.38 + 0.5) * 0.024 * breezeAmp;
  const cabinGlowIntensity =
    phase === 'lantern-gala'
      ? 2.35
      : 0.48 + clamp01(nightFactor) * 1.75 + (phase === 'vip-welcome' ? 0.35 : 0);

  // --- 2. Coastal Amphibious Seaplane Kinematics ---
  // In Phase 3 (Infinity Pool), swoops closer across the sunny bay; otherwise scenic coastal glide
  const isFlypast = phase === 'infinity-pool';
  const planeCycleSec = isFlypast ? 13.0 : 18.0;
  // Offset initial phase so the seaplane is cleanly framed in the upper cove sky on frame 1!
  const rawPass = ((t + (isFlypast ? 2.4 : 4.2)) % planeCycleSec) / planeCycleSec;
  const planeX = isFlypast
    ? lerp(-24.0, 26.0, rawPass)
    : lerp(-26.0, 24.0, rawPass);
  const planeZ = isFlypast
    ? 6.5 + Math.sin(rawPass * Math.PI) * 7.5
    : 13.5 + Math.sin(rawPass * Math.PI) * 9.0;
  const planeY = isFlypast
    ? 8.4 + Math.sin(rawPass * Math.PI * 2) * 0.55
    : 11.4 + Math.sin(rawPass * Math.PI) * 0.7;

  const dPlaneX = isFlypast ? 50.0 / planeCycleSec : 50.0 / planeCycleSec;
  const dPlaneZ =
    (isFlypast ? 7.5 : 9.0) * Math.PI * Math.cos(rawPass * Math.PI) / planeCycleSec;
  // Seaplane nose points along local +Z -> yaw = atan2(dx, dz)
  const planeYaw = Math.atan2(dPlaneX, dPlaneZ);
  const planeBank = -Math.cos(rawPass * Math.PI) * (isFlypast ? 0.24 : 0.14);
  const planePitch = -Math.cos(rawPass * Math.PI * 2) * 0.04;

  // --- 3. Head Concierge on Wooden T-Head Pier ---
  const conciergeX = 14.45;
  const conciergeY = 0.85;
  const conciergeZ = 19.35;

  let conciergeYaw = -0.15; // Open sunlit 3/4 view toward incoming yacht & camera
  let bowPitchRad = 0.0;
  let rightArmWaveRad = -2.55 + Math.sin(t * 4.4) * 0.24;
  let leftArmGestureRad = -0.18;
  let headNodRad = Math.sin(t * 2.1) * 0.05;
  let headTurnRad = -0.18 + Math.sin(t * 1.2) * 0.12;

  if (phase === 'vip-welcome') {
    // Open welcoming 3/4 stance so bright smiling face, gold sash & wave shine clearly toward guests & camera!
    conciergeYaw = -0.18;
    bowPitchRad = 0.08 + Math.max(0, Math.sin(t * 1.9)) * 0.08;
    rightArmWaveRad = -2.62 + Math.sin(t * 5.0) * 0.26;
    leftArmGestureRad = -0.4 + Math.sin(t * 2.0) * 0.1;
    headNodRad = 0.04 + Math.sin(t * 2.4) * 0.06;
    headTurnRad = -0.22 + Math.sin(t * 1.6) * 0.1;
  } else if (phase === 'infinity-pool') {
    conciergeYaw = 1.15; // Turning hospitably toward Beach Club & cabana terrace
    bowPitchRad = 0.04;
    rightArmWaveRad = -0.45 + Math.sin(t * 2.2) * 0.12;
    leftArmGestureRad = -0.2;
    headTurnRad = Math.sin(t * 1.1) * 0.22;
  } else if (phase === 'lantern-gala') {
    conciergeYaw = -0.3; // Looking warmly upward at rising golden sky lanterns
    bowPitchRad = -0.05;
    rightArmWaveRad = -1.1 + Math.sin(t * 1.6) * 0.14;
    leftArmGestureRad = -0.25;
    headNodRad = -0.26 + Math.sin(t * 1.2) * 0.06;
    headTurnRad = Math.sin(t * 0.9) * 0.24;
  }

  // --- 4. VIP Couple Walking Along Wooden Jetty Pier ---
  // Determine walk progress along pier (u in [0..1])
  let coupleU = 0.18;
  let coupleWalking = false;
  let coupleFacingOverride: number | null = null;

  if (phase === 'yacht-arrival') {
    // VIP couple strolling along mid-pier toward Beach Club pavilion
    coupleU = 0.45 + Math.sin(t * 0.35) * 0.14;
    coupleWalking = true;
  } else if (phase === 'vip-welcome') {
    // VIP couple freshly disembarked from yacht gangway strolling across T-head toward Concierge!
    const strollLoop = (pSec * 0.065 + 0.05) % 0.28;
    coupleU = 0.05 + strollLoop;
    coupleWalking = true;
  } else if (phase === 'infinity-pool') {
    // Arrived near Beach Club entrance overlooking the cabanas
    coupleU = 0.56 + Math.sin(t * 0.42) * 0.06;
    coupleWalking = true;
  } else {
    // Lantern Gala: standing together on the T-head pier gazing up at golden lanterns
    coupleU = 0.14;
    coupleWalking = false;
    coupleFacingOverride = 0.35;
  }

  const basePt = samplePierWalkwayPoint(coupleU);
  const femalePt = samplePierWalkwayPoint(Math.max(0, coupleU - 0.045));
  const walkSpeed = coupleWalking ? 5.2 : 0.0;
  const strideAmp = coupleWalking ? 0.52 : 0.0;
  const strideMale = t * walkSpeed;
  const strideFemale = t * walkSpeed + 0.65;

  // Staggered side-by-side offset within T-head pier so BOTH smiling faces & outfits stay 100% separated!
  const coupleYaw =
    coupleFacingOverride !== null
      ? coupleFacingOverride
      : phase === 'vip-welcome'
        ? 0.96 // Open sunlit 3/4 ESE walking view showing faces clearly to camera & Concierge!
        : basePt.yawRad;

  const vipMale: WalkingGuestPose = {
    x: phase === 'vip-welcome' ? basePt.x + 0.85 : basePt.x - Math.cos(basePt.yawRad) * 0.34,
    y: basePt.y,
    z: phase === 'vip-welcome' ? basePt.z - 0.48 : basePt.z + Math.sin(basePt.yawRad) * 0.34,
    yawRad: coupleYaw,
    stridePhaseRad: strideMale,
    strideAmplitude: strideAmp,
    walkBobY: coupleWalking ? Math.abs(Math.sin(strideMale)) * 0.045 : Math.sin(t * 1.8) * 0.008,
    headTurnRad:
      phase === 'vip-welcome'
        ? -0.14 + Math.sin(t * 1.5) * 0.12
        : Math.sin(t * 1.1) * 0.18,
    waveArmRad:
      phase === 'vip-welcome'
        ? -2.32 + Math.sin(t * 4.2) * 0.2
        : phase === 'lantern-gala'
          ? -0.75 + Math.sin(t * 1.4) * 0.08
          : 0,
  };

  const vipFemale: WalkingGuestPose = {
    x: phase === 'vip-welcome' ? femalePt.x - 0.15 : basePt.x + Math.cos(basePt.yawRad) * 0.34,
    y: femalePt.y,
    z: phase === 'vip-welcome' ? femalePt.z + 0.06 : basePt.z - Math.sin(basePt.yawRad) * 0.34,
    yawRad: coupleYaw + (phase === 'lantern-gala' ? -0.18 : -0.1),
    stridePhaseRad: strideFemale,
    strideAmplitude: strideAmp * 0.92,
    walkBobY: coupleWalking ? Math.abs(Math.sin(strideFemale)) * 0.042 : Math.sin(t * 1.9 + 0.5) * 0.008,
    headTurnRad:
      phase === 'vip-welcome'
        ? -0.06 + Math.sin(t * 1.7 + 0.6) * 0.12
        : Math.sin(t * 1.25 + 0.8) * 0.22,
    waveArmRad:
      phase === 'vip-welcome'
        ? -2.48 + Math.sin(t * 4.8 + 0.4) * 0.24
        : phase === 'lantern-gala'
          ? -1.35 + Math.sin(t * 1.7) * 0.12
          : 0,
  };

  // --- 5. Infinity Pool Cabana Guests & Butler ---
  const poolBoost = phase === 'infinity-pool' ? 1.35 : 0.85;
  const poolside: PoolsideGuestsPose = {
    cabanaGuestDrinkLiftRad: -0.45 + Math.sin(t * 1.5 * poolBoost) * 0.28,
    cabanaGuestHeadTurnRad: Math.sin(t * 0.95) * 0.25,
    cabanaGuest2ReadNodRad: Math.sin(t * 1.1 + 1.2) * 0.09,
    wadingGuestKickRad: Math.sin(t * 3.4 * poolBoost) * 0.26,
    wadingGuestWaveRad:
      phase === 'infinity-pool'
        ? -2.2 + Math.sin(t * 4.4) * 0.36
        : -0.55 + Math.sin(t * 1.8) * 0.14,
    butlerTraySwayRad: Math.sin(t * 1.6) * 0.07,
    butlerBowRad: phase === 'infinity-pool' ? 0.12 + Math.max(0, Math.sin(t * 1.4)) * 0.1 : 0.04,
    poolRipplePhase: t * (phase === 'infinity-pool' ? 1.6 : 1.0),
  };

  // --- 6. Floating Golden Sky & Water Lanterns ---
  const isGala = phase === 'lantern-gala';
  const ambientNightBoost = clamp01(nightFactor);
  const lanternIntensity = isGala ? 1.0 : Math.max(0.24, ambientNightBoost * 0.92);
  const skyLanternRiseFactor = isGala ? 1.0 : ambientNightBoost * 0.55;

  const lanterns: LanternGalaPose = {
    intensity01: lanternIntensity,
    skyLanternRiseFactor,
    emissiveIntensity: isGala ? 2.65 : 0.45 + ambientNightBoost * 1.9,
    haloOpacity: isGala ? 0.88 : 0.1 + ambientNightBoost * 0.68,
    driftPhaseSec: t,
  };

  return {
    phaseId: phase,
    yacht: {
      x: yachtX,
      y: yachtBobY,
      z: yachtZ,
      yawRad: yachtYaw,
      pitchRad: yachtPitch,
      rollRad: yachtRoll,
      wakeIntensity,
      cabinGlowIntensity,
      gangwayExtension,
      speedFactor,
    },
    seaplane: {
      x: planeX,
      y: planeY,
      z: planeZ,
      yawRad: planeYaw,
      pitchRad: planePitch,
      bankRad: planeBank,
      propSpinRad: t * 34.0,
      passProgress: rawPass,
    },
    concierge: {
      x: conciergeX,
      y: conciergeY,
      z: conciergeZ,
      yawRad: conciergeYaw,
      bowPitchRad,
      rightArmWaveRad,
      leftArmGestureRad,
      headNodRad,
      headTurnRad,
      breatheScaleY: 1 + Math.sin(t * 2.3) * 0.014,
    },
    vipMale,
    vipFemale,
    poolside,
    lanterns,
  };
}
