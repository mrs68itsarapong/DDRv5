import crypto from 'node:crypto';
import dotenv from 'dotenv';
import express from 'express';
import {
  createOtpChallenge,
  createSession,
  deleteSession,
  getSession,
  hashPassword,
  verifyOtpChallenge,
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
  evaluateHealthAssessment,
  maskNationalId,
  normalizeNationalId,
  REQUEST_STATUS_LABELS,
  validateMedicalRequestInput,
  validateThaiNationalId,
} from '../src/shared/medicalRules';
import type {
  MedicalRecordRequest,
  RequestStatus,
  SecurityAlert,
  UploadedAttachment,
} from '../src/shared/types';

dotenv.config();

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

// Real-time SSE subscribers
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

async function triggerSheetsSyncBackground() {
  const store = loadStore();
  try {
    const result = await syncAllToGoogleSheets({
      members: store.members.map(sanitizeMember),
      evaluations: store.evaluations,
      requests: store.requests,
      satisfaction: store.satisfaction,
    });
    if (result.success) {
      store.requests.forEach((r) => (r.syncedToSheets = true));
      store.evaluations.forEach((e) => (e.syncedToSheets = true));
      store.satisfaction.forEach((s) => (s.syncedToSheets = true));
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

  // Ensure initial store is loaded/seeded
  loadStore();

  app.get('/api/health', (_req, res) => {
    const sheets = getSheetsConfigStatus();
    res.json({
      ok: true,
      time: new Date().toISOString(),
      environment: process.env.VERCEL ? 'vercel' : 'node',
      spreadsheetId: sheets.spreadsheetId,
    });
  });

  // --- AUTHENTICATION & 2FA & NEW DEVICE ALERTS ---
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
    if (typeof nationalId !== 'string' || !validateThaiNationalId(nationalId)) {
      res.status(400).json({ error: 'เลขบัตรประชาชน 13 หลักไม่ถูกต้องตามหลักการคำนวณ' });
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
      res.status(409).json({ error: 'อีเมลหรือเลขบัตรประชาชนนี้ลงทะเบียนไว้แล้ว' });
      return;
    }

    const now = new Date().toISOString();
    const fp = typeof deviceFingerprint === 'string' && deviceFingerprint ? deviceFingerprint : 'web-browser';
    const dLabel = typeof deviceLabel === 'string' && deviceLabel ? deviceLabel : 'อุปกรณ์ปัจจุบัน';

    const newMember = {
      id: `MEM-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      fullName: fullName.trim(),
      nationalId: normId,
      maskedNationalId: maskNationalId(normId),
      phone: cleanPhone,
      email: normEmail,
      lineUserId: typeof lineUserId === 'string' ? lineUserId.trim() : '',
      pdpaAccepted: true,
      twoFactorEnabled: true,
      knownDevices: [{ fingerprint: fp, label: dLabel, firstSeenAt: now, lastSeenAt: now }],
      createdAt: now,
      passwordHash: hashPassword(password),
    };

    store.members.unshift(newMember);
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
    const { identifier, password, roleType, deviceFingerprint, deviceLabel } = req.body ?? {};
    if (typeof identifier !== 'string' || typeof password !== 'string') {
      res.status(400).json({ error: 'กรุณากรอกชื่อผู้ใช้/อีเมล และรหัสผ่าน' });
      return;
    }

    const store = loadStore();
    const fp = typeof deviceFingerprint === 'string' && deviceFingerprint ? deviceFingerprint : 'web-default';
    const dLabel = typeof deviceLabel === 'string' && deviceLabel ? deviceLabel : 'เบราว์เซอร์ไม่ระบุชื่อ';
    const cleanId = identifier.trim().toLowerCase();

    if (roleType === 'admin') {
      const admin = store.admins.find((a) => a.username.toLowerCase() === cleanId);
      if (!admin || !verifyPassword(password, admin.passwordHash)) {
        res.status(401).json({ error: 'รหัสผู้ดูแลระบบหรือรหัสผ่านไม่ถูกต้อง' });
        return;
      }

      const isNewDevice = !admin.knownDevices.some((d) => d.fingerprint === fp);
      const now = new Date().toISOString();
      let alertMessage = '';

      if (isNewDevice) {
        alertMessage = `ตรวจพบการเข้าสู่ระบบผู้ดูแล (${admin.username}) จากอุปกรณ์ใหม่: ${dLabel}`;
        const alert: SecurityAlert = {
          id: `ALT-${crypto.randomUUID().slice(0, 8)}`,
          userId: admin.id,
          roleType: 'admin',
          usernameOrEmail: admin.username,
          alertType: 'new_device_login',
          deviceLabel: dLabel,
          message: alertMessage,
          timestamp: now,
          read: false,
        };
        store.securityAlerts.unshift(alert);
        const lineLog = await dispatchLineNotification({
          recipient: admin.fullName,
          category: 'security_alert',
          message: `[แจ้งเตือนความปลอดภัย PDCA] ${alertMessage}`,
          lineUserId: admin.lineId,
        });
        store.lineLogs.unshift(lineLog);
        saveStore(store);
      }

      const challenge = createOtpChallenge({
        userId: admin.id,
        roleType: 'admin',
        usernameOrEmail: admin.username,
        deviceFingerprint: fp,
        deviceLabel: dLabel,
        isNewDevice,
      });

      res.json({
        requires2FA: true,
        challengeId: challenge.challengeId,
        isNewDevice,
        deviceAlertMessage: alertMessage || undefined,
        otpDeliveryPreview: challenge.code,
        targetLabel: admin.username,
      });
      return;
    }

    // Member login (by email or 13-digit National ID)
    const normDigits = normalizeNationalId(identifier);
    const member = store.members.find(
      (m) => m.email.toLowerCase() === cleanId || (normDigits.length === 13 && m.nationalId === normDigits)
    );
    if (!member || !verifyPassword(password, member.passwordHash)) {
      res.status(401).json({ error: 'อีเมล/เลขบัตรประชาชน หรือรหัสผ่านไม่ถูกต้อง' });
      return;
    }

    const isNewDevice = !member.knownDevices.some((d) => d.fingerprint === fp);
    const now = new Date().toISOString();
    let alertMessage = '';

    if (isNewDevice) {
      alertMessage = `ตรวจพบการเข้าสู่ระบบบัญชีสมาชิกจากอุปกรณ์ใหม่: ${dLabel}`;
      const alert: SecurityAlert = {
        id: `ALT-${crypto.randomUUID().slice(0, 8)}`,
        userId: member.id,
        roleType: 'member',
        usernameOrEmail: member.email,
        alertType: 'new_device_login',
        deviceLabel: dLabel,
        message: alertMessage,
        timestamp: now,
        read: false,
      };
      store.securityAlerts.unshift(alert);
      const lineLog = await dispatchLineNotification({
        recipient: member.fullName,
        category: 'security_alert',
        message: `[แจ้งเตือนความปลอดภัย PDPA] ${alertMessage}`,
        lineUserId: member.lineUserId,
      });
      store.lineLogs.unshift(lineLog);
      saveStore(store);
    }

    const challenge = createOtpChallenge({
      userId: member.id,
      roleType: 'member',
      usernameOrEmail: member.email,
      deviceFingerprint: fp,
      deviceLabel: dLabel,
      isNewDevice,
    });

    res.json({
      requires2FA: true,
      challengeId: challenge.challengeId,
      isNewDevice,
      deviceAlertMessage: alertMessage || undefined,
      otpDeliveryPreview: challenge.code,
      targetLabel: member.email,
    });
  });

  app.post('/api/auth/verify-2fa', (req, res) => {
    const { challengeId, code } = req.body ?? {};
    if (typeof challengeId !== 'string' || typeof code !== 'string') {
      res.status(400).json({ error: 'กรุณากรอกรหัสยืนยันตัวตน 6 หลัก' });
      return;
    }

    const verified = verifyOtpChallenge(challengeId, code);
    if (!verified) {
      res.status(401).json({ error: 'รหัส OTP 2FA ไม่ถูกต้องหรือหมดอายุแล้ว' });
      return;
    }

    const store = loadStore();
    const now = new Date().toISOString();

    if (verified.roleType === 'admin') {
      const admin = store.admins.find((a) => a.id === verified.userId);
      if (!admin) {
        res.status(404).json({ error: 'ไม่พบบัญชีผู้ดูแลระบบ' });
        return;
      }
      const existingDevice = admin.knownDevices.find((d) => d.fingerprint === verified.deviceFingerprint);
      if (existingDevice) {
        existingDevice.lastSeenAt = now;
      } else {
        admin.knownDevices.push({
          fingerprint: verified.deviceFingerprint,
          label: verified.deviceLabel,
          firstSeenAt: now,
          lastSeenAt: now,
        });
      }
      saveStore(store);

      const session = createSession({
        userId: admin.id,
        roleType: 'admin',
        usernameOrEmail: admin.username,
        deviceFingerprint: verified.deviceFingerprint,
        deviceLabel: verified.deviceLabel,
      });

      const alerts = store.securityAlerts.filter((a) => a.userId === admin.id).slice(0, 10);
      res.json({
        token: session.token,
        roleType: 'admin',
        user: sanitizeAdmin(admin),
        isNewDevice: verified.isNewDevice,
        alerts,
      });
      return;
    }

    const member = store.members.find((m) => m.id === verified.userId);
    if (!member) {
      res.status(404).json({ error: 'ไม่พบบัญชีสมาชิก' });
      return;
    }
    const existingDevice = member.knownDevices.find((d) => d.fingerprint === verified.deviceFingerprint);
    if (existingDevice) {
      existingDevice.lastSeenAt = now;
    } else {
      member.knownDevices.push({
        fingerprint: verified.deviceFingerprint,
        label: verified.deviceLabel,
        firstSeenAt: now,
        lastSeenAt: now,
      });
    }
    saveStore(store);

    const session = createSession({
      userId: member.id,
      roleType: 'member',
      usernameOrEmail: member.email,
      deviceFingerprint: verified.deviceFingerprint,
      deviceLabel: verified.deviceLabel,
    });

    const alerts = store.securityAlerts.filter((a) => a.userId === member.id).slice(0, 10);
    res.json({
      token: session.token,
      roleType: 'member',
      user: sanitizeMember(member),
      isNewDevice: verified.isNewDevice,
      alerts,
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
    deleteSession(getBearerToken(req));
    res.json({ ok: true });
  });

  // --- 6 ADMIN ACCOUNTS MANAGEMENT ---
  app.get('/api/admins', requireAuth('admin'), (_req, res) => {
    const store = loadStore();
    res.json({ admins: store.admins.map(sanitizeAdmin) });
  });

  app.put('/api/admins/:id/profile', requireAuth('admin'), (req, res) => {
    const session = (req as express.Request & { authSession: NonNullable<ReturnType<typeof getSession>> }).authSession;
    const targetId = req.params.id;
    if (session.userId !== targetId && session.userId !== 'admin01') {
      res.status(403).json({ error: 'คุณสามารถแก้ไขข้อมูลส่วนตัวของบัญชีตนเองเท่านั้น (หรือ admin01)' });
      return;
    }

    const store = loadStore();
    const admin = store.admins.find((a) => a.id === targetId);
    if (!admin) {
      res.status(404).json({ error: 'ไม่พบบัญชีผู้ดูแลระบบ' });
      return;
    }

    const { fullName, roleTitle, department, email, phone, lineId, twoFactorEnabled } = req.body ?? {};
    if (typeof fullName === 'string' && fullName.trim().length >= 2) admin.fullName = fullName.trim();
    if (typeof roleTitle === 'string' && roleTitle.trim().length >= 2) admin.roleTitle = roleTitle.trim();
    if (typeof department === 'string' && department.trim().length >= 2) admin.department = department.trim();
    if (typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      admin.email = email.trim();
    }
    if (typeof phone === 'string' && phone.trim().length >= 9) admin.phone = phone.trim();
    if (typeof lineId === 'string') admin.lineId = lineId.trim();
    if (typeof twoFactorEnabled === 'boolean') admin.twoFactorEnabled = twoFactorEnabled;
    admin.updatedAt = new Date().toISOString();

    saveStore(store);
    res.json({ admin: sanitizeAdmin(admin) });
  });

  app.put('/api/admins/:id/password', requireAuth('admin'), (req, res) => {
    const session = (req as express.Request & { authSession: NonNullable<ReturnType<typeof getSession>> }).authSession;
    const targetId = req.params.id;
    if (session.userId !== targetId && session.userId !== 'admin01') {
      res.status(403).json({ error: 'ไม่มีสิทธิ์เปลี่ยนรหัสผ่านของบัญชีนี้' });
      return;
    }

    const { currentPassword, newPassword } = req.body ?? {};
    if (typeof newPassword !== 'string' || newPassword.length < 8) {
      res.status(400).json({ error: 'รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร' });
      return;
    }

    const store = loadStore();
    const admin = store.admins.find((a) => a.id === targetId);
    if (!admin) {
      res.status(404).json({ error: 'ไม่พบบัญชีผู้ดูแลระบบ' });
      return;
    }

    if (session.userId === targetId) {
      if (typeof currentPassword !== 'string' || !verifyPassword(currentPassword, admin.passwordHash)) {
        res.status(401).json({ error: 'รหัสผ่านปัจจุบันไม่ถูกต้อง' });
        return;
      }
    }

    admin.passwordHash = hashPassword(newPassword);
    admin.updatedAt = new Date().toISOString();
    store.securityAlerts.unshift({
      id: `ALT-${crypto.randomUUID().slice(0, 8)}`,
      userId: admin.id,
      roleType: 'admin',
      usernameOrEmail: admin.username,
      alertType: 'password_changed',
      deviceLabel: session.deviceLabel,
      message: `เปลี่ยนรหัสผ่านผู้ดูแล ${admin.username} เรียบร้อยแล้ว`,
      timestamp: admin.updatedAt,
      read: false,
    });

    saveStore(store);
    res.json({ ok: true, message: `เปลี่ยนรหัสผ่านของ ${admin.username} เรียบร้อยแล้ว` });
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

    // Close cleanly before Vercel serverless invocation timeout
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
    if (!query) {
      const recent = store.requests.slice(0, 5).map((r) => ({
        requestCode: r.requestCode,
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
        history: r.history,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
      }));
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
      .map((r) => ({
        requestCode: r.requestCode,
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
        history: r.history,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
      }));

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
    const validation = validateMedicalRequestInput({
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
    if (
      !isValidAttachment(atts.requestFormFile) ||
      !isValidAttachment(atts.consentFormFile) ||
      !isValidAttachment(atts.idCardCopyFile)
    ) {
      res.status(400).json({ error: 'ไฟล์แนบต้องเป็น PDF, JPG, PNG หรือ WEBP ขนาดไม่เกิน 6MB' });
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
    const feeEta = calculateRequestFeeAndEta(body.reasonId, now);

    const newReq: MedicalRecordRequest = {
      id: `req-${crypto.randomUUID().slice(0, 8)}`,
      requestCode,
      memberId: session?.roleType === 'member' ? session.userId : undefined,
      applicantName: String(body.applicantName).trim(),
      nationalId: normId,
      maskedNationalId: maskNationalId(normId),
      phone: String(body.phone).replace(/\D/g, ''),
      email: String(body.email).trim(),
      lineUserId: typeof body.lineUserId === 'string' ? body.lineUserId.trim() : '',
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
        idCardCopyFile: atts.idCardCopyFile,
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
            ? 'ยื่นคำขอสำเร็จ (ซิงค์จากคิวออฟไลน์อัตโนมัติ)'
            : 'ยื่นคำขอประวัติการรักษาผ่านระบบออนไลน์สำเร็จ',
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
      message: `[ยืนยันรับคำขอ ${newReq.requestCode}] เหตุผล: ${newReq.reasonLabel} · ค่าธรรมเนียม ${newReq.feeBaht} บาท · กำหนดแล้วเสร็จประมาณ ${newReq.estimatedReadyDate}`,
      lineUserId: newReq.lineUserId,
    });
    store.lineLogs.unshift(lineLog);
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

    target.history.push({
      status,
      timestamp: nowIso,
      note: (typeof note === 'string' && note.trim()) || REQUEST_STATUS_LABELS[status as RequestStatus],
      updatedBy: session.usernameOrEmail,
    });

    const statusThai = REQUEST_STATUS_LABELS[status as RequestStatus];
    const lineLog = await dispatchLineNotification({
      recipient: target.applicantName,
      requestCode: target.requestCode,
      category: 'status_change',
      message: `[แจ้งเตือนสถานะคำขอ ${target.requestCode}] สถานะเปลี่ยนเป็น: ${statusThai}${
        target.trackingNumber ? ` · เลขพัสดุ: ${target.trackingNumber}` : ''
      }${target.adminNote ? ` — ${target.adminNote}` : ''}`,
      lineUserId: target.lineUserId,
    });
    store.lineLogs.unshift(lineLog);
    saveStore(store);

    broadcastSse('request_updated', {
      requestCode: target.requestCode,
      status: target.status,
      trackingNumber: target.trackingNumber,
      adminNote: target.adminNote,
      history: target.history,
      updatedAt: target.updatedAt,
    });
    void triggerSheetsSyncBackground();

    res.json({ request: target, lineLog });
  });

  // --- AUTO EVALUATION & SATISFACTION ---
  app.get('/api/evaluations', (_req, res) => {
    const store = loadStore();
    res.json({ evaluations: store.evaluations.slice(0, 30) });
  });

  app.post('/api/evaluations', (req, res) => {
    const { respondentName, nationalId, answers } = req.body ?? {};
    if (!answers || typeof answers !== 'object') {
      res.status(400).json({ error: 'กรุณาตอบแบบประเมินให้ครบถ้วน' });
      return;
    }
    const token = getBearerToken(req);
    const session = getSession(token);
    const result = evaluateHealthAssessment(answers, typeof respondentName === 'string' ? respondentName : 'ผู้รับบริการ');
    const store = loadStore();
    const record = {
      id: `EVAL-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      memberId: session?.roleType === 'member' ? session.userId : undefined,
      nationalIdMasked:
        typeof nationalId === 'string' && validateThaiNationalId(nationalId)
          ? maskNationalId(nationalId)
          : undefined,
      ...result,
      createdAt: new Date().toISOString(),
    };
    store.evaluations.unshift(record);
    saveStore(store);
    void triggerSheetsSyncBackground();
    res.status(201).json({ evaluation: record });
  });

  app.get('/api/satisfaction/stats', (_req, res) => {
    const store = loadStore();
    res.json({
      stats: computeSatisfactionStats(store.satisfaction),
      records: store.satisfaction.slice(0, 20),
    });
  });

  app.post('/api/satisfaction', (req, res) => {
    const { respondentName, easeOfUse, speed, clarity, securityTrust, overall, comment } = req.body ?? {};
    const scores = [easeOfUse, speed, clarity, securityTrust, overall];
    if (scores.some((s) => typeof s !== 'number' || s < 1 || s > 5)) {
      res.status(400).json({ error: 'คะแนนความพึงพอใจแต่ละหัวข้อต้องอยู่ระหว่าง 1 ถึง 5' });
      return;
    }
    const store = loadStore();
    const record = {
      id: `SAT-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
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
    const status = getSheetsConfigStatus();
    res.json({
      ...status,
      appsScriptTemplate: getAppsScriptTemplate(status.spreadsheetId),
      previewCounts: {
        Members: store.members.length,
        Evaluations: store.evaluations.length,
        Requests: store.requests.length,
        Satisfaction: store.satisfaction.length,
      },
      previewRows: buildSpreadsheetRows({
        members: store.members.map(sanitizeMember),
        evaluations: store.evaluations,
        requests: store.requests,
        satisfaction: store.satisfaction,
      }),
    });
  });

  app.post('/api/sheets/config', requireAuth('admin'), (req, res) => {
    const { appsScriptUrl } = req.body ?? {};
    if (typeof appsScriptUrl !== 'string') {
      res.status(400).json({ error: 'URL ไม่ถูกต้อง' });
      return;
    }
    const trimmed = appsScriptUrl.trim();
    if (trimmed && !trimmed.startsWith('https://script.google.com/')) {
      res.status(400).json({ error: 'Apps Script URL ต้องขึ้นต้นด้วย https://script.google.com/' });
      return;
    }
    setAppsScriptUrl(trimmed);
    res.json({ ok: true, status: getSheetsConfigStatus() });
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

    try {
      const inspection = await inspectGoogleSpreadsheet(
        clientGoogleToken,
        typeof queryId === 'string' ? queryId.trim() : undefined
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

    const { title } = req.body ?? {};
    if (title !== undefined && typeof title !== 'string') {
      res.status(400).json({ error: 'ชื่อสเปรดชีตไม่ถูกต้อง' });
      return;
    }

    const store = loadStore();
    try {
      const result = await createNewGoogleSpreadsheet(
        clientGoogleToken,
        {
          members: store.members.map(sanitizeMember),
          evaluations: store.evaluations,
          requests: store.requests,
          satisfaction: store.satisfaction,
        },
        title
      );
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
    try {
      const result = await syncAllToGoogleSheets(
        {
          members: store.members.map(sanitizeMember),
          evaluations: store.evaluations,
          requests: store.requests,
          satisfaction: store.satisfaction,
        },
        {
          clientBearerToken: clientGoogleToken,
          spreadsheetId: typeof requestedId === 'string' ? requestedId.trim() : undefined,
        }
      );
      if (result.success) {
        store.requests.forEach((r) => (r.syncedToSheets = true));
        store.evaluations.forEach((e) => (e.syncedToSheets = true));
        store.satisfaction.forEach((s) => (s.syncedToSheets = true));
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

  // --- LINE LOGS & PDCA SECURITY ALERTS ---
  app.get('/api/admin/line/logs', requireAuth('admin'), (_req, res) => {
    const store = loadStore();
    res.json({ logs: store.lineLogs.slice(0, 50) });
  });

  app.post('/api/admin/line/test', requireAuth('admin'), async (req, res) => {
    const { message } = req.body ?? {};
    const store = loadStore();
    const log = await dispatchLineNotification({
      recipient: 'กลุ่มผู้ดูแลระบบเวชระเบียน',
      category: 'test',
      message:
        typeof message === 'string' && message.trim()
          ? message.trim()
          : '[ทดสอบระบบแจ้งเตือน LINE] ระบบขอประวัติการรักษาเชื่อมต่อพร้อมทำงาน',
    });
    store.lineLogs.unshift(log);
    saveStore(store);
    res.json({ log });
  });

  app.get('/api/admin/security-alerts', requireAuth('admin'), (_req, res) => {
    const store = loadStore();
    res.json({ alerts: store.securityAlerts.slice(0, 50) });
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found' });
  });

  return app;
}
