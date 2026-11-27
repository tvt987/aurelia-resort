import { addDaysIso, formatDisplayDate, formatMoney } from './booking';
import { RESORT_GEO, type BilingualText, type Locale } from './catalog';

export type ItineraryPeriod = 'morning' | 'afternoon' | 'sunset' | 'evening';
export type ItineraryCategory = 'spa' | 'yacht' | 'chef' | 'wellness' | 'transfer';

export interface ItineraryTemplate {
  id: string;
  category: ItineraryCategory;
  defaultPeriod: ItineraryPeriod;
  timeLabel: string;
  title: BilingualText;
  location: BilingualText;
  priceVnd: number;
  linkedAddOnId?: string;
}

export interface ItinerarySlot {
  id: string;
  dayIndex: number; // 1-based stay day
  period: ItineraryPeriod;
  timeLabel: string;
  templateId: string;
  category: ItineraryCategory;
  titleEn: string;
  titleVi: string;
  locationEn: string;
  locationVi: string;
  priceVnd: number;
  notes: string;
}

export interface ItinerarySummary {
  totalSlots: number;
  complimentaryCount: number;
  paidConciergeTotalVnd: number;
  byDay: Record<number, ItinerarySlot[]>;
}

export const GUEST_VAULT_ITINERARY_KEY = 'aurelia_guest_vault_itinerary_v2';

const PERIOD_ORDER: Record<ItineraryPeriod, number> = {
  morning: 0,
  afternoon: 1,
  sunset: 2,
  evening: 3,
};

export const ITINERARY_TEMPLATES: ItineraryTemplate[] = [
  {
    id: 'sunrise-yoga',
    category: 'wellness',
    defaultPeriod: 'morning',
    timeLabel: '06:30',
    title: {
      en: 'Sunrise Limestone Yoga & Coastal Breathwork',
      vi: 'Yoga Bình Minh Trên Đá Vôi & Thiền Hơi Thở Biển',
    },
    location: { en: 'Lotus Sanctuary Deck', vi: 'Sàn Gỗ Hồ Sen Tĩnh Lặng' },
    priceVnd: 0,
  },
  {
    id: 'floating-champagne',
    category: 'chef',
    defaultPeriod: 'morning',
    timeLabel: '08:30',
    title: {
      en: 'In-Villa Floating Champagne Breakfast',
      vi: 'Bữa Sáng Nổi Kèm Champagne Tại Hồ Bơi Riêng',
    },
    location: { en: 'Private Villa Infinity Pool', vi: 'Hồ Bơi Vô Cực Tại Biệt Thự' },
    priceVnd: 2400000,
    linkedAddOnId: 'floating-breakfast',
  },
  {
    id: 'overwater-spa',
    category: 'spa',
    defaultPeriod: 'afternoon',
    timeLabel: '14:00',
    title: {
      en: 'Overwater Volcanic Stone Spa & Sound Bath',
      vi: 'Spa Đá Núi Lửa Trên Mặt Nước & Chuông Xoay',
    },
    location: { en: 'Aurelia Holistic Spa Pavilion', vi: 'Nhà Vòm Holistic Spa Trên Nước' },
    priceVnd: 6800000,
    linkedAddOnId: 'couples-spa',
  },
  {
    id: 'catamaran-sunset',
    category: 'yacht',
    defaultPeriod: 'sunset',
    timeLabel: '15:30',
    title: {
      en: 'Private 52ft Sunset Yacht & Reef Voyage',
      vi: 'Hải Trình Du Thuyền Riêng 52ft Ngắm Hoàng Hôn',
    },
    location: { en: 'South Reef Yacht Jetty', vi: 'Bến Du Thuyền Rạn San Hô' },
    priceVnd: 18500000,
    linkedAddOnId: 'sunset-yacht',
  },
  {
    id: 'private-chef-firelight',
    category: 'chef',
    defaultPeriod: 'evening',
    timeLabel: '19:00',
    title: {
      en: 'Private Chef Firelight Lobster & A5 Wagyu Table',
      vi: 'Bếp Trưởng Riêng Nướng Tôm Hùm & Wagyu A5 Bên Biển',
    },
    location: { en: 'Bai Kem Private Sand Alcove', vi: 'Bàn Tiệc Cát Trắng Bãi Kem' },
    priceVnd: 9500000,
    linkedAddOnId: 'beach-firelight',
  },
  {
    id: 'cellar-sommelier',
    category: 'chef',
    defaultPeriod: 'evening',
    timeLabel: '20:30',
    title: {
      en: 'Subterranean Limestone Cellar Vintage Tasting',
      vi: 'Thưởng Vang Cổ Điển Tại Hầm Rượu Đá Vôi',
    },
    location: { en: 'Solis Wine Cellar', vi: 'Hầm Rượu Solis' },
    priceVnd: 2600000,
    linkedAddOnId: 'sommelier-tasting',
  },
  {
    id: 'maybach-vip-escort',
    category: 'transfer',
    defaultPeriod: 'afternoon',
    timeLabel: '13:30',
    title: {
      en: 'Maybach Executive PQC Tarmac Greeting',
      vi: 'Đưa Đón VIP Bằng Maybach Từ Sân Bay PQC',
    },
    location: { en: 'Arrival Pavilion · North Ridge', vi: 'Sảnh Đón VIP Đồi Bắc' },
    priceVnd: 4200000,
    linkedAddOnId: 'airport-limousine',
  },
  {
    id: 'starlight-hydro',
    category: 'spa',
    defaultPeriod: 'evening',
    timeLabel: '21:15',
    title: {
      en: 'Starlight Thermal Hydrotherapy & Herbal Tea',
      vi: 'Thủy Trị Liệu Dưới Ánh Sao & Trà Thảo Mộc',
    },
    location: { en: 'Thermal Mineral Courtyard', vi: 'Vườn Khoáng Nóng Tĩnh Tâm' },
    priceVnd: 3200000,
  },
];

export function sortItinerarySlots(slots: ItinerarySlot[]): ItinerarySlot[] {
  return [...slots].sort((a, b) => {
    if (a.dayIndex !== b.dayIndex) return a.dayIndex - b.dayIndex;
    const pDiff = PERIOD_ORDER[a.period] - PERIOD_ORDER[b.period];
    if (pDiff !== 0) return pDiff;
    return a.timeLabel.localeCompare(b.timeLabel);
  });
}

export function createDefaultItinerary(): ItinerarySlot[] {
  const pick = (
    templateId: string,
    dayIndex: number,
    periodOverride?: ItineraryPeriod,
    notes = ''
  ): ItinerarySlot => {
    const tpl = ITINERARY_TEMPLATES.find((t) => t.id === templateId) ?? ITINERARY_TEMPLATES[0];
    const period = periodOverride ?? tpl.defaultPeriod;
    return {
      id: `slot-d${dayIndex}-${period}-${tpl.id}`,
      dayIndex,
      period,
      timeLabel: tpl.timeLabel,
      templateId: tpl.id,
      category: tpl.category,
      titleEn: tpl.title.en,
      titleVi: tpl.title.vi,
      locationEn: tpl.location.en,
      locationVi: tpl.location.vi,
      priceVnd: tpl.priceVnd,
      notes,
    };
  };

  return sortItinerarySlots([
    pick('maybach-vip-escort', 1, 'afternoon', 'Chilled lemongrass towels & island sparkling water'),
    pick('private-chef-firelight', 1, 'evening', 'Sunset table facing 268° WSW cove'),
    pick('floating-champagne', 2, 'morning', 'Served poolside at 08:30'),
    pick('catamaran-sunset', 2, 'sunset', 'Ruinart Blanc de Blancs chilled onboard'),
    pick('sunrise-yoga', 3, 'morning', 'Complimentary wellness ritual'),
    pick('overwater-spa', 3, 'afternoon', 'Couples 120-min volcanic stone ritual'),
  ]);
}

export function addItinerarySlot(
  current: ItinerarySlot[],
  params: {
    dayIndex: number;
    period?: ItineraryPeriod;
    templateId: string;
    notes?: string;
  }
): ItinerarySlot[] {
  const tpl = ITINERARY_TEMPLATES.find((t) => t.id === params.templateId);
  if (!tpl) return current;
  const dayIndex = Math.max(1, Math.min(14, Math.round(params.dayIndex)));
  const period = params.period ?? tpl.defaultPeriod;

  // Prevent exact duplicate on same day + period + template
  const duplicate = current.some(
    (s) => s.dayIndex === dayIndex && s.period === period && s.templateId === tpl.id
  );
  if (duplicate) return current;

  const newSlot: ItinerarySlot = {
    id: `slot-d${dayIndex}-${period}-${tpl.id}-${Date.now().toString(36)}`,
    dayIndex,
    period,
    timeLabel: tpl.timeLabel,
    templateId: tpl.id,
    category: tpl.category,
    titleEn: tpl.title.en,
    titleVi: tpl.title.vi,
    locationEn: tpl.location.en,
    locationVi: tpl.location.vi,
    priceVnd: tpl.priceVnd,
    notes: (params.notes ?? '').trim(),
  };

  return sortItinerarySlots([...current, newSlot]);
}

export function removeItinerarySlot(current: ItinerarySlot[], slotId: string): ItinerarySlot[] {
  return current.filter((slot) => slot.id !== slotId);
}

export interface BespokeExperienceShortcut {
  id: string;
  templateId: string;
  linkedAddOnId: string;
  defaultDayIndex: number;
  label: BilingualText;
  priceVnd: number;
}

export const BESPOKE_EXPERIENCE_SHORTCUTS: BespokeExperienceShortcut[] = [
  {
    id: 'sunrise-catamaran',
    templateId: 'catamaran-sunset',
    linkedAddOnId: 'sunset-yacht',
    defaultDayIndex: 2,
    label: {
      en: 'Sunrise Catamaran',
      vi: 'Du Thuyền Catamaran Bình Minh',
    },
    priceVnd: 18500000,
  },
  {
    id: 'private-beach-chef',
    templateId: 'private-chef-firelight',
    linkedAddOnId: 'beach-firelight',
    defaultDayIndex: 1,
    label: {
      en: 'Private Beach Chef',
      vi: 'Bếp Trưởng Riêng Bãi Biển',
    },
    priceVnd: 9500000,
  },
  {
    id: 'holistic-spa-ritual',
    templateId: 'overwater-spa',
    linkedAddOnId: 'couples-spa',
    defaultDayIndex: 3,
    label: {
      en: 'Holistic Spa Ritual',
      vi: 'Liệu Trình Holistic Spa',
    },
    priceVnd: 6800000,
  },
  {
    id: 'vip-airport-transfer',
    templateId: 'maybach-vip-escort',
    linkedAddOnId: 'airport-limousine',
    defaultDayIndex: 1,
    label: {
      en: 'VIP Airport Transfer',
      vi: 'Đưa Đón VIP Sân Bay Maybach',
    },
    priceVnd: 4200000,
  },
];

export function moveItinerarySlotDay(
  current: ItinerarySlot[],
  slotId: string,
  targetDayIndex: number,
  maxDays = 7
): ItinerarySlot[] {
  const safeDay = Math.max(1, Math.min(Math.max(1, maxDays), Math.round(targetDayIndex)));
  const exists = current.some((s) => s.id === slotId);
  if (!exists) return current;

  const updated = current.map((slot) =>
    slot.id === slotId ? { ...slot, dayIndex: safeDay } : slot
  );
  return sortItinerarySlots(updated);
}

export function getLinkedAddOnIdForTemplate(templateId: string): string | null {
  const tpl = ITINERARY_TEMPLATES.find((t) => t.id === templateId);
  return tpl?.linkedAddOnId ?? null;
}

export function extractLinkedAddOnIds(slots: ItinerarySlot[]): string[] {
  const result = new Set<string>();
  for (const slot of slots) {
    const linked = getLinkedAddOnIdForTemplate(slot.templateId);
    if (linked) result.add(linked);
  }
  return Array.from(result);
}

export function toggleBespokeExperienceSlot(
  current: ItinerarySlot[],
  templateId: string,
  preferredDayIndex = 1,
  maxDays = 7
): { slots: ItinerarySlot[]; active: boolean; linkedAddOnId: string | null } {
  const linkedAddOnId = getLinkedAddOnIdForTemplate(templateId);
  const existing = current.filter((s) => s.templateId === templateId);
  if (existing.length > 0) {
    return {
      slots: current.filter((s) => s.templateId !== templateId),
      active: false,
      linkedAddOnId,
    };
  }

  const clampedDay = Math.max(1, Math.min(maxDays, preferredDayIndex));
  const next = addItinerarySlot(current, {
    dayIndex: clampedDay,
    templateId,
    notes: 'Synced directly to villa booking folio',
  });
  return {
    slots: next,
    active: true,
    linkedAddOnId,
  };
}

export function summarizeItinerary(slots: ItinerarySlot[], stayDays: number): ItinerarySummary {
  const safeDays = Math.max(1, Math.min(14, stayDays));
  const byDay: Record<number, ItinerarySlot[]> = {};
  for (let d = 1; d <= safeDays; d += 1) {
    byDay[d] = [];
  }

  let complimentaryCount = 0;
  let paidConciergeTotalVnd = 0;

  for (const slot of sortItinerarySlots(slots)) {
    const targetDay = Math.min(safeDays, Math.max(1, slot.dayIndex));
    if (!byDay[targetDay]) byDay[targetDay] = [];
    byDay[targetDay].push(slot);
    if (slot.priceVnd <= 0) complimentaryCount += 1;
    else paidConciergeTotalVnd += slot.priceVnd;
  }

  return {
    totalSlots: slots.length,
    complimentaryCount,
    paidConciergeTotalVnd,
    byDay,
  };
}

export function loadItineraryFromVault(): ItinerarySlot[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return createDefaultItinerary();
    }
    const raw = window.localStorage.getItem(GUEST_VAULT_ITINERARY_KEY);
    if (!raw) {
      const defaults = createDefaultItinerary();
      window.localStorage.setItem(GUEST_VAULT_ITINERARY_KEY, JSON.stringify(defaults));
      return defaults;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return sortItinerarySlots(parsed as ItinerarySlot[]);
    }
  } catch {
    // Fallback gracefully
  }
  return createDefaultItinerary();
}

export function saveItineraryToVault(slots: ItinerarySlot[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(GUEST_VAULT_ITINERARY_KEY, JSON.stringify(sortItinerarySlots(slots)));
  } catch {
    // Ignore restricted quota mode
  }
}

export function exportItineraryMarkdown(
  slots: ItinerarySlot[],
  checkInIso: string,
  guestName: string,
  locale: Locale = 'en'
): string {
  const isVi = locale === 'vi';
  const sorted = sortItinerarySlots(slots);
  const totalVnd = sorted.reduce((sum, s) => sum + s.priceVnd, 0);

  const lines: string[] = [
    `# ${isVi ? 'LỊCH TRÌNH NGHỈ DƯỠNG QUẢN GIA RIÊNG' : 'BESPOKE CONCIERGE STAY ITINERARY'} — AURELIA PHU QUOC`,
    '',
    `- **${isVi ? 'Khách Lưu Trú' : 'Guest'}**: ${guestName.trim() || (isVi ? 'Khách VIP Aurelia' : 'Aurelia VIP Guest')}`,
    `- **${isVi ? 'Ngày Nhận Phòng' : 'Arrival Date'}**: ${formatDisplayDate(checkInIso, locale)}`,
    `- **${isVi ? 'Tổng Hoạt Động' : 'Scheduled Rituals'}**: ${sorted.length}`,
    `- **${isVi ? 'Tổng Chi Phí Concierge Dự Kiến' : 'Estimated Concierge Total'}**: ${formatMoney(totalVnd, 'VND', locale)}`,
    '',
  ];

  const grouped = new Map<number, ItinerarySlot[]>();
  for (const s of sorted) {
    const arr = grouped.get(s.dayIndex) ?? [];
    arr.push(s);
    grouped.set(s.dayIndex, arr);
  }

  for (const [dayIdx, daySlots] of Array.from(grouped.entries()).sort((a, b) => a[0] - b[0])) {
    const dateIso = addDaysIso(checkInIso, dayIdx - 1);
    lines.push(`## ${isVi ? 'Ngày' : 'Day'} ${dayIdx} · ${formatDisplayDate(dateIso, locale)}`);
    lines.push('');
    for (const slot of daySlots) {
      const title = isVi ? slot.titleVi : slot.titleEn;
      const loc = isVi ? slot.locationVi : slot.locationEn;
      const priceStr =
        slot.priceVnd > 0
          ? formatMoney(slot.priceVnd, 'VND', locale)
          : isVi
            ? 'Đặc quyền miễn phí'
            : 'Complimentary';
      lines.push(`- **${slot.timeLabel} (${slot.period.toUpperCase()})** — ${title} · _${loc}_ · **${priceStr}**`);
      if (slot.notes) {
        lines.push(`  - ${isVi ? 'Ghi chú quản gia' : 'Butler note'}: ${slot.notes}`);
      }
    }
    lines.push('');
  }

  lines.push(`---`);
  lines.push(`${RESORT_GEO.name} · 24/7 Butler Desk ${RESORT_GEO.phone}`);
  lines.push('');

  return `\uFEFF${lines.join('\n')}`;
}
