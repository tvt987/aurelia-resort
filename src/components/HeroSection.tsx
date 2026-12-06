import React, { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { VILLAS_18, getVilla18ByCode } from '../data/villas18';
import { formatResortMoney } from '../engines/currencyEngine';
import {
  computeCoastalMicroclimate,
  probeCoastalSightlinesForVilla,
} from '../engines/microclimateEngine';
import {
  OTA_COMMISSION_RATE,
  formatHourToTimeLabel,
} from '../engines/phuQuocCove3dEngine';
import { getEffectiveVillaStatus } from '../engines/villaInventoryEngine';
import type {
  AureliaStudioState,
  CoveOverlayMode,
  ResortCameraMode,
} from '../types/resortContract';
import {
  CompassIcon,
  EyeHorizonIcon,
  LockShieldIcon,
  MapPinIcon,
  WavesIcon,
} from './Icons';

const PhuQuocCove3DStage = lazy(() => import('./PhuQuocCove3DStage'));

export interface HeroSectionProps {
  readonly state: AureliaStudioState;
  readonly onSelectVilla: (villaCode: string) => void;
  readonly onHoverVilla: (villaCode: string | null) => void;
  readonly onChangeTime: (hours: number) => void;
  readonly onChangeCameraMode: (mode: ResortCameraMode) => void;
  readonly onChangeSeaBreeze: (breeze: 'calm' | 'breeze') => void;
  readonly onToggleCutaway: (active: boolean) => void;
  readonly onToggleSightlines: (show: boolean) => void;
  readonly onChangeOverlayMode: (mode: CoveOverlayMode) => void;
  readonly onToggleCompare: (villaCode: string) => void;
  readonly onOpenHoldModal: (villaCode: string) => void;
  readonly onJumpToSection: (sectionId: string) => void;
}

const LIGHTING_PRESETS = [
  { id: 'dawn', hours: 6.0, labelEn: 'Dawn', labelVi: 'Bình Minh' },
  { id: 'noon', hours: 10.5, labelEn: 'Coral Noon', labelVi: 'Nắng Ngọc' },
  { id: 'golden', hours: 17.25, labelEn: 'Golden', labelVi: 'Hoàng Hôn' },
  { id: 'night', hours: 20.5, labelEn: 'Night', labelVi: 'Đêm' },
] as const;

const CAMERA_MODES: ReadonlyArray<{
  readonly id: ResortCameraMode;
  readonly labelEn: string;
  readonly labelVi: string;
}> = [
  { id: 'aerial', labelEn: 'Aerial Cove', labelVi: 'Toàn Cảnh' },
  { id: 'yacht-approach', labelEn: 'Yacht', labelVi: 'Du Thuyền' },
  { id: 'terrace-pov', labelEn: 'Terrace POV', labelVi: 'Hiên POV' },
  { id: 'cutaway', labelEn: '3D Cutaway', labelVi: 'Mặt Cắt 3D' },
  { id: 'beach-club-night', labelEn: 'Lantern Night', labelVi: 'CLB Đêm' },
  { id: 'headland-crown', labelEn: 'Headland', labelVi: 'Mũi Đá' },
];

const OVERLAY_OPTIONS: ReadonlyArray<{
  readonly id: CoveOverlayMode;
  readonly labelEn: string;
  readonly labelVi: string;
}> = [
  { id: 'archviz-pure', labelEn: 'Pure ArchViz', labelVi: 'Kiến Trúc Gốc' },
  { id: 'availability-glow', labelEn: 'Availability', labelVi: 'Trạng Thái' },
  { id: 'sunset-exposure', labelEn: 'Sunset Exposure', labelVi: 'Đón Hoàng Hôn' },
  { id: 'yield-heat', labelEn: 'ADR / Yield', labelVi: 'Hiệu Suất Giá' },
];

function formatCountdownMs(remainingMs: number): string {
  const sec = Math.max(0, Math.floor(remainingMs / 1000));
  const hh = Math.floor(sec / 3600);
  const mm = Math.floor((sec % 3600) / 60);
  const ss = sec % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  state,
  onSelectVilla,
  onHoverVilla,
  onChangeTime,
  onChangeCameraMode,
  onChangeSeaBreeze,
  onToggleCutaway,
  onToggleSightlines,
  onChangeOverlayMode,
  onToggleCompare,
  onOpenHoldModal,
  onJumpToSection,
}) => {
  const [railCollapsed, setRailCollapsed] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const isVi = state.locale === 'vi';

  const selectedVilla = useMemo(
    () => getVilla18ByCode(state.selectedVillaCode),
    [state.selectedVillaCode],
  );

  const activeHold = state.activeHolds[selectedVilla.code];
  const hasAnyHold = Object.keys(state.activeHolds).length > 0;

  useEffect(() => {
    if (!hasAnyHold) return undefined;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [hasAnyHold]);

  const effectiveStatus = getEffectiveVillaStatus(selectedVilla, state.activeHolds, nowMs);
  const micro = useMemo(
    () =>
      computeCoastalMicroclimate(
        selectedVilla,
        state.timeOfDayHours,
        state.season,
        state.seaBreeze,
      ),
    [selectedVilla, state.timeOfDayHours, state.season, state.seaBreeze],
  );
  const sightline = useMemo(
    () => probeCoastalSightlinesForVilla(selectedVilla),
    [selectedVilla],
  );

  const isCompared = state.comparisonVillaCodes.includes(selectedVilla.code);
  const otaSavingsPerNight = Math.round(selectedVilla.baseRateVnd * OTA_COMMISSION_RATE);

  const statusMeta =
    effectiveStatus === 'AVAILABLE'
      ? {
          bg: 'rgba(16, 185, 129, 0.22)',
          border: 'rgba(52, 211, 153, 0.55)',
          ink: '#6EE7B7',
          label: isVi ? 'CÒN TRỐNG' : 'AVAILABLE',
        }
      : effectiveStatus === 'HOLD_72H'
        ? {
            bg: 'rgba(245, 158, 11, 0.24)',
            border: 'rgba(251, 191, 36, 0.62)',
            ink: '#FCD34D',
            label: isVi ? 'GIỮ CHỖ 72H' : 'HOLD 72H',
          }
        : {
            bg: 'rgba(168, 85, 247, 0.24)',
            border: 'rgba(192, 132, 252, 0.58)',
            ink: '#E9D5FF',
            label: isVi ? 'VIP ĐỘC QUYỀN' : 'VIP RESERVE',
          };

  const stepVilla = (delta: number) => {
    const idx = VILLAS_18.findIndex((v) => v.code === selectedVilla.code);
    if (idx < 0) return;
    const next = VILLAS_18[(idx + delta + VILLAS_18.length) % VILLAS_18.length];
    onSelectVilla(next.code);
  };

  return (
    <section
      id="sanctuary"
      className="no-print relative w-full overflow-hidden border-b border-white/12 bg-[#09121D] lg:flex lg:h-[calc(100vh-54px)] lg:min-h-[660px] lg:max-h-[846px] lg:flex-col"
    >
      {/* PERSISTENT 3D COASTAL HERO STAGE + DOCKED COLLAPSIBLE INSPECTOR RAIL (78.1% x 792px unobstructed!) */}
      <div className="relative flex w-full flex-col lg:min-h-0 lg:flex-1 lg:flex-row">
        <div
          className="relative h-[460px] w-full sm:h-[580px] lg:h-full lg:min-w-0 lg:flex-1"
          data-testid="hero-3d-stage-shell"
        >
          <Suspense
            fallback={
              <div className="flex h-full w-full items-center justify-center bg-[#09121D] text-[#E4BD6F]">
                <div className="font-mono-num text-xs font-semibold tracking-[0.2em] uppercase">
                  {isVi
                    ? 'KHỞI TẠO KHÔNG GIAN 3D BÃI KEM PHÚ QUỐC v6.0 (IBL · GLSL WATER · 18 BIỆT THỰ)...'
                    : 'INITIALIZING AURELIA PHU QUOC 3D v6.0 (IBL · GLSL COVE · 18 VILLAS)...'}
                </div>
              </div>
            }
          >
            <PhuQuocCove3DStage
              state={state}
              onSelectVilla={onSelectVilla}
              onHoverVilla={onHoverVilla}
              onChangeTime={onChangeTime}
            />
          </Suspense>

          {/* Minimal Top-Left Coastal Watermark Pill (leaves golden sky & cliffside unobstructed!) */}
          <div className="pointer-events-none absolute top-3 left-3 z-20 hidden max-w-[360px] flex-col gap-1.5 sm:flex">
            <div className="hud-glass pointer-events-auto inline-flex items-center gap-2 rounded-sm border px-2.5 py-1">
              <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
              <span className="font-mono-num text-[9.5px] font-semibold tracking-[0.14em] text-[#FAF7F2] uppercase">
                {isVi
                  ? `BÃI KEM PHÚ QUỐC · ${state.filteredVillaCodes.size}/18 BIỆT THỰ · ${formatHourToTimeLabel(state.timeOfDayHours)}`
                  : `BAI KEM PHU QUOC · ${state.filteredVillaCodes.size}/18 VILLAS · ${formatHourToTimeLabel(state.timeOfDayHours)}`}
              </span>
            </div>

            {state.cutawayActive && (
              <div className="hud-glass pointer-events-auto inline-flex items-center gap-2 rounded-sm border px-2.5 py-1">
                <span className="font-mono-num text-[9.5px] font-semibold tracking-[0.12em] text-[#E4BD6F] uppercase">
                  {isVi
                    ? `MẶT CẮT 3D ${selectedVilla.code} · ${state.ambiancePreset.toUpperCase()}`
                    : `3D POCHE CUTAWAY ${selectedVilla.code} · ${state.ambiancePreset.toUpperCase()}`}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onToggleCutaway(false);
                    onChangeCameraMode('aerial');
                  }}
                  className="font-mono-num cursor-pointer text-[9.5px] font-bold text-[#FCA5A5] underline"
                >
                  {isVi ? 'ĐÓNG' : 'EXIT'}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* DESKTOP DOCKED COLLAPSIBLE RIGHT INSPECTOR RAIL (316px, >= 12:1 contrast, zero 3D occlusion!) */}
        <aside
          aria-label={isVi ? 'Bảng thông số biệt thự đang chọn' : 'Selected Villa Spatial Inspector'}
          className={`hidden shrink-0 flex-col overflow-hidden border-l border-white/12 bg-[#0A131E] text-[#FAF7F2] transition-all duration-200 lg:flex ${
            railCollapsed ? 'w-11' : 'w-[316px]'
          }`}
          data-testid="hero-inspector-rail"
        >
          {railCollapsed ? (
            <div className="flex flex-col items-center gap-2 py-2.5">
              <button
                type="button"
                onClick={() => setRailCollapsed(false)}
                aria-label="Expand Villa Inspector"
                className="font-mono-num flex h-8 w-8 cursor-pointer items-center justify-center rounded-sm border border-[#E4BD6F]/50 text-xs font-bold text-[#E4BD6F]"
              >
                &lt;
              </button>
              <span
                className="font-mono-num text-[10px] font-bold tracking-[0.18em] text-[#FAF7F2]"
                style={{ writingMode: 'vertical-rl' }}
              >
                {selectedVilla.code}
              </span>
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-3">
              {/* Villa Identity Header */}
              <div className="flex items-start justify-between gap-2 border-b border-white/12 pb-2.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="font-mono-num text-xs font-bold tracking-[0.12em] text-[#E4BD6F]"
                      data-testid="inspector-villa-code"
                    >
                      {selectedVilla.code}
                    </span>
                    <span
                      className="font-mono-num rounded-sm border px-1.5 py-0.5 text-[8.5px] font-bold tracking-[0.08em] uppercase"
                      style={{
                        backgroundColor: statusMeta.bg,
                        borderColor: statusMeta.border,
                        color: statusMeta.ink,
                      }}
                      data-testid="inspector-villa-status"
                    >
                      {statusMeta.label}
                    </span>
                  </div>
                  <h1 className="font-display mt-0.5 text-[16px] leading-snug font-semibold text-[#FAF7F2]">
                    {isVi ? selectedVilla.nameVi : selectedVilla.nameEn}
                  </h1>
                  <p className="font-mono-num mt-0.5 text-[9.5px] leading-tight text-[#CBD5E1]">
                    {isVi ? selectedVilla.clusterVi : selectedVilla.clusterEn} · +{selectedVilla.elevationM}m ASL · {selectedVilla.bedrooms}BR
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => stepVilla(-1)}
                    aria-label="Previous villa"
                    className="font-mono-num flex h-6 w-6 cursor-pointer items-center justify-center rounded-sm border border-white/20 text-[11px] text-[#FAF7F2] hover:border-[#E4BD6F]"
                  >
                    &lt;
                  </button>
                  <button
                    type="button"
                    onClick={() => stepVilla(1)}
                    aria-label="Next villa"
                    className="font-mono-num flex h-6 w-6 cursor-pointer items-center justify-center rounded-sm border border-white/20 text-[11px] text-[#FAF7F2] hover:border-[#E4BD6F]"
                  >
                    &gt;
                  </button>
                  <button
                    type="button"
                    onClick={() => setRailCollapsed(true)}
                    aria-label="Collapse Inspector Rail"
                    className="font-mono-num flex h-6 w-6 cursor-pointer items-center justify-center rounded-sm border border-white/20 text-[10px] text-[#CBD5E1] hover:border-[#E4BD6F]"
                  >
                    -
                  </button>
                </div>
              </div>

              {/* Active 72h Hold Countdown */}
              {activeHold && activeHold.expiresAtMs > nowMs && (
                <div
                  className="mt-2 rounded-sm border px-2.5 py-1.5"
                  style={{
                    borderColor: 'rgba(251, 191, 36, 0.55)',
                    backgroundColor: 'rgba(245, 158, 11, 0.16)',
                  }}
                  data-testid="inspector-hold-countdown"
                >
                  <div className="flex items-center justify-between text-[9.5px] font-semibold text-[#FDE68A]">
                    <span className="font-mono-num">{activeHold.holdId}</span>
                    <span className="font-mono-num">
                      {formatCountdownMs(activeHold.expiresAtMs - nowMs)}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[9.5px] text-[#FEF3C7]">
                    {isVi
                      ? `Giữ biệt thự 72h (${activeHold.guestMask})`
                      : `Exclusive 72h Hold (${activeHold.guestMask})`}
                  </div>
                </div>
              )}

              {/* Direct Tariff & Spatial Scale Ledger */}
              <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                <div className="rounded-sm border border-white/12 bg-white/5 p-2">
                  <div className="font-mono-num text-[8.5px] tracking-[0.12em] text-[#CBD5E1] uppercase">
                    {isVi ? 'Giá Trực Tiếp / Đêm' : 'Direct ADR / Night'}
                  </div>
                  <div
                    className="font-mono-num mt-0.5 text-sm font-bold text-[#FAF7F2]"
                    data-testid="inspector-tariff"
                  >
                    {formatResortMoney(selectedVilla.baseRateVnd, state.currency, state.locale, {
                      compact: true,
                    })}
                  </div>
                  <div className="font-mono-num text-[9px] text-[#6EE7B7]">
                    -{formatResortMoney(otaSavingsPerNight, state.currency, state.locale, { compact: true })} 18% OTA
                  </div>
                </div>

                <div className="rounded-sm border border-white/12 bg-white/5 p-2">
                  <div className="font-mono-num text-[8.5px] tracking-[0.12em] text-[#CBD5E1] uppercase">
                    {isVi ? 'Diện Tích & Hồ Bơi' : 'Estate & Pool'}
                  </div>
                  <div className="font-mono-num mt-0.5 text-sm font-bold text-[#FAF7F2]">
                    {selectedVilla.areaSqm} m²
                  </div>
                  <div className="font-mono-num text-[9px] text-[#E4BD6F]">
                    {selectedVilla.poolLengthM}m Pool · {selectedVilla.privacyIndex}/100 Priv
                  </div>
                </div>
              </div>

              {/* 3 Live Coastal Microclimate, Tide & Acoustic Telemetry Pills */}
              <div className="mt-2 grid grid-cols-3 gap-1.5" data-testid="inspector-microclimate">
                <div className="rounded-sm border border-white/12 bg-white/5 px-2 py-1.5">
                  <div className="font-mono-num text-[8.5px] text-[#CBD5E1] uppercase">
                    {isVi ? 'Thủy Triều' : 'Tide'}
                  </div>
                  <div className="font-mono-num mt-0.5 text-xs font-bold text-[#FAF7F2]">
                    {micro.tideHeightM}m
                  </div>
                  <div className="font-mono-num text-[8.5px] text-[#6EE7B7]">{micro.tidePhase}</div>
                </div>

                <div className="rounded-sm border border-white/12 bg-white/5 px-2 py-1.5">
                  <div className="font-mono-num text-[8.5px] text-[#CBD5E1] uppercase">
                    {isVi ? 'Tĩnh Lặng' : 'Acoustic'}
                  </div>
                  <div className="font-mono-num mt-0.5 text-xs font-bold text-[#FAF7F2]">
                    {micro.interiorSanctuaryDb} dB
                  </div>
                  <div className="font-mono-num text-[8.5px] text-[#94A3B8]">
                    {micro.exteriorSurfDb} surf
                  </div>
                </div>

                <div className="rounded-sm border border-white/12 bg-white/5 px-2 py-1.5">
                  <div className="font-mono-num text-[8.5px] text-[#CBD5E1] uppercase">
                    {isVi ? 'Tầm Nhìn' : 'Sightline'}
                  </div>
                  <div className="font-mono-num mt-0.5 text-xs font-bold text-[#E4BD6F]">
                    {sightline.clearancePct}%
                  </div>
                  <div className="font-mono-num text-[8.5px] text-[#94A3B8]">
                    {sightline.clearCount}/4 CLEAR
                  </div>
                </div>
              </div>

              {/* Sunset Axis & Wind Strip */}
              <div className="mt-2 rounded-sm border border-white/10 bg-white/4 px-2.5 py-1.5 text-[10px] text-[#E2E8F0]">
                <div className="flex items-center justify-between">
                  <span className="font-medium">
                    {isVi ? 'Hướng Hoàng Hôn' : 'Sunset Exposure'}
                  </span>
                  <span className="font-mono-num text-[#E4BD6F]">
                    {selectedVilla.sunsetBearingLabel} ({selectedVilla.sunsetExposureScore}%)
                  </span>
                </div>
                <div className="mt-0.5 flex items-center justify-between text-[9.5px] text-[#CBD5E1]">
                  <span>
                    {isVi ? 'Sóng & Gió' : 'Wave & Wind'}: {micro.significantWaveHeightM}m · {micro.coastalWindMs} m/s
                  </span>
                  <span>
                    {micro.airTempC}°C / {micro.seaSurfaceTempC}°C
                  </span>
                </div>
              </div>

              {/* Primary 4 Studio Launch Buttons */}
              <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => onJumpToSection('cad-staging')}
                  data-testid="inspector-btn-cad"
                  className="flex cursor-pointer items-center justify-center gap-1.5 rounded-sm border border-[#E4BD6F]/45 bg-[#E4BD6F]/14 px-2 py-1.5 text-[10px] font-semibold tracking-[0.06em] text-[#FAF7F2] uppercase transition-colors hover:bg-[#E4BD6F]/25"
                >
                  <MapPinIcon className="h-3.5 w-3.5 text-[#E4BD6F]" />
                  <span>{isVi ? 'CAD & Nội Thất' : 'CAD & Staging'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onToggleCutaway(false);
                    onChangeCameraMode('terrace-pov');
                  }}
                  data-testid="inspector-btn-terrace-pov"
                  className="flex cursor-pointer items-center justify-center gap-1.5 rounded-sm border border-white/20 bg-white/6 px-2 py-1.5 text-[10px] font-semibold tracking-[0.06em] text-[#FAF7F2] uppercase transition-colors hover:border-[#E4BD6F]"
                >
                  <EyeHorizonIcon className="h-3.5 w-3.5 text-[#E4BD6F]" />
                  <span>{isVi ? 'Hiên Hồ Bơi POV' : 'Terrace POV'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onJumpToSection('tariff-itinerary')}
                  data-testid="inspector-btn-tariff"
                  className="flex cursor-pointer items-center justify-center gap-1.5 rounded-sm border border-white/20 bg-white/6 px-2 py-1.5 text-[10px] font-semibold tracking-[0.06em] text-[#FAF7F2] uppercase transition-colors hover:border-[#E4BD6F]"
                >
                  <CompassIcon className="h-3.5 w-3.5 text-[#E4BD6F]" />
                  <span>{isVi ? 'Báo Giá & Lịch Trình' : 'Tariff & Dossier'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onOpenHoldModal(selectedVilla.code)}
                  data-testid="inspector-btn-hold-409"
                  className="flex cursor-pointer items-center justify-center gap-1.5 rounded-sm border border-[#E4BD6F] bg-[#E4BD6F] px-2 py-1.5 text-[10px] font-bold tracking-[0.06em] text-[#0B1622] uppercase transition-colors hover:bg-[#EED08B]"
                >
                  <LockShieldIcon className="h-3.5 w-3.5" />
                  <span>{isVi ? 'Giữ 72h (409)' : '72h Hold (409)'}</span>
                </button>
              </div>

              {/* Secondary Cutaway & 3D Compare Toggles */}
              <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const next = !state.cutawayActive;
                    onToggleCutaway(next);
                    onChangeCameraMode(next ? 'cutaway' : 'aerial');
                  }}
                  data-testid="inspector-btn-cutaway"
                  className="font-mono-num cursor-pointer rounded-sm border border-white/18 py-1 text-[9.5px] font-semibold text-[#E2E8F0] uppercase hover:border-[#E4BD6F]"
                >
                  {state.cutawayActive
                    ? isVi
                      ? 'Tắt Mặt Cắt 3D'
                      : 'Close Cutaway'
                    : isVi
                      ? 'Mở Mặt Cắt 3D'
                      : '3D Cutaway'}
                </button>

                <button
                  type="button"
                  onClick={() => onToggleCompare(selectedVilla.code)}
                  data-testid="inspector-btn-compare"
                  className="font-mono-num cursor-pointer rounded-sm border border-white/18 py-1 text-[9.5px] font-semibold text-[#E2E8F0] uppercase hover:border-[#E4BD6F]"
                >
                  {isCompared
                    ? isVi
                      ? 'Đang So Sánh'
                      : 'Comparing'
                    : isVi
                      ? '+ So Sánh 3D'
                      : '+ Compare 3D'}
                </button>
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* SLIM DOCKED BOTTOM DIURNAL / CAMERA / CUTAWAY / OVERLAY COMMAND BAR (54px, exact y=900 fit!) */}
      <div
        className="hidden h-[54px] shrink-0 items-center justify-between gap-2 border-t border-white/12 bg-[#0A131E] px-3 text-[#FAF7F2] lg:flex"
        data-testid="hero-command-dock"
      >
          {/* Diurnal Time Scrubber + 4 Lighting Presets */}
          <div className="flex min-w-0 items-center gap-2">
            <span
              className="font-mono-num w-10 shrink-0 text-[11px] font-bold text-[#E4BD6F]"
              data-testid="dock-clock-label"
            >
              {formatHourToTimeLabel(state.timeOfDayHours)}
            </span>
            <input
              type="range"
              min={5.5}
              max={22.0}
              step={0.25}
              value={state.timeOfDayHours}
              onChange={(e) => onChangeTime(Number(e.target.value))}
              aria-label={isVi ? 'Thanh thời gian Phú Quốc' : 'Phu Quoc Diurnal Clock'}
              data-testid="dock-time-slider"
              className="aurelia-slider w-20 xl:w-28"
            />
            <div className="flex items-center gap-1">
              {LIGHTING_PRESETS.map((p) => {
                const active = Math.abs(state.timeOfDayHours - p.hours) < 0.35;
                return (
                  <button
                    key={p.id}
                    type="button"
                    data-testid={`lighting-preset-${p.id}`}
                    onClick={() => {
                      onChangeTime(p.hours);
                      if (p.id === 'night') {
                        onToggleCutaway(false);
                        onChangeCameraMode('beach-club-night');
                      }
                    }}
                    className="font-mono-num cursor-pointer whitespace-nowrap rounded-sm border px-2 py-0.5 text-[9.5px] font-semibold transition-colors"
                    style={{
                      borderColor: active ? '#E4BD6F' : 'rgba(255,255,255,0.16)',
                      backgroundColor: active ? '#E4BD6F' : 'transparent',
                      color: active ? '#0B1622' : '#E2E8F0',
                    }}
                  >
                    {isVi ? p.labelVi : p.labelEn}
                  </button>
                );
              })}
            </div>
          </div>

          <span className="h-5 w-px bg-white/15" aria-hidden="true" />

          {/* All 6 Resort Camera Modes */}
          <div className="flex items-center gap-1" role="group" aria-label="Camera modes">
            {CAMERA_MODES.map((cam) => {
              const active = state.cameraMode === cam.id;
              return (
                <button
                  key={cam.id}
                  type="button"
                  data-testid={`camera-mode-${cam.id}`}
                  onClick={() => {
                    onChangeCameraMode(cam.id);
                    if (cam.id === 'cutaway') {
                      onToggleCutaway(true);
                    } else if (state.cutawayActive) {
                      onToggleCutaway(false);
                    }
                    if (cam.id === 'beach-club-night' && state.timeOfDayHours < 19.2) {
                      onChangeTime(20.5);
                    }
                  }}
                  className="font-mono-num cursor-pointer whitespace-nowrap rounded-sm border px-1.5 py-0.5 text-[9.5px] font-semibold transition-colors"
                  style={{
                    borderColor: active ? '#E4BD6F' : 'rgba(255,255,255,0.16)',
                    backgroundColor: active ? 'rgba(228,189,111,0.24)' : 'transparent',
                    color: active ? '#FDE68A' : '#CBD5E1',
                  }}
                >
                  {isVi ? cam.labelVi : cam.labelEn}
                </button>
              );
            })}
          </div>

          <span className="h-5 w-px bg-white/15" aria-hidden="true" />

          {/* Sea Breeze + Sightline Lasers + Overlay Select */}
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              data-testid="dock-breeze-toggle"
              onClick={() => onChangeSeaBreeze(state.seaBreeze === 'calm' ? 'breeze' : 'calm')}
              className="font-mono-num inline-flex cursor-pointer items-center gap-1 rounded-sm border px-1.5 py-0.5 text-[9.5px] font-semibold uppercase"
              style={{
                borderColor:
                  state.seaBreeze === 'breeze' ? '#38BDF8' : 'rgba(255,255,255,0.18)',
                backgroundColor:
                  state.seaBreeze === 'breeze' ? 'rgba(56,189,248,0.18)' : 'transparent',
                color: state.seaBreeze === 'breeze' ? '#7DD3FC' : '#CBD5E1',
              }}
            >
              <WavesIcon className="h-3 w-3" />
              <span>{state.seaBreeze === 'breeze' ? 'Breeze' : 'Calm'}</span>
            </button>

            <button
              type="button"
              data-testid="dock-sightlines-toggle"
              onClick={() => onToggleSightlines(!state.showSightlineLasers)}
              className="font-mono-num cursor-pointer rounded-sm border px-1.5 py-0.5 text-[9.5px] font-semibold uppercase"
              style={{
                borderColor: state.showSightlineLasers ? '#34D399' : 'rgba(255,255,255,0.18)',
                backgroundColor: state.showSightlineLasers
                  ? 'rgba(16,185,129,0.2)'
                  : 'transparent',
                color: state.showSightlineLasers ? '#6EE7B7' : '#CBD5E1',
              }}
            >
              {isVi ? 'Tầm Nhìn' : 'Sightlines'}
            </button>

            <select
              aria-label={isVi ? 'Lớp phân tích 3D' : '3D Analytical Overlay'}
              data-testid="dock-overlay-select"
              value={state.overlayMode}
              onChange={(e) => onChangeOverlayMode(e.target.value as CoveOverlayMode)}
              className="font-mono-num cursor-pointer rounded-sm border border-white/20 bg-[#0B1622] px-1.5 py-0.5 text-[9.5px] font-semibold text-[#FAF7F2] focus:border-[#E4BD6F] focus:outline-none"
            >
              {OVERLAY_OPTIONS.map((ov) => (
                <option key={ov.id} value={ov.id}>
                  {isVi ? ov.labelVi : ov.labelEn}
                </option>
              ))}
            </select>
          </div>
      </div>

      {/* MOBILE COMPACT INSPECTOR & CONTROLS STRIP (<lg, 0px overflow at 390x844) */}
      <div className="border-t border-white/12 bg-[#0B1622] px-3 py-3 text-[#FAF7F2] lg:hidden">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-mono-num text-xs font-bold text-[#E4BD6F]">
                {selectedVilla.code}
              </span>
              <span
                className="font-mono-num rounded-sm border px-1.5 py-0.5 text-[8.5px] font-bold uppercase"
                style={{
                  backgroundColor: statusMeta.bg,
                  borderColor: statusMeta.border,
                  color: statusMeta.ink,
                }}
              >
                {statusMeta.label}
              </span>
            </div>
            <div className="font-display truncate text-base font-semibold text-[#FAF7F2]">
              {isVi ? selectedVilla.nameVi : selectedVilla.nameEn}
            </div>
          </div>
          <div className="shrink-0 text-right">
            <div className="font-mono-num text-sm font-bold text-[#FAF7F2]">
              {formatResortMoney(selectedVilla.baseRateVnd, state.currency, state.locale, {
                compact: true,
              })}
            </div>
            <div className="font-mono-num text-[10px] text-[#6EE7B7]">
              +{selectedVilla.elevationM}m · {selectedVilla.areaSqm}m² · {selectedVilla.bedrooms}BR
            </div>
          </div>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {LIGHTING_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onChangeTime(p.hours)}
              className="font-mono-num cursor-pointer rounded-sm border px-2 py-1 text-[9.5px] font-semibold"
              style={{
                borderColor:
                  Math.abs(state.timeOfDayHours - p.hours) < 0.35
                    ? '#E4BD6F'
                    : 'rgba(255,255,255,0.18)',
                backgroundColor:
                  Math.abs(state.timeOfDayHours - p.hours) < 0.35 ? '#E4BD6F' : 'transparent',
                color:
                  Math.abs(state.timeOfDayHours - p.hours) < 0.35 ? '#0B1622' : '#E2E8F0',
              }}
            >
              {isVi ? p.labelVi : p.labelEn}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              onToggleCutaway(true);
              onChangeCameraMode('cutaway');
            }}
            className="font-mono-num cursor-pointer rounded-sm border border-[#E4BD6F]/55 px-2 py-1 text-[9.5px] font-semibold text-[#E4BD6F]"
          >
            {isVi ? 'Mặt Cắt 3D' : '3D Cutaway'}
          </button>
          <button
            type="button"
            onClick={() => onOpenHoldModal(selectedVilla.code)}
            className="font-mono-num cursor-pointer rounded-sm bg-[#E4BD6F] px-2.5 py-1 text-[9.5px] font-bold text-[#0B1622] uppercase"
          >
            {isVi ? 'Giữ 72h' : '72h Hold'}
          </button>
        </div>
      </div>
    </section>
  );
};
