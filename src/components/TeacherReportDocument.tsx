import { QRCodeSVG } from 'qrcode.react';
import React from 'react';
import { Teacher, InstitutionalSettings, OutwardDakRecord } from '../types';
import { SchoolHeader } from './SchoolHeader';
import { BoardWatermark } from './BoardWatermark';
import { calculateServiceDuration } from '../lib/utils';
import { DraggableSignatureStampOverlay } from './DraggableSignatureStampOverlay';

export interface TeacherReportConfig {
  reportType: 'joining' | 'relieving';
  outwardNo: string;
  reportDate: string;
  orderNo: string;
  orderDate: string;
  issuingAuthority: string;
  effectDate: string;
  timeOfDay: 'Forenoon' | 'Afternoon';
  previousStation: string;
  newPostingStation: string;
  addressedToTitle: string;
  addressedToThrough: string;
  subject: string;
  referenceText: string;
  contentParagraph1: string;
  contentParagraph2: string;
  copiesTo: string[];
  headmasterName: string;
  headmasterDesignation: string;
  showStamp: boolean;
  showWatermark: boolean;
  showQrCode: boolean;
  remarks?: string;
  logoSize?: number;
  reportHeight?: number;
  reportWidth?: number;
  fontSize?: number; // 8 to 16 px
  ccSpacing?: number; // -15 to +50 px (move C.C. up/down)
  signatureSpacing?: number; // -15 to +50 px (move signature up/down)
}

interface TeacherReportDocumentProps {
  teacher: Teacher;
  settings: InstitutionalSettings;
  config: TeacherReportConfig;
  className?: string;
}

export const TeacherReportDocument: React.FC<TeacherReportDocumentProps> = ({
  teacher,
  settings,
  config,
  className = ''
}) => {
  const isJoining = config.reportType === 'joining';
  const docTitle = isJoining
    ? 'OFFICIAL JOINING REPORT / CHARGE ASSUMPTION'
    : 'OFFICIAL RELIEVING REPORT / CHARGE RELINQUISHMENT';
  const docSindhiTitle = isJoining ? 'جوائننگ رپورٽ / چارج سنڀالڻ' : 'ريليونگ رپورٽ / فراغت';

  const verificationString = `SELD-TEACHER-${isJoining ? 'JOINING' : 'RELIEVING'}|NAME:${teacher.name}|DESIG:${teacher.designation}|BPS:${teacher.bpsGrade}|PNO:${teacher.personalNo}|CNIC:${teacher.cnic}|DATE:${config.effectDate}|OUTWARD:${config.outwardNo}|SEMIS:${settings.semisCode}`;

  const effectiveLogoSize = config.logoSize || 80;
  const targetHeight = config.reportHeight || 297;
  const targetWidth = config.reportWidth || 210;
  const fontSize = Math.min(16, Math.max(8, config.fontSize || 11));
  const ccOffset = config.ccSpacing ?? 0;
  const sigOffset = config.signatureSpacing ?? 0;

  return (
    <div
      id="teacher-report-canvas"
      className={`teacher-report-canvas teacher-report-print-page bg-white text-slate-900 border-2 border-slate-900 rounded-none px-6 pt-5 pb-12 sm:px-7 sm:pt-6 sm:pb-14 print:px-6 print:pt-5 print:pb-12 relative shadow-md font-sans box-border overflow-hidden ${className}`}
      style={{
        width: `${targetWidth}mm`,
        maxWidth: '100%',
        height: `${targetHeight}mm`,
        maxHeight: `${targetHeight}mm`,
        margin: '0 auto',
        boxSizing: 'border-box',
        fontSize: `${fontSize}px`,
        pageBreakInside: 'avoid',
        breakInside: 'avoid'
      }}
    >
      {/* Optional Watermark */}
      {config.showWatermark && <BoardWatermark text="GOVERNMENT OF SINDH • SELD" opacity={0.035} />}

      {/* Interactive Draggable Official Signature & Stamp Overlay with Real Ink Blend */}
      <DraggableSignatureStampOverlay
        settings={settings}
        defaultSigPos={{ x: 74, y: 88, width: 140 }}
        defaultStampPos={{ x: 55, y: 85, width: 95 }}
      />

      {/* Official School Header - Certificate Standard with Large Suitable Logo */}
      <div className="relative z-10">
        <SchoolHeader
          settings={settings}
          title={docTitle}
          sindhiTitle={docSindhiTitle}
          variant="slc"
          logoSize={effectiveLogoSize}
        />
      </div>

      {/* Outward Dispatch Number and Date Header */}
      <div className="relative z-10 mt-1 pb-1 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 font-mono font-bold text-[10px]">
        <div className="flex items-center gap-1.5">
          <span className="text-slate-700 uppercase tracking-wider text-[9.5px]">OUTWARD NO:</span>
          <span className="bg-slate-100 text-slate-900 px-2 py-0.5 rounded border border-slate-300 font-black">
            {config.outwardNo || `GBELS/AGSPM/${isJoining ? 'JOIN' : 'REL'}/${new Date().getFullYear()}/001`}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-slate-700 uppercase tracking-wider text-[9.5px]">DATED:</span>
          <span className="bg-slate-100 text-slate-900 px-2 py-0.5 rounded border border-slate-300 font-black">
            {config.reportDate || new Date().toISOString().split('T')[0]}
          </span>
        </div>
      </div>

      {/* "To The" Section */}
      <div className="relative z-10 mt-1.5 leading-tight">
        <p className="font-bold text-slate-900 text-[10.5px]">To,</p>
        <div className="pl-3 font-bold text-slate-900 text-[10.5px] leading-tight">
          <p className="uppercase font-black text-slate-950 whitespace-pre-line leading-tight" style={{ fontSize: `${Math.min(15, fontSize)}px` }}>
            {config.addressedToTitle || 'The District Education Officer (Elementary, Secondary & Higher Secondary),'}
          </p>
          <p className="text-slate-800 text-[10px]">
            {settings.district ? `District ${settings.district}` : 'District Tharparkar @ Mithi.'}
          </p>
          {config.addressedToThrough && (
            <p className="text-slate-700 font-semibold text-[9.5px] mt-0.5 italic">
              Through: <span className="font-bold uppercase text-slate-900">{config.addressedToThrough}</span>
            </p>
          )}
        </div>
      </div>

      {/* Subject Section */}
      <div className="relative z-10 mt-1.5 bg-slate-50 border border-slate-300 p-1.5 rounded-xs">
        <p className="font-black uppercase text-slate-950 tracking-tight leading-snug underline underline-offset-1" style={{ fontSize: `${Math.min(15.5, fontSize)}px` }}>
          SUBJECT:&nbsp;&nbsp;{config.subject || (
            isJoining
              ? `JOINING REPORT IN RESPECT OF ${teacher.name.toUpperCase()}, ${teacher.designation.toUpperCase()} (BPS-${teacher.bpsGrade}), PERSONAL NO. ${teacher.personalNo}, CNIC NO. ${teacher.cnic}.`
              : `RELIEVING REPORT / HANDING OVER CHARGE IN RESPECT OF ${teacher.name.toUpperCase()}, ${teacher.designation.toUpperCase()} (BPS-${teacher.bpsGrade}), PERSONAL NO. ${teacher.personalNo}, CNIC NO. ${teacher.cnic}.`
          )}
        </p>
      </div>

      {/* Reference No. Section */}
      <div className="relative z-10 mt-1 px-2 py-0.5 bg-white border-l-3 border-slate-900 text-slate-800 text-[9.5px] font-medium leading-tight">
        <span className="font-black text-slate-950 uppercase tracking-wide">Reference:&nbsp;</span>
        {config.referenceText || (
          `Office Order No. ${config.orderNo || 'DEO(ES&HS)/ESTT/2026/894'}, Dated: ${config.orderDate || new Date().toISOString().split('T')[0]} issued by ${config.issuingAuthority || 'The District Education Officer (E,S&HS), Tharparkar @ Mithi'}.`
        )}
      </div>

      {/* Content / Body Paragraphs - Scalable with Font Size (8px to 16px) */}
      <div
        className="relative z-10 mt-1.5 space-y-1 text-slate-900 text-justify"
        style={{ fontSize: `${fontSize}px`, lineHeight: 1.42 }}
      >
        <p className="indent-3">
          {config.contentParagraph1 || (
            isJoining ? (
              <>
                In compliance and pursuance of the official Office Order cited above under reference, I have the honor to submit that <strong>Mr./Ms. {teacher.name}</strong> S/O / D/O / W/O <strong>{teacher.fatherName || '____________________'}</strong>, <strong>{teacher.designation} (BPS-{teacher.bpsGrade})</strong>, Personal No. <strong className="font-mono">{teacher.personalNo}</strong>, CNIC No. <strong className="font-mono">{teacher.cnic}</strong>, having been transferred / appointed from <strong>{config.previousStation || 'Previous Station / SELD Office'}</strong>, has reported for duty and officially assumed the charge of his/her post at <strong>{settings.schoolName} (SEMIS Code: {settings.semisCode})</strong>, Taluka {settings.taluka}, District {settings.district}, on <strong>{config.effectDate || config.reportDate}</strong> in the <strong>{config.timeOfDay || 'Forenoon'}</strong>.
              </>
            ) : (
              <>
                In compliance with the official Office Order cited above under reference, I have the honor to state that <strong>Mr./Ms. {teacher.name}</strong> S/O / D/O / W/O <strong>{teacher.fatherName || '____________________'}</strong>, <strong>{teacher.designation} (BPS-{teacher.bpsGrade})</strong>, Personal No. <strong className="font-mono">{teacher.personalNo}</strong>, CNIC No. <strong className="font-mono">{teacher.cnic}</strong>, has been officially relieved of his/her duties from <strong>{settings.schoolName} (SEMIS Code: {settings.semisCode})</strong>, Taluka {settings.taluka}, District {settings.district}, on <strong>{config.effectDate || config.reportDate}</strong> in the <strong>{config.timeOfDay || 'Afternoon'}</strong>, with directions to report for duty at his/her new place of posting viz. <strong>{config.newPostingStation || 'New Posting School / Office'}</strong>.
              </>
            )
          )}
        </p>

        <p className="indent-3">
          {config.contentParagraph2 || (
            isJoining ? (
              <>
                His/her joining report is hereby submitted and forwarded for your kind perusal, official record, and favorable further necessary action regarding salary fixation, pay drawal from the District Accounts Office, and necessary service book entries.
              </>
            ) : (
              <>
                It is certified that nothing is outstanding or recoverable against the said official in respect of school stock, registers, government grants, or any financial liabilities. His/her relieving report is submitted for kind information and official record.
              </>
            )
          )}
        </p>
      </div>

      {/* Official Teacher Particulars Roster Grid */}
      <div className="relative z-10 mt-1.5 overflow-hidden border border-slate-400 rounded-xs">
        <div className="bg-slate-900 text-white font-black text-[8.5px] uppercase tracking-wider px-2 py-0.5 text-center">
          OFFICIAL PARTICULARS OF THE OFFICIAL / TEACHER CONCERNED
        </div>
        <div
          className="grid grid-cols-2 md:grid-cols-4 gap-y-0.5 gap-x-2.5 p-1.5 bg-slate-50"
          style={{ fontSize: `${Math.max(7.5, fontSize - 2)}px` }}
        >
          <div>
            <span className="text-slate-500 font-semibold block text-[8px]">TEACHER NAME:</span>
            <strong className="text-slate-950 uppercase">{teacher.name}</strong>
          </div>
          <div>
            <span className="text-slate-500 font-semibold block text-[8px]">FATHER'S NAME:</span>
            <strong className="text-slate-950 uppercase">{teacher.fatherName || 'N/A'}</strong>
          </div>
          <div>
            <span className="text-slate-500 font-semibold block text-[8px]">DESIGNATION / BPS:</span>
            <strong className="text-slate-950 uppercase">{teacher.designation} (BPS-{teacher.bpsGrade})</strong>
          </div>
          <div>
            <span className="text-slate-500 font-semibold block text-[8px]">PERSONAL NUMBER:</span>
            <strong className="text-slate-950 font-mono">{teacher.personalNo}</strong>
          </div>
          <div>
            <span className="text-slate-500 font-semibold block text-[8px]">CNIC NUMBER:</span>
            <strong className="text-slate-950 font-mono">{teacher.cnic}</strong>
          </div>
          <div>
            <span className="text-slate-500 font-semibold block text-[8px]">CONTACT NUMBER:</span>
            <strong className="text-slate-950 font-mono">{teacher.mobile || 'N/A'}</strong>
          </div>
          <div>
            <span className="text-slate-500 font-semibold block text-[8px]">QUALIFICATION:</span>
            <strong className="text-slate-950 uppercase">{teacher.qualification || 'B.A / B.Ed'}</strong>
          </div>
          <div>
            <span className="text-slate-500 font-semibold block text-[8px]">
              {isJoining ? 'JOINING TIME / DATE:' : 'RELIEVING TIME / DATE:'}
            </span>
            <strong className="text-slate-950 font-mono">{config.timeOfDay}, {config.effectDate}</strong>
          </div>
          <div>
            <span className="text-slate-500 font-semibold block text-[8px]">TOTAL GOVT SERVICE:</span>
            <strong className="text-blue-900 font-bold">
              {calculateServiceDuration(teacher.joiningDate, config.effectDate || config.reportDate || config.orderDate)?.formattedEnglish || 'N/A'}
            </strong>
          </div>
          <div>
            <span className="text-slate-500 font-semibold block text-[8px]">THIS SCHOOL SERVICE:</span>
            <strong className="text-emerald-900 font-bold">
              {calculateServiceDuration(teacher.currentSchoolJoiningDate || teacher.joiningDate, config.effectDate || config.reportDate || config.orderDate)?.formattedEnglish || 'N/A'}
            </strong>
          </div>
        </div>
      </div>

      {/* Bottom Section: Signatures & Carbon Copies with Independent Up/Down Space Controls */}
      <div className="relative z-10 mt-2 pt-1.5 border-t-2 border-slate-900 flex flex-row items-end justify-between gap-3 w-full">
        {/* 1. Copy Forwarded Section (C.C.) - Moveable via ccSpacing */}
        <div
          className="flex-1 max-w-[62%] text-left transition-all"
          style={{
            transform: `translateY(${ccOffset}px)`,
            marginTop: `${Math.max(0, ccOffset)}px`
          }}
        >
          <div className="font-mono font-bold text-slate-800 mb-0.5" style={{ fontSize: `${Math.max(7.5, fontSize - 3)}px` }}>
            <span>A copy is forwarded for information and necessary action to:</span>
          </div>

          <ol className="list-decimal pl-4 space-y-0.5 text-slate-800 leading-tight" style={{ fontSize: `${Math.max(7, fontSize - 3.5)}px` }}>
            {config.copiesTo && config.copiesTo.length > 0 ? (
              config.copiesTo.map((cc, idx) => (
                <li key={idx} className="pl-0.5">
                  {cc}
                </li>
              ))
            ) : (
              <>
                <li className="pl-0.5">The Director of Schools Education (Primary & Elementary / Secondary), Mirpurkhas Region.</li>
                <li className="pl-0.5">The District Education Officer (Elementary, Secondary & Higher Secondary), Tharparkar @ Mithi.</li>
                <li className="pl-0.5">The Taluka Education Officer (E,S&HS / Male / Female), Taluka Dahli.</li>
                <li className="pl-0.5">The District Accounts Officer, Tharparkar @ Mithi (for salary drawal and service roll maintenance).</li>
                <li className="pl-0.5">The Head Master / Incharge, {isJoining ? (config.previousStation || 'Previous Station') : (config.newPostingStation || 'New Station')}.</li>
                <li className="pl-0.5">Mr./Ms. <strong>{teacher.name}</strong>, {teacher.designation} (BPS-{teacher.bpsGrade}) for record and compliance.</li>
                <li className="pl-0.5">Office Master File / Personal File of Teacher.</li>
              </>
            )}
          </ol>
        </div>

        {/* 2. Head Master Signature & Seal - Moveable via signatureSpacing */}
        <div
          className="text-center relative min-w-[170px] shrink-0 transition-all"
          style={{
            transform: `translateY(${sigOffset}px)`,
            marginTop: `${Math.max(0, sigOffset)}px`
          }}
        >
          {config.showStamp && (
            <div className="absolute right-0 -top-7 w-18 h-18 rounded-full border-2 border-dashed border-blue-800 text-blue-900 opacity-60 flex flex-col items-center justify-center p-1 pointer-events-none rotate-[-6deg]">
              <span className="text-[7px] font-black uppercase text-center leading-tight">HEAD MASTER</span>
              <span className="text-[6px] font-bold font-mono">GBELS AGSPM</span>
              <span className="text-[5.5px] font-mono font-bold">SEMIS: {settings.semisCode}</span>
            </div>
          )}
          <div className="h-9 border-b-2 border-slate-900 flex items-end justify-center pb-0.5">
            <span className="text-[8.5px] text-slate-500 font-mono italic font-bold">
            </span>
          </div>
          <p className="font-black text-slate-950 uppercase mt-0.5" style={{ fontSize: `${Math.min(13, fontSize - 0.5)}px` }}>
            {config.headmasterDesignation || 'Head Master / Principal'}
          </p>
          <p className="font-bold text-slate-700 uppercase leading-tight" style={{ fontSize: `${Math.max(8, fontSize - 2.5)}px` }}>
            {settings.schoolName}
          </p>
          <p className="font-mono text-slate-600 font-semibold leading-tight text-[8px]">
            SEMIS CODE: {settings.semisCode}
          </p>
          <p className="font-mono text-slate-500 leading-tight text-[7.5px]">
            TALUKA {settings.taluka}, {settings.district}
          </p>
        </div>
      </div>

      {/* QR Code Section at the Very Bottom Edge (Footer) */}
      {config.showQrCode && (
        <div className="absolute bottom-2 left-6 right-6 pt-1 border-t border-slate-300 flex items-center justify-between text-[7px] font-mono text-slate-600 bg-white/95">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 border border-slate-800 p-0.5 bg-white shrink-0">
              <QRCodeSVG
                value={verificationString}
                className="w-full h-full"
              />
            </div>
            <div className="leading-tight text-left">
              <p className="font-bold text-slate-900 text-[7.5px] uppercase tracking-wider">
                SELD OFFICIAL DISPATCH • DIGITAL VERIFICATION
              </p>
              <p className="text-slate-600">
                SEMIS: <strong className="text-slate-800">{settings.semisCode}</strong> | OUTWARD: <strong className="text-slate-800">{config.outwardNo || 'AUTO'}</strong>
              </p>
            </div>
          </div>

          <div className="text-right leading-tight">
            <p className="font-bold text-slate-800 uppercase">
              {settings.schoolName}
            </p>
            <p className="text-slate-500">
              Taluka {settings.taluka}, District {settings.district}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
