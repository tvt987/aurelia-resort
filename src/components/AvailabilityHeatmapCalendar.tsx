import { useMemo, useState } from 'react';
import {
  findEarliestAvailableRange,
  formatCompactNightlyRate,
  validateAvailabilityRange,
  type AvailabilityDay,
  type AvailabilityWindow,
  type DemandTier,
} from '../engines/availabilityEngine';
import { formatDisplayDate } from '../engines/booking';
import type { Currency, Locale } from '../engines/catalog';
import { getCopy } from '../i18n/copy';
import { AlertIcon, CalendarIcon, CheckIcon } from './Icons';

interface AvailabilityHeatmapCalendarProps {
  locale: Locale;
  currency: Currency;
  availability: AvailabilityWindow;
  checkIn: string;
  checkOut: string;
  onSelectRange: (nextCheckIn: string, nextCheckOut: string) => void;
}

const WEEKDAYS_MON_FIRST = {
  en: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
  vi: ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'],
} as const;

const MONTH_SHORT = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  vi: ['Th1', 'Th2', 'Th3', 'Th4', 'Th5', 'Th6', 'Th7', 'Th8', 'Th9', 'Th10', 'Th11', 'Th12'],
} as const;

function getTierStyles(tier: DemandTier): {
  bg: string;
  border: string;
  dot: string;
  text: string;
} {
  switch (tier) {
    case 'low':
      return {
        bg: 'var(--accent-sage-soft)',
        border: 'color-mix(in srgb, var(--accent-sage) 42%, var(--border-hairline))',
        dot: 'var(--accent-sage)',
        text: 'var(--accent-sage)',
      };
    case 'peak_weekend':
      return {
        bg: 'color-mix(in srgb, var(--accent-terracotta) 12%, var(--bg-surface))',
        border: 'color-mix(in srgb, var(--accent-terracotta) 42%, var(--border-hairline))',
        dot: 'var(--accent-terracotta)',
        text: 'var(--accent-terracotta)',
      };
    case 'sold_out':
      return {
        bg: 'var(--bg-subtle)',
        border: 'var(--border-hairline)',
        dot: 'var(--ink-muted)',
        text: 'var(--ink-muted)',
      };
    default:
      return {
        bg: 'var(--bg-surface)',
        border: 'var(--border-hairline)',
        dot: 'var(--accent-brass)',
        text: 'var(--ink-secondary)',
      };
  }
}

export function AvailabilityHeatmapCalendar({
  locale,
  currency,
  availability,
  checkIn,
  checkOut,
  onSelectRange,
}: AvailabilityHeatmapCalendarProps) {
  const copy = getCopy(locale);
  const [pendingCheckIn, setPendingCheckIn] = useState<string | null>(null);
  const [conflictMessage, setConflictMessage] = useState<string | null>(null);

  // Align first day to Monday-first 7-column calendar grid
  const leadingBlanks = useMemo(() => {
    const first = availability.days[0];
    if (!first) return 0;
    // JS getUTCDay(): 0 Sun, 1 Mon .. 6 Sat -> Mon=0 .. Sun=6
    return (first.dayOfWeek + 6) % 7;
  }, [availability.days]);

  const handleDayClick = (day: AvailabilityDay) => {
    // Stage 1: Choosing check-in
    if (!pendingCheckIn) {
      if (day.isSoldOut) {
        setConflictMessage(copy.heatmap.soldOutClickNotice);
        return;
      }
      setConflictMessage(null);
      setPendingCheckIn(day.isoDate);
      return;
    }

    // Clicking on or before pendingCheckIn restarts anchor if open
    if (day.isoDate <= pendingCheckIn) {
      if (day.isSoldOut) {
        setConflictMessage(copy.heatmap.soldOutClickNotice);
        return;
      }
      setConflictMessage(null);
      setPendingCheckIn(day.isoDate);
      return;
    }

    // Stage 2: Validating range [pendingCheckIn, day.isoDate)
    const check = validateAvailabilityRange(availability, pendingCheckIn, day.isoDate);
    if (!check.valid) {
      const formattedBlocked = check.blockedDates
        .map((iso) => formatDisplayDate(iso, locale))
        .join(', ');
      setConflictMessage(`${copy.heatmap.blockedNotice}: ${formattedBlocked}`);
      setPendingCheckIn(null);
      return;
    }

    setConflictMessage(null);
    setPendingCheckIn(null);
    onSelectRange(pendingCheckIn, day.isoDate);
  };

  const handleEarliestOpen = () => {
    const range = findEarliestAvailableRange(availability, 3, 0);
    if (range) {
      setConflictMessage(null);
      setPendingCheckIn(null);
      onSelectRange(range.checkIn, range.checkOut);
    }
  };

  const activeStart = pendingCheckIn ?? checkIn;
  const activeEnd = pendingCheckIn ? null : checkOut;

  return (
    <div
      data-testid="availability-heatmap"
      className="mt-4 rounded-xl border p-3.5 sm:p-4"
      style={{
        borderColor: 'var(--border-hairline)',
        backgroundColor: 'var(--bg-elevated)',
      }}
    >
      {/* Header & Earliest Open Action */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--ink-primary)]">
            <CalendarIcon className="h-3.5 w-3.5 shrink-0 text-[var(--accent-terracotta)]" />
            <span>{copy.heatmap.title}</span>
          </div>
          <p className="mt-0.5 text-[11px] leading-relaxed text-[var(--ink-muted)]">
            {copy.heatmap.subtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={handleEarliestOpen}
          data-testid="heatmap-earliest-open"
          className="btn-outline shrink-0 cursor-pointer rounded-full px-2.5 py-1 text-[10px] font-semibold tracking-wider uppercase"
        >
          {copy.heatmap.earliestOpenCta}
        </button>
      </div>

      {/* Demand Legend Pills */}
      <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[10px] font-medium">
        {(
          [
            {
              tier: 'low' as const,
              label: copy.heatmap.low,
              count: availability.tierCounts.low,
            },
            {
              tier: 'shoulder' as const,
              label: copy.heatmap.shoulder,
              count: availability.tierCounts.shoulder,
            },
            {
              tier: 'peak_weekend' as const,
              label: copy.heatmap.peakWeekend,
              count: availability.tierCounts.peak_weekend,
            },
            {
              tier: 'sold_out' as const,
              label: copy.heatmap.soldOut,
              count: availability.tierCounts.sold_out,
            },
          ]
        ).map((item) => {
          const tone = getTierStyles(item.tier);
          return (
            <span
              key={item.tier}
              className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[var(--ink-secondary)]"
              style={{
                backgroundColor: tone.bg,
                borderColor: tone.border,
              }}
            >
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{ backgroundColor: tone.dot }}
              />
              <span>{item.label}</span>
              <span className="font-mono-num text-[var(--ink-muted)]">({item.count})</span>
            </span>
          );
        })}
      </div>

      {/* Interactive Feedback Banner */}
      {pendingCheckIn && (
        <div
          data-testid="heatmap-selecting-banner"
          className="mt-3 flex items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-[11px] font-medium"
          style={{
            borderColor: 'var(--accent-terracotta)',
            backgroundColor: 'color-mix(in srgb, var(--accent-terracotta) 10%, var(--bg-surface))',
            color: 'var(--ink-primary)',
          }}
        >
          <span>
            {copy.heatmap.selectingCheckout}{' '}
            <strong className="font-mono-num text-[var(--accent-terracotta)]">
              {formatDisplayDate(pendingCheckIn, locale)}
            </strong>
          </span>
          <button
            type="button"
            onClick={() => setPendingCheckIn(null)}
            className="cursor-pointer text-[10px] font-semibold text-[var(--accent-terracotta)] underline"
          >
            {copy.pass.close}
          </button>
        </div>
      )}

      {conflictMessage && (
        <div
          data-testid="heatmap-conflict-alert"
          role="alert"
          className="mt-3 flex items-start gap-2 rounded-lg border border-[var(--accent-terracotta)] bg-[var(--accent-terracotta)]/12 px-3 py-2 text-[11px] font-medium text-[var(--accent-terracotta)]"
        >
          <AlertIcon className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{conflictMessage}</span>
        </div>
      )}

      {/* 7-Column Weekday Header */}
      <div className="mt-3 grid grid-cols-7 gap-1 sm:gap-1.5">
        {WEEKDAYS_MON_FIRST[locale].map((wd) => (
          <div
            key={wd}
            className="py-1 text-center text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase"
          >
            {wd}
          </div>
        ))}

        {/* Leading Offset Blanks */}
        {Array.from({ length: leadingBlanks }).map((_, idx) => (
          <div key={`blank-${idx}`} className="h-12 sm:h-14" aria-hidden="true" />
        ))}

        {/* 30 Rolling Day Cells */}
        {availability.days.map((day, idx) => {
          const tone = getTierStyles(day.demandTier);
          const isCheckInCell = day.isoDate === activeStart;
          const isCheckOutCell = activeEnd !== null && day.isoDate === activeEnd;
          const isInRange =
            activeEnd !== null && day.isoDate > activeStart && day.isoDate < activeEnd;
          const isSelectedEdge = isCheckInCell || isCheckOutCell;
          const showMonthTag = idx === 0 || day.dayNumber === 1;

          // Allow clicking sold-out date ONLY as checkout endpoint if selecting stage 2 (morning checkout)
          const allowCheckoutOnSoldOut = Boolean(pendingCheckIn && day.isoDate > pendingCheckIn);
          const isVisuallyBlocked = day.isSoldOut && !allowCheckoutOnSoldOut;

          return (
            <button
              key={day.isoDate}
              type="button"
              onClick={() => handleDayClick(day)}
              data-testid={`heatmap-day-${day.isoDate}`}
              data-demand={day.demandTier}
              aria-label={`${day.isoDate} ${day.demandTier} ${formatCompactNightlyRate(day.nightlyRateVnd, currency)}`}
              className={`group relative flex min-w-0 flex-col items-center justify-between rounded-lg border px-1 py-1.5 text-center transition-all sm:px-1.5 sm:py-2 ${
                isVisuallyBlocked
                  ? 'cursor-not-allowed opacity-65'
                  : 'cursor-pointer hover:border-[var(--accent-terracotta)]'
              }`}
              style={{
                backgroundColor: isSelectedEdge
                  ? 'var(--accent-terracotta)'
                  : isInRange
                    ? 'color-mix(in srgb, var(--accent-terracotta) 18%, var(--bg-surface))'
                    : tone.bg,
                borderColor: isSelectedEdge
                  ? 'var(--accent-terracotta)'
                  : isInRange
                    ? 'var(--accent-terracotta)'
                    : tone.border,
                color: isSelectedEdge ? '#faf7f2' : 'var(--ink-primary)',
                backgroundImage:
                  day.isSoldOut && !isSelectedEdge
                    ? 'repeating-linear-gradient(-45deg, transparent, transparent 4px, rgba(123, 114, 103, 0.14) 4px, rgba(123, 114, 103, 0.14) 6px)'
                    : undefined,
              }}
            >
              <div className="flex w-full items-center justify-between gap-0.5 text-[10px] leading-none">
                <span className="font-mono-num font-bold">
                  {day.dayNumber}
                  {showMonthTag ? (
                    <span className="ml-0.5 hidden text-[8px] font-medium opacity-75 sm:inline">
                      {MONTH_SHORT[locale][day.monthIndex]}
                    </span>
                  ) : null}
                </span>
                {!day.isSoldOut && !isSelectedEdge && (
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{ backgroundColor: tone.dot }}
                  />
                )}
              </div>

              <div
                className="font-mono-num mt-1 truncate text-[9px] font-semibold leading-tight sm:text-[10px]"
                style={{
                  color: isSelectedEdge
                    ? '#faf7f2'
                    : day.isSoldOut
                      ? 'var(--ink-muted)'
                      : tone.text,
                }}
              >
                {isCheckOutCell
                  ? locale === 'vi'
                    ? 'TRẢ'
                    : 'OUT'
                  : day.isSoldOut
                    ? copy.heatmap.soldTag
                    : formatCompactNightlyRate(day.nightlyRateVnd, currency)}
              </div>
            </button>
          );
        })}
      </div>

      {/* Sync Confirmation Footer */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--ink-muted)]">
        <span className="inline-flex items-center gap-1.5 text-[var(--accent-sage)]">
          <CheckIcon className="h-3.5 w-3.5 shrink-0" />
          <span>{copy.heatmap.rangeHint}</span>
        </span>
        <span className="font-mono-num text-[10px]">
          {availability.villa.code} · {formatCompactNightlyRate(availability.lowestRateVnd, currency)} –{' '}
          {formatCompactNightlyRate(availability.highestRateVnd, currency)}
        </span>
      </div>
    </div>
  );
}
