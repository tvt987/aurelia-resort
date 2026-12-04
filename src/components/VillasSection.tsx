import { useEffect, useState } from 'react';
import { calculateBookingQuote, formatMoney } from '../engines/booking';
import { VILLAS, type Currency, type Locale, type VillaCategory } from '../engines/catalog';
import { getCopy } from '../i18n/copy';
import {
  ArrowRightIcon,
  BlueprintIcon,
  CameraIcon,
  CheckIcon,
  CloseIcon,
  CompassIcon,
  UsersIcon,
} from './Icons';
import { VillaBlueprintSvg } from './VillaBlueprintSvg';

type BedroomFilter = 'all' | '1' | '2' | '3+';

interface VillasSectionProps {
  locale: Locale;
  currency: Currency;
  checkIn: string;
  checkOut: string;
  selectedVillaId: string;
  blueprintModalVilla: VillaCategory | null;
  onSelectVilla: (villaId: string) => void;
  onOpenBlueprintModal: (villa: VillaCategory | null) => void;
}

export function VillasSection({
  locale,
  currency,
  checkIn,
  checkOut,
  selectedVillaId,
  blueprintModalVilla,
  onSelectVilla,
  onOpenBlueprintModal,
}: VillasSectionProps) {
  const copy = getCopy(locale);
  const [filter, setFilter] = useState<BedroomFilter>('all');
  const [cardModes, setCardModes] = useState<Record<string, 'photo' | 'blueprint'>>({});

  useEffect(() => {
    if (!blueprintModalVilla) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onOpenBlueprintModal(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [blueprintModalVilla, onOpenBlueprintModal]);

  const filteredVillas = VILLAS.filter((v) => {
    if (filter === '1') return v.bedrooms === 1;
    if (filter === '2') return v.bedrooms === 2;
    if (filter === '3+') return v.bedrooms >= 3;
    return true;
  });

  const filterTabs: { id: BedroomFilter; label: string }[] = [
    { id: 'all', label: copy.villas.filterAll },
    { id: '1', label: copy.villas.filter1Br },
    { id: '2', label: copy.villas.filter2Br },
    { id: '3+', label: copy.villas.filter34Br },
  ];

  return (
    <section
      id="villas"
      className="no-print scroll-mt-20 border-b py-16 sm:py-20"
      style={{ borderColor: 'var(--border-hairline)' }}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <div className="text-[11px] font-semibold tracking-[0.22em] text-[var(--accent-terracotta)] uppercase">
              {copy.villas.eyebrow}
            </div>
            <h2 className="font-display mt-2 text-3xl font-semibold text-[var(--ink-primary)] sm:text-4xl lg:text-[42px]">
              {copy.villas.title}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[var(--ink-secondary)]">
              {copy.villas.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {filterTabs.map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className="cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors"
                  style={{
                    borderColor: active ? 'var(--ink-primary)' : 'var(--border-strong)',
                    backgroundColor: active ? 'var(--ink-primary)' : 'var(--bg-surface)',
                    color: active ? 'var(--bg-canvas)' : 'var(--ink-secondary)',
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 6 Villa Category Cards */}
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
          {filteredVillas.map((villa) => {
            const mode = cardModes[villa.id] ?? 'photo';
            const isSelected = villa.id === selectedVillaId;
            const dynamicQuote = calculateBookingQuote({
              villaId: villa.id,
              checkIn,
              checkOut,
              adults: Math.min(2, villa.maxAdults),
              children: 0,
              addOnIds: [],
            });
            const displayNightlyVnd = dynamicQuote.valid
              ? dynamicQuote.averageNightlyVnd
              : villa.baseRateVnd;

            return (
              <article
                key={villa.id}
                data-testid={`villa-card-${villa.id}`}
                className="surface-card flex flex-col overflow-hidden rounded-2xl transition-transform duration-200 hover:-translate-y-0.5"
                style={{
                  borderColor: isSelected ? 'var(--accent-terracotta)' : 'var(--border-hairline)',
                }}
              >
                {/* Visual Stage: Editorial Photography or CAD Floorplan */}
                <div className="relative aspect-[16/10] overflow-hidden bg-[var(--bg-elevated)]">
                  {mode === 'photo' ? (
                    <img
                      src={villa.image}
                      alt={villa.name[locale]}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover transition-transform duration-500 hover:scale-105"
                    />
                  ) : (
                    <VillaBlueprintSvg villa={villa} locale={locale} />
                  )}

                  {/* Top Badges */}
                  <div className="absolute top-3 left-3 flex items-center gap-1.5">
                    <span className="font-mono-num rounded-full bg-[#1c1917]/80 px-2.5 py-0.5 text-[11px] font-semibold text-[#faf7f2] backdrop-blur-sm">
                      {villa.code}
                    </span>
                    <span className="rounded-full bg-[#1c1917]/75 px-2.5 py-0.5 text-[10px] font-medium tracking-wider text-[#f1dcc0] uppercase backdrop-blur-sm">
                      {villa.bedrooms} {locale === 'vi' ? 'PN' : 'BR'}
                    </span>
                  </div>

                  {/* Photo / CAD Switcher */}
                  <div className="absolute top-3 right-3 inline-flex rounded-full bg-[#1c1917]/80 p-0.5 text-[10px] font-semibold backdrop-blur-sm">
                    <button
                      type="button"
                      onClick={() =>
                        setCardModes((prev) => ({ ...prev, [villa.id]: 'photo' }))
                      }
                      className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2 py-1 transition-colors"
                      style={{
                        backgroundColor: mode === 'photo' ? '#faf7f2' : 'transparent',
                        color: mode === 'photo' ? '#1c1917' : '#e2d8c7',
                      }}
                    >
                      <CameraIcon className="h-3 w-3" />
                      <span>{copy.villas.viewPhoto}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setCardModes((prev) => ({ ...prev, [villa.id]: 'blueprint' }))
                      }
                      className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2 py-1 transition-colors"
                      style={{
                        backgroundColor: mode === 'blueprint' ? '#faf7f2' : 'transparent',
                        color: mode === 'blueprint' ? '#1c1917' : '#e2d8c7',
                      }}
                    >
                      <BlueprintIcon className="h-3 w-3" />
                      <span>{copy.villas.viewBlueprint}</span>
                    </button>
                  </div>

                  {/* Full CAD trigger */}
                  <button
                    type="button"
                    onClick={() => onOpenBlueprintModal(villa)}
                    className="absolute right-3 bottom-3 inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#faf7f2]/35 bg-[#1c1917]/72 px-2.5 py-1 text-[10px] font-semibold tracking-wider text-[#faf7f2] uppercase backdrop-blur-sm transition-colors hover:bg-[#b4532a]"
                  >
                    <BlueprintIcon className="h-3 w-3" />
                    <span>{copy.villas.openBlueprintModal}</span>
                  </button>
                </div>

                {/* Editorial Body */}
                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display text-2xl leading-snug font-semibold text-[var(--ink-primary)]">
                        {villa.name[locale]}
                      </h3>
                    </div>
                    <p className="mt-1 text-xs font-medium text-[var(--accent-terracotta)]">
                      {villa.tagline[locale]}
                    </p>
                    <p className="mt-2.5 text-xs leading-relaxed text-[var(--ink-secondary)]">
                      {villa.description[locale]}
                    </p>

                    {/* 4-cell Specs */}
                    <div
                      className="mt-4 grid grid-cols-2 gap-2 rounded-xl border p-3 text-xs"
                      style={{
                        borderColor: 'var(--border-hairline)',
                        backgroundColor: 'var(--bg-elevated)',
                      }}
                    >
                      <div>
                        <div className="text-[10px] text-[var(--ink-muted)] uppercase">
                          {copy.villas.area}
                        </div>
                        <div className="font-mono-num font-semibold text-[var(--ink-primary)]">
                          {villa.areaSqm} m²
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[var(--ink-muted)] uppercase">
                          {copy.villas.pool}
                        </div>
                        <div className="font-mono-num font-semibold text-[var(--ink-primary)]">
                          {villa.poolLengthM}m Saltwater
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[var(--ink-muted)] uppercase">
                          {copy.villas.sunset}
                        </div>
                        <div className="font-mono-num inline-flex items-center gap-1 font-semibold text-[var(--ink-primary)]">
                          <CompassIcon className="h-3 w-3 text-[var(--accent-brass)]" />
                          {villa.sunsetBearing}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[var(--ink-muted)] uppercase">
                          {copy.villas.occupancy}
                        </div>
                        <div className="font-mono-num inline-flex items-center gap-1 font-semibold text-[var(--ink-primary)]">
                          <UsersIcon className="h-3 w-3 text-[var(--accent-sage)]" />
                          {copy.villas.upTo} {villa.maxGuests}
                        </div>
                      </div>
                    </div>

                    {/* Highlights */}
                    <ul className="mt-3.5 space-y-1.5">
                      {villa.highlights.map((hl) => (
                        <li
                          key={hl.en}
                          className="flex items-start gap-2 text-xs text-[var(--ink-secondary)]"
                        >
                          <CheckIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-sage)]" />
                          <span>{hl[locale]}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Price + Select CTA */}
                  <div
                    className="mt-5 flex items-center justify-between gap-3 border-t pt-4"
                    style={{ borderColor: 'var(--border-hairline)' }}
                  >
                    <div>
                      <div className="font-mono-num text-lg font-semibold text-[var(--ink-primary)]">
                        {formatMoney(displayNightlyVnd, currency, locale)}
                      </div>
                      <div className="text-[11px] text-[var(--ink-muted)]">
                        {copy.villas.perNightForDates}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelectVilla(villa.id)}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold tracking-[0.06em] uppercase transition-colors ${
                        isSelected ? 'bg-[var(--accent-sage)] text-[#faf7f2]' : 'btn-terracotta'
                      }`}
                    >
                      {isSelected ? (
                        <>
                          <CheckIcon className="h-3.5 w-3.5" />
                          <span>{copy.villas.selectedBadge}</span>
                        </>
                      ) : (
                        <>
                          <span>{copy.villas.selectForBooking}</span>
                          <ArrowRightIcon className="h-3.5 w-3.5" />
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {/* Full CAD Architectural Blueprint Modal */}
      {blueprintModalVilla && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label={`${blueprintModalVilla.name[locale]} CAD floorplan`}
          onClick={() => onOpenBlueprintModal(null)}
        >
          <div
            className="surface-card max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl p-5 sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b pb-4" style={{ borderColor: 'var(--border-hairline)' }}>
              <div>
                <div className="font-mono-num text-xs font-semibold tracking-wider text-[var(--accent-terracotta)] uppercase">
                  {blueprintModalVilla.code} · {blueprintModalVilla.areaSqm} m² · +{blueprintModalVilla.elevationM}m ASL
                </div>
                <h3 className="font-display mt-1 text-2xl font-semibold text-[var(--ink-primary)] sm:text-3xl">
                  {blueprintModalVilla.name[locale]}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => onOpenBlueprintModal(null)}
                aria-label="Close floorplan modal"
                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border text-[var(--ink-primary)]"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-5 overflow-hidden rounded-xl border" style={{ borderColor: 'var(--border-hairline)' }}>
              <VillaBlueprintSvg villa={blueprintModalVilla} locale={locale} />
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="surface-elevated rounded-xl p-3">
                <div className="text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                  {copy.villas.indoorOutdoor}
                </div>
                <div className="font-mono-num mt-1 text-sm font-semibold text-[var(--ink-primary)]">
                  {blueprintModalVilla.indoorSqm} m² / {blueprintModalVilla.outdoorSqm} m²
                </div>
              </div>
              <div className="surface-elevated rounded-xl p-3">
                <div className="text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                  {copy.villas.pool}
                </div>
                <div className="font-mono-num mt-1 text-sm font-semibold text-[var(--ink-primary)]">
                  {blueprintModalVilla.blueprintRooms.poolLabel}
                </div>
              </div>
              <div className="surface-elevated rounded-xl p-3">
                <div className="text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                  {copy.villas.sunset}
                </div>
                <div className="font-mono-num mt-1 text-sm font-semibold text-[var(--ink-primary)]">
                  {blueprintModalVilla.sunsetBearing}
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => onOpenBlueprintModal(null)}
                className="btn-outline cursor-pointer rounded-full px-4 py-2 text-xs font-semibold uppercase"
              >
                {copy.pass.close}
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelectVilla(blueprintModalVilla.id);
                  onOpenBlueprintModal(null);
                }}
                className="btn-terracotta inline-flex cursor-pointer items-center gap-1.5 rounded-full px-5 py-2 text-xs font-semibold uppercase"
              >
                <span>{copy.villas.selectForBooking}</span>
                <ArrowRightIcon className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
