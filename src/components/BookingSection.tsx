import { useState, type FormEvent } from 'react';
import {
  findEarliestAvailableRange,
  type AvailabilityWindow,
} from '../engines/availabilityEngine';
import {
  addDaysIso,
  formatDisplayDate,
  formatMoney,
  getTodayIsoLocal,
  type BookingQuote,
} from '../engines/booking';
import { CURATED_ADDONS, PROMO_CODES, VILLAS, type Currency, type Locale } from '../engines/catalog';
import { getCopy } from '../i18n/copy';
import { AvailabilityHeatmapCalendar } from './AvailabilityHeatmapCalendar';
import { ArrowRightIcon, CalendarIcon, CheckIcon, QrIcon } from './Icons';

export interface GuestDraft {
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  arrivalTime: string;
  specialRequests: string;
}

interface BookingSectionProps {
  locale: Locale;
  currency: Currency;
  selectedVillaId: string;
  availability: AvailabilityWindow;
  checkIn: string;
  checkOut: string;
  adults: number;
  childrenCount: number;
  selectedAddOnIds: string[];
  appliedPromoCode: string;
  guest: GuestDraft;
  quote: BookingQuote;
  onSelectVilla: (villaId: string) => void;
  onDatesChange: (checkIn: string, checkOut: string) => void;
  onOccupancyChange: (adults: number, children: number) => void;
  onToggleAddOn: (addOnId: string) => void;
  onPromoChange: (code: string) => void;
  onGuestChange: (patch: Partial<GuestDraft>) => void;
  onConfirmReservation: () => void;
}

function getNextFridayIso(fromIso: string): string {
  const parts = fromIso.split('-').map(Number);
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  const dow = d.getUTCDay(); // 5 = Fri
  const delta = ((5 - dow + 7) % 7) || 7;
  return addDaysIso(fromIso, delta);
}

export function BookingSection({
  locale,
  currency,
  selectedVillaId,
  availability,
  checkIn,
  checkOut,
  adults,
  childrenCount,
  selectedAddOnIds,
  appliedPromoCode,
  guest,
  quote,
  onSelectVilla,
  onDatesChange,
  onOccupancyChange,
  onToggleAddOn,
  onPromoChange,
  onGuestChange,
  onConfirmReservation,
}: BookingSectionProps) {
  const copy = getCopy(locale);
  const [promoInput, setPromoInput] = useState(appliedPromoCode);
  const [formError, setFormError] = useState<string | null>(null);

  const handleApplyPromo = () => {
    const cleaned = promoInput.trim().toUpperCase();
    onPromoChange(cleaned);
  };

  const handleQuickPromo = (code: string) => {
    setPromoInput(code);
    onPromoChange(code);
  };

  const handleClearPromo = () => {
    setPromoInput('');
    onPromoChange('');
  };

  const applyPreset = (kind: 'weekend' | 'romantic' | 'festive') => {
    const today = getTodayIsoLocal();
    if (kind === 'weekend') {
      const fri = getNextFridayIso(today);
      const weekendOpen = findEarliestAvailableRange(availability, 2, 1);
      // Prefer next Friday if open; otherwise first clean 2N range in heatmap
      const friBlocked =
        availability.soldOutDates.includes(fri) ||
        availability.soldOutDates.includes(addDaysIso(fri, 1));
      if (!friBlocked) {
        onDatesChange(fri, addDaysIso(fri, 2));
      } else if (weekendOpen) {
        onDatesChange(weekendOpen.checkIn, weekendOpen.checkOut);
      } else {
        onDatesChange(fri, addDaysIso(fri, 2));
      }
    } else if (kind === 'romantic') {
      const open3 = findEarliestAvailableRange(availability, 3, 9);
      if (open3) {
        onDatesChange(open3.checkIn, open3.checkOut);
      } else {
        const start = addDaysIso(today, 10);
        onDatesChange(start, addDaysIso(start, 3));
      }
    } else {
      const year = Number(today.slice(0, 4));
      const festiveStart = `${year}-12-24`;
      const start = festiveStart >= today ? festiveStart : `${year + 1}-12-24`;
      onDatesChange(start, addDaysIso(start, 4));
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guest.guestEmail.trim());
    if (!guest.guestName.trim() || !emailValid) {
      setFormError(copy.booking.validationRequired);
      return;
    }
    if (!quote.valid) {
      return;
    }
    setFormError(null);
    onConfirmReservation();
  };

  const validationBanner = (() => {
    switch (quote.validationError) {
      case 'CHECKOUT_BEFORE_CHECKIN':
      case 'INVALID_DATES':
        return copy.booking.errCheckout;
      case 'MAX_STAY_EXCEEDED':
        return copy.booking.errMaxStay;
      case 'EXCEEDS_MAX_ADULTS':
        return copy.booking.errMaxAdults;
      case 'EXCEEDS_MAX_GUESTS':
        return copy.booking.errMaxGuests;
      case 'SOLD_OUT_CONFLICT':
        return `${copy.booking.errSoldOut} (${quote.conflictingSoldOutDates.map((d) => formatDisplayDate(d, locale)).join(', ')})`;
      default:
        return null;
    }
  })();

  const seasonLabel = (tier: 'green' | 'high' | 'peak') => {
    if (tier === 'peak') return copy.booking.seasonPeak;
    if (tier === 'green') return copy.booking.seasonGreen;
    return copy.booking.seasonHigh;
  };

  return (
    <section
      id="reserve"
      className="no-print scroll-mt-20 border-b py-16 sm:py-20"
      style={{ borderColor: 'var(--border-hairline)' }}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl">
          <div className="text-[11px] font-semibold tracking-[0.22em] text-[var(--accent-terracotta)] uppercase">
            {copy.booking.eyebrow}
          </div>
          <h2 className="font-display mt-2 text-3xl font-semibold text-[var(--ink-primary)] sm:text-4xl lg:text-[42px]">
            {copy.booking.title}
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-[var(--ink-secondary)]">
            {copy.booking.subtitle}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Left 7 Cols: 6-Step Configurator */}
          <div className="space-y-6 lg:col-span-7">
            {/* Step 1: Select Residence */}
            <div className="surface-card rounded-2xl p-5">
              <h3 className="text-xs font-semibold tracking-[0.16em] text-[var(--ink-primary)] uppercase">
                {copy.booking.step1}
              </h3>
              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {VILLAS.map((villa) => {
                  const selected = villa.id === selectedVillaId;
                  return (
                    <button
                      key={villa.id}
                      type="button"
                      onClick={() => onSelectVilla(villa.id)}
                      data-testid={`booking-villa-${villa.id}`}
                      className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border p-3 text-left transition-colors"
                      style={{
                        borderColor: selected
                          ? 'var(--accent-terracotta)'
                          : 'var(--border-hairline)',
                        backgroundColor: selected ? 'var(--bg-elevated)' : 'var(--bg-surface)',
                      }}
                    >
                      <div className="min-w-0">
                        <div className="font-mono-num text-[10px] font-semibold text-[var(--accent-terracotta)]">
                          {villa.code} · {villa.bedrooms} {locale === 'vi' ? 'PN' : 'BR'} ·{' '}
                          {villa.areaSqm}m²
                        </div>
                        <div className="truncate text-xs font-semibold text-[var(--ink-primary)]">
                          {villa.name[locale]}
                        </div>
                      </div>
                      <div className="font-mono-num shrink-0 text-right text-xs font-semibold text-[var(--ink-secondary)]">
                        {formatMoney(villa.baseRateVnd, currency, locale)}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2: Stay Dates & Seasonal Calendar */}
            <div className="surface-card rounded-2xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold tracking-[0.16em] text-[var(--ink-primary)] uppercase">
                  {copy.booking.step2}
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => applyPreset('weekend')}
                    data-testid="preset-weekend"
                    className="btn-outline cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-medium"
                  >
                    {copy.booking.presetWeekend}
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset('romantic')}
                    data-testid="preset-romantic"
                    className="btn-outline cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-medium"
                  >
                    {copy.booking.presetRomantic}
                  </button>
                  <button
                    type="button"
                    onClick={() => applyPreset('festive')}
                    data-testid="preset-festive"
                    className="btn-outline cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-medium"
                  >
                    {copy.booking.presetFestive}
                  </button>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1">
                  <span className="flex items-center gap-1 text-[11px] font-medium text-[var(--ink-muted)]">
                    <CalendarIcon className="h-3.5 w-3.5 text-[var(--accent-terracotta)]" />
                    {copy.hero.checkIn}
                  </span>
                  <input
                    type="date"
                    value={checkIn}
                    onChange={(e) => onDatesChange(e.target.value, checkOut)}
                    data-testid="booking-checkin"
                    className="font-mono-num rounded-xl border px-3 py-2 text-xs font-medium text-[var(--ink-primary)] focus:border-[var(--accent-terracotta)] focus:outline-none"
                    style={{
                      borderColor: 'var(--border-strong)',
                      backgroundColor: 'var(--bg-canvas)',
                    }}
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="flex items-center gap-1 text-[11px] font-medium text-[var(--ink-muted)]">
                    <CalendarIcon className="h-3.5 w-3.5 text-[var(--accent-terracotta)]" />
                    {copy.hero.checkOut}
                  </span>
                  <input
                    type="date"
                    value={checkOut}
                    onChange={(e) => onDatesChange(checkIn, e.target.value)}
                    data-testid="booking-checkout"
                    className="font-mono-num rounded-xl border px-3 py-2 text-xs font-medium text-[var(--ink-primary)] focus:border-[var(--accent-terracotta)] focus:outline-none"
                    style={{
                      borderColor: 'var(--border-strong)',
                      backgroundColor: 'var(--bg-canvas)',
                    }}
                  />
                </label>
              </div>

              {/* Interactive 30-Day Availability & Dynamic Yield Heatmap Calendar */}
              <AvailabilityHeatmapCalendar
                locale={locale}
                currency={currency}
                availability={availability}
                checkIn={checkIn}
                checkOut={checkOut}
                onSelectRange={onDatesChange}
              />

              {/* Night-by-Night Seasonal Multiplier Pills */}
              {quote.nightBreakdowns.length > 0 && (
                <div className="mt-4">
                  <div className="mb-2 text-[11px] font-medium text-[var(--ink-muted)]">
                    {copy.booking.nightlyBreakdown}
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {quote.nightBreakdowns.slice(0, 8).map((night) => (
                      <div
                        key={night.isoDate}
                        className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs"
                        style={{
                          borderColor: 'var(--border-hairline)',
                          backgroundColor: 'var(--bg-elevated)',
                        }}
                      >
                        <div className="min-w-0">
                          <div className="font-mono-num font-semibold text-[var(--ink-primary)]">
                            {formatDisplayDate(night.isoDate, locale)}
                          </div>
                          <div className="mt-0.5 flex flex-wrap gap-1">
                            <span
                              className="rounded px-1.5 py-0.5 text-[10px] font-semibold"
                              style={{
                                backgroundColor:
                                  night.season === 'peak'
                                    ? 'color-mix(in srgb, var(--accent-terracotta) 18%, transparent)'
                                    : 'var(--accent-sage-soft)',
                                color:
                                  night.season === 'peak'
                                    ? 'var(--accent-terracotta)'
                                    : 'var(--accent-sage)',
                              }}
                            >
                              {seasonLabel(night.season)}
                            </span>
                            {night.isWeekend && (
                              <span
                                className="rounded px-1.5 py-0.5 text-[10px] font-semibold"
                                style={{
                                  backgroundColor:
                                    'color-mix(in srgb, var(--accent-brass) 22%, transparent)',
                                  color: 'var(--ink-primary)',
                                }}
                              >
                                {copy.booking.weekendTag}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="font-mono-num shrink-0 font-semibold text-[var(--ink-primary)]">
                          {formatMoney(night.nightlyRateVnd, currency, locale)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Step 3: Occupancy */}
            <div className="surface-card rounded-2xl p-5">
              <h3 className="text-xs font-semibold tracking-[0.16em] text-[var(--ink-primary)] uppercase">
                {copy.booking.step3}
              </h3>
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div
                  className="flex items-center justify-between rounded-xl border p-3"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--bg-elevated)',
                  }}
                >
                  <div>
                    <div className="text-xs font-semibold text-[var(--ink-primary)]">
                      {copy.booking.adults}
                    </div>
                    <div className="text-[11px] text-[var(--ink-muted)]">
                      Max {quote.villa.maxAdults}
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      aria-label="Decrease adult guests"
                      onClick={() => onOccupancyChange(Math.max(1, adults - 1), childrenCount)}
                      className="h-7 w-7 cursor-pointer rounded-full border text-sm font-semibold text-[var(--ink-primary)]"
                      style={{ borderColor: 'var(--border-strong)' }}
                    >
                      −
                    </button>
                    <span className="font-mono-num w-5 text-center text-sm font-semibold text-[var(--ink-primary)]">
                      {adults}
                    </span>
                    <button
                      type="button"
                      aria-label="Increase adult guests"
                      onClick={() =>
                        onOccupancyChange(
                          Math.min(quote.villa.maxAdults, adults + 1),
                          childrenCount
                        )
                      }
                      className="h-7 w-7 cursor-pointer rounded-full border text-sm font-semibold text-[var(--ink-primary)]"
                      style={{ borderColor: 'var(--border-strong)' }}
                    >
                      +
                    </button>
                  </div>
                </div>

                <div
                  className="flex items-center justify-between rounded-xl border p-3"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--bg-elevated)',
                  }}
                >
                  <div>
                    <div className="text-xs font-semibold text-[var(--ink-primary)]">
                      {copy.booking.children}
                    </div>
                    <div className="text-[11px] text-[var(--ink-muted)]">
                      {copy.villas.upTo} {quote.villa.maxGuests} {copy.villas.guestsUnit}
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      aria-label="Decrease child guests"
                      onClick={() => onOccupancyChange(adults, Math.max(0, childrenCount - 1))}
                      className="h-7 w-7 cursor-pointer rounded-full border text-sm font-semibold text-[var(--ink-primary)]"
                      style={{ borderColor: 'var(--border-strong)' }}
                    >
                      −
                    </button>
                    <span className="font-mono-num w-5 text-center text-sm font-semibold text-[var(--ink-primary)]">
                      {childrenCount}
                    </span>
                    <button
                      type="button"
                      aria-label="Increase child guests"
                      onClick={() =>
                        onOccupancyChange(
                          adults,
                          Math.min(Math.max(0, quote.villa.maxGuests - adults), childrenCount + 1)
                        )
                      }
                      className="h-7 w-7 cursor-pointer rounded-full border text-sm font-semibold text-[var(--ink-primary)]"
                      style={{ borderColor: 'var(--border-strong)' }}
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
              <p className="mt-3 text-xs text-[var(--ink-muted)]">
                {copy.booking.baseIncluded}{' '}
                <strong className="text-[var(--ink-primary)]">
                  {quote.villa.baseOccupancy} {copy.villas.guestsUnit}
                </strong>
                . {copy.booking.extraGuestNotice}
              </p>
            </div>

            {/* Step 4: Curated Add-Ons */}
            <div className="surface-card rounded-2xl p-5">
              <h3 className="text-xs font-semibold tracking-[0.16em] text-[var(--ink-primary)] uppercase">
                {copy.booking.step4}
              </h3>
              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {CURATED_ADDONS.map((addon) => {
                  const checked = selectedAddOnIds.includes(addon.id);
                  return (
                    <button
                      key={addon.id}
                      type="button"
                      onClick={() => onToggleAddOn(addon.id)}
                      className="flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 text-left transition-colors"
                      style={{
                        borderColor: checked ? 'var(--accent-sage)' : 'var(--border-hairline)',
                        backgroundColor: checked ? 'var(--accent-sage-soft)' : 'var(--bg-surface)',
                      }}
                    >
                      <span
                        className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border"
                        style={{
                          borderColor: checked ? 'var(--accent-sage)' : 'var(--border-strong)',
                          backgroundColor: checked ? 'var(--accent-sage)' : 'transparent',
                          color: '#faf7f2',
                        }}
                      >
                        {checked && <CheckIcon className="h-3 w-3" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-[var(--ink-primary)]">
                          {addon.name[locale]}
                        </div>
                        <div className="font-mono-num mt-0.5 text-[11px] text-[var(--ink-secondary)]">
                          {formatMoney(addon.priceVnd, currency, locale)} · {addon.duration[locale]}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 5: Promo Privilege Code */}
            <div className="surface-card rounded-2xl p-5">
              <h3 className="text-xs font-semibold tracking-[0.16em] text-[var(--ink-primary)] uppercase">
                {copy.booking.step5}
              </h3>

              <div className="mt-3 flex flex-wrap gap-2">
                <input
                  type="text"
                  value={promoInput}
                  onChange={(e) => setPromoInput(e.target.value)}
                  placeholder={copy.booking.promoPlaceholder}
                  data-testid="promo-input"
                  className="font-mono-num min-w-0 flex-1 rounded-xl border px-3 py-2 text-xs uppercase text-[var(--ink-primary)] focus:border-[var(--accent-terracotta)] focus:outline-none"
                  style={{
                    borderColor: 'var(--border-strong)',
                    backgroundColor: 'var(--bg-canvas)',
                  }}
                />
                <button
                  type="button"
                  onClick={handleApplyPromo}
                  data-testid="apply-promo-btn"
                  className="btn-terracotta cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold uppercase"
                >
                  {copy.booking.applyCode}
                </button>
                {appliedPromoCode && (
                  <button
                    type="button"
                    onClick={handleClearPromo}
                    className="btn-outline cursor-pointer rounded-xl px-3 py-2 text-xs font-semibold uppercase"
                  >
                    {copy.booking.clearCode}
                  </button>
                )}
              </div>

              {/* Quick Promo Chips */}
              <div className="mt-3 flex flex-wrap gap-2">
                {Object.values(PROMO_CODES).map((rule) => (
                  <button
                    key={rule.code}
                    type="button"
                    onClick={() => handleQuickPromo(rule.code)}
                    data-testid={`promo-chip-${rule.code}`}
                    className="font-mono-num cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors hover:border-[var(--accent-terracotta)]"
                    style={{
                      borderColor:
                        appliedPromoCode === rule.code
                          ? 'var(--accent-terracotta)'
                          : 'var(--border-hairline)',
                      backgroundColor: 'var(--bg-elevated)',
                      color: 'var(--ink-primary)',
                    }}
                  >
                    {rule.code} (-{rule.discountPercent}%)
                  </button>
                ))}
              </div>

              {/* Promo Validation Feedback */}
              {quote.promo.status === 'valid' && quote.promo.appliedCode && (
                <div
                  className="mt-3 flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-medium"
                  style={{
                    backgroundColor: 'var(--accent-sage-soft)',
                    color: 'var(--accent-sage)',
                  }}
                >
                  <span>
                    {copy.booking.promoApplied}:{' '}
                    <strong className="font-mono-num">{quote.promo.appliedCode}</strong>
                    {quote.promo.capApplied ? ` (${copy.booking.promoCapped})` : ''}
                  </span>
                  <span className="font-mono-num font-semibold">
                    −{formatMoney(quote.promo.discountVnd, currency, locale)}
                  </span>
                </div>
              )}

              {quote.promo.status === 'invalid_code' && (
                <p className="mt-2.5 text-xs font-medium text-[var(--accent-terracotta)]">
                  {copy.booking.promoInvalid}
                </p>
              )}
              {quote.promo.status === 'min_nights_not_met' && (
                <p className="mt-2.5 text-xs font-medium text-[var(--accent-terracotta)]">
                  {copy.booking.promoMinNights} {quote.promo.requiredNights}{' '}
                  {copy.hero.nightsShort}.
                </p>
              )}
              {quote.promo.status === 'min_lead_days_not_met' && (
                <p className="mt-2.5 text-xs font-medium text-[var(--accent-terracotta)]">
                  {copy.booking.promoLeadDays} {quote.promo.requiredLeadDays}{' '}
                  {copy.booking.daysUnit}.
                </p>
              )}
            </div>

            {/* Step 6: Primary Guest Details */}
            <div className="surface-card rounded-2xl p-5">
              <h3 className="text-xs font-semibold tracking-[0.16em] text-[var(--ink-primary)] uppercase">
                {copy.booking.step6}
              </h3>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-medium text-[var(--ink-muted)]">
                    {copy.booking.guestName} *
                  </span>
                  <input
                    type="text"
                    required
                    value={guest.guestName}
                    onChange={(e) => onGuestChange({ guestName: e.target.value })}
                    data-testid="guest-name"
                    placeholder="Truong Van Tinh"
                    className="rounded-xl border px-3 py-2 text-xs text-[var(--ink-primary)] focus:border-[var(--accent-terracotta)] focus:outline-none"
                    style={{
                      borderColor: 'var(--border-strong)',
                      backgroundColor: 'var(--bg-canvas)',
                    }}
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-medium text-[var(--ink-muted)]">
                    {copy.booking.guestEmail} *
                  </span>
                  <input
                    type="email"
                    required
                    value={guest.guestEmail}
                    onChange={(e) => onGuestChange({ guestEmail: e.target.value })}
                    data-testid="guest-email"
                    placeholder="guest@domain.com"
                    className="rounded-xl border px-3 py-2 text-xs text-[var(--ink-primary)] focus:border-[var(--accent-terracotta)] focus:outline-none"
                    style={{
                      borderColor: 'var(--border-strong)',
                      backgroundColor: 'var(--bg-canvas)',
                    }}
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-medium text-[var(--ink-muted)]">
                    {copy.booking.guestPhone}
                  </span>
                  <input
                    type="tel"
                    value={guest.guestPhone}
                    onChange={(e) => onGuestChange({ guestPhone: e.target.value })}
                    data-testid="guest-phone"
                    placeholder="+84 931 467 024"
                    className="font-mono-num rounded-xl border px-3 py-2 text-xs text-[var(--ink-primary)] focus:border-[var(--accent-terracotta)] focus:outline-none"
                    style={{
                      borderColor: 'var(--border-strong)',
                      backgroundColor: 'var(--bg-canvas)',
                    }}
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-medium text-[var(--ink-muted)]">
                    {copy.booking.arrivalTime}
                  </span>
                  <select
                    value={guest.arrivalTime}
                    onChange={(e) => onGuestChange({ arrivalTime: e.target.value })}
                    className="font-mono-num rounded-xl border px-3 py-2 text-xs text-[var(--ink-primary)] focus:border-[var(--accent-terracotta)] focus:outline-none"
                    style={{
                      borderColor: 'var(--border-strong)',
                      backgroundColor: 'var(--bg-canvas)',
                    }}
                  >
                    {['12:00', '13:00', '14:00', '15:00', '16:00', '17:30', '19:00'].map((slot) => (
                      <option key={slot} value={slot}>
                        {slot} (GMT+7)
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1 sm:col-span-2">
                  <span className="text-[11px] font-medium text-[var(--ink-muted)]">
                    {copy.booking.specialRequests}
                  </span>
                  <textarea
                    rows={2}
                    value={guest.specialRequests}
                    onChange={(e) => onGuestChange({ specialRequests: e.target.value })}
                    className="rounded-xl border px-3 py-2 text-xs text-[var(--ink-primary)] focus:border-[var(--accent-terracotta)] focus:outline-none"
                    style={{
                      borderColor: 'var(--border-strong)',
                      backgroundColor: 'var(--bg-canvas)',
                    }}
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Right 5 Cols: Sticky Live Direct Reservation Folio */}
          <div className="lg:col-span-5">
            <div className="surface-card sticky top-24 overflow-hidden rounded-2xl">
              <div className="relative h-36 overflow-hidden">
                <img loading="lazy"
                  src={quote.villa.image}
                  alt={quote.villa.name[locale]}
                  decoding="async"
                  className="h-full w-full object-cover"
                />
                <div
                  className="absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(to top, rgba(16, 15, 13, 0.85) 0%, rgba(16, 15, 13, 0.2) 100%)',
                  }}
                />
                <div className="absolute right-4 bottom-3 left-4">
                  <div className="text-[10px] font-semibold tracking-[0.18em] text-[#e7c68c] uppercase">
                    {copy.booking.folioTitle}
                  </div>
                  <div className="font-display text-2xl font-semibold text-[#faf7f2]">
                    {quote.villa.name[locale]}
                  </div>
                  <div className="font-mono-num mt-0.5 text-[11px] text-[#efe5d1]">
                    {formatDisplayDate(checkIn, locale)} → {formatDisplayDate(checkOut, locale)} ·{' '}
                    {quote.nights} {copy.hero.nightsShort} · {quote.totalGuests}{' '}
                    {copy.villas.guestsUnit}
                  </div>
                </div>
              </div>

              <div className="p-5">
                {validationBanner && (
                  <div className="mb-4 rounded-xl border border-[var(--accent-terracotta)] bg-[var(--accent-terracotta)]/10 p-3 text-xs font-medium text-[var(--accent-terracotta)]">
                    {validationBanner}
                  </div>
                )}

                {formError && (
                  <div className="mb-4 rounded-xl border border-[var(--accent-terracotta)] bg-[var(--accent-terracotta)]/10 p-3 text-xs font-medium text-[var(--accent-terracotta)]">
                    {formError}
                  </div>
                )}

                {/* Folio Math Table */}
                <dl className="space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[var(--ink-secondary)]">
                      {copy.booking.roomSubtotal} ({quote.nights}N)
                    </dt>
                    <dd className="font-mono-num font-semibold text-[var(--ink-primary)]">
                      {formatMoney(quote.roomBaseSubtotalVnd, currency, locale)}
                    </dd>
                  </div>

                  {quote.extraGuestSubtotalVnd > 0 && (
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-[var(--ink-secondary)]">
                        {copy.booking.extraGuestRow} (+{quote.extraGuests})
                      </dt>
                      <dd className="font-mono-num font-semibold text-[var(--ink-primary)]">
                        {formatMoney(quote.extraGuestSubtotalVnd, currency, locale)}
                      </dd>
                    </div>
                  )}

                  {quote.promo.discountVnd > 0 && (
                    <div className="flex items-center justify-between gap-2 text-[var(--accent-sage)]">
                      <dt>
                        {copy.booking.promoDiscountRow} ({quote.promo.appliedCode})
                      </dt>
                      <dd className="font-mono-num font-semibold">
                        −{formatMoney(quote.promo.discountVnd, currency, locale)}
                      </dd>
                    </div>
                  )}

                  {quote.addOnsSubtotalVnd > 0 && (
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-[var(--ink-secondary)]">
                        {copy.booking.addOnsRow} ({quote.addOnItems.length})
                      </dt>
                      <dd className="font-mono-num font-semibold text-[var(--ink-primary)]">
                        {formatMoney(quote.addOnsSubtotalVnd, currency, locale)}
                      </dd>
                    </div>
                  )}

                  <div
                    className="border-t pt-2.5"
                    style={{ borderColor: 'var(--border-hairline)' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <dt className="text-[var(--ink-muted)]">{copy.booking.serviceChargeRow}</dt>
                      <dd className="font-mono-num text-[var(--ink-secondary)]">
                        {formatMoney(quote.serviceChargeVnd, currency, locale)}
                      </dd>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2">
                      <dt className="text-[var(--ink-muted)]">{copy.booking.vatRow}</dt>
                      <dd className="font-mono-num text-[var(--ink-secondary)]">
                        {formatMoney(quote.vatVnd, currency, locale)}
                      </dd>
                    </div>
                  </div>

                  {/* Grand Total */}
                  <div
                    className="border-t pt-3"
                    style={{ borderColor: 'var(--border-strong)' }}
                  >
                    <div className="flex items-baseline justify-between gap-3">
                      <dt className="text-[11px] font-semibold tracking-wider text-[var(--ink-primary)] uppercase">
                        {copy.booking.grandTotal}
                      </dt>
                      <dd
                        data-testid="folio-grand-total"
                        className="font-mono-num shrink-0 whitespace-nowrap text-lg font-bold text-[var(--ink-primary)] sm:text-xl"
                      >
                        {formatMoney(quote.grandTotalVnd, currency, locale)}
                      </dd>
                    </div>
                    <div className="font-mono-num mt-0.5 text-right text-[11px] text-[var(--ink-muted)]">
                      ≈{' '}
                      {currency === 'VND'
                        ? formatMoney(quote.grandTotalVnd, 'USD', locale)
                        : formatMoney(quote.grandTotalVnd, 'VND', locale)}
                    </div>
                  </div>

                  {/* 30% Deposit Highlight Box */}
                  <div
                    className="mt-3 rounded-xl border p-3.5"
                    style={{
                      borderColor: 'var(--accent-terracotta)',
                      backgroundColor: 'var(--bg-elevated)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-terracotta)]">
                        <QrIcon className="h-4 w-4" />
                        {copy.booking.depositDue}
                      </span>
                      <span
                        data-testid="folio-deposit-total"
                        className="font-mono-num text-sm font-bold text-[var(--ink-primary)]"
                      >
                        {formatMoney(quote.depositVnd, currency, locale)}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-[var(--ink-muted)]">
                      <span>{copy.booking.balanceArrival}</span>
                      <span className="font-mono-num">
                        {formatMoney(quote.balanceOnArrivalVnd, currency, locale)}
                      </span>
                    </div>
                  </div>
                </dl>

                {/* Perks & Free Cancellation */}
                <div className="mt-4 space-y-1.5 text-xs">
                  <div className="flex items-center gap-2 text-[var(--ink-secondary)]">
                    <CheckIcon className="h-3.5 w-3.5 shrink-0 text-[var(--accent-sage)]" />
                    <span>
                      {copy.booking.freeCancel}{' '}
                      <strong className="font-mono-num text-[var(--ink-primary)]">
                        {formatDisplayDate(quote.freeCancellationUntil, locale)}
                      </strong>
                    </span>
                  </div>
                  {quote.complimentaryTransferUnlocked && (
                    <div className="flex items-center gap-2 font-medium text-[var(--accent-sage)]">
                      <CheckIcon className="h-3.5 w-3.5 shrink-0" />
                      <span>{copy.booking.transferUnlocked}</span>
                    </div>
                  )}
                </div>

                {/* Primary Confirm Button */}
                <button
                  type="submit"
                  disabled={!quote.valid}
                  data-testid="confirm-booking-btn"
                  className="btn-terracotta mt-5 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-5 py-3.5 text-xs font-semibold tracking-[0.12em] uppercase shadow-lg"
                >
                  <span>{copy.booking.confirmCta}</span>
                  <ArrowRightIcon className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>
    </section>
  );
}
