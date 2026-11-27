export type Locale = 'en' | 'vi';
export type Currency = 'VND' | 'USD';
export type ThemeMode = 'light' | 'dark';
export type AmbianceMode = 'daylight' | 'golden_hour' | 'starlight';

export interface BilingualText {
  en: string;
  vi: string;
}

export type VillaViewType = 'oceanfront' | 'cliffside' | 'lagoon';

export interface VillaCategory {
  id: string;
  code: string;
  name: BilingualText;
  tagline: BilingualText;
  description: BilingualText;
  viewType: VillaViewType;
  bedrooms: number;
  areaSqm: number;
  indoorSqm: number;
  outdoorSqm: number;
  poolLengthM: number;
  elevationM: number;
  sunsetBearing: string;
  directSunset: boolean;
  baseRateVnd: number;
  baseOccupancy: number;
  maxAdults: number;
  maxGuests: number;
  extraGuestFeeVnd: number;
  availableUnits: number;
  image: string;
  highlights: BilingualText[];
  blueprintRooms: {
    poolLabel: string;
    bedLabel: string;
    deckLabel: string;
    signatureFeature: BilingualText;
  };
}

export type AddOnPricingMode = 'per_stay' | 'per_guest' | 'per_night';

export interface CuratedAddOn {
  id: string;
  category: 'yacht' | 'transfer' | 'culinary' | 'wellness';
  name: BilingualText;
  subtitle: BilingualText;
  duration: BilingualText;
  priceVnd: number;
  pricingMode: AddOnPricingMode;
  featured: boolean;
}

export interface PromoRule {
  code: string;
  discountPercent: number;
  maxDiscountVnd: number;
  minNights: number;
  minLeadDays: number;
  label: BilingualText;
  perkNote: BilingualText;
}

export type MasterplanPinKind = 'villa' | 'facility';

export interface MasterplanPin {
  id: string;
  kind: MasterplanPinKind;
  x: number;
  y: number;
  code: string;
  name: BilingualText;
  subtitle: BilingualText;
  zone: BilingualText;
  sunsetBearing: string;
  directSunset: boolean;
  elevationLabel: string;
  availabilityLabel: BilingualText;
  available: boolean;
  linkedVillaId?: string;
  linkedAddOnId?: string;
  hoursOrRateLabel: BilingualText;
  highlights: BilingualText[];
}

export const EXCHANGE_RATE_VND_PER_USD = 25400;
export const SERVICE_CHARGE_RATE = 0.05;
export const VAT_RATE = 0.10;
export const DEPOSIT_RATIO = 0.30;

export const VIETQR_ACCOUNT = {
  bankName: 'MBBank',
  bankBin: '970422',
  accountNumber: '0325456574',
  accountName: 'TRUONG VAN TINH',
  branch: 'Ho Chi Minh City Priority Desk',
} as const;

export const RESORT_GEO = {
  name: 'Aurelia Phu Quoc Resort & Villas',
  address: 'Bai Kem South Peninsula, An Thoi, Phu Quoc, Kien Giang, Vietnam',
  lat: 10.0383,
  lng: 104.0344,
  coordText: "10°02'18\"N 104°02'04\"E",
  phone: '+84 297 388 9900',
  email: 'concierge@aureliaphuquoc.vn',
} as const;

export const VILLAS: VillaCategory[] = [
  {
    id: 'oceanfront-pool',
    code: 'V-01',
    name: {
      en: 'Oceanfront Infinity Pool Villa',
      vi: 'Biệt Thự Hồ Bơi Vô Cực Sát Biển',
    },
    tagline: {
      en: 'Private white-sand threshold with 12m travertine pool',
      vi: 'Lối đi riêng chạm cát trắng cùng hồ bơi đá vôi 12m',
    },
    description: {
      en: 'Set twelve steps from the sheltered coral cove of Bai Kem, pairing vaulted Indochine teak ceilings with sunlit limestone terraces and uninterrupted west-southwest horizon views.',
      vi: 'Nằm cách vịnh san hô Bãi Kem 12 bước chân, kết hợp trần gỗ tếch uốn vòm cùng sân hiên đá vôi ngập nắng và tầm nhìn hướng hoàng hôn tuyệt đối.',
    },
    viewType: 'oceanfront',
    bedrooms: 1,
    areaSqm: 240,
    indoorSqm: 118,
    outdoorSqm: 122,
    poolLengthM: 12,
    elevationM: 4,
    sunsetBearing: '268° WSW',
    directSunset: true,
    baseRateVnd: 21800000,
    baseOccupancy: 2,
    maxAdults: 3,
    maxGuests: 4,
    extraGuestFeeVnd: 3200000,
    availableUnits: 3,
    image: './images/villa-oceanfront.webp',
    highlights: [
      { en: 'Direct private Bai Kem beach path', vi: 'Lối xuống bãi biển Bãi Kem riêng tư' },
      { en: '12m heated saltwater infinity pool', vi: 'Hồ bơi vô cực nước mặn ấm 12m' },
      { en: 'Outdoor limestone rain shower & soaking tub', vi: 'Bồn tắm đá nguyên khối & sen mưa ngoài trời' },
    ],
    blueprintRooms: {
      poolLabel: '12m × 4m Infinity Pool',
      bedLabel: 'Master King Pavilion',
      deckLabel: 'Beachfront Sun Terrace',
      signatureFeature: { en: 'Sunken Coral Cove Daybed', vi: 'Giường tắm nắng âm sàn hướng vịnh' },
    },
  },
  {
    id: 'cliffside-horizon',
    code: 'V-02',
    name: {
      en: 'Cliffside Sunset Horizon Suite',
      vi: 'Suite Vách Đá Đón Hoàng Hôn',
    },
    tagline: {
      en: 'Cantilevered 24m above the granite headland',
      vi: 'Treo lơ lửng 24m trên mũi đá hoa cương nguyên sơ',
    },
    description: {
      en: 'Sculpted directly into southern basalt cliffs for dramatic golden-hour immersion, featuring a glass-rimmed cantilevered plunge pool and stone alfresco dining loggia.',
      vi: 'Điêu khắc trực tiếp vào vách đá bazan phía nam, sở hữu hồ bơi tràn kính nhô ra không trung cùng bàn tiệc đá vôi ngoài trời đón trọn ánh hoàng hôn.',
    },
    viewType: 'cliffside',
    bedrooms: 1,
    areaSqm: 265,
    indoorSqm: 126,
    outdoorSqm: 139,
    poolLengthM: 11,
    elevationM: 24,
    sunsetBearing: '274° W',
    directSunset: true,
    baseRateVnd: 24500000,
    baseOccupancy: 2,
    maxAdults: 2,
    maxGuests: 3,
    extraGuestFeeVnd: 3500000,
    availableUnits: 2,
    image: './images/villa-cliffside.webp',
    highlights: [
      { en: '24m elevated cliffside sunset azimuth', vi: 'Độ cao 24m ôm trọn góc hoàng hôn trực diện' },
      { en: 'Cantilevered glass-edge infinity plunge', vi: 'Hồ bơi vách kính tràn viền trên không' },
      { en: 'Dedicated twilight sommelier service', vi: 'Phục vụ rượu vang hoàng hôn tại hiên riêng' },
    ],
    blueprintRooms: {
      poolLabel: '11m Cantilevered Pool',
      bedLabel: 'Panoramic Horizon Suite',
      deckLabel: 'Cliffside Dining Loggia',
      signatureFeature: { en: 'Glass-Edge Sunset Observatory', vi: 'Đài ngắm hoàng hôn tràn viền kính' },
    },
  },
  {
    id: 'lagoon-garden',
    code: 'V-03',
    name: {
      en: 'Lagoon Garden Pool Villa',
      vi: 'Biệt Thự Vườn Phá & Hồ Bơi Riêng',
    },
    tagline: {
      en: 'Botanical privacy framed by frangipani groves & lotus basins',
      vi: 'Không gian tĩnh tại ẩn mình giữa rừng sứ trắng và hồ sen',
    },
    description: {
      en: 'An intimate limestone courtyard villa enveloped by native coastal sage and reflection water gardens, offering serene acoustic stillness steps from the Holistic Spa.',
      vi: 'Biệt thự sân trong bằng đá vôi ôm ấp bởi thảm thực vật bản địa và hồ nước tĩnh lặng, chỉ vài bước chân tới Khu Trị Liệu Holistic Spa.',
    },
    viewType: 'lagoon',
    bedrooms: 1,
    areaSqm: 185,
    indoorSqm: 96,
    outdoorSqm: 89,
    poolLengthM: 9,
    elevationM: 8,
    sunsetBearing: '252° WSW',
    directSunset: false,
    baseRateVnd: 14500000,
    baseOccupancy: 2,
    maxAdults: 3,
    maxGuests: 3,
    extraGuestFeeVnd: 2400000,
    availableUnits: 4,
    image: './images/spa-sanctuary.webp',
    highlights: [
      { en: 'Enclosed botanical limestone courtyard', vi: 'Sân vườn đá vôi khép kín biệt lập 100%' },
      { en: '9m mineral-filtered plunge pool', vi: 'Hồ bơi lọc khoáng thiên nhiên 9m' },
      { en: 'Private pathway to Aurelia Holistic Spa', vi: 'Lối đi riêng kết nối khu trị liệu Spa' },
    ],
    blueprintRooms: {
      poolLabel: '9m Mineral Courtyard Pool',
      bedLabel: 'Garden Sanctuary Suite',
      deckLabel: 'Frangipani Tea Pavilion',
      signatureFeature: { en: 'Private Lotus Reflection Basin', vi: 'Hồ sen tĩnh tâm & góc trà đạo' },
    },
  },
  {
    id: 'beachfront-two-bed',
    code: 'V-04',
    name: {
      en: 'Two-Bedroom Beachfront Residence',
      vi: 'Dinh Thự 2 Phòng Ngủ Mặt Biển',
    },
    tagline: {
      en: 'Dual ocean-facing pavilions linked by a 16m central pool',
      vi: 'Hai phân khu hướng biển kết nối bởi hồ bơi trung tâm 16m',
    },
    description: {
      en: 'Designed for families or two couples traveling together, balancing twin independent master pavilions with an expansive beachfront dining sala and shaded palm lawn.',
      vi: 'Kiến tạo cho gia đình hoặc hai cặp đôi nghỉ dưỡng, cân bằng hoàn hảo giữa hai phòng ngủ độc lập và nhà vọng cảnh ăn tối sát bờ biển.',
    },
    viewType: 'oceanfront',
    bedrooms: 2,
    areaSqm: 380,
    indoorSqm: 192,
    outdoorSqm: 188,
    poolLengthM: 16,
    elevationM: 5,
    sunsetBearing: '264° WSW',
    directSunset: true,
    baseRateVnd: 36000000,
    baseOccupancy: 4,
    maxAdults: 5,
    maxGuests: 6,
    extraGuestFeeVnd: 3800000,
    availableUnits: 2,
    image: './images/hero-sanctuary.webp',
    highlights: [
      { en: 'Twin ocean-view master king pavilions', vi: '2 phòng ngủ Master King hướng biển độc lập' },
      { en: '16m beachfront infinity lap pool', vi: 'Hồ bơi vô cực sát biển dài 16m' },
      { en: 'Personal Villa Host & sunset firepit', vi: 'Quản gia riêng 24/7 & bếp lửa bãi biển' },
    ],
    blueprintRooms: {
      poolLabel: '16m Central Infinity Pool',
      bedLabel: '2× Master Pavilions',
      deckLabel: 'Beachfront Dining Sala',
      signatureFeature: { en: 'Private Firepit Lounge on Sand', vi: 'Khu trò chuyện bếp lửa trên cát trắng' },
    },
  },
  {
    id: 'peninsula-three-bed',
    code: 'V-05',
    name: {
      en: 'Three-Bedroom Peninsula Sanctuary',
      vi: 'Thánh Địa Bán Đảo 3 Phòng Ngủ',
    },
    tagline: {
      en: '180° sweeping sea panorama with private butler kitchen',
      vi: 'Tầm nhìn đại dương 180° kèm bếp quản gia riêng biệt',
    },
    description: {
      en: 'Occupying a terraced promontory midway along the southern headland, delivering three en-suite sanctuaries, an 18m stone infinity pool, and indoor-outdoor chef entertaining.',
      vi: 'Tọa lạc trên bậc thang mũi đá bán đảo phía nam với 3 phòng ngủ khép kín, hồ bơi đá 18m và không gian ẩm thực phục vụ riêng bởi bếp trưởng.',
    },
    viewType: 'cliffside',
    bedrooms: 3,
    areaSqm: 540,
    indoorSqm: 280,
    outdoorSqm: 260,
    poolLengthM: 18,
    elevationM: 18,
    sunsetBearing: '270° W',
    directSunset: true,
    baseRateVnd: 52000000,
    baseOccupancy: 6,
    maxAdults: 7,
    maxGuests: 8,
    extraGuestFeeVnd: 4200000,
    availableUnits: 1,
    image: './images/villa-cliffside.webp',
    highlights: [
      { en: '180° headland sea views from all 3 suites', vi: 'Tầm nhìn bán đảo 180° từ cả 3 phòng ngủ' },
      { en: '18m infinity pool + private chef pantry', vi: 'Hồ bơi vô cực 18m & bếp riêng cho đầu bếp' },
      { en: 'Complimentary round-trip Maybach airport transfer', vi: 'Miễn phí đón tiễn sân bay bằng Maybach' },
    ],
    blueprintRooms: {
      poolLabel: '18m Promontory Lap Pool',
      bedLabel: '3× En-Suite Sanctuaries',
      deckLabel: 'Chef Dining Terrace',
      signatureFeature: { en: 'Dedicated Butler Pantry & Bar', vi: 'Quầy bar & bếp quản gia biệt lập' },
    },
  },
  {
    id: 'imperial-headland',
    code: 'V-06',
    name: {
      en: 'Aurelia Imperial Headland Estate',
      vi: 'Dinh Thự Hoàng Gia Mũi Biển Aurelia',
    },
    tagline: {
      en: 'Flagship 820m² four-bedroom crown jewel with private wine cellar',
      vi: 'Kiệt tác 820m² 4 phòng ngủ kèm hầm rượu vang & lối sân trực thăng',
    },
    description: {
      en: 'The pinnacle private residence at the western tip of Phu Quoc. Encompasses a 22m cliff-edge infinity pool, subterranean 180-bottle wine cellar, private spa suite, and direct helipad buggy access.',
      vi: 'Dinh thự biểu tượng tại cực Tây mũi bán đảo Phú Quốc: hồ bơi tràn vách đá 22m, hầm rượu 180 chai, phòng spa riêng tư và xe điện kết nối trực tiếp sân đỗ trực thăng.',
    },
    viewType: 'cliffside',
    bedrooms: 4,
    areaSqm: 820,
    indoorSqm: 440,
    outdoorSqm: 380,
    poolLengthM: 22,
    elevationM: 32,
    sunsetBearing: '278° WNW',
    directSunset: true,
    baseRateVnd: 84000000,
    baseOccupancy: 8,
    maxAdults: 10,
    maxGuests: 12,
    extraGuestFeeVnd: 4800000,
    availableUnits: 1,
    image: './images/hero-sanctuary.webp',
    highlights: [
      { en: '270° unobstructed western sea horizon', vi: 'Góc nhìn biển Tây mở rộng 270° độc bản' },
      { en: '22m cliff-edge pool & 180-label wine cellar', vi: 'Hồ bơi 22m trên đỉnh đá & hầm rượu 180 nhãn' },
      { en: 'Private spa treatment room & helipad transfer', vi: 'Phòng spa riêng & kết nối sân trực thăng' },
    ],
    blueprintRooms: {
      poolLabel: '22m Horizon Estate Pool',
      bedLabel: '4× Pavilion Suites',
      deckLabel: 'Grand Sunset Amphitheater',
      signatureFeature: { en: 'Subterranean Wine Cellar & Private Spa', vi: 'Hầm rượu ngầm & phòng trị liệu riêng' },
    },
  },
];

export const CURATED_ADDONS: CuratedAddOn[] = [
  {
    id: 'sunset-yacht',
    category: 'yacht',
    name: {
      en: 'Private 52ft Sunset Yacht Charter',
      vi: 'Du Thuyền Riêng 52ft Ngắm Hoàng Hôn',
    },
    subtitle: {
      en: '3-hour An Thoi archipelago voyage with chilled Ruinart Blanc de Blancs & oyster raw bar.',
      vi: 'Hải trình 3 giờ khám phá quần đảo An Thới kèm rượu Ruinart Blanc de Blancs & hàu tươi.',
    },
    duration: { en: '3 hours · 15:30–18:30', vi: '3 giờ · 15:30–18:30' },
    priceVnd: 18500000,
    pricingMode: 'per_stay',
    featured: true,
  },
  {
    id: 'airport-limousine',
    category: 'transfer',
    name: {
      en: 'Phu Quoc Airport Maybach Limousine',
      vi: 'Đưa Đón Sân Bay Phú Quốc Bằng Maybach',
    },
    subtitle: {
      en: 'VIP fast-track tarmac greeting at PQC with cold lemongrass towels & seamless round-trip chauffeur.',
      vi: 'Đón VIP tại sân bay PQC với khăn lạnh sả chanh, xe Maybach đưa đón hai chiều riêng biệt.',
    },
    duration: { en: 'Round-trip · 25 min', vi: 'Khứ hồi · 25 phút' },
    priceVnd: 4200000,
    pricingMode: 'per_stay',
    featured: true,
  },
  {
    id: 'floating-breakfast',
    category: 'culinary',
    name: {
      en: 'Floating Champagne Breakfast',
      vi: 'Bữa Sáng Nổi Kèm Champagne Tại Hồ Bơi',
    },
    subtitle: {
      en: 'Handwoven rattan tray served in your private infinity pool with artisanal pastries, Phu Quoc honey & Champagne.',
      vi: 'Khay mây thủ công phục vụ ngay hồ bơi riêng với bánh nướng thủ công, mật ong rừng & Champagne.',
    },
    duration: { en: '07:00–10:30 · In-Villa', vi: '07:00–10:30 · Tại Biệt Thự' },
    priceVnd: 2400000,
    pricingMode: 'per_stay',
    featured: true,
  },
  {
    id: 'couples-spa',
    category: 'wellness',
    name: {
      en: 'Couples Aromatherapy & Sound Bath Spa',
      vi: 'Liệu Trình Spa Tinh Dầu & Chuông Xoay Đôi',
    },
    subtitle: {
      en: '120-minute twilight ritual in our overwater limestone pavilion using warm volcanic stones & Phu Quoc botanicals.',
      vi: '120 phút trị liệu hoàng hôn tại nhà vòm đá vôi trên mặt nước với đá núi lửa ấm & thảo mộc bản địa.',
    },
    duration: { en: '120 min · For Two', vi: '120 phút · Dành cho 2 khách' },
    priceVnd: 6800000,
    pricingMode: 'per_stay',
    featured: true,
  },
  {
    id: 'beach-firelight',
    category: 'culinary',
    name: {
      en: 'Beachfront Firelight Lobster & Wagyu Grill',
      vi: 'Tiệc Nướng Tôm Hùm & Bò Wagyu Bên Ánh Lửa Biển',
    },
    subtitle: {
      en: 'Private chef table sculpted in white sand with grilled Phu Quoc spiny lobster, A5 Wagyu & acoustic guitar.',
      vi: 'Bàn tiệc riêng điêu khắc trên cát trắng cùng tôm hùm bông Phú Quốc, bò Wagyu A5 & guitar mộc.',
    },
    duration: { en: 'Evening · 18:30–21:30', vi: 'Buổi tối · 18:30–21:30' },
    priceVnd: 9500000,
    pricingMode: 'per_stay',
    featured: false,
  },
  {
    id: 'sommelier-tasting',
    category: 'culinary',
    name: {
      en: 'In-Villa Rare Vintage Sommelier Tasting',
      vi: 'Thưởng Vang Cổ Điển Cùng Chuyên Gia Tại Biệt Thự',
    },
    subtitle: {
      en: 'Curated four-pour Old World tasting paired with artisanal Dalat cheeses and aged charcuterie.',
      vi: '4 dòng vang thượng hạng vùng Cựu Thế Giới kết hợp phô mai thủ công Đà Lạt và thịt nguội ủ lâu năm.',
    },
    duration: { en: '90 min · Per Guest', vi: '90 phút · Mỗi khách' },
    priceVnd: 2600000,
    pricingMode: 'per_guest',
    featured: false,
  },
];

export const PROMO_CODES: Record<string, PromoRule> = {
  AURELIA15: {
    code: 'AURELIA15',
    discountPercent: 15,
    maxDiscountVnd: 15000000,
    minNights: 2,
    minLeadDays: 0,
    label: {
      en: 'Direct Sanctuary 15% Privilege',
      vi: 'Ưu Đãi Đặt Trực Tiếp 15%',
    },
    perkNote: {
      en: '15% off villa rate (min. 2 nights, capped at 15M VND).',
      vi: 'Giảm 15% giá biệt thự (tối thiểu 2 đêm, tối đa 15 triệu VNĐ).',
    },
  },
  HONEYMOON: {
    code: 'HONEYMOON',
    discountPercent: 12,
    maxDiscountVnd: 12000000,
    minNights: 3,
    minLeadDays: 0,
    label: {
      en: 'Honeymoon Romance 12% + Floral Bath Ritual',
      vi: 'Trăng Mật Lãng Mạn 12% + Nghi Thức Tắm Hoa',
    },
    perkNote: {
      en: '12% off 3+ night stays (capped at 12M VND) with complimentary floral turn-down.',
      vi: 'Giảm 12% cho kỳ nghỉ từ 3 đêm (tối đa 12 triệu VNĐ) kèm trang trí trăng mật.',
    },
  },
  EARLYBIRD10: {
    code: 'EARLYBIRD10',
    discountPercent: 10,
    maxDiscountVnd: 10000000,
    minNights: 2,
    minLeadDays: 30,
    label: {
      en: 'Advance Horizon 10% (30+ Days)',
      vi: 'Đặt Sớm 30 Ngày Giảm 10%',
    },
    perkNote: {
      en: '10% off when booking 30+ days ahead (min. 2 nights, capped at 10M VND).',
      vi: 'Giảm 10% khi đặt trước từ 30 ngày (tối thiểu 2 đêm, tối đa 10 triệu VNĐ).',
    },
  },
};

export const MASTERPLAN_PINS: MasterplanPin[] = [
  {
    id: 'pin-oceanfront',
    kind: 'villa',
    x: 345,
    y: 298,
    code: 'V-01',
    name: { en: 'Oceanfront Infinity Pool Villas', vi: 'Cụm Biệt Thự Hồ Bơi Sát Biển' },
    subtitle: { en: 'Bai Kem Crescent Beachfront · 240 m²', vi: 'Mặt Biển Vòng Cung Bãi Kem · 240 m²' },
    zone: { en: 'Coral Cove Shoreline', vi: 'Dải Cát Vịnh San Hô' },
    sunsetBearing: '268° WSW Direct Sunset',
    directSunset: true,
    elevationLabel: '+4m ASL',
    availabilityLabel: { en: '3 Villas Available', vi: 'Còn 3 Biệt Thự' },
    available: true,
    linkedVillaId: 'oceanfront-pool',
    hoursOrRateLabel: { en: 'From 21.8M VND / night', vi: 'Từ 21,8 triệu VNĐ / đêm' },
    highlights: [
      { en: 'Direct white-sand step-out access', vi: 'Bước chân trực tiếp xuống cát trắng' },
      { en: '12m heated saltwater infinity pool', vi: 'Hồ bơi vô cực nước mặn ấm 12m' },
    ],
  },
  {
    id: 'pin-cliffside',
    kind: 'villa',
    x: 205,
    y: 222,
    code: 'V-02',
    name: { en: 'Cliffside Sunset Horizon Suites', vi: 'Cụm Suite Vách Đá Hoàng Hôn' },
    subtitle: { en: 'West Basalt Escarpment · 265 m²', vi: 'Vách Đá Bazan Phía Tây · 265 m²' },
    zone: { en: 'Sunset Promontory', vi: 'Mũi Đá Hoàng Hôn' },
    sunsetBearing: '274° W Direct Sunset',
    directSunset: true,
    elevationLabel: '+24m ASL',
    availabilityLabel: { en: '2 Suites Remaining', vi: 'Chỉ còn 2 Suite' },
    available: true,
    linkedVillaId: 'cliffside-horizon',
    hoursOrRateLabel: { en: 'From 24.5M VND / night', vi: 'Từ 24,5 triệu VNĐ / đêm' },
    highlights: [
      { en: 'Cantilevered glass-rim pool overlooking islands', vi: 'Hồ bơi tràn kính ngắm quần đảo An Thới' },
      { en: 'Unobstructed 17:48 golden sunset angle', vi: 'Góc ngắm hoàng hôn 17:48 không vật cản' },
    ],
  },
  {
    id: 'pin-lagoon',
    kind: 'villa',
    x: 565,
    y: 235,
    code: 'V-03',
    name: { en: 'Lagoon Garden Pool Villas', vi: 'Cụm Biệt Thự Vườn Phá' },
    subtitle: { en: 'Botanical Lotus Basin · 185 m²', vi: 'Vườn Thực Vật & Hồ Sen · 185 m²' },
    zone: { en: 'Frangipani Grove', vi: 'Rừng Sứ Trắng Tĩnh Lặng' },
    sunsetBearing: '252° WSW Soft Glow',
    directSunset: false,
    elevationLabel: '+8m ASL',
    availabilityLabel: { en: '4 Villas Available', vi: 'Còn 4 Biệt Thự' },
    available: true,
    linkedVillaId: 'lagoon-garden',
    hoursOrRateLabel: { en: 'From 14.5M VND / night', vi: 'Từ 14,5 triệu VNĐ / đêm' },
    highlights: [
      { en: 'Walled limestone serenity beside Holistic Spa', vi: 'Tường đá vôi biệt lập liền kề khu Spa' },
      { en: '9m mineral courtyard pool & tea pavilion', vi: 'Hồ bơi khoáng 9m & chòi trà đạo' },
    ],
  },
  {
    id: 'pin-two-bed',
    kind: 'villa',
    x: 472,
    y: 356,
    code: 'V-04',
    name: { en: 'Two-Bedroom Beachfront Residences', vi: 'Dinh Thự 2 Phòng Ngủ Mặt Biển' },
    subtitle: { en: 'South Crescent Cove · 380 m²', vi: 'Vịnh Nam Bãi Kem · 380 m²' },
    zone: { en: 'Palm Beachfront', vi: 'Bờ Biển Rặng Dừa' },
    sunsetBearing: '264° WSW Coral Horizon',
    directSunset: true,
    elevationLabel: '+5m ASL',
    availabilityLabel: { en: '2 Residences Open', vi: 'Còn 2 Dinh Thự' },
    available: true,
    linkedVillaId: 'beachfront-two-bed',
    hoursOrRateLabel: { en: 'From 36.0M VND / night', vi: 'Từ 36,0 triệu VNĐ / đêm' },
    highlights: [
      { en: 'Dual independent master suites for families', vi: '2 phòng Master tách biệt cho gia đình' },
      { en: '16m infinity pool & sunken sand firepit', vi: 'Hồ bơi vô cực 16m & bếp lửa trên cát' },
    ],
  },
  {
    id: 'pin-three-bed',
    kind: 'villa',
    x: 274,
    y: 146,
    code: 'V-05',
    name: { en: 'Three-Bedroom Peninsula Sanctuary', vi: 'Thánh Địa Bán Đảo 3 Phòng Ngủ' },
    subtitle: { en: 'Mid-Headland Terrace · 540 m²', vi: 'Bậc Thang Mũi Bán Đảo · 540 m²' },
    zone: { en: 'Upper Headland', vi: 'Thượng Đỉnh Bán Đảo' },
    sunsetBearing: '270° W Panoramic',
    directSunset: true,
    elevationLabel: '+18m ASL',
    availabilityLabel: { en: '1 Exclusive Villa', vi: 'Duy nhất 1 Biệt Thự' },
    available: true,
    linkedVillaId: 'peninsula-three-bed',
    hoursOrRateLabel: { en: 'From 52.0M VND / night', vi: 'Từ 52,0 triệu VNĐ / đêm' },
    highlights: [
      { en: '180° sweeping archipelago views', vi: 'Tầm nhìn 180° hướng quần đảo phía Nam' },
      { en: 'Complimentary Maybach airport transfer', vi: 'Miễn phí xe Maybach đón tiễn sân bay' },
    ],
  },
  {
    id: 'pin-imperial',
    kind: 'villa',
    x: 138,
    y: 168,
    code: 'V-06',
    name: { en: 'Imperial Headland Estate', vi: 'Dinh Thự Hoàng Gia Mũi Biển' },
    subtitle: { en: 'Westernmost Crown Tip · 820 m²', vi: 'Đỉnh Mũi Đá Cực Tây · 820 m²' },
    zone: { en: 'Imperial Point', vi: 'Mũi Hoàng Gia' },
    sunsetBearing: '278° WNW 270° Vista',
    directSunset: true,
    elevationLabel: '+32m ASL',
    availabilityLabel: { en: '1 Signature Estate', vi: '1 Dinh Thự Độc Bản' },
    available: true,
    linkedVillaId: 'imperial-headland',
    hoursOrRateLabel: { en: 'From 84.0M VND / night', vi: 'Từ 84,0 triệu VNĐ / đêm' },
    highlights: [
      { en: '22m cliff-edge infinity pool & wine cellar', vi: 'Hồ bơi vách đá 22m & hầm rượu 180 chai' },
      { en: 'Direct private buggy link to Helipad', vi: 'Xe điện riêng kết nối thẳng Sân Trực Thăng' },
    ],
  },
  {
    id: 'pin-beach-club',
    kind: 'facility',
    x: 428,
    y: 418,
    code: 'F-01',
    name: { en: 'Aurelia Infinity Beach Club & Pier', vi: 'Câu Lạc Bộ Biển Vô Cực & Bến Du Thuyền' },
    subtitle: { en: '50m Saltwater Horizon Pool & Yacht Jetty', vi: 'Hồ Bơi Nước Mặn 50m & Bến Du Thuyền Riêng' },
    zone: { en: 'South Reef Pier', vi: 'Cầu Tàu Rạn San Hô' },
    sunsetBearing: '266° WSW Sunset Deck',
    directSunset: true,
    elevationLabel: '+2m ASL',
    availabilityLabel: { en: 'Open 06:30–23:00', vi: 'Mở cửa 06:30–23:00' },
    available: true,
    linkedAddOnId: 'sunset-yacht',
    hoursOrRateLabel: { en: 'Sunset Yacht Departure 15:30', vi: 'Du Thuyền Khởi Hành 15:30' },
    highlights: [
      { en: 'Direct boarding for 52ft Private Sunset Yacht', vi: 'Điểm đón riêng cho Du thuyền 52ft ngắm hoàng hôn' },
      { en: 'Coastal crudo bar & sunset vinyl acoustic sessions', vi: 'Quầy hải sản sống & âm nhạc đĩa than lúc hoàng hôn' },
    ],
  },
  {
    id: 'pin-spa',
    kind: 'facility',
    x: 654,
    y: 186,
    code: 'F-02',
    name: { en: 'Aurelia Holistic Spa Sanctuary', vi: 'Thánh Địa Trị Liệu Holistic Spa' },
    subtitle: { en: 'Overwater Limestone Arches & Hydrotherapy', vi: 'Vòm Đá Vôi Trên Mặt Nước & Thủy Trị Liệu' },
    zone: { en: 'Lotus Sanctuary Basin', vi: 'Hồ Sen Tĩnh Lặng' },
    sunsetBearing: '258° WSW Twilight Glow',
    directSunset: false,
    elevationLabel: '+10m ASL',
    availabilityLabel: { en: 'Open 09:00–21:00', vi: 'Mở cửa 09:00–21:00' },
    available: true,
    linkedAddOnId: 'couples-spa',
    hoursOrRateLabel: { en: 'Signature Ritual 6.8M VND', vi: 'Liệu trình Đôi 6,8 triệu VNĐ' },
    highlights: [
      { en: '6 overwater treatment pavilions & herbal hammam', vi: '6 phòng trị liệu trên mặt nước & xông hơi thảo mộc' },
      { en: 'Complimentary sunrise breathwork & yoga deck', vi: 'Miễn phí yoga bình minh & thiền hơi thở mỗi sáng' },
    ],
  },
  {
    id: 'pin-dining',
    kind: 'facility',
    x: 572,
    y: 324,
    code: 'F-03',
    name: { en: 'Solis Terracotta Coastal Dining', vi: 'Nhà Hàng Ẩm Thực Bờ Biển Solis' },
    subtitle: { en: 'Wood-Fired Seafood & Indochine Cellar', vi: 'Hải Sản Nướng Củi & Hầm Rượu Đông Dương' },
    zone: { en: 'Central Promenade', vi: 'Quảng Trường Trung Tâm' },
    sunsetBearing: '262° WSW Sea View',
    directSunset: true,
    elevationLabel: '+9m ASL',
    availabilityLabel: { en: 'Breakfast · Dinner', vi: 'Ăn Sáng · Tối Fine-Dining' },
    available: true,
    linkedAddOnId: 'beach-firelight',
    hoursOrRateLabel: { en: 'Firelight Table 9.5M VND', vi: 'Tiệc Ánh Lửa 9,5 triệu VNĐ' },
    highlights: [
      { en: 'Line-caught An Thoi seafood & Phu Quoc pepper glazes', vi: 'Hải sản đánh bắt trong ngày & tiêu chín đỏ Phú Quốc' },
      { en: '320-label climate-controlled limestone cellar', vi: 'Hầm rượu đá vôi 320 nhãn vang tinh tuyển' },
    ],
  },
  {
    id: 'pin-helipad',
    kind: 'facility',
    x: 748,
    y: 122,
    code: 'F-04',
    name: { en: 'Private Helipad & Arrival Pavilion', vi: 'Sân Đỗ Trực Thăng & Sảnh Đón VIP' },
    subtitle: { en: 'Direct Charter Pad & Maybach Concierge Hub', vi: 'Bãi Đáp Trực Thăng & Trung Tâm Xe Maybach' },
    zone: { en: 'North Ridge Gate', vi: 'Cổng Đồi Bắc' },
    sunsetBearing: '280° WNW Ridge View',
    directSunset: false,
    elevationLabel: '+36m ASL',
    availabilityLabel: { en: '24/7 Private Dispatch', vi: 'Điều Phối Riêng 24/7' },
    available: true,
    linkedAddOnId: 'airport-limousine',
    hoursOrRateLabel: { en: 'PQC Maybach 4.2M VND', vi: 'Maybach PQC 4,2 triệu VNĐ' },
    highlights: [
      { en: '25-minute private Maybach link from PQC Airport', vi: '25 phút di chuyển bằng Maybach từ sân bay PQC' },
      { en: 'Direct VIP digital QR check-in in buggy', vi: 'Check-in tức thì qua mã VIP QR ngay trên xe điện' },
    ],
  },
];
