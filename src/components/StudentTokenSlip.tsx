import React from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  Printer,
  X,
  User,
  Calendar,
  MapPin,
  Phone,
  ShieldCheck,
  CheckCircle2,
  Sparkles,
  QrCode,
  School,
  Download
} from 'lucide-react';
import { Student, InstitutionalSettings } from '../types';
import { SchoolLogo } from './SchoolLogo';
import { SindhGovLogo } from './SindhGovLogo';
import { triggerPrint } from '../lib/utils';

interface StudentTokenSlipProps {
  student: Student;
  settings: InstitutionalSettings;
  onClose?: () => void;
  isModal?: boolean;
}

export const StudentTokenSlip: React.FC<StudentTokenSlipProps> = ({
  student,
  settings,
  onClose,
  isModal = true
}) => {
  const currentDate = new Date().toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });

  const studentDisplayName = student.name || (student as any).fullName || '';
  const studentPhoto = student.profilePhoto || student.photoUrl || (student as any).photo;

  const tokenSerial = `TKN-${student.grNo}-${new Date().getFullYear()}`;
  const qrVerificationData = `GBELS-AGSPM-TOKEN | GR: ${student.grNo} | Name: ${studentDisplayName} | Father: ${student.fatherName} | Caste: ${student.casteSurname || 'N/A'} | Class: ${student.currentClass} | SEMIS: ${settings.semisCode || '406011538'}`;

  const handlePrint = () => {
    triggerPrint();
  };

  const tokenContent = (
    <div className="student-token-printable bg-white text-slate-900 border-2 border-slate-900 rounded-2xl p-5 max-w-[440px] mx-auto shadow-2xl relative overflow-hidden print:border-2 print:border-black print:shadow-none print:max-w-[400px] print:p-4 print:m-0">
      {/* Decorative top security border */}
      <div className="absolute top-0 left-0 right-0 h-1.5 bg-gradient-to-r from-emerald-600 via-amber-500 to-blue-600 print:bg-black"></div>

      {/* Header */}
      <div className="flex items-start justify-between gap-2 border-b-2 border-slate-900 pb-3">
        <div className="shrink-0 mt-0.5">
          <SindhGovLogo size={42} className="print:w-10 print:h-10" />
        </div>

        <div className="flex-1 text-center px-1">
          <p className="text-[9px] font-black uppercase tracking-wider text-slate-800 leading-tight">
            Government of Sindh • School Education Department
          </p>
          <h2 className="text-xs font-black uppercase tracking-tight text-slate-950 font-serif leading-tight mt-0.5">
            {settings.shortName || settings.schoolName}
          </h2>
          <p className="text-[9px] font-bold text-emerald-900 font-sans leading-tight mt-0.5" dir="rtl">
            {settings.sindhiUrduName || 'گورنمينٽ بوائز ايليمينٽري اسڪول عبد الغفور سميجو پارو مهلاڻي'}
          </p>
          <p className="text-[8.5px] font-mono text-slate-700 font-semibold mt-0.5">
            SEMIS: <strong>{settings.semisCode}</strong> • Session: <strong>{settings.currentAcademicYear}</strong>
          </p>
        </div>

        <div className="shrink-0 mt-0.5">
          <SchoolLogo size={42} className="print:w-10 print:h-10" />
        </div>
      </div>

      {/* Token Banner Title */}
      <div className="bg-slate-900 text-white text-center py-1.5 px-3 my-2.5 rounded-lg flex items-center justify-between print:bg-black print:text-white print:my-2">
        <div className="text-[8px] font-mono tracking-wider font-semibold opacity-90">
          ID: {tokenSerial}
        </div>
        <div className="text-[10px] font-black uppercase tracking-wide">
          STUDENT COUNTER TOKEN (شاگرد ٽوڪن)
        </div>
        <div className="text-[8px] font-mono font-semibold opacity-90">
          {currentDate}
        </div>
      </div>

      {/* GR Number & Class Highlight Row */}
      <div className="grid grid-cols-2 gap-2 mb-3 print:mb-2">
        <div className="bg-blue-50 border-2 border-blue-600 p-2 rounded-xl text-center print:border-black print:bg-transparent">
          <span className="text-[8.5px] font-extrabold uppercase text-blue-900 tracking-wider block">
            General Register No (جنرل رجسٽر)
          </span>
          <span className="text-xl font-black text-blue-950 font-mono tracking-tight block">
            GR-{student.grNo}
          </span>
        </div>
        <div className="bg-emerald-50 border-2 border-emerald-600 p-2 rounded-xl text-center print:border-black print:bg-transparent">
          <span className="text-[8.5px] font-extrabold uppercase text-emerald-900 tracking-wider block">
            Enrolled Class (داخلا ڪلاس)
          </span>
          <span className="text-xl font-black text-emerald-950 font-mono tracking-tight block truncate">
            {student.currentClass}
          </span>
        </div>
      </div>

      {/* Student Photo & Main Data */}
      <div className="flex gap-3 items-start mb-3 border border-slate-200 rounded-xl p-2.5 bg-slate-50/60 print:bg-transparent print:border-slate-800 print:mb-2">
        {/* Photo Box */}
        <div className="shrink-0 text-center">
          <div className="w-20 h-24 rounded-lg border-2 border-slate-800 bg-white overflow-hidden shadow-xs flex items-center justify-center print:w-18 print:h-22">
            {studentPhoto ? (
              <img
                src={studentPhoto}
                alt={studentDisplayName}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="flex flex-col items-center justify-center text-slate-400 p-1">
                <User size={28} />
                <span className="text-[7.5px] font-semibold mt-1">Photo</span>
              </div>
            )}
          </div>
          <span className="inline-block mt-1 text-[8px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-300 print:border-black print:text-black">
            ✓ Active
          </span>
        </div>

        {/* Primary Student Details */}
        <div className="flex-1 min-w-0 space-y-1 text-[10px]">
          <div>
            <span className="text-[8.5px] text-slate-500 font-semibold block leading-tight">Student Name (شاگرد جو نالو):</span>
            <p className="font-black text-slate-950 text-xs truncate leading-tight">
              {studentDisplayName}
            </p>
            {student.sindhiName && (
              <p className="font-bold text-blue-900 font-sans text-[11px] leading-tight" dir="rtl">
                {student.sindhiName}
              </p>
            )}
          </div>

          <div>
            <span className="text-[8.5px] text-slate-500 font-semibold block leading-tight">Father's Name (والد جو نالو):</span>
            <p className="font-bold text-slate-900 truncate leading-tight">
              {student.fatherName}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-1 pt-0.5">
            <div>
              <span className="text-[8px] text-slate-500 font-semibold block leading-tight">Caste / Surname:</span>
              <p className="font-bold text-amber-900 bg-amber-100/80 px-1.5 py-0.5 rounded border border-amber-300 font-mono text-[9.5px] truncate print:border-black print:bg-transparent print:text-black">
                {student.casteSurname || 'Samejo'}
              </p>
            </div>
            <div>
              <span className="text-[8px] text-slate-500 font-semibold block leading-tight">Gender:</span>
              <p className="font-bold text-slate-800 font-mono text-[9.5px]">
                {student.gender || 'Male'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Comprehensive Secondary Details Grid */}
      <div className="grid grid-cols-2 gap-1.5 text-[9px] mb-3 print:mb-2">
        <div className="bg-white border border-slate-200 p-1.5 rounded-lg">
          <span className="text-slate-500 font-medium block">B-Form / CNIC:</span>
          <span className="font-mono font-bold text-slate-900 truncate block">
            {student.bFormNo || student.bFormNumber || 'Recorded in File'}
          </span>
        </div>

        <div className="bg-white border border-slate-200 p-1.5 rounded-lg">
          <span className="text-slate-500 font-medium block">Father's CNIC:</span>
          <span className="font-mono font-bold text-slate-900 truncate block">
            {student.fatherCnic || 'Recorded in GR'}
          </span>
        </div>

        <div className="bg-white border border-slate-200 p-1.5 rounded-lg">
          <span className="text-slate-500 font-medium block">Date of Birth:</span>
          <span className="font-mono font-bold text-slate-900 block">
            {student.dateOfBirth || '—'}
          </span>
        </div>

        <div className="bg-white border border-slate-200 p-1.5 rounded-lg">
          <span className="text-slate-500 font-medium block">Date of Admission:</span>
          <span className="font-mono font-bold text-slate-900 block">
            {student.admissionDate || '—'}
          </span>
        </div>

        <div className="bg-white border border-slate-200 p-1.5 rounded-lg">
          <span className="text-slate-500 font-medium block">Emergency Contact:</span>
          <span className="font-mono font-bold text-blue-700 block truncate">
            {student.contactNumber || settings.contactNumber || '—'}
          </span>
        </div>

        <div className="bg-white border border-slate-200 p-1.5 rounded-lg">
          <span className="text-slate-500 font-medium block">Village / Address:</span>
          <span className="font-semibold text-slate-900 block truncate">
            {student.residentialAddress || student.address || 'Village Mehlani'}
          </span>
        </div>
      </div>

      {/* QR Code Verification & Attestation Statement */}
      <div className="flex items-center gap-2.5 p-2 rounded-xl bg-slate-50 border border-slate-300 mb-3 print:bg-transparent print:border-black print:mb-2">
        <div className="p-1 bg-white rounded-lg border border-slate-200 shrink-0">
          <QRCodeSVG value={qrVerificationData} size={48} level="M" />
        </div>
        <div className="text-[8px] text-slate-600 leading-tight">
          <p className="font-bold text-slate-900">Official Computerized Token Slip</p>
          <p className="mt-0.5">
            This token certifies that the above pupil is a bonafide student officially enrolled in the General Register of GBELS Abdul Ghafoor Samejo Paro Mehlani.
          </p>
        </div>
      </div>

      {/* Signatures & Seal Row */}
      <div className="grid grid-cols-2 gap-4 text-center pt-2 border-t-2 border-slate-800">
        <div>
          <div className="h-8 flex items-end justify-center">
            <span className="text-[8px] font-mono text-slate-400 italic">Signature Verified</span>
          </div>
          <div className="border-t border-slate-400 pt-1">
            <p className="text-[8.5px] font-bold uppercase text-slate-800">Class Incharge / Clerk</p>
            <p className="text-[7.5px] text-slate-500">Sign & Date</p>
          </div>
        </div>

        <div>
          <div className="h-8 flex items-end justify-center">
            {settings.signatureUrl ? (
              <img src={settings.signatureUrl} alt="HM Signature" className="h-7 object-contain mx-auto" />
            ) : (
              <span className="text-[8px] font-mono text-slate-400 italic">HM Official Seal</span>
            )}
          </div>
          <div className="border-t border-slate-400 pt-1">
            <p className="text-[8.5px] font-bold uppercase text-slate-950 font-black">
              {settings.headmasterName || 'Head Master'}
            </p>
            <p className="text-[7.5px] text-slate-600 font-semibold">GBELS AGSPM (Seal & Sign)</p>
          </div>
        </div>
      </div>

      {/* Security barcode footer strip */}
      <div className="mt-2.5 pt-1.5 border-t border-dashed border-slate-300 text-center print:border-black">
        <p className="font-mono text-[8px] text-slate-400 tracking-widest uppercase">
          * GBELS-AGSPM • GR-{student.grNo} • SECURE TOKEN *
        </p>
      </div>
    </div>
  );

  if (!isModal) {
    return tokenContent;
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-xs overflow-y-auto">
      {/* Print Specific CSS isolation so only the token slip prints */}
      <style>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          .student-token-printable, .student-token-printable * {
            visibility: visible !important;
          }
          .student-token-printable {
            position: fixed !important;
            left: 50% !important;
            top: 20px !important;
            transform: translateX(-50%) !important;
            width: 100% !important;
            max-width: 420px !important;
            border: 2px solid black !important;
            box-shadow: none !important;
            margin: 0 !important;
            padding: 16px !important;
            background: white !important;
            z-index: 999999 !important;
          }
          .no-print-token-btn {
            display: none !important;
          }
        }
      `}</style>

      <div className="bg-slate-900 border border-slate-700 rounded-3xl p-6 max-w-lg w-full text-white shadow-2xl relative my-auto animate-in fade-in zoom-in-95 duration-200">
        {/* Modal Top Bar */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-800 mb-4 no-print-token-btn">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-blue-600 text-white shadow-md">
              <Sparkles size={18} />
            </div>
            <div>
              <h3 className="font-bold text-sm text-white">Student Token Slip (شاگرد ٽوڪن سلپ)</h3>
              <p className="text-[11px] text-slate-400">Official printable identification & counter verification token</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handlePrint}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold shadow-md transition-all cursor-pointer"
            >
              <Printer size={14} />
              <span>Print Token</span>
            </button>
            {onClose && (
              <button
                onClick={onClose}
                className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors cursor-pointer"
                title="Close"
              >
                <X size={18} />
              </button>
            )}
          </div>
        </div>

        {/* The Printable Token Card */}
        <div className="bg-slate-950/60 p-4 rounded-2xl border border-slate-800 flex justify-center">
          {tokenContent}
        </div>

        {/* Modal Bottom Actions */}
        <div className="mt-4 pt-3 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs no-print-token-btn">
          <span className="text-slate-400 text-[11px]">
            Ready for paper print • Standard card & receipt format
          </span>
          <div className="flex items-center gap-2">
            {onClose && (
              <button
                onClick={onClose}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs transition-colors cursor-pointer"
              >
                Close
              </button>
            )}
            <button
              onClick={handlePrint}
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <Printer size={15} />
              <span>Print Token Slip Now</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
