import React from 'react';
import { Teacher, AttendanceStatus, InstitutionalSettings, SavedSignatureItem } from '../types';

interface TeacherSignatureStampCellProps {
  teacher: Teacher;
  status?: AttendanceStatus;
  settings: InstitutionalSettings;
  variant?: 'monthly-cell' | 'daily-badge' | 'compact';
  onClick?: () => void;
  interactive?: boolean;
  className?: string;
}

// Generate an authentic stylized cursive signature SVG for any teacher based on their name & ID
export const TeacherHandwrittenSignature: React.FC<{
  name: string;
  id?: string;
  isVertical?: boolean;
  color?: string;
  width?: number | string;
  height?: number | string;
}> = ({
  name,
  id = '',
  isVertical = false,
  color = '#0e388f', // classic fountain / ballpoint blue ink
  width = '100%',
  height = '100%'
}) => {
  // Extract clean parts of the name (e.g., "Iqbal Ahmed" -> "I. Ahmed" or "Iqbal")
  const parts = name.trim().split(/\s+/);
  let shortSigName = name;
  if (parts.length >= 2) {
    shortSigName = `${parts[0][0]}. ${parts[parts.length - 1]}`;
  } else if (parts.length === 1) {
    shortSigName = parts[0];
  }

  // Create deterministic hash from teacher id / name for slight unique pen angle variation
  const seed = (id + name).split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
  const flourishType = seed % 4;

  return (
    <div
      className={`inline-flex items-center justify-center select-none ${
        isVertical ? '-rotate-90 origin-center transform scale-90' : ''
      }`}
      style={{
        width: isVertical ? '34px' : width,
        height: isVertical ? '20px' : height
      }}
    >
      <svg
        viewBox="0 0 100 45"
        className="w-full h-full overflow-visible"
        style={{
          filter: 'contrast(1.3) brightness(0.95)'
        }}
      >
        <g fill="none" stroke={color} strokeLinecap="round" strokeLinejoin="round">
          {/* Cursive Name Text */}
          <text
            x="8"
            y="26"
            fontFamily="'Brush Script MT', 'Dancing Script', 'Caveat', 'Segoe Script', 'Great Vibes', cursive, 'Brush Script Std'"
            fontSize="23"
            fontWeight="bold"
            fontStyle="italic"
            fill={color}
            stroke="none"
            letterSpacing="-0.5px"
          >
            {shortSigName}
          </text>

          {/* Under-signature rapid ink flourish stroke */}
          {flourishType === 0 && (
            <path
              d="M 6,32 Q 35,36 65,31 T 92,27 M 60,34 Q 78,39 94,33"
              strokeWidth="1.6"
              opacity="0.85"
            />
          )}
          {flourishType === 1 && (
            <path
              d="M 8,30 C 25,37 60,36 90,29 C 75,34 50,38 25,35"
              strokeWidth="1.7"
              opacity="0.9"
            />
          )}
          {flourishType === 2 && (
            <path
              d="M 10,31 Q 45,39 88,28 M 70,30 L 92,30"
              strokeWidth="1.5"
              opacity="0.85"
            />
          )}
          {flourishType === 3 && (
            <path
              d="M 8,33 Q 40,28 75,34 Q 88,36 95,29"
              strokeWidth="1.8"
              opacity="0.9"
            />
          )}
        </g>
      </svg>
    </div>
  );
};

export const TeacherSignatureStampCell: React.FC<TeacherSignatureStampCellProps> = ({
  teacher,
  status,
  settings,
  variant = 'monthly-cell',
  onClick,
  interactive = false,
  className = ''
}) => {
  // Find if teacher has an uploaded image signature from Signature Studio or teacher profile
  const teacherImageSig = React.useMemo(() => {
    if (teacher.signatureUrl) return teacher.signatureUrl;

    // Check if saved in settings.savedSignatures
    if (settings.savedSignatures && settings.savedSignatures.length > 0) {
      // 1. Direct match by teacherId, id, or sig-teacherId
      const byId = settings.savedSignatures.find(
        s => s.teacherId === teacher.id || s.id === teacher.id || s.id === `sig-${teacher.id}`
      );
      if (byId && byId.imageUrl) return byId.imageUrl;

      // 2. Match by exact holderName (trimmed, lowercased)
      const cleanTeacherName = (teacher.name || '').toLowerCase().trim();
      const byName = settings.savedSignatures.find(
        s => (s.holderName || '').toLowerCase().trim() === cleanTeacherName
      );
      if (byName && byName.imageUrl) return byName.imageUrl;

      // 3. Match by partial holderName or title containing teacher name
      const byTitle = settings.savedSignatures.find(s => {
        const hName = (s.holderName || '').toLowerCase().trim();
        const sTitle = (s.title || '').toLowerCase().trim();
        return (
          (hName && (cleanTeacherName.includes(hName) || hName.includes(cleanTeacherName))) ||
          (sTitle && sTitle.includes(cleanTeacherName))
        );
      });
      if (byTitle && byTitle.imageUrl) return byTitle.imageUrl;

      // 4. If teacher is Headmaster
      if (teacher.designation === 'Headmaster') {
        const hmSig = settings.savedSignatures.find(s => s.category === 'headmaster' || s.isDefault);
        if (hmSig && hmSig.imageUrl) return hmSig.imageUrl;
      }
    }

    // If teacher is Headmaster and global headmaster signature exists
    if (teacher.designation === 'Headmaster' && settings.signatureUrl) {
      return settings.signatureUrl;
    }

    // If secondary signature exists in settings and teacher is non-HM
    if (teacher.designation !== 'Headmaster' && settings.secondarySignatureUrl) {
      return settings.secondarySignatureUrl;
    }

    return null;
  }, [teacher, settings]);

  // MONTHLY CELL VARIANT (Narrow table column, fits vertically inside 24px x 38px cell)
  if (variant === 'monthly-cell') {
    if (!status || (status as any) === 'Unmarked') {
      return (
        <div
          onClick={interactive ? onClick : undefined}
          title={`${teacher.name}: Unmarked (Click to mark Present)`}
          className={`w-full h-full min-h-[40px] flex items-center justify-center bg-slate-50/50 text-slate-300 font-mono text-[10px] select-none transition-colors border-0 ${
            interactive ? 'cursor-pointer hover:bg-emerald-50 hover:text-emerald-600' : ''
          } ${className}`}
        >
          -
        </div>
      );
    }

    if (status === 'Absent') {
      return (
        <div
          onClick={interactive ? onClick : undefined}
          title={`${teacher.name}: Marked ABSENT (Click to toggle)`}
          className={`w-full h-full min-h-[40px] flex items-center justify-center bg-rose-50/90 text-rose-700 font-black text-[7.5px] tracking-widest uppercase select-none transition-colors border-0 ${
            interactive ? 'cursor-pointer hover:bg-rose-100 active:scale-95' : ''
          } ${className}`}
          style={{
            writingMode: 'vertical-rl',
            transform: 'rotate(180deg)',
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace'
          }}
        >
          ABSENT
        </div>
      );
    }

    if (status === 'Leave') {
      return (
        <div
          onClick={interactive ? onClick : undefined}
          title={`${teacher.name}: On LEAVE (Click to toggle)`}
          className={`w-full h-full min-h-[40px] flex items-center justify-center bg-amber-50/90 text-amber-800 font-black text-[7.5px] tracking-widest uppercase select-none transition-colors border-0 ${
            interactive ? 'cursor-pointer hover:bg-amber-100 active:scale-95' : ''
          } ${className}`}
          style={{
            writingMode: 'vertical-rl',
            transform: 'rotate(180deg)',
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace'
          }}
        >
          LEAVE
        </div>
      );
    }

    if (status === 'Late') {
      return (
        <div
          onClick={interactive ? onClick : undefined}
          title={`${teacher.name}: Marked LATE (Click to toggle)`}
          className={`w-full h-full min-h-[40px] flex items-center justify-center bg-blue-50/90 text-blue-800 font-black text-[7px] tracking-tight uppercase select-none transition-colors border-0 ${
            interactive ? 'cursor-pointer hover:bg-blue-100 active:scale-95' : ''
          } ${className}`}
          style={{
            writingMode: 'vertical-rl',
            transform: 'rotate(180deg)',
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace'
          }}
        >
          LATE
        </div>
      );
    }

    // Default: Present -> Shrunk Vertical Real Pen Signature
    return (
      <div
        onClick={interactive ? onClick : undefined}
        title={`${teacher.name}: PRESENT (Signed) - Click to toggle status`}
        className={`w-full h-full min-h-[40px] flex items-center justify-center bg-emerald-50/20 overflow-hidden relative group p-0 transition-colors ${
          interactive ? 'cursor-pointer hover:bg-blue-50/60 active:scale-95' : ''
        } ${className}`}
      >
        {teacherImageSig ? (
          <div className="w-8 h-8 flex items-center justify-center -rotate-90 origin-center transform scale-80">
            <img
              src={teacherImageSig}
              alt={`${teacher.name} signature`}
              className="max-h-7 max-w-[34px] object-contain block mix-blend-multiply"
              style={{
                filter: 'contrast(1.3) brightness(0.95)'
              }}
            />
          </div>
        ) : (
          <TeacherHandwrittenSignature
            name={teacher.name}
            id={teacher.id}
            isVertical={true}
            color="#0b3b95"
          />
        )}
      </div>
    );
  }

  // DAILY BADGE VARIANT (Used in Daily Register row preview)
  if (variant === 'daily-badge') {
    if (!status || (status as any) === 'Unmarked') {
      return (
        <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-md bg-slate-50 border border-dashed border-slate-300 text-slate-500 font-bold text-[10.5px]">
          Not Marked (غير اندراج)
        </span>
      );
    }

    if (status === 'Absent') {
      return (
        <span className="inline-flex items-center justify-center px-2 py-0.5 rounded bg-rose-100 border border-rose-300 text-rose-800 font-black text-[11px] uppercase tracking-wider shadow-2xs">
          ABSENT (غير حاضر)
        </span>
      );
    }

    if (status === 'Leave') {
      return (
        <span className="inline-flex items-center justify-center px-2 py-0.5 rounded bg-amber-100 border border-amber-300 text-amber-900 font-black text-[11px] uppercase tracking-wider shadow-2xs">
          LEAVE (رخصت)
        </span>
      );
    }

    if (status === 'Late') {
      return (
        <span className="inline-flex items-center justify-center px-2 py-0.5 rounded bg-blue-100 border border-blue-300 text-blue-900 font-black text-[11px] uppercase tracking-wider shadow-2xs">
          LATE (دير سان)
        </span>
      );
    }

    // Present in Daily View -> Authentic Signature
    return (
      <div className="inline-flex items-center gap-1.5 bg-emerald-50/60 border border-emerald-200/80 rounded-md px-2 py-1 shadow-2xs">
        <div className="h-6 min-w-[55px] max-w-[90px] flex items-center justify-center overflow-hidden">
          {teacherImageSig ? (
            <img
              src={teacherImageSig}
              alt={teacher.name}
              className="h-5 max-w-[85px] object-contain mix-blend-multiply"
              style={{ filter: 'contrast(1.3) brightness(0.95)' }}
            />
          ) : (
            <TeacherHandwrittenSignature
              name={teacher.name}
              id={teacher.id}
              isVertical={false}
              color="#0e388f"
              width="75px"
              height="24px"
            />
          )}
        </div>
        <span className="text-[10px] font-bold text-emerald-700 shrink-0">
          Signed (حاضر)
        </span>
      </div>
    );
  }

  // COMPACT VARIANT
  return (
    <div
      onClick={interactive ? onClick : undefined}
      className={`inline-block ${interactive ? 'cursor-pointer' : ''} ${className}`}
    >
      {!status || (status as any) === 'Unmarked' ? (
        <span className="text-slate-400 font-bold text-xs">-</span>
      ) : status === 'Absent' ? (
        <span className="text-rose-700 font-bold text-xs uppercase">ABSENT</span>
      ) : status === 'Leave' ? (
        <span className="text-amber-700 font-bold text-xs uppercase">LEAVE</span>
      ) : (
        <div className="h-5 w-16">
          <TeacherHandwrittenSignature name={teacher.name} id={teacher.id} />
        </div>
      )}
    </div>
  );
};
