import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LIVING_PHASE,
  RESORT_LIVING_PHASES,
  advanceDirectorState,
  createInitialDirectorState,
  evaluateLivingResortChoreography,
  getLivingPhaseSpec,
  getNextLivingPhaseId,
  releaseLivingCameraOverride,
  samplePierWalkwayPoint,
  selectLivingPhase,
  stepNextLivingPhase,
  toggleAutoCycle,
} from '../resortActivityDirector';

describe('resortActivityDirector — Living Resort 4-Phase Choreography Engine', () => {
  it('1. defines all 4 canonical bilingual living world phases in sequence', () => {
    expect(RESORT_LIVING_PHASES).toHaveLength(4);
    expect(RESORT_LIVING_PHASES.map((p) => p.id)).toEqual([
      'yacht-arrival',
      'vip-welcome',
      'infinity-pool',
      'lantern-gala',
    ]);
    expect(RESORT_LIVING_PHASES.map((p) => p.labelEn)).toEqual([
      'Yacht Arrival',
      'VIP Welcome',
      'Infinity Pool',
      'Lantern Gala',
    ]);
    expect(RESORT_LIVING_PHASES.map((p) => p.labelVi)).toEqual([
      'Du Thuyền Cập Bến',
      'Đón Khách Bến Tàu',
      'Thư Giãn Hồ Bơi',
      'Đêm Hoa Đăng',
    ]);
    expect(DEFAULT_LIVING_PHASE).toBe('yacht-arrival');
  });

  it('2. initializes cleanly and supports deterministic manual phase selection & camera override', () => {
    const s0 = createInitialDirectorState();
    expect(s0.activePhase).toBe('yacht-arrival');
    expect(s0.autoCycle).toBe(false);
    expect(s0.cameraOverrideActive).toBe(false);
    expect(s0.transitionCount).toBe(0);

    const s1 = selectLivingPhase(s0, 'vip-welcome');
    expect(s1.activePhase).toBe('vip-welcome');
    expect(s1.cameraOverrideActive).toBe(true);
    expect(s1.transitionCount).toBe(1);
    expect(s1.phaseElapsedSec).toBe(0);

    const released = releaseLivingCameraOverride(s1);
    expect(released.cameraOverrideActive).toBe(false);
    expect(released.activePhase).toBe('vip-welcome');
  });

  it('3. wraps around cleanly via getNextLivingPhaseId and stepNextLivingPhase', () => {
    expect(getNextLivingPhaseId('yacht-arrival')).toBe('vip-welcome');
    expect(getNextLivingPhaseId('vip-welcome')).toBe('infinity-pool');
    expect(getNextLivingPhaseId('infinity-pool')).toBe('lantern-gala');
    expect(getNextLivingPhaseId('lantern-gala')).toBe('yacht-arrival');

    let st = createInitialDirectorState();
    st = stepNextLivingPhase(st);
    expect(st.activePhase).toBe('vip-welcome');
    st = stepNextLivingPhase(st);
    expect(st.activePhase).toBe('infinity-pool');
    st = stepNextLivingPhase(st);
    expect(st.activePhase).toBe('lantern-gala');
    st = stepNextLivingPhase(st);
    expect(st.activePhase).toBe('yacht-arrival');
    expect(st.transitionCount).toBe(4);
  });

  it('4. clamps dt strictly to 0.05s per frame and guards invalid/negative dt', () => {
    const s0 = createInitialDirectorState();
    expect(advanceDirectorState(s0, -1)).toBe(s0);
    expect(advanceDirectorState(s0, Number.NaN)).toBe(s0);

    const sSpike = advanceDirectorState(s0, 12.5);
    expect(sSpike.totalElapsedSec).toBeCloseTo(0.05, 6);
    expect(sSpike.phaseElapsedSec).toBeCloseTo(0.05, 6);
  });

  it('5. automatically cycles through phases when autoCycle is enabled', () => {
    let st = toggleAutoCycle(createInitialDirectorState('yacht-arrival', false));
    expect(st.autoCycle).toBe(true);

    const phase1Duration = getLivingPhaseSpec('yacht-arrival').durationSec;
    const steps = Math.ceil(phase1Duration / 0.05) + 1;
    for (let i = 0; i < steps; i++) {
      st = advanceDirectorState(st, 0.05);
    }

    expect(st.activePhase).toBe('vip-welcome');
    expect(st.transitionCount).toBe(1);
    expect(st.cameraOverrideActive).toBe(true);
  });

  it('6. stays on active phase indefinitely when autoCycle is disabled', () => {
    let st = createInitialDirectorState('vip-welcome', false);
    for (let i = 0; i < 400; i++) {
      st = advanceDirectorState(st, 0.05);
    }
    expect(st.activePhase).toBe('vip-welcome');
    expect(st.totalElapsedSec).toBeCloseTo(20.0, 2);
  });

  it('7. keeps pier walkway sampling grounded on teak deck surface (y=0.85) from T-head to shore', () => {
    const start = samplePierWalkwayPoint(0);
    const mid = samplePierWalkwayPoint(0.5);
    const end = samplePierWalkwayPoint(1);

    expect(start.y).toBe(0.85);
    expect(mid.y).toBe(0.85);
    expect(end.y).toBe(0.85);
    expect(start.z).toBeGreaterThan(mid.z);
    expect(mid.z).toBeGreaterThan(end.z);
  });

  it('8. drives distinct superyacht, gangway, concierge & VIP couple choreography between Phase 1 and Phase 2', () => {
    const sArrival = advanceDirectorState(createInitialDirectorState('yacht-arrival'), 0.05);
    const sWelcome = advanceDirectorState(createInitialDirectorState('vip-welcome'), 0.05);

    const arrivalPose = evaluateLivingResortChoreography(sArrival, 'calm', 0);
    const welcomePose = evaluateLivingResortChoreography(sWelcome, 'calm', 0);

    // Yacht cruises in with higher wake in arrival, docks with gangway extended in VIP welcome
    expect(arrivalPose.yacht.wakeIntensity).toBeGreaterThan(welcomePose.yacht.wakeIntensity);
    expect(arrivalPose.yacht.gangwayExtension).toBe(0);
    expect(welcomePose.yacht.gangwayExtension).toBe(1);
    expect(arrivalPose.yacht.z).toBeGreaterThan(welcomePose.yacht.z);

    // Concierge bows hospitably in VIP Welcome
    expect(welcomePose.concierge.bowPitchRad).toBeGreaterThan(arrivalPose.concierge.bowPitchRad);
    expect(welcomePose.vipMale.strideAmplitude).toBeGreaterThan(0.4);
    expect(welcomePose.vipFemale.strideAmplitude).toBeGreaterThan(0.4);
  });

  it('9. activates close seaplane flypast in Infinity Pool and full floating golden lanterns in Lantern Gala', () => {
    const sPool = advanceDirectorState(createInitialDirectorState('infinity-pool'), 0.05);
    const sGala = advanceDirectorState(createInitialDirectorState('lantern-gala'), 0.05);

    const poolPose = evaluateLivingResortChoreography(sPool, 'calm', 0);
    const galaPose = evaluateLivingResortChoreography(sGala, 'calm', 0.85);

    // Seaplane flies lower and closer to the cove in Infinity Pool phase
    expect(poolPose.seaplane.y).toBeLessThan(galaPose.seaplane.y);

    // Lantern Gala ignites full floating sky lanterns & high warm cabin glow
    expect(galaPose.lanterns.intensity01).toBe(1);
    expect(galaPose.lanterns.skyLanternRiseFactor).toBe(1);
    expect(galaPose.lanterns.emissiveIntensity).toBeGreaterThan(2.0);
    expect(galaPose.yacht.cabinGlowIntensity).toBeGreaterThan(2.0);
    expect(galaPose.lanterns.haloOpacity).toBeGreaterThan(poolPose.lanterns.haloOpacity);
  });
});
