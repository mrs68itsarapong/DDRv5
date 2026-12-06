export type AppLanguage = 'th' | 'en';

export type RequestCaseType = 'self' | 'minor_under_15' | 'deceased';

export type RequestReasonId =
  | 'treatment'
  | 'claim'
  | 'certificate'
  | 'life_insurance'
  | 'insurance_submit';

export type DeliveryMethod = 'self' | 'mail';

export type RequestStatus =
  | 'submitted'
  | 'verifying'
  | 'preparing'
  | 'ready'
  | 'shipped'
  | 'completed'
  | 'rejected';

export type EvaluationLevel = 'normal' | 'moderate' | 'urgent';

export interface UploadedAttachment {
  name: string;
  size: number;
  mimeType: string;
  dataUrl: string;
}

export interface RequestReasonOption {
  id: RequestReasonId;
  label: string;
  labelEn: string;
  feeBaht: number;
  businessDays: number;
  description: string;
  descriptionEn: string;
}

export interface RequestCaseTypeOption {
  id: RequestCaseType;
  label: string;
  labelEn: string;
  description: string;
  descriptionEn: string;
  requiredDocsTh: string[];
  requiredDocsEn: string[];
}

export interface RequestStatusHistoryEntry {
  status: RequestStatus;
  timestamp: string;
  note: string;
  updatedBy: string;
}

export interface RequestAttachmentsMap {
  requestFormFile?: UploadedAttachment;
  consentFormFile?: UploadedAttachment;
  idCardCopyFile?: UploadedAttachment;
  // Minor under 15
  minorIdentityDocFile?: UploadedAttachment;
  parentIdCardFile?: UploadedAttachment;
  // Deceased patient
  deathCertificateFile?: UploadedAttachment;
  deceasedIdCardFile?: UploadedAttachment;
  // Proxy authorization (4 files)
  proxyIdCardFile?: UploadedAttachment;
  proxyConsentAuthFile?: UploadedAttachment;
  medicalRecordCopyFormFile?: UploadedAttachment;
  requesterIdCardFile?: UploadedAttachment;
}

export interface MedicalRecordRequest {
  id: string;
  requestCode: string;
  memberId?: string;
  caseType?: RequestCaseType;
  applicantName: string;
  nationalId: string;
  maskedNationalId: string;
  phone: string;
  email: string;
  lineUserId?: string;
  reasonId: RequestReasonId;
  reasonLabel: string;
  feeBaht: number;
  businessDays: number;
  estimatedReadyDate: string;
  deliveryMethod: DeliveryMethod;
  postalAddress?: string;
  postalCode?: string;
  isProxy: boolean;
  proxyName?: string;
  proxyNationalId?: string;
  proxyRelationship?: string;
  attachments: RequestAttachmentsMap;
  attachmentsDeletedAt?: string;
  deletedAttachmentCount?: number;
  deletedAttachmentNames?: string[];
  status: RequestStatus;
  trackingNumber?: string;
  adminNote?: string;
  history: RequestStatusHistoryEntry[];
  createdAt: string;
  updatedAt: string;
  syncedToSheets?: boolean;
  offlineQueuedAt?: string;
}

export interface EvaluationQuestionAnswer {
  questionId: string;
  score: number;
}

export interface HealthEvaluationResult {
  id: string;
  memberId?: string;
  respondentName: string;
  nationalIdMasked?: string;
  answers: Record<string, number>;
  totalScore: number;
  maxScore: number;
  level: EvaluationLevel;
  emoji: string;
  title: string;
  summary: string;
  recommendations: string[];
  suggestedReasonId: RequestReasonId;
  createdAt: string;
  syncedToSheets?: boolean;
}

export interface SatisfactionRecord {
  id: string;
  memberId?: string;
  respondentName: string;
  easeOfUse: number;
  speed: number;
  clarity: number;
  securityTrust: number;
  overall: number;
  comment: string;
  createdAt: string;
  syncedToSheets?: boolean;
}

export type MemberStatus = 'active' | 'pending_verify' | 'suspended';

export interface MemberProfile {
  id: string;
  fullName: string;
  nationalId: string;
  maskedNationalId: string;
  phone: string;
  email: string;
  lineUserId?: string;
  memberStatus: MemberStatus;
  statusNote?: string;
  pdpaAccepted: boolean;
  twoFactorEnabled: boolean;
  knownDevices: KnownDevice[];
  createdAt: string;
}

export interface AdminProfile {
  id: string;
  username: string;
  fullName: string;
  roleTitle: string;
  department: string;
  email: string;
  phone: string;
  lineId: string;
  avatarUrl: string;
  twoFactorEnabled: boolean;
  knownDevices: KnownDevice[];
  updatedAt: string;
}

export interface KnownDevice {
  fingerprint: string;
  label: string;
  lastSeenAt: string;
  firstSeenAt: string;
}

export interface SecurityAlert {
  id: string;
  userId: string;
  roleType: 'member' | 'admin';
  usernameOrEmail: string;
  alertType: 'new_device_login' | 'password_changed' | '2fa_verified';
  deviceLabel: string;
  message: string;
  timestamp: string;
  read: boolean;
}

export interface LineNotificationLog {
  id: string;
  recipient: string;
  recipientLineId?: string;
  requestCode?: string;
  category: 'status_change' | 'member_status' | 'security_alert' | 'test';
  message: string;
  deliveryMode: 'live_line_api' | 'simulated_gateway';
  timestamp: string;
}

export type SystemActivityCategory =
  | 'auth_register'
  | 'auth_login'
  | 'auth_logout'
  | 'member_status'
  | 'request_create'
  | 'request_status'
  | 'admin_password'
  | 'satisfaction'
  | 'notification';

export interface SystemActivityLog {
  id: string;
  timestamp: string;
  category: SystemActivityCategory;
  actorRole: 'member' | 'admin' | 'system';
  actorIdentifier: string;
  email?: string;
  summary: string;
  deviceLabel?: string;
}

export interface DailySummaryReport {
  date: string;
  totalToday: number;
  totalAllTime: number;
  revenueTodayBaht: number;
  revenueAllTimeBaht: number;
  byStatus: Record<RequestStatus, number>;
  byReason: Record<RequestReasonId, number>;
  byDelivery: Record<DeliveryMethod, number>;
}

export interface SatisfactionDashboardStats {
  totalResponses: number;
  averageOverall: number;
  averageEaseOfUse: number;
  averageSpeed: number;
  averageClarity: number;
  averageSecurityTrust: number;
  ratingDistribution: Record<1 | 2 | 3 | 4 | 5, number>;
  recentComments: Array<{
    id: string;
    respondentName: string;
    overall: number;
    comment: string;
    createdAt: string;
  }>;
}
