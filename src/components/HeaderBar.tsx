import React, { useState } from 'react';
import {
  CloudUpload,
  Download,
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

export type AppView = 'home' | 'request' | 'evaluate' | 'track' | 'admin' | 'member';
export type FontScaleLevel = 'sm' | 'base' | 'lg' | 'xl';

interface HeaderBarProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  fontScale: FontScaleLevel;
  onChangeFontScale: (scale: FontScaleLevel) => void;
  isOnline: boolean;
  pendingOfflineCount: number;
  onSyncOffline: () => void;
  currentMemberName?: string | null;
  currentAdminUsername?: string | null;
}

const NAV_ITEMS: Array<{ id: AppView; label: string }> = [
  { id: 'home', label: 'หน้าหลัก' },
  { id: 'request', label: 'ยื่นคำร้อง' },
  { id: 'evaluate', label: 'ประเมินผลและสถิติ' },
  { id: 'track', label: 'ติดตามสถานะ' },
  { id: 'admin', label: 'ผู้ดูแลระบบ' },
];

const FONT_LABELS: Array<{ id: FontScaleLevel; label: string; title: string }> = [
  { id: 'sm', label: 'ก-', title: 'ขนาดตัวอักษรเล็ก (14px)' },
  { id: 'base', label: 'ก', title: 'ขนาดตัวอักษรปกติ (16px)' },
  { id: 'lg', label: 'ก+', title: 'ขนาดตัวอักษรใหญ่ (18px)' },
  { id: 'xl', label: 'ก++', title: 'ขนาดตัวอักษรใหญ่พิเศษ (20px)' },
];

export const HeaderBar: React.FC<HeaderBarProps> = ({
  activeView,
  onNavigate,
  darkMode,
  onToggleDarkMode,
  fontScale,
  onChangeFontScale,
  isOnline,
  pendingOfflineCount,
  onSyncOffline,
  currentMemberName,
  currentAdminUsername,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showIosInstallModal, setShowIosInstallModal] = useState(false);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const handleNavClick = (view: AppView) => {
    onNavigate(view);
    setMobileMenuOpen(false);
  };

  return (
    <>
      {/* Strict 3-Zone Top Bar */}
      <header className="no-print sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur-sm dark:border-slate-800 dark:bg-slate-950/95">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3 sm:px-6">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => handleNavClick('home')}
            className="text-left text-base font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-600 sm:text-lg"
          >
            ศูนย์ขอประวัติการรักษา
          </button>

          {/* Zone 2: 5 Clean Single-Line Nav Links */}
          <nav
            aria-label="เมนูหลัก"
            className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300"
          >
            {NAV_ITEMS.map((item) => {
              const active = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-teal-600 ${
                    active
                      ? 'border-teal-700 text-teal-800 font-semibold dark:border-teal-400 dark:text-teal-300'
                      : 'border-transparent hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 Primary Action + Mobile Menu Trigger */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => handleNavClick('member')}
              className="hidden sm:inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-teal-800 whitespace-nowrap shrink-0 dark:bg-teal-600 dark:hover:bg-teal-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600"
            >
              {currentMemberName ? (
                <>
                  <UserCheck className="h-4 w-4" aria-hidden="true" />
                  <span className="max-w-[140px] truncate">{currentMemberName}</span>
                </>
              ) : (
                <>
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  <span>เข้าสู่ระบบสมาชิก</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? 'ปิดเมนูนำทาง' : 'เปิดเมนูนำทาง'}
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
            <nav aria-label="เมนูมือถือ" className="flex flex-col gap-1">
              {NAV_ITEMS.map((item) => {
                const active = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavClick(item.id)}
                    className={`flex min-h-[44px] items-center justify-between rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors ${
                      active
                        ? 'bg-teal-50 text-teal-900 dark:bg-teal-950/60 dark:text-teal-200'
                        : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span>{item.label}</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => handleNavClick('member')}
                className="mt-2 flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 dark:bg-teal-600"
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                <span>{currentMemberName ? `บัญชีสมาชิก: ${currentMemberName}` : 'เข้าสู่ระบบ / สมัครสมาชิก'}</span>
              </button>
            </nav>
          </div>
        )}
      </header>

      {/* Non-Sticky Accessibility & Connectivity Workspace Toolbar */}
      <div className="no-print border-b border-slate-200/80 bg-slate-100/70 dark:border-slate-800/80 dark:bg-slate-900/60">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2 sm:px-6">
          <div className="flex flex-wrap items-center gap-3">
            {/* Font Size Control */}
            <div className="flex items-center gap-1.5" role="group" aria-label="ปรับขนาดตัวอักษร">
              <Type className="h-4 w-4 text-slate-500 dark:text-slate-400" aria-hidden="true" />
              <span className="hidden text-xs text-slate-600 dark:text-slate-300 sm:inline">
                ขนาดตัวอักษร
              </span>
              <div className="flex items-center rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
                {FONT_LABELS.map((item) => {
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
                          ? 'bg-teal-700 text-white dark:bg-teal-600'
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
              aria-label={darkMode ? 'สลับเป็นโหมดสว่าง' : 'สลับเป็นโหมดกลางคืน'}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              {darkMode ? (
                <>
                  <Sun className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                  <span>โหมดสว่าง</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
                  <span>โหมดกลางคืน</span>
                </>
              )}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Offline Status / Pending Queue */}
            {!isOnline && (
              <div className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1 text-xs font-medium text-white">
                <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                <span>โหมดออฟไลน์ · บันทึกข้อมูลลงเครื่องอัตโนมัติ</span>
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
                  รอซิงค์ออฟไลน์ ({pendingOfflineCount})
                </span>
              </button>
            )}

            {/* PWA Install Button */}
            {!isInstalled && isInstallable && (
              <button
                type="button"
                onClick={() => void install()}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-teal-700/30 bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800 hover:bg-teal-100 dark:border-teal-600/40 dark:bg-teal-950/60 dark:text-teal-200 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>ติดตั้งแอปบนอุปกรณ์</span>
              </button>
            )}

            {!isInstalled && !isInstallable && isIOS && (
              <button
                type="button"
                onClick={() => setShowIosInstallModal(true)}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>วิธีติดตั้งบน iOS</span>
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
              ติดตั้งแอปบน iPhone / iPad
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              1. กดปุ่ม <strong>แชร์ (Share)</strong> ที่แถบเครื่องมือ Safari
              <br />
              2. เลื่อนลงแล้วเลือก <strong>เพิ่มไปยังหน้าจอโฮม (Add to Home Screen)</strong>
            </p>
            <button
              type="button"
              onClick={() => setShowIosInstallModal(false)}
              className="mt-4 w-full rounded-lg bg-teal-700 py-2.5 text-sm font-medium text-white hover:bg-teal-800 dark:bg-teal-600"
            >
              ปิดหน้าต่าง
            </button>
          </div>
        </div>
      )}
    </>
  );
};
