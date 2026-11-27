import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  GUEST_VAULT_ITINERARY_KEY,
  ITINERARY_TEMPLATES,
  addItinerarySlot,
  createDefaultItinerary,
  exportItineraryMarkdown,
  loadItineraryFromVault,
  removeItinerarySlot,
  saveItineraryToVault,
  summarizeItinerary,
} from '../itineraryEngine';

describe('Concierge Day-by-Day Itinerary Builder & Guest Vault Engine', () => {
  const memoryStore = new Map<string, string>();

  beforeEach(() => {
    memoryStore.clear();
    const mockLocalStorage = {
      getItem: (key: string) => memoryStore.get(key) ?? null,
      setItem: (key: string, val: string) => {
        memoryStore.set(key, val);
      },
      removeItem: (key: string) => {
        memoryStore.delete(key);
      },
      clear: () => memoryStore.clear(),
      key: () => null,
      length: 0,
    };
    vi.stubGlobal('window', { localStorage: mockLocalStorage });
  });

  it('provides 8 bilingual concierge templates with zero emojis', () => {
    const emojiRe = /[\u{1F300}-\u{1FAFF}]/u;
    expect(ITINERARY_TEMPLATES).toHaveLength(8);
    for (const tpl of ITINERARY_TEMPLATES) {
      expect(tpl.title.en.length).toBeGreaterThan(5);
      expect(tpl.title.vi.length).toBeGreaterThan(5);
      expect(emojiRe.test(tpl.title.en)).toBe(false);
      expect(emojiRe.test(tpl.title.vi)).toBe(false);
    }
  });

  it('creates a chronologically sorted multi-day default concierge itinerary', () => {
    const defaults = createDefaultItinerary();
    expect(defaults.length).toBeGreaterThanOrEqual(5);
    for (let i = 1; i < defaults.length; i += 1) {
      expect(defaults[i].dayIndex).toBeGreaterThanOrEqual(defaults[i - 1].dayIndex);
    }
  });

  it('adds spa/yacht/chef slots, prevents exact duplicates, and removes cleanly', () => {
    const initial = createDefaultItinerary();
    const afterAdd = addItinerarySlot(initial, {
      dayIndex: 2,
      period: 'evening',
      templateId: 'cellar-sommelier',
      notes: 'Focus on Burgundy whites',
    });
    expect(afterAdd).toHaveLength(initial.length + 1);

    // Duplicate same day + period + template is ignored
    const afterDup = addItinerarySlot(afterAdd, {
      dayIndex: 2,
      period: 'evening',
      templateId: 'cellar-sommelier',
      notes: 'Duplicate',
    });
    expect(afterDup).toHaveLength(afterAdd.length);

    const addedSlot = afterAdd.find((s) => s.templateId === 'cellar-sommelier')!;
    const afterRemove = removeItinerarySlot(afterAdd, addedSlot.id);
    expect(afterRemove).toHaveLength(initial.length);
  });

  it('summarizes stay slots by day with complimentary count and paid concierge total', () => {
    const defaults = createDefaultItinerary();
    const summary = summarizeItinerary(defaults, 3);
    expect(summary.totalSlots).toBe(defaults.length);
    expect(summary.complimentaryCount).toBe(1); // sunrise yoga
    expect(summary.paidConciergeTotalVnd).toBeGreaterThan(30000000);
    expect(summary.byDay[1].length).toBeGreaterThan(0);
    expect(summary.byDay[2].length).toBeGreaterThan(0);
    expect(summary.byDay[3].length).toBeGreaterThan(0);
  });

  it('persists custom stay itinerary in localStorage Guest Vault across reloads', () => {
    const seeded = loadItineraryFromVault();
    expect(memoryStore.has(GUEST_VAULT_ITINERARY_KEY)).toBe(true);

    const updated = addItinerarySlot(seeded, {
      dayIndex: 3,
      period: 'evening',
      templateId: 'starlight-hydro',
      notes: 'Lemongrass infusion',
    });
    saveItineraryToVault(updated);

    const reloaded = loadItineraryFromVault();
    expect(reloaded).toHaveLength(updated.length);
    expect(reloaded.some((s) => s.templateId === 'starlight-hydro')).toBe(true);
  });

  it('exports UTF-8 BOM Markdown itinerary dossier in EN and VI without emojis', () => {
    const defaults = createDefaultItinerary();
    const mdEn = exportItineraryMarkdown(defaults, '2026-12-10', 'Truong Van Tinh', 'en');
    const mdVi = exportItineraryMarkdown(defaults, '2026-12-10', 'Truong Van Tinh', 'vi');
    const emojiRe = /[\u{1F300}-\u{1FAFF}]/u;

    expect(mdEn.startsWith('\uFEFF')).toBe(true);
    expect(mdVi.startsWith('\uFEFF')).toBe(true);
    expect(mdEn).toContain('Truong Van Tinh');
    expect(mdEn).toContain('Day 1');
    expect(mdVi).toContain('Ngày 1');
    expect(emojiRe.test(mdEn)).toBe(false);
    expect(emojiRe.test(mdVi)).toBe(false);
  });
});
