import { formatDisplayDate, formatMoney, generateBookingCode, vndToUsd } from './booking';
import {
  DEPOSIT_RATIO,
  RESORT_GEO,
  SERVICE_CHARGE_RATE,
  VAT_RATE,
  VIETQR_ACCOUNT,
  type BilingualText,
  type Locale,
} from './catalog';

export type RetreatEventType = 'wedding' | 'corporate_mice' | 'private_celebration';

export interface RetreatVillaBlocks {
  oceanfront: number;
  cliffside: number;
  presidential: number;
}

export interface RetreatModulesSelection {
  galaBeachfrontDinner: boolean;
  privateCatamaranCharter: boolean;
  helipadTransfer: boolean;
  wellnessRetreat: boolean;
}

export interface RetreatPlannerInput {
  eventType: RetreatEventType;
  organizationOrCouple: string;
  eventDateIso: string;
  nights: number;
  guestCount: number;
  villaBlocks: RetreatVillaBlocks;
  modules: RetreatModulesSelection;
}

export interface RetreatVillaTierMeta {
  key: keyof RetreatVillaBlocks;
  code: string;
  name: BilingualText;
  capacityPerUnit: number;
  maxUnits: number;
  nightlyRateVnd: number;
}

export interface RetreatModuleLineItem {
  id: keyof RetreatModulesSelection;
  name: BilingualText;
  formulaDetail: BilingualText;
  totalVnd: number;
}

export interface RetreatVillaLineItem {
  key: keyof RetreatVillaBlocks;
  name: BilingualText;
  units: number;
  nights: number;
  nightlyRateVnd: number;
  capacity: number;
  totalVnd: number;
}

export interface RetreatProposalQuote {
  proposalCode: string;
  eventType: RetreatEventType;
  organizationOrCouple: string;
  eventDateIso: string;
  nights: number;
  guestCount: number;
  villaBlocks: RetreatVillaBlocks;
  villaLineItems: RetreatVillaLineItem[];
  totalVillasAllocated: number;
  totalBedCapacity: number;
  capacityDeficit: number;
  villasGrossSubtotalVnd: number;
  groupTierDiscountPercent: number;
  groupDiscountVnd: number;
  villasNetSubtotalVnd: number;
  moduleLineItems: RetreatModuleLineItem[];
  modulesSubtotalVnd: number;
  taxableSubtotalVnd: number;
  serviceChargeVnd: number;
  vatVnd: number;
  directTotalVnd: number;
  directTotalUsd: number;
  otaCommissionRate: number;
  otaEquivalentTotalVnd: number;
  otaEquivalentTotalUsd: number;
  otaSavingsVnd: number;
  otaSavingsUsd: number;
  deposit30Vnd: number;
  deposit30Usd: number;
}

export const OTA_COMMISSION_RATE = 0.18; // 18% saved vs Agoda / Booking.com
export const MIN_RETREAT_GUESTS = 10;
export const MAX_RETREAT_GUESTS = 120;

export const RETREAT_VILLA_TIERS: RetreatVillaTierMeta[] = [
  {
    key: 'oceanfront',
    code: 'V-01',
    name: {
      en: 'Oceanfront Infinity Pool Villa',
      vi: 'Biệt Thự Hồ Bơi Vô Cực Sát Biển',
    },
    capacityPerUnit: 4,
    maxUnits: 14,
    nightlyRateVnd: 21800000,
  },
  {
    key: 'cliffside',
    code: 'V-02',
    name: {
      en: 'Cliffside Sunset Horizon Suite',
      vi: 'Suite Vách Đá Đón Hoàng Hôn',
    },
    capacityPerUnit: 3,
    maxUnits: 10,
    nightlyRateVnd: 24500000,
  },
  {
    key: 'presidential',
    code: 'V-06',
    name: {
      en: 'Presidential Imperial Headland Estate',
      vi: 'Dinh Thự Tổng Thống Mũi Biển Hoàng Gia',
    },
    capacityPerUnit: 10,
    maxUnits: 4,
    nightlyRateVnd: 84000000,
  },
];

export const RETREAT_MODULE_PRICING = {
  galaDinnerPerGuestVnd: 4200000,
  galaProductionSetupVnd: 45000000,
  catamaranPerVesselVnd: 38000000,
  catamaranCapacityPerVessel: 30,
  helipadBaseCharterVnd: 65000000,
  helipadVipFleetPerBatchVnd: 4500000,
  wellnessPerGuestVnd: 2400000,
} as const;

export function clampGuestCount(guests: number): number {
  if (!Number.isFinite(guests)) return 30;
  return Math.max(MIN_RETREAT_GUESTS, Math.min(MAX_RETREAT_GUESTS, Math.round(guests)));
}

/**
 * Recommends a balanced multi-villa allocation across Oceanfront, Cliffside, and Presidential estates
 * capable of accommodating 10-120 guests comfortably.
 */
export function recommendVillaBlocks(rawGuests: number): RetreatVillaBlocks {
  const guests = clampGuestCount(rawGuests);
  const presidential = guests >= 90 ? 4 : guests >= 60 ? 3 : guests >= 30 ? 2 : 1;
  let remaining = Math.max(0, guests - presidential * 10);

  // Split remaining roughly 60% Oceanfront (cap 4) and 40% Cliffside (cap 3)
  let oceanfront = Math.min(14, Math.ceil((remaining * 0.6) / 4));
  remaining = Math.max(0, remaining - oceanfront * 4);
  let cliffside = Math.min(10, Math.ceil(remaining / 3));

  // If still short, add more oceanfront units up to max
  let totalCap = presidential * 10 + oceanfront * 4 + cliffside * 3;
  while (totalCap < guests && oceanfront < 14) {
    oceanfront += 1;
    totalCap += 4;
  }
  while (totalCap < guests && cliffside < 10) {
    cliffside += 1;
    totalCap += 3;
  }

  return { oceanfront, cliffside, presidential };
}

export function getGroupBuyoutDiscountPercent(totalVillas: number): number {
  if (totalVillas >= 16) return 15;
  if (totalVillas >= 10) return 12;
  if (totalVillas >= 5) return 8;
  return 0;
}

export function calculateRetreatProposal(input: RetreatPlannerInput): RetreatProposalQuote {
  const guestCount = clampGuestCount(input.guestCount);
  const nights = Math.max(1, Math.min(7, Math.round(input.nights || 2)));
  const villaBlocks: RetreatVillaBlocks = {
    oceanfront: Math.max(0, Math.min(14, Math.round(input.villaBlocks.oceanfront))),
    cliffside: Math.max(0, Math.min(10, Math.round(input.villaBlocks.cliffside))),
    presidential: Math.max(0, Math.min(4, Math.round(input.villaBlocks.presidential))),
  };

  const villaLineItems: RetreatVillaLineItem[] = RETREAT_VILLA_TIERS.map((tier) => {
    const units = villaBlocks[tier.key];
    return {
      key: tier.key,
      name: tier.name,
      units,
      nights,
      nightlyRateVnd: tier.nightlyRateVnd,
      capacity: units * tier.capacityPerUnit,
      totalVnd: units * nights * tier.nightlyRateVnd,
    };
  }).filter((line) => line.units > 0);

  const totalVillasAllocated =
    villaBlocks.oceanfront + villaBlocks.cliffside + villaBlocks.presidential;
  const totalBedCapacity = villaLineItems.reduce((sum, item) => sum + item.capacity, 0);
  const capacityDeficit = Math.max(0, guestCount - totalBedCapacity);

  const villasGrossSubtotalVnd = villaLineItems.reduce((sum, item) => sum + item.totalVnd, 0);
  const groupTierDiscountPercent = getGroupBuyoutDiscountPercent(totalVillasAllocated);
  const groupDiscountVnd = Math.round((villasGrossSubtotalVnd * groupTierDiscountPercent) / 100);
  const villasNetSubtotalVnd = Math.max(0, villasGrossSubtotalVnd - groupDiscountVnd);

  const moduleLineItems: RetreatModuleLineItem[] = [];

  if (input.modules.galaBeachfrontDinner) {
    const total =
      guestCount * RETREAT_MODULE_PRICING.galaDinnerPerGuestVnd +
      RETREAT_MODULE_PRICING.galaProductionSetupVnd;
    moduleLineItems.push({
      id: 'galaBeachfrontDinner',
      name: {
        en: 'Gala Beachfront Dinner & Coastal Lighting Stage',
        vi: 'Tiệc Gala Bãi Biển & Sân Khấu Ánh Sáng Bờ Biển',
      },
      formulaDetail: {
        en: `${guestCount} guests × 4.2M + 45M coastal staging & acoustic orchestra`,
        vi: `${guestCount} khách × 4,2tr + 45tr dàn dựng bãi biển & ban nhạc acoustic`,
      },
      totalVnd: total,
    });
  }

  if (input.modules.privateCatamaranCharter) {
    const vessels = Math.max(1, Math.ceil(guestCount / RETREAT_MODULE_PRICING.catamaranCapacityPerVessel));
    const total = vessels * RETREAT_MODULE_PRICING.catamaranPerVesselVnd;
    moduleLineItems.push({
      id: 'privateCatamaranCharter',
      name: {
        en: 'Private Catamaran Yacht Charter Fleet',
        vi: 'Đội Du Thuyền Catamaran Riêng Khám Phá Quần Đảo',
      },
      formulaDetail: {
        en: `${vessels} × 68ft luxury catamaran (${RETREAT_MODULE_PRICING.catamaranCapacityPerVessel} guests/vessel) · An Thoi Sunset`,
        vi: `${vessels} du thuyền Catamaran 68ft (${RETREAT_MODULE_PRICING.catamaranCapacityPerVessel} khách/chiếc) · Hoàng hôn An Thới`,
      },
      totalVnd: total,
    });
  }

  if (input.modules.helipadTransfer) {
    const vipBatches = Math.max(1, Math.ceil(guestCount / 20));
    const total =
      RETREAT_MODULE_PRICING.helipadBaseCharterVnd +
      vipBatches * RETREAT_MODULE_PRICING.helipadVipFleetPerBatchVnd;
    moduleLineItems.push({
      id: 'helipadTransfer',
      name: {
        en: 'Private Helipad Dispatch & Maybach Executive Convoy',
        vi: 'Điều Phối Sân Trực Thăng Riêng & Đoàn Xe Maybach VIP',
      },
      formulaDetail: {
        en: `Helipad charter clearance + ${vipBatches} Maybach executive fleet wave(s)`,
        vi: `Cấp phép bãi đáp trực thăng + ${vipBatches} lượt đoàn xe Maybach đón VIP`,
      },
      totalVnd: total,
    });
  }

  if (input.modules.wellnessRetreat) {
    const total = guestCount * RETREAT_MODULE_PRICING.wellnessPerGuestVnd;
    moduleLineItems.push({
      id: 'wellnessRetreat',
      name: {
        en: 'Holistic Wellness Retreat & Overwater Sound Bath',
        vi: 'Chương Trình Wellness Tái Tạo & Chuông Xoay Trên Mặt Nước',
      },
      formulaDetail: {
        en: `${guestCount} guests × 2.4M · Sunrise breathwork, hydrotherapy & aromatherapy`,
        vi: `${guestCount} khách × 2,4tr · Thiền bình minh, thủy trị liệu & tinh dầu`,
      },
      totalVnd: total,
    });
  }

  const modulesSubtotalVnd = moduleLineItems.reduce((sum, item) => sum + item.totalVnd, 0);
  const taxableSubtotalVnd = villasNetSubtotalVnd + modulesSubtotalVnd;
  const serviceChargeVnd = Math.round(taxableSubtotalVnd * SERVICE_CHARGE_RATE);
  const vatVnd = Math.round((taxableSubtotalVnd + serviceChargeVnd) * VAT_RATE);
  const directTotalVnd = taxableSubtotalVnd + serviceChargeVnd + vatVnd;
  const directTotalUsd = vndToUsd(directTotalVnd);

  // 18% OTA Commission Savings vs Agoda / Booking.com:
  // Direct rate = 82% of OTA gross rate => OTA Equivalent = Direct / (1 - 0.18)
  const otaEquivalentTotalVnd = Math.round(directTotalVnd / (1 - OTA_COMMISSION_RATE));
  const otaEquivalentTotalUsd = vndToUsd(otaEquivalentTotalVnd);
  const otaSavingsVnd = Math.max(0, otaEquivalentTotalVnd - directTotalVnd);
  const otaSavingsUsd = vndToUsd(otaSavingsVnd);

  const deposit30Vnd = Math.round((directTotalVnd * DEPOSIT_RATIO) / 10000) * 10000;
  const deposit30Usd = vndToUsd(deposit30Vnd);

  const codeSeed = `${input.eventType}|${input.eventDateIso}|${guestCount}|${totalVillasAllocated}|${modulesSubtotalVnd}`;
  const rawCode = generateBookingCode(codeSeed).replace('AUR-', '');
  const proposalCode = `AUR-EVT-${rawCode}`;

  return {
    proposalCode,
    eventType: input.eventType,
    organizationOrCouple: input.organizationOrCouple.trim() || 'Executive Sanctuary Client',
    eventDateIso: input.eventDateIso,
    nights,
    guestCount,
    villaBlocks,
    villaLineItems,
    totalVillasAllocated,
    totalBedCapacity,
    capacityDeficit,
    villasGrossSubtotalVnd,
    groupTierDiscountPercent,
    groupDiscountVnd,
    villasNetSubtotalVnd,
    moduleLineItems,
    modulesSubtotalVnd,
    taxableSubtotalVnd,
    serviceChargeVnd,
    vatVnd,
    directTotalVnd,
    directTotalUsd,
    otaCommissionRate: OTA_COMMISSION_RATE,
    otaEquivalentTotalVnd,
    otaEquivalentTotalUsd,
    otaSavingsVnd,
    otaSavingsUsd,
    deposit30Vnd,
    deposit30Usd,
  };
}

export function getEventTypeLabel(eventType: RetreatEventType, locale: Locale): string {
  const labels: Record<RetreatEventType, BilingualText> = {
    wedding: {
      en: 'Destination Beachfront Wedding',
      vi: 'Tiệc Cưới Biển Thượng Lưu (Destination Wedding)',
    },
    corporate_mice: {
      en: 'Corporate MICE & Executive Retreat',
      vi: 'Hội Nghị Doanh Nghiệp & Nghỉ Dưỡng Lãnh Đạo (MICE)',
    },
    private_celebration: {
      en: 'Private Peninsula Estate Buyout',
      vi: 'Bao Trọn Phân Khu Biệt Thự & Sự Kiện Riêng Tư',
    },
  };
  return labels[eventType][locale];
}

/**
 * Generates an itemized B2B / Event Executive Proposal in Markdown prefixed with UTF-8 BOM (\uFEFF).
 */
export function generateRetreatProposalMarkdown(
  proposal: RetreatProposalQuote,
  locale: Locale = 'en'
): string {
  const isVi = locale === 'vi';
  const eventLabel = getEventTypeLabel(proposal.eventType, locale);
  const dateDisplay = formatDisplayDate(proposal.eventDateIso, locale);

  const lines: string[] = [
    `# ${isVi ? 'HỒ SƠ ĐỀ XUẤT SỰ KIỆN & NGHỈ DƯỠNG ĐOÀN' : 'EXECUTIVE RETREAT & EVENT PROPOSAL'} — AURELIA PHU QUOC`,
    '',
    `- **${isVi ? 'Mã Đề Xuất' : 'Proposal Reference'}**: \`${proposal.proposalCode}\``,
    `- **${isVi ? 'Loại Hình Sự Kiện' : 'Event Classification'}**: ${eventLabel}`,
    `- **${isVi ? 'Khách Hàng / Doanh Nghiệp' : 'Client / Organization'}**: ${proposal.organizationOrCouple}`,
    `- **${isVi ? 'Ngày Khởi Hành Dự Kiến' : 'Target Event Date'}**: ${dateDisplay} (${proposal.nights} ${isVi ? 'đêm' : 'nights'})`,
    `- **${isVi ? 'Quy Mô Khách Mời' : 'Delegation Size'}**: ${proposal.guestCount} ${isVi ? 'khách' : 'guests'} (${proposal.totalVillasAllocated} ${isVi ? 'biệt thự' : 'villas'} · ${proposal.totalBedCapacity} ${isVi ? 'sức chứa' : 'bed capacity'})`,
    `- **${isVi ? 'Địa Điểm' : 'Venue'}**: ${RESORT_GEO.name}, ${RESORT_GEO.address}`,
    '',
    `## 1. ${isVi ? 'Phân Bổ Quỹ Biệt Thự (Multi-Villa Block)' : 'Multi-Villa Block Allocation'}`,
    '',
    `| ${isVi ? 'Hạng Biệt Thự' : 'Residence Tier'} | ${isVi ? 'Số Căn' : 'Units'} | ${isVi ? 'Số Đêm' : 'Nights'} | ${isVi ? 'Sức Chứa' : 'Capacity'} | ${isVi ? 'Thành Tiền (VNĐ)' : 'Subtotal (VND)'} |`,
    `|---|---:|---:|---:|---:|`,
  ];

  for (const item of proposal.villaLineItems) {
    lines.push(
      `| ${item.name[locale]} | ${item.units} | ${item.nights} | ${item.capacity} | ${formatMoney(item.totalVnd, 'VND', locale)} |`
    );
  }

  lines.push('');
  lines.push(`## 2. ${isVi ? 'Hạng Mục Sự Kiện & Đặc Quyền B2B' : 'Curated Event & MICE Modules'}`);
  lines.push('');
  if (proposal.moduleLineItems.length === 0) {
    lines.push(
      isVi
        ? '_Chưa chọn hạng mục sự kiện bổ sung (chỉ lưu trú đoàn)._'
        : '_No optional event modules selected (accommodation block only)._'
    );
  } else {
    lines.push(
      `| ${isVi ? 'Hạng Mục' : 'Event Module'} | ${isVi ? 'Quy Chuẩn Triển Khai' : 'Specification'} | ${isVi ? 'Chi Phí (VNĐ)' : 'Investment (VND)'} |`
    );
    lines.push('|---|---|---:|');
    for (const mod of proposal.moduleLineItems) {
      lines.push(
        `| ${mod.name[locale]} | ${mod.formulaDetail[locale]} | ${formatMoney(mod.totalVnd, 'VND', locale)} |`
      );
    }
  }

  lines.push('');
  lines.push(`## 3. ${isVi ? 'Tổng Hợp Tài Chính & Tiết Kiệm 18% Phí OTA' : 'Financial Summary & 18% Direct OTA Commission Savings'}`);
  lines.push('');
  lines.push(`- **${isVi ? 'Tiền Biệt Thự Gốc' : 'Gross Villa Block Subtotal'}**: ${formatMoney(proposal.villasGrossSubtotalVnd, 'VND', locale)}`);
  if (proposal.groupDiscountVnd > 0) {
    lines.push(
      `- **${isVi ? `Chiết Khấu Đoàn (${proposal.groupTierDiscountPercent}%)` : `Group Block Privilege (-${proposal.groupTierDiscountPercent}%)`}**: -${formatMoney(proposal.groupDiscountVnd, 'VND', locale)}`
    );
  }
  lines.push(`- **${isVi ? 'Hạng Mục Sự Kiện & MICE' : 'Curated Event Modules'}**: ${formatMoney(proposal.modulesSubtotalVnd, 'VND', locale)}`);
  lines.push(`- **${isVi ? 'Phí Phục Vụ 5%' : '5% Resort Service Charge'}**: ${formatMoney(proposal.serviceChargeVnd, 'VND', locale)}`);
  lines.push(`- **${isVi ? 'Thuế GTGT 10% (VAT)' : '10% Vietnam VAT'}**: ${formatMoney(proposal.vatVnd, 'VND', locale)}`);
  lines.push(`- **${isVi ? 'TỔNG CHI PHÍ ĐẶT TRỰC TIẾP (ĐÃ GỒM THUẾ PHÍ)' : 'TOTAL DIRECT INVESTMENT (TAX INCLUSIVE)'}**: **${formatMoney(proposal.directTotalVnd, 'VND', locale)}** (~$${Math.round(proposal.directTotalUsd).toLocaleString('en-US')} USD)`);
  lines.push('');
  lines.push(`> **${isVi ? 'LỢI THẾ ĐẶT TRỰC TIẾP (TIẾT KIỆM 18% HOA HỒNG OTA)' : 'DIRECT CONTRACT ADVANTAGE (18% OTA COMMISSION SAVED)'}**`);
  lines.push(`> - ${isVi ? 'Giá quy đổi trên Agoda / Booking.com' : 'Comparable Agoda / Booking.com Gross Tariff'}: ${formatMoney(proposal.otaEquivalentTotalVnd, 'VND', locale)} (~$${Math.round(proposal.otaEquivalentTotalUsd).toLocaleString('en-US')} USD)`);
  lines.push(`> - **${isVi ? 'Ngân Sách Tiết Kiệm Ngay (18%)' : 'Immediate Direct Savings (18%)'}**: **${formatMoney(proposal.otaSavingsVnd, 'VND', locale)}** (~$${Math.round(proposal.otaSavingsUsd).toLocaleString('en-US')} USD)`);
  lines.push('');
  lines.push(`## 4. ${isVi ? 'Đặt Cọc Giữ Quỹ Biệt Thự (30% VietQR MBBank)' : '30% Estate Block Retainer (Live MBBank VietQR)'}`);
  lines.push('');
  lines.push(`- **${isVi ? 'Ngân Hàng' : 'Bank'}**: ${VIETQR_ACCOUNT.bankName} (BIN ${VIETQR_ACCOUNT.bankBin})`);
  lines.push(`- **${isVi ? 'Số Tài Khoản' : 'Account Number'}**: \`${VIETQR_ACCOUNT.accountNumber}\``);
  lines.push(`- **${isVi ? 'Chủ Tài Khoản' : 'Beneficiary'}**: ${VIETQR_ACCOUNT.accountName}`);
  lines.push(`- **${isVi ? 'Số Tiền Cọc 30%' : '30% Retainer Due'}**: ${formatMoney(proposal.deposit30Vnd, 'VND', locale)} (~$${Math.round(proposal.deposit30Usd).toLocaleString('en-US')} USD)`);
  lines.push(`- **${isVi ? 'Nội Dung Chuyển Khoản' : 'Transfer Reference'}**: \`${proposal.proposalCode} AURELIA EVENT\``);
  lines.push('');
  lines.push(`---`);
  lines.push(`${RESORT_GEO.name} · Concierge ${RESORT_GEO.phone} · ${RESORT_GEO.email}`);
  lines.push('');

  return `\uFEFF${lines.join('\n')}`;
}
