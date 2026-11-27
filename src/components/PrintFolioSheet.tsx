import { addDaysIso, formatDisplayDate, formatMoney } from '../engines/booking';
import { CURATED_ADDONS, RESORT_GEO, VIETQR_ACCOUNT, type Locale } from '../engines/catalog';
import type { ItinerarySlot } from '../engines/itineraryEngine';
import { buildVietQrEmvPayload, type SavedReservation } from '../engines/passAndExport';
import { CheckInQrSvg, VietQrSvg } from './QrMatrixSvg';

interface PrintFolioSheetProps {
  reservation: SavedReservation | null;
  liveItinerarySlots?: ItinerarySlot[];
  locale: Locale;
}

export function PrintFolioSheet({
  reservation,
  liveItinerarySlots = [],
  locale,
}: PrintFolioSheetProps) {
  if (!reservation) return null;

  const dossierItinerary =
    reservation.itinerarySlots && reservation.itinerarySlots.length > 0
      ? reservation.itinerarySlots
      : liveItinerarySlots;

  const villaName = locale === 'vi' ? reservation.villaNameVi : reservation.villaNameEn;
  const memo = `${reservation.bookingCode} AURELIA DEPOSIT`;
  const emvPayload = buildVietQrEmvPayload({
    amountVnd: reservation.depositVnd,
    description: memo,
  });
  const addOns = reservation.addOnIds
    .map((id) => CURATED_ADDONS.find((a) => a.id === id))
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  return (
    <div className="print-only-folio mx-auto max-w-[190mm] p-2 text-[#1c1917]">
      <div className="flex items-start justify-between border-b-2 border-[#1c1917] pb-4">
        <div>
          <div className="font-display text-3xl font-bold tracking-[0.2em]">AURELIA</div>
          <div className="mt-0.5 text-[10px] tracking-[0.2em] text-[#564f47] uppercase">
            {RESORT_GEO.name} · {RESORT_GEO.address}
          </div>
          <div className="font-mono-num mt-1 text-[10px] text-[#564f47]">
            {RESORT_GEO.phone} · {RESORT_GEO.email} · {RESORT_GEO.coordText}
          </div>
        </div>
        <div className="text-right">
          <div className="text-[10px] font-semibold tracking-widest text-[#b4532a] uppercase">
            {locale === 'vi' ? 'XÁC NHẬN ĐẶT PHÒNG CHÍNH THỨC' : 'OFFICIAL RESERVATION FOLIO'}
          </div>
          <div className="font-mono-num mt-1 text-2xl font-bold">{reservation.bookingCode}</div>
          <div className="font-mono-num text-[10px] text-[#564f47]">
            {reservation.status.toUpperCase()}
          </div>
        </div>
      </div>

      {/* Guest & Residence Table */}
      <div className="mt-5 grid grid-cols-2 gap-4 border-b border-[#e2d8c7] pb-5 text-xs">
        <div>
          <div className="text-[10px] font-semibold tracking-wider text-[#7b7267] uppercase">
            {locale === 'vi' ? 'KHÁCH LƯU TRÚ' : 'PRIMARY GUEST'}
          </div>
          <div className="mt-1 text-sm font-semibold">{reservation.guestName}</div>
          <div className="text-[#564f47]">{reservation.guestEmail}</div>
          {reservation.guestPhone && (
            <div className="font-mono-num text-[#564f47]">{reservation.guestPhone}</div>
          )}
        </div>
        <div>
          <div className="text-[10px] font-semibold tracking-wider text-[#7b7267] uppercase">
            {locale === 'vi' ? 'CHI TIẾT LƯU TRÚ' : 'RESIDENCE & DATES'}
          </div>
          <div className="mt-1 text-sm font-semibold">
            {reservation.villaCode} · {villaName}
          </div>
          <div className="font-mono-num text-[#564f47]">
            {formatDisplayDate(reservation.checkIn, locale)} →{' '}
            {formatDisplayDate(reservation.checkOut, locale)} ({reservation.nights}N)
          </div>
          <div className="font-mono-num text-[#564f47]">
            {reservation.adults} Adults, {reservation.children} Children · Arrival{' '}
            {reservation.arrivalTime}
          </div>
        </div>
      </div>

      {/* Financial Summary */}
      <table className="mt-5 w-full border-collapse text-xs">
        <thead>
          <tr className="border-b border-[#1c1917] text-left text-[10px] tracking-wider uppercase">
            <th className="py-2">{locale === 'vi' ? 'Hạng Mục' : 'Folio Item'}</th>
            <th className="py-2 text-right">{locale === 'vi' ? 'Thành Tiền (VNĐ)' : 'Amount (VND)'}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#e2d8c7]">
          <tr>
            <td className="py-2">
              {villaName} ({reservation.nights}N)
              {reservation.promoCode ? ` · Promo ${reservation.promoCode}` : ''}
            </td>
            <td className="font-mono-num py-2 text-right font-medium">
              {formatMoney(reservation.roomNetSubtotalVnd, 'VND', locale)}
            </td>
          </tr>
          {addOns.length > 0 && (
            <tr>
              <td className="py-2">
                {locale === 'vi' ? 'Trải nghiệm kèm theo' : 'Curated Experiences'}:{' '}
                {addOns.map((a) => a.name[locale]).join(', ')}
              </td>
              <td className="font-mono-num py-2 text-right font-medium">
                {formatMoney(reservation.addOnsSubtotalVnd, 'VND', locale)}
              </td>
            </tr>
          )}
          <tr>
            <td className="py-2">5% Resort Service Charge</td>
            <td className="font-mono-num py-2 text-right">
              {formatMoney(reservation.serviceChargeVnd, 'VND', locale)}
            </td>
          </tr>
          <tr>
            <td className="py-2">10% Vietnam VAT</td>
            <td className="font-mono-num py-2 text-right">
              {formatMoney(reservation.vatVnd, 'VND', locale)}
            </td>
          </tr>
          <tr className="border-t-2 border-[#1c1917] text-sm font-bold">
            <td className="py-2.5">
              {locale === 'vi' ? 'Tổng Thanh Toán Đã Gồm Thuế Phí' : 'Grand Total (Tax Inclusive)'}
            </td>
            <td className="font-mono-num py-2.5 text-right">
              {formatMoney(reservation.grandTotalVnd, 'VND', locale)} (~$
              {Math.round(reservation.grandTotalUsd)} USD)
            </td>
          </tr>
          <tr className="bg-[#faf7f2] font-semibold text-[#b4532a]">
            <td className="px-2 py-2">
              {locale === 'vi' ? 'Đặt Cọc VietQR 30%' : '30% VIP Direct Deposit (VietQR)'}
            </td>
            <td className="font-mono-num px-2 py-2 text-right">
              {formatMoney(reservation.depositVnd, 'VND', locale)}
            </td>
          </tr>
        </tbody>
      </table>

      {/* Bespoke Private Villa Itinerary Dossier Table */}
      {dossierItinerary.length > 0 && (
        <div
          data-testid="print-folio-itinerary"
          className="mt-5 border-t border-[#e2d8c7] pt-4 text-xs"
        >
          <div className="text-[10px] font-semibold tracking-widest text-[#2c5e4f] uppercase">
            {locale === 'vi'
              ? 'LỊCH TRÌNH BIỆT THỰ RIÊNG ĐỒNG BỘ QUẢN GIA'
              : 'BESPOKE PRIVATE VILLA ITINERARY SCHEDULE'}
          </div>
          <table className="mt-2 w-full border-collapse text-[11px]">
            <thead>
              <tr className="border-b border-[#1c1917] text-left text-[10px] uppercase">
                <th className="py-1.5">{locale === 'vi' ? 'Ngày' : 'Stay Day'}</th>
                <th className="py-1.5">{locale === 'vi' ? 'Giờ' : 'Time'}</th>
                <th className="py-1.5">{locale === 'vi' ? 'Trải Nghiệm' : 'Curated Experience'}</th>
                <th className="py-1.5 text-right">{locale === 'vi' ? 'Phí Dự Kiến' : 'Tariff'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e2d8c7]">
              {dossierItinerary.map((slot) => (
                <tr key={slot.id}>
                  <td className="font-mono-num py-1.5">
                    Day {slot.dayIndex} ·{' '}
                    {formatDisplayDate(addDaysIso(reservation.checkIn, slot.dayIndex - 1), locale)}
                  </td>
                  <td className="font-mono-num py-1.5">{slot.timeLabel}</td>
                  <td className="py-1.5">
                    <span className="font-semibold">
                      {locale === 'vi' ? slot.titleVi : slot.titleEn}
                    </span>
                    {slot.notes ? ` — ${slot.notes}` : ''}
                  </td>
                  <td className="font-mono-num py-1.5 text-right">
                    {slot.priceVnd > 0
                      ? formatMoney(slot.priceVnd, 'VND', locale)
                      : locale === 'vi'
                        ? 'Đặc quyền'
                        : 'Complimentary'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Dual QR Codes for Print */}
      <div className="mt-6 grid grid-cols-2 gap-6 border-t border-[#e2d8c7] pt-5">
        <div className="flex items-center gap-3">
          <CheckInQrSvg
            payload={`${reservation.bookingCode}|${reservation.checkIn}|${reservation.villaId}`}
            className="h-24 w-24 shrink-0 border border-[#e2d8c7] p-1"
          />
          <div className="text-[11px]">
            <div className="font-semibold">VIP Express Check-In QR</div>
            <div className="mt-1 text-[#564f47]">
              Present at Phu Quoc Airport Maybach greeting or Bai Kem Arrival Pavilion.
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <VietQrSvg
            emvPayload={emvPayload}
            className="h-24 w-24 shrink-0 border border-[#e2d8c7] p-1"
          />
          <div className="text-[11px]">
            <div className="font-semibold">
              {VIETQR_ACCOUNT.bankName} · BIN {VIETQR_ACCOUNT.bankBin}
            </div>
            <div className="font-mono-num">{VIETQR_ACCOUNT.accountNumber}</div>
            <div>{VIETQR_ACCOUNT.accountName}</div>
            <div className="font-mono-num text-[#564f47]">{memo}</div>
          </div>
        </div>
      </div>
    </div>
  );
}
