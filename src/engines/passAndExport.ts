import {
  CURATED_ADDONS,
  RESORT_GEO,
  VIETQR_ACCOUNT,
  VILLAS,
  type Locale,
} from './catalog';
import { formatMoney, type BookingQuote } from './booking';
import type { ItinerarySlot } from './itineraryEngine';

export type ReservationStatus = 'confirmed_pending_deposit' | 'deposit_received' | 'cancelled';

export interface SavedReservation {
  bookingCode: string;
  createdAtIso: string;
  status: ReservationStatus;
  villaId: string;
  villaCode: string;
  villaNameEn: string;
  villaNameVi: string;
  checkIn: string;
  checkOut: string;
  nights: number;
  adults: number;
  children: number;
  addOnIds: string[];
  promoCode: string | null;
  roomNetSubtotalVnd: number;
  addOnsSubtotalVnd: number;
  serviceChargeVnd: number;
  vatVnd: number;
  grandTotalVnd: number;
  grandTotalUsd: number;
  depositVnd: number;
  depositUsd: number;
  guestName: string;
  guestEmail: string;
  guestPhone: string;
  arrivalTime: string;
  specialRequests: string;
  itinerarySlots?: ItinerarySlot[];
}

export function buildReservationRecord(
  bookingCode: string,
  quote: BookingQuote,
  guest: {
    guestName: string;
    guestEmail: string;
    guestPhone: string;
    arrivalTime: string;
    specialRequests: string;
  },
  createdAtIso = new Date().toISOString(),
  itinerarySlots: ItinerarySlot[] = []
): SavedReservation {
  return {
    bookingCode,
    createdAtIso,
    status: 'confirmed_pending_deposit',
    villaId: quote.villa.id,
    villaCode: quote.villa.code,
    villaNameEn: quote.villa.name.en,
    villaNameVi: quote.villa.name.vi,
    checkIn: quote.checkIn,
    checkOut: quote.checkOut,
    nights: quote.nights,
    adults: quote.adults,
    children: quote.children,
    addOnIds: quote.addOnItems.map((i) => i.id),
    promoCode: quote.promo.appliedCode,
    roomNetSubtotalVnd: quote.roomNetSubtotalVnd,
    addOnsSubtotalVnd: quote.addOnsSubtotalVnd,
    serviceChargeVnd: quote.serviceChargeVnd,
    vatVnd: quote.vatVnd,
    grandTotalVnd: quote.grandTotalVnd,
    grandTotalUsd: quote.grandTotalUsd,
    depositVnd: quote.depositVnd,
    depositUsd: quote.depositUsd,
    guestName: guest.guestName.trim(),
    guestEmail: guest.guestEmail.trim(),
    guestPhone: guest.guestPhone.trim(),
    arrivalTime: guest.arrivalTime.trim() || '14:00',
    specialRequests: guest.specialRequests.trim(),
    itinerarySlots: itinerarySlots.length > 0 ? itinerarySlots : undefined,
  };
}

/**
 * Computes CRC-16/CCITT-FALSE checksum required by EMVCo / VietQR NAPAS 247 specification.
 */
export function computeCrc16Ccitt(payload: string): string {
  let crc = 0xffff;
  for (let i = 0; i < payload.length; i += 1) {
    crc ^= payload.charCodeAt(i) << 8;
    for (let bit = 0; bit < 8; bit += 1) {
      if ((crc & 0x8000) !== 0) {
        crc = ((crc << 1) ^ 0x1021) & 0xffff;
      } else {
        crc = (crc << 1) & 0xffff;
      }
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function tlv(id: string, value: string): string {
  const len = String(value.length).padStart(2, '0');
  return `${id}${len}${value}`;
}

/**
 * Generates an official EMVCo VietQR (NAPAS 247) payment payload string
 * compatible with Vietnamese banking apps (MBBank BIN 970422).
 */
export function buildVietQrEmvPayload(params: {
  amountVnd: number;
  description: string;
  bankBin?: string;
  accountNumber?: string;
}): string {
  const bankBin = params.bankBin ?? VIETQR_ACCOUNT.bankBin;
  const accountNumber = params.accountNumber ?? VIETQR_ACCOUNT.accountNumber;
  const cleanAmount = String(Math.max(0, Math.round(params.amountVnd)));
  const cleanDesc = params.description
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9 -]/g, '')
    .trim()
    .slice(0, 50);

  const beneficiaryInfo = tlv('00', bankBin) + tlv('01', accountNumber);
  const merchantAccountInfo =
    tlv('00', 'A000000727') + tlv('01', beneficiaryInfo) + tlv('02', 'QRIBFTTA');

  const additionalData = cleanDesc ? tlv('08', cleanDesc) : '';

  const body =
    tlv('00', '01') + // Payload Format Indicator
    tlv('01', '12') + // Dynamic QR
    tlv('38', merchantAccountInfo) + // VietQR NAPAS 247
    tlv('53', '704') + // VND Currency Code
    tlv('54', cleanAmount) + // Transaction Amount
    tlv('58', 'VN') + // Country Code
    (additionalData ? tlv('62', additionalData) : '') +
    '6304';

  const crc = computeCrc16Ccitt(body);
  return `${body}${crc}`;
}

export function buildVietQrReferenceUrl(amountVnd: number, bookingCode: string): string {
  const memo = encodeURIComponent(`${bookingCode} AURELIA DEPOSIT`);
  const accName = encodeURIComponent(VIETQR_ACCOUNT.accountName);
  return `https://img.vietqr.io/image/${VIETQR_ACCOUNT.bankBin}-${VIETQR_ACCOUNT.accountNumber}-compact2.png?amount=${Math.round(amountVnd)}&addInfo=${memo}&accountName=${accName}`;
}

/**
 * Generates a deterministic 21x21 boolean QR-style matrix (Version 1 layout:
 * 3 corner finder patterns, timing strips, dark module, and FNV-1a seeded data payload)
 * for the offline VIP Digital Check-In Pass SVG.
 */
export function generateDeterministicCheckInQr21x21(payload: string): boolean[][] {
  const size = 21;
  const grid: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const reserved: boolean[][] = Array.from({ length: size }, () => Array<boolean>(size).fill(false));

  const placeFinder = (top: number, left: number) => {
    for (let r = -1; r <= 7; r += 1) {
      for (let c = -1; c <= 7; c += 1) {
        const rr = top + r;
        const cc = left + c;
        if (rr < 0 || rr >= size || cc < 0 || cc >= size) continue;
        reserved[rr][cc] = true;
        if (r === -1 || r === 7 || c === -1 || c === 7) {
          grid[rr][cc] = false;
        } else if (
          r === 0 ||
          r === 6 ||
          c === 0 ||
          c === 6 ||
          (r >= 2 && r <= 4 && c >= 2 && c <= 4)
        ) {
          grid[rr][cc] = true;
        } else {
          grid[rr][cc] = false;
        }
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i += 1) {
    reserved[6][i] = true;
    grid[6][i] = i % 2 === 0;
    reserved[i][6] = true;
    grid[i][6] = i % 2 === 0;
  }

  // Dark module per Version 1 QR structure
  reserved[13][8] = true;
  grid[13][8] = true;

  // Deterministic PRNG seeded by FNV-1a of payload
  let seed = 2166136261;
  for (let i = 0; i < payload.length; i += 1) {
    seed ^= payload.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }
  let state = (seed >>> 0) || 0x9e3779b9;
  const nextBit = (): boolean => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return ((state >>> 0) & 1) === 1;
  };

  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (!reserved[r][c]) {
        // Apply light mask XOR for crisp balanced visual density
        const bit = nextBit();
        const mask = (r + c) % 3 === 0;
        grid[r][c] = bit !== mask;
      }
    }
  }

  return grid;
}

function escapeIcsText(input: string): string {
  return input
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function isoDateToIcsBasic(iso: string): string {
  return iso.replace(/-/g, '');
}

function formatUtcStamp(isoTimestamp: string): string {
  const d = new Date(isoTimestamp);
  if (Number.isNaN(d.getTime())) return '20261127T000000Z';
  const y = d.getUTCFullYear();
  const mo = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  const hr = String(d.getUTCHours()).padStart(2, '0');
  const min = String(d.getUTCMinutes()).padStart(2, '0');
  const sec = String(d.getUTCSeconds()).padStart(2, '0');
  return `${y}${mo}${day}T${hr}${min}${sec}Z`;
}

/**
 * Generates an RFC 5545 compliant .ics calendar invitation for the guest's stay.
 */
export function generateReservationIcs(
  reservation: SavedReservation,
  locale: Locale = 'en'
): string {
  const villaName = locale === 'vi' ? reservation.villaNameVi : reservation.villaNameEn;
  const addOnNames = reservation.addOnIds
    .map((id) => CURATED_ADDONS.find((a) => a.id === id)?.name[locale])
    .filter(Boolean)
    .join(', ');

  const summary =
    locale === 'vi'
      ? `Aurelia Phú Quốc · ${villaName} (${reservation.bookingCode})`
      : `Aurelia Phu Quoc · ${villaName} (${reservation.bookingCode})`;

  const descLines = [
    `${locale === 'vi' ? 'Mã đặt phòng VIP' : 'VIP Booking Code'}: ${reservation.bookingCode}`,
    `${locale === 'vi' ? 'Khách lưu trú' : 'Primary Guest'}: ${reservation.guestName}`,
    `${locale === 'vi' ? 'Biệt thự' : 'Residence'}: ${villaName} (${reservation.villaCode})`,
    `${locale === 'vi' ? 'Số khách' : 'Occupancy'}: ${reservation.adults} ${locale === 'vi' ? 'Người lớn' : 'Adults'}, ${reservation.children} ${locale === 'vi' ? 'Trẻ em' : 'Children'}`,
    `${locale === 'vi' ? 'Tổng thanh toán' : 'Total Folio'}: ${formatMoney(reservation.grandTotalVnd, 'VND', locale)} (~$${Math.round(reservation.grandTotalUsd)} USD)`,
    `${locale === 'vi' ? 'Đặt cọc VietQR (30%)' : 'VietQR Deposit (30%)'}: ${formatMoney(reservation.depositVnd, 'VND', locale)} · ${VIETQR_ACCOUNT.bankName} ${VIETQR_ACCOUNT.accountNumber}`,
    addOnNames
      ? `${locale === 'vi' ? 'Trải nghiệm kèm theo' : 'Curated Experiences'}: ${addOnNames}`
      : '',
    `${locale === 'vi' ? 'Giờ nhận phòng dự kiến' : 'Expected Arrival'}: ${reservation.arrivalTime} · Concierge ${RESORT_GEO.phone}`,
  ].filter(Boolean);

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Aurelia Phu Quoc Resort & Villas//Direct Booking Engine//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${reservation.bookingCode.toLowerCase()}@aureliaphuquoc.vn`,
    `DTSTAMP:${formatUtcStamp(reservation.createdAtIso)}`,
    `DTSTART;VALUE=DATE:${isoDateToIcsBasic(reservation.checkIn)}`,
    `DTEND;VALUE=DATE:${isoDateToIcsBasic(reservation.checkOut)}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `LOCATION:${escapeIcsText(`${RESORT_GEO.name}, ${RESORT_GEO.address}`)}`,
    `GEO:${RESORT_GEO.lat};${RESORT_GEO.lng}`,
    `DESCRIPTION:${escapeIcsText(descLines.join('\n'))}`,
    'STATUS:CONFIRMED',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ];

  return lines.join('\r\n');
}

export function getVillaById(villaId: string) {
  return VILLAS.find((v) => v.id === villaId) ?? VILLAS[0];
}
