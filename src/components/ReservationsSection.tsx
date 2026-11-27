import { useMemo, useState } from 'react';
import { formatDisplayDate, formatMoney } from '../engines/booking';
import type { Currency, Locale } from '../engines/catalog';
import type { SavedReservation } from '../engines/passAndExport';
import { getCopy } from '../i18n/copy';
import { DownloadIcon, QrIcon, SearchIcon } from './Icons';

interface ReservationsSectionProps {
  locale: Locale;
  currency: Currency;
  reservations: SavedReservation[];
  onOpenPass: (reservation: SavedReservation) => void;
  onDownloadIcs: (reservation: SavedReservation) => void;
  onCancelReservation: (bookingCode: string) => void;
}

export function ReservationsSection({
  locale,
  currency,
  reservations,
  onOpenPass,
  onDownloadIcs,
  onCancelReservation,
}: ReservationsSectionProps) {
  const copy = getCopy(locale);
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return reservations;
    return reservations.filter(
      (r) =>
        r.bookingCode.toLowerCase().includes(q) ||
        r.guestName.toLowerCase().includes(q) ||
        r.guestEmail.toLowerCase().includes(q)
    );
  }, [reservations, query]);

  return (
    <section
      id="reservations"
      className="no-print scroll-mt-20 border-b py-16 sm:py-20"
      style={{
        borderColor: 'var(--border-hairline)',
        backgroundColor: 'var(--bg-elevated)',
      }}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <div className="text-[11px] font-semibold tracking-[0.22em] text-[var(--accent-terracotta)] uppercase">
              {copy.reservations.eyebrow}
            </div>
            <h2 className="font-display mt-2 text-3xl font-semibold text-[var(--ink-primary)] sm:text-4xl lg:text-[42px]">
              {copy.reservations.title}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[var(--ink-secondary)]">
              {copy.reservations.subtitle}
            </p>
          </div>

          <div className="relative w-full max-w-md">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[var(--ink-muted)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={copy.reservations.searchPlaceholder}
              data-testid="reservations-search"
              className="w-full rounded-full border py-2.5 pr-4 pl-10 text-xs text-[var(--ink-primary)] focus:border-[var(--accent-terracotta)] focus:outline-none"
              style={{
                borderColor: 'var(--border-strong)',
                backgroundColor: 'var(--bg-surface)',
              }}
            />
          </div>
        </div>

        {/* Reservation Vault Cards */}
        <div className="mt-8 space-y-4">
          {filtered.length === 0 ? (
            <div className="surface-card rounded-2xl p-8 text-center text-sm text-[var(--ink-muted)]">
              {copy.reservations.noResults}
            </div>
          ) : (
            filtered.map((res) => {
              const villaName = locale === 'vi' ? res.villaNameVi : res.villaNameEn;
              const statusText =
                res.status === 'deposit_received'
                  ? copy.pass.statusPaid
                  : res.status === 'cancelled'
                    ? copy.reservations.cancelledBadge
                    : copy.pass.statusPending;
              const statusBg =
                res.status === 'deposit_received'
                  ? 'var(--accent-sage)'
                  : res.status === 'cancelled'
                    ? 'var(--bg-subtle)'
                    : 'var(--accent-terracotta)';
              const statusColor =
                res.status === 'cancelled' ? 'var(--ink-muted)' : '#faf7f2';

              return (
                <div
                  key={res.bookingCode}
                  data-testid={`reservation-row-${res.bookingCode}`}
                  className="surface-card flex flex-col justify-between gap-4 rounded-2xl p-5 md:flex-row md:items-center"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-num text-sm font-bold text-[var(--ink-primary)]">
                        {res.bookingCode}
                      </span>
                      <span
                        className="font-mono-num rounded-full px-2.5 py-0.5 text-[10px] font-semibold tracking-wider uppercase"
                        style={{ backgroundColor: statusBg, color: statusColor }}
                      >
                        {statusText}
                      </span>
                      {res.promoCode && (
                        <span
                          className="font-mono-num rounded-full px-2 py-0.5 text-[10px] font-semibold"
                          style={{
                            backgroundColor: 'var(--accent-sage-soft)',
                            color: 'var(--accent-sage)',
                          }}
                        >
                          {res.promoCode}
                        </span>
                      )}
                    </div>

                    <h3 className="font-display mt-1.5 text-2xl font-semibold text-[var(--ink-primary)]">
                      {villaName}
                    </h3>

                    <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--ink-secondary)]">
                      <span>{res.guestName}</span>
                      <span className="font-mono-num text-[var(--ink-muted)]">
                        {res.guestEmail}
                      </span>
                      <span className="font-mono-num">
                        {formatDisplayDate(res.checkIn, locale)} →{' '}
                        {formatDisplayDate(res.checkOut, locale)} ({res.nights}N)
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col items-start gap-3 md:items-end">
                    <div className="text-left md:text-right">
                      <div className="font-mono-num text-lg font-bold text-[var(--ink-primary)]">
                        {formatMoney(res.grandTotalVnd, currency, locale)}
                      </div>
                      <div className="font-mono-num text-[11px] text-[var(--ink-muted)]">
                        30% VietQR: {formatMoney(res.depositVnd, currency, locale)}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenPass(res)}
                        data-testid={`open-pass-${res.bookingCode}`}
                        className="btn-terracotta inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold uppercase"
                      >
                        <QrIcon className="h-3.5 w-3.5" />
                        <span>{copy.reservations.openPass}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDownloadIcs(res)}
                        className="btn-outline inline-flex cursor-pointer items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold uppercase"
                      >
                        <DownloadIcon className="h-3.5 w-3.5" />
                        <span>{copy.reservations.downloadIcs}</span>
                      </button>
                      {res.status !== 'cancelled' && (
                        <button
                          type="button"
                          onClick={() => onCancelReservation(res.bookingCode)}
                          className="btn-outline cursor-pointer rounded-full px-3 py-1.5 text-xs font-medium text-[var(--ink-muted)] uppercase"
                        >
                          {copy.reservations.cancelBooking}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </section>
  );
}
