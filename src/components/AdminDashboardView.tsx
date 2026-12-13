import type { User as FirebaseGoogleUser } from 'firebase/auth';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Bell,
  CheckCircle2,
  Cloud,
  Copy,
  Download,
  ExternalLink,
  FilePlus2,
  FileSpreadsheet,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  MessageCircle,
  Printer,
  RefreshCw,
  Save,
  Search,
  Server,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  countRequestAttachments,
  getCaseTypeOption,
  getMemberStatusLabel,
  getRequestStatusLabel,
  isRegisteredMemberRequest,
  listRequestAttachments,
  PHICHIT_HOSPITAL_INFO,
  TARGET_SPREADSHEET_ID,
} from '../shared/medicalRules';
import type {
  AdminProfile,
  AppLanguage,
  DailySummaryReport,
  LineNotificationLog,
  MedicalRecordRequest,
  MemberProfile,
  MemberStatus,
  RequestStatus,
  SatisfactionDashboardStats,
  SecurityAlert,
  SystemActivityLog,
  UploadedAttachment,
} from '../shared/types';
import { getDeviceSignature } from '../utils/deviceFingerprint';
import {
  exportFullWorkbookForGoogleSheets,
  exportRequestsToExcel,
  triggerPrintablePdfReport,
} from '../utils/exportReports';
import { FIREBASE_META, testConnection } from '../services/firebase';
import { restoreFirestoreToServer, syncServerToFirestore } from '../services/firestoreSync';
import { GoogleSignInButton } from './GoogleSignInButton';
import { QrCodePanel } from './QrCodePanel';

interface AdminMemberRecord extends MemberProfile {
  requestCount?: number;
  pendingRequestCount?: number;
  totalUploadedFileCount?: number;
  deletedFileCount?: number;
}

interface AdminDashboardViewProps {
  language?: AppLanguage;
  currentAdmin: AdminProfile | null;
  adminToken: string | null;
  securityAlerts: SecurityAlert[];
  googleUser: FirebaseGoogleUser | null;
  googleAccessToken: string | null;
  googleAuthLoading: boolean;
  googleAuthError: string | null;
  onGoogleSignIn: () => void;
  onGoogleSignOut: () => void;
  onAdminAuthenticated: (token: string, admin: AdminProfile, alerts: SecurityAlert[]) => void;
  onAdminLogout: () => void;
  onAdminProfileUpdated: (admin: AdminProfile) => void;
  onConfigUpdated?: () => void;
}

type AdminTab = 'requests' | 'members' | 'admins' | 'cloud' | 'security';

const ALL_STATUSES: RequestStatus[] = [
  'submitted',
  'verifying',
  'preparing',
  'ready',
  'shipped',
  'completed',
  'rejected',
];

const ALL_MEMBER_STATUSES: MemberStatus[] = ['active', 'pending_verify', 'suspended'];

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  language = 'th',
  currentAdmin,
  adminToken,
  securityAlerts,
  googleUser,
  googleAccessToken,
  googleAuthLoading,
  googleAuthError,
  onGoogleSignIn,
  onGoogleSignOut,
  onAdminAuthenticated,
  onAdminLogout,
  onAdminProfileUpdated,
  onConfigUpdated,
}) => {
  const isEn = language === 'en';

  // Direct 1-step Admin Login state (No 2FA)
  const [username, setUsername] = useState('admin01');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  // Console state
  const [activeTab, setActiveTab] = useState<AdminTab>('requests');
  const [requests, setRequests] = useState<MedicalRecordRequest[]>([]);
  const [members, setMembers] = useState<AdminMemberRecord[]>([]);
  const [dailySummary, setDailySummary] = useState<DailySummaryReport | null>(null);
  const [satStats, setSatStats] = useState<SatisfactionDashboardStats | null>(null);
  const [admins, setAdmins] = useState<AdminProfile[]>([]);
  const [lineLogs, setLineLogs] = useState<LineNotificationLog[]>([]);
  const [activityLogs, setActivityLogs] = useState<SystemActivityLog[]>([]);
  const [alertsLog, setAlertsLog] = useState<SecurityAlert[]>(securityAlerts);
  const [sheetsStatus, setSheetsStatus] = useState<{
    spreadsheetId: string;
    spreadsheetUrl: string;
    linkedOwnerEmail?: string;
    lineOaId?: string;
    hasServiceAccount: boolean;
    appsScriptConfigured: boolean;
    appsScriptUrl?: string;
    appsScriptTemplate: string;
    lastSheetsSyncAt?: string | null;
    lastSheetsSyncMode?: string | null;
    previewCounts: Record<string, number>;
    previewRows?: Record<string, (string | number | boolean)[][]>;
  } | null>(null);
  const [serverHealth, setServerHealth] = useState<{
    status: 'checking' | 'connected' | 'error';
    environment?: string;
    time?: string;
    message: string;
    firebaseConnected?: boolean;
    firebaseProjectId?: string | null;
    firestoreDatabaseId?: string | null;
    lastFirebaseSyncAt?: string | null;
    firestoreClientStatus?: string;
  }>({
    status: 'checking',
    message: isEn ? 'Checking server connection...' : 'กำลังตรวจสอบการเชื่อมต่อเซิร์ฟเวอร์...',
    firebaseProjectId: FIREBASE_META.projectId,
    firestoreDatabaseId: FIREBASE_META.firestoreDatabaseId,
  });

  // Request Filters & Modals
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [editingRequest, setEditingRequest] = useState<MedicalRecordRequest | null>(null);
  const [nextStatus, setNextStatus] = useState<RequestStatus>('verifying');
  const [nextTracking, setNextTracking] = useState('');
  const [nextNote, setNextNote] = useState('');
  const [requestActionMsg, setRequestActionMsg] = useState<string | null>(null);
  const [previewRequestDocs, setPreviewRequestDocs] = useState<{
    requestCode: string;
    activeIndex: number;
    items: Array<{ label: string; file: UploadedAttachment }>;
  } | null>(null);

  // Registered Member Status Editor
  const [memberSearch, setMemberSearch] = useState('');
  const [editingMember, setEditingMember] = useState<AdminMemberRecord | null>(null);
  const [nextMemberStatus, setNextMemberStatus] = useState<MemberStatus>('active');
  const [nextMemberNote, setNextMemberNote] = useState('');
  const [memberStatusMsg, setMemberStatusMsg] = useState<string | null>(null);
  const [completingMemberId, setCompletingMemberId] = useState<string | null>(null);

  // 6-Admin Editor State
  const [selectedAdminId, setSelectedAdminId] = useState<string>('admin01');
  const [editProfile, setEditProfile] = useState({
    fullName: '',
    roleTitle: '',
    department: '',
    email: '',
    phone: '',
    lineId: '',
  });
  const [pwForm, setPwForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [adminActionMsg, setAdminActionMsg] = useState<string | null>(null);

  // Cloud / Google Sheets / LINE OA Config state
  const [appsScriptUrl, setAppsScriptUrl] = useState('');
  const [activeSpreadsheetId, setActiveSpreadsheetId] = useState(TARGET_SPREADSHEET_ID);
  const [linkedOwnerEmail, setLinkedOwnerEmail] = useState(PHICHIT_HOSPITAL_INFO.defaultLinkedEmail);
  const [lineOaId, setLineOaId] = useState(PHICHIT_HOSPITAL_INFO.defaultLineOaId);
  const [cloudFeedback, setCloudFeedback] = useState<string | null>(null);
  const [cloudBusy, setCloudBusy] = useState(false);
  const [liveSheetInfo, setLiveSheetInfo] = useState<{
    spreadsheetId: string;
    title: string;
    spreadsheetUrl: string;
    sheets: Array<{ sheetId: number; title: string; rowCount: number; columnCount: number }>;
  } | null>(null);
  const [lastCreatedSheet, setLastCreatedSheet] = useState<{
    spreadsheetId: string;
    spreadsheetUrl: string;
    title: string;
  } | null>(null);
  const [sheetsConfirmAction, setSheetsConfirmAction] = useState<{
    type: 'sync' | 'create';
    title: string;
    description: string;
    spreadsheetId: string;
    tabs: string[];
    recordSummary: Array<{ label: string; count: number }>;
    newSpreadsheetTitle: string;
  } | null>(null);
  const [testLineMsg, setTestLineMsg] = useState('');
  const [testLineRecipientId, setTestLineRecipientId] = useState('');
  const [copiedScript, setCopiedScript] = useState(false);

  const checkServerHealth = useCallback(async () => {
    setServerHealth((prev) => ({
      ...prev,
      status: 'checking',
      message: 'กำลังทดสอบการเชื่อมต่อเซิร์ฟเวอร์...',
    }));
    try {
      const [res, clientFbState] = await Promise.all([
        fetch('/api/health', { cache: 'no-store' }),
        testConnection(),
      ]);
      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('application/json')) {
        setServerHealth({
          status: 'error',
          message: `เซิร์ฟเวอร์ตอบกลับไม่ถูกต้อง (HTTP ${res.status})`,
          firebaseProjectId: FIREBASE_META.projectId,
          firestoreDatabaseId: FIREBASE_META.firestoreDatabaseId,
          firestoreClientStatus: clientFbState,
        });
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        time?: string;
        environment?: string;
        firebaseConnected?: boolean;
        firebaseProjectId?: string | null;
        firestoreDatabaseId?: string | null;
        lastFirebaseSyncAt?: string | null;
      };
      if (data.ok) {
        setServerHealth({
          status: 'connected',
          environment: data.environment || 'node',
          time: data.time,
          message: 'เชื่อมต่อเซิร์ฟเวอร์ API พร้อมใช้งาน',
          firebaseConnected: Boolean(data.firebaseConnected),
          firebaseProjectId: data.firebaseProjectId || FIREBASE_META.projectId,
          firestoreDatabaseId: data.firestoreDatabaseId || FIREBASE_META.firestoreDatabaseId,
          lastFirebaseSyncAt: data.lastFirebaseSyncAt || null,
          firestoreClientStatus: clientFbState,
        });
      } else {
        setServerHealth({
          status: 'error',
          message: 'เซิร์ฟเวอร์ไม่พร้อมให้บริการ',
          firebaseProjectId: FIREBASE_META.projectId,
          firestoreDatabaseId: FIREBASE_META.firestoreDatabaseId,
          firestoreClientStatus: clientFbState,
        });
      }
    } catch {
      setServerHealth({
        status: 'error',
        message: 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ /api/health ได้',
        firebaseProjectId: FIREBASE_META.projectId,
        firestoreDatabaseId: FIREBASE_META.firestoreDatabaseId,
      });
    }
  }, []);

  const loadConsoleData = useCallback(async () => {
    if (!adminToken) return;
    const headers = { Authorization: `Bearer ${adminToken}` };
    try {
      const [reqRes, memRes, admRes, satRes, lineRes, shRes, actRes, altRes] = await Promise.all([
        fetch('/api/admin/requests', { headers }),
        fetch('/api/admin/members', { headers }),
        fetch('/api/admins', { headers }),
        fetch('/api/satisfaction/stats'),
        fetch('/api/admin/line/logs', { headers }),
        fetch('/api/sheets/status'),
        fetch('/api/admin/activity-logs', { headers }),
        fetch('/api/admin/security-alerts', { headers }),
      ]);
      if (reqRes.ok) {
        const d = (await reqRes.json()) as {
          requests: MedicalRecordRequest[];
          dailySummary: DailySummaryReport;
        };
        setRequests(d.requests);
        setDailySummary(d.dailySummary);
      }
      if (memRes.ok) {
        const d = (await memRes.json()) as { members: AdminMemberRecord[] };
        setMembers(d.members || []);
      }
      if (admRes.ok) {
        const d = (await admRes.json()) as { admins: AdminProfile[] };
        setAdmins(d.admins);
      }
      if (satRes.ok) {
        const d = (await satRes.json()) as { stats: SatisfactionDashboardStats };
        setSatStats(d.stats);
      }
      if (lineRes.ok) {
        const d = (await lineRes.json()) as { logs: LineNotificationLog[] };
        setLineLogs(d.logs);
      }
      if (shRes.ok) {
        const d = await shRes.json();
        setSheetsStatus(d);
        if (d.spreadsheetId) setActiveSpreadsheetId(d.spreadsheetId);
        if (d.linkedOwnerEmail) setLinkedOwnerEmail(d.linkedOwnerEmail);
        if (d.lineOaId) setLineOaId(d.lineOaId);
        if (typeof d.appsScriptUrl === 'string') setAppsScriptUrl(d.appsScriptUrl);
      }
      if (actRes.ok) {
        const d = (await actRes.json()) as { logs: SystemActivityLog[] };
        setActivityLogs(d.logs || []);
      }
      if (altRes.ok) {
        const d = (await altRes.json()) as { alerts: SecurityAlert[] };
        setAlertsLog(d.alerts);
      }
      await checkServerHealth();
    } catch {
      setServerHealth({
        status: 'error',
        message: 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ในขณะนี้',
      });
    }
  }, [adminToken, checkServerHealth]);

  useEffect(() => {
    if (currentAdmin && adminToken) {
      setSelectedAdminId(currentAdmin.id);
      void loadConsoleData();
    }
  }, [currentAdmin, adminToken, loadConsoleData]);

  useEffect(() => {
    const found = admins.find((a) => a.id === selectedAdminId);
    if (found) {
      setEditProfile({
        fullName: found.fullName,
        roleTitle: found.roleTitle,
        department: found.department,
        email: found.email,
        phone: found.phone,
        lineId: found.lineId,
      });
    }
  }, [admins, selectedAdminId]);

  const performAdminLogin = async (useQuickAccess: boolean, targetUsername = username) => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      const dev = getDeviceSignature();
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: targetUsername,
          password: useQuickAccess ? '' : password,
          quickAccess: useQuickAccess,
          roleType: 'admin',
          deviceFingerprint: dev.fingerprint,
          deviceLabel: dev.label,
        }),
      });
      const data = (await res.json()) as {
        token?: string;
        user?: AdminProfile;
        alerts?: SecurityAlert[];
        error?: string;
      };
      if (!res.ok || !data.token || !data.user) {
        setAuthError(
          data.error ||
            (isEn ? 'Unable to sign in to admin console' : 'ไม่สามารถเข้าสู่ระบบผู้ดูแลระบบได้')
        );
        return;
      }
      setPassword('');
      onAdminAuthenticated(data.token, data.user, data.alerts || []);
    } catch {
      setAuthError(isEn ? 'Cannot connect to server' : 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    await performAdminLogin(password.trim().length === 0);
  };

  const handleUpdateRequestStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRequest || !adminToken) return;
    setRequestActionMsg(null);
    const res = await fetch(`/api/admin/requests/${editingRequest.id}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        status: nextStatus,
        trackingNumber: nextTracking,
        note: nextNote,
      }),
    });
    const data = (await res.json()) as {
      request?: MedicalRecordRequest;
      filesAutoDeletedCount?: number;
      error?: string;
    };
    if (!res.ok) {
      setRequestActionMsg(
        data.error || (isEn ? 'Unable to update request status.' : 'ไม่สามารถอัปเดตสถานะคำขอได้')
      );
      return;
    }
    const deletedCount = data.filesAutoDeletedCount ?? 0;
    const statusLabel = getRequestStatusLabel(nextStatus, language);
    setRequestActionMsg(
      deletedCount > 0
        ? isEn
          ? `Updated ${editingRequest.requestCode} to "${statusLabel}". ${deletedCount} uploaded member files were automatically deleted (PDPA).`
          : `อัปเดตคำขอ ${editingRequest.requestCode} เป็น "${statusLabel}" และลบไฟล์ที่สมาชิกอัปโหลดไว้จำนวน ${deletedCount} ไฟล์อัตโนมัติตาม PDPA เรียบร้อยแล้ว`
        : isEn
          ? `Updated ${editingRequest.requestCode} to "${statusLabel}" and sent LINE notification.`
          : `อัปเดตสถานะคำขอ ${editingRequest.requestCode} เป็น "${statusLabel}" และส่งแจ้งเตือน LINE เรียบร้อยแล้ว`
    );
    setEditingRequest(null);
    await loadConsoleData();
  };

  const handleCompleteMemberRequests = async (member: AdminMemberRecord) => {
    if (!adminToken) return;
    setMemberStatusMsg(null);
    setCompletingMemberId(member.id);
    try {
      const res = await fetch(`/api/admin/members/${member.id}/complete-requests`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          note: isEn
            ? 'Completed by admin — uploaded files auto-deleted under PDPA'
            : 'เจ้าหน้าที่ดำเนินการเสร็จสิ้นและลบไฟล์ที่อัปโหลดอัตโนมัติ (PDPA)',
        }),
      });
      const data = (await res.json()) as {
        updatedRequestCount?: number;
        filesAutoDeletedCount?: number;
        affectedCodes?: string[];
        error?: string;
      };
      if (!res.ok) {
        setMemberStatusMsg(
          data.error ||
            (isEn
              ? 'No pending requests or uploaded files found for this member.'
              : 'ไม่มีคำขอหรือไฟล์อัปโหลดคงค้างของสมาชิกท่านนี้')
        );
        return;
      }
      const codesText = (data.affectedCodes || []).join(', ');
      const purgedCount = data.filesAutoDeletedCount ?? 0;
      setMemberStatusMsg(
        isEn
          ? `Completed requests (${codesText || data.updatedRequestCount || 0}) for ${member.fullName} and auto-deleted ${purgedCount} uploaded files (PDPA).`
          : `ปิดรายการคำขอของสมาชิก "${member.fullName}" (${codesText || `${data.updatedRequestCount ?? 0} รายการ`}) และลบไฟล์ที่อัปโหลดอัตโนมัติ ${purgedCount} ไฟล์ตาม PDPA เรียบร้อยแล้ว`
      );
      await loadConsoleData();
    } catch {
      setMemberStatusMsg(
        isEn ? 'Failed to connect to server.' : 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้ในขณะนี้'
      );
    } finally {
      setCompletingMemberId(null);
    }
  };

  const handleUpdateMemberStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember || !adminToken) return;
    setMemberStatusMsg(null);
    const res = await fetch(`/api/admin/members/${editingMember.id}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        memberStatus: nextMemberStatus,
        statusNote: nextMemberNote,
      }),
    });
    const data = (await res.json()) as { member?: MemberProfile; error?: string };
    if (!res.ok || !data.member) {
      setMemberStatusMsg(
        data.error || (isEn ? 'Failed to update member status' : 'อัปเดตสถานะสมาชิกไม่สำเร็จ')
      );
      return;
    }
    const label = getMemberStatusLabel(data.member.memberStatus, language);
    setMemberStatusMsg(
      isEn
        ? `Updated member "${data.member.fullName}" to "${label}" and logged to LINE & Google Sheets.`
        : `อัปเดตสถานะสมาชิก "${data.member.fullName}" เป็น "${label}" และแจ้งเตือน LINE พร้อมบันทึกลง Google Sheets แล้ว`
    );
    setEditingMember(null);
    await loadConsoleData();
  };

  const handleSaveAdminProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setAdminActionMsg(null);
    const res = await fetch(`/api/admins/${selectedAdminId}/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify(editProfile),
    });
    const data = (await res.json()) as { admin?: AdminProfile; error?: string };
    if (!res.ok || !data.admin) {
      setAdminActionMsg(data.error || 'ไม่สามารถอัปเดตข้อมูลได้');
      return;
    }
    if (currentAdmin && data.admin.id === currentAdmin.id) {
      onAdminProfileUpdated(data.admin);
    }
    setAdminActionMsg(`บันทึกข้อมูลส่วนตัวของ ${data.admin.username} เรียบร้อยแล้ว`);
    await loadConsoleData();
  };

  const handleChangeAdminPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setAdminActionMsg(null);
    if (pwForm.newPassword.length < 4) {
      setAdminActionMsg(isEn ? 'Password must be at least 4 characters' : 'รหัสผ่านใหม่ต้องมีอย่างน้อย 4 ตัวอักษร');
      return;
    }
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      setAdminActionMsg(isEn ? 'Passwords do not match' : 'รหัสผ่านใหม่และการยืนยันรหัสผ่านไม่ตรงกัน');
      return;
    }
    const res = await fetch(`/api/admins/${selectedAdminId}/password`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        newPassword: pwForm.newPassword,
      }),
    });
    const data = (await res.json()) as { message?: string; error?: string };
    if (!res.ok) {
      setAdminActionMsg(data.error || 'ตั้งรหัสผ่านไม่สำเร็จ');
      return;
    }
    setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    setAdminActionMsg(data.message || 'ตั้งรหัสผ่านเรียบร้อยแล้ว');
    await loadConsoleData();
  };

  const buildRecordSummary = () => {
    const counts = sheetsStatus?.previewCounts || {};
    return [
      { label: 'Members (ข้อมูลสมาชิกทั้งหมด)', count: counts.Members ?? 0 },
      { label: 'Requests (คำขอประวัติการรักษาทั้งหมด)', count: counts.Requests ?? 0 },
      { label: 'Satisfaction (ผลความพึงพอใจ Emoji 1–5)', count: counts.Satisfaction ?? 0 },
      { label: 'AuthAndSystemLogs (เข้า-ออกระบบ & กิจกรรม)', count: counts.AuthAndSystemLogs ?? 0 },
      { label: 'Notifications (ประวัติแจ้งเตือน LINE)', count: counts.Notifications ?? 0 },
      { label: 'AdminAccounts (บัญชีผู้ดูแลระบบ 6 บัญชี)', count: counts.AdminAccounts ?? 0 },
      { label: 'SecurityAlerts (ประวัติแจ้งเตือนความปลอดภัย)', count: counts.SecurityAlerts ?? 0 },
      { label: 'SummaryOverview (สรุปสถิติและภาพรวมระบบ)', count: counts.SummaryOverview ?? 0 },
    ];
  };

  const handleInspectLiveSheet = async () => {
    if (!adminToken || !googleAccessToken) return;
    setCloudFeedback(null);
    setCloudBusy(true);
    try {
      const res = await fetch(
        `/api/sheets/live-inspect?spreadsheetId=${encodeURIComponent(activeSpreadsheetId)}`,
        {
          headers: {
            Authorization: `Bearer ${adminToken}`,
            'X-Google-Access-Token': googleAccessToken,
          },
        }
      );
      const data = await res.json();
      if (!res.ok) {
        setCloudFeedback(data.error || 'ไม่สามารถตรวจสอบข้อมูลสเปรดชีตจริงได้');
        return;
      }
      setLiveSheetInfo(data);
      setCloudFeedback(`ตรวจสอบสเปรดชีต "${data.title}" (${data.sheets.length} แท็บ) สำเร็จ`);
    } catch {
      setCloudFeedback('เกิดข้อผิดพลาดระหว่างเชื่อมต่อ Google Sheets API');
    } finally {
      setCloudBusy(false);
    }
  };

  const handleSyncFirebaseFirestore = async () => {
    if (!adminToken) return;
    if (!googleUser) {
      setCloudFeedback('กรุณาลงชื่อเข้าใช้ด้วย Google ก่อนซิงค์ข้อมูลระหว่างเซิร์ฟเวอร์กับ Firebase Firestore');
      onGoogleSignIn();
      return;
    }
    setCloudFeedback(null);
    setCloudBusy(true);
    try {
      const result = await syncServerToFirestore(adminToken);
      setCloudFeedback(
        `ซิงค์ข้อมูลเซิร์ฟเวอร์ขึ้น Firebase Firestore สำเร็จ (คำขอ ${result.syncedCounts.requests} · สมาชิก ${result.syncedCounts.members} · ประเมิน ${result.syncedCounts.satisfaction})`
      );
      await loadConsoleData();
    } catch (err) {
      setCloudFeedback(err instanceof Error ? err.message : 'ไม่สามารถซิงค์ข้อมูลขึ้น Firebase ได้');
    } finally {
      setCloudBusy(false);
    }
  };

  const handleRestoreFirebaseToServer = async () => {
    if (!adminToken) return;
    if (!googleUser) {
      setCloudFeedback('กรุณาลงชื่อเข้าใช้ด้วย Google ก่อนดึงข้อมูลจาก Firebase ลงเซิร์ฟเวอร์');
      onGoogleSignIn();
      return;
    }
    setCloudFeedback(null);
    setCloudBusy(true);
    try {
      const result = await restoreFirestoreToServer(adminToken);
      setCloudFeedback(result.message);
      await loadConsoleData();
      onConfigUpdated?.();
    } catch (err) {
      setCloudFeedback(err instanceof Error ? err.message : 'ไม่สามารถกู้คืนข้อมูลจาก Firebase ลงเซิร์ฟเวอร์ได้');
    } finally {
      setCloudBusy(false);
    }
  };

  const canDirectSyncGoogleSheets = Boolean(
    googleAccessToken || sheetsStatus?.hasServiceAccount || sheetsStatus?.appsScriptConfigured
  );

  const requestConfirmSyncSheets = () => {
    setSheetsConfirmAction({
      type: 'sync',
      title: 'ยืนยันการซิงค์และบันทึกข้อมูลทั้งหมดลง Google Sheets (8 แท็บ)',
      description: `ระบบจะบันทึกข้อมูลทั้งหมดครบ 8 แท็บลงในสเปรดชีต ID: ${activeSpreadsheetId} (ผูกกับอีเมล ${linkedOwnerEmail})${
        googleAccessToken ? ' ผ่านบัญชี Google ที่เชื่อมต่อ' : ''
      }`,
      spreadsheetId: activeSpreadsheetId,
      tabs: [
        'Members',
        'Requests',
        'Satisfaction',
        'AuthAndSystemLogs',
        'Notifications',
        'AdminAccounts',
        'SecurityAlerts',
        'SummaryOverview',
      ],
      recordSummary: buildRecordSummary(),
      newSpreadsheetTitle: '',
    });
  };

  const requestConfirmCreateSpreadsheet = () => {
    if (!googleAccessToken) {
      setCloudFeedback('กรุณาลงชื่อเข้าใช้ด้วย Google ก่อนสร้างไฟล์ Google Sheet ใหม่บน Google Drive');
      onGoogleSignIn();
      return;
    }
    const defaultTitle = `รพ_พิจิตร_ระบบขอประวัติการรักษา_${new Date().toISOString().slice(0, 10)}`;
    setSheetsConfirmAction({
      type: 'create',
      title: 'ยืนยันการสร้างไฟล์ Google Sheet ใหม่และผูกกับอีเมล',
      description: `ระบบจะสร้างไฟล์ Google Sheets ใหม่บน Google Drive พร้อมบันทึกข้อมูลทั้งหมดครบทั้ง 8 แท็บ และแชร์สิทธิ์ให้ ${linkedOwnerEmail}`,
      spreadsheetId: '(สร้างไฟล์ใหม่)',
      tabs: [
        'Members',
        'Requests',
        'Satisfaction',
        'AuthAndSystemLogs',
        'Notifications',
        'AdminAccounts',
        'SecurityAlerts',
        'SummaryOverview',
      ],
      recordSummary: buildRecordSummary(),
      newSpreadsheetTitle: defaultTitle,
    });
  };

  const handleExportGoogleSheetsWorkbook = async () => {
    setCloudFeedback(null);
    let previewRows = sheetsStatus?.previewRows;
    if (!previewRows) {
      try {
        const res = await fetch('/api/sheets/status');
        if (res.ok) {
          const data = await res.json();
          setSheetsStatus(data);
          previewRows = data.previewRows;
        }
      } catch {
        setCloudFeedback('ไม่สามารถดึงข้อมูลจากเซิร์ฟเวอร์เพื่อสร้างไฟล์ได้');
        return;
      }
    }
    if (!previewRows) {
      setCloudFeedback('ไม่พบข้อมูลสำหรับสร้างไฟล์สเปรดชีต');
      return;
    }
    await exportFullWorkbookForGoogleSheets(previewRows);
    setCloudFeedback('ดาวน์โหลดไฟล์ .xlsx (8 แท็บข้อมูลทั้งหมดพร้อมนำเข้า Google Sheets) เรียบร้อยแล้ว');
  };

  const executeConfirmedSheetsAction = async () => {
    if (!adminToken || !sheetsConfirmAction) return;
    const action = sheetsConfirmAction;
    setSheetsConfirmAction(null);
    setCloudFeedback(null);
    setCloudBusy(true);

    const headers: Record<string, string> = {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json',
    };
    if (googleAccessToken) {
      headers['X-Google-Access-Token'] = googleAccessToken;
    }

    try {
      if (action.type === 'sync') {
        const res = await fetch('/api/sheets/sync', {
          method: 'POST',
          headers,
          body: JSON.stringify({ spreadsheetId: action.spreadsheetId }),
        });
        const data = (await res.json()) as {
          message?: string;
          error?: string;
        };
        setCloudFeedback(data.message || data.error || 'ดำเนินการซิงค์แล้ว');
        await loadConsoleData();
      } else if (action.type === 'create') {
        const res = await fetch('/api/sheets/create', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            title: action.newSpreadsheetTitle,
            linkedOwnerEmail,
          }),
        });
        const data = (await res.json()) as {
          spreadsheetId?: string;
          spreadsheetUrl?: string;
          title?: string;
          message?: string;
          error?: string;
        };
        if (res.ok && data.spreadsheetId) {
          setActiveSpreadsheetId(data.spreadsheetId);
          setLastCreatedSheet({
            spreadsheetId: data.spreadsheetId,
            spreadsheetUrl:
              data.spreadsheetUrl ||
              `https://docs.google.com/spreadsheets/d/${data.spreadsheetId}/edit`,
            title: data.title || action.newSpreadsheetTitle,
          });
        }
        setCloudFeedback(data.message || data.error || 'สร้างไฟล์ Google Sheet ใหม่แล้ว');
        await loadConsoleData();
      }
    } catch {
      setCloudFeedback('เกิดข้อผิดพลาดในการดำเนินการกับ Google Sheets');
    } finally {
      setCloudBusy(false);
    }
  };

  const handleSaveCloudAndLineConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    const res = await fetch('/api/sheets/config', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        spreadsheetId: activeSpreadsheetId,
        appsScriptUrl,
        linkedOwnerEmail,
        lineOaId,
      }),
    });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    setCloudFeedback(
      data.ok
        ? 'บันทึกการตั้งค่า Spreadsheet ID, อีเมล, LINE OA และ Apps Script URL เรียบร้อยแล้ว'
        : data.error || 'บันทึกการตั้งค่าไม่สำเร็จ'
    );
    if (data.ok) {
      onConfigUpdated?.();
    }
    await loadConsoleData();
  };

  const handleTestLine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    const res = await fetch('/api/admin/line/test', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        message: testLineMsg,
        lineUserId: testLineRecipientId.trim() || undefined,
      }),
    });
    if (res.ok) {
      setTestLineMsg('');
      setTestLineRecipientId('');
      await loadConsoleData();
    }
  };

  const filteredRequests = requests.filter((r) => {
    const matchStatus = statusFilter === 'all' || r.status === statusFilter;
    const q = searchTerm.trim().toLowerCase();
    const matchText =
      !q ||
      r.requestCode.toLowerCase().includes(q) ||
      r.applicantName.toLowerCase().includes(q) ||
      r.nationalId.includes(q);
    return matchStatus && matchText;
  });

  const filteredMembers = members.filter((m) => {
    const q = memberSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      m.fullName.toLowerCase().includes(q) ||
      m.email.toLowerCase().includes(q) ||
      m.nationalId.includes(q) ||
      (m.lineUserId || '').toLowerCase().includes(q)
    );
  });

  if (!currentAdmin || !adminToken) {
    return (
      <div className="mx-auto max-w-md space-y-6">
        <div className="text-center">
          <img
            src="/assets/aistudio/________________fc113435.jpg"
            alt={isEn ? 'Phichit Hospital Logo' : 'ตราสัญลักษณ์ โรงพยาบาลพิจิตร'}
            referrerPolicy="no-referrer"
            className="mx-auto mb-3 h-20 w-20 rounded-xl border border-blue-200 bg-white p-1.5 object-contain shadow-xs"
          />
          <h1 className="text-2xl font-bold text-[#0f346b] dark:text-white">
            {isEn
              ? 'Phichit Hospital Admin Sign In (6 Accounts)'
              : 'เข้าสู่ระบบผู้ดูแลระบบ รพ.พิจิตร (6 บัญชี)'}
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            {isEn
              ? 'Select an admin role (admin01–admin06) to sign in immediately without 2FA or device locks.'
              : 'เลือกบัญชีผู้ดูแลระบบ (admin01 – admin06) แล้วกดเข้าสู่ระบบทันที ไม่ติดระบบยืนยันตัวตน 2 ชั้นหรือล็อกอุปกรณ์'}
          </p>
        </div>

        {authError && (
          <div role="alert" className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200">
            {authError}
          </div>
        )}

        <form
          onSubmit={handleAdminLogin}
          className="space-y-4 rounded-2xl border border-blue-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900"
        >
          <div>
            <label htmlFor="admin-username" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              {isEn ? 'Admin Account (6 Roles)' : 'เลือกไอดีผู้ดูแลระบบ (6 บัญชี)'}
            </label>
            <select
              id="admin-username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              <option value="admin01">
                {isEn ? 'admin01 — Head Admin (Super Admin)' : 'admin01 — หัวหน้าผู้ดูแลระบบ (Super Admin)'}
              </option>
              <option value="admin02">
                {isEn ? 'admin02 — Document Officer 1' : 'admin02 — เจ้าหน้าที่ตรวจสอบคำร้อง 1'}
              </option>
              <option value="admin03">
                {isEn ? 'admin03 — Document Officer 2' : 'admin03 — เจ้าหน้าที่ตรวจสอบคำร้อง 2'}
              </option>
              <option value="admin04">
                {isEn ? 'admin04 — Medical Record Copy Officer' : 'admin04 — เจ้าหน้าที่จัดทำสำเนาเวชระเบียน'}
              </option>
              <option value="admin05">
                {isEn ? 'admin05 — Finance & Postal Officer' : 'admin05 — เจ้าหน้าที่การเงินและไปรษณีย์'}
              </option>
              <option value="admin06">
                {isEn ? 'admin06 — Data Quality & Security Officer' : 'admin06 — เจ้าหน้าที่คุณภาพและความปลอดภัยข้อมูล'}
              </option>
            </select>
          </div>

          <button
            type="button"
            disabled={authLoading}
            onClick={() => void performAdminLogin(true)}
            className="min-h-[46px] w-full rounded-lg bg-[#1b4b91] py-2.5 text-sm font-semibold text-white hover:bg-[#143970] disabled:opacity-60 dark:bg-blue-600"
          >
            {authLoading
              ? isEn
                ? 'Signing in...'
                : 'กำลังเข้าสู่ระบบ...'
              : isEn
                ? `Sign In Directly as ${username}`
                : `เข้าสู่ระบบผู้ดูแลทันที (${username})`}
          </button>

          <div className="border-t border-slate-100 pt-4 dark:border-slate-800">
            <label htmlFor="admin-password" className="block text-xs font-medium text-slate-600 dark:text-slate-300">
              {isEn ? 'Or enter custom admin password (optional)' : 'หรือกรอกรหัสผ่านที่ตั้งไว้ (ไม่บังคับ)'}
            </label>
            <div className="mt-1.5 flex gap-2">
              <input
                id="admin-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={isEn ? 'Optional password' : 'รหัสผ่าน (ถ้าตั้งไว้)'}
                className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              <button
                type="submit"
                disabled={authLoading}
                className="rounded-lg border border-[#1b4b91] bg-white px-3.5 py-2 text-xs font-semibold text-[#1b4b91] hover:bg-blue-50 disabled:opacity-60 dark:border-blue-500 dark:bg-slate-900 dark:text-blue-300 whitespace-nowrap shrink-0"
              >
                {isEn ? 'Sign In' : 'เข้าด้วยรหัส'}
              </button>
            </div>
          </div>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Admin Header */}
      <div className="no-print flex flex-wrap items-center justify-between gap-4 border-b border-blue-200 pb-4 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <img
            src={currentAdmin.avatarUrl}
            alt={currentAdmin.fullName}
            referrerPolicy="no-referrer"
            className="h-12 w-12 rounded-full border border-blue-200 object-cover dark:border-slate-700"
          />
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              {isEn ? 'Phichit Hospital Admin Console' : 'แดชบอร์ดผู้ดูแลระบบ รพ.พิจิตร'} · {currentAdmin.fullName}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono font-semibold text-[#1b4b91] dark:text-blue-300">{currentAdmin.username}</span> · {currentAdmin.roleTitle} · {currentAdmin.department}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={cloudBusy}
            onClick={requestConfirmSyncSheets}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-[#1b4b91] px-3.5 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#143970] disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500 whitespace-nowrap shrink-0"
          >
            <Cloud className="h-4 w-4" aria-hidden="true" />
            <span>
              {cloudBusy
                ? isEn
                  ? 'Syncing Google Sheets...'
                  : 'กำลังซิงค์ Google Sheets...'
                : isEn
                  ? 'Sync Google Sheets'
                  : 'ซิงค์ Google Sheets'}
            </span>
          </button>
          {dailySummary && (
            <>
              <button
                type="button"
                onClick={() => void exportRequestsToExcel(requests, dailySummary, satStats || undefined)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-blue-300 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-900 hover:bg-blue-100 dark:border-blue-700 dark:bg-blue-950/50 dark:text-blue-200 whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                <span>{isEn ? 'Export Excel (.xlsx)' : 'ส่งออก Excel (.xlsx)'}</span>
              </button>
              <button
                type="button"
                onClick={triggerPrintablePdfReport}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 whitespace-nowrap shrink-0"
              >
                <Printer className="h-4 w-4" aria-hidden="true" />
                <span>{isEn ? 'Print / PDF' : 'พิมพ์ / PDF'}</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onAdminLogout}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 dark:border-red-800 dark:bg-slate-900 dark:text-red-300 whitespace-nowrap shrink-0"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>{isEn ? 'Sign Out' : 'ออกจากระบบ'}</span>
          </button>
        </div>
      </div>

      {cloudFeedback && activeTab !== 'cloud' && (
        <div
          role="status"
          className="no-print flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-300 bg-blue-50 px-4 py-3 text-sm font-medium text-blue-900 dark:border-blue-700 dark:bg-blue-950/40 dark:text-blue-100"
        >
          <span>{cloudFeedback}</span>
          <a
            href={`https://docs.google.com/spreadsheets/d/${activeSpreadsheetId}/edit`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-bold text-[#1b4b91] hover:underline dark:text-blue-300"
          >
            <span>{isEn ? 'Open Google Sheet' : 'เปิดไฟล์ Google Sheet'}</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>
      )}

      {/* Admin Sub-Navigation Tabs */}
      <div className="no-print flex flex-wrap gap-1.5 rounded-xl border border-blue-200/80 bg-blue-50/70 p-1 dark:border-slate-800 dark:bg-slate-900">
        {(
          [
            { id: 'requests', label: isEn ? 'Daily Summary & Requests' : 'สรุปรายวันและคำขอ', icon: RefreshCw },
            { id: 'members', label: isEn ? 'Registered Members & PDPA' : 'สมาชิกที่ลงทะเบียน & ลบไฟล์', icon: UserCheck },
            { id: 'admins', label: isEn ? '6 Admins & Passwords' : 'ผู้ดูแล 6 บัญชี & สร้างรหัสผ่าน', icon: Users },
            { id: 'cloud', label: isEn ? 'Google Sheets & QR Code' : 'Google Sheets & QR Code', icon: Server },
            { id: 'security', label: isEn ? 'LINE Replies & System Logs' : 'แจ้งเตือน LINE & กิจกรรมระบบ', icon: ShieldCheck },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#1b4b91] text-white shadow-xs dark:bg-blue-600'
                  : 'text-slate-700 hover:text-[#0f346b] dark:text-slate-300 dark:hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: DAILY SUMMARY & REQUEST MANAGEMENT */}
      {activeTab === 'requests' && (
        <div className="space-y-6">
          {dailySummary && (
            <section
              aria-label={isEn ? 'Daily Request Summary' : 'สรุปรายงานสถานะคำขอรายวัน'}
              className="space-y-4"
            >
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {isEn ? 'Daily Request Summary' : 'สรุปรายงานสถานะคำขอรายวัน'} ({dailySummary.date})
                </h2>
              </div>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
                <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isEn ? 'Requests Today' : 'คำขอวันนี้'}
                  </p>
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                    {dailySummary.totalToday}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isEn ? 'Total Requests' : 'คำขอทั้งหมด'}
                  </p>
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                    {dailySummary.totalAllTime}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isEn ? 'In Progress' : 'รอดำเนินการ/กำลังทำ'}
                  </p>
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-amber-700 dark:text-amber-400">
                    {dailySummary.byStatus.submitted +
                      dailySummary.byStatus.verifying +
                      dailySummary.byStatus.preparing}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isEn ? 'Ready / Completed' : 'พร้อมรับ/จัดส่งแล้ว'}
                  </p>
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-blue-700 dark:text-blue-400">
                    {dailySummary.byStatus.ready +
                      dailySummary.byStatus.shipped +
                      dailySummary.byStatus.completed}
                  </p>
                </div>
                <div className="col-span-2 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:col-span-1">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {isEn ? 'Fees Today' : 'ค่าธรรมเนียมวันนี้'}
                  </p>
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#1b4b91] dark:text-blue-300">
                    {dailySummary.revenueTodayBaht.toLocaleString()} ฿
                  </p>
                </div>
              </div>
            </section>
          )}

          {requestActionMsg && (
            <div
              role="status"
              className="rounded-xl border border-blue-300 bg-blue-50 px-4 py-3 text-sm font-medium text-blue-900 dark:border-blue-700 dark:bg-blue-950/40 dark:text-blue-100"
            >
              {requestActionMsg}
            </div>
          )}

          {/* Filter & Search Bar */}
          <div className="no-print flex flex-wrap items-center justify-between gap-3">
            <input
              type="search"
              aria-label={isEn ? 'Search requests in admin' : 'ค้นหาคำขอในหน้าผู้ดูแล'}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={isEn ? 'Search by code, name, or National ID...' : 'ค้นหาด้วยรหัสคำขอ ชื่อ หรือเลขบัตร...'}
              className="min-h-[40px] w-full max-w-sm rounded-lg border border-slate-300 bg-white px-3.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            <select
              aria-label={isEn ? 'Filter by request status' : 'กรองตามสถานะคำขอ'}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value="all">
                {isEn ? `All Statuses (${requests.length})` : `ทุกสถานะ (${requests.length})`}
              </option>
              {ALL_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {getRequestStatusLabel(st, language)}
                </option>
              ))}
            </select>
          </div>

          {/* Requests Table */}
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                  <th className="px-4 py-3 font-semibold">{isEn ? 'Request Code' : 'รหัสคำขอ'}</th>
                  <th className="px-4 py-3 font-semibold">{isEn ? 'Applicant / National ID' : 'ผู้ยื่นคำขอ / บัตร ปชช.'}</th>
                  <th className="px-4 py-3 font-semibold">{isEn ? 'Case Type & Delivery' : 'ประเภทคำขอ & ช่องทางรับ'}</th>
                  <th className="px-4 py-3 text-right font-semibold">{isEn ? 'Fee' : 'ค่าธรรมเนียม'}</th>
                  <th className="px-4 py-3 font-semibold">{isEn ? 'Status' : 'สถานะ'}</th>
                  <th className="no-print px-4 py-3 text-right font-semibold">{isEn ? 'Actions' : 'จัดการ'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredRequests.map((req) => {
                  const caseOpt = getCaseTypeOption(req.caseType);
                  const attCount = countRequestAttachments(req.attachments);
                  const deletedCount = req.deletedAttachmentCount ?? 0;
                  return (
                    <tr key={req.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      <td className="px-4 py-3 font-mono text-xs font-bold text-[#1b4b91] dark:text-blue-300 whitespace-nowrap">
                        {req.requestCode}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900 dark:text-white">{req.applicantName}</p>
                        <p className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                          {req.maskedNationalId} · {req.phone}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900 dark:text-white">
                          {isEn ? caseOpt.labelEn : caseOpt.label}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {req.reasonLabel} · {req.deliveryMethod === 'self' ? (isEn ? 'Hospital Pickup' : 'รับด้วยตัวเอง') : isEn ? 'Postal EMS' : 'ไปรษณีย์'}
                          {req.isProxy ? (isEn ? ' · Proxy' : ' · มอบอำนาจ') : ''}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
                        {req.feeBaht} ฿
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                          {getRequestStatusLabel(req.status, language)}
                        </span>
                      </td>
                      <td className="no-print px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {attCount > 0 ? (
                            <button
                              type="button"
                              onClick={() => {
                                const docs = listRequestAttachments(req.attachments, language);
                                setPreviewRequestDocs({
                                  requestCode: req.requestCode,
                                  activeIndex: 0,
                                  items: docs,
                                });
                              }}
                              className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                              {isEn ? `View Files (${attCount})` : `ดูเอกสาร (${attCount})`}
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-800 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300">
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>
                                {isEn
                                  ? `Auto-deleted (PDPA · ${deletedCount})`
                                  : `ลบไฟล์อัตโนมัติแล้ว (${deletedCount} ไฟล์)`}
                              </span>
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setEditingRequest(req);
                              setNextStatus(req.status);
                              setNextTracking(req.trackingNumber || '');
                              setNextNote(req.adminNote || '');
                            }}
                            className="rounded-md bg-[#1b4b91] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#143970] dark:bg-blue-600"
                          >
                            {isEn ? 'Update Status' : 'อัปเดตสถานะ'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: REGISTERED MEMBERS & STATUS UPDATES + PDPA FILE PURGE */}
      {activeTab === 'members' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                {isEn
                  ? `Registered Members (${members.length} accounts)`
                  : `รายชื่อสมาชิกที่ลงทะเบียน (${members.length} บัญชี)`}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isEn
                  ? 'Update member status or complete pending requests to automatically purge uploaded files under PDPA.'
                  : 'ผู้ดูแลระบบสามารถอัปเดตสถานะสมาชิกและกดเสร็จสิ้นรายการเพื่อให้ระบบลบไฟล์ที่อัปโหลดออกอัตโนมัติ (PDPA) พร้อมแจ้งเตือนทาง LINE'}
              </p>
            </div>
            <input
              type="search"
              aria-label={isEn ? 'Search registered members' : 'ค้นหาสมาชิกที่ลงทะเบียน'}
              value={memberSearch}
              onChange={(e) => setMemberSearch(e.target.value)}
              placeholder={
                isEn
                  ? 'Search name, email, National ID, or LINE ID...'
                  : 'ค้นหาชื่อ อีเมล เลขบัตร หรือ LINE ID...'
              }
              className="min-h-[40px] w-full max-w-sm rounded-lg border border-slate-300 bg-white px-3.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          {memberStatusMsg && (
            <div role="status" className="rounded-xl border border-blue-300 bg-blue-50 px-4 py-3 text-sm font-medium text-blue-900 dark:border-blue-700 dark:bg-blue-950/40 dark:text-blue-100">
              {memberStatusMsg}
            </div>
          )}

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                  <th className="px-4 py-3 font-semibold">{isEn ? 'Member ID' : 'รหัสสมาชิก'}</th>
                  <th className="px-4 py-3 font-semibold">{isEn ? 'Full Name / ID' : 'ชื่อ-นามสกุล / บัตร ปชช.'}</th>
                  <th className="px-4 py-3 font-semibold">{isEn ? 'Email / Phone / LINE' : 'อีเมล / โทรศัพท์ / LINE ID'}</th>
                  <th className="px-4 py-3 font-semibold">{isEn ? 'Member Status' : 'สถานะสมาชิก'}</th>
                  <th className="px-4 py-3 text-right font-semibold">{isEn ? 'Requests / Uploaded Files' : 'คำขอ / ไฟล์แนบ'}</th>
                  <th className="px-4 py-3 text-right font-semibold">{isEn ? 'Actions' : 'จัดการ'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredMembers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-500">
                      {isEn ? 'No registered members found' : 'ไม่พบข้อมูลสมาชิกที่ลงทะเบียน'}
                    </td>
                  </tr>
                ) : (
                  filteredMembers.map((mem) => {
                    const st = mem.memberStatus || 'active';
                    const activeFiles = mem.totalUploadedFileCount ?? 0;
                    const deletedFiles = mem.deletedFileCount ?? 0;
                    const pendingCount = mem.pendingRequestCount ?? 0;
                    const canCompleteAndPurge = activeFiles > 0 || pendingCount > 0;
                    return (
                      <tr key={mem.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                        <td className="px-4 py-3 font-mono text-xs font-bold text-[#1b4b91] dark:text-blue-300 whitespace-nowrap">
                          {mem.id}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900 dark:text-white">{mem.fullName}</p>
                          <p className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                            {mem.maskedNationalId}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <p className="text-slate-800 dark:text-slate-200">{mem.email} · {mem.phone}</p>
                          <p className="mt-0.5 font-mono text-blue-700 dark:text-blue-300">
                            LINE: {mem.lineUserId || '-'}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <p
                            className={`text-xs font-bold ${
                              st === 'active'
                                ? 'text-blue-700 dark:text-blue-400'
                                : st === 'pending_verify'
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-red-700 dark:text-red-400'
                            }`}
                          >
                            {getMemberStatusLabel(st, language)}
                          </p>
                          {mem.statusNote && (
                            <p className="mt-0.5 max-w-[220px] truncate text-[11px] text-slate-500 dark:text-slate-400">
                              {mem.statusNote}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right text-xs">
                          <p className="font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                            {mem.requestCount ?? 0} {isEn ? 'req' : 'คำขอ'} ·{' '}
                            <span className={activeFiles > 0 ? 'text-amber-700 dark:text-amber-300' : 'text-blue-700 dark:text-blue-400'}>
                              {activeFiles} {isEn ? 'active files' : 'ไฟล์ค้าง'}
                            </span>
                          </p>
                          {deletedFiles > 0 && (
                            <p className="mt-0.5 font-mono text-[11px] text-blue-700 dark:text-blue-400">
                              {isEn ? `PDPA purged: ${deletedFiles}` : `ลบแล้ว (PDPA): ${deletedFiles} ไฟล์`}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMember(mem);
                                setNextMemberStatus(st);
                                setNextMemberNote(mem.statusNote || '');
                              }}
                              className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                            >
                              {isEn ? 'Member Status' : 'เปลี่ยนสถานะสมาชิก'}
                            </button>
                            {canCompleteAndPurge && (
                              <button
                                type="button"
                                disabled={completingMemberId === mem.id}
                                onClick={() => void handleCompleteMemberRequests(mem)}
                                className="inline-flex items-center gap-1 rounded-md bg-[#1b4b91] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#143970] disabled:opacity-50 dark:bg-blue-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>
                                  {completingMemberId === mem.id
                                    ? isEn
                                      ? 'Completing...'
                                      : 'กำลังดำเนินการ...'
                                    : isEn
                                      ? 'Complete & Purge Files'
                                      : 'เสร็จสิ้นรายการ & ลบไฟล์'}
                                </span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: 6 ADMIN ACCOUNTS PROFILE & PASSWORD CREATOR */}
      {activeTab === 'admins' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900 lg:col-span-5">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              รายชื่อผู้ดูแลระบบทั้งหมด 6 บัญชี
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              คลิกเลือกบัญชีเพื่อแก้ไขข้อมูลส่วนตัวหรือสร้าง/กำหนดรหัสผ่านให้ผู้ดูแลระบบแต่ละคน (admin01 สร้างรหัสผ่านได้ทั้ง 6 บัญชี)
            </p>
            <div className="space-y-2 pt-2">
              {admins.map((adm) => {
                const isSelected = selectedAdminId === adm.id;
                return (
                  <button
                    key={adm.id}
                    type="button"
                    onClick={() => {
                      setSelectedAdminId(adm.id);
                      setAdminActionMsg(null);
                    }}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl border p-3 text-left transition-colors ${
                      isSelected
                        ? 'border-[#1b4b91] bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/40'
                        : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-bold text-[#1b4b91] dark:text-blue-300">
                        {adm.username} {adm.id === currentAdmin.id ? '(บัญชีของคุณ)' : ''}
                      </p>
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                        {adm.fullName}
                      </p>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {adm.roleTitle}
                      </p>
                    </div>
                    <span className="text-xs font-medium text-blue-700 dark:text-blue-400 shrink-0">
                      ตั้งรหัส/แก้ไขได้
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-6 lg:col-span-7">
            {adminActionMsg && (
              <div role="status" className="rounded-xl border border-blue-300 bg-blue-50 px-4 py-3 text-sm font-medium text-blue-900 dark:border-blue-700 dark:bg-blue-950/40 dark:text-blue-100">
                {adminActionMsg}
              </div>
            )}

            <form
              onSubmit={handleChangeAdminPassword}
              className="space-y-4 rounded-2xl border border-blue-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
            >
              <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                <Lock className="h-4 w-4 text-[#1b4b91] dark:text-blue-400" aria-hidden="true" />
                <span>สร้าง / ตั้งรหัสผ่านให้ผู้ดูแลระบบ — <span className="font-mono">{selectedAdminId}</span></span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                กำหนดรหัสผ่านใหม่ (4 ตัวอักษรขึ้นไป) ให้บัญชีผู้ดูแลระบบทั้ง 6 คนได้ทันทีโดยไม่ต้องกรอกรหัสผ่านเดิม
              </p>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="adm-new-pw" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                    รหัสผ่านใหม่ (4+ ตัวอักษร)
                  </label>
                  <input
                    id="adm-new-pw"
                    type="password"
                    value={pwForm.newPassword}
                    onChange={(e) => setPwForm((p) => ({ ...p, newPassword: e.target.value }))}
                    placeholder="กำหนดรหัสผ่านใหม่"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label htmlFor="adm-conf-pw" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                    ยืนยันรหัสผ่านใหม่
                  </label>
                  <input
                    id="adm-conf-pw"
                    type="password"
                    value={pwForm.confirmPassword}
                    onChange={(e) => setPwForm((p) => ({ ...p, confirmPassword: e.target.value }))}
                    placeholder="กรอกซ้ำอีกครั้ง"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#1b4b91] px-4 py-2 text-sm font-semibold text-white hover:bg-[#143970] dark:bg-blue-600"
              >
                <KeyRound className="h-4 w-4" aria-hidden="true" />
                <span>บันทึกรหัสผ่านสำหรับ {selectedAdminId}</span>
              </button>
            </form>

            <form
              onSubmit={handleSaveAdminProfile}
              className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
            >
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                แก้ไขข้อมูลส่วนตัว — <span className="font-mono">{selectedAdminId}</span>
              </h3>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="adm-fullname" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                    ชื่อ-นามสกุล
                  </label>
                  <input
                    id="adm-fullname"
                    type="text"
                    value={editProfile.fullName}
                    onChange={(e) => setEditProfile((p) => ({ ...p, fullName: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label htmlFor="adm-role" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                    ตำแหน่ง
                  </label>
                  <input
                    id="adm-role"
                    type="text"
                    value={editProfile.roleTitle}
                    onChange={(e) => setEditProfile((p) => ({ ...p, roleTitle: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label htmlFor="adm-dept" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                    หน่วยงาน / แผนก
                  </label>
                  <input
                    id="adm-dept"
                    type="text"
                    value={editProfile.department}
                    onChange={(e) => setEditProfile((p) => ({ ...p, department: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label htmlFor="adm-email" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                    อีเมล
                  </label>
                  <input
                    id="adm-email"
                    type="email"
                    value={editProfile.email}
                    onChange={(e) => setEditProfile((p) => ({ ...p, email: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label htmlFor="adm-phone" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                    เบอร์โทรศัพท์
                  </label>
                  <input
                    id="adm-phone"
                    type="tel"
                    value={editProfile.phone}
                    onChange={(e) => setEditProfile((p) => ({ ...p, phone: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
                <div>
                  <label htmlFor="adm-line" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                    LINE ID
                  </label>
                  <input
                    id="adm-line"
                    type="text"
                    value={editProfile.lineId}
                    onChange={(e) => setEditProfile((p) => ({ ...p, lineId: e.target.value }))}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-[#1b4b91] bg-white px-4 py-2 text-sm font-semibold text-[#1b4b91] hover:bg-blue-50 dark:border-blue-500 dark:bg-slate-900 dark:text-blue-300"
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                <span>บันทึกข้อมูลส่วนตัว</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* TAB 4: GOOGLE SHEETS, LINKED EMAIL & QR CODE */}
      {activeTab === 'cloud' && (
        <div className="space-y-6">
          {cloudFeedback && (
            <div role="status" className="rounded-xl border border-blue-300 bg-blue-50 px-4 py-3 text-sm font-medium text-blue-900 dark:border-blue-700 dark:bg-blue-950/40 dark:text-blue-100">
              {cloudFeedback}
            </div>
          )}

          {/* Server & Firebase Firestore Connection Status Banner */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start gap-3">
              <Server
                className={`mt-0.5 h-5 w-5 shrink-0 ${
                  serverHealth.status === 'connected'
                    ? 'text-blue-600 dark:text-blue-400'
                    : serverHealth.status === 'error'
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-amber-600 dark:text-amber-400'
                }`}
                aria-hidden="true"
              />
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  สถานะการเชื่อมต่อเซิร์ฟเวอร์ & Firebase: {serverHealth.message}
                </h2>
                <p className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400">
                  Firebase Project: {serverHealth.firebaseProjectId || FIREBASE_META.projectId} · DB:{' '}
                  {serverHealth.firestoreDatabaseId || FIREBASE_META.firestoreDatabaseId} (
                  {serverHealth.firestoreClientStatus === 'connected'
                    ? 'Firestore พร้อมใช้งาน'
                    : serverHealth.firestoreClientStatus === 'offline'
                      ? 'ออฟไลน์'
                      : 'เชื่อมต่อแล้ว'}
                  )
                </p>
                <p className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400">
                  อีเมลที่ผูกกับ Google Sheets: {linkedOwnerEmail} · LINE OA: {lineOaId}
                  {serverHealth.time ? ` · ตรวจล่าสุด ${new Date(serverHealth.time).toLocaleTimeString('th-TH')}` : ''}
                  {serverHealth.lastFirebaseSyncAt
                    ? ` · ซิงค์ Firebase ล่าสุด ${new Date(serverHealth.lastFirebaseSyncAt).toLocaleTimeString('th-TH')}`
                    : ''}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={cloudBusy}
                onClick={() => void handleSyncFirebaseFirestore()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#1b4b91] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#143970] disabled:opacity-50 dark:bg-blue-600"
              >
                <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
                <span>ซิงค์ขึ้น Firebase</span>
              </button>
              <button
                type="button"
                disabled={cloudBusy}
                onClick={() => void handleRestoreFirebaseToServer()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#1b4b91] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#1b4b91] hover:bg-blue-50 disabled:opacity-50 dark:border-blue-500 dark:bg-slate-800 dark:text-blue-300"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>กู้คืนลงเซิร์ฟเวอร์</span>
              </button>
              <button
                type="button"
                onClick={() => void checkServerHealth()}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>ทดสอบเชื่อมต่อเซิร์ฟเวอร์</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Google Sheets Creation & Sync Panel */}
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                  <FileSpreadsheet className="h-5 w-5 text-[#1b4b91] dark:text-blue-400" aria-hidden="true" />
                  <span>สร้างไฟล์และบันทึกลง Google Sheets</span>
                </h2>
                <a
                  href={`https://docs.google.com/spreadsheets/d/${activeSpreadsheetId}/edit`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#1b4b91] hover:underline dark:text-blue-400"
                >
                  <span>เปิดสเปรดชีตเป้าหมาย</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>

              {/* Linked Owner Email Banner */}
              <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 text-xs dark:border-blue-900/50 dark:bg-blue-950/30">
                <p className="flex items-center gap-1.5 font-bold text-blue-950 dark:text-blue-200">
                  <Mail className="h-4 w-4 text-[#1b4b91] dark:text-blue-400" aria-hidden="true" />
                  <span>อีเมลผู้ดูแลที่ผูกกับไฟล์บันทึก Google Sheets</span>
                </p>
                <p className="mt-1 font-mono text-sm font-semibold text-[#1b4b91] dark:text-blue-300">
                  {linkedOwnerEmail}
                </p>
                <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                  บันทึกข้อมูลทุกเหตุการณ์ตั้งแต่สมัครสมาชิก เข้า-ออกระบบ อัปเดตสถานะ จนถึงแจ้งเตือน LINE
                </p>
              </div>

              {/* Google Sign-In Box */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/50">
                {googleAuthError && (
                  <p role="alert" className="mb-3 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200">
                    {googleAuthError}
                  </p>
                )}

                {googleAccessToken && googleUser ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                        เชื่อมต่อบัญชี Google สำหรับ Google Sheets และ Google Drive แล้ว
                      </p>
                      <p className="mt-0.5 truncate text-sm font-bold text-slate-900 dark:text-white">
                        {googleUser.displayName || 'บัญชี Google'} ·{' '}
                        <span className="font-mono text-xs font-normal">{googleUser.email}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onGoogleSignOut}
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      ออกจากบัญชี Google
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      ลงชื่อเข้าใช้ด้วยบัญชี Google ({linkedOwnerEmail}) เพื่อสร้างไฟล์ Google Sheet ใหม่บน Google Drive และบันทึกข้อมูลทั้งหมดทั้ง 8 แท็บโดยตรง
                    </p>
                    <GoogleSignInButton
                      onClick={onGoogleSignIn}
                      disabled={googleAuthLoading}
                      label={googleAuthLoading ? 'กำลังเชื่อมต่อ Google...' : 'Sign in with Google'}
                    />
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-800/50">
                <label htmlFor="target-sheet-id" className="block text-slate-500 dark:text-slate-400">
                  Target Spreadsheet ID
                </label>
                <div className="mt-1 flex flex-wrap gap-2">
                  <input
                    id="target-sheet-id"
                    type="text"
                    value={activeSpreadsheetId}
                    onChange={(e) => setActiveSpreadsheetId(e.target.value)}
                    className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                  {googleAccessToken && (
                    <button
                      type="button"
                      disabled={cloudBusy}
                      onClick={() => void handleInspectLiveSheet()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      <Search className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>ตรวจสอบชีตจริง</span>
                    </button>
                  )}
                </div>
              </div>

              {liveSheetInfo && (
                <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 text-xs dark:border-blue-800 dark:bg-blue-950/30">
                  <p className="font-bold text-blue-900 dark:text-blue-200">
                    สเปรดชีตจริง: {liveSheetInfo.title}
                  </p>
                  <p className="mt-1 text-blue-800 dark:text-blue-300">
                    แท็บที่พบ ({liveSheetInfo.sheets.length} แท็บ):{' '}
                    {liveSheetInfo.sheets.map((s) => `${s.title} (${s.rowCount} แถว)`).join(' · ')}
                  </p>
                </div>
              )}

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  disabled={cloudBusy}
                  onClick={requestConfirmSyncSheets}
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#1b4b91] px-4 py-2 text-xs font-semibold text-white hover:bg-[#143970] disabled:opacity-50 dark:bg-blue-600"
                >
                  <Cloud className="h-4 w-4" aria-hidden="true" />
                  <span>บันทึกข้อมูลลง Google Sheets เป้าหมาย</span>
                </button>
                <button
                  type="button"
                  disabled={cloudBusy}
                  onClick={requestConfirmCreateSpreadsheet}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#1b4b91] bg-white px-3.5 py-2 text-xs font-semibold text-[#1b4b91] hover:bg-blue-50 disabled:opacity-50 dark:border-blue-500 dark:bg-slate-900 dark:text-blue-300"
                >
                  <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                  <span>สร้างไฟล์ Google Sheet ใหม่</span>
                </button>
                <button
                  type="button"
                  disabled={cloudBusy}
                  onClick={() => void handleExportGoogleSheetsWorkbook()}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-blue-600 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-900 hover:bg-blue-100 disabled:opacity-50 dark:border-blue-700 dark:bg-blue-950/40 dark:text-blue-200"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>ดาวน์โหลด .xlsx (8 แท็บ)</span>
                </button>
              </div>
            </div>

            {/* 8-Tab Schema, Linked Email & LINE OA Config */}
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                  <CheckCircle2 className="h-5 w-5 text-[#1b4b91] dark:text-blue-400" aria-hidden="true" />
                  <span>โครงสร้างบันทึก Google Sheets (ครบทั้ง 8 แท็บ · ข้อมูลทั้งหมด)</span>
                </h2>
                {sheetsStatus?.lastSheetsSyncAt && (
                  <span className="font-mono text-[11px] text-blue-700 dark:text-blue-300">
                    ซิงค์ล่าสุด: {new Date(sheetsStatus.lastSheetsSyncAt).toLocaleTimeString('th-TH')}
                  </span>
                )}
              </div>

              {lastCreatedSheet && (
                <div className="rounded-xl border border-blue-300 bg-blue-50 p-4 text-xs dark:border-blue-700 dark:bg-blue-950/40">
                  <p className="font-bold text-blue-900 dark:text-blue-200">
                    สร้างไฟล์ Google Sheet ใหม่สำเร็จ: {lastCreatedSheet.title}
                  </p>
                  <p className="mt-1 font-mono text-blue-800 dark:text-blue-300">
                    ID: {lastCreatedSheet.spreadsheetId}
                  </p>
                  <a
                    href={lastCreatedSheet.spreadsheetUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-[#1b4b91] px-3 py-1.5 font-semibold text-white hover:bg-[#143970]"
                  >
                    <span>เปิดไฟล์ Google Sheet ที่สร้างใหม่</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                </div>
              )}

              <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-slate-50 px-4 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-800/40">
                {buildRecordSummary().map((item) => (
                  <div key={item.label} className="flex items-center justify-between py-2.5 text-xs">
                    <span className="font-medium text-slate-800 dark:text-slate-200">{item.label}</span>
                    <span className="font-mono font-semibold tabular-nums text-[#1b4b91] dark:text-blue-300">
                      {item.count} รายการ
                    </span>
                  </div>
                ))}
              </div>

              <form onSubmit={handleSaveCloudAndLineConfig} className="space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="cfg-owner-email" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                      อีเมลที่ผูกกับ Google Sheets
                    </label>
                    <input
                      id="cfg-owner-email"
                      type="email"
                      value={linkedOwnerEmail}
                      onChange={(e) => setLinkedOwnerEmail(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="cfg-line-oa" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                      LINE OA ID (สำหรับสร้าง QR แอดเพื่อน)
                    </label>
                    <input
                      id="cfg-line-oa"
                      type="text"
                      value={lineOaId}
                      onChange={(e) => setLineOaId(e.target.value)}
                      placeholder="@pch_medrecords"
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="gas-url" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                    Google Apps Script Web App URL (สำหรับซิงค์อัตโนมัติ)
                  </label>
                  <div className="mt-1 flex gap-2">
                    <input
                      id="gas-url"
                      type="url"
                      value={appsScriptUrl}
                      onChange={(e) => setAppsScriptUrl(e.target.value)}
                      placeholder="https://script.google.com/macros/s/.../exec"
                      className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                    <button
                      type="submit"
                      className="rounded-lg bg-[#1b4b91] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#143970] dark:bg-blue-600"
                    >
                      บันทึกการตั้งค่า
                    </button>
                  </div>
                </div>
              </form>

              {sheetsStatus?.appsScriptTemplate && (
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(sheetsStatus.appsScriptTemplate);
                    setCopiedScript(true);
                    setTimeout(() => setCopiedScript(false), 2500);
                  }}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{copiedScript ? 'คัดลอก Code.gs แล้ว' : 'คัดลอกสคริปต์ Apps Script (Code.gs)'}</span>
                </button>
              )}
            </div>
          </div>

          {/* QR Code Panel in Admin Console */}
          <QrCodePanel lineOaId={lineOaId} language={language} />
        </div>
      )}

      {/* TAB 5: LINE REPLY LOGS & FULL SYSTEM ACTIVITY AUDIT */}
      {activeTab === 'security' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-6">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
              <Bell className="h-5 w-5 text-[#1b4b91] dark:text-blue-400" aria-hidden="true" />
              <span>บันทึกแจ้งเตือนตอบกลับทาง LINE (บันทึกลง Google Sheets)</span>
            </h2>

            <form onSubmit={handleTestLine} className="space-y-2">
              <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
                <input
                  type="text"
                  value={testLineRecipientId}
                  onChange={(e) => setTestLineRecipientId(e.target.value)}
                  placeholder="LINE User ID ผู้รับ (ไม่บังคับ)"
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white sm:w-44"
                />
                <input
                  type="text"
                  value={testLineMsg}
                  onChange={(e) => setTestLineMsg(e.target.value)}
                  placeholder="พิมพ์ข้อความทดสอบ/ตอบกลับ LINE..."
                  className="w-full flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white sm:min-w-[180px]"
                />
                <button
                  type="submit"
                  className="w-full rounded-lg bg-[#1b4b91] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#143970] dark:bg-blue-600 sm:w-auto"
                >
                  ส่งแจ้งเตือน LINE
                </button>
              </div>
            </form>

            <div className="max-h-96 space-y-2.5 overflow-y-auto pt-2">
              {lineLogs.map((log) => (
                <div
                  key={log.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-800/40"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-slate-500 dark:text-slate-400">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900 dark:text-white">{log.recipient}</span>
                      {log.recipientLineId && (
                        <span className="font-mono text-[11px] text-[#1b4b91] dark:text-blue-300">
                          ({log.recipientLineId})
                        </span>
                      )}
                    </div>
                    <span className="font-mono tabular-nums">
                      {new Date(log.timestamp).toLocaleString('th-TH')}
                    </span>
                  </div>
                  <p className="mt-1 text-slate-700 dark:text-slate-200">{log.message}</p>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      โหมด: {log.deliveryMode === 'live_line_api' ? 'LINE Messaging API จริง' : 'บันทึกคิวตอบกลับ LINE'}
                    </span>
                    <a
                      href={`https://line.me/R/msg/text/?${encodeURIComponent(log.message)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-semibold text-[#06C755] hover:underline"
                    >
                      <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>เปิดส่งในแอป LINE</span>
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-6">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
              <Activity className="h-5 w-5 text-[#1b4b91] dark:text-blue-400" aria-hidden="true" />
              <span>บันทึกกิจกรรมระบบทั้งหมด (AuthAndSystemLogs)</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              บันทึกการสมัครสมาชิก เข้าสู่ระบบ ออกจากระบบ อัปเดตสถานะ และแจ้งเตือน ลงในแท็บ AuthAndSystemLogs ของ Google Sheets (อีเมล: {linkedOwnerEmail})
            </p>

            <div className="max-h-72 space-y-2 overflow-y-auto pt-1">
              {activityLogs.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">ยังไม่มีบันทึกกิจกรรม</p>
              ) : (
                activityLogs.map((act) => (
                  <div
                    key={act.id}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-800/40"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-[#1b4b91] dark:text-blue-300">
                        {act.category} · {act.actorIdentifier}
                      </span>
                      <span className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                        {new Date(act.timestamp).toLocaleString('th-TH')}
                      </span>
                    </div>
                    <p className="mt-1 text-slate-800 dark:text-slate-200">{act.summary}</p>
                    {act.email && (
                      <p className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        อีเมล: {act.email}
                      </p>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Request Status Update Modal */}
      {editingRequest && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="status-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <form
            onSubmit={handleUpdateRequestStatus}
            className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900"
          >
            <h3 id="status-modal-title" className="text-lg font-bold text-slate-900 dark:text-white">
              {isEn ? 'Update Status' : 'อัปเดตสถานะ'} — <span className="font-mono">{editingRequest.requestCode}</span>
            </h3>
            <div>
              <label htmlFor="modal-status" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                {isEn ? 'New Status' : 'สถานะใหม่'}
              </label>
              <select
                id="modal-status"
                value={nextStatus}
                onChange={(e) => setNextStatus(e.target.value as RequestStatus)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                {ALL_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {getRequestStatusLabel(st, language)}
                  </option>
                ))}
              </select>
            </div>
            {nextStatus === 'completed' &&
              (isRegisteredMemberRequest(editingRequest, members) || Boolean(editingRequest.memberId)) &&
              countRequestAttachments(editingRequest.attachments) > 0 && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-100">
                  <p className="font-bold">
                    {isEn ? 'PDPA Automatic File Purge Notice' : 'แจ้งเตือนระบบลบไฟล์อัตโนมัติ (PDPA)'}
                  </p>
                  <p className="mt-0.5">
                    {isEn
                      ? `Saving as "Completed" will automatically delete all ${countRequestAttachments(editingRequest.attachments)} uploaded files from this registered member request.`
                      : `เมื่อบันทึกเป็น "${getRequestStatusLabel('completed', language)}" ระบบจะลบไฟล์เอกสารที่สมาชิกอัปโหลดไว้ทั้งหมด (${countRequestAttachments(editingRequest.attachments)} ไฟล์) ออกทันทีเพื่อความปลอดภัยตาม PDPA`}
                  </p>
                </div>
              )}
            <div>
              <label htmlFor="modal-tracking" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                {isEn ? 'Postal Tracking Number (optional)' : 'เลขพัสดุไปรษณีย์ (ถ้ามี)'}
              </label>
              <input
                id="modal-tracking"
                type="text"
                value={nextTracking}
                onChange={(e) => setNextTracking(e.target.value)}
                placeholder="EF123456789TH"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="modal-note" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                {isEn ? 'Note to Applicant (Sent via LINE)' : 'หมายเหตุถึงผู้ขอ (ส่งแจ้งเตือนตอบกลับทาง LINE)'}
              </label>
              <textarea
                id="modal-note"
                rows={3}
                value={nextNote}
                onChange={(e) => setNextNote(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingRequest(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                {isEn ? 'Cancel' : 'ยกเลิก'}
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#1b4b91] px-4 py-2 text-sm font-semibold text-white hover:bg-[#143970] dark:bg-blue-600"
              >
                {isEn ? 'Save & Notify LINE' : 'บันทึกและแจ้งเตือน LINE'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Registered Member Status Update Modal */}
      {editingMember && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="member-status-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <form
            onSubmit={handleUpdateMemberStatus}
            className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900"
          >
            <h3 id="member-status-modal-title" className="text-lg font-bold text-slate-900 dark:text-white">
              {isEn ? 'Update Member Status' : 'อัปเดตสถานะสมาชิก'} — {editingMember.fullName}
            </h3>
            <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
              {editingMember.id} · LINE: {editingMember.lineUserId || (isEn ? 'Not specified' : 'ไม่ได้ระบุ')}
            </p>
            <div>
              <label htmlFor="modal-mem-status" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                {isEn ? 'Account Status' : 'สถานะบัญชีสมาชิก'}
              </label>
              <select
                id="modal-mem-status"
                value={nextMemberStatus}
                onChange={(e) => setNextMemberStatus(e.target.value as MemberStatus)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                {ALL_MEMBER_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {getMemberStatusLabel(st, language)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="modal-mem-note" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                {isEn ? 'Note to Member (Sent via LINE)' : 'หมายเหตุถึงสมาชิก (ส่งแจ้งเตือนตอบกลับทาง LINE ด้วย)'}
              </label>
              <textarea
                id="modal-mem-note"
                rows={3}
                value={nextMemberNote}
                onChange={(e) => setNextMemberNote(e.target.value)}
                placeholder={isEn ? 'e.g. National ID verified' : 'เช่น ยืนยันข้อมูลบัตรประชาชนถูกต้องแล้ว'}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                {isEn ? 'Cancel' : 'ยกเลิก'}
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#1b4b91] px-4 py-2 text-sm font-semibold text-white hover:bg-[#143970] dark:bg-blue-600"
              >
                {isEn ? 'Save Status & Notify LINE' : 'บันทึกสถานะ & แจ้งเตือน LINE'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Attachment Preview Modal */}
      {previewRequestDocs && previewRequestDocs.items[previewRequestDocs.activeIndex] && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="att-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-2xl space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <h3 id="att-modal-title" className="text-base font-bold text-slate-900 dark:text-white">
              เอกสารแนบคำขอ — <span className="font-mono">{previewRequestDocs.requestCode}</span>
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {previewRequestDocs.items.map((doc, idx) => (
                <button
                  key={doc.label}
                  type="button"
                  onClick={() =>
                    setPreviewRequestDocs((prev) => (prev ? { ...prev, activeIndex: idx } : null))
                  }
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    previewRequestDocs.activeIndex === idx
                      ? 'bg-[#1b4b91] text-white dark:bg-blue-600'
                      : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200'
                  }`}
                >
                  {doc.label}
                </button>
              ))}
            </div>
            {(() => {
              const activeDoc = previewRequestDocs.items[previewRequestDocs.activeIndex];
              return (
                <>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    ไฟล์: {activeDoc.file.name} ({Math.round(activeDoc.file.size / 1024)} KB)
                  </p>
                  {activeDoc.file.mimeType.startsWith('image/') ? (
                    <img
                      src={activeDoc.file.dataUrl}
                      alt={activeDoc.file.name}
                      className="max-h-80 w-full rounded-lg border border-slate-200 object-contain dark:border-slate-700"
                    />
                  ) : (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-200">
                      เอกสาร PDF ({activeDoc.label}) พร้อมดาวน์โหลดตรวจสอบ
                    </div>
                  )}
                  <div className="flex justify-end gap-2">
                    <a
                      href={activeDoc.file.dataUrl}
                      download={activeDoc.file.name}
                      className="rounded-lg bg-[#1b4b91] px-4 py-2 text-xs font-semibold text-white hover:bg-[#143970] dark:bg-blue-600"
                    >
                      ดาวน์โหลดไฟล์นี้
                    </a>
                    <button
                      type="button"
                      onClick={() => setPreviewRequestDocs(null)}
                      className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
                    >
                      ปิด
                    </button>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* Google Sheets Mutation Confirmation Modal */}
      {sheetsConfirmAction && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="sheets-confirm-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-lg space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900">
            <h3 id="sheets-confirm-title" className="text-base font-bold text-slate-900 dark:text-white">
              {sheetsConfirmAction.title}
            </h3>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {sheetsConfirmAction.description}
            </p>

            {sheetsConfirmAction.type === 'sync' && (
              <div className="space-y-3">
                <div>
                  <label
                    htmlFor="modal-sync-sheet-id"
                    className="block text-xs font-medium text-slate-700 dark:text-slate-200"
                  >
                    Google Spreadsheet ID เป้าหมาย
                  </label>
                  <input
                    id="modal-sync-sheet-id"
                    type="text"
                    value={sheetsConfirmAction.spreadsheetId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setActiveSpreadsheetId(val);
                      setSheetsConfirmAction((prev) =>
                        prev ? { ...prev, spreadsheetId: val } : null
                      );
                    }}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-xs dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                  />
                </div>

                {!canDirectSyncGoogleSheets && (
                  <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs dark:border-amber-800 dark:bg-amber-950/30">
                    <p className="font-semibold text-amber-950 dark:text-amber-200">
                      {isEn
                        ? 'Connect your Google account to write directly to Google Sheets'
                        : 'เชื่อมต่อบัญชี Google เพื่อเขียนข้อมูลลง Google Sheets โดยตรง'}
                    </p>
                    <GoogleSignInButton
                      onClick={onGoogleSignIn}
                      disabled={googleAuthLoading}
                      label={googleAuthLoading ? 'กำลังเชื่อมต่อ Google...' : 'Sign in with Google'}
                    />
                  </div>
                )}

                {googleAccessToken && googleUser && (
                  <div className="rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-900 dark:border-blue-800 dark:bg-blue-950/30 dark:text-blue-200">
                    เชื่อมต่อ Google แล้ว: <span className="font-semibold">{googleUser.email}</span>
                  </div>
                )}
              </div>
            )}

            {sheetsConfirmAction.type === 'create' && (
              <div>
                <label
                  htmlFor="new-sheet-title-input"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-200"
                >
                  ชื่อไฟล์ Google Sheets ใหม่
                </label>
                <input
                  id="new-sheet-title-input"
                  type="text"
                  value={sheetsConfirmAction.newSpreadsheetTitle}
                  onChange={(e) =>
                    setSheetsConfirmAction((prev) =>
                      prev ? { ...prev, newSpreadsheetTitle: e.target.value } : null
                    )
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                />
              </div>
            )}

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-800/50">
              <p className="font-semibold text-slate-800 dark:text-slate-100">
                จำนวนข้อมูลและแท็บที่จะเขียนข้อมูล:
              </p>
              <ul className="mt-2 space-y-1 text-slate-600 dark:text-slate-300">
                {sheetsConfirmAction.recordSummary.map((item) => (
                  <li key={item.label} className="flex items-center justify-between">
                    <span>{item.label}</span>
                    <span className="font-mono font-semibold tabular-nums">{item.count} รายการ</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              {sheetsConfirmAction.type === 'sync' ? (
                <button
                  type="button"
                  onClick={() => void handleExportGoogleSheetsWorkbook()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>ดาวน์โหลด .xlsx</span>
                </button>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSheetsConfirmAction(null)}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  onClick={() => void executeConfirmedSheetsAction()}
                  className="rounded-lg bg-[#1b4b91] px-4 py-2 text-sm font-semibold text-white hover:bg-[#143970] dark:bg-blue-600"
                >
                  {sheetsConfirmAction.type === 'sync' ? 'ยืนยันซิงค์ Google Sheets' : 'ยืนยันสร้างไฟล์'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
