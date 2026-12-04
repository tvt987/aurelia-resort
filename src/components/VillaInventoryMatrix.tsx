import React, { useMemo } from 'react';
import { VILLAS_18 } from '../data/villas18';
import { formatResortMoney } from '../engines/currencyEngine';
import {
  computeEstate18Summary,
  filterAndSortVillas18,
  getEffectiveVillaStatus,
} from '../engines/villaInventoryEngine';
import type {
  ActiveSuiteHold,
  CurrencyCode,
  VillaInventoryFilter,
} from '../types/resortContract';
import type { Locale } from '../engines/catalog';

export interface VillaInventoryMatrixProps {
  readonly locale: Locale;
  readonly currency: CurrencyCode;
  readonly selectedVillaCode: string;
  readonly filter: VillaInventoryFilter;
  readonly activeHolds: Readonly<Record<string, ActiveSuiteHold>>;
  readonly comparisonCodes: readonly string[];
  readonly onChangeFilter: (next: VillaInventoryFilter) => void;
  readonly onSelectVilla: (villaCode: string) => void;
  readonly onOpenCutawayForVilla: (villaCode: string) => void;
  readonly onToggleCompare: (villaCode: string) => void;
  readonly onOpenHoldModal: (villaCode: string) => void;
}

export const VillaInventoryMatrix: React.FC<VillaInventoryMatrixProps> = ({
  locale,
  currency,
  selectedVillaCode,
  filter,
  activeHolds,
  comparisonCodes,
  onChangeFilter,
  onSelectVilla,
  onOpenCutawayForVilla,
  onToggleCompare,
  onOpenHoldModal,
}) => {
  const isVi = locale === 'vi';

  const matchingVillas = useMemo(
    () => filterAndSortVillas18(VILLAS_18, filter, activeHolds),
    [filter, activeHolds],
  );
  const summary = useMemo(
    () => computeEstate18Summary(VILLAS_18, activeHolds),
    [activeHolds],
  );

  return (
    <section
      id="inventory-18"
      className="no-print border-b py-12"
      style={{
        borderColor: 'var(--border-hairline)',
        backgroundColor: 'var(--bg-canvas)',
      }}
      data-testid="studio-inventory-18"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        {/* Studio Header & Estate Summary Metrics */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b pb-5" style={{ borderColor: 'var(--border-hairline)' }}>
          <div className="max-w-2xl">
            <div className="font-mono-num text-[10.5px] font-semibold tracking-[0.2em] text-[var(--accent-terracotta)] uppercase">
              {isVi
                ? 'STUDIO 01 · DANH MỤC 18 BIỆT THỰ ĐỒNG BỘ KHÔNG GIAN 3D'
                : 'STUDIO 01 · 18-VILLA 3D SPATIAL INVENTORY & FILTER MATRIX'}
            </div>
            <h2 className="font-display mt-1 text-2xl font-semibold text-[var(--ink-primary)] sm:text-3xl">
              {isVi
                ? 'Bản Đồ 18 Biệt Thự Vách Đá, Sát Biển & Vườn Phá'
                : 'Cliffside, Oceanfront & Botanical Lagoon 18-Villa Registry'}
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="surface-elevated rounded-sm px-3 py-2">
              <div className="font-mono-num text-[9px] text-[var(--ink-muted)] uppercase">
                {isVi ? 'Khớp Lọc / Tổng' : 'Matching / Estate'}
              </div>
              <div className="font-mono-num text-sm font-bold text-[var(--ink-primary)]" data-testid="inventory-match-count">
                {matchingVillas.length} / {summary.totalVillas}
              </div>
            </div>
            <div className="surface-elevated rounded-sm px-3 py-2">
              <div className="font-mono-num text-[9px] text-[var(--ink-muted)] uppercase">
                {isVi ? 'Còn Trống / Giữ 72h' : 'Open / 72h Hold'}
              </div>
              <div className="font-mono-num text-sm font-bold text-[var(--accent-sage)]">
                {summary.availableCount} / {summary.hold72hCount}
              </div>
            </div>
            <div className="surface-elevated rounded-sm px-3 py-2">
              <div className="font-mono-num text-[9px] text-[var(--ink-muted)] uppercase">
                {isVi ? 'RevPAR Toàn Khu' : 'Estate RevPAR'}
              </div>
              <div className="font-mono-num text-sm font-bold text-[var(--ink-primary)]">
                {formatResortMoney(summary.estateRevParVnd, currency, locale, { compact: true })}
              </div>
            </div>
            <div className="surface-elevated rounded-sm px-3 py-2">
              <div className="font-mono-num text-[9px] text-[var(--ink-muted)] uppercase">
                {isVi ? 'Tiết Kiệm 18% OTA/Đêm' : '18% OTA Saved / Nt'}
              </div>
              <div className="font-mono-num text-sm font-bold text-[var(--accent-terracotta)]">
                {formatResortMoney(summary.nightlyOtaSavingsVnd, currency, locale, { compact: true })}
              </div>
            </div>
          </div>
        </div>

        {/* Multi-Facet Filter Bar (Bidirectionally dims non-matches in live 3D Cove!) */}
        <div
          className="surface-card mt-5 grid grid-cols-1 gap-3 rounded-sm p-4 sm:grid-cols-2 lg:grid-cols-12 lg:items-end"
          data-testid="inventory-filter-bar"
        >
          {/* Coastal Zone */}
          <div className="lg:col-span-3">
            <span className="font-mono-num block text-[9.5px] font-semibold tracking-[0.14em] text-[var(--ink-muted)] uppercase">
              {isVi ? 'Phân Khu Địa Hình' : 'Coastal Zone'}
            </span>
            <div className="mt-1.5 flex flex-wrap gap-1">
              {(['all', 'cliffside', 'oceanfront', 'lagoon'] as const).map((zone) => {
                const active = filter.viewType === zone;
                return (
                  <button
                    key={zone}
                    type="button"
                    data-testid={`filter-zone-${zone}`}
                    onClick={() => onChangeFilter({ ...filter, viewType: zone })}
                    className="font-mono-num cursor-pointer rounded-sm border px-2 py-1 text-[10px] font-semibold uppercase transition-colors"
                    style={{
                      borderColor: active ? 'var(--accent-terracotta)' : 'var(--border-strong)',
                      backgroundColor: active ? 'var(--accent-terracotta)' : 'transparent',
                      color: active ? '#faf7f2' : 'var(--ink-secondary)',
                    }}
                  >
                    {zone}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bedrooms */}
          <div className="lg:col-span-3">
            <span className="font-mono-num block text-[9.5px] font-semibold tracking-[0.14em] text-[var(--ink-muted)] uppercase">
              {isVi ? 'Số Phòng Ngủ' : 'Bedrooms'}
            </span>
            <div className="mt-1.5 flex flex-wrap gap-1">
              {(['all', 1, 2, 3, 4] as const).map((br) => {
                const active = filter.bedrooms === br;
                return (
                  <button
                    key={String(br)}
                    type="button"
                    data-testid={`filter-br-${br}`}
                    onClick={() => onChangeFilter({ ...filter, bedrooms: br })}
                    className="font-mono-num cursor-pointer rounded-sm border px-2 py-1 text-[10px] font-semibold uppercase transition-colors"
                    style={{
                      borderColor: active ? 'var(--accent-sage)' : 'var(--border-strong)',
                      backgroundColor: active ? 'var(--accent-sage)' : 'transparent',
                      color: active ? '#faf7f2' : 'var(--ink-secondary)',
                    }}
                  >
                    {br === 'all' ? (isVi ? 'TẤT CẢ' : 'ALL') : `${br}BR`}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Privacy Index Slider */}
          <div className="lg:col-span-2">
            <div className="flex items-center justify-between">
              <span className="font-mono-num text-[9.5px] font-semibold tracking-[0.12em] text-[var(--ink-muted)] uppercase">
                {isVi ? 'Độ Riêng Tư >=' : 'Min Privacy'}
              </span>
              <span className="font-mono-num text-xs font-bold text-[var(--ink-primary)]">
                {filter.minPrivacyIndex}/100
              </span>
            </div>
            <input
              type="range"
              min={70}
              max={98}
              step={1}
              value={filter.minPrivacyIndex}
              onChange={(e) =>
                onChangeFilter({ ...filter, minPrivacyIndex: Number(e.target.value) })
              }
              aria-label="Minimum Privacy Index"
              className="mt-2 w-full accent-[var(--accent-terracotta)]"
            />
          </div>

          {/* Direct Sunset & Availability Toggles */}
          <div className="flex flex-wrap items-center gap-2 lg:col-span-2">
            <button
              type="button"
              data-testid="filter-sunset-only"
              onClick={() =>
                onChangeFilter({ ...filter, directSunsetOnly: !filter.directSunsetOnly })
              }
              className="font-mono-num cursor-pointer rounded-sm border px-2 py-1.5 text-[10px] font-semibold uppercase"
              style={{
                borderColor: filter.directSunsetOnly
                  ? 'var(--accent-terracotta)'
                  : 'var(--border-strong)',
                backgroundColor: filter.directSunsetOnly
                  ? 'color-mix(in srgb, var(--accent-terracotta) 16%, transparent)'
                  : 'transparent',
                color: 'var(--ink-primary)',
              }}
            >
              {isVi ? 'Trực Diện Hoàng Hôn' : 'Direct Sunset'}
            </button>

            <button
              type="button"
              data-testid="filter-available-only"
              onClick={() =>
                onChangeFilter({
                  ...filter,
                  status: filter.status === 'available-only' ? 'all' : 'available-only',
                })
              }
              className="font-mono-num cursor-pointer rounded-sm border px-2 py-1.5 text-[10px] font-semibold uppercase"
              style={{
                borderColor:
                  filter.status === 'available-only'
                    ? 'var(--accent-sage)'
                    : 'var(--border-strong)',
                backgroundColor:
                  filter.status === 'available-only'
                    ? 'color-mix(in srgb, var(--accent-sage) 16%, transparent)'
                    : 'transparent',
                color: 'var(--ink-primary)',
              }}
            >
              {isVi ? 'Chỉ Còn Trống' : 'Open Only'}
            </button>
          </div>

          {/* Sort Select */}
          <label className="flex flex-col gap-1 lg:col-span-2">
            <span className="font-mono-num text-[9.5px] font-semibold tracking-[0.12em] text-[var(--ink-muted)] uppercase">
              {isVi ? 'Sắp Xếp' : 'Sort Registry'}
            </span>
            <select
              value={filter.sortBy}
              onChange={(e) =>
                onChangeFilter({
                  ...filter,
                  sortBy: e.target.value as VillaInventoryFilter['sortBy'],
                })
              }
              className="font-mono-num rounded-sm border px-2 py-1.5 text-xs text-[var(--ink-primary)]"
              style={{
                borderColor: 'var(--border-strong)',
                backgroundColor: 'var(--bg-canvas)',
              }}
            >
              <option value="code">{isVi ? 'Mã V-01 -> V-18' : 'Code V-01 -> V-18'}</option>
              <option value="price-asc">{isVi ? 'Giá Tăng Dần' : 'ADR Low -> High'}</option>
              <option value="price-desc">{isVi ? 'Giá Giảm Dần' : 'ADR High -> Low'}</option>
              <option value="elevation">{isVi ? 'Độ Cao Vách Đá' : 'Cliff Elevation'}</option>
              <option value="privacy">{isVi ? 'Độ Riêng Tư Cao Nhất' : 'Highest Privacy'}</option>
              <option value="sightline">{isVi ? 'Tầm Nhìn Đại Dương' : 'Ocean Sightline'}</option>
            </select>
          </label>
        </div>

        {/* 18-Villa Spatial Grid Cards */}
        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {matchingVillas.map((villa) => {
            const isSelected = villa.code === selectedVillaCode;
            const isCompared = comparisonCodes.includes(villa.code);
            const status = getEffectiveVillaStatus(villa, activeHolds);

            return (
              <article
                key={villa.code}
                data-testid={`villa-card-${villa.code}`}
                onClick={() => onSelectVilla(villa.code)}
                className="surface-card flex cursor-pointer flex-col justify-between rounded-sm p-3.5 transition-all hover:border-[var(--accent-terracotta)]"
                style={{
                  borderColor: isSelected ? 'var(--accent-terracotta)' : undefined,
                  boxShadow: isSelected
                    ? '0 0 0 1px var(--accent-terracotta), var(--shadow-editorial)'
                    : undefined,
                }}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono-num rounded-sm bg-[var(--ink-primary)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--bg-canvas)]">
                        {villa.code}
                      </span>
                      <span className="font-mono-num text-[10px] font-semibold tracking-[0.08em] text-[var(--ink-muted)] uppercase">
                        {villa.viewType} · {villa.bedrooms}BR
                      </span>
                    </div>
                    <span
                      className="font-mono-num rounded-sm border px-1.5 py-0.5 text-[9px] font-bold uppercase"
                      style={{
                        borderColor:
                          status === 'AVAILABLE'
                            ? 'var(--accent-sage)'
                            : status === 'HOLD_72H'
                              ? '#d97706'
                              : '#7c3aed',
                        color:
                          status === 'AVAILABLE'
                            ? 'var(--accent-sage)'
                            : status === 'HOLD_72H'
                              ? '#d97706'
                              : '#7c3aed',
                      }}
                    >
                      {status === 'AVAILABLE'
                        ? isVi
                          ? 'TRỐNG'
                          : 'OPEN'
                        : status === 'HOLD_72H'
                          ? '72H HOLD'
                          : 'VIP'}
                    </span>
                  </div>

                  <h3 className="font-display mt-1.5 text-lg leading-snug font-semibold text-[var(--ink-primary)]">
                    {isVi ? villa.nameVi : villa.nameEn}
                  </h3>
                  <p className="font-mono-num text-[10.5px] text-[var(--ink-muted)]">
                    {isVi ? villa.clusterVi : villa.clusterEn} · +{villa.elevationM}m ASL · {villa.sunsetBearingLabel}
                  </p>

                  <div className="mt-2.5 grid grid-cols-4 gap-1.5 text-center">
                    <div className="surface-elevated rounded-sm py-1">
                      <div className="font-mono-num text-[8.5px] text-[var(--ink-muted)]">AREA</div>
                      <div className="font-mono-num text-[11px] font-bold text-[var(--ink-primary)]">
                        {villa.areaSqm}m²
                      </div>
                    </div>
                    <div className="surface-elevated rounded-sm py-1">
                      <div className="font-mono-num text-[8.5px] text-[var(--ink-muted)]">POOL</div>
                      <div className="font-mono-num text-[11px] font-bold text-[var(--ink-primary)]">
                        {villa.poolLengthM}m
                      </div>
                    </div>
                    <div className="surface-elevated rounded-sm py-1">
                      <div className="font-mono-num text-[8.5px] text-[var(--ink-muted)]">SUNSET</div>
                      <div className="font-mono-num text-[11px] font-bold text-[var(--accent-terracotta)]">
                        {villa.sunsetExposureScore}%
                      </div>
                    </div>
                    <div className="surface-elevated rounded-sm py-1">
                      <div className="font-mono-num text-[8.5px] text-[var(--ink-muted)]">PRIVACY</div>
                      <div className="font-mono-num text-[11px] font-bold text-[var(--accent-sage)]">
                        {villa.privacyIndex}
                      </div>
                    </div>
                  </div>
                </div>

                <div
                  className="mt-3 flex items-center justify-between gap-2 border-t pt-2.5"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <div>
                    <div className="font-mono-num text-sm font-bold text-[var(--ink-primary)]">
                      {formatResortMoney(villa.baseRateVnd, currency, locale, { compact: true })}
                    </div>
                    <div className="font-mono-num text-[9.5px] text-[var(--ink-muted)]">
                      {isVi ? 'trực tiếp / đêm' : 'direct / night'}
                    </div>
                  </div>

                  <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => onOpenCutawayForVilla(villa.code)}
                      className="btn-outline font-mono-num cursor-pointer rounded-sm px-2 py-1 text-[9.5px] font-semibold uppercase"
                    >
                      {isVi ? 'Mặt Cắt' : 'Cutaway'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleCompare(villa.code)}
                      className="font-mono-num cursor-pointer rounded-sm border px-2 py-1 text-[9.5px] font-semibold uppercase"
                      style={{
                        borderColor: isCompared ? 'var(--accent-sage)' : 'var(--border-strong)',
                        backgroundColor: isCompared ? 'var(--accent-sage)' : 'transparent',
                        color: isCompared ? '#faf7f2' : 'var(--ink-secondary)',
                      }}
                    >
                      {isCompared ? 'CMP' : '+CMP'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenHoldModal(villa.code)}
                      className="btn-terracotta font-mono-num cursor-pointer rounded-sm px-2 py-1 text-[9.5px] font-semibold uppercase"
                    >
                      72h
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default VillaInventoryMatrix;
