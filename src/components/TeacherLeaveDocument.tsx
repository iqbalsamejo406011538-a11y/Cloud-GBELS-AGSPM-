import React from 'react';
import { Teacher, InstitutionalSettings } from '../types';
import { SchoolLogo } from './SchoolLogo';
import { SindhGovLogo } from './SindhGovLogo';
import { DraggableSignatureStampOverlay } from './DraggableSignatureStampOverlay';
import { calculateServiceDuration } from '../lib/utils';

export const SELD_LEAVE_TYPES = [
  'Casual Leave',
  'Short Leave',
  'Emergency Leave',
  'Sick Leave',
  'Festival / Optional Holiday Leave',
  'Compensatory Leave',
  'Special Leave (e.g., Hajj/Umrah/Ziyarat)',
  'Medical Leave',
  'Disability Leave',
  'Quarantine Leave',
  'Maternity Leave',
  'Paternity Leave',
  'Family Responsibility / Childcare Leave',
  'Rehabilitation / Convalescent Leave',
  'Earned Leave',
  'Recreation Leave',
  'Leave Not Due',
  'Leave Preparatory to Retirement',
  'Extra-Ordinary Leave',
  'Ex-Pakistan Leave',
  'Study Leave',
  'Study Tour Leave',
  'Training Leave',
  'Conference / Seminar Leave',
  'Examination Leave',
  'Sabbatical Leave',
  'Special Leave (Iddat / Bereavement)',
  'Marriage Leave',
  'Court Attendance Leave',
  'Voting Leave',
  'Deputation Leave',
  'Polio Duty Leave / Special Duty Leave',
  'Election Duty Leave',
  'Census Leave',
  'SELECT Project Assessment Day Duty',
  'Focal Person Duty',
  'Urgent Call from Office',
  'Other'
];

export interface TeacherLeaveConfig {
  teacher: Teacher;
  substituteTeacher?: Teacher;
  leaveType: string;
  leaveTypeIndex?: number;
  otherLeaveTypeDetails?: string;
  outwardNo: string;
  applicationDate: string;
  fromDate: string;
  toDate: string;
  daysCount: number;
  reason?: string;
  infoRegId?: string;
  staffId?: string;
  previousLeaveTotal?: number;
  previousLeaveAvailed?: number;
  previousLeaveBalance?: number;
  schoolLocation?: string;
  showStamp?: boolean;
  showWatermark?: boolean;
  showThumbImpression?: boolean;
  approvedByTitle?: string;
  recommendedByTitle?: string;
  headmasterName?: string;
  headmasterDesignation?: string;
  logoSize?: number;
  fontSize?: number;
  pageHeight?: number;
  sindhLogoUrl?: string;
  swapLogos?: boolean;
}

interface TeacherLeaveDocumentProps {
  teacher: Teacher;
  settings: InstitutionalSettings;
  config: TeacherLeaveConfig;
  className?: string;
}

export const TeacherLeaveDocument: React.FC<TeacherLeaveDocumentProps> = ({
  teacher,
  settings,
  config,
  className = ''
}) => {
  const effectiveLogoSize = config.logoSize || 68;
  const targetHeight = config.pageHeight || 297;
  const baseFontSize = config.fontSize || 10.5;

  // Calculate total service duration from joiningDate
  const serviceDuration = teacher.joiningDate
    ? calculateServiceDuration(teacher.joiningDate)?.formattedEnglish || `${teacher.joiningDate}`
    : 'N/A';

  // Find which leave type number is selected (1-indexed)
  const currentLeaveType = config.leaveType || 'Casual Leave';
  let activeIndex = config.leaveTypeIndex || 1;
  const matchIndex = SELD_LEAVE_TYPES.findIndex(
    t => t.toLowerCase() === currentLeaveType.toLowerCase() ||
         currentLeaveType.toLowerCase().includes(t.toLowerCase()) ||
         t.toLowerCase().includes(currentLeaveType.toLowerCase())
  );
  if (matchIndex >= 0) {
    activeIndex = matchIndex + 1;
  }

  // Previous Leave calculations
  const prevTotal = config.previousLeaveTotal ?? 25;
  const prevAvailed = config.previousLeaveAvailed ?? 0;
  const prevBalance = config.previousLeaveBalance ?? Math.max(0, prevTotal - prevAvailed);

  // School Location
  const locationText = config.schoolLocation || settings.schoolAddress || settings.villageOrCity || settings.taluka || '';

  // Left vs Right Logos (default: Left = SindhGovLogo, Right = SchoolLogo as per user instruction)
  const leftLogo = config.swapLogos ? (
    <SchoolLogo
      size={effectiveLogoSize}
      schoolNameText={settings.schoolName}
      semisCodeText={`SEMIS: ${settings.semisCode}`}
      colorTheme={settings.logoColorTheme}
      className="drop-shadow-2xs"
    />
  ) : (
    <SindhGovLogo 
      size={effectiveLogoSize} 
      customLogoUrl={config.sindhLogoUrl} 
      className="drop-shadow-2xs" 
    />
  );

  const rightLogo = config.swapLogos ? (
    <SindhGovLogo 
      size={effectiveLogoSize} 
      customLogoUrl={config.sindhLogoUrl} 
      className="drop-shadow-2xs" 
    />
  ) : (
    <SchoolLogo
      size={effectiveLogoSize}
      schoolNameText={settings.schoolName}
      semisCodeText={`SEMIS: ${settings.semisCode}`}
      colorTheme={settings.logoColorTheme}
      className="drop-shadow-2xs"
    />
  );

  return (
    <div
      id="teacher-leave-canvas"
      className={`teacher-leave-canvas teacher-leave-print-page bg-[#f7faf7] text-slate-950 border border-slate-900 rounded-none px-4 pt-3 pb-3 print:px-4 print:pt-3 print:pb-3 relative shadow-md font-sans box-border overflow-hidden ${className}`}
      style={{
        width: '210mm',
        maxWidth: '100%',
        minHeight: `${targetHeight}mm`,
        maxHeight: `${targetHeight}mm`,
        height: `${targetHeight}mm`,
        margin: '0 auto',
        boxSizing: 'border-box',
        fontSize: `${baseFontSize}px`,
        pageBreakInside: 'avoid',
        breakInside: 'avoid',
        color: '#091e13'
      }}
    >
      {/* Draggable Signature and Stamp Overlay */}
      <DraggableSignatureStampOverlay
        settings={settings}
        defaultSigPos={{ x: 74, y: 88, width: 125 }}
        defaultStampPos={{ x: 50, y: 85, width: 85 }}
      />

      {/* Top Header: Left = Official Sindh Gov Logo / Picture, Center = Title & Meta, Right = School Logo */}
      <div className="relative z-10 flex items-center justify-between gap-2 pb-1.5 border-b border-slate-400">
        {/* Left Logo */}
        <div className="shrink-0 flex items-center justify-center pl-1">
          {leftLogo}
        </div>

        {/* Center: Department Heading & Movement Register Details */}
        <div className="flex-1 text-center px-1">
          <h1 className="text-sm sm:text-[15px] font-black uppercase tracking-wider text-slate-950 font-serif leading-tight">
            GOVERNMENT OF SINDH
          </h1>
          <h2 className="text-[11px] sm:text-[12.5px] font-bold uppercase tracking-wide text-slate-900 font-serif leading-tight mt-0.5">
            SCHOOL EDUCATION & LITERACY DEPARTMENT
          </h2>

          {/* Movement Register & Dated Header lines - WRAPPED INTO 2 LINES (CENTER ALIGNED) */}
          <div className="mt-1 flex flex-col items-center justify-center text-center text-[10.5px] sm:text-[11px] font-sans font-medium text-slate-900 leading-tight space-y-1 mx-auto">
            {/* Line 1: Dated */}
            <div className="flex items-center justify-center gap-1.5">
              <span className="font-bold">Dated:</span>
              <span className="inline-block min-w-[130px] border-b border-slate-900 text-center font-mono font-black px-2">
                {config.applicationDate || new Date().toISOString().split('T')[0]}
              </span>
            </div>
            {/* Line 2: Movement Register/Rawangi/Outward No */}
            <div className="flex items-center justify-center gap-1.5">
              <span className="font-bold">Movement Register/Rawangi/Outward No:</span>
              <span className="inline-block min-w-[180px] border-b border-slate-900 text-center font-mono font-black px-2">
                {config.outwardNo || `GBELS/AGSPM/LEAVE/${new Date().getFullYear()}/001`}
              </span>
            </div>
          </div>

          {/* Application for Leave Title */}
          <div className="mt-1 text-center">
            <h3 className="text-xs sm:text-[13.5px] font-black uppercase tracking-wider underline underline-offset-2 leading-tight">
              APPLICATION FOR LEAVE
            </h3>
            <p className="text-[9.5px] sm:text-[10px] font-semibold text-slate-800 leading-tight">
              (For Non-Gazetted teachers and officials)
            </p>
          </div>
        </div>

        {/* Right Logo */}
        <div className="shrink-0 flex items-center justify-center pr-1">
          {rightLogo}
        </div>
      </div>

      {/* Main Official Form Table (Exact lines matching uploaded photo with Enlarged & Bold Font Size) */}
      <div className="relative z-10 mt-1.5 border border-slate-900 text-[10px] sm:text-[10.5px]">
        {/* Row 1: District | Taluka | Union Council | School Location */}
        <div className="grid grid-cols-4 border-b border-slate-900 bg-[#eaf4ea]/60 text-center font-bold">
          <div className="p-1 border-r border-slate-900">
            <span className="block text-[8.5px] uppercase text-slate-700 font-semibold">District</span>
            <span className="text-[10.5px] sm:text-[11px] text-slate-950 font-black">{settings.district || 'Tharparkar'}</span>
          </div>
          <div className="p-1 border-r border-slate-900">
            <span className="block text-[8.5px] uppercase text-slate-700 font-semibold">Taluka</span>
            <span className="text-[10.5px] sm:text-[11px] text-slate-950 font-black">{settings.taluka || 'Dahli'}</span>
          </div>
          <div className="p-1 border-r border-slate-900">
            <span className="block text-[8.5px] uppercase text-slate-700 font-semibold">Union Council</span>
            <span className="text-[10.5px] sm:text-[11px] text-slate-950 font-black">{settings.unionCouncil || 'Pithoro'}</span>
          </div>
          <div className="p-1">
            <span className="block text-[8.5px] uppercase text-slate-700 font-semibold">School Location</span>
            <span className="text-[10.5px] sm:text-[11px] text-slate-950 font-black">{locationText}</span>
          </div>
        </div>

        {/* Row 2: Full Name */}
        <div className="grid grid-cols-12 border-b border-slate-900">
          <div className="col-span-3 p-1 font-bold bg-[#eaf4ea]/40 border-r border-slate-900 flex items-center">
            Full Name
          </div>
          <div className="col-span-9 p-1 font-black uppercase text-slate-950 pl-2 text-[11px] sm:text-[11.5px]">
            {teacher.name}
            {teacher.fatherName && (
              <span className="text-slate-700 font-normal normal-case ml-2 text-[9.5px]">
                S/O, D/O, W/O {teacher.fatherName}
              </span>
            )}
          </div>
        </div>

        {/* Row 3: Personnel ID */}
        <div className="grid grid-cols-12 border-b border-slate-900">
          <div className="col-span-3 p-1 font-bold bg-[#eaf4ea]/40 border-r border-slate-900 flex items-center">
            Personnel ID
          </div>
          <div className="col-span-9 p-1 font-mono font-black text-slate-950 pl-2 text-[11px]">
            {teacher.personalNo || '-'}
          </div>
        </div>

        {/* Row 4: Info Reg ID */}
        <div className="grid grid-cols-12 border-b border-slate-900">
          <div className="col-span-3 p-1 font-bold bg-[#eaf4ea]/40 border-r border-slate-900 flex items-center">
            Info Reg ID
          </div>
          <div className="col-span-9 p-1 font-mono font-bold text-slate-950 pl-2 text-[10.5px]">
            {config.infoRegId || teacher.personalNo || '-'}
          </div>
        </div>

        {/* Row 5: Staff ID */}
        <div className="grid grid-cols-12 border-b border-slate-900">
          <div className="col-span-3 p-1 font-bold bg-[#eaf4ea]/40 border-r border-slate-900 flex items-center">
            Staff ID
          </div>
          <div className="col-span-9 p-1 font-mono font-bold text-slate-950 pl-2 text-[10.5px]">
            {config.staffId || teacher.id || `STF-${teacher.personalNo}`}
          </div>
        </div>

        {/* Row 6: CNIC */}
        <div className="grid grid-cols-12 border-b border-slate-900">
          <div className="col-span-3 p-1 font-bold bg-[#eaf4ea]/40 border-r border-slate-900 flex items-center">
            CNIC
          </div>
          <div className="col-span-9 p-1 font-mono font-black text-slate-950 pl-2 text-[11px]">
            {teacher.cnic || '-'}
          </div>
        </div>

        {/* Row 7: Designation | Staff Type */}
        <div className="grid grid-cols-12 border-b border-slate-900">
          <div className="col-span-3 p-1 font-bold bg-[#eaf4ea]/40 border-r border-slate-900 flex items-center">
            Designation
          </div>
          <div className="col-span-4 p-1 font-black uppercase text-slate-950 border-r border-slate-900 pl-2 text-[10.5px]">
            {teacher.designation} (BPS-{teacher.bpsGrade})
          </div>
          <div className="col-span-2 p-1 font-bold bg-[#eaf4ea]/40 border-r border-slate-900 flex items-center text-center justify-center text-[10px]">
            Staff Type
          </div>
          <div className="col-span-3 p-1 font-bold text-slate-950 pl-2 text-[10.5px]">
            {teacher.staffCategory || 'Teaching Staff'}
          </div>
        </div>

        {/* Row 8: Mobile Number */}
        <div className="grid grid-cols-12 border-b border-slate-900">
          <div className="col-span-3 p-1 font-bold bg-[#eaf4ea]/40 border-r border-slate-900 flex items-center">
            Mobile Number
          </div>
          <div className="col-span-9 p-1 font-mono font-bold text-slate-950 pl-2 text-[10.5px]">
            {teacher.mobile || '-'}
          </div>
        </div>

        {/* Row 9: BPS */}
        <div className="grid grid-cols-12 border-b border-slate-900">
          <div className="col-span-3 p-1 font-bold bg-[#eaf4ea]/40 border-r border-slate-900 flex items-center">
            BPS
          </div>
          <div className="col-span-9 p-1 font-mono font-black text-slate-950 pl-2 text-[11px]">
            BPS-{teacher.bpsGrade}
          </div>
        </div>

        {/* Row 10: Total Service | Date of Appointment */}
        <div className="grid grid-cols-12 border-b border-slate-900">
          <div className="col-span-3 p-1 font-bold bg-[#eaf4ea]/40 border-r border-slate-900 flex items-center">
            Total Service
          </div>
          <div className="col-span-4 p-1 font-bold text-slate-950 border-r border-slate-900 pl-2 text-[10.5px]">
            {serviceDuration}
          </div>
          <div className="col-span-2 p-1 font-bold bg-[#eaf4ea]/40 border-r border-slate-900 flex items-center text-center justify-center text-[10px]">
            Date of Appt
          </div>
          <div className="col-span-3 p-1 font-mono font-bold text-slate-950 pl-2 text-[10.5px]">
            {teacher.joiningDate || '-'}
          </div>
        </div>

        {/* Row 11: Place of Posting | SEMIS Code | Institution (School Name) */}
        <div className="grid grid-cols-12 border-b border-slate-900">
          <div className="col-span-3 p-1 font-bold bg-[#eaf4ea]/40 border-r border-slate-900 flex items-center">
            Place of Posting
          </div>
          <div className="col-span-3 p-1 border-r border-slate-900">
            <span className="block text-[8px] uppercase text-slate-600 font-semibold">SEMIS Code</span>
            <span className="font-mono font-black text-slate-950 text-[10.5px]">{settings.semisCode}</span>
          </div>
          <div className="col-span-6 p-1">
            <span className="block text-[8px] uppercase text-slate-600 font-semibold">Institution (School Name)</span>
            <span className="font-black uppercase text-slate-950 text-[10.5px]">{settings.schoolName}</span>
          </div>
        </div>

        {/* Row 12: Nature of Leave (All 38 options with exact checkboxes) */}
        <div className="grid grid-cols-12 border-b border-slate-900">
          <div className="col-span-3 p-1.5 font-bold bg-[#eaf4ea]/40 border-r border-slate-900 flex flex-col justify-center leading-tight">
            <span className="text-[10.5px]">Nature of Leave</span>
            <span className="text-[8px] font-normal text-slate-700 mt-1 italic">
              (Attach Medical Certificate of Medical Leave)
            </span>
          </div>
          <div className="col-span-9 p-1.5 bg-white text-[8px] sm:text-[8.5px] leading-tight">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-2 gap-y-0.5">
              {SELD_LEAVE_TYPES.map((type, idx) => {
                const num = idx + 1;
                const isSelected = activeIndex === num;
                return (
                  <div
                    key={num}
                    className={`flex items-start gap-1 py-0.2 px-0.5 rounded-xs transition-colors ${
                      isSelected
                        ? 'bg-emerald-100 font-black text-slate-950 border border-emerald-600'
                        : 'text-slate-800'
                    }`}
                  >
                    <span className="font-mono font-bold text-[7.5px] shrink-0 text-slate-700">
                      {num}.
                    </span>
                    <span
                      className={`inline-flex items-center justify-center w-2.5 h-2.5 border shrink-0 text-[7px] font-black ${
                        isSelected
                          ? 'border-emerald-800 bg-emerald-700 text-white'
                          : 'border-slate-800 bg-white'
                      }`}
                    >
                      {isSelected ? '✓' : ''}
                    </span>
                    <span className="truncate leading-tight">
                      {type}
                      {num === 38 && config.otherLeaveTypeDetails && ` (${config.otherLeaveTypeDetails})`}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Row 13: Leave Applied Total Days & From - To */}
        <div className="grid grid-cols-12 border-b border-slate-900">
          <div className="col-span-3 p-1 font-bold bg-[#eaf4ea]/40 border-r border-slate-900 flex items-center">
            <span>Leave Applied Total Days ( <strong className="font-mono font-black text-slate-950 text-[11px] underline">{config.daysCount}</strong> )</span>
          </div>
          <div className="col-span-9 p-1 flex items-center gap-6 pl-3 font-semibold text-slate-900">
            <div>
              <span className="text-[10px]">From:&nbsp;</span>
              <strong className="font-mono text-slate-950 text-[11px] border-b border-slate-800 pb-0.2 px-1">
                {config.fromDate}
              </strong>
            </div>
            <div>
              <span className="text-[10px]">To:&nbsp;</span>
              <strong className="font-mono text-slate-950 text-[11px] border-b border-slate-800 pb-0.2 px-1">
                {config.toDate}
              </strong>
            </div>
          </div>
        </div>

        {/* Row 14: Record of Previous Leave (Total | Availed | Balance) */}
        <div className="grid grid-cols-12">
          <div className="col-span-3 p-1 font-bold bg-[#eaf4ea]/40 border-r border-slate-900 flex flex-col justify-center leading-tight">
            <span className="text-[10.5px]">Record of Previous Leave</span>
            <span className="text-[8px] font-normal text-slate-600 mt-0.5">
              *(1st Jan to 31 Dec) 25 Casual Leaves
            </span>
          </div>
          <div className="col-span-9 grid grid-cols-3 text-center">
            <div className="p-1 border-r border-slate-900">
              <span className="block text-[8.5px] uppercase text-slate-600 font-semibold">Total</span>
              <span className="font-mono font-black text-slate-950 text-[11px]">{prevTotal}</span>
            </div>
            <div className="p-1 border-r border-slate-900">
              <span className="block text-[8.5px] uppercase text-slate-600 font-semibold">Availed</span>
              <span className="font-mono font-black text-blue-900 text-[11px]">{prevAvailed}</span>
            </div>
            <div className="p-1">
              <span className="block text-[8.5px] uppercase text-slate-600 font-semibold">Balance</span>
              <span className="font-mono font-black text-emerald-900 text-[11px]">{prevBalance}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Solemn Affirmation Statement */}
      <div className="relative z-10 mt-1.5 text-center">
        <p className="text-[9.5px] sm:text-[10px] font-semibold text-slate-900 italic tracking-wide">
          I state on solemn affirmation that I am neither absconder nor habitual absentee.
        </p>
      </div>

      {/* Bottom Section: 3-Column Signatures & Approvals Table */}
      <div className="relative z-10 mt-1.5 border border-slate-900 text-[9px] sm:text-[9.5px]">
        {/* Header Row */}
        <div className="grid grid-cols-3 border-b border-slate-900 text-center font-bold bg-[#eaf4ea]/60">
          <div className="p-1 border-r border-slate-900">
            <span className="block font-black text-[10px] uppercase text-slate-950">Signature of Applicant</span>
            <span className="block text-[8px] font-normal text-slate-700 italic">
              *(Biometric Right Thumb Impression of Applicant)
            </span>
          </div>

          <div className="p-1 border-r border-slate-900">
            <span className="block font-black text-[10px] uppercase text-slate-950">Approved By</span>
            <span className="block text-[8px] font-normal text-slate-700 italic">
              *(DEO/TEO/Gazetted HM Or Immediate Officer/Senior)
            </span>
            <span className="block text-[8px] font-bold text-slate-800">With Stamp</span>
          </div>

          <div className="p-1">
            <span className="block font-black text-[10px] uppercase text-slate-950">Recommended By</span>
            <span className="block text-[8px] font-normal text-slate-700 italic">
              *(In-charge of School) *forwarding Authority
            </span>
            <span className="block text-[8px] font-bold text-slate-800">With Stamp</span>
          </div>
        </div>

        {/* Content Row: Signature & Thumb Impression Spaces */}
        <div className="grid grid-cols-3 text-[9px] sm:text-[9.5px] min-h-[95px]">
          {/* Column 1: Applicant Signature & Right Thumb */}
          <div className="p-2 border-r border-slate-900 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <span className="font-bold text-slate-900">Signature:</span>
                <span className="border-b border-slate-800 w-32 inline-block text-center font-script text-slate-800 text-[11px] font-bold">
                  {teacher.name}
                </span>
              </div>
              <p className="text-[8px] text-slate-600 mt-1 text-right font-medium">
                {teacher.designation} (BPS-{teacher.bpsGrade})
              </p>
            </div>

            <div className="mt-2 flex items-center justify-between">
              <span className="font-bold text-slate-900 text-[8.5px]">Right Thumb:</span>
              <div className="w-14 h-12 border border-dashed border-slate-500 bg-white/70 flex items-center justify-center text-[7.5px] text-slate-400 font-semibold">
                Thumb
              </div>
            </div>
          </div>

          {/* Column 2: Approved By (DEO / TEO / Gazetted HM) */}
          <div className="p-2 border-r border-slate-900 flex flex-col justify-between text-center relative">
            <div className="text-left text-[8px] text-slate-600">
              <p>Sanction accorded as requested.</p>
              <p className="italic">Remarks: Without loss of academic schedule.</p>
            </div>

            <div className="mt-6 border-t border-slate-800 pt-1">
              <p className="font-black text-slate-950 uppercase text-[9.5px]">
                {config.approvedByTitle || 'Taluka Education Officer / DEO'}
              </p>
              <p className="text-[8px] text-slate-600">
                Taluka {settings.taluka}, District {settings.district}
              </p>
            </div>
          </div>

          {/* Column 3: Recommended By (In-charge of School / Head Master) */}
          <div className="p-2 flex flex-col justify-between text-center relative">
            <div className="text-left text-[8px] text-slate-600">
              <p>Recommended & Forwarded.</p>
              <p className="italic">Charge handed over to reliever.</p>
            </div>

            <div className="mt-6 border-t border-slate-800 pt-1">
              <p className="font-black text-slate-950 uppercase text-[9.5px]">
                {config.headmasterName || settings.headmasterName || 'Head Master / In-charge'}
              </p>
              <p className="text-[8px] text-slate-600">
                {config.headmasterDesignation || settings.headmasterDesignation || 'In-charge of School'}
              </p>
              <p className="text-[7.5px] text-slate-500 font-mono">
                {settings.schoolName} (SEMIS: {settings.semisCode})
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
