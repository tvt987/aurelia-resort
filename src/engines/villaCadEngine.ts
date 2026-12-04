import type {
  InteriorAmbiancePreset,
  ResortSeasonId,
  VillaInventoryItem,
} from '../types/resortContract';
import { computePhuQuocSolarState } from './microclimateEngine';

export interface StagingBomLineItem {
  readonly id: string;
  readonly labelEn: string;
  readonly labelVi: string;
  readonly amountVnd: number;
}

export interface InteriorAmbiancePalette {
  readonly preset: InteriorAmbiancePreset;
  readonly nameEn: string;
  readonly nameVi: string;
  readonly subtitleEn: string;
  readonly subtitleVi: string;
  readonly floorHex: string;
  readonly wallHex: string;
  readonly timberHex: string;
  readonly accentHex: string;
  readonly linenHex: string;
  readonly lightingKelvin: number;
  readonly flatFeeVnd: number;
  readonly perBedroomFeeVnd: number;
  readonly items: readonly {
    readonly id: string;
    readonly labelEn: string;
    readonly labelVi: string;
    readonly baseVnd: number;
    readonly perBedroom?: boolean;
  }[];
}

export const INTERIOR_AMBIANCE_PRESETS: Readonly<Record<InteriorAmbiancePreset, InteriorAmbiancePalette>> = {
  'tropical-teak': {
    preset: 'tropical-teak',
    nameEn: 'Tropical Indochine Teak',
    nameVi: 'Gỗ Tếch Đông Dương Nhiệt Đới',
    subtitleEn: 'Hand-oiled Burmese teak soffits, bronze lanterns & raw silk drapery',
    subtitleVi: 'Trần gỗ tếch đánh dầu thủ công, đèn đồng 2700K & rèm lụa thô',
    floorHex: '#6c4d35',
    wallHex: '#e8dec9',
    timberHex: '#4f331f',
    accentHex: '#c89b55',
    linenHex: '#f5efe2',
    lightingKelvin: 2700,
    flatFeeVnd: 0,
    perBedroomFeeVnd: 0,
    items: [
      { id: 'teak-aroma', labelEn: 'Signature Phu Quoc Pepperwood & Sandalwood Diffuser', labelVi: 'Khuếch tán tinh dầu gỗ Đàn Hương & Tiêu Phú Quốc', baseVnd: 0 },
      { id: 'silk-linen', labelEn: '600-Thread-Count Raw Silk & Linen Turndown Suite', labelVi: 'Chăn ga lụa tơ tằm 600TC chuẩn Indochine', baseVnd: 0 },
    ],
  },
  'coastal-travertine': {
    preset: 'coastal-travertine',
    nameEn: 'Sunlit Coastal Travertine',
    nameVi: 'Đá Vôi Biển Ánh Nắng',
    subtitleEn: 'Honed Roman limestone, alabaster floral staging & champagne linen',
    subtitleVi: 'Đá travertine mài mịn, hoa trắng nghệ thuật & linen sắc champagne',
    floorHex: '#ddd4c3',
    wallHex: '#f5f0e6',
    timberHex: '#9c8364',
    accentHex: '#b48a4e',
    linenHex: '#fbf8f2',
    lightingKelvin: 3000,
    flatFeeVnd: 2400000,
    perBedroomFeeVnd: 950000,
    items: [
      { id: 'floral-white', labelEn: 'Bespoke White Orchid & Frangipani Floral Architecture', labelVi: 'Nghệ thuật cắm Lan Trắng & Hoa Sứ toàn biệt thự', baseVnd: 1600000 },
      { id: 'champagne-bar', labelEn: 'Chilled Ruinart Blanc de Blancs & Limestone Ice Vessel', labelVi: 'Rượu Ruinart Blanc de Blancs & khay đá travertine', baseVnd: 800000 },
      { id: 'linen-upgrade', labelEn: 'Italian Frette Coastal Linen Suite Refresh (per bedroom)', labelVi: 'Nâng cấp ga trải giường Frette Ý (mỗi phòng ngủ)', baseVnd: 950000, perBedroom: true },
    ],
  },
  'wellness-sanctuary': {
    preset: 'wellness-sanctuary',
    nameEn: 'Private Wellness Sanctuary',
    nameVi: 'Thánh Địa Trị Liệu Riêng Tư',
    subtitleEn: 'Hinoki cypress bath setup, Tibetan singing bowls & circadian dusk lighting',
    subtitleVi: 'Bồn tắm thảo mộc Hinoki, chuông xoay Tây Tạng & ánh sáng sinh học',
    floorHex: '#a9957a',
    wallHex: '#ebe6db',
    timberHex: '#7d684f',
    accentHex: '#3d7d6e',
    linenHex: '#eff2ec',
    lightingKelvin: 2500,
    flatFeeVnd: 4200000,
    perBedroomFeeVnd: 1200000,
    items: [
      { id: 'hinoki-bath', labelEn: 'In-Villa Volcanic Stone & Lemongrass Herbal Bath Ritual', labelVi: 'Nghi thức bồn tắm đá núi lửa & sả chanh Phú Quốc', baseVnd: 2200000 },
      { id: 'sound-bath', labelEn: 'Private Tibetan Singing Bowl & Breathwork Deck Kit', labelVi: 'Bộ chuông xoay Tây Tạng & thảm thiền hướng vịnh', baseVnd: 2000000 },
      { id: 'circadian-sleep', labelEn: 'Circadian Amber Sleep Lighting & Herbal Pillow Menu (per BR)', labelVi: 'Đèn ngủ sinh học 2500K & thực đơn gối thảo dược (mỗi PN)', baseVnd: 1200000, perBedroom: true },
    ],
  },
};

export interface StagingBomSummary {
  readonly preset: InteriorAmbiancePreset;
  readonly totalVnd: number;
  readonly lines: readonly StagingBomLineItem[];
}

export function computeVillaStagingBom(
  villa: VillaInventoryItem,
  preset: InteriorAmbiancePreset,
): StagingBomSummary {
  const def = INTERIOR_AMBIANCE_PRESETS[preset];
  const lines: StagingBomLineItem[] = def.items.map((item) => ({
    id: item.id,
    labelEn: item.labelEn,
    labelVi: item.labelVi,
    amountVnd: item.perBedroom ? item.baseVnd * villa.bedrooms : item.baseVnd,
  }));
  const totalVnd = lines.reduce((sum, l) => sum + l.amountVnd, 0);
  return { preset, totalVnd, lines };
}

export interface VillaAreaConservationCheck {
  readonly villaCode: string;
  readonly declaredAreaSqm: number;
  readonly sumRoomsSqm: number;
  readonly deltaSqm: number;
  readonly indoorSumSqm: number;
  readonly outdoorAndPoolSumSqm: number;
  readonly conserved: boolean;
}

export function validateVillaAreaConservation(
  villa: VillaInventoryItem,
  maxDeltaSqm = 0.05,
): VillaAreaConservationCheck {
  const sumRoomsSqm = Number(
    villa.rooms.reduce((acc, r) => acc + r.areaSqm, 0).toFixed(2),
  );
  const indoorSumSqm = Number(
    villa.rooms
      .filter((r) => r.zone === 'indoor')
      .reduce((acc, r) => acc + r.areaSqm, 0)
      .toFixed(2),
  );
  const outdoorAndPoolSumSqm = Number(
    villa.rooms
      .filter((r) => r.zone !== 'indoor')
      .reduce((acc, r) => acc + r.areaSqm, 0)
      .toFixed(2),
  );
  const deltaSqm = Number(Math.abs(sumRoomsSqm - villa.areaSqm).toFixed(4));
  return {
    villaCode: villa.code,
    declaredAreaSqm: villa.areaSqm,
    sumRoomsSqm,
    deltaSqm,
    indoorSumSqm,
    outdoorAndPoolSumSqm,
    conserved: deltaSqm <= maxDeltaSqm,
  };
}

export interface RoomSolarLightReport {
  readonly roomId: string;
  readonly daylightLux: number;
  readonly hvacCoolingKw: number;
  readonly directSunPatchDepthRatio: number;
}

export interface FloorplanSolarProjection {
  readonly sunElevationDeg: number;
  readonly sunAzimuthDeg: number;
  readonly relativeAzimuthDeg: number;
  readonly shadowVectorX: number;
  readonly shadowVectorY: number;
  readonly directSunOnTerrace: boolean;
  readonly totalCoolingKw: number;
  readonly roomReports: readonly RoomSolarLightReport[];
}

/**
 * Projects live Phu Quoc solar elevation & azimuth onto the villa's local 2D CAD
 * coordinate frame (0 = seaward infinity pool, +Y = inland pavilion rooms),
 * yielding wall-clipped shadow vectors, per-room natural Lux, and cooling kW.
 */
export function computeFloorplanSolarProjection(
  villa: VillaInventoryItem,
  hours: number,
  season: ResortSeasonId,
): FloorplanSolarProjection {
  const solar = computePhuQuocSolarState(hours, season, villa.sunsetAzimuthDeg);
  // Relative angle between sun azimuth and villa's seaward normal
  const relDeg = ((solar.solarAzimuthDeg - villa.sunsetAzimuthDeg + 540) % 360) - 180;
  const relRad = (relDeg * Math.PI) / 180;
  const elevRad = (Math.max(4, solar.solarAltitudeDeg) * Math.PI) / 180;
  const shadowLen = solar.solarAltitudeDeg > 1 ? Math.min(2.4, 1 / Math.tan(elevRad)) : 0;

  // Seaward edge is at top of CAD plan (-Y direction), inland is +Y
  const shadowVectorX = Number((-Math.sin(relRad) * shadowLen).toFixed(3));
  const shadowVectorY = Number((Math.cos(relRad) * shadowLen).toFixed(3));
  const directSunOnTerrace = solar.solarAltitudeDeg > 2 && Math.abs(relDeg) < 88;

  const roomReports: RoomSolarLightReport[] = villa.rooms.map((room) => {
    const baseLux =
      solar.solarAltitudeDeg <= 0
        ? 45 // Warm 2700K evening architectural ambience
        : room.zone === 'indoor'
          ? 240 + solar.interiorSolarGainWm2 * 3.1
          : 680 + solar.exteriorFacadeIrradianceWm2 * 14.5;
    const patchDepth =
      room.zone === 'indoor' && directSunOnTerrace
        ? Math.min(0.65, Math.max(0.08, 0.55 - (solar.solarAltitudeDeg / 90) * 0.45))
        : 0;
    const coolingKw =
      room.zone === 'indoor'
        ? Number(((room.areaSqm * (0.042 + solar.interiorSolarGainWm2 * 0.00028))).toFixed(2))
        : 0;

    return {
      roomId: room.id,
      daylightLux: Math.round(baseLux),
      hvacCoolingKw: coolingKw,
      directSunPatchDepthRatio: Number(patchDepth.toFixed(2)),
    };
  });

  const totalCoolingKw = Number(
    roomReports.reduce((acc, r) => acc + r.hvacCoolingKw, 0).toFixed(2),
  );

  return {
    sunElevationDeg: solar.solarAltitudeDeg,
    sunAzimuthDeg: solar.solarAzimuthDeg,
    relativeAzimuthDeg: Number(relDeg.toFixed(1)),
    shadowVectorX,
    shadowVectorY,
    directSunOnTerrace,
    totalCoolingKw,
    roomReports,
  };
}
