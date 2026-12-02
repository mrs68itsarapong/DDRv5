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
  UserCheck,
  Users,
} from 'lucide-react';
import {
  MEMBER_STATUS_LABELS,
  PHICHIT_HOSPITAL_INFO,
  REQUEST_STATUS_LABELS,
  TARGET_SPREADSHEET_ID,
} from '../shared/medicalRules';
import type {
  AdminProfile,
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
import { GoogleSignInButton } from './GoogleSignInButton';
import { QrCodePanel } from './QrCodePanel';

interface AdminMemberRecord extends MemberProfile {
  requestCount?: number;
}

interface AdminDashboardViewProps {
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
    appsScriptTemplate: string;
    previewCounts: Record<string, number>;
    previewRows?: Record<string, (string | number | boolean)[][]>;
  } | null>(null);
  const [serverHealth, setServerHealth] = useState<{
    status: 'checking' | 'connected' | 'error';
    environment?: string;
    time?: string;
    message: string;
  }>({
    status: 'checking',
    message: 'กำลังตรวจสอบการเชื่อมต่อเซิร์ฟเวอร์...',
  });

  // Request Filters & Modals
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [editingRequest, setEditingRequest] = useState<MedicalRecordRequest | null>(null);
  const [nextStatus, setNextStatus] = useState<RequestStatus>('verifying');
  const [nextTracking, setNextTracking] = useState('');
  const [nextNote, setNextNote] = useState('');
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
    setServerHealth({
      status: 'checking',
      message: 'กำลังทดสอบการเชื่อมต่อเซิร์ฟเวอร์...',
    });
    try {
      const res = await fetch('/api/health', { cache: 'no-store' });
      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('application/json')) {
        setServerHealth({
          status: 'error',
          message: `เซิร์ฟเวอร์ตอบกลับไม่ถูกต้อง (HTTP ${res.status})`,
        });
        return;
      }
      const data = (await res.json()) as {
        ok?: boolean;
        time?: string;
        environment?: string;
      };
      if (data.ok) {
        setServerHealth({
          status: 'connected',
          environment: data.environment || 'node',
          time: data.time,
          message: 'เชื่อมต่อเซิร์ฟเวอร์ API พร้อมใช้งาน',
        });
      } else {
        setServerHealth({
          status: 'error',
          message: 'เซิร์ฟเวอร์ไม่พร้อมให้บริการ',
        });
      }
    } catch {
      setServerHealth({
        status: 'error',
        message: 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ /api/health ได้',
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
        if (d.linkedOwnerEmail) setLinkedOwnerEmail(d.linkedOwnerEmail);
        if (d.lineOaId) setLineOaId(d.lineOaId);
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

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      const dev = getDeviceSignature();
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: username,
          password,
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
        setAuthError(data.error || 'รหัสผู้ดูแลระบบหรือรหัสผ่านไม่ถูกต้อง');
        return;
      }
      setPassword('');
      onAdminAuthenticated(data.token, data.user, data.alerts || []);
    } catch {
      setAuthError('ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์ได้');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleUpdateRequestStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRequest || !adminToken) return;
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
    if (res.ok) {
      setEditingRequest(null);
      await loadConsoleData();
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
      setMemberStatusMsg(data.error || 'อัปเดตสถานะสมาชิกไม่สำเร็จ');
      return;
    }
    setMemberStatusMsg(
      `อัปเดตสถานะสมาชิก "${data.member.fullName}" เป็น "${MEMBER_STATUS_LABELS[data.member.memberStatus]}" และแจ้งเตือน LINE พร้อมบันทึกลง Google Sheets แล้ว`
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
    if (pwForm.newPassword.length < 6) {
      setAdminActionMsg('รหัสผ่านใหม่ต้องมีอย่างน้อย 6 ตัวอักษร');
      return;
    }
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      setAdminActionMsg('รหัสผ่านใหม่และการยืนยันรหัสผ่านไม่ตรงกัน');
      return;
    }
    const res = await fetch(`/api/admins/${selectedAdminId}/password`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        currentPassword: pwForm.currentPassword,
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
      { label: 'Members (ข้อมูลสมาชิก)', count: counts.Members ?? 0 },
      { label: 'Requests (คำขอประวัติการรักษา)', count: counts.Requests ?? 0 },
      { label: 'Satisfaction (ผลความพึงพอใจ Emoji 1–5)', count: counts.Satisfaction ?? 0 },
      { label: 'AuthAndSystemLogs (เข้า-ออกระบบ & กิจกรรม)', count: counts.AuthAndSystemLogs ?? 0 },
      { label: 'Notifications (ประวัติแจ้งเตือนตอบกลับ LINE)', count: counts.Notifications ?? 0 },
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

  const requestConfirmSyncSheets = () => {
    setSheetsConfirmAction({
      type: 'sync',
      title: 'ยืนยันการซิงค์และบันทึกข้อมูลลง Google Sheets (5 แท็บ)',
      description: `ระบบจะบันทึกข้อมูลทั้ง 5 แท็บลงในสเปรดชีต ID: ${activeSpreadsheetId} (ผูกกับอีเมล ${linkedOwnerEmail})${
        googleAccessToken ? ' ผ่านบัญชี Google ที่เชื่อมต่อ' : ''
      }`,
      spreadsheetId: activeSpreadsheetId,
      tabs: ['Members', 'Requests', 'Satisfaction', 'AuthAndSystemLogs', 'Notifications'],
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
      description: `ระบบจะสร้างไฟล์ Google Sheets ใหม่บน Google Drive พร้อมบันทึกครบทั้ง 5 แท็บ และแชร์สิทธิ์ให้ ${linkedOwnerEmail}`,
      spreadsheetId: '(สร้างไฟล์ใหม่)',
      tabs: ['Members', 'Requests', 'Satisfaction', 'AuthAndSystemLogs', 'Notifications'],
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
    exportFullWorkbookForGoogleSheets(previewRows);
    setCloudFeedback('ดาวน์โหลดไฟล์ .xlsx (5 แท็บพร้อมนำเข้า Google Sheets) เรียบร้อยแล้ว');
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
        appsScriptUrl,
        linkedOwnerEmail,
        lineOaId,
      }),
    });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    setCloudFeedback(
      data.ok
        ? 'บันทึกการตั้งค่าอีเมล Google Sheets, LINE OA และ Apps Script URL เรียบร้อยแล้ว'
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

  const requiresOldPassword = currentAdmin?.id !== 'admin01' && selectedAdminId === currentAdmin?.id;

  if (!currentAdmin || !adminToken) {
    return (
      <div className="mx-auto max-w-md space-y-6">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            เข้าสู่ระบบผู้ดูแลระบบ รพ.พิจิตร (6 บัญชี)
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
            เลือกผู้ดูแล (<span className="font-mono">admin01</span> – <span className="font-mono">admin06</span>) และกรอกรหัสผ่านเพื่อเข้าใช้งานทันที (ยกเลิกระบบ 2FA แล้ว)
          </p>
        </div>

        {authError && (
          <div role="alert" className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200">
            {authError}
          </div>
        )}

        <form
          onSubmit={handleAdminLogin}
          className="space-y-4 rounded-2xl border border-emerald-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900"
        >
          <div>
            <label htmlFor="admin-username" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              เลือกไอดีผู้ดูแลระบบ (6 บัญชี)
            </label>
            <select
              id="admin-username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              <option value="admin01">admin01 — หัวหน้าผู้ดูแลระบบ (Super Admin)</option>
              <option value="admin02">admin02 — เจ้าหน้าที่ตรวจสอบคำร้อง 1</option>
              <option value="admin03">admin03 — เจ้าหน้าที่ตรวจสอบคำร้อง 2</option>
              <option value="admin04">admin04 — เจ้าหน้าที่จัดทำสำเนาเวชระเบียน</option>
              <option value="admin05">admin05 — เจ้าหน้าที่การเงินและไปรษณีย์</option>
              <option value="admin06">admin06 — เจ้าหน้าที่คุณภาพและความปลอดภัยข้อมูล</option>
            </select>
          </div>

          <div>
            <label htmlFor="admin-password" className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              รหัสผ่านผู้ดูแลระบบ
            </label>
            <input
              id="admin-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="กรอกรหัสผ่านผู้ดูแล"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>

          <button
            type="submit"
            disabled={authLoading}
            className="min-h-[44px] w-full rounded-lg bg-[#006837] py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 dark:bg-emerald-600"
          >
            {authLoading ? 'กำลังเข้าสู่ระบบ...' : 'เข้าสู่ระบบผู้ดูแลทันที'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Admin Header */}
      <div className="no-print flex flex-wrap items-center justify-between gap-4 border-b border-emerald-200 pb-4 dark:border-slate-800">
        <div className="flex items-center gap-3">
          <img
            src={currentAdmin.avatarUrl}
            alt={currentAdmin.fullName}
            referrerPolicy="no-referrer"
            className="h-12 w-12 rounded-full border border-emerald-200 object-cover dark:border-slate-700"
          />
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              แดชบอร์ดผู้ดูแลระบบ รพ.พิจิตร · {currentAdmin.fullName}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              <span className="font-mono font-semibold text-[#006837] dark:text-emerald-300">{currentAdmin.username}</span> · {currentAdmin.roleTitle} · {currentAdmin.department}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {dailySummary && (
            <>
              <button
                type="button"
                onClick={() => exportRequestsToExcel(requests, dailySummary, satStats || undefined)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-200 whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                <span>ส่งออก Excel (.xlsx)</span>
              </button>
              <button
                type="button"
                onClick={triggerPrintablePdfReport}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 whitespace-nowrap shrink-0"
              >
                <Printer className="h-4 w-4" aria-hidden="true" />
                <span>พิมพ์ / PDF</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onAdminLogout}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 dark:border-red-800 dark:bg-slate-900 dark:text-red-300 whitespace-nowrap shrink-0"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>ออกจากระบบ</span>
          </button>
        </div>
      </div>

      {/* Admin Sub-Navigation Tabs */}
      <div className="no-print flex flex-wrap gap-1.5 rounded-xl border border-emerald-200/80 bg-emerald-50/70 p-1 dark:border-slate-800 dark:bg-slate-900">
        {(
          [
            { id: 'requests', label: 'สรุปรายวันและคำขอ', icon: RefreshCw },
            { id: 'members', label: 'สมาชิกที่ลงทะเบียน', icon: UserCheck },
            { id: 'admins', label: 'ผู้ดูแล 6 บัญชี & สร้างรหัสผ่าน', icon: Users },
            { id: 'cloud', label: 'Google Sheets & QR Code', icon: Server },
            { id: 'security', label: 'แจ้งเตือน LINE & กิจกรรมระบบ', icon: ShieldCheck },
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
                  ? 'bg-[#006837] text-white shadow-xs dark:bg-emerald-600'
                  : 'text-slate-700 hover:text-emerald-900 dark:text-slate-300 dark:hover:text-white'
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
            <section aria-label="สรุปรายงานสถานะคำขอรายวัน" className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  สรุปรายงานสถานะคำขอรายวัน ({dailySummary.date})
                </h2>
              </div>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
                <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                  <p className="text-xs text-slate-500 dark:text-slate-400">คำขอวันนี้</p>
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                    {dailySummary.totalToday}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                  <p className="text-xs text-slate-500 dark:text-slate-400">คำขอทั้งหมด</p>
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
                    {dailySummary.totalAllTime}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                  <p className="text-xs text-slate-500 dark:text-slate-400">รอดำเนินการ/กำลังทำ</p>
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-amber-700 dark:text-amber-400">
                    {dailySummary.byStatus.submitted +
                      dailySummary.byStatus.verifying +
                      dailySummary.byStatus.preparing}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
                  <p className="text-xs text-slate-500 dark:text-slate-400">พร้อมรับ/จัดส่งแล้ว</p>
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                    {dailySummary.byStatus.ready +
                      dailySummary.byStatus.shipped +
                      dailySummary.byStatus.completed}
                  </p>
                </div>
                <div className="col-span-2 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900 sm:col-span-1">
                  <p className="text-xs text-slate-500 dark:text-slate-400">ค่าธรรมเนียมวันนี้</p>
                  <p className="mt-1 font-mono text-2xl font-bold tabular-nums text-[#006837] dark:text-emerald-300">
                    {dailySummary.revenueTodayBaht.toLocaleString()} ฿
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* Filter & Search Bar */}
          <div className="no-print flex flex-wrap items-center justify-between gap-3">
            <input
              type="search"
              aria-label="ค้นหาคำขอในหน้าผู้ดูแล"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="ค้นหาด้วยรหัสคำขอ ชื่อ หรือเลขบัตร..."
              className="min-h-[40px] w-full max-w-sm rounded-lg border border-slate-300 bg-white px-3.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            <select
              aria-label="กรองตามสถานะคำขอ"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value="all">ทุกสถานะ ({requests.length})</option>
              {ALL_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {REQUEST_STATUS_LABELS[st]}
                </option>
              ))}
            </select>
          </div>

          {/* Requests Table */}
          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                  <th className="px-4 py-3 font-semibold">รหัสคำขอ</th>
                  <th className="px-4 py-3 font-semibold">ผู้ยื่นคำขอ / บัตร ปชช.</th>
                  <th className="px-4 py-3 font-semibold">เหตุผล & ช่องทางรับ</th>
                  <th className="px-4 py-3 text-right font-semibold">ค่าธรรมเนียม</th>
                  <th className="px-4 py-3 font-semibold">สถานะ</th>
                  <th className="no-print px-4 py-3 text-right font-semibold">จัดการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredRequests.map((req) => (
                  <tr key={req.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                    <td className="px-4 py-3 font-mono text-xs font-bold text-[#006837] dark:text-emerald-300 whitespace-nowrap">
                      {req.requestCode}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900 dark:text-white">{req.applicantName}</p>
                      <p className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                        {req.maskedNationalId} · {req.phone}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-slate-900 dark:text-white">{req.reasonLabel}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {req.deliveryMethod === 'self' ? 'ติดต่อรับด้วยตัวเอง' : 'ไปรษณีย์'}
                        {req.isProxy ? ' · มอบอำนาจรับแทน' : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-slate-900 dark:text-white whitespace-nowrap">
                      {req.feeBaht} ฿
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                        {REQUEST_STATUS_LABELS[req.status]}
                      </span>
                    </td>
                    <td className="no-print px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            const docs: Array<{ label: string; file: UploadedAttachment }> = [
                              { label: 'ใบคำร้องขอประวัติการรักษา', file: req.attachments.requestFormFile },
                              { label: 'หนังสือยินยอมให้เปิดเผยประวัติฯ', file: req.attachments.consentFormFile },
                              { label: 'สำเนาบัตรประชาชน', file: req.attachments.idCardCopyFile },
                            ];
                            if (req.isProxy) {
                              if (req.attachments.proxyIdCardFile) {
                                docs.push({ label: '1. สำเนาบัตรฯ ผู้มารับแทน', file: req.attachments.proxyIdCardFile });
                              }
                              if (req.attachments.proxyConsentAuthFile) {
                                docs.push({ label: '2. หนังสือยินยอมและมอบอำนาจ', file: req.attachments.proxyConsentAuthFile });
                              }
                              if (req.attachments.medicalRecordCopyFormFile) {
                                docs.push({ label: '3. แบบฟอร์มขอสำเนาเวชระเบียน', file: req.attachments.medicalRecordCopyFormFile });
                              }
                              if (req.attachments.requesterIdCardFile) {
                                docs.push({ label: '4. สำเนาบัตรฯ ผู้ยื่นขอ', file: req.attachments.requesterIdCardFile });
                              }
                            }
                            setPreviewRequestDocs({
                              requestCode: req.requestCode,
                              activeIndex: 0,
                              items: docs,
                            });
                          }}
                          className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200"
                        >
                          ดูเอกสาร ({req.isProxy ? 7 : 3})
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingRequest(req);
                            setNextStatus(req.status);
                            setNextTracking(req.trackingNumber || '');
                            setNextNote(req.adminNote || '');
                          }}
                          className="rounded-md bg-[#006837] px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-800 dark:bg-emerald-600"
                        >
                          อัปเดตสถานะ
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: REGISTERED MEMBERS & STATUS UPDATES */}
      {activeTab === 'members' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                รายชื่อสมาชิกที่ลงทะเบียน ({members.length} บัญชี)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                ผู้ดูแลระบบสามารถตรวจสอบและอัปเดตสถานะสมาชิกแต่ละราย พร้อมส่งแจ้งเตือนกลับทาง LINE และบันทึกลง Google Sheets
              </p>
            </div>
            <input
              type="search"
              aria-label="ค้นหาสมาชิกที่ลงทะเบียน"
              value={memberSearch}
              onChange={(e) => setMemberSearch(e.target.value)}
              placeholder="ค้นหาชื่อ อีเมล เลขบัตร หรือ LINE ID..."
              className="min-h-[40px] w-full max-w-sm rounded-lg border border-slate-300 bg-white px-3.5 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          {memberStatusMsg && (
            <div role="status" className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-100">
              {memberStatusMsg}
            </div>
          )}

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                  <th className="px-4 py-3 font-semibold">รหัสสมาชิก</th>
                  <th className="px-4 py-3 font-semibold">ชื่อ-นามสกุล / บัตร ปชช.</th>
                  <th className="px-4 py-3 font-semibold">อีเมล / โทรศัพท์ / LINE ID</th>
                  <th className="px-4 py-3 font-semibold">สถานะสมาชิก</th>
                  <th className="px-4 py-3 text-right font-semibold">คำขอ</th>
                  <th className="px-4 py-3 text-right font-semibold">จัดการสถานะ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredMembers.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-sm text-slate-500">
                      ไม่พบข้อมูลสมาชิกที่ลงทะเบียน
                    </td>
                  </tr>
                ) : (
                  filteredMembers.map((mem) => {
                    const st = mem.memberStatus || 'active';
                    return (
                      <tr key={mem.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                        <td className="px-4 py-3 font-mono text-xs font-bold text-[#006837] dark:text-emerald-300 whitespace-nowrap">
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
                          <p className="mt-0.5 font-mono text-emerald-700 dark:text-emerald-300">
                            LINE: {mem.lineUserId || '-'}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <p
                            className={`text-xs font-bold ${
                              st === 'active'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : st === 'pending_verify'
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-red-700 dark:text-red-400'
                            }`}
                          >
                            {MEMBER_STATUS_LABELS[st]}
                          </p>
                          {mem.statusNote && (
                            <p className="mt-0.5 max-w-[220px] truncate text-[11px] text-slate-500 dark:text-slate-400">
                              {mem.statusNote}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-slate-800 dark:text-slate-200">
                          {mem.requestCount ?? 0}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMember(mem);
                              setNextMemberStatus(st);
                              setNextMemberNote(mem.statusNote || '');
                            }}
                            className="rounded-md bg-[#006837] px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 dark:bg-emerald-600"
                          >
                            เปลี่ยนสถานะสมาชิก
                          </button>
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
                const canEdit = currentAdmin.id === adm.id || currentAdmin.id === 'admin01';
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
                        ? 'border-[#006837] bg-emerald-50/70 dark:border-emerald-500 dark:bg-emerald-950/40'
                        : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-mono text-xs font-bold text-[#006837] dark:text-emerald-300">
                        {adm.username} {adm.id === currentAdmin.id ? '(บัญชีของคุณ)' : ''}
                      </p>
                      <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                        {adm.fullName}
                      </p>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                        {adm.roleTitle}
                      </p>
                    </div>
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400 shrink-0">
                      {canEdit ? 'ตั้งรหัส/แก้ไขได้' : 'ดูอย่างเดียว'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-6 lg:col-span-7">
            {adminActionMsg && (
              <div role="status" className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-100">
                {adminActionMsg}
              </div>
            )}

            <form
              onSubmit={handleChangeAdminPassword}
              className="space-y-4 rounded-2xl border border-emerald-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
            >
              <h3 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                <Lock className="h-4 w-4 text-[#006837] dark:text-emerald-400" aria-hidden="true" />
                <span>สร้าง / ตั้งรหัสผ่านให้ผู้ดูแลระบบ — <span className="font-mono">{selectedAdminId}</span></span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {currentAdmin.id === 'admin01'
                  ? 'สิทธิ์หัวหน้าผู้ดูแล (admin01): สามารถสร้างหรือรีเซ็ตรหัสผ่านใหม่ให้บัญชีใดก็ได้ใน 6 คนโดยไม่ต้องใช้รหัสผ่านเดิม'
                  : 'กรอกรหัสผ่านใหม่ (อย่างน้อย 6 ตัวอักษร) เพื่ออัปเดตรหัสผ่านของบัญชี'}
              </p>

              <div className={`grid grid-cols-1 gap-4 ${requiresOldPassword ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
                {requiresOldPassword && (
                  <div>
                    <label htmlFor="adm-cur-pw" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                      รหัสผ่านปัจจุบัน
                    </label>
                    <input
                      id="adm-cur-pw"
                      type="password"
                      value={pwForm.currentPassword}
                      onChange={(e) => setPwForm((p) => ({ ...p, currentPassword: e.target.value }))}
                      className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
                    />
                  </div>
                )}
                <div>
                  <label htmlFor="adm-new-pw" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                    รหัสผ่านใหม่ (6+ ตัวอักษร)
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
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#006837] px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 dark:bg-emerald-600"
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
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-[#006837] bg-white px-4 py-2 text-sm font-semibold text-[#006837] hover:bg-emerald-50 dark:border-emerald-500 dark:bg-slate-900 dark:text-emerald-300"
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
            <div role="status" className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-100">
              {cloudFeedback}
            </div>
          )}

          {/* Server Connection Status Banner */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start gap-3">
              <Server
                className={`mt-0.5 h-5 w-5 shrink-0 ${
                  serverHealth.status === 'connected'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : serverHealth.status === 'error'
                      ? 'text-red-600 dark:text-red-400'
                      : 'text-amber-600 dark:text-amber-400'
                }`}
                aria-hidden="true"
              />
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  สถานะการเชื่อมต่อเซิร์ฟเวอร์: {serverHealth.message}
                </h2>
                <p className="mt-0.5 font-mono text-xs text-slate-500 dark:text-slate-400">
                  อีเมลที่ผูกกับ Google Sheets: {linkedOwnerEmail} · LINE OA: {lineOaId}
                  {serverHealth.time ? ` · ตรวจล่าสุด ${new Date(serverHealth.time).toLocaleTimeString('th-TH')}` : ''}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void checkServerHealth()}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>ทดสอบเชื่อมต่อเซิร์ฟเวอร์</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Google Sheets Creation & Sync Panel */}
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                  <FileSpreadsheet className="h-5 w-5 text-[#006837] dark:text-emerald-400" aria-hidden="true" />
                  <span>สร้างไฟล์และบันทึกลง Google Sheets</span>
                </h2>
                <a
                  href={`https://docs.google.com/spreadsheets/d/${activeSpreadsheetId}/edit`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#006837] hover:underline dark:text-emerald-400"
                >
                  <span>เปิดสเปรดชีตเป้าหมาย</span>
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </a>
              </div>

              {/* Linked Owner Email Banner */}
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs dark:border-emerald-900/50 dark:bg-emerald-950/30">
                <p className="flex items-center gap-1.5 font-bold text-emerald-950 dark:text-emerald-200">
                  <Mail className="h-4 w-4 text-[#006837] dark:text-emerald-400" aria-hidden="true" />
                  <span>อีเมลผู้ดูแลที่ผูกกับไฟล์บันทึก Google Sheets</span>
                </p>
                <p className="mt-1 font-mono text-sm font-semibold text-[#006837] dark:text-emerald-300">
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
                      <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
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
                      ลงชื่อเข้าใช้ด้วยบัญชี Google ({linkedOwnerEmail}) เพื่อสร้างไฟล์ Google Sheet ใหม่บน Google Drive และบันทึกข้อมูลทั้ง 5 แท็บโดยตรง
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
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs dark:border-emerald-800 dark:bg-emerald-950/30">
                  <p className="font-bold text-emerald-900 dark:text-emerald-200">
                    สเปรดชีตจริง: {liveSheetInfo.title}
                  </p>
                  <p className="mt-1 text-emerald-800 dark:text-emerald-300">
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
                  className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#006837] px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50 dark:bg-emerald-600"
                >
                  <Cloud className="h-4 w-4" aria-hidden="true" />
                  <span>บันทึกข้อมูลลง Google Sheets เป้าหมาย</span>
                </button>
                <button
                  type="button"
                  disabled={cloudBusy}
                  onClick={requestConfirmCreateSpreadsheet}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#006837] bg-white px-3.5 py-2 text-xs font-semibold text-[#006837] hover:bg-emerald-50 disabled:opacity-50 dark:border-emerald-500 dark:bg-slate-900 dark:text-emerald-300"
                >
                  <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                  <span>สร้างไฟล์ Google Sheet ใหม่</span>
                </button>
                <button
                  type="button"
                  disabled={cloudBusy}
                  onClick={() => void handleExportGoogleSheetsWorkbook()}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-emerald-600 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-200"
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>ดาวน์โหลด .xlsx (5 แท็บ)</span>
                </button>
              </div>
            </div>

            {/* 5-Tab Schema, Linked Email & LINE OA Config */}
            <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
                  <CheckCircle2 className="h-5 w-5 text-[#006837] dark:text-emerald-400" aria-hidden="true" />
                  <span>โครงสร้างบันทึก Google Sheets (ครบทั้ง 5 แท็บ)</span>
                </h2>
              </div>

              {lastCreatedSheet && (
                <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-xs dark:border-emerald-700 dark:bg-emerald-950/40">
                  <p className="font-bold text-emerald-900 dark:text-emerald-200">
                    สร้างไฟล์ Google Sheet ใหม่สำเร็จ: {lastCreatedSheet.title}
                  </p>
                  <p className="mt-1 font-mono text-emerald-800 dark:text-emerald-300">
                    ID: {lastCreatedSheet.spreadsheetId}
                  </p>
                  <a
                    href={lastCreatedSheet.spreadsheetUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-[#006837] px-3 py-1.5 font-semibold text-white hover:bg-emerald-800"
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
                    <span className="font-mono font-semibold tabular-nums text-[#006837] dark:text-emerald-300">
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
                      className="rounded-lg bg-[#006837] px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 dark:bg-emerald-600"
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
          <QrCodePanel lineOaId={lineOaId} />
        </div>
      )}

      {/* TAB 5: LINE REPLY LOGS & FULL SYSTEM ACTIVITY AUDIT */}
      {activeTab === 'security' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900 lg:col-span-6">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-white">
              <Bell className="h-5 w-5 text-[#006837] dark:text-emerald-400" aria-hidden="true" />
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
                  className="w-full rounded-lg bg-[#006837] px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 dark:bg-emerald-600 sm:w-auto"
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
                        <span className="font-mono text-[11px] text-[#006837] dark:text-emerald-300">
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
              <Activity className="h-5 w-5 text-[#006837] dark:text-emerald-400" aria-hidden="true" />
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
                      <span className="font-mono font-bold text-[#006837] dark:text-emerald-300">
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

            {alertsLog.length > 0 && (
              <div className="max-h-40 space-y-2 overflow-y-auto border-t border-slate-100 pt-3 dark:border-slate-800">
                <p className="text-xs font-bold text-amber-800 dark:text-amber-300">
                  แจ้งเตือนความปลอดภัยล่าสุด ({alertsLog.length})
                </p>
                {alertsLog.slice(0, 5).map((alt) => (
                  <div
                    key={alt.id}
                    className="rounded-lg border border-amber-200 bg-amber-50/70 p-2.5 text-xs dark:border-amber-800 dark:bg-amber-950/30"
                  >
                    <p className="font-semibold text-amber-950 dark:text-amber-100">{alt.message}</p>
                    <p className="mt-0.5 font-mono text-[11px] tabular-nums text-amber-800 dark:text-amber-300">
                      {alt.usernameOrEmail} · {new Date(alt.timestamp).toLocaleString('th-TH')}
                    </p>
                  </div>
                ))}
              </div>
            )}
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
              อัปเดตสถานะ — <span className="font-mono">{editingRequest.requestCode}</span>
            </h3>
            <div>
              <label htmlFor="modal-status" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                สถานะใหม่
              </label>
              <select
                id="modal-status"
                value={nextStatus}
                onChange={(e) => setNextStatus(e.target.value as RequestStatus)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                {ALL_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {REQUEST_STATUS_LABELS[st]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="modal-tracking" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                เลขพัสดุไปรษณีย์ (ถ้ามี)
              </label>
              <input
                id="modal-tracking"
                type="text"
                value={nextTracking}
                onChange={(e) => setNextTracking(e.target.value)}
                placeholder="เช่น EF123456789TH"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label htmlFor="modal-note" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                หมายเหตุถึงผู้ขอ (ส่งแจ้งเตือนตอบกลับทาง LINE)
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
                ยกเลิก
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#006837] px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 dark:bg-emerald-600"
              >
                บันทึกและแจ้งเตือน LINE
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
              อัปเดตสถานะสมาชิก — {editingMember.fullName}
            </h3>
            <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
              {editingMember.id} · LINE: {editingMember.lineUserId || 'ไม่ได้ระบุ'}
            </p>
            <div>
              <label htmlFor="modal-mem-status" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                สถานะบัญชีสมาชิก
              </label>
              <select
                id="modal-mem-status"
                value={nextMemberStatus}
                onChange={(e) => setNextMemberStatus(e.target.value as MemberStatus)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                {ALL_MEMBER_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {MEMBER_STATUS_LABELS[st]}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="modal-mem-note" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                หมายเหตุถึงสมาชิก (ส่งแจ้งเตือนตอบกลับทาง LINE ด้วย)
              </label>
              <textarea
                id="modal-mem-note"
                rows={3}
                value={nextMemberNote}
                onChange={(e) => setNextMemberNote(e.target.value)}
                placeholder="เช่น ยืนยันข้อมูลบัตรประชาชนถูกต้องแล้ว"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingMember(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#006837] px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 dark:bg-emerald-600"
              >
                บันทึกสถานะ & แจ้งเตือน LINE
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
                      ? 'bg-[#006837] text-white dark:bg-emerald-600'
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
                      className="rounded-lg bg-[#006837] px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 dark:bg-emerald-600"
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

            <div className="flex justify-end gap-2 pt-2">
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
                className="rounded-lg bg-[#006837] px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 dark:bg-emerald-600"
              >
                ยืนยันดำเนินการ
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
