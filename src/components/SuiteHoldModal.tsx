import React, { useMemo, useState } from 'react';
import { getVilla18ByCode } from '../data/villas18';
import { VIETQR_ACCOUNT, type Locale } from '../engines/catalog';
import { formatResortMoney } from '../engines/currencyEngine';
import { buildVietQrEmvPayload } from '../engines/passAndExport';
import type { SuiteHoldApiResponse } from '../engines/apiClient';
import type {
  ApiConnectionMode,
  CurrencyCode,
} from '../types/resortContract';
import { CloseIcon, LockShieldIcon } from './Icons';
import { VietQrSvg } from './QrMatrixSvg';

export interface SuiteHoldModalProps {
  readonly villaCode: string | null;
  readonly locale: Locale;
  readonly currency: CurrencyCode;
  readonly apiMode: ApiConnectionMode;
  readonly checkIn: string;
  readonly checkOut: string;
  readonly defaultDepositVnd: number;
  readonly defaultGuestName: string;
  readonly defaultGuestEmail: string;
  readonly onClose: () => void;
  readonly onSubmitHold: (params: {
    readonly idempotencyKey: string;
    readonly villaCode: string;
    readonly guestName: string;
    readonly guestEmail: string;
    readonly checkIn: string;
    readonly checkOut: string;
    readonly depositVnd: number;
  }) => Promise<SuiteHoldApiResponse>;
}

export const SuiteHoldModal: React.FC<SuiteHoldModalProps> = ({
  villaCode,
  locale,
  currency,
  apiMode,
  checkIn,
  checkOut,
  defaultDepositVnd,
  defaultGuestName,
  defaultGuestEmail,
  onClose,
  onSubmitHold,
}) => {
  const isVi = locale === 'vi';
  const [guestName, setGuestName] = useState(defaultGuestName || 'Truong Van Tinh');
  const [guestEmail, setGuestEmail] = useState(defaultGuestEmail || 'vip.guest@aureliaphuquoc.vn');
  const [idempotencyKey, setIdempotencyKey] = useState(
    () => `aur-hold-${Date.now().toString(36)}`,
  );
  const [receipt, setReceipt] = useState<SuiteHoldApiResponse | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const villa = useMemo(
    () => (villaCode ? getVilla18ByCode(villaCode) : null),
    [villaCode],
  );

  if (!villaCode || !villa) return null;

  const depositVnd = Math.max(5_000_000, defaultDepositVnd);
  const qrPayload = buildVietQrEmvPayload({
    amountVnd: depositVnd,
    description: receipt?.transferMemo || `AURELIA HOLD ${villa.code}`,
  });

  const handleLock = async (customKey?: string, customGuest?: string) => {
    setSubmitting(true);
    try {
      const res = await onSubmitHold({
        idempotencyKey: customKey ?? idempotencyKey,
        villaCode: villa.code,
        guestName: customGuest ?? guestName,
        guestEmail,
        checkIn,
        checkOut,
        depositVnd,
      });
      setReceipt(res);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="72h Suite Hold Lock"
      data-testid="suite-hold-modal"
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-sm border shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-strong)',
        }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between border-b px-5 py-4"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex items-center gap-2.5">
            <LockShieldIcon className="h-5 w-5 text-[var(--accent-terracotta)]" />
            <div>
              <div className="font-mono-num text-[10px] font-semibold tracking-[0.16em] text-[var(--accent-terracotta)] uppercase">
                STUDIO 06 · 72H SUITE HOLD LOCK ({apiMode === 'live' ? 'LIVE .NET 10 API' : 'DETERMINISTIC TWIN'})
              </div>
              <h3 className="font-display text-xl font-semibold text-[var(--ink-primary)]">
                {villa.code} · {isVi ? villa.nameVi : villa.nameEn}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close hold modal"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-sm border"
            style={{ borderColor: 'var(--border-strong)', color: 'var(--ink-primary)' }}
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-5 p-5 sm:grid-cols-12">
          {/* Form & 409 Parity Controls */}
          <div className="space-y-3 sm:col-span-7">
            <div className="surface-elevated rounded-sm p-3 text-xs">
              <div className="flex justify-between">
                <span className="text-[var(--ink-muted)]">{isVi ? 'Giai đoạn giữ chỗ:' : 'Hold Window:'}</span>
                <span className="font-mono-num font-bold text-[var(--ink-primary)]">
                  {checkIn} -&gt; {checkOut}
                </span>
              </div>
              <div className="mt-1 flex justify-between">
                <span className="text-[var(--ink-muted)]">{isVi ? 'Tiền cọc giữ 72h (30%):' : '72h Escrow Deposit (30%):'}</span>
                <span className="font-mono-num font-bold text-[var(--accent-terracotta)]">
                  {formatResortMoney(depositVnd, currency, locale)}
                </span>
              </div>
            </div>

            <label className="block">
              <span className="font-mono-num text-[9.5px] font-semibold text-[var(--ink-muted)] uppercase">
                {isVi ? 'Họ Tên Khách VIP' : 'VIP Guest Full Name'}
              </span>
              <input
                type="text"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                className="mt-1 w-full rounded-sm border px-2.5 py-1.5 text-xs text-[var(--ink-primary)]"
                style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-canvas)' }}
              />
            </label>

            <label className="block">
              <span className="font-mono-num text-[9.5px] font-semibold text-[var(--ink-muted)] uppercase">
                Email
              </span>
              <input
                type="email"
                value={guestEmail}
                onChange={(e) => setGuestEmail(e.target.value)}
                className="mt-1 w-full rounded-sm border px-2.5 py-1.5 text-xs text-[var(--ink-primary)]"
                style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-canvas)' }}
              />
            </label>

            <label className="block">
              <span className="font-mono-num text-[9.5px] font-semibold text-[var(--ink-muted)] uppercase">
                Idempotency-Key Header
              </span>
              <div className="mt-1 flex gap-1.5">
                <input
                  type="text"
                  value={idempotencyKey}
                  onChange={(e) => setIdempotencyKey(e.target.value)}
                  className="font-mono-num w-full rounded-sm border px-2.5 py-1.5 text-xs text-[var(--ink-primary)]"
                  style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-canvas)' }}
                />
                <button
                  type="button"
                  onClick={() => setIdempotencyKey(`aur-hold-${Date.now().toString(36)}`)}
                  className="btn-outline font-mono-num shrink-0 cursor-pointer rounded-sm px-2 text-[10px] font-semibold"
                >
                  NEW
                </button>
              </div>
            </label>

            <div className="flex flex-col gap-2 pt-1">
              <button
                type="button"
                disabled={submitting}
                data-testid="hold-submit-primary"
                onClick={() => void handleLock()}
                className="btn-terracotta font-mono-num w-full cursor-pointer rounded-sm px-4 py-2 text-xs font-bold tracking-[0.1em] uppercase"
              >
                {isVi ? 'Khóa Giữ Chỗ 72h (HTTP 201)' : 'Acquire 72h Suite Hold (HTTP 201)'}
              </button>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={submitting}
                  data-testid="hold-test-replay"
                  onClick={() => void handleLock(idempotencyKey)}
                  className="btn-outline font-mono-num cursor-pointer rounded-sm px-2 py-1.5 text-[10px] font-semibold uppercase"
                >
                  {isVi ? 'Kiểm Thử Replay (200)' : 'Test Replay (200 OK)'}
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  data-testid="hold-test-conflict-409"
                  onClick={() =>
                    void handleLock(`contending-guest-${Date.now().toString(36)}`, 'Contending Guest')
                  }
                  className="font-mono-num cursor-pointer rounded-sm border border-amber-600/50 px-2 py-1.5 text-[10px] font-semibold text-amber-600 uppercase hover:bg-amber-600/10"
                >
                  {isVi ? 'Mô Phỏng Trùng (409)' : 'Contending Guest (409)'}
                </button>
              </div>
            </div>

            {receipt && (
              <div
                data-testid="hold-api-receipt"
                className="rounded-sm border p-3 text-xs"
                style={{
                  borderColor:
                    receipt.httpStatus === 409
                      ? '#dc2626'
                      : receipt.httpStatus === 200
                        ? '#0284c7'
                        : 'var(--accent-sage)',
                  backgroundColor: 'var(--bg-elevated)',
                }}
              >
                <div className="font-mono-num flex items-center justify-between font-bold">
                  <span>
                    HTTP {receipt.httpStatus} · {receipt.idempotencyStatus}
                  </span>
                  {receipt.holdId && <span>{receipt.holdId}</span>}
                </div>
                <p className="mt-1 text-[11px] text-[var(--ink-secondary)]">
                  {isVi ? receipt.messageVi : receipt.messageEn}
                </p>
              </div>
            )}
          </div>

          {/* Offline ISO/IEC 18004 VietQR Settlement Matrix */}
          <div className="surface-elevated flex flex-col items-center justify-center rounded-sm p-4 text-center sm:col-span-5">
            <div className="font-mono-num text-[9.5px] font-semibold tracking-[0.14em] text-[var(--ink-muted)] uppercase">
              OFFLINE EMVCO VIETQR · {VIETQR_ACCOUNT.bankName}
            </div>
            <div className="mt-3 rounded-sm bg-white p-2.5 shadow-sm">
              <VietQrSvg emvPayload={qrPayload} className="h-40 w-40" />
            </div>
            <div className="font-mono-num mt-3 text-[11px] font-bold text-[var(--ink-primary)]">
              {VIETQR_ACCOUNT.accountNumber} · {VIETQR_ACCOUNT.accountName}
            </div>
            <div className="font-mono-num mt-0.5 text-[10px] text-[var(--ink-muted)]">
              {receipt?.transferMemo || `AURELIA HOLD ${villa.code}`}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SuiteHoldModal;
