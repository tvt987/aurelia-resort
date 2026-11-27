import type { Locale, VillaCategory } from '../engines/catalog';

interface VillaBlueprintSvgProps {
  villa: VillaCategory;
  locale: Locale;
  className?: string;
}

export function VillaBlueprintSvg({ villa, locale, className = '' }: VillaBlueprintSvgProps) {
  const bedrooms = Math.min(4, Math.max(1, villa.bedrooms));
  const suiteBoxes = Array.from({ length: bedrooms }, (_, idx) => {
    if (bedrooms === 1) {
      return { x: 46, y: 120, w: 196, h: 112, label: villa.blueprintRooms.bedLabel };
    }
    if (bedrooms === 2) {
      return {
        x: idx === 0 ? 46 : 254,
        y: 120,
        w: 196,
        h: 112,
        label: `${locale === 'vi' ? 'Phòng Master' : 'Master Suite'} 0${idx + 1}`,
      };
    }
    if (bedrooms === 3) {
      return {
        x: 46 + idx * 136,
        y: 120,
        w: 126,
        h: 112,
        label: `Suite 0${idx + 1}`,
      };
    }
    return {
      x: 46 + idx * 102,
      y: 120,
      w: 94,
      h: 112,
      label: `S-0${idx + 1}`,
    };
  });

  return (
    <svg
      viewBox="0 0 520 310"
      className={`h-full w-full ${className}`}
      role="img"
      aria-label={`${villa.name[locale]} architectural floorplan`}
    >
      <defs>
        <pattern id={`grid-${villa.id}`} width="16" height="16" patternUnits="userSpaceOnUse">
          <path
            d="M 16 0 L 0 0 0 16"
            fill="none"
            stroke="var(--border-hairline)"
            strokeWidth="0.6"
            opacity="0.7"
          />
        </pattern>
        <linearGradient id={`pool-${villa.id}`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="var(--map-water-shallow)" stopOpacity="0.45" />
          <stop offset="100%" stopColor="var(--map-water-mid)" stopOpacity="0.32" />
        </linearGradient>
      </defs>

      {/* Architectural Paper Canvas */}
      <rect width="520" height="310" fill="var(--bg-elevated)" />
      <rect width="520" height="310" fill={`url(#grid-${villa.id})`} />

      {/* Outer Architectural Border */}
      <rect
        x="14"
        y="14"
        width="492"
        height="282"
        fill="none"
        stroke="var(--border-strong)"
        strokeWidth="1"
      />

      {/* Top Dimension Line */}
      <line x1="46" y1="30" x2="450" y2="30" stroke="var(--ink-muted)" strokeWidth="0.8" />
      <line x1="46" y1="25" x2="46" y2="35" stroke="var(--ink-muted)" strokeWidth="0.8" />
      <line x1="450" y1="25" x2="450" y2="35" stroke="var(--ink-muted)" strokeWidth="0.8" />
      <rect x="195" y="21" width="106" height="16" rx="2" fill="var(--bg-elevated)" />
      <text
        x="248"
        y="32"
        textAnchor="middle"
        fill="var(--ink-secondary)"
        fontSize="9"
        fontFamily="JetBrains Mono, monospace"
      >
        {villa.areaSqm} m² TOTAL
      </text>

      {/* Infinity Pool Zone */}
      <rect
        x="46"
        y="46"
        width="404"
        height="56"
        rx="3"
        fill={`url(#pool-${villa.id})`}
        stroke="var(--accent-sage)"
        strokeWidth="1.4"
      />
      <line
        x1="56"
        y1="56"
        x2="440"
        y2="56"
        stroke="var(--accent-sage)"
        strokeWidth="0.6"
        strokeDasharray="4 4"
        opacity="0.7"
      />
      <text
        x="248"
        y="78"
        textAnchor="middle"
        fill="var(--ink-primary)"
        fontSize="10"
        fontWeight="600"
        fontFamily="JetBrains Mono, monospace"
      >
        {villa.blueprintRooms.poolLabel.toUpperCase()}
      </text>

      {/* Sun Terrace / Deck */}
      <rect
        x="46"
        y="102"
        width="404"
        height="18"
        fill="var(--bg-surface)"
        stroke="var(--border-strong)"
        strokeWidth="0.9"
      />
      <text
        x="248"
        y="114"
        textAnchor="middle"
        fill="var(--ink-muted)"
        fontSize="8"
        fontFamily="JetBrains Mono, monospace"
      >
        {villa.blueprintRooms.deckLabel.toUpperCase()} · {villa.outdoorSqm} m² OUTDOOR
      </text>

      {/* Pavilion Bedroom Suites */}
      {suiteBoxes.map((box, index) => (
        <g key={`${villa.id}-suite-${index}`}>
          <rect
            x={box.x}
            y={box.y}
            width={box.w}
            height={box.h}
            fill="var(--bg-surface)"
            stroke="var(--ink-primary)"
            strokeWidth="1.3"
          />
          {/* King Bed Schematic */}
          <rect
            x={box.x + box.w * 0.22}
            y={box.y + 22}
            width={box.w * 0.56}
            height={42}
            rx="2"
            fill="var(--bg-elevated)"
            stroke="var(--border-strong)"
            strokeWidth="0.9"
          />
          <line
            x1={box.x + box.w * 0.22}
            y1={box.y + 33}
            x2={box.x + box.w * 0.78}
            y2={box.y + 33}
            stroke="var(--border-strong)"
            strokeWidth="0.8"
          />
          {/* Door swing arc */}
          <path
            d={`M ${box.x + 14} ${box.y + box.h} A 14 14 0 0 1 ${box.x + 28} ${box.y + box.h - 14}`}
            fill="none"
            stroke="var(--accent-terracotta)"
            strokeWidth="0.9"
          />
          <text
            x={box.x + box.w / 2}
            y={box.y + 84}
            textAnchor="middle"
            fill="var(--ink-primary)"
            fontSize="8.5"
            fontWeight="600"
            fontFamily="JetBrains Mono, monospace"
          >
            {box.label}
          </text>
          <text
            x={box.x + box.w / 2}
            y={box.y + 98}
            textAnchor="middle"
            fill="var(--ink-muted)"
            fontSize="7.5"
            fontFamily="JetBrains Mono, monospace"
          >
            KING · EN-SUITE
          </text>
        </g>
      ))}

      {/* Living & Bath Wing for 1-BR layout */}
      {bedrooms === 1 && (
        <g>
          <rect
            x="254"
            y="120"
            width="196"
            height="112"
            fill="var(--bg-surface)"
            stroke="var(--ink-primary)"
            strokeWidth="1.3"
          />
          <rect
            x="270"
            y="136"
            width="78"
            height="36"
            rx="16"
            fill="var(--bg-elevated)"
            stroke="var(--accent-sage)"
            strokeWidth="1"
          />
          <text
            x="309"
            y="157"
            textAnchor="middle"
            fill="var(--accent-sage)"
            fontSize="7.5"
            fontFamily="JetBrains Mono, monospace"
          >
            STONE TUB
          </text>
          <rect
            x="360"
            y="136"
            width="74"
            height="76"
            fill="var(--bg-elevated)"
            stroke="var(--border-strong)"
            strokeWidth="0.9"
          />
          <text
            x="397"
            y="177"
            textAnchor="middle"
            fill="var(--ink-secondary)"
            fontSize="7.5"
            fontFamily="JetBrains Mono, monospace"
          >
            SALON
          </text>
          <text
            x="309"
            y="204"
            textAnchor="middle"
            fill="var(--ink-muted)"
            fontSize="7.5"
            fontFamily="JetBrains Mono, monospace"
          >
            INDOOR {villa.indoorSqm} m²
          </text>
        </g>
      )}

      {/* Signature Feature Strip */}
      <rect
        x="46"
        y="242"
        width="318"
        height="34"
        rx="2"
        fill="var(--bg-surface)"
        stroke="var(--accent-terracotta)"
        strokeWidth="1"
        strokeDasharray="3 2"
      />
      <text
        x="58"
        y="256"
        fill="var(--accent-terracotta)"
        fontSize="7.5"
        fontWeight="600"
        fontFamily="JetBrains Mono, monospace"
      >
        SIGNATURE ARCHITECTURAL FEATURE
      </text>
      <text
        x="58"
        y="269"
        fill="var(--ink-primary)"
        fontSize="9"
        fontWeight="600"
      >
        {villa.blueprintRooms.signatureFeature[locale]}
      </text>

      {/* Sunset Compass Rose Block */}
      <g transform="translate(425, 259)">
        <circle cx="0" cy="0" r="18" fill="var(--bg-surface)" stroke="var(--border-strong)" strokeWidth="1" />
        <line x1="-12" y1="0" x2="12" y2="0" stroke="var(--accent-terracotta)" strokeWidth="1.2" />
        <polygon points="-13,0 -7,-3.5 -7,3.5" fill="var(--accent-terracotta)" />
        <text
          x="0"
          y="-22"
          textAnchor="middle"
          fill="var(--ink-muted)"
          fontSize="7"
          fontFamily="JetBrains Mono, monospace"
        >
          {villa.sunsetBearing}
        </text>
      </g>

      {/* CAD Title Stamp */}
      <text
        x="492"
        y="286"
        textAnchor="end"
        fill="var(--ink-muted)"
        fontSize="7.5"
        fontFamily="JetBrains Mono, monospace"
      >
        CAD · {villa.code} · +{villa.elevationM}m ASL · SCALE 1:120
      </text>
    </svg>
  );
}
