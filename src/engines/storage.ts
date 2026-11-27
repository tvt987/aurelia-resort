import { addDaysIso, calculateBookingQuote, getTodayIsoLocal } from './booking';
import { buildReservationRecord, type ReservationStatus, type SavedReservation } from './passAndExport';

const DB_NAME = 'aurelia_resort_db';
const DB_VERSION = 1;
const STORE_NAME = 'reservations';
const LS_KEY = 'aurelia_reservations_v1';

function readFromLocalStorage(): SavedReservation[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(LS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedReservation[]) : [];
  } catch {
    return [];
  }
}

function writeToLocalStorage(items: SavedReservation[]): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(LS_KEY, JSON.stringify(items));
  } catch {
    // Ignore quota errors in restricted browsing modes
  }
}

function openIndexedDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') {
        resolve(null);
        return;
      }
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'bookingCode' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function sortByNewest(items: SavedReservation[]): SavedReservation[] {
  return [...items].sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
}

export async function listReservations(): Promise<SavedReservation[]> {
  const local = readFromLocalStorage();
  const db = await openIndexedDb();
  if (!db) return sortByNewest(local);

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const idbItems = Array.isArray(req.result) ? (req.result as SavedReservation[]) : [];
        db.close();
        if (idbItems.length === 0 && local.length > 0) {
          resolve(sortByNewest(local));
          return;
        }
        // Merge preferring IndexedDB while keeping any local-only records
        const map = new Map<string, SavedReservation>();
        for (const item of local) map.set(item.bookingCode, item);
        for (const item of idbItems) map.set(item.bookingCode, item);
        const merged = sortByNewest(Array.from(map.values()));
        writeToLocalStorage(merged);
        resolve(merged);
      };
      req.onerror = () => {
        db.close();
        resolve(sortByNewest(local));
      };
    } catch {
      db.close();
      resolve(sortByNewest(local));
    }
  });
}

export async function saveReservation(reservation: SavedReservation): Promise<SavedReservation[]> {
  const existing = readFromLocalStorage().filter(
    (item) => item.bookingCode !== reservation.bookingCode
  );
  const updatedLocal = sortByNewest([reservation, ...existing]);
  writeToLocalStorage(updatedLocal);

  const db = await openIndexedDb();
  if (!db) return updatedLocal;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(reservation);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });

  return listReservations();
}

export async function updateReservationStatus(
  bookingCode: string,
  status: ReservationStatus
): Promise<SavedReservation[]> {
  const all = await listReservations();
  const target = all.find((r) => r.bookingCode.toUpperCase() === bookingCode.toUpperCase());
  if (!target) return all;
  return saveReservation({ ...target, status });
}

export async function lookupReservation(query: string): Promise<SavedReservation[]> {
  const normalized = query.trim().toLowerCase();
  const all = await listReservations();
  if (!normalized) return all;
  return all.filter(
    (r) =>
      r.bookingCode.toLowerCase().includes(normalized) ||
      r.guestEmail.toLowerCase().includes(normalized) ||
      r.guestName.toLowerCase().includes(normalized)
  );
}

export async function seedInitialReservationIfEmpty(): Promise<SavedReservation[]> {
  const current = await listReservations();
  if (current.length > 0) return current;

  const today = getTodayIsoLocal();
  const checkIn = addDaysIso(today, 14);
  const checkOut = addDaysIso(today, 17);
  const quote = calculateBookingQuote({
    villaId: 'cliffside-horizon',
    checkIn,
    checkOut,
    adults: 2,
    children: 0,
    addOnIds: ['floating-breakfast', 'couples-spa'],
    promoCode: 'HONEYMOON',
    referenceTodayIso: today,
  });

  const sample = buildReservationRecord(
    'AUR-9Q2V',
    quote,
    {
      guestName: 'Nguyen Minh Anh',
      guestEmail: 'minhanh.nguyen@aurelia-guest.vn',
      guestPhone: '+84 908 412 889',
      arrivalTime: '15:00',
      specialRequests: 'Sunset rose-petal bath & sparkling mineral water on arrival.',
    },
    new Date(Date.now() - 86400000).toISOString()
  );

  return saveReservation(sample);
}
