import { useMemo } from 'react';
import { formatDisplayDate, formatMoney } from '../engines/booking';
import { VIETQR_ACCOUNT, type Currency, type Locale } from '../engines/catalog';
import { buildVietQrEmvPayload } from '../engines/passAndExport';
import {
  MAX_RETREAT_GUESTS,
  MIN_RETREAT_GUESTS,
  RETREAT_VILLA_TIERS,
  recommendVillaBlocks,
  type RetreatEventType,
  type RetreatModulesSelection,
  type RetreatPlannerInput,
  type RetreatProposalQuote,
  type RetreatVillaBlocks,
} from '../engines/retreatPlannerEngine';
import { getCopy } from '../i18n/copy';
import {
  AlertIcon,
  CheckIcon,
  CrownIcon,
  FileTextIcon,
  PrintIcon,
  ShieldCheckIcon,
  UsersIcon,
} from './Icons';
import { VietQrSvg } from './QrMatrixSvg';

interface RetreatPlannerSectionProps {
  locale: Locale;
  currency: Currency;
  plannerInput: RetreatPlannerInput;
  proposal: RetreatProposalQuote;
  onChangeInput: (patch: Partial<RetreatPlannerInput>) => void;
  onExportMarkdown: (proposal: RetreatProposalQuote) => void;
  onPrintA4Proposal: (proposal: RetreatProposalQuote) => void;
}

export function RetreatPlannerSection({
  locale,
  currency,
  plannerInput,
  proposal,
  onChangeInput,
  onExportMarkdown,
  onPrintA4Proposal,
}: RetreatPlannerSectionProps) {
  const copy = getCopy(locale);

  const eventTabs: { id: RetreatEventType; label: string }[] = [
    { id: 'wedding', label: copy.retreats.tabWedding },
    { id: 'corporate_mice', label: copy.retreats.tabMice },
    { id: 'private_celebration', label: copy.retreats.tabCelebration },
  ];

  const moduleMeta: {
    id: keyof RetreatModulesSelection;
    titleEn: string;
    titleVi: string;
    descEn: string;
    descVi: string;
  }[] = [
    {
      id: 'galaBeachfrontDinner',
      titleEn: 'Gala Beachfront Dinner & Stage',
      titleVi: 'Tiệc Gala Bãi Biển & Sân Khấu Ánh Sáng',
      descEn: 'Private white-sand banquet, coastal lighting & live acoustic ensemble',
      descVi: 'Tiệc tối cát trắng, ánh sáng nghệ thuật bờ biển & ban nhạc acoustic',
    },
    {
      id: 'privateCatamaranCharter',
      titleEn: 'Private Catamaran Yacht Charter',
      titleVi: 'Đội Du Thuyền Catamaran Riêng',
      descEn: '68ft sailing catamarans scaled per 30 guests for An Thoi sunset voyage',
      descVi: 'Du thuyền 68ft quy mô 30 khách/chiếc khám phá hoàng hôn quần đảo An Thới',
    },
    {
      id: 'helipadTransfer',
      titleEn: 'Helipad Transfer & Maybach Convoy',
      titleVi: 'Sân Trực Thăng & Đoàn Xe Maybach VIP',
      descEn: 'Direct charter pad dispatch plus synchronized PQC Maybach VIP fleet',
      descVi: 'Điều phối trực thăng riêng kèm đoàn xe Maybach đón VIP sân bay PQC',
    },
    {
      id: 'wellnessRetreat',
      titleEn: 'Holistic Wellness Retreat Buyout',
      titleVi: 'Chương Trình Wellness Tái Tạo Toàn Khu',
      descEn: 'Overwater sound bath, sunrise breathwork & volcanic stone hydrotherapy',
      descVi: 'Chuông xoay trên mặt nước, yoga bình minh & thủy trị liệu đá núi lửa',
    },
  ];

  const capacityPercent = Math.min(
    100,
    Math.round((proposal.totalBedCapacity / Math.max(1, proposal.guestCount)) * 100)
  );

  const retainerMemo = `${proposal.proposalCode} AURELIA EVENT`;
  const retainerVietQr = useMemo(
    () =>
      buildVietQrEmvPayload({
        amountVnd: proposal.deposit30Vnd,
        description: retainerMemo,
      }),
    [proposal.deposit30Vnd, retainerMemo]
  );

  const updateVillaCount = (key: keyof RetreatVillaBlocks, nextCount: number) => {
    const tier = RETREAT_VILLA_TIERS.find((t) => t.key === key);
    const max = tier?.maxUnits ?? 10;
    onChangeInput({
      villaBlocks: {
        ...plannerInput.villaBlocks,
        [key]: Math.max(0, Math.min(max, nextCount)),
      },
    });
  };

  const toggleModule = (key: keyof RetreatModulesSelection) => {
    onChangeInput({
      modules: {
        ...plannerInput.modules,
        [key]: !plannerInput.modules[key],
      },
    });
  };

  const handleGuestChange = (nextGuests: number) => {
    const clamped = Math.max(MIN_RETREAT_GUESTS, Math.min(MAX_RETREAT_GUESTS, nextGuests));
    onChangeInput({ guestCount: clamped });
  };

  return (
    <section
      id="retreats"
      data-testid="retreat-planner-section"
      className="no-print scroll-mt-20 border-b py-16 sm:py-20"
      style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-canvas)' }}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <div className="text-[11px] font-semibold tracking-[0.22em] text-[var(--accent-terracotta)] uppercase">
              {copy.retreats.eyebrow}
            </div>
            <h2 className="font-display mt-2 text-3xl font-semibold text-[var(--ink-primary)] sm:text-4xl lg:text-[42px]">
              {copy.retreats.title}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[var(--ink-secondary)]">
              {copy.retreats.subtitle}
            </p>
          </div>

          {/* Event Type Tabs */}
          <div className="flex flex-wrap gap-2">
            {eventTabs.map((tab) => {
              const active = plannerInput.eventType === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onChangeInput({ eventType: tab.id })}
                  data-testid={`retreat-tab-${tab.id}`}
                  className="cursor-pointer rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors"
                  style={{
                    borderColor: active ? 'var(--accent-terracotta)' : 'var(--border-strong)',
                    backgroundColor: active ? 'var(--accent-terracotta)' : 'var(--bg-surface)',
                    color: active ? '#faf7f2' : 'var(--ink-secondary)',
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Main Split: 7-col Configurator + 5-col Sticky Proposal */}
        <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="space-y-6 lg:col-span-7">
            {/* Block 1: Delegation & Event Scale */}
            <div className="surface-card rounded-2xl p-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
                <label className="flex flex-col gap-1 sm:col-span-6">
                  <span className="text-[11px] font-medium text-[var(--ink-muted)]">
                    {copy.retreats.orgLabel}
                  </span>
                  <input
                    type="text"
                    value={plannerInput.organizationOrCouple}
                    onChange={(e) => onChangeInput({ organizationOrCouple: e.target.value })}
                    data-testid="retreat-org-input"
                    placeholder={copy.retreats.orgPlaceholder}
                    className="rounded-xl border px-3 py-2 text-xs font-medium text-[var(--ink-primary)] focus:border-[var(--accent-terracotta)] focus:outline-none"
                    style={{
                      borderColor: 'var(--border-strong)',
                      backgroundColor: 'var(--bg-canvas)',
                    }}
                  />
                </label>

                <label className="flex flex-col gap-1 sm:col-span-4">
                  <span className="text-[11px] font-medium text-[var(--ink-muted)]">
                    {copy.retreats.dateLabel}
                  </span>
                  <input
                    type="date"
                    value={plannerInput.eventDateIso}
                    onChange={(e) => onChangeInput({ eventDateIso: e.target.value })}
                    className="font-mono-num rounded-xl border px-3 py-2 text-xs font-medium text-[var(--ink-primary)] focus:border-[var(--accent-terracotta)] focus:outline-none"
                    style={{
                      borderColor: 'var(--border-strong)',
                      backgroundColor: 'var(--bg-canvas)',
                    }}
                  />
                </label>

                <label className="flex flex-col gap-1 sm:col-span-2">
                  <span className="text-[11px] font-medium text-[var(--ink-muted)]">
                    {copy.retreats.nightsLabel}
                  </span>
                  <select
                    value={plannerInput.nights}
                    onChange={(e) => onChangeInput({ nights: Number(e.target.value) })}
                    className="font-mono-num rounded-xl border px-2.5 py-2 text-xs font-semibold text-[var(--ink-primary)] focus:border-[var(--accent-terracotta)] focus:outline-none"
                    style={{
                      borderColor: 'var(--border-strong)',
                      backgroundColor: 'var(--bg-canvas)',
                    }}
                  >
                    {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                      <option key={n} value={n}>
                        {n}N
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Guest Count Slider (10 - 120) */}
              <div
                className="mt-5 rounded-xl border p-4"
                style={{
                  borderColor: 'var(--border-hairline)',
                  backgroundColor: 'var(--bg-elevated)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-primary)]">
                    <UsersIcon className="h-4 w-4 text-[var(--accent-terracotta)]" />
                    {copy.retreats.guestsLabel}
                  </span>
                  <div className="flex items-center gap-2">
                    <span
                      data-testid="retreat-guest-count-label"
                      className="font-mono-num text-lg font-bold text-[var(--accent-terracotta)]"
                    >
                      {plannerInput.guestCount}
                    </span>
                    <span className="text-xs text-[var(--ink-muted)]">
                      / {MAX_RETREAT_GUESTS} {copy.villas.guestsUnit}
                    </span>
                  </div>
                </div>

                <input
                  type="range"
                  min={MIN_RETREAT_GUESTS}
                  max={MAX_RETREAT_GUESTS}
                  step={2}
                  value={plannerInput.guestCount}
                  onChange={(e) => handleGuestChange(Number(e.target.value))}
                  data-testid="retreat-guest-slider"
                  aria-label={copy.retreats.guestsLabel}
                  className="mt-3 w-full cursor-pointer accent-[var(--accent-terracotta)]"
                />

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {[20, 48, 80, 120].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          onChangeInput({
                            guestCount: preset,
                            villaBlocks: recommendVillaBlocks(preset),
                          });
                        }}
                        data-testid={`retreat-preset-${preset}`}
                        className="font-mono-num btn-outline cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold"
                      >
                        {preset} {copy.villas.guestsUnit}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onChangeInput({
                        villaBlocks: recommendVillaBlocks(plannerInput.guestCount),
                      })
                    }
                    data-testid="retreat-auto-allocate"
                    className="btn-terracotta cursor-pointer rounded-full px-3 py-1 text-[10px] font-semibold tracking-wider uppercase"
                  >
                    {copy.retreats.autoAllocate}
                  </button>
                </div>
              </div>
            </div>

            {/* Block 2: Multi-Villa Block Allocation */}
            <div className="surface-card rounded-2xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-xs font-semibold tracking-[0.16em] text-[var(--ink-primary)] uppercase">
                  <CrownIcon className="h-4 w-4 text-[var(--accent-terracotta)]" />
                  <span>{copy.retreats.villaBlocksTitle}</span>
                </h3>
                <span className="font-mono-num text-xs font-semibold text-[var(--ink-secondary)]">
                  {proposal.totalVillasAllocated} {locale === 'vi' ? 'biệt thự' : 'villas'} ·{' '}
                  {proposal.totalBedCapacity} {copy.villas.guestsUnit}
                </span>
              </div>

              <div className="mt-4 space-y-3">
                {RETREAT_VILLA_TIERS.map((tier) => {
                  const units = plannerInput.villaBlocks[tier.key];
                  return (
                    <div
                      key={tier.key}
                      className="flex flex-col justify-between gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-center"
                      style={{
                        borderColor:
                          units > 0 ? 'var(--border-strong)' : 'var(--border-hairline)',
                        backgroundColor: 'var(--bg-elevated)',
                      }}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono-num rounded bg-[var(--ink-primary)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--bg-canvas)]">
                            {tier.code}
                          </span>
                          <span className="text-xs font-semibold text-[var(--ink-primary)]">
                            {tier.name[locale]}
                          </span>
                        </div>
                        <div className="font-mono-num mt-1 text-[11px] text-[var(--ink-muted)]">
                          {formatMoney(tier.nightlyRateVnd, currency, locale)} /{' '}
                          {locale === 'vi' ? 'đêm' : 'night'} · {tier.capacityPerUnit}{' '}
                          {copy.villas.guestsUnit}/{locale === 'vi' ? 'căn' : 'villa'} (Max{' '}
                          {tier.maxUnits})
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 self-end sm:self-center">
                        <button
                          type="button"
                          aria-label={`Decrease ${tier.key} villas`}
                          onClick={() => updateVillaCount(tier.key, units - 1)}
                          className="h-7 w-7 cursor-pointer rounded-full border text-sm font-semibold text-[var(--ink-primary)]"
                          style={{ borderColor: 'var(--border-strong)' }}
                        >
                          −
                        </button>
                        <span
                          data-testid={`retreat-units-${tier.key}`}
                          className="font-mono-num w-6 text-center text-sm font-bold text-[var(--ink-primary)]"
                        >
                          {units}
                        </span>
                        <button
                          type="button"
                          aria-label={`Increase ${tier.key} villas`}
                          onClick={() => updateVillaCount(tier.key, units + 1)}
                          className="h-7 w-7 cursor-pointer rounded-full border text-sm font-semibold text-[var(--ink-primary)]"
                          style={{ borderColor: 'var(--border-strong)' }}
                        >
                          +
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Bed Capacity Progress Bar */}
              <div className="mt-4">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-[var(--ink-secondary)]">
                    {copy.retreats.capacityMeter}
                  </span>
                  <span className="font-mono-num font-semibold text-[var(--ink-primary)]">
                    {proposal.totalBedCapacity} / {proposal.guestCount} {copy.villas.guestsUnit}
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${capacityPercent}%`,
                      backgroundColor:
                        proposal.capacityDeficit > 0
                          ? 'var(--accent-terracotta)'
                          : 'var(--accent-sage)',
                    }}
                  />
                </div>
                <div className="mt-2 flex items-center gap-1.5 text-[11px]">
                  {proposal.capacityDeficit > 0 ? (
                    <>
                      <AlertIcon className="h-3.5 w-3.5 shrink-0 text-[var(--accent-terracotta)]" />
                      <span className="text-[var(--accent-terracotta)]">
                        {copy.retreats.capacityWarning} (−{proposal.capacityDeficit}{' '}
                        {copy.villas.guestsUnit})
                      </span>
                    </>
                  ) : (
                    <>
                      <CheckIcon className="h-3.5 w-3.5 shrink-0 text-[var(--accent-sage)]" />
                      <span className="text-[var(--accent-sage)]">{copy.retreats.capacityOk}</span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Block 3: Curated B2B & Event Production Modules */}
            <div className="surface-card rounded-2xl p-5">
              <h3 className="text-xs font-semibold tracking-[0.16em] text-[var(--ink-primary)] uppercase">
                {copy.retreats.modulesTitle}
              </h3>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                {moduleMeta.map((mod) => {
                  const active = plannerInput.modules[mod.id];
                  const activeLine = proposal.moduleLineItems.find((l) => l.id === mod.id);
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      onClick={() => toggleModule(mod.id)}
                      data-testid={`retreat-module-${mod.id}`}
                      className="flex cursor-pointer items-start gap-2.5 rounded-xl border p-3.5 text-left transition-colors"
                      style={{
                        borderColor: active ? 'var(--accent-sage)' : 'var(--border-hairline)',
                        backgroundColor: active ? 'var(--accent-sage-soft)' : 'var(--bg-surface)',
                      }}
                    >
                      <span
                        className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded border"
                        style={{
                          borderColor: active ? 'var(--accent-sage)' : 'var(--border-strong)',
                          backgroundColor: active ? 'var(--accent-sage)' : 'transparent',
                          color: '#faf7f2',
                        }}
                      >
                        {active && <CheckIcon className="h-3 w-3" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-[var(--ink-primary)]">
                          {locale === 'vi' ? mod.titleVi : mod.titleEn}
                        </div>
                        <p className="mt-1 text-[11px] leading-relaxed text-[var(--ink-secondary)]">
                          {locale === 'vi' ? mod.descVi : mod.descEn}
                        </p>
                        {activeLine && (
                          <div className="font-mono-num mt-1.5 text-[11px] font-bold text-[var(--accent-sage)]">
                            {formatMoney(activeLine.totalVnd, currency, locale)}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right 5 Cols: Sticky Itemized Proposal & 18% OTA Savings Dossier */}
          <div className="lg:col-span-5">
            <div className="surface-card sticky top-24 overflow-hidden rounded-2xl p-5 sm:p-6">
              <div
                className="flex items-start justify-between gap-3 border-b pb-4"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                <div>
                  <div className="text-[10px] font-semibold tracking-[0.2em] text-[var(--accent-terracotta)] uppercase">
                    {copy.retreats.proposalTitle}
                  </div>
                  <div className="font-display mt-1 text-2xl font-semibold text-[var(--ink-primary)]">
                    {proposal.organizationOrCouple}
                  </div>
                  <div className="font-mono-num mt-0.5 text-[11px] text-[var(--ink-muted)]">
                    {formatDisplayDate(proposal.eventDateIso, locale)} · {proposal.nights}N ·{' '}
                    {proposal.guestCount} {copy.villas.guestsUnit}
                  </div>
                </div>
                <span className="font-mono-num shrink-0 rounded-lg bg-[var(--ink-primary)] px-2.5 py-1 text-[11px] font-semibold text-[var(--bg-canvas)]">
                  {proposal.proposalCode}
                </span>
              </div>

              {/* Itemized Financials */}
              <dl className="mt-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-[var(--ink-secondary)]">
                    {copy.retreats.villasSubtotal} ({proposal.totalVillasAllocated} ×{' '}
                    {proposal.nights}N)
                  </dt>
                  <dd className="font-mono-num font-semibold text-[var(--ink-primary)]">
                    {formatMoney(proposal.villasGrossSubtotalVnd, currency, locale)}
                  </dd>
                </div>

                {proposal.groupDiscountVnd > 0 && (
                  <div className="flex items-center justify-between gap-2 text-[var(--accent-sage)]">
                    <dt>
                      {copy.retreats.groupPrivilege} (−{proposal.groupTierDiscountPercent}%)
                    </dt>
                    <dd className="font-mono-num font-semibold">
                      −{formatMoney(proposal.groupDiscountVnd, currency, locale)}
                    </dd>
                  </div>
                )}

                {proposal.modulesSubtotalVnd > 0 && (
                  <div className="flex items-center justify-between gap-2">
                    <dt className="text-[var(--ink-secondary)]">
                      {copy.retreats.modulesSubtotal} ({proposal.moduleLineItems.length})
                    </dt>
                    <dd className="font-mono-num font-semibold text-[var(--ink-primary)]">
                      {formatMoney(proposal.modulesSubtotalVnd, currency, locale)}
                    </dd>
                  </div>
                )}

                <div
                  className="border-t pt-2.5"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <div className="flex items-center justify-between gap-2 text-[var(--ink-muted)]">
                    <dt>{copy.booking.serviceChargeRow}</dt>
                    <dd className="font-mono-num">
                      {formatMoney(proposal.serviceChargeVnd, currency, locale)}
                    </dd>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2 text-[var(--ink-muted)]">
                    <dt>{copy.booking.vatRow}</dt>
                    <dd className="font-mono-num">
                      {formatMoney(proposal.vatVnd, currency, locale)}
                    </dd>
                  </div>
                </div>

                {/* Direct Total */}
                <div
                  className="border-t pt-3"
                  style={{ borderColor: 'var(--border-strong)' }}
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <dt className="text-[11px] font-semibold tracking-wider text-[var(--ink-primary)] uppercase">
                      {copy.retreats.directTotal}
                    </dt>
                    <dd
                      data-testid="retreat-direct-total"
                      className="font-mono-num shrink-0 whitespace-nowrap text-lg font-bold text-[var(--ink-primary)] sm:text-xl"
                    >
                      {formatMoney(proposal.directTotalVnd, currency, locale)}
                    </dd>
                  </div>
                  <div className="font-mono-num mt-0.5 text-right text-[11px] text-[var(--ink-muted)]">
                    ≈{' '}
                    {currency === 'VND'
                      ? formatMoney(proposal.directTotalVnd, 'USD', locale)
                      : formatMoney(proposal.directTotalVnd, 'VND', locale)}
                  </div>
                </div>
              </dl>

              {/* 18% OTA Commission Savings Callout */}
              <div
                data-testid="retreat-ota-savings"
                className="mt-4 rounded-xl border p-3.5"
                style={{
                  borderColor: 'var(--accent-sage)',
                  backgroundColor: 'var(--accent-sage-soft)',
                }}
              >
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--accent-sage)]">
                  <ShieldCheckIcon className="h-4 w-4 shrink-0" />
                  <span>{copy.retreats.otaComparisonTitle}</span>
                </div>

                <div className="mt-2.5 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between text-[var(--ink-secondary)]">
                    <span>{copy.retreats.otaGrossLabel}</span>
                    <span className="font-mono-num line-through opacity-75">
                      {formatMoney(proposal.otaEquivalentTotalVnd, currency, locale)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between font-bold text-[var(--accent-sage)]">
                    <span>{copy.retreats.otaSavedLabel}</span>
                    <span className="font-mono-num text-sm">
                      +{formatMoney(proposal.otaSavingsVnd, currency, locale)}
                    </span>
                  </div>
                </div>
              </div>

              {/* 30% MBBank VietQR Retainer Mini Preview */}
              <div
                className="mt-4 flex items-center gap-3.5 rounded-xl border p-3"
                style={{
                  borderColor: 'var(--border-hairline)',
                  backgroundColor: 'var(--bg-elevated)',
                }}
              >
                <div className="shrink-0 rounded-lg border border-[#e2d8c7] bg-white p-1">
                  <VietQrSvg emvPayload={retainerVietQr} className="h-16 w-16" />
                </div>
                <div className="min-w-0 flex-1 text-[11px]">
                  <div className="font-semibold text-[var(--accent-terracotta)]">
                    {copy.retreats.retainer30}
                  </div>
                  <div className="font-mono-num mt-0.5 text-sm font-bold text-[var(--ink-primary)]">
                    {formatMoney(proposal.deposit30Vnd, currency, locale)}
                  </div>
                  <div className="font-mono-num truncate text-[10px] text-[var(--ink-muted)]">
                    {VIETQR_ACCOUNT.bankName} {VIETQR_ACCOUNT.accountNumber} ·{' '}
                    {VIETQR_ACCOUNT.accountName}
                  </div>
                </div>
              </div>

              {/* Export Actions */}
              <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => onExportMarkdown(proposal)}
                  data-testid="retreat-export-md"
                  className="btn-terracotta inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3.5 py-2.5 text-[11px] font-semibold tracking-wider uppercase"
                >
                  <FileTextIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>{copy.retreats.exportMdBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onPrintA4Proposal(proposal)}
                  data-testid="retreat-print-a4"
                  className="btn-outline inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3.5 py-2.5 text-[11px] font-semibold tracking-wider uppercase"
                >
                  <PrintIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>{copy.retreats.printA4Btn}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
