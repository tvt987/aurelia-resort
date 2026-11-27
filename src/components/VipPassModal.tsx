import { useEffect, useMemo, useState } from 'react';
import { formatDisplayDate, formatMoney } from '../engines/booking';
import { VIETQR_ACCOUNT, type Currency, type Locale } from '../engines/catalog';
import {
  buildVietQrEmvPayload,
  type SavedReservation,
} from '../engines/passAndExport';
import { getCopy } from '../i18n/copy';
import {
  CheckIcon,
  CloseIcon,
  CopyIcon,
  CrestIcon,
  DownloadIcon,
  PrintIcon,
  QrIcon,
} from './Icons';
import { CheckInQrSvg, VietQrSvg } from './QrMatrixSvg';

interface VipPassModalProps {
  reservation: SavedReservation | null;
  locale: Locale;
  currency: Currency;
  onClose: () => void;
  onDownloadIcs: (reservation: SavedReservation) => void;
  onPrintPdf: (reservation: SavedReservation) => void;
  onMarkDepositPaid: (bookingCode: string) => void;
}

export function VipPassModal({
  reservation,
  locale,
  currency,
  onClose,
  onDownloadIcs,
  onPrintPdf,
  onMarkDepositPaid,
}: VipPassModalProps) {
  const copy = getCopy(locale);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  useEffect(() => {
    if (!reservation) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [reservation, onClose]);

  const transferMemo = reservation ? `${reservation.bookingCode} AURELIA DEPOSIT` : '';

  const vietQrPayload = useMemo(() => {
    if (!reservation) return '';
    return buildVietQrEmvPayload({
      amountVnd: reservation.depositVnd,
      description: transferMemo,
    });
  }, [reservation, transferMemo]);

  if (!reservation) return null;

  const villaName = locale === 'vi' ? reservation.villaNameVi : reservation.villaNameEn;
  const statusLabel =
    reservation.status === 'deposit_received'
      ? copy.pass.statusPaid
      : reservation.status === 'cancelled'
        ? copy.pass.statusCancelled
        : copy.pass.statusPending;

  const statusTone =
    reservation.status === 'deposit_received'
      ? { bg: 'var(--accent-sage)', color: '#faf7f2' }
      : reservation.status === 'cancelled'
        ? { bg: 'var(--bg-subtle)', color: 'var(--ink-muted)' }
        : { bg: 'var(--accent-terracotta)', color: '#faf7f2' };

  const copyText = async (field: string, value: string) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(value);
      }
      setCopiedField(field);
      window.setTimeout(() => setCopiedField(null), 1800);
    } catch {
      setCopiedField(field);
      window.setTimeout(() => setCopiedField(null), 1800);
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/72 p-3 backdrop-blur-sm sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={copy.pass.modalTitle}
      data-testid="vip-pass-modal"
      onClick={onClose}
    >
      <div
        className="surface-card max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl p-5 sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Modal Header */}
        <div
          className="flex items-start justify-between gap-4 border-b pb-4"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div>
            <span
              className="font-mono-num inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-semibold tracking-wider uppercase"
              style={{ backgroundColor: statusTone.bg, color: statusTone.color }}
              data-testid="pass-status-badge"
            >
              {statusLabel}
            </span>
            <h3 className="font-display mt-2 text-2xl font-semibold text-[var(--ink-primary)] sm:text-3xl">
              {copy.pass.modalTitle}
            </h3>
            <p className="mt-1 text-xs text-[var(--ink-muted)]">{copy.pass.issuedSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.pass.close}
            data-testid="close-pass-modal"
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full border text-[var(--ink-primary)]"
            style={{ borderColor: 'var(--border-strong)' }}
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        {/* Two-column Pass + VietQR Grid */}
        <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-2">
          {/* Left: VIP Boarding & Express Check-In Pass */}
          <div
            className="flex flex-col justify-between rounded-2xl border p-5"
            style={{
              borderColor: 'var(--border-strong)',
              backgroundColor: 'var(--bg-elevated)',
            }}
          >
            <div>
              <div className="flex items-center justify-between gap-2 border-b pb-3" style={{ borderColor: 'var(--border-hairline)' }}>
                <div className="flex items-center gap-2">
                  <CrestIcon className="h-7 w-7 text-[var(--ink-primary)]" />
                  <div>
                    <div className="text-[10px] font-semibold tracking-[0.18em] text-[var(--accent-terracotta)] uppercase">
                      {copy.pass.passHeader}
                    </div>
                    <div
                      data-testid="pass-booking-code"
                      className="font-mono-num text-base font-bold text-[var(--ink-primary)]"
                    >
                      {reservation.bookingCode}
                    </div>
                  </div>
                </div>
                <span className="font-mono-num shrink-0 whitespace-nowrap rounded-lg bg-[var(--ink-primary)] px-2.5 py-1 text-xs font-semibold text-[var(--bg-canvas)]">
                  {reservation.villaCode}
                </span>
              </div>

              <dl className="mt-4 grid grid-cols-2 gap-3 text-xs">
                <div className="col-span-2">
                  <dt className="text-[10px] tracking-wider text-[var(--ink-muted)] uppercase">
                    {copy.pass.residence}
                  </dt>
                  <dd className="font-display mt-0.5 text-xl font-semibold text-[var(--ink-primary)]">
                    {villaName}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] tracking-wider text-[var(--ink-muted)] uppercase">
                    {copy.pass.primaryGuest}
                  </dt>
                  <dd className="mt-0.5 font-semibold text-[var(--ink-primary)]">
                    {reservation.guestName}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] tracking-wider text-[var(--ink-muted)] uppercase">
                    {copy.pass.arrival}
                  </dt>
                  <dd className="font-mono-num mt-0.5 font-semibold text-[var(--ink-primary)]">
                    {reservation.arrivalTime} GMT+7
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] tracking-wider text-[var(--ink-muted)] uppercase">
                    {copy.pass.stayDates}
                  </dt>
                  <dd className="font-mono-num mt-0.5 font-semibold text-[var(--ink-primary)]">
                    {formatDisplayDate(reservation.checkIn, locale)} –{' '}
                    {formatDisplayDate(reservation.checkOut, locale)}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] tracking-wider text-[var(--ink-muted)] uppercase">
                    {copy.pass.occupancy}
                  </dt>
                  <dd className="font-mono-num mt-0.5 font-semibold text-[var(--ink-primary)]">
                    {reservation.adults}A / {reservation.children}C · {reservation.nights}N
                  </dd>
                </div>
              </dl>
            </div>

            {/* 21x21 Offline Check-In QR */}
            <div
              className="mt-5 flex items-center gap-4 rounded-xl border p-3.5"
              style={{
                borderColor: 'var(--border-hairline)',
                backgroundColor: 'var(--bg-surface)',
              }}
            >
              <div className="shrink-0 overflow-hidden rounded-lg border border-[#e2d8c7] bg-white p-1">
                <CheckInQrSvg
                  payload={`${reservation.bookingCode}|${reservation.checkIn}|${reservation.villaId}`}
                  className="h-24 w-24"
                />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[var(--ink-primary)]">
                  {copy.pass.checkInQrTitle}
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[var(--ink-secondary)]">
                  {copy.pass.checkInQrNote}
                </p>
              </div>
            </div>
          </div>

          {/* Right: Dynamic VietQR MBBank Deposit */}
          <div
            className="flex flex-col justify-between rounded-2xl border p-5"
            style={{
              borderColor: 'var(--accent-terracotta)',
              backgroundColor: 'var(--bg-surface)',
            }}
          >
            <div>
              <div className="flex items-center gap-2">
                <QrIcon className="h-4 w-4 text-[var(--accent-terracotta)]" />
                <h4 className="text-xs font-semibold tracking-[0.14em] text-[var(--ink-primary)] uppercase">
                  {copy.pass.vietQrTitle}
                </h4>
              </div>
              <p className="mt-1 text-[11px] text-[var(--ink-muted)]">{copy.pass.vietQrSub}</p>

              {/* Locally Rendered Scannable EMVCo VietQR SVG */}
              <div className="mt-4 flex flex-col items-center rounded-xl border border-[#e2d8c7] bg-white p-3.5 text-[#1c1917]">
                <VietQrSvg emvPayload={vietQrPayload} className="h-40 w-40" />
                <div className="font-mono-num mt-2 text-[10px] font-semibold tracking-[0.14em] text-[#564f47] uppercase">
                  {VIETQR_ACCOUNT.bankName.toUpperCase()} · BIN {VIETQR_ACCOUNT.bankBin} · NAPAS 247
                </div>
              </div>

              {/* Copyable Bank Fields */}
              <dl className="mt-4 space-y-2 text-xs">
                {[
                  {
                    key: 'bank',
                    label: copy.pass.bankLabel,
                    value: `${VIETQR_ACCOUNT.bankName} (BIN ${VIETQR_ACCOUNT.bankBin})`,
                    copyVal: VIETQR_ACCOUNT.bankBin,
                  },
                  {
                    key: 'account',
                    label: copy.pass.accountLabel,
                    value: VIETQR_ACCOUNT.accountNumber,
                    copyVal: VIETQR_ACCOUNT.accountNumber,
                  },
                  {
                    key: 'holder',
                    label: copy.pass.holderLabel,
                    value: VIETQR_ACCOUNT.accountName,
                    copyVal: VIETQR_ACCOUNT.accountName,
                  },
                  {
                    key: 'amount',
                    label: copy.pass.amountLabel,
                    value: formatMoney(reservation.depositVnd, currency, locale),
                    copyVal: String(reservation.depositVnd),
                  },
                  {
                    key: 'memo',
                    label: copy.pass.memoLabel,
                    value: transferMemo,
                    copyVal: transferMemo,
                  },
                ].map((row) => (
                  <div
                    key={row.key}
                    className="flex items-center justify-between gap-2 border-b pb-1.5"
                    style={{ borderColor: 'var(--border-hairline)' }}
                  >
                    <dt className="text-[var(--ink-muted)]">{row.label}</dt>
                    <dd className="flex items-center gap-1.5">
                      <span className="font-mono-num font-semibold text-[var(--ink-primary)]">
                        {row.value}
                      </span>
                      <button
                        type="button"
                        onClick={() => void copyText(row.key, row.copyVal)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium text-[var(--ink-secondary)] hover:border-[var(--accent-terracotta)]"
                        style={{ borderColor: 'var(--border-strong)' }}
                      >
                        {copiedField === row.key ? (
                          <>
                            <CheckIcon className="h-3 w-3 text-[var(--accent-sage)]" />
                            <span>{copy.pass.copied}</span>
                          </>
                        ) : (
                          <>
                            <CopyIcon className="h-3 w-3" />
                            <span>{copy.pass.copy}</span>
                          </>
                        )}
                      </button>
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </div>

        {/* Bottom Export & Status Actions */}
        <div
          className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t pt-4"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onDownloadIcs(reservation)}
              data-testid="modal-download-ics"
              className="btn-outline inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold uppercase"
            >
              <DownloadIcon className="h-3.5 w-3.5" />
              <span>{copy.pass.downloadIcs}</span>
            </button>
            <button
              type="button"
              onClick={() => onPrintPdf(reservation)}
              data-testid="modal-print-pdf"
              className="btn-outline inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold uppercase"
            >
              <PrintIcon className="h-3.5 w-3.5" />
              <span>{copy.pass.printPdf}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {reservation.status !== 'cancelled' && (
              <button
                type="button"
                disabled={reservation.status === 'deposit_received'}
                onClick={() => onMarkDepositPaid(reservation.bookingCode)}
                data-testid="mark-deposit-paid-btn"
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold uppercase ${
                  reservation.status === 'deposit_received'
                    ? 'bg-[var(--accent-sage)] text-[#faf7f2]'
                    : 'btn-terracotta'
                }`}
              >
                <CheckIcon className="h-3.5 w-3.5" />
                <span>
                  {reservation.status === 'deposit_received'
                    ? copy.pass.paidConfirmedBtn
                    : copy.pass.simulatePaid}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
