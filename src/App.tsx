import { useCallback, useEffect, useMemo, useState } from 'react';
import { BookingSection, type GuestDraft } from './components/BookingSection';
import { ExperiencesSection } from './components/ExperiencesSection';
import { Footer } from './components/Footer';
import { Header } from './components/Header';
import { HeroSection } from './components/HeroSection';
import { MasterplanSection } from './components/MasterplanSection';
import { PrintFolioSheet } from './components/PrintFolioSheet';
import { ReservationsSection } from './components/ReservationsSection';
import { VillasSection } from './components/VillasSection';
import { VipPassModal } from './components/VipPassModal';
import {
  addDaysIso,
  calculateBookingQuote,
  generateBookingCode,
  getTodayIsoLocal,
} from './engines/booking';
import {
  VILLAS,
  type Currency,
  type Locale,
  type ThemeMode,
  type VillaCategory,
} from './engines/catalog';
import {
  buildReservationRecord,
  generateReservationIcs,
  type SavedReservation,
} from './engines/passAndExport';
import {
  saveReservation,
  seedInitialReservationIfEmpty,
  updateReservationStatus,
} from './engines/storage';

const THEME_STORAGE_KEY = 'aurelia_theme_v1';

function getInitialTheme(): ThemeMode {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // fallback to light editorial limestone theme
  }
  return 'light';
}

export default function App() {
  const [locale, setLocale] = useState<Locale>('en');
  const [currency, setCurrency] = useState<Currency>('VND');
  const [theme, setTheme] = useState<ThemeMode>(getInitialTheme);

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
  const [blueprintModalVilla, setBlueprintModalVilla] = useState<VillaCategory | null>(null);

  // Sync theme to document root & localStorage
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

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
      }),
    [selectedVillaId, checkIn, checkOut, adults, childrenCount, selectedAddOnIds, appliedPromoCode, todayIso]
  );

  const scrollToReserve = useCallback(() => {
    const el = document.getElementById('reserve');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  const handleSelectVilla = useCallback((villaId: string, shouldScroll = false) => {
    const target = VILLAS.find((v) => v.id === villaId);
    setSelectedVillaId(villaId);
    if (target) {
      setAdults((prev) => Math.min(prev, target.maxAdults));
      setChildrenCount((prev) => Math.min(prev, Math.max(0, target.maxGuests - 1)));
    }
    if (shouldScroll) {
      scrollToReserve();
    }
  }, [scrollToReserve]);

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
  }, [quote, guest]);

  const handleDownloadIcs = useCallback(
    (reservation: SavedReservation) => {
      const icsContent = generateReservationIcs(reservation, locale);
      const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `Aurelia-Phu-Quoc-${reservation.bookingCode}.ics`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    [locale]
  );

  const handlePrintPdf = useCallback((reservation: SavedReservation) => {
    setPrintReservation(reservation);
    window.setTimeout(() => {
      window.print();
    }, 80);
  }, []);

  const handleMarkDepositPaid = useCallback(async (bookingCode: string) => {
    const updated = await updateReservationStatus(bookingCode, 'deposit_received');
    setReservations(updated);
    const refreshed = updated.find((r) => r.bookingCode === bookingCode) ?? null;
    setActivePassReservation(refreshed);
    if (refreshed) setPrintReservation(refreshed);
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
          selectedVillaId={selectedVillaId}
          checkIn={checkIn}
          checkOut={checkOut}
          adults={adults}
          childrenCount={childrenCount}
          quote={quote}
          onSelectVilla={(id) => handleSelectVilla(id, false)}
          onCheckInChange={(val) => handleDatesChange(val, checkOut)}
          onCheckOutChange={(val) => setCheckOut(val)}
          onAdultsChange={(val) => setAdults(val)}
          onJumpToReserve={scrollToReserve}
        />

        <MasterplanSection
          locale={locale}
          currency={currency}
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
          selectedAddOnIds={selectedAddOnIds}
          onToggleAddOn={handleToggleAddOn}
        />

        <BookingSection
          locale={locale}
          currency={currency}
          selectedVillaId={selectedVillaId}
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

      <PrintFolioSheet reservation={printReservation ?? activePassReservation} locale={locale} />
    </div>
  );
}
