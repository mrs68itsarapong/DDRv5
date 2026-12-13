import { type User } from 'firebase/auth';
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { type AppView, type FontScaleLevel, HeaderBar } from './components/HeaderBar';
import { HomeOverview } from './components/HomeOverview';

const AdminDashboardView = lazy(() =>
  import('./components/AdminDashboardView').then((m) => ({ default: m.AdminDashboardView }))
);
const EvaluationAndDashboardView = lazy(() =>
  import('./components/EvaluationAndDashboardView').then((m) => ({
    default: m.EvaluationAndDashboardView,
  }))
);
const MemberPortalView = lazy(() =>
  import('./components/MemberPortalView').then((m) => ({ default: m.MemberPortalView }))
);
const RealtimeTrackerView = lazy(() =>
  import('./components/RealtimeTrackerView').then((m) => ({ default: m.RealtimeTrackerView }))
);
const RequestFormView = lazy(() =>
  import('./components/RequestFormView').then((m) => ({ default: m.RequestFormView }))
);
import { useOnlineStatus } from './hooks/usePWA';
import { testConnection } from './services/firebase';
import { fetchPublicConfigFromFirestore } from './services/firestoreSync';
import { googleSignIn, googleSignOut, initGoogleAuth } from './services/googleAuth';
import { HEADER_TEXT } from './shared/i18n';
import { PHICHIT_HOSPITAL_INFO } from './shared/medicalRules';
import type {
  AdminProfile,
  AppLanguage,
  MemberProfile,
  RequestCaseType,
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
  const [language, setLanguage] = useState<AppLanguage>(() => {
    try {
      return localStorage.getItem('pch_lang') === 'en' ? 'en' : 'th';
    } catch {
      return 'th';
    }
  });
  const [selectedCaseType, setSelectedCaseType] = useState<RequestCaseType>('self');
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
  const [lineOaId, setLineOaId] = useState<string>(PHICHIT_HOSPITAL_INFO.defaultLineOaId);

  // App session tokens (Google OAuth token remains strictly in React memory)
  const [memberToken, setMemberToken] = useState<string | null>(null);
  const [currentMember, setCurrentMember] = useState<MemberProfile | null>(null);
  const [memberAlerts, setMemberAlerts] = useState<SecurityAlert[]>([]);

  const [adminToken, setAdminToken] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem('pch_admin_token');
    } catch {
      return null;
    }
  });
  const [currentAdmin, setCurrentAdmin] = useState<AdminProfile | null>(() => {
    try {
      const raw = sessionStorage.getItem('pch_admin_profile');
      return raw ? (JSON.parse(raw) as AdminProfile) : null;
    } catch {
      return null;
    }
  });
  const [adminAlerts, setAdminAlerts] = useState<SecurityAlert[]>([]);

  // Google Workspace OAuth token kept strictly in React memory
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [googleAccessToken, setGoogleAccessToken] = useState<string | null>(null);
  const [googleAuthLoading, setGoogleAuthLoading] = useState(false);
  const [googleAuthError, setGoogleAuthError] = useState<string | null>(null);

  const [trackerInitialQuery, setTrackerInitialQuery] = useState<string>('');

  const loadPublicConfig = useCallback(() => {
    fetch('/api/public/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { lineOaId?: string } | null) => {
        if (d?.lineOaId) setLineOaId(d.lineOaId);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadPublicConfig();
    void testConnection();
    void fetchPublicConfigFromFirestore().then((cfg) => {
      if (cfg?.lineOaId) {
        setLineOaId(cfg.lineOaId);
      }
    });
  }, [loadPublicConfig]);

  useEffect(() => {
    if (!adminToken) return;
    fetch('/api/auth/me', {
      headers: { Authorization: `Bearer ${adminToken}` },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { roleType?: string; user?: AdminProfile } | null) => {
        if (d?.roleType === 'admin' && d.user) {
          setCurrentAdmin(d.user);
          try {
            sessionStorage.setItem('pch_admin_profile', JSON.stringify(d.user));
          } catch {
            // ignore
          }
        } else {
          setAdminToken(null);
          setCurrentAdmin(null);
          try {
            sessionStorage.removeItem('pch_admin_token');
            sessionStorage.removeItem('pch_admin_profile');
          } catch {
            // ignore
          }
        }
      })
      .catch(() => {});
  }, [adminToken]);

  useEffect(() => {
    document.documentElement.lang = language;
    try {
      localStorage.setItem('pch_lang', language);
    } catch {
      // Ignore storage errors
    }
  }, [language]);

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
      setSyncNotice(
        language === 'en'
          ? `Synced ${result.syncedCount} offline record(s) to server.`
          : `ซิงค์ข้อมูลจากโหมดออฟไลน์ขึ้นเซิร์ฟเวอร์เรียบร้อยแล้ว (${result.syncedCount} รายการ)`
      );
      setTimeout(() => setSyncNotice(null), 5000);
    }
  }, [memberToken, language]);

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
    try {
      sessionStorage.removeItem('pch_admin_token');
      sessionStorage.removeItem('pch_admin_profile');
    } catch {
      // ignore
    }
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
        err instanceof Error
          ? err.message
          : language === 'en'
            ? 'Unable to sign in with Google'
            : 'ไม่สามารถลงชื่อเข้าใช้ด้วย Google ได้'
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

  const ht = HEADER_TEXT[language];

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 transition-colors dark:bg-slate-950 dark:text-slate-100">
      <HeaderBar
        activeView={activeView}
        onNavigate={setActiveView}
        language={language}
        onChangeLanguage={setLanguage}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((prev) => !prev)}
        fontScale={fontScale}
        onChangeFontScale={setFontScale}
        isOnline={isOnline}
        pendingOfflineCount={pendingOfflineCount}
        onSyncOffline={() => void handleSyncOfflineQueue()}
        currentMemberName={currentMember?.fullName}
        currentAdminUsername={currentAdmin?.username}
        onMemberLogout={() => void handleMemberLogout()}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        {syncNotice && (
          <div
            role="status"
            className="mb-6 rounded-xl border border-blue-300 bg-blue-50 px-4 py-3 text-sm font-medium text-blue-950 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-100"
          >
            {syncNotice}
          </div>
        )}

        {activeView === 'home' && (
          <HomeOverview
            language={language}
            onNavigate={setActiveView}
            onSelectCaseAndStart={(caseType) => {
              setSelectedCaseType(caseType);
              setActiveView('request');
            }}
            lineOaId={lineOaId}
          />
        )}

        <Suspense
          fallback={
            <div className="flex min-h-[240px] items-center justify-center rounded-2xl border border-blue-200/80 bg-white p-8 text-sm font-medium text-[#1b4b91] dark:border-slate-800 dark:bg-slate-900 dark:text-blue-200">
              {language === 'en' ? 'Loading view...' : 'กำลังโหลดหน้าจอ...'}
            </div>
          }
        >
        {activeView === 'request' && (
          <RequestFormView
            language={language}
            initialCaseType={selectedCaseType}
            currentMember={currentMember}
            authToken={memberToken}
            isOnline={isOnline}
            lineOaId={lineOaId}
            onOfflineQueueChange={refreshOfflineCount}
            onSubmittedSuccess={(requestCode) => {
              setTrackerInitialQuery(requestCode);
              setActiveView('track');
            }}
          />
        )}

        {activeView === 'satisfaction' && (
          <EvaluationAndDashboardView
            language={language}
            currentMember={currentMember}
            authToken={memberToken}
            isOnline={isOnline}
            onOfflineQueueChange={refreshOfflineCount}
          />
        )}

        {activeView === 'track' && (
          <RealtimeTrackerView
            language={language}
            initialQuery={trackerInitialQuery}
            isOnline={isOnline}
          />
        )}

        {activeView === 'member' && (
          <MemberPortalView
            language={language}
            currentMember={currentMember}
            authToken={memberToken}
            securityAlerts={memberAlerts}
            lineOaId={lineOaId}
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
            language={language}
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
              try {
                sessionStorage.setItem('pch_admin_token', token);
                sessionStorage.setItem('pch_admin_profile', JSON.stringify(admin));
              } catch {
                // ignore
              }
            }}
            onAdminLogout={() => void handleAdminLogout()}
            onAdminProfileUpdated={(updated) => {
              setCurrentAdmin(updated);
              try {
                sessionStorage.setItem('pch_admin_profile', JSON.stringify(updated));
              } catch {
                // ignore
              }
            }}
            onConfigUpdated={loadPublicConfig}
          />
        )}
        </Suspense>
      </main>

      <footer className="no-print border-t border-blue-200/80 bg-white py-6 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex flex-wrap items-center gap-3">
            <img
              src="/assets/aistudio/________________fc113435.jpg"
              alt={ht.brandLogoAlt}
              referrerPolicy="no-referrer"
              className="h-8 w-8 rounded-md border border-blue-100 bg-white object-contain p-0.5"
            />
            <p>{ht.footerDept}</p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => setActiveView('request')}
              className="hover:text-[#1b4b91] dark:hover:text-white"
            >
              {ht.nav.request}
            </button>
            <button
              type="button"
              onClick={() => setActiveView('satisfaction')}
              className="hover:text-[#1b4b91] dark:hover:text-white"
            >
              {ht.nav.satisfaction}
            </button>
            <button
              type="button"
              onClick={() => setActiveView('track')}
              className="hover:text-[#1b4b91] dark:hover:text-white"
            >
              {ht.nav.track}
            </button>
            <button
              type="button"
              onClick={() => setActiveView('member')}
              className="hover:text-[#1b4b91] dark:hover:text-white"
            >
              {currentMember
                ? `${ht.memberAccountPrefix} ${currentMember.fullName}`
                : ht.memberLoginBtn}
            </button>
            <button
              type="button"
              onClick={() => setActiveView('admin')}
              className="hover:text-[#1b4b91] dark:hover:text-white"
            >
              {ht.nav.admin}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

