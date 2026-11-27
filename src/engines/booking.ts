import {
  CURATED_ADDONS,
  DEPOSIT_RATIO,
  EXCHANGE_RATE_VND_PER_USD,
  PROMO_CODES,
  SERVICE_CHARGE_RATE,
  VAT_RATE,
  VILLAS,
  type Currency,
  type Locale,
  type VillaCategory,
} from './catalog';

export type SeasonTier = 'green' | 'high' | 'peak';

export interface NightBreakdown {
  isoDate: string;
  dayOfWeek: number; // 0 Sun .. 6 Sat
  season: SeasonTier;
  seasonMultiplier: number;
  isWeekend: boolean;
  weekendMultiplier: number;
  nightlyRateVnd: number;
}

export interface OccupancyValidation {
  valid: boolean;
  extraGuests: number;
  extraGuestFeePerNightVnd: number;
  errorCode: 'MIN_ONE_ADULT' | 'EXCEEDS_MAX_ADULTS' | 'EXCEEDS_MAX_GUESTS' | null;
}

export interface PromoEvaluation {
  appliedCode: string | null;
  status: 'none' | 'valid' | 'invalid_code' | 'min_nights_not_met' | 'min_lead_days_not_met';
  discountPercent: number;
  discountVnd: number;
  capApplied: boolean;
  requiredNights?: number;
  requiredLeadDays?: number;
}

export interface AddOnLineItem {
  id: string;
  quantity: number;
  unitPriceVnd: number;
  totalVnd: number;
}

export interface BookingQuoteInput {
  villaId: string;
  checkIn: string; // YYYY-MM-DD
  checkOut: string; // YYYY-MM-DD
  adults: number;
  children: number;
  addOnIds: string[];
  promoCode?: string;
  referenceTodayIso?: string;
  customNightRates?: Record<string, number>;
  soldOutDates?: string[];
}

export interface BookingQuote {
  valid: boolean;
  validationError:
    | null
    | 'INVALID_VILLA'
    | 'INVALID_DATES'
    | 'CHECKOUT_BEFORE_CHECKIN'
    | 'MAX_STAY_EXCEEDED'
    | 'MIN_ONE_ADULT'
    | 'EXCEEDS_MAX_ADULTS'
    | 'EXCEEDS_MAX_GUESTS'
    | 'SOLD_OUT_CONFLICT';
  conflictingSoldOutDates: string[];
  villa: VillaCategory;
  checkIn: string;
  checkOut: string;
  nights: number;
  adults: number;
  children: number;
  totalGuests: number;
  leadDays: number;
  nightBreakdowns: NightBreakdown[];
  averageNightlyVnd: number;
  roomBaseSubtotalVnd: number;
  extraGuests: number;
  extraGuestSubtotalVnd: number;
  roomGrossSubtotalVnd: number;
  promo: PromoEvaluation;
  roomNetSubtotalVnd: number;
  addOnItems: AddOnLineItem[];
  addOnsSubtotalVnd: number;
  taxableSubtotalVnd: number;
  serviceChargeVnd: number;
  vatVnd: number;
  grandTotalVnd: number;
  grandTotalUsd: number;
  depositVnd: number;
  depositUsd: number;
  balanceOnArrivalVnd: number;
  freeCancellationUntil: string;
  complimentaryTransferUnlocked: boolean;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_STAY_NIGHTS = 30;

export function parseIsoDateUtc(iso: string): Date | null {
  if (!ISO_DATE_RE.test(iso)) return null;
  const [yStr, mStr, dStr] = iso.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (
    date.getUTCFullYear() !== y ||
    date.getUTCMonth() !== m - 1 ||
    date.getUTCDate() !== d
  ) {
    return null;
  }
  return date;
}

export function formatIsoDateUtc(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(iso: string, days: number): string {
  const parsed = parseIsoDateUtc(iso);
  if (!parsed) return iso;
  const next = new Date(parsed.getTime() + days * 86400000);
  return formatIsoDateUtc(next);
}

export function diffDaysIso(startIso: string, endIso: string): number {
  const start = parseIsoDateUtc(startIso);
  const end = parseIsoDateUtc(endIso);
  if (!start || !end) return 0;
  return Math.round((end.getTime() - start.getTime()) / 86400000);
}

export function getTodayIsoLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function enumerateStayNights(checkIn: string, checkOut: string): string[] {
  const nights = diffDaysIso(checkIn, checkOut);
  if (nights <= 0 || nights > MAX_STAY_NIGHTS) return [];
  const result: string[] = [];
  for (let i = 0; i < nights; i += 1) {
    result.push(addDaysIso(checkIn, i));
  }
  return result;
}

/**
 * Phu Quoc coastal hospitality seasonal calendar:
 * - Peak Festive: Dec 20 – Jan 10, Feb 1 – Feb 15, Apr 28 – May 3 (1.28x)
 * - High Dry Season: Nov – Apr (non-peak dates) (1.00x)
 * - Green Tropical Season: May 4 – Oct 31 (0.90x)
 */
export function getSeasonForDate(isoDate: string): { tier: SeasonTier; multiplier: number } {
  const date = parseIsoDateUtc(isoDate);
  if (!date) return { tier: 'high', multiplier: 1.0 };

  const month = date.getUTCMonth() + 1; // 1..12
  const day = date.getUTCDate(); // 1..31

  const isFestiveDecJan = (month === 12 && day >= 20) || (month === 1 && day <= 10);
  const isLunarFebPeak = month === 2 && day >= 1 && day <= 15;
  const isSpringHolidayPeak = (month === 4 && day >= 28) || (month === 5 && day <= 3);

  if (isFestiveDecJan || isLunarFebPeak || isSpringHolidayPeak) {
    return { tier: 'peak', multiplier: 1.28 };
  }

  if (month >= 5 && month <= 10) {
    return { tier: 'green', multiplier: 0.9 };
  }

  return { tier: 'high', multiplier: 1.0 };
}

export function getNightBreakdown(villa: VillaCategory, isoDate: string): NightBreakdown {
  const parsed = parseIsoDateUtc(isoDate);
  const dayOfWeek = parsed ? parsed.getUTCDay() : 0;
  const { tier, multiplier: seasonMultiplier } = getSeasonForDate(isoDate);
  // Friday (5) and Saturday (6) nights carry a 12% coastal weekend supplement
  const isWeekend = dayOfWeek === 5 || dayOfWeek === 6;
  const weekendMultiplier = isWeekend ? 1.12 : 1.0;

  // Round to nearest 10,000 VND for luxury tariff cleanliness
  const rawRate = villa.baseRateVnd * seasonMultiplier * weekendMultiplier;
  const nightlyRateVnd = Math.round(rawRate / 10000) * 10000;

  return {
    isoDate,
    dayOfWeek,
    season: tier,
    seasonMultiplier,
    isWeekend,
    weekendMultiplier,
    nightlyRateVnd,
  };
}

export function validateOccupancy(
  villa: VillaCategory,
  adults: number,
  children: number
): OccupancyValidation {
  if (adults < 1) {
    return {
      valid: false,
      extraGuests: 0,
      extraGuestFeePerNightVnd: 0,
      errorCode: 'MIN_ONE_ADULT',
    };
  }
  if (adults > villa.maxAdults) {
    return {
      valid: false,
      extraGuests: 0,
      extraGuestFeePerNightVnd: 0,
      errorCode: 'EXCEEDS_MAX_ADULTS',
    };
  }
  const totalGuests = adults + Math.max(0, children);
  if (totalGuests > villa.maxGuests) {
    return {
      valid: false,
      extraGuests: 0,
      extraGuestFeePerNightVnd: 0,
      errorCode: 'EXCEEDS_MAX_GUESTS',
    };
  }

  const extraGuests = Math.max(0, totalGuests - villa.baseOccupancy);
  return {
    valid: true,
    extraGuests,
    extraGuestFeePerNightVnd: extraGuests * villa.extraGuestFeeVnd,
    errorCode: null,
  };
}

export function evaluatePromoCode(
  rawCode: string | undefined,
  roomSubtotalVnd: number,
  nights: number,
  leadDays: number
): PromoEvaluation {
  const normalized = (rawCode ?? '').trim().toUpperCase();
  if (!normalized) {
    return {
      appliedCode: null,
      status: 'none',
      discountPercent: 0,
      discountVnd: 0,
      capApplied: false,
    };
  }

  const rule = PROMO_CODES[normalized];
  if (!rule) {
    return {
      appliedCode: null,
      status: 'invalid_code',
      discountPercent: 0,
      discountVnd: 0,
      capApplied: false,
    };
  }

  if (nights < rule.minNights) {
    return {
      appliedCode: null,
      status: 'min_nights_not_met',
      discountPercent: rule.discountPercent,
      discountVnd: 0,
      capApplied: false,
      requiredNights: rule.minNights,
    };
  }

  if (leadDays < rule.minLeadDays) {
    return {
      appliedCode: null,
      status: 'min_lead_days_not_met',
      discountPercent: rule.discountPercent,
      discountVnd: 0,
      capApplied: false,
      requiredLeadDays: rule.minLeadDays,
    };
  }

  const rawDiscount = Math.round((roomSubtotalVnd * rule.discountPercent) / 100);
  const capApplied = rawDiscount > rule.maxDiscountVnd;
  const discountVnd = Math.min(rawDiscount, rule.maxDiscountVnd);

  return {
    appliedCode: rule.code,
    status: 'valid',
    discountPercent: rule.discountPercent,
    discountVnd,
    capApplied,
  };
}

export function vndToUsd(amountVnd: number): number {
  return Math.round((amountVnd / EXCHANGE_RATE_VND_PER_USD) * 100) / 100;
}

export function calculateBookingQuote(input: BookingQuoteInput): BookingQuote {
  const villa = VILLAS.find((v) => v.id === input.villaId) ?? VILLAS[0];
  const validVilla = VILLAS.some((v) => v.id === input.villaId);
  const todayIso = input.referenceTodayIso ?? getTodayIsoLocal();

  const startParsed = parseIsoDateUtc(input.checkIn);
  const endParsed = parseIsoDateUtc(input.checkOut);
  const rawNights = startParsed && endParsed ? diffDaysIso(input.checkIn, input.checkOut) : 0;
  const leadDays = startParsed ? Math.max(0, diffDaysIso(todayIso, input.checkIn)) : 0;

  const occupancy = validateOccupancy(villa, input.adults, input.children);

  const soldOutSet = new Set(input.soldOutDates ?? []);
  const candidateNights =
    validVilla && startParsed && endParsed && rawNights > 0 && rawNights <= MAX_STAY_NIGHTS
      ? enumerateStayNights(input.checkIn, input.checkOut)
      : [];
  const conflictingSoldOutDates = candidateNights.filter((iso) => soldOutSet.has(iso));

  let validationError: BookingQuote['validationError'] = null;
  if (!validVilla) validationError = 'INVALID_VILLA';
  else if (!startParsed || !endParsed) validationError = 'INVALID_DATES';
  else if (rawNights <= 0) validationError = 'CHECKOUT_BEFORE_CHECKIN';
  else if (rawNights > MAX_STAY_NIGHTS) validationError = 'MAX_STAY_EXCEEDED';
  else if (conflictingSoldOutDates.length > 0) validationError = 'SOLD_OUT_CONFLICT';
  else if (!occupancy.valid) validationError = occupancy.errorCode;

  const nightDates = validationError ? [] : candidateNights;
  const customRates = input.customNightRates;
  const nightBreakdowns = nightDates.map((iso) => {
    const baseBreakdown = getNightBreakdown(villa, iso);
    if (customRates && typeof customRates[iso] === 'number' && customRates[iso] > 0) {
      return {
        ...baseBreakdown,
        nightlyRateVnd: customRates[iso],
      };
    }
    return baseBreakdown;
  });
  const nights = nightBreakdowns.length;
  const totalGuests = Math.max(0, input.adults) + Math.max(0, input.children);

  const roomBaseSubtotalVnd = nightBreakdowns.reduce((sum, n) => sum + n.nightlyRateVnd, 0);
  const extraGuestSubtotalVnd = occupancy.valid ? occupancy.extraGuestFeePerNightVnd * nights : 0;
  const roomGrossSubtotalVnd = roomBaseSubtotalVnd + extraGuestSubtotalVnd;

  const promo = evaluatePromoCode(input.promoCode, roomGrossSubtotalVnd, nights, leadDays);
  const roomNetSubtotalVnd = Math.max(0, roomGrossSubtotalVnd - promo.discountVnd);

  // Deduplicate addOnIds cleanly
  const uniqueAddOns = Array.from(new Set(input.addOnIds));
  const addOnItems: AddOnLineItem[] = [];
  for (const addOnId of uniqueAddOns) {
    const def = CURATED_ADDONS.find((item) => item.id === addOnId);
    if (!def) continue;
    const qty =
      def.pricingMode === 'per_guest'
        ? Math.max(1, totalGuests)
        : def.pricingMode === 'per_night'
          ? Math.max(1, nights)
          : 1;
    addOnItems.push({
      id: def.id,
      quantity: qty,
      unitPriceVnd: def.priceVnd,
      totalVnd: def.priceVnd * qty,
    });
  }

  const addOnsSubtotalVnd = addOnItems.reduce((sum, item) => sum + item.totalVnd, 0);
  const taxableSubtotalVnd = roomNetSubtotalVnd + addOnsSubtotalVnd;

  // Vietnam 5-star hospitality standard: 5% service charge, then 10% VAT on (net + service charge)
  const serviceChargeVnd = Math.round(taxableSubtotalVnd * SERVICE_CHARGE_RATE);
  const vatVnd = Math.round((taxableSubtotalVnd + serviceChargeVnd) * VAT_RATE);
  const grandTotalVnd = taxableSubtotalVnd + serviceChargeVnd + vatVnd;
  const grandTotalUsd = vndToUsd(grandTotalVnd);

  const depositVnd = Math.round((grandTotalVnd * DEPOSIT_RATIO) / 10000) * 10000;
  const depositUsd = vndToUsd(depositVnd);
  const balanceOnArrivalVnd = Math.max(0, grandTotalVnd - depositVnd);

  const averageNightlyVnd = nights > 0 ? Math.round(roomBaseSubtotalVnd / nights) : villa.baseRateVnd;
  const freeCancellationUntil = startParsed ? addDaysIso(input.checkIn, -7) : input.checkIn;

  return {
    valid: validationError === null && nights > 0,
    validationError,
    conflictingSoldOutDates,
    villa,
    checkIn: input.checkIn,
    checkOut: input.checkOut,
    nights,
    adults: input.adults,
    children: input.children,
    totalGuests,
    leadDays,
    nightBreakdowns,
    averageNightlyVnd,
    roomBaseSubtotalVnd,
    extraGuests: occupancy.extraGuests,
    extraGuestSubtotalVnd,
    roomGrossSubtotalVnd,
    promo,
    roomNetSubtotalVnd,
    addOnItems,
    addOnsSubtotalVnd,
    taxableSubtotalVnd,
    serviceChargeVnd,
    vatVnd,
    grandTotalVnd,
    grandTotalUsd,
    depositVnd,
    depositUsd,
    balanceOnArrivalVnd,
    freeCancellationUntil,
    complimentaryTransferUnlocked: nights >= 3 || villa.bedrooms >= 3,
  };
}

const BOOKING_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

export function generateBookingCode(seedInput?: string): string {
  if (seedInput) {
    let hash = 2166136261;
    for (let i = 0; i < seedInput.length; i += 1) {
      hash ^= seedInput.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    let suffix = '';
    let value = hash >>> 0;
    for (let i = 0; i < 4; i += 1) {
      suffix += BOOKING_ALPHABET[value % BOOKING_ALPHABET.length];
      value = Math.floor(value / BOOKING_ALPHABET.length) + (i + 7) * 131;
    }
    return `AUR-${suffix}`;
  }

  let suffix = '';
  for (let i = 0; i < 4; i += 1) {
    const idx = Math.floor(Math.random() * BOOKING_ALPHABET.length);
    suffix += BOOKING_ALPHABET[idx];
  }
  return `AUR-${suffix}`;
}

export function formatMoney(amountVnd: number, currency: Currency, locale: Locale): string {
  if (currency === 'USD') {
    const usd = vndToUsd(amountVnd);
    return new Intl.NumberFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(Math.round(usd));
  }
  const formatted = new Intl.NumberFormat('vi-VN').format(Math.round(amountVnd));
  return `${formatted} ₫`;
}

export function formatDisplayDate(isoDate: string, locale: Locale): string {
  const parsed = parseIsoDateUtc(isoDate);
  if (!parsed) return isoDate;
  return new Intl.DateTimeFormat(locale === 'vi' ? 'vi-VN' : 'en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(parsed);
}
