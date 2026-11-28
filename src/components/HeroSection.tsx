import { lazy, Suspense } from 'react';
import { formatMoney, type BookingQuote } from '../engines/booking';
import { VILLAS, type Currency, type Locale } from '../engines/catalog';
import type {
  CoveCameraPreset,
  PhuQuocVilla3DNode,
  SeaBreezeMode,
} from '../engines/phuQuocCove3dEngine';
import { getCopy } from '../i18n/copy';
import {
  ArrowRightIcon,
  CalendarIcon,
  CheckIcon,
  CompassIcon,
  UsersIcon,
} from './Icons';

const PhuQuocCove3DStage = lazy(() => import('./PhuQuocCove3DStage'));

interface HeroSectionProps {
  locale: Locale;
  currency: Currency;
  villas3d: PhuQuocVilla3DNode[];
  selectedVillaId: string;
  coveHour: number;
  seaBreeze: SeaBreezeMode;
  cameraPreset: CoveCameraPreset;
  checkIn: string;
  checkOut: string;
  adults: number;
  childrenCount: number;
  quote: BookingQuote;
  onCoveHourChange: (hour: number) => void;
  onSeaBreezeChange: (breeze: SeaBreezeMode) => void;
  onCameraPresetChange: (preset: CoveCameraPreset) => void;
  onSelectVilla: (villaId: string) => void;
  onReserveVillaLock: (villaId: string) => void;
  onCheckInChange: (value: string) => void;
  onCheckOutChange: (value: string) => void;
  onAdultsChange: (value: number) => void;
  onJumpToReserve: () => void;
}

export function HeroSection({
  locale,
  currency,
  villas3d,
  selectedVillaId,
  coveHour,
  seaBreeze,
  cameraPreset,
  checkIn,
  checkOut,
  adults,
  childrenCount,
  quote,
  onCoveHourChange,
  onSeaBreezeChange,
  onCameraPresetChange,
  onSelectVilla,
  onReserveVillaLock,
  onCheckInChange,
  onCheckOutChange,
  onAdultsChange,
  onJumpToReserve,
}: HeroSectionProps) {
  const copy = getCopy(locale);

  return (
    <section
      id="sanctuary"
      className="no-print relative border-b"
      style={{
        borderColor: 'var(--border-hairline)',
        backgroundColor: 'var(--bg-canvas)',
      }}
    >
      {/* Primary Above-The-Fold 60fps Three.js PBR 3D Bai Kem Phu Quoc Cove Stage */}
      <Suspense
        fallback={
          <div
            className="flex h-[360px] w-full items-center justify-center sm:h-[460px] lg:h-[635px] xl:h-[660px]"
            style={{
              background:
                'linear-gradient(180deg, #1b76c2 0%, #69bce2 38%, #dbf5f6 64%, #1dd2c4 100%)',
            }}
          >
            <div className="rounded-full border border-[#faf7f2]/40 bg-[#162730]/55 px-5 py-2.5 text-xs font-semibold tracking-[0.18em] text-[#faf7f2] uppercase backdrop-blur-md">
              {locale === 'vi'
                ? 'Đang khởi tạo Mô Hình 3D Vịnh Bãi Kem Phú Quốc...'
                : 'Initializing 3D Bai Kem Phu Quoc Coastal Twin...'}
            </div>
          </div>
        }
      >
        <PhuQuocCove3DStage
          locale={locale}
          currency={currency}
          villas={villas3d}
          selectedVillaId={selectedVillaId}
          hour={coveHour}
          breeze={seaBreeze}
          cameraPreset={cameraPreset}
          onSelectVilla={onSelectVilla}
          onReserveVillaLock={onReserveVillaLock}
          onHourChange={onCoveHourChange}
          onBreezeChange={onSeaBreezeChange}
          onCameraPresetChange={onCameraPresetChange}
        />
      </Suspense>

      {/* Sunlit Direct Availability Studio Bar & Editorial Privileges Strip */}
      <div
        className="border-t py-5"
        style={{
          borderColor: 'var(--border-hairline)',
          backgroundColor: 'var(--bg-canvas)',
        }}
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div
            className="surface-card rounded-2xl p-4 sm:p-5"
          >
            <div
              className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b pb-2.5"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full bg-[var(--accent-sage)]" />
                  <span className="text-[11px] font-semibold tracking-[0.18em] text-[var(--ink-primary)] uppercase">
                    {copy.hero.quickBookTitle}
                  </span>
                </div>
                <div className="hidden flex-wrap items-center gap-3 text-[11px] font-medium text-[var(--ink-secondary)] md:flex">
                  {[copy.hero.privilege1, copy.hero.privilege2].map((item) => (
                    <span key={item} className="inline-flex items-center gap-1">
                      <span className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full bg-[var(--accent-terracotta)] text-[#faf7f2]">
                        <CheckIcon className="h-2.5 w-2.5" />
                      </span>
                      <span>{item}</span>
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-3">
                <a
                  href="#masterplan"
                  className="hidden items-center gap-1 text-[11px] font-semibold tracking-[0.08em] text-[var(--accent-terracotta)] uppercase hover:underline sm:inline-flex"
                >
                  <CompassIcon className="h-3.5 w-3.5" />
                  <span>{copy.hero.exploreMasterplan}</span>
                </a>
                <div className="font-mono-num text-xs text-[var(--ink-secondary)]">
                  {quote.valid
                    ? `${quote.nights} ${copy.hero.nightsShort} · ${adults + childrenCount} ${copy.villas.guestsUnit}`
                    : copy.booking.errCheckout}
                </div>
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
