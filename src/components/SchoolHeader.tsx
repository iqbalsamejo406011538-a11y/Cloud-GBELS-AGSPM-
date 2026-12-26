import React from 'react';
import { InstitutionalSettings } from '../types';
import { SchoolLogo } from './SchoolLogo';

interface SchoolHeaderProps {
  settings: InstitutionalSettings;
  title?: string;
  sindhiTitle?: string;
  subtitle?: string;
  refNo?: string;
  session?: string;
  logoSize?: number;
  showLogo?: boolean;
  rightElement?: React.ReactNode;
  variant?: 'slc' | 'standard' | 'compact' | 'omr';
  className?: string;
}

export const SchoolHeader: React.FC<SchoolHeaderProps> = ({
  settings,
  title,
  sindhiTitle,
  subtitle,
  refNo,
  session,
  logoSize = 78,
  showLogo = true,
  rightElement,
  variant = 'standard',
  className = ''
}) => {
  return (
    <div className={`w-full relative z-10 ${className}`}>
      {/* Top Main Government & School Info Bar */}
      <div className={`flex items-start justify-between gap-3 pb-3 border-b-2 ${
        variant === 'slc' 
          ? 'border-amber-900/60' 
          : variant === 'omr'
          ? 'border-black pb-2'
          : 'border-slate-900'
      }`}>
        {/* Left: School Emblem Logo */}
        {showLogo && (
          <div className="shrink-0 mt-0.5">
            <SchoolLogo 
              size={logoSize} 
              schoolNameText={settings.schoolName}
              semisCodeText={`SEMIS CODE: ${settings.semisCode}`}
              colorTheme={settings.logoColorTheme}
              className={variant === 'slc' ? 'shadow-md' : ''}
            />
          </div>
        )}

        {/* Center: School Branding Hierarchy matching SLC */}
        <div className="flex-1 text-center px-1">
          <p className="text-[10px] sm:text-[11px] font-black uppercase tracking-widest text-slate-800 leading-tight">
            Government of Sindh • School Education & Literacy Department
          </p>
          
          <h1 className={`font-black uppercase tracking-tight text-slate-950 mt-0.5 font-serif leading-tight ${
            variant === 'compact' 
              ? 'text-sm sm:text-base' 
              : 'text-base sm:text-lg md:text-xl'
          }`}>
            {settings.schoolName}
          </h1>

          {settings.sindhiUrduName && (
            <p className="text-xs sm:text-sm font-bold text-slate-900 mt-0.5 font-sans leading-tight" dir="rtl">
              {settings.sindhiUrduName}
            </p>
          )}

          <p className="text-[10px] sm:text-[11px] text-slate-700 font-mono mt-1 font-semibold leading-tight">
            SEMIS Code: <strong>{settings.semisCode}</strong>
            {settings.unionCouncil && <> • UC: <strong>{settings.unionCouncil}</strong></>}
            {settings.taluka && <> • Taluka: <strong>{settings.taluka}</strong></>}
            {settings.district && <> • District: <strong>{settings.district}</strong></>}
          </p>

          {settings.helplineNumber && (
            <p className="text-[9.5px] sm:text-[10px] text-slate-600 font-mono mt-0.5 font-semibold">
              Contact / Helpline: <strong>{settings.helplineNumber}</strong>
            </p>
          )}
        </div>

        {/* Right Element (Student photo, QR, Date, or right slot) */}
        {rightElement && (
          <div className="shrink-0 flex flex-col items-center">
            {rightElement}
          </div>
        )}
      </div>

      {/* Optional Document Title Bar */}
      {(title || sindhiTitle || refNo || session || subtitle) && (
        <div className="mt-2 pt-1.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-300 text-xs">
          {refNo ? (
            <span className="text-[10px] font-mono font-bold text-blue-900 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
              {refNo}
            </span>
          ) : <div />}

          {(title || sindhiTitle) && (
            <div className="text-center">
              <h2 className="text-xs sm:text-sm font-black uppercase tracking-wider bg-slate-900 text-white px-3.5 py-0.5 rounded inline-block shadow-2xs">
                {title} {sindhiTitle && <span className="font-sans ml-1 text-amber-200">/ {sindhiTitle}</span>}
              </h2>
              {subtitle && (
                <p className="text-[10px] font-medium text-slate-600 mt-0.5">{subtitle}</p>
              )}
            </div>
          )}

          {session ? (
            <span className="text-[10px] font-mono font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded border border-slate-300">
              SESSION: {session}
            </span>
          ) : <div />}
        </div>
      )}
    </div>
  );
};
