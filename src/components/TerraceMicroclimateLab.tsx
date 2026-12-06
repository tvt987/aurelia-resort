import React, { useMemo } from 'react';
import { getVilla18ByCode } from '../data/villas18';
import {
  computeCoastalMicroclimate,
  probeCoastalSightlinesForVilla,
} from '../engines/microclimateEngine';
import { formatHourToTimeLabel } from '../engines/phuQuocCove3dEngine';
import type { Locale } from '../engines/catalog';
import type {
  CoastalLandmarkId,
  ResortSeasonId,
} from '../types/resortContract';

export interface TerraceMicroclimateLabProps {
  readonly locale: Locale;
  readonly selectedVillaCode: string;
  readonly timeOfDayHours: number;
  readonly season: ResortSeasonId;
  readonly seaBreeze: 'calm' | 'breeze';
  readonly showSightlineLasers: boolean;
  readonly activeLandmarkId: CoastalLandmarkId;
  readonly onToggleSightlines: (show: boolean) => void;
  readonly onSelectLandmark: (id: CoastalLandmarkId) => void;
  readonly onChangeSeaBreeze: (breeze: 'calm' | 'breeze') => void;
  readonly onChangeTime: (hours: number) => void;
  readonly onEnterTerracePov: () => void;
}

export const TerraceMicroclimateLab: React.FC<TerraceMicroclimateLabProps> = ({
  locale,
  selectedVillaCode,
  timeOfDayHours,
  season,
  seaBreeze,
  showSightlineLasers,
  activeLandmarkId,
  onToggleSightlines,
  onSelectLandmark,
  onChangeSeaBreeze,
  onChangeTime,
  onEnterTerracePov,
}) => {
  const isVi = locale === 'vi';
  const villa = useMemo(() => getVilla18ByCode(selectedVillaCode), [selectedVillaCode]);
  const micro = useMemo(
    () => computeCoastalMicroclimate(villa, timeOfDayHours, season, seaBreeze),
    [villa, timeOfDayHours, season, seaBreeze],
  );
  const sightline = useMemo(() => probeCoastalSightlinesForVilla(villa), [villa]);

  // 24h semidiurnal Bai Kem tide curve polyline
  const tideSeries = useMemo(() => {
    const pts: Array<{ hour: number; h: number }> = [];
    for (let h = 0; h <= 24; h += 1) {
      const m = computeCoastalMicroclimate(villa, h, season, seaBreeze);
      pts.push({ hour: h, h: m.tideHeightM });
    }
    return pts;
  }, [villa, season, seaBreeze]);

  const tidePolyline = tideSeries
    .map((pt) => {
      const x = 32 + (pt.hour / 24) * 448;
      const y = 128 - ((pt.h - 0.1) / 1.6) * 96;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  const markerX = 32 + (timeOfDayHours / 24) * 448;
  const markerY = 128 - ((micro.tideHeightM - 0.1) / 1.6) * 96;

  return (
    <section
      id="terrace-microclimate"
      className="no-print border-b py-12"
      style={{
        borderColor: 'var(--border-hairline)',
        backgroundColor: 'var(--bg-canvas)',
      }}
      data-testid="studio-terrace-microclimate"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b pb-5" style={{ borderColor: 'var(--border-hairline)' }}>
          <div>
            <div className="font-mono-num text-[10.5px] font-semibold tracking-[0.2em] text-[var(--accent-terracotta)] uppercase">
              {isVi
                ? 'STUDIO 03 · TẦM NHÌN HIÊN HỒ BƠI, THỦY TRIỀU & VI KHÍ HẬU BÃI KEM'
                : 'STUDIO 03 · PRIVATE TERRACE POV, TIDE, WAVE & ACOUSTIC SANCTUARY TELEMETRY'}
            </div>
            <h2 className="font-display mt-1 text-2xl font-semibold text-[var(--ink-primary)] sm:text-3xl">
              {isVi
                ? `Phân Tích Vật Lý Bờ Biển & Tầm Nhìn ${villa.code} (+${villa.elevationM}m ASL)`
                : `Coastal Physics, Ray-vs-AABB Sightlines & Tide Lab — ${villa.code} (+${villa.elevationM}m ASL)`}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onChangeSeaBreeze(seaBreeze === 'calm' ? 'breeze' : 'calm')}
              className="btn-outline font-mono-num cursor-pointer rounded-sm px-3 py-1.5 text-[10.5px] font-semibold uppercase"
            >
              {seaBreeze === 'breeze'
                ? isVi
                  ? 'Chế Độ: Gió Biển 14 Knots'
                  : 'Mode: Tropical Breeze (0.68m Hs)'
                : isVi
                  ? 'Chế Độ: Mặt Biển Êm 4 Knots'
                  : 'Mode: Calm Glass Sea (0.24m Hs)'}
            </button>
            <button
              type="button"
              onClick={onEnterTerracePov}
              data-testid="lab-enter-terrace-pov"
              className="btn-terracotta font-mono-num cursor-pointer rounded-sm px-3 py-1.5 text-[10.5px] font-semibold uppercase"
            >
              {isVi ? 'Đưa Camera Ra Hiên Hồ Bơi' : 'Aim 3D Camera to Terrace POV'}
            </button>
          </div>
        </div>

        {/* 6 Live Physical Microclimate Readouts */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            {
              label: isVi ? 'Mực Thủy Triều' : 'Semidiurnal Tide',
              val: `${micro.tideHeightM.toFixed(2)} m`,
              sub: `${micro.tidePhase} · ${formatHourToTimeLabel(timeOfDayHours)}`,
            },
            {
              label: isVi ? 'Sóng & Chu Kỳ' : 'Wave Hs / Tp',
              val: `${micro.significantWaveHeightM} m`,
              sub: `Period ${micro.wavePeriodSec}s`,
            },
            {
              label: isVi ? 'Gió Ở Độ Cao Biệt Thự' : `Wind @ +${villa.elevationM}m`,
              val: `${micro.coastalWindMs} m/s`,
              sub: 'Power-law z^0.24',
            },
            {
              label: isVi ? 'Âm Thanh Sóng Biển' : 'Exterior Surf',
              val: `${micro.exteriorSurfDb} dB`,
              sub: isVi ? 'Giảm theo độ cao' : 'Elevation attenuated',
            },
            {
              label: isVi ? 'Độ Tĩnh Nội Thất' : 'Interior Sanctuary',
              val: `${micro.interiorSanctuaryDb} dB`,
              sub: 'STC-36 Teak Low-E',
            },
            {
              label: isVi ? 'Nhiệt Độ & UV' : 'Sea / Air / UV',
              val: `${micro.airTempC}°C`,
              sub: `Sea ${micro.seaSurfaceTempC}°C · UV ${micro.uvIndex}`,
            },
          ].map((kpi) => (
            <div key={kpi.label} className="surface-card rounded-sm p-3">
              <div className="font-mono-num text-[9px] font-semibold tracking-[0.1em] text-[var(--ink-muted)] uppercase">
                {kpi.label}
              </div>
              <div className="font-mono-num mt-1 text-lg font-bold text-[var(--ink-primary)]">
                {kpi.val}
              </div>
              <div className="font-mono-num text-[10px] text-[var(--accent-sage)]">{kpi.sub}</div>
            </div>
          ))}
        </div>

        <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Interactive 24h Semidiurnal Tide Chart */}
          <div className="surface-card rounded-sm p-4 lg:col-span-6">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono-num text-[10px] font-semibold tracking-[0.14em] text-[var(--ink-muted)] uppercase">
                {isVi
                  ? 'BIỂU ĐỒ THỦY TRIỀU BÁN NHẬT TRIỀU 24H (M2 + K1)'
                  : '24H BAI KEM SEMIDIURNAL TIDE CURVE (M2 + K1 HARMONICS)'}
              </span>
              <span className="font-mono-num text-[10px] font-bold text-[var(--accent-terracotta)]">
                {formatHourToTimeLabel(timeOfDayHours)} · {micro.tideHeightM}m
              </span>
            </div>

            <svg viewBox="0 0 500 156" className="mt-3 h-auto w-full" role="img" aria-label="24-hour Phu Quoc tide curve">
              <rect x="32" y="16" width="448" height="114" fill="var(--bg-elevated)" rx="2" />
              {[0.4, 0.8, 1.2, 1.6].map((level) => {
                const y = 128 - ((level - 0.1) / 1.6) * 96;
                return (
                  <g key={level}>
                    <line x1="32" y1={y} x2="480" y2={y} stroke="var(--border-hairline)" strokeDasharray="3 3" />
                    <text x="26" y={y + 3} textAnchor="end" fontSize="8" fill="var(--ink-muted)" fontFamily="JetBrains Mono, monospace">
                      {level.toFixed(1)}m
                    </text>
                  </g>
                );
              })}
              <polyline
                fill="none"
                stroke="var(--accent-sage)"
                strokeWidth="2.4"
                points={tidePolyline}
              />
              <line
                x1={markerX}
                y1="16"
                x2={markerX}
                y2="130"
                stroke="var(--accent-terracotta)"
                strokeDasharray="3 3"
              />
              <circle cx={markerX} cy={markerY} r="5" fill="var(--accent-terracotta)" stroke="#faf7f2" strokeWidth="1.5" />
              {[0, 6, 12, 17.25, 20.5, 24].map((hr) => {
                const x = 32 + (hr / 24) * 448;
                return (
                  <text key={hr} x={x} y="146" textAnchor="middle" fontSize="8.5" fill="var(--ink-muted)" fontFamily="JetBrains Mono, monospace">
                    {formatHourToTimeLabel(hr === 24 ? 23.99 : hr)}
                  </text>
                );
              })}
            </svg>

            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              {[6.0, 10.5, 17.25, 20.5].map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => onChangeTime(h)}
                  className="btn-outline font-mono-num cursor-pointer rounded-sm px-2 py-1 text-[10px] font-semibold"
                >
                  {formatHourToTimeLabel(h)}
                </button>
              ))}
            </div>
          </div>

          {/* 3D Ray-vs-AABB Coastal Sightline Probes */}
          <div className="surface-card rounded-sm p-4 lg:col-span-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono-num text-[10px] font-semibold tracking-[0.14em] text-[var(--ink-muted)] uppercase">
                {isVi
                  ? 'KIỂM ĐỊNH TẦM NHÌN RAY-VS-AABB TỪ HIÊN BIỆT THỰ'
                  : '3D RAY-VS-AABB COASTAL HORIZON SIGHTLINE PROBES'}
              </span>
              <button
                type="button"
                onClick={() => onToggleSightlines(!showSightlineLasers)}
                className="font-mono-num cursor-pointer rounded-sm border px-2.5 py-1 text-[10px] font-semibold uppercase"
                style={{
                  borderColor: showSightlineLasers ? 'var(--accent-sage)' : 'var(--border-strong)',
                  backgroundColor: showSightlineLasers ? 'var(--accent-sage)' : 'transparent',
                  color: showSightlineLasers ? '#faf7f2' : 'var(--ink-primary)',
                }}
              >
                {showSightlineLasers
                  ? isVi
                    ? 'Đang Hiện Tia 3D'
                    : '3D Lasers ON'
                  : isVi
                    ? 'Hiện Tia Tầm Nhìn 3D'
                    : 'Show 3D Lasers'}
              </button>
            </div>

            <div className="mt-3 space-y-2">
              {sightline.probes.map((probe) => {
                const selected = activeLandmarkId === probe.landmarkId;
                const badgeColor =
                  probe.evaluation.status === 'CLEAR'
                    ? 'var(--accent-sage)'
                    : probe.evaluation.status === 'PARTIAL'
                      ? '#d97706'
                      : '#dc2626';
                return (
                  <button
                    key={probe.landmarkId}
                    type="button"
                    onClick={() => {
                      onToggleSightlines(true);
                      onSelectLandmark(selected ? 'ALL' : probe.landmarkId);
                    }}
                    className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-sm border p-2.5 text-left transition-colors"
                    style={{
                      borderColor: selected ? 'var(--accent-terracotta)' : 'var(--border-hairline)',
                      backgroundColor: selected ? 'var(--bg-elevated)' : 'var(--bg-canvas)',
                    }}
                  >
                    <div>
                      <div className="text-xs font-semibold text-[var(--ink-primary)]">
                        {isVi ? probe.nameVi : probe.nameEn}
                      </div>
                      <div className="font-mono-num mt-0.5 text-[10px] text-[var(--ink-muted)]">
                        {Math.round(probe.evaluation.distanceMeters)}m · AZ {probe.evaluation.azimuthDeg.toFixed(1)}° · EL {probe.evaluation.elevationDeg.toFixed(1)}°
                        {probe.evaluation.blockingObstacleName
                          ? ` · Blocked: ${probe.evaluation.blockingObstacleName}`
                          : ''}
                      </div>
                    </div>
                    <span
                      className="font-mono-num shrink-0 rounded-sm border px-2 py-0.5 text-[10px] font-bold uppercase"
                      style={{ borderColor: badgeColor, color: badgeColor }}
                    >
                      {probe.evaluation.status}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default TerraceMicroclimateLab;
