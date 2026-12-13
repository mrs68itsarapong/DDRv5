import {
  countRequestAttachments,
  getCaseTypeOption,
  REQUEST_STATUS_LABELS,
} from '../shared/medicalRules';
import type {
  DailySummaryReport,
  MedicalRecordRequest,
  SatisfactionDashboardStats,
} from '../shared/types';

export async function exportRequestsToExcel(
  requests: MedicalRecordRequest[],
  dailySummary: DailySummaryReport,
  satisfactionStats?: SatisfactionDashboardStats
): Promise<void> {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();

  const requestRows = requests.map((r) => {
    const remainingFiles = countRequestAttachments(r.attachments);
    return {
      'รหัสคำขอ': r.requestCode,
      'ประเภทกรณี': getCaseTypeOption(r.caseType).label,
      'ชื่อผู้ยื่นคำขอ': r.applicantName,
      'เลขบัตรประชาชน (ปกปิด)': r.maskedNationalId,
      'เบอร์โทรศัพท์': r.phone,
      'อีเมล': r.email,
      'เหตุผลการขอประวัติ': r.reasonLabel,
      'ค่าธรรมเนียม (บาท)': r.feeBaht,
      'ระยะเวลาทำการ (วัน)': r.businessDays,
      'กำหนดแล้วเสร็จ': r.estimatedReadyDate,
      'ช่องทางรับเอกสาร': r.deliveryMethod === 'self' ? 'ติดต่อรับด้วยตัวเอง' : 'ส่งทางไปรษณีย์',
      'ที่อยู่จัดส่ง': r.postalAddress ? `${r.postalAddress} ${r.postalCode || ''}` : '-',
      'การมอบอำนาจ': r.isProxy ? `มอบอำนาจ: ${r.proxyName || '-'} (${r.proxyRelationship || '-'})` : 'รับด้วยตัวเอง',
      'สถานะปัจจุบัน': REQUEST_STATUS_LABELS[r.status],
      'สถานะไฟล์แนบ (PDPA)': r.attachmentsDeletedAt
        ? `ลบไฟล์อัตโนมัติแล้ว (${r.deletedAttachmentCount || 0} ไฟล์)`
        : `คงเหลือ ${remainingFiles} ไฟล์`,
      'เลขพัสดุ / หมายเหตุ': r.trackingNumber || r.adminNote || '-',
      'วันที่ยื่นคำขอ': r.createdAt,
    };
  });

  const wsRequests = XLSX.utils.json_to_sheet(requestRows);
  XLSX.utils.book_append_sheet(wb, wsRequests, 'รายการคำขอ');

  const summaryRows = [
    { 'หัวข้อรายงาน': 'วันที่รายงาน', 'ค่าข้อมูล': dailySummary.date },
    { 'หัวข้อรายงาน': 'คำขอที่ยื่นวันนี้ (รายการ)', 'ค่าข้อมูล': dailySummary.totalToday },
    { 'หัวข้อรายงาน': 'คำขอทั้งหมดในระบบ (รายการ)', 'ค่าข้อมูล': dailySummary.totalAllTime },
    { 'หัวข้อรายงาน': 'รายได้ค่าธรรมเนียมวันนี้ (บาท)', 'ค่าข้อมูล': dailySummary.revenueTodayBaht },
    { 'หัวข้อรายงาน': 'รายได้ค่าธรรมเนียมสะสม (บาท)', 'ค่าข้อมูล': dailySummary.revenueAllTimeBaht },
    { 'หัวข้อรายงาน': 'ยื่นคำขอแล้ว', 'ค่าข้อมูล': dailySummary.byStatus.submitted },
    { 'หัวข้อรายงาน': 'กำลังตรวจสอบเอกสาร', 'ค่าข้อมูล': dailySummary.byStatus.verifying },
    { 'หัวข้อรายงาน': 'กำลังจัดทำสำเนา', 'ค่าข้อมูล': dailySummary.byStatus.preparing },
    { 'หัวข้อรายงาน': 'พร้อมรับเอกสาร', 'ค่าข้อมูล': dailySummary.byStatus.ready },
    { 'หัวข้อรายงาน': 'จัดส่งไปรษณีย์แล้ว', 'ค่าข้อมูล': dailySummary.byStatus.shipped },
    { 'หัวข้อรายงาน': 'เสร็จสิ้น', 'ค่าข้อมูล': dailySummary.byStatus.completed },
  ];
  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'สรุปสถานะรายวัน');

  if (satisfactionStats) {
    const satRows = [
      { 'ตัวชี้วัดความพึงพอใจ': 'จำนวนผู้ตอบแบบประเมิน', 'คะแนน / ค่า': satisfactionStats.totalResponses },
      { 'ตัวชี้วัดความพึงพอใจ': 'คะแนนความพึงพอใจภาพรวม (เต็ม 5)', 'คะแนน / ค่า': satisfactionStats.averageOverall },
      { 'ตัวชี้วัดความพึงพอใจ': 'ความสะดวกในการใช้งาน', 'คะแนน / ค่า': satisfactionStats.averageEaseOfUse },
      { 'ตัวชี้วัดความพึงพอใจ': 'ความรวดเร็วในการให้บริการ', 'คะแนน / ค่า': satisfactionStats.averageSpeed },
      { 'ตัวชี้วัดความพึงพอใจ': 'ความชัดเจนของข้อมูล', 'คะแนน / ค่า': satisfactionStats.averageClarity },
      { 'ตัวชี้วัดความพึงพอใจ': 'ความเชื่อมั่นด้านความปลอดภัย PDPA', 'คะแนน / ค่า': satisfactionStats.averageSecurityTrust },
    ];
    const wsSat = XLSX.utils.json_to_sheet(satRows);
    XLSX.utils.book_append_sheet(wb, wsSat, 'สถิติความพึงพอใจ');
  }

  const fileDate = new Date().toISOString().split('T')[0];
  XLSX.writeFile(wb, `medical-records-report-${fileDate}.xlsx`);
}

export async function exportFullWorkbookForGoogleSheets(
  previewRows: Record<string, (string | number | boolean)[][]>
): Promise<void> {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  const tabOrder = [
    'Members',
    'Requests',
    'Satisfaction',
    'AuthAndSystemLogs',
    'Notifications',
    'AdminAccounts',
    'SecurityAlerts',
    'SummaryOverview',
  ];

  for (const tabName of tabOrder) {
    const rows = previewRows[tabName];
    if (rows && rows.length > 0) {
      const ws = XLSX.utils.aoa_to_sheet(rows);
      XLSX.utils.book_append_sheet(wb, ws, tabName);
    }
  }

  for (const [tabName, rows] of Object.entries(previewRows)) {
    if (!tabOrder.includes(tabName) && rows && rows.length > 0) {
      const ws = XLSX.utils.aoa_to_sheet(rows);
      XLSX.utils.book_append_sheet(wb, ws, tabName.slice(0, 31));
    }
  }

  const fileDate = new Date().toISOString().split('T')[0];
  XLSX.writeFile(wb, `google-sheets-medical-records-${fileDate}.xlsx`);
}

export function triggerPrintablePdfReport(): void {
  window.print();
}
