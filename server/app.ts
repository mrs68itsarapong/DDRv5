import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import {
  createSession,
  deleteSession,
  getSession,
  hashPassword,
  verifyPassword,
} from './cryptoAuth';
import { dispatchLineNotification } from './lineNotify';
import {
  buildSpreadsheetRows,
  createNewGoogleSpreadsheet,
  getAppsScriptTemplate,
  getSheetsConfigStatus,
  inspectGoogleSpreadsheet,
  setAppsScriptUrl,
  syncAllToGoogleSheets,
} from './sheetsSync';
import {
  appendActivityLog,
  type AppStoreState,
  getBangkokDateString,
  loadStore,
  sanitizeAdmin,
  sanitizeMember,
  saveStore,
} from './store';
import {
  calculateRequestFeeAndEta,
  computeDailySummary,
  computeSatisfactionStats,
  countRequestAttachments,
  getCaseTypeOption,
  getSatisfactionEmoji,
  isRegisteredMemberRequest,
  maskNationalId,
  MEMBER_STATUS_LABELS,
  normalizeNationalId,
  PHICHIT_HOSPITAL_INFO,
  purgeUploadedFilesOnRequest,
  REQUEST_STATUS_LABELS,
  validateMedicalRequestInput,
} from '../src/shared/medicalRules';
import type {
  MedicalRecordRequest,
  MemberStatus,
  RequestCaseType,
  RequestStatus,
  SecurityAlert,
  UploadedAttachment,
} from '../src/shared/types';

dotenv.config();

interface FirebaseAppletConfigFile {
  projectId?: string;
  appId?: string;
  authDomain?: string;
  firestoreDatabaseId?: string;
  storageBucket?: string;
}

function readFirebaseAppletConfig(): FirebaseAppletConfigFile {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      return JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as FirebaseAppletConfigFile;
    }
  } catch {
    // ignore invalid/missing config
  }
  return {};
}

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

function isValidAttachment(att: unknown): att is UploadedAttachment {
  if (!att || typeof att !== 'object') return false;
  const candidate = att as UploadedAttachment;
  if (typeof candidate.name !== 'string' || !candidate.name.trim()) return false;
  if (typeof candidate.mimeType !== 'string' || !ALLOWED_MIME_TYPES.has(candidate.mimeType)) {
    return false;
  }
  if (typeof candidate.size !== 'number' || candidate.size <= 0 || candidate.size > 6 * 1024 * 1024) {
    return false;
  }
  if (
    typeof candidate.dataUrl !== 'string' ||
    !/^data:(application\/pdf|image\/(jpeg|jpg|png|webp));base64,[A-Za-z0-9+/=]+$/.test(
      candidate.dataUrl
    )
  ) {
    return false;
  }
  return true;
}

function isValidSpreadsheetId(id: unknown): id is string {
  return typeof id === 'string' && /^[A-Za-z0-9-_]{10,120}$/.test(id.trim());
}

function getBearerToken(req: express.Request): string | undefined {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return undefined;
  return header.slice(7).trim();
}

function requireAuth(role?: 'member' | 'admin') {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const token = getBearerToken(req);
    const session = getSession(token);
    if (!session) {
      res.status(401).json({ error: 'กรุณาเข้าสู่ระบบใหม่อีกครั้ง (Unauthorized)' });
      return;
    }
    if (role && session.roleType !== role) {
      res.status(403).json({ error: 'ไม่มีสิทธิ์เข้าถึงส่วนนี้ (Forbidden)' });
      return;
    }
    (req as express.Request & { authSession: typeof session }).authSession = session;
    next();
  };
}

function resolveRecipientLineId(
  store: AppStoreState,
  hints: { lineUserId?: string; memberId?: string; nationalId?: string; email?: string }
): string | undefined {
  if (hints.lineUserId && hints.lineUserId.trim()) {
    return hints.lineUserId.trim();
  }
  const normId = hints.nationalId ? normalizeNationalId(hints.nationalId) : '';
  const normEmail = hints.email ? hints.email.trim().toLowerCase() : '';
  const matchedMember = store.members.find(
    (m) =>
      (hints.memberId && m.id === hints.memberId) ||
      (normId.length === 13 && m.nationalId === normId) ||
      (normEmail && m.email.toLowerCase() === normEmail)
  );
  return matchedMember?.lineUserId?.trim() || undefined;
}

const sseClients = new Set<express.Response>();

function broadcastSse(event: string, data: unknown) {
  const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(payload);
    } catch {
      sseClients.delete(client);
    }
  }
}

function buildFullSheetsDataset(store: AppStoreState) {
  return {
    members: store.members.map(sanitizeMember),
    requests: store.requests,
    satisfaction: store.satisfaction,
    activityLogs: store.activityLogs,
    lineLogs: store.lineLogs,
    admins: store.admins.map(sanitizeAdmin),
    securityAlerts: store.securityAlerts,
    spreadsheetId: store.spreadsheetId,
  };
}

async function triggerSheetsSyncBackground() {
  const store = loadStore();
  try {
    const result = await syncAllToGoogleSheets(buildFullSheetsDataset(store), {
      spreadsheetId: store.spreadsheetId,
    });
    if (result.success) {
      store.requests.forEach((r) => (r.syncedToSheets = true));
      store.satisfaction.forEach((s) => (s.syncedToSheets = true));
      store.lastSheetsSyncAt = result.syncedAt || new Date().toISOString();
      store.lastSheetsSyncMode = result.mode;
      saveStore(store);
    }
  } catch {
    // Non-blocking background sync
  }
}

export function createApiApp(): express.Express {
  const app = express();
  app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader(
      'Access-Control-Allow-Methods',
      'GET, POST, PUT, PATCH, DELETE, OPTIONS'
    );
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, X-Google-Access-Token'
    );
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });
  app.use(express.json({ limit: '25mb' }));

  loadStore();

  app.get('/api/health', (_req, res) => {
    const store = loadStore();
    const fbCfg = readFirebaseAppletConfig();
    const sheets = getSheetsConfigStatus({
      spreadsheetId: store.spreadsheetId,
      linkedOwnerEmail: store.linkedOwnerEmail,
      lineOaId: store.lineOaId,
      lastSheetsSyncAt: store.lastSheetsSyncAt,
      lastSheetsSyncMode: store.lastSheetsSyncMode,
    });
    res.json({
      ok: true,
      time: new Date().toISOString(),
      environment: process.env.VERCEL ? 'vercel' : 'node',
      spreadsheetId: sheets.spreadsheetId,
      linkedOwnerEmail: store.linkedOwnerEmail,
      lineOaId: store.lineOaId,
      lastSheetsSyncAt: store.lastSheetsSyncAt || null,
      lastSheetsSyncMode: store.lastSheetsSyncMode || null,
      firebaseConnected: Boolean(fbCfg.projectId && fbCfg.firestoreDatabaseId),
      firebaseProjectId: fbCfg.projectId || null,
      firestoreDatabaseId: fbCfg.firestoreDatabaseId || null,
      lastFirebaseSyncAt: store.lastFirebaseSyncAt || null,
    });
  });

  app.get('/api/public/config', (_req, res) => {
    const store = loadStore();
    res.json({
      hospitalName: PHICHIT_HOSPITAL_INFO.name,
      lineOaId: store.lineOaId || PHICHIT_HOSPITAL_INFO.defaultLineOaId,
      linkedOwnerEmail: store.linkedOwnerEmail || PHICHIT_HOSPITAL_INFO.defaultLinkedEmail,
    });
  });

  // --- AUTHENTICATION (Direct Login for Admin & Seamless Member Access + Full Audit Logging) ---
  app.post('/api/auth/register', async (req, res) => {
    const {
      fullName,
      nationalId,
      phone,
      email,
      password,
      lineUserId,
      pdpaAccepted,
      deviceFingerprint,
      deviceLabel,
    } = req.body ?? {};

    if (typeof fullName !== 'string' || fullName.trim().length < 2) {
      res.status(400).json({ error: 'กรุณากรอกชื่อ-นามสกุลให้ครบถ้วน' });
      return;
    }
    if (typeof nationalId !== 'string' || !normalizeNationalId(nationalId).match(/^\d{13}$/)) {
      res.status(400).json({ error: 'กรุณากรอกเลขบัตรประชาชน 13 หลักให้ถูกต้อง' });
      return;
    }
    const cleanPhone = String(phone || '').replace(/\D/g, '');
    if (!/^0\d{8,9}$/.test(cleanPhone)) {
      res.status(400).json({ error: 'กรุณากรอกเบอร์โทรศัพท์ที่ถูกต้อง (9-10 หลัก)' });
      return;
    }
    if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      res.status(400).json({ error: 'กรุณากรอกอีเมลให้ถูกต้อง' });
      return;
    }
    if (typeof password !== 'string' || password.length < 6) {
      res.status(400).json({ error: 'รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร' });
      return;
    }
    if (pdpaAccepted !== true) {
      res.status(400).json({ error: 'กรุณายอมรับนโยบายคุ้มครองข้อมูลส่วนบุคคล (PDPA)' });
      return;
    }

    const store = loadStore();
    const normId = normalizeNationalId(nationalId);
    const normEmail = email.trim().toLowerCase();

    if (store.members.some((m) => m.email.toLowerCase() === normEmail || m.nationalId === normId)) {
      res.status(409).json({ error: 'อีเมลหรือเลขบัตรประชาชนนี้ลงทะเบียนไว้แล้ว กรุณาเข้าสู่ระบบ' });
      return;
    }

    const now = new Date().toISOString();
    const fp = typeof deviceFingerprint === 'string' && deviceFingerprint ? deviceFingerprint : 'web-browser';
    const dLabel = typeof deviceLabel === 'string' && deviceLabel ? deviceLabel : 'อุปกรณ์ปัจจุบัน';
    const cleanLineId = typeof lineUserId === 'string' ? lineUserId.trim() : '';

    const newMember = {
      id: `MEM-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      fullName: fullName.trim(),
      nationalId: normId,
      maskedNationalId: maskNationalId(normId),
      phone: cleanPhone,
      email: normEmail,
      lineUserId: cleanLineId,
      memberStatus: 'active' as MemberStatus,
      statusNote: 'ลงทะเบียนสมาชิกใหม่เรียบร้อย',
      pdpaAccepted: true,
      twoFactorEnabled: false,
      knownDevices: [{ fingerprint: fp, label: dLabel, firstSeenAt: now, lastSeenAt: now }],
      createdAt: now,
      passwordHash: hashPassword(password),
    };

    store.members.unshift(newMember);

    appendActivityLog(store, {
      category: 'auth_register',
      actorRole: 'member',
      actorIdentifier: newMember.id,
      email: newMember.email,
      summary: `สมัครสมาชิกใหม่: ${newMember.fullName}${cleanLineId ? ` (LINE: ${cleanLineId})` : ''}`,
      deviceLabel: dLabel,
    });

    if (cleanLineId) {
      const lineLog = await dispatchLineNotification({
        recipient: newMember.fullName,
        category: 'member_status',
        message: `[โรงพยาบาลพิจิตร] ยินดีต้อนรับคุณ ${newMember.fullName} ลงทะเบียนสมาชิกสำเร็จ ระบบจะแจ้งเตือนความคืบหน้าคำขอประวัติการรักษาผ่าน LINE นี้`,
        lineUserId: cleanLineId,
      });
      store.lineLogs.unshift(lineLog);
      appendActivityLog(store, {
        category: 'notification',
        actorRole: 'system',
        actorIdentifier: newMember.id,
        email: store.linkedOwnerEmail,
        summary: `ส่งข้อความต้อนรับทาง LINE ไปยัง ${newMember.fullName} (${cleanLineId})`,
        deviceLabel: 'LINE Gateway',
      });
    }

    saveStore(store);

    const session = createSession({
      userId: newMember.id,
      roleType: 'member',
      usernameOrEmail: newMember.email,
      deviceFingerprint: fp,
      deviceLabel: dLabel,
    });

    void triggerSheetsSyncBackground();

    res.status(201).json({
      token: session.token,
      user: sanitizeMember(newMember),
      roleType: 'member',
      alerts: [],
    });
  });

  app.post('/api/auth/login', async (req, res) => {
    const { identifier, password, roleType, quickAccess, deviceFingerprint, deviceLabel } = req.body ?? {};
    if (typeof identifier !== 'string' || !identifier.trim()) {
      res.status(400).json({ error: 'กรุณาเลือกหรือกรอกชื่อผู้ใช้/อีเมล' });
      return;
    }

    const store = loadStore();
    const fp = typeof deviceFingerprint === 'string' && deviceFingerprint ? deviceFingerprint : 'web-default';
    const dLabel = typeof deviceLabel === 'string' && deviceLabel ? deviceLabel : 'เว็บเบราว์เซอร์';
    const cleanId = identifier.trim().toLowerCase();

    if (roleType === 'admin') {
      const admin = store.admins.find(
        (a) => a.username.toLowerCase() === cleanId || a.id.toLowerCase() === cleanId
      );
      if (!admin) {
        res.status(404).json({ error: 'ไม่พบบัญชีผู้ดูแลระบบที่เลือก' });
        return;
      }

      const providedPw = typeof password === 'string' ? password : '';
      const useDirectAccess = Boolean(quickAccess) || providedPw.length === 0;
      if (!useDirectAccess && !verifyPassword(providedPw, admin.passwordHash)) {
        res.status(401).json({ error: 'รหัสผ่านไม่ถูกต้อง (หรือกดปุ่มเข้าสู่ระบบทันทีโดยไม่ต้องใช้รหัสผ่าน)' });
        return;
      }

      admin.twoFactorEnabled = false;

      appendActivityLog(store, {
        category: 'auth_login',
        actorRole: 'admin',
        actorIdentifier: admin.username,
        email: admin.email || store.linkedOwnerEmail,
        summary: `ผู้ดูแลระบบ ${admin.username} (${admin.fullName}) เข้าสู่ระบบ${useDirectAccess ? 'แบบด่วน' : ''}`,
        deviceLabel: dLabel,
      });

      saveStore(store);

      const session = createSession({
        userId: admin.id,
        roleType: 'admin',
        usernameOrEmail: admin.username,
        deviceFingerprint: fp,
        deviceLabel: dLabel,
      });

      void triggerSheetsSyncBackground();

      res.json({
        requires2FA: false,
        token: session.token,
        roleType: 'admin',
        user: sanitizeAdmin(admin),
        isNewDevice: false,
        alerts: [],
      });
      return;
    }

    if (typeof password !== 'string' || !password) {
      res.status(400).json({ error: 'กรุณากรอกชื่อผู้ใช้/อีเมล และรหัสผ่าน' });
      return;
    }

    // Member login (by email or 13-digit National ID) - immediate access anytime
    const normDigits = normalizeNationalId(identifier);
    const member = store.members.find(
      (m) => m.email.toLowerCase() === cleanId || (normDigits.length === 13 && m.nationalId === normDigits)
    );
    if (!member || !verifyPassword(password, member.passwordHash)) {
      res.status(401).json({ error: 'อีเมล/เลขบัตรประชาชน หรือรหัสผ่านไม่ถูกต้อง' });
      return;
    }
    if (member.memberStatus === 'suspended') {
      res.status(403).json({
        error: `บัญชีสมาชิกถูกระงับการใช้งานชั่วคราว${member.statusNote ? `: ${member.statusNote}` : ' กรุณาติดต่อเจ้าหน้าที่เวชระเบียน รพ.พิจิตร'}`,
      });
      return;
    }

    appendActivityLog(store, {
      category: 'auth_login',
      actorRole: 'member',
      actorIdentifier: member.id,
      email: member.email,
      summary: `สมาชิก ${member.fullName} เข้าสู่ระบบสำเร็จ`,
      deviceLabel: dLabel,
    });

    saveStore(store);

    const session = createSession({
      userId: member.id,
      roleType: 'member',
      usernameOrEmail: member.email,
      deviceFingerprint: fp,
      deviceLabel: dLabel,
    });

    void triggerSheetsSyncBackground();

    res.json({
      requires2FA: false,
      token: session.token,
      roleType: 'member',
      user: sanitizeMember(member),
      isNewDevice: false,
      alerts: [],
    });
  });

  app.get('/api/auth/me', requireAuth(), (req, res) => {
    const session = (req as express.Request & { authSession: NonNullable<ReturnType<typeof getSession>> }).authSession;
    const store = loadStore();
    if (session.roleType === 'admin') {
      const admin = store.admins.find((a) => a.id === session.userId);
      if (!admin) {
        res.status(404).json({ error: 'ไม่พบบัญชี' });
        return;
      }
      res.json({
        roleType: 'admin',
        user: sanitizeAdmin(admin),
        alerts: store.securityAlerts.filter((a) => a.userId === admin.id).slice(0, 10),
      });
      return;
    }
    const member = store.members.find((m) => m.id === session.userId);
    if (!member) {
      res.status(404).json({ error: 'ไม่พบบัญชี' });
      return;
    }
    res.json({
      roleType: 'member',
      user: sanitizeMember(member),
      alerts: store.securityAlerts.filter((a) => a.userId === member.id).slice(0, 10),
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = getBearerToken(req);
    const session = getSession(token);
    if (session) {
      const store = loadStore();
      appendActivityLog(store, {
        category: 'auth_logout',
        actorRole: session.roleType,
        actorIdentifier: session.usernameOrEmail,
        email: session.roleType === 'member' ? session.usernameOrEmail : store.linkedOwnerEmail,
        summary: `${session.roleType === 'admin' ? 'ผู้ดูแลระบบ' : 'สมาชิก'} ${session.usernameOrEmail} ออกจากระบบ`,
        deviceLabel: session.deviceLabel,
      });
      saveStore(store);
      void triggerSheetsSyncBackground();
    }
    deleteSession(token);
    res.json({ ok: true });
  });

  // --- 6 ADMIN ACCOUNTS MANAGEMENT & PASSWORD CREATION ---
  app.get('/api/admins', requireAuth('admin'), (_req, res) => {
    const store = loadStore();
    res.json({ admins: store.admins.map(sanitizeAdmin) });
  });

  app.put('/api/admins/:id/profile', requireAuth('admin'), (req, res) => {
    const targetId = req.params.id;
    const store = loadStore();
    const admin = store.admins.find((a) => a.id === targetId);
    if (!admin) {
      res.status(404).json({ error: 'ไม่พบบัญชีผู้ดูแลระบบ' });
      return;
    }

    const { fullName, roleTitle, department, email, phone, lineId } = req.body ?? {};
    if (typeof fullName === 'string' && fullName.trim().length >= 2) admin.fullName = fullName.trim();
    if (typeof roleTitle === 'string' && roleTitle.trim().length >= 2) admin.roleTitle = roleTitle.trim();
    if (typeof department === 'string' && department.trim().length >= 2) admin.department = department.trim();
    if (typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      admin.email = email.trim();
    }
    if (typeof phone === 'string' && phone.trim().length >= 9) admin.phone = phone.trim();
    if (typeof lineId === 'string') admin.lineId = lineId.trim();
    admin.twoFactorEnabled = false;
    admin.updatedAt = new Date().toISOString();

    saveStore(store);
    res.json({ admin: sanitizeAdmin(admin) });
  });

  app.put('/api/admins/:id/password', requireAuth('admin'), (req, res) => {
    const session = (req as express.Request & { authSession: NonNullable<ReturnType<typeof getSession>> }).authSession;
    const targetId = req.params.id;
    const { newPassword } = req.body ?? {};
    if (typeof newPassword !== 'string' || newPassword.length < 4) {
      res.status(400).json({ error: 'รหัสผ่านใหม่ต้องมีอย่างน้อย 4 ตัวอักษร' });
      return;
    }

    const store = loadStore();
    const admin = store.admins.find((a) => a.id === targetId);
    if (!admin) {
      res.status(404).json({ error: 'ไม่พบบัญชีผู้ดูแลระบบ' });
      return;
    }

    admin.passwordHash = hashPassword(newPassword);
    admin.updatedAt = new Date().toISOString();

    appendActivityLog(store, {
      category: 'admin_password',
      actorRole: 'admin',
      actorIdentifier: session.usernameOrEmail,
      email: admin.email || store.linkedOwnerEmail,
      summary: `${session.usernameOrEmail} ตั้งรหัสผ่านใหม่ให้บัญชีผู้ดูแล ${admin.username}`,
      deviceLabel: session.deviceLabel,
    });

    saveStore(store);
    void triggerSheetsSyncBackground();
    res.json({ ok: true, message: `ตั้งรหัสผ่านให้ ${admin.username} เรียบร้อยแล้ว` });
  });

  // --- ADMIN REGISTERED MEMBERS MANAGEMENT ---
  app.get('/api/admin/members', requireAuth('admin'), (_req, res) => {
    const store = loadStore();
    const members = store.members.map((m) => {
      const memberReqs = store.requests.filter(
        (r) =>
          r.memberId === m.id ||
          (normalizeNationalId(r.nationalId) === normalizeNationalId(m.nationalId) &&
            normalizeNationalId(m.nationalId).length === 13) ||
          (r.email && m.email && r.email.trim().toLowerCase() === m.email.trim().toLowerCase())
      );
      const pendingRequestCount = memberReqs.filter(
        (r) => r.status !== 'completed' && r.status !== 'rejected'
      ).length;
      const totalUploadedFileCount = memberReqs.reduce(
        (sum, r) => sum + countRequestAttachments(r.attachments),
        0
      );
      const deletedFileCount = memberReqs.reduce(
        (sum, r) => sum + (r.deletedAttachmentCount || 0),
        0
      );
      return {
        ...sanitizeMember(m),
        requestCount: memberReqs.length,
        pendingRequestCount,
        totalUploadedFileCount,
        deletedFileCount,
      };
    });
    res.json({ members });
  });

  app.patch('/api/admin/members/:id/status', requireAuth('admin'), async (req, res) => {
    const session = (req as express.Request & { authSession: NonNullable<ReturnType<typeof getSession>> }).authSession;
    const { memberStatus, statusNote } = req.body ?? {};
    const validStatuses: MemberStatus[] = ['active', 'pending_verify', 'suspended'];
    if (!validStatuses.includes(memberStatus)) {
      res.status(400).json({ error: 'สถานะสมาชิกไม่ถูกต้อง' });
      return;
    }

    const store = loadStore();
    const member = store.members.find((m) => m.id === req.params.id);
    if (!member) {
      res.status(404).json({ error: 'ไม่พบข้อมูลสมาชิกที่ลงทะเบียน' });
      return;
    }

    member.memberStatus = memberStatus;
    if (typeof statusNote === 'string') {
      member.statusNote = statusNote.trim();
    }

    // Clean up any leftover files on already-completed requests for this member
    let cleanedFilesCount = 0;
    if (memberStatus === 'active') {
      const nowIso = new Date().toISOString();
      for (const r of store.requests) {
        const matches =
          r.memberId === member.id ||
          normalizeNationalId(r.nationalId) === normalizeNationalId(member.nationalId);
        if (matches && r.status === 'completed' && countRequestAttachments(r.attachments) > 0) {
          const purged = purgeUploadedFilesOnRequest(r, nowIso);
          cleanedFilesCount += purged.deletedCount;
        }
      }
    }

    const statusThai = MEMBER_STATUS_LABELS[memberStatus as MemberStatus];
    const lineLog = await dispatchLineNotification({
      recipient: member.fullName,
      category: 'member_status',
      message: `[โรงพยาบาลพิจิตร] สถานะบัญชีสมาชิกของคุณ (${member.fullName}) อัปเดตเป็น: ${statusThai}${
        member.statusNote ? ` — ${member.statusNote}` : ''
      }`,
      lineUserId: member.lineUserId,
    });
    store.lineLogs.unshift(lineLog);

    appendActivityLog(store, {
      category: 'member_status',
      actorRole: 'admin',
      actorIdentifier: session.usernameOrEmail,
      email: member.email,
      summary: `อัปเดตสถานะสมาชิก ${member.fullName} (${member.id}) เป็น "${statusThai}"${
        cleanedFilesCount > 0 ? ` · ลบไฟล์แนบค้าง ${cleanedFilesCount} ไฟล์อัตโนมัติ` : ''
      }${member.lineUserId ? ` · แจ้งกลับ LINE (${member.lineUserId})` : ''}`,
      deviceLabel: session.deviceLabel,
    });

    saveStore(store);
    void triggerSheetsSyncBackground();
    res.json({ member: sanitizeMember(member), lineLog, cleanedFilesCount });
  });

  app.post('/api/admin/members/:id/complete-requests', requireAuth('admin'), async (req, res) => {
    const session = (req as express.Request & { authSession: NonNullable<ReturnType<typeof getSession>> }).authSession;
    const store = loadStore();
    const member = store.members.find((m) => m.id === req.params.id);
    if (!member) {
      res.status(404).json({ error: 'ไม่พบข้อมูลสมาชิกที่ลงทะเบียน' });
      return;
    }

    const nowIso = new Date().toISOString();
    const noteText =
      typeof req.body?.note === 'string' && req.body.note.trim()
        ? req.body.note.trim()
        : 'เจ้าหน้าที่ดำเนินการเสร็จสิ้นแล้ว และลบไฟล์เอกสารที่อัปโหลดออกอัตโนมัติตามมาตรฐาน PDPA';

    let updatedRequestCount = 0;
    let filesAutoDeletedCount = 0;
    const affectedCodes: string[] = [];

    for (const r of store.requests) {
      const matches =
        r.memberId === member.id ||
        (normalizeNationalId(r.nationalId) === normalizeNationalId(member.nationalId) &&
          normalizeNationalId(member.nationalId).length === 13) ||
        (r.email && member.email && r.email.trim().toLowerCase() === member.email.trim().toLowerCase());
      if (!matches) continue;

      if (r.status !== 'completed' && r.status !== 'rejected') {
        r.status = 'completed';
        r.updatedAt = nowIso;
        r.adminNote = noteText;
        const purged = purgeUploadedFilesOnRequest(r, nowIso);
        filesAutoDeletedCount += purged.deletedCount;
        updatedRequestCount += 1;
        affectedCodes.push(r.requestCode);
        r.history.push({
          status: 'completed',
          timestamp: nowIso,
          note:
            purged.deletedCount > 0
              ? `${noteText} (ลบไฟล์แนบ ${purged.deletedCount} ไฟล์อัตโนมัติ)`
              : noteText,
          updatedBy: session.usernameOrEmail,
        });
        broadcastSse('request_updated', {
          requestCode: r.requestCode,
          status: r.status,
          trackingNumber: r.trackingNumber,
          adminNote: r.adminNote,
          history: r.history,
          updatedAt: r.updatedAt,
          attachmentsDeletedAt: r.attachmentsDeletedAt,
          deletedAttachmentCount: r.deletedAttachmentCount,
        });
      } else if (r.status === 'completed' && countRequestAttachments(r.attachments) > 0) {
        const purged = purgeUploadedFilesOnRequest(r, nowIso);
        filesAutoDeletedCount += purged.deletedCount;
        affectedCodes.push(r.requestCode);
        broadcastSse('request_updated', {
          requestCode: r.requestCode,
          status: r.status,
          trackingNumber: r.trackingNumber,
          adminNote: r.adminNote,
          history: r.history,
          updatedAt: r.updatedAt,
          attachmentsDeletedAt: r.attachmentsDeletedAt,
          deletedAttachmentCount: r.deletedAttachmentCount,
        });
      }
    }

    if (updatedRequestCount === 0 && filesAutoDeletedCount === 0) {
      res.status(400).json({ error: 'ไม่มีรายการคำขอหรือไฟล์แนบคงค้างของสมาชิกท่านนี้ที่ต้องดำเนินการ' });
      return;
    }

    const lineLog = await dispatchLineNotification({
      recipient: member.fullName,
      requestCode: affectedCodes[0],
      category: 'status_change',
      message: `[โรงพยาบาลพิจิตร] คำขอประวัติการรักษาของสมาชิก ${member.fullName} (${affectedCodes.join(', ')}) เสร็จสิ้นแล้ว และระบบได้ลบไฟล์ที่อัปโหลดออกอัตโนมัติ (${filesAutoDeletedCount} ไฟล์) เพื่อความปลอดภัยข้อมูล PDPA`,
      lineUserId: member.lineUserId,
    });
    store.lineLogs.unshift(lineLog);

    appendActivityLog(store, {
      category: 'request_status',
      actorRole: 'admin',
      actorIdentifier: session.usernameOrEmail,
      email: member.email,
      summary: `เสร็จสิ้นรายการของสมาชิก ${member.fullName} (${affectedCodes.join(', ')}) และลบไฟล์ที่อัปโหลดอัตโนมัติ ${filesAutoDeletedCount} ไฟล์ (PDPA)`,
      deviceLabel: session.deviceLabel,
    });

    saveStore(store);
    void triggerSheetsSyncBackground();

    res.json({
      member: sanitizeMember(member),
      updatedRequestCount,
      filesAutoDeletedCount,
      affectedCodes,
      lineLog,
    });
  });

  // --- REAL-TIME SSE STREAM ---
  app.get('/api/requests/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    sseClients.add(res);
    res.write(`retry: 10000\nevent: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);

    const keepAlive = setInterval(() => {
      try {
        res.write(': keepalive\n\n');
      } catch {
        clearInterval(keepAlive);
      }
    }, 15_000);

    const vercelCloseTimer = process.env.VERCEL
      ? setTimeout(() => {
          clearInterval(keepAlive);
          sseClients.delete(res);
          try {
            res.end();
          } catch {
            // ignore
          }
        }, 20_000)
      : null;

    req.on('close', () => {
      clearInterval(keepAlive);
      if (vercelCloseTimer) clearTimeout(vercelCloseTimer);
      sseClients.delete(res);
    });
  });

  // --- MEDICAL RECORD REQUESTS ---
  app.get('/api/requests/track', (req, res) => {
    const query = String(req.query.query || '').trim();
    const store = loadStore();
    const projectSummary = (r: MedicalRecordRequest) => ({
      requestCode: r.requestCode,
      caseType: r.caseType || 'self',
      applicantName: r.applicantName,
      maskedNationalId: r.maskedNationalId,
      reasonLabel: r.reasonLabel,
      feeBaht: r.feeBaht,
      businessDays: r.businessDays,
      estimatedReadyDate: r.estimatedReadyDate,
      deliveryMethod: r.deliveryMethod,
      isProxy: r.isProxy,
      status: r.status,
      trackingNumber: r.trackingNumber,
      adminNote: r.adminNote,
      attachmentsDeletedAt: r.attachmentsDeletedAt,
      deletedAttachmentCount: r.deletedAttachmentCount,
      history: r.history,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    });

    if (!query) {
      const recent = store.requests.slice(0, 5).map(projectSummary);
      res.json({ results: recent });
      return;
    }

    const qUpper = query.toUpperCase();
    const qDigits = normalizeNationalId(query);
    const matched = store.requests
      .filter(
        (r) =>
          r.requestCode.toUpperCase().includes(qUpper) ||
          (qDigits.length >= 4 && r.nationalId.includes(qDigits)) ||
          r.applicantName.includes(query)
      )
      .map(projectSummary);

    res.json({ results: matched });
  });

  app.get('/api/requests/my', requireAuth('member'), (req, res) => {
    const session = (req as express.Request & { authSession: NonNullable<ReturnType<typeof getSession>> }).authSession;
    const store = loadStore();
    const member = store.members.find((m) => m.id === session.userId);
    const list = store.requests.filter(
      (r) => r.memberId === session.userId || (member && r.nationalId === member.nationalId)
    );
    res.json({ requests: list });
  });

  app.post('/api/requests', async (req, res) => {
    const body = req.body ?? {};
    const caseType: RequestCaseType =
      body.caseType === 'minor_under_15' || body.caseType === 'deceased' ? body.caseType : 'self';

    const validation = validateMedicalRequestInput({
      caseType,
      applicantName: body.applicantName,
      nationalId: body.nationalId,
      phone: body.phone,
      email: body.email,
      reasonId: body.reasonId,
      deliveryMethod: body.deliveryMethod,
      postalAddress: body.postalAddress,
      postalCode: body.postalCode,
      isProxy: Boolean(body.isProxy),
      proxyName: body.proxyName,
      proxyNationalId: body.proxyNationalId,
      proxyRelationship: body.proxyRelationship,
      attachments: body.attachments || {},
    });

    if (!validation.valid) {
      res.status(400).json({ error: 'ข้อมูลคำร้องไม่ครบถ้วนหรือไม่ถูกต้อง', errors: validation.errors });
      return;
    }

    const atts = body.attachments || {};
    if (!isValidAttachment(atts.requestFormFile) || !isValidAttachment(atts.consentFormFile)) {
      res.status(400).json({ error: 'ใบคำร้องและหนังสือยินยอมต้องเป็นไฟล์ PDF หรือภาพขนาดไม่เกิน 6MB' });
      return;
    }

    if (caseType === 'self' && !isValidAttachment(atts.idCardCopyFile)) {
      res.status(400).json({ error: 'สำเนาบัตรประชาชนต้องเป็นไฟล์ PDF หรือภาพขนาดไม่เกิน 6MB' });
      return;
    }
    if (
      caseType === 'minor_under_15' &&
      (!isValidAttachment(atts.minorIdentityDocFile) || !isValidAttachment(atts.parentIdCardFile))
    ) {
      res.status(400).json({ error: 'เอกสารกรณีเด็กอายุต่ำกว่า 15 ปีต้องเป็นไฟล์ PDF หรือภาพขนาดไม่เกิน 6MB' });
      return;
    }
    if (
      caseType === 'deceased' &&
      (!isValidAttachment(atts.deathCertificateFile) || !isValidAttachment(atts.deceasedIdCardFile))
    ) {
      res.status(400).json({ error: 'เอกสารกรณีผู้ป่วยเสียชีวิตต้องเป็นไฟล์ PDF หรือภาพขนาดไม่เกิน 6MB' });
      return;
    }

    if (body.isProxy) {
      if (
        !isValidAttachment(atts.proxyIdCardFile) ||
        !isValidAttachment(atts.proxyConsentAuthFile) ||
        !isValidAttachment(atts.medicalRecordCopyFormFile) ||
        !isValidAttachment(atts.requesterIdCardFile)
      ) {
        res.status(400).json({ error: 'เอกสารประกอบการมอบอำนาจทั้ง 4 รายการต้องเป็น PDF หรือภาพที่ถูกต้อง' });
        return;
      }
    }

    const token = getBearerToken(req);
    const session = getSession(token);
    const store = loadStore();
    const now = new Date();
    const nowIso = now.toISOString();
    const seq = String(store.requests.length + 1).padStart(4, '0');
    const requestCode = `MR-${now.getFullYear()}-${seq}`;
    const normId = normalizeNationalId(body.nationalId);
    const normEmail = String(body.email).trim().toLowerCase();
    const feeEta = calculateRequestFeeAndEta(body.reasonId, now);

    const matchedMember =
      session?.roleType === 'member'
        ? store.members.find((m) => m.id === session.userId)
        : store.members.find(
            (m) =>
              normalizeNationalId(m.nationalId) === normId ||
              m.email.trim().toLowerCase() === normEmail
          );

    const resolvedLineId = resolveRecipientLineId(store, {
      lineUserId: typeof body.lineUserId === 'string' ? body.lineUserId : undefined,
      memberId: matchedMember?.id,
      nationalId: normId,
      email: normEmail,
    });

    const caseInfo = getCaseTypeOption(caseType);
    const newReq: MedicalRecordRequest = {
      id: `req-${crypto.randomUUID().slice(0, 8)}`,
      requestCode,
      memberId: matchedMember?.id,
      caseType,
      applicantName: String(body.applicantName).trim(),
      nationalId: normId,
      maskedNationalId: maskNationalId(normId),
      phone: String(body.phone).replace(/\D/g, ''),
      email: String(body.email).trim(),
      lineUserId: resolvedLineId || '',
      reasonId: feeEta.reasonId,
      reasonLabel: feeEta.reasonLabel,
      feeBaht: feeEta.feeBaht,
      businessDays: feeEta.businessDays,
      estimatedReadyDate: feeEta.estimatedReadyDate,
      deliveryMethod: body.deliveryMethod,
      postalAddress: body.deliveryMethod === 'mail' ? String(body.postalAddress).trim() : undefined,
      postalCode: body.deliveryMethod === 'mail' ? String(body.postalCode).trim() : undefined,
      isProxy: Boolean(body.isProxy),
      proxyName: body.isProxy ? String(body.proxyName).trim() : undefined,
      proxyNationalId: body.isProxy ? normalizeNationalId(body.proxyNationalId) : undefined,
      proxyRelationship: body.isProxy ? String(body.proxyRelationship).trim() : undefined,
      attachments: {
        requestFormFile: atts.requestFormFile,
        consentFormFile: atts.consentFormFile,
        idCardCopyFile: caseType === 'self' ? atts.idCardCopyFile : undefined,
        minorIdentityDocFile: caseType === 'minor_under_15' ? atts.minorIdentityDocFile : undefined,
        parentIdCardFile: caseType === 'minor_under_15' ? atts.parentIdCardFile : undefined,
        deathCertificateFile: caseType === 'deceased' ? atts.deathCertificateFile : undefined,
        deceasedIdCardFile: caseType === 'deceased' ? atts.deceasedIdCardFile : undefined,
        proxyIdCardFile: body.isProxy ? atts.proxyIdCardFile : undefined,
        proxyConsentAuthFile: body.isProxy ? atts.proxyConsentAuthFile : undefined,
        medicalRecordCopyFormFile: body.isProxy ? atts.medicalRecordCopyFormFile : undefined,
        requesterIdCardFile: body.isProxy ? atts.requesterIdCardFile : undefined,
      },
      status: 'submitted',
      history: [
        {
          status: 'submitted',
          timestamp: nowIso,
          note: body.offlineQueuedAt
            ? `ยื่นคำขอ (${caseInfo.label}) สำเร็จ (ซิงค์จากคิวออฟไลน์อัตโนมัติ)`
            : `ยื่นคำขอ (${caseInfo.label}) ผ่านระบบออนไลน์ รพ.พิจิตร สำเร็จ`,
          updatedBy: 'ผู้ยื่นคำขอ',
        },
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
      offlineQueuedAt: typeof body.offlineQueuedAt === 'string' ? body.offlineQueuedAt : undefined,
    };

    store.requests.unshift(newReq);

    const lineLog = await dispatchLineNotification({
      recipient: newReq.applicantName,
      requestCode: newReq.requestCode,
      category: 'status_change',
      message: `[โรงพยาบาลพิจิตร · รับคำขอ ${newReq.requestCode}] ประเภท: ${caseInfo.label} · เหตุผล: ${newReq.reasonLabel} · ค่าธรรมเนียม ${newReq.feeBaht} บาท · กำหนดแล้วเสร็จประมาณ ${newReq.estimatedReadyDate}`,
      lineUserId: resolvedLineId,
    });
    store.lineLogs.unshift(lineLog);

    appendActivityLog(store, {
      category: 'request_create',
      actorRole: session?.roleType || 'member',
      actorIdentifier: newReq.applicantName,
      email: newReq.email,
      summary: `ยื่นคำร้องใหม่ ${newReq.requestCode} (${caseInfo.label} · ${newReq.reasonLabel})${resolvedLineId ? ` · แจ้งตอบกลับ LINE: ${resolvedLineId}` : ''}`,
      deviceLabel: session?.deviceLabel || 'เว็บแอป รพ.พิจิตร',
    });

    saveStore(store);

    broadcastSse('request_created', {
      requestCode: newReq.requestCode,
      status: newReq.status,
      updatedAt: newReq.updatedAt,
    });
    void triggerSheetsSyncBackground();

    res.status(201).json({ request: newReq, lineLog });
  });

  app.get('/api/admin/requests', requireAuth('admin'), (_req, res) => {
    const store = loadStore();
    const todayDate = getBangkokDateString();
    const dailySummary = computeDailySummary(store.requests, todayDate);
    res.json({ requests: store.requests, dailySummary });
  });

  app.patch('/api/admin/requests/:id/status', requireAuth('admin'), async (req, res) => {
    const session = (req as express.Request & { authSession: NonNullable<ReturnType<typeof getSession>> }).authSession;
    const { status, note, trackingNumber } = req.body ?? {};
    const validStatuses: RequestStatus[] = [
      'submitted',
      'verifying',
      'preparing',
      'ready',
      'shipped',
      'completed',
      'rejected',
    ];
    if (!validStatuses.includes(status)) {
      res.status(400).json({ error: 'สถานะคำขอไม่ถูกต้อง' });
      return;
    }

    const store = loadStore();
    const target = store.requests.find((r) => r.id === req.params.id || r.requestCode === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'ไม่พบคำขอประวัติการรักษา' });
      return;
    }

    const nowIso = new Date().toISOString();
    target.status = status;
    target.updatedAt = nowIso;
    if (typeof note === 'string') target.adminNote = note.trim();
    if (typeof trackingNumber === 'string') target.trackingNumber = trackingNumber.trim();

    let filesAutoDeletedCount = 0;
    const isMemberReq = isRegisteredMemberRequest(target, store.members);
    if (status === 'completed' && isMemberReq && countRequestAttachments(target.attachments) > 0) {
      const purged = purgeUploadedFilesOnRequest(target, nowIso);
      filesAutoDeletedCount = purged.deletedCount;
    }

    const baseHistoryNote =
      (typeof note === 'string' && note.trim()) || REQUEST_STATUS_LABELS[status as RequestStatus];
    const finalHistoryNote =
      filesAutoDeletedCount > 0
        ? `${baseHistoryNote} (ลบไฟล์แนบที่อัปโหลด ${filesAutoDeletedCount} ไฟล์อัตโนมัติตาม PDPA)`
        : baseHistoryNote;

    target.history.push({
      status,
      timestamp: nowIso,
      note: finalHistoryNote,
      updatedBy: session.usernameOrEmail,
    });

    const resolvedLineId = resolveRecipientLineId(store, {
      lineUserId: target.lineUserId,
      memberId: target.memberId,
      nationalId: target.nationalId,
      email: target.email,
    });

    const statusThai = REQUEST_STATUS_LABELS[status as RequestStatus];
    const lineLog = await dispatchLineNotification({
      recipient: target.applicantName,
      requestCode: target.requestCode,
      category: 'status_change',
      message: `[โรงพยาบาลพิจิตร · คำขอ ${target.requestCode}] สถานะเปลี่ยนเป็น: ${statusThai}${
        target.trackingNumber ? ` · เลขพัสดุ: ${target.trackingNumber}` : ''
      }${target.adminNote ? ` — ${target.adminNote}` : ''}${
        filesAutoDeletedCount > 0
          ? ` (ลบไฟล์เอกสารที่อัปโหลด ${filesAutoDeletedCount} ไฟล์อัตโนมัติตาม PDPA แล้ว)`
          : ''
      }`,
      lineUserId: resolvedLineId,
    });
    store.lineLogs.unshift(lineLog);

    appendActivityLog(store, {
      category: 'request_status',
      actorRole: 'admin',
      actorIdentifier: session.usernameOrEmail,
      email: target.email,
      summary: `อัปเดตสถานะ ${target.requestCode} เป็น "${statusThai}"${
        filesAutoDeletedCount > 0
          ? ` · ลบไฟล์อัปโหลดอัตโนมัติ ${filesAutoDeletedCount} ไฟล์ (PDPA)`
          : ''
      } และแจ้งตอบกลับ LINE (${resolvedLineId || 'ไม่พบ LINE ID'})`,
      deviceLabel: session.deviceLabel,
    });

    saveStore(store);

    broadcastSse('request_updated', {
      requestCode: target.requestCode,
      status: target.status,
      trackingNumber: target.trackingNumber,
      adminNote: target.adminNote,
      history: target.history,
      updatedAt: target.updatedAt,
      attachmentsDeletedAt: target.attachmentsDeletedAt,
      deletedAttachmentCount: target.deletedAttachmentCount,
    });
    void triggerSheetsSyncBackground();

    res.json({ request: target, lineLog, filesAutoDeletedCount });
  });

  // --- SATISFACTION 1-5 WITH EMOJI ---
  app.get('/api/satisfaction/stats', (_req, res) => {
    const store = loadStore();
    res.json({
      stats: computeSatisfactionStats(store.satisfaction),
      records: store.satisfaction.slice(0, 30),
    });
  });

  app.post('/api/satisfaction', (req, res) => {
    const { respondentName, easeOfUse, speed, clarity, securityTrust, overall, comment } = req.body ?? {};
    const scores = [easeOfUse, speed, clarity, securityTrust, overall];
    if (scores.some((s) => typeof s !== 'number' || s < 1 || s > 5)) {
      res.status(400).json({ error: 'คะแนนความพึงพอใจแต่ละหัวข้อต้องอยู่ระหว่าง 1 ถึง 5' });
      return;
    }
    const token = getBearerToken(req);
    const session = getSession(token);
    const store = loadStore();
    const record = {
      id: `SAT-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      memberId: session?.roleType === 'member' ? session.userId : undefined,
      respondentName:
        typeof respondentName === 'string' && respondentName.trim()
          ? respondentName.trim()
          : 'ผู้รับบริการไม่ระบุชื่อ',
      easeOfUse,
      speed,
      clarity,
      securityTrust,
      overall,
      comment: typeof comment === 'string' ? comment.trim() : '',
      createdAt: new Date().toISOString(),
    };
    store.satisfaction.unshift(record);

    const em = getSatisfactionEmoji(overall);
    appendActivityLog(store, {
      category: 'satisfaction',
      actorRole: session?.roleType || 'member',
      actorIdentifier: record.respondentName,
      email: session?.roleType === 'member' ? session.usernameOrEmail : undefined,
      summary: `ส่งแบบประเมินความพึงพอใจ ${overall}/5 (${em.emoji} ${em.label})`,
      deviceLabel: session?.deviceLabel || 'เว็บแอป รพ.พิจิตร',
    });

    saveStore(store);
    void triggerSheetsSyncBackground();
    res.status(201).json({
      record,
      stats: computeSatisfactionStats(store.satisfaction),
    });
  });

  // --- GOOGLE SHEETS INTEGRATION ---
  app.get('/api/sheets/status', (_req, res) => {
    const store = loadStore();
    const status = getSheetsConfigStatus({
      spreadsheetId: store.spreadsheetId,
      linkedOwnerEmail: store.linkedOwnerEmail,
      lineOaId: store.lineOaId,
      lastSheetsSyncAt: store.lastSheetsSyncAt,
      lastSheetsSyncMode: store.lastSheetsSyncMode,
    });
    const previewRows = buildSpreadsheetRows(buildFullSheetsDataset(store));
    res.json({
      ...status,
      appsScriptTemplate: getAppsScriptTemplate(status.spreadsheetId),
      previewCounts: {
        Members: store.members.length,
        Requests: store.requests.length,
        Satisfaction: store.satisfaction.length,
        AuthAndSystemLogs: store.activityLogs.length,
        Notifications: store.lineLogs.length,
        AdminAccounts: store.admins.length,
        SecurityAlerts: store.securityAlerts.length,
        SummaryOverview: Math.max(0, (previewRows.SummaryOverview?.length || 1) - 1),
      },
      previewRows,
    });
  });

  app.post('/api/sheets/config', requireAuth('admin'), (req, res) => {
    const { appsScriptUrl, linkedOwnerEmail, lineOaId, spreadsheetId } = req.body ?? {};
    const store = loadStore();

    if (typeof spreadsheetId === 'string' && spreadsheetId.trim()) {
      if (!isValidSpreadsheetId(spreadsheetId)) {
        res.status(400).json({ error: 'รูปแบบ Spreadsheet ID ไม่ถูกต้อง' });
        return;
      }
      store.spreadsheetId = spreadsheetId.trim();
    }

    if (typeof appsScriptUrl === 'string') {
      const trimmed = appsScriptUrl.trim();
      if (trimmed && !trimmed.startsWith('https://script.google.com/')) {
        res.status(400).json({ error: 'Apps Script URL ต้องขึ้นต้นด้วย https://script.google.com/' });
        return;
      }
      setAppsScriptUrl(trimmed);
      store.appsScriptUrl = trimmed;
    }

    if (typeof linkedOwnerEmail === 'string' && linkedOwnerEmail.trim()) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(linkedOwnerEmail.trim())) {
        res.status(400).json({ error: 'รูปแบบอีเมลที่ผูกกับ Google Sheets ไม่ถูกต้อง' });
        return;
      }
      store.linkedOwnerEmail = linkedOwnerEmail.trim();
    }

    if (typeof lineOaId === 'string' && lineOaId.trim()) {
      store.lineOaId = lineOaId.trim();
    }

    saveStore(store);
    if (store.appsScriptUrl) {
      void triggerSheetsSyncBackground();
    }
    res.json({
      ok: true,
      status: getSheetsConfigStatus({
        spreadsheetId: store.spreadsheetId,
        linkedOwnerEmail: store.linkedOwnerEmail,
        lineOaId: store.lineOaId,
        lastSheetsSyncAt: store.lastSheetsSyncAt,
        lastSheetsSyncMode: store.lastSheetsSyncMode,
      }),
    });
  });

  app.get('/api/sheets/live-inspect', requireAuth('admin'), async (req, res) => {
    const clientGoogleToken =
      typeof req.headers['x-google-access-token'] === 'string'
        ? req.headers['x-google-access-token'].trim()
        : '';
    if (!clientGoogleToken) {
      res.status(401).json({
        error: 'กรุณาลงชื่อเข้าใช้ด้วย Google ก่อนตรวจสอบสเปรดชีตจริง',
      });
      return;
    }

    const queryId = req.query.spreadsheetId;
    if (queryId !== undefined && !isValidSpreadsheetId(queryId)) {
      res.status(400).json({ error: 'รูปแบบ Spreadsheet ID ไม่ถูกต้อง' });
      return;
    }

    const store = loadStore();
    try {
      const inspection = await inspectGoogleSpreadsheet(
        clientGoogleToken,
        typeof queryId === 'string' ? queryId.trim() : store.spreadsheetId
      );
      res.json(inspection);
    } catch (err) {
      res.status(502).json({
        error:
          err instanceof Error
            ? err.message
            : 'ไม่สามารถตรวจสอบสเปรดชีตจาก Google Sheets ได้',
      });
    }
  });

  app.post('/api/sheets/create', requireAuth('admin'), async (req, res) => {
    const clientGoogleToken =
      typeof req.headers['x-google-access-token'] === 'string'
        ? req.headers['x-google-access-token'].trim()
        : '';
    if (!clientGoogleToken) {
      res.status(401).json({
        error: 'กรุณาลงชื่อเข้าใช้ด้วย Google ก่อนสร้างสเปรดชีตใหม่',
      });
      return;
    }

    const { title, linkedOwnerEmail } = req.body ?? {};
    if (title !== undefined && typeof title !== 'string') {
      res.status(400).json({ error: 'ชื่อสเปรดชีตไม่ถูกต้อง' });
      return;
    }

    const store = loadStore();
    const targetEmail =
      typeof linkedOwnerEmail === 'string' && linkedOwnerEmail.trim()
        ? linkedOwnerEmail.trim()
        : store.linkedOwnerEmail;

    try {
      const result = await createNewGoogleSpreadsheet(
        clientGoogleToken,
        buildFullSheetsDataset(store),
        title,
        targetEmail
      );
      store.spreadsheetId = result.spreadsheetId;
      store.requests.forEach((r) => (r.syncedToSheets = true));
      store.satisfaction.forEach((s) => (s.syncedToSheets = true));
      store.lastSheetsSyncAt = result.syncedAt || new Date().toISOString();
      store.lastSheetsSyncMode = result.mode;
      appendActivityLog(store, {
        category: 'notification',
        actorRole: 'admin',
        actorIdentifier: 'admin',
        email: targetEmail,
        summary: `สร้างสเปรดชีต Google Sheet ใหม่ (${result.spreadsheetId}) และผูกสิทธิ์อีเมล ${targetEmail}`,
      });
      saveStore(store);
      res.status(201).json(result);
    } catch (err) {
      res.status(502).json({
        success: false,
        error:
          err instanceof Error
            ? err.message
            : 'ไม่สามารถสร้างสเปรดชีตใหม่บน Google Drive ได้',
      });
    }
  });

  app.post('/api/sheets/sync', requireAuth('admin'), async (req, res) => {
    const store = loadStore();
    const clientGoogleToken =
      typeof req.headers['x-google-access-token'] === 'string'
        ? req.headers['x-google-access-token'].trim()
        : undefined;
    const requestedId = req.body?.spreadsheetId;
    if (requestedId !== undefined && !isValidSpreadsheetId(requestedId)) {
      res.status(400).json({ error: 'รูปแบบ Spreadsheet ID ไม่ถูกต้อง' });
      return;
    }
    const targetId =
      typeof requestedId === 'string' && requestedId.trim()
        ? requestedId.trim()
        : store.spreadsheetId;

    try {
      const result = await syncAllToGoogleSheets(
        { ...buildFullSheetsDataset(store), spreadsheetId: targetId },
        {
          clientBearerToken: clientGoogleToken,
          spreadsheetId: targetId,
        }
      );
      if (result.success) {
        if (targetId) store.spreadsheetId = targetId;
        store.requests.forEach((r) => (r.syncedToSheets = true));
        store.satisfaction.forEach((s) => (s.syncedToSheets = true));
        store.lastSheetsSyncAt = result.syncedAt || new Date().toISOString();
        store.lastSheetsSyncMode = result.mode;
        appendActivityLog(store, {
          category: 'notification',
          actorRole: 'admin',
          actorIdentifier: 'admin',
          email: store.linkedOwnerEmail,
          summary: `ซิงค์ข้อมูลทั้งหมดลง Google Sheets (${result.spreadsheetId}) สำเร็จ (${result.mode})`,
        });
        saveStore(store);
      }
      res.json(result);
    } catch (err) {
      res.status(502).json({
        success: false,
        error: err instanceof Error ? err.message : 'ไม่สามารถซิงค์กับ Google Sheets ได้',
      });
    }
  });

  // --- LINE LOGS, ACTIVITY LOGS & SECURITY ALERTS ---
  app.get('/api/admin/line/logs', requireAuth('admin'), (_req, res) => {
    const store = loadStore();
    res.json({ logs: store.lineLogs.slice(0, 80) });
  });

  app.post('/api/admin/line/test', requireAuth('admin'), async (req, res) => {
    const { message, lineUserId } = req.body ?? {};
    const store = loadStore();
    const log = await dispatchLineNotification({
      recipient: lineUserId ? `LINE ID: ${lineUserId}` : 'กลุ่มผู้ดูแลระบบเวชระเบียน รพ.พิจิตร',
      category: 'test',
      message:
        typeof message === 'string' && message.trim()
          ? message.trim()
          : '[ทดสอบแจ้งเตือน LINE รพ.พิจิตร] ระบบขอประวัติการรักษาเชื่อมต่อพร้อมทำงาน',
      lineUserId: typeof lineUserId === 'string' ? lineUserId : undefined,
    });
    store.lineLogs.unshift(log);
    appendActivityLog(store, {
      category: 'notification',
      actorRole: 'admin',
      actorIdentifier: 'admin',
      email: store.linkedOwnerEmail,
      summary: `ทดสอบส่งแจ้งเตือน LINE: ${log.message.slice(0, 80)}`,
    });
    saveStore(store);
    void triggerSheetsSyncBackground();
    res.json({ log });
  });

  app.get('/api/admin/activity-logs', requireAuth('admin'), (_req, res) => {
    const store = loadStore();
    res.json({ logs: store.activityLogs.slice(0, 100) });
  });

  app.get('/api/admin/security-alerts', requireAuth('admin'), (_req, res) => {
    const store = loadStore();
    res.json({ alerts: store.securityAlerts.slice(0, 50) });
  });

  // --- FIREBASE FIRESTORE SERVER SYNC BRIDGE ---
  app.get('/api/firebase/status', (_req, res) => {
    const store = loadStore();
    const fbCfg = readFirebaseAppletConfig();
    res.json({
      connected: Boolean(fbCfg.projectId && fbCfg.firestoreDatabaseId),
      projectId: fbCfg.projectId || null,
      firestoreDatabaseId: fbCfg.firestoreDatabaseId || null,
      authDomain: fbCfg.authDomain || null,
      environment: process.env.VERCEL ? 'vercel' : 'node',
      lastFirebaseSyncAt: store.lastFirebaseSyncAt || null,
      counts: {
        requests: store.requests.length,
        members: store.members.length,
        satisfaction: store.satisfaction.length,
        activityLogs: store.activityLogs.length,
        lineLogs: store.lineLogs.length,
      },
    });
  });

  app.get('/api/firebase/snapshot', requireAuth('admin'), (_req, res) => {
    const store = loadStore();
    res.json({
      environment: process.env.VERCEL ? 'vercel' : 'node',
      publicConfig: {
        hospitalName: PHICHIT_HOSPITAL_INFO.name,
        lineOaId: store.lineOaId || PHICHIT_HOSPITAL_INFO.defaultLineOaId,
        spreadsheetId: store.spreadsheetId || '',
      },
      requests: store.requests.slice(0, 100).map((r) => ({
        id: r.id,
        requestCode: r.requestCode,
        caseType: r.caseType || 'self',
        applicantName: r.applicantName,
        maskedNationalId: r.maskedNationalId,
        phone: r.phone,
        email: r.email,
        lineUserId: r.lineUserId || '',
        reasonId: r.reasonId,
        reasonLabel: r.reasonLabel,
        feeBaht: r.feeBaht,
        businessDays: r.businessDays,
        estimatedReadyDate: r.estimatedReadyDate,
        deliveryMethod: r.deliveryMethod,
        status: r.status,
        adminNote: r.adminNote || '',
        trackingNumber: r.trackingNumber || '',
        deletedAttachmentCount: r.deletedAttachmentCount || 0,
      })),
      members: store.members.slice(0, 100).map((m) => ({
        id: m.id,
        fullName: m.fullName,
        maskedNationalId: m.maskedNationalId,
        phone: m.phone,
        email: m.email,
        lineUserId: m.lineUserId || '',
        memberStatus: m.memberStatus,
        statusNote: m.statusNote || '',
        pdpaAccepted: m.pdpaAccepted,
      })),
      satisfaction: store.satisfaction.slice(0, 100).map((s) => ({
        id: s.id,
        respondentName: s.respondentName,
        easeOfUse: s.easeOfUse,
        speed: s.speed,
        clarity: s.clarity,
        securityTrust: s.securityTrust,
        overall: s.overall,
        comment: s.comment || '',
      })),
      activityLogs: store.activityLogs.slice(0, 100).map((a) => ({
        id: a.id,
        category: a.category,
        actorRole: a.actorRole,
        actorIdentifier: a.actorIdentifier,
        summary: a.summary,
      })),
      lineLogs: store.lineLogs.slice(0, 100).map((l) => ({
        id: l.id,
        recipient: l.recipient,
        category: l.category,
        message: l.message,
        deliveryMode: l.deliveryMode,
      })),
    });
  });

  app.post('/api/firebase/mark-synced', requireAuth('admin'), (req, res) => {
    const session = (req as express.Request & { authSession: NonNullable<ReturnType<typeof getSession>> }).authSession;
    const store = loadStore();
    const nowIso = new Date().toISOString();
    store.lastFirebaseSyncAt = nowIso;
    const { requestCount, memberCount, satisfactionCount } = req.body ?? {};
    appendActivityLog(store, {
      category: 'notification',
      actorRole: 'admin',
      actorIdentifier: session.usernameOrEmail,
      email: store.linkedOwnerEmail,
      summary: `ซิงค์ข้อมูลเซิร์ฟเวอร์กับ Firebase Firestore เรียบร้อยแล้ว (คำขอ ${Number(requestCount || store.requests.length)} · สมาชิก ${Number(memberCount || store.members.length)} · ประเมิน ${Number(satisfactionCount || store.satisfaction.length)})`,
      deviceLabel: session.deviceLabel,
    });
    saveStore(store);
    res.json({ ok: true, syncedAt: nowIso });
  });

  app.post('/api/firebase/restore', requireAuth('admin'), (req, res) => {
    const session = (req as express.Request & { authSession: NonNullable<ReturnType<typeof getSession>> }).authSession;
    const store = loadStore();
    const { publicConfig, requests, satisfaction } = req.body ?? {};
    let restoredRequests = 0;
    let restoredSatisfaction = 0;

    if (publicConfig && typeof publicConfig === 'object') {
      if (typeof publicConfig.lineOaId === 'string' && publicConfig.lineOaId.trim()) {
        store.lineOaId = publicConfig.lineOaId.trim();
      }
      if (typeof publicConfig.spreadsheetId === 'string' && isValidSpreadsheetId(publicConfig.spreadsheetId)) {
        store.spreadsheetId = publicConfig.spreadsheetId.trim();
      }
    }

    if (Array.isArray(requests)) {
      for (const incomingReq of requests) {
        if (!incomingReq || typeof incomingReq.id !== 'string' || typeof incomingReq.requestCode !== 'string') {
          continue;
        }
        const existingReq = store.requests.find(
          (r) => r.id === incomingReq.id || r.requestCode === incomingReq.requestCode
        );
        if (existingReq) {
          if (typeof incomingReq.status === 'string') existingReq.status = incomingReq.status as RequestStatus;
          if (typeof incomingReq.adminNote === 'string') existingReq.adminNote = incomingReq.adminNote;
          if (typeof incomingReq.trackingNumber === 'string') existingReq.trackingNumber = incomingReq.trackingNumber;
        } else {
          const nowIso = new Date().toISOString();
          store.requests.push({
            id: incomingReq.id,
            requestCode: incomingReq.requestCode,
            caseType: incomingReq.caseType || 'self',
            applicantName: String(incomingReq.applicantName || 'ผู้ยื่นคำขอ'),
            nationalId: '',
            maskedNationalId: String(incomingReq.maskedNationalId || '-'),
            phone: String(incomingReq.phone || ''),
            email: String(incomingReq.email || ''),
            lineUserId: String(incomingReq.lineUserId || ''),
            reasonId: incomingReq.reasonId || 'treatment',
            reasonLabel: String(incomingReq.reasonLabel || 'เพื่อการรักษาต่อ'),
            feeBaht: Number(incomingReq.feeBaht || 50),
            businessDays: Number(incomingReq.businessDays || 3),
            estimatedReadyDate: String(incomingReq.estimatedReadyDate || ''),
            deliveryMethod: incomingReq.deliveryMethod === 'mail' ? 'mail' : 'self',
            isProxy: false,
            attachments: {},
            status: incomingReq.status || 'submitted',
            adminNote: typeof incomingReq.adminNote === 'string' ? incomingReq.adminNote : undefined,
            trackingNumber: typeof incomingReq.trackingNumber === 'string' ? incomingReq.trackingNumber : undefined,
            deletedAttachmentCount: Number(incomingReq.deletedAttachmentCount || 0),
            history: [
              {
                status: incomingReq.status || 'submitted',
                timestamp: nowIso,
                note: 'กู้คืนข้อมูลจาก Firebase Firestore ลงเซิร์ฟเวอร์',
                updatedBy: session.usernameOrEmail,
              },
            ],
            createdAt: nowIso,
            updatedAt: nowIso,
          });
          restoredRequests += 1;
        }
      }
    }

    if (Array.isArray(satisfaction)) {
      for (const incomingSat of satisfaction) {
        if (!incomingSat || typeof incomingSat.id !== 'string') continue;
        if (!store.satisfaction.some((s) => s.id === incomingSat.id)) {
          store.satisfaction.push({
            id: incomingSat.id,
            respondentName: String(incomingSat.respondentName || 'ผู้รับบริการ'),
            easeOfUse: Number(incomingSat.easeOfUse || 5),
            speed: Number(incomingSat.speed || 5),
            clarity: Number(incomingSat.clarity || 5),
            securityTrust: Number(incomingSat.securityTrust || 5),
            overall: Number(incomingSat.overall || 5),
            comment: String(incomingSat.comment || ''),
            createdAt: new Date().toISOString(),
          });
          restoredSatisfaction += 1;
        }
      }
    }

    store.lastFirebaseSyncAt = new Date().toISOString();
    appendActivityLog(store, {
      category: 'notification',
      actorRole: 'admin',
      actorIdentifier: session.usernameOrEmail,
      email: store.linkedOwnerEmail,
      summary: `กู้คืนข้อมูลจาก Firebase Firestore ลงเซิร์ฟเวอร์แล้ว (+คำขอ ${restoredRequests} · +ผลประเมิน ${restoredSatisfaction})`,
      deviceLabel: session.deviceLabel,
    });
    saveStore(store);

    res.json({
      ok: true,
      restoredRequests,
      restoredSatisfaction,
      message: `เชื่อมต่อและดึงข้อมูลจาก Firebase ลงเซิร์ฟเวอร์แล้ว (+${restoredRequests} คำขอ, +${restoredSatisfaction} แบบประเมิน)`,
    });
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found' });
  });

  return app;
}
