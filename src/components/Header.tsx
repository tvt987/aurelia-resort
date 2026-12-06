import { useState } from 'react';
import type { Locale, ThemeMode } from '../engines/catalog';
import { CURRENCY_CODES } from '../engines/currencyEngine';
import type { ApiConnectionMode, CurrencyCode } from '../types/resortContract';
import { CloseIcon, CrestIcon, FileTextIcon, MenuIcon, MoonIcon, SunIcon } from './Icons';

interface HeaderProps {
  readonly locale: Locale;
  readonly currency: CurrencyCode;
  readonly theme: ThemeMode;
  readonly apiMode: ApiConnectionMode;
  readonly compareCount: number;
  readonly vaultCount: number;
  readonly onLocaleChange: (locale: Locale) => void;
  readonly onCurrencyChange: (currency: CurrencyCode) => void;
  readonly onToggleTheme: () => void;
  readonly onProbeLiveApi: () => void;
  readonly onOpenDocsDrawer: () => void;
  readonly onOpenCompareDrawer: () => void;
  readonly onOpenVaultDrawer: () => void;
}

export function Header({
  locale,
  currency,
  theme,
  apiMode,
  compareCount,
  vaultCount,
  onLocaleChange,
  onCurrencyChange,
  onToggleTheme,
  onProbeLiveApi,
  onOpenDocsDrawer,
  onOpenCompareDrawer,
  onOpenVaultDrawer,
}: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const isVi = locale === 'vi';

  const navItems = [
    { href: '#inventory-18', label: isVi ? '18 Biệt Thự' : '18 Villas' },
    { href: '#cad-staging', label: isVi ? 'CAD & Nội Thất' : 'CAD & Staging' },
    { href: '#terrace-microclimate', label: isVi ? 'Hiên POV & Thủy Triều' : 'Terrace & Tide' },
    { href: '#tariff-itinerary', label: isVi ? 'Giá & Hành Trình' : 'Tariff & Itinerary' },
    { href: '#yield-studio', label: 'RevPAR' },
  ];

  return (
    <header
      className="no-print sticky top-0 z-40 h-[54px] border-b border-white/12 bg-[#0B1622]/96 text-[#FAF7F2]"
      data-testid="aurelia-masthead"
    >
      <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-2 px-3 sm:px-5">
        {/* Brand Crest + API Mode Badge */}
        <div className="flex min-w-0 items-center gap-2.5">
          <a
            href="#sanctuary"
            className="group flex shrink-0 items-center gap-2 focus:outline-none"
            aria-label="Aurelia Phu Quoc Resort & Villas v6.0"
          >
            <CrestIcon className="h-7 w-7 shrink-0 text-[#E4BD6F]" />
            <div className="leading-none">
              <div className="flex items-center gap-1.5">
                <span className="font-display text-base font-semibold tracking-[0.18em] text-[#FAF7F2] sm:text-lg">
                  AURELIA
                </span>
                <span
                  data-testid="version-badge"
                  className="font-mono-num rounded-sm border border-[#E4BD6F]/45 bg-[#E4BD6F]/15 px-1 py-0.5 text-[8.5px] font-bold tracking-[0.08em] text-[#E4BD6F]"
                >
                  v6.0
                </span>
              </div>
              <div className="hidden text-[8.5px] font-medium tracking-[0.16em] text-[#94A3B8] uppercase sm:block">
                {isVi ? 'PHÚ QUỐC · BÃI KEM' : 'PHU QUOC · BAI KEM'}
              </div>
            </div>
          </a>

          <button
            type="button"
            onClick={onProbeLiveApi}
            data-testid="api-mode-badge"
            title={
              isVi
                ? 'Nhấn để kiểm tra kết nối trực tiếp .NET 10 API (/health)'
                : 'Click to probe live .NET 10 PMS API (/health)'
            }
            className="font-mono-num hidden cursor-pointer items-center gap-1.5 rounded-sm border px-2 py-0.5 text-[9px] font-semibold tracking-[0.12em] uppercase transition-colors hover:border-[#E4BD6F] md:inline-flex"
            style={{
              borderColor:
                apiMode === 'live' ? 'rgba(52, 211, 153, 0.55)' : 'rgba(228, 189, 111, 0.35)',
              backgroundColor:
                apiMode === 'live' ? 'rgba(16, 185, 129, 0.16)' : 'rgba(255, 255, 255, 0.05)',
              color: apiMode === 'live' ? '#6EE7B7' : '#E4BD6F',
            }}
          >
            <span
              className="h-1.5 w-1.5 rounded-full"
              style={{ backgroundColor: apiMode === 'live' ? '#34D399' : '#E4BD6F' }}
            />
            <span>{apiMode === 'live' ? 'LIVE API' : 'DETERMINISTIC TWIN'}</span>
          </button>
        </div>

        {/* Primary Studio Links */}
        <nav className="hidden items-center gap-4 xl:flex" aria-label="Primary studios">
          {navItems.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="whitespace-nowrap text-[10.5px] font-semibold tracking-[0.12em] text-[#CBD5E1] uppercase transition-colors hover:text-[#E4BD6F]"
            >
              {item.label}
            </a>
          ))}
        </nav>

        {/* Right Controls: 4-Currency, EN/VI, Theme, Compare 3/3, Vault */}
        <div className="flex shrink-0 items-center gap-1.5">
          {/* 4-Currency Switcher (VND / USD / EUR / SGD) */}
          <div
            className="hidden items-center rounded-sm border border-white/15 bg-white/5 p-0.5 sm:inline-flex"
            role="group"
            aria-label="Currency"
          >
            {CURRENCY_CODES.map((code) => {
              const active = currency === code;
              return (
                <button
                  key={code}
                  type="button"
                  data-testid={`currency-${code}`}
                  onClick={() => onCurrencyChange(code)}
                  className="font-mono-num cursor-pointer rounded-sm px-1.5 py-0.5 text-[9.5px] font-semibold tracking-[0.06em] transition-colors"
                  style={{
                    backgroundColor: active ? '#E4BD6F' : 'transparent',
                    color: active ? '#0B1622' : '#CBD5E1',
                  }}
                >
                  {code}
                </button>
              );
            })}
          </div>

          {/* Bilingual EN / VI Switch */}
          <div
            className="inline-flex items-center rounded-sm border border-white/15 bg-white/5 p-0.5"
            role="group"
            aria-label="Language"
          >
            {(['en', 'vi'] as const).map((lang) => {
              const active = locale === lang;
              return (
                <button
                  key={lang}
                  type="button"
                  data-testid={`lang-${lang}`}
                  onClick={() => onLocaleChange(lang)}
                  className="font-mono-num cursor-pointer rounded-sm px-1.5 py-0.5 text-[9.5px] font-bold uppercase transition-colors"
                  style={{
                    backgroundColor: active ? '#FAF7F2' : 'transparent',
                    color: active ? '#0B1622' : '#CBD5E1',
                  }}
                >
                  {lang}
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
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-sm border border-white/15 bg-white/5 text-[#FAF7F2] transition-colors hover:border-[#E4BD6F]"
          >
            {theme === 'light' ? <MoonIcon className="h-3.5 w-3.5" /> : <SunIcon className="h-3.5 w-3.5" />}
          </button>

          {/* Interactive Project Docs & Architecture Dossier Launcher */}
          <button
            type="button"
            onClick={onOpenDocsDrawer}
            data-testid="project-docs-launcher"
            title={
              isVi
                ? 'Mở Hồ Sơ Dự Án & Kiến Trúc Kỹ Thuật (4 tài liệu)'
                : 'Open Project Docs & Engineering Dossier (4 chapters)'
            }
            className="font-mono-num inline-flex cursor-pointer items-center gap-1 rounded-sm border border-[#E4BD6F]/55 bg-[#E4BD6F]/14 px-2 py-1 text-[9.5px] font-semibold tracking-[0.06em] text-[#FAF7F2] uppercase transition-colors hover:bg-[#E4BD6F]/28 hover:text-[#FDE68A] sm:text-[10px]"
          >
            <FileTextIcon className="h-3 w-3 shrink-0 text-[#E4BD6F]" />
            <span>{isVi ? 'TÀI LIỆU' : 'DOCS'}</span>
          </button>

          {/* 3-Villa Comparator Drawer Button */}
          <button
            type="button"
            onClick={onOpenCompareDrawer}
            data-testid="open-compare-drawer-btn"
            className="font-mono-num hidden cursor-pointer items-center gap-1 rounded-sm border border-[#E4BD6F]/45 bg-[#E4BD6F]/12 px-2 py-1 text-[10px] font-semibold text-[#E4BD6F] transition-colors hover:bg-[#E4BD6F]/25 md:inline-flex"
          >
            <span>{isVi ? 'SO SÁNH' : 'COMPARE'}</span>
            <span className="rounded-sm bg-[#E4BD6F] px-1 text-[9px] font-bold text-[#0B1622]">
              {compareCount}/3
            </span>
          </button>

          {/* Concierge Vault Button */}
          <button
            type="button"
            onClick={onOpenVaultDrawer}
            data-testid="open-vault-drawer-btn"
            className="font-mono-num inline-flex cursor-pointer items-center gap-1 rounded-sm border border-white/20 bg-white/8 px-2 py-1 text-[10px] font-semibold text-[#FAF7F2] transition-colors hover:border-[#E4BD6F]"
          >
            <span className="hidden sm:inline">{isVi ? 'KHO VIP' : 'VAULT'}</span>
            <span className="rounded-sm bg-[#34D399]/25 px-1 text-[9.5px] font-bold text-[#6EE7B7]">
              {vaultCount}
            </span>
          </button>

          {/* Mobile Drawer Trigger */}
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-sm border border-white/20 bg-white/8 text-[#FAF7F2] xl:hidden"
          >
            {mobileOpen ? <CloseIcon className="h-4 w-4" /> : <MenuIcon className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Responsive Mobile Menu */}
      {mobileOpen && (
        <div className="border-b border-white/15 bg-[#0B1622] px-4 py-3 text-[#FAF7F2] shadow-2xl xl:hidden">
          <div className="flex flex-col gap-2">
            {navItems.map((item) => (
              <a
                key={item.href}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                className="border-b border-white/10 py-1.5 text-xs font-semibold tracking-[0.1em] uppercase"
              >
                {item.label}
              </a>
            ))}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <div className="flex items-center gap-1">
                {CURRENCY_CODES.map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => onCurrencyChange(code)}
                    className="font-mono-num cursor-pointer rounded-sm border px-2 py-1 text-[10px] font-semibold"
                    style={{
                      borderColor: currency === code ? '#E4BD6F' : 'rgba(255,255,255,0.2)',
                      backgroundColor: currency === code ? '#E4BD6F' : 'transparent',
                      color: currency === code ? '#0B1622' : '#E2E8F0',
                    }}
                  >
                    {code}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onOpenCompareDrawer();
                }}
                className="font-mono-num cursor-pointer rounded-sm bg-[#E4BD6F] px-2.5 py-1 text-[10px] font-bold text-[#0B1622] uppercase"
              >
                {isVi ? `So Sánh (${compareCount}/3)` : `Compare (${compareCount}/3)`}
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
