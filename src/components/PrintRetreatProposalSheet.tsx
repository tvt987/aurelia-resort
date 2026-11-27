import { formatDisplayDate, formatMoney } from '../engines/booking';
import { RESORT_GEO, VIETQR_ACCOUNT, type Locale } from '../engines/catalog';
import { buildVietQrEmvPayload } from '../engines/passAndExport';
import { getEventTypeLabel, type RetreatProposalQuote } from '../engines/retreatPlannerEngine';
import { VietQrSvg } from './QrMatrixSvg';

interface PrintRetreatProposalSheetProps {
  proposal: RetreatProposalQuote | null;
  locale: Locale;
}

export function PrintRetreatProposalSheet({
  proposal,
  locale,
}: PrintRetreatProposalSheetProps) {
  if (!proposal) return null;

  const isVi = locale === 'vi';
  const memo = `${proposal.proposalCode} AURELIA EVENT`;
  const emvPayload = buildVietQrEmvPayload({
    amountVnd: proposal.deposit30Vnd,
    description: memo,
  });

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
            {isVi ? 'ĐỀ XUẤT SỰ KIỆN & B2B CHÍNH THỨC' : 'OFFICIAL B2B & EVENT PROPOSAL'}
          </div>
          <div className="font-mono-num mt-1 text-2xl font-bold">{proposal.proposalCode}</div>
          <div className="text-[10px] text-[#564f47]">
            {getEventTypeLabel(proposal.eventType, locale)}
          </div>
        </div>
      </div>

      {/* Client & Scale Metadata */}
      <div className="mt-5 grid grid-cols-2 gap-4 border-b border-[#e2d8c7] pb-4 text-xs">
        <div>
          <div className="text-[10px] font-semibold tracking-wider text-[#7b7267] uppercase">
            {isVi ? 'ĐƠN VỊ / KHÁCH HÀNG' : 'CLIENT / ORGANIZATION'}
          </div>
          <div className="mt-1 text-sm font-semibold">{proposal.organizationOrCouple}</div>
          <div className="font-mono-num text-[#564f47]">
            {proposal.guestCount} {isVi ? 'khách mời' : 'guests'} · {proposal.totalVillasAllocated}{' '}
            {isVi ? 'biệt thự' : 'villas'} ({proposal.totalBedCapacity} {isVi ? 'sức chứa' : 'capacity'})
          </div>
        </div>
        <div>
          <div className="text-[10px] font-semibold tracking-wider text-[#7b7267] uppercase">
            {isVi ? 'LỊCH TRÌNH SỰ KIỆN' : 'EVENT SCHEDULE'}
          </div>
          <div className="mt-1 text-sm font-semibold">
            {formatDisplayDate(proposal.eventDateIso, locale)} ({proposal.nights}{' '}
            {isVi ? 'đêm' : 'nights'})
          </div>
          <div className="text-[#564f47]">
            {isVi
              ? 'Hợp đồng trực tiếp — Tiết kiệm 18% hoa hồng OTA'
              : 'Direct Peninsula Contract — 18% OTA Commission Eliminated'}
          </div>
        </div>
      </div>

      {/* Itemized Table */}
      <table className="mt-5 w-full border-collapse text-xs">
        <thead>
          <tr className="border-b border-[#1c1917] text-left text-[10px] tracking-wider uppercase">
            <th className="py-2">{isVi ? 'Hạng Mục Quỹ Phòng & Sự Kiện' : 'Villa Block & Event Modules'}</th>
            <th className="py-2 text-right">{isVi ? 'Thành Tiền (VNĐ)' : 'Amount (VND)'}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-[#e2d8c7]">
          {proposal.villaLineItems.map((item) => (
            <tr key={item.key}>
              <td className="py-2">
                {item.name[locale]} ({item.units} × {item.nights}N · {item.capacity}{' '}
                {isVi ? 'khách' : 'cap.'})
              </td>
              <td className="font-mono-num py-2 text-right font-medium">
                {formatMoney(item.totalVnd, 'VND', locale)}
              </td>
            </tr>
          ))}
          {proposal.groupDiscountVnd > 0 && (
            <tr className="text-[#2c5e4f]">
              <td className="py-2">
                {isVi
                  ? `Chiết khấu bao đoàn (${proposal.groupTierDiscountPercent}%)`
                  : `Multi-Villa Group Privilege (-${proposal.groupTierDiscountPercent}%)`}
              </td>
              <td className="font-mono-num py-2 text-right font-medium">
                −{formatMoney(proposal.groupDiscountVnd, 'VND', locale)}
              </td>
            </tr>
          )}
          {proposal.moduleLineItems.map((mod) => (
            <tr key={mod.id}>
              <td className="py-2">
                {mod.name[locale]} — <span className="text-[#564f47]">{mod.formulaDetail[locale]}</span>
              </td>
              <td className="font-mono-num py-2 text-right font-medium">
                {formatMoney(mod.totalVnd, 'VND', locale)}
              </td>
            </tr>
          ))}
          <tr>
            <td className="py-2">5% Resort Service Charge</td>
            <td className="font-mono-num py-2 text-right">
              {formatMoney(proposal.serviceChargeVnd, 'VND', locale)}
            </td>
          </tr>
          <tr>
            <td className="py-2">10% Vietnam VAT</td>
            <td className="font-mono-num py-2 text-right">
              {formatMoney(proposal.vatVnd, 'VND', locale)}
            </td>
          </tr>
          <tr className="border-t-2 border-[#1c1917] text-sm font-bold">
            <td className="py-2.5">
              {isVi ? 'Tổng Hợp Đồng Trực Tiếp (Đã Gồm Thuế Phí)' : 'Direct Contract Total (Tax Inclusive)'}
            </td>
            <td className="font-mono-num py-2.5 text-right">
              {formatMoney(proposal.directTotalVnd, 'VND', locale)} (~$
              {Math.round(proposal.directTotalUsd).toLocaleString('en-US')} USD)
            </td>
          </tr>
          <tr className="bg-[#e6f0ec] font-semibold text-[#2c5e4f]">
            <td className="px-2 py-2">
              {isVi
                ? 'Tiết Kiệm 18% Hoa Hồng OTA So Với Agoda / Booking.com'
                : '18% OTA Commission Savings vs Agoda / Booking.com'}
            </td>
            <td className="font-mono-num px-2 py-2 text-right">
              +{formatMoney(proposal.otaSavingsVnd, 'VND', locale)} (~$
              {Math.round(proposal.otaSavingsUsd).toLocaleString('en-US')} USD)
            </td>
          </tr>
        </tbody>
      </table>

      {/* MBBank VietQR Retainer Footer */}
      <div className="mt-6 flex items-center justify-between gap-6 border-t border-[#e2d8c7] pt-5">
        <div className="flex items-center gap-3.5">
          <VietQrSvg
            emvPayload={emvPayload}
            className="h-24 w-24 shrink-0 border border-[#e2d8c7] p-1"
          />
          <div className="text-[11px]">
            <div className="font-semibold text-[#b4532a]">
              {isVi ? 'ĐẶT CỌC GIỮ QUỸ BIỆT THỰ 30% (VIETQR)' : '30% VILLA BLOCK RETAINER (VIETQR)'}
            </div>
            <div className="font-mono-num mt-0.5 text-sm font-bold">
              {formatMoney(proposal.deposit30Vnd, 'VND', locale)}
            </div>
            <div className="font-mono-num">
              {VIETQR_ACCOUNT.bankName} (BIN {VIETQR_ACCOUNT.bankBin}) · {VIETQR_ACCOUNT.accountNumber}
            </div>
            <div>{VIETQR_ACCOUNT.accountName}</div>
            <div className="font-mono-num text-[#564f47]">{memo}</div>
          </div>
        </div>
        <div className="text-right text-[10px] text-[#564f47]">
          <div className="font-semibold text-[#1c1917]">AURELIA MICE &amp; EVENTS DESK</div>
          <div>Valid 14 days from issuance</div>
          <div>Direct Contract Guarantee · 0% OTA Markup</div>
        </div>
      </div>
    </div>
  );
}
