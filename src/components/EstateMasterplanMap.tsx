import { useEffect, useMemo, useState } from 'react';
import { formatMoney } from '../engines/booking';
import {
  CURATED_ADDONS,
  type AmbianceMode,
  type Currency,
  type Locale,
  type VillaCategory,
} from '../engines/catalog';
import {
  computeSolarTelemetry,
  ESTATE_LANDMARK_NODES,
  getEstateVillaNodes,
  SOLAR_PRESETS,
  SUN_SCRUBBER_DEFAULT_MINUTES,
  SUN_SCRUBBER_MAX_MINUTES,
  SUN_SCRUBBER_MIN_MINUTES,
  type EstateLandmarkNode,
  type EstateVillaSiteNode,
  type VillaOccupancyStatus,
} from '../engines/estateMasterplanEngine';
import type { SavedReservation } from '../engines/passAndExport';
import { evaluateRateRules } from '../engines/rateRulesEngine';
import { getCopy } from '../i18n/copy';
import {
  ArrowRightIcon,
  BlueprintIcon,
  CheckIcon,
  CompassIcon,
  MapPinIcon,
  StarlightIcon,
  SunIcon,
  SunsetIcon,
} from './Icons';

type EstateFilter = 'all' | 'villa' | 'available' | 'facility' | 'sunset';

export interface EstateMasterplanMapProps {
  locale: Locale;
  currency: Currency;
  ambiance: AmbianceMode;
  selectedVillaId: string;
  selectedAddOnIds: string[];
  reservations: SavedReservation[];
  referenceDateIso: string;
  onSelectVillaForBooking: (villaId: string) => void;
  onToggleAddOn: (addOnId: string) => void;
  onInspectBlueprint: (villa: VillaCategory) => void;
}

const STARFIELD_COORDS = [
  { x: 42, y: 42, r: 1.2 },
  { x: 96, y: 28, r: 0.9 },
  { x: 164, y: 54, r: 1.3 },
  { x: 242, y: 26, r: 1.0 },
  { x: 318, y: 44, r: 1.1 },
  { x: 48, y: 112, r: 0.9 },
  { x: 74, y: 396, r: 1.1 },
  { x: 152, y: 438, r: 1.2 },
  { x: 268, y: 472, r: 0.9 },
  { x: 642, y: 468, r: 1.1 },
  { x: 786, y: 452, r: 1.0 },
  { x: 868, y: 416, r: 1.2 },
];

const PALM_GROVES = [
  { cx: 658, cy: 148, rx: 66, ry: 30 },
  { cx: 468, cy: 158, rx: 58, ry: 26 },
  { cx: 792, cy: 268, rx: 52, ry: 25 },
  { cx: 382, cy: 218, rx: 40, ry: 20 },
];

function ambianceToDefaultMinutes(ambiance: AmbianceMode): number {
  if (ambiance === 'daylight') return 570; // 09:30 Coral Morning
  if (ambiance === 'starlight') return SUN_SCRUBBER_MAX_MINUTES; // 20:30 Starlight
  return SUN_SCRUBBER_DEFAULT_MINUTES; // 17:45 Phu Quoc Sunset
}

export function EstateMasterplanMap({
  locale,
  currency,
  ambiance,
  selectedVillaId,
  selectedAddOnIds,
  reservations,
  referenceDateIso,
  onSelectVillaForBooking,
  onToggleAddOn,
  onInspectBlueprint,
}: EstateMasterplanMapProps) {
  const copy = getCopy(locale);
  const [filter, setFilter] = useState<EstateFilter>('all');
  const [activeSelection, setActiveSelection] = useState<{ kind: 'villa' | 'landmark'; id: string }>({
    kind: 'villa',
    id: selectedVillaId || 'oceanfront-pool',
  });
  const [sunMinutes, setSunMinutes] = useState<number>(() => ambianceToDefaultMinutes(ambiance));

  useEffect(() => {
    setSunMinutes(ambianceToDefaultMinutes(ambiance));
  }, [ambiance]);

  const villaNodes = useMemo(
    () => getEstateVillaNodes(reservations, referenceDateIso),
    [reservations, referenceDateIso]
  );

  const solar = useMemo(() => computeSolarTelemetry(sunMinutes), [sunMinutes]);

  const visibleVillas = useMemo(() => {
    return villaNodes.filter((v) => {
      if (filter === 'facility') return false;
      if (filter === 'available') return v.occupancyStatus === 'available';
      if (filter === 'sunset') return v.directSunset;
      return true;
    });
  }, [villaNodes, filter]);

  const visibleLandmarks = useMemo(() => {
    return ESTATE_LANDMARK_NODES.filter((l) => {
      if (filter === 'villa' || filter === 'available') return false;
      if (filter === 'sunset') return l.directSunset;
      return true;
    });
  }, [filter]);

  const activeVilla: EstateVillaSiteNode | null = useMemo(() => {
    if (activeSelection.kind !== 'villa') return null;
    return (
      villaNodes.find((v) => v.villaId === activeSelection.id) ??
      villaNodes[0] ??
      null
    );
  }, [activeSelection, villaNodes]);

  const activeLandmark: EstateLandmarkNode | null = useMemo(() => {
    if (activeSelection.kind !== 'landmark') return null;
    return (
      ESTATE_LANDMARK_NODES.find((l) => l.id === activeSelection.id) ??
      ESTATE_LANDMARK_NODES[0] ??
      null
    );
  }, [activeSelection]);

  const activeVillaRatePreview = useMemo(() => {
    if (!activeVilla) return null;
    return evaluateRateRules({
      villaId: activeVilla.villaId,
      nights: 3,
      earlyBird30D: false,
      longStay5N: false,
      tetFestivePeak: false,
      directWebVipPerks: true,
    });
  }, [activeVilla]);

  const linkedAddOn = activeLandmark
    ? CURATED_ADDONS.find((a) => a.id === activeLandmark.linkedAddOnId)
    : undefined;
  const addOnAlreadyIncluded = linkedAddOn ? selectedAddOnIds.includes(linkedAddOn.id) : false;

  const statusMeta = (status: VillaOccupancyStatus) => {
    if (status === 'available') {
      return {
        label: copy.masterplan.statusAvailable,
        dotColor: '#3ea37e',
        badgeBg: 'rgba(44, 94, 79, 0.92)',
      };
    }
    if (status === 'reserved') {
      return {
        label: copy.masterplan.statusReserved,
        dotColor: '#d96b3e',
        badgeBg: 'rgba(180, 83, 42, 0.92)',
      };
    }
    return {
      label: copy.masterplan.statusVipHold,
      dotColor: '#e0b76d',
      badgeBg: 'rgba(138, 102, 42, 0.92)',
    };
  };

  const filterButtons: { id: EstateFilter; label: string }[] = [
    { id: 'all', label: copy.masterplan.filterAll },
    { id: 'villa', label: copy.masterplan.filterVillas },
    { id: 'available', label: copy.masterplan.filterAvailable },
    { id: 'sunset', label: copy.masterplan.filterSunset },
    { id: 'facility', label: copy.masterplan.filterFacilities },
  ];

  // Water sheen polygon sweeping from celestial orb across Bai Kem waters
  const sheenPolygonPoints = useMemo(() => {
    const spreadY = solar.phase === 'midday' ? 115 : 88;
    const targetX = solar.orbX > 460 ? 220 : 520;
    const targetY = 390;
    return `${solar.orbX},${solar.orbY} ${targetX - 110},${targetY + spreadY} ${targetX + 185},${targetY + 55} ${targetX + 90},${targetY - 65}`;
  }, [solar.orbX, solar.orbY, solar.phase]);

  return (
    <section
      id="masterplan"
      data-testid="estate-masterplan-section"
      className="no-print scroll-mt-20 border-b py-16 sm:py-20"
      style={{ borderColor: 'var(--border-hairline)' }}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Editorial Header */}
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
                  data-testid={`estate-filter-${btn.id}`}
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

        {/* Main Split: 8 Cols Interactive Estate SVG + Sun Scrubber | 4 Cols Villa Architectural Inspector */}
        <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left 8 Columns */}
          <div className="surface-card flex flex-col overflow-hidden rounded-2xl lg:col-span-8">
            <div className="relative overflow-hidden">
              <svg
                viewBox="0 0 920 520"
                className="block h-auto w-full select-none"
                role="img"
                aria-label="Aurelia Phu Quoc Bai Kem Peninsula interactive architectural beachfront estate masterplan"
                data-testid="estate-masterplan-svg"
                data-sun-phase={solar.phase}
              >
                <defs>
                  <linearGradient id="estateSeaGrad" x1="0" y1="1" x2="1" y2="0">
                    <stop offset="0%" stopColor={solar.seaDeepColor} />
                    <stop offset="52%" stopColor={solar.seaMidColor} />
                    <stop offset="100%" stopColor={solar.seaShallowColor} />
                  </linearGradient>

                  <linearGradient id="estateWaterSheenGrad" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor={solar.waterSheenColor} stopOpacity={solar.waterSheenOpacity} />
                    <stop offset="55%" stopColor={solar.waterSheenColor} stopOpacity={solar.waterSheenOpacity * 0.42} />
                    <stop offset="100%" stopColor={solar.waterSheenColor} stopOpacity="0" />
                  </linearGradient>

                  <radialGradient id="estateOrbGlow" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor={solar.waterSheenColor} stopOpacity="0.92" />
                    <stop offset="48%" stopColor={solar.waterSheenColor} stopOpacity="0.28" />
                    <stop offset="100%" stopColor={solar.waterSheenColor} stopOpacity="0" />
                  </radialGradient>

                  <radialGradient id="estateLanternGlow" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="#f5c676" stopOpacity="0.82" />
                    <stop offset="60%" stopColor="#d4843e" stopOpacity="0.24" />
                    <stop offset="100%" stopColor="#d4843e" stopOpacity="0" />
                  </radialGradient>
                </defs>

                {/* 1. Turquoise Shoreline & Gulf of Thailand Sea Base */}
                <rect width="920" height="520" fill="url(#estateSeaGrad)" />

                {/* 2. Starfield Layer (activates cleanly during Starlight 20:30) */}
                {solar.starfieldOpacity > 0 && (
                  <g opacity={solar.starfieldOpacity} data-testid="estate-starfield">
                    {STARFIELD_COORDS.map((st, idx) => (
                      <circle key={idx} cx={st.x} cy={st.y} r={st.r} fill="#f4efe6" />
                    ))}
                  </g>
                )}

                {/* 3. Bathymetric Reef Contours & Coral Shoals */}
                <path
                  d="M 0 388 C 138 358, 224 452, 386 468 C 544 484, 728 438, 920 450"
                  fill="none"
                  stroke="#ffffff"
                  strokeOpacity="0.14"
                  strokeWidth="1.2"
                  strokeDasharray="6 6"
                />
                <path
                  d="M 0 318 C 110 310, 184 406, 368 432 C 552 458, 742 404, 920 412"
                  fill="none"
                  stroke="#ffffff"
                  strokeOpacity="0.2"
                  strokeWidth="1.1"
                />
                <ellipse
                  cx="364"
                  cy="444"
                  rx="78"
                  ry="22"
                  fill="#67c7c3"
                  opacity={solar.phase === 'starlight' ? 0.1 : 0.22}
                />
                <ellipse
                  cx="488"
                  cy="432"
                  rx="64"
                  ry="18"
                  fill="#78d2cd"
                  opacity={solar.phase === 'starlight' ? 0.08 : 0.18}
                />

                {/* 4. Dynamic Water Sheen Layer (shifts continuously with Golden-Hour Sun Scrubber) */}
                <g
                  data-testid="estate-water-sheen"
                  data-sheen-opacity={solar.waterSheenOpacity}
                  data-sheen-angle={solar.waterSheenAngleDeg}
                >
                  <polygon points={sheenPolygonPoints} fill="url(#estateWaterSheenGrad)" />
                  {[0, 1, 2, 3, 4].map((waveIdx) => {
                    const shimmerX = 96 + waveIdx * 82 + solar.shadowDx * 2.1;
                    const shimmerY = 398 + (waveIdx % 2) * 28;
                    return (
                      <line
                        key={waveIdx}
                        x1={shimmerX}
                        y1={shimmerY}
                        x2={shimmerX + 46}
                        y2={shimmerY}
                        stroke={solar.waterSheenColor}
                        strokeWidth="1.8"
                        strokeLinecap="round"
                        opacity={solar.waterSheenOpacity * 0.62}
                      />
                    );
                  })}
                </g>

                {/* 5. Bai Kem White-Sand Crescent Shore */}
                <path
                  d="M 96 178 C 126 106, 260 72, 434 64 C 618 56, 796 52, 920 40 L 920 380 C 800 388, 678 394, 562 410 C 446 426, 356 374, 272 324 C 178 270, 74 236, 96 178 Z"
                  fill={solar.sandTintColor}
                />

                {/* 6. Warm Limestone Peninsula Landmass */}
                <path
                  d="M 118 168 C 150 110, 282 80, 452 72 C 626 64, 798 58, 920 48 L 920 348 C 792 356, 674 368, 568 374 C 464 380, 392 336, 304 290 C 216 244, 96 212, 118 168 Z"
                  fill={solar.landTintColor}
                />

                {/* 7. Elevated Basalt Ridge Topography (+18m..+36m ASL) */}
                <path
                  d="M 150 162 C 200 110, 356 92, 544 86 C 700 80, 826 76, 920 70 L 920 238 C 776 244, 638 224, 514 208 C 378 192, 238 226, 150 162 Z"
                  fill={solar.ridgeTintColor}
                />
                {/* Fine Topographic Elevation Contours */}
                <path
                  d="M 188 158 C 244 118, 386 104, 562 98 C 712 94, 834 90, 920 84"
                  fill="none"
                  stroke="#1c1917"
                  strokeOpacity="0.11"
                  strokeWidth="0.9"
                  strokeDasharray="4 4"
                />
                <path
                  d="M 224 176 C 304 142, 434 134, 598 134 C 736 134, 842 128, 920 120"
                  fill="none"
                  stroke="#1c1917"
                  strokeOpacity="0.09"
                  strokeWidth="0.9"
                  strokeDasharray="3 5"
                />

                {/* 8. Botanical Lotus Lagoon Basin & Overwater Stepping Stones */}
                <path
                  d="M 578 214 C 618 186, 694 184, 724 218 C 746 244, 708 280, 646 278 C 588 276, 552 238, 578 214 Z"
                  fill={solar.seaShallowColor}
                  opacity="0.72"
                  stroke="#ffffff"
                  strokeOpacity="0.45"
                  strokeWidth="1.1"
                />
                <text
                  x="670"
                  y="256"
                  textAnchor="middle"
                  fill="#faf7f2"
                  fontSize="7.8"
                  fontWeight="600"
                  fontFamily="JetBrains Mono, monospace"
                  letterSpacing="1.1"
                >
                  LAGOON PAVILIONS
                </text>

                {/* 9. Architectural Cast-Shadow Layer (dynamically shifted by solar.shadowDx / solar.shadowDy) */}
                <g
                  data-testid="estate-shadow-layer"
                  data-shadow-dx={solar.shadowDx}
                  data-shadow-dy={solar.shadowDy}
                  data-shadow-opacity={solar.shadowOpacity}
                  transform={`translate(${solar.shadowDx}, ${solar.shadowDy})`}
                  opacity={solar.shadowOpacity}
                >
                  {PALM_GROVES.map((g, i) => (
                    <ellipse key={`grove-sh-${i}`} cx={g.cx} cy={g.cy} rx={g.rx} ry={g.ry} fill="#141917" />
                  ))}
                  {villaNodes.map((v) => (
                    <rect
                      key={`villa-sh-${v.code}`}
                      x={v.x - v.footprintWidth / 2}
                      y={v.y - v.footprintHeight / 2}
                      width={v.footprintWidth}
                      height={v.footprintHeight}
                      rx="3"
                      fill="#131615"
                      transform={`rotate(${v.footprintAngleDeg} ${v.x} ${v.y})`}
                    />
                  ))}
                  {/* Spa Sanctuary & Beach Dining Deck Architectural Shadows */}
                  <rect x="664" y="174" width="38" height="20" rx="4" fill="#131615" />
                  <rect x="570" y="334" width="44" height="20" rx="4" fill="#131615" />
                  <rect x="404" y="438" width="40" height="12" rx="2" fill="#0d1c22" />
                </g>

                {/* 10. Tropical Coastal Frangipani & Sage Groves */}
                {PALM_GROVES.map((g, idx) => (
                  <ellipse
                    key={`grove-${idx}`}
                    cx={g.cx}
                    cy={g.cy}
                    rx={g.rx}
                    ry={g.ry}
                    fill="var(--map-grove)"
                    opacity={solar.phase === 'starlight' ? 0.56 : 0.42}
                  />
                ))}

                {/* 11. Private Limestone Buggy Promenade */}
                <path
                  d="M 786 122 C 734 156, 706 176, 682 184 C 646 202, 622 218, 598 236 C 562 256, 566 306, 590 344 C 546 356, 512 360, 478 358 C 418 350, 380 326, 342 306 C 288 274, 246 252, 214 230 C 184 208, 158 186, 138 168 M 214 230 C 240 190, 260 166, 284 148"
                  fill="none"
                  stroke="#1c1917"
                  strokeOpacity={solar.phase === 'starlight' ? 0.45 : 0.25}
                  strokeWidth="2"
                  strokeDasharray="5 4"
                />

                {/* 12. Coral Reef Jetty & Moored Private Catamaran */}
                <g>
                  <line
                    x1="444"
                    y1="392"
                    x2="424"
                    y2="466"
                    stroke="#cfa668"
                    strokeWidth="6.5"
                    strokeLinecap="round"
                  />
                  <rect x="404" y="458" width="40" height="10" rx="2" fill="#d9b478" />
                  {/* Moored Catamaran Silhouette */}
                  <g transform="translate(462, 462) rotate(-14)">
                    <path d="M -14 -4 L 14 -3 L 18 0 L 14 3 L -14 4 Z" fill="#faf7f2" opacity="0.92" />
                    <line x1="-8" y1="-2" x2="8" y2="-2" stroke="#b4532a" strokeWidth="1" />
                  </g>
                  <text
                    x="476"
                    y="490"
                    textAnchor="middle"
                    fill="#faf7f2"
                    fontSize="8.2"
                    fontWeight="600"
                    fontFamily="JetBrains Mono, monospace"
                    letterSpacing="1"
                  >
                    CORAL REEF JETTY · YACHT PIER
                  </text>
                </g>

                {/* 13. Holistic Spa Overwater Arches & Private Beach Dining Deck Footprints */}
                <g>
                  <rect
                    x="664"
                    y="174"
                    width="38"
                    height="20"
                    rx="4"
                    fill="#f7f1e5"
                    stroke="#2c5e4f"
                    strokeWidth="1.3"
                  />
                  <rect
                    x="570"
                    y="334"
                    width="44"
                    height="20"
                    rx="4"
                    fill="#f7f1e5"
                    stroke="#b4532a"
                    strokeWidth="1.3"
                  />
                  <text
                    x="592"
                    y="366"
                    textAnchor="middle"
                    fill="#1c1917"
                    opacity={solar.phase === 'starlight' ? 0.88 : 0.72}
                    fontSize="7.5"
                    fontWeight="700"
                    fontFamily="JetBrains Mono, monospace"
                    letterSpacing="0.8"
                  >
                    BEACH DINING DECK
                  </text>
                </g>

                {/* 14. Miniature Architectural Villa Roofs + Private Infinity Pools (V-01..V-06) */}
                {villaNodes.map((v) => {
                  const isFocused = activeVilla?.villaId === v.villaId;
                  return (
                    <g
                      key={`arch-${v.code}`}
                      transform={`translate(${v.x}, ${v.y}) rotate(${v.footprintAngleDeg})`}
                    >
                      {solar.lanternGlowOpacity > 0 && (
                        <circle
                          cx="0"
                          cy="0"
                          r={Math.max(v.footprintWidth * 0.78, 24)}
                          fill="url(#estateLanternGlow)"
                          opacity={solar.lanternGlowOpacity}
                        />
                      )}
                      {/* Limestone Villa Roof Slab */}
                      <rect
                        x={-v.footprintWidth / 2}
                        y={-v.footprintHeight / 2}
                        width={v.footprintWidth}
                        height={v.footprintHeight}
                        rx="3"
                        fill={isFocused ? '#fffaf2' : '#f4ece0'}
                        stroke={isFocused ? '#b4532a' : '#857766'}
                        strokeWidth={isFocused ? '1.8' : '1.1'}
                      />
                      {/* Private Turquoise Infinity Pool */}
                      <rect
                        x={-v.footprintWidth / 2 + 4}
                        y={v.footprintHeight / 2 + 2}
                        width={Math.max(18, v.footprintWidth - 8)}
                        height="5.5"
                        rx="1.5"
                        fill="#45b5b8"
                        stroke="#faf7f2"
                        strokeWidth="0.7"
                      />
                    </g>
                  );
                })}

                {/* 15. Active Villa Unobstructed Sunset Azimuth Sightline */}
                {activeVilla && (
                  <g opacity="0.86">
                    <line
                      x1={activeVilla.x}
                      y1={activeVilla.y}
                      x2={Math.max(36, activeVilla.x - 135)}
                      y2={activeVilla.y + 28}
                      stroke="#f3d69d"
                      strokeWidth="1.6"
                      strokeDasharray="4 3"
                    />
                    <circle
                      cx={Math.max(36, activeVilla.x - 135)}
                      cy={activeVilla.y + 28}
                      r="3.2"
                      fill="#f3d69d"
                    />
                  </g>
                )}

                {/* 16. Moving Celestial Orb (Sun / Starlight Moon) & Azimuth Callout */}
                <g data-testid="estate-solar-orb" data-orb-x={solar.orbX} data-orb-y={solar.orbY}>
                  <circle cx={solar.orbX} cy={solar.orbY} r="28" fill="url(#estateOrbGlow)" />
                  <circle
                    cx={solar.orbX}
                    cy={solar.orbY}
                    r={solar.phase === 'starlight' ? '6.5' : '8.5'}
                    fill={solar.waterSheenColor}
                  />
                  <text
                    x={Math.min(820, Math.max(24, solar.orbX - 24))}
                    y={Math.min(498, solar.orbY + 34)}
                    fill="#faf7f2"
                    fontSize="8.5"
                    fontWeight="600"
                    fontFamily="JetBrains Mono, monospace"
                    letterSpacing="1"
                  >
                    {solar.timeLabel} · {solar.sunAzimuthLabel}
                  </text>
                </g>

                {/* Geographic Cartography Banner */}
                <text
                  x="332"
                  y="36"
                  fill="#faf7f2"
                  opacity="0.78"
                  fontSize="9"
                  fontFamily="JetBrains Mono, monospace"
                  letterSpacing="2"
                >
                  BAI KEM · PHU QUOC PENINSULA · 10°02&apos;N 104°02&apos;E
                </text>
                <text
                  x="44"
                  y="490"
                  fill="#faf7f2"
                  opacity="0.72"
                  fontSize="9.5"
                  fontFamily="Cormorant Garamond, serif"
                  fontStyle="italic"
                  letterSpacing="2.4"
                >
                  TURQUOISE SHORELINE · GULF OF THAILAND
                </text>

                {/* Compass Rose Bottom-Right */}
                <g transform="translate(864, 456)">
                  <circle
                    cx="0"
                    cy="0"
                    r="26"
                    fill="#0e1110"
                    fillOpacity="0.46"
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

                {/* 17. Interactive Villa Pins (V-01..V-06) */}
                {villaNodes.map((v) => {
                  const isVisible = visibleVillas.some((item) => item.villaId === v.villaId);
                  const isActive = activeVilla?.villaId === v.villaId;
                  const isBookedSelection = selectedVillaId === v.villaId;
                  const st = statusMeta(v.occupancyStatus);

                  return (
                    <g
                      key={v.code}
                      transform={`translate(${v.x}, ${v.y})`}
                      role="button"
                      tabIndex={isVisible ? 0 : -1}
                      aria-label={`${v.code} ${v.name[locale]} (${st.label})`}
                      data-testid={`estate-pin-${v.code}`}
                      opacity={isVisible ? 1 : 0.22}
                      className={isVisible ? 'cursor-pointer focus:outline-none' : 'pointer-events-none'}
                      onClick={() =>
                        isVisible && setActiveSelection({ kind: 'villa', id: v.villaId })
                      }
                      onKeyDown={(e) => {
                        if (isVisible && (e.key === 'Enter' || e.key === ' ')) {
                          e.preventDefault();
                          setActiveSelection({ kind: 'villa', id: v.villaId });
                        }
                      }}
                    >
                      {isActive && (
                        <circle
                          cx="0"
                          cy="0"
                          r="22"
                          fill="var(--accent-terracotta)"
                          opacity="0.34"
                          className="pin-pulse"
                        />
                      )}
                      {isBookedSelection && (
                        <circle
                          cx="0"
                          cy="0"
                          r="20"
                          fill="none"
                          stroke="#faf7f2"
                          strokeWidth="1.8"
                          strokeDasharray="3 2"
                        />
                      )}
                      <circle
                        cx="0"
                        cy="0"
                        r={isActive ? 16.5 : 14}
                        fill="var(--accent-terracotta)"
                        stroke="#faf7f2"
                        strokeWidth={isActive ? 2.5 : 1.7}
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
                        {v.code}
                      </text>
                      {/* Live Occupancy Status Micro-Beacon */}
                      <circle
                        cx="12"
                        cy="-11"
                        r="4.5"
                        fill={st.dotColor}
                        stroke="#faf7f2"
                        strokeWidth="1.2"
                      />
                    </g>
                  );
                })}

                {/* 18. Interactive Landmark Pins (L-01..L-04) */}
                {ESTATE_LANDMARK_NODES.map((lm) => {
                  const isVisible = visibleLandmarks.some((item) => item.id === lm.id);
                  const isActive = activeLandmark?.id === lm.id;

                  return (
                    <g
                      key={lm.id}
                      transform={`translate(${lm.x}, ${lm.y})`}
                      role="button"
                      tabIndex={isVisible ? 0 : -1}
                      aria-label={`${lm.code} ${lm.name[locale]}`}
                      data-testid={`estate-landmark-${lm.id}`}
                      opacity={isVisible ? 1 : 0.22}
                      className={isVisible ? 'cursor-pointer focus:outline-none' : 'pointer-events-none'}
                      onClick={() =>
                        isVisible && setActiveSelection({ kind: 'landmark', id: lm.id })
                      }
                      onKeyDown={(e) => {
                        if (isVisible && (e.key === 'Enter' || e.key === ' ')) {
                          e.preventDefault();
                          setActiveSelection({ kind: 'landmark', id: lm.id });
                        }
                      }}
                    >
                      {isActive && (
                        <circle
                          cx="0"
                          cy="0"
                          r="20"
                          fill="var(--accent-sage)"
                          opacity="0.34"
                          className="pin-pulse"
                        />
                      )}
                      <circle
                        cx="0"
                        cy="0"
                        r={isActive ? 15.5 : 13}
                        fill="var(--accent-sage)"
                        stroke="#faf7f2"
                        strokeWidth={isActive ? 2.4 : 1.5}
                      />
                      <text
                        x="0"
                        y="3.5"
                        textAnchor="middle"
                        fill="#faf7f2"
                        fontSize="8"
                        fontWeight="700"
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {lm.code}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>

            {/* Golden-Hour Sun-Angle Time Scrubber Bar */}
            <div
              className="border-t px-4 py-4 sm:px-5"
              style={{
                borderColor: 'var(--border-hairline)',
                backgroundColor: 'var(--bg-surface)',
              }}
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-2.5">
                  <span
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full"
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      color: 'var(--accent-terracotta)',
                    }}
                  >
                    {solar.phase === 'starlight' || solar.phase === 'twilight' ? (
                      <StarlightIcon className="h-4 w-4" />
                    ) : solar.phase === 'sunset' || solar.phase === 'golden_hour' ? (
                      <SunsetIcon className="h-4 w-4" />
                    ) : (
                      <SunIcon className="h-4 w-4" />
                    )}
                  </span>
                  <div>
                    <div className="text-[10px] font-semibold tracking-[0.16em] text-[var(--ink-muted)] uppercase">
                      {copy.masterplan.sunScrubberTitle}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        data-testid="estate-sun-time-label"
                        className="font-mono-num text-sm font-bold text-[var(--ink-primary)]"
                      >
                        {solar.timeLabel}
                      </span>
                      <span className="text-xs font-medium text-[var(--accent-terracotta)]">
                        {solar.phaseLabel[locale]}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Real-time Solar Vector Telemetry */}
                <div className="font-mono-num flex flex-wrap items-center gap-3 text-[11px] text-[var(--ink-secondary)]">
                  <span>
                    {copy.masterplan.sunAzimuthLabel}:{' '}
                    <strong className="text-[var(--ink-primary)]">{solar.sunAzimuthLabel}</strong>
                  </span>
                  <span>
                    {copy.masterplan.sunElevationLabel}:{' '}
                    <strong className="text-[var(--ink-primary)]">{solar.sunElevationDeg}°</strong>
                  </span>
                  <span data-testid="estate-shadow-telemetry">
                    {copy.masterplan.shadowVectorLabel}:{' '}
                    <strong className="text-[var(--ink-primary)]">
                      {solar.shadowLengthM}m ({solar.shadowDx >= 0 ? '+' : ''}
                      {solar.shadowDx}, {solar.shadowDy >= 0 ? '+' : ''}
                      {solar.shadowDy})
                    </strong>
                  </span>
                </div>
              </div>

              <div className="mt-3">
                <input
                  type="range"
                  aria-label={copy.masterplan.sunScrubberTitle}
                  data-testid="estate-sun-scrubber"
                  min={SUN_SCRUBBER_MIN_MINUTES}
                  max={SUN_SCRUBBER_MAX_MINUTES}
                  step={15}
                  value={sunMinutes}
                  onChange={(e) => setSunMinutes(Number(e.target.value))}
                  className="w-full cursor-pointer accent-[var(--accent-terracotta)]"
                />
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {SOLAR_PRESETS.map((preset) => {
                      const active = Math.abs(sunMinutes - preset.minutesOfDay) <= 15;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => setSunMinutes(preset.minutesOfDay)}
                          data-testid={`estate-sun-preset-${preset.id}`}
                          className="font-mono-num cursor-pointer rounded-full border px-2.5 py-1 text-[10px] font-semibold transition-colors"
                          style={{
                            borderColor: active
                              ? 'var(--accent-terracotta)'
                              : 'var(--border-strong)',
                            backgroundColor: active
                              ? 'var(--accent-terracotta)'
                              : 'var(--bg-elevated)',
                            color: active ? '#faf7f2' : 'var(--ink-secondary)',
                          }}
                        >
                          {preset.label[locale]}
                        </button>
                      );
                    })}
                  </div>
                  <span className="text-[11px] text-[var(--ink-muted)]">
                    {solar.atmosphereSummary[locale]}
                  </span>
                </div>
              </div>
            </div>

            {/* Map Legend & API Parity Footer */}
            <div
              className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-xs text-[var(--ink-secondary)] sm:px-5"
              style={{
                borderColor: 'var(--border-hairline)',
                backgroundColor: 'var(--bg-elevated)',
              }}
            >
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#3ea37e]" />
                  {copy.masterplan.statusAvailable}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#d96b3e]" />
                  {copy.masterplan.statusReserved}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-[#e0b76d]" />
                  {copy.masterplan.statusVipHold}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CompassIcon className="h-3.5 w-3.5 text-[var(--accent-brass)]" />
                  {copy.masterplan.legendSunset}
                </span>
              </div>
              <span className="font-mono-num text-[10px] font-semibold text-[var(--ink-muted)]">
                {copy.masterplan.apiParityBadge}
              </span>
            </div>
          </div>

          {/* Right 4 Columns: Architectural Villa / Landmark Inspector */}
          <div
            data-testid="estate-inspector-card"
            className="surface-card flex flex-col overflow-hidden rounded-2xl lg:col-span-4"
          >
            {activeVilla ? (
              <>
                <div className="relative h-48 overflow-hidden">
                  <img
                    src={activeVilla.image}
                    alt={activeVilla.name[locale]}
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                  <div
                    className="absolute inset-0"
                    style={{
                      background:
                        'linear-gradient(to top, rgba(16, 15, 13, 0.82) 0%, rgba(16, 15, 13, 0.16) 60%, transparent 100%)',
                    }}
                  />
                  <div className="absolute top-3 left-3 flex flex-wrap items-center gap-2">
                    <span
                      data-testid="estate-inspector-code"
                      className="font-mono-num rounded-full bg-[var(--accent-terracotta)] px-2.5 py-0.5 text-[11px] font-bold text-[#faf7f2]"
                    >
                      {activeVilla.code}
                    </span>
                    <span
                      data-testid="estate-inspector-occupancy"
                      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-[#faf7f2] backdrop-blur-sm"
                      style={{ backgroundColor: statusMeta(activeVilla.occupancyStatus).badgeBg }}
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: statusMeta(activeVilla.occupancyStatus).dotColor }}
                      />
                      {statusMeta(activeVilla.occupancyStatus).label}
                    </span>
                  </div>
                  <div className="absolute right-3 bottom-3 left-3">
                    <div className="text-[10px] font-semibold tracking-[0.18em] text-[#e7c68c] uppercase">
                      {activeVilla.zone[locale]}
                    </div>
                    <h3
                      data-testid="estate-inspector-title"
                      className="font-display text-2xl leading-tight font-semibold text-[#faf7f2]"
                    >
                      {activeVilla.name[locale]}
                    </h3>
                  </div>
                </div>

                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <p className="text-xs font-medium text-[var(--ink-secondary)]">
                      {activeVilla.subtitle[locale]}
                    </p>

                    {/* 4-Metric Architectural Telemetry Matrix */}
                    <div
                      className="mt-4 grid grid-cols-2 gap-2.5 rounded-xl border p-3.5"
                      style={{
                        borderColor: 'var(--border-hairline)',
                        backgroundColor: 'var(--bg-elevated)',
                      }}
                    >
                      <div>
                        <div className="text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                          {copy.masterplan.elevation}
                        </div>
                        <div
                          data-testid="estate-inspector-elevation"
                          className="font-mono-num mt-0.5 text-sm font-bold text-[var(--ink-primary)]"
                        >
                          +{activeVilla.elevationM}m ASL
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                          {copy.masterplan.poolArea}
                        </div>
                        <div
                          data-testid="estate-inspector-pool"
                          className="font-mono-num mt-0.5 text-sm font-bold text-[var(--ink-primary)]"
                        >
                          {activeVilla.poolAreaSqm} m² ({activeVilla.poolLengthM}m)
                        </div>
                      </div>
                      <div
                        className="border-t pt-2.5"
                        style={{ borderColor: 'var(--border-hairline)' }}
                      >
                        <div className="text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                          {copy.masterplan.sunsetAngle}
                        </div>
                        <div
                          data-testid="estate-inspector-azimuth"
                          className="font-mono-num mt-0.5 text-sm font-bold text-[var(--accent-terracotta)]"
                        >
                          {activeVilla.sunsetAzimuthLabel}
                        </div>
                      </div>
                      <div
                        className="border-t pt-2.5"
                        style={{ borderColor: 'var(--border-hairline)' }}
                      >
                        <div className="text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                          {copy.masterplan.beachDistance}
                        </div>
                        <div
                          data-testid="estate-inspector-beach-distance"
                          className="font-mono-num mt-0.5 text-sm font-bold text-[var(--ink-primary)]"
                        >
                          {activeVilla.distanceToBeachM} m
                        </div>
                      </div>

                      {/* Direct Tariff + Margin Strip */}
                      <div
                        className="col-span-2 border-t pt-2.5"
                        style={{ borderColor: 'var(--border-hairline)' }}
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="flex items-center gap-1 text-[var(--ink-muted)]">
                            <MapPinIcon className="h-3.5 w-3.5 text-[var(--accent-terracotta)]" />
                            {activeVilla.areaSqm} m² · {activeVilla.bedrooms}BR
                          </span>
                          <span className="font-mono-num font-bold text-[var(--accent-terracotta)]">
                            {formatMoney(activeVilla.baseRateVnd, currency, locale)} /{' '}
                            {locale === 'vi' ? 'đêm' : 'night'}
                          </span>
                        </div>
                        {activeVillaRatePreview && (
                          <div className="mt-1.5 flex items-center justify-between text-[11px] text-[var(--accent-sage)]">
                            <span>
                              {locale === 'vi' ? 'Lợi thế đặt trực tiếp vs OTA 18%' : 'Direct margin lift vs 18% OTA'}
                            </span>
                            <span className="font-mono-num font-semibold">
                              +{formatMoney(activeVillaRatePreview.directMarginRecoveryPerNightVnd, currency, locale)}/N
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Architectural Highlights */}
                    <ul className="mt-4 space-y-2">
                      {activeVilla.highlights.map((hl) => (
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

                  {/* 1-Click Villa Selection CTA */}
                  <div className="mt-5 flex flex-col gap-2">
                    <button
                      type="button"
                      data-testid="estate-select-villa-cta"
                      onClick={() => onSelectVillaForBooking(activeVilla.villaId)}
                      className="btn-terracotta inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold tracking-[0.1em] uppercase"
                    >
                      {selectedVillaId === activeVilla.villaId ? (
                        <>
                          <CheckIcon className="h-3.5 w-3.5" />
                          <span>{copy.masterplan.selectedVillaActiveCta}</span>
                        </>
                      ) : (
                        <>
                          <span>{copy.masterplan.selectVillaCta}</span>
                          <ArrowRightIcon className="h-3.5 w-3.5" />
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onInspectBlueprint(activeVilla.villa)}
                      className="btn-outline inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold tracking-[0.08em] uppercase"
                    >
                      <BlueprintIcon className="h-3.5 w-3.5" />
                      <span>{copy.masterplan.inspectBlueprint}</span>
                    </button>
                  </div>
                </div>
              </>
            ) : activeLandmark ? (
              <>
                <div className="relative h-48 overflow-hidden">
                  <img
                    src={activeLandmark.image}
                    alt={activeLandmark.name[locale]}
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                  <div
                    className="absolute inset-0"
                    style={{
                      background:
                        'linear-gradient(to top, rgba(16, 15, 13, 0.82) 0%, rgba(16, 15, 13, 0.16) 60%, transparent 100%)',
                    }}
                  />
                  <div className="absolute top-3 left-3 flex items-center gap-2">
                    <span className="font-mono-num rounded-full bg-[var(--accent-sage)] px-2.5 py-0.5 text-[11px] font-bold text-[#faf7f2]">
                      {activeLandmark.code}
                    </span>
                    <span className="rounded-full bg-[#1c1917]/75 px-2.5 py-0.5 text-[11px] font-medium text-[#f4efe6] backdrop-blur-sm">
                      {activeLandmark.hoursLabel[locale]}
                    </span>
                  </div>
                  <div className="absolute right-3 bottom-3 left-3">
                    <div className="text-[10px] font-semibold tracking-[0.18em] text-[#e7c68c] uppercase">
                      {activeLandmark.zone[locale]}
                    </div>
                    <h3 className="font-display text-2xl leading-tight font-semibold text-[#faf7f2]">
                      {activeLandmark.name[locale]}
                    </h3>
                  </div>
                </div>

                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <p className="text-xs font-medium text-[var(--ink-secondary)]">
                      {activeLandmark.subtitle[locale]}
                    </p>
                    <div
                      className="mt-4 grid grid-cols-2 gap-2.5 rounded-xl border p-3.5"
                      style={{
                        borderColor: 'var(--border-hairline)',
                        backgroundColor: 'var(--bg-elevated)',
                      }}
                    >
                      <div>
                        <div className="text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                          {copy.masterplan.elevation}
                        </div>
                        <div className="font-mono-num mt-0.5 text-sm font-bold text-[var(--ink-primary)]">
                          +{activeLandmark.elevationM}m ASL
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-semibold tracking-wider text-[var(--ink-muted)] uppercase">
                          {copy.masterplan.sunsetAngle}
                        </div>
                        <div className="font-mono-num mt-0.5 text-sm font-bold text-[var(--accent-terracotta)]">
                          {activeLandmark.sunsetAzimuthLabel}
                        </div>
                      </div>
                    </div>
                    <ul className="mt-4 space-y-2">
                      {activeLandmark.highlights.map((hl) => (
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

                  {linkedAddOn && (
                    <div className="mt-5">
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
                            <span>
                              {copy.masterplan.addExperienceCta} (
                              {formatMoney(linkedAddOn.priceVnd, currency, locale)})
                            </span>
                            <ArrowRightIcon className="h-3.5 w-3.5" />
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}

export default EstateMasterplanMap;
