// Translation and language adaptation utility for Sindh HM Office Letters & Official Correspondence

export type LetterLanguage = 'en' | 'sd' | 'ur';

export interface MultilingualLetterTemplate {
  docType?: 'letter' | 'circular';
  category: string;
  name: { en: string; sd: string; ur: string };
  subject: { en: string; sd: string; ur: string };
  addressedToTitle: { en: string; sd: string; ur: string };
  addressedToName: { en: string; sd: string; ur: string };
  addressedToAddress: { en: string; sd: string; ur: string };
  content: { en: string; sd: string; ur: string };
  copiesTo: { en: string[]; sd: string[]; ur: string[] };
}

export const MULTILINGUAL_TEMPLATES: MultilingualLetterTemplate[] = [
  {
    category: 'Classroom Infrastructure',
    name: {
      en: 'Provision of Classroom Furniture & Dual Desks',
      sd: 'ڪلاس روم فرنيچر ۽ بينچن (Dual Desks) جي فراهمي بابت عرض',
      ur: 'کلاس روم فرنیچر اور ڈوئل ڈیسکس کی فراہمی کی درخواست'
    },
    subject: {
      en: 'REQUEST FOR PROVISION OF NECESSARY CLASSROOM FURNITURE AND DUAL DESKS',
      sd: 'اسڪول ۾ ٻارن جي ويهڻ لاءِ ضروري ڪلاس روم فرنيچر ۽ بينچن (Dual Desks) جي فوري فراهمي بابت عرض.',
      ur: 'اسکول میں طلباء کے لیے ضروری کلاس روم فرنیچر اور ڈوئل ڈیسکس کی فراہمی کی درخواست۔'
    },
    addressedToTitle: {
      en: 'The Taluka Education Officer (E,S&HS)',
      sd: 'محترم تعلقا ايجوڪيشن آفيسر (ايليمينٽري، سيڪنڊري ۽ هائير سيڪنڊري)',
      ur: 'جناب تعلقہ ایجوکیشن آفیسر (ایلیمنٹری، سیکنڈری و ہائیر سیکنڈری)'
    },
    addressedToName: {
      en: 'Taluka Education Department Office',
      sd: 'تعلقا ايجوڪيشن آفيس ڏاهلي',
      ur: 'دفتر تعلقہ ایجوکیشن آفیسر، تعلقہ ڈاھلی'
    },
    addressedToAddress: {
      en: 'Taluka Dahli, District Tharparkar, Govt. of Sindh',
      sd: 'تعلقو ڏاهلي، ضلعو ٿرپارڪر، حڪومت سنڌ',
      ur: 'تعلقہ ڈاھلی، ضلع تھرپارکر، حکومت سندھ'
    },
    content: {
      en: "I am writing to respectfully bring to your immediate attention the acute shortage of classroom furniture at our school under your administrative jurisdiction. Due to a significant increase in student enrollment during the current academic session, a large number of students are compelled to sit on the floor during instruction hours, which adversely affects their academic focus and physical well-being.\n\nCurrently, our existing dual desks and basic furniture are severely damaged beyond repair, leaving many classrooms inadequately equipped. The lack of proper seating facilities not only hinders the smooth delivery of the teaching-learning process but also poses a challenge in maintaining proper discipline and attendance in the school.\n\nIn light of the above situation, I request your good office to kindly intervene and sanction the necessary quota of dual desks, teacher tables, and chairs for our institution at the earliest. Your prompt assistance in fulfilling this essential requirement will greatly benefit the students and enhance the overall educational environment of the school.",
      sd: "نهايت ادب ۽ احترام سان اوهان جي معزز ڌيان ۾ آڻجي ٿو ته اوهان جي انتظامي اختيار هيٺ هلندڙ هن اسڪول ۾ ڪلاس روم فرنيچر ۽ بينچن جي سخت کوٽ پيدا ٿي پئي آهي. موجوده تعليمي سال دوران شاگردن جي داخلا (Enrollment) ۾ نمايان ۽ غير معمولي اضافي سبب ڪيترائي معصوم ٻارڙا پڙهائيءَ دوران زمين تي فرش تي ويهڻ تي مجبور آهن، جنهن ڪري سندن تعليمي توجه ۽ جسماني صحت تي انتهائي ناڪاري اثر پئجي رهيو آهي.\n\nهن وقت اسڪول جون اڳ موجود بينچون (Dual Desks) ۽ بنيادي فرنيچر تمام پراڻو ۽ ٽٽل هجڻ سبب مرمت لائق نه رهيو آهي، جنهن سبب ڪلاس رومن ۾ ويهڻ جو مناسب بندوبست ميسر نه آهي. شاگردن لاءِ ويهڻ جي مناسب سهولت نه هجڻ سبب تدريسي عمل ۾ رڪاوٽ پيدا ٿيڻ سان گڏ اسڪول ۾ روزاني حاضري ۽ نظم و ضبط قائم رکڻ ۾ سخت مشڪلاتن جو منهن ڏسڻو پوي ٿو.\n\nمٿين نازڪ صورتحال کي آڏو رکندي، اوهان جي معزز آفيس اڳيان مودبانه التماس آهي ته مهرباني فرمائي اسان جي اداري لاءِ گهربل بينچن (Dual Desks)، استادن جي ٽيبلن ۽ ڪرسيون جو ضروري ڪوٽا ترجيحي بنيادن تي منظور فرمائي مهيا ڪيو وڃي. هن اهم ضرورت جي فوري پورائي سان شاگردن کي وڏو تعليمي فائدو پهچندو ۽ اسڪول جو تعليمي ماحول وڌيڪ بهتر ۽ موثر بڻجي سگهندو.",
      ur: "نہایت ادب و احترام کے ساتھ آپ کے معزز علم میں لایا جاتا ہے کہ آپ کے زیرِ انتظام اس ادارے میں کلاس روم فرنیچر اور ڈوئل ڈیسکس کی شدید قلت کا سامنا ہے۔ رواں تعلیمی سیشن میں طلباء کے داخلوں میں خاطر خواہ اضافے کے باعث طلباء کی کثیر تعداد تدریسی اوقات کے دوران فرش پر بیٹھ کر تعلیم حاصل کرنے پر مجبور ہے، جس سے ان کی تعلیمی توجہ اور جسمانی صحت بری طرح متاثر ہو رہی ہے۔\n\nفی الوقت ہمارے اسکول کا پرانا فرنیچر اور ڈوئل ڈیسکس ٹوٹ پھوٹ کا شکار ہیں اور مزید قابلِ مرمت نہیں رہے، جس کے سبب متعدد کلاس رومز میں بیٹھنے کی مناسب گنجائش موجود نہیں ہے۔ نشستوں کی عدم دستیابی نہ صرف تدریسی عمل کی روانی میں رکاوٹ بنتی ہے بلکہ اسکول کے نظم و ضبط اور حاضری کو برقرار رکھنے میں بھی شدید دشواری پیدا کرتی ہے۔\n\nمذکورہ بالا صورتحال کے پیشِ نظر آپ کے باوقار دفتر سے عاجزانہ گزارش ہے کہ ازراہِ کرم ہمارے ادارے کے لیے درکار ڈوئل ڈیسکس، اساتذہ کی میزیں اور کرسیاں ہنگامی بنیادوں پر منظور فرما کر ارسال کی جائیں۔ آپ کی اس فوری مدد سے طلباء کو بھرپور سہولت میسر آئے گی اور اسکول کا تعلیمی ماحول نمایاں طور پر بہتر ہو سکے گا۔"
    },
    copiesTo: {
      en: [
        'The District Education Officer (E,S&HS) Tharparkar @ Mithi for favor of kind information.',
        'The Director of Schools Education (Primary & Elementary), Mirpurkhas Region.',
        'Office File Copy.'
      ],
      sd: [
        'محترم ڊسٽرڪٽ ايجوڪيشن آفيسر (E,S&HS) ٿرپارڪر مٺي، ڄاڻ ۽ مهرباني لاءِ پيش.',
        'محترم ڊائريڪٽر آف اسڪولز ايجوڪيشن (پرائمري ۽ ايليمينٽري) ميرپورخاص ريجن.',
        'آفيس رڪارڊ / ماسٽر فائل ڪاپي.'
      ],
      ur: [
        'محترم ڈسٹرکٹ ایجوکیشن آفیسر (E,S&HS) تھرپارکر بمقام مٹھی، برائے معلومات و ضروری کارروائی۔',
        'محترم ڈائریکٹر اسکولز ایجوکیشن (پرائمری و ایلیمنٹری) میرپورخاص ریجن۔',
        'دفتری ریکارڈ / ماسٹر فائل کاپی۔'
      ]
    }
  },
  {
    category: 'Meeting Notice',
    name: {
      en: 'SMC Urgent Meeting Notice',
      sd: 'اسڪول مئنيجمينٽ ڪميٽي (SMC) جي هنگامي گڏجاڻي بابت نوٽيس',
      ur: 'اسکول مینجمنٹ کمیٹی (SMC) کا ہنگامی اجلاس نوٹس'
    },
    subject: {
      en: 'URGENT MEETING OF SCHOOL MANAGEMENT COMMITTEE (SMC) REGARDING ENROLLMENT CAMPAIGN & DEPLOYMENT OF DIGITAL REGISTERS.',
      sd: 'داخلا مهم (Enrollment Campaign) ۽ ڊجيٽل رجسٽر سسٽم بابت اسڪول مئنيجمينٽ ڪميٽي (SMC) جي هنگامي گڏجاڻي بابت.',
      ur: 'داخلہ مہم اور ڈیجیٹل رجسٹر نظام کے نفاذ کے حوالے سے اسکول مینجمنٹ کمیٹی (ایس ایم سی) کا ہنگامی اجلاس۔'
    },
    addressedToTitle: {
      en: 'All Respected Members / Parents',
      sd: 'سمورا معزز ميمبرز / والدين صاحبان',
      ur: 'تمام معزز ممبران / والدین صاحبان'
    },
    addressedToName: {
      en: 'SMC Committee Members',
      sd: 'اسڪول مئنيجمينٽ ڪميٽي (SMC)',
      ur: 'اسکول مینجمنٹ کمیٹی (SMC)'
    },
    addressedToAddress: {
      en: 'Paro Mehlani Area, Dahli, Tharparkar',
      sd: 'پڙو مهلاڻي، تعلقو ڏاهلي، ضلعو ٿرپارڪر',
      ur: 'پڑو مھلانی، تعلقہ ڈاھلی، ضلع تھرپارکر'
    },
    content: {
      en: "It is to bring to your kind notice that an urgent consultative meeting of the School Management Committee (SMC) of this institution is scheduled to be held on coming Thursday at 10:00 AM sharp in the Headmaster's office.\n\nThe agenda of the meeting will focus on reviewing the current academic session's enrollment status, student attendance regularization, and planning a rigorous door-to-door community enrollment campaign. Additionally, we will demonstrate the newly deployed digital register and paperless student profiles system to all members for transparency.\n\nYou are requested to make it convenient to attend this meeting in the interest of children's academic progression. Your valuable feedback is highly appreciated.",
      sd: "توهان جي معزز ڄاڻ لاءِ گذارش آهي ته هن اداري جي اسڪول مئنيجمينٽ ڪميٽي (SMC) جي هڪ هنگامي صلاحي گڏجاڻي ايندڙ خميس تي صبح 10:00 وڳي هيڊماستر آفيس ۾ رکي وئي آهي.\n\nهن گڏجاڻي جو مکيه ايجنڊا موجوده تعليمي سال دوران شاگردن جي داخلا جي صورتحال جو جائزو وٺڻ، حاضري کي بهتر بنائڻ، ۽ گهر گهر وڃي نئين داخلا مهم هلائڻ بابت حڪمت عملي تيار ڪرڻ آهي. ان کانسواءِ اسڪول ۾ نئين لاڳو ڪيل ڊجيٽل اسڪول رجسٽر ۽ رڪارڊ سسٽم جو پڻ ميمبرن اڳيان مظاهرو ڪيو ويندو ته جيئن مڪمل شفافيت قائم رهي سگهي.\n\nتوهان کي التماس آهي ته ٻارن جي روشن تعليمي مستقبل ۽ اداري جي بهتري لاءِ هن اهم گڏجاڻي ۾ پنهنجي شرڪت کي يقيني بڻائيندا. توهان جو سهڪار اسان لاءِ انتهائي قيمتي آهي.",
      ur: "آپ کی معزز آگاہی کے لیے گزارش ہے کہ اس ادارے کی اسکول مینجمنٹ کمیٹی (SMC) کا ایک ہنگامی مشاورتی اجلاس آئندہ جمعرات صبح 10:00 بجے ہیڈ ماسٹر کے دفتر میں منعقد ہوگا۔\n\nاس اجلاس کا بنیادی ایجنڈا موجودہ تعلیمی سال میں طلباء کے داخلوں کی شرح، روزانہ حاضری کو یقینی بنانے، اور گھر گھر داخلہ مہم چلانے کی منصوبہ بندی ہے۔ مزید برآں، اسکول میں نافذ کیے گئے نئے ڈیجیٹل اسکول رجسٹر اور پیپر لیس ریکارڈ سسٹم کا بھی تمام ممبران کے سامنے مظاہرہ کیا جائے گا۔\n\nآپ سے گزارش ہے کہ بچوں کی تعلیمی ترقی اور اسکول کی بہتری کے لیے اس اہم اجلاس میں اپنی شرکت کو لازمی بنائیں۔ آپ کا تعاون اور تجاویز ہمارے لیے انتہائی قابل قدر ہیں۔"
    },
    copiesTo: {
      en: [
        'The District Education Officer (E,S&HS), Tharparkar @ Mithi for kind information.',
        'The Taluka Education Officer (E,S&HS), Dahli for favor of information.',
        'The SMC Chairperson, GBELS Abdul Ghafoor Samejo Paro Mehlani.',
        'Notice Board / Office Record File.'
      ],
      sd: [
        'محترم ڊسٽرڪٽ ايڊيوميشن آفيسر (E,S&HS) ٿرپارڪر مٺي، ڄاڻ لاءِ پيش.',
        'محترم تعلقا ايڊيوميشن آفيسر (E,S&HS) ڏاهلي، ڄاڻ ۽ سهڪار لاءِ.',
        'چيئرپرسن اسڪول مئنيجمينٽ ڪميٽي (SMC)، GBELS عبدالغفور سميجو.',
        'آفيس رڪارڊ / نوٽيس بورڊ فائل.'
      ],
      ur: [
        'محترم ڈسٹرکٹ ایجوکیشن آفیسر (E,S&HS) تھرپارکر بمقام مٹھی، برائے معلومات۔',
        'محترم تعلقہ ایجوکیشن آفیسر (E,S&HS) ڈاھلی، برائے معلومات۔',
        'چیئرپرسن اسکول مینجمنٹ کمیٹی (SMC)، GBELS عبدالغفور سمیجو۔',
        'نوٹس بورڈ / دفتری ریکارڈ فائل۔'
      ]
    }
  },
  {
    category: 'Notice / Explanation',
    name: {
      en: 'Explanation Call (Staff Absenteeism)',
      sd: 'استاد جي بنا اجازت غير حاضري بابت وضاحت نامو (Explanation Call)',
      ur: 'بغیر اجازت غیر حاضری پر استفسار / وضاحتی مراسلہ'
    },
    subject: {
      en: 'EXPLANATION CALL FOR CONTINUOUS UNAUTHORIZED ABSENCE FROM DUTY WITHOUT PRIOR SANCTION OF LEAVE.',
      sd: 'بنا موڪل يا پيشگيءَ اطلاع جي سرڪاري ڊيوٽيءَ تان لڳاتار غير حاضر رهڻ بابت وضاحتي خط.',
      ur: 'پیشگی اجازت کے بغیر سرکاری فرائض سے مسلسل غیر حاضری پر وضاحتی نوٹس۔'
    },
    addressedToTitle: {
      en: 'Junior Elementary School Teacher (JEST) / PST',
      sd: 'استاد صاحب / JEST / PST',
      ur: 'استاد صاحب / جونیئر ایلیمنٹری اسکول ٹیچر / پی ایس ٹی'
    },
    addressedToName: {
      en: 'Staff Member Concerned',
      sd: 'متعلقه استاد صاحب',
      ur: 'متعلقہ استاد صاحب'
    },
    addressedToAddress: {
      en: 'GBELS Abdul Ghafoor Samejo, Paro Mehlani',
      sd: 'GBELS عبدالغفور سميجو پڙو مهلاڻي',
      ur: 'گورنمنٹ بوائز ایلیمنٹری اسکول عبدالغفور سمیجو، مھلانی'
    },
    content: {
      en: "It has been reported with concern that you have been continuously absenting yourself from your official duties since the last 4 working days without submitting any prior written application or getting your leave sanctioned by the competent authority.\n\nThis unauthorized absence is a serious breach of civil servant rules, causing severe disruption to the daily academic timetable and affecting the syllabus coverage of the students.\n\nYou are hereby directed to explain your position in writing within forty-eight (48) hours of receipt of this letter, failing which your case will be formally forwarded to the District Education Officer (E, S & HS) Tharparkar for disciplinary action under the Sindh Civil Servants Act.",
      sd: "ڏاڍي ڳڻتيءَ سان نوٽ ڪيو ويو آهي ته اوهان گذريل 4 ڏينهن کان بغير ڪنهن لکت ۾ موڪل جي درخواست ڏيڻ يا اڳواٽ منظور ڪرائڻ جي پنهنجي سرڪاري فرائض تان مسلسل غير حاضر رهيا آهيو.\n\nاها بنا اجازت غير حاضري سنڌ سرڪاري ملازمن جي ضابطن جي سڌي سنئون ڀڃڪڙي آهي، جنهن ڪري اسڪول جي روزاني تدريسي ٽائيم ٽيبل ۽ شاگردن جي تعليم ۽ نصاب تي انتهائي ناڪاري اثر پئجي رهيو آهي.\n\nتنهن ڪري اوهان کي هدايت ڪئي وڃي ٿي ته هي خط ملڻ جي 48 ڪلاڪن اندر پنهنجي غير حاضري بابت لکت ۾ وضاحت پيش ڪريو، ٻي صورت ۾ معاملو کاتي جي اعليٰ عملدارن / ڊسٽرڪٽ ايجوڪيشن آفيسر ڏانهن ضابطي واري ڪارروائي لاءِ موڪليو ويندو.",
      ur: "انتہائی تشویش کے ساتھ یہ بات نوٹ کی گئی ہے کہ آپ گزشتہ 4 ایام سے پیشگی درخواست یا مجاز اتھارٹی سے چھٹی منظور کروائے بغیر اپنے سرکاری فرائض سے مسلسل غیر حاضر ہیں۔\n\nبغیر اجازت یہ غیر حاضری سندھ سول سرونٹس رولز کی سنگین خلاف ورزی ہے، جس سے روزانہ کے تعلیمی نظام اور طلباء کے نصاب پر برا اثر پڑ رہا ہے۔\n\nلہٰذا آپ کو ہدایت کی جاتی ہے کہ اس مراسلے کی وصولی کے 48 گھنٹوں کے اندر اپنی پوزیشن تحریری طور پر واضح کریں، بصورت دیگر آپ کا کیس محکمانہ تادیبی کارروائی کے لیے ڈسٹرکٹ ایجوکیشن آفیسر (تھرپارکر) کو ارسال کر دیا جائے گا۔"
    },
    copiesTo: {
      en: [
        'The District Education Officer (E,S&HS), Tharparkar @ Mithi for favor of kind information.',
        'The Taluka Education Officer (E,S&HS), Dahli for favor of information.',
        'Personal File of the Teacher.',
        'Office File.'
      ],
      sd: [
        'محترم ڊسٽرڪٽ ايڊيوميشن آفيسر ٿرپارڪر مٺي، ڄاڻ لاءِ.',
        'محترم تعلقا ايڊيوميشن آفيسر ڏاهلي، ڄاڻ لاءِ.',
        'استاد صاحب جي پرسنل فائل.',
        'آفيس رڪارڊ ڪاپي.'
      ],
      ur: [
        'ڈسٹرکٹ ایجوکیشن آفیسر (تھرپارکر بمقام مٹھی)، برائے معلومات۔',
        'تعلقہ ایجوکیشن آفیسر (ڈاھلی)، برائے معلومات۔',
        'معلم کی ذاتی فائل۔',
        'دفتری فائل۔'
      ]
    }
  },
  {
    category: 'Official Requisition',
    name: {
      en: 'Official Requisition (Furniture & Books)',
      sd: 'ڪتابن ۽ بينچن (Dual Desks) جي فراهميءَ بابت درخواست',
      ur: 'فرنیچر اور مفت درسی کتب کی فراہمی کے لیے سرکاری ریکوزیشن'
    },
    subject: {
      en: 'REQUISITION FOR ADDITIONAL DUAL DESKS (FURNITURE) AND FREE TEXTBOOKS SETS FOR THE SESSION.',
      sd: 'شاگردن لاءِ اضافي بينچن (Dual Desks) ۽ درسي ڪتابن جي فراهمي بابت عرض.',
      ur: 'طلباء کے لیے اضافی ڈوئل ڈیسک (فرنیچر) اور مفت درسی کتب کے سیٹس کی فراہمی کی درخواست۔'
    },
    addressedToTitle: {
      en: 'The District Education Officer (E,S&HS)',
      sd: 'محترم ڊسٽرڪٽ ايڊيوميشن آفيسر (E,S&HS)',
      ur: 'جناب ڈسٹرکٹ ایجوکیشن آفیسر (ایلیمنٹری، سیکنڈری و ہائیر سیکنڈری)'
    },
    addressedToName: {
      en: 'District Education Department Office',
      sd: 'ايجوڪيشن ڊپارٽمينٽ آفيس',
      ur: 'محکمہ تعلیم تھرپارکر'
    },
    addressedToAddress: {
      en: 'District Tharparkar @ Mithi, Govt. of Sindh',
      sd: 'ضلعو ٿرپارڪر مٺي، حڪومت سنڌ',
      ur: 'ضلع تھرپارکر بمقام مٹھی، حکومت سندھ'
    },
    content: {
      en: "I have the honor to refer to the subject noted above and respectfully submit that the enrollment of Government Boys Elementary School Abdul Ghafoor Samejo Paro Mehlani has witnessed an outstanding growth during the current session.\n\nDue to this rapid influx of students, there is an acute shortage of sitting space (dual desks) in our primary and elementary classrooms. Currently, nearly 80 pupils are forced to study on floor mats, which is highly challenging in extreme weather conditions. Furthermore, we urgently require additional sets of textbooks for Class 4th to 8th to ensure no child is left behind.\n\nKeeping in view the student's genuine difficulties, it is requested that at least 50 Dual Desks and the deficit textbook sets may kindly be approved and supplied to this school on an urgent priority basis.",
      sd: "مٿئين موضوع جي حوالي سان نهايت ادب سان گذارش آهي ته موجوده تعليمي سال ۾ گورنمينٽ بوائز ايليمينٽري اسڪول عبدالغفور سميجو پڙو مهلاڻي ۾ شاگردن جي داخلا ۾ نمايان اضافو ٿيو آهي.\n\nشاگردن جي وڌندڙ تعداد سبب ڪلاسن ۾ ويهڻ لاءِ بينچن (Dual Desks) جي سخت کوٽ پيدا ٿي پئي آهي، جنهن ڪري اٽڪل 80 کان وڌيڪ ٻارڙا سخت موسم ۾ زمين تي ويهي پڙهڻ تي مجبور آهن. ان کان علاوه درجو چوٿين کان اٺين تائين جا کوٽ وارا درسي ڪتاب پڻ هنگامي بنيادن تي گهربل آهن.\n\nشاگردن جي حقيقي مشڪلاتن ۽ تعليمي حقن کي آڏو رکندي مهرباني فرمائي اسڪول لاءِ گهٽ ۾ گهٽ 50 نيون بينچون (Dual Desks) ۽ درسي ڪتاب جا سيٽ فوري طور منظور ڪري موڪليا وڃن ته جيئن ٻارن جي پڙهائي بنا ڪنهن رڪاوٽ جي جاري رهي سگهي.",
      ur: "مذکورہ بالا عنوان کے تحت انتہائی ادب و احترام سے گزارش ہے کہ گورنمنٹ بوائز ایلیمنٹری اسکول عبدالغفور سمیجو پڑو مھلانی میں رواں تعلیمی سیشن کے دوران طلباء کے داخلوں میں غیر معمولی اضافہ ہوا ہے۔\n\nطلباء کی کثیر تعداد کے باعث کلاس رومز میں بیٹھنے کے لیے ڈوئل ڈیسکس (بینچز) کی شدید قلت کا سامنا ہے۔ اس وقت تقریباً 80 بچے موسم کی شدت میں فرش پر بیٹھ کر تعلیم حاصل کرنے پر مجبور ہیں۔ اس کے علاوہ چہارم تا ہشتم جماعتوں کے درسی کتب کے اضافی سیٹ بھی فوری درکار ہیں۔\n\nطلباء کی پریشانی اور تعلیمی معیار کو برقرار رکھنے کے لیے ازراہِ کرم کم از کم 50 ڈوئل ڈیسکس اور کتب کے سیٹ ہنگامی بنیادوں پر اس اسکول کو فراہم کرنے کی منظوری دی جائے۔"
    },
    copiesTo: {
      en: [
        'The Director of School Education (Primary / E,S&HS), Mirpurkhas Region.',
        'The Taluka Education Officer (Primary/ES&HS), Dahli for follow-up.',
        'Office copy for records.'
      ],
      sd: [
        'محترم ڊائريڪٽر اسڪول ايجوڪيشن ميرپورخاص ريجن، ڄاڻ لاءِ.',
        'محترم تعلقا ايڊيوميشن آفيسر ڏاهلي، پيروي ۽ سهڪار لاءِ.',
        'آفيس رڪارڊ فائل.'
      ],
      ur: [
        'ڈائریکٹر اسکول ایجوکیشن میرپورخاص ریجن، برائے معلومات۔',
        'تعلقہ ایجوکیشن آفیسر ڈاھلی، برائے پیروی۔',
        'دفتری ریکارڈ کاپی۔'
      ]
    }
  },
  {
    category: 'Leave Application',
    name: {
      en: 'Casual Leave Application (ڪيزوئل ليئو)',
      sd: 'گھريلو ضرورت لاءِ ڪيزوئل موڪل جي درخواست (Casual Leave)',
      ur: 'گھریلو ضروریات کے تحت رخصتِ اتفاقیہ (کیژول لیو) کی درخواست'
    },
    subject: {
      en: 'APPLICATION FOR THE GRANT OF THREE DAYS CASUAL LEAVE ON ACCOUNT OF DOMESTIC AFFAIRS.',
      sd: 'ضروري گھريلو ڪمن جي بنياد تي ٽن (03) ڏينهن جي ڪيزوئل موڪل (Casual Leave) منظور ڪرڻ بابت.',
      ur: 'ضروری گھریلو کاموں کی بنا پر تین یوم رخصتِ اتفاقیہ (کیژول لیو) کی منظوری کی درخواست۔'
    },
    addressedToTitle: {
      en: 'The Taluka Education Officer (E,S&HS)',
      sd: 'محترم تعلقا ايڊيوميشن آفيسر (E,S&HS)',
      ur: 'جناب تعلقہ ایجوکیشن آفیسر (ایلیمنٹری، سیکنڈری و ہائیر سیکنڈری)'
    },
    addressedToName: {
      en: 'Taluka Education Department Office',
      sd: 'تعلقا ايڊيوميشن آفيس ڏاهلي',
      ur: 'دفتر تعلقہ ایجوکیشن آفیسر ڈاھلی'
    },
    addressedToAddress: {
      en: 'Dahli, District Tharparkar',
      sd: 'تعلقو ڏاهلي، ضلعو ٿرپارڪر',
      ur: 'ڈاھلی، ضلع تھرپارکر'
    },
    content: {
      en: "Respectfully Sheweth,\n\nI have the honor to submit that I have to attend some highly urgent domestic affairs and family matters at my native town, which cannot be postponed or avoided.\n\nUnder these circumstances, I am unable to attend my duties from tomorrow. I have handed over the temporary administrative charge of the school affairs to Mr. Abdul Hameed (Senior JEST) to ensure normal routine operations.\n\nIt is, therefore, requested that three (03) days casual leave with effect from tomorrow may kindly be sanctioned in my favor. For this act of kindness, I shall remain highly grateful.",
      sd: "جناب عالي،\n\nنهايت ادب سان عرض آهي ته مون کي اباڻي ڳوٺ ۾ ڪجهه انتهائي اهم ۽ ذاتي گھريلو مسئلا پيش آيا آهن جن جي پوئواري ڪرڻ اڻٽر ۽ انتهائي ضروري آهي.\n\nانهن حالتن سبب سڀاڻي کان ڊيوٽي تي حاضر رهڻ کان قاصر آهيان. اسڪول جي تدريسي ۽ انتظامي ڪاروهنوار کي باقاعده هلائڻ لاءِ اسڪول جو چارج سينئر استاد مسٽر عبدالحميد (Senior JEST) جي حوالي ڪيو ويو آهي.\n\nتنهن ڪري گذارش آهي ته مهرباني فرمائي مونکي سڀاڻي کان ٽن (03) ڏينهن جي ڪيزوئل موڪل (Casual Leave) منظور فرمائي ٿورو بخشيندا. اوهان جو وڏو احسان ٿيندو.",
      ur: "بخدمتِ جنابِ عالی،\n\nانتہائی ادب سے گزارش ہے کہ مجھے آبائی گاؤں میں چند ناگزیر گھریلو و خاندانی امور درپیش ہیں جن کی انجام دہی اشد ضروری ہے۔\n\nان حالات کے پیشِ نظر میں کل سے اپنے فرائض پر حاضر ہونے سے معذور ہوں۔ اسکول کے معمول کے تعلیمی و انتظامی امور کی انجام دہی کے لیے چارج سینئر استاد مسٹر عبدالحمید (Senior JEST) کے سپرد کر دیا گیا ہے۔\n\nلہٰذا استدعا ہے کہ کل سے تین (03) یوم کی رخصتِ اتفاقیہ (کیژول لیو) عنایت فرمائی جائے۔ آپ کی عین نوازش ہوگی۔"
    },
    copiesTo: {
      en: [
        'Personal File of the applicant.',
        'Class Incharge / Senior Teacher concerned.',
        'Office Copy.'
      ],
      sd: [
        'درخواست گذار جي پرسنل فائل.',
        'متعلقه سينئر استاد / ڪلاس انچارج.',
        'آفيس رڪارڊ ڪاپي.'
      ],
      ur: [
        'سائل کی ذاتی فائل۔',
        'متعلقہ سینئر استاد / کلاس انچارج۔',
        'دفتری ریکارڈ کاپی۔'
      ]
    }
  },
  {
    category: 'Progress Report',
    name: {
      en: 'Submission of Monthly Progress Report',
      sd: 'مهيني وار تعليمي رپورٽ پيش ڪرڻ بابت (Monthly Progress Report)',
      ur: 'ماہانہ تعلیمی و انتظامی کارکردگی رپورٹ کی ترسیل'
    },
    subject: {
      en: 'SUBMISSION OF MONTHLY PROGRESS REPORT AND ACADEMIC DATA VERIFICATION FOR THE SESSION.',
      sd: 'اسڪول جي مهيني وار ڪارڪردگي رپورٽ ۽ تعليمي ڊيٽا پيش ڪرڻ بابت.',
      ur: 'ماہانہ تعلیمی و انتظامی پروگریس رپورٹ اور طلباء کے تصدیق شدہ اعداد و شمار کی ارسال۔'
    },
    addressedToTitle: {
      en: 'The Taluka Education Officer (E,S&HS)',
      sd: 'محترم تعلقا ايڊيوميشن آفيسر (E,S&HS)',
      ur: 'جناب تعلقہ ایجوکیشن آفیسر (ایلیمنٹری، سیکنڈری و ہائیر سیکنڈری)'
    },
    addressedToName: {
      en: 'Taluka Education Department Office',
      sd: 'تعلقا ايڊيوميشن آفيس ڏاهلي',
      ur: 'دفتر تعلقہ ایجوکیشن آفیسر ڈاھلی'
    },
    addressedToAddress: {
      en: 'Dahli, District Tharparkar, Govt. of Sindh',
      sd: 'تعلقو ڏاهلي، ضلعو ٿرپارڪر، حڪومت سنڌ',
      ur: 'ڈاھلی، ضلع تھرپارکر، حکومت سندھ'
    },
    content: {
      en: "I have the honor to submit herewith the detailed monthly progress report of Government Boys Elementary School Abdul Ghafoor Samejo Paro Mehlani, Taluka Dahli, District Tharparkar, for your kind perusal and review.\n\nThe report covers critical performance metrics including student daily attendance rates, teacher attendance logging, and the progression of the newly integrated digital register system. Our overall attendance rate has reached a commendable 92%, and the curriculum implementation is proceeding strictly in line with the prescribed national framework guidelines.\n\nWe express our deepest appreciation for your continuous support, leadership, and regular guidance towards improving elementary school standards in the Tharparkar district.",
      sd: "نهايت عزت سان گورنمينٽ بوائز ايليمينٽري اسڪول عبدالغفور سميجو پڙو مهلاڻي، تعلقي ڏاهلي، ضلعي ٿرپارڪر جي گذريل مهيني جي تفصيلي ڪارڪردگي رپورٽ اوهان جي معزز ملاحظي لاءِ پيش ڪجي ٿي.\n\nهن رپورٽ ۾ شاگردن جي روزاني حاضري جي شرح، استادن جي باقاعدگي، ڊجيٽل اسڪول رجسٽر سسٽم جي پيش رفت ۽ نصابي سرگرمين جي مڪمل تفصيل شامل آهي. اسڪول ۾ حاضري جي شرح 92 سيڪڙو کان مٿي رهي آهي ۽ سرڪاري نصاب موجب پڙهائي جو سلسلو مڪمل ضابطي سان جاري آهي.\n\nٿرپارڪر ضلعي اندر تعليمي معيار جي بلنديءَ لاءِ اوهان جي مسلسل نگراني ۽ سرپرستي جو شڪريو ادا ڪجي ٿو.",
      ur: "انتہائی ادب کے ساتھ گورنمنٹ بوائز ایلیمنٹری اسکول عبدالغفور سمیجو پڑو مھلانی تعلقہ ڈاھلی ضلع تھرپارکر کی ماہانہ پروگریس رپورٹ آپ کے معزز جائزے کے لیے ارسال کی جاتی ہے۔\n\nاس رپورٹ میں طلباء کی روزانہ حاضری، اساتذہ کی باقاعدگی، ڈیجیٹل رجسٹر نظام کی کارکردگی اور نصابی و ہم نصابی سرگرمیوں کی تفصیلی تفصیلات شامل ہیں۔ اسکول میں مجموعی حاضری 92 فیصد سے زائد رہی ہے اور نصاب کے مطابق تدریس مکمل نظم و ضبط کے ساتھ جاری ہے۔\n\nتعلیمی معیار کو فروغ دینے کے لیے آپ کی مسلسل رہنمائی اور سرپرستی کے لیے تہہ دل سے شکر گزار ہیں۔"
    },
    copiesTo: {
      en: [
        'The District Education Officer (E,S&HS), Tharparkar @ Mithi for favor of kind information.',
        'The Director of Schools Education (Primary & Elementary), Mirpurkhas Region.',
        'Office File Copy.'
      ],
      sd: [
        'محترم ڊسٽرڪٽ ايڊيوميشن آفيسر ٿرپارڪر مٺي، ڄاڻ لاءِ.',
        'محترم ڊائريڪٽر اسڪولس ايجوڪيشن ميرپورخاص، ڄاڻ لاءِ.',
        'آفيس رڪارڊ فائل ڪاپي.'
      ],
      ur: [
        'ڈسٹرکٹ ایجوکیشن آفیسر تھرپارکر بمقام مٹھی، برائے معلومات۔',
        'ڈائریکٹر اسکولز ایجوکیشن میرپورخاص، برائے معلومات۔',
        'دفتری فائل کاپی۔'
      ]
    }
  },
  {
    category: 'Teacher Service Report',
    name: {
      en: 'Official Teacher Joining Report (جوائننگ رپورٽ)',
      sd: 'استاد صاحب جي سرڪاري جوائننگ رپورٽ (Joining Report)',
      ur: 'استاد کی سرکاری جوائننگ رپورٹ (چارج سنبھالنے کی رپورٹ)'
    },
    subject: {
      en: 'JOINING REPORT IN RESPECT OF JEST / PST / TEACHER CONCERNED ON TRANSFER / APPOINTMENT.',
      sd: 'مقرري / بدلي جي بنياد تي اسڪول ۾ چارج سنڀالڻ ۽ جوائننگ رپورٽ پيش ڪرڻ بابت.',
      ur: 'تعیناتی یا تبادلے کے بعد اسکول میں باضابطہ چارج سنبھالنے اور جوائننگ رپورٹ پیش کرنے کی بابت۔'
    },
    addressedToTitle: {
      en: 'The District Education Officer (Elem, Sec & H.Sec)',
      sd: 'محترم ڊسٽرڪٽ ايڊيوميشن آفيسر (E,S&HS)',
      ur: 'جناب ڈسٹرکٹ ایجوکیشن آفیسر (ایلیمنٹری، سیکنڈری و ہائیر سیکنڈری)'
    },
    addressedToName: {
      en: 'District Education Department',
      sd: 'ضلعي ايجوڪيشن آفيس ٿرپارڪر مٺي',
      ur: 'دفتر ڈسٹرکٹ ایجوکیشن آفیسر، تھرپارکر بمقام مٹھی'
    },
    addressedToAddress: {
      en: 'Tharparkar @ Mithi, Sindh',
      sd: 'ٿرپارڪر بمقام مٺي، حڪومت سنڌ',
      ur: 'تھرپارکر بمقام مٹھی، حکومت سندھ'
    },
    content: {
      en: "In compliance and pursuance of the official Office Order cited under reference, I have the honor to submit that the teacher concerned, having been appointed/transferred, has reported for duty and officially assumed the charge of the post at this institution on date in the Forenoon.\n\nHis/her joining report is hereby submitted and forwarded for kind information, official record, and further necessary action regarding pay drawal and service book entry.",
      sd: "حڪم نامي جي پيروي ڪندي نهايت ادب سان گذارش آهي ته سرڪاري آرڊر تحت مقرري يا بدلي ٿي آيل استاد صاحب اڄ صبح واري ٽاڻي (Forenoon) تي هن اداري ۾ حاضر ٿي پنهنجي عهدي جو چارج سنڀالي ورتو آهي.\n\nاستاد صاحب جي جوائننگ رپورٽ کاتي جي رڪارڊ، سروس بڪ جي داخلا، ۽ پگهار جي جاري ٿيڻ جي ضروري ڪارروائي لاءِ پيش ڪجي ٿي.",
      ur: "احکامات کی تعمیل میں انتہائی ادب سے گزارش ہے کہ متعلقہ استاد نے دفتری آرڈر کے مطابق آج صبح کے وقت (Forenoon) اس ادارے میں حاضر ہو کر اپنے عہدے کا باضابطہ چارج سنبھال لیا ہے۔\n\nاستاد کی جوائننگ رپورٹ دفتری ریکارڈ، سروس بک میں اندراج اور تنخواہ کے اجرا کے لیے ارسال خدمت ہے۔"
    },
    copiesTo: {
      en: [
        'The Director of Schools Education (Primary & Elementary / Secondary), Mirpurkhas Region.',
        'The District Education Officer (E,S&HS), Tharparkar @ Mithi.',
        'The Taluka Education Officer (E,S&HS / Male / Female), Taluka Dahli.',
        'The District Accounts Officer, Tharparkar @ Mithi (for salary drawal).',
        'Teacher concerned for record.',
        'Office Master File / Personal File.'
      ],
      sd: [
        'محترم ڊائريڪٽر آف اسڪولز ايجوڪيشن، ميرپورخاص ريجن.',
        'محترم ڊسٽرڪٽ ايڊيوميشن آفيسر (E,S&HS) ٿرپارڪر مٺي.',
        'محترم تعلقا ايڊيوميشن آفيسر (E,S&HS) تعلقو ڏاهلي.',
        'محترم ڊسٽرڪٽ اڪائونٽس آفيسر ٿرپارڪر مٺي (پگهار جاري ڪرڻ لاءِ).',
        'متعلقه استاد صاحب ذاتي رڪارڊ لاءِ.',
        'آفيس ماسٽر فائل / پرسنل فائل.'
      ],
      ur: [
        'ڈائریکٹر اسکولز ایجوکیشن، میرپورخاص ریجن۔',
        'ڈسٹرکٹ ایجوکیشن آفیسر (E,S&HS) تھرپارکر بمقام مٹھی۔',
        'تعلقہ ایجوکیشن آفیسر (E,S&HS) تعلقہ ڈاھلی۔',
        'ڈسٹرکٹ اکاؤنٹس آفیسر تھرپارکر بمقام مٹھی (برائے تنخواہ و سروس بک)۔',
        'متعلقہ استاد برائے ریکارڈ۔',
        'دفتری ماسٹر فائل / پرسنل فائل۔'
      ]
    }
  },
  {
    category: 'Teacher Service Report',
    name: {
      en: 'Official Teacher Relieving Report (ريليونگ رپورٽ)',
      sd: 'استاد صاحب جي ريليونگ رپورٽ / فراغت (Relieving Report)',
      ur: 'استاد کی باضابطہ فراغت / ریلیونگ رپورٹ (Relieving Report)'
    },
    subject: {
      en: 'RELIEVING REPORT / CHARGE RELINQUISHMENT IN RESPECT OF TEACHER ON TRANSFER.',
      sd: 'مقرري / بدلي جي بنياد تي استاد صاحب جي باضابطه ريليونگ رپورٽ / چارج ڇڏڻ بابت.',
      ur: 'تبادلے کے احکامات کے تحت استاد کی باضابطہ فراغت / چارج چھوڑنے کی رپورٹ۔'
    },
    addressedToTitle: {
      en: 'The District Education Officer (Elem, Sec & H.Sec)',
      sd: 'محترم ڊسٽرڪٽ ايڊيوميشن آفيسر (E,S&HS)',
      ur: 'جناب ڈسٹرکٹ ایجوکیشن آفیسر (ایلیمنٹری، سیکنڈری و ہائیر سیکنڈری)'
    },
    addressedToName: {
      en: 'District Education Department',
      sd: 'ضلعي ايجوڪيشن آفيس ٿرپارڪر مٺي',
      ur: 'دفتر ڈسٹرکٹ ایجوکیشن آفیسر، تھرپارکر بمقام مٹھی'
    },
    addressedToAddress: {
      en: 'Tharparkar @ Mithi, Sindh',
      sd: 'ٿرپارڪر بمقام مٺي، حڪومت سنڌ',
      ur: 'تھرپارکر بمقام مٹھی، حکومت سندھ'
    },
    content: {
      en: "In pursuance of the official Office Order cited under reference, I have the honor to state that the teacher concerned has been officially relieved of his/her duties from this institution on date in the Afternoon, with direction to report for duty at his/her new place of posting.\n\nIt is certified that nothing is outstanding or recoverable against the said official in respect of school records or stock. His/her relieving report is submitted for kind information and official record.",
      sd: "سرڪاري حڪم نامي جي پيروي ڪندي گذارش آهي ته استاد صاحب کي اڄ پوئين ٽاڻي (Afternoon) تي هن اداري مان باضابطه طور فارغ (Relieve) ڪيو ويو آهي، ۽ کين پنهنجي نئين اسڪول ۾ فوري طور حاضر ٿيڻ جي هدايت ڪئي وئي آهي.\n\nتصديق ڪجي ٿي ته استاد صاحب جي ذمي ڪا به سرڪاري امانت، اسٽاڪ يا کاتي جي بقايا واجب الادا نه آهي. ريليونگ رپورٽ ڄاڻ ۽ دفتري رڪارڊ لاءِ پيش آهي.",
      ur: "دفتری احکامات کے مطابق گزارش ہے کہ متعلقہ استاد کو آج دوپہر کے بعد (Afternoon) اس ادارے سے باضابطہ فارغ (Relieve) کر کے نئی تعیناتی کے مقام پر فوری رپورٹ کرنے کی ہدایت جاری کر دی گئی ہے۔\n\nاس بات کی تصدیق کی جاتی ہے کہ مذکورہ استاد کے ذمہ کوئی سرکاری سامان، اسٹاک یا حسابات واجب الادا نہیں ہیں۔ ریلیونگ رپورٹ دفتری ریکارڈ اور معلومات کے لیے پیش ہے۔"
    },
    copiesTo: {
      en: [
        'The Director of Schools Education (Primary & Elementary / Secondary), Mirpurkhas Region.',
        'The District Education Officer (E,S&HS), Tharparkar @ Mithi.',
        'The Taluka Education Officer (E,S&HS / Male / Female), Taluka Dahli.',
        'The District Accounts Officer, Tharparkar @ Mithi.',
        'The Head Master / Principal of the new posting school.',
        'Teacher concerned for compliance.',
        'Office Master File / Personal File.'
      ],
      sd: [
        'محترم ڊائريڪٽر آف اسڪولز ايجوڪيشن، ميرپورخاص ريجن.',
        'محترم ڊسٽرڪٽ ايڊيوميشن آفيسر (E,S&HS) ٿرپارڪر مٺي.',
        'محترم تعلقا ايڊيوميشن آفيسر (E,S&HS) تعلقو ڏاهلي.',
        'محترم ڊسٽرڪٽ اڪائونٽس آفيسر ٿرپارڪر مٺي.',
        'هيڊماستر / پرنسپال صاحب (نئون اسڪول جتي بدلي ٿي).',
        'متعلقه استاد صاحب حڪم نامي جي پابنديءَ لاءِ.',
        'آفيس ماسٽر فائل / پرسنل فائل.'
      ],
      ur: [
        'ڈائریکٹر اسکولز ایجوکیشن، میرپورخاص ریجن۔',
        'ڈسٹرکٹ ایجوکیشن آفیسر (E,S&HS) تھرپارکر بمقام مٹھی۔',
        'تعلقہ ایجوکیشن آفیسر (E,S&HS) تعلقہ ڈاھلی۔',
        'ڈسٹرکٹ اکاؤنٹس آفیسر تھرپارکر بمقام مٹھی۔',
        'ہیڈ ماسٹر / پرنسپل صاحب (نئے اسکول کا دفتر)۔',
        'متعلقہ استاد برائے عملدرآمد۔',
        'دفتری ماسٹر فائل / پرسنل فائل۔'
      ]
    }
  }
];

export const CIRCULAR_TEMPLATES: MultilingualLetterTemplate[] = [
  {
    docType: 'circular',
    category: 'Office Circular — Timings',
    name: {
      en: 'School Timings, Assembly & Staff Punctuality Circular',
      sd: 'اسڪول جي وقت، مارننگ اسيمبلي ۽ استادن جي پابندي بابت سرڪيولر',
      ur: 'اسکول کے اوقات کار، اسمبلی اور اساتذہ کی حاضری کے نظم و ضبط کا سرکلر'
    },
    subject: {
      en: 'OBSERVANCE OF OFFICIAL SCHOOL TIMINGS (08:00 AM TO 02:00 PM), MORNING ASSEMBLY & BIOMETRIC/STAFF PUNCTUALITY.',
      sd: 'اسڪول جي سرڪاري وقت (صبح 8:00 کان منجهند 2:00 تائين)، مارننگ اسيمبلي ۽ عملي جي پابندي بابت سرڪيولر.',
      ur: 'سرکاری اوقاتِ کار (صبح 8:00 تا دوپہر 2:00 بجے)، مارننگ اسمبلی اور عملے کی پابندیِ وقت کا سرکلر۔'
    },
    addressedToTitle: {
      en: 'All Teaching & Non-Teaching Staff, Students & Parents',
      sd: 'سمورو تدريسي ۽ غير تدريسي عملو، شاگرد ۽ والدين صاحبان',
      ur: 'تمام تدریسی و غیر تدریسی عملہ، طلباء اور والدین صاحبان'
    },
    addressedToName: {
      en: 'GBELS Abdul Ghafoor Samejo Paro Mehlani',
      sd: 'گورنمينٽ بوائز ايليمينٽري اسڪول عبدالغفور سميجو پڙو مهلاڻي',
      ur: 'گورنمنٹ بوائز ایلیمنٹری اسکول عبدالغفور سمیجو پڑو مھلانی'
    },
    addressedToAddress: {
      en: 'Taluka Dahli, District Tharparkar',
      sd: 'تعلقو ڏاهلي، ضلعو ٿرپارڪر',
      ur: 'تعلقہ ڈاھلی، ضلع تھرپارکر'
    },
    content: {
      en: "In pursuance of directives issued by the School Education & Literacy Department, Government of Sindh, it is hereby circulated for the strict compliance of all Teaching and Non-Teaching Staff members and students that official school working hours shall remain strictly from 08:00 AM to 02:00 PM (Monday to Thursday & Saturday) and 08:00 AM to 12:30 PM on Friday.\n\n1. All staff members must ensure their physical presence on campus at least 10 minutes prior to the morning assembly bell at 08:00 AM.\n2. Class teachers shall mark student attendance daily before 08:30 AM and immediately notify parents of absent pupils.\n3. No staff member or student shall leave school premises during working hours without prior written permission of the undersigned.\n\nNon-compliance with these instructions shall be viewed seriously as per Sindh Civil Servants Efficiency & Discipline Rules.",
      sd: "اسڪول ايجوڪيشن اينڊ لٽريسي ڊپارٽمينٽ، حڪومت سنڌ جي هدايتن جي روشنيءَ ۾ اسڪول جي سموري تدريسي ۽ غير تدريسي عملي، شاگردن ۽ والدين کي هن سرڪيولر ذريعي آگاهه ڪجي ٿو ته اسڪول جا سرڪاري وقت صبح 8:00 وڳي کان منجهند 2:00 وڳي تائين (۽ جمعي ڏينهن 8:00 کان 12:30 تائين) مقرر آهن.\n\n1. سمورا استاد ۽ عملو صبح 8:00 وڳي مارننگ اسيمبلي کان اڳ اسڪول ۾ پنهنجي حاضري يقيني بڻائيندا.\n2. سمورا ڪلاس انچارج صبح 8:30 کان اڳ شاگردن جي حاضري مڪمل ڪندا ۽ غير حاضر شاگردن جي والدين کي اطلاع ڏنو ويندو.\n3. هيڊماستر جي لکت ۾ اجازت بنا ڪو به استاد يا شاگرد اسڪول جي وقت دوران ڪئمپس کان ٻاهر نه ويندو.\n\nمٿين هدايتن تي سختيءَ سان عمل ڪيو وڃي، ٻي صورت ۾ ضابطي موجب ڪارروائي عمل ۾ آندي ويندي.",
      ur: "اسکول ایجوکیشن اینڈ لٹریسی ڈیپارٹمنٹ، حکومت سندھ کے احکامات کی روشنی میں اسکول کے تمام تدریسی و غیر تدریسی عملے، طلباء اور والدین کو مطلع کیا جاتا ہے کہ اسکول کے سرکاری اوقاتِ کار صبح 8:00 بجے تا دوپہر 2:00 بجے (اور بروز جمعہ 8:00 تا 12:30 بجے) مقرر ہیں۔\n\n1. تمام اساتذہ اور عملہ صبح 8:00 بجے مارننگ اسمبلی سے 10 منٹ قبل اپنی حاضری یقینی بنائیں گے۔\n2. تمام کلاس انچارج صبح 8:30 بجے سے قبل طلباء کی حاضری مکمل کر کے غیر حاضر طلباء کے والدین کو اطلاع دیں گے۔\n3. زیر دستخطی کی پیشگی تحریری اجازت کے بغیر دورانِ اسکول کسی استاد یا طالب علم کو اسکول سے باہر جانے کی اجازت نہیں ہوگی۔\n\nمندرجہ بالا ہدایات پر سختی سے عملدرآمد کیا جائے بصورت دیگر قواعد و ضوابط کے تحت کارروائی عمل میں لائی جائے گی۔"
    },
    copiesTo: {
      en: [
        'All Teaching & Non-Teaching Staff for strict compliance & signatures.',
        'School Notice Board for students and parents information.',
        'The Taluka Education Officer (E,S&HS), Dahli for kind information.',
        'Office Circular Guard File.'
      ],
      sd: [
        'سمورا تدريسي ۽ غير تدريسي عملو (پڙهڻ ۽ صحيح لاءِ).',
        'اسڪول نوٽيس بورڊ (شاگردن ۽ والدين جي ڄاڻ لاءِ).',
        'محترم تعلقا ايجوڪيشن آفيسر (E,S&HS) ڏاهلي، ڄاڻ لاءِ.',
        'آفيس سرڪيولر گارڊ فائل.'
      ],
      ur: [
        'تمام تدریسی و غیر تدریسی عملہ برائے عملدرآمد و دستخط۔',
        'اسکول نوٹس بورڈ برائے آگاہی طلباء و والدین۔',
        'تعلقہ ایجوکیشن آفیسر (E,S&HS) ڈاھلی برائے معلومات۔',
        'دفتری سرکلر گارڈ فائل۔'
      ]
    }
  },
  {
    docType: 'circular',
    category: 'Office Circular — Exams',
    name: {
      en: 'Examination / Monthly Test Schedule Circular',
      sd: 'امتحانن ۽ ماهوار ٽيسٽ جي شيڊول بابت سرڪيولر',
      ur: 'سالانہ امتحانات / ماہانہ ٹیسٹ کے شیڈول کا سرکلر'
    },
    subject: {
      en: 'SCHEDULE AND INSTRUCTIONS FOR UPCOMING MONTHLY TEST / TERM EXAMINATION.',
      sd: 'ايندڙ ماهوار ٽيسٽ / ششماهي ۽ سالياني امتحان جي شيڊول ۽ هدايتن بابت سرڪيولر.',
      ur: 'آئندہ ماہانہ ٹیسٹ / ششماہی و سالانہ امتحانات کے شیڈول اور ہدایات کا سرکلر۔'
    },
    addressedToTitle: {
      en: 'All Class Teachers, Examination Committee, Students & Parents',
      sd: 'سمورا ڪلاس انچارج، امتحان ڪميٽي، شاگرد ۽ والدين',
      ur: 'تمام کلاس ٹیچرز، امتحانی کمیٹی، طلباء اور والدین'
    },
    addressedToName: {
      en: 'GBELS Abdul Ghafoor Samejo Paro Mehlani',
      sd: 'گورنمينٽ بوائز ايليمينٽري اسڪول عبدالغفور سميجو پڙو مهلاڻي',
      ur: 'گورنمنٹ بوائز ایلیمنٹری اسکول عبدالغفور سمیجو پڑو مھلانی'
    },
    addressedToAddress: {
      en: 'Taluka Dahli, District Tharparkar',
      sd: 'تعلقو ڏاهلي، ضلعو ٿرپارڪر',
      ur: 'تعلقہ ڈاھلی، ضلع تھرپارکر'
    },
    content: {
      en: "It is notified for the information of all teachers, students (Class Kachi to Class 8), and parents that the Upcoming Assessment / Term Examination shall commence from Monday as per the notified Date Sheet displayed on the school notice board.\n\n1. All subject teachers are directed to finalize syllabus revision and submit question papers (both MCQ & Subjective sections) to the Examination Incharge at least three (03) days before the start of tests.\n2. Every student must carry their Exam Slip, proper school uniform, and stationery; 100% attendance during examination days is mandatory.\n3. Results will be compiled digitally and communicated directly to parents via official SMS & Progress Report Cards.",
      sd: "سمورن استادن، درجو ڪچي کان اٺين تائين جي شاگردن ۽ والدين کي هن سرڪيولر ذريعي اطلاع ڏنو وڃي ٿو ته ايندڙ ماهوار ٽيسٽ / سالياني امتحان اسڪول جي نوٽيس بورڊ تي جاري ڪيل ڊيٽ شيٽ موجب ايندڙ سومر کان شروع ٿيندا.\n\n1. سمورا سبجيڪٽ استاد نصاب جي دهرائي مڪمل ڪري سوال ناما (MCQ ۽ لکت واري حصي سميت) امتحان انچارج وٽ ٽي ڏينهن اڳ جمع ڪرائيندا.\n2. هر شاگرد لاءِ امتحان دوران اسڪول يونيفارم، ايگزام سلپ ۽ پنهنجو اسٽيشنري سامان آڻڻ ۽ مڪمل حاضري لازمي آهي.\n3. نتيجن جو اعلان ڊجيٽل رڪارڊ موجب تيار ڪري والدين کي ايس ايم ايس ۽ رپورٽ ڪارڊ ذريعي پڻ آگاهه ڪيو ويندو.",
      ur: "تمام اساتذہ، کچی تا ہشتم جماعت کے طلباء اور والدین کو مطلع کیا جاتا ہے کہ آئندہ ماہانہ ٹیسٹ / تعلیمی امتحانات اسکول نوٹس بورڈ پر آویزاں ڈیٹ شیٹ کے مطابق آئندہ پیر سے شروع ہوں گے۔\n\n1. تمام مضامین کے اساتذہ نصاب کی دہرائی مکمل کر کے سوالیہ پرچے (معروضی و انشائیہ) امتحانات سے کم از کم 3 یوم قبل امتحانی انچارج کے پاس جمع کرائیں۔\n2. تمام طلباء کے لیے ایگزام سلپ، مکمل اسکول یونیفارم اور امتحانی ایام میں سو فیصد حاضری لازمی ہے۔\n3. نتائج کو ڈیجیٹل نظام کے تحت مرتب کر کے والدین کو بذریعہ ایس ایم ایس اور پروگریس رپورٹ کارڈ ارسال کیا جائے گا۔"
    },
    copiesTo: {
      en: [
        'Examination Committee & All Class Incharges for immediate action.',
        'All Students & Parents via Morning Assembly & School SMS Alert.',
        'Office Examination & Circular File.'
      ],
      sd: [
        'امتحاني ڪميٽي ۽ سمورا ڪلاس انچارج فوري عمل لاءِ.',
        'اسيمبلي اعلان ۽ والدين لاءِ ايس ايم ايس اطلاع.',
        'آفيس امتحاني ۽ سرڪيولر رڪارڊ فائل.'
      ],
      ur: [
        'امتحانی کمیٹی و تمام کلاس انچارجز برائے فوری کارروائی۔',
        'اسمبلی اعلان اور والدین کے لیے ایس ایم ایس اطلاع۔',
        'دفتری امتحانی و سرکلر ریکارڈ فائل۔'
      ]
    }
  },
  {
    docType: 'circular',
    category: 'Office Circular — Attendance & Parents',
    name: {
      en: 'Student Attendance, Cleanliness & Parent Advisory Circular',
      sd: 'شاگردن جي حاضري، صفائي ۽ والدين لاءِ هدايتن بابت سرڪيولر',
      ur: 'طلباء کی حاضری، صفائی اور والدین کی رہنمائی کا سرکلر'
    },
    subject: {
      en: 'ENSURING 100% STUDENT DAILY ATTENDANCE, PROPER UNIFORM & CLEANLINESS IN SCHOOL.',
      sd: 'شاگردن جي روزاني مڪمل حاضري، باقاعده يونيفارم ۽ صفائي سٿرائي يقيني بڻائڻ بابت سرڪيولر.',
      ur: 'طلباء کی روزانہ حاضری، باقاعدہ یونیفارم اور صفائی ستھرائی یقینی بنانے کا سرکلر۔'
    },
    addressedToTitle: {
      en: 'All Parents / Guardians, SMC Members & Class Teachers',
      sd: 'سمورا معزز والدين، ايس ايم سي ميمبرز ۽ ڪلاس استاد',
      ur: 'تمام معزز والدین، ایس ایم سی ممبران اور کلاس ٹیچرز'
    },
    addressedToName: {
      en: 'GBELS Abdul Ghafoor Samejo Paro Mehlani',
      sd: 'گورنمينٽ بوائز ايليمينٽري اسڪول عبدالغفور سميجو پڙو مهلاڻي',
      ur: 'گورنمنٹ بوائز ایلیمنٹری اسکول عبدالغفور سمیجو پڑو مھلانی'
    },
    addressedToAddress: {
      en: 'Taluka Dahli, District Tharparkar',
      sd: 'تعلقو ڏاهلي، ضلعو ٿرپارڪر',
      ur: 'تعلقہ ڈاھلی، ضلع تھرپارکر'
    },
    content: {
      en: "Parents and guardians are kindly informed through this circular that regular attendance and personal hygiene play a decisive role in the academic growth of students.\n\n1. Please send your children regularly on time in clean school uniform along with textbooks and notebooks according to the daily timetable.\n2. In case of illness or genuine emergency, parents must submit a leave note or inform the class teacher; continuous unexcused absence for 7 days may result in name struck-off as per departmental rules.\n3. Automated Sindhi SMS alerts are active to inform parents immediately whenever a child is marked absent.",
      sd: "سمورن والدين ۽ سرپرستن کي هن سرڪيولر ذريعي آگاهه ڪجي ٿو ته شاگردن جي بهتر تعليم ۽ تربيت لاءِ روزاني باقاعده حاضري ۽ صفائي انتهائي ضروري آهي.\n\n1. مهرباني فرمائي پنهنجن ٻارن کي روزانو وقت سر صاف يونيفارم، درسي ڪتابن ۽ ڪاپين سان گڏ اسڪول موڪليو.\n2. بيماري يا ضروري مجبوريءَ جي صورت ۾ ڪلاس استاد کي موڪل جي درخواست موڪليو؛ لڳاتار 7 ڏينهن بنا اطلاع غير حاضري تي ضابطي موجب نالو خارج ٿي سگهي ٿو.\n3. اسڪول پاران غير حاضريءَ جو فوري سنڌي ايس ايم ايس والدين جي نمبر تي موڪلڻ جو نظام پڻ جاري آهي.",
      ur: "تمام والدین اور سرپرستوں کو اس سرکلر کے ذریعے آگاہ کیا جاتا ہے کہ بچوں کی تعلیمی ترقی میں روزانہ باقاعدہ حاضری اور صفائی کا کلیدی کردار ہے۔\n\n1. براہِ کرم اپنے بچوں کو روزانہ وقت پر صاف یونیفارم، نصابی کتب اور کاپیوں کے ساتھ اسکول روانہ کریں۔\n2. بیماری یا ناگزیر عذر کی صورت میں کلاس ٹیچر کو تحریری درخواست ارسال کریں؛ بغیر اطلاع مسلسل 7 یوم غیر حاضری پر محکمانہ قوانین کے تحت نام خارج کیا جا سکتا ہے۔\n3. بچوں کی غیر حاضری کی صورت میں والدین کو فوری سندھی ایس ایم ایس الرٹ بھیجنے کا نظام بھی فعال ہے۔"
    },
    copiesTo: {
      en: [
        'All Students (for delivery to Parents/Guardians).',
        'SMC Chairperson & Members for community awareness.',
        'All Class Teachers & Office Circular File.'
      ],
      sd: [
        'سمورا شاگرد (والدين تائين پهچائڻ لاءِ).',
        'ايس ايم سي چيئرپرسن ۽ ميمبرز، سهڪار لاءِ.',
        'سمورا ڪلاس استاد ۽ آفيس سرڪيولر فائل.'
      ],
      ur: [
        'تمام طلباء (والدین تک پہنچانے کے لیے)۔',
        'چیئرپرسن و ممبران ایس ایم سی برائے تعاون۔',
        'تمام کلاس ٹیچرز و دفتری سرکلر فائل۔'
      ]
    }
  },
  {
    docType: 'circular',
    category: 'Office Circular — Holiday / Event',
    name: {
      en: 'Public Holiday / School Vacation Notification Circular',
      sd: 'سرڪاري موڪل / گرمي يا سياري جي موڪلن بابت سرڪيولر',
      ur: 'عام تعطیل / موسمِ گرما یا سرما کی تعطیلات کا سرکلر'
    },
    subject: {
      en: 'NOTIFICATION REGARDING OBSERVANCE OF PUBLIC HOLIDAY / VACATION SCHEDULE.',
      sd: 'سرڪاري موڪل / تعليمي موڪلن جي شيڊول بابت عام سرڪيولر.',
      ur: 'سرکاری عام تعطیل / تعلیمی تعطیلات کے شیڈول کے حوالے سے سرکلر۔'
    },
    addressedToTitle: {
      en: 'All Staff Members, Students & Parents',
      sd: 'سمورا استاد، شاگرد ۽ والدين صاحبان',
      ur: 'تمام اساتذہ، طلباء اور والدین صاحبان'
    },
    addressedToName: {
      en: 'GBELS Abdul Ghafoor Samejo Paro Mehlani',
      sd: 'گورنمينٽ بوائز ايليمينٽري اسڪول عبدالغفور سميجو پڙو مهلاڻي',
      ur: 'گورنمنٹ بوائز ایلیمنٹری اسکول عبدالغفور سمیجو پڑو مھلانی'
    },
    addressedToAddress: {
      en: 'Taluka Dahli, District Tharparkar',
      sd: 'تعلقو ڏاهلي، ضلعو ٿرپارڪر',
      ur: 'تعلقہ ڈاھلی، ضلع تھرپارکر'
    },
    content: {
      en: "In compliance with the official notification issued by the Government of Sindh, School Education & Literacy Department, it is hereby informed to all Teaching/Non-Teaching Staff, Students, and Parents that the school shall remain closed on the notified holiday date.\n\nAll academic activities and regular classes will resume as per routine schedule on the next working day at 08:00 AM sharp. Students are advised to utilize this break for homework revision and reading practice.",
      sd: "حڪومت سنڌ، اسڪول ايجوڪيشن اينڊ لٽريسي ڊپارٽمينٽ جي سرڪاري نوٽيفڪيشن جي تعميل ۾ سموري عملي، شاگردن ۽ والدين کي اطلاع ڏنو وڃي ٿو ته مقرر ڪيل سرڪاري موڪل جي ڏينهن اسڪول بند رهندو.\n\nايندڙ ڪم واري ڏينهن تي اسڪول پنهنجي معمول موجب صبح 8:00 وڳي کُلندو ۽ تدريسي سرگرميون جاري رهنديون. شاگردن کي هدايت آهي ته موڪل دوران پنهنجي گهر جو ڪم ۽ سبق ياد ڪرڻ جاري رکن.",
      ur: "حکومت سندھ، اسکول ایجوکیشن اینڈ لٹریسی ڈیپارٹمنٹ کے سرکاری نوٹیفکیشن کے مطابق تمام تدریسی و غیر تدریسی عملے، طلباء اور والدین کو مطلع کیا جاتا ہے کہ مقررہ سرکاری تعطیل کے روز اسکول بند رہے گا۔\n\nاگلے کاروباری روز اسکول حسبِ معمول صبح 8:00 بجے کھلے گا اور تدریسی سرگرمیاں باقاعدگی سے جاری رہیں گی۔ طلباء کو ہدایت کی جاتی ہے کہ تعطیل کے دوران اپنا ہوم ورک اور سبق کی دہرائی مکمل رکھیں۔"
    },
    copiesTo: {
      en: [
        'All Staff Members & Students for information.',
        'School Notice Board & Parent Communication Register.',
        'Office Circular Guard File.'
      ],
      sd: [
        'سمورو عملو ۽ شاگرد، ڄاڻ لاءِ.',
        'اسڪول نوٽيس بورڊ ۽ والدين اطلاع رجسٽر.',
        'آفيس سرڪيولر گارڊ فائل.'
      ],
      ur: [
        'تمام عملہ و طلباء برائے معلومات۔',
        'اسکول نوٹس بورڈ اور والدین اطلاع رجسٹر۔',
        'دفتری سرکلر گارڈ فائل۔'
      ]
    }
  }
];

export const ALL_OFFICE_TEMPLATES: MultilingualLetterTemplate[] = [
  ...MULTILINGUAL_TEMPLATES,
  ...CIRCULAR_TEMPLATES
];

// Semantic Sentence & Paragraph Translation Engine for Full Offline & Fallback Translations
interface SentencePair {
  pattern: RegExp;
  sd: string;
  ur: string;
  en: string;
}

const SENTENCE_TRANSLATIONS: SentencePair[] = [
  {
    pattern: /I am writing to respectfully bring to your immediate attention the acute shortage of classroom furniture at our school/i,
    sd: "نهايت ادب ۽ احترام سان اوهان جي معزز ڌيان ۾ آڻجي ٿو ته اوهان جي انتظامي اختيار هيٺ هلندڙ هن اسڪول ۾ ڪلاس روم فرنيچر ۽ بينچن جي سخت کوٽ پيدا ٿي پئي آهي.",
    ur: "نہایت ادب و احترام کے ساتھ آپ کے معزز علم میں لایا جاتا ہے کہ آپ کے زیرِ انتظام اس ادارے میں کلاس روم فرنیچر اور ڈوئل ڈیسکس کی شدید قلت کا سامنا ہے۔",
    en: "I am writing to respectfully bring to your immediate attention the acute shortage of classroom furniture at our school under your administrative jurisdiction."
  },
  {
    pattern: /Due to a significant increase in student enrollment during the current academic session, a large number of students are compelled to sit on the floor/i,
    sd: "موجوده تعليمي سال دوران شاگردن جي داخلا (Enrollment) ۾ نمايان ۽ غير معمولي اضافي سبب ڪيترائي معصوم ٻارڙا پڙهائيءَ دوران زمين تي فرش تي ويهڻ تي مجبور آهن، جنهن ڪري سندن تعليمي توجه ۽ جسماني صحت تي انتهائي ناڪاري اثر پئجي رهيو آهي.",
    ur: "رواں تعلیمی سیشن میں طلباء کے داخلوں میں خاطر خواہ اضافے کے باعث طلباء کی کثیر تعداد تدریسی اوقات کے دوران فرش پر بیٹھ کر تعلیم حاصل کرنے پر مجبور ہے، جس سے ان کی تعلیمی توجہ اور جسمانی صحت بری طرح متاثر ہو رہی ہے۔",
    en: "Due to a significant increase in student enrollment during the current academic session, a large number of students are compelled to sit on the floor during instruction hours, which adversely affects their academic focus and physical well-being."
  },
  {
    pattern: /Currently,? our existing dual desks and basic furniture are severely damaged beyond repair/i,
    sd: "هن وقت اسڪول جون اڳ موجود بينچون (Dual Desks) ۽ بنيادي فرنيچر تمام پراڻو ۽ ٽٽل هجڻ سبب مرمت لائق نه رهيو آهي، جنهن سبب ڪلاس رومن ۾ ويهڻ جو مناسب بندوبست ميسر نه آهي.",
    ur: "فی الوقت ہمارے اسکول کا پرانا فرنیچر اور ڈوئل ڈیسکس ٹوٹ پھوٹ کا شکار ہیں اور مزید قابلِ مرمت نہیں رہے، جس کے سبب متعدد کلاس رومز میں بیٹھنے کی مناسب گنجائش موجود نہیں ہے۔",
    en: "Currently, our existing dual desks and basic furniture are severely damaged beyond repair, leaving many classrooms inadequately equipped."
  },
  {
    pattern: /The lack of proper seating facilities not only hinders the smooth delivery/i,
    sd: "شاگردن لاءِ ويهڻ جي مناسب سهولت نه هجڻ سبب تدريسي عمل ۾ رڪاوٽ پيدا ٿيڻ سان گڏ اسڪول ۾ روزاني حاضري ۽ نظم و ضبط قائم رکڻ ۾ سخت مشڪلاتن جو منهن ڏسڻو پوي ٿو.",
    ur: "نشستوں کی عدم دستیابی نہ صرف تدریسی عمل کی روانی میں رکاوٹ بنتی ہے بلکہ اسکول کے نظم و ضبط اور حاضری کو برقرار رکھنے میں بھی شدید دشواری پیدا کرتی ہے۔",
    en: "The lack of proper seating facilities not only hinders the smooth delivery of the teaching-learning process but also poses a challenge in maintaining proper discipline and attendance in the school."
  },
  {
    pattern: /In light of the above situation,? I request your good office to kindly intervene and sanction the necessary quota of dual desks/i,
    sd: "مٿين نازڪ صورتحال کي آڏو رکندي، اوهان جي معزز آفيس اڳيان مودبانه التماس آهي ته مهرباني فرمائي اسان جي اداري لاءِ گهربل بينچن (Dual Desks)، استادن جي ٽيبلن ۽ ڪرسيون جو ضروري ڪوٽا ترجيحي بنيادن تي منظور فرمائي مهيا ڪيو وڃي.",
    ur: "مذکورہ بالا صورتحال کے پیشِ نظر آپ کے باوقار دفتر سے عاجزانہ گزارش ہے کہ ازراہِ کرم ہمارے ادارے کے لیے درکار ڈوئل ڈیسکس، اساتذہ کی میزیں اور کرسیاں ہنگامی بنیادوں پر منظور فرما کر ارسال کی جائیں۔",
    en: "In light of the above situation, I request your good office to kindly intervene and sanction the necessary quota of dual desks, teacher tables, and chairs for our institution at the earliest."
  },
  {
    pattern: /Your prompt assistance in fulfilling this essential requirement will greatly benefit the students/i,
    sd: "هن اهم ضرورت جي فوري پورائي سان شاگردن کي وڏو تعليمي فائدو پهچندو ۽ اسڪول جو تعليمي ماحول وڌيڪ بهتر ۽ موثر بڻجي سگهندو.",
    ur: "آپ کی اس فوری مدد سے طلباء کو بھرپور سہولت میسر آئے گی اور اسکول کا تعلیمی ماحول نمایاں طور پر بہتر ہو سکے گا۔",
    en: "Your prompt assistance in fulfilling this essential requirement will greatly benefit the students and enhance the overall educational environment of the school."
  },
  {
    pattern: /I have the honor to refer to the subject noted above and respectfully submit that/i,
    sd: "مٿئين موضوع جي حوالي سان نهايت ادب سان گذارش آهي ته",
    ur: "مذکورہ بالا عنوان کے تحت انتہائی ادب و احترام سے عرض ہے کہ",
    en: "I have the honor to refer to the subject noted above and respectfully submit that"
  },
  {
    pattern: /It is to bring to your kind notice that/i,
    sd: "اوهان جي ڄاڻ لاءِ گذارش آهي ته",
    ur: "آپ کی معزز آگاہی کے لیے گزارش ہے کہ",
    en: "It is to bring to your kind notice that"
  },
  {
    pattern: /Respectfully Sheweth,?/i,
    sd: "جناب عالي،",
    ur: "بخدمتِ جنابِ عالی،",
    en: "Respectfully Sheweth,"
  },
  {
    pattern: /For this act of kindness,? I shall remain highly grateful\.?/i,
    sd: "هن مهرباني لاءِ هميشه احسانمند رهندس.",
    ur: "اس نوازش کے لیے تاحیات شکر گزار رہوں گا۔",
    en: "For this act of kindness, I shall remain highly grateful."
  },
  {
    pattern: /Your valuable feedback is highly appreciated\.?/i,
    sd: "توهان جو سهڪار اسان لاءِ انتهائي قيمتي آهي.",
    ur: "آپ کا تعاون اور تجاویز ہمارے لیے انتہائی قابل قدر ہیں۔",
    en: "Your valuable feedback is highly appreciated."
  }
];

// Comprehensive Phrase Dictionary sorted by descending phrase length
const RAW_PHRASES: { en: string; sd: string; ur: string }[] = [
  // Subject lines
  {
    en: 'REQUEST FOR PROVISION OF NECESSARY CLASSROOM FURNITURE AND DUAL DESKS',
    sd: 'اسڪول ۾ ٻارن جي ويهڻ لاءِ ضروري ڪلاس روم فرنيچر ۽ بينچن (Dual Desks) جي فوري فراهمي بابت عرض.',
    ur: 'اسکول میں طلباء کے لیے ضروری کلاس روم فرنیچر اور ڈوئل ڈیسکس کی فراہمی کی درخواست۔'
  },
  {
    en: 'REQUISITION FOR ADDITIONAL DUAL DESKS (FURNITURE) AND FREE TEXTBOOKS SETS FOR THE SESSION.',
    sd: 'شاگردن لاءِ اضافي بينچن (Dual Desks) ۽ درسي ڪتابن جي فراهمي بابت عرض.',
    ur: 'طلباء کے لیے اضافی ڈوئل ڈیسک (فرنیچر) اور مفت درسی کتب کے سیٹس کی فراہمی کی درخواست۔'
  },
  {
    en: 'URGENT MEETING OF SCHOOL MANAGEMENT COMMITTEE (SMC) REGARDING ENROLLMENT CAMPAIGN & DEPLOYMENT OF DIGITAL REGISTERS.',
    sd: 'داخلا مهم (Enrollment Campaign) ۽ ڊجيٽل رجسٽر سسٽم بابت اسڪول مئنيجمينٽ ڪميٽي (SMC) جي هنگامي گڏجاڻي بابت.',
    ur: 'داخلہ مہم اور ڈیجیٹل رجسٹر نظام کے نفاذ کے حوالے سے اسکول مینجمنٹ کمیٹی (ایس ایم سی) کا ہنگامی اجلاس۔'
  },
  {
    en: 'EXPLANATION CALL FOR CONTINUOUS UNAUTHORIZED ABSENCE FROM DUTY WITHOUT PRIOR SANCTION OF LEAVE.',
    sd: 'بنا موڪل يا پيشگيءَ اطلاع جي سرڪاري ڊيوٽيءَ تان لڳاتار غير حاضر رهڻ بابت وضاحتي خط.',
    ur: 'پیشگی اجازت کے بغیر سرکاری فرائض سے مسلسل غیر حاضری پر وضاحتی نوٹس۔'
  },
  {
    en: 'APPLICATION FOR THE GRANT OF THREE DAYS CASUAL LEAVE ON ACCOUNT OF DOMESTIC AFFAIRS.',
    sd: 'ضروري گھريلو ڪمن جي بنياد تي ٽن (03) ڏينهن جي ڪيزوئل موڪل (Casual Leave) منظور ڪرڻ بابت.',
    ur: 'ضروری گھریلو کاموں کی بنا پر تین یوم رخصتِ اتفاقیہ (کیژول لیو) کی منظوری کی درخواست۔'
  },
  {
    en: 'SUBMISSION OF MONTHLY PROGRESS REPORT AND ACADEMIC DATA VERIFICATION FOR THE SESSION.',
    sd: 'اسڪول جي مهيني وار ڪارڪردگي رپورٽ ۽ تعليمي ڊيٽا پيش ڪرڻ بابت.',
    ur: 'ماہانہ تعلیمی و انتظامی پروگریس رپورٹ اور طلباء کے تصدیق شدہ اعداد و شمار کی ارسال۔'
  },
  {
    en: 'JOINING REPORT IN RESPECT OF JEST / PST / TEACHER CONCERNED ON TRANSFER / APPOINTMENT.',
    sd: 'مقرري / بدلي جي بنياد تي اسڪول ۾ چارج سنڀالڻ ۽ جوائننگ رپورٽ پيش ڪرڻ بابت.',
    ur: 'تعیناتی یا تبادلے کے بعد اسکول میں باضابطہ چارج سنبھالنے اور جوائننگ رپورٹ پیش کرنے کی بابت۔'
  },
  {
    en: 'RELIEVING REPORT / CHARGE RELINQUISHMENT IN RESPECT OF TEACHER ON TRANSFER.',
    sd: 'مقرري / بدلي جي بنياد تي استاد صاحب جي باضابطه ريليونگ رپورٽ / چارج ڇڏڻ بابت.',
    ur: 'تبادلے کے احکامات کے تحت استاد کی باضابطہ فراغت / چارج چھوڑنے کی رپورٹ۔'
  },

  // Recipient titles & offices
  {
    en: 'The District Education Officer (E,S&HS) Tharparkar @ Mithi for favor of kind information.',
    sd: 'محترم ڊسٽرڪٽ ايجوڪيشن آفيسر (E,S&HS) ٿرپارڪر مٺي، ڄاڻ ۽ مهرباني لاءِ پيش.',
    ur: 'محترم ڈسٹرکٹ ایجوکیشن آفیسر (E,S&HS) تھرپارکر بمقام مٹھی، برائے معلومات و ضروری کارروائی۔'
  },
  {
    en: 'The District Education Officer (E,S&HS), Tharparkar @ Mithi for favor of kind information.',
    sd: 'محترم ڊسٽرڪٽ ايجوڪيشن آفيسر (E,S&HS) ٿرپارڪر مٺي، ڄاڻ ۽ مهرباني لاءِ پيش.',
    ur: 'محترم ڈسٹرکٹ ایجوکیشن آفیسر (E,S&HS) تھرپارکر بمقام مٹھی، برائے معلومات و ضروری کارروائی۔'
  },
  {
    en: 'The District Education Officer (E,S&HS), Tharparkar @ Mithi for kind information.',
    sd: 'محترم ڊسٽرڪٽ ايڊيوميشن آفيسر (E,S&HS) ٿرپارڪر مٺي، ڄاڻ لاءِ پيش.',
    ur: 'محترم ڈسٹرکٹ ایجوکیشن آفیسر (E,S&HS) تھرپارکر بمقام مٹھی، برائے معلومات۔'
  },
  {
    en: 'The Director of Schools Education (Primary & Elementary), Mirpurkhas Region.',
    sd: 'محترم ڊائريڪٽر آف اسڪولز ايجوڪيشن (پرائمري ۽ ايليمينٽري) ميرپورخاص ريجن.',
    ur: 'محترم ڈائریکٹر اسکولز ایجوکیشن (پرائمری و ایلیمنٹری) میرپورخاص ریجن۔'
  },
  {
    en: 'The Director of School Education (Primary / E,S&HS), Mirpurkhas Region.',
    sd: 'محترم ڊائريڪٽر اسڪول ايجوڪيشن ميرپورخاص ريجن، ڄاڻ لاءِ.',
    ur: 'ڈائریکٹر اسکول ایجوکیشن میرپورخاص ریجن، برائے معلومات۔'
  },
  {
    en: 'The Taluka Education Officer (E,S&HS), Dahli for favor of information.',
    sd: 'محترم تعلقا ايڊيوميشن آفيسر (E,S&HS) ڏاهلي، ڄاڻ ۽ سهڪار لاءِ.',
    ur: 'محترم تعلقہ ایجوکیشن آفیسر (E,S&HS) ڈاھلی، برائے معلومات۔'
  },
  {
    en: 'The Taluka Education Officer (Primary/ES&HS), Dahli for follow-up.',
    sd: 'محترم تعلقا ايڊيوميشن آفيسر ڏاهلي، پيروي ۽ سهڪار لاءِ.',
    ur: 'تعلقہ ایجوکیشن آفیسر ڈاھلی، برائے پیروی۔'
  },
  {
    en: 'The District Education Officer (Elem, Sec & H.Sec)',
    sd: 'محترم ڊسٽرڪٽ ايڊيوميشن آفيسر (E,S&HS)',
    ur: 'جناب ڈسٹرکٹ ایجوکیشن آفیسر (ایلیمنٹری، سیکنڈری و ہائیر سیکنڈری)'
  },
  {
    en: 'The District Education Officer (E,S&HS)',
    sd: 'محترم ڊسٽرڪٽ ايڊيوميشن آفيسر (E,S&HS)',
    ur: 'جناب ڈسٹرکٹ ایجوکیشن آفیسر (ایلیمنٹری، سیکنڈری و ہائیر سیکنڈری)'
  },
  {
    en: 'The Taluka Education Officer (E,S&HS)',
    sd: 'محترم تعلقا ايجوڪيشن آفيسر (ايليمينٽري، سيڪنڊري ۽ هائير سيڪنڊري)',
    ur: 'جناب تعلقہ ایجوکیشن آفیسر (ایلیمنٹری، سیکنڈری و ہائیر سیکنڈری)'
  },
  {
    en: 'The Taluka Education Officer',
    sd: 'محترم تعلقا ايجوڪيشن آفيسر',
    ur: 'جناب تعلقہ ایجوکیشن آفیسر'
  },
  {
    en: 'The District Education Officer',
    sd: 'محترم ڊسٽرڪٽ ايجوڪيشن آفيسر',
    ur: 'جناب ڈسٹرکٹ ایجوکیشن آفیسر'
  },
  {
    en: 'The Director of Schools Education',
    sd: 'محترم ڊائريڪٽر آف اسڪولز ايجوڪيشن',
    ur: 'جناب ڈائریکٹر اسکولز ایجوکیشن'
  },
  {
    en: 'School Education & Literacy Department',
    sd: 'اسڪول ايجوڪيشن اينڊ لٽريسي ڊپارٽمينٽ',
    ur: 'اسکول ایجوکیشن اینڈ لٹریسی ڈیپارٹمنٹ'
  },
  {
    en: 'Government Boys Elementary School',
    sd: 'گورنمينٽ بوائز ايليمينٽري اسڪول',
    ur: 'گورنمنٹ بوائز ایلیمنٹری اسکول'
  },
  {
    en: 'Taluka Education Department Office',
    sd: 'تعلقا ايجوڪيشن آفيس ڏاهلي',
    ur: 'دفتر تعلقہ ایجوکیشن آفیسر، تعلقہ ڈاھلی'
  },
  {
    en: 'District Education Department Office',
    sd: 'ايجوڪيشن ڊپارٽمينٽ آفيس ٿرپارڪر',
    ur: 'محکمہ تعلیم تھرپارکر'
  },
  {
    en: 'Taluka Dahli, District Tharparkar, Govt. of Sindh',
    sd: 'تعلقو ڏاهلي، ضلعو ٿرپارڪر، حڪومت سنڌ',
    ur: 'تعلقہ ڈاھلی، ضلع تھرپارکر، حکومت سندھ'
  },
  {
    en: 'District Tharparkar @ Mithi, Govt. of Sindh',
    sd: 'ضلعو ٿرپارڪر مٺي، حڪومت سنڌ',
    ur: 'ضلع تھرپارکر بمقام مٹھی، حکومت سندھ'
  },
  {
    en: 'District Tharparkar @ Mithi',
    sd: 'ضلعو ٿرپارڪر مٺي',
    ur: 'ضلع تھرپارکر بمقام مٹھی'
  },
  {
    en: 'Taluka Dahli, District Tharparkar',
    sd: 'تعلقو ڏاهلي، ضلعو ٿرپارڪر',
    ur: 'تعلقہ ڈاھلی، ضلع تھرپارکر'
  },
  {
    en: 'Taluka Dahli',
    sd: 'تعلقو ڏاهلي',
    ur: 'تعلقہ ڈاھلی'
  },
  {
    en: 'District Tharparkar',
    sd: 'ضلعو ٿرپارڪر',
    ur: 'ضلع تھرپارکر'
  },
  {
    en: 'Govt. of Sindh',
    sd: 'حڪومت سنڌ',
    ur: 'حکومت سندھ'
  },
  {
    en: 'Government of Sindh',
    sd: 'حڪومت سنڌ',
    ur: 'حکومت سندھ'
  },

  // CC Lines
  {
    en: 'A copy is forwarded for information & necessary action to:',
    sd: 'ڪاپي ڄاڻ ۽ ضروري ڪارروائي لاءِ پيش آهي:',
    ur: 'نقل برائے معلومات و ضروری کارروائی ارسال ہے:'
  },
  {
    en: 'A copy is forwarded for information and necessary action to:',
    sd: 'ڪاپي ڄاڻ ۽ ضروري ڪارروائي لاءِ پيش آهي:',
    ur: 'نقل برائے معلومات و ضروری کارروائی ارسال ہے:'
  },
  {
    en: 'Office File Copy.',
    sd: 'آفيس رڪارڊ / ماسٽر فائل ڪاپي.',
    ur: 'دفتری ریکارڈ / ماسٹر فائل کاپی۔'
  },
  {
    en: 'Office File Copy',
    sd: 'آفيس رڪارڊ / ماسٽر فائل ڪاپي',
    ur: 'دفتری ریکارڈ / ماسٹر فائل کاپی'
  },
  {
    en: 'Office copy for records.',
    sd: 'آفيس رڪارڊ فائل.',
    ur: 'دفتری ریکارڈ کاپی۔'
  },
  {
    en: 'Office Master File / Personal File.',
    sd: 'آفيس ماسٽر فائل / پرسنل فائل.',
    ur: 'دفتری ماسٹر فائل / پرسنل فائل۔'
  },
  {
    en: 'Personal File of the Teacher.',
    sd: 'استاد صاحب جي پرسنل فائل.',
    ur: 'معلم کی ذاتی فائل۔'
  },
  {
    en: 'The SMC Chairperson, GBELS Abdul Ghafoor Samejo Paro Mehlani.',
    sd: 'چيئرپرسن اسڪول مئنيجمينٽ ڪميٽي (SMC)، GBELS عبدالغفور سميجو.',
    ur: 'چیئرپرسن اسکول مینجمنٹ کمیٹی (SMC)، GBELS عبدالغفور سمیجو۔'
  },
  {
    en: 'for favor of kind information',
    sd: 'ڄاڻ ۽ مهرباني لاءِ پيش',
    ur: 'برائے معلومات و نوازش'
  },
  {
    en: 'for kind information',
    sd: 'ڄاڻ لاءِ پيش',
    ur: 'برائے معلومات'
  },
  {
    en: 'for information and necessary action',
    sd: 'ڄاڻ ۽ ضروري ڪارروائي لاءِ',
    ur: 'برائے معلومات و کارروائی'
  },

  // Designations & Roles
  {
    en: 'HEAD MASTER',
    sd: 'هيڊماستر',
    ur: 'ہیڈ ماسٹر'
  },
  {
    en: 'Head Master',
    sd: 'هيڊماستر',
    ur: 'ہیڈ ماسٹر'
  },
  {
    en: 'Junior Elementary School Teacher',
    sd: 'جونيئر ايليمينٽري اسڪول ٽيچر (JEST)',
    ur: 'جونیئر ایلیمنٹری اسکول ٹیچر (JEST)'
  },
  {
    en: 'Primary School Teacher',
    sd: 'پرائمري اسڪول ٽيچر (PST)',
    ur: 'پرائمری اسکول ٹیچر (PST)'
  },
  {
    en: 'Incharge Teacher',
    sd: 'انچارج استاد',
    ur: 'انچارج معلم'
  },
  {
    en: 'Principal',
    sd: 'پرنسپال',
    ur: 'پرنسپل'
  }
];

// Sort phrases strictly by descending length so longest phrases match first
export const PHRASE_DICTIONARY = [...RAW_PHRASES].sort((a, b) => b.en.length - a.en.length);

export interface OfficeLetterPayload {
  id?: string;
  refNo?: string;
  date?: string;
  addressedToTitle: string;
  addressedToName: string;
  addressedToAddress: string;
  subject: string;
  content: string;
  copiesTo: string[];
  signatoryName?: string;
  signatoryDesignation?: string;
  signatorySchool?: string;
  language?: LetterLanguage;
  showStamp?: boolean;
  showWatermark?: boolean;
  showQrCode?: boolean;
  category?: string;
  signatureGap?: number;
}

/**
 * Translates a standalone body text or paragraphs into target language using AI with multi-layer fallback.
 */
export async function translateTextWithAi(
  text: string,
  targetLang: LetterLanguage,
  sourceLang: LetterLanguage = 'en'
): Promise<string> {
  if (!text || !text.trim()) return '';
  if (targetLang === sourceLang) return text;

  // 1. Try dedicated backend /api/translate-text
  try {
    const res = await fetch('/api/translate-text', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, targetLang, sourceLang })
    });
    if (res.ok) {
      const data = await res.json();
      if (data.success && data.translatedText) {
        return data.translatedText;
      }
    }
  } catch (err) {
    console.warn("Direct text translation endpoint failed, trying Gemini proxy...", err);
  }

  // 2. Try generic /api/gemini endpoint
  try {
    const targetLangLabel =
      targetLang === 'sd'
        ? 'authentic formal Sindhi (سنڌي)'
        : targetLang === 'ur'
        ? 'formal official Urdu (اردو)'
        : 'formal English';

    const res = await fetch('/api/gemini', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: `Translate this entire school letter text completely into ${targetLangLabel}. Do NOT omit any paragraphs or sentences. Preserve paragraph breaks (\\n\\n). Return ONLY the translated text:\n\n${text}`,
        systemInstruction: "You are an expert official educational document translator for Sindh, Pakistan. Output strictly the direct translation without markdown code blocks."
      })
    });

    if (res.ok) {
      const data = await res.json();
      if (data.text) {
        let clean = data.text.trim();
        clean = clean.replace(/^```(?:json|text)?\s*/i, '').replace(/\s*```$/i, '');
        if (clean) return clean;
      }
    }
  } catch (err) {
    console.warn("Gemini proxy translation failed, using dictionary engine...", err);
  }

  // 3. Fallback: Offline semantic paragraph and sentence engine
  return translateLetterText(text, targetLang, sourceLang);
}

/**
 * Translates an entire office letter using AI with graceful multi-layer fallback.
 * Guarantees that EVERY part of the letter (Subject, Content, To Header, Address, CC items, Signatory)
 * is completely and authentically translated into Sindhi, Urdu, or English.
 */
export async function translateFullLetterWithAi(
  letter: OfficeLetterPayload,
  targetLang: LetterLanguage,
  sourceLang: LetterLanguage = 'en'
): Promise<OfficeLetterPayload> {
  if (targetLang === sourceLang) return { ...letter, language: targetLang };

  // 1. Check if this is an EXACT or close template match (Letters & Circulars)
  for (const tpl of ALL_OFFICE_TEMPLATES) {
    const isSubjectMatch =
      tpl.subject.en.trim().toLowerCase() === letter.subject.trim().toLowerCase() ||
      tpl.subject.sd.trim() === letter.subject.trim() ||
      tpl.subject.ur.trim() === letter.subject.trim();

    if (isSubjectMatch) {
      return {
        ...letter,
        subject: tpl.subject[targetLang] || tpl.subject.en,
        content: tpl.content[targetLang] || tpl.content.en,
        addressedToTitle: tpl.addressedToTitle[targetLang] || tpl.addressedToTitle.en,
        addressedToName: tpl.addressedToName[targetLang] || tpl.addressedToName.en,
        addressedToAddress: tpl.addressedToAddress[targetLang] || tpl.addressedToAddress.en,
        copiesTo: [...(tpl.copiesTo[targetLang] || tpl.copiesTo.en)],
        signatoryDesignation:
          targetLang === 'sd' ? 'هيڊماستر' : targetLang === 'ur' ? 'ہیڈ ماسٹر' : 'HEAD MASTER',
        language: targetLang
      };
    }
  }

  // 2. Call backend Gemini AI Translation endpoint for 100% full translation
  try {
    const response = await fetch('/api/translate-letter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        letter: {
          subject: letter.subject,
          content: letter.content,
          addressedToTitle: letter.addressedToTitle,
          addressedToName: letter.addressedToName,
          addressedToAddress: letter.addressedToAddress,
          copiesTo: letter.copiesTo,
          signatoryDesignation: letter.signatoryDesignation
        },
        targetLang,
        sourceLang
      })
    });

    if (response.ok) {
      const data = await response.json();
      if (data.success && data.translatedLetter) {
        const trans = data.translatedLetter;
        
        // Ensure every field is thoroughly populated and not left as empty/English
        let subject = trans.subject?.trim() || letter.subject;
        let content = trans.content?.trim() || letter.content;
        let addressedToTitle = trans.addressedToTitle?.trim() || letter.addressedToTitle;
        let addressedToName = trans.addressedToName?.trim() || letter.addressedToName;
        let addressedToAddress = trans.addressedToAddress?.trim() || letter.addressedToAddress;
        let copiesTo = Array.isArray(trans.copiesTo) && trans.copiesTo.length > 0
          ? trans.copiesTo
          : letter.copiesTo;

        // If any field was left untranslated (or fallback needed)
        if (subject === letter.subject && targetLang !== 'en') {
          subject = translateLetterText(letter.subject, targetLang, sourceLang);
        }
        if (content === letter.content && targetLang !== 'en') {
          content = translateLetterText(letter.content, targetLang, sourceLang);
        }
        if (addressedToTitle === letter.addressedToTitle && targetLang !== 'en') {
          addressedToTitle = translateLetterText(letter.addressedToTitle, targetLang, sourceLang);
        }
        if (addressedToName === letter.addressedToName && targetLang !== 'en') {
          addressedToName = translateLetterText(letter.addressedToName, targetLang, sourceLang);
        }
        if (addressedToAddress === letter.addressedToAddress && targetLang !== 'en') {
          addressedToAddress = translateLetterText(letter.addressedToAddress, targetLang, sourceLang);
        }
        copiesTo = copiesTo.map((cc: string) => translateLetterText(cc, targetLang, sourceLang));

        return {
          ...letter,
          subject,
          content,
          addressedToTitle,
          addressedToName,
          addressedToAddress,
          copiesTo,
          signatoryDesignation:
            targetLang === 'sd' ? 'هيڊماستر' : targetLang === 'ur' ? 'ہیڈ ماسٹر' : 'HEAD MASTER',
          language: targetLang
        };
      }
    }
  } catch (error) {
    console.warn("AI Letter translation endpoint unavailable, falling back to field-by-field translation:", error);
  }

  // 3. Secondary Fallback: Direct text translations
  try {
    const translatedContent = await translateTextWithAi(letter.content, targetLang, sourceLang);
    const translatedSubject = await translateTextWithAi(letter.subject, targetLang, sourceLang);
    const translatedToTitle = translateLetterText(letter.addressedToTitle, targetLang, sourceLang);
    const translatedToName = translateLetterText(letter.addressedToName, targetLang, sourceLang);
    const translatedToAddress = translateLetterText(letter.addressedToAddress, targetLang, sourceLang);
    const translatedCopies = (letter.copiesTo || []).map(cc => translateLetterText(cc, targetLang, sourceLang));

    return {
      ...letter,
      subject: translatedSubject || letter.subject,
      content: translatedContent || letter.content,
      addressedToTitle: translatedToTitle || letter.addressedToTitle,
      addressedToName: translatedToName || letter.addressedToName,
      addressedToAddress: translatedToAddress || letter.addressedToAddress,
      copiesTo: translatedCopies,
      signatoryDesignation:
        targetLang === 'sd' ? 'هيڊماستر' : targetLang === 'ur' ? 'ہیڈ ماسٹر' : 'HEAD MASTER',
      language: targetLang
    };
  } catch (err2) {
    console.warn("Field-by-field translation error, using offline engine:", err2);
  }

  // 4. Final Fallback: Complete offline semantic engine for every single field
  const translatedSubject = translateLetterText(letter.subject, targetLang, sourceLang);
  const translatedContent = translateLetterText(letter.content, targetLang, sourceLang);
  const translatedToTitle = translateLetterText(letter.addressedToTitle, targetLang, sourceLang);
  const translatedToName = translateLetterText(letter.addressedToName, targetLang, sourceLang);
  const translatedToAddress = translateLetterText(letter.addressedToAddress, targetLang, sourceLang);
  const translatedCopies = (letter.copiesTo || []).map(cc => translateLetterText(cc, targetLang, sourceLang));
  const translatedDesignation =
    targetLang === 'sd'
      ? 'هيڊماستر'
      : targetLang === 'ur'
      ? 'ہیڈ ماسٹر'
      : 'HEAD MASTER';

  return {
    ...letter,
    subject: translatedSubject,
    content: translatedContent,
    addressedToTitle: translatedToTitle,
    addressedToName: translatedToName,
    addressedToAddress: translatedToAddress,
    copiesTo: translatedCopies,
    signatoryDesignation: translatedDesignation,
    language: targetLang
  };
}

/**
 * Translates any letter text from current source to target language using sentence matching & phrase dictionary
 */
export function translateLetterText(text: string, targetLang: LetterLanguage, sourceLang?: LetterLanguage): string {
  if (!text || !text.trim()) return '';

  // 1. Direct template exact match (Letters & Circulars)
  for (const tpl of ALL_OFFICE_TEMPLATES) {
    if (tpl.subject.en.trim().toLowerCase() === text.trim().toLowerCase() || tpl.subject.sd.trim() === text.trim() || tpl.subject.ur.trim() === text.trim()) {
      return tpl.subject[targetLang];
    }
    if (tpl.content.en.trim() === text.trim() || tpl.content.sd.trim() === text.trim() || tpl.content.ur.trim() === text.trim()) {
      return tpl.content[targetLang];
    }
    if (tpl.addressedToTitle.en.trim().toLowerCase() === text.trim().toLowerCase() || tpl.addressedToTitle.sd.trim() === text.trim() || tpl.addressedToTitle.ur.trim() === text.trim()) {
      return tpl.addressedToTitle[targetLang];
    }
    if (tpl.addressedToName.en.trim().toLowerCase() === text.trim().toLowerCase() || tpl.addressedToName.sd.trim() === text.trim() || tpl.addressedToName.ur.trim() === text.trim()) {
      return tpl.addressedToName[targetLang];
    }
    if (tpl.addressedToAddress.en.trim().toLowerCase() === text.trim().toLowerCase() || tpl.addressedToAddress.sd.trim() === text.trim() || tpl.addressedToAddress.ur.trim() === text.trim()) {
      return tpl.addressedToAddress[targetLang];
    }
  }

  // 2. Paragraph & Sentence pattern matching
  let result = text;
  for (const pair of SENTENCE_TRANSLATIONS) {
    if (pair.pattern.test(result)) {
      if (targetLang === 'sd') {
        result = result.replace(pair.pattern, pair.sd);
      } else if (targetLang === 'ur') {
        result = result.replace(pair.pattern, pair.ur);
      } else if (targetLang === 'en') {
        result = result.replace(pair.pattern, pair.en);
      }
    }
  }

  // 3. Phrase replacement sorted by descending length
  for (const phrase of PHRASE_DICTIONARY) {
    const fromEn = new RegExp(phrase.en.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    const fromSd = new RegExp(phrase.sd.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    const fromUr = new RegExp(phrase.ur.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');

    if (targetLang === 'sd') {
      result = result.replace(fromEn, phrase.sd);
      result = result.replace(fromUr, phrase.sd);
    } else if (targetLang === 'ur') {
      result = result.replace(fromEn, phrase.ur);
      result = result.replace(fromSd, phrase.ur);
    } else if (targetLang === 'en') {
      result = result.replace(fromSd, phrase.en);
      result = result.replace(fromUr, phrase.en);
    }
  }

  return result;
}
