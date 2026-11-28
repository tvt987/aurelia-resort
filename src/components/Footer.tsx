import { RESORT_GEO, type Locale } from '../engines/catalog';
import { getCopy } from '../i18n/copy';
import { CrestIcon, MapPinIcon } from './Icons';

interface FooterProps {
  locale: Locale;
}

export function Footer({ locale }: FooterProps) {
  const copy = getCopy(locale);

  return (
    <footer className="no-print py-12" style={{ backgroundColor: 'var(--bg-canvas)' }}>
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div
          className="grid grid-cols-1 gap-8 border-b pb-10 md:grid-cols-12"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div className="md:col-span-6">
            <div className="flex items-center gap-3">
              <CrestIcon className="h-9 w-9 text-[var(--ink-primary)]" />
              <div>
                <div className="font-display text-2xl font-semibold tracking-[0.2em] text-[var(--ink-primary)]">
                  AURELIA
                </div>
                <div className="text-[10px] font-medium tracking-[0.22em] text-[var(--ink-muted)] uppercase">
                  {copy.brandSub}
                </div>
              </div>
            </div>
            <p className="mt-4 max-w-md text-xs leading-relaxed text-[var(--ink-secondary)]">
              {copy.footer.tagline}
            </p>
            <div className="font-mono-num mt-3 inline-flex items-center gap-1.5 text-[11px] text-[var(--ink-muted)]">
              <MapPinIcon className="h-3.5 w-3.5 text-[var(--accent-terracotta)]" />
              <span>{RESORT_GEO.coordText}</span>
            </div>
          </div>

          <div className="md:col-span-3">
            <div className="text-[10px] font-semibold tracking-[0.2em] text-[var(--ink-muted)] uppercase">
              {copy.footer.concierge}
            </div>
            <div className="font-mono-num mt-3 space-y-1.5 text-xs text-[var(--ink-primary)]">
              <div>{RESORT_GEO.phone}</div>
              <div>{RESORT_GEO.email}</div>
              <div className="font-sans text-[11px] text-[var(--ink-muted)]">
                {RESORT_GEO.address}
              </div>
            </div>
          </div>

          <div className="md:col-span-3">
            <div className="text-[10px] font-semibold tracking-[0.2em] text-[var(--ink-muted)] uppercase">
              {locale === 'vi' ? 'Điều Hướng Nhanh' : 'Direct Navigation'}
            </div>
            <ul className="mt-3 space-y-2 text-xs text-[var(--ink-secondary)]">
              <li>
                <a href="#masterplan" className="hover:text-[var(--accent-terracotta)]">
                  {copy.nav.masterplan}
                </a>
              </li>
              <li>
                <a href="#villas" className="hover:text-[var(--accent-terracotta)]">
                  {copy.nav.villas}
                </a>
              </li>
              <li>
                <a href="#experiences" className="hover:text-[var(--accent-terracotta)]">
                  {copy.nav.experiences}
                </a>
              </li>
              <li>
                <a href="#yield-studio" className="hover:text-[var(--accent-terracotta)]">
                  {copy.nav.yield}
                </a>
              </li>
              <li>
                <a href="#retreats" className="hover:text-[var(--accent-terracotta)]">
                  {copy.nav.retreats}
                </a>
              </li>
              <li>
                <a href="#reserve" className="hover:text-[var(--accent-terracotta)]">
                  {copy.nav.reserve}
                </a>
              </li>
              <li>
                <a href="#reservations" className="hover:text-[var(--accent-terracotta)]">
                  {copy.nav.myPass}
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-6 flex flex-col items-start justify-between gap-2 text-[11px] text-[var(--ink-muted)] sm:flex-row sm:items-center">
          <div>{copy.footer.directNote}</div>
          <div className="font-mono-num">© 2026 Aurelia Phu Quoc Resort &amp; Villas · v5.0 3D Coastal Twin</div>
        </div>
      </div>
    </footer>
  );
}
