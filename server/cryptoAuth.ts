import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

function resolveSessionSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16) {
    return process.env.SESSION_SECRET.trim();
  }
  const secretPath = process.env.VERCEL
    ? path.resolve('/tmp', 'pch-medrecords-session.key')
    : path.resolve(process.cwd(), 'data', '.session-secret');
  try {
    if (fs.existsSync(secretPath)) {
      const existing = fs.readFileSync(secretPath, 'utf8').trim();
      if (existing.length >= 32) return existing;
    }
    fs.mkdirSync(path.dirname(secretPath), { recursive: true });
    const generated = crypto.randomBytes(32).toString('hex');
    fs.writeFileSync(secretPath, generated, { mode: 0o600 });
    return generated;
  } catch {
    return crypto.randomBytes(32).toString('hex');
  }
}

const SESSION_SECRET = resolveSessionSecret();

export interface AuthSession {
  token: string;
  userId: string;
  roleType: 'member' | 'admin';
  usernameOrEmail: string;
  deviceFingerprint: string;
  deviceLabel: string;
  createdAt: string;
  expiresAt: number;
}

export interface OtpChallenge {
  challengeId: string;
  userId: string;
  roleType: 'member' | 'admin';
  usernameOrEmail: string;
  code: string;
  deviceFingerprint: string;
  deviceLabel: string;
  isNewDevice: boolean;
  expiresAt: number;
}

interface SignedOtpPayload {
  nonce: string;
  userId: string;
  roleType: 'member' | 'admin';
  usernameOrEmail: string;
  codeHash: string;
  deviceFingerprint: string;
  deviceLabel: string;
  isNewDevice: boolean;
  expiresAt: number;
}

interface SignedSessionPayload {
  sid: string;
  userId: string;
  roleType: 'member' | 'admin';
  usernameOrEmail: string;
  deviceFingerprint: string;
  deviceLabel: string;
  createdAt: string;
  expiresAt: number;
}

const revokedTokens = new Set<string>();
const usedChallengeNonces = new Set<string>();

function signHmac(data: string): string {
  return crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('hex');
}

function verifyHmac(data: string, sigHex: string): boolean {
  const expected = signHmac(data);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(sigHex, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

export function createOtpChallenge(params: {
  userId: string;
  roleType: 'member' | 'admin';
  usernameOrEmail: string;
  deviceFingerprint: string;
  deviceLabel: string;
  isNewDevice: boolean;
}): OtpChallenge {
  const nonce = crypto.randomUUID();
  const code = String(crypto.randomInt(100000, 999999));
  const expiresAt = Date.now() + 5 * 60 * 1000;
  const codeHash = signHmac(`${nonce}:${code}`);

  const payload: SignedOtpPayload = {
    nonce,
    userId: params.userId,
    roleType: params.roleType,
    usernameOrEmail: params.usernameOrEmail,
    codeHash,
    deviceFingerprint: params.deviceFingerprint,
    deviceLabel: params.deviceLabel,
    isNewDevice: params.isNewDevice,
    expiresAt,
  };

  const b64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signHmac(b64);
  const challengeId = `${b64}.${sig}`;

  return {
    ...params,
    challengeId,
    code,
    expiresAt,
  };
}

export function verifyOtpChallenge(challengeId: string, code: string): OtpChallenge | null {
  if (!challengeId || !challengeId.includes('.')) return null;
  const [b64, sig] = challengeId.split('.');
  if (!b64 || !sig || !verifyHmac(b64, sig)) return null;

  let payload: SignedOtpPayload;
  try {
    payload = JSON.parse(Buffer.from(b64, 'base64url').toString('utf8')) as SignedOtpPayload;
  } catch {
    return null;
  }

  if (!payload.nonce || Date.now() > payload.expiresAt || usedChallengeNonces.has(payload.nonce)) {
    return null;
  }

  const submittedHash = signHmac(`${payload.nonce}:${String(code || '').trim()}`);
  const a = Buffer.from(payload.codeHash, 'utf8');
  const b = Buffer.from(submittedHash, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  usedChallengeNonces.add(payload.nonce);
  return {
    challengeId,
    userId: payload.userId,
    roleType: payload.roleType,
    usernameOrEmail: payload.usernameOrEmail,
    code: String(code).trim(),
    deviceFingerprint: payload.deviceFingerprint,
    deviceLabel: payload.deviceLabel,
    isNewDevice: payload.isNewDevice,
    expiresAt: payload.expiresAt,
  };
}

export function createSession(params: {
  userId: string;
  roleType: 'member' | 'admin';
  usernameOrEmail: string;
  deviceFingerprint: string;
  deviceLabel: string;
}): AuthSession {
  const payload: SignedSessionPayload = {
    sid: crypto.randomBytes(12).toString('hex'),
    ...params,
    createdAt: new Date().toISOString(),
    expiresAt: Date.now() + 12 * 60 * 60 * 1000,
  };
  const b64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signHmac(b64);
  const token = `${b64}.${sig}`;

  return {
    token,
    ...params,
    createdAt: payload.createdAt,
    expiresAt: payload.expiresAt,
  };
}

export function getSession(token: string | undefined): AuthSession | null {
  if (!token || !token.includes('.') || revokedTokens.has(token)) return null;
  const [b64, sig] = token.split('.');
  if (!b64 || !sig || !verifyHmac(b64, sig)) return null;

  let payload: SignedSessionPayload;
  try {
    payload = JSON.parse(Buffer.from(b64, 'base64url').toString('utf8')) as SignedSessionPayload;
  } catch {
    return null;
  }
  if (Date.now() > payload.expiresAt) return null;

  return {
    token,
    userId: payload.userId,
    roleType: payload.roleType,
    usernameOrEmail: payload.usernameOrEmail,
    deviceFingerprint: payload.deviceFingerprint,
    deviceLabel: payload.deviceLabel,
    createdAt: payload.createdAt,
    expiresAt: payload.expiresAt,
  };
}

export function deleteSession(token: string | undefined): void {
  if (token) revokedTokens.add(token);
}
