import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { VILLAS_18, getVilla18ByCode } from './data/villas18';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { HeroSection } from './components/HeroSection';
import {
  StudioShortcutLegend,
  type StudioShortcutItem,
} from './components/StudioShortcutLegend';
import {
  probeSameOriginLiveApi,
  resolveInitialApiMode,
  submitSuiteHoldLock,
  type HoldIdempotencyEntry,
  type SuiteHoldApiResponse,
} from './engines/apiClient';
import {
  addDaysIso,
  calculateBookingQuote,
  getTodayIsoLocal,
} from './engines/booking';
import type { Currency, Locale, ThemeMode } from './engines/catalog';
import { formatResortMoney } from './engines/currencyEngine';
import {
  exportItineraryMarkdown,
  loadItineraryFromVault,
  type ItinerarySlot,
} from './engines/itineraryEngine';
import { computeCoastalMicroclimate } from './engines/microclimateEngine';
import {
  buildReservationRecord,
  generateReservationIcs,
  type SavedReservation,
} from './engines/passAndExport';
import {
  seedInitialReservationIfEmpty,
  updateReservationStatus,
} from './engines/storage';
import { computeVillaStagingBom } from './engines/villaCadEngine';
import { filterAndSortVillas18 } from './engines/villaInventoryEngine';
import {
  dispatchWave9StageControl,
  extractShortcutEventLike,
  resolveStudioShortcut,
} from './engines/wave9Studio';
import {
  DEFAULT_COMPARISON_CODES,
  DEFAULT_INVENTORY_FILTER,
  DEFAULT_VILLA_CODE,
  RESORT_HERO_DEFAULT_HOUR,
  type ActiveSuiteHold,
  type ApiConnectionMode,
  type AureliaStudioState,
  type CadMeasurementPin,
  type CoastalLandmarkId,
  type CoveOverlayMode,
  type CurrencyCode,
  type InteriorAmbiancePreset,
  type ResortCameraMode,
  type ResortSeasonId,
  type VillaInventoryFilter,
} from './types/resortContract';

// Strictly lazy-loaded deep workbench studios (keeps initial entry JS lean <= 65 kB!)
const VillaInventoryMatrix = lazy(() => import('./components/VillaInventoryMatrix'));
const VillaFloorplanStudio = lazy(() => import('./components/VillaFloorplanStudio'));
const TerraceMicroclimateLab = lazy(() => import('./components/TerraceMicroclimateLab'));
const TariffItineraryStudio = lazy(() => import('./components/TariffItineraryStudio'));
const YieldRevenueStudio = lazy(() => import('./components/YieldRevenueStudio'));
const VillaComparisonDrawer = lazy(() => import('./components/VillaComparisonDrawer'));
const SuiteHoldModal = lazy(() => import('./components/SuiteHoldModal'));
const ConciergeVaultDrawer = lazy(() => import('./components/ConciergeVaultDrawer'));
const ReservationCheckoutModal = lazy(() => import('./components/ReservationCheckoutModal'));
const PrintFolioSheet = lazy(() =>
  import('./components/PrintFolioSheet').then((m) => ({ default: m.PrintFolioSheet })),
);
const ProjectDocsDrawer = lazy(() => import('./components/ProjectDocsDrawer'));

const THEME_STORAGE_KEY = 'aurelia_theme_v6';
const HOLDS_STORAGE_KEY = 'aurelia_v6_active_holds';

function getInitialTheme(): ThemeMode {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // ignore storage restrictions
  }
  return 'light';
}

function loadActiveHolds(): Record<string, ActiveSuiteHold> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(HOLDS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, ActiveSuiteHold>;
    const now = Date.now();
    const cleaned: Record<string, ActiveSuiteHold> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (v && typeof v.holdId === 'string' && typeof v.expiresAtMs === 'number' && v.expiresAtMs > now) {
        cleaned[k] = v;
      }
    }
    return cleaned;
  } catch {
    return {};
  }
}

function triggerDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function StudioBandFallback({ label }: { readonly label: string }) {
  return (
    <section
      className="no-print border-b py-12"
      style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-canvas)' }}
    >
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <div className="surface-card font-mono-num rounded-sm p-6 text-center text-xs tracking-[0.16em] text-[var(--ink-muted)] uppercase">
          {label}
        </div>
      </div>
    </section>
  );
}

const SECTION_IDS = [
  'sanctuary',
  'inventory-18',
  'cad-staging',
  'terrace-microclimate',
  'tariff-itinerary',
  'yield-studio',
] as const;

const SHORTCUT_ITEMS: readonly StudioShortcutItem[] = [
  { keys: '1-6', labelEn: 'Jump Core Studios', labelVi: 'Chuyển nhanh 6 Studio' },
  { keys: 'Space', labelEn: 'Play / Pause 3D Cove', labelVi: 'Chạy / Tạm dừng Vịnh 3D' },
  { keys: 'R', labelEn: 'Reset 3D Camera', labelVi: 'Đặt lại góc nhìn 3D' },
  { keys: 'L', labelEn: 'Toggle EN / VI', labelVi: 'Đổi ngôn ngữ EN / VI' },
  { keys: '?', labelEn: 'Shortcut Legend', labelVi: 'Bảng phím tắt' },
];

export default function App() {
  const todayIso = useMemo(() => getTodayIsoLocal(), []);

  // Core Spatial & Workbench State
  const [locale, setLocale] = useState<Locale>('en');
  const [currency, setCurrency] = useState<CurrencyCode>('VND');
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [apiMode, setApiMode] = useState<ApiConnectionMode>(resolveInitialApiMode);

  const [selectedVillaCode, setSelectedVillaCode] = useState<string>(DEFAULT_VILLA_CODE);
  const [hoveredVillaCode, setHoveredVillaCode] = useState<string | null>(null);
  const [inventoryFilter, setInventoryFilter] = useState<VillaInventoryFilter>(
    DEFAULT_INVENTORY_FILTER,
  );
  const [comparisonVillaCodes, setComparisonVillaCodes] = useState<string[]>([
    ...DEFAULT_COMPARISON_CODES,
  ]);
  const [highlightCompareIn3D, setHighlightCompareIn3D] = useState<boolean>(false);

  const [activeHolds, setActiveHolds] = useState<Record<string, ActiveSuiteHold>>(loadActiveHolds);
  const [idempotencyLedger, setIdempotencyLedger] = useState<Record<string, HoldIdempotencyEntry>>(
    {},
  );

  // CAD Floorplan, Staging & Cutaway State
  const [ambiancePreset, setAmbiancePreset] = useState<InteriorAmbiancePreset>('tropical-teak');
  const [activeCadRoomId, setActiveCadRoomId] = useState<string | null>('master');
  const [measurementPins, setMeasurementPins] = useState<CadMeasurementPin[]>([]);
  const [cutawayActive, setCutawayActive] = useState<boolean>(false);

  // Diurnal Lighting (default 10:30 Tropical Bai Kem Coral Noon!), Camera & Sightlines
  const [timeOfDayHours, setTimeOfDayHours] = useState<number>(RESORT_HERO_DEFAULT_HOUR);
  const [season, setSeason] = useState<ResortSeasonId>('vernal');
  const [cameraMode, setCameraMode] = useState<ResortCameraMode>('aerial');
  const [seaBreeze, setSeaBreeze] = useState<'calm' | 'breeze'>('calm');
  const [showSightlineLasers, setShowSightlineLasers] = useState<boolean>(false);
  const [activeLandmarkId, setActiveLandmarkId] = useState<CoastalLandmarkId>('ALL');
  const [overlayMode, setOverlayMode] = useState<CoveOverlayMode>('archviz-pure');

  // Booking / Itinerary / Guest State
  const [checkIn, setCheckIn] = useState<string>(() => addDaysIso(todayIso, 10));
  const [checkOut, setCheckOut] = useState<string>(() => addDaysIso(todayIso, 13));
  const [adults, setAdults] = useState<number>(2);
  const [childrenCount, setChildrenCount] = useState<number>(0);
  const [selectedAddOnIds, setSelectedAddOnIds] = useState<string[]>([
    'sunset-yacht',
    'floating-breakfast',
  ]);
  const [promoCode, setPromoCode] = useState<string>('AURELIA15');
  const [guestName, setGuestName] = useState<string>('Truong Van Tinh');
  const [guestEmail, setGuestEmail] = useState<string>('concierge@aureliaphuquoc.vn');

  // Vault, Drawers & Modals (NEVER unmount Hero 3D Canvas!)
  const [reservations, setReservations] = useState<SavedReservation[]>([]);
  const [itinerarySlots] = useState<ItinerarySlot[]>(() => loadItineraryFromVault());
  const [compareDrawerOpen, setCompareDrawerOpen] = useState<boolean>(false);
  const [vaultDrawerOpen, setVaultDrawerOpen] = useState<boolean>(false);
  const [docsDrawerOpen, setDocsDrawerOpen] = useState<boolean>(false);
  const [holdModalVillaCode, setHoldModalVillaCode] = useState<string | null>(null);
  const [activePassReservation, setActivePassReservation] = useState<SavedReservation | null>(null);
  const [printReservation, setPrintReservation] = useState<SavedReservation | null>(null);
  const [shortcutHelpOpen, setShortcutHelpOpen] = useState<boolean>(false);

  const selectedVilla = useMemo(
    () => getVilla18ByCode(selectedVillaCode),
    [selectedVillaCode],
  );

  // Persist theme & active 72h holds
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    try {
      window.localStorage.setItem(HOLDS_STORAGE_KEY, JSON.stringify(activeHolds));
    } catch {
      // ignore storage errors
    }
  }, [activeHolds]);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  // Pause background 3D WebGL stage cleanly while any overlay drawer/modal is open (Wave 15 v2)
  const anyOverlayOpen =
    compareDrawerOpen ||
    vaultDrawerOpen ||
    docsDrawerOpen ||
    holdModalVillaCode !== null ||
    activePassReservation !== null ||
    shortcutHelpOpen;

  useEffect(() => {
    window.dispatchEvent(
      new CustomEvent('tvt:pause-bg-webgl', { detail: { paused: anyOverlayOpen } }),
    );
  }, [anyOverlayOpen]);

  useEffect(() => {
    let active = true;
    void seedInitialReservationIfEmpty().then((list) => {
      if (active) setReservations(list);
    });
    return () => {
      active = false;
    };
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const action = resolveStudioShortcut(
        extractShortcutEventLike(e),
        SECTION_IDS.length,
        shortcutHelpOpen,
      );
      if (!action) return;
      if (action.type === 'toggle-pause') {
        e.preventDefault();
        dispatchWave9StageControl('toggle-pause');
      } else if (action.type === 'reset-camera') {
        dispatchWave9StageControl('reset-camera');
      } else if (action.type === 'toggle-lang') {
        setLocale((prev) => (prev === 'en' ? 'vi' : 'en'));
      } else if (action.type === 'toggle-help') {
        e.preventDefault();
        setShortcutHelpOpen((prev) => !prev);
      } else if (action.type === 'close-help') {
        setShortcutHelpOpen(false);
      } else if (action.type === 'section') {
        const id = SECTION_IDS[action.index - 1];
        if (id) document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [shortcutHelpOpen]);

  // Filtered 18-villa set synced directly into the 3D Cove stage
  const filteredVillaCodes = useMemo(() => {
    const matches = filterAndSortVillas18(VILLAS_18, inventoryFilter, activeHolds);
    return new Set(matches.map((v) => v.code));
  }, [inventoryFilter, activeHolds]);

  // Live quote for selected villa
  const quote = useMemo(
    () =>
      calculateBookingQuote({
        villaId: selectedVilla.categoryId,
        checkIn,
        checkOut,
        adults: Math.min(adults, selectedVilla.maxAdults),
        children: childrenCount,
        addOnIds: selectedAddOnIds,
        promoCode,
        referenceTodayIso: todayIso,
      }),
    [selectedVilla, checkIn, checkOut, adults, childrenCount, selectedAddOnIds, promoCode, todayIso],
  );

  const stagingBom = useMemo(
    () => computeVillaStagingBom(selectedVilla, ambiancePreset),
    [selectedVilla, ambiancePreset],
  );

  const studioState: AureliaStudioState = useMemo(
    () => ({
      selectedVillaCode,
      hoveredVillaCode,
      filteredVillaCodes,
      comparisonVillaCodes,
      highlightCompareIn3D,
      activeHolds,
      ambiancePreset,
      activeCadRoomId,
      measurementPins,
      cutawayActive,
      timeOfDayHours,
      season,
      cameraMode,
      seaBreeze,
      showSightlineLasers,
      activeLandmarkId,
      overlayMode,
      currency,
      locale,
      theme,
      apiMode,
    }),
    [
      selectedVillaCode,
      hoveredVillaCode,
      filteredVillaCodes,
      comparisonVillaCodes,
      highlightCompareIn3D,
      activeHolds,
      ambiancePreset,
      activeCadRoomId,
      measurementPins,
      cutawayActive,
      timeOfDayHours,
      season,
      cameraMode,
      seaBreeze,
      showSightlineLasers,
      activeLandmarkId,
      overlayMode,
      currency,
      locale,
      theme,
      apiMode,
    ],
  );

  const handleJumpToSection = useCallback((sectionId: string) => {
    document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const handleSelectVilla = useCallback((villaCode: string) => {
    const v = getVilla18ByCode(villaCode);
    setSelectedVillaCode(v.code);
    setAdults((prev) => Math.min(prev, v.maxAdults));
    setMeasurementPins([]);
  }, []);

  const handleToggleCompare = useCallback((villaCode: string) => {
    setComparisonVillaCodes((prev) => {
      if (prev.includes(villaCode)) {
        return prev.filter((c) => c !== villaCode);
      }
      if (prev.length >= 3) {
        return [...prev.slice(1), villaCode];
      }
      return [...prev, villaCode];
    });
  }, []);

  const handleProbeLiveApi = useCallback(async () => {
    const res = await probeSameOriginLiveApi();
    setApiMode(res.reachable ? 'live' : 'deterministic-twin');
  }, []);

  const handleSubmitHold = useCallback(
    async (params: {
      readonly idempotencyKey: string;
      readonly villaCode: string;
      readonly guestName: string;
      readonly guestEmail: string;
      readonly checkIn: string;
      readonly checkOut: string;
      readonly depositVnd: number;
    }): Promise<SuiteHoldApiResponse> => {
      const result = await submitSuiteHoldLock(
        apiMode,
        params.idempotencyKey,
        {
          villaCode: params.villaCode,
          guestName: params.guestName,
          guestEmail: params.guestEmail,
          checkIn: params.checkIn,
          checkOut: params.checkOut,
          depositVnd: params.depositVnd,
        },
        activeHolds,
        idempotencyLedger,
      );
      setActiveHolds(result.nextActiveHolds);
      setIdempotencyLedger(result.nextIdempotencyLedger);
      return result.response;
    },
    [apiMode, activeHolds, idempotencyLedger],
  );

  const handlePrintDossier = useCallback(
    (reservation: SavedReservation | null = null) => {
      const targetRecord =
        reservation ??
        buildReservationRecord(
          `AUR-${selectedVilla.code.replace('-', '')}`,
          quote,
          {
            guestName: guestName.trim() || 'Aurelia VIP Guest',
            guestEmail: guestEmail.trim() || 'concierge@aureliaphuquoc.vn',
            guestPhone: '+84 297 388 9900',
            arrivalTime: '14:00',
            specialRequests: `Interior Staging: ${ambiancePreset} (+${formatResortMoney(stagingBom.totalVnd, currency, locale)})`,
          },
          new Date().toISOString(),
          itinerarySlots,
        );
      setPrintReservation(targetRecord);
      window.setTimeout(() => window.print(), 80);
    },
    [selectedVilla, quote, guestName, guestEmail, ambiancePreset, stagingBom, currency, locale, itinerarySlots],
  );

  const handleExportJsonDossier = useCallback(() => {
    const micro = computeCoastalMicroclimate(selectedVilla, timeOfDayHours, season, seaBreeze);
    const payload = {
      dossierVersion: '6.0.0',
      resort: 'Aurelia Phu Quoc Resort & Villas',
      exportedAtIso: new Date().toISOString(),
      apiMode,
      currency,
      villa: {
        code: selectedVilla.code,
        nameEn: selectedVilla.nameEn,
        nameVi: selectedVilla.nameVi,
        viewType: selectedVilla.viewType,
        bedrooms: selectedVilla.bedrooms,
        areaSqm: selectedVilla.areaSqm,
        elevationM: selectedVilla.elevationM,
        privacyIndex: selectedVilla.privacyIndex,
        sunsetExposureScore: selectedVilla.sunsetExposureScore,
      },
      staging: {
        preset: ambiancePreset,
        bomDeltaVnd: stagingBom.totalVnd,
        lines: stagingBom.lines,
      },
      microclimate: micro,
      stay: {
        checkIn,
        checkOut,
        nights: quote.nights,
        adults,
        children: childrenCount,
        addOnIds: selectedAddOnIds,
        promoCode: quote.promo.appliedCode,
        grandTotalVnd: quote.grandTotalVnd + Math.round(stagingBom.totalVnd * 1.05 * 1.1),
      },
    };
    triggerDownload(
      `Aurelia-Phu-Quoc-${selectedVilla.code}-Dossier.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8',
    );
  }, [
    selectedVilla,
    timeOfDayHours,
    season,
    seaBreeze,
    apiMode,
    currency,
    ambiancePreset,
    stagingBom,
    checkIn,
    checkOut,
    quote,
    adults,
    childrenCount,
    selectedAddOnIds,
  ]);

  const handleExportMarkdownDossier = useCallback(() => {
    const md = exportItineraryMarkdown(itinerarySlots, checkIn, guestName, locale);
    const header =
      `\uFEFF# Aurelia Phu Quoc Resort & Villas v6.0 — ${selectedVilla.code} Reservation Dossier\n\n` +
      `- **Villa:** ${selectedVilla.code} — ${locale === 'vi' ? selectedVilla.nameVi : selectedVilla.nameEn} (${selectedVilla.areaSqm} m², +${selectedVilla.elevationM}m ASL)\n` +
      `- **Stay:** ${checkIn} to ${checkOut} (${quote.nights} nights, ${adults} adults)\n` +
      `- **Interior Staging:** ${ambiancePreset} (+${formatResortMoney(stagingBom.totalVnd, currency, locale)})\n` +
      `- **All-In Tariff:** ${formatResortMoney(quote.grandTotalVnd + Math.round(stagingBom.totalVnd * 1.05 * 1.1), currency, locale)}\n\n---\n\n`;
    triggerDownload(
      `Aurelia-Phu-Quoc-${selectedVilla.code}-Dossier.md`,
      header + md.replace(/^\uFEFF/, ''),
      'text/markdown;charset=utf-8',
    );
  }, [
    itinerarySlots,
    checkIn,
    checkOut,
    guestName,
    locale,
    selectedVilla,
    quote,
    adults,
    ambiancePreset,
    stagingBom,
    currency,
  ]);

  const handleDownloadIcs = useCallback(
    (reservation: SavedReservation) => {
      const ics = generateReservationIcs(reservation, locale);
      triggerDownload(
        `Aurelia-Phu-Quoc-${reservation.bookingCode}.ics`,
        ics,
        'text/calendar;charset=utf-8',
      );
    },
    [locale],
  );

  const handleMarkDepositPaid = useCallback(async (bookingCode: string) => {
    const updated = await updateReservationStatus(bookingCode, 'deposit_received');
    setReservations(updated);
    setActivePassReservation(updated.find((r) => r.bookingCode === bookingCode) ?? null);
  }, []);

  const legacyCurrency: Currency = currency === 'VND' ? 'VND' : 'USD';
  const vaultCount =
    reservations.filter((r) => r.status !== 'cancelled').length +
    Object.keys(activeHolds).length;

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <Header
        locale={locale}
        currency={currency}
        theme={theme}
        apiMode={apiMode}
        compareCount={comparisonVillaCodes.length}
        vaultCount={vaultCount}
        onLocaleChange={setLocale}
        onCurrencyChange={setCurrency}
        onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
        onProbeLiveApi={() => void handleProbeLiveApi()}
        onOpenDocsDrawer={() => setDocsDrawerOpen(true)}
        onOpenCompareDrawer={() => setCompareDrawerOpen(true)}
        onOpenVaultDrawer={() => setVaultDrawerOpen(true)}
      />

      <main>
        {/* PERSISTENT FULL-BLEED 3D HERO STAGE (NEVER UNMOUNTED!) */}
        <HeroSection
          state={studioState}
          onSelectVilla={handleSelectVilla}
          onHoverVilla={setHoveredVillaCode}
          onChangeTime={setTimeOfDayHours}
          onChangeCameraMode={setCameraMode}
          onChangeSeaBreeze={setSeaBreeze}
          onToggleCutaway={setCutawayActive}
          onToggleSightlines={setShowSightlineLasers}
          onChangeOverlayMode={setOverlayMode}
          onToggleCompare={handleToggleCompare}
          onOpenHoldModal={setHoldModalVillaCode}
          onJumpToSection={handleJumpToSection}
        />

        {/* STUDIO 01: Full 18-Villa 3D Inventory & Interactive Filter */}
        <Suspense
          fallback={
            <StudioBandFallback
              label={locale === 'vi' ? 'Đang tải 18 Biệt Thự 3D...' : 'Loading 18-Villa Spatial Inventory...'}
            />
          }
        >
          <VillaInventoryMatrix
            locale={locale}
            currency={currency}
            selectedVillaCode={selectedVillaCode}
            filter={inventoryFilter}
            activeHolds={activeHolds}
            comparisonCodes={comparisonVillaCodes}
            onChangeFilter={setInventoryFilter}
            onSelectVilla={handleSelectVilla}
            onOpenCutawayForVilla={(code) => {
              handleSelectVilla(code);
              setCutawayActive(true);
              setCameraMode('cutaway');
              handleJumpToSection('sanctuary');
            }}
            onToggleCompare={handleToggleCompare}
            onOpenHoldModal={setHoldModalVillaCode}
          />
        </Suspense>

        {/* STUDIO 02: 2D/3D Villa CAD Floorplan + Measurement Ruler + Interior Staging + Sun Shadows */}
        <Suspense
          fallback={
            <StudioBandFallback
              label={locale === 'vi' ? 'Đang tải Bản Vẽ CAD & Nội Thất...' : 'Loading Villa CAD & Staging Studio...'}
            />
          }
        >
          <VillaFloorplanStudio
            locale={locale}
            currency={currency}
            selectedVillaCode={selectedVillaCode}
            ambiancePreset={ambiancePreset}
            activeRoomId={activeCadRoomId}
            measurementPins={measurementPins}
            timeOfDayHours={timeOfDayHours}
            season={season}
            onChangeAmbiance={setAmbiancePreset}
            onSelectRoom={setActiveCadRoomId}
            onAddMeasurementPin={(pin) => setMeasurementPins((prev) => [...prev.slice(-4), pin])}
            onClearMeasurements={() => setMeasurementPins([])}
            onChangeSeason={setSeason}
            onLaunch3dCutaway={() => {
              setCutawayActive(true);
              setCameraMode('cutaway');
              handleJumpToSection('sanctuary');
            }}
          />
        </Suspense>

        {/* STUDIO 03: Private Terrace POV + Microclimate / Tide / Wave & Acoustic Telemetry */}
        <Suspense
          fallback={
            <StudioBandFallback
              label={locale === 'vi' ? 'Đang tải Trạm Vi Khí Hậu & Thủy Triều...' : 'Loading Coastal Tide & Microclimate Lab...'}
            />
          }
        >
          <TerraceMicroclimateLab
            locale={locale}
            selectedVillaCode={selectedVillaCode}
            timeOfDayHours={timeOfDayHours}
            season={season}
            seaBreeze={seaBreeze}
            showSightlineLasers={showSightlineLasers}
            activeLandmarkId={activeLandmarkId}
            onToggleSightlines={setShowSightlineLasers}
            onSelectLandmark={setActiveLandmarkId}
            onChangeSeaBreeze={setSeaBreeze}
            onChangeTime={setTimeOfDayHours}
            onEnterTerracePov={() => {
              setCutawayActive(false);
              setCameraMode('terrace-pov');
              handleJumpToSection('sanctuary');
            }}
          />
        </Suspense>

        {/* STUDIO 04: Dynamic Multi-Season ADR, 4-Currency Taxes, Bespoke Itinerary & Branded A4 Dossier */}
        <Suspense
          fallback={
            <StudioBandFallback
              label={locale === 'vi' ? 'Đang tải Công Cụ Báo Giá & Hành Trình...' : 'Loading Tariff & Itinerary Studio...'}
            />
          }
        >
          <TariffItineraryStudio
            locale={locale}
            currency={currency}
            selectedVillaCode={selectedVillaCode}
            ambiancePreset={ambiancePreset}
            checkIn={checkIn}
            checkOut={checkOut}
            adults={adults}
            childrenCount={childrenCount}
            selectedAddOnIds={selectedAddOnIds}
            promoCode={promoCode}
            guestName={guestName}
            guestEmail={guestEmail}
            onCurrencyChange={setCurrency}
            onDatesChange={(nextIn, nextOut) => {
              setCheckIn(nextIn);
              setCheckOut(nextOut > nextIn ? nextOut : addDaysIso(nextIn, 3));
            }}
            onOccupancyChange={(a, c) => {
              setAdults(a);
              setChildrenCount(c);
            }}
            onToggleAddOn={(id) =>
              setSelectedAddOnIds((prev) =>
                prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
              )
            }
            onPromoChange={setPromoCode}
            onGuestChange={(patch) => {
              if (patch.guestName !== undefined) setGuestName(patch.guestName);
              if (patch.guestEmail !== undefined) setGuestEmail(patch.guestEmail);
            }}
            onOpenHoldModal={setHoldModalVillaCode}
            onPrintDossier={() => handlePrintDossier(null)}
            onExportJson={handleExportJsonDossier}
            onExportMarkdown={handleExportMarkdownDossier}
          />
        </Suspense>

        {/* Institutional 30-Day RevPAR & Direct-vs-OTA Yield Optimizer */}
        <Suspense
          fallback={
            <StudioBandFallback
              label={locale === 'vi' ? 'Đang tải Phòng Doanh Thu RevPAR...' : 'Loading RevPAR Yield Studio...'}
            />
          }
        >
          <YieldRevenueStudio
            locale={locale}
            currency={legacyCurrency}
            startIso={todayIso}
            selectedVillaId={selectedVilla.categoryId}
          />
        </Suspense>
      </main>

      <Footer locale={locale} />

      {shortcutHelpOpen && (
        <StudioShortcutLegend
          locale={locale}
          open={shortcutHelpOpen}
          onToggle={() => setShortcutHelpOpen((prev) => !prev)}
          onClose={() => setShortcutHelpOpen(false)}
          items={SHORTCUT_ITEMS}
        />
      )}

      {/* STUDIO 05: 3-Villa Side-by-Side Comparator Slide-Over Drawer */}
      {compareDrawerOpen && (
        <Suspense fallback={null}>
          <VillaComparisonDrawer
            open={compareDrawerOpen}
            locale={locale}
            currency={currency}
            comparisonCodes={comparisonVillaCodes}
            highlightCompareIn3D={highlightCompareIn3D}
            activeHolds={activeHolds}
            ambiancePreset={ambiancePreset}
            timeOfDayHours={timeOfDayHours}
            season={season}
            seaBreeze={seaBreeze}
            onClose={() => setCompareDrawerOpen(false)}
            onTogglePinIn3D={() => setHighlightCompareIn3D((prev) => !prev)}
            onRemoveCode={(code) =>
              setComparisonVillaCodes((prev) => prev.filter((c) => c !== code))
            }
            onSelectVilla={(code) => {
              handleSelectVilla(code);
              handleJumpToSection('sanctuary');
            }}
            onOpenHoldModal={setHoldModalVillaCode}
          />
        </Suspense>
      )}

      {/* STUDIO 06: Live 72h Suite Hold Lock Modal (HTTP 201 / 200 Replay / 409 Conflict Parity) */}
      {holdModalVillaCode && (
        <Suspense fallback={null}>
          <SuiteHoldModal
            villaCode={holdModalVillaCode}
            locale={locale}
            currency={currency}
            apiMode={apiMode}
            checkIn={checkIn}
            checkOut={checkOut}
            defaultDepositVnd={quote.depositVnd}
            defaultGuestName={guestName}
            defaultGuestEmail={guestEmail}
            onClose={() => setHoldModalVillaCode(null)}
            onSubmitHold={handleSubmitHold}
          />
        </Suspense>
      )}

      {/* Concierge Vault Slide-Over Drawer */}
      {vaultDrawerOpen && (
        <Suspense fallback={null}>
          <ConciergeVaultDrawer
            open={vaultDrawerOpen}
            locale={locale}
            currency={legacyCurrency}
            checkIn={checkIn}
            stayNights={Math.max(2, quote.nights || 3)}
            reservations={reservations}
            itinerarySlots={itinerarySlots}
            quote={quote}
            onClose={() => setVaultDrawerOpen(false)}
            onOpenPass={(res) => {
              setVaultDrawerOpen(false);
              setActivePassReservation(res);
              setPrintReservation(res);
            }}
            onDownloadIcs={handleDownloadIcs}
            onPrintDossier={(res) => {
              setVaultDrawerOpen(false);
              handlePrintDossier(res);
            }}
            onExportItineraryMarkdown={handleExportMarkdownDossier}
            onJumpToReserve={() => {
              setVaultDrawerOpen(false);
              handleJumpToSection('tariff-itinerary');
            }}
          />
        </Suspense>
      )}

      {activePassReservation && (
        <Suspense fallback={null}>
          <ReservationCheckoutModal
            reservation={activePassReservation}
            locale={locale}
            currency={legacyCurrency}
            onClose={() => setActivePassReservation(null)}
            onMarkDepositPaid={(code) => void handleMarkDepositPaid(code)}
            onDownloadIcs={handleDownloadIcs}
            onPrintPdf={(res) => handlePrintDossier(res)}
          />
        </Suspense>
      )}

      {printReservation && (
        <Suspense fallback={null}>
          <PrintFolioSheet
            reservation={printReservation}
            liveItinerarySlots={itinerarySlots}
            locale={locale}
          />
        </Suspense>
      )}

      {/* Lazy-Loaded 4-File Project Documentation & Engineering Dossier Reader */}
      {docsDrawerOpen && (
        <Suspense fallback={null}>
          <ProjectDocsDrawer
            open={docsDrawerOpen}
            locale={locale}
            onClose={() => setDocsDrawerOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
}
