import { formatMoney, type BookingQuote } from '../engines/booking';
import { VILLAS, type Currency, type Locale } from '../engines/catalog';
import { getCopy } from '../i18n/copy';
import {
  ArrowRightIcon,
  CalendarIcon,
  CheckIcon,
  CompassIcon,
  MapPinIcon,
  UsersIcon,
} from './Icons';

interface HeroSectionProps {
  locale: Locale;
  currency: Currency;
  selectedVillaId: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  childrenCount: number;
  quote: BookingQuote;
  onSelectVilla: (villaId: string) => void;
  onCheckInChange: (value: string) => void;
  onCheckOutChange: (value: string) => void;
  onAdultsChange: (value: number) => void;
  onJumpToReserve: () => void;
}

export function HeroSection({
  locale,
  currency,
  selectedVillaId,
  checkIn,
  checkOut,
  adults,
  childrenCount,
  quote,
  onSelectVilla,
  onCheckInChange,
  onCheckOutChange,
  onAdultsChange,
  onJumpToReserve,
}: HeroSectionProps) {
  const copy = getCopy(locale);

  return (
    <section id="sanctuary" className="no-print relative overflow-hidden">
      {/* Full-bleed golden hour sanctuary photography */}
      <div className="relative min-h-[650px] lg:min-h-[700px]">
        <img
          src="./images/hero-sanctuary.webp"
          alt="Aurelia Phu Quoc Resort & Villas beachfront infinity pool at sunset"
          className="absolute inset-0 h-full w-full object-cover object-center"
        />
        {/* Asymmetric warm architectural scrim so golden infinity pool gleams cleanly on right */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(100deg, rgba(16, 15, 13, 0.80) 0%, rgba(18, 16, 14, 0.56) 40%, rgba(18, 16, 14, 0.14) 74%, rgba(18, 16, 14, 0.18) 100%)',
          }}
        />
        <div
          className="absolute inset-x-0 bottom-0 h-40"
          style={{
            background:
              'linear-gradient(to top, rgba(14, 14, 12, 0.72) 0%, rgba(14, 14, 12, 0.25) 55%, transparent 100%)',
          }}
        />

        <div className="relative mx-auto flex max-w-7xl flex-col justify-between gap-10 px-4 pt-10 pb-8 sm:px-6 lg:min-h-[700px] lg:px-8 lg:pt-14 lg:pb-10">
          {/* Top editorial story */}
          <div className="max-w-2xl">
            <div className="mb-5 flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#faf7f2]/25 bg-[#1c1917]/55 px-3 py-1 text-[10px] font-semibold tracking-[0.2em] text-[#f4efe6] uppercase backdrop-blur-md">
                <MapPinIcon className="h-3.5 w-3.5 text-[#d5ae72]" />
                {copy.hero.eyebrow}
              </span>
              <span className="font-mono-num inline-flex items-center gap-1.5 rounded-full border border-[#d5ae72]/35 bg-[#1c1917]/55 px-3 py-1 text-[10px] font-medium tracking-[0.14em] text-[#efe5d1] uppercase backdrop-blur-md">
                <CompassIcon className="h-3.5 w-3.5 text-[#d5ae72]" />
                {copy.hero.telemetry}
              </span>
            </div>

            <h1 className="font-display text-4xl leading-[1.04] font-semibold tracking-[-0.01em] text-[#faf7f2] sm:text-5xl lg:text-[64px]">
              <span className="block">{copy.hero.titleLine1}</span>
              <span className="block italic text-[#f1dcc0]">{copy.hero.titleLine2}</span>
            </h1>

            <p className="mt-4 max-w-xl text-sm leading-relaxed text-[#ece5d8]/92 sm:text-[15px]">
              {copy.hero.subtitle}
            </p>

            {/* Direct Booking Privileges */}
            <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-xs font-medium text-[#f4efe6]/92">
              {[copy.hero.privilege1, copy.hero.privilege2, copy.hero.privilege3].map((item) => (
                <div key={item} className="inline-flex items-center gap-1.5">
                  <span className="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#b4532a] text-[#faf7f2]">
                    <CheckIcon className="h-3 w-3" />
                  </span>
                  <span>{item}</span>
                </div>
              ))}
            </div>

            {/* Hero Actions */}
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <a
                href="#masterplan"
                className="btn-terracotta inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-semibold tracking-[0.12em] uppercase shadow-lg"
              >
                <CompassIcon className="h-4 w-4" />
                <span>{copy.hero.exploreMasterplan}</span>
              </a>
              <a
                href="#villas"
                className="inline-flex items-center gap-2 rounded-full border border-[#faf7f2]/40 bg-[#1c1917]/40 px-5 py-2.5 text-xs font-semibold tracking-[0.12em] text-[#faf7f2] uppercase backdrop-blur-md transition-colors hover:border-[#f1dcc0] hover:bg-[#1c1917]/65"
              >
                <span>{copy.hero.viewResidences}</span>
                <ArrowRightIcon className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>

          {/* Direct Availability Studio Bar */}
          <div
            className="rounded-2xl border p-4 shadow-2xl backdrop-blur-xl sm:p-5"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--bg-surface) 93%, transparent)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b pb-2.5" style={{ borderColor: 'var(--border-hairline)' }}>
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-[var(--accent-sage)]" />
                <span className="text-[11px] font-semibold tracking-[0.18em] text-[var(--ink-primary)] uppercase">
                  {copy.hero.quickBookTitle}
                </span>
              </div>
              <div className="font-mono-num text-xs text-[var(--ink-secondary)]">
                {quote.valid
                  ? `${quote.nights} ${copy.hero.nightsShort} · ${adults + childrenCount} ${copy.villas.guestsUnit}`
                  : copy.booking.errCheckout}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
              {/* Check-In */}
              <label className="flex flex-col gap-1 lg:col-span-2">
                <span className="flex items-center gap-1 text-[10px] font-semibold tracking-[0.16em] text-[var(--ink-muted)] uppercase">
                  <CalendarIcon className="h-3.5 w-3.5 text-[var(--accent-terracotta)]" />
                  {copy.hero.checkIn}
                </span>
                <input
                  type="date"
                  value={checkIn}
                  onChange={(e) => onCheckInChange(e.target.value)}
                  className="font-mono-num w-full rounded-lg border px-2.5 py-2 text-xs font-medium text-[var(--ink-primary)] focus:border-[var(--accent-terracotta)] focus:outline-none"
                  style={{
                    borderColor: 'var(--border-strong)',
                    backgroundColor: 'var(--bg-canvas)',
                  }}
                />
              </label>

              {/* Check-Out */}
              <label className="flex flex-col gap-1 lg:col-span-2">
                <span className="flex items-center gap-1 text-[10px] font-semibold tracking-[0.16em] text-[var(--ink-muted)] uppercase">
                  <CalendarIcon className="h-3.5 w-3.5 text-[var(--accent-terracotta)]" />
                  {copy.hero.checkOut}
                </span>
                <input
                  type="date"
                  value={checkOut}
                  onChange={(e) => onCheckOutChange(e.target.value)}
                  className="font-mono-num w-full rounded-lg border px-2.5 py-2 text-xs font-medium text-[var(--ink-primary)] focus:border-[var(--accent-terracotta)] focus:outline-none"
                  style={{
                    borderColor: 'var(--border-strong)',
                    backgroundColor: 'var(--bg-canvas)',
                  }}
                />
              </label>

              {/* Residence Selector */}
              <label className="flex flex-col gap-1 lg:col-span-3">
                <span className="text-[10px] font-semibold tracking-[0.16em] text-[var(--ink-muted)] uppercase">
                  {copy.hero.residence}
                </span>
                <select
                  value={selectedVillaId}
                  onChange={(e) => onSelectVilla(e.target.value)}
                  className="w-full rounded-lg border px-2.5 py-2 text-xs font-medium text-[var(--ink-primary)] focus:border-[var(--accent-terracotta)] focus:outline-none"
                  style={{
                    borderColor: 'var(--border-strong)',
                    backgroundColor: 'var(--bg-canvas)',
                  }}
                >
                  {VILLAS.map((villa) => (
                    <option key={villa.id} value={villa.id}>
                      {villa.code} · {villa.name[locale]}
                    </option>
                  ))}
                </select>
              </label>

              {/* Adults Stepper */}
              <div className="flex flex-col gap-1 lg:col-span-1">
                <span className="flex items-center gap-1 text-[10px] font-semibold tracking-[0.16em] text-[var(--ink-muted)] uppercase">
                  <UsersIcon className="h-3.5 w-3.5 text-[var(--accent-terracotta)]" />
                  {copy.hero.guests}
                </span>
                <div
                  className="flex items-center justify-between rounded-lg border px-2 py-1.5"
                  style={{
                    borderColor: 'var(--border-strong)',
                    backgroundColor: 'var(--bg-canvas)',
                  }}
                >
                  <button
                    type="button"
                    aria-label="Decrease adults"
                    onClick={() => onAdultsChange(Math.max(1, adults - 1))}
                    className="h-5 w-5 cursor-pointer rounded text-sm font-semibold text-[var(--ink-secondary)] hover:bg-[var(--bg-elevated)]"
                  >
                    −
                  </button>
                  <span className="font-mono-num text-xs font-semibold text-[var(--ink-primary)]">
                    {adults}
                  </span>
                  <button
                    type="button"
                    aria-label="Increase adults"
                    onClick={() => onAdultsChange(Math.min(quote.villa.maxAdults, adults + 1))}
                    className="h-5 w-5 cursor-pointer rounded text-sm font-semibold text-[var(--ink-secondary)] hover:bg-[var(--bg-elevated)]"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Dynamic Nightly Rate */}
              <div className="flex flex-col justify-center lg:col-span-2 lg:px-2">
                <span className="text-[10px] font-semibold tracking-[0.16em] text-[var(--ink-muted)] uppercase">
                  {copy.hero.estNightly}
                </span>
                <div className="font-mono-num text-base font-semibold text-[var(--ink-primary)]">
                  {formatMoney(quote.averageNightlyVnd, currency, locale)}
                </div>
              </div>

              {/* CTA */}
              <div className="lg:col-span-2">
                <button
                  type="button"
                  onClick={onJumpToReserve}
                  className="btn-terracotta inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg px-4 py-2.5 text-xs font-semibold tracking-[0.1em] uppercase"
                >
                  <span>{copy.hero.checkAvailability}</span>
                  <ArrowRightIcon className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
