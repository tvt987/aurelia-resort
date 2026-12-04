import type { SkylineAabbObstacle, Vec3Tuple } from '../graphics/spatialToolsOverlay';
import type { VillaCadRoom, VillaHoldStatus, VillaInventoryItem } from '../types/resortContract';
import { computeTerrainHeight } from '../engines/phuQuocCove3dEngine';
import type { VillaViewType } from '../engines/catalog';

/**
 * Exact scaled CAD room floorplans for each of the 6 architectural typologies.
 * Mathematical invariant enforced in BOTH Vitest and .NET 10 xUnit via golden_vectors.json:
 *   |sum(rooms.areaSqm) - villa.areaSqm| < 0.05 m²
 */
function buildOceanfrontRooms(): readonly VillaCadRoom[] {
  // Plan 20.0m x 12.0m = 240.0 m² (118 m² indoor + 122 m² outdoor/pool)
  return [
    { id: 'pool', nameEn: '12m Saltwater Infinity Pool', nameVi: 'Hồ Bơi Vô Cực Nước Mặn 12m', zone: 'pool', x: 0, y: 0, w: 12, h: 4, areaSqm: 48, furnitureKind: 'pool' },
    { id: 'sunken-deck', nameEn: 'Coral Cove Sunken Daybed', nameVi: 'Sân Tắm Nắng Âm Sàn', zone: 'outdoor', x: 12, y: 0, w: 8, h: 4, areaSqm: 32, furnitureKind: 'terrace' },
    { id: 'sun-terrace', nameEn: 'Travertine Poolside Deck', nameVi: 'Sàn Đá Vôi Ven Hồ', zone: 'outdoor', x: 0, y: 4, w: 20, h: 2.1, areaSqm: 42, furnitureKind: 'terrace' },
    { id: 'master', nameEn: 'Oceanfront King Pavilion', nameVi: 'Phòng Master King Hướng Biển', zone: 'indoor', x: 0, y: 6.1, w: 9.5, h: 5.9, areaSqm: 56.05, furnitureKind: 'master-bed' },
    { id: 'salon', nameEn: 'Indochine Teak Salon', nameVi: 'Phòng Khách Gỗ Tếch', zone: 'indoor', x: 9.5, y: 6.1, w: 5.5, h: 5.9, areaSqm: 32.45, furnitureKind: 'salon' },
    { id: 'bath-spa', nameEn: 'Limestone Rain Bath & Tub', nameVi: 'Phòng Tắm Đá Nguyên Khối', zone: 'indoor', x: 15, y: 6.1, w: 5, h: 5.9, areaSqm: 29.5, furnitureKind: 'bath-spa' },
  ];
}

function buildCliffsideRooms(): readonly VillaCadRoom[] {
  // Plan 21.2m x 12.5m = 265.0 m² (126 m² indoor + 139 m² outdoor/pool)
  return [
    { id: 'pool', nameEn: '11m Cantilevered Glass-Rim Pool', nameVi: 'Hồ Bơi Tràn Kính Treo 11m', zone: 'pool', x: 0, y: 0, w: 11, h: 4.5, areaSqm: 49.5, furnitureKind: 'pool' },
    { id: 'observatory', nameEn: 'Sunset Horizon Dining Loggia', nameVi: 'Hiên Ẩm Thực Hoàng Hôn', zone: 'outdoor', x: 11, y: 0, w: 10.2, h: 4.5, areaSqm: 45.9, furnitureKind: 'dining-sala' },
    { id: 'sun-terrace', nameEn: 'Basalt Cliffside Terrace', nameVi: 'Sân Hiên Vách Đá Bazan', zone: 'outdoor', x: 0, y: 4.5, w: 21.2, h: 2.0566, areaSqm: 43.6, furnitureKind: 'terrace' },
    { id: 'master', nameEn: 'Panoramic Horizon King Suite', nameVi: 'Suite Master Toàn Cảnh Biển', zone: 'indoor', x: 0, y: 6.5566, w: 10.2, h: 5.9434, areaSqm: 60.62, furnitureKind: 'master-bed' },
    { id: 'salon', nameEn: 'Cantilevered Twilight Lounge', nameVi: 'Phòng Trà Đón Hoàng Hôn', zone: 'indoor', x: 10.2, y: 6.5566, w: 6, h: 5.9434, areaSqm: 35.66, furnitureKind: 'salon' },
    { id: 'bath-spa', nameEn: 'Cliff-View Stone Bath Sanctuary', nameVi: 'Bồn Tắm Đá Hướng Vách Đá', zone: 'indoor', x: 16.2, y: 6.5566, w: 5, h: 5.9434, areaSqm: 29.72, furnitureKind: 'bath-spa' },
  ];
}

function buildLagoonRooms(): readonly VillaCadRoom[] {
  // Plan 18.5m x 10.0m = 185.0 m² (96 m² indoor + 89 m² outdoor/pool)
  return [
    { id: 'pool', nameEn: '9m Mineral Plunge Pool', nameVi: 'Hồ Bơi Lọc Khoáng 9m', zone: 'pool', x: 0, y: 0, w: 9, h: 3.8, areaSqm: 34.2, furnitureKind: 'pool' },
    { id: 'tea-sala', nameEn: 'Frangipani Tea & Lotus Deck', nameVi: 'Chòi Trà Đạo & Hồ Sen', zone: 'outdoor', x: 9, y: 0, w: 9.5, h: 3.8, areaSqm: 36.1, furnitureKind: 'dining-sala' },
    { id: 'courtyard', nameEn: 'Limestone Botanical Walk', nameVi: 'Sân Vườn Đá Vôi Kín Đáo', zone: 'outdoor', x: 0, y: 3.8, w: 18.5, h: 1.0108, areaSqm: 18.7, furnitureKind: 'terrace' },
    { id: 'master', nameEn: 'Garden Sanctuary King Suite', nameVi: 'Phòng Ngủ Vườn Nhiệt Đới', zone: 'indoor', x: 0, y: 4.8108, w: 9.2, h: 5.1892, areaSqm: 47.74, furnitureKind: 'master-bed' },
    { id: 'salon', nameEn: 'Botanical Reading Lounge', nameVi: 'Phòng Đọc Sách & Trà', zone: 'indoor', x: 9.2, y: 4.8108, w: 4.8, h: 5.1892, areaSqm: 24.91, furnitureKind: 'salon' },
    { id: 'bath-spa', nameEn: 'Outdoor Herbal Rain Bath', nameVi: 'Phòng Tắm Thảo Mộc', zone: 'indoor', x: 14, y: 4.8108, w: 4.5, h: 5.1892, areaSqm: 23.35, furnitureKind: 'bath-spa' },
  ];
}

function buildTwoBedRooms(): readonly VillaCadRoom[] {
  // Plan 25.0m x 15.2m = 380.0 m² (192 m² indoor + 188 m² outdoor/pool)
  return [
    { id: 'pool', nameEn: '16m Beachfront Infinity Lap Pool', nameVi: 'Hồ Bơi Vô Cực 16m Sát Biển', zone: 'pool', x: 0, y: 0, w: 16, h: 4.5, areaSqm: 72, furnitureKind: 'pool' },
    { id: 'firepit-sala', nameEn: 'Sand Firepit & Dining Sala', nameVi: 'Bếp Lửa Cát Trắng & Bàn Tiệc', zone: 'outdoor', x: 16, y: 0, w: 9, h: 4.5, areaSqm: 40.5, furnitureKind: 'dining-sala' },
    { id: 'sun-terrace', nameEn: 'Twin-Wing Travertine Promenade', nameVi: 'Hành Lang Đá Vôi Hướng Vịnh', zone: 'outdoor', x: 0, y: 4.5, w: 25, h: 3.02, areaSqm: 75.5, furnitureKind: 'terrace' },
    { id: 'master-west', nameEn: 'West Master King Pavilion', nameVi: 'Phòng Master Tây Hướng Hoàng Hôn', zone: 'indoor', x: 0, y: 7.52, w: 8.5, h: 7.68, areaSqm: 65.28, furnitureKind: 'master-bed' },
    { id: 'salon', nameEn: 'Central Oceanfront Grand Salon', nameVi: 'Đại Sảnh Trung Tâm Hướng Biển', zone: 'indoor', x: 8.5, y: 7.52, w: 8, h: 7.68, areaSqm: 61.44, furnitureKind: 'salon' },
    { id: 'master-east', nameEn: 'East Ocean Guest Pavilion', nameVi: 'Phòng Master Đông Khép Kín', zone: 'indoor', x: 16.5, y: 7.52, w: 8.5, h: 7.68, areaSqm: 65.28, furnitureKind: 'guest-bed' },
  ];
}

function buildThreeBedRooms(): readonly VillaCadRoom[] {
  // Plan 30.0m x 18.0m = 540.0 m² (280 m² indoor + 260 m² outdoor/pool)
  return [
    { id: 'pool', nameEn: '18m Promontory Infinity Pool', nameVi: 'Hồ Bơi Mũi Bán Đảo 18m', zone: 'pool', x: 0, y: 0, w: 18, h: 5, areaSqm: 90, furnitureKind: 'pool' },
    { id: 'chef-terrace', nameEn: 'Alfresco Chef Dining Loggia', nameVi: 'Hiên Tiệc Bếp Trưởng Riêng', zone: 'outdoor', x: 18, y: 0, w: 12, h: 5, areaSqm: 60, furnitureKind: 'dining-sala' },
    { id: 'sun-terrace', nameEn: '180° Horizon Promenade Deck', nameVi: 'Sàn Ngắm Biển 180°', zone: 'outdoor', x: 0, y: 5, w: 30, h: 3.6667, areaSqm: 110, furnitureKind: 'terrace' },
    { id: 'master-1', nameEn: 'Headland Master Suite 01', nameVi: 'Phòng Master Mũi Đá 01', zone: 'indoor', x: 0, y: 8.6667, w: 8.5, h: 9.3333, areaSqm: 79.33, furnitureKind: 'master-bed' },
    { id: 'salon', nameEn: 'Grand Teak Living & Pantry', nameVi: 'Phòng Khách Lớn & Bếp Quản Gia', zone: 'indoor', x: 8.5, y: 8.6667, w: 8, h: 9.3333, areaSqm: 74.67, furnitureKind: 'salon' },
    { id: 'suite-2', nameEn: 'Peninsula En-Suite 02', nameVi: 'Phòng Suite Bán Đảo 02', zone: 'indoor', x: 16.5, y: 8.6667, w: 6.75, h: 9.3333, areaSqm: 63, furnitureKind: 'guest-bed' },
    { id: 'suite-3', nameEn: 'Peninsula En-Suite 03', nameVi: 'Phòng Suite Bán Đảo 03', zone: 'indoor', x: 23.25, y: 8.6667, w: 6.75, h: 9.3333, areaSqm: 63, furnitureKind: 'guest-bed' },
  ];
}

function buildImperialRooms(): readonly VillaCadRoom[] {
  // Plan 36.0m x 22.7778m = 820.0 m² (440 m² indoor + 380 m² outdoor/pool)
  return [
    { id: 'pool', nameEn: '22m Cliff-Edge Horizon Pool', nameVi: 'Hồ Bơi Đỉnh Vách Đá 22m', zone: 'pool', x: 0, y: 0, w: 22, h: 5.5, areaSqm: 121, furnitureKind: 'pool' },
    { id: 'amphitheater', nameEn: 'Grand Sunset Amphitheater', nameVi: 'Đài Hoàng Hôn Hoàng Gia', zone: 'outdoor', x: 22, y: 0, w: 14, h: 5.5, areaSqm: 77, furnitureKind: 'dining-sala' },
    { id: 'sun-terrace', nameEn: '270° Imperial Limestone Deck', nameVi: 'Sân Đá Vôi Hoàng Gia 270°', zone: 'outdoor', x: 0, y: 5.5, w: 36, h: 5.0556, areaSqm: 182, furnitureKind: 'terrace' },
    { id: 'master-crown', nameEn: 'Imperial Master Pavilion', nameVi: 'Dinh Thự Master Hoàng Gia', zone: 'indoor', x: 0, y: 10.5556, w: 10, h: 12.2222, areaSqm: 122.22, furnitureKind: 'master-bed' },
    { id: 'salon', nameEn: 'Sovereign Gallery & Dining', nameVi: 'Đại Sảnh Nghệ Thuật & Ẩm Thực', zone: 'indoor', x: 10, y: 10.5556, w: 9, h: 12.2222, areaSqm: 110, furnitureKind: 'salon' },
    { id: 'guest-wings', nameEn: '3× Cliffside En-Suite Wings', nameVi: '3 Phân Khu Suite Vách Đá', zone: 'indoor', x: 19, y: 10.5556, w: 10.5, h: 12.2222, areaSqm: 128.33, furnitureKind: 'guest-bed' },
    { id: 'cellar-spa', nameEn: '180-Bottle Cellar & Private Spa', nameVi: 'Hầm Rượu 180 Chai & Spa Riêng', zone: 'indoor', x: 29.5, y: 10.5556, w: 6.5, h: 12.2222, areaSqm: 79.45, furnitureKind: 'cellar' },
  ];
}

interface RawVillaSpec {
  readonly code: string;
  readonly id: string;
  readonly categoryId: string;
  readonly backendUnitCode: string;
  readonly nameEn: string;
  readonly nameVi: string;
  readonly clusterEn: string;
  readonly clusterVi: string;
  readonly viewType: VillaViewType;
  readonly bedrooms: number;
  readonly areaSqm: number;
  readonly indoorSqm: number;
  readonly outdoorSqm: number;
  readonly poolLengthM: number;
  readonly poolWidthM: number;
  readonly elevationM: number;
  readonly sunsetAzimuthDeg: number;
  readonly sunsetBearingLabel: string;
  readonly directSunset: boolean;
  readonly sunsetExposureScore: number;
  readonly privacyIndex: number;
  readonly oceanSightlineScore: number;
  readonly baseRateVnd: number;
  readonly baseOccupancy: number;
  readonly maxAdults: number;
  readonly maxGuests: number;
  readonly extraGuestFeeVnd: number;
  readonly defaultStatus: VillaHoldStatus;
  readonly x: number;
  readonly z: number;
  readonly yawDeg: number;
  readonly plinthBoostY: number;
  readonly pavilionDims: { width: number; depth: number; height: number; wings: number };
  readonly planWidthM: number;
  readonly planDepthM: number;
  readonly rooms: readonly VillaCadRoom[];
}

const RAW_18_SPECS: readonly RawVillaSpec[] = [
  // --- Oceanfront Infinity Pool Villas (V-01 .. V-03) ---
  {
    code: 'V-01', id: 'aur-v01', categoryId: 'oceanfront-pool', backendUnitCode: 'V-01-U1',
    nameEn: 'Coral Cove Prime Pool Villa', nameVi: 'Biệt Thự Hồ Bơi Vịnh San Hô 01',
    clusterEn: 'Bai Kem Shoreline', clusterVi: 'Bờ Cát Bãi Kem',
    viewType: 'oceanfront', bedrooms: 1, areaSqm: 240, indoorSqm: 118, outdoorSqm: 122,
    poolLengthM: 12, poolWidthM: 4.0, elevationM: 4, sunsetAzimuthDeg: 268, sunsetBearingLabel: '268° WSW',
    directSunset: true, sunsetExposureScore: 92, privacyIndex: 84, oceanSightlineScore: 91,
    baseRateVnd: 21800000, baseOccupancy: 2, maxAdults: 3, maxGuests: 4, extraGuestFeeVnd: 3200000,
    defaultStatus: 'AVAILABLE', x: -5.4, z: 2.2, yawDeg: 14, plinthBoostY: 0.45,
    pavilionDims: { width: 3.4, depth: 2.35, height: 1.4, wings: 1 },
    planWidthM: 20.0, planDepthM: 12.0, rooms: buildOceanfrontRooms(),
  },
  {
    code: 'V-02', id: 'aur-v02', categoryId: 'oceanfront-pool', backendUnitCode: 'V-01-U2',
    nameEn: 'White Sand Threshold Pool Villa', nameVi: 'Biệt Thự Chạm Cát Trắng 02',
    clusterEn: 'Bai Kem Shoreline', clusterVi: 'Bờ Cát Bãi Kem',
    viewType: 'oceanfront', bedrooms: 1, areaSqm: 240, indoorSqm: 118, outdoorSqm: 122,
    poolLengthM: 12, poolWidthM: 4.0, elevationM: 4, sunsetAzimuthDeg: 265, sunsetBearingLabel: '265° WSW',
    directSunset: true, sunsetExposureScore: 90, privacyIndex: 82, oceanSightlineScore: 89,
    baseRateVnd: 21800000, baseOccupancy: 2, maxAdults: 3, maxGuests: 4, extraGuestFeeVnd: 3200000,
    defaultStatus: 'AVAILABLE', x: 0.4, z: 1.5, yawDeg: 2, plinthBoostY: 0.45,
    pavilionDims: { width: 3.4, depth: 2.35, height: 1.4, wings: 1 },
    planWidthM: 20.0, planDepthM: 12.0, rooms: buildOceanfrontRooms(),
  },
  {
    code: 'V-03', id: 'aur-v03', categoryId: 'oceanfront-pool', backendUnitCode: 'V-01-U3',
    nameEn: 'Crescent Reef Infinity Villa', nameVi: 'Biệt Thự Vòng Cung Rạn San Hô 03',
    clusterEn: 'East Coral Cove', clusterVi: 'Đông Vịnh San Hô',
    viewType: 'oceanfront', bedrooms: 1, areaSqm: 240, indoorSqm: 118, outdoorSqm: 122,
    poolLengthM: 12, poolWidthM: 4.0, elevationM: 5, sunsetAzimuthDeg: 262, sunsetBearingLabel: '262° WSW',
    directSunset: true, sunsetExposureScore: 88, privacyIndex: 85, oceanSightlineScore: 88,
    baseRateVnd: 22400000, baseOccupancy: 2, maxAdults: 3, maxGuests: 4, extraGuestFeeVnd: 3200000,
    defaultStatus: 'AVAILABLE', x: 6.2, z: 2.4, yawDeg: -12, plinthBoostY: 0.48,
    pavilionDims: { width: 3.4, depth: 2.35, height: 1.4, wings: 1 },
    planWidthM: 20.0, planDepthM: 12.0, rooms: buildOceanfrontRooms(),
  },

  // --- Cliffside Sunset Horizon Suites (V-04 .. V-07) ---
  {
    code: 'V-04', id: 'aur-v04', categoryId: 'cliffside-horizon', backendUnitCode: 'V-02-U1',
    nameEn: 'West Basalt Cantilever Suite', nameVi: 'Suite Vách Đá Bazan Treo 04',
    clusterEn: 'Sunset Promontory', clusterVi: 'Mũi Đá Hoàng Hôn',
    viewType: 'cliffside', bedrooms: 1, areaSqm: 265, indoorSqm: 126, outdoorSqm: 139,
    poolLengthM: 11, poolWidthM: 4.5, elevationM: 22, sunsetAzimuthDeg: 274, sunsetBearingLabel: '274° W',
    directSunset: true, sunsetExposureScore: 97, privacyIndex: 93, oceanSightlineScore: 95,
    baseRateVnd: 24500000, baseOccupancy: 2, maxAdults: 2, maxGuests: 3, extraGuestFeeVnd: 3500000,
    defaultStatus: 'AVAILABLE', x: -12.8, z: 3.4, yawDeg: 34, plinthBoostY: 0.72,
    pavilionDims: { width: 3.6, depth: 2.45, height: 1.45, wings: 1 },
    planWidthM: 21.2, planDepthM: 12.5, rooms: buildCliffsideRooms(),
  },
  {
    code: 'V-05', id: 'aur-v05', categoryId: 'cliffside-horizon', backendUnitCode: 'V-02-U2',
    nameEn: 'Horizon Glass-Rim Cliff Suite', nameVi: 'Suite Hồ Bơi Kính Vách Đá 05',
    clusterEn: 'Sunset Promontory', clusterVi: 'Mũi Đá Hoàng Hôn',
    viewType: 'cliffside', bedrooms: 1, areaSqm: 265, indoorSqm: 126, outdoorSqm: 139,
    poolLengthM: 11, poolWidthM: 4.5, elevationM: 26, sunsetAzimuthDeg: 276, sunsetBearingLabel: '276° W',
    directSunset: true, sunsetExposureScore: 98, privacyIndex: 95, oceanSightlineScore: 96,
    baseRateVnd: 25600000, baseOccupancy: 2, maxAdults: 2, maxGuests: 3, extraGuestFeeVnd: 3500000,
    defaultStatus: 'AVAILABLE', x: -18.8, z: 1.4, yawDeg: 42, plinthBoostY: 0.65,
    pavilionDims: { width: 3.6, depth: 2.45, height: 1.45, wings: 1 },
    planWidthM: 21.2, planDepthM: 12.5, rooms: buildCliffsideRooms(),
  },
  {
    code: 'V-06', id: 'aur-v06', categoryId: 'cliffside-horizon', backendUnitCode: 'V-02-U1',
    nameEn: 'Amber Escarpment Cliff Suite', nameVi: 'Suite Vách Đá Hổ Phách 06',
    clusterEn: 'Sunset Promontory', clusterVi: 'Mũi Đá Hoàng Hôn',
    viewType: 'cliffside', bedrooms: 1, areaSqm: 265, indoorSqm: 126, outdoorSqm: 139,
    poolLengthM: 11, poolWidthM: 4.5, elevationM: 24, sunsetAzimuthDeg: 272, sunsetBearingLabel: '272° W',
    directSunset: true, sunsetExposureScore: 96, privacyIndex: 92, oceanSightlineScore: 94,
    baseRateVnd: 24500000, baseOccupancy: 2, maxAdults: 2, maxGuests: 3, extraGuestFeeVnd: 3500000,
    defaultStatus: 'AVAILABLE', x: -10.2, z: -1.8, yawDeg: 26, plinthBoostY: 0.65,
    pavilionDims: { width: 3.6, depth: 2.45, height: 1.45, wings: 1 },
    planWidthM: 21.2, planDepthM: 12.5, rooms: buildCliffsideRooms(),
  },
  {
    code: 'V-07', id: 'aur-v07', categoryId: 'cliffside-horizon', backendUnitCode: 'V-02-U2',
    nameEn: 'Twilight Ledge Observatory Suite', nameVi: 'Suite Đài Hoàng Hôn Bazan 07',
    clusterEn: 'Outer West Point', clusterVi: 'Cực Tây Mũi Đá',
    viewType: 'cliffside', bedrooms: 1, areaSqm: 265, indoorSqm: 126, outdoorSqm: 139,
    poolLengthM: 11, poolWidthM: 4.5, elevationM: 28, sunsetAzimuthDeg: 279, sunsetBearingLabel: '279° WNW',
    directSunset: true, sunsetExposureScore: 99, privacyIndex: 96, oceanSightlineScore: 97,
    baseRateVnd: 26800000, baseOccupancy: 2, maxAdults: 2, maxGuests: 3, extraGuestFeeVnd: 3500000,
    defaultStatus: 'VIP_RESERVED', x: -22.2, z: -3.2, yawDeg: 46, plinthBoostY: 0.62,
    pavilionDims: { width: 3.6, depth: 2.45, height: 1.45, wings: 1 },
    planWidthM: 21.2, planDepthM: 12.5, rooms: buildCliffsideRooms(),
  },

  // --- Lagoon Botanical Pool Villas (V-08 .. V-11) ---
  {
    code: 'V-08', id: 'aur-v08', categoryId: 'lagoon-garden', backendUnitCode: 'V-03-U1',
    nameEn: 'Frangipani Courtyard Pool Villa', nameVi: 'Biệt Thự Sân Vườn Sứ Trắng 08',
    clusterEn: 'Botanical Lotus Basin', clusterVi: 'Vườn Thực Vật & Hồ Sen',
    viewType: 'lagoon', bedrooms: 1, areaSqm: 185, indoorSqm: 96, outdoorSqm: 89,
    poolLengthM: 9, poolWidthM: 3.8, elevationM: 8, sunsetAzimuthDeg: 252, sunsetBearingLabel: '252° WSW',
    directSunset: false, sunsetExposureScore: 74, privacyIndex: 91, oceanSightlineScore: 76,
    baseRateVnd: 14500000, baseOccupancy: 2, maxAdults: 3, maxGuests: 3, extraGuestFeeVnd: 2400000,
    defaultStatus: 'AVAILABLE', x: 11.8, z: 1.6, yawDeg: -24, plinthBoostY: 0.42,
    pavilionDims: { width: 3.05, depth: 2.2, height: 1.32, wings: 1 },
    planWidthM: 18.5, planDepthM: 10.0, rooms: buildLagoonRooms(),
  },
  {
    code: 'V-09', id: 'aur-v09', categoryId: 'lagoon-garden', backendUnitCode: 'V-03-U2',
    nameEn: 'Lotus Basin Wellness Villa', nameVi: 'Biệt Thự Hồ Sen Tĩnh Tâm 09',
    clusterEn: 'Botanical Lotus Basin', clusterVi: 'Vườn Thực Vật & Hồ Sen',
    viewType: 'lagoon', bedrooms: 1, areaSqm: 185, indoorSqm: 96, outdoorSqm: 89,
    poolLengthM: 9, poolWidthM: 3.8, elevationM: 10, sunsetAzimuthDeg: 250, sunsetBearingLabel: '250° WSW',
    directSunset: false, sunsetExposureScore: 72, privacyIndex: 94, oceanSightlineScore: 74,
    baseRateVnd: 14500000, baseOccupancy: 2, maxAdults: 3, maxGuests: 3, extraGuestFeeVnd: 2400000,
    defaultStatus: 'AVAILABLE', x: 16.4, z: -2.2, yawDeg: -32, plinthBoostY: 0.46,
    pavilionDims: { width: 3.05, depth: 2.2, height: 1.32, wings: 1 },
    planWidthM: 18.5, planDepthM: 10.0, rooms: buildLagoonRooms(),
  },
  {
    code: 'V-10', id: 'aur-v10', categoryId: 'lagoon-garden', backendUnitCode: 'V-03-U3',
    nameEn: 'Bamboo Spa Grove Pool Villa', nameVi: 'Biệt Thự Rừng Trúc Spa 10',
    clusterEn: 'Holistic Spa Ridge', clusterVi: 'Đồi Trị Liệu Holistic Spa',
    viewType: 'lagoon', bedrooms: 1, areaSqm: 185, indoorSqm: 96, outdoorSqm: 89,
    poolLengthM: 9, poolWidthM: 3.8, elevationM: 12, sunsetAzimuthDeg: 256, sunsetBearingLabel: '256° WSW',
    directSunset: false, sunsetExposureScore: 76, privacyIndex: 92, oceanSightlineScore: 79,
    baseRateVnd: 15200000, baseOccupancy: 2, maxAdults: 3, maxGuests: 3, extraGuestFeeVnd: 2400000,
    defaultStatus: 'AVAILABLE', x: 10.8, z: -4.8, yawDeg: -18, plinthBoostY: 0.48,
    pavilionDims: { width: 3.05, depth: 2.2, height: 1.32, wings: 1 },
    planWidthM: 18.5, planDepthM: 10.0, rooms: buildLagoonRooms(),
  },
  {
    code: 'V-11', id: 'aur-v11', categoryId: 'lagoon-garden', backendUnitCode: 'V-03-U4',
    nameEn: 'Orchid Cove Garden Villa', nameVi: 'Biệt Thự Vườn Lan Ven Vịnh 11',
    clusterEn: 'East Botanical Point', clusterVi: 'Mũi Thực Vật Đông',
    viewType: 'lagoon', bedrooms: 1, areaSqm: 185, indoorSqm: 96, outdoorSqm: 89,
    poolLengthM: 9, poolWidthM: 3.8, elevationM: 9, sunsetAzimuthDeg: 248, sunsetBearingLabel: '248° WSW',
    directSunset: false, sunsetExposureScore: 70, privacyIndex: 90, oceanSightlineScore: 77,
    baseRateVnd: 14500000, baseOccupancy: 2, maxAdults: 3, maxGuests: 3, extraGuestFeeVnd: 2400000,
    defaultStatus: 'AVAILABLE', x: 17.8, z: 3.2, yawDeg: -36, plinthBoostY: 0.44,
    pavilionDims: { width: 3.05, depth: 2.2, height: 1.32, wings: 1 },
    planWidthM: 18.5, planDepthM: 10.0, rooms: buildLagoonRooms(),
  },

  // --- Two-Bedroom Beachfront Residences (V-12 .. V-14) ---
  {
    code: 'V-12', id: 'aur-v12', categoryId: 'beachfront-two-bed', backendUnitCode: 'V-04-U1',
    nameEn: 'South Crescent 2BR Residence', nameVi: 'Dinh Thự 2PN Vòng Cung Nam 12',
    clusterEn: 'Central Amphitheater', clusterVi: 'Bậc Thang Trung Tâm',
    viewType: 'oceanfront', bedrooms: 2, areaSqm: 380, indoorSqm: 192, outdoorSqm: 188,
    poolLengthM: 16, poolWidthM: 4.5, elevationM: 10, sunsetAzimuthDeg: 266, sunsetBearingLabel: '266° WSW',
    directSunset: true, sunsetExposureScore: 93, privacyIndex: 87, oceanSightlineScore: 92,
    baseRateVnd: 36000000, baseOccupancy: 4, maxAdults: 5, maxGuests: 6, extraGuestFeeVnd: 3800000,
    defaultStatus: 'AVAILABLE', x: -3.2, z: -4.4, yawDeg: 10, plinthBoostY: 0.56,
    pavilionDims: { width: 4.35, depth: 2.6, height: 1.52, wings: 2 },
    planWidthM: 25.0, planDepthM: 15.2, rooms: buildTwoBedRooms(),
  },
  {
    code: 'V-13', id: 'aur-v13', categoryId: 'beachfront-two-bed', backendUnitCode: 'V-04-U2',
    nameEn: 'Palm Cove 2BR Twin Pavilion', nameVi: 'Dinh Thự 2PN Rặng Dừa 13',
    clusterEn: 'Central Amphitheater', clusterVi: 'Bậc Thang Trung Tâm',
    viewType: 'oceanfront', bedrooms: 2, areaSqm: 380, indoorSqm: 192, outdoorSqm: 188,
    poolLengthM: 16, poolWidthM: 4.5, elevationM: 11, sunsetAzimuthDeg: 264, sunsetBearingLabel: '264° WSW',
    directSunset: true, sunsetExposureScore: 91, privacyIndex: 86, oceanSightlineScore: 90,
    baseRateVnd: 36000000, baseOccupancy: 4, maxAdults: 5, maxGuests: 6, extraGuestFeeVnd: 3800000,
    defaultStatus: 'AVAILABLE', x: 4.2, z: -4.6, yawDeg: -8, plinthBoostY: 0.56,
    pavilionDims: { width: 4.35, depth: 2.6, height: 1.52, wings: 2 },
    planWidthM: 25.0, planDepthM: 15.2, rooms: buildTwoBedRooms(),
  },
  {
    code: 'V-14', id: 'aur-v14', categoryId: 'beachfront-two-bed', backendUnitCode: 'V-04-U1',
    nameEn: 'Coral Ridge 2BR Sunset Estate', nameVi: 'Dinh Thự 2PN Đồi San Hô 14',
    clusterEn: 'West Mid-Terrace', clusterVi: 'Bậc Đá Tây Nam',
    viewType: 'cliffside', bedrooms: 2, areaSqm: 380, indoorSqm: 192, outdoorSqm: 188,
    poolLengthM: 16, poolWidthM: 4.5, elevationM: 16, sunsetAzimuthDeg: 270, sunsetBearingLabel: '270° W',
    directSunset: true, sunsetExposureScore: 95, privacyIndex: 90, oceanSightlineScore: 94,
    baseRateVnd: 38200000, baseOccupancy: 4, maxAdults: 5, maxGuests: 6, extraGuestFeeVnd: 3800000,
    defaultStatus: 'AVAILABLE', x: -8.6, z: -7.4, yawDeg: 22, plinthBoostY: 0.65,
    pavilionDims: { width: 4.35, depth: 2.6, height: 1.52, wings: 2 },
    planWidthM: 25.0, planDepthM: 15.2, rooms: buildTwoBedRooms(),
  },

  // --- Three-Bedroom Peninsula Sanctuaries (V-15 .. V-16) ---
  {
    code: 'V-15', id: 'aur-v15', categoryId: 'peninsula-three-bed', backendUnitCode: 'V-05-U1',
    nameEn: 'Mid-Headland 3BR Peninsula Sanctuary', nameVi: 'Thánh Địa 3PN Mũi Bán Đảo 15',
    clusterEn: 'Upper Headland', clusterVi: 'Thượng Đỉnh Bán Đảo',
    viewType: 'cliffside', bedrooms: 3, areaSqm: 540, indoorSqm: 280, outdoorSqm: 260,
    poolLengthM: 18, poolWidthM: 5.0, elevationM: 24, sunsetAzimuthDeg: 273, sunsetBearingLabel: '273° W',
    directSunset: true, sunsetExposureScore: 97, privacyIndex: 95, oceanSightlineScore: 96,
    baseRateVnd: 52000000, baseOccupancy: 6, maxAdults: 7, maxGuests: 8, extraGuestFeeVnd: 4200000,
    defaultStatus: 'AVAILABLE', x: -12.6, z: -11.4, yawDeg: 28, plinthBoostY: 1.45,
    pavilionDims: { width: 4.8, depth: 2.8, height: 1.66, wings: 3 },
    planWidthM: 30.0, planDepthM: 18.0, rooms: buildThreeBedRooms(),
  },
  {
    code: 'V-16', id: 'aur-v16', categoryId: 'peninsula-three-bed', backendUnitCode: 'V-05-U1',
    nameEn: 'Ridge Panorama 3BR Sanctuary', nameVi: 'Thánh Địa 3PN Toàn Cảnh Đồi 16',
    clusterEn: 'North Amphitheater Ridge', clusterVi: 'Sườn Đồi Toàn Cảnh',
    viewType: 'cliffside', bedrooms: 3, areaSqm: 540, indoorSqm: 280, outdoorSqm: 260,
    poolLengthM: 18, poolWidthM: 5.0, elevationM: 21, sunsetAzimuthDeg: 268, sunsetBearingLabel: '268° WSW',
    directSunset: true, sunsetExposureScore: 94, privacyIndex: 93, oceanSightlineScore: 95,
    baseRateVnd: 52000000, baseOccupancy: 6, maxAdults: 7, maxGuests: 8, extraGuestFeeVnd: 4200000,
    defaultStatus: 'AVAILABLE', x: 2.4, z: -10.8, yawDeg: 4, plinthBoostY: 1.15,
    pavilionDims: { width: 4.8, depth: 2.8, height: 1.66, wings: 3 },
    planWidthM: 30.0, planDepthM: 18.0, rooms: buildThreeBedRooms(),
  },

  // --- Aurelia Imperial Headland Estates (V-17 .. V-18) ---
  {
    code: 'V-17', id: 'aur-v17', categoryId: 'imperial-headland', backendUnitCode: 'V-06-U1',
    nameEn: 'Western Crown Imperial 4BR Estate', nameVi: 'Dinh Thự Hoàng Gia 4PN Cực Tây 17',
    clusterEn: 'Imperial Western Crown', clusterVi: 'Đỉnh Hoàng Gia Cực Tây',
    viewType: 'cliffside', bedrooms: 4, areaSqm: 820, indoorSqm: 440, outdoorSqm: 380,
    poolLengthM: 22, poolWidthM: 5.5, elevationM: 34, sunsetAzimuthDeg: 278, sunsetBearingLabel: '278° WNW',
    directSunset: true, sunsetExposureScore: 100, privacyIndex: 99, oceanSightlineScore: 99,
    baseRateVnd: 84000000, baseOccupancy: 8, maxAdults: 10, maxGuests: 12, extraGuestFeeVnd: 4800000,
    defaultStatus: 'AVAILABLE', x: -16.4, z: -5.4, yawDeg: 36, plinthBoostY: 1.55,
    pavilionDims: { width: 5.35, depth: 3.15, height: 1.88, wings: 3 },
    planWidthM: 36.0, planDepthM: 22.78, rooms: buildImperialRooms(),
  },
  {
    code: 'V-18', id: 'aur-v18', categoryId: 'imperial-headland', backendUnitCode: 'V-06-U1',
    nameEn: 'Sovereign Summit 4BR Headland Estate', nameVi: 'Dinh Thự Đỉnh Độc Bản 4PN 18',
    clusterEn: 'Imperial Summit Point', clusterVi: 'Đỉnh Mũi Hoàng Gia',
    viewType: 'cliffside', bedrooms: 4, areaSqm: 820, indoorSqm: 440, outdoorSqm: 380,
    poolLengthM: 22, poolWidthM: 5.5, elevationM: 36, sunsetAzimuthDeg: 275, sunsetBearingLabel: '275° W',
    directSunset: true, sunsetExposureScore: 99, privacyIndex: 98, oceanSightlineScore: 100,
    baseRateVnd: 88000000, baseOccupancy: 8, maxAdults: 10, maxGuests: 12, extraGuestFeeVnd: 4800000,
    defaultStatus: 'VIP_RESERVED', x: -21.2, z: -10.8, yawDeg: 40, plinthBoostY: 2.35,
    pavilionDims: { width: 5.35, depth: 3.15, height: 1.88, wings: 3 },
    planWidthM: 36.0, planDepthM: 22.78, rooms: buildImperialRooms(),
  },
];

export const VILLAS_18: readonly VillaInventoryItem[] = RAW_18_SPECS.map((s) => {
  const groundY = Math.max(0.85, computeTerrainHeight(s.x, s.z));
  const y = Number((groundY + s.plinthBoostY).toFixed(3));
  return {
    id: s.id,
    code: s.code,
    categoryId: s.categoryId,
    backendUnitCode: s.backendUnitCode,
    nameEn: s.nameEn,
    nameVi: s.nameVi,
    clusterEn: s.clusterEn,
    clusterVi: s.clusterVi,
    viewType: s.viewType,
    bedrooms: s.bedrooms,
    areaSqm: s.areaSqm,
    indoorSqm: s.indoorSqm,
    outdoorSqm: s.outdoorSqm,
    poolLengthM: s.poolLengthM,
    poolWidthM: s.poolWidthM,
    elevationM: s.elevationM,
    sunsetAzimuthDeg: s.sunsetAzimuthDeg,
    sunsetBearingLabel: s.sunsetBearingLabel,
    directSunset: s.directSunset,
    sunsetExposureScore: s.sunsetExposureScore,
    privacyIndex: s.privacyIndex,
    oceanSightlineScore: s.oceanSightlineScore,
    baseRateVnd: s.baseRateVnd,
    baseOccupancy: s.baseOccupancy,
    maxAdults: s.maxAdults,
    maxGuests: s.maxGuests,
    extraGuestFeeVnd: s.extraGuestFeeVnd,
    defaultStatus: s.defaultStatus,
    worldPos: [s.x, y, s.z] as const,
    yawDeg: s.yawDeg,
    plinthBoostY: s.plinthBoostY,
    pavilionDims: s.pavilionDims,
    planWidthM: s.planWidthM,
    planDepthM: s.planDepthM,
    rooms: s.rooms,
  };
});

export function getVilla18ByCode(code: string): VillaInventoryItem {
  return (
    VILLAS_18.find((v) => v.code.toUpperCase() === code.toUpperCase()) ??
    VILLAS_18.find((v) => v.id === code) ??
    VILLAS_18[0]
  );
}

export function getFirstVilla18ForCategory(categoryId: string): VillaInventoryItem {
  return VILLAS_18.find((v) => v.categoryId === categoryId) ?? VILLAS_18[0];
}

export interface CoastalLandmarkTarget {
  readonly id: 'ANTHOI_ISLES' | 'SUNSET_POINT' | 'CORAL_JETTY' | 'CATAMARAN_COVE';
  readonly nameEn: string;
  readonly nameVi: string;
  readonly worldPos: Vec3Tuple;
}

export const COASTAL_LANDMARKS: readonly CoastalLandmarkTarget[] = [
  {
    id: 'ANTHOI_ISLES',
    nameEn: 'An Thoi Archipelago Horizon',
    nameVi: 'Quần Đảo An Thới',
    worldPos: [-42, 11.5, 72],
  },
  {
    id: 'SUNSET_POINT',
    nameEn: 'Western Sunset Horizon',
    nameVi: 'Chân Trời Hoàng Hôn Tây',
    worldPos: [-68, 12.0, 18],
  },
  {
    id: 'CORAL_JETTY',
    nameEn: 'Beach Club & Lantern Pier',
    nameVi: 'CLB Biển & Cầu Tàu Đèn Lồng',
    worldPos: [13.5, 4.2, 17.5],
  },
  {
    id: 'CATAMARAN_COVE',
    nameEn: '52ft Catamaran Anchorage',
    nameVi: 'Neo Đậu Du Thuyền 52ft',
    worldPos: [3.2, 5.5, 21.5],
  },
];

/**
 * Shared 3D world-space AABB obstacles (headland ridge, grove promontories,
 * lower villa roofs) used 1:1 by the 3D scene AND evaluateRayAabbSightline().
 */
export const COVE_SIGHTLINE_OBSTACLES: readonly SkylineAabbObstacle[] = [
  {
    id: 'obs-west-basalt-spur',
    name: 'West Basalt Headland Spur',
    min: [-19.5, 0.0, 4.5],
    max: [-14.2, 4.4, 8.6],
  },
  {
    id: 'obs-east-palm-headland',
    name: 'East Frangipani Bluff',
    min: [12.5, 0.0, 4.0],
    max: [19.5, 4.2, 8.2],
  },
  {
    id: 'obs-beach-club-roof',
    name: 'Beach Club Pavilion Canopy',
    min: [10.8, 0.0, 11.2],
    max: [16.2, 3.6, 16.5],
  },
  ...VILLAS_18.map((v) => ({
    id: `obs-villa-${v.code}`,
    name: `${v.code} Pavilion Roof`,
    min: [
      Number((v.worldPos[0] - v.pavilionDims.width * 0.45).toFixed(2)),
      Number(v.worldPos[1].toFixed(2)),
      Number((v.worldPos[2] - v.pavilionDims.depth * 0.45).toFixed(2)),
    ] as Vec3Tuple,
    max: [
      Number((v.worldPos[0] + v.pavilionDims.width * 0.45).toFixed(2)),
      Number((v.worldPos[1] + v.pavilionDims.height + 0.55).toFixed(2)),
      Number((v.worldPos[2] + v.pavilionDims.depth * 0.45).toFixed(2)),
    ] as Vec3Tuple,
  })),
];
