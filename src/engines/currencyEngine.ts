import type { Locale } from './catalog';
import type { CurrencyCode } from '../types/resortContract';

/**
 * Institutional FX desk reference rates against VND (synced 1:1 with golden_vectors.json
 * and .NET 10 Aurelia.Domain currency parity tests).
 */
export const FX_VND_PER_UNIT: Readonly<Record<CurrencyCode, number>> = {
  VND: 1,
  USD: 25400,
  EUR: 27600,
  SGD: 18950,
};

export const CURRENCY_CODES: readonly CurrencyCode[] = ['VND', 'USD', 'EUR', 'SGD'];

export function convertVndToCurrency(amountVnd: number, currency: CurrencyCode): number {
  const rate = FX_VND_PER_UNIT[currency];
  if (currency === 'VND') {
    return Math.round(amountVnd);
  }
  return Math.round((amountVnd / rate) * 100) / 100;
}

export function formatResortMoney(
  amountVnd: number,
  currency: CurrencyCode,
  locale: Locale,
  options?: { readonly compact?: boolean },
): string {
  const compact = options?.compact ?? false;

  if (currency === 'VND') {
    if (compact) {
      const abs = Math.abs(amountVnd);
      const sign = amountVnd < 0 ? '-' : '';
      if (abs >= 1_000_000_000) {
        return `${sign}${(abs / 1_000_000_000).toFixed(2)}B VND`;
      }
      if (abs >= 1_000_000) {
        return `${sign}${(abs / 1_000_000).toFixed(1)}M VND`;
      }
    }
    const formatted = new Intl.NumberFormat('vi-VN').format(Math.round(amountVnd));
    return `${formatted} VND`;
  }

  const converted = convertVndToCurrency(amountVnd, currency);
  const symbolMap: Record<Exclude<CurrencyCode, 'VND'>, string> = {
    USD: '$',
    EUR: 'EUR ',
    SGD: 'S$',
  };

  if (compact && Math.abs(converted) >= 1000) {
    const k = converted / 1000;
    return `${symbolMap[currency]}${k.toFixed(k >= 10 ? 1 : 2)}k`;
  }

  return new Intl.NumberFormat(locale === 'vi' ? 'vi-VN' : 'en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.round(converted));
}

export function formatPerNightCompact(
  amountVnd: number,
  currency: CurrencyCode,
  locale: Locale,
): string {
  return `${formatResortMoney(amountVnd, currency, locale, { compact: true })}/${locale === 'vi' ? 'đêm' : 'nt'}`;
}
