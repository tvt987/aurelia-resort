import { useMemo } from 'react';
import QRCode from 'qrcode';
import { generateDeterministicCheckInQr21x21 } from '../engines/passAndExport';

interface CheckInQrSvgProps {
  payload: string;
  className?: string;
}

export function CheckInQrSvg({ payload, className = 'h-36 w-36' }: CheckInQrSvgProps) {
  const matrix = useMemo(() => generateDeterministicCheckInQr21x21(payload), [payload]);
  const size = matrix.length;
  const quiet = 2;
  const viewSize = size + quiet * 2;

  return (
    <svg
      viewBox={`0 0 ${viewSize} ${viewSize}`}
      className={className}
      role="img"
      aria-label={`Express Check-In QR code for ${payload}`}
      shapeRendering="crispEdges"
    >
      <rect width={viewSize} height={viewSize} fill="#ffffff" />
      {matrix.map((row, r) =>
        row.map((dark, c) =>
          dark ? (
            <rect
              key={`${r}-${c}`}
              x={c + quiet}
              y={r + quiet}
              width={1}
              height={1}
              fill="#1c1917"
            />
          ) : null
        )
      )}
    </svg>
  );
}

interface VietQrSvgProps {
  emvPayload: string;
  className?: string;
}

export function VietQrSvg({ emvPayload, className = 'h-44 w-44' }: VietQrSvgProps) {
  const modulesData = useMemo(() => {
    const qr = QRCode.create(emvPayload, { errorCorrectionLevel: 'M' });
    const size = qr.modules.size;
    const cells: { x: number; y: number }[] = [];
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        if (qr.modules.get(x, y)) {
          cells.push({ x, y });
        }
      }
    }
    return { size, cells };
  }, [emvPayload]);

  const quiet = 3;
  const viewSize = modulesData.size + quiet * 2;

  return (
    <svg
      viewBox={`0 0 ${viewSize} ${viewSize}`}
      className={className}
      role="img"
      aria-label="Dynamic Techcombank VietQR EMVCo NAPAS 247 payment code"
      shapeRendering="crispEdges"
    >
      <rect width={viewSize} height={viewSize} fill="#ffffff" />
      {modulesData.cells.map((cell) => (
        <rect
          key={`${cell.x}-${cell.y}`}
          x={cell.x + quiet}
          y={cell.y + quiet}
          width={1}
          height={1}
          fill="#1c1917"
        />
      ))}
    </svg>
  );
}
