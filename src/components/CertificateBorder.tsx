import React from 'react';

interface CertificateBorderProps {
  color?: string;
  className?: string;
}

/**
 * Exact replica of the geometric diploma corner border from the user-uploaded template.
 * Renders an ultra-crisp vector frame with interlocking Art-Deco / Greek-key corner motifs.
 * Positioned tightly at the page perimeter (2-3mm from sheet edges) so all header logos,
 * text, photo, signatures, seal and barcode remain 100% inside with zero overlap.
 */
export const CertificateBorder: React.FC<CertificateBorderProps> = ({
  color = '#1e3a5f',
  className = ''
}) => {
  return (
    <div className={`absolute inset-0 pointer-events-none z-0 select-none overflow-hidden ${className}`}>
      {/* SVG Vector Frame with Exact Interlocking Corners positioned at the outer boundary */}
      <svg
        className="w-full h-full"
        xmlns="http://www.w3.org/2000/svg"
        preserveAspectRatio="none"
        viewBox="0 0 1000 1414"
      >
        {/* Outer Heavy Boundary Frame - tight to outer edge */}
        <rect
          x="10"
          y="10"
          width="980"
          height="1394"
          fill="none"
          stroke={color}
          strokeWidth="3"
        />

        {/* Outer Fine Line */}
        <rect
          x="16"
          y="16"
          width="968"
          height="1382"
          fill="none"
          stroke={color}
          strokeWidth="1"
        />

        {/* Inner Parallel Frame */}
        <rect
          x="23"
          y="23"
          width="954"
          height="1368"
          fill="none"
          stroke={color}
          strokeWidth="1.5"
        />

        {/* ============================================================ */}
        {/* CORNER 1: TOP-LEFT INTERLOCKING GEOMETRIC CORNER             */}
        {/* ============================================================ */}
        <g id="corner-top-left">
          <rect x="6" y="6" width="34" height="34" fill="#fffdfa" stroke={color} strokeWidth="2.2" />
          <rect x="11" y="11" width="24" height="24" fill="none" stroke={color} strokeWidth="1" />
          
          {/* Intersecting horizontal and vertical step bars */}
          <line x1="6" y1="23" x2="48" y2="23" stroke={color} strokeWidth="1.8" />
          <line x1="23" y1="6" x2="23" y2="48" stroke={color} strokeWidth="1.8" />
          
          <rect x="18" y="18" width="26" height="26" fill="#fffdfa" stroke={color} strokeWidth="1.4" />
          <rect x="23" y="23" width="16" height="16" fill="none" stroke={color} strokeWidth="0.8" />
          
          {/* Inner Accent Square */}
          <rect x="28" y="28" width="6" height="6" fill={color} />
        </g>

        {/* ============================================================ */}
        {/* CORNER 2: TOP-RIGHT INTERLOCKING GEOMETRIC CORNER            */}
        {/* ============================================================ */}
        <g id="corner-top-right">
          <rect x="960" y="6" width="34" height="34" fill="#fffdfa" stroke={color} strokeWidth="2.2" />
          <rect x="965" y="11" width="24" height="24" fill="none" stroke={color} strokeWidth="1" />
          
          {/* Intersecting horizontal and vertical step bars */}
          <line x1="952" y1="23" x2="994" y2="23" stroke={color} strokeWidth="1.8" />
          <line x1="977" y1="6" x2="977" y2="48" stroke={color} strokeWidth="1.8" />
          
          <rect x="956" y="18" width="26" height="26" fill="#fffdfa" stroke={color} strokeWidth="1.4" />
          <rect x="961" y="23" width="16" height="16" fill="none" stroke={color} strokeWidth="0.8" />
          
          {/* Inner Accent Square */}
          <rect x="966" y="28" width="6" height="6" fill={color} />
        </g>

        {/* ============================================================ */}
        {/* CORNER 3: BOTTOM-LEFT INTERLOCKING GEOMETRIC CORNER          */}
        {/* ============================================================ */}
        <g id="corner-bottom-left">
          <rect x="6" y="1374" width="34" height="34" fill="#fffdfa" stroke={color} strokeWidth="2.2" />
          <rect x="11" y="1379" width="24" height="24" fill="none" stroke={color} strokeWidth="1" />
          
          {/* Intersecting horizontal and vertical step bars */}
          <line x1="6" y1="1391" x2="48" y2="1391" stroke={color} strokeWidth="1.8" />
          <line x1="23" y1="1366" x2="23" y2="1408" stroke={color} strokeWidth="1.8" />
          
          <rect x="18" y="1370" width="26" height="26" fill="#fffdfa" stroke={color} strokeWidth="1.4" />
          <rect x="23" y="1375" width="16" height="16" fill="none" stroke={color} strokeWidth="0.8" />
          
          {/* Inner Accent Square */}
          <rect x="28" y="1380" width="6" height="6" fill={color} />
        </g>

        {/* ============================================================ */}
        {/* CORNER 4: BOTTOM-RIGHT INTERLOCKING GEOMETRIC CORNER         */}
        {/* ============================================================ */}
        <g id="corner-bottom-right">
          <rect x="960" y="1374" width="34" height="34" fill="#fffdfa" stroke={color} strokeWidth="2.2" />
          <rect x="965" y="1379" width="24" height="24" fill="none" stroke={color} strokeWidth="1" />
          
          {/* Intersecting horizontal and vertical step bars */}
          <line x1="952" y1="1391" x2="994" y2="1391" stroke={color} strokeWidth="1.8" />
          <line x1="977" y1="1366" x2="977" y2="1408" stroke={color} strokeWidth="1.8" />
          
          <rect x="956" y="1370" width="26" height="26" fill="#fffdfa" stroke={color} strokeWidth="1.4" />
          <rect x="961" y="1375" width="16" height="16" fill="none" stroke={color} strokeWidth="0.8" />
          
          {/* Inner Accent Square */}
          <rect x="966" y="1380" width="6" height="6" fill={color} />
        </g>
      </svg>
    </div>
  );
};
