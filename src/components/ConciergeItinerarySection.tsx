import { useMemo, useState } from 'react';
import { addDaysIso, formatDisplayDate, formatMoney } from '../engines/booking';
import type { Currency, Locale } from '../engines/catalog';
import {
  BESPOKE_EXPERIENCE_SHORTCUTS,
  ITINERARY_TEMPLATES,
  summarizeItinerary,
  type ItineraryCategory,
  type ItineraryPeriod,
  type ItinerarySlot,
} from '../engines/itineraryEngine';
import { getCopy } from '../i18n/copy';
import {
  CheckIcon,
  ClockIcon,
  DownloadIcon,
  PlusIcon,
  PrintIcon,
  SparkleWaveIcon,
  TrashIcon,
} from './Icons';

interface ConciergeItinerarySectionProps {
  locale: Locale;
  currency: Currency;
  checkIn: string;
  stayNights: number;
  slots: ItinerarySlot[];
  selectedAddOnIds: string[];
  quoteGrandTotalVnd: number;
  onAddSlot: (params: {
    dayIndex: number;
    period: ItineraryPeriod;
    templateId: string;
    notes: string;
  }) => void;
  onRemoveSlot: (slotId: string) => void;
  onMoveSlotDay: (slotId: string, targetDayIndex: number) => void;
  onToggleBespokeExperience: (templateId: string, defaultDayIndex: number) => void;
  onResetSample: () => void;
  onExportMarkdown: () => void;
  onPrintDossier: () => void;
}

const CATEGORY_LABELS: Record<ItineraryCategory, { en: string; vi: string }> = {
  spa: { en: 'Holistic Spa', vi: 'Trị Liệu Spa' },
  yacht: { en: 'Yacht Charter', vi: 'Du Thuyền' },
  chef: { en: 'Private Chef', vi: 'Bếp Trưởng Riêng' },
  wellness: { en: 'Wellness', vi: 'Tĩnh Tâm' },
  transfer: { en: 'VIP Transfer', vi: 'Đưa Đón VIP' },
};

export function ConciergeItinerarySection({
  locale,
  currency,
  checkIn,
  stayNights,
  slots,
  selectedAddOnIds,
  quoteGrandTotalVnd,
  onAddSlot,
  onRemoveSlot,
  onMoveSlotDay,
  onToggleBespokeExperience,
  onResetSample,
  onExportMarkdown,
  onPrintDossier,
}: ConciergeItinerarySectionProps) {
  const copy = getCopy(locale);
  const totalDays = Math.max(3, Math.min(7, stayNights + 1));

  const [dayIndex, setDayIndex] = useState<number>(1);
  const [period, setPeriod] = useState<ItineraryPeriod>('sunset');
  const [templateId, setTemplateId] = useState<string>(ITINERARY_TEMPLATES[2].id);
  const [notes, setNotes] = useState<string>('');
  const [draggingSlotId, setDraggingSlotId] = useState<string | null>(null);
  const [dragOverDay, setDragOverDay] = useState<number | null>(null);

  const summary = useMemo(() => summarizeItinerary(slots, totalDays), [slots, totalDays]);

  const periodLabels: Record<ItineraryPeriod, string> = {
    morning: copy.itinerary.periodMorning,
    afternoon: copy.itinerary.periodAfternoon,
    sunset: copy.itinerary.periodSunset,
    evening: copy.itinerary.periodEvening,
  };

  const handleAdd = () => {
    onAddSlot({
      dayIndex: Math.min(totalDays, dayIndex),
      period,
      templateId,
      notes,
    });
    setNotes('');
  };

  return (
    <div
      id="concierge-itinerary"
      data-testid="concierge-itinerary-builder"
      className="mt-14 border-t pt-12"
      style={{ borderColor: 'var(--border-hairline)' }}
    >
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <div className="text-[11px] font-semibold tracking-[0.22em] text-[var(--accent-terracotta)] uppercase">
            {copy.itinerary.eyebrow}
          </div>
          <h3 className="font-display mt-2 text-2xl font-semibold text-[var(--ink-primary)] sm:text-3xl lg:text-4xl">
            {copy.itinerary.title}
          </h3>
          <p className="mt-2.5 text-sm leading-relaxed text-[var(--ink-secondary)]">
            {copy.itinerary.subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[11px] font-semibold"
            style={{
              borderColor: 'var(--accent-sage)',
              backgroundColor: 'var(--accent-sage-soft)',
              color: 'var(--accent-sage)',
            }}
          >
            <CheckIcon className="h-3.5 w-3.5" />
            <span>{copy.itinerary.bespokeSyncedBadge}</span>
          </span>
          <button
            type="button"
            onClick={onPrintDossier}
            data-testid="itinerary-print-dossier"
            className="btn-terracotta inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11px] font-semibold uppercase"
          >
            <PrintIcon className="h-3.5 w-3.5" />
            <span>{copy.itinerary.printDossierBtn}</span>
          </button>
          <button
            type="button"
            onClick={onExportMarkdown}
            data-testid="itinerary-export-md"
            className="btn-outline inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11px] font-semibold uppercase"
          >
            <DownloadIcon className="h-3.5 w-3.5" />
            <span>{copy.itinerary.exportMd}</span>
          </button>
          <button
            type="button"
            onClick={onResetSample}
            className="btn-outline cursor-pointer rounded-full px-3 py-1.5 text-[11px] font-medium text-[var(--ink-muted)] uppercase"
          >
            {copy.itinerary.resetBtn}
          </button>
        </div>
      </div>

      {/* Signature Bespoke Villa Experiences Quick-Toggle Bar (Synced Live to Booking Quote & A4 Dossier) */}
      <div
        className="surface-card mt-7 rounded-2xl p-4 sm:p-5"
        data-testid="bespoke-quick-toggles"
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="text-[11px] font-semibold tracking-[0.16em] text-[var(--ink-primary)] uppercase">
              {copy.itinerary.bespokeQuickTitle}
            </div>
            <p className="mt-0.5 text-[11px] text-[var(--ink-muted)]">{copy.itinerary.dragHint}</p>
          </div>
          <div className="flex items-center gap-2 rounded-xl border px-3 py-1.5" style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-elevated)' }}>
            <span className="text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
              {copy.vaultDrawer.syncedTotalLabel}
            </span>
            <span
              data-testid="itinerary-synced-quote-total"
              className="font-mono-num text-sm font-bold text-[var(--accent-terracotta)]"
            >
              {formatMoney(quoteGrandTotalVnd, currency, locale)}
            </span>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {BESPOKE_EXPERIENCE_SHORTCUTS.map((item) => {
            const inTimeline = slots.some((s) => s.templateId === item.templateId);
            const inQuote = selectedAddOnIds.includes(item.linkedAddOnId);
            const active = inTimeline && inQuote;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onToggleBespokeExperience(item.templateId, item.defaultDayIndex)}
                data-testid={`bespoke-toggle-${item.id}`}
                aria-pressed={active}
                className="flex cursor-pointer items-center justify-between gap-2.5 rounded-xl border p-3 text-left transition-colors"
                style={{
                  borderColor: active ? 'var(--accent-sage)' : 'var(--border-strong)',
                  backgroundColor: active ? 'var(--accent-sage-soft)' : 'var(--bg-canvas)',
                }}
              >
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-[var(--ink-primary)]">
                    {item.label[locale]}
                  </div>
                  <div className="font-mono-num mt-0.5 text-[11px] text-[var(--ink-secondary)]">
                    +{formatMoney(item.priceVnd, currency, locale)} · {copy.itinerary.dayLabel}{' '}
                    {item.defaultDayIndex}
                  </div>
                </div>
                <span
                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs font-bold"
                  style={{
                    borderColor: active ? 'var(--accent-sage)' : 'var(--border-strong)',
                    backgroundColor: active ? 'var(--accent-sage)' : 'var(--bg-surface)',
                    color: active ? '#faf7f2' : 'var(--ink-muted)',
                  }}
                >
                  {active ? <CheckIcon className="h-3.5 w-3.5" /> : <PlusIcon className="h-3.5 w-3.5" />}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Builder Split: Left Composer + Right Day-by-Day Drag/Drop Timeline */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left 4 Cols: Slot Composer */}
        <div className="surface-card flex flex-col justify-between rounded-2xl p-5 lg:sticky lg:top-24 lg:col-span-4 lg:self-start">
          <div>
            <div className="flex items-center gap-2">
              <SparkleWaveIcon className="h-4 w-4 text-[var(--accent-terracotta)]" />
              <h4 className="text-xs font-semibold tracking-[0.16em] text-[var(--ink-primary)] uppercase">
                {copy.itinerary.addSlotTitle}
              </h4>
            </div>

            <div className="mt-4 space-y-3.5">
              {/* Stay Day Selector */}
              <div>
                <div className="mb-1.5 text-[11px] font-medium text-[var(--ink-muted)]">
                  {copy.itinerary.selectDay}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {Array.from({ length: totalDays }, (_, i) => i + 1).map((d) => {
                    const active = dayIndex === d;
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setDayIndex(d)}
                        data-testid={`itinerary-day-btn-${d}`}
                        className="font-mono-num cursor-pointer rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors"
                        style={{
                          borderColor: active
                            ? 'var(--accent-terracotta)'
                            : 'var(--border-strong)',
                          backgroundColor: active
                            ? 'var(--accent-terracotta)'
                            : 'var(--bg-canvas)',
                          color: active ? '#faf7f2' : 'var(--ink-primary)',
                        }}
                      >
                        {copy.itinerary.dayLabel} {d}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Time of Day */}
              <div>
                <div className="mb-1.5 text-[11px] font-medium text-[var(--ink-muted)]">
                  {copy.itinerary.selectPeriod}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['morning', 'afternoon', 'sunset', 'evening'] as const).map((p) => {
                    const active = period === p;
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setPeriod(p)}
                        className="cursor-pointer rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors"
                        style={{
                          borderColor: active ? 'var(--accent-sage)' : 'var(--border-hairline)',
                          backgroundColor: active
                            ? 'var(--accent-sage-soft)'
                            : 'var(--bg-canvas)',
                          color: active ? 'var(--accent-sage)' : 'var(--ink-secondary)',
                        }}
                      >
                        {periodLabels[p]}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Activity Select */}
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-medium text-[var(--ink-muted)]">
                  {copy.itinerary.selectActivity}
                </span>
                <select
                  value={templateId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setTemplateId(nextId);
                    const found = ITINERARY_TEMPLATES.find((t) => t.id === nextId);
                    if (found) setPeriod(found.defaultPeriod);
                  }}
                  data-testid="itinerary-template-select"
                  className="rounded-xl border px-3 py-2 text-xs font-medium text-[var(--ink-primary)] focus:border-[var(--accent-terracotta)] focus:outline-none"
                  style={{
                    borderColor: 'var(--border-strong)',
                    backgroundColor: 'var(--bg-canvas)',
                  }}
                >
                  {ITINERARY_TEMPLATES.map((tpl) => (
                    <option key={tpl.id} value={tpl.id}>
                      {tpl.timeLabel} · {tpl.title[locale]} (
                      {tpl.priceVnd > 0
                        ? formatMoney(tpl.priceVnd, currency, locale)
                        : copy.itinerary.complimentary}
                      )
                    </option>
                  ))}
                </select>
              </label>

              {/* Butler Note */}
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-medium text-[var(--ink-muted)]">
                  {copy.itinerary.butlerNote}
                </span>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  data-testid="itinerary-note-input"
                  placeholder={copy.itinerary.butlerNotePlaceholder}
                  className="rounded-xl border px-3 py-2 text-xs text-[var(--ink-primary)] focus:border-[var(--accent-terracotta)] focus:outline-none"
                  style={{
                    borderColor: 'var(--border-strong)',
                    backgroundColor: 'var(--bg-canvas)',
                  }}
                />
              </label>

              <button
                type="button"
                onClick={handleAdd}
                data-testid="itinerary-add-btn"
                className="btn-terracotta inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold tracking-[0.1em] uppercase"
              >
                <PlusIcon className="h-3.5 w-3.5" />
                <span>{copy.itinerary.addBtn}</span>
              </button>
            </div>
          </div>

          {/* Summary Strip */}
          <div
            className="mt-5 grid grid-cols-2 gap-2.5 rounded-xl border p-3"
            style={{
              borderColor: 'var(--border-hairline)',
              backgroundColor: 'var(--bg-elevated)',
            }}
          >
            <div>
              <div className="text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                {copy.itinerary.totalRituals}
              </div>
              <div
                data-testid="itinerary-total-count"
                className="font-mono-num mt-0.5 text-base font-bold text-[var(--ink-primary)]"
              >
                {summary.totalSlots}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                {copy.itinerary.estConcierge}
              </div>
              <div className="font-mono-num mt-0.5 text-sm font-bold text-[var(--accent-terracotta)]">
                {formatMoney(summary.paidConciergeTotalVnd, currency, locale)}
              </div>
            </div>
          </div>
        </div>

        {/* Right 8 Cols: Day-by-Day Draggable Timeline Board */}
        <div className="space-y-4 lg:col-span-8">
          {Array.from({ length: totalDays }, (_, i) => i + 1).map((dayNum) => {
            const daySlots = summary.byDay[dayNum] ?? [];
            const dayDate = addDaysIso(checkIn, dayNum - 1);
            const isDropTarget = dragOverDay === dayNum;
            return (
              <div
                key={dayNum}
                data-testid={`itinerary-day-card-${dayNum}`}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverDay(dayNum);
                }}
                onDragLeave={() => {
                  if (dragOverDay === dayNum) setDragOverDay(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const droppedId = e.dataTransfer.getData('text/plain') || draggingSlotId;
                  if (droppedId) {
                    onMoveSlotDay(droppedId, dayNum);
                  }
                  setDraggingSlotId(null);
                  setDragOverDay(null);
                }}
                className="surface-card rounded-2xl p-4 transition-colors sm:p-5"
                style={{
                  borderColor: isDropTarget ? 'var(--accent-terracotta)' : 'var(--border-hairline)',
                }}
              >
                <div
                  className="flex flex-wrap items-center justify-between gap-2 border-b pb-3"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono-num inline-flex h-7 items-center rounded-full bg-[var(--ink-primary)] px-3 text-[11px] font-semibold text-[var(--bg-canvas)]">
                      {copy.itinerary.dayLabel} 0{dayNum}
                    </span>
                    <span className="font-mono-num text-xs font-medium text-[var(--ink-secondary)]">
                      {formatDisplayDate(dayDate, locale)}
                    </span>
                  </div>
                  <span className="font-mono-num text-[11px] text-[var(--ink-muted)]">
                    {daySlots.length} {locale === 'vi' ? 'hoạt động' : 'slots'}
                  </span>
                </div>

                {daySlots.length === 0 ? (
                  <p className="mt-3 text-xs italic text-[var(--ink-muted)]">
                    {copy.itinerary.emptyDay}
                  </p>
                ) : (
                  <div className="mt-3.5 space-y-2.5">
                    {daySlots.map((slot) => (
                      <div
                        key={slot.id}
                        draggable
                        onDragStart={(e) => {
                          setDraggingSlotId(slot.id);
                          e.dataTransfer.setData('text/plain', slot.id);
                          e.dataTransfer.effectAllowed = 'move';
                        }}
                        onDragEnd={() => {
                          setDraggingSlotId(null);
                          setDragOverDay(null);
                        }}
                        data-testid={`itinerary-slot-${slot.templateId}`}
                        className="flex cursor-grab flex-col justify-between gap-3 rounded-xl border p-3 active:cursor-grabbing sm:flex-row sm:items-center"
                        style={{
                          borderColor:
                            draggingSlotId === slot.id
                              ? 'var(--accent-terracotta)'
                              : 'var(--border-hairline)',
                          backgroundColor: 'var(--bg-elevated)',
                        }}
                      >
                        <div className="flex items-start gap-3">
                          <div
                            className="flex shrink-0 flex-col items-center rounded-lg border px-2 py-1.5 text-center"
                            style={{
                              borderColor: 'var(--border-strong)',
                              backgroundColor: 'var(--bg-surface)',
                            }}
                          >
                            <ClockIcon className="h-3.5 w-3.5 text-[var(--accent-terracotta)]" />
                            <span className="font-mono-num mt-0.5 text-[11px] font-bold text-[var(--ink-primary)]">
                              {slot.timeLabel}
                            </span>
                          </div>

                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className="rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase"
                                style={{
                                  backgroundColor: 'var(--accent-sage-soft)',
                                  color: 'var(--accent-sage)',
                                }}
                              >
                                {CATEGORY_LABELS[slot.category][locale]}
                              </span>
                              <span className="text-[10px] font-medium tracking-wider text-[var(--ink-muted)] uppercase">
                                {periodLabels[slot.period]}
                              </span>
                            </div>
                            <div className="mt-1 text-xs font-semibold text-[var(--ink-primary)]">
                              {locale === 'vi' ? slot.titleVi : slot.titleEn}
                            </div>
                            <div className="text-[11px] text-[var(--ink-secondary)]">
                              {locale === 'vi' ? slot.locationVi : slot.locationEn}
                            </div>
                            {slot.notes && (
                              <div className="mt-1 text-[11px] italic text-[var(--ink-muted)]">
                                {slot.notes}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center justify-between gap-2 sm:justify-end">
                          <span className="font-mono-num text-xs font-semibold text-[var(--ink-primary)]">
                            {slot.priceVnd > 0
                              ? formatMoney(slot.priceVnd, currency, locale)
                              : copy.itinerary.complimentary}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={slot.dayIndex <= 1}
                              onClick={() => onMoveSlotDay(slot.id, slot.dayIndex - 1)}
                              aria-label={copy.itinerary.movePrevDay}
                              data-testid={`move-slot-prev-${slot.templateId}`}
                              className="font-mono-num inline-flex h-7 cursor-pointer items-center justify-center rounded-lg border px-1.5 text-[10px] font-semibold text-[var(--ink-secondary)] disabled:cursor-not-allowed disabled:opacity-35"
                              style={{ borderColor: 'var(--border-strong)' }}
                            >
                              D−
                            </button>
                            <button
                              type="button"
                              disabled={slot.dayIndex >= totalDays}
                              onClick={() => onMoveSlotDay(slot.id, slot.dayIndex + 1)}
                              aria-label={copy.itinerary.moveNextDay}
                              data-testid={`move-slot-next-${slot.templateId}`}
                              className="font-mono-num inline-flex h-7 cursor-pointer items-center justify-center rounded-lg border px-1.5 text-[10px] font-semibold text-[var(--ink-secondary)] disabled:cursor-not-allowed disabled:opacity-35"
                              style={{ borderColor: 'var(--border-strong)' }}
                            >
                              D+
                            </button>
                            <button
                              type="button"
                              onClick={() => onRemoveSlot(slot.id)}
                              aria-label="Remove slot"
                              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border text-[var(--ink-muted)] transition-colors hover:border-[var(--accent-terracotta)] hover:text-[var(--accent-terracotta)]"
                              style={{ borderColor: 'var(--border-strong)' }}
                            >
                              <TrashIcon className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
