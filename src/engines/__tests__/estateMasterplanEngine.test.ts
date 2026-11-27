import { describe, expect, it } from 'vitest';
import {
  CANONICAL_SUNSET_AZIMUTH_DEG,
  CANONICAL_SUNSET_AZIMUTH_LABEL,
  computeSolarTelemetry,
  ESTATE_LANDMARK_NODES,
  formatMinutesAsClock,
  getEstateVillaNodes,
  SOLAR_PRESETS,
  SUN_SCRUBBER_DEFAULT_MINUTES,
  SUN_SCRUBBER_MAX_MINUTES,
  SUN_SCRUBBER_MIN_MINUTES,
} from '../estateMasterplanEngine';
import type { SavedReservation } from '../passAndExport';

describe('Interactive Beachfront Estate Masterplan Engine (v4.0)', () => {
  it('exposes all 6 signature beachfront villas V-01..V-06 with complete architectural telemetry', () => {
    const villas = getEstateVillaNodes();
    expect(villas).toHaveLength(6);
    expect(villas.map((v) => v.code)).toEqual(['V-01', 'V-02', 'V-03', 'V-04', 'V-05', 'V-06']);

    for (const v of villas) {
      expect(v.x).toBeGreaterThan(80);
      expect(v.y).toBeGreaterThan(80);
      expect(v.elevationM).toBeGreaterThan(0);
      expect(v.poolAreaSqm).toBeGreaterThanOrEqual(30);
      expect(v.distanceToBeachM).toBeGreaterThan(0);
      expect(v.sunsetAzimuthDeg).toBeGreaterThanOrEqual(250);
      expect(v.sunsetAzimuthLabel).toContain('WSW');
      expect(v.baseRateVnd).toBeGreaterThan(10000000);
      expect(v.baseRateUsd).toBeGreaterThan(400);
    }
  });

  it('includes canonical 258° WSW unobstructed sunset azimuth on flagship oceanfront villas and peninsula', () => {
    const villas = getEstateVillaNodes();
    expect(CANONICAL_SUNSET_AZIMUTH_DEG).toBe(258);
    expect(CANONICAL_SUNSET_AZIMUTH_LABEL).toBe('258° WSW');

    const v01 = villas.find((v) => v.code === 'V-01')!;
    const v04 = villas.find((v) => v.code === 'V-04')!;
    const v06 = villas.find((v) => v.code === 'V-06')!;
    expect(v01.sunsetAzimuthLabel).toBe('258° WSW');
    expect(v04.sunsetAzimuthLabel).toBe('258° WSW');
    expect(v06.sunsetAzimuthLabel).toBe('258° WSW');
  });

  it('provides all 3 live occupancy states (available, reserved, vip_hold) across the estate', () => {
    const villas = getEstateVillaNodes();
    const statuses = new Set(villas.map((v) => v.occupancyStatus));
    expect(statuses.has('available')).toBe(true);
    expect(statuses.has('reserved')).toBe(true);
    expect(statuses.has('vip_hold')).toBe(true);
  });

  it('updates live villa occupancy status and remaining units when active reservations cover referenceDateIso', () => {
    const mockReservation = {
      bookingCode: 'AUR-LIVE1',
      status: 'confirmed_pending_deposit',
      villaId: 'imperial-headland',
      checkIn: '2026-12-20',
      checkOut: '2026-12-24',
    } as SavedReservation;

    const onBookedDate = getEstateVillaNodes([mockReservation], '2026-12-21');
    const v06Booked = onBookedDate.find((v) => v.code === 'V-06')!;
    expect(v06Booked.availableUnits).toBe(0);
    expect(v06Booked.occupancyStatus).toBe('reserved');

    // Half-open boundary: checkout date (2026-12-24) is NOT occupied
    const onCheckoutDate = getEstateVillaNodes([mockReservation], '2026-12-24');
    const v06Free = onCheckoutDate.find((v) => v.code === 'V-06')!;
    expect(v06Free.availableUnits).toBe(1);
    expect(v06Free.occupancyStatus).toBe('available');
  });

  it('ignores cancelled reservations when computing live estate availability', () => {
    const cancelledRes = {
      bookingCode: 'AUR-CANC',
      status: 'cancelled',
      villaId: 'imperial-headland',
      checkIn: '2026-12-20',
      checkOut: '2026-12-24',
    } as SavedReservation;

    const nodes = getEstateVillaNodes([cancelledRes], '2026-12-21');
    const v06 = nodes.find((v) => v.code === 'V-06')!;
    expect(v06.availableUnits).toBe(1);
    expect(v06.occupancyStatus).toBe('available');
  });

  it('includes Coral Reef Jetty, Holistic Spa Sanctuary, and Private Beach Dining Deck landmarks', () => {
    const ids = ESTATE_LANDMARK_NODES.map((l) => l.id);
    expect(ids).toContain('coral-reef-jetty');
    expect(ids).toContain('holistic-spa-sanctuary');
    expect(ids).toContain('private-beach-dining-deck');
    expect(ESTATE_LANDMARK_NODES.every((l) => Boolean(l.linkedAddOnId))).toBe(true);
  });

  it('computes exact 258° WSW sunset geometry and long eastward shadow vectors at 17:45 Phu Quoc Sunset', () => {
    const sunset = computeSolarTelemetry(SUN_SCRUBBER_DEFAULT_MINUTES);
    expect(sunset.timeLabel).toBe('17:45');
    expect(sunset.phase).toBe('sunset');
    expect(sunset.sunAzimuthDeg).toBe(258);
    expect(sunset.sunAzimuthLabel).toBe('258° WSW');
    expect(sunset.shadowDx).toBeGreaterThan(20);
    expect(sunset.waterSheenOpacity).toBeGreaterThanOrEqual(0.7);
    expect(sunset.starfieldOpacity).toBe(0);
  });

  it('casts westward shadows at 06:00 Sunrise and compact midday shadows at 12:00 Coral Noon', () => {
    const sunrise = computeSolarTelemetry(SUN_SCRUBBER_MIN_MINUTES);
    const noon = computeSolarTelemetry(720);

    expect(sunrise.timeLabel).toBe('06:00');
    expect(sunrise.phase).toBe('sunrise');
    expect(sunrise.shadowDx).toBeLessThan(-18);
    expect(sunrise.orbX).toBeGreaterThan(750);

    expect(noon.timeLabel).toBe('12:00');
    expect(noon.phase).toBe('midday');
    expect(Math.abs(noon.shadowDx)).toBeLessThan(4);
    expect(noon.sunElevationDeg).toBeGreaterThan(68);
  });

  it('transitions smoothly into Starlight at 20:30 with active lantern glow and starfield', () => {
    const starlight = computeSolarTelemetry(SUN_SCRUBBER_MAX_MINUTES);
    expect(starlight.timeLabel).toBe('20:30');
    expect(starlight.phase).toBe('starlight');
    expect(starlight.sunElevationDeg).toBeLessThan(0);
    expect(starlight.lanternGlowOpacity).toBeGreaterThan(0.9);
    expect(starlight.starfieldOpacity).toBeGreaterThan(0.8);
  });

  it('clamps out-of-range solar scrubber timestamps safely within 06:00..20:30', () => {
    const tooEarly = computeSolarTelemetry(60);
    const tooLate = computeSolarTelemetry(1440);
    const nanInput = computeSolarTelemetry(Number.NaN);

    expect(tooEarly.minutesOfDay).toBe(SUN_SCRUBBER_MIN_MINUTES);
    expect(tooEarly.timeLabel).toBe('06:00');
    expect(tooLate.minutesOfDay).toBe(SUN_SCRUBBER_MAX_MINUTES);
    expect(tooLate.timeLabel).toBe('20:30');
    expect(nanInput.minutesOfDay).toBe(SUN_SCRUBBER_DEFAULT_MINUTES);
  });

  it('formats clock strings with leading zeroes and provides 4 canonical solar presets', () => {
    expect(formatMinutesAsClock(360)).toBe('06:00');
    expect(formatMinutesAsClock(545)).toBe('09:05');
    expect(formatMinutesAsClock(1065)).toBe('17:45');
    expect(formatMinutesAsClock(1230)).toBe('20:30');
    expect(SOLAR_PRESETS.map((p) => p.timeLabel)).toEqual(['06:00', '12:00', '17:45', '20:30']);
  });

  it('keeps zero UI emojis across all villa names, zones, landmarks, and solar labels', () => {
    const emojiRe = /[\u{1F300}-\u{1FAFF}]/u;
    for (const v of getEstateVillaNodes()) {
      expect(emojiRe.test(v.name.en)).toBe(false);
      expect(emojiRe.test(v.zone.en)).toBe(false);
      expect(emojiRe.test(v.subtitle.vi)).toBe(false);
    }
    for (const l of ESTATE_LANDMARK_NODES) {
      expect(emojiRe.test(l.name.en)).toBe(false);
      expect(emojiRe.test(l.name.vi)).toBe(false);
    }
    for (const preset of SOLAR_PRESETS) {
      const s = computeSolarTelemetry(preset.minutesOfDay);
      expect(emojiRe.test(s.phaseLabel.en)).toBe(false);
      expect(emojiRe.test(s.atmosphereSummary.en)).toBe(false);
    }
  });
});
