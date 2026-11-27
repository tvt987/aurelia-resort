import { vndToUsd } from './booking';
import { VILLAS, type BilingualText, type VillaCategory } from './catalog';
import type { SavedReservation } from './passAndExport';
import { ESTATE_VILLA_INVENTORY } from './yieldRevenueEngine';

export type VillaOccupancyStatus = 'available' | 'reserved' | 'vip_hold';

export type SolarPhase =
  | 'sunrise'
  | 'morning'
  | 'midday'
  | 'golden_hour'
  | 'sunset'
  | 'twilight'
  | 'starlight';

export const CANONICAL_SUNSET_AZIMUTH_DEG = 258;
export const CANONICAL_SUNSET_AZIMUTH_LABEL = '258° WSW';
export const SUN_SCRUBBER_MIN_MINUTES = 360; // 06:00 Sunrise
export const SUN_SCRUBBER_DEFAULT_MINUTES = 1065; // 17:45 Phu Quoc Sunset
export const SUN_SCRUBBER_MAX_MINUTES = 1230; // 20:30 Starlight

export interface SolarPreset {
  id: 'sunrise' | 'noon' | 'sunset' | 'starlight';
  minutesOfDay: number;
  timeLabel: string;
  label: BilingualText;
}

export const SOLAR_PRESETS: SolarPreset[] = [
  {
    id: 'sunrise',
    minutesOfDay: 360,
    timeLabel: '06:00',
    label: { en: '06:00 Sunrise', vi: '06:00 Bình Minh' },
  },
  {
    id: 'noon',
    minutesOfDay: 720,
    timeLabel: '12:00',
    label: { en: '12:00 Coral Noon', vi: '12:00 Nắng Trưa' },
  },
  {
    id: 'sunset',
    minutesOfDay: 1065,
    timeLabel: '17:45',
    label: { en: '17:45 Phu Quoc Sunset', vi: '17:45 Hoàng Hôn Phú Quốc' },
  },
  {
    id: 'starlight',
    minutesOfDay: 1230,
    timeLabel: '20:30',
    label: { en: '20:30 Starlight', vi: '20:30 Đêm Sao' },
  },
];

export interface EstateVillaSiteNode {
  villaId: string;
  code: 'V-01' | 'V-02' | 'V-03' | 'V-04' | 'V-05' | 'V-06';
  name: BilingualText;
  subtitle: BilingualText;
  zone: BilingualText;
  x: number;
  y: number;
  footprintWidth: number;
  footprintHeight: number;
  footprintAngleDeg: number;
  elevationM: number;
  poolAreaSqm: number;
  poolLengthM: number;
  sunsetAzimuthDeg: number;
  sunsetAzimuthLabel: string;
  directSunset: boolean;
  distanceToBeachM: number;
  occupancyStatus: VillaOccupancyStatus;
  availableUnits: number;
  estateInventoryUnits: number;
  baseRateVnd: number;
  baseRateUsd: number;
  bedrooms: number;
  areaSqm: number;
  maxGuests: number;
  image: string;
  highlights: BilingualText[];
  villa: VillaCategory;
}

export interface EstateLandmarkNode {
  id: string;
  code: string;
  name: BilingualText;
  subtitle: BilingualText;
  zone: BilingualText;
  x: number;
  y: number;
  elevationM: number;
  distanceToBeachM: number;
  sunsetAzimuthLabel: string;
  directSunset: boolean;
  hoursLabel: BilingualText;
  linkedAddOnId: string;
  image: string;
  highlights: BilingualText[];
}

export interface SolarTelemetry {
  minutesOfDay: number;
  timeLabel: string;
  phase: SolarPhase;
  phaseLabel: BilingualText;
  sunElevationDeg: number;
  sunAzimuthDeg: number;
  sunAzimuthLabel: string;
  orbX: number;
  orbY: number;
  shadowDx: number;
  shadowDy: number;
  shadowOpacity: number;
  shadowLengthM: number;
  waterSheenOpacity: number;
  waterSheenAngleDeg: number;
  waterSheenColor: string;
  seaDeepColor: string;
  seaMidColor: string;
  seaShallowColor: string;
  sandTintColor: string;
  landTintColor: string;
  ridgeTintColor: string;
  lanternGlowOpacity: number;
  starfieldOpacity: number;
  atmosphereSummary: BilingualText;
}

interface RawVillaSiteSpec {
  villaId: string;
  code: 'V-01' | 'V-02' | 'V-03' | 'V-04' | 'V-05' | 'V-06';
  x: number;
  y: number;
  footprintWidth: number;
  footprintHeight: number;
  footprintAngleDeg: number;
  poolAreaSqm: number;
  sunsetAzimuthDeg: number;
  sunsetAzimuthLabel: string;
  distanceToBeachM: number;
  defaultStatus: VillaOccupancyStatus;
  zone: BilingualText;
  subtitle: BilingualText;
}

const VILLA_SITE_SPECS: RawVillaSiteSpec[] = [
  {
    villaId: 'oceanfront-pool',
    code: 'V-01',
    x: 342,
    y: 306,
    footprintWidth: 34,
    footprintHeight: 18,
    footprintAngleDeg: 18,
    poolAreaSqm: 48,
    sunsetAzimuthDeg: 258,
    sunsetAzimuthLabel: '258° WSW',
    distanceToBeachM: 12,
    defaultStatus: 'available',
    zone: { en: 'Turquoise Shoreline Cove', vi: 'Vịnh Bờ Biển Ngọc Lam' },
    subtitle: { en: 'Direct Bai Kem Sand Access · 48 m² Pool', vi: 'Chạm Cát Bãi Kem · Hồ Bơi 48 m²' },
  },
  {
    villaId: 'cliffside-horizon',
    code: 'V-02',
    x: 214,
    y: 230,
    footprintWidth: 36,
    footprintHeight: 18,
    footprintAngleDeg: 28,
    poolAreaSqm: 44,
    sunsetAzimuthDeg: 262,
    sunsetAzimuthLabel: '262° WSW',
    distanceToBeachM: 28,
    defaultStatus: 'available',
    zone: { en: 'Infinity Cliffside Escarpment', vi: 'Vách Đá Hoàng Hôn Phía Tây' },
    subtitle: { en: 'Cantilevered Basalt Ledge · +24m ASL', vi: 'Mỏm Đá Bazan Treo · Cao Độ +24m' },
  },
  {
    villaId: 'lagoon-garden',
    code: 'V-03',
    x: 598,
    y: 236,
    footprintWidth: 32,
    footprintHeight: 18,
    footprintAngleDeg: -10,
    poolAreaSqm: 32,
    sunsetAzimuthDeg: 254,
    sunsetAzimuthLabel: '254° WSW',
    distanceToBeachM: 85,
    defaultStatus: 'available',
    zone: { en: 'Lagoon Pavilions & Lotus Basin', vi: 'Phân Khu Vườn Phá & Hồ Sen' },
    subtitle: { en: 'Botanical Courtyard Beside Holistic Spa', vi: 'Sân Vườn Đá Vôi Liền Kề Spa' },
  },
  {
    villaId: 'beachfront-two-bed',
    code: 'V-04',
    x: 478,
    y: 358,
    footprintWidth: 42,
    footprintHeight: 20,
    footprintAngleDeg: 6,
    poolAreaSqm: 72,
    sunsetAzimuthDeg: 258,
    sunsetAzimuthLabel: '258° WSW',
    distanceToBeachM: 10,
    defaultStatus: 'reserved',
    zone: { en: 'South Crescent Beachfront', vi: 'Dải Cát Vòng Cung Phía Nam' },
    subtitle: { en: 'Dual Master Pavilions · 72 m² Infinity Pool', vi: '2 Phòng Master Biển · Hồ Bơi 72 m²' },
  },
  {
    villaId: 'peninsula-three-bed',
    code: 'V-05',
    x: 284,
    y: 148,
    footprintWidth: 44,
    footprintHeight: 22,
    footprintAngleDeg: -12,
    poolAreaSqm: 90,
    sunsetAzimuthDeg: 260,
    sunsetAzimuthLabel: '260° WSW',
    distanceToBeachM: 35,
    defaultStatus: 'vip_hold',
    zone: { en: 'Upper Peninsula Promontory', vi: 'Thượng Đỉnh Mũi Bán Đảo' },
    subtitle: { en: '180° Archipelago Panorama · 90 m² Pool', vi: 'Tầm Nhìn Quần Đảo 180° · Hồ Bơi 90 m²' },
  },
  {
    villaId: 'imperial-headland',
    code: 'V-06',
    x: 138,
    y: 168,
    footprintWidth: 50,
    footprintHeight: 24,
    footprintAngleDeg: 22,
    poolAreaSqm: 121,
    sunsetAzimuthDeg: 258,
    sunsetAzimuthLabel: '258° WSW',
    distanceToBeachM: 42,
    defaultStatus: 'available',
    zone: { en: 'Imperial Western Headland', vi: 'Mũi Đá Hoàng Gia Cực Tây' },
    subtitle: { en: 'Crown 820 m² Estate · 121 m² Cliff Pool', vi: 'Dinh Thự Độc Bản 820 m² · Hồ Bơi 121 m²' },
  },
];

export const ESTATE_LANDMARK_NODES: EstateLandmarkNode[] = [
  {
    id: 'coral-reef-jetty',
    code: 'L-01',
    name: { en: 'Coral Reef Jetty & Sunset Pier', vi: 'Cầu Tàu Rạn San Hô & Bến Du Thuyền' },
    subtitle: { en: 'Private 52ft Catamaran Mooring & Snorkel Deck', vi: 'Bến Du Thuyền 52ft & Sàn Ngắm San Hô' },
    zone: { en: 'An Thoi Coral Reef', vi: 'Rạn San Hô An Thới' },
    x: 424,
    y: 438,
    elevationM: 2,
    distanceToBeachM: 0,
    sunsetAzimuthLabel: '258° WSW',
    directSunset: true,
    hoursLabel: { en: '06:30–22:30 · Yacht 15:30', vi: '06:30–22:30 · Du Thuyền 15:30' },
    linkedAddOnId: 'sunset-yacht',
    image: './images/hero-sanctuary.webp',
    highlights: [
      { en: 'Direct boarding for 52ft Private Sunset Yacht Charter', vi: 'Điểm đón riêng cho Du thuyền 52ft ngắm hoàng hôn' },
      { en: 'Protected turquoise coral garden steps below deck', vi: 'Vườn san hô tự nhiên ngay dưới thềm gỗ tếch' },
    ],
  },
  {
    id: 'holistic-spa-sanctuary',
    code: 'L-02',
    name: { en: 'Holistic Spa Sanctuary', vi: 'Thánh Địa Trị Liệu Holistic Spa' },
    subtitle: { en: 'Overwater Limestone Arches & Hydrotherapy', vi: 'Vòm Đá Vôi Trên Mặt Nước & Thủy Trị Liệu' },
    zone: { en: 'Lotus Lagoon Basin', vi: 'Hồ Sen Tĩnh Lặng' },
    x: 682,
    y: 184,
    elevationM: 10,
    distanceToBeachM: 92,
    sunsetAzimuthLabel: '258° WSW',
    directSunset: false,
    hoursLabel: { en: '09:00–21:00 · 6 Pavilions', vi: '09:00–21:00 · 6 Phòng Trị Liệu' },
    linkedAddOnId: 'couples-spa',
    image: './images/spa-sanctuary.webp',
    highlights: [
      { en: 'Overwater sound-bath domes & volcanic stone therapy', vi: 'Nhà vòm chuông xoay trên nước & trị liệu đá núi lửa' },
      { en: 'Connected by shaded stone walkway to Lagoon Pavilions', vi: 'Kết nối trực tiếp qua lối đá rợp bóng tới khu Vườn Phá' },
    ],
  },
  {
    id: 'private-beach-dining-deck',
    code: 'L-03',
    name: { en: 'Private Beach Dining Deck', vi: 'Sàn Tiệc Tối Bãi Biển Riêng Tư' },
    subtitle: { en: 'Solis Wood-Fired Seafood & Firelight Sand Tables', vi: 'Ẩm Thực Nướng Củi Solis & Bàn Tiệc Ánh Lửa' },
    zone: { en: 'Bai Kem White-Sand Crescent', vi: 'Vòng Cung Cát Trắng Bãi Kem' },
    x: 590,
    y: 344,
    elevationM: 3,
    distanceToBeachM: 4,
    sunsetAzimuthLabel: '258° WSW',
    directSunset: true,
    hoursLabel: { en: '07:00–22:30 · Firelight 18:30', vi: '07:00–22:30 · Tiệc Lửa 18:30' },
    linkedAddOnId: 'beach-firelight',
    image: './images/villa-cliffside.webp',
    highlights: [
      { en: 'Sculpted limestone firelight tables directly on Bai Kem sand', vi: 'Bàn tiệc ánh lửa điêu khắc trực tiếp trên cát trắng Bãi Kem' },
      { en: 'Line-caught An Thoi spiny lobster & 320-label wine cellar', vi: 'Tôm hùm bông An Thới đánh bắt trong ngày & hầm vang 320 nhãn' },
    ],
  },
  {
    id: 'arrival-helipad-pavilion',
    code: 'L-04',
    name: { en: 'Private Helipad & Maybach Arrival Hub', vi: 'Sân Đỗ Trực Thăng & Sảnh Maybach VIP' },
    subtitle: { en: 'Direct Charter Pad & Express QR Buggy Dispatch', vi: 'Bãi Đáp Trực Thăng & Điều Phối Xe Điện QR' },
    zone: { en: 'North Limestone Ridge', vi: 'Đồi Đá Vôi Phía Bắc' },
    x: 786,
    y: 122,
    elevationM: 36,
    distanceToBeachM: 180,
    sunsetAzimuthLabel: '264° WSW',
    directSunset: false,
    hoursLabel: { en: '24/7 VIP Dispatch', vi: 'Điều Phối VIP 24/7' },
    linkedAddOnId: 'airport-limousine',
    image: './images/villa-oceanfront.webp',
    highlights: [
      { en: '25-minute Maybach transfer from Phu Quoc Airport (PQC)', vi: '25 phút đưa đón bằng Maybach từ sân bay Phú Quốc (PQC)' },
      { en: 'Express 21×21 QR check-in completed en route to villa', vi: 'Hoàn tất check-in mã QR 21×21 ngay trên xe điện vào biệt thự' },
    ],
  },
];

export function getEstateVillaNodes(
  reservations: SavedReservation[] = [],
  referenceDateIso?: string
): EstateVillaSiteNode[] {
  const activeReservations = reservations.filter((r) => r.status !== 'cancelled');

  return VILLA_SITE_SPECS.map((spec) => {
    const villa = VILLAS.find((v) => v.id === spec.villaId) ?? VILLAS[0];
    const estateUnits = ESTATE_VILLA_INVENTORY[villa.id] ?? villa.availableUnits;

    // Count overlapping active reservations if a reference date is provided
    const bookedOnDate = referenceDateIso
      ? activeReservations.filter(
          (r) =>
            r.villaId === villa.id &&
            r.checkIn <= referenceDateIso &&
            referenceDateIso < r.checkOut
        ).length
      : 0;

    const remainingUnits = Math.max(0, villa.availableUnits - bookedOnDate);

    let occupancyStatus: VillaOccupancyStatus = spec.defaultStatus;
    if (bookedOnDate > 0 && remainingUnits === 0) {
      occupancyStatus = 'reserved';
    } else if (bookedOnDate > 0 && spec.defaultStatus === 'available') {
      occupancyStatus = remainingUnits <= 1 ? 'reserved' : 'available';
    }

    return {
      villaId: villa.id,
      code: spec.code,
      name: villa.name,
      subtitle: spec.subtitle,
      zone: spec.zone,
      x: spec.x,
      y: spec.y,
      footprintWidth: spec.footprintWidth,
      footprintHeight: spec.footprintHeight,
      footprintAngleDeg: spec.footprintAngleDeg,
      elevationM: villa.elevationM,
      poolAreaSqm: spec.poolAreaSqm,
      poolLengthM: villa.poolLengthM,
      sunsetAzimuthDeg: spec.sunsetAzimuthDeg,
      sunsetAzimuthLabel: spec.sunsetAzimuthLabel,
      directSunset: villa.directSunset,
      distanceToBeachM: spec.distanceToBeachM,
      occupancyStatus,
      availableUnits: remainingUnits,
      estateInventoryUnits: estateUnits,
      baseRateVnd: villa.baseRateVnd,
      baseRateUsd: vndToUsd(villa.baseRateVnd),
      bedrooms: villa.bedrooms,
      areaSqm: villa.areaSqm,
      maxGuests: villa.maxGuests,
      image: villa.image,
      highlights: villa.highlights,
      villa,
    };
  });
}

export function formatMinutesAsClock(minutesOfDay: number): string {
  const clamped = Math.round(
    Math.max(SUN_SCRUBBER_MIN_MINUTES, Math.min(SUN_SCRUBBER_MAX_MINUTES, minutesOfDay))
  );
  const hours = Math.floor(clamped / 60);
  const mins = clamped % 60;
  return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

function compassDirectionForAzimuth(deg: number): string {
  if (deg < 120) return 'ESE';
  if (deg < 155) return 'SE';
  if (deg < 205) return 'S';
  if (deg < 235) return 'SW';
  if (deg < 268) return 'WSW';
  return 'W';
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * Math.max(0, Math.min(1, t));
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

/**
 * Deterministic Phu Quoc (10°02'N, 104°02'E) solar trajectory and shadow vector engine.
 * Maps 06:00 Sunrise (360) -> 12:00 Coral Noon (720) -> 17:45 Phu Quoc Sunset (1065, 258° WSW) -> 20:30 Starlight (1230).
 */
export function computeSolarTelemetry(rawMinutesOfDay: number): SolarTelemetry {
  const minutesOfDay = Math.round(
    Math.max(
      SUN_SCRUBBER_MIN_MINUTES,
      Math.min(SUN_SCRUBBER_MAX_MINUTES, Number.isFinite(rawMinutesOfDay) ? rawMinutesOfDay : SUN_SCRUBBER_DEFAULT_MINUTES)
    )
  );
  const timeLabel = formatMinutesAsClock(minutesOfDay);

  // Daylight span: 06:00 (360) to 17:45 (1065) = 705 minutes
  const daylightSpan = SUN_SCRUBBER_DEFAULT_MINUTES - SUN_SCRUBBER_MIN_MINUTES; // 705
  const dayProgress = Math.max(0, Math.min(1, (minutesOfDay - SUN_SCRUBBER_MIN_MINUTES) / daylightSpan));
  const nightProgress =
    minutesOfDay <= SUN_SCRUBBER_DEFAULT_MINUTES
      ? 0
      : (minutesOfDay - SUN_SCRUBBER_DEFAULT_MINUTES) /
        (SUN_SCRUBBER_MAX_MINUTES - SUN_SCRUBBER_DEFAULT_MINUTES);

  // Solar azimuth: 102° ESE at 06:00 -> 180° S at ~11:52 -> exactly 258° WSW at 17:45 -> 272° W at 20:30
  const sunAzimuthDeg =
    minutesOfDay <= SUN_SCRUBBER_DEFAULT_MINUTES
      ? Math.round(lerp(102, CANONICAL_SUNSET_AZIMUTH_DEG, dayProgress))
      : Math.round(lerp(CANONICAL_SUNSET_AZIMUTH_DEG, 272, nightProgress));
  const sunAzimuthLabel = `${sunAzimuthDeg}° ${compassDirectionForAzimuth(sunAzimuthDeg)}`;

  // Solar elevation: sinusoidal arc peaking at 74° near noon, dipping to 2° at 17:45 sunset, -26° at 20:30 starlight
  const sunElevationDeg =
    minutesOfDay <= SUN_SCRUBBER_DEFAULT_MINUTES
      ? round1(Math.sin(dayProgress * Math.PI) * 72 + 2)
      : round1(lerp(2, -26, nightProgress));

  // Celestial orb travels East (right, x=868) -> Overhead South-Top (x=460, y=58) -> West Horizon (left, x=48, y=276)
  const orbX =
    minutesOfDay <= SUN_SCRUBBER_DEFAULT_MINUTES
      ? round1(lerp(864, 52, dayProgress))
      : round1(lerp(52, 92, nightProgress));
  const orbY =
    minutesOfDay <= SUN_SCRUBBER_DEFAULT_MINUTES
      ? round1(276 - Math.sin(dayProgress * Math.PI) * 218)
      : round1(lerp(276, 86, nightProgress));

  // Architectural shadow vector points opposite the sun!
  // At 06:00 (sun East) -> shadows stretch West (-22, +6)
  // At 12:00 (sun high overhead) -> shadows are compact & crisp (+1, +4)
  // At 17:45 (sun 258° WSW) -> long golden shadows stretch ENE (+24, -7)
  // At 20:30 (starlight) -> subtle moonlit silhouette (+10, +5)
  let shadowDx: number;
  let shadowDy: number;
  let shadowOpacity: number;
  let shadowLengthM: number;

  if (minutesOfDay <= SUN_SCRUBBER_DEFAULT_MINUTES) {
    // Centered around solar noon (dayProgress = 0.5)
    const hourOffset = (dayProgress - 0.5) * 2; // -1 at 06:00, 0 at noon, +1 at 17:45
    shadowDx = round1(hourOffset * 24);
    shadowDy = round1(6 - dayProgress * 13);
    shadowOpacity = round1(0.22 + Math.abs(hourOffset) * 0.24);
    shadowLengthM = round1(3.2 + Math.abs(hourOffset) * 14.8);
  } else {
    shadowDx = round1(lerp(24, 9, nightProgress));
    shadowDy = round1(lerp(-7, 6, nightProgress));
    shadowOpacity = round1(lerp(0.46, 0.22, nightProgress));
    shadowLengthM = round1(lerp(18, 6.5, nightProgress));
  }

  // Phase classification & lighting palette (preserving warm sunlit limestone aesthetic!)
  let phase: SolarPhase;
  let phaseLabel: BilingualText;
  let waterSheenColor: string;
  let waterSheenOpacity: number;
  let seaDeepColor: string;
  let seaMidColor: string;
  let seaShallowColor: string;
  let sandTintColor: string;
  let landTintColor: string;
  let ridgeTintColor: string;
  let atmosphereSummary: BilingualText;

  if (minutesOfDay < 450) {
    phase = 'sunrise';
    phaseLabel = { en: 'Coral Sunrise', vi: 'Bình Minh San Hô' };
    waterSheenColor = '#fde4bd';
    waterSheenOpacity = 0.52;
    seaDeepColor = '#1d4d57';
    seaMidColor = '#2d727c';
    seaShallowColor = '#5ca4a7';
    sandTintColor = '#f4ead8';
    landTintColor = '#e9e0cf';
    ridgeTintColor = '#dbd0bc';
    atmosphereSummary = {
      en: 'Soft coral-rose dawn casting crisp westward silhouettes across Bai Kem cove.',
      vi: 'Ánh bình minh hồng san hô trải bóng mềm hướng Tây ngang vịnh Bãi Kem.',
    };
  } else if (minutesOfDay < 630) {
    phase = 'morning';
    phaseLabel = { en: 'Aegean Morning', vi: 'Nắng Sớm Biển Ngọc' };
    waterSheenColor = '#fff6dc';
    waterSheenOpacity = 0.44;
    seaDeepColor = '#1b5561';
    seaMidColor = '#287a86';
    seaShallowColor = '#56aeb2';
    sandTintColor = '#f5ecd9';
    landTintColor = '#eae2d0';
    ridgeTintColor = '#dcd2be';
    atmosphereSummary = {
      en: 'High-clarity turquoise visibility over the coral reef jetty and limestone terraces.',
      vi: 'Nước biển ngọc lam trong vắt soi rõ rạn san hô và thềm đá vôi ngập nắng.',
    };
  } else if (minutesOfDay < 930) {
    phase = 'midday';
    phaseLabel = { en: 'Sunlit Coral Noon', vi: 'Nắng Trưa Rực Rỡ' };
    waterSheenColor = '#fffdf2';
    waterSheenOpacity = 0.36;
    seaDeepColor = '#185c69';
    seaMidColor = '#248591';
    seaShallowColor = '#4fb7bb';
    sandTintColor = '#f8f1e1';
    landTintColor = '#eee6d6';
    ridgeTintColor = '#e0d6c2';
    atmosphereSummary = {
      en: 'Zenith tropical sun with compact pavilion shadows and radiant turquoise shallows.',
      vi: 'Mặt trời đỉnh điểm chiếu bóng gọn dưới mái hiên và làm sáng rực làn nước ngọc.',
    };
  } else if (minutesOfDay < 1035) {
    phase = 'golden_hour';
    phaseLabel = { en: 'Golden Hour Breeze', vi: 'Giờ Vàng Gió Biển' };
    waterSheenColor = '#f4c77b';
    waterSheenOpacity = 0.58;
    seaDeepColor = '#1c4752';
    seaMidColor = '#2a656f';
    seaShallowColor = '#4e9194';
    sandTintColor = '#f1e3ca';
    landTintColor = '#e4d8c3';
    ridgeTintColor = '#d4c6ae';
    atmosphereSummary = {
      en: 'Warm amber rays grazing the west-facing infinity pools along the 258° WSW axis.',
      vi: 'Tia nắng hổ phách vuốt nhẹ mặt hồ bơi vô cực dọc trục hướng Tây Tây Nam 258°.',
    };
  } else if (minutesOfDay <= 1095) {
    phase = 'sunset';
    phaseLabel = { en: 'Phu Quoc Sunset 258° WSW', vi: 'Hoàng Hôn Phú Quốc 258°' };
    waterSheenColor = '#ec9d5a';
    waterSheenOpacity = 0.72;
    seaDeepColor = '#1c3b4a';
    seaMidColor = '#2a5664';
    seaShallowColor = '#518088';
    sandTintColor = '#ebd8bd';
    landTintColor = '#ded0ba';
    ridgeTintColor = '#ccbea5';
    atmosphereSummary = {
      en: 'Signature 17:45 Bai Kem golden-terracotta horizon with long eastward estate shadows.',
      vi: 'Hoàng hôn cam đất đặc trưng 17:45 tại Bãi Kem với bóng kiến trúc kéo dài hướng Đông.',
    };
  } else if (minutesOfDay < 1155) {
    phase = 'twilight';
    phaseLabel = { en: 'Indigo Twilight', vi: 'Chạng Vạng Biển Đêm' };
    waterSheenColor = '#c89b72';
    waterSheenOpacity = 0.42;
    seaDeepColor = '#132836';
    seaMidColor = '#1d3c4c';
    seaShallowColor = '#325a67';
    sandTintColor = '#bfb19d';
    landTintColor = '#a79e8e';
    ridgeTintColor = '#938b7c';
    atmosphereSummary = {
      en: 'Blue-hour coastal calm as villa pathway lanterns and beach firepits illuminate.',
      vi: 'Khung giờ xanh êm dịu khi đèn lồng lối đi biệt thự và bếp lửa bãi biển thắp sáng.',
    };
  } else {
    phase = 'starlight';
    phaseLabel = { en: 'Starlight Peninsula', vi: 'Đêm Sao Bán Đảo' };
    waterSheenColor = '#9bc6e5';
    waterSheenOpacity = 0.34;
    seaDeepColor = '#0c1c28';
    seaMidColor = '#132d3b';
    seaShallowColor = '#204754';
    sandTintColor = '#665f54';
    landTintColor = '#4a4e47';
    ridgeTintColor = '#3a413b';
    atmosphereSummary = {
      en: 'Tranquil Gulf of Thailand starlight with warm brass villa lanterns and firelight deck.',
      vi: 'Bầu trời sao yên tĩnh trên Vịnh Thái Lan với ánh đèn đồng ấm áp từ các biệt thự.',
    };
  }

  const lanternGlowOpacity =
    minutesOfDay < 1035
      ? 0
      : minutesOfDay <= 1140
        ? round1(lerp(0.18, 0.85, (minutesOfDay - 1035) / 105))
        : round1(lerp(0.85, 0.98, (minutesOfDay - 1140) / 90));

  const starfieldOpacity =
    minutesOfDay < 1110 ? 0 : round1(lerp(0.1, 0.88, (minutesOfDay - 1110) / 120));

  const waterSheenAngleDeg = round1(sunAzimuthDeg - 180);

  return {
    minutesOfDay,
    timeLabel,
    phase,
    phaseLabel,
    sunElevationDeg,
    sunAzimuthDeg,
    sunAzimuthLabel,
    orbX,
    orbY,
    shadowDx,
    shadowDy,
    shadowOpacity,
    shadowLengthM,
    waterSheenOpacity,
    waterSheenAngleDeg,
    waterSheenColor,
    seaDeepColor,
    seaMidColor,
    seaShallowColor,
    sandTintColor,
    landTintColor,
    ridgeTintColor,
    lanternGlowOpacity,
    starfieldOpacity,
    atmosphereSummary,
  };
}
