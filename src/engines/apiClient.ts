/**
 * Aurelia Phu Quoc v6.0 — Zero-Error Dual-Mode Full-Stack PMS API Client
 * (`LIVE API` vs `DETERMINISTIC TWIN`).
 *
 * Strict Wave 11 Guarantee:
 *  - NEVER fires blind `fetch('http://localhost:...')` or unrequested `/api/v1/*` probes
 *    on GitHub Pages (`tvt987.github.io`) or static production preview servers.
 *  - Defaults cleanly to `deterministic-twin` with 0 failed HTTP calls and 0 CSP errors.
 *  - Supports live same-origin `/api/v1/holds` when `?api=live` is passed or when explicitly
 *    connected by the operator under Docker Compose Nginx / local Vite dev proxy.
 */

import { VILLAS_18, getVilla18ByCode } from '../data/villas18';
import type {
  ActiveSuiteHold,
  ApiConnectionMode,
  VillaInventoryItem,
} from '../types/resortContract';

export interface SuiteHoldRequestPayload {
  readonly villaCode: string;
  readonly guestName: string;
  readonly guestEmail: string;
  readonly checkIn: string;
  readonly checkOut: string;
  readonly depositVnd: number;
}

export interface SuiteHoldApiResponse {
  readonly httpStatus: 201 | 200 | 409 | 404 | 400;
  readonly idempotencyStatus: 'CREATED' | 'REPLAYED' | 'CONFLICT' | 'ERROR';
  readonly mode: ApiConnectionMode;
  readonly holdId: string | null;
  readonly villaCode: string;
  readonly checkIn: string;
  readonly checkOut: string;
  readonly depositVnd: number;
  readonly expiresAtMs: number;
  readonly guestMask: string;
  readonly transferMemo: string;
  readonly messageEn: string;
  readonly messageVi: string;
}

export interface HoldIdempotencyEntry {
  readonly villaCode: string;
  readonly checkIn: string;
  readonly checkOut: string;
  readonly depositVnd: number;
  readonly receipt: SuiteHoldApiResponse;
}

export const SUITE_HOLD_TTL_MS = 72 * 60 * 60 * 1000; // 72:00:00 hours

function maskGuestName(name: string): string {
  const clean = name.trim();
  if (!clean) return 'VIP***';
  return clean
    .split(/\s+/)
    .map((p) => (p.length <= 2 ? `${p[0] ?? '*'}*` : `${p[0]}${'*'.repeat(Math.min(4, p.length - 1))}`))
    .join(' ');
}

function deterministicHoldCode(seed: string): string {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  let out = '';
  let v = h >>> 0;
  for (let i = 0; i < 6; i += 1) {
    out += alphabet[v % alphabet.length];
    v = (Math.floor(v / alphabet.length) ^ (h >>> ((i + 1) * 3))) >>> 0;
  }
  return `AUR-H72-${out}`;
}

export function datesOverlapHalfOpen(
  startA: string,
  endA: string,
  startB: string,
  endB: string,
): boolean {
  return startA < endB && startB < endA;
}

export function resolveInitialApiMode(): ApiConnectionMode {
  if (typeof window === 'undefined') return 'deterministic-twin';
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('api') === 'live') return 'live';
    const w = window as unknown as { __AURELIA_LIVE_API__?: boolean };
    if (w.__AURELIA_LIVE_API__ === true) return 'live';
  } catch {
    // ignore malformed URL
  }
  return 'deterministic-twin';
}

export async function probeSameOriginLiveApi(): Promise<{
  reachable: boolean;
  runtime?: string;
  version?: string;
}> {
  if (typeof window === 'undefined') return { reachable: false };
  if (window.location.hostname.endsWith('github.io')) {
    return { reachable: false };
  }
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 1600);
    const resp = await fetch('/health', {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (!resp.ok) return { reachable: false };
    const data = (await resp.json()) as {
      status?: string;
      runtime?: string;
      version?: string;
    };
    return {
      reachable: data.status === 'healthy',
      runtime: data.runtime,
      version: data.version,
    };
  } catch {
    return { reachable: false };
  }
}

/**
 * Pure deterministic local mirror of `.NET 10 VillaReservationConflictGuard.cs` & SuiteHoldLocker:
 *  - 201 Created on first available villa hold (72h TTL)
 *  - 200 OK Idempotent Replay on identical Idempotency-Key + VillaCode + Dates
 *  - 409 Conflict when villa is VIP_RESERVED, already locked for overlapping dates, or Idempotency-Key mismatched
 *  - 404 Not Found for unknown villa code
 */
export function acquireDeterministicSuiteHold(
  idempotencyKey: string,
  payload: SuiteHoldRequestPayload,
  activeHolds: Readonly<Record<string, ActiveSuiteHold>>,
  idempotencyLedger: Readonly<Record<string, HoldIdempotencyEntry>>,
  nowMs = Date.now(),
  inventory: readonly VillaInventoryItem[] = VILLAS_18,
): {
  readonly response: SuiteHoldApiResponse;
  readonly nextActiveHolds: Record<string, ActiveSuiteHold>;
  readonly nextIdempotencyLedger: Record<string, HoldIdempotencyEntry>;
} {
  const key = idempotencyKey.trim();
  const villa = inventory.find(
    (v) => v.code.toUpperCase() === payload.villaCode.trim().toUpperCase(),
  );

  if (
    !key ||
    !payload.guestName.trim() ||
    !payload.guestEmail.includes('@') ||
    !payload.checkIn ||
    !payload.checkOut ||
    payload.checkOut <= payload.checkIn ||
    payload.depositVnd < 2_000_000
  ) {
    return {
      response: {
        httpStatus: 400,
        idempotencyStatus: 'ERROR',
        mode: 'deterministic-twin',
        holdId: null,
        villaCode: payload.villaCode,
        checkIn: payload.checkIn,
        checkOut: payload.checkOut,
        depositVnd: payload.depositVnd,
        expiresAtMs: nowMs,
        guestMask: '',
        transferMemo: '',
        messageEn: 'Valid Idempotency-Key, guest credentials, valid dates, and deposit >= 2M VND are required.',
        messageVi: 'Cần Idempotency-Key, thông tin khách, ngày nhận/trả phòng hợp lệ và tiền cọc >= 2 triệu VNĐ.',
      },
      nextActiveHolds: { ...activeHolds },
      nextIdempotencyLedger: { ...idempotencyLedger },
    };
  }

  if (!villa) {
    return {
      response: {
        httpStatus: 404,
        idempotencyStatus: 'ERROR',
        mode: 'deterministic-twin',
        holdId: null,
        villaCode: payload.villaCode,
        checkIn: payload.checkIn,
        checkOut: payload.checkOut,
        depositVnd: payload.depositVnd,
        expiresAtMs: nowMs,
        guestMask: '',
        transferMemo: '',
        messageEn: `Villa '${payload.villaCode}' was not found in the 18-villa estate registry.`,
        messageVi: `Không tìm thấy biệt thự '${payload.villaCode}' trong danh mục 18 biệt thự.`,
      },
      nextActiveHolds: { ...activeHolds },
      nextIdempotencyLedger: { ...idempotencyLedger },
    };
  }

  // 1. Idempotency replay or payload mismatch
  const prev = idempotencyLedger[key];
  if (prev) {
    if (
      prev.villaCode !== villa.code ||
      prev.checkIn !== payload.checkIn ||
      prev.checkOut !== payload.checkOut ||
      prev.depositVnd !== payload.depositVnd
    ) {
      return {
        response: {
          httpStatus: 409,
          idempotencyStatus: 'CONFLICT',
          mode: 'deterministic-twin',
          holdId: prev.receipt.holdId,
          villaCode: villa.code,
          checkIn: payload.checkIn,
          checkOut: payload.checkOut,
          depositVnd: payload.depositVnd,
          expiresAtMs: prev.receipt.expiresAtMs,
          guestMask: prev.receipt.guestMask,
          transferMemo: '',
          messageEn: `HTTP 409 Conflict — Idempotency-Key '${key}' was already bound to ${prev.villaCode} (${prev.checkIn}..${prev.checkOut}).`,
          messageVi: `HTTP 409 Conflict — Mã Idempotency-Key '${key}' đã gắn cho ${prev.villaCode} (${prev.checkIn}..${prev.checkOut}).`,
        },
        nextActiveHolds: { ...activeHolds },
        nextIdempotencyLedger: { ...idempotencyLedger },
      };
    }

    return {
      response: {
        ...prev.receipt,
        httpStatus: 200,
        idempotencyStatus: 'REPLAYED',
        messageEn: `HTTP 200 OK — Idempotent replay returned original 72h suite hold ${prev.receipt.holdId}.`,
        messageVi: `HTTP 200 OK — Trả về đúng mã giữ biệt thự 72h gốc ${prev.receipt.holdId} (chống trùng lặp).`,
      },
      nextActiveHolds: { ...activeHolds },
      nextIdempotencyLedger: { ...idempotencyLedger },
    };
  }

  // 2. Permanent VIP reserved check
  if (villa.defaultStatus === 'VIP_RESERVED') {
    return {
      response: {
        httpStatus: 409,
        idempotencyStatus: 'CONFLICT',
        mode: 'deterministic-twin',
        holdId: `VIP-${villa.code}`,
        villaCode: villa.code,
        checkIn: payload.checkIn,
        checkOut: payload.checkOut,
        depositVnd: payload.depositVnd,
        expiresAtMs: nowMs + SUITE_HOLD_TTL_MS,
        guestMask: 'VIP***',
        transferMemo: '',
        messageEn: `HTTP 409 Conflict — ${villa.code} is under Private Chairman VIP Reserve for these dates.`,
        messageVi: `HTTP 409 Conflict — Biệt thự ${villa.code} đang thuộc diện giữ chỗ VIP Độc Quyền.`,
      },
      nextActiveHolds: { ...activeHolds },
      nextIdempotencyLedger: { ...idempotencyLedger },
    };
  }

  // 3. Active 72h hold date overlap check (409 Conflict for contending guest!)
  const existing = activeHolds[villa.code];
  if (
    existing &&
    existing.expiresAtMs > nowMs &&
    datesOverlapHalfOpen(existing.checkIn, existing.checkOut, payload.checkIn, payload.checkOut)
  ) {
    return {
      response: {
        httpStatus: 409,
        idempotencyStatus: 'CONFLICT',
        mode: 'deterministic-twin',
        holdId: existing.holdId,
        villaCode: villa.code,
        checkIn: payload.checkIn,
        checkOut: payload.checkOut,
        depositVnd: payload.depositVnd,
        expiresAtMs: existing.expiresAtMs,
        guestMask: existing.guestMask,
        transferMemo: '',
        messageEn: `HTTP 409 Conflict — ${villa.code} is locked in 72h hold (${existing.holdId}) for ${existing.checkIn}..${existing.checkOut}. Contending guest rejected.`,
        messageVi: `HTTP 409 Conflict — Biệt thự ${villa.code} đang khóa giữ chỗ 72h (${existing.holdId}) giai đoạn ${existing.checkIn}..${existing.checkOut}.`,
      },
      nextActiveHolds: { ...activeHolds },
      nextIdempotencyLedger: { ...idempotencyLedger },
    };
  }

  // 4. Grant exclusive 72:00:00 suite hold -> 201 Created
  const holdId = deterministicHoldCode(`${villa.code}|${key}|${payload.checkIn}|${payload.checkOut}`);
  const expiresAtMs = nowMs + SUITE_HOLD_TTL_MS;
  const guestMask = maskGuestName(payload.guestName);
  const transferMemo = `AURELIA HOLD ${villa.code.replace(/[^A-Z0-9]/g, '')} ${holdId.replace(/[^A-Z0-9]/g, '')}`;

  const createdReceipt: SuiteHoldApiResponse = {
    httpStatus: 201,
    idempotencyStatus: 'CREATED',
    mode: 'deterministic-twin',
    holdId,
    villaCode: villa.code,
    checkIn: payload.checkIn,
    checkOut: payload.checkOut,
    depositVnd: payload.depositVnd,
    expiresAtMs,
    guestMask,
    transferMemo,
    messageEn: `HTTP 201 Created — Exclusive 72:00:00 suite hold ${holdId} locked on ${villa.code}.`,
    messageVi: `HTTP 201 Created — Đã khóa giữ chỗ 72:00:00 (${holdId}) cho biệt thự ${villa.code}.`,
  };

  return {
    response: createdReceipt,
    nextActiveHolds: {
      ...activeHolds,
      [villa.code]: {
        holdId,
        villaCode: villa.code,
        expiresAtMs,
        guestMask,
        checkIn: payload.checkIn,
        checkOut: payload.checkOut,
        depositVnd: payload.depositVnd,
      },
    },
    nextIdempotencyLedger: {
      ...idempotencyLedger,
      [key]: {
        villaCode: villa.code,
        checkIn: payload.checkIn,
        checkOut: payload.checkOut,
        depositVnd: payload.depositVnd,
        receipt: createdReceipt,
      },
    },
  };
}

export async function submitSuiteHoldLock(
  mode: ApiConnectionMode,
  idempotencyKey: string,
  payload: SuiteHoldRequestPayload,
  activeHolds: Readonly<Record<string, ActiveSuiteHold>>,
  idempotencyLedger: Readonly<Record<string, HoldIdempotencyEntry>>,
): Promise<{
  readonly response: SuiteHoldApiResponse;
  readonly nextActiveHolds: Record<string, ActiveSuiteHold>;
  readonly nextIdempotencyLedger: Record<string, HoldIdempotencyEntry>;
}> {
  if (
    mode === 'live' &&
    typeof window !== 'undefined' &&
    !window.location.hostname.endsWith('github.io')
  ) {
    try {
      const villa = getVilla18ByCode(payload.villaCode);
      const resp = await fetch('/api/v1/holds', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({
          villaCode: villa.code,
          villaCategoryId: villa.categoryId,
          guestName: payload.guestName,
          guestEmail: payload.guestEmail,
          checkIn: payload.checkIn,
          checkOut: payload.checkOut,
          depositVnd: payload.depositVnd,
        }),
      });
      const data = (await resp.json()) as {
        holdId?: string;
        villaCode?: string;
        expiresAtUtc?: string;
        transferMemo?: string;
        detail?: string;
        conflictingHoldId?: string;
      };
      if (resp.status === 201 || resp.status === 200) {
        const expMs = data.expiresAtUtc ? Date.parse(data.expiresAtUtc) : Date.now() + SUITE_HOLD_TTL_MS;
        const holdId = data.holdId ?? deterministicHoldCode(idempotencyKey);
        const guestMask = maskGuestName(payload.guestName);
        const receipt: SuiteHoldApiResponse = {
          httpStatus: resp.status === 201 ? 201 : 200,
          idempotencyStatus: resp.status === 201 ? 'CREATED' : 'REPLAYED',
          mode: 'live',
          holdId,
          villaCode: data.villaCode ?? villa.code,
          checkIn: payload.checkIn,
          checkOut: payload.checkOut,
          depositVnd: payload.depositVnd,
          expiresAtMs: expMs,
          guestMask,
          transferMemo: data.transferMemo ?? '',
          messageEn: `HTTP ${resp.status} — Live .NET 10 72h Suite Hold ${holdId} verified.`,
          messageVi: `HTTP ${resp.status} — Khóa giữ chỗ 72h trực tiếp qua .NET 10 API (${holdId}) thành công.`,
        };
        return {
          response: receipt,
          nextActiveHolds: {
            ...activeHolds,
            [villa.code]: {
              holdId,
              villaCode: villa.code,
              expiresAtMs: expMs,
              guestMask,
              checkIn: payload.checkIn,
              checkOut: payload.checkOut,
              depositVnd: payload.depositVnd,
            },
          },
          nextIdempotencyLedger: {
            ...idempotencyLedger,
            [idempotencyKey]: {
              villaCode: villa.code,
              checkIn: payload.checkIn,
              checkOut: payload.checkOut,
              depositVnd: payload.depositVnd,
              receipt,
            },
          },
        };
      }
      if (resp.status === 409) {
        return {
          response: {
            httpStatus: 409,
            idempotencyStatus: 'CONFLICT',
            mode: 'live',
            holdId: data.conflictingHoldId ?? null,
            villaCode: villa.code,
            checkIn: payload.checkIn,
            checkOut: payload.checkOut,
            depositVnd: payload.depositVnd,
            expiresAtMs: Date.now() + SUITE_HOLD_TTL_MS,
            guestMask: 'VIP***',
            transferMemo: '',
            messageEn: data.detail ?? `HTTP 409 Conflict — ${villa.code} already locked for overlapping dates.`,
            messageVi: data.detail ?? `HTTP 409 Conflict — ${villa.code} đã bị khóa trùng ngày lưu trú.`,
          },
          nextActiveHolds: { ...activeHolds },
          nextIdempotencyLedger: { ...idempotencyLedger },
        };
      }
    } catch {
      // Seamless fallback to deterministic twin
    }
  }

  return acquireDeterministicSuiteHold(
    idempotencyKey,
    payload,
    activeHolds,
    idempotencyLedger,
  );
}
