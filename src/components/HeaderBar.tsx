import React, { useState } from 'react';
import {
  CloudUpload,
  Download,
  Globe,
  LogOut,
  Menu,
  Moon,
  Sun,
  Type,
  UserCheck,
  UserPlus,
  WifiOff,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWA';
import { HEADER_TEXT } from '../shared/i18n';
import type { AppLanguage } from '../shared/types';

export type AppView = 'home' | 'request' | 'satisfaction' | 'track' | 'admin' | 'member';
export type FontScaleLevel = 'sm' | 'base' | 'lg' | 'xl';

interface HeaderBarProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  language: AppLanguage;
  onChangeLanguage: (lang: AppLanguage) => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  fontScale: FontScaleLevel;
  onChangeFontScale: (scale: FontScaleLevel) => void;
  isOnline: boolean;
  pendingOfflineCount: number;
  onSyncOffline: () => void;
  currentMemberName?: string | null;
  currentAdminUsername?: string | null;
  onMemberLogout?: () => void;
}

const FONT_LABELS: Record<
  AppLanguage,
  Array<{ id: FontScaleLevel; label: string; title: string }>
> = {
  th: [
    { id: 'sm', label: 'ก-', title: 'ขนาดตัวอักษรเล็ก (14px)' },
    { id: 'base', label: 'ก', title: 'ขนาดตัวอักษรปกติ (16px)' },
    { id: 'lg', label: 'ก+', title: 'ขนาดตัวอักษรใหญ่ (18px)' },
    { id: 'xl', label: 'ก++', title: 'ขนาดตัวอักษรใหญ่พิเศษ (20px)' },
  ],
  en: [
    { id: 'sm', label: 'A-', title: 'Small text (14px)' },
    { id: 'base', label: 'A', title: 'Default text (16px)' },
    { id: 'lg', label: 'A+', title: 'Large text (18px)' },
    { id: 'xl', label: 'A++', title: 'Extra large text (20px)' },
  ],
};

export const HeaderBar: React.FC<HeaderBarProps> = ({
  activeView,
  onNavigate,
  language,
  onChangeLanguage,
  darkMode,
  onToggleDarkMode,
  fontScale,
  onChangeFontScale,
  isOnline,
  pendingOfflineCount,
  onSyncOffline,
  currentMemberName,
  currentAdminUsername,
  onMemberLogout,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showIosInstallModal, setShowIosInstallModal] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const t = HEADER_TEXT[language];
  const navItems: Array<{ id: AppView; label: string }> = [
    { id: 'home', label: t.nav.home },
    { id: 'request', label: t.nav.request },
    { id: 'satisfaction', label: t.nav.satisfaction },
    { id: 'track', label: t.nav.track },
    { id: 'admin', label: t.nav.admin },
  ];

  const handleNavClick = (view: AppView) => {
    onNavigate(view);
    setMobileMenuOpen(false);
  };

  return (
    <>
      {/* Phichit Hospital Official MOPH Top Strip */}
      <div className="no-print bg-[#006837] text-white border-b-2 border-amber-500">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-1.5 text-xs sm:px-6">
          <p className="font-medium tracking-wide">{t.topStripLeft}</p>
          <p className="hidden sm:block text-emerald-100">{t.topStripRight}</p>
        </div>
      </div>

      {/* Strict 3-Zone Top Bar */}
      <header className="no-print sticky top-0 z-40 border-b border-emerald-200/80 bg-white/95 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-950/95">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-2.5 sm:gap-6 sm:px-6">
          {/* Zone 1: Responsive Hospital Emblem Logo + Wordmark */}
          <button
            type="button"
            onClick={() => handleNavClick('home')}
            className="flex min-w-0 items-center gap-2.5 sm:gap-3 text-left text-sm font-bold tracking-tight text-emerald-950 dark:text-white whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700 sm:text-base md:text-lg"
          >
            <img
              src={logoFailed ? '/icon.svg' : '/src/assets/images/phichit_hospital_logo_1796524558191.jpg'}
              alt={t.brandLogoAlt}
              referrerPolicy="no-referrer"
              onError={() => setLogoFailed(true)}
              className="h-9 w-9 sm:h-10 sm:w-10 md:h-11 md:w-11 rounded-full border border-emerald-200/80 bg-white p-0.5 object-contain shrink-0"
            />
            <span className="truncate max-w-[185px] sm:max-w-none">{t.brandShort}</span>
          </button>

          {/* Zone 2: 5 Clean Single-Line Nav Links */}
          <nav
            aria-label={language === 'en' ? 'Main navigation' : 'เมนูหลัก'}
            className="hidden lg:flex items-center gap-5 text-sm font-medium text-slate-600 dark:text-slate-300"
          >
            {navItems.map((item) => {
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700 ${
                    active
                      ? 'border-[#006837] text-[#006837] font-semibold dark:border-emerald-400 dark:text-emerald-300'
                      : 'border-transparent hover:text-emerald-900 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Member Access / Logout + Mobile Menu Trigger */}
          <div className="flex items-center gap-2 shrink-0">
            {currentMemberName ? (
              <div className="hidden sm:flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleNavClick('member')}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#006837] px-3.5 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-800 whitespace-nowrap shrink-0 dark:bg-emerald-600 dark:hover:bg-emerald-500"
                >
                  <UserCheck className="h-4 w-4" aria-hidden="true" />
                  <span className="max-w-[130px] truncate">{currentMemberName}</span>
                </button>
                {onMemberLogout && (
                  <button
                    type="button"
                    onClick={onMemberLogout}
                    title={t.logoutFull}
                    aria-label={t.logoutFull}
                    className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300"
                  >
                    <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.logoutShort}</span>
                  </button>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => handleNavClick('member')}
                className="hidden sm:inline-flex items-center gap-2 rounded-lg bg-[#006837] px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-800 whitespace-nowrap shrink-0 dark:bg-emerald-600 dark:hover:bg-emerald-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                <span>{t.memberLoginBtn}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={
                mobileMenuOpen
                  ? language === 'en'
                    ? 'Close navigation menu'
                    : 'ปิดเมนูนำทาง'
                  : language === 'en'
                    ? 'Open navigation menu'
                    : 'เปิดเมนูนำทาง'
              }
              aria-expanded={mobileMenuOpen}
              className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 lg:hidden"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer Navigation */}
        {mobileMenuOpen && (
          <div className="border-t border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-950 lg:hidden">
            <nav aria-label={language === 'en' ? 'Mobile navigation' : 'เมนูมือถือ'} className="flex flex-col gap-1">
              {navItems.map((item) => {
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={`flex min-h-[44px] items-center justify-between rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors ${
                      active
                        ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200'
                        : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span>{item.label}</span>
                  </button>
                );
              })}

              {/* Language Switch inside Mobile Drawer */}
              <div className="mt-2 flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <Globe className="h-4 w-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
                  <span>{t.languageLabel}</span>
                </span>
                <div className="flex items-center rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-950">
                  {(['th', 'en'] as AppLanguage[]).map((langCode) => (
                    <button
                      key={langCode}
                      type="button"
                      onClick={() => onChangeLanguage(langCode)}
                      aria-pressed={language === langCode}
                      className={`min-h-[30px] rounded-md px-2.5 text-xs font-bold uppercase transition-colors ${
                        language === langCode
                          ? 'bg-[#006837] text-white dark:bg-emerald-600'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                      }`}
                    >
                      {langCode === 'th' ? 'ไทย' : 'EN'}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleNavClick('member')}
                className="mt-2 flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#006837] px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 dark:bg-emerald-600"
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                <span>
                  {currentMemberName
                    ? `${t.memberAccountPrefix} ${currentMemberName}`
                    : t.memberLoginBtn}
                </span>
              </button>
              {currentMemberName && onMemberLogout && (
                <button
                  type="button"
                  onClick={() => {
                    onMemberLogout();
                    setMobileMenuOpen(false);
                  }}
                  className="mt-1 flex min-h-[42px] items-center justify-center gap-2 rounded-lg border border-red-300 bg-red-50 px-4 py-2 text-sm font-semibold text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>{t.logoutFull}</span>
                </button>
              )}
              {currentAdminUsername && (
                <p className="mt-2 text-center font-mono text-xs text-emerald-700 dark:text-emerald-300">
                  {t.activeAdminPrefix} {currentAdminUsername}
                </p>
              )}
            </nav>
          </div>
        )}
      </header>

      {/* Non-Sticky Accessibility, Language & Connectivity Workspace Toolbar */}
      <div className="no-print border-b border-emerald-100 bg-emerald-50/50 dark:border-slate-800/80 dark:bg-slate-900/60">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-6">
          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            {/* Font Size Control */}
            <div
              className="flex items-center gap-1.5"
              role="group"
              aria-label={t.fontSizeLabel}
            >
              <Type className="h-4 w-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
              <span className="hidden text-xs text-slate-600 dark:text-slate-300 sm:inline">
                {t.fontSizeLabel}
              </span>
              <div className="flex items-center rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
                {FONT_LABELS[language].map((item) => {
                  const selected = fontScale === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      title={item.title}
                      aria-label={item.title}
                      aria-pressed={selected}
                      onClick={() => onChangeFontScale(item.id)}
                      className={`min-h-[32px] min-w-[34px] rounded-md px-2 text-xs font-semibold transition-colors ${
                        selected
                          ? 'bg-[#006837] text-white dark:bg-emerald-600'
                          : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Dark Mode Toggle */}
            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label={darkMode ? t.darkModeToLight : t.darkModeToDark}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              {darkMode ? (
                <>
                  <Sun className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                  <span>{t.darkModeToLight}</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
                  <span>{t.darkModeToDark}</span>
                </>
              )}
            </button>

            {/* Language Switcher (TH | EN) */}
            <div
              className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900"
              role="group"
              aria-label={t.languageLabel}
            >
              <Globe className="ml-1.5 h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
              <button
                type="button"
                onClick={() => onChangeLanguage('th')}
                aria-pressed={language === 'th'}
                className={`min-h-[30px] rounded-md px-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  language === 'th'
                    ? 'bg-[#006837] text-white dark:bg-emerald-600'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                TH · ไทย
              </button>
              <button
                type="button"
                onClick={() => onChangeLanguage('en')}
                aria-pressed={language === 'en'}
                className={`min-h-[30px] rounded-md px-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  language === 'en'
                    ? 'bg-[#006837] text-white dark:bg-emerald-600'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300'
                }`}
              >
                EN
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isOnline && (
              <div className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1 text-xs font-medium text-white">
                <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.offlineBadge}</span>
              </div>
            )}

            {pendingOfflineCount > 0 && (
              <button
                type="button"
                onClick={onSyncOffline}
                disabled={!isOnline}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100 disabled:opacity-60 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200 whitespace-nowrap shrink-0"
              >
                <CloudUpload className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="font-mono tabular-nums">
                  {t.syncOfflinePrefix} ({pendingOfflineCount})
                </span>
              </button>
            )}

            {!isInstalled && isInstallable && (
              <button
                type="button"
                onClick={() => void install()}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-emerald-700/30 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800 hover:bg-emerald-100 dark:border-emerald-600/40 dark:bg-emerald-950/60 dark:text-emerald-200 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.installPwa}</span>
              </button>
            )}

            {!isInstalled && !isInstallable && isIOS && (
              <button
                type="button"
                onClick={() => setShowIosInstallModal(true)}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.installIos}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {showIosInstallModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <h3 id="ios-install-title" className="text-lg font-semibold text-slate-900 dark:text-white">
              {t.iosTitle}
            </h3>
            {language === 'en' ? (
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                1. Tap the <strong>Share</strong> button in Safari toolbar
                <br />
                2. Scroll down and select <strong>Add to Home Screen</strong>
              </p>
            ) : (
              <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                1. กดปุ่ม <strong>แชร์ (Share)</strong> ที่แถบเครื่องมือ Safari
                <br />
                2. เลื่อนลงแล้วเลือก <strong>เพิ่มไปยังหน้าจอโฮม (Add to Home Screen)</strong>
              </p>
            )}
            <button
              type="button"
              onClick={() => setShowIosInstallModal(false)}
              className="mt-4 w-full rounded-lg bg-[#006837] py-2.5 text-sm font-medium text-white hover:bg-emerald-800 dark:bg-emerald-600"
            >
              {t.iosClose}
            </button>
          </div>
        </div>
      )}
    </>
  );
};

