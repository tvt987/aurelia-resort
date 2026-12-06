import type { DiurnalSeason } from '../graphics/proceduralPmrem';
import type { Locale, ThemeMode, VillaViewType } from '../engines/catalog';

export type CurrencyCode = 'VND' | 'USD' | 'EUR' | 'SGD';

export type ResortCameraMode =
  | 'aerial'
  | 'yacht-approach'
  | 'terrace-pov'
  | 'cutaway'
  | 'beach-club-night'
  | 'headland-crown';

export type InteriorAmbiancePreset =
  | 'tropical-teak'
  | 'coastal-travertine'
  | 'wellness-sanctuary';

export type CoveOverlayMode =
  | 'archviz-pure'
  | 'availability-glow'
  | 'sunset-exposure'
  | 'yield-heat';

export type CoastalLandmarkId =
  | 'ALL'
  | 'ANTHOI_ISLES'
  | 'SUNSET_POINT'
  | 'CORAL_JETTY'
  | 'CATAMARAN_COVE'
  | null;

export type VillaHoldStatus = 'AVAILABLE' | 'HOLD_72H' | 'VIP_RESERVED';

export type ApiConnectionMode = 'live' | 'deterministic-twin';

export type ResortSeasonId = DiurnalSeason;

export interface ActiveSuiteHold {
  readonly holdId: string;
  readonly villaCode: string;
  readonly expiresAtMs: number;
  readonly guestMask: string;
  readonly checkIn: string;
  readonly checkOut: string;
  readonly depositVnd: number;
}

export interface CadMeasurementPin {
  readonly id: string;
  readonly startM: readonly [number, number];
  readonly endM: readonly [number, number];
  readonly lengthM: number;
  readonly label?: string;
}

export interface VillaCadRoom {
  readonly id: string;
  readonly nameEn: string;
  readonly nameVi: string;
  readonly zone: 'indoor' | 'outdoor' | 'pool';
  readonly x: number; // meters in local villa plan
  readonly y: number; // meters in local villa plan (0 = seaward pool edge, +y = inland)
  readonly w: number; // width in meters
  readonly h: number; // depth in meters
  readonly areaSqm: number;
  readonly furnitureKind:
    | 'pool'
    | 'terrace'
    | 'master-bed'
    | 'guest-bed'
    | 'salon'
    | 'bath-spa'
    | 'dining-sala'
    | 'cellar';
}

export interface VillaInventoryItem {
  readonly id: string; // e.g. 'aur-v01'
  readonly code: string; // 'V-01' .. 'V-18'
  readonly categoryId: string; // links 1:1 to VILLAS / .NET VillaCatalog
  readonly backendUnitCode: string; // e.g. 'V-01-U1'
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
  readonly elevationM: number; // Architectural ASL elevation (4m..36m)
  readonly sunsetAzimuthDeg: number; // 248..282 deg
  readonly sunsetBearingLabel: string;
  readonly directSunset: boolean;
  readonly sunsetExposureScore: number; // 0..100
  readonly privacyIndex: number; // 0..100
  readonly oceanSightlineScore: number; // 0..100
  readonly baseRateVnd: number;
  readonly baseOccupancy: number;
  readonly maxAdults: number;
  readonly maxGuests: number;
  readonly extraGuestFeeVnd: number;
  readonly defaultStatus: VillaHoldStatus;
  readonly worldPos: readonly [number, number, number]; // [x, y_grounded_preview, z]
  readonly yawDeg: number;
  readonly plinthBoostY: number;
  readonly pavilionDims: {
    readonly width: number;
    readonly depth: number;
    readonly height: number;
    readonly wings: number;
  };
  readonly planWidthM: number;
  readonly planDepthM: number;
  readonly rooms: readonly VillaCadRoom[];
}

export interface VillaInventoryFilter {
  readonly viewType: 'all' | VillaViewType;
  readonly bedrooms: 'all' | 1 | 2 | 3 | 4;
  readonly directSunsetOnly: boolean;
  readonly minPrivacyIndex: number;
  readonly status: 'all' | 'available-only';
  readonly sortBy: 'code' | 'price-asc' | 'price-desc' | 'elevation' | 'privacy' | 'sightline';
}

export interface AureliaStudioState {
  readonly selectedVillaCode: string;
  readonly hoveredVillaCode: string | null;
  readonly filteredVillaCodes: ReadonlySet<string>;
  readonly comparisonVillaCodes: readonly string[]; // max 3
  readonly highlightCompareIn3D: boolean;
  readonly activeHolds: Readonly<Record<string, ActiveSuiteHold>>;
  readonly ambiancePreset: InteriorAmbiancePreset;
  readonly activeCadRoomId: string | null;
  readonly measurementPins: readonly CadMeasurementPin[];
  readonly cutawayActive: boolean;
  readonly timeOfDayHours: number; // 5.5..22.0, default 10.5 (10:30 Bai Kem Coral Noon)
  readonly season: ResortSeasonId;
  readonly cameraMode: ResortCameraMode;
  readonly seaBreeze: 'calm' | 'breeze';
  readonly showSightlineLasers: boolean;
  readonly activeLandmarkId: CoastalLandmarkId;
  readonly overlayMode: CoveOverlayMode;
  readonly currency: CurrencyCode;
  readonly locale: Locale;
  readonly theme: ThemeMode;
  readonly apiMode: ApiConnectionMode;
}

export const RESORT_HERO_DEFAULT_HOUR = 10.5; // 10:30 Tropical Bai Kem Coral Noon (radiant turquoise reef bay)
export const DEFAULT_VILLA_CODE = 'V-04'; // Iconic Cliffside Sunset Horizon Cantilever
export const DEFAULT_COMPARISON_CODES: readonly string[] = ['V-01', 'V-04', 'V-17'];

export const DEFAULT_INVENTORY_FILTER: VillaInventoryFilter = {
  viewType: 'all',
  bedrooms: 'all',
  directSunsetOnly: false,
  minPrivacyIndex: 70,
  status: 'all',
  sortBy: 'code',
};
