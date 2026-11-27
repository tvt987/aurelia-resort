import { useCallback, useEffect, useMemo, useState } from 'react';
import { BookingSection, type GuestDraft } from './components/BookingSection';
import { ExperiencesSection } from './components/ExperiencesSection';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { HeroSection } from './components/HeroSection';
import { MasterplanSection } from './components/MasterplanSection';
import { PrintFolioSheet } from './components/PrintFolioSheet';
import { PrintRetreatProposalSheet } from './components/PrintRetreatProposalSheet';
import { ReservationsSection } from './components/ReservationsSection';
import { RetreatPlannerSection } from './components/RetreatPlannerSection';
import { VillasSection } from './components/VillasSection';
import { VipPassModal } from './components/VipPassModal';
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
  loadItineraryFromVault,
  removeItinerarySlot,
  saveItineraryToVault,
  type ItineraryPeriod,
  type ItinerarySlot,
} from './engines/itineraryEngine';
import {
  buildReservationRecord,
  generateReservationIcs,
  type SavedReservation,
} from './engines/passAndExport';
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

export default function App() {
  const [locale, setLocale] = useState<Locale>('en');
  const [currency, setCurrency] = useState<Currency>('VND');
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);
  const [ambiance, setAmbiance] = useState<AmbianceMode>(getInitialAmbiance);

  const todayIso = useMemo(() => getTodayIsoLocal(), []);
  const [selectedVillaId, setSelectedVillaId] = useState<string>(VILLAS[0].id);
  const [checkIn, setCheckIn] = useState<string>(() => addDaysIso(todayIso, 10));
  const [checkOut, setCheckOut] = useState<string>(() => addDaysIso(todayIso, 13));
  const [adults, setAdults] = useState<number>(2);
  const [childrenCount, setChildrenCount] = useState<number>(0);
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
  const [printReservation, setPrintReservation] = useState<SavedReservation | null>(null);
  const [printRetreatProposal, setPrintRetreatProposal] = useState<RetreatProposalQuote | null>(null);
  const [printMode, setPrintMode] = useState<'reservation' | 'retreat'>('reservation');
  const [blueprintModalVilla, setBlueprintModalVilla] = useState<VillaCategory | null>(null);

  // Concierge Day-by-Day Itinerary (persisted in localStorage Guest Vault)
  const [itinerarySlots, setItinerarySlots] = useState<ItinerarySlot[]>(() =>
    loadItineraryFromVault()
  );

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

  // Booking quote directly fed by 30-day dynamic yield rates & sold-out inventory guards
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
      // If current stay dates conflict with the new villa's sold-out inventory, shift cleanly to earliest open dates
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
    const record = buildReservationRecord(code, quote, guest);
    const updated = await saveReservation(record);
    setReservations(updated);
    setActivePassReservation(record);
    setPrintReservation(record);
    setPrintMode('reservation');
  }, [quote, guest]);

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

  const handlePrintPdf = useCallback((reservation: SavedReservation) => {
    setPrintMode('reservation');
    setPrintReservation(reservation);
    window.setTimeout(() => {
      window.print();
    }, 80);
  }, []);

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
    },
    []
  );

  const handleRemoveItinerarySlot = useCallback((slotId: string) => {
    setItinerarySlots((prev) => removeItinerarySlot(prev, slotId));
  }, []);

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

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <Header
        locale={locale}
        currency={currency}
        theme={theme}
        reservationCount={reservations.filter((r) => r.status !== 'cancelled').length}
        onLocaleChange={setLocale}
        onCurrencyChange={setCurrency}
        onToggleTheme={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
      />

      <main>
        <HeroSection
          locale={locale}
          currency={currency}
          ambiance={ambiance}
          selectedVillaId={selectedVillaId}
          checkIn={checkIn}
          checkOut={checkOut}
          adults={adults}
          childrenCount={childrenCount}
          quote={quote}
          onAmbianceChange={setAmbiance}
          onSelectVilla={(id) => handleSelectVilla(id, false)}
          onCheckInChange={(val) => handleDatesChange(val, checkOut)}
          onCheckOutChange={(val) => setCheckOut(val)}
          onAdultsChange={(val) => setAdults(val)}
          onJumpToReserve={scrollToReserve}
        />

        <MasterplanSection
          locale={locale}
          currency={currency}
          ambiance={ambiance}
          selectedVillaId={selectedVillaId}
          selectedAddOnIds={selectedAddOnIds}
          onSelectVillaForBooking={(id) => handleSelectVilla(id, true)}
          onToggleAddOn={handleToggleAddOn}
          onInspectBlueprint={(villa) => setBlueprintModalVilla(villa)}
        />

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

        <ExperiencesSection
          locale={locale}
          currency={currency}
          checkIn={checkIn}
          stayNights={Math.max(2, quote.nights || 3)}
          selectedAddOnIds={selectedAddOnIds}
          itinerarySlots={itinerarySlots}
          onToggleAddOn={handleToggleAddOn}
          onAddItinerarySlot={handleAddItinerarySlot}
          onRemoveItinerarySlot={handleRemoveItinerarySlot}
          onResetItinerarySample={handleResetItinerarySample}
          onExportItineraryMarkdown={handleExportItineraryMarkdown}
        />

        <RetreatPlannerSection
          locale={locale}
          currency={currency}
          plannerInput={retreatInput}
          proposal={retreatProposal}
          onChangeInput={(patch) => setRetreatInput((prev) => ({ ...prev, ...patch }))}
          onExportMarkdown={handleExportRetreatMarkdown}
          onPrintA4Proposal={handlePrintRetreatProposal}
        />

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
      </main>

      <Footer locale={locale} />

      <VipPassModal
        reservation={activePassReservation}
        locale={locale}
        currency={currency}
        onClose={() => setActivePassReservation(null)}
        onDownloadIcs={handleDownloadIcs}
        onPrintPdf={handlePrintPdf}
        onMarkDepositPaid={(code) => void handleMarkDepositPaid(code)}
      />

      {printMode === 'retreat' ? (
        <PrintRetreatProposalSheet proposal={printRetreatProposal ?? retreatProposal} locale={locale} />
      ) : (
        <PrintFolioSheet reservation={printReservation ?? activePassReservation} locale={locale} />
      )}
    </div>
  );
}
