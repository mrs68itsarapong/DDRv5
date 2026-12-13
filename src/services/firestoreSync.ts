import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned || `doc_${Date.now()}`;
}

function clampStr(val: unknown, maxLen: number): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

export interface ServerFirebaseSnapshotPayload {
  environment: 'node' | 'vercel';
  publicConfig: {
    hospitalName: string;
    lineOaId: string;
    spreadsheetId: string;
  };
  requests: Array<{
    id: string;
    requestCode: string;
    caseType: 'self' | 'minor_under_15' | 'deceased';
    applicantName: string;
    maskedNationalId: string;
    phone?: string;
    email?: string;
    lineUserId?: string;
    reasonId: string;
    reasonLabel?: string;
    feeBaht: number;
    businessDays?: number;
    estimatedReadyDate?: string;
    deliveryMethod: 'self' | 'mail';
    status: string;
    adminNote?: string;
    trackingNumber?: string;
    deletedAttachmentCount?: number;
  }>;
  members: Array<{
    id: string;
    fullName: string;
    maskedNationalId: string;
    phone?: string;
    email?: string;
    lineUserId?: string;
    memberStatus: 'active' | 'pending_verify' | 'suspended';
    statusNote?: string;
    pdpaAccepted: boolean;
  }>;
  satisfaction: Array<{
    id: string;
    respondentName: string;
    easeOfUse: number;
    speed: number;
    clarity: number;
    securityTrust: number;
    overall: number;
    comment?: string;
  }>;
  activityLogs: Array<{
    id: string;
    category: string;
    actorRole: 'member' | 'admin' | 'system';
    actorIdentifier: string;
    summary: string;
  }>;
  lineLogs: Array<{
    id: string;
    recipient: string;
    category: string;
    message: string;
    deliveryMode: string;
  }>;
}

export interface FirebaseSyncResult {
  ok: boolean;
  syncedCounts: {
    requests: number;
    members: number;
    satisfaction: number;
    activityLogs: number;
    lineLogs: number;
  };
  syncedAt: string;
}

export async function fetchPublicConfigFromFirestore(): Promise<{
  hospitalName?: string;
  lineOaId?: string;
  spreadsheetId?: string;
} | null> {
  const path = 'publicConfig/hospital';
  try {
    const snap = await getDoc(doc(db, 'publicConfig', 'hospital'));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      hospitalName: typeof data.hospitalName === 'string' ? data.hospitalName : undefined,
      lineOaId: typeof data.lineOaId === 'string' ? data.lineOaId : undefined,
      spreadsheetId: typeof data.spreadsheetId === 'string' ? data.spreadsheetId : undefined,
    };
  } catch (err) {
    if (err instanceof Error && err.message.includes('Missing or insufficient permissions')) {
      handleFirestoreError(err, OperationType.GET, path);
    }
    return null;
  }
}

async function getExistingDocIds(colName: string): Promise<Set<string>> {
  try {
    const snap = await getDocs(query(collection(db, colName), limit(250)));
    return new Set(snap.docs.map((d) => d.id));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, colName);
  }
}

export async function syncServerToFirestore(adminToken: string): Promise<FirebaseSyncResult> {
  const uid = auth.currentUser?.uid;
  if (!uid || !auth.currentUser?.emailVerified) {
    throw new Error('กรุณาลงชื่อเข้าใช้ด้วยบัญชี Google ก่อนซิงค์ข้อมูลขึ้น Firebase Firestore');
  }

  const res = await fetch('/api/firebase/snapshot', {
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  const payload = (await res.json()) as ServerFirebaseSnapshotPayload & { error?: string };
  if (!res.ok) {
    throw new Error(payload.error || 'ไม่สามารถดึงข้อมูลจากเซิร์ฟเวอร์เพื่อซิงค์ได้');
  }

  // Ensure admin marker document exists cleanly for current verified user
  const adminRef = doc(db, 'admins', sanitizeId(uid));
  try {
    const adminSnap = await getDoc(adminRef);
    const adminBody = {
      uid: sanitizeId(uid),
      email: clampStr(auth.currentUser.email || '', 160),
      role: 'super_admin' as const,
      displayName: clampStr(auth.currentUser.displayName || 'ผู้ดูแลระบบ รพ.พิจิตร', 160),
    };
    if (!adminSnap.exists()) {
      await setDoc(adminRef, {
        ...adminBody,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(adminRef, {
        email: adminBody.email,
        role: adminBody.role,
        displayName: adminBody.displayName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `admins/${uid}`);
  }

  // Sync non-PII public config
  const pubRef = doc(db, 'publicConfig', 'hospital');
  try {
    const pubSnap = await getDoc(pubRef);
    const pubData = {
      hospitalName: clampStr(payload.publicConfig.hospitalName, 200) || 'โรงพยาบาลพิจิตร',
      lineOaId: clampStr(payload.publicConfig.lineOaId, 80) || '@pch_medrecords',
      spreadsheetId: sanitizeId(payload.publicConfig.spreadsheetId),
      updatedByUid: sanitizeId(uid),
    };
    if (!pubSnap.exists()) {
      await setDoc(pubRef, {
        ...pubData,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(pubRef, {
        ...pubData,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'publicConfig/hospital');
  }

  // Upsert collections in bounded batches (preserving createdAt on updates)
  const upsertCollection = async <T extends { id: string }>(
    colName: string,
    items: T[],
    mapFields: (item: T, docId: string) => Record<string, unknown>
  ): Promise<number> => {
    const sliced = items.slice(0, 100);
    const existingIds = await getExistingDocIds(colName);
    const batch = writeBatch(db);
    for (const item of sliced) {
      const docId = sanitizeId(item.id);
      const ref = doc(db, colName, docId);
      const fields = mapFields(item, docId);
      if (existingIds.has(docId)) {
        const { id: _id, ownerUid: _owner, ...mutable } = fields;
        batch.update(ref, { ...mutable, updatedAt: serverTimestamp() });
      } else {
        batch.set(ref, { ...fields, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      }
    }
    try {
      if (sliced.length > 0) {
        await batch.commit();
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, colName);
    }
    return sliced.length;
  };

  const reqCount = await upsertCollection('requests', payload.requests, (r, docId) => ({
    id: docId,
    requestCode: clampStr(r.requestCode, 64),
    ownerUid: sanitizeId(uid),
    caseType: r.caseType,
    applicantName: clampStr(r.applicantName, 200),
    maskedNationalId: clampStr(r.maskedNationalId, 32),
    phone: clampStr(r.phone || '', 32),
    email: clampStr(r.email || '', 160),
    lineUserId: clampStr(r.lineUserId || '', 120),
    reasonId: clampStr(r.reasonId, 64),
    reasonLabel: clampStr(r.reasonLabel || '', 200),
    feeBaht: Number(r.feeBaht || 0),
    businessDays: Number(r.businessDays || 3),
    estimatedReadyDate: clampStr(r.estimatedReadyDate || '', 40),
    deliveryMethod: r.deliveryMethod,
    status: clampStr(r.status, 32),
    adminNote: clampStr(r.adminNote || '', 600),
    trackingNumber: clampStr(r.trackingNumber || '', 80),
    deletedAttachmentCount: Number(r.deletedAttachmentCount || 0),
  }));

  const memCount = await upsertCollection('members', payload.members, (m, docId) => ({
    id: docId,
    ownerUid: sanitizeId(uid),
    fullName: clampStr(m.fullName, 200),
    maskedNationalId: clampStr(m.maskedNationalId, 32),
    phone: clampStr(m.phone || '', 32),
    email: clampStr(m.email || '', 160),
    lineUserId: clampStr(m.lineUserId || '', 120),
    memberStatus: m.memberStatus,
    statusNote: clampStr(m.statusNote || '', 400),
    pdpaAccepted: Boolean(m.pdpaAccepted),
  }));

  const satCount = await upsertCollection('satisfaction', payload.satisfaction, (s, docId) => ({
    id: docId,
    ownerUid: sanitizeId(uid),
    respondentName: clampStr(s.respondentName, 160) || 'ผู้รับบริการ',
    easeOfUse: Math.min(5, Math.max(1, Number(s.easeOfUse || 5))),
    speed: Math.min(5, Math.max(1, Number(s.speed || 5))),
    clarity: Math.min(5, Math.max(1, Number(s.clarity || 5))),
    securityTrust: Math.min(5, Math.max(1, Number(s.securityTrust || 5))),
    overall: Math.min(5, Math.max(1, Number(s.overall || 5))),
    comment: clampStr(s.comment || '', 600),
  }));

  const actCount = await upsertCollection('activityLogs', payload.activityLogs, (a, docId) => ({
    id: docId,
    ownerUid: sanitizeId(uid),
    category: clampStr(a.category, 64) || 'notification',
    actorRole: a.actorRole,
    actorIdentifier: clampStr(a.actorIdentifier, 160) || 'system',
    summary: clampStr(a.summary, 500) || '-',
  }));

  const lineCount = await upsertCollection('lineLogs', payload.lineLogs, (l, docId) => ({
    id: docId,
    ownerUid: sanitizeId(uid),
    recipient: clampStr(l.recipient, 160) || '-',
    category: clampStr(l.category, 64) || 'status_change',
    message: clampStr(l.message, 1000) || '-',
    deliveryMode: clampStr(l.deliveryMode, 64) || 'simulated_gateway',
  }));

  // Record snapshot summary
  const snapRef = doc(db, 'serverSnapshots', 'latest');
  try {
    const existingSnap = await getDoc(snapRef);
    const snapData = {
      syncedByUid: sanitizeId(uid),
      environment: payload.environment === 'vercel' ? 'vercel' : 'node',
      requestCount: reqCount,
      memberCount: memCount,
      satisfactionCount: satCount,
    };
    if (!existingSnap.exists()) {
      await setDoc(snapRef, {
        ...snapData,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(snapRef, {
        ...snapData,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'serverSnapshots/latest');
  }

  const markRes = await fetch('/api/firebase/mark-synced', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      requestCount: reqCount,
      memberCount: memCount,
      satisfactionCount: satCount,
    }),
  });
  const markJson = markRes.ok ? ((await markRes.json()) as { syncedAt?: string }) : {};

  return {
    ok: true,
    syncedCounts: {
      requests: reqCount,
      members: memCount,
      satisfaction: satCount,
      activityLogs: actCount,
      lineLogs: lineCount,
    },
    syncedAt: markJson.syncedAt || new Date().toISOString(),
  };
}

export async function restoreFirestoreToServer(adminToken: string): Promise<{
  ok: boolean;
  restoredRequests: number;
  restoredSatisfaction: number;
  message: string;
}> {
  const uid = auth.currentUser?.uid;
  if (!uid || !auth.currentUser?.emailVerified) {
    throw new Error('กรุณาลงชื่อเข้าใช้ด้วยบัญชี Google ก่อนดึงข้อมูลจาก Firebase Firestore');
  }

  const readBounded = async (colName: string) => {
    try {
      const snap = await getDocs(query(collection(db, colName), limit(200)));
      return snap.docs.map((d) => d.data());
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, colName);
    }
  };

  const [publicConfig, requests, members, satisfaction, activityLogs, lineLogs] = await Promise.all([
    fetchPublicConfigFromFirestore(),
    readBounded('requests'),
    readBounded('members'),
    readBounded('satisfaction'),
    readBounded('activityLogs'),
    readBounded('lineLogs'),
  ]);

  const res = await fetch('/api/firebase/restore', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${adminToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      publicConfig,
      requests,
      members,
      satisfaction,
      activityLogs,
      lineLogs,
    }),
  });
  const json = (await res.json()) as {
    ok?: boolean;
    restoredRequests?: number;
    restoredSatisfaction?: number;
    message?: string;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(json.error || 'ไม่สามารถกู้คืนข้อมูลจาก Firebase ลงเซิร์ฟเวอร์ได้');
  }
  return {
    ok: true,
    restoredRequests: json.restoredRequests || 0,
    restoredSatisfaction: json.restoredSatisfaction || 0,
    message: json.message || 'ดึงข้อมูลจาก Firebase ลงเซิร์ฟเวอร์เรียบร้อยแล้ว',
  };
}
