import { formatMoney } from '../engines/booking';
import { CURATED_ADDONS, type Currency, type Locale } from '../engines/catalog';
import type { ItineraryPeriod, ItinerarySlot } from '../engines/itineraryEngine';
import { getCopy } from '../i18n/copy';
import { ConciergeItinerarySection } from './ConciergeItinerarySection';
import { CheckIcon, SparkleWaveIcon } from './Icons';

interface ExperiencesSectionProps {
  locale: Locale;
  currency: Currency;
  checkIn: string;
  stayNights: number;
  selectedAddOnIds: string[];
  quoteGrandTotalVnd: number;
  itinerarySlots: ItinerarySlot[];
  onToggleAddOn: (addOnId: string) => void;
  onAddItinerarySlot: (params: {
    dayIndex: number;
    period: ItineraryPeriod;
    templateId: string;
    notes: string;
  }) => void;
  onRemoveItinerarySlot: (slotId: string) => void;
  onMoveItinerarySlotDay: (slotId: string, targetDayIndex: number) => void;
  onToggleBespokeExperience: (templateId: string, defaultDayIndex: number) => void;
  onResetItinerarySample: () => void;
  onExportItineraryMarkdown: () => void;
  onPrintDossier: () => void;
}

const CATEGORY_LABELS: Record<
  (typeof CURATED_ADDONS)[number]['category'],
  { en: string; vi: string }
> = {
  yacht: { en: 'Yacht & Reef', vi: 'Du Thuyền & Đảo' },
  transfer: { en: 'VIP Arrival', vi: 'Đưa Đón VIP' },
  culinary: { en: 'Gastronomy', vi: 'Ẩm Thực Riêng' },
  wellness: { en: 'Holistic Spa', vi: 'Trị Liệu Spa' },
};

export function ExperiencesSection({
  locale,
  currency,
  checkIn,
  stayNights,
  selectedAddOnIds,
  quoteGrandTotalVnd,
  itinerarySlots,
  onToggleAddOn,
  onAddItinerarySlot,
  onRemoveItinerarySlot,
  onMoveItinerarySlotDay,
  onToggleBespokeExperience,
  onResetItinerarySample,
  onExportItineraryMarkdown,
  onPrintDossier,
}: ExperiencesSectionProps) {
  const copy = getCopy(locale);

  const pricingSuffix = (mode: (typeof CURATED_ADDONS)[number]['pricingMode']) => {
    if (mode === 'per_guest') return copy.experiences.perGuest;
    if (mode === 'per_night') return copy.experiences.perNight;
    return copy.experiences.perStay;
  };

  return (
    <section
      id="experiences"
      className="no-print scroll-mt-20 border-b py-16 sm:py-20"
      style={{
        borderColor: 'var(--border-hairline)',
        backgroundColor: 'var(--bg-elevated)',
      }}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Editorial Intro + Dual Visual Feature */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-5">
            <div className="text-[11px] font-semibold tracking-[0.22em] text-[var(--accent-terracotta)] uppercase">
              {copy.experiences.eyebrow}
            </div>
            <h2 className="font-display mt-2 text-3xl font-semibold text-[var(--ink-primary)] sm:text-4xl lg:text-[42px]">
              {copy.experiences.title}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[var(--ink-secondary)]">
              {copy.experiences.subtitle}
            </p>
            <div className="mt-5 inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-medium text-[var(--ink-primary)]" style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-surface)' }}>
              <SparkleWaveIcon className="h-4 w-4 text-[var(--accent-terracotta)]" />
              <span className="font-mono-num">
                {selectedAddOnIds.length} / {CURATED_ADDONS.length}{' '}
                {locale === 'vi' ? 'trải nghiệm đã chọn' : 'rituals added to folio'}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 lg:col-span-7">
            <div className="relative aspect-[4/3] overflow-hidden rounded-2xl border" style={{ borderColor: 'var(--border-hairline)' }}>
              <img
                src="./images/spa-sanctuary.webp"
                alt="Aurelia overwater limestone Holistic Spa sanctuary at dusk"
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover"
              />
              <div className="absolute right-3 bottom-3 left-3 rounded-lg bg-[#1c1917]/72 px-3 py-1.5 text-[11px] font-medium text-[#faf7f2] backdrop-blur-sm">
                {locale === 'vi'
                  ? 'Thánh Địa Holistic Spa Trên Mặt Nước'
                  : 'Overwater Limestone Spa Sanctuary'}
              </div>
            </div>
            <div className="relative aspect-[4/3] overflow-hidden rounded-2xl border" style={{ borderColor: 'var(--border-hairline)' }}>
              <img
                src="./images/villa-cliffside.webp"
                alt="Cliffside sunset dining overlooking An Thoi archipelago"
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover"
              />
              <div className="absolute right-3 bottom-3 left-3 rounded-lg bg-[#1c1917]/72 px-3 py-1.5 text-[11px] font-medium text-[#faf7f2] backdrop-blur-sm">
                {locale === 'vi'
                  ? 'Ẩm Thực Hoàng Hôn Trên Mũi Đá'
                  : 'Cliffside Twilight Gastronomy'}
              </div>
            </div>
          </div>
        </div>

        {/* 6 Curated Luxury Add-On Cards */}
        <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {CURATED_ADDONS.map((addon) => {
            const added = selectedAddOnIds.includes(addon.id);
            return (
              <div
                key={addon.id}
                data-testid={`addon-card-${addon.id}`}
                className="surface-card flex flex-col justify-between rounded-2xl p-5 transition-colors"
                style={{
                  borderColor: added ? 'var(--accent-sage)' : 'var(--border-hairline)',
                }}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="rounded-full px-2.5 py-0.5 text-[10px] font-semibold tracking-[0.14em] uppercase"
                      style={{
                        backgroundColor: 'var(--accent-sage-soft)',
                        color: 'var(--accent-sage)',
                      }}
                    >
                      {CATEGORY_LABELS[addon.category][locale]}
                    </span>
                    <span className="font-mono-num text-[11px] text-[var(--ink-muted)]">
                      {addon.duration[locale]}
                    </span>
                  </div>

                  <h3 className="font-display mt-3 text-2xl leading-snug font-semibold text-[var(--ink-primary)]">
                    {addon.name[locale]}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-[var(--ink-secondary)]">
                    {addon.subtitle[locale]}
                  </p>
                </div>

                <div
                  className="mt-5 flex items-center justify-between gap-3 border-t pt-4"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <div>
                    <div className="font-mono-num text-base font-semibold text-[var(--ink-primary)]">
                      {formatMoney(addon.priceVnd, currency, locale)}
                    </div>
                    <div className="text-[11px] text-[var(--ink-muted)]">
                      {pricingSuffix(addon.pricingMode)}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => onToggleAddOn(addon.id)}
                    data-testid={`toggle-addon-${addon.id}`}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold tracking-[0.06em] uppercase transition-colors ${
                      added ? 'bg-[var(--accent-sage)] text-[#faf7f2]' : 'btn-outline'
                    }`}
                  >
                    {added ? (
                      <>
                        <CheckIcon className="h-3.5 w-3.5" />
                        <span>{copy.experiences.addedToStay}</span>
                      </>
                    ) : (
                      <span>{copy.experiences.addToStay}</span>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Concierge Day-by-Day Stay Itinerary Builder (Guest Vault persisted & Quote synced) */}
        <ConciergeItinerarySection
          locale={locale}
          currency={currency}
          checkIn={checkIn}
          stayNights={stayNights}
          slots={itinerarySlots}
          selectedAddOnIds={selectedAddOnIds}
          quoteGrandTotalVnd={quoteGrandTotalVnd}
          onAddSlot={onAddItinerarySlot}
          onRemoveSlot={onRemoveItinerarySlot}
          onMoveSlotDay={onMoveItinerarySlotDay}
          onToggleBespokeExperience={onToggleBespokeExperience}
          onResetSample={onResetItinerarySample}
          onExportMarkdown={onExportItineraryMarkdown}
          onPrintDossier={onPrintDossier}
        />
      </div>
    </section>
  );
}
