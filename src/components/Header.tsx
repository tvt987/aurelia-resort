import { useState } from 'react';
import type { Currency, Locale, ThemeMode } from '../engines/catalog';
import { getCopy } from '../i18n/copy';
import { CloseIcon, CrestIcon, MenuIcon, MoonIcon, SunIcon } from './Icons';

interface HeaderProps {
  locale: Locale;
  currency: Currency;
  theme: ThemeMode;
  reservationCount: number;
  itineraryCount: number;
  onLocaleChange: (locale: Locale) => void;
  onCurrencyChange: (currency: Currency) => void;
  onToggleTheme: () => void;
  onOpenVaultDrawer: () => void;
}

export function Header({
  locale,
  currency,
  theme,
  reservationCount,
  itineraryCount,
  onLocaleChange,
  onCurrencyChange,
  onToggleTheme,
  onOpenVaultDrawer,
}: HeaderProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const copy = getCopy(locale);

  const navItems = [
    { href: '#sanctuary', label: copy.nav.sanctuary },
    { href: '#masterplan', label: copy.nav.masterplan },
    { href: '#villas', label: copy.nav.villas },
    { href: '#experiences', label: copy.nav.experiences },
    { href: '#yield-studio', label: copy.nav.yield },
    { href: '#retreats', label: copy.nav.retreats },
    { href: '#reserve', label: copy.nav.reserve },
  ];

  return (
    <header
      className="no-print sticky top-0 z-40 border-b hairline-rule backdrop-blur-md transition-colors"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--bg-canvas) 88%, transparent)',
      }}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <a
          href="#sanctuary"
          className="group flex shrink-0 items-center gap-2.5 focus:outline-none"
          aria-label="Aurelia Phu Quoc Resort & Villas"
        >
          <CrestIcon className="h-9 w-9 shrink-0 text-[var(--ink-primary)] transition-transform duration-300 group-hover:scale-105" />
          <div className="leading-tight">
            <div className="flex items-center gap-2">
              <span className="font-display text-xl font-semibold tracking-[0.18em] text-[var(--ink-primary)] sm:text-2xl">
                AURELIA
              </span>
              <span
                data-testid="version-badge"
                className="font-mono-num rounded-full border px-1.5 py-0.5 text-[9px] font-semibold tracking-[0.08em] text-[var(--accent-terracotta)]"
                style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--bg-elevated)' }}
              >
                v5.0
              </span>
            </div>
            <div className="max-w-[160px] truncate text-[9px] font-medium tracking-[0.15em] text-[var(--ink-muted)] uppercase sm:max-w-none">
              {copy.brandSub}
            </div>
          </div>
        </a>

        <nav className="hidden items-center gap-3 xl:flex xl:gap-4" aria-label="Primary">
          {navItems.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[11px] font-medium tracking-[0.07em] text-[var(--ink-secondary)] uppercase transition-colors hover:text-[var(--accent-terracotta)]"
            >
              <span>{item.label}</span>
            </a>
          ))}
          <button
            type="button"
            onClick={onOpenVaultDrawer}
            data-testid="open-vault-drawer-btn"
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap text-[11px] font-medium tracking-[0.07em] text-[var(--ink-secondary)] uppercase transition-colors hover:text-[var(--accent-terracotta)]"
          >
            <span>{copy.nav.myPass}</span>
            <span className="font-mono-num inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--accent-sage)] px-1 text-[10px] font-semibold text-[#faf7f2]">
              {reservationCount + itineraryCount}
            </span>
          </button>
        </nav>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {/* Locale Switch */}
          <div
            className="inline-flex rounded-full border p-0.5 text-[11px] font-semibold"
            style={{
              borderColor: 'var(--border-hairline)',
              backgroundColor: 'var(--bg-elevated)',
            }}
            role="group"
            aria-label="Language"
          >
            {(['vi', 'en'] as const).map((lang) => {
              const active = locale === lang;
              return (
                <button
                  key={lang}
                  type="button"
                  onClick={() => onLocaleChange(lang)}
                  data-testid={`lang-${lang}`}
                  className="cursor-pointer rounded-full px-2 py-1 tracking-wider uppercase transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--ink-primary)' : 'transparent',
                    color: active ? 'var(--bg-canvas)' : 'var(--ink-secondary)',
                  }}
                >
                  {lang}
                </button>
              );
            })}
          </div>

          {/* Currency Switch */}
          <div
            className="hidden rounded-full border p-0.5 text-[11px] font-semibold sm:inline-flex"
            style={{
              borderColor: 'var(--border-hairline)',
              backgroundColor: 'var(--bg-elevated)',
            }}
            role="group"
            aria-label="Currency"
          >
            {(['VND', 'USD'] as const).map((curr) => {
              const active = currency === curr;
              return (
                <button
                  key={curr}
                  type="button"
                  onClick={() => onCurrencyChange(curr)}
                  data-testid={`currency-${curr}`}
                  className="cursor-pointer rounded-full px-2 py-1 tracking-wider transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--accent-sage)' : 'transparent',
                    color: active ? '#faf7f2' : 'var(--ink-secondary)',
                  }}
                >
                  {curr === 'VND' ? 'VNĐ' : 'USD'}
                </button>
              );
            })}
          </div>

          {/* Theme Toggle */}
          <button
            type="button"
            onClick={onToggleTheme}
            data-testid="theme-toggle"
            aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border transition-colors hover:border-[var(--accent-terracotta)]"
            style={{
              borderColor: 'var(--border-hairline)',
              backgroundColor: 'var(--bg-elevated)',
              color: 'var(--ink-primary)',
            }}
          >
            {theme === 'light' ? <MoonIcon className="h-4 w-4" /> : <SunIcon className="h-4 w-4" />}
          </button>

          {/* Desktop Primary CTA */}
          <a
            href="#reserve"
            className="btn-terracotta hidden shrink-0 items-center whitespace-nowrap rounded-full px-4 py-2 text-[11px] font-semibold tracking-[0.08em] uppercase md:inline-flex"
          >
            {copy.nav.cta}
          </a>

          {/* Mobile Drawer Trigger */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border xl:hidden"
            style={{
              borderColor: 'var(--border-hairline)',
              backgroundColor: 'var(--bg-elevated)',
              color: 'var(--ink-primary)',
            }}
          >
            {mobileMenuOpen ? <CloseIcon className="h-4 w-4" /> : <MenuIcon className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          className="border-t px-4 py-4 xl:hidden"
          style={{
            borderColor: 'var(--border-hairline)',
            backgroundColor: 'var(--bg-surface)',
          }}
        >
          <div className="flex flex-col gap-3">
            {navItems.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center justify-between border-b pb-2.5 text-sm font-medium text-[var(--ink-primary)]"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                <span>{item.label}</span>
              </a>
            ))}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenVaultDrawer();
              }}
              data-testid="mobile-open-vault-drawer-btn"
              className="flex cursor-pointer items-center justify-between border-b pb-2.5 text-left text-sm font-medium text-[var(--ink-primary)]"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <span>{copy.nav.myPass}</span>
              <span className="font-mono-num rounded-full bg-[var(--accent-sage)] px-2 py-0.5 text-xs font-semibold text-[#faf7f2]">
                {reservationCount + itineraryCount}
              </span>
            </button>

            <div className="flex items-center justify-between pt-1">
              <span className="text-xs font-medium tracking-wider text-[var(--ink-muted)] uppercase">
                {locale === 'vi' ? 'Tiền tệ' : 'Currency'}
              </span>
              <div
                className="inline-flex rounded-full border p-0.5 text-xs font-semibold"
                style={{
                  borderColor: 'var(--border-hairline)',
                  backgroundColor: 'var(--bg-elevated)',
                }}
              >
                {(['VND', 'USD'] as const).map((curr) => {
                  const active = currency === curr;
                  return (
                    <button
                      key={curr}
                      type="button"
                      onClick={() => onCurrencyChange(curr)}
                      className="cursor-pointer rounded-full px-3 py-1 transition-colors"
                      style={{
                        backgroundColor: active ? 'var(--accent-sage)' : 'transparent',
                        color: active ? '#faf7f2' : 'var(--ink-secondary)',
                      }}
                    >
                      {curr === 'VND' ? 'VNĐ' : 'USD'}
                    </button>
                  );
                })}
              </div>
            </div>

            <a
              href="#reserve"
              onClick={() => setMobileMenuOpen(false)}
              className="btn-terracotta mt-1 inline-flex w-full items-center justify-center rounded-full px-4 py-2.5 text-xs font-semibold tracking-[0.12em] uppercase"
            >
              {copy.nav.cta}
            </a>
          </div>
        </div>
      )}
    </header>
  );
}
