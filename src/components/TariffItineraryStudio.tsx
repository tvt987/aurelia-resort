import React, { useMemo } from 'react';
import { getVilla18ByCode } from '../data/villas18';
import {
  CURATED_ADDONS,
  PROMO_CODES,
  type Locale,
} from '../engines/catalog';
import {
  addDaysIso,
  calculateBookingQuote,
  formatDisplayDate,
} from '../engines/booking';
import { CURRENCY_CODES, formatResortMoney } from '../engines/currencyEngine';
import { computeVillaStagingBom } from '../engines/villaCadEngine';
import { OTA_COMMISSION_RATE } from '../engines/phuQuocCove3dEngine';
import type {
  CurrencyCode,
  InteriorAmbiancePreset,
} from '../types/resortContract';

export interface TariffItineraryStudioProps {
  readonly locale: Locale;
  readonly currency: CurrencyCode;
  readonly selectedVillaCode: string;
  readonly ambiancePreset: InteriorAmbiancePreset;
  readonly checkIn: string;
  readonly checkOut: string;
  readonly adults: number;
  readonly childrenCount: number;
  readonly selectedAddOnIds: readonly string[];
  readonly promoCode: string;
  readonly guestName: string;
  readonly guestEmail: string;
  readonly onCurrencyChange: (currency: CurrencyCode) => void;
  readonly onDatesChange: (checkIn: string, checkOut: string) => void;
  readonly onOccupancyChange: (adults: number, children: number) => void;
  readonly onToggleAddOn: (addOnId: string) => void;
  readonly onPromoChange: (code: string) => void;
  readonly onGuestChange: (patch: { guestName?: string; guestEmail?: string }) => void;
  readonly onOpenHoldModal: (villaCode: string) => void;
  readonly onPrintDossier: () => void;
  readonly onExportJson: () => void;
  readonly onExportMarkdown: () => void;
}

const SEASON_QUICK_DATES: ReadonlyArray<{
  readonly id: string;
  readonly labelEn: string;
  readonly labelVi: string;
  readonly checkIn: string;
  readonly checkOut: string;
  readonly multLabel: string;
}> = [
  { id: 'green', labelEn: 'Green Tropical (Jul)', labelVi: 'Mùa Xanh (Thg 7)', checkIn: '2026-07-14', checkOut: '2026-07-17', multLabel: '0.90x' },
  { id: 'high', labelEn: 'High Dry (Nov)', labelVi: 'Mùa Khô (Thg 11)', checkIn: '2026-11-11', checkOut: '2026-11-14', multLabel: '1.00x' },
  { id: 'peak', labelEn: 'Peak Festive (Dec 24)', labelVi: 'Lễ Hội Cao Điểm', checkIn: '2026-12-24', checkOut: '2026-12-27', multLabel: '1.28x' },
];

export const TariffItineraryStudio: React.FC<TariffItineraryStudioProps> = ({
  locale,
  currency,
  selectedVillaCode,
  ambiancePreset,
  checkIn,
  checkOut,
  adults,
  childrenCount,
  selectedAddOnIds,
  promoCode,
  guestName,
  guestEmail,
  onCurrencyChange,
  onDatesChange,
  onOccupancyChange,
  onToggleAddOn,
  onPromoChange,
  onGuestChange,
  onOpenHoldModal,
  onPrintDossier,
  onExportJson,
  onExportMarkdown,
}) => {
  const isVi = locale === 'vi';
  const villa = useMemo(() => getVilla18ByCode(selectedVillaCode), [selectedVillaCode]);
  const stagingBom = useMemo(
    () => computeVillaStagingBom(villa, ambiancePreset),
    [villa, ambiancePreset],
  );

  const quote = useMemo(
    () =>
      calculateBookingQuote({
        villaId: villa.categoryId,
        checkIn,
        checkOut,
        adults: Math.min(adults, villa.maxAdults),
        children: childrenCount,
        addOnIds: [...selectedAddOnIds],
        promoCode,
        referenceTodayIso: '2026-11-01',
      }),
    [villa, checkIn, checkOut, adults, childrenCount, selectedAddOnIds, promoCode],
  );

  const allInTaxableVnd = quote.taxableSubtotalVnd + stagingBom.totalVnd;
  const allInServiceVnd = Math.round(allInTaxableVnd * 0.05);
  const allInVatVnd = Math.round((allInTaxableVnd + allInServiceVnd) * 0.1);
  const allInGrandTotalVnd = allInTaxableVnd + allInServiceVnd + allInVatVnd;
  const allInDepositVnd = Math.round((allInGrandTotalVnd * 0.3) / 10000) * 10000;
  const otaDirectSavingsVnd = Math.round(quote.roomGrossSubtotalVnd * OTA_COMMISSION_RATE);

  return (
    <section
      id="tariff-itinerary"
      className="no-print border-b py-12"
      style={{
        borderColor: 'var(--border-hairline)',
        backgroundColor: 'var(--bg-surface)',
      }}
      data-testid="studio-tariff-itinerary"
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b pb-5" style={{ borderColor: 'var(--border-hairline)' }}>
          <div>
            <div className="font-mono-num text-[10.5px] font-semibold tracking-[0.2em] text-[var(--accent-terracotta)] uppercase">
              {isVi
                ? 'STUDIO 04 · BÁO GIÁ ĐA MÙA, 4 TIỀN TỆ, HÀNH TRÌNH & HỒ SƠ A4 PDF'
                : 'STUDIO 04 · MULTI-SEASON ADR, 4-CURRENCY TAXES & BESPOKE ITINERARY DOSSIER'}
            </div>
            <h2 className="font-display mt-1 text-2xl font-semibold text-[var(--ink-primary)] sm:text-3xl">
              {isVi
                ? `Hồ Sơ Lưu Trú & Trải Nghiệm Riêng — ${villa.code}`
                : `Reservation Tariff & Bespoke Coastal Itinerary — ${villa.code}`}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {CURRENCY_CODES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => onCurrencyChange(c)}
                className="font-mono-num cursor-pointer rounded-sm border px-2 py-1 text-[10px] font-semibold"
                style={{
                  borderColor: currency === c ? 'var(--accent-terracotta)' : 'var(--border-strong)',
                  backgroundColor: currency === c ? 'var(--accent-terracotta)' : 'transparent',
                  color: currency === c ? '#faf7f2' : 'var(--ink-primary)',
                }}
              >
                {c}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* LEFT: Season Selector, Dates, Guests, Promo & Bespoke Experiences */}
          <div className="flex flex-col gap-4 lg:col-span-7">
            {/* Dates, Seasonal Multipliers & Guests */}
            <div className="surface-card rounded-sm p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono-num text-[10px] font-semibold tracking-[0.14em] text-[var(--ink-muted)] uppercase">
                  {isVi ? 'CHỌN MÙA GIÁ & NGÀY LƯU TRÚ' : 'SEASONAL CALENDAR & STAY DATES'}
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {SEASON_QUICK_DATES.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      data-testid={`season-preset-${preset.id}`}
                      onClick={() => onDatesChange(preset.checkIn, preset.checkOut)}
                      className="btn-outline font-mono-num cursor-pointer rounded-sm px-2 py-1 text-[10px] font-semibold"
                    >
                      {isVi ? preset.labelVi : preset.labelEn} ({preset.multLabel})
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <label className="flex flex-col gap-1">
                  <span className="font-mono-num text-[9.5px] font-semibold text-[var(--ink-muted)] uppercase">
                    {isVi ? 'Nhận Phòng' : 'Check-In'}
                  </span>
                  <input
                    type="date"
                    value={checkIn}
                    onChange={(e) => {
                      const nextIn = e.target.value;
                      onDatesChange(nextIn, checkOut <= nextIn ? addDaysIso(nextIn, 3) : checkOut);
                    }}
                    className="font-mono-num rounded-sm border px-2 py-1.5 text-xs text-[var(--ink-primary)]"
                    style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-canvas)' }}
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="font-mono-num text-[9.5px] font-semibold text-[var(--ink-muted)] uppercase">
                    {isVi ? 'Trả Phòng' : 'Check-Out'}
                  </span>
                  <input
                    type="date"
                    value={checkOut}
                    onChange={(e) => onDatesChange(checkIn, e.target.value)}
                    className="font-mono-num rounded-sm border px-2 py-1.5 text-xs text-[var(--ink-primary)]"
                    style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-canvas)' }}
                  />
                </label>

                <div className="flex flex-col gap-1">
                  <span className="font-mono-num text-[9.5px] font-semibold text-[var(--ink-muted)] uppercase">
                    {isVi ? 'Người Lớn' : 'Adults'} (max {villa.maxAdults})
                  </span>
                  <div className="flex items-center justify-between rounded-sm border px-2 py-1" style={{ borderColor: 'var(--border-strong)' }}>
                    <button
                      type="button"
                      onClick={() => onOccupancyChange(Math.max(1, adults - 1), childrenCount)}
                      className="font-mono-num h-6 w-6 cursor-pointer rounded-sm text-sm font-bold"
                    >
                      -
                    </button>
                    <span className="font-mono-num text-xs font-bold">{adults}</span>
                    <button
                      type="button"
                      onClick={() =>
                        onOccupancyChange(Math.min(villa.maxAdults, adults + 1), childrenCount)
                      }
                      className="font-mono-num h-6 w-6 cursor-pointer rounded-sm text-sm font-bold"
                    >
                      +
                    </button>
                  </div>
                </div>

                <label className="flex flex-col gap-1">
                  <span className="font-mono-num text-[9.5px] font-semibold text-[var(--ink-muted)] uppercase">
                    {isVi ? 'Mã Ưu Đãi Trực Tiếp' : 'Direct Promo Code'}
                  </span>
                  <select
                    value={promoCode}
                    onChange={(e) => onPromoChange(e.target.value)}
                    className="font-mono-num rounded-sm border px-2 py-1.5 text-xs text-[var(--ink-primary)]"
                    style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-canvas)' }}
                  >
                    <option value="">{isVi ? 'Không áp dụng' : 'None'}</option>
                    {Object.values(PROMO_CODES).map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.code} (-{p.discountPercent}%)
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Night-by-Night Dynamic Seasonal Multiplier Breakdown */}
              {quote.valid && quote.nightBreakdowns.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {quote.nightBreakdowns.map((n) => (
                    <div
                      key={n.isoDate}
                      className="surface-elevated font-mono-num rounded-sm px-2 py-1 text-[10px]"
                    >
                      <span className="text-[var(--ink-muted)]">{n.isoDate.slice(5)}</span>{' '}
                      <span className="font-bold text-[var(--ink-primary)]">
                        {formatResortMoney(n.nightlyRateVnd, currency, locale, { compact: true })}
                      </span>{' '}
                      <span className="text-[var(--accent-terracotta)] uppercase">
                        {n.season}
                        {n.isWeekend ? ' +WE' : ''}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Bespoke Experience Itinerary Builder */}
            <div className="surface-card rounded-sm p-4">
              <div className="flex items-center justify-between">
                <span className="font-mono-num text-[10px] font-semibold tracking-[0.14em] text-[var(--ink-muted)] uppercase">
                  {isVi
                    ? 'XÂY DỰNG HÀNH TRÌNH TRẢI NGHIỆM (DU THUYỀN · OMAKASE · HOLISTIC SPA)'
                    : 'BESPOKE EXPERIENCE ITINERARY BUILDER (YACHT · PRIVATE DINING · SPA)'}
                </span>
                <span className="font-mono-num text-[10.5px] font-bold text-[var(--accent-sage)]">
                  {selectedAddOnIds.length} {isVi ? 'đã chọn' : 'selected'}
                </span>
              </div>

              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {CURATED_ADDONS.map((addon) => {
                  const active = selectedAddOnIds.includes(addon.id);
                  return (
                    <button
                      key={addon.id}
                      type="button"
                      data-testid={`itinerary-addon-${addon.id}`}
                      onClick={() => onToggleAddOn(addon.id)}
                      className="flex cursor-pointer flex-col justify-between rounded-sm border p-3 text-left transition-colors"
                      style={{
                        borderColor: active
                          ? 'var(--accent-terracotta)'
                          : 'var(--border-hairline)',
                        backgroundColor: active
                          ? 'color-mix(in srgb, var(--accent-terracotta) 10%, var(--bg-surface))'
                          : 'var(--bg-canvas)',
                      }}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono-num text-[9px] font-bold tracking-[0.1em] text-[var(--accent-sage)] uppercase">
                            {addon.category} · {addon.duration[locale]}
                          </span>
                          <span className="font-mono-num text-[10px] font-bold text-[var(--ink-primary)]">
                            {formatResortMoney(addon.priceVnd, currency, locale, { compact: true })}
                          </span>
                        </div>
                        <div className="mt-1 text-xs font-semibold text-[var(--ink-primary)]">
                          {addon.name[locale]}
                        </div>
                        <p className="mt-0.5 text-[11px] leading-snug text-[var(--ink-secondary)]">
                          {addon.subtitle[locale]}
                        </p>
                      </div>
                      <div className="font-mono-num mt-2 text-[9.5px] font-bold text-[var(--accent-terracotta)] uppercase">
                        {active
                          ? isVi
                            ? 'DA THEM VAO HANH TRINH'
                            : 'INCLUDED IN ITINERARY'
                          : isVi
                            ? '+ THEM VAO HANH TRINH'
                            : '+ ADD TO ITINERARY'}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* RIGHT: All-In Statutory Vietnam 5-Star Folio Ledger + Branded A4 Print / JSON / MD Dossier */}
          <div className="surface-card flex flex-col justify-between rounded-sm p-5 lg:col-span-5">
            <div>
              <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--border-hairline)' }}>
                <div>
                  <div className="font-mono-num text-[9.5px] font-semibold tracking-[0.16em] text-[var(--accent-terracotta)] uppercase">
                    {isVi ? 'BẢNG QUYẾT TOÁN TRỰC TIẾP 5 SAO' : 'DIRECT 5-STAR RESERVATION FOLIO'}
                  </div>
                  <div className="font-display text-xl font-semibold text-[var(--ink-primary)]">
                    {villa.code} · {quote.nights} {isVi ? 'đêm' : 'nights'} ({formatDisplayDate(checkIn, locale)} - {formatDisplayDate(checkOut, locale)})
                  </div>
                </div>
              </div>

              {/* Primary Guest Details for Branded A4 Dossier */}
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <input
                  type="text"
                  value={guestName}
                  onChange={(e) => onGuestChange({ guestName: e.target.value })}
                  placeholder={isVi ? 'Họ tên chủ nhân kỳ nghỉ' : 'Primary guest full name'}
                  className="rounded-sm border px-2.5 py-1.5 text-xs text-[var(--ink-primary)]"
                  style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-canvas)' }}
                />
                <input
                  type="email"
                  value={guestEmail}
                  onChange={(e) => onGuestChange({ guestEmail: e.target.value })}
                  placeholder="guest@aureliaphuquoc.vn"
                  className="rounded-sm border px-2.5 py-1.5 text-xs text-[var(--ink-primary)]"
                  style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-canvas)' }}
                />
              </div>

              {/* Financial Line Items */}
              <dl className="mt-4 space-y-2 text-xs">
                <div className="flex justify-between">
                  <dt className="text-[var(--ink-secondary)]">
                    {isVi ? `Tiền biệt thự (${quote.nights} đêm)` : `Villa Base Tariff (${quote.nights} nights)`}
                  </dt>
                  <dd className="font-mono-num font-semibold text-[var(--ink-primary)]">
                    {formatResortMoney(quote.roomGrossSubtotalVnd, currency, locale)}
                  </dd>
                </div>

                {quote.promo.discountVnd > 0 && (
                  <div className="flex justify-between text-[var(--accent-sage)]">
                    <dt>
                      {isVi ? `Ưu đãi trực tiếp (${quote.promo.appliedCode})` : `Direct Privilege (${quote.promo.appliedCode})`}
                    </dt>
                    <dd className="font-mono-num font-semibold">
                      -{formatResortMoney(quote.promo.discountVnd, currency, locale)}
                    </dd>
                  </div>
                )}

                <div className="flex justify-between">
                  <dt className="text-[var(--ink-secondary)]">
                    {isVi ? `Trải nghiệm hành trình (${quote.addOnItems.length})` : `Bespoke Experiences (${quote.addOnItems.length})`}
                  </dt>
                  <dd className="font-mono-num font-semibold text-[var(--ink-primary)]">
                    {formatResortMoney(quote.addOnsSubtotalVnd, currency, locale)}
                  </dd>
                </div>

                <div className="flex justify-between">
                  <dt className="text-[var(--ink-secondary)]">
                    {isVi ? `Cấu hình nội thất (${ambiancePreset})` : `Interior Staging BOM (${ambiancePreset})`}
                  </dt>
                  <dd className="font-mono-num font-semibold text-[var(--ink-primary)]">
                    {formatResortMoney(stagingBom.totalVnd, currency, locale)}
                  </dd>
                </div>

                <div className="flex justify-between border-t pt-2" style={{ borderColor: 'var(--border-hairline)' }}>
                  <dt className="text-[var(--ink-secondary)]">
                    {isVi ? 'Phí phục vụ 5 sao (5%)' : '5-Star Service Charge (5%)'}
                  </dt>
                  <dd className="font-mono-num text-[var(--ink-primary)]">
                    {formatResortMoney(allInServiceVnd, currency, locale)}
                  </dd>
                </div>

                <div className="flex justify-between">
                  <dt className="text-[var(--ink-secondary)]">
                    {isVi ? 'Thuế GTGT gộp (10% trên Net + SC)' : 'Compounded VAT (10% on Net + SC)'}
                  </dt>
                  <dd className="font-mono-num text-[var(--ink-primary)]">
                    {formatResortMoney(allInVatVnd, currency, locale)}
                  </dd>
                </div>

                <div
                  className="flex items-baseline justify-between border-t pt-3"
                  style={{ borderColor: 'var(--border-strong)' }}
                >
                  <dt className="font-semibold text-[var(--ink-primary)] uppercase">
                    {isVi ? 'Tổng Thanh Toán Trọn Gói' : 'All-In Grand Total'}
                  </dt>
                  <dd className="font-mono-num text-lg font-bold text-[var(--accent-terracotta)]" data-testid="tariff-grand-total">
                    {formatResortMoney(allInGrandTotalVnd, currency, locale)}
                  </dd>
                </div>

                <div className="surface-elevated flex items-center justify-between rounded-sm px-3 py-2">
                  <span className="font-mono-num text-[10.5px] font-semibold text-[var(--ink-secondary)]">
                    {isVi ? 'Đặt cọc giữ phòng 30%:' : '30% Confirmation Deposit:'}
                  </span>
                  <span className="font-mono-num text-xs font-bold text-[var(--ink-primary)]">
                    {formatResortMoney(allInDepositVnd, currency, locale)}
                  </span>
                </div>

                <div className="flex items-center justify-between text-[11px] text-[var(--accent-sage)]">
                  <span>{isVi ? 'Tiết kiệm 18% hoa hồng OTA:' : '18% Direct-vs-OTA Commission Saved:'}</span>
                  <span className="font-mono-num font-bold">
                    +{formatResortMoney(otaDirectSavingsVnd, currency, locale)}
                  </span>
                </div>
              </dl>
            </div>

            {/* Action & Export Suite (A4 PDF Print, JSON Dossier, UTF-8 BOM Markdown, 72h Hold Lock) */}
            <div className="mt-5 space-y-2 border-t pt-4" style={{ borderColor: 'var(--border-hairline)' }}>
              <button
                type="button"
                data-testid="tariff-lock-72h-btn"
                onClick={() => onOpenHoldModal(villa.code)}
                className="btn-terracotta font-mono-num w-full cursor-pointer rounded-sm px-4 py-2.5 text-xs font-bold tracking-[0.12em] uppercase"
              >
                {isVi
                  ? `Khóa Giữ Biệt Thự 72h (${villa.code} · HTTP 409)`
                  : `Lock 72h Suite Hold (${villa.code} · HTTP 409 Parity)`}
              </button>

              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  data-testid="export-print-a4-btn"
                  onClick={onPrintDossier}
                  className="btn-outline font-mono-num cursor-pointer rounded-sm px-2 py-2 text-[10px] font-semibold uppercase"
                >
                  {isVi ? 'In A4 PDF' : 'A4 PDF'}
                </button>
                <button
                  type="button"
                  data-testid="export-json-btn"
                  onClick={onExportJson}
                  className="btn-outline font-mono-num cursor-pointer rounded-sm px-2 py-2 text-[10px] font-semibold uppercase"
                >
                  JSON
                </button>
                <button
                  type="button"
                  data-testid="export-md-btn"
                  onClick={onExportMarkdown}
                  className="btn-outline font-mono-num cursor-pointer rounded-sm px-2 py-2 text-[10px] font-semibold uppercase"
                >
                  MD (BOM)
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default TariffItineraryStudio;
