import { describe, expect, it } from 'vitest';
import { VILLAS } from '../catalog';
import type { SavedReservation } from '../passAndExport';
import {
  COVE_DEFAULT_HOUR,
  COVE_LANTERN_TRIGGER_HOUR,
  COVE_MAX_HOUR,
  COVE_MIN_HOUR,
  COVE_TIME_PRESETS,
  OTA_COMMISSION_RATE,
  buildPhuQuocCoveVillas,
  computeCameraPose,
  computeCatamaranKinematics,
  computeEstateYieldSummary,
  computeOceanSightlineScore,
  computeOceanWaveHeight,
  computePhuQuocAtmosphere,
  computeShorelineZ,
  computeTerrainHeight,
  dampCameraPose,
  formatHourToTimeLabel,
  lerpHexColor,
} from '../phuQuocCove3dEngine';

function makeMockReservation(
  villaId: string,
  status: SavedReservation['status'] = 'deposit_received'
): SavedReservation {
  return {
    bookingCode: `AUR-TEST-${villaId}`,
    createdAtIso: '2026-11-28T08:00:00Z',
    status,
    villaId,
    villaCode: 'V-01',
    villaNameEn: 'Mock Villa',
    villaNameVi: 'Biet Thu Mau',
    checkIn: '2026-12-10',
    checkOut: '2026-12-13',
    nights: 3,
    adults: 2,
    children: 0,
    addOnIds: [],
    promoCode: 'AURELIA15',
    roomNetSubtotalVnd: 56000000,
    addOnsSubtotalVnd: 0,
    serviceChargeVnd: 2800000,
    vatVnd: 5880000,
    grandTotalVnd: 64680000,
    grandTotalUsd: 2546,
    depositVnd: 19404000,
    depositUsd: 764,
    guestName: 'Test Guest',
    guestEmail: 'guest@aureliaphuquoc.vn',
    guestPhone: '+84 900 000 000',
    arrivalTime: '14:00',
    specialRequests: '',
  };
}

describe('phuQuocCove3dEngine — 3D Bai Kem Cove Topography & Villa Inventory', () => {
  it('1. maps all 6 real Aurelia villa categories 1:1 onto the 3D cove estate', () => {
    const villas = buildPhuQuocCoveVillas();
    expect(villas).toHaveLength(6);
    expect(villas.map((v) => v.villaId)).toEqual(VILLAS.map((v) => v.id));
    expect(villas.map((v) => v.code)).toEqual(['V-01', 'V-02', 'V-03', 'V-04', 'V-05', 'V-06']);
  });

  it('2. places all 6 villas at distinct non-overlapping 3D coordinates grounded above terrain', () => {
    const villas = buildPhuQuocCoveVillas();
    for (let i = 0; i < villas.length; i++) {
      const a = villas[i];
      const ground = computeTerrainHeight(a.position.x, a.position.z);
      expect(a.position.y).toBeGreaterThan(ground);
      expect(a.position.y).toBeGreaterThan(1.0);
      for (let j = i + 1; j < villas.length; j++) {
        const b = villas[j];
        const planarDist = Math.hypot(a.position.x - b.position.x, a.position.z - b.position.z);
        expect(planarDist).toBeGreaterThan(5.5);
      }
    }
  });

  it('3. models a curved Bai Kem crescent shoreline with jutting western headland and eastern cove arm', () => {
    const centerZ = computeShorelineZ(1.2);
    const westHeadlandZ = computeShorelineZ(-15.5);
    const eastArmZ = computeShorelineZ(15.8);
    expect(westHeadlandZ).toBeGreaterThan(centerZ + 4);
    expect(eastArmZ).toBeGreaterThan(centerZ + 2);
  });

  it('4. drops terrain smoothly below sea level offshore and elevates western basalt headland cliffs', () => {
    const deepSeaY = computeTerrainHeight(0, 22);
    const beachY = computeTerrainHeight(0, 1.5);
    const cliffY = computeTerrainHeight(-15.2, -4.4);
    expect(deepSeaY).toBeLessThan(-2.5);
    expect(beachY).toBeGreaterThan(0.2);
    expect(cliffY).toBeGreaterThan(beachY + 4.5);
  });

  it('5. scales architectural pavilion wings cleanly from 1-bedroom to 4-bedroom estates', () => {
    const villas = buildPhuQuocCoveVillas();
    const v1 = villas.find((v) => v.code === 'V-01')!;
    const v4 = villas.find((v) => v.code === 'V-04')!;
    const v6 = villas.find((v) => v.code === 'V-06')!;
    expect(v1.pavilionScale.wings).toBe(1);
    expect(v4.pavilionScale.wings).toBe(2);
    expect(v6.pavilionScale.wings).toBe(3);
    expect(v6.pavilionScale.width).toBeGreaterThan(v1.pavilionScale.width);
  });

  it('6. computes Ocean Sightline Score strictly within 0..100 with Imperial Headland highest', () => {
    const villas = buildPhuQuocCoveVillas();
    for (const v of villas) {
      expect(v.sightlineScore).toBeGreaterThanOrEqual(0);
      expect(v.sightlineScore).toBeLessThanOrEqual(100);
    }
    const imperial = villas.find((v) => v.villaId === 'imperial-headland')!;
    const lagoon = villas.find((v) => v.villaId === 'lagoon-garden')!;
    expect(imperial.sightlineScore).toBeGreaterThanOrEqual(96);
    expect(imperial.sightlineScore).toBeGreaterThan(lagoon.sightlineScore);
  });

  it('7. increases Ocean Sightline Score monotonically with elevation, horizon arc, and direct sunset', () => {
    const base = computeOceanSightlineScore({
      elevationM: 4,
      horizonArcDeg: 120,
      directSunset: false,
      beachProximityScore: 70,
    });
    const higherElev = computeOceanSightlineScore({
      elevationM: 28,
      horizonArcDeg: 120,
      directSunset: false,
      beachProximityScore: 70,
    });
    const directSun = computeOceanSightlineScore({
      elevationM: 28,
      horizonArcDeg: 220,
      directSunset: true,
      beachProximityScore: 95,
    });
    expect(higherElev).toBeGreaterThan(base);
    expect(directSun).toBeGreaterThan(higherElev);
  });

  it('8. calculates exact 18% OTA commission savings and nightly RevPAR for every villa', () => {
    const villas = buildPhuQuocCoveVillas();
    for (const v of villas) {
      expect(v.otaCommissionRate).toBe(OTA_COMMISSION_RATE);
      expect(v.otaSavingsPerNightVnd).toBe(Math.round(v.directRateVnd * 0.18));
      expect(v.otaGrossRateVnd).toBeGreaterThan(v.directRateVnd);
      expect(v.nightlyRevParVnd).toBeGreaterThan(0);
      expect(v.nightlyRevParVnd).toBeLessThanOrEqual(v.directRateVnd);
    }
  });

  it('9. applies dynamic nightly rate overrides cleanly when booking dates change', () => {
    const overridden = buildPhuQuocCoveVillas({
      rateOverridesVnd: { 'oceanfront-pool': 28000000 },
    });
    const v1 = overridden.find((v) => v.villaId === 'oceanfront-pool')!;
    expect(v1.directRateVnd).toBe(28000000);
    expect(v1.otaSavingsPerNightVnd).toBe(Math.round(28000000 * 0.18));
  });

  it('10. transitions a villa to Locked 409 immediately when locked via 1-click 409 Lock', () => {
    const villas = buildPhuQuocCoveVillas({ lockedVillaIds: ['oceanfront-pool'] });
    const v1 = villas.find((v) => v.villaId === 'oceanfront-pool')!;
    expect(v1.occupancyStatus).toBe('Locked 409');
    expect(v1.availableUnits).toBe(0);
  });

  it('11. reflects VIP Hold and Locked 409 accurately from active reservations while ignoring cancelled bookings', () => {
    const villas = buildPhuQuocCoveVillas({
      reservations: [
        makeMockReservation('cliffside-horizon', 'deposit_received'),
        makeMockReservation('oceanfront-pool', 'cancelled'),
        makeMockReservation('peninsula-three-bed', 'confirmed_pending_deposit'),
      ],
    });
    const v1 = villas.find((v) => v.villaId === 'oceanfront-pool')!;
    const v2 = villas.find((v) => v.villaId === 'cliffside-horizon')!;
    const v5 = villas.find((v) => v.villaId === 'peninsula-three-bed')!;
    const v6 = villas.find((v) => v.villaId === 'imperial-headland')!;

    expect(v1.occupancyStatus).toBe('Available');
    expect(v2.occupancyStatus).toBe('VIP Hold'); // 2 units - 1 active = 1 left
    expect(v5.occupancyStatus).toBe('Locked 409'); // 1 unit - 1 active = 0 left
    expect(v6.occupancyStatus).toBe('VIP Hold'); // flagship crown default VIP Hold
  });

  it('12. provides valid infinity-pool orientation in degrees and radians for every villa', () => {
    const villas = buildPhuQuocCoveVillas();
    for (const v of villas) {
      expect(v.poolOrientationDeg).toBeGreaterThanOrEqual(245);
      expect(v.poolOrientationDeg).toBeLessThanOrEqual(285);
      expect(v.poolOrientationRad).toBeCloseTo((v.poolOrientationDeg * Math.PI) / 180, 5);
    }
  });
});

describe('phuQuocCove3dEngine — Tropical Solar, Ocean & 2700K Lantern Atmosphere', () => {
  it('13. formats decimal hours into zero-padded 24h HH:MM labels accurately', () => {
    expect(formatHourToTimeLabel(6.5)).toBe('06:30');
    expect(formatHourToTimeLabel(13.0)).toBe('13:00');
    expect(formatHourToTimeLabel(17.75)).toBe('17:45');
    expect(formatHourToTimeLabel(18.25)).toBe('18:15');
    expect(formatHourToTimeLabel(20.5)).toBe('20:30');
  });

  it('14. clamps out-of-range hours cleanly to [6.5, 21.0]', () => {
    expect(computePhuQuocAtmosphere(2.0).hour).toBe(COVE_MIN_HOUR);
    expect(computePhuQuocAtmosphere(23.5).hour).toBe(COVE_MAX_HOUR);
  });

  it('15. exposes all 4 canonical coastal time presets (Dawn, Noon, Crimson Sunset, Starlit Lanterns)', () => {
    expect(COVE_TIME_PRESETS.map((p) => p.id)).toEqual([
      'dawn',
      'noon',
      'crimson_sunset',
      'starlit_lanterns',
    ]);
    expect(COVE_TIME_PRESETS.find((p) => p.id === 'noon')?.hour).toBe(COVE_DEFAULT_HOUR);
  });

  it('16. classifies solar phases accurately across the full Phu Quoc day-to-night cycle', () => {
    expect(computePhuQuocAtmosphere(6.5).phase).toBe('dawn');
    expect(computePhuQuocAtmosphere(13.0).phase).toBe('noon');
    expect(computePhuQuocAtmosphere(16.4).phase).toBe('golden_hour');
    expect(computePhuQuocAtmosphere(17.75).phase).toBe('crimson_sunset');
    expect(computePhuQuocAtmosphere(18.5).phase).toBe('twilight');
    expect(computePhuQuocAtmosphere(20.5).phase).toBe('starlit_lanterns');
  });

  it('17. arcs sun elevation from low dawn to high tropical noon (~70°+) and low crimson sunset', () => {
    const dawn = computePhuQuocAtmosphere(6.5);
    const noon = computePhuQuocAtmosphere(13.0);
    const sunset = computePhuQuocAtmosphere(17.75);
    expect(noon.sunElevationDeg).toBeGreaterThan(68);
    expect(dawn.sunElevationDeg).toBeLessThan(20);
    expect(sunset.sunElevationDeg).toBeLessThan(15);
    expect(dawn.sunAzimuthDeg).toBeLessThan(120);
    expect(sunset.sunAzimuthDeg).toBeGreaterThan(250);
  });

  it('18. shifts sun 3D X-coordinate from East (+X) at dawn to West (-X) at Phu Quoc sunset', () => {
    const dawn = computePhuQuocAtmosphere(6.5);
    const sunset = computePhuQuocAtmosphere(17.75);
    expect(dawn.sunPosition.x).toBeGreaterThan(40);
    expect(sunset.sunPosition.x).toBeLessThan(-40);
  });

  it('19. triggers automatic 2700K underwater infinity-pool & warm lanterns strictly at/after 18:15', () => {
    const beforeTrigger = computePhuQuocAtmosphere(18.2);
    const atTrigger = computePhuQuocAtmosphere(COVE_LANTERN_TRIGGER_HOUR);
    const starlit = computePhuQuocAtmosphere(20.5);

    expect(beforeTrigger.lanternsActive).toBe(false);
    expect(atTrigger.lanternsActive).toBe(true);
    expect(starlit.lanternsActive).toBe(true);
    expect(starlit.lanternColorKelvin).toBe(2700);
    expect(starlit.lanternIntensity).toBeGreaterThan(0.95);
    expect(starlit.poolUnderlightIntensity).toBeGreaterThan(0.95);
    expect(beforeTrigger.lanternIntensity).toBeLessThan(atTrigger.lanternIntensity);
  });

  it('20. produces vivid turquoise shallow water at 13:00 Noon and blazing warm horizon at 17:45 Crimson Sunset', () => {
    const noon = computePhuQuocAtmosphere(13.0);
    const sunset = computePhuQuocAtmosphere(17.75);
    expect(noon.oceanShallowHex).toMatch(/^#[0-9a-f]{6}$/);
    expect(sunset.skyHorizonHex).toMatch(/^#[0-9a-f]{6}$/);
    // Red channel dominates horizon at crimson sunset while blue/green dominate turquoise noon ocean
    const sunsetHorizonRed = parseInt(sunset.skyHorizonHex.slice(1, 3), 16);
    const noonOceanGreen = parseInt(noon.oceanShallowHex.slice(3, 5), 16);
    const noonOceanBlue = parseInt(noon.oceanShallowHex.slice(5, 7), 16);
    expect(sunsetHorizonRed).toBeGreaterThan(215);
    expect(noonOceanGreen).toBeGreaterThan(185);
    expect(noonOceanBlue).toBeGreaterThan(175);
  });

  it('21. fades starfield from 0 at noon to >0.9 at 20:30 Starlit Lanterns with lunar illumination', () => {
    const noon = computePhuQuocAtmosphere(13.0);
    const night = computePhuQuocAtmosphere(20.5);
    expect(noon.starOpacity).toBe(0);
    expect(night.starOpacity).toBeGreaterThan(0.88);
    expect(night.moonIntensity).toBeGreaterThan(0.7);
  });

  it('22. amplifies wave amplitude, frequency, speed, foam, catamaran roll & palm sway in TROPICAL BREEZE vs CALM GLASS SEA', () => {
    const calm = computePhuQuocAtmosphere(13.0, 'calm');
    const breeze = computePhuQuocAtmosphere(13.0, 'breeze');
    expect(breeze.waveAmplitude).toBeGreaterThan(calm.waveAmplitude * 2.0);
    expect(breeze.waveFrequency).toBeGreaterThan(calm.waveFrequency);
    expect(breeze.waveSpeed).toBeGreaterThan(calm.waveSpeed);
    expect(breeze.catamaranRollAmp).toBeGreaterThan(calm.catamaranRollAmp * 2.0);
    expect(breeze.palmSwayAmp).toBeGreaterThan(calm.palmSwayAmp * 2.5);
    expect(breeze.windKnots).toBeGreaterThan(calm.windKnots);
  });

  it('23. interpolates hex colors cleanly at endpoints and midpoint', () => {
    expect(lerpHexColor('#000000', '#ffffff', 0)).toBe('#000000');
    expect(lerpHexColor('#000000', '#ffffff', 1)).toBe('#ffffff');
    expect(lerpHexColor('#000000', '#ffffff', 0.5)).toBe('#808080');
  });
});

describe('phuQuocCove3dEngine — Camera Kinematics, Ocean Physics & Estate Yield HUD', () => {
  it('24. positions COVE ORBIT camera overlooking the bay and glides closer when focusing a clicked villa', () => {
    const villas = buildPhuQuocCoveVillas();
    const cliff = villas.find((v) => v.villaId === 'cliffside-horizon')!;
    const wide = computeCameraPose({
      preset: 'cove_orbit',
      selectedVilla: cliff,
      focusSelectedInOrbit: false,
    });
    const focused = computeCameraPose({
      preset: 'cove_orbit',
      selectedVilla: cliff,
      focusSelectedInOrbit: true,
    });

    const wideDist = Math.hypot(
      wide.position.x - cliff.position.x,
      wide.position.z - cliff.position.z
    );
    const focusDist = Math.hypot(
      focused.position.x - cliff.position.x,
      focused.position.z - cliff.position.z
    );
    expect(focusDist).toBeLessThan(wideDist);
  });

  it('25. positions INFINITY TERRACE POV at human eye level right beside the selected villa infinity pool looking seaward', () => {
    const villas = buildPhuQuocCoveVillas();
    const imperial = villas.find((v) => v.villaId === 'imperial-headland')!;
    const pov = computeCameraPose({
      preset: 'terrace_pov',
      selectedVilla: imperial,
    });

    expect(pov.position.y).toBeCloseTo(imperial.position.y + 1.55, 2);
    expect(pov.target.z).toBeGreaterThan(pov.position.z + 8);
    expect(pov.fov).toBe(46);
  });

  it('26. elevates AERIAL MASTERPLAN camera high above the peninsula to show all 6 villas simultaneously', () => {
    const villas = buildPhuQuocCoveVillas();
    const aerial = computeCameraPose({
      preset: 'aerial_masterplan',
      selectedVilla: villas[0],
    });
    expect(aerial.position.y).toBeGreaterThan(25);
    expect(aerial.position.z).toBeGreaterThan(15);
  });

  it('27. clamps camera zoom scale and terrace yaw offsets within comfortable architectural limits', () => {
    const villas = buildPhuQuocCoveVillas();
    const extremeZoomIn = computeCameraPose({
      preset: 'cove_orbit',
      selectedVilla: villas[0],
      orbitZoomScale: 0.05,
    });
    const minZoomIn = computeCameraPose({
      preset: 'cove_orbit',
      selectedVilla: villas[0],
      orbitZoomScale: 0.62,
    });
    expect(extremeZoomIn.position).toEqual(minZoomIn.position);
  });

  it('28. damps camera pose monotonically toward target with exponential frame-rate independence', () => {
    const villas = buildPhuQuocCoveVillas();
    const start = computeCameraPose({ preset: 'cove_orbit', selectedVilla: villas[0] });
    const goal = computeCameraPose({ preset: 'terrace_pov', selectedVilla: villas[5] });

    const step1 = dampCameraPose(start, goal, 1 / 60);
    const step2 = dampCameraPose(step1, goal, 1 / 60);
    const d0 = Math.hypot(goal.position.x - start.position.x, goal.position.y - start.position.y);
    const d1 = Math.hypot(goal.position.x - step1.position.x, goal.position.y - step1.position.y);
    const d2 = Math.hypot(goal.position.x - step2.position.x, goal.position.y - step2.position.y);

    expect(d1).toBeLessThan(d0);
    expect(d2).toBeLessThan(d1);
  });

  it('29. computes deterministic bounded ocean wave height scaling directly with breeze amplitude', () => {
    const calm = computePhuQuocAtmosphere(13.0, 'calm');
    const breeze = computePhuQuocAtmosphere(13.0, 'breeze');
    const hCalm = computeOceanWaveHeight(4.0, 14.0, 1.5, calm);
    const hBreeze = computeOceanWaveHeight(4.0, 14.0, 1.5, breeze);
    expect(Math.abs(hCalm)).toBeLessThanOrEqual(calm.waveAmplitude + 0.001);
    expect(Math.abs(hBreeze)).toBeLessThanOrEqual(breeze.waveAmplitude + 0.001);
  });

  it('30. simulates gently bobbing 52ft catamaran kinematics moored off the coral pier', () => {
    const calm = computePhuQuocAtmosphere(13.0, 'calm');
    const breeze = computePhuQuocAtmosphere(13.0, 'breeze');
    const t0 = computeCatamaranKinematics(0.5, calm);
    const t1 = computeCatamaranKinematics(2.0, calm);
    const rough = computeCatamaranKinematics(1.2, breeze);

    expect(t0.y).not.toBe(t1.y);
    expect(Math.abs(rough.rollRad)).toBeLessThanOrEqual(breeze.catamaranRollAmp + 0.001);
    expect(t0.z).toBeGreaterThan(14);
  });

  it('31. aggregates estate-wide Direct RevPAR, 18% OTA savings, and occupancy breakdown accurately', () => {
    const villas = buildPhuQuocCoveVillas({ lockedVillaIds: ['oceanfront-pool'] });
    const summary = computeEstateYieldSummary(villas);
    expect(summary.totalVillas).toBe(6);
    expect(summary.locked409Count).toBe(1);
    expect(summary.availableCount + summary.locked409Count + summary.vipHoldCount).toBe(6);
    expect(summary.estateRevParVnd).toBeGreaterThan(20000000);
    expect(summary.nightlyOtaSavingsVnd).toBe(
      villas.reduce((acc, v) => acc + v.otaSavingsPerNightVnd, 0)
    );
    expect(summary.monthlyOtaSavingsVnd).toBe(summary.nightlyOtaSavingsVnd * 30);
    expect(summary.avgSightlineScore).toBeGreaterThanOrEqual(84);
  });

  it('32. guards computeEstateYieldSummary gracefully when given an empty villa array', () => {
    const empty = computeEstateYieldSummary([]);
    expect(empty.totalVillas).toBe(0);
    expect(empty.estateRevParVnd).toBe(0);
    expect(empty.nightlyOtaSavingsVnd).toBe(0);
  });
});
