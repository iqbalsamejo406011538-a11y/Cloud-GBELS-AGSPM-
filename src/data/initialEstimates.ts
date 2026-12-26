import { SchoolRequirementEstimate } from '../types';
import { numberToWords, getAmountInWordsByLanguage } from '../lib/utils';

export const defaultEstimates: SchoolRequirementEstimate[] = [
  {
    id: 'est-1',
    estimateNo: 'GBELS/AGSPM/EST/2026/01',
    title: 'ESTIMATE FOR CONSTRUCTION OF 02 NEW CLASSROOMS, VERANDAH & REQUISITE CIVIL WORKS',
    sindhiTitle: 'ٻن نون ڪمرن، ورانڊي ۽ ترقياتي اڏاوت جو تخمينو',
    urduTitle: 'دو نئے کلاس رومز، ورانڈہ اور تعمیراتی کاموں کا تخمینہ',
    language: 'english',
    category: 'Civil Works & Construction',
    department: 'School Education & Literacy Department, Government of Sindh',
    addressedToTitle: 'The Executive Engineer (Education Works)',
    addressedToOffice: 'Education Works Division, Mirpurkhas / Tharparkar at Mithi',
    dated: '2026-08-15',
    validityDays: 180,
    preparedByName: 'Sir Iqbal Ahmed Samejo',
    preparedByDesignation: 'Headmaster / Senior Elementary Teacher (BPS-17)',
    verifiedByName: 'Muhammad Ismail Samejo',
    verifiedByDesignation: 'Chairman, School Management Committee (SMC)',
    approvedByName: 'District Education Officer (Elementary & Secondary)',
    approvedByDesignation: 'District Education Officer, Tharparkar at Mithi',
    
    // Print styling & logo options
    showMonogram: true, // User requested: can print with monogram AND without monogram
    showSindhLogo: true,
    showDualLogos: true,
    logoSize: 64,
    showWatermark: true,
    showItemDetails: true,
    showUnitColumn: true,
    showRemarksColumn: true,
    showSignatures: true,
    showPreparedBy: true,
    showVerifiedBy: true,
    showCountersigned: true,
    paperOrientation: 'portrait',
    fontSize: 11,

    items: [
      {
        id: 'item-101',
        srNo: 1,
        itemName: 'Excavation in Foundation',
        itemDetails: 'Excavation in foundation trenches in ordinary soil up to 5 ft depth including dressing, leveling, lead up to 50ft & lift up to 5ft.',
        quantity: 450,
        unit: 'Cu.Ft',
        unitPrice: 45,
        amount: 20250,
        remarks: 'As per C&W Schedule of Rates'
      },
      {
        id: 'item-102',
        srNo: 2,
        itemName: 'Cement Concrete 1:4:8 in Foundation',
        itemDetails: 'Cement concrete (1:4:8) in foundation bed using approved pit sand and graded stone ballast 1.5-inch gauge, compacted thoroughly.',
        quantity: 320,
        unit: 'Cu.Ft',
        unitPrice: 185,
        amount: 59200,
        remarks: 'Standard foundation base'
      },
      {
        id: 'item-103',
        srNo: 3,
        itemName: 'Pakka Brick Work in Plinth (1:6)',
        itemDetails: '1st Class Pakka brick masonry in cement sand mortar (1:6) in foundation and plinth with approved kiln burnt red bricks.',
        quantity: 850,
        unit: 'Cu.Ft',
        unitPrice: 295,
        amount: 250750,
        remarks: 'Standard plinth walling'
      },
      {
        id: 'item-104',
        srNo: 4,
        itemName: 'Damp Proof Course (D.P.C.) 1.5-inch',
        itemDetails: 'Providing and laying 1.5-inch thick DPC of 1:2:4 cement concrete with water-proofing admixture and two bitumen coats.',
        quantity: 180,
        unit: 'Sq.Ft',
        unitPrice: 140,
        amount: 25200,
        remarks: 'Water proofing protection'
      },
      {
        id: 'item-105',
        srNo: 5,
        itemName: 'Pakka Brick Superstructure Masonry (1:6)',
        itemDetails: '1st Class Pakka red brick masonry in superstructure (9-inch & 13.5-inch main load bearing walls) in 1:6 cement sand mortar.',
        quantity: 1400,
        unit: 'Cu.Ft',
        unitPrice: 310,
        amount: 434000,
        remarks: 'High strength superstructure'
      },
      {
        id: 'item-106',
        srNo: 6,
        itemName: 'Reinforced Cement Concrete (R.C.C. 1:2:4)',
        itemDetails: 'R.C.C. 1:2:4 in roof slabs, tie beams & door-window lintels with deformed steel bars (Grade 60) including centering, shuttering and curing.',
        quantity: 780,
        unit: 'Cu.Ft',
        unitPrice: 680,
        amount: 530400,
        remarks: 'Structural engineering design'
      },
      {
        id: 'item-107',
        srNo: 7,
        itemName: 'Cement Plaster 1:4 (1/2-inch thick)',
        itemDetails: 'Cement plaster 1:4 half-inch thick on interior walls, exterior walls, and ceiling surfaces with clean river sand.',
        quantity: 3200,
        unit: 'Sq.Ft',
        unitPrice: 55,
        amount: 176000,
        remarks: 'Smooth sponge finish'
      },
      {
        id: 'item-108',
        srNo: 8,
        itemName: 'Cement Concrete Flooring (1:2:4)',
        itemDetails: '2-inch thick cement concrete flooring 1:2:4 with smooth steel trowel finish over 4-inch stone hardcore and sand filling.',
        quantity: 950,
        unit: 'Sq.Ft',
        unitPrice: 110,
        amount: 104500,
        remarks: 'Heavy traffic classroom floor'
      },
      {
        id: 'item-109',
        srNo: 9,
        itemName: 'M.S. Glazed Steel Windows with Grills',
        itemDetails: 'Fabrication & fixing of mild steel angle frame windows (size 4ft x 5ft) with safety iron security grills, wire gauze and 5mm glass panes.',
        quantity: 6,
        unit: 'Nos',
        unitPrice: 18500,
        amount: 111000,
        remarks: 'Ventilation & safety'
      },
      {
        id: 'item-110',
        srNo: 10,
        itemName: 'M.S. Double Leaf Steel Doors',
        itemDetails: 'Heavy gauge steel sheet entrance doors (size 4ft x 7ft) with double leaf, top tower bolts, heavy locking aldrop and primer coat.',
        quantity: 2,
        unit: 'Nos',
        unitPrice: 32000,
        amount: 64000,
        remarks: 'Heavy duty classroom doors'
      },
      {
        id: 'item-111',
        srNo: 11,
        itemName: 'Painting & Distempering Work',
        itemDetails: 'Applying three coats of plastic emulsion paint on interior walls and two coats of weather shield exterior paint over primer.',
        quantity: 1,
        unit: 'Job',
        unitPrice: 75000,
        amount: 75000,
        remarks: 'High durability weather protection'
      },
      {
        id: 'item-112',
        srNo: 12,
        itemName: 'Classroom Electrification & Fans',
        itemDetails: 'Concealed copper wiring (Pakistan Cables), 56-inch energy saver ceiling fans (4 Nos), LED tube lights (8 Nos), distribution board and breakers.',
        quantity: 2,
        unit: 'Rooms',
        unitPrice: 42000,
        amount: 84000,
        remarks: 'Complete electric fitting'
      }
    ],

    subtotal: 1934300,
    taxOrContingencyPercent: 3,
    taxOrContingencyAmount: 58029,
    taxOrContingencyLabel: 'Contingency & Miscellaneous Charges (3%)',
    grandTotal: 1992329,
    grandTotalInWords: 'Rupees Nineteen Lakh Ninety Two Thousand Three Hundred Twenty Nine Only',

    scopeOfWork: 'Construction of 02 modern pacca classrooms (24ft x 20ft each) along with 8ft wide front verandah to overcome severe classroom shortage.',
    justification: 'The school enrollment has reached 350+ students with 8 active grades. Due to lack of rooms, students of Grade 4 and Grade 5 are taking classes under open sun and extreme weather. Approval of this estimate is urgently solicited.',
    notes: [
      'All civil work specifications strictly adhere to School Education & Literacy Department / C&W composite schedule of rates (CSR).',
      'The estimate includes all material, skilled labor, machinery, scaffolding and cartage to school premises.',
      'Quality testing of cement, steel and bricks will be verified by the supervising engineer.',
      'Work to be executed under supervision of School Management Committee (SMC) and Education Works department.'
    ],

    createdAt: '2026-08-15T09:00:00Z',
    updatedAt: '2026-08-15T09:00:00Z',
    status: 'Submitted',
    outwardNo: 'GBELS/OUT/EST/2026/01'
  },

  {
    id: 'est-2',
    estimateNo: 'GBELS/AGSPM/EST/2026/02',
    title: 'ESTIMATE FOR PROVISION OF 60 DUAL STUDENT BENCHES, TEACHER FURNITURE & STORAGE ALMIRAHS',
    sindhiTitle: ' شاگردن جا ۶۰ ڊبل بينچ، استادن جا ميز ۽ اسٽيل الماريون مهيا ڪرڻ جو تخمينو',
    category: 'Furniture & Fixtures',
    department: 'School Education & Literacy Department, Government of Sindh',
    addressedToTitle: 'The Director School Education (Elementary & Secondary)',
    addressedToOffice: 'Directorate of School Education, Mirpurkhas Region',
    dated: '2026-08-20',
    validityDays: 120,
    preparedByName: 'Sir Iqbal Ahmed Samejo',
    preparedByDesignation: 'Headmaster / Senior Elementary Teacher (BPS-17)',
    verifiedByName: 'Muhammad Ismail Samejo',
    verifiedByDesignation: 'Chairman, School Management Committee (SMC)',
    approvedByName: 'District Education Officer (Elementary & Secondary)',
    approvedByDesignation: 'District Education Officer, Tharparkar at Mithi',
    
    showMonogram: true,
    showSindhLogo: true,
    showDualLogos: true,
    logoSize: 64,
    showWatermark: true,
    showItemDetails: true,
    showUnitColumn: true,
    showRemarksColumn: true,
    showSignatures: true,
    showPreparedBy: true,
    showVerifiedBy: true,
    showCountersigned: true,
    paperOrientation: 'portrait',
    fontSize: 11,

    items: [
      {
        id: 'item-201',
        srNo: 1,
        itemName: 'Student Dual Desks with Benches',
        itemDetails: 'Dual sitting desk with attached bench (size 3.5ft x 1.5ft x 2.5ft height), 16-gauge square steel pipe frame with 3/4" seasoned Sheesham wood top, book shelf and footrest.',
        quantity: 60,
        unit: 'Sets',
        unitPrice: 7500,
        amount: 450000,
        remarks: 'For Class 1 to 8 students'
      },
      {
        id: 'item-202',
        srNo: 2,
        itemName: 'Teacher Executive Work Tables',
        itemDetails: 'Office work table (size 4ft x 2.5ft x 2.5ft height) with 3 lockable side drawers, keyboard tray and scratch-proof melamine top.',
        quantity: 6,
        unit: 'Nos',
        unitPrice: 16500,
        amount: 99000,
        remarks: 'For staff classrooms'
      },
      {
        id: 'item-203',
        srNo: 3,
        itemName: 'Teacher Armed Revolving/Mesh Chairs',
        itemDetails: 'High-back ergonomic cushioned revolving arm-chairs with breathable mesh back and pneumatic height adjustment.',
        quantity: 8,
        unit: 'Nos',
        unitPrice: 8500,
        amount: 68000,
        remarks: 'For faculty members'
      },
      {
        id: 'item-204',
        srNo: 4,
        itemName: 'Steel Document Storage Almirahs',
        itemDetails: 'Heavy-gauge steel almirah (size 6ft height x 3ft width x 1.5ft depth) made of 22-gauge CRCA sheet, 4 internal adjustable shelves with 3-way secure brass locking handle.',
        quantity: 4,
        unit: 'Nos',
        unitPrice: 28000,
        amount: 112000,
        remarks: 'For school records & books'
      },
      {
        id: 'item-205',
        srNo: 5,
        itemName: 'Magnetic Glossy Whiteboards (4ft x 8ft)',
        itemDetails: 'Wall mounted magnetic white board with silver anodized aluminum frame, duster tray and smooth marker writing surface.',
        quantity: 6,
        unit: 'Nos',
        unitPrice: 9500,
        amount: 57000,
        remarks: 'Classroom teaching aids'
      },
      {
        id: 'item-206',
        srNo: 6,
        itemName: 'Student Library Book Display Racks',
        itemDetails: 'Double-sided heavy duty steel library book racks with 5 tiers, powder coated finish with label holders.',
        quantity: 3,
        unit: 'Nos',
        unitPrice: 22000,
        amount: 66000,
        remarks: 'For school reading corner'
      }
    ],

    subtotal: 852000,
    taxOrContingencyPercent: 2,
    taxOrContingencyAmount: 17040,
    taxOrContingencyLabel: 'Transportation & Cartage (2%)',
    grandTotal: 869040,
    grandTotalInWords: 'Rupees Eight Lakh Sixty Nine Thousand Forty Only',

    scopeOfWork: 'Provision of standardized durable classroom furniture to seat 120 additional students comfortably and equip staff rooms.',
    justification: 'Current desks are depleted and over 70 students are compelled to sit on bare floor mats, directly affecting learning outcomes and posture.',
    notes: [
      'All furniture must be manufactured according to standard SELD approved specifications.',
      'Powder-coated paint finish for all metal parts to resist rust in desert climate.',
      'Wood must be well-seasoned and treated against termites with 3-year warranty.'
    ],

    createdAt: '2026-08-20T10:30:00Z',
    updatedAt: '2026-08-20T10:30:00Z',
    status: 'Submitted',
    outwardNo: 'GBELS/OUT/EST/2026/02'
  },

  {
    id: 'est-3',
    estimateNo: 'GBELS/AGSPM/EST/2026/03',
    title: 'ESTIMATE FOR INSTALLATION OF 5KW SOLAR ENERGY HYBRID SYSTEM WITH BATTERY STORAGE',
    sindhiTitle: '۵ ڪلوواٽ هائبرڊ سولر سسٽم ۽ بيٽري بيڪ اپ لڳائڻ جو تخمينو',
    category: 'Solar & Electrification',
    department: 'School Education & Literacy Department, Government of Sindh',
    addressedToTitle: 'The Secretary to Government of Sindh',
    addressedToOffice: 'School Education & Literacy Department, Sindh Secretariat, Karachi',
    dated: '2026-08-25',
    validityDays: 90,
    preparedByName: 'Sir Iqbal Ahmed Samejo',
    preparedByDesignation: 'Headmaster / Senior Elementary Teacher (BPS-17)',
    verifiedByName: 'Muhammad Ismail Samejo',
    verifiedByDesignation: 'Chairman, School Management Committee (SMC)',
    approvedByName: 'District Education Officer (Elementary & Secondary)',
    approvedByDesignation: 'District Education Officer, Tharparkar at Mithi',
    
    showMonogram: true,
    showSindhLogo: true,
    showDualLogos: true,
    logoSize: 64,
    showWatermark: true,
    showItemDetails: true,
    showUnitColumn: true,
    showRemarksColumn: true,
    showSignatures: true,
    showPreparedBy: true,
    showVerifiedBy: true,
    showCountersigned: true,
    paperOrientation: 'portrait',
    fontSize: 11,

    items: [
      {
        id: 'item-301',
        srNo: 1,
        itemName: 'Tier-1 Mono Bifacial Solar Panels (550W)',
        itemDetails: 'High-efficiency Grade-A monocrystalline bifacial solar PV panels (550 Watts each, 144 half-cut cells) with 25-year performance warranty.',
        quantity: 10,
        unit: 'Nos',
        unitPrice: 21000,
        amount: 210000,
        remarks: 'Total 5.5KW solar array'
      },
      {
        id: 'item-302',
        srNo: 2,
        itemName: '5KW Pure Sine Wave Hybrid Inverter',
        itemDetails: '5000W 48V hybrid solar inverter with built-in 100A MPPT charge controller, smart WiFi monitoring, and grid feed-in/off-grid capability.',
        quantity: 1,
        unit: 'Set',
        unitPrice: 175000,
        amount: 175000,
        remarks: 'Smart inverter unit'
      },
      {
        id: 'item-303',
        srNo: 3,
        itemName: 'Tubular Deep-Cycle Solar Batteries (230Ah)',
        itemDetails: 'Heavy-duty 12V 230Ah tubular lead-acid batteries with high cyclic life for desert temperature endurance (4 Nos connected in 48V bank).',
        quantity: 4,
        unit: 'Nos',
        unitPrice: 58000,
        amount: 232000,
        remarks: '48V battery bank backup'
      },
      {
        id: 'item-304',
        srNo: 4,
        itemName: 'Custom Galvanized Roof Mounting Structure',
        itemDetails: '14-gauge Galvanized Iron (GI) elevated roof-top frames with 20-degree tilt angle, wind-load certified with stainless steel anchor bolts.',
        quantity: 1,
        unit: 'Job',
        unitPrice: 45000,
        amount: 45000,
        remarks: 'Rust-proof GI frame'
      },
      {
        id: 'item-305',
        srNo: 5,
        itemName: 'Solar Cables, AC/DC DB & Protection Breakers',
        itemDetails: '6mm² pure copper tin-coated DC solar cables, AC sub-panel, Schneider DC breakers, surge protection device (SPD) and changeover switch.',
        quantity: 1,
        unit: 'Lot',
        unitPrice: 65000,
        amount: 65000,
        remarks: 'Safety & electrical gear'
      },
      {
        id: 'item-306',
        srNo: 6,
        itemName: 'Earthing Pit & Complete Commissioning',
        itemDetails: 'Copper rod grounding earthing pit with chemical bentonite compound, lightning arrestor, installation and load testing.',
        quantity: 1,
        unit: 'Job',
        unitPrice: 35000,
        amount: 35000,
        remarks: 'Complete turnkey job'
      }
    ],

    subtotal: 762000,
    taxOrContingencyPercent: 1,
    taxOrContingencyAmount: 7620,
    taxOrContingencyLabel: 'Testing & Calibration Charges (1%)',
    grandTotal: 769620,
    grandTotalInWords: 'Rupees Seven Lakh Sixty Nine Thousand Six Hundred Twenty Only',

    scopeOfWork: 'Complete solar electrification of 8 classrooms, office and computer lab to ensure continuous fans and lights during 8-10 hour daily load-shedding.',
    justification: 'In Thar desert area temperatures reach 46°C in summer. Electricity is unavailable during peak school hours causing heat exhaustion in children.',
    notes: [
      'Estimated generation: 22-25 kWh daily, sufficient to power 16 ceiling fans and 20 LED lights.',
      'System includes 2-year free maintenance and vendor warranty.'
    ],

    createdAt: '2026-08-25T11:00:00Z',
    updatedAt: '2026-08-25T11:00:00Z',
    status: 'Approved',
    outwardNo: 'GBELS/OUT/EST/2026/03'
  },
  {
    id: 'est-4',
    estimateNo: 'GBELS/AGSPM/EST/2026/04',
    title: 'ESTIMATE FOR CONSTRUCTION OF NEW CLASSROOMS & BUILDING RENOVATION',
    urduTitle: 'اسکول میں نئے کلاس رومز، ورانڈہ اور بنیادی تعمیراتی کاموں کا تخمینہ',
    sindhiTitle: 'اسڪول ۾ نون ڪمرن، ورانڊي ۽ تعميراتي ڪمن جو تخمينو',
    language: 'urdu',
    category: 'Civil Works & Construction',
    department: 'محکمہ اسکول ایجوکیشن اینڈ لٹریسی، حکومت سندھ',
    addressedToTitle: 'جناب ایگزیکٹو انجینئر (ایجوکیشن ورکس)',
    addressedToOffice: 'محکمہ ایجوکیشن ورکس ڈویژن، تھرپارکر بمقام مٹھی',
    dated: '2026-09-01',
    validityDays: 180,
    preparedByName: 'اقبال احمد سميجو',
    preparedByDesignation: 'ہیڈ ماسٹر / سینئر ایلیمنٹری ٹیچر',
    verifiedByName: 'محمد اسماعیل سميجو',
    verifiedByDesignation: 'چیئرمین، اسکول مینجمنٹ کمیٹی (SMC)',
    approvedByName: 'ڈسٹرکٹ ایجوکیشن آفیسر (ایلیمنٹری و سیکنڈری)',
    approvedByDesignation: 'ڈسٹرکٹ ایجوکیشن آفیسر، ضلع تھرپارکر',

    showMonogram: true,
    showSindhLogo: true,
    showDualLogos: true,
    logoSize: 64,
    showWatermark: true,
    showItemDetails: true,
    showUnitColumn: true,
    showRemarksColumn: true,
    showSignatures: true,
    showPreparedBy: true,
    showVerifiedBy: true,
    showCountersigned: true,
    paperOrientation: 'portrait',
    fontSize: 11,

    items: [
      {
        id: 'item-401',
        srNo: 1,
        itemName: 'بنیادوں کی کھدائی (Earth Excavation)',
        itemDetails: 'عام مٹی میں 5 فٹ گہرائی تک بنیادوں کی کھدائی بمعہ صفائی و ہمواری بمطابق پی ڈبلیو ڈی ریٹ شیڈول۔',
        quantity: 500,
        unit: 'کیوبک فٹ',
        unitPrice: 45,
        amount: 22500,
        remarks: 'سرکاری شیڈول آف ریٹس'
      },
      {
        id: 'item-402',
        srNo: 2,
        itemName: 'سیمنٹ کنکریٹ 1:4:8 بنیاد میں',
        itemDetails: 'بنیاد کی تہہ میں سیمنٹ، ریت اور پتھر کے بیلاسٹ 1.5 انچ سے تیار کردہ کنکریٹ۔',
        quantity: 350,
        unit: 'کیوبک فٹ',
        unitPrice: 185,
        amount: 64750,
        remarks: 'بنیادی مضبوطی'
      },
      {
        id: 'item-403',
        srNo: 3,
        itemName: 'پکا اینٹوں کی چنائی (1:6 پلنتھ و دیواریں)',
        itemDetails: 'اول درجہ پکی اینٹوں کی 9 انچ اور 13.5 انچ دیواروں کی چنائی سیمنٹ ریت مسالہ 1:6 کے ساتھ۔',
        quantity: 2100,
        unit: 'کیوبک فٹ',
        unitPrice: 300,
        amount: 630000,
        remarks: 'کلاس رومز کی بیرونی و اندرونی دیواریں'
      },
      {
        id: 'item-404',
        srNo: 4,
        itemName: 'آر سی سی چھت و بیم (1:2:4 RCC)',
        itemDetails: 'کلاس رومز اور ورانڈے کی چھت میں سریا گریڈ 60 اور کنکریٹ 1:2:4 بمعہ شٹرنگ اور ترائی۔',
        quantity: 820,
        unit: 'کیوبک فٹ',
        unitPrice: 680,
        amount: 557600,
        remarks: 'چھت و سپورٹ لنٹل بیم'
      },
      {
        id: 'item-405',
        srNo: 5,
        itemName: 'سیمنٹ پلستر 1:4 (اندرونی و بیرونی)',
        itemDetails: 'دیواروں اور چھت پر آدھا انچ موٹا سیمنٹ پلستر 1:4 مکسچر کے ساتھ بہترین اسفنج فنشنگ۔',
        quantity: 3400,
        unit: 'مربع فٹ',
        unitPrice: 55,
        amount: 187000,
        remarks: 'ہموار استر پلستر'
      },
      {
        id: 'item-406',
        srNo: 6,
        itemName: 'کمروں کا فرش بمعہ ماربل ٹائلنگ',
        itemDetails: 'فرش کا پکا بیس 1:2:4 کنکریٹ اور معیاری ماربل چپسٹ ٹائلز چنائی بمعہ پالش۔',
        quantity: 1100,
        unit: 'مربع فٹ',
        unitPrice: 165,
        amount: 181500,
        remarks: 'طلباء کی سہولت کے لیے مضبوط فرش'
      },
      {
        id: 'item-407',
        srNo: 7,
        itemName: 'فولادی کھڑکیاں و دروازے چوکھٹ سمیت',
        itemDetails: '16 گیج ایم ایس شیٹ اور اینگل آئرن سے بنے ہوئے فولادی دروازے بمعہ قبضے، کنڈے اور کھڑکیاں حفاظتی گرل سمیت۔',
        quantity: 6,
        unit: 'سیٹ',
        unitPrice: 28000,
        amount: 168000,
        remarks: 'حفاظتی مضبوط دروازے اور روشن کھڑکیاں'
      },
      {
        id: 'item-408',
        srNo: 8,
        itemName: 'رنگ روغن ویدر شیٹ و وائٹ واش',
        itemDetails: 'اندرونی دیواروں پر وائٹ واش ڈسٹمبر اور بیرونی دیواروں پر موسم اثرات سے محفوظ ویدر شیٹ پینٹ 3 کوٹ۔',
        quantity: 3400,
        unit: 'مربع فٹ',
        unitPrice: 26,
        amount: 88400,
        remarks: 'سرکاری اسکول کا معیاری رنگ'
      }
    ],

    subtotal: 1899750,
    taxOrContingencyPercent: 0,
    taxOrContingencyAmount: 0,
    taxOrContingencyLabel: 'براہ راست ریٹ (0%)',
    grandTotal: 1899750,
    grandTotalInWords: 'اٹھارہ لاکھ ننانوے ہزار سات سو پچاس روپے فقط',

    scopeOfWork: 'گورنمنٹ ایلیمنٹری اسکول میں طلباء کی بڑھتی ہوئی تعداد کے پیش نظر 02 نئے پختہ کلاس رومز اور ورانڈے کی تعمیر۔',
    justification: 'اسکول میں داخلوں میں 40 فیصد اضافہ ہوا ہے اور کمروں کی قلت کی وجہ سے بچے کھلے آسمان تلے پڑھنے پر مجبور ہیں۔',
    notes: [
      'تمام کام منظور شدہ محکمہ ایجوکیشن ورکس کے مروجہ شیڈول آف ریٹس کے عین مطابق سرانجام دیے جائیں گے۔',
      'کام کی تکمیل پر اسکول مینجمنٹ کمیٹی (SMC) اور متعلقہ انجینئر معائنہ کر کے سرٹیفکیٹ جاری کریں گے۔'
    ],

    createdAt: '2026-09-01T09:00:00Z',
    updatedAt: '2026-09-01T09:00:00Z',
    status: 'Submitted',
    outwardNo: 'GBELS/AGSPM/EST/2026/04'
  },
  {
    id: 'est-5',
    estimateNo: 'GBELS/AGSPM/EST/2026/05',
    title: 'ESTIMATE FOR NEW CLASSROOMS & SCHOOL FACILITIES (SINDHI)',
    sindhiTitle: 'اسڪول ۾ نون ڪمرن، ورانڊي ۽ بنيادي ضرورتن جو سرڪاري تخمينو',
    urduTitle: 'اسکول میں نئے کلاس رومز اور بنیادی ضروریات کا تخمینہ',
    language: 'sindhi',
    category: 'Civil Works & Construction',
    department: 'اسڪول ايجوڪيشن ۽ لٽريسي کاتو، حڪومت سنڌ',
    addressedToTitle: 'جناب ايگزيڪيوٽو انجنيئر (ايجوڪيشن ورڪس)',
    addressedToOffice: 'ايجوڪيشن ورڪس ڊويزن، ٿرپارڪر بمقام مٺي',
    dated: '2026-09-05',
    validityDays: 180,
    preparedByName: 'اقبال احمد سميجو',
    preparedByDesignation: 'هيڊ ماستر / سينئر ايليمينٽري ٽيچر',
    verifiedByName: 'محمد اسماعيل سميجو',
    verifiedByDesignation: 'چيئرمين، اسڪول مئنيجمينٽ ڪميٽي (SMC)',
    approvedByName: 'ڊسٽرڪٽ ايجوڪيشن آفيسر (ايليمينٽري ۽ سيڪنڊري)',
    approvedByDesignation: 'ڊسٽرڪٽ ايجوڪيشن آفيسر، ضلعو ٿرپارڪر',

    showMonogram: true,
    showSindhLogo: true,
    showDualLogos: true,
    logoSize: 64,
    showWatermark: true,
    showItemDetails: true,
    showUnitColumn: true,
    showRemarksColumn: true,
    showSignatures: true,
    showPreparedBy: true,
    showVerifiedBy: true,
    showCountersigned: true,
    paperOrientation: 'portrait',
    fontSize: 11,

    items: [
      {
        id: 'item-501',
        srNo: 1,
        itemName: 'بنيادن جي کوٽائي (Excavation in Foundation)',
        itemDetails: 'زمين ۾ 5 فوٽ اونهائي تائين بنيادن جي معياري کوٽائي، ليولنگ ۽ صافائي حڪومتي ريٽ موجب۔',
        quantity: 480,
        unit: 'ڪيوبڪ فوٽ',
        unitPrice: 45,
        amount: 21600,
        remarks: 'حڪومت سنڌ جو شڊيول آف ريٽس'
      },
      {
        id: 'item-502',
        srNo: 2,
        itemName: 'سيمينٽ ڪنڪريٽ 1:4:8 بنياد ۾',
        itemDetails: 'بنياد جي هيٺان سيمينٽ ريتي ۽ پٿر جو بيلاسٽ وجهي مڪمل ڪٽائي ۽ مضبوط بيس تيار ڪرڻ۔',
        quantity: 330,
        unit: 'ڪيوبڪ فوٽ',
        unitPrice: 185,
        amount: 61050,
        remarks: 'مضبوط بنيادي پٿر'
      },
      {
        id: 'item-503',
        srNo: 3,
        itemName: 'پڪي سرن جو ڪم پلنٿ ۽ ڀتيون (1:6)',
        itemDetails: 'پهرين درجي پڪي سنڌي سرن سان 9 انچ ۽ 13.5 انچ ڏيوارن جي اڏاوت سيمينٽ مسالي 1:6 سان۔',
        quantity: 1950,
        unit: 'ڪيوبڪ فوٽ',
        unitPrice: 300,
        amount: 585000,
        remarks: 'ڪمرن جون مضبوط ڏيوارون'
      },
      {
        id: 'item-504',
        srNo: 4,
        itemName: 'ڇت ۽ لنٽل بيم آر سي سي 1:2:4 (RCC)',
        itemDetails: 'ڇت ۽ ورانڊي ۾ اسٽيل گريڊ 60 جو سرئو ۽ سيمينٽ ڪنڪريٽ 1:2:4 پلستر شٽرنگ سميت۔',
        quantity: 800,
        unit: 'ڪيوبڪ فوٽ',
        unitPrice: 680,
        amount: 544000,
        remarks: 'مضبوط ڇت جي اڏاوت'
      },
      {
        id: 'item-505',
        srNo: 5,
        itemName: 'سيمينٽ پلستر 1:4 (اندر ۽ ٻاهر)',
        itemDetails: 'سمورين ڀتين ۽ ڇت تي اڌ انچ ٿلهو صاف سيمينٽ پلستر ۽ اسپنج فنش۔',
        quantity: 3200,
        unit: 'اسڪوائر فوٽ',
        unitPrice: 55,
        amount: 176000,
        remarks: 'هموار پلستر فنشنگ'
      },
      {
        id: 'item-506',
        srNo: 6,
        itemName: 'فرش تيار ڪرڻ ۽ پڪو ڪرڻ',
        itemDetails: 'ڪمرن جي هيٺان مضبوط ڪنڪريٽ فرش ٻه انچ ٿلهو ۽ سيمينٽ گهوٽائي۔',
        quantity: 1050,
        unit: 'اسڪوائر فوٽ',
        unitPrice: 140,
        amount: 147000,
        remarks: 'شاگردن جي ويهڻ لاءِ پڪو فرش'
      },
      {
        id: 'item-507',
        srNo: 7,
        itemName: 'لوهي دروازا ۽ دريون چوڪاٺن سميت',
        itemDetails: '16 گيج لوهي چادر جا مضبوط دروازا، دريون سيفتي گرل ۽ ڪنڊن سميت۔',
        quantity: 6,
        unit: 'سيٽ',
        unitPrice: 28000,
        amount: 168000,
        remarks: 'ڪمرن جي حفاظت لاءِ لوهي در'
      },
      {
        id: 'item-508',
        srNo: 8,
        itemName: 'ويدر شيلڊ رنگ ۽ وائيٽ واش',
        itemDetails: 'ٻاهرين ڀتين تي معياري ويدر شيلڊ ڪلر ۽ اندروني ڀتين تي چوني جو اڇو رنگ ۽ ڊسٽيمپر۔',
        quantity: 3200,
        unit: 'اسڪوائر فوٽ',
        unitPrice: 26,
        amount: 83200,
        remarks: 'اسڪول جي خوبصورتي ۽ رنگ'
      }
    ],

    subtotal: 1785850,
    taxOrContingencyPercent: 0,
    taxOrContingencyAmount: 0,
    taxOrContingencyLabel: 'سڌو سرڪاري اگهه (0%)',
    grandTotal: 1785850,
    grandTotalInWords: 'سترنهن لک پنجاسي هزار اٺ سئو پنجاهه رپيا فقط',

    scopeOfWork: 'گورنمنٽ بوائز ايليمينٽري اسڪول ۾ نون شاگردن لاءِ 02 نوان ڪمرا ۽ ورانڊو تيار ڪرڻ جي تجويز۔',
    justification: 'اسڪول ۾ نوان داخلا وڌڻ سبب شاگرد ٻاهر کليل ميدان ۾ ويهڻ تي مجبور آهن، تنهنڪري نوان ڪمرا اشد ضروري آهن۔',
    notes: [
      'سمورو ڪم ورڪس کاتي جي مروج قاعدن ۽ شڊيول آف ريٽس موجب ٿيندو۔',
      'ڪم مڪمل ٿيڻ بعد ايس ايم سي ڪميٽي ۽ سرڪاري انجنيئر تصديقي سرٽيفڪيٽ ڏيندا۔'
    ],

    createdAt: '2026-09-05T09:00:00Z',
    updatedAt: '2026-09-05T09:00:00Z',
    status: 'Draft',
    outwardNo: 'GBELS/AGSPM/EST/2026/05'
  }
];

export function calculateEstimateTotals(
  items: { quantity: number; unitPrice: number }[],
  taxPercent: number = 0,
  taxLabel?: string,
  language: 'english' | 'urdu' | 'sindhi' = 'english',
  cartageAmount: number = 0
) {
  const subtotal = items.reduce((sum, item) => {
    const qty = Number(item.quantity) || 0;
    const price = Number(item.unitPrice) || 0;
    return sum + (qty * price);
  }, 0);

  const roundedSubtotal = Math.round(subtotal * 100) / 100;
  const taxAmount = Math.round(((roundedSubtotal * (Number(taxPercent) || 0)) / 100) * 100) / 100;
  const cleanCartage = Math.round((Number(cartageAmount) || 0) * 100) / 100;
  const grandTotal = Math.round((roundedSubtotal + taxAmount + cleanCartage) * 100) / 100;

  const grandTotalInWords = getAmountInWordsByLanguage(grandTotal, language);

  return {
    subtotal: roundedSubtotal,
    cartageAmount: cleanCartage,
    taxOrContingencyAmount: taxAmount,
    taxOrContingencyPercent: Number(taxPercent) || 0,
    taxOrContingencyLabel: taxLabel || (taxPercent > 0 ? `Contingency / Tax (${taxPercent}%)` : 'No Tax / Direct Rate'),
    grandTotal,
    grandTotalInWords
  };
}
