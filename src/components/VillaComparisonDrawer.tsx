import React from 'react';
import { getVilla18ByCode } from '../data/villas18';
import { formatResortMoney } from '../engines/currencyEngine';
import { computeCoastalMicroclimate } from '../engines/microclimateEngine';
import { OTA_COMMISSION_RATE } from '../engines/phuQuocCove3dEngine';
import { computeVillaStagingBom } from '../engines/villaCadEngine';
import { getEffectiveVillaStatus } from '../engines/villaInventoryEngine';
import type { Locale } from '../engines/catalog';
import type {
  ActiveSuiteHold,
  CurrencyCode,
  InteriorAmbiancePreset,
  ResortSeasonId,
} from '../types/resortContract';
import { CloseIcon } from './Icons';

export interface VillaComparisonDrawerProps {
  readonly open: boolean;
  readonly locale: Locale;
  readonly currency: CurrencyCode;
  readonly comparisonCodes: readonly string[];
  readonly highlightCompareIn3D: boolean;
  readonly activeHolds: Readonly<Record<string, ActiveSuiteHold>>;
  readonly ambiancePreset: InteriorAmbiancePreset;
  readonly timeOfDayHours: number;
  readonly season: ResortSeasonId;
  readonly seaBreeze: 'calm' | 'breeze';
  readonly onClose: () => void;
  readonly onTogglePinIn3D: () => void;
  readonly onRemoveCode: (code: string) => void;
  readonly onSelectVilla: (code: string) => void;
  readonly onOpenHoldModal: (code: string) => void;
}

export const VillaComparisonDrawer: React.FC<VillaComparisonDrawerProps> = ({
  open,
  locale,
  currency,
  comparisonCodes,
  highlightCompareIn3D,
  activeHolds,
  ambiancePreset,
  timeOfDayHours,
  season,
  seaBreeze,
  onClose,
  onTogglePinIn3D,
  onRemoveCode,
  onSelectVilla,
  onOpenHoldModal,
}) => {
  if (!open) return null;

  const isVi = locale === 'vi';
  const villas = comparisonCodes.slice(0, 3).map((code) => getVilla18ByCode(code));

  return (
    <div
      className="no-print fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={isVi ? 'So sánh 3 biệt thự song song' : '3-Villa Side-by-Side Comparator'}
      data-testid="villa-comparison-drawer"
    >
      <div
        className="flex h-full w-full max-w-3xl flex-col overflow-hidden border-l shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
        }}
      >
        <div
          className="flex items-center justify-between border-b px-5 py-4"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div>
            <div className="font-mono-num text-[10px] font-semibold tracking-[0.16em] text-[var(--accent-terracotta)] uppercase">
              {isVi ? 'STUDIO 05 · SO SÁNH 3 BIỆT THỰ SONG SONG' : 'STUDIO 05 · 3-VILLA SIDE-BY-SIDE COMPARATOR'}
            </div>
            <h3 className="font-display text-xl font-semibold text-[var(--ink-primary)]">
              {isVi ? 'Ma Trận Đối Chiếu Kiến Trúc, Tầm Nhìn & Tài Chính' : 'Architectural, Coastal Microclimate & Tariff Matrix'}
            </h3>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="compare-pin-3d-toggle"
              onClick={onTogglePinIn3D}
              className="font-mono-num cursor-pointer rounded-sm border px-2.5 py-1 text-[10px] font-semibold uppercase"
              style={{
                borderColor: highlightCompareIn3D ? 'var(--accent-sage)' : 'var(--border-strong)',
                backgroundColor: highlightCompareIn3D ? 'var(--accent-sage)' : 'transparent',
                color: highlightCompareIn3D ? '#faf7f2' : 'var(--ink-primary)',
              }}
            >
              {highlightCompareIn3D
                ? isVi
                  ? 'Đang Ghim #1/#2/#3 Trên 3D'
                  : 'Pinned #1/#2/#3 in 3D'
                : isVi
                  ? 'Ghim #1/#2/#3 Trên 3D'
                  : 'Pin #1/#2/#3 in 3D'}
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close comparison drawer"
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-sm border"
              style={{ borderColor: 'var(--border-strong)', color: 'var(--ink-primary)' }}
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {villas.length === 0 ? (
            <div className="surface-elevated rounded-sm p-8 text-center text-sm text-[var(--ink-secondary)]">
              {isVi
                ? 'Chọn tối đa 3 biệt thự từ Danh mục 18 Biệt Thự để đối chiếu trực tiếp.'
                : 'Select up to 3 villas from the 18-Villa Registry to compare side by side.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b" style={{ borderColor: 'var(--border-strong)' }}>
                    <th className="py-2 pr-3 font-mono-num text-[10px] text-[var(--ink-muted)] uppercase">
                      {isVi ? 'Tiêu Chí' : 'Metric'}
                    </th>
                    {villas.map((v, i) => (
                      <th key={v.code} className="min-w-[165px] px-2 py-2 align-top">
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-mono-num rounded-sm bg-[var(--accent-terracotta)] px-1.5 py-0.5 text-[10px] font-bold text-[#faf7f2]">
                            #{i + 1} · {v.code}
                          </span>
                          <button
                            type="button"
                            onClick={() => onRemoveCode(v.code)}
                            className="font-mono-num cursor-pointer text-[10px] text-[var(--ink-muted)] hover:text-red-500"
                          >
                            [x]
                          </button>
                        </div>
                        <div className="font-display mt-1 text-base font-semibold text-[var(--ink-primary)]">
                          {isVi ? v.nameVi : v.nameEn}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border-hairline)' }}>
                  {[
                    {
                      label: isVi ? 'Trạng thái' : 'Status',
                      render: (v: (typeof villas)[number]) =>
                        getEffectiveVillaStatus(v, activeHolds),
                    },
                    {
                      label: isVi ? 'Phân khu & Độ cao' : 'Zone & Elevation',
                      render: (v: (typeof villas)[number]) =>
                        `${v.viewType.toUpperCase()} · +${v.elevationM}m ASL`,
                    },
                    {
                      label: isVi ? 'Phòng ngủ / Sức chứa' : 'Bedrooms / Max Guests',
                      render: (v: (typeof villas)[number]) => `${v.bedrooms} BR / ${v.maxGuests} guests`,
                    },
                    {
                      label: isVi ? 'Tổng diện tích (In+Out)' : 'Total Area (In+Out)',
                      render: (v: (typeof villas)[number]) =>
                        `${v.areaSqm} m² (${v.indoorSqm} + ${v.outdoorSqm})`,
                    },
                    {
                      label: isVi ? 'Hồ bơi vô cực' : 'Infinity Pool',
                      render: (v: (typeof villas)[number]) =>
                        `${v.poolLengthM}m x ${v.poolWidthM}m`,
                    },
                    {
                      label: isVi ? 'Hướng & Điểm Hoàng Hôn' : 'Sunset Exposure',
                      render: (v: (typeof villas)[number]) =>
                        `${v.sunsetBearingLabel} (${v.sunsetExposureScore}%)`,
                    },
                    {
                      label: isVi ? 'Chỉ số Riêng Tư / Tầm Nhìn' : 'Privacy / Sightline',
                      render: (v: (typeof villas)[number]) =>
                        `${v.privacyIndex}/100 · ${v.oceanSightlineScore}/100`,
                    },
                    {
                      label: isVi ? 'Độ tĩnh âm nội thất' : 'Interior Acoustics',
                      render: (v: (typeof villas)[number]) => {
                        const m = computeCoastalMicroclimate(v, timeOfDayHours, season, seaBreeze);
                        return `${m.interiorSanctuaryDb} dB (${m.exteriorSurfDb} ext)`;
                      },
                    },
                    {
                      label: isVi ? 'Giá Trực Tiếp / Đêm' : 'Direct ADR / Night',
                      render: (v: (typeof villas)[number]) =>
                        formatResortMoney(v.baseRateVnd, currency, locale, { compact: true }),
                    },
                    {
                      label: isVi ? '3 Đêm Trọn Gói (5% SC + 10% VAT)' : '3-Night All-In (SC + VAT)',
                      render: (v: (typeof villas)[number]) => {
                        const bom = computeVillaStagingBom(v, ambiancePreset).totalVnd;
                        const net = v.baseRateVnd * 3 + bom;
                        const grand = Math.round(net * 1.05 * 1.1);
                        return formatResortMoney(grand, currency, locale, { compact: true });
                      },
                    },
                    {
                      label: isVi ? 'Tiết kiệm 18% OTA / 3 đêm' : '18% OTA Savings (3 nts)',
                      render: (v: (typeof villas)[number]) =>
                        `+${formatResortMoney(Math.round(v.baseRateVnd * 3 * OTA_COMMISSION_RATE), currency, locale, { compact: true })}`,
                    },
                  ].map((row) => (
                    <tr key={row.label}>
                      <td className="py-2.5 pr-3 font-medium text-[var(--ink-secondary)]">
                        {row.label}
                      </td>
                      {villas.map((v) => (
                        <td
                          key={`${row.label}-${v.code}`}
                          className="font-mono-num px-2 py-2.5 font-semibold text-[var(--ink-primary)]"
                        >
                          {row.render(v)}
                        </td>
                      ))}
                    </tr>
                  ))}

                  <tr>
                    <td className="py-3 pr-3 font-medium text-[var(--ink-secondary)]">
                      {isVi ? 'Hành động' : 'Actions'}
                    </td>
                    {villas.map((v) => (
                      <td key={`act-${v.code}`} className="px-2 py-3">
                        <div className="flex flex-col gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onSelectVilla(v.code);
                              onClose();
                            }}
                            className="btn-outline font-mono-num cursor-pointer rounded-sm px-2 py-1 text-[10px] font-semibold uppercase"
                          >
                            {isVi ? 'Tập Trung 3D' : 'Focus in 3D'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenHoldModal(v.code);
                            }}
                            className="btn-terracotta font-mono-num cursor-pointer rounded-sm px-2 py-1 text-[10px] font-semibold uppercase"
                          >
                            {isVi ? 'Giữ Chỗ 72h' : '72h Hold'}
                          </button>
                        </div>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default VillaComparisonDrawer;
