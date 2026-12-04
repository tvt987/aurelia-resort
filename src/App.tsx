import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import type { GuestDraft } from './components/BookingSection';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { HeroSection } from './components/HeroSection';
import {
  StudioShortcutLegend,
  type StudioShortcutItem,
} from './components/StudioShortcutLegend';
import {
  dispatchWave9StageControl,
  extractShortcutEventLike,
  resolveStudioShortcut,
} from './engines/wave9Studio';
import {
  build30DayAvailability,
  findEarliestAvailableRange,
  validateAvailabilityRange,
} from './engines/availabilityEngine';
import {
  addDaysIso,
  calculateBookingQuote,
  diffDaysIso,
  generateBookingCode,
  getTodayIsoLocal,
} from './engines/booking';
import {
  VILLAS,
  type AmbianceMode,
  type Currency,
  type Locale,
  type ThemeMode,
  type VillaCategory,
} from './engines/catalog';
import {
  addItinerarySlot,
  createDefaultItinerary,
  exportItineraryMarkdown,
  extractLinkedAddOnIds,
  getLinkedAddOnIdForTemplate,
  loadItineraryFromVault,
  moveItinerarySlotDay,
  removeItinerarySlot,
  saveItineraryToVault,
  toggleBespokeExperienceSlot,
  type ItineraryPeriod,
  type ItinerarySlot,
} from './engines/itineraryEngine';
import {
  buildReservationRecord,
  generateReservationIcs,
  type SavedReservation,
} from './engines/passAndExport';
import {
  COVE_DEFAULT_HOUR,
  buildPhuQuocCoveVillas,
  type CoveCameraPreset,
  type SeaBreezeMode,
} from './engines/phuQuocCove3dEngine';
import {
  calculateRetreatProposal,
  generateRetreatProposalMarkdown,
  recommendVillaBlocks,
  type RetreatPlannerInput,
  type RetreatProposalQuote,
} from './engines/retreatPlannerEngine';
import {
  saveReservation,
  seedInitialReservationIfEmpty,
  updateReservationStatus,
} from './engines/storage';

const EstateMasterplanMap = lazy(() => import('./components/EstateMasterplanMap'));
const YieldRevenueStudio = lazy(() => import('./components/YieldRevenueStudio'));
const MiceWeddingPlanner = lazy(() => import('./components/MiceWeddingPlanner'));
const ReservationCheckoutModal = lazy(() => import('./components/ReservationCheckoutModal'));
const ConciergeVaultDrawer = lazy(() => import('./components/ConciergeVaultDrawer'));
const VillasSection = lazy(() =>
  import('./components/VillasSection').then((m) => ({ default: m.VillasSection }))
);
const ExperiencesSection = lazy(() =>
  import('./components/ExperiencesSection').then((m) => ({ default: m.ExperiencesSection }))
);
const BookingSection = lazy(() =>
  import('./components/BookingSection').then((m) => ({ default: m.BookingSection }))
);
const ReservationsSection = lazy(() =>
  import('./components/ReservationsSection').then((m) => ({ default: m.ReservationsSection }))
);
const PrintFolioSheet = lazy(() =>
  import('./components/PrintFolioSheet').then((m) => ({ default: m.PrintFolioSheet }))
);
const PrintRetreatProposalSheet = lazy(() =>
  import('./components/PrintRetreatProposalSheet').then((m) => ({
    default: m.PrintRetreatProposalSheet,
  }))
);

const THEME_STORAGE_KEY = 'aurelia_theme_v1';
const AMBIANCE_STORAGE_KEY = 'aurelia_ambiance_v2';

function getInitialTheme(): ThemeMode {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // fallback to light editorial limestone theme
  }
  return 'light';
}

function getInitialAmbiance(): AmbianceMode {
  try {
    const saved = window.localStorage.getItem(AMBIANCE_STORAGE_KEY);
    if (saved === 'daylight' || saved === 'golden_hour' || saved === 'starlight') return saved;
  } catch {
    // fallback to golden hour
  }
  return 'golden_hour';
}

function triggerUtf8Download(filename: string, content: string, mimeType: string): void {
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

function SectionSkeleton({ label }: { label: string }) {
  return (
    <section
      className="no-print border-b py-16"
      style={{ borderColor: 'var(--border-hairline)', backgroundColor: 'var(--bg-canvas)' }}
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div
          className="surface-card rounded-2xl p-8 text-center text-xs font-medium tracking-[0.16em] text-[var(--ink-muted)] uppercase"
        >
          {label}
        </div>
      </div>
    </section>
  );
}

const AURELIA_SECTION_IDS = ['sanctuary', 'masterplan', 'villas', 'reserve'] as const;

const AURELIA_SHORTCUT_ITEMS: readonly StudioShortcutItem[] = [
  { keys: '1-4', labelEn: 'Jump Core Sections', labelVi: 'Chuyển nhanh phân khu' },
  { keys: 'Space', labelEn: 'Play / Pause 3D Cove', labelVi: 'Chạy / Tạm dừng Vịnh 3D' },
  { keys: 'R', labelEn: 'Reset 3D Camera', labelVi: 'Đặt lại góc nhìn 3D' },
  { keys: 'L', labelEn: 'Toggle EN / VI', labelVi: 'Đổi ngôn ngữ EN / VI' },
  { keys: '?', labelEn: 'Shortcut Legend', labelVi: 'Bảng phím tắt' },
];

export default function App() {
  const [locale, setLocale] = useState<Locale>('en');
  const [currency, setCurrency] = useState<Currency>('VND');
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [ambiance, setAmbiance] = useState<AmbianceMode>(getInitialAmbiance);
  const [shortcutHelpOpen, setShortcutHelpOpen] = useState<boolean>(false);

  const todayIso = useMemo(() => getTodayIsoLocal(), []);
  const [selectedVillaId, setSelectedVillaId] = useState<string>(VILLAS[0].id);
  const [coveHour, setCoveHour] = useState<number>(COVE_DEFAULT_HOUR);
  const [seaBreeze, setSeaBreeze] = useState<SeaBreezeMode>('calm');
  const [cameraPreset, setCameraPreset] = useState<CoveCameraPreset>('cove_orbit');
  const [locked3dVillaIds, setLocked3dVillaIds] = useState<string[]>([]);
  const [checkIn, setCheckIn] = useState<string>(() => addDaysIso(todayIso, 10));
  const [checkOut, setCheckOut] = useState<string>(() => addDaysIso(todayIso, 13));
  const [adults, setAdults] = useState<number>(2);
  const [childrenCount, setChildrenCount] = useState<number>(0);

  // Concierge Day-by-Day Itinerary (persisted in localStorage Guest Vault)
  const [itinerarySlots, setItinerarySlots] = useState<ItinerarySlot[]>(() =>
    loadItineraryFromVault()
  );

  // Start selected add-ons synced with floating-breakfast so toggling bespoke itinerary pills produces an immediate visible quote delta
  const [selectedAddOnIds, setSelectedAddOnIds] = useState<string[]>(['floating-breakfast']);
  const [appliedPromoCode, setAppliedPromoCode] = useState<string>('AURELIA15');
  const [guest, setGuest] = useState<GuestDraft>({
    guestName: '',
    guestEmail: '',
    guestPhone: '',
    arrivalTime: '14:00',
    specialRequests: '',
  });

  const [reservations, setReservations] = useState<SavedReservation[]>([]);
  const [activePassReservation, setActivePassReservation] = useState<SavedReservation | null>(null);
  const [vaultDrawerOpen, setVaultDrawerOpen] = useState<boolean>(false);
  const [printReservation, setPrintReservation] = useState<SavedReservation | null>(null);
  const [printRetreatProposal, setPrintRetreatProposal] = useState<RetreatProposalQuote | null>(null);
  const [printMode, setPrintMode] = useState<'reservation' | 'retreat'>('reservation');
  const [blueprintModalVilla, setBlueprintModalVilla] = useState<VillaCategory | null>(null);

  // Multi-Villa Group, Wedding & Corporate MICE Retreat Planner
  const [retreatInput, setRetreatInput] = useState<RetreatPlannerInput>(() => ({
    eventType: 'corporate_mice',
    organizationOrCouple: 'Horizon Global Executive Summit 2026',
    eventDateIso: addDaysIso(todayIso, 42),
    nights: 3,
    guestCount: 48,
    villaBlocks: recommendVillaBlocks(48),
    modules: {
      galaBeachfrontDinner: true,
      privateCatamaranCharter: true,
      helipadTransfer: false,
      wellnessRetreat: true,
    },
  }));

  const retreatProposal = useMemo(
    () => calculateRetreatProposal(retreatInput),
    [retreatInput]
  );

  // Sync theme to document root & localStorage
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  // Sync ambiance to localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(AMBIANCE_STORAGE_KEY, ambiance);
    } catch {
      // ignore storage errors
    }
  }, [ambiance]);

  // Persist concierge itinerary in Guest Vault
  useEffect(() => {
    saveItineraryToVault(itinerarySlots);
  }, [itinerarySlots]);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const action = resolveStudioShortcut(
        extractShortcutEventLike(e),
        AURELIA_SECTION_IDS.length,
        shortcutHelpOpen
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
        const targetId = AURELIA_SECTION_IDS[action.index - 1];
        if (targetId) {
          document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [shortcutHelpOpen]);

  // Seed initial demo reservation AUR-9Q2V on first visit
  useEffect(() => {
    let active = true;
    void seedInitialReservationIfEmpty().then((list) => {
      if (active) setReservations(list);
    });
    return () => {
      active = false;
    };
  }, []);

  // Live 30-day availability & dynamic yield heatmap for selected villa
  const availability = useMemo(
    () => build30DayAvailability(selectedVillaId, todayIso, reservations),
    [selectedVillaId, todayIso, reservations]
  );

  // Booking quote directly fed by 30-day dynamic yield rates, sold-out guards & synced itinerary add-ons
  const quote = useMemo(
    () =>
      calculateBookingQuote({
        villaId: selectedVillaId,
        checkIn,
        checkOut,
        adults,
        children: childrenCount,
        addOnIds: selectedAddOnIds,
        promoCode: appliedPromoCode,
        referenceTodayIso: todayIso,
        customNightRates: availability.rateMap,
        soldOutDates: availability.soldOutDates,
      }),
    [
      selectedVillaId,
      checkIn,
      checkOut,
      adults,
      childrenCount,
      selectedAddOnIds,
      appliedPromoCode,
      todayIso,
      availability.rateMap,
      availability.soldOutDates,
    ]
  );

  const scrollToReserve = useCallback(() => {
    const el = document.getElementById('reserve');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const handleSelectVilla = useCallback(
    (villaId: string, shouldScroll = false) => {
      const target = VILLAS.find((v) => v.id === villaId);
      setSelectedVillaId(villaId);
      if (target) {
        setAdults((prev) => Math.min(prev, target.maxAdults));
        setChildrenCount((prev) => Math.min(prev, Math.max(0, target.maxGuests - 1)));
      }
      const nextWindow = build30DayAvailability(villaId, todayIso, reservations);
      const check = validateAvailabilityRange(nextWindow, checkIn, checkOut);
      if (!check.valid) {
        const stayLen = Math.max(2, Math.min(5, diffDaysIso(checkIn, checkOut) || 3));
        const openRange = findEarliestAvailableRange(nextWindow, stayLen, 9);
        if (openRange) {
          setCheckIn(openRange.checkIn);
          setCheckOut(openRange.checkOut);
        }
      }
      if (shouldScroll) {
        scrollToReserve();
      }
    },
    [scrollToReserve, todayIso, reservations, checkIn, checkOut]
  );

  const handleDatesChange = useCallback((nextCheckIn: string, nextCheckOut: string) => {
    setCheckIn(nextCheckIn);
    if (nextCheckOut <= nextCheckIn) {
      setCheckOut(addDaysIso(nextCheckIn, 2));
    } else {
      setCheckOut(nextCheckOut);
    }
  }, []);

  const handleToggleAddOn = useCallback((addOnId: string) => {
    setSelectedAddOnIds((prev) =>
      prev.includes(addOnId) ? prev.filter((id) => id !== addOnId) : [...prev, addOnId]
    );
  }, []);

  const handleGuestChange = useCallback((patch: Partial<GuestDraft>) => {
    setGuest((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleConfirmReservation = useCallback(async () => {
    if (!quote.valid) return;
    const code = generateBookingCode();
    const record = buildReservationRecord(code, quote, guest, new Date().toISOString(), itinerarySlots);
    const updated = await saveReservation(record);
    setReservations(updated);
    setActivePassReservation(record);
    setPrintReservation(record);
    setPrintMode('reservation');
  }, [quote, guest, itinerarySlots]);

  const handleDownloadIcs = useCallback(
    (reservation: SavedReservation) => {
      const icsContent = generateReservationIcs(reservation, locale);
      triggerUtf8Download(
        `Aurelia-Phu-Quoc-${reservation.bookingCode}.ics`,
        icsContent,
        'text/calendar;charset=utf-8'
      );
    },
    [locale]
  );

  const handlePrintPdf = useCallback(
    (reservation: SavedReservation | null) => {
      const targetRecord =
        reservation ??
        buildReservationRecord(
          'AUR-DRAFT',
          quote,
          {
            guestName: guest.guestName.trim() || 'Aurelia VIP Guest',
            guestEmail: guest.guestEmail.trim() || 'concierge@aureliaphuquoc.vn',
            guestPhone: guest.guestPhone,
            arrivalTime: guest.arrivalTime,
            specialRequests: guest.specialRequests,
          },
          new Date().toISOString(),
          itinerarySlots
        );
      setPrintMode('reservation');
      setPrintReservation(targetRecord);
      window.setTimeout(() => {
        window.print();
      }, 80);
    },
    [quote, guest, itinerarySlots]
  );

  const handleExportRetreatMarkdown = useCallback(
    (proposal: RetreatProposalQuote) => {
      const markdown = generateRetreatProposalMarkdown(proposal, locale);
      triggerUtf8Download(
        `Aurelia-Phu-Quoc-Proposal-${proposal.proposalCode}.md`,
        markdown,
        'text/markdown;charset=utf-8'
      );
    },
    [locale]
  );

  const handlePrintRetreatProposal = useCallback((proposal: RetreatProposalQuote) => {
    setPrintMode('retreat');
    setPrintRetreatProposal(proposal);
    window.setTimeout(() => {
      window.print();
    }, 80);
  }, []);

  const handleAddItinerarySlot = useCallback(
    (params: { dayIndex: number; period: ItineraryPeriod; templateId: string; notes: string }) => {
      setItinerarySlots((prev) => addItinerarySlot(prev, params));
      const linkedAddOn = getLinkedAddOnIdForTemplate(params.templateId);
      if (linkedAddOn) {
        setSelectedAddOnIds((prev) =>
          prev.includes(linkedAddOn) ? prev : [...prev, linkedAddOn]
        );
      }
    },
    []
  );

  const handleRemoveItinerarySlot = useCallback((slotId: string) => {
    setItinerarySlots((prev) => {
      const target = prev.find((s) => s.id === slotId);
      const next = removeItinerarySlot(prev, slotId);
      if (target) {
        const linked = getLinkedAddOnIdForTemplate(target.templateId);
        if (linked && !extractLinkedAddOnIds(next).includes(linked)) {
          setSelectedAddOnIds((curr) => curr.filter((id) => id !== linked));
        }
      }
      return next;
    });
  }, []);

  const handleMoveItinerarySlotDay = useCallback(
    (slotId: string, targetDayIndex: number) => {
      const maxDays = Math.max(3, Math.min(7, (quote.nights || 3) + 1));
      setItinerarySlots((prev) => moveItinerarySlotDay(prev, slotId, targetDayIndex, maxDays));
    },
    [quote.nights]
  );

  const handleToggleBespokeExperience = useCallback(
    (templateId: string, defaultDayIndex: number) => {
      const maxDays = Math.max(3, Math.min(7, (quote.nights || 3) + 1));
      const linked = getLinkedAddOnIdForTemplate(templateId);
      const alreadyInTimeline = itinerarySlots.some((s) => s.templateId === templateId);
      const alreadyInQuote = linked ? selectedAddOnIds.includes(linked) : false;

      if (alreadyInTimeline && alreadyInQuote) {
        // Turn off in both timeline and booking quote
        setItinerarySlots((prev) => prev.filter((s) => s.templateId !== templateId));
        if (linked) {
          setSelectedAddOnIds((prev) => prev.filter((id) => id !== linked));
        }
      } else {
        // Activate in both timeline and booking quote
        if (!alreadyInTimeline) {
          const toggled = toggleBespokeExperienceSlot(
            itinerarySlots,
            templateId,
            defaultDayIndex,
            maxDays
          );
          setItinerarySlots(toggled.slots);
        }
        if (linked && !alreadyInQuote) {
          setSelectedAddOnIds((prev) => [...prev, linked]);
        }
      }
    },
    [itinerarySlots, selectedAddOnIds, quote.nights]
  );

  const handleResetItinerarySample = useCallback(() => {
    setItinerarySlots(createDefaultItinerary());
  }, []);

  const handleExportItineraryMarkdown = useCallback(() => {
    const md = exportItineraryMarkdown(itinerarySlots, checkIn, guest.guestName, locale);
    triggerUtf8Download(
      `Aurelia-Concierge-Itinerary-${checkIn}.md`,
      md,
      'text/markdown;charset=utf-8'
    );
  }, [itinerarySlots, checkIn, guest.guestName, locale]);

  const handleMarkDepositPaid = useCallback(async (bookingCode: string) => {
    const updated = await updateReservationStatus(bookingCode, 'deposit_received');
    setReservations(updated);
    const refreshed = updated.find((r) => r.bookingCode === bookingCode) ?? null;
    setActivePassReservation(refreshed);
    if (refreshed) {
      setPrintReservation(refreshed);
      setPrintMode('reservation');
    }
  }, []);

  const handleCancelReservation = useCallback(async (bookingCode: string) => {
    const updated = await updateReservationStatus(bookingCode, 'cancelled');
    setReservations(updated);
    setActivePassReservation((prev) =>
      prev && prev.bookingCode === bookingCode
        ? updated.find((r) => r.bookingCode === bookingCode) ?? null
        : prev
    );
  }, []);

  const activeReservationCount = reservations.filter((r) => r.status !== 'cancelled').length;

  const villas3d = useMemo(
    () =>
      buildPhuQuocCoveVillas({
        reservations,
        lockedVillaIds: locked3dVillaIds,
        rateOverridesVnd: quote.valid
          ? { [selectedVillaId]: quote.averageNightlyVnd }
          : undefined,
      }),
    [reservations, locked3dVillaIds, quote.valid, quote.averageNightlyVnd, selectedVillaId]
  );

  const handleCoveHourChange = useCallback((nextHour: number) => {
    setCoveHour(nextHour);
    if (nextHour < 16.5) {
      setAmbiance('daylight');
    } else if (nextHour < 18.5) {
      setAmbiance('golden_hour');
    } else {
      setAmbiance('starlight');
    }
  }, []);

  const handleReserveVillaLock = useCallback(
    (villaId: string) => {
      setLocked3dVillaIds((prev) => (prev.includes(villaId) ? prev : [...prev, villaId]));
      handleSelectVilla(villaId, true);
    },
    [handleSelectVilla]
  );

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <Header
        locale={locale}
        currency={currency}
        theme={theme}
        reservationCount={activeReservationCount}
        itineraryCount={itinerarySlots.length}
        onLocaleChange={setLocale}
        onCurrencyChange={setCurrency}
        onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
        onOpenVaultDrawer={() => setVaultDrawerOpen(true)}
      />

      <main>
        <HeroSection
          locale={locale}
          currency={currency}
          villas3d={villas3d}
          selectedVillaId={selectedVillaId}
          coveHour={coveHour}
          seaBreeze={seaBreeze}
          cameraPreset={cameraPreset}
          checkIn={checkIn}
          checkOut={checkOut}
          adults={adults}
          childrenCount={childrenCount}
          quote={quote}
          onCoveHourChange={handleCoveHourChange}
          onSeaBreezeChange={setSeaBreeze}
          onCameraPresetChange={setCameraPreset}
          onSelectVilla={(id) => handleSelectVilla(id, false)}
          onReserveVillaLock={handleReserveVillaLock}
          onCheckInChange={(val) => handleDatesChange(val, checkOut)}
          onCheckOutChange={(val) => setCheckOut(val)}
          onAdultsChange={(val) => setAdults(val)}
          onJumpToReserve={scrollToReserve}
        />

        {/* Lazy-loaded Interactive Beachfront Estate Masterplan SVG & Golden-Hour Sun Scrubber */}
        <Suspense
          fallback={
            <SectionSkeleton
              label={
                locale === 'vi'
                  ? 'Đang tải Bản Đồ Tương Tác Toàn Khu Bãi Kem...'
                  : 'Loading Interactive Bai Kem Estate Masterplan...'
              }
            />
          }
        >
          <EstateMasterplanMap
            locale={locale}
            currency={currency}
            ambiance={ambiance}
            selectedVillaId={selectedVillaId}
            selectedAddOnIds={selectedAddOnIds}
            reservations={reservations}
            referenceDateIso={checkIn}
            onSelectVillaForBooking={(id) => handleSelectVilla(id, true)}
            onToggleAddOn={handleToggleAddOn}
            onInspectBlueprint={(villa) => setBlueprintModalVilla(villa)}
          />
        </Suspense>

        <Suspense
          fallback={
            <SectionSkeleton
              label={locale === 'vi' ? 'Đang tải Bộ Sưu Tập Biệt Thự...' : 'Loading Signature Residences...'}
            />
          }
        >
          <VillasSection
            locale={locale}
            currency={currency}
            checkIn={checkIn}
            checkOut={checkOut}
            selectedVillaId={selectedVillaId}
            blueprintModalVilla={blueprintModalVilla}
            onSelectVilla={(id) => handleSelectVilla(id, true)}
            onOpenBlueprintModal={setBlueprintModalVilla}
          />
        </Suspense>

        <Suspense
          fallback={
            <SectionSkeleton
              label={locale === 'vi' ? 'Đang tải Hành Trình Trải Nghiệm...' : 'Loading Coastal Rituals & Itinerary...'}
            />
          }
        >
          <ExperiencesSection
            locale={locale}
            currency={currency}
            checkIn={checkIn}
            stayNights={Math.max(2, quote.nights || 3)}
            selectedAddOnIds={selectedAddOnIds}
            quoteGrandTotalVnd={quote.grandTotalVnd}
            itinerarySlots={itinerarySlots}
            onToggleAddOn={handleToggleAddOn}
            onAddItinerarySlot={handleAddItinerarySlot}
            onRemoveItinerarySlot={handleRemoveItinerarySlot}
            onMoveItinerarySlotDay={handleMoveItinerarySlotDay}
            onToggleBespokeExperience={handleToggleBespokeExperience}
            onResetItinerarySample={handleResetItinerarySample}
            onExportItineraryMarkdown={handleExportItineraryMarkdown}
            onPrintDossier={() => handlePrintPdf(reservations[0] ?? null)}
          />
        </Suspense>

        {/* Lazy-loaded Dynamic RevPAR & Direct-vs-OTA Yield Studio */}
        <Suspense
          fallback={
            <SectionSkeleton
              label={
                locale === 'vi'
                  ? 'Đang tải Phòng Quản Trị Doanh Thu RevPAR...'
                  : 'Loading RevPAR Yield Studio...'
              }
            />
          }
        >
          <YieldRevenueStudio
            locale={locale}
            currency={currency}
            startIso={todayIso}
            selectedVillaId={selectedVillaId}
          />
        </Suspense>

        {/* Lazy-loaded Multi-Villa MICE & Wedding Retreat Planner */}
        <Suspense
          fallback={
            <SectionSkeleton
              label={
                locale === 'vi'
                  ? 'Đang tải Hệ Thống Hoạch Định Sự Kiện MICE & Tiệc Cưới...'
                  : 'Loading MICE & Wedding Retreat Planner...'
              }
            />
          }
        >
          <MiceWeddingPlanner
            locale={locale}
            currency={currency}
            plannerInput={retreatInput}
            proposal={retreatProposal}
            onChangeInput={(patch) => setRetreatInput((prev) => ({ ...prev, ...patch }))}
            onExportMarkdown={handleExportRetreatMarkdown}
            onPrintA4Proposal={handlePrintRetreatProposal}
          />
        </Suspense>

        <Suspense
          fallback={
            <SectionSkeleton
              label={locale === 'vi' ? 'Đang tải Công Cụ Đặt Biệt Thự Trực Tiếp...' : 'Loading Direct Reservation Engine...'}
            />
          }
        >
          <BookingSection
            locale={locale}
            currency={currency}
            selectedVillaId={selectedVillaId}
            availability={availability}
            checkIn={checkIn}
            checkOut={checkOut}
            adults={adults}
            childrenCount={childrenCount}
            selectedAddOnIds={selectedAddOnIds}
            appliedPromoCode={appliedPromoCode}
            guest={guest}
            quote={quote}
            onSelectVilla={(id) => handleSelectVilla(id, false)}
            onDatesChange={handleDatesChange}
            onOccupancyChange={(nextAdults, nextChildren) => {
              setAdults(nextAdults);
              setChildrenCount(nextChildren);
            }}
            onToggleAddOn={handleToggleAddOn}
            onPromoChange={setAppliedPromoCode}
            onGuestChange={handleGuestChange}
            onConfirmReservation={() => void handleConfirmReservation()}
          />
        </Suspense>

        <Suspense fallback={null}>
          <ReservationsSection
            locale={locale}
            currency={currency}
            reservations={reservations}
            onOpenPass={(res) => {
              setActivePassReservation(res);
              setPrintReservation(res);
              setPrintMode('reservation');
            }}
            onDownloadIcs={handleDownloadIcs}
            onCancelReservation={(code) => void handleCancelReservation(code)}
          />
        </Suspense>
      </main>

      <Footer locale={locale} />

      <StudioShortcutLegend
        locale={locale}
        open={shortcutHelpOpen}
        onToggle={() => setShortcutHelpOpen((prev) => !prev)}
        onClose={() => setShortcutHelpOpen(false)}
        items={AURELIA_SHORTCUT_ITEMS}
      />

      {/* Lazy-loaded Reservation Checkout & VIP Pass Modal */}
      {activePassReservation && (
        <Suspense fallback={null}>
          <ReservationCheckoutModal
            reservation={activePassReservation}
            locale={locale}
            currency={currency}
            onClose={() => setActivePassReservation(null)}
            onDownloadIcs={handleDownloadIcs}
            onPrintPdf={handlePrintPdf}
            onMarkDepositPaid={(code) => void handleMarkDepositPaid(code)}
          />
        </Suspense>
      )}

      {/* Lazy-loaded Concierge Guest Vault Drawer */}
      {vaultDrawerOpen && (
        <Suspense fallback={null}>
          <ConciergeVaultDrawer
            open={vaultDrawerOpen}
            locale={locale}
            currency={currency}
            checkIn={checkIn}
            stayNights={Math.max(2, quote.nights || 3)}
            reservations={reservations}
            itinerarySlots={itinerarySlots}
            quote={quote}
            onClose={() => setVaultDrawerOpen(false)}
            onOpenPass={(res) => {
              setActivePassReservation(res);
              setPrintReservation(res);
              setPrintMode('reservation');
            }}
            onDownloadIcs={handleDownloadIcs}
            onPrintDossier={handlePrintPdf}
            onExportItineraryMarkdown={handleExportItineraryMarkdown}
            onJumpToReserve={scrollToReserve}
          />
        </Suspense>
      )}

      <Suspense fallback={null}>
        {printMode === 'retreat' ? (
          <PrintRetreatProposalSheet
            proposal={printRetreatProposal ?? retreatProposal}
            locale={locale}
          />
        ) : (
          <PrintFolioSheet
            reservation={printReservation ?? activePassReservation ?? reservations[0] ?? null}
            liveItinerarySlots={itinerarySlots}
            locale={locale}
          />
        )}
      </Suspense>
    </div>
  );
}
