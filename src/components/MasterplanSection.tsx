import { useMemo, useState } from 'react';
import { formatMoney } from '../engines/booking';
import {
  CURATED_ADDONS,
  MASTERPLAN_PINS,
  VILLAS,
  type AmbianceMode,
  type Currency,
  type Locale,
  type MasterplanPin,
  type VillaCategory,
} from '../engines/catalog';
import { getCopy } from '../i18n/copy';
import { ArrowRightIcon, BlueprintIcon, CheckIcon, CompassIcon, MapPinIcon } from './Icons';

type PinFilter = 'all' | 'villa' | 'facility' | 'sunset';

interface MasterplanSectionProps {
  locale: Locale;
  currency: Currency;
  ambiance: AmbianceMode;
  selectedVillaId: string;
  selectedAddOnIds: string[];
  onSelectVillaForBooking: (villaId: string) => void;
  onToggleAddOn: (addOnId: string) => void;
  onInspectBlueprint: (villa: VillaCategory) => void;
}

export function MasterplanSection({
  locale,
  currency,
  ambiance,
  selectedVillaId,
  selectedAddOnIds,
  onSelectVillaForBooking,
  onToggleAddOn,
  onInspectBlueprint,
}: MasterplanSectionProps) {
  const copy = getCopy(locale);
  const [filter, setFilter] = useState<PinFilter>('all');
  const [activePinId, setActivePinId] = useState<string>(MASTERPLAN_PINS[0].id);

  const visiblePins = useMemo(() => {
    return MASTERPLAN_PINS.filter((pin) => {
      if (filter === 'villa') return pin.kind === 'villa';
      if (filter === 'facility') return pin.kind === 'facility';
      if (filter === 'sunset') return pin.directSunset;
      return true;
    });
  }, [filter]);

  const activePin: MasterplanPin = useMemo(() => {
    return (
      visiblePins.find((p) => p.id === activePinId) ??
      MASTERPLAN_PINS.find((p) => p.id === activePinId) ??
      MASTERPLAN_PINS[0]
    );
  }, [activePinId, visiblePins]);

  const linkedVilla = activePin.linkedVillaId
    ? VILLAS.find((v) => v.id === activePin.linkedVillaId)
    : undefined;
  const linkedAddOn = activePin.linkedAddOnId
    ? CURATED_ADDONS.find((a) => a.id === activePin.linkedAddOnId)
    : undefined;
  const addOnAlreadyIncluded = linkedAddOn ? selectedAddOnIds.includes(linkedAddOn.id) : false;

  const pinImage = linkedVilla
    ? linkedVilla.image
    : activePin.id === 'pin-spa'
      ? './images/spa-sanctuary.webp'
      : activePin.id === 'pin-dining'
        ? './images/villa-cliffside.webp'
        : './images/hero-sanctuary.webp';

  const filterButtons: { id: PinFilter; label: string }[] = [
    { id: 'all', label: copy.masterplan.filterAll },
    { id: 'villa', label: copy.masterplan.filterVillas },
    { id: 'facility', label: copy.masterplan.filterFacilities },
    { id: 'sunset', label: copy.masterplan.filterSunset },
  ];

  return (
    <section
      id="masterplan"
      className="no-print scroll-mt-20 border-b py-16 sm:py-20"
      style={{ borderColor: 'var(--border-hairline)' }}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <div className="text-[11px] font-semibold tracking-[0.22em] text-[var(--accent-terracotta)] uppercase">
              {copy.masterplan.eyebrow}
            </div>
            <h2 className="font-display mt-2 text-3xl font-semibold text-[var(--ink-primary)] sm:text-4xl lg:text-[42px]">
              {copy.masterplan.title}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[var(--ink-secondary)]">
              {copy.masterplan.subtitle}
            </p>
          </div>

          {/* Filter Pills */}
          <div className="flex flex-wrap gap-2">
            {filterButtons.map((btn) => {
              const active = filter === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => setFilter(btn.id)}
                  className="cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors"
                  style={{
                    borderColor: active ? 'var(--accent-terracotta)' : 'var(--border-strong)',
                    backgroundColor: active ? 'var(--accent-terracotta)' : 'var(--bg-surface)',
                    color: active ? '#faf7f2' : 'var(--ink-secondary)',
                  }}
                >
                  {btn.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Interactive Cartography + Dossier Split */}
        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left 8 Cols: Architectural SVG Masterplan */}
          <div className="surface-card overflow-hidden rounded-2xl lg:col-span-8">
            <div className="relative overflow-hidden">
              <svg
                viewBox="0 0 880 500"
                className="block h-auto w-full select-none"
                role="img"
                aria-label="Aurelia Phu Quoc Bai Kem South Peninsula interactive masterplan"
              >
                <defs>
                  <linearGradient id="seaGrad" x1="0" y1="1" x2="1" y2="0">
                    <stop offset="0%" stopColor="var(--map-water-deep)" />
                    <stop offset="52%" stopColor="var(--map-water-mid)" />
                    <stop offset="100%" stopColor="var(--map-water-shallow)" />
                  </linearGradient>
                  <linearGradient id="sunsetBeam" x1="0" y1="0.5" x2="1" y2="0.5">
                    <stop
                      offset="0%"
                      stopColor={
                        ambiance === 'starlight'
                          ? '#9ec5e8'
                          : ambiance === 'daylight'
                            ? '#faf0cf'
                            : '#d5ae72'
                      }
                      stopOpacity={ambiance === 'starlight' ? '0.28' : ambiance === 'daylight' ? '0.32' : '0.48'}
                    />
                    <stop
                      offset="100%"
                      stopColor={ambiance === 'starlight' ? '#9ec5e8' : '#d5ae72'}
                      stopOpacity="0"
                    />
                  </linearGradient>
                </defs>

                {/* Coral Sea Backdrop */}
                <rect
                  width="880"
                  height="500"
                  fill="url(#seaGrad)"
                  style={{
                    filter:
                      ambiance === 'starlight'
                        ? 'brightness(0.68) contrast(1.12)'
                        : ambiance === 'daylight'
                          ? 'brightness(1.08) saturate(1.1)'
                          : undefined,
                  }}
                />

                {/* Bathymetric Reef Contours */}
                <path
                  d="M 0 365 C 120 340, 210 435, 360 448 C 510 462, 690 420, 880 432"
                  fill="none"
                  stroke="#ffffff"
                  strokeOpacity="0.14"
                  strokeWidth="1.2"
                  strokeDasharray="6 6"
                />
                <path
                  d="M 0 295 C 95 290, 170 390, 345 415 C 520 440, 710 385, 880 392"
                  fill="none"
                  stroke="#ffffff"
                  strokeOpacity="0.18"
                  strokeWidth="1"
                />
                <path
                  d="M 35 120 C 120 85, 220 55, 360 40"
                  fill="none"
                  stroke="#ffffff"
                  strokeOpacity="0.14"
                  strokeWidth="1"
                />

                {/* Sunset Azimuth Rays (268 WSW) */}
                <polygon points="0,210 370,138 370,322 0,340" fill="url(#sunsetBeam)" />
                <line
                  x1="28"
                  y1="268"
                  x2="245"
                  y2="232"
                  stroke="#e7c68c"
                  strokeWidth="1.3"
                  strokeDasharray="4 4"
                  opacity="0.78"
                />
                <circle cx="42" cy="266" r="12" fill="#e7c68c" opacity="0.22" />
                <circle cx="42" cy="266" r="6" fill="#f3d69d" opacity="0.88" />
                <text
                  x="22"
                  y="296"
                  fill="#f4efe6"
                  fontSize="9"
                  fontWeight="600"
                  fontFamily="JetBrains Mono, monospace"
                  letterSpacing="1.2"
                >
                  SUNSET 268° WSW
                </text>

                {/* Bai Kem White-Sand Crescent Shore */}
                <path
                  d="M 96 176 C 122 108, 250 74, 416 66 C 590 58, 760 54, 880 42 L 880 368 C 765 376, 650 382, 540 396 C 430 410, 345 362, 265 316 C 175 266, 76 232, 96 176 Z"
                  fill="var(--map-sand)"
                />

                {/* Limestone Peninsula Landmass */}
                <path
                  d="M 118 168 C 148 112, 272 82, 434 74 C 600 66, 762 60, 880 50 L 880 338 C 756 346, 646 358, 546 364 C 446 370, 378 326, 294 282 C 210 238, 96 210, 118 168 Z"
                  fill="var(--map-land)"
                />

                {/* Elevated Basalt Ridge Topography */}
                <path
                  d="M 150 162 C 195 112, 340 94, 520 88 C 668 82, 790 78, 880 72 L 880 232 C 742 238, 610 218, 492 204 C 362 188, 232 222, 150 162 Z"
                  fill="var(--map-ridge)"
                />

                {/* Tropical Frangipani & Coastal Sage Groves */}
                <ellipse cx="638" cy="148" rx="76" ry="34" fill="var(--map-grove)" opacity="0.45" />
                <ellipse cx="458" cy="156" rx="68" ry="28" fill="var(--map-grove)" opacity="0.38" />
                <ellipse cx="758" cy="264" rx="54" ry="26" fill="var(--map-grove)" opacity="0.35" />

                {/* Lotus Lagoon Sanctuary Basin */}
                <path
                  d="M 548 214 C 584 188, 658 186, 686 218 C 708 242, 672 276, 614 274 C 558 272, 524 236, 548 214 Z"
                  fill="var(--map-water-shallow)"
                  opacity="0.65"
                  stroke="#ffffff"
                  strokeOpacity="0.4"
                  strokeWidth="1"
                />
                <text
                  x="616"
                  y="246"
                  textAnchor="middle"
                  fill="#faf7f2"
                  fontSize="8"
                  fontFamily="JetBrains Mono, monospace"
                  letterSpacing="1"
                >
                  LOTUS LAGOON
                </text>

                {/* Private Limestone Buggy Promenade */}
                <path
                  d="M 748 122 C 700 156, 678 176, 654 186 C 618 202, 594 218, 565 235 C 534 254, 542 298, 572 324 C 532 344, 498 352, 472 356 C 412 346, 376 318, 345 298 C 288 266, 242 246, 205 222 C 176 202, 154 184, 138 168 M 205 222 C 230 184, 250 162, 274 146"
                  fill="none"
                  stroke="var(--ink-primary)"
                  strokeOpacity="0.28"
                  strokeWidth="2.2"
                  strokeDasharray="5 4"
                />

                {/* South Reef Yacht Pier & Beach Club Deck */}
                <line
                  x1="442"
                  y1="382"
                  x2="424"
                  y2="454"
                  stroke="#d5ae72"
                  strokeWidth="6"
                  strokeLinecap="round"
                />
                <rect x="406" y="446" width="36" height="10" rx="2" fill="#d5ae72" />
                <text
                  x="424"
                  y="472"
                  textAnchor="middle"
                  fill="#faf7f2"
                  fontSize="8.5"
                  fontWeight="600"
                  fontFamily="JetBrains Mono, monospace"
                  letterSpacing="1"
                >
                  YACHT JETTY · AN THOI REEF
                </text>

                {/* Geographic Labels */}
                <text
                  x="338"
                  y="42"
                  fill="#faf7f2"
                  opacity="0.72"
                  fontSize="9"
                  fontFamily="JetBrains Mono, monospace"
                  letterSpacing="2"
                >
                  BAI KEM SOUTH PENINSULA · 10°02&apos;N 104°02&apos;E
                </text>
                <text
                  x="110"
                  y="452"
                  fill="#faf7f2"
                  opacity="0.65"
                  fontSize="10"
                  fontFamily="Cormorant Garamond, serif"
                  fontStyle="italic"
                  letterSpacing="3"
                >
                  GULF OF THAILAND · CORAL SEA
                </text>

                {/* Architectural Compass Rose Top-Right */}
                <g transform="translate(828, 434)">
                  <circle
                    cx="0"
                    cy="0"
                    r="26"
                    fill="#0e1110"
                    fillOpacity="0.45"
                    stroke="#f4efe6"
                    strokeOpacity="0.4"
                    strokeWidth="1"
                  />
                  <polygon points="0,-18 4,-4 0,-8 -4,-4" fill="#e7c68c" />
                  <polygon points="0,18 4,4 0,8 -4,4" fill="#f4efe6" fillOpacity="0.45" />
                  <line x1="-14" y1="0" x2="14" y2="0" stroke="#f4efe6" strokeOpacity="0.45" strokeWidth="0.9" />
                  <text
                    x="0"
                    y="-31"
                    textAnchor="middle"
                    fill="#faf7f2"
                    fontSize="8.5"
                    fontWeight="600"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    N
                  </text>
                </g>

                {/* Interactive Masterplan Pins */}
                {MASTERPLAN_PINS.map((pin) => {
                  const isVisible = visiblePins.some((v) => v.id === pin.id);
                  const isActive = activePin.id === pin.id;
                  const isSelectedVilla = pin.linkedVillaId === selectedVillaId;
                  const fillColor =
                    pin.kind === 'villa' ? 'var(--accent-terracotta)' : 'var(--accent-sage)';

                  return (
                    <g
                      key={pin.id}
                      transform={`translate(${pin.x}, ${pin.y})`}
                      role="button"
                      tabIndex={isVisible ? 0 : -1}
                      aria-label={`${pin.code} ${pin.name[locale]}`}
                      data-testid={`masterplan-pin-${pin.id}`}
                      opacity={isVisible ? 1 : 0.22}
                      className={isVisible ? 'cursor-pointer focus:outline-none' : 'pointer-events-none'}
                      onClick={() => isVisible && setActivePinId(pin.id)}
                      onKeyDown={(e) => {
                        if (isVisible && (e.key === 'Enter' || e.key === ' ')) {
                          e.preventDefault();
                          setActivePinId(pin.id);
                        }
                      }}
                    >
                      {isActive && (
                        <circle
                          cx="0"
                          cy="0"
                          r="20"
                          fill={fillColor}
                          opacity="0.34"
                          className="pin-pulse"
                        />
                      )}
                      {isSelectedVilla && (
                        <circle
                          cx="0"
                          cy="0"
                          r="19"
                          fill="none"
                          stroke="#f4efe6"
                          strokeWidth="1.6"
                          strokeDasharray="3 2"
                        />
                      )}
                      <circle
                        cx="0"
                        cy="0"
                        r={isActive ? 16 : 13.5}
                        fill={fillColor}
                        stroke="#faf7f2"
                        strokeWidth={isActive ? 2.5 : 1.6}
                      />
                      <text
                        x="0"
                        y="3.5"
                        textAnchor="middle"
                        fill="#faf7f2"
                        fontSize="8.5"
                        fontWeight="700"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {pin.code}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Map Legend Strip */}
            <div
              className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-xs text-[var(--ink-secondary)] sm:px-5"
              style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-elevated)' }}
            >
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-[var(--accent-terracotta)]" />
                  {copy.masterplan.legendVilla}
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-[var(--accent-sage)]" />
                  {copy.masterplan.legendFacility}
                </span>
                <span className="inline-flex items-center gap-2">
                  <CompassIcon className="h-3.5 w-3.5 text-[var(--accent-brass)]" />
                  {copy.masterplan.legendSunset}
                </span>
              </div>
              <span className="font-mono-num text-[11px] text-[var(--ink-muted)]">
                {visiblePins.length}/10 PINS
              </span>
            </div>
          </div>

          {/* Right 4 Cols: Selected Pin Architectural Dossier */}
          <div className="surface-card flex flex-col overflow-hidden rounded-2xl lg:col-span-4">
            <div className="relative h-44 overflow-hidden">
              <img
                src={pinImage}
                alt={activePin.name[locale]}
                className="h-full w-full object-cover"
              />
              <div
                className="absolute inset-0"
                style={{
                  background:
                    'linear-gradient(to top, rgba(16, 15, 13, 0.78) 0%, rgba(16, 15, 13, 0.14) 60%, transparent 100%)',
                }}
              />
              <div className="absolute top-3 left-3 flex items-center gap-2">
                <span
                  className="font-mono-num rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-[#faf7f2]"
                  style={{
                    backgroundColor:
                      activePin.kind === 'villa' ? 'var(--accent-terracotta)' : 'var(--accent-sage)',
                  }}
                >
                  {activePin.code}
                </span>
                <span className="rounded-full bg-[#1c1917]/75 px-2.5 py-0.5 text-[11px] font-medium text-[#f4efe6] backdrop-blur-sm">
                  {activePin.availabilityLabel[locale]}
                </span>
              </div>
              <div className="absolute right-3 bottom-3 left-3">
                <div className="text-[10px] font-semibold tracking-[0.18em] text-[#e7c68c] uppercase">
                  {activePin.zone[locale]}
                </div>
                <h3 className="font-display text-2xl leading-tight font-semibold text-[#faf7f2]">
                  {activePin.name[locale]}
                </h3>
              </div>
            </div>

            <div className="flex flex-1 flex-col justify-between p-5">
              <div>
                <p className="text-xs font-medium text-[var(--ink-secondary)]">
                  {activePin.subtitle[locale]}
                </p>

                {/* Architectural Telemetry */}
                <div
                  className="mt-4 grid grid-cols-2 gap-2.5 rounded-xl border p-3"
                  style={{
                    borderColor: 'var(--border-hairline)',
                    backgroundColor: 'var(--bg-elevated)',
                  }}
                >
                  <div>
                    <div className="text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                      {copy.masterplan.elevation}
                    </div>
                    <div className="font-mono-num mt-0.5 text-xs font-semibold text-[var(--ink-primary)]">
                      {activePin.elevationLabel}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                      {copy.masterplan.sunsetAngle}
                    </div>
                    <div className="font-mono-num mt-0.5 text-xs font-semibold text-[var(--ink-primary)]">
                      {activePin.sunsetBearing}
                    </div>
                  </div>
                  <div className="col-span-2 border-t pt-2" style={{ borderColor: 'var(--border-hairline)' }}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1 text-[var(--ink-muted)]">
                        <MapPinIcon className="h-3.5 w-3.5 text-[var(--accent-terracotta)]" />
                        {copy.masterplan.zoneLabel}
                      </span>
                      <span className="font-mono-num font-semibold text-[var(--accent-terracotta)]">
                        {linkedVilla
                          ? `${formatMoney(linkedVilla.baseRateVnd, currency, locale)} / ${locale === 'vi' ? 'đêm' : 'night'}`
                          : linkedAddOn
                            ? formatMoney(linkedAddOn.priceVnd, currency, locale)
                            : activePin.hoursOrRateLabel[locale]}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Highlights */}
                <ul className="mt-4 space-y-2">
                  {activePin.highlights.map((hl) => (
                    <li
                      key={hl.en}
                      className="flex items-start gap-2 text-xs leading-relaxed text-[var(--ink-secondary)]"
                    >
                      <CheckIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-sage)]" />
                      <span>{hl[locale]}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Contextual CTA */}
              <div className="mt-5 flex flex-col gap-2">
                {linkedVilla && (
                  <>
                    <button
                      type="button"
                      onClick={() => onSelectVillaForBooking(linkedVilla.id)}
                      className="btn-terracotta inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold tracking-[0.1em] uppercase"
                    >
                      <span>{copy.masterplan.selectVillaCta}</span>
                      <ArrowRightIcon className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onInspectBlueprint(linkedVilla)}
                      className="btn-outline inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold tracking-[0.08em] uppercase"
                    >
                      <BlueprintIcon className="h-3.5 w-3.5" />
                      <span>{copy.masterplan.inspectBlueprint}</span>
                    </button>
                  </>
                )}

                {linkedAddOn && (
                  <button
                    type="button"
                    onClick={() => onToggleAddOn(linkedAddOn.id)}
                    className={`inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold tracking-[0.1em] uppercase transition-colors ${
                      addOnAlreadyIncluded ? 'btn-outline' : 'btn-terracotta'
                    }`}
                  >
                    {addOnAlreadyIncluded ? (
                      <>
                        <CheckIcon className="h-4 w-4 text-[var(--accent-sage)]" />
                        <span>{copy.masterplan.experienceAdded}</span>
                      </>
                    ) : (
                      <>
                        <span>{copy.masterplan.addExperienceCta}</span>
                        <ArrowRightIcon className="h-3.5 w-3.5" />
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
