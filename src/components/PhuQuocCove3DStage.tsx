import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { VILLAS_18, getVilla18ByCode } from '../data/villas18';
import {
  buildAureliaResortScene,
  computeResortCameraGoal,
  type AureliaResortSceneRig,
} from '../engines/aureliaResort3dBuilder';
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
}

export const PhuQuocCove3DStage: React.FC<PhuQuocCove3DStageProps> = ({
  state,
  onSelectVilla,
  onHoverVilla,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<AureliaStudioState>(state);
  stateRef.current = state;

  const onSelectRef = useRef(onSelectVilla);
  onSelectRef.current = onSelectVilla;
  const onHoverRef = useRef(onHoverVilla);
  onHoverRef.current = onHoverVilla;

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
  const runtimeRef = useRef<StudioStageRuntime | null>(null);
  const sightlineProbesRef = useRef<SightlineLaserProbes | null>(null);
  const rulerToolRef = useRef<MeasurementRulerTool | null>(null);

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

  // Reset user orbit offsets cleanly when camera mode switches
  useEffect(() => {
    orbitRef.current.yaw = 0;
    orbitRef.current.pitch = 0;
    orbitRef.current.zoom = 1;
    runtimeRef.current?.invalidateShadows();
  }, [state.cameraMode, state.selectedVillaCode]);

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

    const sightlineProbes = new SightlineLaserProbes();
    scene.add(sightlineProbes.group);
    sightlineProbesRef.current = sightlineProbes;

    const calloutMgr = new HoverCalloutManager();
    const rulerTool = new MeasurementRulerTool();
    rulerToolRef.current = rulerTool;

    const goalPosVec = new THREE.Vector3();
    const goalTargetVec = new THREE.Vector3();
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
      });

      // Smooth exponential camera damping toward active preset goal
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

      const camSpeed = runtime.renderTier === 'balanced-swiftshader' ? 14.0 : 6.2;
      dampVector3(camera.position, goalPosVec, camSpeed, dt);
      dampVector3(currentLookAt, goalTargetVec, camSpeed, dt);
      camera.lookAt(currentLookAt);

      if (Math.abs(camera.fov - goal.fov) > 0.05) {
        camera.fov = dampValue(camera.fov, goal.fov, camSpeed, dt);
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
            }}
            className="font-mono-num cursor-pointer rounded-sm border border-white/20 px-1.5 py-0.5 text-[9px] font-semibold text-[#E4BD6F] hover:border-[#E4BD6F]"
          >
            RST
          </button>
        </div>
      </div>
    </div>
  );
};

export default PhuQuocCove3DStage;
