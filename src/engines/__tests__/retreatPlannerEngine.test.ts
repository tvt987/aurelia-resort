import { describe, expect, it } from 'vitest';
import { VIETQR_ACCOUNT } from '../catalog';
import {
  OTA_COMMISSION_RATE,
  calculateRetreatProposal,
  clampGuestCount,
  generateRetreatProposalMarkdown,
  getGroupBuyoutDiscountPercent,
  recommendVillaBlocks,
} from '../retreatPlannerEngine';

describe('Multi-Villa Group, Wedding & Corporate MICE Retreat Planner Engine', () => {
  it('clamps guest count strictly between 10 and 120 guests', () => {
    expect(clampGuestCount(2)).toBe(10);
    expect(clampGuestCount(10)).toBe(10);
    expect(clampGuestCount(64)).toBe(64);
    expect(clampGuestCount(250)).toBe(120);
  });

  it('recommends balanced Oceanfront + Cliffside + Presidential blocks covering all guests from 10 to 120', () => {
    for (const guests of [10, 24, 48, 80, 120]) {
      const blocks = recommendVillaBlocks(guests);
      const totalCapacity =
        blocks.oceanfront * 4 + blocks.cliffside * 3 + blocks.presidential * 10;
      expect(totalCapacity).toBeGreaterThanOrEqual(guests);
      expect(blocks.presidential).toBeGreaterThanOrEqual(1);
    }
  });

  it('applies tiered group villa buyout discounts accurately (0%, 8%, 12%, 15%)', () => {
    expect(getGroupBuyoutDiscountPercent(3)).toBe(0);
    expect(getGroupBuyoutDiscountPercent(5)).toBe(8);
    expect(getGroupBuyoutDiscountPercent(10)).toBe(12);
    expect(getGroupBuyoutDiscountPercent(16)).toBe(15);
  });

  it('calculates itemized villa blocks, all 4 B2B event modules, taxes, and 30% MBBank retainer', () => {
    const proposal = calculateRetreatProposal({
      eventType: 'corporate_mice',
      organizationOrCouple: 'Vertex AI Global Summit',
      eventDateIso: '2027-01-15',
      nights: 3,
      guestCount: 60,
      villaBlocks: { oceanfront: 6, cliffside: 4, presidential: 3 }, // 13 villas => 12% buyout discount, cap 66
      modules: {
        galaBeachfrontDinner: true,
        privateCatamaranCharter: true,
        helipadTransfer: true,
        wellnessRetreat: true,
      },
    });

    expect(proposal.proposalCode).toMatch(/^AUR-EVT-[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/);
    expect(proposal.totalVillasAllocated).toBe(13);
    expect(proposal.totalBedCapacity).toBe(6 * 4 + 4 * 3 + 3 * 10); // 66
    expect(proposal.capacityDeficit).toBe(0);
    expect(proposal.groupTierDiscountPercent).toBe(12);
    expect(proposal.moduleLineItems).toHaveLength(4);

    // Gala: 60 * 4.2M + 45M = 297M
    const gala = proposal.moduleLineItems.find((m) => m.id === 'galaBeachfrontDinner')!;
    expect(gala.totalVnd).toBe(60 * 4200000 + 45000000);

    // Catamaran: ceil(60 / 30) = 2 vessels * 38M = 76M
    const yacht = proposal.moduleLineItems.find((m) => m.id === 'privateCatamaranCharter')!;
    expect(yacht.totalVnd).toBe(2 * 38000000);

    // Helipad: 65M + ceil(60 / 20) * 4.5M = 78.5M
    const heli = proposal.moduleLineItems.find((m) => m.id === 'helipadTransfer')!;
    expect(heli.totalVnd).toBe(65000000 + 3 * 4500000);

    // Wellness: 60 * 2.4M = 144M
    const wellness = proposal.moduleLineItems.find((m) => m.id === 'wellnessRetreat')!;
    expect(wellness.totalVnd).toBe(60 * 2400000);

    // Tax & deposit math
    const expectedSc = Math.round(proposal.taxableSubtotalVnd * 0.05);
    const expectedVat = Math.round((proposal.taxableSubtotalVnd + expectedSc) * 0.1);
    expect(proposal.serviceChargeVnd).toBe(expectedSc);
    expect(proposal.vatVnd).toBe(expectedVat);
    expect(proposal.directTotalVnd).toBe(proposal.taxableSubtotalVnd + expectedSc + expectedVat);
    expect(proposal.deposit30Vnd).toBe(Math.round((proposal.directTotalVnd * 0.3) / 10000) * 10000);
  });

  it('computes exact 18% OTA commission savings vs Agoda / Booking.com', () => {
    const proposal = calculateRetreatProposal({
      eventType: 'wedding',
      organizationOrCouple: 'Minh & Elena Destination Wedding',
      eventDateIso: '2027-02-20',
      nights: 2,
      guestCount: 80,
      villaBlocks: recommendVillaBlocks(80),
      modules: {
        galaBeachfrontDinner: true,
        privateCatamaranCharter: true,
        helipadTransfer: false,
        wellnessRetreat: false,
      },
    });

    expect(proposal.otaCommissionRate).toBe(OTA_COMMISSION_RATE);
    expect(proposal.otaEquivalentTotalVnd).toBeGreaterThan(proposal.directTotalVnd);
    expect(proposal.otaSavingsVnd).toBe(proposal.otaEquivalentTotalVnd - proposal.directTotalVnd);

    const savingsRatio = proposal.otaSavingsVnd / proposal.otaEquivalentTotalVnd;
    expect(savingsRatio).toBeCloseTo(0.18, 4);
  });

  it('flags bed capacity deficit when allocated villas cannot house all guests', () => {
    const underAllocated = calculateRetreatProposal({
      eventType: 'private_celebration',
      organizationOrCouple: 'Family Reunion',
      eventDateIso: '2027-03-10',
      nights: 2,
      guestCount: 50,
      villaBlocks: { oceanfront: 2, cliffside: 1, presidential: 0 }, // capacity = 11
      modules: {
        galaBeachfrontDinner: false,
        privateCatamaranCharter: false,
        helipadTransfer: false,
        wellnessRetreat: false,
      },
    });

    expect(underAllocated.totalBedCapacity).toBe(11);
    expect(underAllocated.capacityDeficit).toBe(39);
  });

  it('exports UTF-8 BOM Markdown executive proposal in EN and VI with MBBank VietQR & zero emojis', () => {
    const proposal = calculateRetreatProposal({
      eventType: 'wedding',
      organizationOrCouple: 'Aurelia Coastal Wedding',
      eventDateIso: '2027-03-18',
      nights: 3,
      guestCount: 40,
      villaBlocks: recommendVillaBlocks(40),
      modules: {
        galaBeachfrontDinner: true,
        privateCatamaranCharter: true,
        helipadTransfer: true,
        wellnessRetreat: true,
      },
    });

    const mdEn = generateRetreatProposalMarkdown(proposal, 'en');
    const mdVi = generateRetreatProposalMarkdown(proposal, 'vi');
    const emojiRe = /[\u{1F300}-\u{1FAFF}]/u;

    expect(mdEn.startsWith('\uFEFF')).toBe(true);
    expect(mdVi.startsWith('\uFEFF')).toBe(true);
    expect(mdEn).toContain('18%');
    expect(mdEn).toContain('Agoda / Booking.com');
    expect(mdEn).toContain(VIETQR_ACCOUNT.bankName);
    expect(mdEn).toContain(VIETQR_ACCOUNT.bankBin);
    expect(mdEn).toContain(VIETQR_ACCOUNT.accountNumber);
    expect(mdEn).toContain(VIETQR_ACCOUNT.accountName);
    expect(mdVi).toContain('TIẾT KIỆM 18% HOA HỒNG OTA');
    expect(mdVi).toContain(proposal.proposalCode);
    expect(emojiRe.test(mdEn)).toBe(false);
    expect(emojiRe.test(mdVi)).toBe(false);
  });
});
