import React, { useMemo, useRef, useState } from 'react';
import { getVilla18ByCode } from '../data/villas18';
import { formatResortMoney } from '../engines/currencyEngine';
import { formatHourToTimeLabel } from '../engines/phuQuocCove3dEngine';
import {
  INTERIOR_AMBIANCE_PRESETS,
  computeFloorplanSolarProjection,
  computeVillaStagingBom,
  validateVillaAreaConservation,
} from '../engines/villaCadEngine';
import type { Locale } from '../engines/catalog';
import type {
  CadMeasurementPin,
  CurrencyCode,
  InteriorAmbiancePreset,
  ResortSeasonId,
} from '../types/resortContract';

export interface VillaFloorplanStudioProps {
  readonly locale: Locale;
  readonly currency: CurrencyCode;
  readonly selectedVillaCode: string;
  readonly ambiancePreset: InteriorAmbiancePreset;
  readonly activeRoomId: string | null;
  readonly measurementPins: readonly CadMeasurementPin[];
  readonly timeOfDayHours: number;
  readonly season: ResortSeasonId;
  readonly onChangeAmbiance: (preset: InteriorAmbiancePreset) => void;
  readonly onSelectRoom: (roomId: string | null) => void;
  readonly onAddMeasurementPin: (pin: CadMeasurementPin) => void;
  readonly onClearMeasurements: () => void;
  readonly onChangeSeason: (season: ResortSeasonId) => void;
  readonly onLaunch3dCutaway: () => void;
}

const SEASONS: ReadonlyArray<{ id: ResortSeasonId; labelEn: string; labelVi: string }> = [
  { id: 'vernal', labelEn: 'Vernal Dry', labelVi: 'Xuân Khô' },
  { id: 'summer', labelEn: 'Summer Solstice', labelVi: 'Hạ Chí' },
  { id: 'autumnal', labelEn: 'Autumn Transition', labelVi: 'Thu Chuyển Mùa' },
  { id: 'winter', labelEn: 'Winter Peak', labelVi: 'Đông Cao Điểm' },
];

export const VillaFloorplanStudio: React.FC<VillaFloorplanStudioProps> = ({
  locale,
  currency,
  selectedVillaCode,
  ambiancePreset,
  activeRoomId,
  measurementPins,
  timeOfDayHours,
  season,
  onChangeAmbiance,
  onSelectRoom,
  onAddMeasurementPin,
  onClearMeasurements,
  onChangeSeason,
  onLaunch3dCutaway,
}) => {
  const isVi = locale === 'vi';
  const [rulerMode, setRulerMode] = useState(false);
  const [unit, setUnit] = useState<'m' | 'ft'>('m');
  const [draftStart, setDraftStart] = useState<readonly [number, number] | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const villa = useMemo(() => getVilla18ByCode(selectedVillaCode), [selectedVillaCode]);
  const areaCheck = useMemo(() => validateVillaAreaConservation(villa), [villa]);
  const stagingBom = useMemo(
    () => computeVillaStagingBom(villa, ambiancePreset),
    [villa, ambiancePreset],
  );
  const solarProj = useMemo(
    () => computeFloorplanSolarProjection(villa, timeOfDayHours, season),
    [villa, timeOfDayHours, season],
  );
  const activePalette = INTERIOR_AMBIANCE_PRESETS[ambiancePreset];

  const padX = 2.4;
  const padY = 2.4;
  const vbW = villa.planWidthM + padX * 2;
  const vbH = villa.planDepthM + padY * 2;

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!rulerMode || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const clickX = ((e.clientX - rect.left) / rect.width) * vbW - padX;
    const clickY = ((e.clientY - rect.top) / rect.height) * vbH - padY;
    const clampedX = Math.max(0, Math.min(villa.planWidthM, Number(clickX.toFixed(2))));
    const clampedY = Math.max(0, Math.min(villa.planDepthM, Number(clickY.toFixed(2))));

    if (!draftStart) {
      setDraftStart([clampedX, clampedY]);
    } else {
      const lengthM = Number(
        Math.hypot(clampedX - draftStart[0], clampedY - draftStart[1]).toFixed(2),
      );
      if (lengthM > 0.2) {
        onAddMeasurementPin({
          id: `pin-${Date.now()}-${measurementPins.length + 1}`,
          startM: draftStart,
          endM: [clampedX, clampedY],
          lengthM,
          label: `M${measurementPins.length + 1}`,
        });
      }
      setDraftStart(null);
    }
  };

  const addQuickPoolMeasurement = () => {
    const pool = villa.rooms.find((r) => r.zone === 'pool');
    if (!pool) return;
    onAddMeasurementPin({
      id: `pin-pool-${Date.now()}`,
      startM: [pool.x, pool.y + pool.h * 0.5],
      endM: [pool.x + pool.w, pool.y + pool.h * 0.5],
      lengthM: Number(pool.w.toFixed(2)),
      label: 'POOL',
    });
  };

  return (
    <section
      id="cad-staging"
      className="no-print border-b py-12"
      style={{
        borderColor: 'var(--border-hairline)',
        backgroundColor: 'var(--bg-surface)',
      }}
      data-testid="studio-cad-floorplan"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b pb-5" style={{ borderColor: 'var(--border-hairline)' }}>
          <div>
            <div className="font-mono-num text-[10.5px] font-semibold tracking-[0.2em] text-[var(--accent-terracotta)] uppercase">
              {isVi
                ? 'STUDIO 02 · BẢN VẼ CAD 2D/3D, THƯỚC ĐO & CẤU HÌNH NỘI THẤT'
                : 'STUDIO 02 · 2D/3D VILLA CAD FLOORPLAN, RULER & AMBIANCE STAGING'}
            </div>
            <h2 className="font-display mt-1 text-2xl font-semibold text-[var(--ink-primary)] sm:text-3xl">
              {villa.code} · {isVi ? villa.nameVi : villa.nameEn}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              data-testid="cad-area-conservation"
              className="font-mono-num rounded-sm border px-2.5 py-1 text-[10px] font-semibold"
              style={{
                borderColor: 'var(--accent-sage)',
                color: 'var(--accent-sage)',
              }}
            >
              AREA CONSERVATION: {areaCheck.sumRoomsSqm.toFixed(2)} / {areaCheck.declaredAreaSqm.toFixed(2)} m² (Delta {areaCheck.deltaSqm.toFixed(2)})
            </span>
            <button
              type="button"
              data-testid="cad-launch-3d-cutaway"
              onClick={onLaunch3dCutaway}
              className="btn-terracotta font-mono-num cursor-pointer rounded-sm px-3 py-1.5 text-[10.5px] font-semibold uppercase"
            >
              {isVi ? 'Xem Mặt Cắt 3D Thực Tế' : 'Inspect Live 3D Cutaway'}
            </button>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* LEFT: Interactive Vector CAD Canvas + Sun-Shadow Projection + 2-Point Ruler */}
          <div className="surface-card rounded-sm p-4 lg:col-span-7">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  data-testid="cad-ruler-toggle"
                  onClick={() => {
                    setRulerMode((prev) => !prev);
                    setDraftStart(null);
                  }}
                  className="font-mono-num cursor-pointer rounded-sm border px-2.5 py-1 text-[10px] font-semibold uppercase"
                  style={{
                    borderColor: rulerMode ? 'var(--accent-terracotta)' : 'var(--border-strong)',
                    backgroundColor: rulerMode ? 'var(--accent-terracotta)' : 'transparent',
                    color: rulerMode ? '#faf7f2' : 'var(--ink-primary)',
                  }}
                >
                  {rulerMode
                    ? isVi
                      ? 'Đang Đo (Nhấn 2 Điểm)'
                      : 'Ruler Active (Click 2 Pts)'
                    : isVi
                      ? 'Bật Thước Đo CAD'
                      : '2-Pt CAD Ruler'}
                </button>
                <button
                  type="button"
                  data-testid="cad-quick-measure-pool"
                  onClick={addQuickPoolMeasurement}
                  className="btn-outline font-mono-num cursor-pointer rounded-sm px-2.5 py-1 text-[10px] font-semibold uppercase"
                >
                  {isVi ? '+ Đo Chiều Dài Hồ Bơi' : '+ Measure Pool Span'}
                </button>
                <button
                  type="button"
                  onClick={() => setUnit((prev) => (prev === 'm' ? 'ft' : 'm'))}
                  className="btn-outline font-mono-num cursor-pointer rounded-sm px-2 py-1 text-[10px] font-semibold uppercase"
                >
                  {unit === 'm' ? 'METERS' : 'FEET'}
                </button>
                {measurementPins.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearMeasurements}
                    className="font-mono-num cursor-pointer rounded-sm border border-red-500/40 px-2 py-1 text-[10px] font-semibold text-red-500 uppercase"
                  >
                    {isVi ? 'Xóa Thước' : 'Clear'}
                  </button>
                )}
              </div>

              {/* Season Solstice Switch synced 1:1 to 3D Sky & Sun Projection */}
              <div className="flex flex-wrap items-center gap-1">
                {SEASONS.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onChangeSeason(s.id)}
                    className="font-mono-num cursor-pointer rounded-sm border px-1.5 py-0.5 text-[9.5px] font-semibold"
                    style={{
                      borderColor:
                        season === s.id ? 'var(--accent-terracotta)' : 'var(--border-hairline)',
                      backgroundColor:
                        season === s.id
                          ? 'color-mix(in srgb, var(--accent-terracotta) 16%, transparent)'
                          : 'transparent',
                      color: 'var(--ink-primary)',
                    }}
                  >
                    {isVi ? s.labelVi : s.labelEn}
                  </button>
                ))}
              </div>
            </div>

            {/* Scaled True-Metric Vector CAD Floorplan SVG */}
            <div
              className="relative overflow-hidden rounded-sm border"
              style={{
                borderColor: 'var(--border-strong)',
                backgroundColor: 'var(--bg-elevated)',
              }}
            >
              <svg
                ref={svgRef}
                viewBox={`0 0 ${vbW} ${vbH}`}
                onClick={handleSvgClick}
                className={`h-auto w-full ${rulerMode ? 'cursor-crosshair' : 'cursor-pointer'}`}
                role="img"
                aria-label={`${villa.code} scaled CAD architectural floorplan`}
              >
                <defs>
                  <pattern id="cad-meter-grid" width="1" height="1" patternUnits="userSpaceOnUse">
                    <path
                      d="M 1 0 L 0 0 0 1"
                      fill="none"
                      stroke="var(--border-hairline)"
                      strokeWidth="0.04"
                    />
                  </pattern>
                </defs>

                <rect x="0" y="0" width={vbW} height={vbH} fill="var(--bg-elevated)" />
                <rect x="0" y="0" width={vbW} height={vbH} fill="url(#cad-meter-grid)" />

                {/* Seaward Horizon Header Indicator */}
                <text
                  x={vbW * 0.5}
                  y={1.25}
                  textAnchor="middle"
                  fill="var(--accent-sage)"
                  fontSize={0.55}
                  fontWeight="700"
                  fontFamily="JetBrains Mono, monospace"
                >
                  BAI KEM SEA HORIZON · {villa.sunsetBearingLabel} · SUN {formatHourToTimeLabel(timeOfDayHours)} (ALT {solarProj.sunElevationDeg} DEG)
                </text>

                <g transform={`translate(${padX}, ${padY})`}>
                  {/* Scaled Architectural Room Polygons */}
                  {villa.rooms.map((room) => {
                    const isActive = activeRoomId === room.id;
                    const fill =
                      room.zone === 'pool'
                        ? 'rgba(30, 198, 208, 0.34)'
                        : room.zone === 'outdoor'
                          ? activePalette.wallHex
                          : activePalette.linenHex;
                    const report = solarProj.roomReports.find((r) => r.roomId === room.id);

                    return (
                      <g
                        key={room.id}
                        onClick={(ev) => {
                          if (rulerMode) return;
                          ev.stopPropagation();
                          onSelectRoom(room.id);
                        }}
                      >
                        <rect
                          x={room.x}
                          y={room.y}
                          width={room.w}
                          height={room.h}
                          fill={fill}
                          stroke={isActive ? '#b4532a' : '#2a2520'}
                          strokeWidth={isActive ? 0.24 : 0.12}
                        />

                        {/* Live Solar Penetration Sun-Patch Clip inside Indoor Suites */}
                        {room.zone === 'indoor' &&
                          report &&
                          report.directSunPatchDepthRatio > 0 && (
                            <rect
                              x={room.x + 0.15}
                              y={room.y + 0.12}
                              width={Math.max(0.4, room.w - 0.3)}
                              height={room.h * report.directSunPatchDepthRatio}
                              fill="rgba(245, 166, 75, 0.26)"
                              pointerEvents="none"
                            />
                          )}

                        {/* Architectural Furniture Schematics */}
                        {room.furnitureKind === 'master-bed' || room.furnitureKind === 'guest-bed' ? (
                          <g pointerEvents="none" opacity="0.65">
                            <rect
                              x={room.x + room.w * 0.24}
                              y={room.y + room.h * 0.25}
                              width={room.w * 0.52}
                              height={room.h * 0.44}
                              fill={activePalette.timberHex}
                              fillOpacity="0.22"
                              stroke={activePalette.timberHex}
                              strokeWidth="0.08"
                            />
                          </g>
                        ) : room.furnitureKind === 'bath-spa' ? (
                          <ellipse
                            cx={room.x + room.w * 0.5}
                            cy={room.y + room.h * 0.48}
                            rx={room.w * 0.28}
                            ry={room.h * 0.22}
                            fill="none"
                            stroke="var(--accent-sage)"
                            strokeWidth="0.1"
                            pointerEvents="none"
                          />
                        ) : null}

                        <text
                          x={room.x + room.w * 0.5}
                          y={room.y + room.h * 0.46}
                          textAnchor="middle"
                          fill="#1c1917"
                          fontSize={Math.min(0.62, room.w * 0.085)}
                          fontWeight="700"
                          fontFamily="JetBrains Mono, monospace"
                          pointerEvents="none"
                        >
                          {(isVi ? room.nameVi : room.nameEn).slice(0, 24)}
                        </text>
                        <text
                          x={room.x + room.w * 0.5}
                          y={room.y + room.h * 0.66}
                          textAnchor="middle"
                          fill="#564f47"
                          fontSize={Math.min(0.52, room.w * 0.07)}
                          fontFamily="JetBrains Mono, monospace"
                          pointerEvents="none"
                        >
                          {room.areaSqm.toFixed(1)} m²{report ? ` · ${report.daylightLux} lx` : ''}
                        </text>
                      </g>
                    );
                  })}

                  {/* Synced Solar Vector Arrow casting live shadow bearing */}
                  {solarProj.sunElevationDeg > 0 && (
                    <g pointerEvents="none">
                      <line
                        x1={villa.planWidthM - 2.2}
                        y1={1.6}
                        x2={villa.planWidthM - 2.2 + solarProj.shadowVectorX * 1.4}
                        y2={1.6 + solarProj.shadowVectorY * 1.4}
                        stroke="#d97706"
                        strokeWidth="0.2"
                      />
                      <circle cx={villa.planWidthM - 2.2} cy={1.6} r="0.42" fill="#f59e0b" />
                    </g>
                  )}

                  {/* Interactive 2-Point CAD Measurement Ruler Lines */}
                  {measurementPins.map((pin) => {
                    const mx = (pin.startM[0] + pin.endM[0]) * 0.5;
                    const my = (pin.startM[1] + pin.endM[1]) * 0.5;
                    const distLabel =
                      unit === 'ft'
                        ? `${(pin.lengthM * 3.28084).toFixed(1)} ft`
                        : `${pin.lengthM.toFixed(2)} m`;
                    return (
                      <g key={pin.id} pointerEvents="none">
                        <line
                          x1={pin.startM[0]}
                          y1={pin.startM[1]}
                          x2={pin.endM[0]}
                          y2={pin.endM[1]}
                          stroke="#b4532a"
                          strokeWidth="0.16"
                          strokeDasharray="0.4 0.25"
                        />
                        <circle cx={pin.startM[0]} cy={pin.startM[1]} r="0.28" fill="#b4532a" />
                        <circle cx={pin.endM[0]} cy={pin.endM[1]} r="0.28" fill="#b4532a" />
                        <rect
                          x={mx - 2.2}
                          y={my - 0.65}
                          width="4.4"
                          height="1.2"
                          rx="0.2"
                          fill="#0b1622"
                        />
                        <text
                          x={mx}
                          y={my + 0.18}
                          textAnchor="middle"
                          fill="#f2c879"
                          fontSize="0.56"
                          fontWeight="700"
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {distLabel}
                        </text>
                      </g>
                    );
                  })}

                  {draftStart && (
                    <circle
                      cx={draftStart[0]}
                      cy={draftStart[1]}
                      r="0.34"
                      fill="#f59e0b"
                      stroke="#0b1622"
                      strokeWidth="0.1"
                    />
                  )}
                </g>

                {/* Bottom Metric Dimension Footer */}
                <text
                  x={vbW * 0.5}
                  y={vbH - 0.7}
                  textAnchor="middle"
                  fill="var(--ink-muted)"
                  fontSize={0.5}
                  fontFamily="JetBrains Mono, monospace"
                >
                  SPAN {villa.planWidthM.toFixed(1)}m x {villa.planDepthM.toFixed(1)}m · INDOOR {villa.indoorSqm}m² · OUTDOOR/POOL {villa.outdoorSqm}m² · COOLING {solarProj.totalCoolingKw} kW
                </text>
              </svg>
            </div>
          </div>

          {/* RIGHT: 3 Interior Ambiance / Staging Presets + Live BOM Delta + Room Daylight Table */}
          <div className="flex flex-col gap-4 lg:col-span-5">
            <div className="surface-card rounded-sm p-4">
              <div className="font-mono-num text-[10px] font-semibold tracking-[0.16em] text-[var(--accent-terracotta)] uppercase">
                {isVi
                  ? 'CẤU HÌNH NỘI THẤT & CHẤT LIỆU 3D CUTAWAY'
                  : 'INTERIOR AMBIANCE & 3D CUTAWAY MATERIAL CONFIGURATOR'}
              </div>
              <div className="mt-3 grid grid-cols-1 gap-2">
                {(
                  ['tropical-teak', 'coastal-travertine', 'wellness-sanctuary'] as const
                ).map((presetId) => {
                  const p = INTERIOR_AMBIANCE_PRESETS[presetId];
                  const bom = computeVillaStagingBom(villa, presetId);
                  const active = ambiancePreset === presetId;
                  return (
                    <button
                      key={presetId}
                      type="button"
                      data-testid={`ambiance-preset-${presetId}`}
                      onClick={() => onChangeAmbiance(presetId)}
                      className="flex cursor-pointer items-center justify-between gap-3 rounded-sm border p-3 text-left transition-colors"
                      style={{
                        borderColor: active
                          ? 'var(--accent-terracotta)'
                          : 'var(--border-hairline)',
                        backgroundColor: active
                          ? 'color-mix(in srgb, var(--accent-terracotta) 10%, var(--bg-surface))'
                          : 'var(--bg-canvas)',
                      }}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-[var(--ink-primary)]">
                            {isVi ? p.nameVi : p.nameEn}
                          </span>
                          <span className="font-mono-num text-[9.5px] text-[var(--ink-muted)]">
                            {p.lightingKelvin}K
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-[var(--ink-secondary)]">
                          {isVi ? p.subtitleVi : p.subtitleEn}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <div className="flex items-center gap-1">
                          {[p.floorHex, p.wallHex, p.accentHex].map((hex) => (
                            <span
                              key={hex}
                              className="h-3.5 w-3.5 rounded-full border border-black/15"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>
                        <span className="font-mono-num text-[10.5px] font-bold text-[var(--accent-sage)]">
                          {bom.totalVnd === 0
                            ? isVi
                              ? 'BAO GỒM'
                              : 'INCLUDED'
                            : `+${formatResortMoney(bom.totalVnd, currency, locale, { compact: true })}`}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Itemized Staging BOM Delta feeding directly into Reservation Quote */}
              <div
                className="mt-3 rounded-sm border p-3"
                style={{
                  borderColor: 'var(--border-hairline)',
                  backgroundColor: 'var(--bg-elevated)',
                }}
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono-num text-[9.5px] font-semibold tracking-[0.12em] text-[var(--ink-muted)] uppercase">
                    {isVi ? 'BẢNG KÊ CHUẨN BỊ PHÒNG (BOM)' : 'IN-VILLA STAGING BOM DELTA'}
                  </span>
                  <span className="font-mono-num text-xs font-bold text-[var(--accent-terracotta)]" data-testid="staging-bom-total">
                    +{formatResortMoney(stagingBom.totalVnd, currency, locale)}
                  </span>
                </div>
                <ul className="mt-2 space-y-1.5">
                  {stagingBom.lines.map((line) => (
                    <li
                      key={line.id}
                      className="flex items-center justify-between gap-2 text-[11px] text-[var(--ink-secondary)]"
                    >
                      <span className="truncate">{isVi ? line.labelVi : line.labelEn}</span>
                      <span className="font-mono-num shrink-0 font-semibold text-[var(--ink-primary)]">
                        {line.amountVnd === 0
                          ? isVi
                            ? '0'
                            : 'Complimentary'
                          : formatResortMoney(line.amountVnd, currency, locale, { compact: true })}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Room-by-Room Daylight Lux & HVAC Load Breakdown */}
            <div className="surface-card rounded-sm p-4">
              <div className="flex items-center justify-between">
                <span className="font-mono-num text-[10px] font-semibold tracking-[0.14em] text-[var(--ink-muted)] uppercase">
                  {isVi ? 'PHÂN TÍCH ÁNH SÁNG & TẢI LẠNH THEO PHÒNG' : 'ROOM DAYLIGHT LUX & COOLING LOAD'}
                </span>
                <span className="font-mono-num text-[10px] font-bold text-[var(--accent-sage)]">
                  {solarProj.totalCoolingKw} kW
                </span>
              </div>
              <div className="mt-2.5 space-y-1.5">
                {villa.rooms.map((room) => {
                  const rep = solarProj.roomReports.find((r) => r.roomId === room.id);
                  const active = activeRoomId === room.id;
                  return (
                    <button
                      key={room.id}
                      type="button"
                      onClick={() => onSelectRoom(room.id)}
                      className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-sm border px-2.5 py-1.5 text-left text-[11px] transition-colors"
                      style={{
                        borderColor: active
                          ? 'var(--accent-terracotta)'
                          : 'var(--border-hairline)',
                        backgroundColor: active ? 'var(--bg-elevated)' : 'transparent',
                      }}
                    >
                      <span className="truncate font-medium text-[var(--ink-primary)]">
                        {isVi ? room.nameVi : room.nameEn}
                      </span>
                      <span className="font-mono-num shrink-0 text-[10.5px] text-[var(--ink-secondary)]">
                        {room.areaSqm.toFixed(1)}m² · {rep?.daylightLux ?? 0} lx
                        {rep && rep.hvacCoolingKw > 0 ? ` · ${rep.hvacCoolingKw}kW` : ''}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default VillaFloorplanStudio;
