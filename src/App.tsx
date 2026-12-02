import { type User } from 'firebase/auth';
import { useCallback, useEffect, useState } from 'react';
import { AdminDashboardView } from './components/AdminDashboardView';
import { EvaluationAndDashboardView } from './components/EvaluationAndDashboardView';
import { type AppView, type FontScaleLevel, HeaderBar } from './components/HeaderBar';
import { HomeOverview } from './components/HomeOverview';
import { MemberPortalView } from './components/MemberPortalView';
import { RealtimeTrackerView } from './components/RealtimeTrackerView';
import { RequestFormView } from './components/RequestFormView';
import { useOnlineStatus } from './hooks/usePWA';
import { googleSignIn, googleSignOut, initGoogleAuth } from './services/googleAuth';
import type {
  AdminProfile,
  MemberProfile,
  RequestReasonId,
  SecurityAlert,
} from './shared/types';
import { flushOfflineQueue, getOfflineQueue } from './utils/offlineQueue';

const FONT_PX_MAP: Record<FontScaleLevel, string> = {
  sm: '14px',
  base: '16px',
  lg: '18px',
  xl: '20px',
};

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('home');
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('pch_theme') === 'dark';
    } catch {
      return false;
    }
  });
  const [fontScale, setFontScale] = useState<FontScaleLevel>(() => {
    try {
      const saved = localStorage.getItem('pch_font_scale') as FontScaleLevel | null;
      return saved && FONT_PX_MAP[saved] ? saved : 'base';
    } catch {
      return 'base';
    }
  });

  const isOnline = useOnlineStatus();
  const [pendingOfflineCount, setPendingOfflineCount] = useState<number>(() => getOfflineQueue().length);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  // Auth tokens kept strictly in React memory (never localStorage/sessionStorage)
  const [memberToken, setMemberToken] = useState<string | null>(null);
  const [currentMember, setCurrentMember] = useState<MemberProfile | null>(null);
  const [memberAlerts, setMemberAlerts] = useState<SecurityAlert[]>([]);

  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [currentAdmin, setCurrentAdmin] = useState<AdminProfile | null>(null);
  const [adminAlerts, setAdminAlerts] = useState<SecurityAlert[]>([]);

  // Google Workspace OAuth token kept strictly in React memory
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [googleAccessToken, setGoogleAccessToken] = useState<string | null>(null);
  const [googleAuthLoading, setGoogleAuthLoading] = useState(false);
  const [googleAuthError, setGoogleAuthError] = useState<string | null>(null);

  const [prefilledReasonId, setPrefilledReasonId] = useState<RequestReasonId | undefined>(undefined);
  const [trackerInitialQuery, setTrackerInitialQuery] = useState<string>('');

  useEffect(() => {
    const unsubscribe = initGoogleAuth(
      (user, token) => {
        setGoogleUser(user);
        setGoogleAccessToken(token);
        setGoogleAuthError(null);
      },
      () => {
        setGoogleUser(null);
        setGoogleAccessToken(null);
      }
    );
    return () => unsubscribe();
  }, []);

  // Sync Dark Mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('pch_theme', darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }, [darkMode]);

  // Sync Font Scale on <html>
  useEffect(() => {
    document.documentElement.style.fontSize = FONT_PX_MAP[fontScale];
    try {
      localStorage.setItem('pch_font_scale', fontScale);
    } catch {
      // Ignore storage errors
    }
  }, [fontScale]);

  const refreshOfflineCount = useCallback(() => {
    setPendingOfflineCount(getOfflineQueue().length);
  }, []);

  const handleSyncOfflineQueue = useCallback(async () => {
    const result = await flushOfflineQueue(memberToken);
    setPendingOfflineCount(result.remainingCount);
    if (result.syncedCount > 0) {
      setSyncNotice(`ซิงค์ข้อมูลจากโหมดออฟไลน์ขึ้นเซิร์ฟเวอร์เรียบร้อยแล้ว (${result.syncedCount} รายการ)`);
      setTimeout(() => setSyncNotice(null), 5000);
    }
  }, [memberToken]);

  // Automatically flush offline queue when connectivity returns
  useEffect(() => {
    if (isOnline && pendingOfflineCount > 0) {
      void handleSyncOfflineQueue();
    }
  }, [isOnline, pendingOfflineCount, handleSyncOfflineQueue]);

  const handleMemberLogout = async () => {
    if (memberToken) {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${memberToken}` },
      }).catch(() => {});
    }
    setMemberToken(null);
    setCurrentMember(null);
    setMemberAlerts([]);
  };

  const handleAdminLogout = async () => {
    if (adminToken) {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
      }).catch(() => {});
    }
    setAdminToken(null);
    setCurrentAdmin(null);
    setAdminAlerts([]);
  };

  const handleGoogleSignIn = async () => {
    setGoogleAuthLoading(true);
    setGoogleAuthError(null);
    try {
      const res = await googleSignIn();
      setGoogleUser(res.user);
      setGoogleAccessToken(res.accessToken);
    } catch (err) {
      setGoogleAuthError(
        err instanceof Error ? err.message : 'ไม่สามารถลงชื่อเข้าใช้ด้วย Google ได้'
      );
    } finally {
      setGoogleAuthLoading(false);
    }
  };

  const handleGoogleSignOut = async () => {
    await googleSignOut();
    setGoogleUser(null);
    setGoogleAccessToken(null);
  };

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      <HeaderBar
        activeView={activeView}
        onNavigate={setActiveView}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((prev) => !prev)}
        fontScale={fontScale}
        onChangeFontScale={setFontScale}
        isOnline={isOnline}
        pendingOfflineCount={pendingOfflineCount}
        onSyncOffline={() => void handleSyncOfflineQueue()}
        currentMemberName={currentMember?.fullName}
        currentAdminUsername={currentAdmin?.username}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        {syncNotice && (
          <div
            role="status"
            className="mb-6 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-100"
          >
            {syncNotice}
          </div>
        )}

        {activeView === 'home' && <HomeOverview onNavigate={setActiveView} />}

        {activeView === 'request' && (
          <RequestFormView
            currentMember={currentMember}
            authToken={memberToken}
            initialReasonId={prefilledReasonId}
            isOnline={isOnline}
            onOfflineQueueChange={refreshOfflineCount}
            onSubmittedSuccess={(requestCode) => {
              setTrackerInitialQuery(requestCode);
              setActiveView('track');
            }}
          />
        )}

        {activeView === 'evaluate' && (
          <EvaluationAndDashboardView
            currentMember={currentMember}
            authToken={memberToken}
            isOnline={isOnline}
            onOfflineQueueChange={refreshOfflineCount}
            onStartRequestWithReason={(reasonId) => {
              setPrefilledReasonId(reasonId);
              setActiveView('request');
            }}
          />
        )}

        {activeView === 'track' && (
          <RealtimeTrackerView initialQuery={trackerInitialQuery} isOnline={isOnline} />
        )}

        {activeView === 'member' && (
          <MemberPortalView
            currentMember={currentMember}
            authToken={memberToken}
            securityAlerts={memberAlerts}
            onAuthenticated={(token, member, alerts) => {
              setMemberToken(token);
              setCurrentMember(member);
              setMemberAlerts(alerts);
            }}
            onLogout={() => void handleMemberLogout()}
            onTrackRequest={(requestCode) => {
              setTrackerInitialQuery(requestCode);
              setActiveView('track');
            }}
          />
        )}

        {activeView === 'admin' && (
          <AdminDashboardView
            currentAdmin={currentAdmin}
            adminToken={adminToken}
            securityAlerts={adminAlerts}
            googleUser={googleUser}
            googleAccessToken={googleAccessToken}
            googleAuthLoading={googleAuthLoading}
            googleAuthError={googleAuthError}
            onGoogleSignIn={() => void handleGoogleSignIn()}
            onGoogleSignOut={() => void handleGoogleSignOut()}
            onAdminAuthenticated={(token, admin, alerts) => {
              setAdminToken(token);
              setCurrentAdmin(admin);
              setAdminAlerts(alerts);
            }}
            onAdminLogout={() => void handleAdminLogout()}
            onAdminProfileUpdated={(updated) => setCurrentAdmin(updated)}
          />
        )}
      </main>

      <footer className="no-print border-t border-slate-200 bg-white py-6 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 sm:px-6">
          <p>
            ศูนย์บริการขอประวัติการรักษาและประเมินสุขภาพออนไลน์ · มาตรฐาน PDPA และ PDCA
          </p>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setActiveView('request')}
              className="hover:text-slate-900 dark:hover:text-white"
            >
              ยื่นคำร้อง
            </button>
            <button
              type="button"
              onClick={() => setActiveView('track')}
              className="hover:text-slate-900 dark:hover:text-white"
            >
              ติดตามสถานะ
            </button>
            <button
              type="button"
              onClick={() => setActiveView('admin')}
              className="hover:text-slate-900 dark:hover:text-white"
            >
              สำหรับผู้ดูแลระบบ
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
