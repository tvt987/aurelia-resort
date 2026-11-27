import { useMemo, useState } from 'react';
import { formatDisplayDate, formatMoney } from '../engines/booking';
import { VILLAS, type Currency, type Locale } from '../engines/catalog';
import { evaluateRateRules } from '../engines/rateRulesEngine';
import {
  calculateRevParForecast,
  MAX_DIRECT_DISCOUNT_PERCENT,
  MAX_PEAK_SURGE_PERCENT,
  MAX_STAY_NIGHTS_LIMIT,
  MIN_DIRECT_DISCOUNT_PERCENT,
  MIN_PEAK_SURGE_PERCENT,
  MIN_STAY_NIGHTS_LIMIT,
} from '../engines/yieldRevenueEngine';
import { getCopy } from '../i18n/copy';
import { CheckIcon, CrownIcon, ShieldCheckIcon, SparkleWaveIcon } from './Icons';

export interface YieldRevenueStudioProps {
  locale: Locale;
  currency: Currency;
  startIso: string;
  selectedVillaId: string;
}

export function YieldRevenueStudio({
  locale,
  currency,
  startIso,
  selectedVillaId,
}: YieldRevenueStudioProps) {
  const copy = getCopy(locale);

  const [scopeVillaId, setScopeVillaId] = useState<'all' | string>('all');
  const [peakWeekendSurge, setPeakWeekendSurge] = useState<number>(18);
  const [directDiscount, setDirectDiscount] = useState<number>(8);
  const [minStayNights, setMinStayNights] = useState<number>(2);
  const [inspectedDayIdx, setInspectedDayIdx] = useState<number | null>(null);

  // Dynamic Hospitality Rate-Rule & Channel Mix Optimizer (v4.0)
  const [earlyBird30D, setEarlyBird30D] = useState<boolean>(false);
  const [longStay5N, setLongStay5N] = useState<boolean>(false);
  const [tetFestivePeak, setTetFestivePeak] = useState<boolean>(false);
  const [directWebVipPerks, setDirectWebVipPerks] = useState<boolean>(true);
  const [ruleStayNights, setRuleStayNights] = useState<number>(5);
  const [baselineOtaOcc, setBaselineOtaOcc] = useState<number>(78);
  const [weekendCompression, setWeekendCompression] = useState<number>(0);

  const rateRuleEval = useMemo(
    () =>
      evaluateRateRules({
        villaId: scopeVillaId,
        nights: ruleStayNights,
        earlyBird30D,
        longStay5N,
        tetFestivePeak,
        directWebVipPerks,
        weekendSurgePercent: weekendCompression,
        baselineOtaOccupancyPercent: baselineOtaOcc,
      }),
    [
      scopeVillaId,
      ruleStayNights,
      earlyBird30D,
      longStay5N,
      tetFestivePeak,
      directWebVipPerks,
      weekendCompression,
      baselineOtaOcc,
    ]
  );

  const forecast = useMemo(
    () =>
      calculateRevParForecast({
        villaId: scopeVillaId,
        startIso,
        horizonDays: 30,
        peakWeekendSurgePercent: peakWeekendSurge,
        directBookingDiscountPercent: directDiscount,
        minStayNights,
      }),
    [scopeVillaId, startIso, peakWeekendSurge, directDiscount, minStayNights]
  );

  const inspectedDay =
    inspectedDayIdx !== null && forecast.days[inspectedDayIdx]
      ? forecast.days[inspectedDayIdx]
      : forecast.peakRevParDay;

  // SVG chart geometry
  const svgW = 760;
  const svgH = 268;
  const padL = 56;
  const padR = 20;
  const padT = 22;
  const padB = 34;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const maxRevPar = useMemo(() => {
    const rawMax = Math.max(
      ...forecast.days.map((d) => Math.max(d.directNetRevParVnd, d.otaNetRevParVnd)),
      1000000
    );
    return Math.ceil((rawMax * 1.14) / 1000000) * 1000000;
  }, [forecast.days]);

  const xFor = (idx: number) =>
    padL + (forecast.days.length > 1 ? (idx / (forecast.days.length - 1)) * plotW : plotW / 2);
  const yForRevPar = (val: number) => padT + plotH - (val / maxRevPar) * plotH;
  const yForOcc = (occPct: number) => padT + plotH - (Math.min(100, Math.max(0, occPct)) / 100) * (plotH * 0.42);

  const directLinePath = forecast.days
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${xFor(i).toFixed(1)} ${yForRevPar(d.directNetRevParVnd).toFixed(1)}`)
    .join(' ');

  const otaLinePath = forecast.days
    .map((d, i) => `${i === 0 ? 'M' : 'L'} ${xFor(i).toFixed(1)} ${yForRevPar(d.otaNetRevParVnd).toFixed(1)}`)
    .join(' ');

  // Margin recovery band polygon between Direct Net RevPAR (top) and OTA Net RevPAR (bottom)
  const recoveryBandPath = (() => {
    if (forecast.days.length === 0) return '';
    const topPts = forecast.days.map(
      (d, i) => `${xFor(i).toFixed(1)},${yForRevPar(d.directNetRevParVnd).toFixed(1)}`
    );
    const botPts = [...forecast.days]
      .reverse()
      .map(
        (d, revIdx) =>
          `${xFor(forecast.days.length - 1 - revIdx).toFixed(1)},${yForRevPar(d.otaNetRevParVnd).toFixed(1)}`
      );
    return `M ${topPts.join(' L ')} L ${botPts.join(' L ')} Z`;
  })();

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => {
    const value = Math.round(maxRevPar * ratio);
    return {
      ratio,
      y: padT + plotH - ratio * plotH,
      label:
        currency === 'USD'
          ? `$${Math.round(value / 25400).toLocaleString('en-US')}`
          : `${(value / 1000000).toFixed(0)}M`,
    };
  });

  const applyPreset = (preset: 'balanced' | 'peak' | 'direct') => {
    if (preset === 'balanced') {
      setPeakWeekendSurge(18);
      setDirectDiscount(8);
      setMinStayNights(2);
    } else if (preset === 'peak') {
      setPeakWeekendSurge(32);
      setDirectDiscount(5);
      setMinStayNights(3);
    } else {
      setPeakWeekendSurge(22);
      setDirectDiscount(12);
      setMinStayNights(2);
    }
  };

  return (
    <section
      id="yield-studio"
      data-testid="yield-revenue-studio"
      className="no-print scroll-mt-20 border-b py-16 sm:py-20"
      style={{
        borderColor: 'var(--border-hairline)',
        backgroundColor: 'var(--bg-canvas)',
      }}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Editorial Header */}
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <div className="text-[11px] font-semibold tracking-[0.22em] text-[var(--accent-terracotta)] uppercase">
              {copy.yieldStudio.eyebrow}
            </div>
            <h2 className="font-display mt-2 text-3xl font-semibold text-[var(--ink-primary)] sm:text-4xl lg:text-[42px]">
              {copy.yieldStudio.title}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[var(--ink-secondary)]">
              {copy.yieldStudio.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => applyPreset('balanced')}
              data-testid="yield-preset-balanced"
              className="btn-outline cursor-pointer rounded-full px-3 py-1.5 text-[11px] font-semibold uppercase"
            >
              {copy.yieldStudio.presetConservative}
            </button>
            <button
              type="button"
              onClick={() => applyPreset('peak')}
              data-testid="yield-preset-peak"
              className="btn-outline cursor-pointer rounded-full px-3 py-1.5 text-[11px] font-semibold uppercase"
            >
              {copy.yieldStudio.presetPeakYield}
            </button>
            <button
              type="button"
              onClick={() => applyPreset('direct')}
              data-testid="yield-preset-direct"
              className="btn-terracotta cursor-pointer rounded-full px-3.5 py-1.5 text-[11px] font-semibold uppercase"
            >
              {copy.yieldStudio.presetDirectBlitz}
            </button>
          </div>
        </div>

        {/* Studio Main Grid */}
        <div className="mt-10 grid grid-cols-1 gap-7 lg:grid-cols-12">
          {/* Left 4 Cols: GM Control Console */}
          <div className="surface-card flex flex-col justify-between rounded-2xl p-5 sm:p-6 lg:col-span-4">
            <div className="space-y-5">
              {/* Scope Selector */}
              <div>
                <label className="flex flex-col gap-1.5">
                  <span className="text-[11px] font-semibold tracking-[0.14em] text-[var(--ink-muted)] uppercase">
                    {copy.yieldStudio.scopeLabel}
                  </span>
                  <select
                    value={scopeVillaId}
                    onChange={(e) => {
                      setScopeVillaId(e.target.value);
                      setInspectedDayIdx(null);
                    }}
                    data-testid="yield-scope-select"
                    className="rounded-xl border px-3 py-2.5 text-xs font-semibold text-[var(--ink-primary)] focus:border-[var(--accent-terracotta)] focus:outline-none"
                    style={{
                      borderColor: 'var(--border-strong)',
                      backgroundColor: 'var(--bg-canvas)',
                    }}
                  >
                    <option value="all">{copy.yieldStudio.allEstateOption}</option>
                    {VILLAS.map((villa) => (
                      <option key={villa.id} value={villa.id}>
                        {villa.code} · {villa.name[locale]}
                        {villa.id === selectedVillaId ? ' *' : ''}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Control 1: Peak Weekend Surge (+0% to +45%) */}
              <div
                className="rounded-xl border p-4"
                style={{
                  borderColor: 'var(--border-hairline)',
                  backgroundColor: 'var(--bg-elevated)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="yield-surge-slider"
                    className="text-xs font-semibold text-[var(--ink-primary)]"
                  >
                    {copy.yieldStudio.surgeLabel}
                  </label>
                  <span
                    data-testid="yield-surge-value"
                    className="font-mono-num rounded-full bg-[var(--accent-terracotta)] px-2.5 py-0.5 text-xs font-bold text-[#faf7f2]"
                  >
                    +{peakWeekendSurge}%
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[var(--ink-muted)]">
                  {copy.yieldStudio.surgeRangeNote}
                </p>
                <input
                  id="yield-surge-slider"
                  data-testid="yield-surge-slider"
                  type="range"
                  min={MIN_PEAK_SURGE_PERCENT}
                  max={MAX_PEAK_SURGE_PERCENT}
                  step={1}
                  value={peakWeekendSurge}
                  onChange={(e) => setPeakWeekendSurge(Number(e.target.value))}
                  className="mt-3 w-full cursor-pointer accent-[var(--accent-terracotta)]"
                />
                <div className="font-mono-num mt-1 flex justify-between text-[10px] text-[var(--ink-muted)]">
                  <span>+0%</span>
                  <span>+15%</span>
                  <span>+30%</span>
                  <span>+45%</span>
                </div>
              </div>

              {/* Control 2: Direct Booking Discount (0% to 15%) */}
              <div
                className="rounded-xl border p-4"
                style={{
                  borderColor: 'var(--border-hairline)',
                  backgroundColor: 'var(--bg-elevated)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="yield-discount-slider"
                    className="text-xs font-semibold text-[var(--ink-primary)]"
                  >
                    {copy.yieldStudio.discountLabel}
                  </label>
                  <span
                    data-testid="yield-discount-value"
                    className="font-mono-num rounded-full bg-[var(--accent-sage)] px-2.5 py-0.5 text-xs font-bold text-[#faf7f2]"
                  >
                    -{directDiscount}%
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-[var(--ink-muted)]">
                  {copy.yieldStudio.discountRangeNote}
                </p>
                <input
                  id="yield-discount-slider"
                  data-testid="yield-discount-slider"
                  type="range"
                  min={MIN_DIRECT_DISCOUNT_PERCENT}
                  max={MAX_DIRECT_DISCOUNT_PERCENT}
                  step={1}
                  value={directDiscount}
                  onChange={(e) => setDirectDiscount(Number(e.target.value))}
                  className="mt-3 w-full cursor-pointer accent-[var(--accent-sage)]"
                />
                <div className="font-mono-num mt-1 flex justify-between text-[10px] text-[var(--ink-muted)]">
                  <span>0%</span>
                  <span>5%</span>
                  <span>10%</span>
                  <span>15%</span>
                </div>
              </div>

              {/* Control 3: Minimum Length of Stay (1-5 nights) */}
              <div
                className="rounded-xl border p-4"
                style={{
                  borderColor: 'var(--border-hairline)',
                  backgroundColor: 'var(--bg-elevated)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--ink-primary)]">
                    {copy.yieldStudio.minStayLabel}
                  </span>
                  <span
                    data-testid="yield-minstay-value"
                    className="font-mono-num text-xs font-bold text-[var(--ink-primary)]"
                  >
                    {minStayNights} {copy.yieldStudio.minStayUnit}
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-5 gap-1.5">
                  {[1, 2, 3, 4, 5].map((n) => {
                    const active = minStayNights === n;
                    return (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setMinStayNights(n)}
                        data-testid={`yield-minstay-${n}`}
                        className="font-mono-num cursor-pointer rounded-lg border py-1.5 text-xs font-semibold transition-colors"
                        style={{
                          borderColor: active
                            ? 'var(--accent-terracotta)'
                            : 'var(--border-strong)',
                          backgroundColor: active
                            ? 'var(--accent-terracotta)'
                            : 'var(--bg-surface)',
                          color: active ? '#faf7f2' : 'var(--ink-primary)',
                        }}
                      >
                        {n}N
                      </button>
                    );
                  })}
                </div>
                <input
                  aria-label={copy.yieldStudio.minStayLabel}
                  data-testid="yield-minstay-slider"
                  type="range"
                  min={MIN_STAY_NIGHTS_LIMIT}
                  max={MAX_STAY_NIGHTS_LIMIT}
                  step={1}
                  value={minStayNights}
                  onChange={(e) => setMinStayNights(Number(e.target.value))}
                  className="mt-2.5 w-full cursor-pointer accent-[var(--accent-terracotta)]"
                />
              </div>
            </div>

            {/* Direct Channel Share & Annualized Recapture Footnote */}
            <div
              className="mt-5 rounded-xl border p-4"
              style={{
                borderColor: 'var(--accent-sage)',
                backgroundColor: 'var(--accent-sage-soft)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-[var(--accent-sage)] uppercase">
                  <ShieldCheckIcon className="h-4 w-4" />
                  {copy.yieldStudio.directShareLabel}
                </span>
                <span
                  data-testid="yield-direct-share"
                  className="font-mono-num text-sm font-bold text-[var(--accent-sage)]"
                >
                  {forecast.directChannelSharePercent}%
                </span>
              </div>
              <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-surface)]">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${forecast.directChannelSharePercent}%`,
                    backgroundColor: 'var(--accent-sage)',
                  }}
                />
              </div>
              <div className="mt-3 flex items-baseline justify-between gap-2 border-t pt-2.5" style={{ borderColor: 'color-mix(in srgb, var(--accent-sage) 26%, transparent)' }}>
                <span className="text-[11px] font-medium text-[var(--ink-secondary)]">
                  {copy.yieldStudio.annualizedRecoveryLabel}
                </span>
                <span
                  data-testid="yield-annual-recovery"
                  className="font-mono-num text-sm font-bold text-[var(--ink-primary)]"
                >
                  +{formatMoney(forecast.annualizedProfitRecoveryVnd, currency, locale)}
                </span>
              </div>
            </div>
          </div>

          {/* Right 8 Cols: KPI Strip + 30-Day RevPAR SVG Visualization */}
          <div className="flex flex-col gap-5 lg:col-span-8">
            {/* 4 Executive Metric Cards */}
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
              <div className="surface-card rounded-2xl p-4">
                <div className="text-[10px] font-semibold tracking-[0.14em] text-[var(--accent-sage)] uppercase">
                  {copy.yieldStudio.directRevParLabel}
                </div>
                <div
                  data-testid="yield-direct-revpar"
                  className="font-mono-num mt-2 text-xl font-bold text-[var(--ink-primary)]"
                >
                  {formatMoney(forecast.avgDirectNetRevParVnd, currency, locale)}
                </div>
                <div className="font-mono-num mt-1 text-[11px] font-semibold text-[var(--accent-sage)]">
                  +{forecast.revParLiftPercent}% vs OTA
                </div>
              </div>

              <div className="surface-card rounded-2xl p-4">
                <div className="text-[10px] font-semibold tracking-[0.14em] text-[var(--ink-muted)] uppercase">
                  {copy.yieldStudio.otaRevParLabel}
                </div>
                <div
                  data-testid="yield-ota-revpar"
                  className="font-mono-num mt-2 text-xl font-bold text-[var(--ink-secondary)]"
                >
                  {formatMoney(forecast.avgOtaNetRevParVnd, currency, locale)}
                </div>
                <div className="font-mono-num mt-1 text-[11px] text-[var(--ink-muted)]">
                  {copy.yieldStudio.avgAdrLabel}: {formatMoney(forecast.avgDirectNetAdrVnd, currency, locale)}
                </div>
              </div>

              <div
                className="surface-card rounded-2xl p-4"
                style={{
                  borderColor: 'var(--accent-terracotta)',
                  backgroundColor: 'var(--bg-elevated)',
                }}
              >
                <div className="flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.14em] text-[var(--accent-terracotta)] uppercase">
                  <CrownIcon className="h-3.5 w-3.5" />
                  <span>{copy.yieldStudio.monthlyRecoveryLabel}</span>
                </div>
                <div
                  data-testid="yield-monthly-recovery"
                  className="font-mono-num mt-2 text-xl font-bold text-[var(--accent-terracotta)]"
                >
                  +{formatMoney(forecast.monthlyProfitRecoveryVnd, currency, locale)}
                </div>
                <div className="font-mono-num mt-1 text-[11px] text-[var(--ink-secondary)]">
                  {forecast.inventoryUnits} {locale === 'vi' ? 'biệt thự · 30 ngày' : 'villas · 30 days'}
                </div>
              </div>

              <div className="surface-card rounded-2xl p-4">
                <div className="text-[10px] font-semibold tracking-[0.14em] text-[var(--ink-muted)] uppercase">
                  {copy.yieldStudio.avgOccLabel}
                </div>
                <div
                  data-testid="yield-occupancy-kpi"
                  className="font-mono-num mt-2 text-xl font-bold text-[var(--ink-primary)]"
                >
                  {forecast.avgOccupancyPercent.toFixed(1)}%
                </div>
                <div className="font-mono-num mt-1 text-[11px] text-[var(--ink-muted)]">
                  {locale === 'vi' ? forecast.villaNameVi : forecast.villaNameEn}
                </div>
              </div>
            </div>

            {/* Interactive SVG Comparison Chart */}
            <div className="surface-card rounded-2xl p-5">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-xs font-semibold tracking-[0.14em] text-[var(--ink-primary)] uppercase">
                    {copy.yieldStudio.chartTitle}
                  </h3>
                  <p className="mt-0.5 text-[11px] text-[var(--ink-muted)]">
                    {copy.yieldStudio.inspectDayHint}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium">
                  <span className="inline-flex items-center gap-1.5 text-[var(--ink-primary)]">
                    <span className="h-2.5 w-2.5 rounded-full bg-[var(--accent-sage)]" />
                    {copy.yieldStudio.chartLegendDirect}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-[var(--ink-secondary)]">
                    <span className="h-2.5 w-2.5 rounded-full bg-[var(--accent-terracotta)]" />
                    {copy.yieldStudio.chartLegendOta}
                  </span>
                </div>
              </div>

              <div className="mt-4 overflow-x-auto">
                <svg
                  viewBox={`0 0 ${svgW} ${svgH}`}
                  className="h-auto w-full min-w-[540px]"
                  role="img"
                  aria-label={copy.yieldStudio.chartTitle}
                  data-testid="yield-svg-chart"
                >
                  {/* Horizontal Gridlines & Y-Axis Labels */}
                  {yTicks.map((tick) => (
                    <g key={tick.ratio}>
                      <line
                        x1={padL}
                        x2={svgW - padR}
                        y1={tick.y}
                        y2={tick.y}
                        stroke="var(--border-hairline)"
                        strokeWidth="1"
                        strokeDasharray={tick.ratio === 0 ? undefined : '3 4'}
                      />
                      <text
                        x={padL - 8}
                        y={tick.y + 3.5}
                        textAnchor="end"
                        fontSize="10"
                        className="font-mono-num"
                        fill="var(--ink-muted)"
                      >
                        {tick.label}
                      </text>
                    </g>
                  ))}

                  {/* Occupancy Subtle Background Bars */}
                  {forecast.days.map((d, i) => {
                    const barW = Math.max(8, plotW / forecast.days.length - 5);
                    const bx = xFor(i) - barW / 2;
                    const by = yForOcc(d.projectedOccupancyPercent);
                    const bh = padT + plotH - by;
                    const isSelected = inspectedDay.isoDate === d.isoDate;
                    return (
                      <rect
                        key={`occ-${d.isoDate}`}
                        x={bx}
                        y={by}
                        width={barW}
                        height={Math.max(2, bh)}
                        rx="2"
                        fill={
                          isSelected
                            ? 'color-mix(in srgb, var(--accent-brass) 42%, transparent)'
                            : d.isWeekend
                              ? 'color-mix(in srgb, var(--accent-terracotta) 16%, transparent)'
                              : 'color-mix(in srgb, var(--accent-sage) 12%, transparent)'
                        }
                      />
                    );
                  })}

                  {/* Profit Recovery Band Between Direct & OTA Net RevPAR */}
                  <path
                    d={recoveryBandPath}
                    fill="color-mix(in srgb, var(--accent-sage) 18%, transparent)"
                  />

                  {/* OTA 18%-Commission Net RevPAR Line */}
                  <path
                    d={otaLinePath}
                    fill="none"
                    stroke="var(--accent-terracotta)"
                    strokeWidth="2.2"
                    strokeDasharray="6 4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  {/* Direct Net RevPAR Line */}
                  <path
                    d={directLinePath}
                    fill="none"
                    stroke="var(--accent-sage)"
                    strokeWidth="2.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  {/* Interactive Day Hit Columns & Nodes */}
                  {forecast.days.map((d, i) => {
                    const cx = xFor(i);
                    const cyDirect = yForRevPar(d.directNetRevParVnd);
                    const cyOta = yForRevPar(d.otaNetRevParVnd);
                    const isSelected = inspectedDay.isoDate === d.isoDate;
                    const showXLabel = i === 0 || i === forecast.days.length - 1 || i % 5 === 0;
                    const colW = plotW / Math.max(1, forecast.days.length);

                    return (
                      <g
                        key={d.isoDate}
                        className="cursor-pointer"
                        data-testid={`yield-day-bar-${d.dayIndex}`}
                        onMouseEnter={() => setInspectedDayIdx(i)}
                        onClick={() => setInspectedDayIdx(i)}
                      >
                        <rect
                          x={cx - colW / 2}
                          y={padT}
                          width={colW}
                          height={plotH}
                          fill="transparent"
                        />
                        {isSelected && (
                          <line
                            x1={cx}
                            x2={cx}
                            y1={padT}
                            y2={padT + plotH}
                            stroke="var(--accent-brass)"
                            strokeWidth="1.2"
                            strokeDasharray="2 2"
                          />
                        )}
                        <circle
                          cx={cx}
                          cy={cyOta}
                          r={isSelected ? 4 : 2.2}
                          fill="var(--accent-terracotta)"
                        />
                        <circle
                          cx={cx}
                          cy={cyDirect}
                          r={isSelected ? 4.8 : 2.8}
                          fill="var(--accent-sage)"
                          stroke="var(--bg-surface)"
                          strokeWidth="1.4"
                        />
                        {showXLabel && (
                          <text
                            x={cx}
                            y={svgH - 10}
                            textAnchor="middle"
                            fontSize="10"
                            className="font-mono-num"
                            fill="var(--ink-muted)"
                          >
                            D{d.dayIndex}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </svg>
              </div>

              {/* Inspected Day Telemetry Footer */}
              <div
                className="mt-4 grid grid-cols-2 gap-3 rounded-xl border p-3.5 sm:grid-cols-5"
                style={{
                  borderColor: 'var(--border-hairline)',
                  backgroundColor: 'var(--bg-elevated)',
                }}
              >
                <div>
                  <div className="text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                    {inspectedDay.isoDate === forecast.peakRevParDay.isoDate
                      ? copy.yieldStudio.peakDayTag
                      : `${locale === 'vi' ? 'Ngày' : 'Day'} ${inspectedDay.dayIndex}`}
                  </div>
                  <div className="font-mono-num mt-0.5 text-xs font-bold text-[var(--ink-primary)]">
                    {formatDisplayDate(inspectedDay.isoDate, locale)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                    {copy.yieldStudio.chartLegendOcc}
                  </div>
                  <div className="font-mono-num mt-0.5 text-xs font-bold text-[var(--ink-primary)]">
                    {inspectedDay.projectedOccupancyPercent.toFixed(1)}% ({inspectedDay.occupiedVillas}V)
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold tracking-wider text-[var(--accent-sage)] uppercase">
                    Direct RevPAR
                  </div>
                  <div className="font-mono-num mt-0.5 text-xs font-bold text-[var(--accent-sage)]">
                    {formatMoney(inspectedDay.directNetRevParVnd, currency, locale)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                    OTA Net (-18%)
                  </div>
                  <div className="font-mono-num mt-0.5 text-xs font-bold text-[var(--ink-secondary)]">
                    {formatMoney(inspectedDay.otaNetRevParVnd, currency, locale)}
                  </div>
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <div className="text-[10px] font-semibold tracking-wider text-[var(--accent-terracotta)] uppercase">
                    {locale === 'vi' ? 'Thu Hồi / Ngày' : 'Daily Recovery'}
                  </div>
                  <div className="font-mono-num mt-0.5 text-xs font-bold text-[var(--accent-terracotta)]">
                    +{formatMoney(inspectedDay.dailyProfitRecoveryVnd, currency, locale)}
                  </div>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--ink-muted)]">
                <span className="inline-flex items-center gap-1.5">
                  <SparkleWaveIcon className="h-3.5 w-3.5 text-[var(--accent-terracotta)]" />
                  {copy.yieldStudio.otaSavedCaption}
                </span>
                <span className="font-mono-num rounded-full border px-2.5 py-0.5 text-[10px] font-semibold" style={{ borderColor: 'var(--border-strong)' }}>
                  API Parity: POST /api/v1/yield/revpar-forecast
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* v4.0 Dynamic Hospitality Rate-Rule & Channel Mix Optimizer */}
        <div
          data-testid="rate-rules-optimizer"
          className="surface-card mt-8 rounded-2xl p-5 sm:p-6 lg:p-7"
        >
          <div className="flex flex-col gap-4 border-b pb-5 lg:flex-row lg:items-end lg:justify-between" style={{ borderColor: 'var(--border-hairline)' }}>
            <div className="max-w-3xl">
              <div className="text-[11px] font-semibold tracking-[0.2em] text-[var(--accent-terracotta)] uppercase">
                {copy.rateRules.eyebrow}
              </div>
              <h3 className="font-display mt-1.5 text-2xl font-semibold text-[var(--ink-primary)] sm:text-3xl">
                {copy.rateRules.title}
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-[var(--ink-secondary)] sm:text-sm">
                {copy.rateRules.subtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span
                data-testid="rate-rule-guardrail-badge"
                className="font-mono-num inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold"
                style={{
                  borderColor:
                    rateRuleEval.floorGuardrailApplied || rateRuleEval.capGuardrailApplied
                      ? 'var(--accent-terracotta)'
                      : 'var(--accent-sage)',
                  backgroundColor:
                    rateRuleEval.floorGuardrailApplied || rateRuleEval.capGuardrailApplied
                      ? 'color-mix(in srgb, var(--accent-terracotta) 12%, var(--bg-surface))'
                      : 'var(--accent-sage-soft)',
                  color:
                    rateRuleEval.floorGuardrailApplied || rateRuleEval.capGuardrailApplied
                      ? 'var(--accent-terracotta)'
                      : 'var(--accent-sage)',
                }}
              >
                <ShieldCheckIcon className="h-3.5 w-3.5" />
                {rateRuleEval.floorGuardrailApplied
                  ? copy.rateRules.floorGuardrailBadge
                  : rateRuleEval.capGuardrailApplied
                    ? copy.rateRules.capGuardrailBadge
                    : copy.rateRules.guardrailClearBadge}
              </span>
              <span
                className="font-mono-num rounded-full border px-2.5 py-1 text-[10px] font-semibold text-[var(--ink-muted)]"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                {copy.rateRules.apiParityBadge}
              </span>
            </div>
          </div>

          {/* 4 Interactive Revenue Management Rule Toggle Cards */}
          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {[
              {
                id: 'early-bird',
                testId: 'rate-rule-early-bird',
                active: earlyBird30D,
                onToggle: () => setEarlyBird30D((v) => !v),
                badge: '-15%',
                accent: 'var(--accent-sage)',
                rule: rateRuleEval.appliedRules[0],
              },
              {
                id: 'long-stay',
                testId: 'rate-rule-long-stay',
                active: longStay5N,
                onToggle: () => {
                  setLongStay5N((v) => {
                    const next = !v;
                    if (next && ruleStayNights < 5) setRuleStayNights(5);
                    return next;
                  });
                },
                badge: '-12%',
                accent: 'var(--accent-sage)',
                rule: rateRuleEval.appliedRules[1],
              },
              {
                id: 'tet-peak',
                testId: 'rate-rule-tet-peak',
                active: tetFestivePeak,
                onToggle: () => setTetFestivePeak((v) => !v),
                badge: '+45%',
                accent: 'var(--accent-terracotta)',
                rule: rateRuleEval.appliedRules[2],
              },
              {
                id: 'vip-perks',
                testId: 'rate-rule-vip-perks',
                active: directWebVipPerks,
                onToggle: () => setDirectWebVipPerks((v) => !v),
                badge: 'VIP vs 18%',
                accent: 'var(--accent-brass)',
                rule: rateRuleEval.appliedRules[3],
              },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                role="switch"
                aria-checked={item.active}
                data-testid={item.testId}
                onClick={item.onToggle}
                className="flex cursor-pointer flex-col justify-between rounded-xl border p-4 text-left transition-all"
                style={{
                  borderColor: item.active ? item.accent : 'var(--border-hairline)',
                  backgroundColor: item.active
                    ? 'color-mix(in srgb, var(--bg-elevated) 85%, transparent)'
                    : 'var(--bg-canvas)',
                  boxShadow: item.active ? '0 8px 20px -16px rgba(28,25,23,0.45)' : undefined,
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <span
                    className="font-mono-num rounded-full px-2.5 py-0.5 text-[11px] font-bold text-[#faf7f2]"
                    style={{ backgroundColor: item.active ? item.accent : 'var(--ink-muted)' }}
                  >
                    {item.badge}
                  </span>
                  <span
                    className="inline-flex h-5 w-5 items-center justify-center rounded-full border transition-colors"
                    style={{
                      borderColor: item.active ? item.accent : 'var(--border-strong)',
                      backgroundColor: item.active ? item.accent : 'transparent',
                      color: '#faf7f2',
                    }}
                  >
                    {item.active && <CheckIcon className="h-3 w-3" />}
                  </span>
                </div>
                <div className="mt-3">
                  <div className="text-xs font-bold text-[var(--ink-primary)]">
                    {locale === 'vi' ? item.rule.labelVi : item.rule.labelEn}
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-[var(--ink-secondary)]">
                    {locale === 'vi' ? item.rule.summaryVi : item.rule.summaryEn}
                  </p>
                </div>
              </button>
            ))}
          </div>

          {/* Stay Length / OTA Baseline / Weekend Compression Controls */}
          <div
            className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-xl border px-4 py-3"
            style={{
              borderColor: 'var(--border-hairline)',
              backgroundColor: 'var(--bg-elevated)',
            }}
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                {copy.rateRules.stayNightsLabel}:
              </span>
              {[2, 3, 5, 7].map((n) => (
                <button
                  key={n}
                  type="button"
                  data-testid={`rate-rule-nights-${n}`}
                  onClick={() => setRuleStayNights(n)}
                  className="font-mono-num cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors"
                  style={{
                    borderColor:
                      ruleStayNights === n ? 'var(--accent-terracotta)' : 'var(--border-strong)',
                    backgroundColor:
                      ruleStayNights === n ? 'var(--accent-terracotta)' : 'var(--bg-surface)',
                    color: ruleStayNights === n ? '#faf7f2' : 'var(--ink-primary)',
                  }}
                >
                  {n}N
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                {copy.rateRules.baselineOccLabel}:
              </span>
              {[68, 78, 88].map((occ) => (
                <button
                  key={occ}
                  type="button"
                  data-testid={`rate-rule-occ-${occ}`}
                  onClick={() => setBaselineOtaOcc(occ)}
                  className="font-mono-num cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors"
                  style={{
                    borderColor:
                      baselineOtaOcc === occ ? 'var(--accent-sage)' : 'var(--border-strong)',
                    backgroundColor:
                      baselineOtaOcc === occ ? 'var(--accent-sage)' : 'var(--bg-surface)',
                    color: baselineOtaOcc === occ ? '#faf7f2' : 'var(--ink-primary)',
                  }}
                >
                  {occ}%
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                {copy.rateRules.weekendSurgeLabel}:
              </span>
              {[0, 12].map((w) => (
                <button
                  key={w}
                  type="button"
                  data-testid={`rate-rule-weekend-${w}`}
                  onClick={() => setWeekendCompression(w)}
                  className="font-mono-num cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors"
                  style={{
                    borderColor:
                      weekendCompression === w ? 'var(--accent-terracotta)' : 'var(--border-strong)',
                    backgroundColor:
                      weekendCompression === w ? 'var(--accent-terracotta)' : 'var(--bg-surface)',
                    color: weekendCompression === w ? '#faf7f2' : 'var(--ink-primary)',
                  }}
                >
                  +{w}%
                </button>
              ))}
            </div>

            <div className="font-mono-num text-[11px] text-[var(--ink-secondary)]">
              <span>
                {locale === 'vi' ? 'Tổng điều chỉnh' : 'Stacked Δ'}:{' '}
                <strong className="text-[var(--ink-primary)]">
                  {rateRuleEval.effectiveAdjustmentPercent >= 0 ? '+' : ''}
                  {rateRuleEval.effectiveAdjustmentPercent}%
                </strong>
                {rateRuleEval.rawStackedAdjustmentPercent !==
                  rateRuleEval.effectiveAdjustmentPercent && (
                  <span className="ml-1 text-[var(--accent-terracotta)]">
                    (raw {rateRuleEval.rawStackedAdjustmentPercent >= 0 ? '+' : ''}
                    {rateRuleEval.rawStackedAdjustmentPercent}%)
                  </span>
                )}
              </span>
            </div>
          </div>

          {/* 4 Executive Financial Outputs: Net ADR, OTA Net ADR, Margin Recovery (VND/USD), Breakeven Occupancy */}
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="surface-elevated rounded-xl p-4">
              <div className="text-[10px] font-semibold tracking-[0.14em] text-[var(--accent-sage)] uppercase">
                {copy.rateRules.netDirectAdrLabel}
              </div>
              <div
                data-testid="rate-rule-net-adr"
                className="font-mono-num mt-2 text-lg font-bold text-[var(--ink-primary)]"
              >
                {formatMoney(rateRuleEval.netEffectiveDirectAdrVnd, currency, locale)}
              </div>
              <div className="font-mono-num mt-1 text-[11px] text-[var(--ink-secondary)]">
                {currency === 'VND'
                  ? `≈ $${Math.round(rateRuleEval.netEffectiveDirectAdrUsd).toLocaleString('en-US')} USD`
                  : `${new Intl.NumberFormat('vi-VN').format(rateRuleEval.netEffectiveDirectAdrVnd)} ₫`}{' '}
                {copy.rateRules.perNightUnit}
              </div>
              <div className="mt-1.5 text-[10px] text-[var(--ink-muted)]">
                {directWebVipPerks ? copy.rateRules.perksCostNote : copy.rateRules.noPerksNote}
              </div>
            </div>

            <div className="surface-elevated rounded-xl p-4">
              <div className="text-[10px] font-semibold tracking-[0.14em] text-[var(--ink-muted)] uppercase">
                {copy.rateRules.otaNetAdrLabel}
              </div>
              <div
                data-testid="rate-rule-ota-adr"
                className="font-mono-num mt-2 text-lg font-bold text-[var(--ink-secondary)]"
              >
                {formatMoney(rateRuleEval.otaNetAdrVnd, currency, locale)}
              </div>
              <div className="font-mono-num mt-1 text-[11px] text-[var(--ink-muted)]">
                {locale === 'vi' ? 'Hoa hồng OTA' : '18% OTA Fee'}: -
                {formatMoney(rateRuleEval.otaCommissionPerNightVnd, currency, locale)}
              </div>
              <div className="font-mono-num mt-1.5 text-[10px] text-[var(--ink-muted)]">
                {locale === 'vi' ? 'Giá niêm yết' : 'Rack ADR'}:{' '}
                {formatMoney(rateRuleEval.grossAdjustedAdrVnd, currency, locale)}
              </div>
            </div>

            <div
              className="rounded-xl border p-4"
              style={{
                borderColor: 'var(--accent-terracotta)',
                backgroundColor: 'color-mix(in srgb, var(--accent-terracotta) 8%, var(--bg-surface))',
              }}
            >
              <div className="text-[10px] font-semibold tracking-[0.14em] text-[var(--accent-terracotta)] uppercase">
                {copy.rateRules.marginRecoveryLabel}
              </div>
              <div
                data-testid="rate-rule-margin-recovery"
                className="font-mono-num mt-2 text-lg font-bold text-[var(--accent-terracotta)]"
              >
                {rateRuleEval.directMarginRecoveryPerNightVnd >= 0 ? '+' : ''}
                {formatMoney(rateRuleEval.directMarginRecoveryPerNightVnd, currency, locale)}
              </div>
              <div className="font-mono-num mt-1 text-[11px] font-semibold text-[var(--ink-primary)]">
                {rateRuleEval.directMarginRecoveryPerNightUsd >= 0 ? '+' : ''}$
                {Math.round(rateRuleEval.directMarginRecoveryPerNightUsd).toLocaleString('en-US')} USD{' '}
                {copy.rateRules.perNightUnit}
              </div>
              <div className="font-mono-num mt-1.5 text-[10px] text-[var(--ink-secondary)]">
                {copy.rateRules.stayTotalPrefix} ({rateRuleEval.nights}N):{' '}
                {rateRuleEval.stayDirectMarginRecoveryVnd >= 0 ? '+' : ''}
                {formatMoney(rateRuleEval.stayDirectMarginRecoveryVnd, currency, locale)}
              </div>
            </div>

            <div className="surface-elevated rounded-xl p-4">
              <div className="text-[10px] font-semibold tracking-[0.14em] text-[var(--accent-sage)] uppercase">
                {copy.rateRules.breakevenOccLabel}
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span
                  data-testid="rate-rule-breakeven-occ"
                  className="font-mono-num text-lg font-bold text-[var(--ink-primary)]"
                >
                  {rateRuleEval.breakevenOccupancyVsOtaPercent.toFixed(1)}%
                </span>
                <span className="font-mono-num text-xs font-semibold text-[var(--accent-sage)]">
                  vs {rateRuleEval.baselineOtaOccupancyPercent.toFixed(0)}% OTA
                </span>
              </div>
              {/* Visual Breakeven Bar */}
              <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[var(--bg-surface)]">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.min(100, rateRuleEval.breakevenOccupancyVsOtaPercent)}%`,
                    backgroundColor: 'var(--accent-sage)',
                  }}
                />
              </div>
              <div className="font-mono-num mt-1.5 text-[10px] font-medium text-[var(--ink-secondary)]">
                {copy.rateRules.cushionLabel}:{' '}
                <strong className="text-[var(--accent-sage)]">
                  {rateRuleEval.occupancyCushionPoints >= 0 ? '-' : '+'}
                  {Math.abs(rateRuleEval.occupancyCushionPoints).toFixed(1)} pts
                </strong>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default YieldRevenueStudio;
