import React, { useState, useMemo, useEffect } from 'react';
import {
  Calculator,
  Plus,
  Trash2,
  Printer,
  Edit3,
  Copy,
  Save,
  CheckCircle2,
  Building2,
  Sparkles,
  Stamp,
  Send,
  Archive,
  Eye,
  Layers,
  Search,
  Check,
  X,
  FileSpreadsheet,
  Globe,
  ArrowRight,
  ShieldCheck,
  FileCheck2,
  SlidersHorizontal,
  ChevronDown,
  Hash,
  Scale,
  Type,
  Maximize2,
  LayoutTemplate
} from 'lucide-react';
import {
  SchoolRequirementEstimate,
  EstimateItem,
  EstimateCategory,
  InstitutionalSettings,
  OutwardDakRecord,
  DigitalArchiveEntry
} from '../types';
import {
  triggerPrint,
  generateFullOutwardNo,
  getAmountInWordsByLanguage
} from '../lib/utils';
import { SchoolLogo } from '../components/SchoolLogo';
import { SindhGovLogo } from '../components/SindhGovLogo';
import { calculateEstimateTotals, defaultEstimates } from '../data/initialEstimates';
import {
  translateCompleteEstimate,
  translateEstimateItem,
  TargetLanguage
} from '../utils/estimateTranslator';

interface SchoolEstimatesViewProps {
  settings: InstitutionalSettings;
  estimates: SchoolRequirementEstimate[];
  onSaveEstimates: (estimates: SchoolRequirementEstimate[]) => void;
  outwardRecords?: OutwardDakRecord[];
  onSaveOutward?: (record: OutwardDakRecord) => void;
  onIssueOutward?: (data: Partial<OutwardDakRecord>) => OutwardDakRecord;
  onAutoArchive?: (entry: DigitalArchiveEntry) => void;
}

type EstimateLanguage = 'english' | 'urdu' | 'sindhi';

interface LanguageConfig {
  id: EstimateLanguage;
  label: string;
  nativeLabel: string;
  sub: string;
  badge: string;
}

const LANGUAGES: LanguageConfig[] = [
  { id: 'english', label: 'English', nativeLabel: 'English', sub: 'Official Govt English Format', badge: 'EN' },
  { id: 'urdu', label: 'Urdu', nativeLabel: 'اردو', sub: 'قومی زبان (اردو فارمیٹ)', badge: 'اردو' },
  { id: 'sindhi', label: 'Sindhi', nativeLabel: 'سنڌي', sub: 'صوبائي سرڪاري زبان (سنڌي فارميٽ)', badge: 'سنڌي' }
];

const COMMON_UNITS = [
  'Nos',
  'Sets',
  'Sq.Ft',
  'Cu.Ft',
  'R.Ft',
  'Bags',
  'Rooms',
  'Units',
  'Job',
  'Lot',
  'Kg',
  'Tons',
  'Meters',
  'Lump Sum',
  'عدد (Nos)',
  'سيٽ (Sets)',
  'مربع فٹ (Sq.Ft)',
  'اسڪوائر فوٽ (Sq.Ft)',
  'کیوبک فٹ (Cu.Ft)',
  'ڪيوبڪ فوٽ (Cu.Ft)',
  'بوريون / بوریاں (Bags)',
  'ڪمرا / کمرے (Rooms)'
];

const ESTIMATE_CATEGORIES: EstimateCategory[] = [
  'Civil Works & Construction',
  'Furniture & Fixtures',
  'Solar & Electrification',
  'Drinking Water & Sanitation',
  'Science & IT Lab',
  'School Repair & Maintenance (M&R)',
  'Sports & Library',
  'General School Requirements'
];

const DEFAULT_SUB_HEADS = [
  'Part A: Sub-structure & Foundation',
  'Part B: Superstructure Masonry',
  'Part C: Roofing & RCC Structural Elements',
  'Part D: Doors, Windows & Safety Joinery',
  'Part E: Finishing, Flooring & Plaster',
  'Part F: Electrification & Sanitary Installation'
];

interface LocalizedStrings {
  govHeading: string;
  deptHeading: string;
  estimateNoLabel: string;
  datedLabel: string;
  outwardRefLabel: string;
  toLabel: string;
  subjectLabel: string;
  schemeTitleLabel: string;
  fundingSourceLabel: string;
  sanctionRefLabel: string;
  coveredAreaLabel: string;
  costAnalysisLabel: string;
  cartageLabel: string;
  tableHeaders: {
    srNo: string;
    itemCode: string;
    itemName: string;
    itemDetails: string;
    quantity: string;
    unit: string;
    unitPrice: string;
    amount: string;
    remarks: string;
  };
  subtotalLabel: string;
  taxLabel: string;
  grandTotalLabel: string;
  amountInWordsLabel: string;
  verifiedBadge: string;
  justificationLabel: string;
  termsLabel: string;
  siteCertificateTitle: string;
  siteCertificateDefault: string;
  preparedByRole: string;
  verifiedByRole: string;
  sdoRole: string;
  countersignedRole: string;
  stampPlaceholder: string;
  sealPlaceholder: string;
  vettedPlaceholder: string;
  endorsementPlaceholder: string;
  semisLabel: string;
  talukaLabel: string;
  districtLabel: string;
  footerVerification: string;
}

const LOCALIZATION: Record<EstimateLanguage, LocalizedStrings> = {
  english: {
    govHeading: 'GOVERNMENT OF SINDH',
    deptHeading: 'SCHOOL EDUCATION & LITERACY DEPARTMENT',
    estimateNoLabel: 'Estimate Ref No:',
    datedLabel: 'Dated:',
    outwardRefLabel: 'Outward Dak No:',
    toLabel: 'To,',
    subjectLabel: 'Subject / Nomenclature:',
    schemeTitleLabel: 'Name of Scheme / Work:',
    fundingSourceLabel: 'Sponsoring / Funding Program:',
    sanctionRefLabel: 'Administrative Sanction Ref:',
    coveredAreaLabel: 'Total Covered Area:',
    costAnalysisLabel: 'Cost per Covered Sq.Ft:',
    cartageLabel: 'Carriage / Cartage of Material to School Site:',
    tableHeaders: {
      srNo: 'S#',
      itemCode: 'CSR Code / Ref',
      itemName: 'Item Description / Nomenclature',
      itemDetails: 'Engineering Specifications & Material Details',
      quantity: 'Quantity',
      unit: 'Unit',
      unitPrice: 'Rate / Unit (PKR)',
      amount: 'Total Cost (PKR)',
      remarks: 'Schedule Ref / Remarks'
    },
    subtotalLabel: 'Subtotal of Items (Net Materials & Works):',
    taxLabel: 'Contingency / Quality Testing / Cartage Allowance:',
    grandTotalLabel: 'Grand Total Estimated Budget (PKR):',
    amountInWordsLabel: 'Grand Total in Words:',
    verifiedBadge: '100% Verified & Schedule Compliant',
    justificationLabel: 'Justification & Urgency of Requirement:',
    termsLabel: 'General Technical Specifications & Work Terms:',
    siteCertificateTitle: 'SITE FEASIBILITY & NON-ENCROACHMENT CERTIFICATE',
    siteCertificateDefault:
      'CERTIFIED THAT: (1) The site earmarked for the proposed school infrastructure belongs exclusively to the Government School and is free from all disputes, encumbrances, or private encroachment. (2) The requirement is genuine and urgent based on student enrolment growth. (3) Technical specifications and rates conform to the Composite Schedule of Rates (CSR) approved by the Government of Sindh.',
    preparedByRole: 'Prepared By (School In-charge / Headmaster)',
    verifiedByRole: 'Verified & Endorsed By (Chairman SMC)',
    sdoRole: 'Checked & Vetted By (Sub-Divisional Officer, Education Works)',
    countersignedRole: 'Countersigned / Sanctioned (Executive Engineer / DEO)',
    stampPlaceholder: '[Signature & Official Stamp]',
    sealPlaceholder: '[Signature & Seal of SMC]',
    vettedPlaceholder: '[Vetted & Verified]',
    endorsementPlaceholder: '[Sanctioned & Approved]',
    semisLabel: 'SEMIS:',
    talukaLabel: 'Taluka:',
    districtLabel: 'District:',
    footerVerification: 'Generated via Official Institutional Management System · Authentic Public Sector Estimate'
  },
  urdu: {
    govHeading: 'حکومت سندھ',
    deptHeading: 'محکمہ اسکول ایجوکیشن اینڈ لٹریسی',
    estimateNoLabel: 'تخمینہ حوالہ نمبر:',
    datedLabel: 'تاریخ جاریہ:',
    outwardRefLabel: 'روانگی / آؤٹ ورڈ ڈاک نمبر:',
    toLabel: 'بخدمت جناب،',
    subjectLabel: 'عنوان / موضوع:',
    schemeTitleLabel: 'مجوزہ اسکیم / پروجیکٹ کا نام:',
    fundingSourceLabel: 'فنڈنگ پروگرام / گرانٹ ذریعہ:',
    sanctionRefLabel: 'سرکاری منظوری / سینکشن نمبر:',
    coveredAreaLabel: 'کل کورڈ ایریا (رقبہ):',
    costAnalysisLabel: 'فی مربع فٹ اوسط لاگت:',
    cartageLabel: 'سامان کی باربرداری و کرایہ تا اسکول:',
    tableHeaders: {
      srNo: 'شمار',
      itemCode: 'سی ایس آر کوڈ',
      itemName: 'نام اشیاء / تفصیلی آئٹم',
      itemDetails: 'انجینئرنگ تفصیلات و تکنیکی وضاحتون',
      quantity: 'تعداد (مقدار)',
      unit: 'اکائی (یونٹ)',
      unitPrice: 'فی یونٹ قیمت (روپے)',
      amount: 'کل رقم (روپے)',
      remarks: 'ریمارکس / مروجہ ریٹ'
    },
    subtotalLabel: 'میزان کل رقم اشیاء (سب ٹوٹل):',
    taxLabel: 'کنٹیجنسی / کوالٹی ٹیسٹنگ / متفرق اخراجات:',
    grandTotalLabel: 'کل تخمینہ بجٹ رقم (گرینڈ ٹوٹل):',
    amountInWordsLabel: 'کل رقم الفاظ میں:',
    verifiedBadge: '100% تصدیق شدہ بمطابق ریٹ شیڈول',
    justificationLabel: 'ضرورت و جواز (وجوہات):',
    termsLabel: 'تکنیکی شرائط و کارروائی کے ضوابط:',
    siteCertificateTitle: 'سائٹ کی موزونیت و عدم تجاوزات سرٹیفکیٹ',
    siteCertificateDefault:
      'تصدیق کی جاتی ہے کہ: (1) مجوزہ تعمیر کے لیے منتخب کردہ زمین خالصتاً سرکاری اسکول کی ملکیت ہے اور ہر قسم کے تنازعے یا ناجائز قبضے سے مکمل پاک ہے۔ (2) طلباء کے نئے داخلوں کے پیش نظر اضافی کمروں کی ضرورت 100 فیصد حقیقی اور فوری ہے۔ (3) تمام کام حکومت سندھ کے منظور شدہ شیڈول آف ریٹس (CSR) کے عین مطابق سرانجام دیا جائے گا۔',
    preparedByRole: 'تیار کنندہ (اسکول انچارج / ہیڈ ماسٹر)',
    verifiedByRole: 'تصدیق کنندہ (چیئرمین، اسکول مینجمنٹ کمیٹی)',
    sdoRole: 'جانچ کنندہ (سب ڈویژنل آفیسر، ایجوکیشن ورکس)',
    countersignedRole: 'منظور کنندہ / کاؤنٹر سائن (ایگزیکٹو انجینئر / ڈی ای او)',
    stampPlaceholder: '[دستخط و سرکاری مہر]',
    sealPlaceholder: '[دستخط و مہر ایس ایم سی]',
    vettedPlaceholder: '[جانچ و تصدیق]',
    endorsementPlaceholder: '[سرکاری توثیق و منظوری]',
    semisLabel: 'سیمس کوڈ:',
    talukaLabel: 'تعلقہ:',
    districtLabel: 'ضلع:',
    footerVerification: 'اسکول مینجمنٹ سسٹم کے ذریعے تیار کردہ مستند تفصیلی تخمینہ دستاویز'
  },
  sindhi: {
    govHeading: 'حڪومت سنڌ',
    deptHeading: 'اسڪول ايجوڪيشن ۽ لٽريسي کاتو',
    estimateNoLabel: 'تخمينو حوالو نمبر:',
    datedLabel: 'تاريخ اجرا:',
    outwardRefLabel: 'روانگي / آئوٽ ورڊ ڊاڪ نمبر:',
    toLabel: 'خدمت ۾ جناب،',
    subjectLabel: 'عنوان / موضوع:',
    schemeTitleLabel: 'تجويز ڪيل اسڪيم / ڪم جو نالو:',
    fundingSourceLabel: 'فنڊنگ جو ذريعو / گرانٽ:',
    sanctionRefLabel: 'سرڪاري منظوري / ريفرنس نمبر:',
    coveredAreaLabel: 'ڪل اڏاوتي ايراضي (ڪورڊ ايريا):',
    costAnalysisLabel: 'في اسڪوائر فوٽ سراسري خرچ:',
    cartageLabel: 'سامان پهچائڻ ۽ باربرداري خرچ:',
    tableHeaders: {
      srNo: 'شمار',
      itemCode: 'سي ايس آر ريفرنس',
      itemName: 'سامان / آئٽم جو نالو',
      itemDetails: 'انجنيئرنگ وضاحتون ۽ مٽيريل تفصيل',
      quantity: 'تعداد (ڪوئانٽٽي)',
      unit: 'ايڪو (يونٽ)',
      unitPrice: 'في يونٽ اگهه (رپيا)',
      amount: 'ڪل رقم (رپيا)',
      remarks: 'شڊيول آف ريٽس / نوٽ'
    },
    subtotalLabel: 'سامان جي ڪل ميزان رقم (سب ٽوٽل):',
    taxLabel: 'ڪنٽينجنسي / ٽيسٽنگ / ٻيا خرچ:',
    grandTotalLabel: 'ڪل تخميني بجٽ رقم (گرينڊ ٽوٽل):',
    amountInWordsLabel: 'ڪل رقم اکرن ۾:',
    verifiedBadge: '100% تصديق ٿيل بمطابق سرڪاري شڊيول',
    justificationLabel: 'ضرورت ۽ جواز (سبب):',
    termsLabel: 'ٽيڪنيڪل شرطون ۽ انتظامي ضابطا:',
    siteCertificateTitle: 'سائيٽ جي موزونيت ۽ عدم قبضي سرٽيفڪيٽ',
    siteCertificateDefault:
      'تصديق ڪجي ٿي ته: (1) تجويز ڪيل نون ڪمرن جي اڏاوت واري جڳهه مڪمل طور تي سرڪاري اسڪول جي ملڪيت آهي ۽ هر قسم جي قبضي، عدالتي يا خانگي تڪرار کان پاڪ آهي۔ (2) نون داخل شاگردن سبب نون ڪمرن جي گهرج 100 سيڪڙو حقيقي ۽ اشد ضروري آهي۔ (3) سمورو ڪم حڪومت سنڌ جي ڪمپوزٽ شڊيول آف ريٽس (CSR) جي قاعدن موجب ٿيندو۔',
    preparedByRole: 'تيار ڪندڙ (اسڪول انچارج / هيڊ ماستر)',
    verifiedByRole: 'تصديق ڪندڙ (چيئرمين، ايس ايم سي ڪميٽي)',
    sdoRole: 'جاچ ڪندڙ (سب ڊويزنل آفيسر، ايجوڪيشن ورڪس)',
    countersignedRole: 'منظور ڪندڙ / ڪائونٽر سائن (ايگزيڪيوٽو انجنيئر / ڊي اي او)',
    stampPlaceholder: '[صحيح ۽ سرڪاري مهر]',
    sealPlaceholder: '[صحيح ۽ سيل ايس ايم سي]',
    vettedPlaceholder: '[جاچ ۽ سرڪاري تصديق]',
    endorsementPlaceholder: '[سرڪاري تصديق ۽ حتمي منظوري]',
    semisLabel: 'سيمس ڪوڊ:',
    talukaLabel: 'تعلقو:',
    districtLabel: 'ضلعو:',
    footerVerification: 'اسڪول مئنيجمينٽ سسٽم ذريعي تيار ڪيل مستند سرڪاري ٽيڪنيڪل تخمينو'
  }
};

export const SchoolEstimatesView: React.FC<SchoolEstimatesViewProps> = ({
  settings,
  estimates = defaultEstimates,
  onSaveEstimates,
  outwardRecords = [],
  onSaveOutward,
  onIssueOutward,
  onAutoArchive
}) => {
  // Active Estimate Selection
  const [selectedEstimateId, setSelectedEstimateId] = useState<string>(
    estimates.length > 0 ? estimates[0].id : 'est-1'
  );

  // Active Estimate Data (in-editor state)
  const [activeEstimate, setActiveEstimate] = useState<SchoolRequirementEstimate>(() => {
    return estimates.find(e => e.id === selectedEstimateId) || defaultEstimates[0];
  });

  // UI state
  const [searchQuery, setSearchQuery] = useState('');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'editor' | 'preview'>('editor');
  const [isSavedToast, setIsSavedToast] = useState(false);
  const [isOutwardSuccessToast, setIsOutwardSuccessToast] = useState(false);
  const [isArchiveSuccessToast, setIsArchiveSuccessToast] = useState(false);
  const [translationSuccessToast, setTranslationSuccessToast] = useState(false);
  const [showTemplateModal, setShowTemplateModal] = useState(false);

  // Current active language (english, urdu, sindhi)
  const currentLang: EstimateLanguage = activeEstimate.language || 'english';
  const langStrings = LOCALIZATION[currentLang];
  const isRTL = currentLang === 'urdu' || currentLang === 'sindhi';

  // Current font size (User requested: 12 to 18 pt increase/decrease)
  const currentFontSize = Math.min(18, Math.max(12, activeEstimate.fontSize || 13));

  // Sync activeEstimate when selection changes
  useEffect(() => {
    const found = estimates.find(e => e.id === selectedEstimateId);
    if (found) {
      setActiveEstimate(found);
    }
  }, [selectedEstimateId, estimates]);

  // Recalculate totals automatically whenever items, tax, cartage or language change
  const handleRecalculate = (
    items: EstimateItem[],
    taxPercent: number = activeEstimate.taxOrContingencyPercent,
    taxLabel: string = activeEstimate.taxOrContingencyLabel,
    lang: EstimateLanguage = currentLang,
    cartage: number = activeEstimate.cartageAmount || 0
  ) => {
    const calc = calculateEstimateTotals(items, taxPercent, taxLabel, lang, cartage);
    setActiveEstimate(prev => ({
      ...prev,
      items,
      language: lang,
      cartageAmount: calc.cartageAmount,
      subtotal: calc.subtotal,
      taxOrContingencyAmount: calc.taxOrContingencyAmount,
      taxOrContingencyPercent: calc.taxOrContingencyPercent,
      taxOrContingencyLabel: calc.taxOrContingencyLabel,
      grandTotal: calc.grandTotal,
      grandTotalInWords: calc.grandTotalInWords,
      updatedAt: new Date().toISOString()
    }));
  };

  // Change Language with 100% Precision Data Translation
  const handleLanguageChange = (newLang: EstimateLanguage) => {
    // 100% accurate translation of all entry data (items, specs, units, remarks, subheads, justification, etc.)
    const translated = translateCompleteEstimate(activeEstimate, newLang);
    setActiveEstimate(translated);

    // Save updated estimate
    const updatedList = estimates.map(e => (e.id === translated.id ? translated : e));
    onSaveEstimates(updatedList);

    setTranslationSuccessToast(true);
    setTimeout(() => setTranslationSuccessToast(false), 3000);
  };

  // Explicit Trigger to translate all current entry data
  const handleTranslateAllData = () => {
    const translated = translateCompleteEstimate(activeEstimate, currentLang);
    setActiveEstimate(translated);
    const updatedList = estimates.map(e => (e.id === translated.id ? translated : e));
    onSaveEstimates(updatedList);
    setTranslationSuccessToast(true);
    setTimeout(() => setTranslationSuccessToast(false), 3000);
  };

  // Font size change handler (Clamped between 12 and 18 pt)
  const handleFontSizeChange = (newSize: number) => {
    const clamped = Math.min(18, Math.max(12, newSize));
    setActiveEstimate(prev => ({
      ...prev,
      fontSize: clamped
    }));
  };

  // Orientation change handler ('portrait' | 'landscape')
  const handleOrientationChange = (orientation: 'portrait' | 'landscape') => {
    setActiveEstimate(prev => ({
      ...prev,
      paperOrientation: orientation
    }));
  };

  // Item modifications
  const handleItemChange = (index: number, field: keyof EstimateItem, value: any) => {
    const updatedItems = [...activeEstimate.items];
    const current = { ...updatedItems[index], [field]: value };

    // Auto calculate amount = quantity * unitPrice
    if (field === 'quantity' || field === 'unitPrice') {
      const q = field === 'quantity' ? Number(value) || 0 : Number(current.quantity) || 0;
      const p = field === 'unitPrice' ? Number(value) || 0 : Number(current.unitPrice) || 0;
      current.amount = Math.round(q * p * 100) / 100;
    }

    updatedItems[index] = current;
    handleRecalculate(
      updatedItems,
      activeEstimate.taxOrContingencyPercent,
      activeEstimate.taxOrContingencyLabel,
      currentLang,
      activeEstimate.cartageAmount || 0
    );
  };

  const handleAddItem = (subHeadName?: string) => {
    const nextSrNo = activeEstimate.items.length + 1;
    const defaultSub = subHeadName || (activeEstimate.items.length > 0 ? activeEstimate.items[activeEstimate.items.length - 1].subHead : DEFAULT_SUB_HEADS[0]);

    const newItem: EstimateItem = {
      id: `item-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      srNo: nextSrNo,
      itemCode: `CSR-${nextSrNo < 10 ? '0' + nextSrNo : nextSrNo}`,
      subHead: defaultSub,
      itemName: currentLang === 'urdu' ? 'نئی اشیاء' : currentLang === 'sindhi' ? 'نوان سامان' : 'New Line Item',
      itemDetails: currentLang === 'urdu' ? 'معیاری انجینئرنگ تفصیلات' : currentLang === 'sindhi' ? 'معياري انجنيئرنگ تفصيل' : 'Standard engineering specifications & materials',
      quantity: 1,
      unit: currentLang === 'urdu' ? 'عدد' : currentLang === 'sindhi' ? 'عدد' : 'Nos',
      unitPrice: 0,
      amount: 0,
      remarks: currentLang === 'urdu' ? 'بمطابق شیڈول آف ریٹس' : currentLang === 'sindhi' ? 'شڊيول آف ريٽس موجب' : 'As per Schedule of Rates'
    };
    const updatedItems = [...activeEstimate.items, newItem];
    handleRecalculate(
      updatedItems,
      activeEstimate.taxOrContingencyPercent,
      activeEstimate.taxOrContingencyLabel,
      currentLang,
      activeEstimate.cartageAmount || 0
    );
  };

  const handleDeleteItem = (index: number) => {
    if (activeEstimate.items.length <= 1) {
      alert('Estimate must contain at least one requirement line item.');
      return;
    }
    const updated = activeEstimate.items
      .filter((_, idx) => idx !== index)
      .map((item, idx) => ({ ...item, srNo: idx + 1 }));
    handleRecalculate(
      updated,
      activeEstimate.taxOrContingencyPercent,
      activeEstimate.taxOrContingencyLabel,
      currentLang,
      activeEstimate.cartageAmount || 0
    );
  };

  const handleDuplicateItem = (index: number) => {
    const item = activeEstimate.items[index];
    const copy: EstimateItem = {
      ...item,
      id: `item-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      srNo: index + 2
    };
    const updated = [...activeEstimate.items];
    updated.splice(index + 1, 0, copy);
    const renumbered = updated.map((it, idx) => ({ ...it, srNo: idx + 1 }));
    handleRecalculate(
      renumbered,
      activeEstimate.taxOrContingencyPercent,
      activeEstimate.taxOrContingencyLabel,
      currentLang,
      activeEstimate.cartageAmount || 0
    );
  };

  // Save current estimate to storage
  const handleSaveCurrentEstimate = () => {
    const updatedList = estimates.map(e =>
      e.id === activeEstimate.id ? activeEstimate : e
    );
    if (!estimates.some(e => e.id === activeEstimate.id)) {
      updatedList.unshift(activeEstimate);
    }
    onSaveEstimates(updatedList);
    setIsSavedToast(true);
    setTimeout(() => setIsSavedToast(false), 2500);
  };

  // Create new blank estimate
  const handleCreateNewBlank = () => {
    const year = new Date().getFullYear();
    const count = estimates.length + 1;
    const newEstNo = `GBELS/AGSPM/EST/${year}/${count < 10 ? '0' + count : count}`;
    const newEst: SchoolRequirementEstimate = {
      id: `est-${Date.now()}`,
      estimateNo: newEstNo,
      title: 'ESTIMATE FOR CONSTRUCTION OF 02 NEW CLASSROOMS & VERANDAH',
      urduTitle: 'اسکول میں دو نئے کلاس رومز، ورانڈہ اور بنیادی تعمیراتی کاموں کا تخمینہ',
      sindhiTitle: 'اسڪول ۾ ٻن نون ڪمرن، ورانڊي ۽ تعميراتي اڏاوت جو تفصيلي تخمينو',
      schemeName: 'CONSTRUCTION OF 02 NEW CLASSROOMS & VERANDAH AT GBELS AGHEEM SAMEJO',
      language: currentLang,
      category: 'Civil Works & Construction',
      department: currentLang === 'urdu'
        ? 'محکمہ اسکول ایجوکیشن اینڈ لٹریسی، حکومت سندھ'
        : currentLang === 'sindhi'
        ? 'اسڪول ايجوڪيشن ۽ لٽريسي کاتو، حڪومت سنڌ'
        : 'School Education & Literacy Department, Government of Sindh',
      addressedToTitle: currentLang === 'urdu'
        ? 'جناب ایگزیکٹو انجینئر (ایجوکیشن ورکس)'
        : currentLang === 'sindhi'
        ? 'جناب ايگزيڪيوٽو انجنيئر (ايجوڪيشن ورڪس)'
        : 'The Executive Engineer (Education Works)',
      addressedToOffice: `Education Works Division, Mirpurkhas / Tharparkar at Mithi`,
      dated: new Date().toISOString().split('T')[0],
      validityDays: 180,

      fundingSource: 'Annual Development Programme (ADP) / SELD Infrastructure Grant',
      locationDeh: 'Deh Agheem',
      locationUnionCouncil: 'UC Sameja',
      coveredAreaSqFt: 1350,
      sanctionNo: `SELD/EW/DP/${year}/08`,

      preparedByName: settings.headmasterName,
      preparedByDesignation: settings.headmasterDesignation,
      verifiedByName: 'Muhammad Ismail Samejo',
      verifiedByDesignation: 'Chairman, School Management Committee (SMC)',
      subDivisionalOfficerName: 'Engr. Nisar Ahmed Memon',
      subDivisionalOfficerDesignation: 'Sub-Divisional Officer (Education Works), Mithi',
      executiveEngineerName: 'Engr. Abdul Hameed Soomro',
      executiveEngineerDesignation: 'Executive Engineer, Education Works Division',
      approvedByName: 'District Education Officer',
      approvedByDesignation: `DEO (Elementary & Secondary), Tharparkar`,

      showMonogram: true,
      showSindhLogo: true,
      showDualLogos: true,
      logoSize: 64,
      showWatermark: true,
      showItemCode: true,
      showSubHeads: true,
      showItemDetails: true,
      showUnitColumn: true,
      showRemarksColumn: true,
      showSignatures: true,
      showPreparedBy: true,
      showVerifiedBy: true,
      showCountersigned: true,
      showSiteCertificate: true,
      showCostAnalysis: true,
      paperOrientation: 'portrait',
      fontSize: 13,

      items: [
        {
          id: `item-${Date.now()}-1`,
          srNo: 1,
          itemCode: 'CSR-24/01',
          subHead: 'Part A: Sub-structure & Foundation',
          itemName: 'Excavation in Foundation Trenches',
          itemDetails: 'Excavation in foundation trenches in ordinary soil up to 5 ft depth including dressing, leveling, lead up to 50ft & lift up to 5ft as per C&W Schedule of Rates.',
          quantity: 480,
          unit: 'Cu.Ft',
          unitPrice: 45,
          amount: 21600,
          remarks: 'CSR Item No. 1 / P-4'
        },
        {
          id: `item-${Date.now()}-2`,
          srNo: 2,
          itemCode: 'CSR-24/04',
          subHead: 'Part A: Sub-structure & Foundation',
          itemName: 'Cement Concrete 1:4:8 in Foundation Bed',
          itemDetails: 'Cement concrete (1:4:8) in foundation bed using approved pit sand and graded stone ballast 1.5-inch gauge, compacted thoroughly.',
          quantity: 340,
          unit: 'Cu.Ft',
          unitPrice: 185,
          amount: 62900,
          remarks: 'CSR Item No. 4 / P-15'
        },
        {
          id: `item-${Date.now()}-3`,
          srNo: 3,
          itemCode: 'CSR-24/12',
          subHead: 'Part B: Superstructure Masonry',
          itemName: 'Pakka Brick Work in Cement Mortar (1:6)',
          itemDetails: '1st Class Pakka red brick masonry in 1:6 cement sand mortar in 9-inch and 13.5-inch load bearing walls.',
          quantity: 2100,
          unit: 'Cu.Ft',
          unitPrice: 300,
          amount: 630000,
          remarks: 'CSR Item No. 12 / P-28'
        },
        {
          id: `item-${Date.now()}-4`,
          srNo: 4,
          itemCode: 'CSR-24/18',
          subHead: 'Part C: Roofing & RCC Structural Elements',
          itemName: 'Reinforced Cement Concrete (RCC 1:2:4)',
          itemDetails: 'RCC 1:2:4 in roof slabs, tie beams & lintels with Grade-60 deformed steel bars including centering, shuttering and curing.',
          quantity: 820,
          unit: 'Cu.Ft',
          unitPrice: 680,
          amount: 557600,
          remarks: 'CSR Item No. 18 / P-39'
        },
        {
          id: `item-${Date.now()}-5`,
          srNo: 5,
          itemCode: 'CSR-24/29',
          subHead: 'Part D: Doors, Windows & Safety Joinery',
          itemName: '16-Gauge Steel Hollow Doors & Windows',
          itemDetails: 'Heavy steel hollow section doors with 16-gauge sheet panels and protective wire gauze window frames with MS safety grill.',
          quantity: 6,
          unit: 'Sets',
          unitPrice: 28000,
          amount: 168000,
          remarks: 'Approved fabrication'
        },
        {
          id: `item-${Date.now()}-6`,
          srNo: 6,
          itemCode: 'CSR-24/35',
          subHead: 'Part E: Finishing, Flooring & Plaster',
          itemName: 'Cement Plaster 1:4 (1/2-inch thick)',
          itemDetails: 'Smooth sponge finished half-inch thick cement plaster 1:4 on interior walls, exterior walls and ceiling.',
          quantity: 3400,
          unit: 'Sq.Ft',
          unitPrice: 55,
          amount: 187000,
          remarks: 'CSR Item No. 35 / P-52'
        }
      ],

      subtotal: 1627100,
      cartageAmount: 35000,
      taxOrContingencyPercent: 3,
      taxOrContingencyAmount: 48813,
      taxOrContingencyLabel: 'Contingency & Quality Control (3%)',
      grandTotal: 1710913,
      grandTotalInWords: getAmountInWordsByLanguage(1710913, currentLang),

      scopeOfWork: 'Complete construction of 02 Standard Classrooms (each 20ft x 24ft) with front verandah (8ft wide) and rehabilitation of surrounding drainage.',
      justification: 'The school has registered 85 new students this academic year. Classrooms are overcrowded with 60+ students per room, making new space mandatory.',
      siteCertificate: LOCALIZATION.english.siteCertificateDefault,
      urduSiteCertificate: LOCALIZATION.urdu.siteCertificateDefault,
      sindhiSiteCertificate: LOCALIZATION.sindhi.siteCertificateDefault,
      notes: [
        'All work to be carried out strictly as per C&W / PEC Technical Specifications and approved drawings.',
        'Rates include all taxes, cartage, loading/unloading, mixing, curing and testing allowance.',
        'Payment shall be released strictly against Joint Physical Verification by SMC and SDO Education Works.'
      ],

      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      status: 'Draft'
    };

    const updated = [newEst, ...estimates];
    onSaveEstimates(updated);
    setSelectedEstimateId(newEst.id);
    setActiveEstimate(newEst);
    setViewMode('editor');
  };

  // Load preset template
  const handleApplyPresetTemplate = (templateIndex: number) => {
    const template = defaultEstimates[templateIndex];
    if (!template) return;

    const count = estimates.length + 1;
    const year = new Date().getFullYear();
    const cloned: SchoolRequirementEstimate = {
      ...template,
      id: `est-${Date.now()}`,
      estimateNo: `GBELS/AGSPM/EST/${year}/${count < 10 ? '0' + count : count}`,
      dated: new Date().toISOString().split('T')[0],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      status: 'Draft',
      preparedByName: settings.headmasterName,
      preparedByDesignation: settings.headmasterDesignation,
      fontSize: 13,
      paperOrientation: template.paperOrientation || 'portrait'
    };

    const updated = [cloned, ...estimates];
    onSaveEstimates(updated);
    setSelectedEstimateId(cloned.id);
    setActiveEstimate(cloned);
    setShowTemplateModal(false);
    setViewMode('editor');
  };

  // Clone current estimate
  const handleCloneCurrent = () => {
    const count = estimates.length + 1;
    const year = new Date().getFullYear();
    const cloned: SchoolRequirementEstimate = {
      ...activeEstimate,
      id: `est-${Date.now()}`,
      estimateNo: `GBELS/AGSPM/EST/${year}/${count < 10 ? '0' + count : count}`,
      title: `${activeEstimate.title} (COPY)`,
      dated: new Date().toISOString().split('T')[0],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      status: 'Draft'
    };
    const updated = [cloned, ...estimates];
    onSaveEstimates(updated);
    setSelectedEstimateId(cloned.id);
    setActiveEstimate(cloned);
  };

  // Delete estimate
  const handleDeleteCurrent = () => {
    if (estimates.length <= 1) {
      alert('Cannot delete the last remaining estimate.');
      return;
    }
    if (!confirm(`Are you sure you want to delete estimate "${activeEstimate.title}"?`)) return;

    const remaining = estimates.filter(e => e.id !== activeEstimate.id);
    onSaveEstimates(remaining);
    setSelectedEstimateId(remaining[0].id);
    setActiveEstimate(remaining[0]);
  };

  // Issue / Record to Outward Register (Dak)
  const handleIssueToOutwardDak = () => {
    const issueDate = activeEstimate.dated || new Date().toISOString().split('T')[0];
    const generatedOutwardNo = activeEstimate.outwardNo || generateFullOutwardNo(outwardRecords, 'Official Letter', issueDate);

    const outwardPayload: Partial<OutwardDakRecord> = {
      dispatchNo: generatedOutwardNo,
      outwardNo: generatedOutwardNo,
      date: issueDate,
      dispatchDate: issueDate,
      category: 'Official Letter',
      recipient: `${activeEstimate.addressedToTitle}, ${activeEstimate.addressedToOffice}`,
      subject: `Submission of ${activeEstimate.title} (Estimated Amount: PKR ${activeEstimate.grandTotal.toLocaleString()})`,
      dispatchedBy: activeEstimate.preparedByName || settings.headmasterName,
      remarks: `Official School Requirement Estimate under Category: ${activeEstimate.category}. Language: ${currentLang.toUpperCase()}. Items: ${activeEstimate.items.length}. Total: PKR ${activeEstimate.grandTotal.toLocaleString()}.`
    };

    if (onIssueOutward) {
      onIssueOutward(outwardPayload);
    } else if (onSaveOutward) {
      onSaveOutward({
        id: `out-${Date.now()}`,
        dispatchNo: generatedOutwardNo,
        outwardNo: generatedOutwardNo,
        date: issueDate,
        dispatchDate: issueDate,
        category: 'Official Letter',
        recipient: `${activeEstimate.addressedToTitle}, ${activeEstimate.addressedToOffice}`,
        subject: `Submission of ${activeEstimate.title}`,
        dispatchedBy: activeEstimate.preparedByName || settings.headmasterName,
        remarks: `Requirement Estimate Amount: PKR ${activeEstimate.grandTotal.toLocaleString()}`
      } as OutwardDakRecord);
    }

    // Update active estimate with the outward number and status
    const updated = {
      ...activeEstimate,
      outwardNo: generatedOutwardNo,
      status: 'Submitted' as const
    };
    setActiveEstimate(updated);
    const updatedList = estimates.map(e => (e.id === updated.id ? updated : e));
    onSaveEstimates(updatedList);

    setIsOutwardSuccessToast(true);
    setTimeout(() => setIsOutwardSuccessToast(false), 3000);
  };

  // Archive to Digital Vault
  const handleArchiveEstimate = () => {
    if (!onAutoArchive) return;
    const printEl = document.getElementById('estimate-print-area');
    const html = printEl ? printEl.innerHTML : undefined;

    const archiveEntry: DigitalArchiveEntry = {
      id: `arch-est-${Date.now()}`,
      title: `${activeEstimate.title} - PKR ${activeEstimate.grandTotal.toLocaleString()} (${currentLang.toUpperCase()})`,
      category: 'Official Document',
      fileName: `Estimate_${activeEstimate.estimateNo.replace(/\//g, '_')}_${activeEstimate.dated}.pdf`,
      fileUrl: '',
      fileType: 'application/pdf',
      fileSize: 45000,
      uploadedAt: new Date().toISOString(),
      metadata: {
        refNo: activeEstimate.estimateNo,
        date: activeEstimate.dated,
        category: activeEstimate.category,
        language: currentLang,
        totalAmount: activeEstimate.grandTotal,
        itemsCount: activeEstimate.items.length
      },
      htmlContent: html
    };

    onAutoArchive(archiveEntry);
    setIsArchiveSuccessToast(true);
    setTimeout(() => setIsArchiveSuccessToast(false), 3000);
  };

  // Print invocation with precise orientation and zero cut-off
  const handlePrint = (orientation: 'portrait' | 'landscape' = activeEstimate.paperOrientation) => {
    triggerPrint(orientation);
  };

  // Filtered estimates for sidebar
  const filteredEstimates = useMemo(() => {
    return estimates.filter(e => {
      const q = searchQuery.toLowerCase().trim();
      const matchSearch =
        !q ||
        e.title.toLowerCase().includes(q) ||
        e.estimateNo.toLowerCase().includes(q) ||
        (e.sindhiTitle && e.sindhiTitle.toLowerCase().includes(q)) ||
        (e.urduTitle && e.urduTitle.toLowerCase().includes(q)) ||
        e.category.toLowerCase().includes(q);

      const matchCat = filterCategory === 'all' || e.category === filterCategory;
      const matchStatus = filterStatus === 'all' || e.status === filterStatus;
      return matchSearch && matchCat && matchStatus;
    });
  }, [estimates, searchQuery, filterCategory, filterStatus]);

  // Display title based on chosen language
  const displayTitle = useMemo(() => {
    if (currentLang === 'urdu' && activeEstimate.urduTitle) {
      return activeEstimate.urduTitle;
    }
    if (currentLang === 'sindhi' && activeEstimate.sindhiTitle) {
      return activeEstimate.sindhiTitle;
    }
    return activeEstimate.title;
  }, [activeEstimate, currentLang]);

  // Rate per Covered Area
  const ratePerSqFt = useMemo(() => {
    if (activeEstimate.coveredAreaSqFt && activeEstimate.coveredAreaSqFt > 0) {
      return Math.round(activeEstimate.grandTotal / activeEstimate.coveredAreaSqFt);
    }
    return null;
  }, [activeEstimate.grandTotal, activeEstimate.coveredAreaSqFt]);

  // Group items by SubHead if enabled
  const groupedItems = useMemo(() => {
    if (!activeEstimate.showSubHeads) {
      return [{ subHead: null, items: activeEstimate.items }];
    }
    const groups: { subHead: string | null; items: EstimateItem[] }[] = [];
    const map = new Map<string, EstimateItem[]>();

    activeEstimate.items.forEach(item => {
      const sh = item.subHead || 'General Requirements';
      if (!map.has(sh)) {
        map.set(sh, []);
      }
      map.get(sh)!.push(item);
    });

    map.forEach((items, subHead) => {
      groups.push({ subHead, items });
    });

    return groups;
  }, [activeEstimate.items, activeEstimate.showSubHeads]);

  return (
    <div className="space-y-4">
      {/* Top Action Bar (No-Print) */}
      <div className="no-print bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2.5 bg-emerald-50 rounded-lg text-emerald-800 border border-emerald-200">
            <Calculator size={22} />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg font-black text-slate-900 tracking-tight">
                School Requirements Estimate Module (Detailed BOQ)
              </h1>
              <span className="text-xs font-serif text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 font-bold">
                اسڪول گهرجن ۽ ترقياتي اسٽيميٽ
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Departmental Bill of Quantities (BOQ), 100% Accurate Multi-Language Translation (English, Urdu, Sindhi), Zero Cut-off Print.
            </p>
          </div>
        </div>

        {/* Action Controls & Language Selector */}
        <div className="flex items-center flex-wrap gap-2">
          {/* 3-LANGUAGE SELECTOR PILLS WITH 100% ACCURACY DATA TRANSLATION */}
          <div className="flex items-center bg-slate-100 p-1 rounded-lg border border-slate-300">
            <div className="flex items-center gap-1 px-1.5 text-[11px] font-bold text-slate-500 mr-1">
              <Globe size={13} className="text-emerald-700" />
              <span>Language:</span>
            </div>
            {LANGUAGES.map(lang => (
              <button
                key={lang.id}
                type="button"
                onClick={() => handleLanguageChange(lang.id)}
                className={`px-2.5 py-1 text-xs font-bold rounded-md transition-all cursor-pointer flex items-center gap-1 ${
                  currentLang === lang.id
                    ? 'bg-emerald-700 text-white shadow-2xs font-black'
                    : 'text-slate-700 hover:text-slate-950 hover:bg-slate-200/60'
                }`}
                title={`Translate all entry data to ${lang.label} (${lang.nativeLabel}) with 100% precision`}
              >
                <span>{lang.nativeLabel}</span>
                {currentLang === lang.id && <Check size={12} />}
              </button>
            ))}
          </div>

          {/* New Estimate Button */}
          <button
            onClick={handleCreateNewBlank}
            className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs transition-all"
            title="Create blank new estimate"
          >
            <Plus size={14} />
            <span>New Estimate</span>
          </button>

          {/* Preset Templates */}
          <button
            onClick={() => setShowTemplateModal(true)}
            className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-300 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all"
            title="Load standard departmental templates (Classrooms civil works, Furniture, Solar)"
          >
            <Sparkles size={14} />
            <span>Preset Templates</span>
          </button>

          {/* Save Button */}
          <button
            onClick={handleSaveCurrentEstimate}
            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs transition-all"
            title="Save changes to local memory"
          >
            <Save size={14} />
            <span>Save Estimate</span>
          </button>

          {/* Toggle View Mode */}
          <div className="flex items-center bg-slate-100 p-0.5 rounded-lg border border-slate-200">
            <button
              onClick={() => setViewMode('editor')}
              className={`px-3 py-1 text-xs font-bold rounded-md transition-all cursor-pointer ${
                viewMode === 'editor'
                  ? 'bg-white text-slate-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Edit3 size={12} className="inline mr-1" />
              Editor Table
            </button>
            <button
              onClick={() => setViewMode('preview')}
              className={`px-3 py-1 text-xs font-bold rounded-md transition-all cursor-pointer ${
                viewMode === 'preview'
                  ? 'bg-white text-emerald-900 shadow-2xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Eye size={12} className="inline mr-1" />
              Print Sheet
            </button>
          </div>

          {/* Direct Print Button */}
          <button
            onClick={() => handlePrint()}
            className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs transition-all"
            title="Print or Save as PDF with Zero Cut-off"
          >
            <Printer size={14} />
            <span>Print / PDF</span>
          </button>
        </div>
      </div>

      {/* Toast Notifications */}
      {translationSuccessToast && (
        <div className="no-print p-3 bg-emerald-100 border border-emerald-300 rounded-lg text-emerald-900 text-xs font-bold flex items-center justify-between gap-2 animate-in fade-in slide-in-from-top-1">
          <div className="flex items-center gap-2">
            <CheckCircle2 size={16} className="text-emerald-700" />
            <span>تمام انٹری ڈیٹا 100 فیصد درستگی کے ساتھ منتخب زبان ({currentLang.toUpperCase()}) میں کنورٹ ہو گیا ہے! (All entry data accurately translated)</span>
          </div>
          <span className="text-[11px] font-mono text-emerald-800">100% Accurate</span>
        </div>
      )}

      {isSavedToast && (
        <div className="no-print p-3 bg-emerald-100 border border-emerald-300 rounded-lg text-emerald-900 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 size={16} className="text-emerald-700" />
          <span>Estimate successfully saved to institutional records!</span>
        </div>
      )}

      {isOutwardSuccessToast && (
        <div className="no-print p-3 bg-blue-100 border border-blue-300 rounded-lg text-blue-900 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 size={16} className="text-blue-700" />
          <span>Successfully logged and issued into Outward Dak Register! Ref No: {activeEstimate.outwardNo}</span>
        </div>
      )}

      {isArchiveSuccessToast && (
        <div className="no-print p-3 bg-purple-100 border border-purple-300 rounded-lg text-purple-900 text-xs font-bold flex items-center gap-2">
          <CheckCircle2 size={16} className="text-purple-700" />
          <span>Estimate archived into Permanent Digital Vault for future reprinting!</span>
        </div>
      )}

      {/* Main Grid: Left Estimates Drawer + Right Work Area */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left Sidebar: List of Saved Estimates (No-Print) */}
        <div className="no-print lg:col-span-3 space-y-3">
          <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <Layers size={14} className="text-emerald-700" />
                <span>Saved Estimates ({estimates.length})</span>
              </span>
              <button
                onClick={handleCreateNewBlank}
                className="text-[11px] text-emerald-700 hover:text-emerald-900 font-bold cursor-pointer"
              >
                + New
              </button>
            </div>

            {/* Search Input */}
            <div className="relative">
              <Search size={13} className="absolute left-2.5 top-2.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search estimate title..."
                className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-8 pr-3 py-1.5 text-xs text-slate-800 placeholder:text-slate-400"
              />
            </div>

            {/* Filter by Category */}
            <select
              value={filterCategory}
              onChange={e => setFilterCategory(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs text-slate-800 font-medium"
            >
              <option value="all">All Categories</option>
              {ESTIMATE_CATEGORIES.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>

            {/* Estimates List */}
            <div className="space-y-1.5 max-h-[580px] overflow-y-auto pr-1">
              {filteredEstimates.length === 0 ? (
                <div className="text-center py-6 text-slate-400 text-xs font-medium">
                  No matching estimates found.
                </div>
              ) : (
                filteredEstimates.map(est => {
                  const isSelected = est.id === activeEstimate.id;
                  const estLang = est.language || 'english';
                  return (
                    <div
                      key={est.id}
                      onClick={() => {
                        setSelectedEstimateId(est.id);
                        setActiveEstimate(est);
                      }}
                      className={`p-2.5 rounded-lg border text-left cursor-pointer transition-all ${
                        isSelected
                          ? 'bg-emerald-50/80 border-emerald-400 shadow-2xs'
                          : 'bg-white border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[10px] text-slate-500 font-mono mb-1">
                        <span>{est.estimateNo}</span>
                        <div className="flex items-center gap-1">
                          <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-slate-200 text-slate-700 uppercase">
                            {estLang === 'urdu' ? 'اردو' : estLang === 'sindhi' ? 'سنڌي' : 'EN'}
                          </span>
                          <span>{est.dated}</span>
                        </div>
                      </div>
                      <h4 className="text-xs font-bold text-slate-900 line-clamp-2 leading-tight">
                        {estLang === 'urdu' && est.urduTitle ? est.urduTitle : estLang === 'sindhi' && est.sindhiTitle ? est.sindhiTitle : est.title}
                      </h4>
                      <div className="mt-1.5 flex items-center justify-between text-[11px]">
                        <span className="font-mono font-black text-emerald-800">
                          PKR {est.grandTotal.toLocaleString()}
                        </span>
                        <span className={`text-[9.5px] px-1.5 py-0.5 rounded font-bold uppercase ${
                          est.status === 'Approved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : est.status === 'Submitted'
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}>
                          {est.status}
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Quick Actions Card */}
          <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-2xs space-y-2 text-xs">
            <span className="font-bold text-slate-700 block uppercase tracking-wider text-[11px]">
              Estimate Actions
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={handleCloneCurrent}
                className="p-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded font-bold text-slate-700 text-center flex items-center justify-center gap-1 cursor-pointer"
                title="Duplicate current estimate"
              >
                <Copy size={12} />
                <span>Clone</span>
              </button>
              <button
                onClick={handleDeleteCurrent}
                className="p-1.5 bg-red-50 hover:bg-red-100 border border-red-200 rounded font-bold text-red-700 text-center flex items-center justify-center gap-1 cursor-pointer"
                title="Delete current estimate"
              >
                <Trash2 size={12} />
                <span>Delete</span>
              </button>
            </div>

            {/* Translate All Data Button */}
            <button
              onClick={handleTranslateAllData}
              className="w-full py-1.5 px-2 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-900 rounded font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              title="Translate all entry data (item names, specs, units, remarks) into active language with 100% accuracy"
            >
              <Globe size={12} className="text-emerald-700" />
              <span>Translate All Data (100% Accuracy)</span>
            </button>

            {/* Outward & Archive buttons */}
            <button
              onClick={handleIssueToOutwardDak}
              className="w-full py-1.5 px-2 bg-blue-50 hover:bg-blue-100 border border-blue-200 text-blue-900 rounded font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              title="Issue official Outward Dak Number and log in register"
            >
              <Send size={12} />
              <span>{activeEstimate.outwardNo ? 'Re-Sync Outward Dak' : 'Issue to Outward Dak'}</span>
            </button>

            <button
              onClick={handleArchiveEstimate}
              className="w-full py-1.5 px-2 bg-purple-50 hover:bg-purple-100 border border-purple-200 text-purple-900 rounded font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              title="Archive into Permanent Digital Vault"
            >
              <Archive size={12} />
              <span>Archive in Digital Vault</span>
            </button>
          </div>
        </div>

        {/* Right Work Area: Editor Table or Print Sheet */}
        <div className="lg:col-span-9 space-y-4">
          {/* Controls Bar for Current Estimate (No-Print) */}
          <div className="no-print bg-white p-3 rounded-xl border border-slate-200 shadow-2xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-xs font-black text-slate-800 bg-slate-100 px-2 py-0.5 rounded border border-slate-300">
                  {activeEstimate.estimateNo}
                </span>
                <span className="text-xs text-slate-500">
                  Dated: <strong className="text-slate-800">{activeEstimate.dated}</strong>
                </span>
                {activeEstimate.outwardNo && (
                  <span className="text-xs text-blue-800 bg-blue-50 px-2 py-0.5 rounded border border-blue-200 font-mono font-bold">
                    Outward: {activeEstimate.outwardNo}
                  </span>
                )}
                {ratePerSqFt && (
                  <span className="text-xs font-mono font-black text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                    PKR {ratePerSqFt.toLocaleString()} / Sq.Ft
                  </span>
                )}
              </div>

              {/* FONT SIZE CONTROLS (User Requested: 12 to 18 pt increase/decrease) & ORIENTATION (Portrait/Landscape) */}
              <div className="flex items-center gap-2 flex-wrap">
                {/* Font Size Stepper (12 to 18) */}
                <div className="flex items-center bg-slate-100 border border-slate-300 rounded-lg p-0.5 text-xs">
                  <span className="px-2 text-[11px] font-bold text-slate-600 flex items-center gap-1">
                    <Type size={12} className="text-emerald-700" />
                    <span>Font Size:</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => handleFontSizeChange(currentFontSize - 1)}
                    disabled={currentFontSize <= 12}
                    className="w-6 h-6 flex items-center justify-center font-black bg-white hover:bg-slate-200 disabled:opacity-30 rounded border border-slate-200 cursor-pointer"
                    title="Decrease font size"
                  >
                    -
                  </button>
                  <span className="w-10 text-center font-mono font-black text-slate-900">
                    {currentFontSize} pt
                  </span>
                  <button
                    type="button"
                    onClick={() => handleFontSizeChange(currentFontSize + 1)}
                    disabled={currentFontSize >= 18}
                    className="w-6 h-6 flex items-center justify-center font-black bg-white hover:bg-slate-200 disabled:opacity-30 rounded border border-slate-200 cursor-pointer"
                    title="Increase font size"
                  >
                    +
                  </button>

                  {/* Quick Font Selector 12 to 18 */}
                  <select
                    value={currentFontSize}
                    onChange={e => handleFontSizeChange(Number(e.target.value))}
                    className="bg-transparent border-none text-[11px] font-bold text-slate-700 py-0.5 pr-1 pl-1 cursor-pointer"
                    title="Select font size 12 to 18 pt"
                  >
                    {[12, 13, 14, 15, 16, 17, 18].map(size => (
                      <option key={size} value={size}>
                        {size} pt
                      </option>
                    ))}
                  </select>
                </div>

                {/* Print Orientation Selector (User Requested: Portrait & Landscape both options) */}
                <div className="flex items-center bg-slate-100 border border-slate-300 rounded-lg p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => handleOrientationChange('portrait')}
                    className={`px-2 py-1 rounded font-bold cursor-pointer transition-all ${
                      activeEstimate.paperOrientation === 'portrait'
                        ? 'bg-white text-slate-950 shadow-2xs font-black'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                    title="A4 Portrait Orientation (210mm Width)"
                  >
                    Portrait (عمودي)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOrientationChange('landscape')}
                    className={`px-2 py-1 rounded font-bold cursor-pointer transition-all ${
                      activeEstimate.paperOrientation === 'landscape'
                        ? 'bg-white text-emerald-950 shadow-2xs font-black'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                    title="A4 Landscape Orientation (297mm Width - Zero cut-off for wide tables)"
                  >
                    Landscape (افقي)
                  </button>
                </div>

                {/* Monogram Toggle (User requested: With and Without Monogram) */}
                <button
                  type="button"
                  onClick={() =>
                    setActiveEstimate(prev => ({ ...prev, showMonogram: !prev.showMonogram }))
                  }
                  className={`px-2.5 py-1 rounded text-xs font-bold flex items-center gap-1.5 cursor-pointer border transition-colors ${
                    activeEstimate.showMonogram
                      ? 'bg-emerald-50 text-emerald-900 border-emerald-300 shadow-2xs'
                      : 'bg-slate-100 text-slate-600 border-slate-300'
                  }`}
                  title="Toggle School Emblem Monogram on print (With Monogram / Without Monogram)"
                >
                  <Stamp size={13} className={activeEstimate.showMonogram ? 'text-emerald-700' : 'text-slate-400'} />
                  <span>
                    {activeEstimate.showMonogram ? 'Monogram: ON' : 'Monogram: OFF'}
                  </span>
                </button>

                {/* Sub-Heads Toggle */}
                <button
                  type="button"
                  onClick={() =>
                    setActiveEstimate(prev => ({ ...prev, showSubHeads: !prev.showSubHeads }))
                  }
                  className={`px-2 py-1 rounded text-xs font-bold cursor-pointer border transition-colors ${
                    activeEstimate.showSubHeads
                      ? 'bg-blue-50 text-blue-900 border-blue-300'
                      : 'bg-slate-100 text-slate-600 border-slate-300'
                  }`}
                  title="Group BOQ items into Sub-Heads"
                >
                  <span>Sub-Heads: {activeEstimate.showSubHeads ? 'ON' : 'OFF'}</span>
                </button>

                {/* CSR Code Toggle */}
                <button
                  type="button"
                  onClick={() =>
                    setActiveEstimate(prev => ({ ...prev, showItemCode: !prev.showItemCode }))
                  }
                  className={`px-2 py-1 rounded text-xs font-bold cursor-pointer border transition-colors ${
                    activeEstimate.showItemCode
                      ? 'bg-indigo-50 text-indigo-900 border-indigo-300'
                      : 'bg-slate-100 text-slate-600 border-slate-300'
                  }`}
                  title="Show Composite Schedule of Rates (CSR) code column"
                >
                  <span>CSR Code: {activeEstimate.showItemCode ? 'ON' : 'OFF'}</span>
                </button>
              </div>
            </div>

            {/* Administrative & Technical Metadata Grid */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2 text-xs">
              <div className="md:col-span-2">
                <label className="text-[10px] font-bold text-slate-600 uppercase block mb-0.5">
                  Estimate Subject / Project Title:
                </label>
                <input
                  type="text"
                  value={
                    currentLang === 'urdu'
                      ? activeEstimate.urduTitle || activeEstimate.title
                      : currentLang === 'sindhi'
                      ? activeEstimate.sindhiTitle || activeEstimate.title
                      : activeEstimate.title
                  }
                  onChange={e => {
                    const val = e.target.value;
                    if (currentLang === 'urdu') {
                      setActiveEstimate(prev => ({ ...prev, urduTitle: val }));
                    } else if (currentLang === 'sindhi') {
                      setActiveEstimate(prev => ({ ...prev, sindhiTitle: val }));
                    } else {
                      setActiveEstimate(prev => ({ ...prev, title: val }));
                    }
                  }}
                  className="w-full bg-slate-50 border border-slate-200 rounded px-2 py-1.5 text-xs font-bold text-slate-900"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-600 uppercase block mb-0.5">
                  Scheme / Work Name:
                </label>
                <input
                  type="text"
                  value={activeEstimate.schemeName || ''}
                  onChange={e =>
                    setActiveEstimate(prev => ({ ...prev, schemeName: e.target.value }))
                  }
                  placeholder="e.g. Construction of 02 Classrooms & Verandah"
                  className="w-full bg-slate-50 border border-slate-200 rounded px-2 py-1.5 text-xs text-slate-800 font-medium"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-600 uppercase block mb-0.5">
                  Funding Program / Grant:
                </label>
                <input
                  type="text"
                  value={activeEstimate.fundingSource || ''}
                  onChange={e =>
                    setActiveEstimate(prev => ({ ...prev, fundingSource: e.target.value }))
                  }
                  placeholder="e.g. ADP Scheme / SELD Grant"
                  className="w-full bg-slate-50 border border-slate-200 rounded px-2 py-1.5 text-xs text-slate-800"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-600 uppercase block mb-0.5">
                  Addressed To ({langStrings.toLabel}):
                </label>
                <input
                  type="text"
                  value={activeEstimate.addressedToTitle}
                  onChange={e =>
                    setActiveEstimate(prev => ({ ...prev, addressedToTitle: e.target.value }))
                  }
                  className="w-full bg-slate-50 border border-slate-200 rounded px-2 py-1.5 text-xs text-slate-800"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-600 uppercase block mb-0.5">
                  Office / Division:
                </label>
                <input
                  type="text"
                  value={activeEstimate.addressedToOffice}
                  onChange={e =>
                    setActiveEstimate(prev => ({ ...prev, addressedToOffice: e.target.value }))
                  }
                  className="w-full bg-slate-50 border border-slate-200 rounded px-2 py-1.5 text-xs text-slate-800"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-600 uppercase block mb-0.5">
                  Total Covered Area (Sq.Ft):
                </label>
                <input
                  type="number"
                  value={activeEstimate.coveredAreaSqFt || ''}
                  onChange={e =>
                    setActiveEstimate(prev => ({ ...prev, coveredAreaSqFt: Number(e.target.value) || 0 }))
                  }
                  placeholder="e.g. 1350"
                  className="w-full bg-slate-50 border border-slate-200 rounded px-2 py-1.5 text-xs font-mono font-bold text-slate-800"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-600 uppercase block mb-0.5">
                  Administrative Sanction No:
                </label>
                <input
                  type="text"
                  value={activeEstimate.sanctionNo || ''}
                  onChange={e =>
                    setActiveEstimate(prev => ({ ...prev, sanctionNo: e.target.value }))
                  }
                  placeholder="e.g. SELD/EW/DP/2026/894"
                  className="w-full bg-slate-50 border border-slate-200 rounded px-2 py-1.5 text-xs font-mono text-slate-800"
                />
              </div>
            </div>
          </div>

          {/* VIEW MODE 1: Interactive Data Entry Table (User Requested) */}
          {viewMode === 'editor' && (
            <div className="no-print bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
              <div className="p-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-800 text-xs uppercase tracking-wider">
                    Bill of Quantities (BOQ) Items ({activeEstimate.items.length})
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Auto calculated: (Quantity × Price Per Unit = Amount)
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={handleTranslateAllData}
                    className="px-3 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-300 rounded text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors"
                    title="Translate all entry items, details, and remarks into active language"
                  >
                    <Globe size={13} className="text-emerald-700" />
                    <span>Auto-Translate All Data (100%)</span>
                  </button>

                  <button
                    onClick={() => handleAddItem()}
                    className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors shadow-2xs"
                  >
                    <Plus size={13} />
                    <span>Add Item Row</span>
                  </button>
                </div>
              </div>

              {/* Table Data Entry Grid */}
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 text-slate-800 font-bold border-b border-slate-200">
                      <th className="p-2 w-8 text-center">S#</th>
                      <th className="p-2 w-24">CSR Code</th>
                      <th className="p-2 w-44">Sub-Head Group</th>
                      <th className="p-2 min-w-[160px]">{langStrings.tableHeaders.itemName}</th>
                      <th className="p-2 min-w-[200px]">{langStrings.tableHeaders.itemDetails}</th>
                      <th className="p-2 w-20 text-center">{langStrings.tableHeaders.quantity}</th>
                      <th className="p-2 w-24 text-center">{langStrings.tableHeaders.unit}</th>
                      <th className="p-2 w-24 text-right">{langStrings.tableHeaders.unitPrice}</th>
                      <th className="p-2 w-28 text-right">{langStrings.tableHeaders.amount}</th>
                      <th className="p-2 min-w-[120px]">{langStrings.tableHeaders.remarks}</th>
                      <th className="p-2 w-14 text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activeEstimate.items.map((item, idx) => (
                      <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                        {/* Serial Number */}
                        <td className="p-2 font-mono font-bold text-slate-500 text-center">
                          {idx + 1}
                        </td>

                        {/* CSR Code */}
                        <td className="p-1">
                          <input
                            type="text"
                            value={item.itemCode || ''}
                            onChange={e => handleItemChange(idx, 'itemCode', e.target.value)}
                            placeholder="CSR-24/01"
                            className="w-full bg-white border border-slate-200 rounded px-1.5 py-1 text-xs font-mono text-slate-800"
                          />
                        </td>

                        {/* SubHead Group */}
                        <td className="p-1">
                          <input
                            type="text"
                            value={item.subHead || ''}
                            onChange={e => handleItemChange(idx, 'subHead', e.target.value)}
                            placeholder="e.g. Part A: Foundation"
                            className="w-full bg-white border border-slate-200 rounded px-1.5 py-1 text-xs text-slate-700"
                          />
                        </td>

                        {/* Name of Item */}
                        <td className="p-1">
                          <input
                            type="text"
                            value={item.itemName}
                            onChange={e => handleItemChange(idx, 'itemName', e.target.value)}
                            placeholder="e.g. Excavation in Foundation"
                            className="w-full bg-white border border-slate-200 rounded px-2 py-1 text-xs font-bold text-slate-900 focus:border-emerald-500"
                          />
                        </td>

                        {/* Item Details */}
                        <td className="p-1">
                          <textarea
                            rows={1}
                            value={item.itemDetails}
                            onChange={e => handleItemChange(idx, 'itemDetails', e.target.value)}
                            placeholder="Engineering specifications, mix ratio, size..."
                            className="w-full bg-white border border-slate-200 rounded px-2 py-1 text-xs text-slate-700 focus:border-emerald-500 resize-y"
                          />
                        </td>

                        {/* Quantity */}
                        <td className="p-1">
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={item.quantity}
                            onChange={e => handleItemChange(idx, 'quantity', e.target.value)}
                            className="w-full bg-white border border-slate-200 rounded px-1.5 py-1 text-xs text-center font-mono font-bold text-slate-900 focus:border-emerald-500"
                          />
                        </td>

                        {/* Unit */}
                        <td className="p-1">
                          <select
                            value={item.unit}
                            onChange={e => handleItemChange(idx, 'unit', e.target.value)}
                            className="w-full bg-white border border-slate-200 rounded px-1 py-1 text-xs text-center font-medium text-slate-700"
                          >
                            {COMMON_UNITS.map(u => (
                              <option key={u} value={u}>{u}</option>
                            ))}
                          </select>
                        </td>

                        {/* Price Per Unit */}
                        <td className="p-1">
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={item.unitPrice}
                            onChange={e => handleItemChange(idx, 'unitPrice', e.target.value)}
                            className="w-full bg-white border border-slate-200 rounded px-1.5 py-1 text-xs text-right font-mono font-bold text-slate-900 focus:border-emerald-500"
                          />
                        </td>

                        {/* Amount */}
                        <td className="p-2 text-right font-mono font-black text-slate-950 bg-slate-50/70">
                          PKR {item.amount.toLocaleString()}
                        </td>

                        {/* Remarks */}
                        <td className="p-1">
                          <input
                            type="text"
                            value={item.remarks}
                            onChange={e => handleItemChange(idx, 'remarks', e.target.value)}
                            placeholder="CSR Item Ref"
                            className="w-full bg-white border border-slate-200 rounded px-1.5 py-1 text-xs text-slate-600 focus:border-emerald-500"
                          />
                        </td>

                        {/* Actions */}
                        <td className="p-1 text-center">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDuplicateItem(idx)}
                              className="p-1 text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 rounded cursor-pointer"
                              title="Duplicate row"
                            >
                              <Copy size={13} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteItem(idx)}
                              className="p-1 text-slate-400 hover:text-red-700 hover:bg-red-50 rounded cursor-pointer"
                              title="Delete row"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Bottom Summary Bar in Editor */}
              <div className="p-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3 flex-wrap">
                  <button
                    onClick={() => handleAddItem()}
                    className="px-3 py-1.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 rounded text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-2xs"
                  >
                    <Plus size={14} className="text-emerald-700" />
                    <span>Add Requirement Row</span>
                  </button>

                  {/* Cartage / Transportation Allowance Input */}
                  <div className="flex items-center gap-1.5 text-xs text-slate-700">
                    <span className="font-bold">Carriage / Cartage (PKR):</span>
                    <input
                      type="number"
                      min="0"
                      value={activeEstimate.cartageAmount || 0}
                      onChange={e =>
                        handleRecalculate(
                          activeEstimate.items,
                          activeEstimate.taxOrContingencyPercent,
                          activeEstimate.taxOrContingencyLabel,
                          currentLang,
                          Number(e.target.value) || 0
                        )
                      }
                      className="w-24 bg-white border border-slate-200 rounded px-2 py-1 text-xs font-mono font-bold text-right"
                    />
                  </div>

                  {/* Contingency / Tax Percent Input */}
                  <div className="flex items-center gap-1.5 text-xs text-slate-700">
                    <span className="font-bold">Contingency %:</span>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={activeEstimate.taxOrContingencyPercent}
                      onChange={e =>
                        handleRecalculate(
                          activeEstimate.items,
                          Number(e.target.value) || 0,
                          activeEstimate.taxOrContingencyLabel,
                          currentLang,
                          activeEstimate.cartageAmount || 0
                        )
                      }
                      className="w-16 bg-white border border-slate-200 rounded px-2 py-1 text-xs font-mono font-bold text-center"
                    />
                  </div>
                </div>

                {/* Subtotal & Grand Total Display */}
                <div className="flex items-center gap-4 text-right flex-wrap">
                  <div>
                    <span className="block text-[10px] uppercase font-bold text-slate-500">
                      Subtotal ({activeEstimate.items.length} items):
                    </span>
                    <span className="font-mono text-xs font-bold text-slate-800">
                      PKR {activeEstimate.subtotal.toLocaleString()}
                    </span>
                  </div>

                  <div className="pl-3 border-l border-slate-200">
                    <span className="block text-[10px] uppercase font-bold text-emerald-900">
                      Grand Total Estimated Budget:
                    </span>
                    <span className="font-mono text-sm font-black text-emerald-800">
                      PKR {activeEstimate.grandTotal.toLocaleString()}
                    </span>
                  </div>

                  <div className="text-left bg-emerald-50/70 p-2 rounded-lg border border-emerald-200 text-xs font-serif leading-tight max-w-[280px]">
                    <span className="block text-[9.5px] uppercase font-bold text-emerald-950">
                      {langStrings.amountInWordsLabel}
                    </span>
                    <span className="font-bold text-emerald-900 line-clamp-2">
                      {activeEstimate.grandTotalInWords}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* VIEW MODE 2: High-Fidelity Printable Sheet (User Requested: Professional, Detailed, 12 to 18pt font scale, Portrait & Landscape, Zero Cut-off) */}
          <div
            id="estimate-print-area"
            className={`estimate-print-sheet bg-white border border-slate-300 rounded-xl shadow-xs overflow-visible ${
              viewMode === 'preview' ? 'block' : 'hidden print:block'
            }`}
          >
            {/* The Physical Sheet Container: Dynamically scales width (210mm Portrait / 297mm Landscape) and Font Size (12 to 18pt) */}
            <div
              className={`p-6 sm:p-8 mx-auto bg-white text-slate-950 print:p-0 print:max-w-none transition-all ${
                activeEstimate.paperOrientation === 'landscape'
                  ? 'max-w-[297mm] w-full'
                  : 'max-w-[210mm] w-full'
              } ${isRTL ? 'font-serif' : 'font-sans'}`}
              dir={isRTL ? 'rtl' : 'ltr'}
              style={{
                fontSize: `${currentFontSize}pt`,
                fontFamily: isRTL
                  ? "'Noto Naskh Arabic', 'Scheherazade New', 'Amiri', 'Traditional Arabic', serif"
                  : "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
              }}
            >
              {/* Top Header: Monogram (with/without), Sindh Govt Logo, School Name & Department */}
              <div className="border-b-2 border-slate-950 pb-3 flex items-center justify-between gap-3">
                {/* Left Logo: Sindh Govt Logo (if enabled) */}
                {activeEstimate.showSindhLogo ? (
                  <div className="shrink-0 flex items-center justify-center">
                    <SindhGovLogo size={Math.max(56, currentFontSize * 4.8)} />
                  </div>
                ) : (
                  <div className="w-12 shrink-0" />
                )}

                {/* Center Title Information */}
                <div className="flex-1 text-center px-1">
                  <h4
                    className="font-black uppercase tracking-wider text-slate-950 leading-tight"
                    style={{ fontSize: `${currentFontSize + 1.5}pt` }}
                  >
                    {langStrings.govHeading}
                  </h4>
                  <h5
                    className="font-bold uppercase tracking-wide text-slate-900 leading-tight mt-0.5"
                    style={{ fontSize: `${currentFontSize}pt` }}
                  >
                    {langStrings.deptHeading}
                  </h5>
                  <h2
                    className="font-black uppercase tracking-tight text-slate-950 mt-1 leading-snug"
                    style={{ fontSize: `${currentFontSize + 2}pt` }}
                  >
                    {settings.schoolName}
                  </h2>
                  <div
                    className="text-slate-800 mt-0.5 flex items-center justify-center flex-wrap gap-2"
                    style={{ fontSize: `${Math.max(9, currentFontSize - 2)}pt` }}
                  >
                    <span>{langStrings.semisLabel} <strong>{settings.semisCode}</strong></span>
                    <span>·</span>
                    <span>{langStrings.talukaLabel} <strong>{settings.taluka}</strong></span>
                    <span>·</span>
                    <span>{langStrings.districtLabel} <strong>{settings.district}</strong></span>
                  </div>
                </div>

                {/* Right Logo: School Monogram (Toggleable: User requested "with monogram and without monogram") */}
                {activeEstimate.showMonogram ? (
                  <div className="shrink-0 flex items-center justify-center">
                    <SchoolLogo
                      size={Math.max(56, currentFontSize * 4.8)}
                      schoolNameText={settings.schoolName}
                      semisCodeText={`SEMIS: ${settings.semisCode}`}
                    />
                  </div>
                ) : (
                  <div className="w-12 shrink-0" />
                )}
              </div>

              {/* Detailed Administrative Metadata Sub-Header */}
              <div
                className="mt-3 leading-normal border-b border-slate-400 pb-2.5"
                style={{ fontSize: `${Math.max(10, currentFontSize - 1.5)}pt` }}
              >
                <div className="flex justify-between items-start flex-wrap gap-2">
                  <div>
                    <span className="font-bold text-slate-700">{langStrings.estimateNoLabel} </span>
                    <strong className="text-slate-950 font-mono">{activeEstimate.estimateNo}</strong>
                  </div>
                  <div>
                    <span className="font-bold text-slate-700">{langStrings.datedLabel} </span>
                    <strong className="text-slate-950 font-mono">{activeEstimate.dated}</strong>
                  </div>
                </div>

                {activeEstimate.outwardNo && (
                  <div className="mt-0.5">
                    <span className="font-bold text-slate-700">{langStrings.outwardRefLabel} </span>
                    <strong className="text-blue-900 font-mono">{activeEstimate.outwardNo}</strong>
                  </div>
                )}

                {/* Scheme & Technical Reference Badges */}
                {activeEstimate.schemeName && (
                  <div className="mt-1 text-slate-900 font-semibold">
                    <span className="font-bold text-slate-700">{langStrings.schemeTitleLabel} </span>
                    <span className="uppercase">{activeEstimate.schemeName}</span>
                  </div>
                )}

                <div className="mt-1 flex items-center justify-between flex-wrap gap-2 text-slate-700">
                  {activeEstimate.fundingSource && (
                    <div>
                      <span className="font-bold">{langStrings.fundingSourceLabel} </span>
                      <span>{activeEstimate.fundingSource}</span>
                    </div>
                  )}
                  {activeEstimate.sanctionNo && (
                    <div>
                      <span className="font-bold">{langStrings.sanctionRefLabel} </span>
                      <span className="font-mono">{activeEstimate.sanctionNo}</span>
                    </div>
                  )}
                  {activeEstimate.coveredAreaSqFt && activeEstimate.coveredAreaSqFt > 0 && (
                    <div>
                      <span className="font-bold">{langStrings.coveredAreaLabel} </span>
                      <strong className="font-mono text-slate-950">{activeEstimate.coveredAreaSqFt.toLocaleString()} Sq.Ft</strong>
                    </div>
                  )}
                </div>

                {/* Addressed To */}
                <div className="mt-2 text-slate-900 leading-relaxed">
                  <div><strong>{langStrings.toLabel}</strong></div>
                  <div className={isRTL ? 'pr-4 font-bold' : 'pl-4 font-bold'}>
                    {activeEstimate.addressedToTitle}
                  </div>
                  <div className={isRTL ? 'pr-4 text-slate-800' : 'pl-4 text-slate-800'}>
                    {activeEstimate.addressedToOffice}
                  </div>
                </div>

                {/* Subject Line */}
                <div className="mt-2.5 p-2 bg-slate-50 border border-slate-300 text-center">
                  <div className="font-bold text-slate-700" style={{ fontSize: `${Math.max(9, currentFontSize - 2)}pt` }}>
                    {langStrings.subjectLabel}
                  </div>
                  <h3
                    className="font-black uppercase tracking-wide text-slate-950 mt-0.5"
                    style={{ fontSize: `${currentFontSize + 1}pt` }}
                  >
                    {displayTitle}
                  </h3>
                  {/* Secondary title in another language if present */}
                  {currentLang === 'english' && activeEstimate.sindhiTitle && (
                    <div
                      className="font-bold text-slate-800 mt-0.5 font-serif"
                      style={{ fontSize: `${currentFontSize - 0.5}pt` }}
                    >
                      ({activeEstimate.sindhiTitle})
                    </div>
                  )}
                  {currentLang !== 'english' && activeEstimate.title && activeEstimate.title !== displayTitle && (
                    <div
                      className="font-semibold text-slate-700 mt-0.5 font-mono"
                      style={{ fontSize: `${currentFontSize - 1.5}pt` }}
                    >
                      ({activeEstimate.title})
                    </div>
                  )}
                </div>
              </div>

              {/* Main Estimate Table: Detailed Bill of Quantities (BOQ) with CSR Codes & Sub-Heads */}
              <div className="mt-3 overflow-visible">
                <table
                  className="w-full border-collapse border border-slate-950 leading-snug"
                  style={{ fontSize: `${currentFontSize}pt` }}
                >
                  <thead>
                    <tr className="bg-slate-100 text-slate-950 font-bold border-b border-slate-950 text-center">
                      <th className="border border-slate-950 p-1.5 w-7">
                        {langStrings.tableHeaders.srNo}
                      </th>
                      {activeEstimate.showItemCode && (
                        <th className="border border-slate-950 p-1.5 w-24 text-center font-mono">
                          {langStrings.tableHeaders.itemCode}
                        </th>
                      )}
                      <th className={`border border-slate-950 p-1.5 w-40 ${isRTL ? 'text-right' : 'text-left'}`}>
                        {langStrings.tableHeaders.itemName}
                      </th>
                      <th className={`border border-slate-950 p-1.5 min-w-[180px] ${isRTL ? 'text-right' : 'text-left'}`}>
                        {langStrings.tableHeaders.itemDetails}
                      </th>
                      <th className="border border-slate-950 p-1.5 w-16 text-center">
                        {langStrings.tableHeaders.quantity}
                      </th>
                      <th className="border border-slate-950 p-1.5 w-16 text-center">
                        {langStrings.tableHeaders.unit}
                      </th>
                      <th className="border border-slate-950 p-1.5 text-right w-24">
                        {langStrings.tableHeaders.unitPrice}
                      </th>
                      <th className="border border-slate-950 p-1.5 text-right w-28">
                        {langStrings.tableHeaders.amount}
                      </th>
                      <th className={`border border-slate-950 p-1.5 w-28 ${isRTL ? 'text-right' : 'text-left'}`}>
                        {langStrings.tableHeaders.remarks}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {groupedItems.map((group, gIdx) => (
                      <React.Fragment key={`group-${gIdx}`}>
                        {/* Sub-Head Section Header Row (if enabled and present) */}
                        {group.subHead && activeEstimate.showSubHeads && (
                          <tr className="bg-slate-200/90 font-black text-slate-950 border-y border-slate-900 break-inside-avoid">
                            <td
                              colSpan={activeEstimate.showItemCode ? 9 : 8}
                              className={`p-1.5 uppercase tracking-wider ${isRTL ? 'text-right pr-3' : 'text-left pl-3'}`}
                              style={{ fontSize: `${currentFontSize + 0.5}pt` }}
                            >
                              ▶ {group.subHead}
                            </td>
                          </tr>
                        )}

                        {group.items.map(item => (
                          <tr key={item.id} className="border-b border-slate-800 break-inside-avoid">
                            <td className="border border-slate-950 p-1.5 text-center font-mono font-bold text-slate-900">
                              {item.srNo}
                            </td>
                            {activeEstimate.showItemCode && (
                              <td className="border border-slate-950 p-1.5 text-center font-mono font-bold text-slate-800 bg-slate-50/50">
                                {item.itemCode || '—'}
                              </td>
                            )}
                            <td className={`border border-slate-950 p-1.5 font-bold text-slate-950 ${isRTL ? 'text-right' : 'text-left'}`}>
                              {item.itemName}
                            </td>
                            <td className={`border border-slate-950 p-1.5 text-slate-800 ${isRTL ? 'text-right' : 'text-left'}`}>
                              {item.itemDetails}
                            </td>
                            <td className="border border-slate-950 p-1.5 text-center font-mono font-bold">
                              {item.quantity}
                            </td>
                            <td className="border border-slate-950 p-1.5 text-center text-slate-800">
                              {item.unit}
                            </td>
                            <td className="border border-slate-950 p-1.5 text-right font-mono font-bold">
                              {item.unitPrice.toLocaleString()}
                            </td>
                            <td className="border border-slate-950 p-1.5 text-right font-mono font-black text-slate-950 bg-slate-50/50">
                              {item.amount.toLocaleString()}
                            </td>
                            <td className={`border border-slate-950 p-1.5 text-slate-700 ${isRTL ? 'text-right' : 'text-left'}`} style={{ fontSize: `${Math.max(9, currentFontSize - 2)}pt` }}>
                              {item.remarks || '—'}
                            </td>
                          </tr>
                        ))}
                      </React.Fragment>
                    ))}

                    {/* Subtotal Row */}
                    <tr className="border-t-2 border-slate-950 font-bold bg-slate-50 break-inside-avoid">
                      <td colSpan={activeEstimate.showItemCode ? 7 : 6} className={`border border-slate-950 p-2 font-bold ${isRTL ? 'text-left' : 'text-right'}`}>
                        {langStrings.subtotalLabel}
                      </td>
                      <td className="border border-slate-950 p-2 text-right font-mono font-black text-slate-950">
                        {activeEstimate.subtotal.toLocaleString()}
                      </td>
                      <td className="border border-slate-950 p-2 text-center text-slate-600" style={{ fontSize: `${Math.max(8.5, currentFontSize - 2.5)}pt` }}>
                        PKR Net
                      </td>
                    </tr>

                    {/* Carriage / Cartage Row (if applicable) */}
                    {activeEstimate.cartageAmount && activeEstimate.cartageAmount > 0 && (
                      <tr className="font-bold bg-slate-50 break-inside-avoid">
                        <td colSpan={activeEstimate.showItemCode ? 7 : 6} className={`border border-slate-950 p-1.5 ${isRTL ? 'text-left' : 'text-right'}`}>
                          {langStrings.cartageLabel}
                        </td>
                        <td className="border border-slate-950 p-1.5 text-right font-mono font-bold text-slate-900">
                          {activeEstimate.cartageAmount.toLocaleString()}
                        </td>
                        <td className="border border-slate-950 p-1.5 text-center text-slate-600" style={{ fontSize: `${Math.max(8.5, currentFontSize - 2.5)}pt` }}>
                          Site Delivery
                        </td>
                      </tr>
                    )}

                    {/* Contingency / Tax Row (if applicable) */}
                    {activeEstimate.taxOrContingencyPercent > 0 && (
                      <tr className="font-bold bg-slate-50 break-inside-avoid">
                        <td colSpan={activeEstimate.showItemCode ? 7 : 6} className={`border border-slate-950 p-1.5 ${isRTL ? 'text-left' : 'text-right'}`}>
                          {langStrings.taxLabel} ({activeEstimate.taxOrContingencyPercent}%):
                        </td>
                        <td className="border border-slate-950 p-1.5 text-right font-mono font-bold text-slate-900">
                          {activeEstimate.taxOrContingencyAmount.toLocaleString()}
                        </td>
                        <td className="border border-slate-950 p-1.5 text-center text-slate-600" style={{ fontSize: `${Math.max(8.5, currentFontSize - 2.5)}pt` }}>
                          {activeEstimate.taxOrContingencyPercent}%
                        </td>
                      </tr>
                    )}

                    {/* Grand Total Row */}
                    <tr className="border-t-2 border-b-2 border-slate-950 font-black bg-slate-100 break-inside-avoid">
                      <td colSpan={activeEstimate.showItemCode ? 7 : 6} className={`border border-slate-950 p-2 font-black ${isRTL ? 'text-left' : 'text-right'}`}>
                        {langStrings.grandTotalLabel}
                      </td>
                      <td className="border border-slate-950 p-2 text-right font-mono font-black text-slate-950" style={{ fontSize: `${currentFontSize + 2}pt` }}>
                        PKR {activeEstimate.grandTotal.toLocaleString()}
                      </td>
                      <td className="border border-slate-950 p-2 text-center font-bold text-slate-800" style={{ fontSize: `${Math.max(9, currentFontSize - 2)}pt` }}>
                        {langStrings.verifiedBadge}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Amount In Words & Cost Analysis Section */}
              <div
                className="mt-3 space-y-2 border border-slate-400 p-2.5 bg-slate-50/50 break-inside-avoid"
                style={{ fontSize: `${Math.max(10, currentFontSize - 1)}pt` }}
              >
                <div className="flex justify-between items-start flex-wrap gap-2">
                  <div className="flex-1">
                    <span className="font-bold uppercase text-slate-800">{langStrings.amountInWordsLabel} </span>
                    <strong className="text-slate-950 leading-relaxed font-serif" style={{ fontSize: `${currentFontSize + 1}pt` }}>
                      {activeEstimate.grandTotalInWords}
                    </strong>
                  </div>

                  {ratePerSqFt && activeEstimate.showCostAnalysis && (
                    <div className="border border-emerald-300 bg-emerald-50 px-3 py-1 rounded text-center shrink-0">
                      <span className="block uppercase font-bold text-emerald-900" style={{ fontSize: `${Math.max(8.5, currentFontSize - 3)}pt` }}>
                        {langStrings.costAnalysisLabel}
                      </span>
                      <strong className="font-mono text-emerald-950" style={{ fontSize: `${currentFontSize}pt` }}>
                        PKR {ratePerSqFt.toLocaleString()} / Sq.Ft
                      </strong>
                    </div>
                  )}
                </div>

                {activeEstimate.justification && (
                  <div>
                    <span className="font-bold uppercase text-slate-800">{langStrings.justificationLabel} </span>
                    <span className="text-slate-800">{activeEstimate.justification}</span>
                  </div>
                )}

                {activeEstimate.notes && activeEstimate.notes.length > 0 && (
                  <div>
                    <span className="font-bold uppercase text-slate-800">{langStrings.termsLabel}</span>
                    <ul className={`${isRTL ? 'list-disc pr-4' : 'list-disc pl-4'} text-slate-700 mt-0.5 space-y-0.5`}>
                      {activeEstimate.notes.map((note, idx) => (
                        <li key={idx}>{note}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* Site Feasibility & Non-Encroachment Certificate Block */}
              {activeEstimate.showSiteCertificate && (
                <div
                  className="mt-3 p-2.5 border border-slate-600 bg-slate-100/70 break-inside-avoid"
                  style={{ fontSize: `${Math.max(9.5, currentFontSize - 2)}pt` }}
                >
                  <div className="font-black uppercase tracking-wider text-slate-950 text-center border-b border-slate-400 pb-1 mb-1">
                    ★ {langStrings.siteCertificateTitle} ★
                  </div>
                  <p className="text-slate-900 leading-relaxed text-justify">
                    {currentLang === 'urdu'
                      ? activeEstimate.urduSiteCertificate || langStrings.siteCertificateDefault
                      : currentLang === 'sindhi'
                      ? activeEstimate.sindhiSiteCertificate || langStrings.siteCertificateDefault
                      : activeEstimate.siteCertificate || langStrings.siteCertificateDefault}
                  </p>
                </div>
              )}

              {/* Hierarchical 4-Officer Official Signatory Blocks */}
              <div
                className="mt-7 pt-3 border-t border-slate-400 grid grid-cols-4 gap-2 text-center break-inside-avoid"
                style={{ fontSize: `${Math.max(9.5, currentFontSize - 2)}pt` }}
              >
                {/* 1. Prepared By (Headmaster / School In-charge) */}
                <div className="space-y-1">
                  <div className="h-10 flex items-end justify-center">
                    <span className="text-slate-400 italic" style={{ fontSize: `${Math.max(8.5, currentFontSize - 3)}pt` }}>
                      {langStrings.stampPlaceholder}
                    </span>
                  </div>
                  <div className="border-t border-slate-900 pt-1 font-bold text-slate-950">
                    {activeEstimate.preparedByName || settings.headmasterName}
                  </div>
                  <div className="text-slate-700" style={{ fontSize: `${Math.max(8.5, currentFontSize - 3)}pt` }}>
                    {activeEstimate.preparedByDesignation || settings.headmasterDesignation}
                  </div>
                  <div className="font-semibold text-slate-600" style={{ fontSize: `${Math.max(8.5, currentFontSize - 3)}pt` }}>
                    {langStrings.preparedByRole}
                  </div>
                </div>

                {/* 2. Verified By (SMC Chairman) */}
                <div className="space-y-1">
                  <div className="h-10 flex items-end justify-center">
                    <span className="text-slate-400 italic" style={{ fontSize: `${Math.max(8.5, currentFontSize - 3)}pt` }}>
                      {langStrings.sealPlaceholder}
                    </span>
                  </div>
                  <div className="border-t border-slate-900 pt-1 font-bold text-slate-950">
                    {activeEstimate.verifiedByName || 'Chairman SMC'}
                  </div>
                  <div className="text-slate-700" style={{ fontSize: `${Math.max(8.5, currentFontSize - 3)}pt` }}>
                    {activeEstimate.verifiedByDesignation || 'School Management Committee'}
                  </div>
                  <div className="font-semibold text-slate-600" style={{ fontSize: `${Math.max(8.5, currentFontSize - 3)}pt` }}>
                    {langStrings.verifiedByRole}
                  </div>
                </div>

                {/* 3. Vetted By (Sub-Divisional Officer, Education Works) */}
                <div className="space-y-1">
                  <div className="h-10 flex items-end justify-center">
                    <span className="text-slate-400 italic" style={{ fontSize: `${Math.max(8.5, currentFontSize - 3)}pt` }}>
                      {langStrings.vettedPlaceholder}
                    </span>
                  </div>
                  <div className="border-t border-slate-900 pt-1 font-bold text-slate-950">
                    {activeEstimate.subDivisionalOfficerName || 'Sub-Divisional Officer'}
                  </div>
                  <div className="text-slate-700" style={{ fontSize: `${Math.max(8.5, currentFontSize - 3)}pt` }}>
                    {activeEstimate.subDivisionalOfficerDesignation || 'Education Works Sub-Division'}
                  </div>
                  <div className="font-semibold text-slate-600" style={{ fontSize: `${Math.max(8.5, currentFontSize - 3)}pt` }}>
                    {langStrings.sdoRole}
                  </div>
                </div>

                {/* 4. Countersigned / Sanctioned By (Executive Engineer / DEO) */}
                <div className="space-y-1">
                  <div className="h-10 flex items-end justify-center">
                    <span className="text-slate-400 italic" style={{ fontSize: `${Math.max(8.5, currentFontSize - 3)}pt` }}>
                      {langStrings.endorsementPlaceholder}
                    </span>
                  </div>
                  <div className="border-t border-slate-900 pt-1 font-bold text-slate-950">
                    {activeEstimate.executiveEngineerName || activeEstimate.approvedByName || 'Executive Engineer'}
                  </div>
                  <div className="text-slate-700" style={{ fontSize: `${Math.max(8.5, currentFontSize - 3)}pt` }}>
                    {activeEstimate.executiveEngineerDesignation || activeEstimate.approvedByDesignation || 'Education Works / SELD'}
                  </div>
                  <div className="font-semibold text-slate-600" style={{ fontSize: `${Math.max(8.5, currentFontSize - 3)}pt` }}>
                    {langStrings.countersignedRole}
                  </div>
                </div>
              </div>

              {/* Bottom Footer Verification Line */}
              <div
                className="mt-5 pt-2 border-t border-slate-300 flex justify-between items-center text-slate-500 font-mono"
                style={{ fontSize: `${Math.max(8, currentFontSize - 3.5)}pt` }}
              >
                <span>{langStrings.semisLabel} {settings.semisCode} · {langStrings.districtLabel} {settings.district}</span>
                <span>{langStrings.footerVerification}</span>
                <span>Date: {new Date().toLocaleDateString('en-GB')}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Preset Templates Modal */}
      {showTemplateModal && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full border border-slate-200 shadow-xl overflow-hidden animate-in fade-in zoom-in-95">
            <div className="p-4 bg-emerald-700 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles size={18} />
                <h3 className="font-bold text-sm">Select Ready-Made Estimate Template</h3>
              </div>
              <button
                onClick={() => setShowTemplateModal(false)}
                className="text-white/80 hover:text-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-4 space-y-3 max-h-[70vh] overflow-y-auto">
              <p className="text-xs text-slate-600">
                Choose a pre-configured departmental estimate template with approved items, quantities, CSR codes, and schedule of rates (Available in English, Urdu, and Sindhi):
              </p>

              <div className="space-y-2">
                {defaultEstimates.map((template, idx) => {
                  const tLang = template.language || 'english';
                  return (
                    <div
                      key={template.id}
                      onClick={() => handleApplyPresetTemplate(idx)}
                      className="p-3 rounded-xl border border-slate-200 hover:border-emerald-500 hover:bg-emerald-50/50 cursor-pointer transition-all flex items-start justify-between gap-3 group"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[10px] font-bold font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                            {template.category}
                          </span>
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                            tLang === 'urdu'
                              ? 'bg-purple-100 text-purple-800'
                              : tLang === 'sindhi'
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-blue-100 text-blue-800'
                          }`}>
                            {tLang === 'urdu' ? 'اردو' : tLang === 'sindhi' ? 'سنڌي' : 'English'}
                          </span>
                          <span className="text-xs font-black text-slate-900 group-hover:text-emerald-900">
                            {tLang === 'urdu' && template.urduTitle ? template.urduTitle : tLang === 'sindhi' && template.sindhiTitle ? template.sindhiTitle : template.title}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 line-clamp-1">
                          {template.items.length} Line Items · {template.scopeOfWork}
                        </p>
                      </div>

                      <div className="shrink-0 text-right">
                        <div className="text-xs font-black font-mono text-emerald-800">
                          PKR {template.grandTotal.toLocaleString()}
                        </div>
                        <span className="text-[10px] font-bold text-emerald-700 flex items-center justify-end gap-1 mt-1">
                          <span>Use This</span>
                          <ArrowRight size={11} />
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="p-3 bg-slate-50 border-t border-slate-200 text-right">
              <button
                onClick={() => setShowTemplateModal(false)}
                className="px-4 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-lg text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
