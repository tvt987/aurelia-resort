import { useEffect, useState } from 'react';
import { addDaysIso, formatDisplayDate, formatMoney, type BookingQuote } from '../engines/booking';
import type { Currency, Locale } from '../engines/catalog';
import { summarizeItinerary, type ItinerarySlot } from '../engines/itineraryEngine';
import type { SavedReservation } from '../engines/passAndExport';
import { getCopy } from '../i18n/copy';
import {
  ArrowRightIcon,
  CalendarIcon,
  CloseIcon,
  CrestIcon,
  DownloadIcon,
  PrintIcon,
  QrIcon,
  SparkleWaveIcon,
} from './Icons';

export interface ConciergeVaultDrawerProps {
  open: boolean;
  locale: Locale;
  currency: Currency;
  checkIn: string;
  stayNights: number;
  reservations: SavedReservation[];
  itinerarySlots: ItinerarySlot[];
  quote: BookingQuote;
  onClose: () => void;
  onOpenPass: (reservation: SavedReservation) => void;
  onDownloadIcs: (reservation: SavedReservation) => void;
  onPrintDossier: (reservation: SavedReservation | null) => void;
  onExportItineraryMarkdown: () => void;
  onJumpToReserve: () => void;
}

export function ConciergeVaultDrawer({
  open,
  locale,
  currency,
  checkIn,
  stayNights,
  reservations,
  itinerarySlots,
  quote,
  onClose,
  onOpenPass,
  onDownloadIcs,
  onPrintDossier,
  onExportItineraryMarkdown,
  onJumpToReserve,
}: ConciergeVaultDrawerProps) {
  const copy = getCopy(locale);
  const [tab, setTab] = useState<'bookings' | 'itinerary'>('bookings');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const activeReservations = reservations.filter((r) => r.status !== 'cancelled');
  const totalDays = Math.max(3, Math.min(7, stayNights + 1));
  const summary = summarizeItinerary(itinerarySlots, totalDays);

  return (
    <div
      className="no-print fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={copy.vaultDrawer.title}
      data-testid="concierge-vault-drawer"
      onClick={onClose}
    >
      <aside
        className="flex h-full w-full max-w-md flex-col border-l shadow-2xl"
        style={{
          borderColor: 'var(--border-strong)',
          backgroundColor: 'var(--bg-canvas)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div
          className="flex items-start justify-between gap-3 border-b p-5"
          style={{
            borderColor: 'var(--border-hairline)',
            backgroundColor: 'var(--bg-surface)',
          }}
        >
          <div className="flex items-center gap-2.5">
            <CrestIcon className="h-8 w-8 shrink-0 text-[var(--ink-primary)]" />
            <div>
              <h3 className="font-display text-2xl font-semibold text-[var(--ink-primary)]">
                {copy.vaultDrawer.title}
              </h3>
              <p className="text-[11px] text-[var(--ink-muted)]">{copy.vaultDrawer.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.vaultDrawer.close}
            data-testid="close-vault-drawer"
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border text-[var(--ink-primary)]"
            style={{ borderColor: 'var(--border-strong)' }}
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        {/* Live Quote Banner */}
        <div
          className="flex items-center justify-between gap-3 border-b px-5 py-3"
          style={{
            borderColor: 'var(--border-hairline)',
            backgroundColor: 'var(--bg-elevated)',
          }}
        >
          <div>
            <div className="text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
              {copy.vaultDrawer.syncedTotalLabel}
            </div>
            <div className="font-mono-num text-sm font-bold text-[var(--accent-terracotta)]">
              {formatMoney(quote.grandTotalVnd, currency, locale)}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              onClose();
              onJumpToReserve();
            }}
            className="btn-outline inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold uppercase"
          >
            <span>{copy.vaultDrawer.jumpToReserve}</span>
            <ArrowRightIcon className="h-3 w-3" />
          </button>
        </div>

        {/* Tab Bar */}
        <div className="grid grid-cols-2 gap-2 px-5 pt-4">
          <button
            type="button"
            onClick={() => setTab('bookings')}
            data-testid="vault-tab-bookings"
            className="cursor-pointer rounded-xl border py-2 text-xs font-semibold transition-colors"
            style={{
              borderColor:
                tab === 'bookings' ? 'var(--accent-terracotta)' : 'var(--border-hairline)',
              backgroundColor:
                tab === 'bookings' ? 'var(--accent-terracotta)' : 'var(--bg-surface)',
              color: tab === 'bookings' ? '#faf7f2' : 'var(--ink-secondary)',
            }}
          >
            {copy.vaultDrawer.tabBookings} ({activeReservations.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('itinerary')}
            data-testid="vault-tab-itinerary"
            className="cursor-pointer rounded-xl border py-2 text-xs font-semibold transition-colors"
            style={{
              borderColor:
                tab === 'itinerary' ? 'var(--accent-sage)' : 'var(--border-hairline)',
              backgroundColor: tab === 'itinerary' ? 'var(--accent-sage)' : 'var(--bg-surface)',
              color: tab === 'itinerary' ? '#faf7f2' : 'var(--ink-secondary)',
            }}
          >
            {copy.vaultDrawer.tabItinerary} ({itinerarySlots.length})
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'bookings' ? (
            activeReservations.length === 0 ? (
              <p className="text-xs italic text-[var(--ink-muted)]">
                {copy.vaultDrawer.emptyBookings}
              </p>
            ) : (
              <div className="space-y-3.5">
                {activeReservations.map((res) => (
                  <div
                    key={res.bookingCode}
                    className="surface-card rounded-2xl p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-num text-xs font-bold text-[var(--accent-terracotta)]">
                        {res.bookingCode} · {res.villaCode}
                      </span>
                      <span className="font-mono-num text-xs font-semibold text-[var(--ink-primary)]">
                        {formatMoney(res.grandTotalVnd, currency, locale)}
                      </span>
                    </div>
                    <div className="font-display mt-1 text-lg font-semibold text-[var(--ink-primary)]">
                      {locale === 'vi' ? res.villaNameVi : res.villaNameEn}
                    </div>
                    <div className="font-mono-num mt-1 flex items-center gap-1.5 text-[11px] text-[var(--ink-muted)]">
                      <CalendarIcon className="h-3.5 w-3.5 text-[var(--accent-sage)]" />
                      <span>
                        {formatDisplayDate(res.checkIn, locale)} →{' '}
                        {formatDisplayDate(res.checkOut, locale)} ({res.nights}N)
                      </span>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenPass(res);
                        }}
                        className="btn-terracotta inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold uppercase"
                      >
                        <QrIcon className="h-3.5 w-3.5" />
                        <span>{copy.vaultDrawer.openPass}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onPrintDossier(res);
                        }}
                        className="btn-outline inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-semibold uppercase"
                      >
                        <PrintIcon className="h-3.5 w-3.5" />
                        <span>{copy.vaultDrawer.openDossier}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDownloadIcs(res)}
                        className="btn-outline inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-semibold uppercase"
                      >
                        <DownloadIcon className="h-3.5 w-3.5" />
                        <span>.ics</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : (
            <div className="space-y-4">
              {Array.from({ length: totalDays }, (_, i) => i + 1).map((dayNum) => {
                const daySlots = summary.byDay[dayNum] ?? [];
                const dayIso = addDaysIso(checkIn, dayNum - 1);
                return (
                  <div
                    key={dayNum}
                    className="rounded-xl border p-3.5"
                    style={{
                      borderColor: 'var(--border-hairline)',
                      backgroundColor: 'var(--bg-surface)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-num text-xs font-bold text-[var(--ink-primary)]">
                        {copy.itinerary.dayLabel} 0{dayNum} · {formatDisplayDate(dayIso, locale)}
                      </span>
                      <span className="font-mono-num text-[11px] text-[var(--ink-muted)]">
                        {daySlots.length}
                      </span>
                    </div>
                    {daySlots.length === 0 ? (
                      <p className="mt-2 text-[11px] italic text-[var(--ink-muted)]">
                        {copy.itinerary.emptyDay}
                      </p>
                    ) : (
                      <ul className="mt-2.5 space-y-2">
                        {daySlots.map((slot) => (
                          <li
                            key={slot.id}
                            className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs"
                            style={{ backgroundColor: 'var(--bg-elevated)' }}
                          >
                            <div className="min-w-0">
                              <div className="font-mono-num text-[10px] font-semibold text-[var(--accent-terracotta)]">
                                {slot.timeLabel}
                              </div>
                              <div className="truncate font-medium text-[var(--ink-primary)]">
                                {locale === 'vi' ? slot.titleVi : slot.titleEn}
                              </div>
                            </div>
                            <span className="font-mono-num shrink-0 text-[11px] font-semibold text-[var(--ink-secondary)]">
                              {slot.priceVnd > 0
                                ? formatMoney(slot.priceVnd, currency, locale)
                                : copy.itinerary.complimentary}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Drawer Footer */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-t p-4"
          style={{
            borderColor: 'var(--border-hairline)',
            backgroundColor: 'var(--bg-surface)',
          }}
        >
          <button
            type="button"
            onClick={onExportItineraryMarkdown}
            className="btn-outline inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-2 text-[11px] font-semibold uppercase"
          >
            <DownloadIcon className="h-3.5 w-3.5" />
            <span>{copy.itinerary.exportMd}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onPrintDossier(activeReservations[0] ?? null);
            }}
            className="btn-terracotta inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-2 text-[11px] font-semibold uppercase"
          >
            <SparkleWaveIcon className="h-3.5 w-3.5" />
            <span>{copy.vaultDrawer.openDossier}</span>
          </button>
        </div>
      </aside>
    </div>
  );
}

export default ConciergeVaultDrawer;
