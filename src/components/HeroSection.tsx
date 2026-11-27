import { formatMoney, type BookingQuote } from '../engines/booking';
import { VILLAS, type AmbianceMode, type Currency, type Locale } from '../engines/catalog';
import { getCopy } from '../i18n/copy';
import {
  ArrowRightIcon,
  CalendarIcon,
  CheckIcon,
  CompassIcon,
  MapPinIcon,
  StarlightIcon,
  SunIcon,
  SunsetIcon,
  UsersIcon,
} from './Icons';

interface HeroSectionProps {
  locale: Locale;
  currency: Currency;
  ambiance: AmbianceMode;
  selectedVillaId: string;
  checkIn: string;
  checkOut: string;
  adults: number;
  childrenCount: number;
  quote: BookingQuote;
  onAmbianceChange: (mode: AmbianceMode) => void;
  onSelectVilla: (villaId: string) => void;
  onCheckInChange: (value: string) => void;
  onCheckOutChange: (value: string) => void;
  onAdultsChange: (value: number) => void;
  onJumpToReserve: () => void;
}

export function HeroSection({
  locale,
  currency,
  ambiance,
  selectedVillaId,
  checkIn,
  checkOut,
  adults,
  childrenCount,
  quote,
  onAmbianceChange,
  onSelectVilla,
  onCheckInChange,
  onCheckOutChange,
  onAdultsChange,
  onJumpToReserve,
}: HeroSectionProps) {
  const copy = getCopy(locale);

  const ambianceVisuals: Record<
    AmbianceMode,
    {
      imgFilter: string;
      scrim: string;
      bottomScrim: string;
      telemetry: string;
      accentHeadline: string;
    }
  > = {
    daylight: {
      imgFilter: 'brightness(1.08) contrast(1.02) saturate(1.08) hue-rotate(-6deg)',
      scrim:
        'linear-gradient(100deg, rgba(14, 30, 34, 0.76) 0%, rgba(16, 36, 40, 0.48) 42%, rgba(20, 44, 48, 0.10) 76%, rgba(14, 30, 34, 0.14) 100%)',
      bottomScrim:
        'linear-gradient(to top, rgba(12, 24, 28, 0.68) 0%, rgba(12, 24, 28, 0.22) 55%, transparent 100%)',
      telemetry: copy.ambiance.telemetryDaylight,
      accentHeadline: '#dff3ec',
    },
    golden_hour: {
      imgFilter: 'brightness(1) contrast(1.03) saturate(1.05)',
      scrim:
        'linear-gradient(100deg, rgba(16, 15, 13, 0.80) 0%, rgba(18, 16, 14, 0.56) 40%, rgba(18, 16, 14, 0.14) 74%, rgba(18, 16, 14, 0.18) 100%)',
      bottomScrim:
        'linear-gradient(to top, rgba(14, 14, 12, 0.72) 0%, rgba(14, 14, 12, 0.25) 55%, transparent 100%)',
      telemetry: copy.ambiance.telemetryGolden,
      accentHeadline: '#f1dcc0',
    },
    starlight: {
      imgFilter: 'brightness(0.56) contrast(1.18) saturate(0.88) hue-rotate(178deg)',
      scrim:
        'linear-gradient(100deg, rgba(8, 13, 20, 0.88) 0%, rgba(10, 18, 28, 0.68) 44%, rgba(14, 26, 38, 0.34) 76%, rgba(8, 14, 22, 0.44) 100%)',
      bottomScrim:
        'linear-gradient(to top, rgba(7, 11, 18, 0.84) 0%, rgba(7, 11, 18, 0.34) 55%, transparent 100%)',
      telemetry: copy.ambiance.telemetryStarlight,
      accentHeadline: '#d5c7a3',
    },
  };

  const activeVisual = ambianceVisuals[ambiance];

  return (
    <section
      id="sanctuary"
      data-ambiance={ambiance}
      className="no-print relative overflow-hidden"
    >
      {/* Full-bleed resort photography reacting to Day / Golden Hour / Starlight ambiance */}
      <div className="relative min-h-[650px] lg:min-h-[700px]">
        <img
          src="./images/hero-sanctuary.webp"
          alt="Aurelia Phu Quoc Resort & Villas beachfront infinity pool sanctuary"
          className="absolute inset-0 h-full w-full object-cover object-center transition-all duration-700"
          style={{ filter: activeVisual.imgFilter }}
        />
        {/* Starlight subtle architectural constellation shimmer */}
        {ambiance === 'starlight' && (
          <svg
            viewBox="0 0 1440 400"
            preserveAspectRatio="xMidYMin slice"
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-64 w-full opacity-75"
          >
            {[
              [140, 52, 1.4],
              [280, 96, 1.1],
              [420, 38, 1.6],
              [610, 84, 1.2],
              [785, 44, 1.7],
              [930, 112, 1.2],
              [1060, 58, 1.5],
              [1185, 92, 1.3],
              [1295, 42, 1.8],
              [1365, 118, 1.1],
              [865, 28, 1.1],
              [1125, 134, 1.4],
            ].map(([cx, cy, r], i) => (
              <circle
                key={i}
                cx={cx}
                cy={cy}
                r={r}
                fill="#f4efe6"
                opacity={i % 2 === 0 ? 0.85 : 0.55}
              />
            ))}
          </svg>
        )}
        {/* Asymmetric warm architectural scrim so golden infinity pool gleams cleanly on right */}
        <div
          className="absolute inset-0 transition-all duration-700"
          style={{ background: activeVisual.scrim }}
        />
        <div
          className="absolute inset-x-0 bottom-0 h-40 transition-all duration-700"
          style={{ background: activeVisual.bottomScrim }}
        />

        <div className="relative mx-auto flex max-w-7xl flex-col justify-between gap-8 px-4 pt-9 pb-8 sm:px-6 lg:min-h-[700px] lg:px-8 lg:pt-12 lg:pb-10">
          {/* Top editorial story + Interactive Day-to-Golden-Hour-to-Starlight Switcher */}
          <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-start">
            <div className="max-w-2xl">
              <div className="mb-4 flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#faf7f2]/25 bg-[#1c1917]/55 px-3 py-1 text-[10px] font-semibold tracking-[0.2em] text-[#f4efe6] uppercase backdrop-blur-md">
                  <MapPinIcon className="h-3.5 w-3.5 text-[#d5ae72]" />
                  {copy.hero.eyebrow}
                </span>
                <span
                  data-testid="hero-ambiance-telemetry"
                  className="font-mono-num inline-flex items-center gap-1.5 rounded-full border border-[#d5ae72]/35 bg-[#1c1917]/55 px-3 py-1 text-[10px] font-medium tracking-[0.14em] text-[#efe5d1] uppercase backdrop-blur-md"
                >
                  <CompassIcon className="h-3.5 w-3.5 text-[#d5ae72]" />
                  {activeVisual.telemetry}
                </span>
              </div>

              <h1 className="font-display text-4xl leading-[1.04] font-semibold tracking-[-0.01em] text-[#faf7f2] sm:text-5xl lg:text-[62px]">
                <span className="block">{copy.hero.titleLine1}</span>
                <span
                  className="block italic transition-colors duration-500"
                  style={{ color: activeVisual.accentHeadline }}
                >
                  {copy.hero.titleLine2}
                </span>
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
              <div className="mt-6 flex flex-wrap items-center gap-3">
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

            {/* Interactive Day-to-Golden-Hour-to-Starlight Resort Ambiance Switcher */}
            <div
              data-testid="ambiance-switcher"
              className="self-start rounded-2xl border border-[#faf7f2]/22 bg-[#141311]/62 p-2.5 backdrop-blur-md"
              role="group"
              aria-label={copy.ambiance.label}
            >
              <div className="px-2 pb-1.5 text-[9px] font-semibold tracking-[0.2em] text-[#d5ae72] uppercase">
                {copy.ambiance.label}
              </div>
              <div className="flex flex-wrap gap-1 sm:flex-nowrap lg:flex-col">
                {(
                  [
                    { id: 'daylight' as const, label: copy.ambiance.daylight, time: '09:30', Icon: SunIcon },
                    { id: 'golden_hour' as const, label: copy.ambiance.golden_hour, time: '17:48', Icon: SunsetIcon },
                    { id: 'starlight' as const, label: copy.ambiance.starlight, time: '21:15', Icon: StarlightIcon },
                  ]
                ).map(({ id, label, time, Icon }) => {
                  const active = ambiance === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onAmbianceChange(id)}
                      data-testid={`ambiance-${id}`}
                      aria-pressed={active}
                      className="flex cursor-pointer items-center justify-between gap-2.5 rounded-xl px-3 py-2 text-left text-[11px] font-medium transition-all"
                      style={{
                        backgroundColor: active ? 'rgba(180, 83, 42, 0.92)' : 'transparent',
                        color: active ? '#faf7f2' : '#e7e0d4',
                      }}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span className="whitespace-nowrap">{label}</span>
                      </span>
                      <span className="font-mono-num text-[10px] opacity-80">{time}</span>
                    </button>
                  );
                })}
              </div>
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
