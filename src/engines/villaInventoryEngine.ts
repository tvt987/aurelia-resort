import type {
  ActiveSuiteHold,
  VillaHoldStatus,
  VillaInventoryFilter,
  VillaInventoryItem,
} from '../types/resortContract';
import { OTA_COMMISSION_RATE } from './phuQuocCove3dEngine';

export function getEffectiveVillaStatus(
  villa: VillaInventoryItem,
  activeHolds: Readonly<Record<string, ActiveSuiteHold>>,
  nowMs = Date.now(),
): VillaHoldStatus {
  const hold = activeHolds[villa.code];
  if (hold && hold.expiresAtMs > nowMs) {
    return 'HOLD_72H';
  }
  return villa.defaultStatus;
}

export function filterAndSortVillas18(
  villas: readonly VillaInventoryItem[],
  filter: VillaInventoryFilter,
  activeHolds: Readonly<Record<string, ActiveSuiteHold>>,
  nowMs = Date.now(),
): VillaInventoryItem[] {
  const filtered = villas.filter((v) => {
    if (filter.viewType !== 'all' && v.viewType !== filter.viewType) return false;
    if (filter.bedrooms !== 'all' && v.bedrooms !== filter.bedrooms) return false;
    if (filter.directSunsetOnly && !v.directSunset) return false;
    if (v.privacyIndex < filter.minPrivacyIndex) return false;
    if (filter.status === 'available-only') {
      if (getEffectiveVillaStatus(v, activeHolds, nowMs) !== 'AVAILABLE') return false;
    }
    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    switch (filter.sortBy) {
      case 'price-asc':
        return a.baseRateVnd - b.baseRateVnd || a.code.localeCompare(b.code);
      case 'price-desc':
        return b.baseRateVnd - a.baseRateVnd || a.code.localeCompare(b.code);
      case 'elevation':
        return b.elevationM - a.elevationM || a.code.localeCompare(b.code);
      case 'privacy':
        return b.privacyIndex - a.privacyIndex || a.code.localeCompare(b.code);
      case 'sightline':
        return b.oceanSightlineScore - a.oceanSightlineScore || a.code.localeCompare(b.code);
      case 'code':
      default:
        return a.code.localeCompare(b.code);
    }
  });
  return sorted;
}

export interface Estate18TelemetrySummary {
  readonly totalVillas: number;
  readonly availableCount: number;
  readonly hold72hCount: number;
  readonly vipReservedCount: number;
  readonly avgPrivacyIndex: number;
  readonly avgSightlineScore: number;
  readonly estateRevParVnd: number;
  readonly nightlyOtaSavingsVnd: number;
}

export function computeEstate18Summary(
  villas: readonly VillaInventoryItem[],
  activeHolds: Readonly<Record<string, ActiveSuiteHold>>,
  nowMs = Date.now(),
): Estate18TelemetrySummary {
  if (villas.length === 0) {
    return {
      totalVillas: 0,
      availableCount: 0,
      hold72hCount: 0,
      vipReservedCount: 0,
      avgPrivacyIndex: 0,
      avgSightlineScore: 0,
      estateRevParVnd: 0,
      nightlyOtaSavingsVnd: 0,
    };
  }

  let availableCount = 0;
  let hold72hCount = 0;
  let vipReservedCount = 0;
  let privacySum = 0;
  let sightlineSum = 0;
  let revParSum = 0;
  let otaSavingsSum = 0;

  for (const v of villas) {
    const status = getEffectiveVillaStatus(v, activeHolds, nowMs);
    if (status === 'AVAILABLE') availableCount += 1;
    else if (status === 'HOLD_72H') hold72hCount += 1;
    else vipReservedCount += 1;

    privacySum += v.privacyIndex;
    sightlineSum += v.oceanSightlineScore;
    const occFactor = status === 'HOLD_72H' ? 0.96 : status === 'VIP_RESERVED' ? 0.94 : 0.87;
    revParSum += Math.round(v.baseRateVnd * occFactor);
    otaSavingsSum += Math.round(v.baseRateVnd * OTA_COMMISSION_RATE);
  }

  return {
    totalVillas: villas.length,
    availableCount,
    hold72hCount,
    vipReservedCount,
    avgPrivacyIndex: Math.round(privacySum / villas.length),
    avgSightlineScore: Math.round(sightlineSum / villas.length),
    estateRevParVnd: Math.round(revParSum / villas.length),
    nightlyOtaSavingsVnd: otaSavingsSum,
  };
}
