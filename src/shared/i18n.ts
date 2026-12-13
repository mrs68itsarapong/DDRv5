import type { AppLanguage } from './types';

export const HEADER_TEXT: Record<
  AppLanguage,
  {
    topStripLeft: string;
    topStripRight: string;
    brandShort: string;
    brandLogoAlt: string;
    nav: {
      home: string;
      request: string;
      satisfaction: string;
      track: string;
      admin: string;
    };
    memberLoginBtn: string;
    logoutShort: string;
    logoutFull: string;
    memberAccountPrefix: string;
    activeAdminPrefix: string;
    fontSizeLabel: string;
    darkModeToDark: string;
    darkModeToLight: string;
    offlineBadge: string;
    syncOfflinePrefix: string;
    installPwa: string;
    installIos: string;
    iosTitle: string;
    iosClose: string;
    languageLabel: string;
    footerDept: string;
  }
> = {
  th: {
    topStripLeft: 'โรงพยาบาลพิจิตร · กลุ่มงานเวชระเบียนและสถิติ (Phichit Hospital)',
    topStripRight: 'วันจันทร์–ศุกร์ 08.30–16.30 น. · โทร. 056-611355 · pch.moph.go.th',
    brandShort: 'รพ.พิจิตร · ขอประวัติการรักษา',
    brandLogoAlt: 'ตราสัญลักษณ์ โรงพยาบาลพิจิตร',
    nav: {
      home: 'หน้าหลัก',
      request: 'ยื่นคำร้อง',
      satisfaction: 'ความพึงพอใจ',
      track: 'ติดตามสถานะ',
      admin: 'ผู้ดูแลระบบ',
    },
    memberLoginBtn: 'เข้าสู่ระบบ / สมัครสมาชิก',
    logoutShort: 'ออก',
    logoutFull: 'ออกจากระบบสมาชิก',
    memberAccountPrefix: 'บัญชีสมาชิก:',
    activeAdminPrefix: 'ผู้ดูแลที่ใช้งานอยู่:',
    fontSizeLabel: 'ขนาดตัวอักษร',
    darkModeToDark: 'โหมดกลางคืน',
    darkModeToLight: 'โหมดสว่าง',
    offlineBadge: 'โหมดออฟไลน์ · บันทึกข้อมูลลงเครื่องอัตโนมัติ',
    syncOfflinePrefix: 'รอซิงค์ออฟไลน์',
    installPwa: 'ติดตั้งแอปบนอุปกรณ์',
    installIos: 'วิธีติดตั้งบน iOS',
    iosTitle: 'ติดตั้งแอปบน iPhone / iPad',
    iosClose: 'ปิดหน้าต่าง',
    languageLabel: 'ภาษา',
    footerDept: 'โรงพยาบาลพิจิตร · กลุ่มงานเวชระเบียนและสถิติ · มาตรฐาน PDPA',
  },
  en: {
    topStripLeft: 'Phichit Hospital · Medical Records & Statistics Department',
    topStripRight: 'Mon – Fri 08:30 – 16:30 · Tel. +66 56-611355 · pch.moph.go.th',
    brandShort: 'Phichit Hospital · Med Records',
    brandLogoAlt: 'Phichit Hospital Official Logo',
    nav: {
      home: 'Home',
      request: 'Request',
      satisfaction: 'Satisfaction',
      track: 'Track Status',
      admin: 'Admin',
    },
    memberLoginBtn: 'Sign In / Register',
    logoutShort: 'Logout',
    logoutFull: 'Member Logout',
    memberAccountPrefix: 'Member:',
    activeAdminPrefix: 'Active Admin:',
    fontSizeLabel: 'Text Size',
    darkModeToDark: 'Dark Mode',
    darkModeToLight: 'Light Mode',
    offlineBadge: 'Offline Mode · Saved Locally',
    syncOfflinePrefix: 'Pending Sync',
    installPwa: 'Install App',
    installIos: 'iOS Install Guide',
    iosTitle: 'Install on iPhone / iPad',
    iosClose: 'Close',
    languageLabel: 'Language',
    footerDept: 'Phichit Hospital · Medical Records & Statistics · PDPA Compliant',
  },
};

export const HOME_TEXT: Record<
  AppLanguage,
  {
    heroTitle: string;
    heroDesc: string;
    serviceLocationPrefix: string;
    ctaRequest: string;
    ctaTrack: string;
    ctaSatisfaction: string;
    stepsSectionTitle: string;
    stepsSectionSubtitle: string;
    steps: Array<{ num: string; title: string; desc: string }>;
    caseDocsTitle: string;
    caseDocsSubtitle: string;
    startWithCaseBtn: string;
    kpiFeeTitle: string;
    kpiFeeValue: string;
    kpiFeeDesc: string;
    kpiTimeTitle: string;
    kpiTimeValue: string;
    kpiTimeDesc: string;
    kpiMemberTitle: string;
    kpiMemberValue: string;
    kpiMemberDesc: string;
    kpiSheetsTitle: string;
    kpiSheetsValue: string;
    kpiSheetsDesc: string;
    formsTitle: string;
    formsDesc: string;
    form1Title: string;
    form1Desc: string;
    form2Title: string;
    form2Desc: string;
    feesTitle: string;
    startNowLink: string;
    colReason: string;
    colFee: string;
    colDays: string;
    bahtUnit: string;
    daysUnit: string;
  }
> = {
  th: {
    heroTitle: 'บริการขอประวัติการรักษาออนไลน์ โรงพยาบาลพิจิตร',
    heroDesc:
      'ยื่นคำร้องขอสำเนาเวชระเบียนตามขั้นตอนและประเภทกรณี (ผู้ป่วยทั่วไป / เด็กอายุต่ำกว่า 15 ปี / ผู้ป่วยเสียชีวิต) แนบเอกสารไฟล์ PDF ติดตามสถานะเรียลไทม์ พร้อมแจ้งเตือนทาง LINE และลบไฟล์แนบอัตโนมัติตามมาตรฐาน PDPA',
    serviceLocationPrefix: 'ที่ตั้งบริการ:',
    ctaRequest: 'ยื่นคำร้องขอประวัติการรักษา',
    ctaTrack: 'ติดตามสถานะคำขอ',
    ctaSatisfaction: 'ให้คะแนนความพึงพอใจ (1–5 Emoji)',
    stepsSectionTitle: 'ขั้นตอนการขอประวัติการรักษาและเอกสารที่ต้องแนบ (PDF)',
    stepsSectionSubtitle:
      'เตรียมเอกสารเป็นไฟล์ PDF ตามกรณีผู้ป่วย จากนั้นยื่นคำร้องผ่านระบบออนไลน์ได้ทันทีใน 4 ขั้นตอน',
    steps: [
      {
        num: 'ขั้นตอนที่ 1',
        title: 'เลือกประเภทกรณีและเตรียม PDF',
        desc: 'เลือกกรณีขอประวัติ (เจ้าของประวัติ / เด็กต่ำกว่า 15 ปี / ผู้ป่วยเสียชีวิต) และดาวน์โหลดแบบฟอร์ม',
      },
      {
        num: 'ขั้นตอนที่ 2',
        title: 'กรอกข้อมูล & เลขบัตร 13 หลัก',
        desc: 'ระบุชื่อ เบอร์โทร อีเมล LINE ID และตรวจสอบความถูกต้องของเลขบัตรประชาชนอัตโนมัติ',
      },
      {
        num: 'ขั้นตอนที่ 3',
        title: 'แนบไฟล์ PDF ตามหัวข้อที่กำหนด',
        desc: 'อัปโหลดใบคำร้อง หนังสือยินยอม และเอกสารประจำตัวหรือสูติบัตร/ใบมรณะบัตรเป็นไฟล์ PDF',
      },
      {
        num: 'ขั้นตอนที่ 4',
        title: 'ติดตามผล & ลบไฟล์อัตโนมัติ (PDPA)',
        desc: 'รับแจ้งเตือนทาง LINE เมื่อเจ้าหน้าที่ดำเนินการเสร็จสิ้น ระบบจะลบไฟล์ที่อัปโหลดให้อัตโนมัติ',
      },
    ],
    caseDocsTitle: 'เอกสารที่ต้องแนบแยกตามประเภทกรณี (ไฟล์ PDF)',
    caseDocsSubtitle: 'เลือกกรณีเพื่อเปิดหน้ายื่นคำร้องพร้อมช่องแนบเอกสาร PDF ที่ตรงตามหัวข้อทันที',
    startWithCaseBtn: 'ยื่นคำร้องกรณีนี้',
    kpiFeeTitle: 'ค่าธรรมเนียมมาตรฐาน',
    kpiFeeValue: '50 – 300 บาท',
    kpiFeeDesc: 'คำนวณอัตโนมัติตามเหตุผลการขอ',
    kpiTimeTitle: 'ระยะเวลาดำเนินการ',
    kpiTimeValue: '3 – 15 วันทำการ',
    kpiTimeDesc: 'แจ้งผลสถานะตอบกลับทาง LINE ทันที',
    kpiMemberTitle: 'คุ้มครองข้อมูล PDPA',
    kpiMemberValue: 'ลบไฟล์แนบอัตโนมัติ',
    kpiMemberDesc: 'เมื่อเจ้าหน้าที่เสร็จสิ้นรายการสมาชิก',
    kpiSheetsTitle: 'บันทึกลง Google Sheets',
    kpiSheetsValue: 'ซิงค์ครบ 8 แท็บข้อมูลทั้งหมด',
    kpiSheetsDesc: 'สมาชิก คำร้อง ประเมิน ล็อก LINE แอดมิน และสรุปผล',
    formsTitle: 'ดาวน์โหลดแบบฟอร์มราชการ (รพ.พิจิตร)',
    formsDesc:
      'กรุณาดาวน์โหลดเอกสาร กรอกข้อมูลและลงลายมือชื่อให้ครบถ้วน จากนั้นแนบไฟล์ PDF ในหน้ายื่นคำร้อง',
    form1Title: '1. ใบคำร้องขอประวัติการรักษา (PDF)',
    form1Desc: 'แบบฟอร์มหลักของกลุ่มงานเวชระเบียน รพ.พิจิตร',
    form2Title: '2. หนังสือยินยอมให้เปิดเผยประวัติการรักษา (PDF)',
    form2Desc: 'เอกสารแสดงความยินยอมของเจ้าของประวัติ / ผู้มีสิทธิ',
    feesTitle: 'อัตราค่าธรรมเนียมและระยะเวลาทำการตามเหตุผล',
    startNowLink: 'เริ่มกรอกคำร้องทันที',
    colReason: 'เหตุผลการขอประวัติ',
    colFee: 'ค่าธรรมเนียม',
    colDays: 'ระยะเวลาทำการ',
    bahtUnit: 'บาท',
    daysUnit: 'วันทำการ',
  },
  en: {
    heroTitle: 'Phichit Hospital Online Medical Record Request Portal',
    heroDesc:
      'Submit step-by-step medical record requests by case category (Self / Child under 15 / Deceased patient), upload PDF documents, track status in real time with LINE alerts, and auto-purge uploaded files upon completion under PDPA.',
    serviceLocationPrefix: 'Service Location:',
    ctaRequest: 'Submit Record Request',
    ctaTrack: 'Track Request Status',
    ctaSatisfaction: 'Rate Satisfaction (1–5 Emoji)',
    stepsSectionTitle: '4-Step Medical Record Request & PDF Document Checklist',
    stepsSectionSubtitle:
      'Select your patient case category, prepare required PDF forms, and submit your request online in 4 clear steps.',
    steps: [
      {
        num: 'Step 1',
        title: 'Choose Case & Download Forms',
        desc: 'Select Adult Self, Child Under 15, or Deceased Patient and download official PDF forms.',
      },
      {
        num: 'Step 2',
        title: 'Enter Identity & 13-Digit ID',
        desc: 'Provide applicant details, phone, email, LINE ID, and verify your 13-digit Thai ID checksum.',
      },
      {
        num: 'Step 3',
        title: 'Attach Topic-Specific PDFs',
        desc: 'Upload PDF files matching your case (consent form, birth certificate or death certificate).',
      },
      {
        num: 'Step 4',
        title: 'Track Live & PDPA Auto-Purge',
        desc: 'Receive LINE updates as staff process your case; uploaded files auto-delete upon completion.',
      },
    ],
    caseDocsTitle: 'Required PDF Attachments by Case Category',
    caseDocsSubtitle: 'Select a category to jump directly into the request form with matching PDF fields.',
    startWithCaseBtn: 'Start This Case',
    kpiFeeTitle: 'Standard Service Fee',
    kpiFeeValue: '50 – 300 THB',
    kpiFeeDesc: 'Calculated automatically by request reason',
    kpiTimeTitle: 'Processing Time',
    kpiTimeValue: '3 – 15 Business Days',
    kpiTimeDesc: 'Instant LINE notifications on updates',
    kpiMemberTitle: 'PDPA Auto-Cleanup',
    kpiMemberValue: 'Auto-Delete Files',
    kpiMemberDesc: 'Purged once admin completes member request',
    kpiSheetsTitle: 'Google Sheets Sync',
    kpiSheetsValue: '8 Synced Full-Data Tabs',
    kpiSheetsDesc: 'Members, Requests, Ratings, Logs, LINE, Admins & Summary',
    formsTitle: 'Download Official Hospital Forms (PDF)',
    formsDesc:
      'Download, complete, and sign the official PDF forms below, then upload them in the Request tab.',
    form1Title: '1. Medical Record Request Form (PDF)',
    form1Desc: 'Official request form for Phichit Hospital Medical Records',
    form2Title: '2. Consent Form for Medical Record Release (PDF)',
    form2Desc: 'Authorization signed by the patient, parent, or lawful heir',
    feesTitle: 'Service Fee & Turnaround Schedule',
    startNowLink: 'Start Request Now',
    colReason: 'Request Reason',
    colFee: 'Fee',
    colDays: 'Turnaround',
    bahtUnit: 'THB',
    daysUnit: 'business days',
  },
};

export const REQUEST_FORM_TEXT: Record<
  AppLanguage,
  {
    pageTitle: string;
    pageSubtitle: string;
    summaryTitle: string;
    stepHeaders: string[];
    sec1Title: string;
    sec1Desc: string;
    sec2Title: string;
    fullnameLabel: string;
    fullnamePlaceholder: string;
    nidLabel: string;
    nidPlaceholder: string;
    nidValid: string;
    nidInvalid: string;
    nidCounter: string;
    phoneLabel: string;
    emailLabel: string;
    lineLabel: string;
    linePlaceholder: string;
    lineHintPrefix: string;
    sec3Title: string;
    sec3Desc: string;
    sec4Title: string;
    sec4Desc: string;
    proxyToggleLabel: string;
    proxyNameLabel: string;
    proxyNidLabel: string;
    proxyRelLabel: string;
    proxyDocsTitle: string;
    sec5ReasonTitle: string;
    sec5DeliveryTitle: string;
    selfPickupTitle: string;
    selfPickupDesc: string;
    mailTitle: string;
    mailDesc: string;
    postalAddrLabel: string;
    postalAddrPlaceholder: string;
    postalCodeLabel: string;
    submitCheckTitle: string;
    submitCheckSub: string;
    submitBtn: string;
    submittingBtn: string;
    trackNowBtn: string;
    chooseFileBtn: string;
    changeFileBtn: string;
    noFileText: string;
    removeFileBtn: string;
    downloadFormDefault: string;
    pdfHintBadge: string;
  }
> = {
  th: {
    pageTitle: 'ขั้นตอนและแบบฟอร์มยื่นคำร้องขอประวัติการรักษาออนไลน์',
    pageSubtitle:
      'เลือกประเภทกรณีผู้ป่วย กรอกเลขบัตรประชาชน 13 หลัก แนบเอกสารไฟล์ PDF ตามหัวข้อที่กำหนด และเลือกช่องทางรับเอกสาร',
    summaryTitle: 'สรุปค่าธรรมเนียมและระยะเวลา',
    stepHeaders: [
      '01. ประเภทกรณี',
      '02. ข้อมูลผู้ขอ',
      '03. แนบไฟล์ PDF',
      '04. มอบอำนาจ',
      '05. เหตุผล & รับเอกสาร',
    ],
    sec1Title: 'ขั้นตอนที่ 1 · เลือกประเภทกรณีการขอประวัติการรักษา',
    sec1Desc:
      'กรุณาเลือกประเภทกรณีเพื่อให้ระบบแสดงรายการเอกสาร PDF ที่ต้องแนบตามหลักเกณฑ์โรงพยาบาลพิจิตร',
    sec2Title: 'ขั้นตอนที่ 2 · ข้อมูลผู้ยื่นคำร้องและเลขบัตรประชาชน',
    fullnameLabel: 'ชื่อ-นามสกุล ผู้ป่วย / ผู้ยื่นคำขอ',
    fullnamePlaceholder: 'เช่น นายสมชาย ใจดี',
    nidLabel: 'เลขบัตรประชาชน (13 หลัก)',
    nidPlaceholder: 'กรอกตัวเลข 13 หลัก',
    nidValid: 'เลขบัตรประชาชนถูกต้องตามหลักการคำนวณ',
    nidInvalid: 'เลขหลักตรวจสอบไม่ถูกต้อง กรุณาตรวจสอบ',
    nidCounter: 'กรอกครบ 13 หลัก',
    phoneLabel: 'เบอร์โทรศัพท์ติดต่อ',
    emailLabel: 'อีเมล',
    lineLabel: 'LINE User ID / LINE ID (สำหรับรับข้อความแจ้งเตือนตอบกลับจากเจ้าหน้าที่ รพ.พิจิตร)',
    linePlaceholder: 'ระบุ LINE ID หรือ LINE User ID (หากเข้าสู่ระบบสมาชิกจะดึงให้อัตโนมัติ)',
    lineHintPrefix: 'กรุณาแอด LINE รพ.พิจิตร',
    sec3Title: 'ขั้นตอนที่ 3 · แนบเอกสารประกอบเป็นไฟล์ PDF ตามหัวข้อที่กำหนด',
    sec3Desc:
      'รองรับไฟล์ PDF (.pdf) เป็นหลัก (ขนาดไม่เกิน 5 MB) และเมื่อเจ้าหน้าที่ดำเนินการเสร็จสิ้น ระบบจะลบไฟล์ที่อัปโหลดให้อัตโนมัติตาม PDPA',
    sec4Title: 'ขั้นตอนที่ 4 · การมอบอำนาจให้ผู้มารับแทน (ถ้ามี)',
    sec4Desc: 'หากเจ้าของประวัติไม่สามารถมารับด้วยตนเองได้ กรุณาเปิดใช้ช่องมอบอำนาจและแนบเอกสาร 4 รายการ',
    proxyToggleLabel: 'มอบอำนาจให้ผู้มารับแทน',
    proxyNameLabel: 'ชื่อ-นามสกุล ผู้มารับแทน',
    proxyNidLabel: 'เลขบัตรประชาชนผู้มารับแทน (13 หลัก)',
    proxyRelLabel: 'ความสัมพันธ์กับผู้ป่วย',
    proxyDocsTitle: 'เอกสารประกอบการมอบอำนาจทั้ง 4 รายการ (แนบเป็นไฟล์ PDF / ภาพ)',
    sec5ReasonTitle: 'ขั้นตอนที่ 5 · เหตุผลการขอประวัติการรักษา',
    sec5DeliveryTitle: 'ช่องทางการรับเอกสาร',
    selfPickupTitle: 'ติดต่อรับด้วยตัวเอง',
    selfPickupDesc: 'รับเอกสารที่เคาน์เตอร์งานเวชระเบียนในวัน-เวลาราชการ (แสดงบัตรประชาชนตัวจริง)',
    mailTitle: 'ส่งเอกสารทางไปรษณีย์',
    mailDesc: 'จัดส่ง EMS ลงทะเบียนตามที่อยู่ที่ระบุ พร้อมแจ้งเลขพัสดุผ่านระบบติดตามและ LINE',
    postalAddrLabel: 'ที่อยู่สำหรับจัดส่งเอกสารทางไปรษณีย์',
    postalAddrPlaceholder: 'บ้านเลขที่ หมู่ ถนน ตำบล อำเภอ จังหวัด',
    postalCodeLabel: 'รหัสไปรษณีย์ (5 หลัก)',
    submitCheckTitle: 'ตรวจสอบความถูกต้องก่อนส่งคำร้อง',
    submitCheckSub: 'ระบบรองรับการบันทึกออฟไลน์เมื่อไม่มีอินเทอร์เน็ต และลบไฟล์แนบอัตโนมัติเมื่องานเสร็จสิ้น',
    submitBtn: 'ยืนยันส่งคำร้องขอประวัติการรักษา',
    submittingBtn: 'กำลังส่งคำร้อง...',
    trackNowBtn: 'ติดตามสถานะคำขอนี้ทันที',
    chooseFileBtn: 'เลือกไฟล์ PDF',
    changeFileBtn: 'เปลี่ยนไฟล์ PDF',
    noFileText: 'ยังไม่ได้แนบไฟล์ PDF',
    removeFileBtn: 'ลบ',
    downloadFormDefault: 'ดาวน์โหลดแบบฟอร์ม PDF',
    pdfHintBadge: 'ไฟล์ PDF',
  },
  en: {
    pageTitle: 'Online Medical Record Request Steps & PDF Submission Form',
    pageSubtitle:
      'Select your patient case category, enter your 13-digit National ID, attach topic-specific PDF files, and choose delivery method.',
    summaryTitle: 'Fee & Processing Summary',
    stepHeaders: [
      '01. Case Type',
      '02. Applicant Info',
      '03. PDF Uploads',
      '04. Proxy Auth',
      '05. Reason & Delivery',
    ],
    sec1Title: 'Step 1 · Select Medical Record Request Case Category',
    sec1Desc:
      'Choose the applicable case below so the system displays the exact required PDF document checklist.',
    sec2Title: 'Step 2 · Applicant Details & 13-Digit National ID',
    fullnameLabel: 'Applicant / Patient Full Name',
    fullnamePlaceholder: 'e.g., Somchai Jaidee',
    nidLabel: 'Thai National ID (13 digits)',
    nidPlaceholder: 'Enter 13 digits',
    nidValid: 'Valid 13-digit Thai National ID checksum',
    nidInvalid: 'Invalid ID check digit — please verify',
    nidCounter: 'Enter 13 digits',
    phoneLabel: 'Phone Number',
    emailLabel: 'Email Address',
    lineLabel: 'LINE User ID / LINE ID (for status notifications from Phichit Hospital)',
    linePlaceholder: 'Enter LINE ID (auto-filled when signed in as a member)',
    lineHintPrefix: 'Add Phichit Hospital LINE Official Account',
    sec3Title: 'Step 3 · Attach Required Documents as PDF Files',
    sec3Desc:
      'Upload PDF documents (max 5 MB each). Files are automatically deleted under PDPA when staff complete the member request.',
    sec4Title: 'Step 4 · Proxy Authorization (Optional)',
    sec4Desc: 'Enable this section and attach the 4 authorization documents if someone else will collect the records.',
    proxyToggleLabel: 'Authorize a Proxy Representative',
    proxyNameLabel: 'Proxy Full Name',
    proxyNidLabel: 'Proxy National ID (13 digits)',
    proxyRelLabel: 'Relationship to Patient',
    proxyDocsTitle: '4 Required Proxy Authorization Documents (PDF / Image)',
    sec5ReasonTitle: 'Step 5 · Reason for Record Request',
    sec5DeliveryTitle: 'Document Delivery Channel',
    selfPickupTitle: 'Collect in Person',
    selfPickupDesc: 'Pick up at the Medical Records Counter during office hours (bring original ID card).',
    mailTitle: 'Postal Delivery (EMS)',
    mailDesc: 'Registered EMS delivery to your address with tracking number updates via Tracker & LINE.',
    postalAddrLabel: 'Postal Mailing Address',
    postalAddrPlaceholder: 'House No., Street, Sub-district, District, Province',
    postalCodeLabel: 'Postal Code (5 digits)',
    submitCheckTitle: 'Review Before Submitting',
    submitCheckSub: 'Supports offline queuing and automatic file deletion upon completion.',
    submitBtn: 'Submit Medical Record Request',
    submittingBtn: 'Submitting...',
    trackNowBtn: 'Track This Request Live',
    chooseFileBtn: 'Select PDF File',
    changeFileBtn: 'Replace PDF File',
    noFileText: 'No PDF attached yet',
    removeFileBtn: 'Remove',
    downloadFormDefault: 'Download PDF Form',
    pdfHintBadge: 'PDF File',
  },
};
