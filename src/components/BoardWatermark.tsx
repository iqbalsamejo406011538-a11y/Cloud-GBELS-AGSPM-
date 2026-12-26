import React from 'react';

interface BoardWatermarkProps {
  schoolName: string;
  semisCode: string;
  className?: string;
  opacity?: number;
}

export const BoardWatermark: React.FC<BoardWatermarkProps> = ({
  schoolName,
  semisCode,
  className = "",
  opacity = 0.08
}) => {
  const cleanName = (schoolName || 'GOVT. SCHOOL').trim().toUpperCase();
  const cleanSemis = (semisCode || '000000000').trim();
  
  // Continuous unit text like BISE Mirpurkhas board marksheet
  const unitText = `${cleanName} • SEMIS CODE: ${cleanSemis} • `;
  const fullLine = unitText.repeat(8);

  // Generate rows to cover the entire page vertically with zero line spacing
  const rows = Array.from({ length: 48 });

  return (
    <div 
      className={`absolute inset-0 overflow-hidden pointer-events-none select-none z-0 flex flex-col justify-between py-0 px-0 ${className}`}
      style={{ 
        opacity,
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        width: '100%',
        height: '100%'
      }}
    >
      {rows.map((_, idx) => (
        <div 
          key={idx} 
          className="whitespace-nowrap font-mono text-[8.5px] font-bold text-slate-900 tracking-tight uppercase overflow-hidden"
          style={{ 
            lineHeight: '1.0', 
            marginTop: '0px',
            marginBottom: '0px',
            paddingTop: '0px',
            paddingBottom: '0px',
            transform: idx % 2 === 1 ? 'translateX(-25px)' : 'translateX(0px)'
          }}
        >
          {fullLine}
        </div>
      ))}
    </div>
  );
};
