import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { VILLAS_18, getVilla18ByCode } from '../data/villas18';
import {
  buildAureliaResortScene,
  computeResortCameraGoal,
  type AureliaResortSceneRig,
} from '../engines/aureliaResort3dBuilder';
import {
  buildLivingResortActors,
  type LivingResortActorsRig,
} from '../engines/livingResortActors';
import {
  RESORT_LIVING_PHASES,
  advanceDirectorState,
  createInitialDirectorState,
  evaluateLivingResortChoreography,
  getLivingPhaseSpec,
  releaseLivingCameraOverride,
  selectLivingPhase,
  toggleAutoCycle,
  type ResortActivityDirectorState,
  type ResortLivingPhaseId,
} from '../engines/resortActivityDirector';
import { formatPerNightCompact } from '../engines/currencyEngine';
import { probeCoastalSightlinesForVilla } from '../engines/microclimateEngine';
import {
  WAVE9_STAGE_CONTROL_EVENT,
  type Wave9StageControlDetail,
} from '../engines/wave9Studio';
import { SkyDiurnalPMREM } from '../graphics/proceduralPmrem';
import {
  HoverCalloutManager,
  MeasurementRulerTool,
  SightlineLaserProbes,
  type CalloutAnchor,
  type ProjectedCalloutPin,
  type ProjectedMeasurement,
  type ProjectedSightlineBadge,
} from '../graphics/spatialToolsOverlay';
import {
  StudioStageRuntime,
  dampValue,
  dampVector3,
} from '../graphics/studioStageRuntime';
import type { AureliaStudioState } from '../types/resortContract';

export interface PhuQuocCove3DStageProps {
  readonly state: AureliaStudioState;
  readonly onSelectVilla: (villaCode: string) => void;
  readonly onHoverVilla: (villaCode: string | null) => void;
  readonly onChangeTime?: (hours: number) => void;
}

export const PhuQuocCove3DStage: React.FC<PhuQuocCove3DStageProps> = ({
  state,
  onSelectVilla,
  onHoverVilla,
  onChangeTime,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<AureliaStudioState>(state);
  stateRef.current = state;

  const onSelectRef = useRef(onSelectVilla);
  onSelectRef.current = onSelectVilla;
  const onHoverRef = useRef(onHoverVilla);
  onHoverRef.current = onHoverVilla;
  const onChangeTimeRef = useRef(onChangeTime);
  onChangeTimeRef.current = onChangeTime;

  const orbitRef = useRef({
    yaw: 0,
    pitch: 0,
    zoom: 1,
    dragging: false,
    movedPx: 0,
    lastX: 0,
    lastY: 0,
    paused: false,
  });

  const rigRef = useRef<AureliaResortSceneRig | null>(null);
  const livingRigRef = useRef<LivingResortActorsRig | null>(null);
  const runtimeRef = useRef<StudioStageRuntime | null>(null);
  const sightlineProbesRef = useRef<SightlineLaserProbes | null>(null);
  const rulerToolRef = useRef<MeasurementRulerTool | null>(null);

  const directorRef = useRef<ResortActivityDirectorState>(createInitialDirectorState());
  const [activeLivingPhase, setActiveLivingPhase] = useState<ResortLivingPhaseId>(
    directorRef.current.activePhase,
  );
  const [autoCycleEnabled, setAutoCycleEnabled] = useState<boolean>(
    directorRef.current.autoCycle,
  );

  const [fpsDisplay, setFpsDisplay] = useState<number>(60);
  const [tierDisplay, setTierDisplay] = useState<'high-gpu' | 'balanced-swiftshader'>('high-gpu');
  const [calloutPins, setCalloutPins] = useState<ProjectedCalloutPin[]>([]);
  const [sightlineBadges, setSightlineBadges] = useState<ProjectedSightlineBadge[]>([]);
  const [projectedRulers, setProjectedRulers] = useState<ProjectedMeasurement[]>([]);

  const selectedVilla = useMemo(
    () => getVilla18ByCode(state.selectedVillaCode),
    [state.selectedVillaCode],
  );

  // Sync cutaway furnished interior + active CAD room + measurement pins into 3D scene
  useEffect(() => {
    const rig = rigRef.current;
    if (rig) {
      rig.rebuildCutawayInterior(selectedVilla, state.ambiancePreset, state.activeCadRoomId);
      runtimeRef.current?.invalidateShadows();
    }

    const ruler = rulerToolRef.current;
    if (ruler) {
      ruler.clear();
      if (state.cutawayActive && state.measurementPins.length > 0) {
        const [vx, vy, vz] = selectedVilla.worldPos;
        const yawRad = (selectedVilla.yawDeg * Math.PI) / 180;
        const cosY = Math.cos(yawRad);
        const sinY = Math.sin(yawRad);
        const sx = (selectedVilla.pavilionDims.width * 0.92) / selectedVilla.planWidthM;
        const sz = (selectedVilla.pavilionDims.depth * 1.05) / selectedVilla.planDepthM;

        const planToWorld = (pxM: number, pyM: number): readonly [number, number, number] => {
          const lx = (pxM - selectedVilla.planWidthM * 0.5) * sx;
          const lz = (pyM - selectedVilla.planDepthM * 0.5) * sz;
          return [
            vx + lx * cosY + lz * sinY,
            vy + 0.42,
            vz - lx * sinY + lz * cosY,
          ];
        };

        for (const pin of state.measurementPins) {
          ruler.addPin(
            planToWorld(pin.startM[0], pin.startM[1]),
            planToWorld(pin.endM[0], pin.endM[1]),
            pin.label,
          );
        }
      }
    }
  }, [
    selectedVilla,
    state.ambiancePreset,
    state.activeCadRoomId,
    state.cutawayActive,
    state.measurementPins,
  ]);

  // Sync 3D Sightline Laser Probes whenever villa / laser toggle / landmark changes
  useEffect(() => {
    const probes = sightlineProbesRef.current;
    if (!probes) return;
    if (!state.showSightlineLasers) {
      probes.setProbes([]);
      setSightlineBadges([]);
      return;
    }
    const summary = probeCoastalSightlinesForVilla(selectedVilla);
    const active = summary.probes.filter(
      (p) =>
        state.activeLandmarkId === null ||
        state.activeLandmarkId === 'ALL' ||
        p.landmarkId === state.activeLandmarkId,
    );
    probes.setProbes(
      active.map((p) => ({
        id: p.landmarkId,
        label: state.locale === 'vi' ? p.nameVi : p.nameEn,
        originWorld: p.originWorld,
        targetWorld: p.targetWorld,
        evaluation: p.evaluation,
      })),
    );
  }, [selectedVilla, state.showSightlineLasers, state.activeLandmarkId, state.locale]);

  // Reset user orbit offsets & release Living World camera override when dock camera mode or villa switches
  useEffect(() => {
    orbitRef.current.yaw = 0;
    orbitRef.current.pitch = 0;
    orbitRef.current.zoom = 1;
    directorRef.current = releaseLivingCameraOverride(directorRef.current);
    runtimeRef.current?.invalidateShadows();
  }, [state.cameraMode, state.selectedVillaCode]);

  const handleSelectLivingPhase = (phaseId: ResortLivingPhaseId) => {
    const next = selectLivingPhase(directorRef.current, phaseId, true);
    directorRef.current = next;
    setActiveLivingPhase(next.activePhase);
    orbitRef.current.yaw = 0;
    orbitRef.current.pitch = 0;
    orbitRef.current.zoom = 1;
    const spec = getLivingPhaseSpec(phaseId);
    if (spec.suggestedHour !== null && onChangeTimeRef.current) {
      onChangeTimeRef.current(spec.suggestedHour);
    }
    runtimeRef.current?.invalidateShadows();
  };

  const handleToggleAutoCycle = () => {
    const next = toggleAutoCycle(directorRef.current);
    directorRef.current = next;
    setAutoCycleEnabled(next.autoCycle);
  };

  // Re-bake directional sun shadows cleanly when diurnal hour or season changes
  useEffect(() => {
    runtimeRef.current?.invalidateShadows();
  }, [state.timeOfDayHours, state.season]);

  // Keyboard Wave 9 stage shortcuts (Space = pause, R = reset camera)
  useEffect(() => {
    const onControl = (ev: Event) => {
      const detail = (ev as CustomEvent<Wave9StageControlDetail>).detail;
      if (!detail) return;
      if (detail.action === 'toggle-pause') {
        orbitRef.current.paused = !orbitRef.current.paused;
      } else if (detail.action === 'reset-camera') {
        orbitRef.current.yaw = 0;
        orbitRef.current.pitch = 0;
        orbitRef.current.zoom = 1;
        directorRef.current = releaseLivingCameraOverride(directorRef.current);
      }
    };
    window.addEventListener(WAVE9_STAGE_CONTROL_EVENT, onControl);
    return () => window.removeEventListener(WAVE9_STAGE_CONTROL_EVENT, onControl);
  }, []);

  // Main WebGL2 Scene Lifecycle (NEVER unmounted during drawer/tab/studio switches!)
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 16 / 10, 0.25, 420);
    const initialGoal = computeResortCameraGoal(
      stateRef.current.cameraMode,
      getVilla18ByCode(stateRef.current.selectedVillaCode),
    );
    camera.position.set(initialGoal.position[0], initialGoal.position[1], initialGoal.position[2]);
    const currentLookAt = new THREE.Vector3(
      initialGoal.target[0],
      initialGoal.target[1],
      initialGoal.target[2],
    );
    camera.lookAt(currentLookAt);

    const runtime = new StudioStageRuntime({
      container,
      scene,
      camera,
      hasRaycast: true,
      enablePostBloomOnHighGpu: true,
      bloomOptions: { strength: 0.24, radius: 0.42, threshold: 1.08, resolutionScale: 0.5 },
      swiftshaderMinFrameIntervalMs: 170,
      swiftshaderMaxDpr: 0.58,
    });
    runtimeRef.current = runtime;
    setTierDisplay(runtime.renderTier);

    const pmrem = new SkyDiurnalPMREM(runtime.renderer, stateRef.current.season);
    const rig = buildAureliaResortScene(scene, runtime.registry, runtime.tierProfile.shadowMapSize);
    rigRef.current = rig;

    const livingRig = buildLivingResortActors(scene, runtime.registry);
    livingRigRef.current = livingRig;

    const sightlineProbes = new SightlineLaserProbes();
    scene.add(sightlineProbes.group);
    sightlineProbesRef.current = sightlineProbes;

    const calloutMgr = new HoverCalloutManager();
    const rulerTool = new MeasurementRulerTool();
    rulerToolRef.current = rulerTool;

    const goalPosVec = new THREE.Vector3();
    const goalTargetVec = new THREE.Vector3();
    const superyachtWakeBuf: [number, number, number, number] = [0, 0, 0, 0];
    let lastOverlayPushMs = 0;
    let simElapsed = 0;

    // Immediate first lighting & scene evaluation so frame 1 is 100% golden-hour ready
    const initAtmo = pmrem.applyToScene(
      scene,
      runtime.renderer,
      stateRef.current.timeOfDayHours,
      stateRef.current.season,
      {
        sunLight: rig.sunLight,
        moonLight: rig.moonLight,
        hemiLight: rig.hemiLight,
        fog: rig.fog,
        sunDistance: 120,
      },
    );
    const initChoreo = evaluateLivingResortChoreography(
      directorRef.current,
      stateRef.current.seaBreeze,
      initAtmo.nightFactor,
    );
    livingRig.update(initChoreo, 0.016, 12.0);
    superyachtWakeBuf[0] = initChoreo.yacht.x;
    superyachtWakeBuf[1] = initChoreo.yacht.z;
    superyachtWakeBuf[2] = -initChoreo.yacht.yawRad - Math.PI * 0.5;
    superyachtWakeBuf[3] = initChoreo.yacht.wakeIntensity;

    rig.updateDynamicScene({
      atmosphere: initAtmo,
      elapsedSec: 0.1,
      seaBreeze: stateRef.current.seaBreeze,
      selectedCode: stateRef.current.selectedVillaCode,
      hoveredCode: stateRef.current.hoveredVillaCode,
      filteredCodes: stateRef.current.filteredVillaCodes,
      activeHolds: stateRef.current.activeHolds,
      overlayMode: stateRef.current.overlayMode,
      cutawayActive: stateRef.current.cutawayActive,
      dt: 0.016,
      superyachtWake: superyachtWakeBuf,
      lanternBoost: initChoreo.phaseId === 'lantern-gala' ? 1.0 : 0.0,
    });

    const buildAnchors = (s: AureliaStudioState): CalloutAnchor[] =>
      VILLAS_18.map((v) => {
        const cmpIdx = s.comparisonVillaCodes.indexOf(v.code);
        return {
          id: v.code,
          worldPos: [
            v.worldPos[0],
            v.worldPos[1] + v.pavilionDims.height + 1.15,
            v.worldPos[2],
          ] as const,
          title: `${v.code} · ${s.locale === 'vi' ? v.nameVi : v.nameEn}`,
          subtitle: `${v.bedrooms}BR · ${v.areaSqm}m² · ${formatPerNightCompact(v.baseRateVnd, s.currency, s.locale)}`,
          badge: s.highlightCompareIn3D && cmpIdx >= 0 ? `#${cmpIdx + 1}` : `+${v.elevationM}m`,
          widthPx: 196,
          heightPx: 48,
        };
      });

    runtime.start((dt, _elapsed, scratch) => {
      const s = stateRef.current;
      const orb = orbitRef.current;
      if (!orb.paused) {
        simElapsed += dt;
        const prevPhase = directorRef.current.activePhase;
        const nextDirector = advanceDirectorState(directorRef.current, dt);
        directorRef.current = nextDirector;
        if (nextDirector.activePhase !== prevPhase) {
          setActiveLivingPhase(nextDirector.activePhase);
          const nextSpec = getLivingPhaseSpec(nextDirector.activePhase);
          if (nextSpec.suggestedHour !== null && onChangeTimeRef.current) {
            onChangeTimeRef.current(nextSpec.suggestedHour);
          }
          runtime.invalidateShadows();
        }
      }

      const atmosphere = pmrem.applyToScene(
        scene,
        runtime.renderer,
        s.timeOfDayHours,
        s.season,
        {
          sunLight: rig.sunLight,
          moonLight: rig.moonLight,
          hemiLight: rig.hemiLight,
          fog: rig.fog,
          sunDistance: 120,
        },
      );

      const dirState = directorRef.current;
      const choreo = evaluateLivingResortChoreography(
        dirState,
        s.seaBreeze,
        atmosphere.nightFactor,
      );
      const actorBlendSpeed = runtime.renderTier === 'balanced-swiftshader' ? 14.0 : 5.2;
      livingRig.update(choreo, dt, actorBlendSpeed);

      superyachtWakeBuf[0] = choreo.yacht.x;
      superyachtWakeBuf[1] = choreo.yacht.z;
      superyachtWakeBuf[2] = -choreo.yacht.yawRad - Math.PI * 0.5;
      superyachtWakeBuf[3] = choreo.yacht.wakeIntensity;

      rig.updateDynamicScene({
        atmosphere,
        elapsedSec: simElapsed,
        seaBreeze: s.seaBreeze,
        selectedCode: s.selectedVillaCode,
        hoveredCode: s.hoveredVillaCode,
        filteredCodes: s.filteredVillaCodes,
        activeHolds: s.activeHolds,
        overlayMode: s.overlayMode,
        cutawayActive: s.cutawayActive,
        dt,
        superyachtWake: superyachtWakeBuf,
        lanternBoost: choreo.phaseId === 'lantern-gala' ? 1.0 : 0.0,
      });

      // Smooth exponential camera damping toward active preset or Living World curated phase framing
      const activeSpec = getLivingPhaseSpec(dirState.activePhase);
      let goalFov = 43;
      if (dirState.cameraOverrideActive && activeSpec.cameraFocus && !s.cutawayActive) {
        const focus = activeSpec.cameraFocus;
        const baseDx = focus.position[0] - focus.target[0];
        const baseDy = focus.position[1] - focus.target[1];
        const baseDz = focus.position[2] - focus.target[2];
        const horizDist = Math.hypot(baseDx, baseDz) * orb.zoom;
        const baseAngle = Math.atan2(baseDx, baseDz) + orb.yaw;
        const elev = Math.max(2.0, Math.min(26.0, baseDy * orb.zoom + orb.pitch * 6.0));
        goalTargetVec.set(focus.target[0], focus.target[1], focus.target[2]);
        goalPosVec.set(
          focus.target[0] + Math.sin(baseAngle) * horizDist,
          focus.target[1] + elev,
          focus.target[2] + Math.cos(baseAngle) * horizDist,
        );
        goalFov = focus.fov;
      } else {
        const selected = getVilla18ByCode(s.selectedVillaCode);
        const goal = computeResortCameraGoal(
          s.cameraMode,
          selected,
          orb.yaw,
          orb.pitch,
          orb.zoom,
        );
        goalPosVec.set(goal.position[0], goal.position[1], goal.position[2]);
        goalTargetVec.set(goal.target[0], goal.target[1], goal.target[2]);
        goalFov = goal.fov;
      }

      const camSpeed = runtime.renderTier === 'balanced-swiftshader' ? 14.0 : 6.2;
      dampVector3(camera.position, goalPosVec, camSpeed, dt);
      dampVector3(currentLookAt, goalTargetVec, camSpeed, dt);
      camera.lookAt(currentLookAt);

      if (Math.abs(camera.fov - goalFov) > 0.05) {
        camera.fov = dampValue(camera.fov, goalFov, camSpeed, dt);
        camera.updateProjectionMatrix();
      }

      // Throttled 2D projected HUD overlay sync (~10 Hz to avoid React re-render churn)
      const now = performance.now();
      if (now - lastOverlayPushMs > 110) {
        lastOverlayPushMs = now;
        const vw = container.clientWidth || 1280;
        const vh = container.clientHeight || 720;

        // Project hover / compare pins cleanly (never clutter default aerial view with unselected pins!)
        const anchors = buildAnchors(s);
        const visiblePins = calloutMgr.projectVisiblePins(
          anchors,
          {
            hoveredId: s.hoveredVillaCode,
            selectedId: s.cameraMode === 'terrace-pov' ? null : s.hoveredVillaCode ? s.selectedVillaCode : null,
            comparedIds: s.highlightCompareIn3D ? s.comparisonVillaCodes : [],
            maxCompared: 3,
          },
          camera,
          vw,
          vh,
          16,
        );
        setCalloutPins(visiblePins);

        if (s.showSightlineLasers) {
          setSightlineBadges(sightlineProbes.projectBadges(camera, vw, vh));
        }

        if (s.cutawayActive && rulerTool.getPins().length > 0) {
          setProjectedRulers(rulerTool.projectAll(camera, vw, vh, 'm'));
        } else {
          setProjectedRulers((prev) => (prev.length > 0 ? [] : prev));
        }

        // Keep scratch referenced cleanly
        scratch.vec2A.set(vw, vh);
        const snap = window.__TVT_STAGE_METRICS__;
        if (snap && snap.fpsRolling > 0) {
          setFpsDisplay(Math.min(60, Math.round(snap.fpsRolling)));
        }
      }
    });

    // Pointer Interaction: Raycast Hover + Click Picking + Smooth Orbit Drag + Wheel Zoom
    const domEl = runtime.renderer.domElement;

    const performRaycast = (clientX: number, clientY: number): string | null => {
      const rect = domEl.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
      const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;
      runtime.scratch.vec2A.set(ndcX, ndcY);
      runtime.scratch.raycaster.setFromCamera(runtime.scratch.vec2A, camera);
      const hits = runtime.scratch.raycaster.intersectObjects(rig.raycastTargets, false);
      if (hits.length > 0) {
        const code = hits[0].object.userData?.villaCode;
        return typeof code === 'string' ? code : null;
      }
      return null;
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      orbitRef.current.dragging = true;
      orbitRef.current.movedPx = 0;
      orbitRef.current.lastX = e.clientX;
      orbitRef.current.lastY = e.clientY;
    };

    let lastHoverRaycastMs = 0;
    const onPointerMove = (e: PointerEvent) => {
      if (orbitRef.current.dragging) {
        const dx = e.clientX - orbitRef.current.lastX;
        const dy = e.clientY - orbitRef.current.lastY;
        orbitRef.current.lastX = e.clientX;
        orbitRef.current.lastY = e.clientY;
        orbitRef.current.movedPx += Math.hypot(dx, dy);
        orbitRef.current.yaw = Math.max(-1.45, Math.min(1.45, orbitRef.current.yaw - dx * 0.0045));
        orbitRef.current.pitch = Math.max(-0.55, Math.min(0.65, orbitRef.current.pitch + dy * 0.004));
        return;
      }
      if (e.target !== domEl || e.buttons !== 0) return;
      const nowMs = performance.now();
      if (nowMs - lastHoverRaycastMs < 60) return;
      lastHoverRaycastMs = nowMs;
      const hitCode = performRaycast(e.clientX, e.clientY);
      domEl.style.cursor = hitCode ? 'pointer' : 'grab';
      if (hitCode !== stateRef.current.hoveredVillaCode) {
        onHoverRef.current(hitCode);
      }
    };

    const onPointerUp = (e: PointerEvent) => {
      const wasClick = orbitRef.current.dragging && orbitRef.current.movedPx < 6;
      orbitRef.current.dragging = false;
      if (wasClick) {
        const hitCode = performRaycast(e.clientX, e.clientY);
        if (hitCode) {
          onSelectRef.current(hitCode);
        }
      }
    };

    const onPointerLeave = () => {
      orbitRef.current.dragging = false;
      if (stateRef.current.hoveredVillaCode !== null) {
        onHoverRef.current(null);
      }
    };

    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey || e.altKey)) return;
      if (Math.abs(e.deltaY) < 1) return;
      e.preventDefault();
      const delta = e.deltaY > 0 ? 0.07 : -0.07;
      const nextZoom = Math.max(0.58, Math.min(1.55, orbitRef.current.zoom + delta));
      if (nextZoom !== orbitRef.current.zoom) {
        orbitRef.current.zoom = nextZoom;
      }
    };

    domEl.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    domEl.addEventListener('pointerleave', onPointerLeave);
    domEl.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      domEl.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      domEl.removeEventListener('pointerleave', onPointerLeave);
      domEl.removeEventListener('wheel', onWheel);

      sightlineProbes.dispose();
      pmrem.dispose();
      runtime.dispose();
      rigRef.current = null;
      livingRigRef.current = null;
      runtimeRef.current = null;
      sightlineProbesRef.current = null;
      rulerToolRef.current = null;
    };
  }, []);

  return (
    <div
      className="relative h-full w-full overflow-hidden select-none"
      data-testid="aurelia-3d-stage"
    >
      {/* Persistent WebGL2 Canvas Mount */}
      <div ref={containerRef} className="h-full w-full" />

      {/* 3D-to-2D Projected Measurement Ruler Overlay (Active in 3D Cutaway) */}
      {projectedRulers.length > 0 && (
        <svg
          className="pointer-events-none absolute inset-0 z-10 h-full w-full"
          aria-hidden="true"
        >
          {projectedRulers.map((m) =>
            m.visible ? (
              <g key={m.id}>
                <line
                  x1={m.start2D.x}
                  y1={m.start2D.y}
                  x2={m.end2D.x}
                  y2={m.end2D.y}
                  stroke="#f2c879"
                  strokeWidth="2"
                  strokeDasharray="5 3"
                />
                <circle cx={m.start2D.x} cy={m.start2D.y} r="4" fill="#f2c879" />
                <circle cx={m.end2D.x} cy={m.end2D.y} r="4" fill="#f2c879" />
                <rect
                  x={m.midpoint2D[0] - 34}
                  y={m.midpoint2D[1] - 11}
                  width="68"
                  height="20"
                  rx="3"
                  fill="rgba(11, 20, 28, 0.88)"
                  stroke="#f2c879"
                  strokeWidth="1"
                />
                <text
                  x={m.midpoint2D[0]}
                  y={m.midpoint2D[1] + 3}
                  textAnchor="middle"
                  fill="#faf7f2"
                  fontSize="10"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {m.label}
                </text>
              </g>
            ) : null,
          )}
        </svg>
      )}

      {/* Precision Hover / Compare Callout Pins (Zero Overlapping Label Soup!) */}
      {calloutPins.length > 0 && (
        <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
          {calloutPins.map((pin) => (
            <div
              key={pin.id}
              className="hud-glass absolute rounded-sm border px-2.5 py-1.5 shadow-lg"
              style={{
                left: `${pin.cardX}px`,
                top: `${pin.cardY}px`,
                width: `${pin.widthPx}px`,
                borderColor:
                  pin.role === 'compared'
                    ? 'rgba(52, 211, 153, 0.7)'
                    : 'rgba(228, 189, 111, 0.72)',
              }}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="truncate text-[10.5px] font-semibold text-[#FAF7F2]">
                  {pin.title}
                </span>
                {pin.badge && (
                  <span className="font-mono-num shrink-0 rounded-sm bg-[#E4BD6F]/20 px-1 py-0.5 text-[9px] font-bold text-[#F2C879]">
                    {pin.badge}
                  </span>
                )}
              </div>
              {pin.subtitle && (
                <div className="font-mono-num mt-0.5 truncate text-[9.5px] text-[#CBD5E1]">
                  {pin.subtitle}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Sightline Laser Landmark Badges (Only visible when Sightlines toggled ON) */}
      {sightlineBadges.length > 0 && (
        <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
          {sightlineBadges.map((b) =>
            b.visible ? (
              <div
                key={b.id}
                className="hud-glass absolute -translate-x-1/2 -translate-y-full rounded-sm border px-2 py-1 text-[9.5px]"
                style={{
                  left: `${b.screenX}px`,
                  top: `${Math.max(54, b.screenY - 8)}px`,
                  borderColor:
                    b.status === 'CLEAR'
                      ? 'rgba(52, 211, 153, 0.65)'
                      : b.status === 'PARTIAL'
                        ? 'rgba(251, 191, 36, 0.65)'
                        : 'rgba(248, 113, 113, 0.65)',
                }}
              >
                <span className="font-mono-num font-bold text-[#FAF7F2]">{b.label}</span>
                <span className="font-mono-num ml-1.5 text-[#6EE7B7]">
                  {b.status} · {Math.round(b.distanceMeters)}m
                </span>
              </div>
            ) : null,
          )}
        </div>
      )}

      {/* Slim Bottom-Left Stage Telemetry & Zoom Pill (sits cleanly inside lower-left stage corner) */}
      <div className="hud-glass absolute bottom-3 left-3 z-20 hidden items-center gap-2 rounded-sm border px-2.5 py-1 text-[10px] lg:inline-flex">
        <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
        <span className="font-mono-num font-semibold text-[#6EE7B7]">
          {tierDisplay === 'high-gpu' ? `${fpsDisplay} FPS` : 'SWIFTSHADER IBL'}
        </span>
        <span className="text-white/25">|</span>
        <span className="font-mono-num text-[#E2E8F0]">
          {state.locale === 'vi' ? 'Bãi Kem · 18 Biệt Thự 3D' : 'Bai Kem · 18 Villas 3D'}
        </span>
        <div className="ml-1 flex items-center gap-1 border-l border-white/15 pl-2">
          <button
            type="button"
            aria-label="Zoom in 3D Cove"
            onClick={() => {
              orbitRef.current.zoom = Math.max(0.58, orbitRef.current.zoom - 0.14);
            }}
            className="font-mono-num flex h-5 w-5 cursor-pointer items-center justify-center rounded-sm border border-white/20 text-[11px] font-bold text-[#FAF7F2] hover:border-[#E4BD6F]"
          >
            +
          </button>
          <button
            type="button"
            aria-label="Zoom out 3D Cove"
            onClick={() => {
              orbitRef.current.zoom = Math.min(1.55, orbitRef.current.zoom + 0.14);
            }}
            className="font-mono-num flex h-5 w-5 cursor-pointer items-center justify-center rounded-sm border border-white/20 text-[11px] font-bold text-[#FAF7F2] hover:border-[#E4BD6F]"
          >
            -
          </button>
          <button
            type="button"
            aria-label="Reset 3D Camera"
            onClick={() => {
              orbitRef.current.yaw = 0;
              orbitRef.current.pitch = 0;
              orbitRef.current.zoom = 1;
              directorRef.current = releaseLivingCameraOverride(directorRef.current);
            }}
            className="font-mono-num cursor-pointer rounded-sm border border-white/20 px-1.5 py-0.5 text-[9px] font-semibold text-[#E4BD6F] hover:border-[#E4BD6F]"
          >
            RST
          </button>
        </div>
      </div>

      {/* Wave 18 Resort Living Scene Bar (4 Clickable Choreography Phases + Auto-Cycle, zero emojis!) */}
      <div
        className="pointer-events-none absolute inset-x-2 bottom-2 z-20 flex flex-col items-end gap-1 sm:inset-x-auto sm:right-3 sm:bottom-3"
        data-testid="resort-living-scene-bar"
      >
        <div className="hud-glass hidden max-w-[440px] items-center gap-1.5 rounded-sm border px-2 py-0.5 text-[9.5px] sm:inline-flex">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#E4BD6F]" />
          <span className="font-mono-num truncate text-[#E2E8F0]">
            {state.locale === 'vi'
              ? getLivingPhaseSpec(activeLivingPhase).captionVi
              : getLivingPhaseSpec(activeLivingPhase).captionEn}
          </span>
        </div>

        <div
          className="hud-glass pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-1 rounded-sm border px-1.5 py-1 sm:flex-nowrap sm:justify-end"
          role="group"
          aria-label={state.locale === 'vi' ? 'Hoạt Cảnh Khu Nghỉ Dưỡng' : 'Resort Living Scene Director'}
        >
          {RESORT_LIVING_PHASES.map((phase) => {
            const active = activeLivingPhase === phase.id;
            return (
              <button
                key={phase.id}
                type="button"
                data-testid={`living-phase-${phase.id}`}
                aria-pressed={active}
                onClick={() => handleSelectLivingPhase(phase.id)}
                className="font-mono-num inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-sm border px-2 py-0.5 text-[9.5px] font-semibold transition-colors"
                style={{
                  borderColor: active ? '#E4BD6F' : 'rgba(255,255,255,0.16)',
                  backgroundColor: active ? '#E4BD6F' : 'rgba(255,255,255,0.04)',
                  color: active ? '#0B1622' : '#E2E8F0',
                }}
              >
                <span
                  className="inline-block h-1.5 w-1.5 rounded-full"
                  style={{
                    backgroundColor: active ? '#0B1622' : '#E4BD6F',
                    opacity: active ? 0.9 : 0.55,
                  }}
                />
                <span>{state.locale === 'vi' ? phase.labelVi : phase.labelEn}</span>
              </button>
            );
          })}

          <span className="hidden h-4 w-px bg-white/15 sm:inline-block" aria-hidden="true" />

          <button
            type="button"
            data-testid="living-phase-autocycle"
            aria-pressed={autoCycleEnabled}
            onClick={handleToggleAutoCycle}
            className="font-mono-num inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-sm border px-2 py-0.5 text-[9.5px] font-semibold uppercase transition-colors"
            style={{
              borderColor: autoCycleEnabled ? '#34D399' : 'rgba(255,255,255,0.18)',
              backgroundColor: autoCycleEnabled ? 'rgba(16,185,129,0.22)' : 'transparent',
              color: autoCycleEnabled ? '#6EE7B7' : '#CBD5E1',
            }}
          >
            <svg
              className="h-2.5 w-2.5 shrink-0"
              viewBox="0 0 16 16"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              aria-hidden="true"
            >
              <path d="M13 5A5.5 5.5 0 0 0 3.4 4.4M3 11a5.5 5.5 0 0 0 9.6.6" strokeLinecap="round" />
              <path d="M13 2.5V5.2H10.3M3 13.5V10.8H5.7" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span>{state.locale === 'vi' ? 'Tự Động' : 'Auto'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default PhuQuocCove3DStage;
