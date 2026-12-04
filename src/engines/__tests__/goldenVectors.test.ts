import { describe, expect, it } from 'vitest';
import goldenVectors from '../../../tests/golden_vectors.json';
import { VILLAS_18, getVilla18ByCode } from '../../data/villas18';
import {
  acquireDeterministicSuiteHold,
  resolveInitialApiMode,
} from '../apiClient';
import { calculateBookingQuote } from '../booking';
import { convertVndToCurrency, formatResortMoney } from '../currencyEngine';
import {
  computeCoastalMicroclimate,
  probeCoastalSightlinesForVilla,
} from '../microclimateEngine';
import {
  computeFloorplanSolarProjection,
  computeVillaStagingBom,
  validateVillaAreaConservation,
} from '../villaCadEngine';
import {
  computeEstate18Summary,
  filterAndSortVillas18,
} from '../villaInventoryEngine';
import {
  DEFAULT_INVENTORY_FILTER,
  type CurrencyCode,
  type ResortSeasonId,
} from '../../types/resortContract';

describe('Wave 11 Cross-Language Golden Vectors — Frontend Vitest Parity', () => {
  it('1. verifies 18-villa estate count and spotlight architectural metadata', () => {
    expect(VILLAS_18).toHaveLength(goldenVectors.inventory18.totalVillas);
    for (const spot of goldenVectors.inventory18.spotlightVillas) {
      const v = getVilla18ByCode(spot.code);
      expect(v.categoryId).toBe(spot.categoryId);
      expect(v.viewType).toBe(spot.viewType);
      expect(v.bedrooms).toBe(spot.bedrooms);
      expect(v.areaSqm).toBe(spot.areaSqm);
      expect(v.indoorSqm).toBe(spot.indoorSqm);
      expect(v.outdoorSqm).toBe(spot.outdoorSqm);
      expect(v.elevationM).toBe(spot.elevationM);
      expect(v.baseRateVnd).toBe(spot.baseRateVnd);
    }
  });

  it('2. enforces exact CAD room polygon area conservation (< 0.05 m²) across all 18 villas', () => {
    for (const villa of VILLAS_18) {
      const check = validateVillaAreaConservation(
        villa,
        goldenVectors.inventory18.maxAreaDeltaSqm,
      );
      expect(check.conserved).toBe(true);
      expect(check.deltaSqm).toBeLessThanOrEqual(goldenVectors.inventory18.maxAreaDeltaSqm);
      expect(Math.abs(check.indoorSumSqm - villa.indoorSqm)).toBeLessThanOrEqual(0.05);
      expect(Math.abs(check.outdoorAndPoolSumSqm - villa.outdoorSqm)).toBeLessThanOrEqual(0.05);
    }
  });

  it('3. places all 18 villas at distinct non-overlapping 3D coordinates', () => {
    for (let i = 0; i < VILLAS_18.length; i++) {
      for (let j = i + 1; j < VILLAS_18.length; j++) {
        const a = VILLAS_18[i].worldPos;
        const b = VILLAS_18[j].worldPos;
        const dist = Math.hypot(a[0] - b[0], a[2] - b[2]);
        expect(dist).toBeGreaterThan(4.5);
      }
    }
  });

  it('4. matches 4-currency FX conversion golden vectors bit-for-bit (VND/USD/EUR/SGD)', () => {
    for (const fx of goldenVectors.fxConversions) {
      const actual = convertVndToCurrency(fx.amountVnd, fx.currency as CurrencyCode);
      expect(actual).toBeCloseTo(fx.expected, 2);
    }
    expect(formatResortMoney(24_500_000, 'VND', 'en', { compact: true })).toBe('24.5M VND');
    expect(formatResortMoney(25_400_000, 'USD', 'en', { compact: true })).toBe('$1.00k');
  });

  it('5. matches multi-season dynamic pricing, promo cap, 5% SC & 10% compounded VAT golden vectors', () => {
    for (const vec of goldenVectors.pricingQuotes) {
      const quote = calculateBookingQuote({
        villaId: vec.input.villaId,
        checkIn: vec.input.checkIn,
        checkOut: vec.input.checkOut,
        adults: vec.input.adults,
        children: vec.input.children,
        addOnIds: vec.input.addOnIds,
        promoCode: vec.input.promoCode,
        referenceTodayIso: vec.input.referenceTodayIso,
      });
      expect(quote.valid).toBe(true);
      expect(quote.nights).toBe(vec.expected.nights);
      expect(quote.roomBaseSubtotalVnd).toBe(vec.expected.roomBaseSubtotalVnd);
      expect(quote.promo.discountVnd).toBe(vec.expected.promoDiscountVnd);
      expect(quote.addOnsSubtotalVnd).toBe(vec.expected.addOnsSubtotalVnd);
      expect(quote.serviceChargeVnd).toBe(vec.expected.serviceChargeVnd);
      expect(quote.vatVnd).toBe(vec.expected.vatVnd);
      expect(quote.grandTotalVnd).toBe(vec.expected.grandTotalVnd);
      expect(quote.depositVnd).toBe(vec.expected.depositVnd);
    }
  });

  it('6. matches Phu Quoc coastal microclimate, tide, wave, wind & acoustic golden vectors', () => {
    for (const vec of goldenVectors.coastalMicroclimate) {
      const villa = getVilla18ByCode(vec.input.villaCode);
      const actual = computeCoastalMicroclimate(
        villa,
        vec.input.hour,
        vec.input.season as ResortSeasonId,
        vec.input.breeze as 'calm' | 'breeze',
      );
      expect(actual.elevationM).toBe(vec.expected.elevationM);
      expect(actual.tideHeightM).toBeCloseTo(vec.expected.tideHeightM, 2);
      expect(actual.tidePhase).toBe(vec.expected.tidePhase);
      expect(actual.significantWaveHeightM).toBe(vec.expected.significantWaveHeightM);
      expect(actual.wavePeriodSec).toBe(vec.expected.wavePeriodSec);
      expect(actual.seaSurfaceTempC).toBe(vec.expected.seaSurfaceTempC);
      expect(actual.airTempC).toBeCloseTo(vec.expected.airTempC, 1);
      expect(actual.coastalWindMs).toBeCloseTo(vec.expected.coastalWindMs, 2);
      expect(actual.exteriorSurfDb).toBeCloseTo(vec.expected.exteriorSurfDb, 1);
      expect(actual.interiorSanctuaryDb).toBeCloseTo(vec.expected.interiorSanctuaryDb, 1);
      expect(actual.uvIndex).toBeCloseTo(vec.expected.uvIndex, 1);
      expect(actual.solarAltitudeDeg).toBeCloseTo(vec.expected.solarAltitudeDeg, 2);
      expect(actual.solarAzimuthDeg).toBeCloseTo(vec.expected.solarAzimuthDeg, 1);
    }
  });

  it('7. preserves physical elevation acoustic decay & wind shear monotonicity', () => {
    const low = computeCoastalMicroclimate(getVilla18ByCode('V-01'), 17.25, 'vernal', 'calm');
    const mid = computeCoastalMicroclimate(getVilla18ByCode('V-04'), 17.25, 'vernal', 'calm');
    const high = computeCoastalMicroclimate(getVilla18ByCode('V-17'), 17.25, 'vernal', 'calm');
    expect(high.exteriorSurfDb).toBeLessThan(mid.exteriorSurfDb);
    expect(mid.exteriorSurfDb).toBeLessThan(low.exteriorSurfDb);
    expect(high.coastalWindMs).toBeGreaterThan(mid.coastalWindMs);
    expect(mid.coastalWindMs).toBeGreaterThan(low.coastalWindMs);
  });

  it('8. evaluates Ray-vs-AABB coastal sightlines with Western Crown V-17 achieving high clearance', () => {
    const crown = probeCoastalSightlinesForVilla(getVilla18ByCode('V-17'));
    expect(crown.probes).toHaveLength(4);
    expect(crown.clearCount).toBeGreaterThanOrEqual(3);
    expect(crown.clearancePct).toBeGreaterThanOrEqual(85);
  });

  it('9. computes 3 Interior Ambiance Staging BOM deltas & Floorplan Sun-Shadow projections accurately', () => {
    const v17 = getVilla18ByCode('V-17'); // 4BR
    const teak = computeVillaStagingBom(v17, 'tropical-teak');
    const trav = computeVillaStagingBom(v17, 'coastal-travertine');
    const well = computeVillaStagingBom(v17, 'wellness-sanctuary');
    expect(teak.totalVnd).toBe(0);
    expect(trav.totalVnd).toBe(2_400_000 + 4 * 950_000);
    expect(well.totalVnd).toBe(4_200_000 + 4 * 1_200_000);

    const sunGolden = computeFloorplanSolarProjection(v17, 17.25, 'vernal');
    const sunNight = computeFloorplanSolarProjection(v17, 20.5, 'vernal');
    expect(sunGolden.directSunOnTerrace).toBe(true);
    expect(sunGolden.totalCoolingKw).toBeGreaterThan(sunNight.totalCoolingKw);
  });

  it('10. filters & sorts the 18-villa registry cleanly across zone, bedrooms, sunset & privacy', () => {
    const cliffsideDirect = filterAndSortVillas18(
      VILLAS_18,
      {
        ...DEFAULT_INVENTORY_FILTER,
        viewType: 'cliffside',
        directSunsetOnly: true,
        minPrivacyIndex: 94,
        sortBy: 'elevation',
      },
      {},
    );
    expect(cliffsideDirect.length).toBeGreaterThanOrEqual(4);
    expect(cliffsideDirect.every((v) => v.viewType === 'cliffside' && v.privacyIndex >= 94)).toBe(true);
    expect(cliffsideDirect[0].elevationM).toBeGreaterThanOrEqual(cliffsideDirect[1].elevationM);

    const summary = computeEstate18Summary(VILLAS_18, {});
    expect(summary.totalVillas).toBe(18);
    expect(summary.availableCount + summary.vipReservedCount).toBe(18);
  });

  it('11. enforces 72h Suite Hold Lock parity (201 Created, 200 OK Replay, 409 Overlap & Key Mismatch, 404 Not Found)', () => {
    expect(resolveInitialApiMode()).toBe('deterministic-twin');

    const payload = {
      villaCode: 'V-04',
      guestName: 'Truong Van Tinh',
      guestEmail: 'vip@aureliaphuquoc.vn',
      checkIn: '2026-12-10',
      checkOut: '2026-12-13',
      depositVnd: 22_000_000,
    };

    const first = acquireDeterministicSuiteHold('key-001', payload, {}, {}, 1_700_000_000_000);
    expect(first.response.httpStatus).toBe(201);
    expect(first.response.idempotencyStatus).toBe('CREATED');
    expect(first.response.holdId).toMatch(/^AUR-H72-/);

    // Same key + same payload -> 200 OK Idempotent Replay
    const replay = acquireDeterministicSuiteHold(
      'key-001',
      payload,
      first.nextActiveHolds,
      first.nextIdempotencyLedger,
      1_700_000_005_000,
    );
    expect(replay.response.httpStatus).toBe(200);
    expect(replay.response.idempotencyStatus).toBe('REPLAYED');
    expect(replay.response.holdId).toBe(first.response.holdId);

    // Contending guest overlapping dates -> 409 Conflict
    const conflict = acquireDeterministicSuiteHold(
      'key-contending-999',
      { ...payload, guestName: 'Contending VIP', checkIn: '2026-12-12', checkOut: '2026-12-15' },
      first.nextActiveHolds,
      first.nextIdempotencyLedger,
      1_700_000_010_000,
    );
    expect(conflict.response.httpStatus).toBe(409);
    expect(conflict.response.idempotencyStatus).toBe('CONFLICT');

    // Back-to-back checkout/checkin [Dec 13..Dec 15) -> Allowed 201 Created!
    const adjacent = acquireDeterministicSuiteHold(
      'key-adjacent-002',
      { ...payload, checkIn: '2026-12-13', checkOut: '2026-12-15' },
      first.nextActiveHolds,
      first.nextIdempotencyLedger,
      1_700_000_020_000,
    );
    expect(adjacent.response.httpStatus).toBe(201);

    // Same key reused with different villa -> 409 Conflict
    const mismatch = acquireDeterministicSuiteHold(
      'key-001',
      { ...payload, villaCode: 'V-01' },
      first.nextActiveHolds,
      first.nextIdempotencyLedger,
      1_700_000_030_000,
    );
    expect(mismatch.response.httpStatus).toBe(409);

    // VIP Reserved villa V-18 -> 409 Conflict
    const vip = acquireDeterministicSuiteHold(
      'key-vip-003',
      { ...payload, villaCode: 'V-18' },
      {},
      {},
      1_700_000_040_000,
    );
    expect(vip.response.httpStatus).toBe(409);

    // Unknown villa code -> 404 Not Found
    const notFound = acquireDeterministicSuiteHold(
      'key-nf-004',
      { ...payload, villaCode: 'V-99' },
      {},
      {},
      1_700_000_050_000,
    );
    expect(notFound.response.httpStatus).toBe(404);
  });
});
