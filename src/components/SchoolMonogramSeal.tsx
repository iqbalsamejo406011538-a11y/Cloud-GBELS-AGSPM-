import React from 'react';

interface SchoolMonogramSealProps {
  size?: number;
  className?: string;
  schoolNameText?: string;
  semisCodeText?: string;
  ddoCodeText?: string;
}

export const SchoolMonogramSeal: React.FC<SchoolMonogramSealProps> = ({
  size = 64,
  className = '',
  schoolNameText = 'GBELS ABDUL GHAFOOR SAMEJO',
  semisCodeText = 'SEMIS 406011538',
  ddoCodeText = 'DDO MX-0448'
}) => {
  const cleanSchoolName = (schoolNameText || 'GBELS ABDUL GHAFOOR SAMEJO')
    .replace(/\bPARO\s+MEHLANI\b/gi, '')
    .replace(/\bPARO\b/gi, '')
    .replace(/\bMEHLANI\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase() || 'GBELS ABDUL GHAFOOR SAMEJO';
  return (
    <div
      className={`relative rounded-full bg-white text-red-950 flex items-center justify-center overflow-hidden shrink-0 ${className}`}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        minWidth: `${size}px`,
        minHeight: `${size}px`,
        maxWidth: `${size}px`,
        maxHeight: `${size}px`
      }}
      title={`${schoolNameText} • Official Monogram Seal`}
    >
      <svg
        viewBox="0 0 140 140"
        style={{
          width: `${size}px`,
          height: `${size}px`,
          maxWidth: `${size}px`,
          maxHeight: `${size}px`
        }}
        className="block"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <path id="monoTopArc" d="M 16,70 A 54,54 0 0,1 124,70" fill="none" />
          <path id="monoBottomArc" d="M 124,70 A 54,54 0 0,1 16,70" fill="none" />
        </defs>

        {/* Outer Maroon Ring with Double Border */}
        <circle cx="70" cy="70" r="67" fill="#ffffff" stroke="#7f1d1d" strokeWidth="2.5" />
        <circle cx="70" cy="70" r="63" fill="#ffffff" stroke="#991b1b" strokeWidth="1" />

        {/* Maroon Ring Background */}
        <circle cx="70" cy="70" r="60" fill="#7f1d1d" />

        {/* Inner White Ring */}
        <circle cx="70" cy="70" r="44" fill="#ffffff" stroke="#7f1d1d" strokeWidth="1.5" />

        {/* School Name on Maroon Ring (Top Arc) */}
        <text fontSize="5.2" fill="#ffffff" fontWeight="900" fontFamily="sans-serif" letterSpacing="0.2">
          <textPath href="#monoTopArc" startOffset="50%" textAnchor="middle">
            {cleanSchoolName}
          </textPath>
        </text>

        {/* Location / Taluka District on Maroon Ring (Bottom Arc) */}
        <text fontSize="5.5" fill="#ffffff" fontWeight="800" fontFamily="sans-serif" letterSpacing="0.3">
          <textPath href="#monoBottomArc" startOffset="50%" textAnchor="middle">
            TALUKA DAHLI DISTRICT THARPARKAR
          </textPath>
        </text>

        {/* Inner Light Cyan Badge / Shield */}
        <circle cx="70" cy="70" r="42" fill="#ecfeff" stroke="#0891b2" strokeWidth="1" strokeDasharray="3,2" />

        {/* Center Dotted Pattern & Radii */}
        <g stroke="#0e7490" strokeWidth="0.8" fill="none">
          <path d="M 40,70 Q 70,42 100,70" strokeDasharray="2,2" />
          <path d="M 40,70 Q 70,98 100,70" strokeDasharray="2,2" />
        </g>

        {/* Center SEMIS / DDO Box with Diamond Icon */}
        <g transform="translate(70, 70)">
          {/* Central Open Book / School Building icon */}
          <rect x="-28" y="-16" width="56" height="32" rx="4" fill="#ffffff" stroke="#0e7490" strokeWidth="1.2" />
          
          <text x="0" y="-5" fontSize="5.5" fill="#0f172a" fontWeight="900" textAnchor="middle" fontFamily="sans-serif">
            {semisCodeText}
          </text>
          <line x1="-24" y1="-1" x2="24" y2="-1" stroke="#cbd5e1" strokeWidth="0.8" />
          <text x="0" y="8" fontSize="5.8" fill="#7f1d1d" fontWeight="900" textAnchor="middle" fontFamily="sans-serif">
            {ddoCodeText}
          </text>
        </g>

        {/* Little decorative stars on sides */}
        <circle cx="16" cy="70" r="2.5" fill="#ffffff" />
        <circle cx="124" cy="70" r="2.5" fill="#ffffff" />
      </svg>
    </div>
  );
};
