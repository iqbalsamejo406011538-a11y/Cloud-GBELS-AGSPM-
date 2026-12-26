import React, { useId, useState, useEffect } from 'react';
import { loadPermanentRecord } from '../lib/indexedDBStorage';

interface CertificateGoldSealProps {
  size?: number; // size in px or mm
  className?: string;
  subText?: string;
  schoolNameText?: string;
  semisCodeText?: string;
  customLogoUrl?: string;
  goldSealLogoMode?: 'golden' | 'original';
}

/**
 * Pure Shining Metallic Gold Seal featuring the EXACT Official School Logo structure and design,
 * rendered in 100% pure shining metallic embossed gold with 3D raised relief ("Ubhra Hua").
 * Also supports custom school logo uploaded from mobile gallery.
 */
export const CertificateGoldSeal: React.FC<CertificateGoldSealProps> = ({
  size = 102,
  className = '',
  subText,
  schoolNameText = 'GBELS ABDUL GHAFOOR SAMEJO',
  semisCodeText = 'SEMIS CODE: 406011538',
  customLogoUrl,
  goldSealLogoMode
}) => {
  const pointsCount = 44;
  const innerRadius = 138;
  const outerRadius = 150;
  const cx = 150;
  const cy = 150;

  const [activeCustomLogo, setActiveCustomLogo] = useState<string | null>(() => {
    if (customLogoUrl) return customLogoUrl;
    if (typeof window !== 'undefined') {
      return localStorage.getItem('gbels_custom_logo_url') || null;
    }
    return null;
  });

  const [sealLogoMode, setSealLogoMode] = useState<'golden' | 'original'>(() => {
    if (goldSealLogoMode) return goldSealLogoMode;
    if (typeof window !== 'undefined') {
      return (localStorage.getItem('gbels_gold_seal_logo_mode') as 'golden' | 'original') || 'golden';
    }
    return 'golden';
  });

  useEffect(() => {
    if (customLogoUrl !== undefined) {
      setActiveCustomLogo(customLogoUrl || null);
    }
    if (goldSealLogoMode) {
      setSealLogoMode(goldSealLogoMode);
    }
    // Also check permanent vault in IndexedDB if state is empty
    loadPermanentRecord<string>('gbels_custom_logo_url').then(vaultLogo => {
      if (vaultLogo) {
        setActiveCustomLogo(prev => prev || vaultLogo);
      }
    }).catch(() => {});

    const handleLogoUpdate = () => {
      const storedLogo = localStorage.getItem('gbels_custom_logo_url');
      if (storedLogo) {
        setActiveCustomLogo(storedLogo);
      } else {
        loadPermanentRecord<string>('gbels_custom_logo_url').then(vaultLogo => {
          setActiveCustomLogo(vaultLogo || null);
        }).catch(() => {});
      }
      const storedMode = (localStorage.getItem('gbels_gold_seal_logo_mode') as 'golden' | 'original') || 'golden';
      setSealLogoMode(storedMode);
    };
    window.addEventListener('logo-theme-changed', handleLogoUpdate);
    window.addEventListener('storage', handleLogoUpdate);
    return () => {
      window.removeEventListener('logo-theme-changed', handleLogoUpdate);
      window.removeEventListener('storage', handleLogoUpdate);
    };
  }, [customLogoUrl, goldSealLogoMode]);

  const reactId = useId();
  const uid = reactId.replace(/[^a-zA-Z0-9]/g, '');

  // Compute 44-point starburst points
  const starburstPoints = Array.from({ length: pointsCount * 2 }).map((_, i) => {
    const angle = (i * Math.PI) / pointsCount - Math.PI / 2;
    const r = i % 2 === 0 ? outerRadius : innerRadius;
    const x = cx + r * Math.cos(angle);
    const y = cy + r * Math.sin(angle);
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  }).join(' ');

  // Format school name strictly to GBELS ABDUL GHAFOOR SAMEJO (strictly removing PARO MEHLANI)
  const cleanSchoolName = (schoolNameText || 'GBELS ABDUL GHAFOOR SAMEJO')
    .replace(/GOVERNMENT\s+BOYS\s+ELEMENTARY\s+LOWER\s+SECONDARY\s+SCHOOL/gi, 'GBELS')
    .replace(/GOVERNMENT\s+BOYS\s+ELEMENTARY\s+SCHOOL/gi, 'GBELS')
    .replace(/GOVERNMENT\s+BOYS\s+PRIMARY\s+SCHOOL/gi, 'GBPS')
    .replace(/\bPARO\s+MEHLANI\b/gi, '')
    .replace(/\bPARO\b/gi, '')
    .replace(/\bMEHLANI\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase() || 'GBELS ABDUL GHAFOOR SAMEJO';

  return (
    <div
      className={`inline-block select-none relative ${className}`}
      style={{ 
        width: `${size}px`, 
        height: `${size}px`
      }}
      title="GBELS ABDUL GHAFOOR SAMEJO - Official Embossed Shining Gold Seal of Outstanding Excellence"
    >
      <svg
        viewBox="0 0 300 300"
        className="w-full h-full block"
        xmlns="http://www.w3.org/2000/svg"
        shapeRendering="geometricPrecision"
        textRendering="geometricPrecision"
      >
        <defs>
          {/* ======================================================== */}
          {/* RADIANT SHINY 24K GOLD GRADIENTS FOR CERTIFICATE SEAL     */}
          {/* ======================================================== */}
          {/* Outer Scalloped Foil Base Radial Gradient (Vibrant Mirror Gold Foil) */}
          <radialGradient id={`shining-gold-base-${uid}`} cx="35%" cy="28%" r="72%" fx="30%" fy="22%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="8%" stopColor="#fffde6" />
            <stop offset="22%" stopColor="#fef08a" />
            <stop offset="45%" stopColor="#facc15" />
            <stop offset="70%" stopColor="#f59e0b" />
            <stop offset="88%" stopColor="#fbbf24" />
            <stop offset="100%" stopColor="#d97706" />
          </radialGradient>

          {/* High-Gloss Metallic Mirror Gold Shimmer Sweep */}
          <linearGradient id={`shining-gold-gloss-${uid}`} x1="5%" y1="0%" x2="95%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
            <stop offset="18%" stopColor="#fef08a" stopOpacity="0.55" />
            <stop offset="38%" stopColor="#fde047" stopOpacity="0.15" />
            <stop offset="48%" stopColor="#ffffff" stopOpacity="0.98" />
            <stop offset="58%" stopColor="#ffffff" stopOpacity="0.75" />
            <stop offset="72%" stopColor="#facc15" stopOpacity="0.25" />
            <stop offset="86%" stopColor="#fef9c3" stopOpacity="0.70" />
            <stop offset="100%" stopColor="#ffffff" stopOpacity="0.90" />
          </linearGradient>

          {/* Crisp Shiny Gold Outer Rim Stroke Gradient */}
          <linearGradient id={`shining-gold-rim-${uid}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="25%" stopColor="#fef08a" />
            <stop offset="50%" stopColor="#f59e0b" />
            <stop offset="75%" stopColor="#ffffff" />
            <stop offset="100%" stopColor="#facc15" />
          </linearGradient>

          {/* Raised Letter Face Metallic Shiny Gold Gradient */}
          <linearGradient id={`embossed-letter-face-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="18%" stopColor="#fffde6" />
            <stop offset="45%" stopColor="#fef08a" />
            <stop offset="75%" stopColor="#facc15" />
            <stop offset="100%" stopColor="#eab308" />
          </linearGradient>

          {/* Ribbon Fold Shading Gradient (Warm Golden Amber, Zero Brown) */}
          <linearGradient id={`ribbon-fold-grad-${uid}`} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#78350f" />
            <stop offset="100%" stopColor="#b45309" />
          </linearGradient>

          {/* ======================================================== */}
          {/* VIBRANT SHINY COIN-GOLD GRADIENTS FOR SCHOOL LOGO         */}
          {/* Distinct raised coin relief with high golden brilliance  */}
          {/* ======================================================== */}
          {/* Logo Outer Band Field (Lustrous Satin Coin Gold Background) */}
          <radialGradient id={`logo-outer-band-bg-${uid}`} cx="40%" cy="32%" r="70%">
            <stop offset="0%" stopColor="#fffbeb" />
            <stop offset="28%" stopColor="#fef08a" />
            <stop offset="62%" stopColor="#facc15" />
            <stop offset="88%" stopColor="#f59e0b" />
            <stop offset="100%" stopColor="#d97706" />
          </radialGradient>

          {/* Logo Inner Band Field (Bright Luminous Gold Background) */}
          <radialGradient id={`logo-inner-band-bg-${uid}`} cx="38%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="22%" stopColor="#fef9c3" />
            <stop offset="55%" stopColor="#fde047" />
            <stop offset="85%" stopColor="#f59e0b" />
            <stop offset="100%" stopColor="#d97706" />
          </radialGradient>

          {/* Logo Center Core Medallion Disc (Mirror-Polished Radiant 24K Gold) */}
          <radialGradient id={`logo-center-disc-bg-${uid}`} cx="36%" cy="28%" r="68%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="18%" stopColor="#fffde6" />
            <stop offset="42%" stopColor="#fef08a" />
            <stop offset="75%" stopColor="#facc15" />
            <stop offset="100%" stopColor="#eab308" />
          </radialGradient>

          {/* Logo Ribbon Banner Face Gradient */}
          <linearGradient id={`logo-ribbon-face-grad-${uid}`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="20%" stopColor="#fffde6" />
            <stop offset="40%" stopColor="#fef08a" />
            <stop offset="55%" stopColor="#ffffff" />
            <stop offset="75%" stopColor="#facc15" />
            <stop offset="100%" stopColor="#fef08a" />
          </linearGradient>

          {/* ======================================================== */}
          {/* 3D EMBOSSED RELIEF FILTERS ("UBHRA HUA" EFFECT)          */}
          {/* ======================================================== */}
          {/* 3D Lift Drop Shadow Filter for the Entire School Logo Medallion */}
          <filter id={`logo-3d-lift-${uid}`} x="-30%" y="-30%" width="160%" height="160%">
            <feDropShadow dx="1.6" dy="2.8" stdDeviation="1.5" floodColor="#78350f" floodOpacity="0.55" />
            <feDropShadow dx="-1.2" dy="-1.2" stdDeviation="0.8" floodColor="#ffffff" floodOpacity="0.9" />
          </filter>

          {/* Raised Text Emboss Filter for Crisp Golden Lettering */}
          <filter id={`raised-text-emboss-${uid}`} x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0.7" dy="1.0" stdDeviation="0.3" floodColor="#78350f" floodOpacity="0.75" />
            <feDropShadow dx="-0.5" dy="-0.5" stdDeviation="0.25" floodColor="#ffffff" floodOpacity="0.95" />
          </filter>

          {/* Graphic Element Relief Filter */}
          <filter id={`raised-element-emboss-${uid}`} x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0.8" dy="1.1" stdDeviation="0.35" floodColor="#78350f" floodOpacity="0.70" />
            <feDropShadow dx="-0.5" dy="-0.5" stdDeviation="0.3" floodColor="#ffffff" floodOpacity="0.92" />
          </filter>

          {/* Outer Gold Seal Curved Text Paths (Center at 150, 150) */}
          <path id={`text-path-top-seal-${uid}`} d="M 48,150 A 102,102 0 0,1 252,150" fill="none" />
          <path id={`text-path-bottom-seal-${uid}`} d="M 252,150 A 102,102 0 0,1 48,150" fill="none" />

          {/* ======================================================== */}
          {/* EXACT SCHOOL LOGO CURVED TEXT PATHS (Center at 100, 84)   */}
          {/* IDENTICAL TO SchoolLogo.tsx STRUCTURE & GEOMETRY         */}
          {/* ======================================================== */}
          {/* Outer Ring - Top Arc (Radius = 60.5): GBELS ABDUL GHAFOOR SAMEJO */}
          <path id={`crestTopArc-${uid}`} d="M 39.5,84 A 60.5,60.5 0 0,1 160.5,84" fill="none" />
          
          {/* Outer Ring - Bottom Arc (Radius = 67.5): SEMIS CODE: 406011538 */}
          <path id={`crestBottomArc-${uid}`} d="M 32.5,84 A 67.5,67.5 0 0,0 167.5,84" fill="none" />

          {/* Inner Medallion - Top Arc (Radius = 41.5): وَقُل رَّبِّ زِدْنِي عِلْمًا */}
          <path id={`crestArabicArc-${uid}`} d="M 58.5,84 A 41.5,41.5 0 0,1 141.5,84" fill="none" />

          {/* Inner Medallion - Bottom Arc (Radius = 47.0): SE&LD GOVT OF SINDH */}
          <path id={`crestSeldArc-${uid}`} d="M 53,84 A 47,47 0 0,0 147,84" fill="none" />

          {/* Base Ribbon Banner Arc: Elegantly curved and attached along the bottom base */}
          <path id={`ribbonPattiArc-${uid}`} d="M 28,154 Q 100,172 172,154" fill="none" />
        </defs>

        {/* ============================================================ */}
        {/* 1. OUTER SCALLOPED FOIL BORDER (44-Point Pure Shining Gold)  */}
        {/* ============================================================ */}
        <polygon
          points={starburstPoints}
          fill={`url(#shining-gold-base-${uid})`}
          stroke={`url(#shining-gold-rim-${uid})`}
          strokeWidth="1.8"
        />

        {/* 2. Concentric Beveled Gold Rings */}
        <circle cx="150" cy="150" r="134" fill={`url(#shining-gold-gloss-${uid})`} opacity="0.55" />
        <circle cx="150" cy="150" r="129" fill={`url(#shining-gold-base-${uid})`} stroke="#fffde6" strokeWidth="1.4" />

        {/* 3. Outer Pearl / Beaded Stippled Decorative Ring */}
        <circle
          cx="150"
          cy="150"
          r="123"
          fill="none"
          stroke="#92400e"
          strokeWidth="1.8"
          strokeDasharray="2.5 3.5"
          filter={`url(#raised-element-emboss-${uid})`}
        />
        <circle
          cx="150"
          cy="150"
          r="121.5"
          fill="none"
          stroke="#ffffff"
          strokeWidth="0.8"
          strokeDasharray="2.5 3.5"
        />

        {/* 4. Stepped Inner Gold Rings */}
        <circle cx="150" cy="150" r="115" fill="none" stroke="#fff099" strokeWidth="1.6" />
        <circle cx="150" cy="150" r="113" fill="none" stroke="#b45309" strokeWidth="0.9" />

        {/* ============================================================ */}
        {/* 5. TOP ARCHED TEXT: "OUTSTANDING" (ALL EMBOSSED GOLDEN)      */}
        {/* ============================================================ */}
        {/* Bevel Depth */}
        <text
          fill="#78350f"
          fontSize="17.5"
          fontWeight="900"
          fontFamily="Georgia, 'Times New Roman', serif"
          letterSpacing="4.5"
          dx="0.7"
          dy="1.0"
          opacity="0.8"
        >
          <textPath href={`#text-path-top-seal-${uid}`} startOffset="50%" textAnchor="middle">
            OUTSTANDING
          </textPath>
        </text>
        {/* Top Highlight */}
        <text
          fill="#ffffff"
          fontSize="17.5"
          fontWeight="900"
          fontFamily="Georgia, 'Times New Roman', serif"
          letterSpacing="4.5"
          dx="-0.5"
          dy="-0.5"
          opacity="0.95"
        >
          <textPath href={`#text-path-top-seal-${uid}`} startOffset="50%" textAnchor="middle">
            OUTSTANDING
          </textPath>
        </text>
        {/* Raised Face */}
        <text
          fill={`url(#embossed-letter-face-${uid})`}
          stroke="#92400e"
          strokeWidth="0.45"
          fontSize="17.5"
          fontWeight="900"
          fontFamily="Georgia, 'Times New Roman', serif"
          letterSpacing="4.5"
          filter={`url(#raised-text-emboss-${uid})`}
        >
          <textPath href={`#text-path-top-seal-${uid}`} startOffset="50%" textAnchor="middle">
            OUTSTANDING
          </textPath>
        </text>

        {/* ============================================================ */}
        {/* 6. BOTTOM ARCHED TEXT: "EXCELLENCE" (ALL EMBOSSED GOLDEN)    */}
        {/* ============================================================ */}
        {/* Bevel Depth */}
        <text
          fill="#78350f"
          fontSize="17.5"
          fontWeight="900"
          fontFamily="Georgia, 'Times New Roman', serif"
          letterSpacing="4.5"
          dx="0.7"
          dy="1.0"
          opacity="0.8"
        >
          <textPath href={`#text-path-bottom-seal-${uid}`} startOffset="50%" textAnchor="middle">
            EXCELLENCE
          </textPath>
        </text>
        {/* Top Highlight */}
        <text
          fill="#ffffff"
          fontSize="17.5"
          fontWeight="900"
          fontFamily="Georgia, 'Times New Roman', serif"
          letterSpacing="4.5"
          dx="-0.5"
          dy="-0.5"
          opacity="0.95"
        >
          <textPath href={`#text-path-bottom-seal-${uid}`} startOffset="50%" textAnchor="middle">
            EXCELLENCE
          </textPath>
        </text>
        {/* Raised Face */}
        <text
          fill={`url(#embossed-letter-face-${uid})`}
          stroke="#92400e"
          strokeWidth="0.45"
          fontSize="17.5"
          fontWeight="900"
          fontFamily="Georgia, 'Times New Roman', serif"
          letterSpacing="4.5"
          filter={`url(#raised-text-emboss-${uid})`}
        >
          <textPath href={`#text-path-bottom-seal-${uid}`} startOffset="50%" textAnchor="middle">
            EXCELLENCE
          </textPath>
        </text>

        {/* Top Star */}
        <g transform="translate(150, 67) scale(0.85)" filter={`url(#raised-element-emboss-${uid})`}>
          <polygon
            points="0,-8 2.4,-2.4 8,-2.4 3.6,1.2 5.2,7 0,3.6 -5.2,7 -3.6,1.2 -8,-2.4 -2.4,-2.4"
            fill={`url(#embossed-letter-face-${uid})`}
            stroke="#92400e"
            strokeWidth="0.45"
          />
        </g>

        {/* Bottom Three Stars */}
        <g transform="translate(150, 237) scale(0.68)" filter={`url(#raised-element-emboss-${uid})`}>
          <polygon
            points="0,-8 2.4,-2.4 8,-2.4 3.6,1.2 5.2,7 0,3.6 -5.2,7 -3.6,1.2 -8,-2.4 -2.4,-2.4"
            fill={`url(#embossed-letter-face-${uid})`}
            stroke="#92400e"
            strokeWidth="0.45"
          />
        </g>
        <g transform="translate(133, 235) scale(0.55)" filter={`url(#raised-element-emboss-${uid})`}>
          <polygon
            points="0,-8 2.4,-2.4 8,-2.4 3.6,1.2 5.2,7 0,3.6 -5.2,7 -3.6,1.2 -8,-2.4 -2.4,-2.4"
            fill={`url(#embossed-letter-face-${uid})`}
            stroke="#92400e"
            strokeWidth="0.45"
          />
        </g>
        <g transform="translate(167, 235) scale(0.55)" filter={`url(#raised-element-emboss-${uid})`}>
          <polygon
            points="0,-8 2.4,-2.4 8,-2.4 3.6,1.2 5.2,7 0,3.6 -5.2,7 -3.6,1.2 -8,-2.4 -2.4,-2.4"
            fill={`url(#embossed-letter-face-${uid})`}
            stroke="#92400e"
            strokeWidth="0.45"
          />
        </g>

        {/* ============================================================ */}
        {/* CENTER EMBOSSED SCHOOL LOGO (UBHRA HUA & CRYSTAL CLEAR)      */}
        {/* EXACT SAME STRUCTURE & DESIGN AS SchoolLogo.tsx              */}
        {/* ALL IN PURE SHINING METALLIC EMBOSSED GOLD                   */}
        {/* Positioned at center (150, 146) with 3D relief               */}
        {/* ============================================================ */}
        <g 
          id="centerEmbossedSchoolLogo" 
          transform="translate(150, 146) scale(0.86) translate(-100, -84)"
          filter={`url(#logo-3d-lift-${uid})`}
        >
          {activeCustomLogo ? (
            <g id="customUploadedLogoInSeal">
              {/* Outer Border */}
              <circle 
                cx="100" 
                cy="84" 
                r="77" 
                fill={`url(#shining-gold-base-${uid})`} 
                stroke="#92400e" 
                strokeWidth="2.2" 
              />

              {/* Outer Circular Band (Lustrous Coin Gold Base) */}
              <circle 
                cx="100" 
                cy="84" 
                r="74" 
                fill={`url(#logo-outer-band-bg-${uid})`} 
                stroke="#fef08a" 
                strokeWidth="1.2" 
              />
              {/* Dashed Gold Decorative Ring */}
              <circle 
                cx="100" 
                cy="84" 
                r="72" 
                fill="none" 
                stroke="#ffffff" 
                strokeWidth="0.75" 
                strokeDasharray="2.5,1.5" 
                opacity="0.9" 
              />

              {/* Inner Medallion Background */}
              <circle 
                cx="100" 
                cy="84" 
                r="68" 
                fill={`url(#embossed-letter-face-${uid})`} 
                stroke="#92400e" 
                strokeWidth="0.8" 
              />
              <circle 
                cx="100" 
                cy="84" 
                r="66" 
                fill={`url(#logo-center-disc-bg-${uid})`} 
                stroke="#facc15" 
                strokeWidth="1" 
              />

              {/* Clip path for the custom uploaded logo */}
              <clipPath id={`gold-seal-custom-logo-clip-${uid}`}>
                <circle cx="100" cy="84" r="64" />
              </clipPath>

              {/* Base Disc inside clip */}
              <circle cx="100" cy="84" r="64" fill="#ffffff" />

              {/* The Custom Uploaded Logo Image */}
              <g clipPath={`url(#gold-seal-custom-logo-clip-${uid})`}>
                <image
                  href={activeCustomLogo}
                  x="36"
                  y="20"
                  width="128"
                  height="128"
                  preserveAspectRatio="xMidYMid meet"
                  style={sealLogoMode === 'golden' ? {
                    filter: 'sepia(0.85) saturate(3.5) hue-rotate(5deg) contrast(1.15) brightness(0.98)'
                  } : undefined}
                />
              </g>

              {/* Raised Metallic Gold Beveled Rim Overlay */}
              <circle 
                cx="100" 
                cy="84" 
                r="64" 
                fill="none" 
                stroke={`url(#embossed-letter-face-${uid})`} 
                strokeWidth="2.2" 
                filter={`url(#raised-element-emboss-${uid})`}
              />
              <circle 
                cx="100" 
                cy="84" 
                r="62.5" 
                fill="none" 
                stroke="#92400e" 
                strokeWidth="0.8" 
              />
            </g>
          ) : (
            <>
              {/* Outer Border */}
              <circle 
                cx="100" 
                cy="84" 
                r="77" 
                fill={`url(#shining-gold-base-${uid})`} 
                stroke="#92400e" 
                strokeWidth="2.0" 
              />

          {/* Outer Circular Band (Lustrous satin gold base) */}
          <circle 
            cx="100" 
            cy="84" 
            r="74" 
            fill={`url(#logo-outer-band-bg-${uid})`} 
            stroke="#fef08a" 
            strokeWidth="1.2" 
          />
          {/* Dashed Gold Decorative Ring */}
          <circle 
            cx="100" 
            cy="84" 
            r="72" 
            fill="none" 
            stroke="#ffffff" 
            strokeWidth="0.75" 
            strokeDasharray="2.5,1.5" 
            opacity="0.9" 
          />

          {/* Middle Ring Separator & Inner Medallion Background */}
          <circle 
            cx="100" 
            cy="84" 
            r="55" 
            fill={`url(#embossed-letter-face-${uid})`} 
            stroke="#92400e" 
            strokeWidth="0.8" 
          />
          <circle 
            cx="100" 
            cy="84" 
            r="53" 
            fill={`url(#logo-inner-band-bg-${uid})`} 
            stroke="#facc15" 
            strokeWidth="1" 
          />
          {/* Center Core Circle (Polished Radiant Satin 24K Gold) */}
          <circle 
            cx="100" 
            cy="84" 
            r="35" 
            fill={`url(#logo-center-disc-bg-${uid})`} 
            stroke="#92400e" 
            strokeWidth="1.1" 
          />

          {/* --- A. OUTER CIRCULAR BAND (HIGH RELIEF EMBOSSED GOLD) --- */}
          {/* School Name: GBELS ABDUL GHAFOOR SAMEJO along #crestTopArc */}
          <text 
            fontSize="10.8" 
            fill="#78350f" 
            fontWeight="900" 
            fontFamily="'Arial', 'Helvetica Neue', 'Segoe UI', system-ui, sans-serif" 
            letterSpacing="0.4"
            dx="0.5"
            dy="0.7"
            opacity="0.8"
          >
            <textPath href={`#crestTopArc-${uid}`} startOffset="50%" textAnchor="middle">
              {cleanSchoolName}
            </textPath>
          </text>
          <text 
            fontSize="10.8" 
            fill="#ffffff" 
            fontWeight="900" 
            fontFamily="'Arial', 'Helvetica Neue', 'Segoe UI', system-ui, sans-serif" 
            letterSpacing="0.4"
            dx="-0.3"
            dy="-0.3"
            opacity="0.95"
          >
            <textPath href={`#crestTopArc-${uid}`} startOffset="50%" textAnchor="middle">
              {cleanSchoolName}
            </textPath>
          </text>
          <text 
            fontSize="10.8" 
            fill={`url(#embossed-letter-face-${uid})`} 
            stroke="#92400e"
            strokeWidth="0.25"
            fontWeight="900" 
            fontFamily="'Arial', 'Helvetica Neue', 'Segoe UI', system-ui, sans-serif" 
            letterSpacing="0.4"
            filter={`url(#raised-text-emboss-${uid})`}
          >
            <textPath href={`#crestTopArc-${uid}`} startOffset="50%" textAnchor="middle">
              {cleanSchoolName}
            </textPath>
          </text>

          {/* SEMIS Code: SEMIS CODE: 406011538 along #crestBottomArc */}
          <text 
            fontSize="9.8" 
            fill="#78350f" 
            fontWeight="900" 
            fontFamily="'Arial', 'Helvetica Neue', 'Segoe UI', system-ui, sans-serif" 
            letterSpacing="0.8"
            dx="0.5"
            dy="0.6"
            opacity="0.8"
          >
            <textPath href={`#crestBottomArc-${uid}`} startOffset="50%" textAnchor="middle">
              {semisCodeText}
            </textPath>
          </text>
          <text 
            fontSize="9.8" 
            fill="#ffffff" 
            fontWeight="900" 
            fontFamily="'Arial', 'Helvetica Neue', 'Segoe UI', system-ui, sans-serif" 
            letterSpacing="0.8"
            dx="-0.3"
            dy="-0.3"
            opacity="0.95"
          >
            <textPath href={`#crestBottomArc-${uid}`} startOffset="50%" textAnchor="middle">
              {semisCodeText}
            </textPath>
          </text>
          <text 
            fontSize="9.8" 
            fill={`url(#embossed-letter-face-${uid})`} 
            stroke="#92400e"
            strokeWidth="0.25"
            fontWeight="900" 
            fontFamily="'Arial', 'Helvetica Neue', 'Segoe UI', system-ui, sans-serif" 
            letterSpacing="0.8"
            filter={`url(#raised-text-emboss-${uid})`}
          >
            <textPath href={`#crestBottomArc-${uid}`} startOffset="50%" textAnchor="middle">
              {semisCodeText}
            </textPath>
          </text>

          {/* Outer Left & Right Separator Stars (Enlarged & positioned at edges of SEMIS Code - NO overlap!) */}
          <g transform="translate(40.4, 108.7) rotate(-16)" filter={`url(#raised-element-emboss-${uid})`}>
            <polygon 
              points="0,-4.8 1.1,-1.5 4.6,-1.5 1.8,0.6 2.8,3.9 0,1.9 -2.8,3.9 -1.8,0.6 -4.6,-1.5 -1.1,-1.5" 
              fill={`url(#embossed-letter-face-${uid})`} 
              stroke="#92400e" 
              strokeWidth="0.35" 
              strokeLinejoin="round" 
            />
          </g>
          <g transform="translate(159.6, 108.7) rotate(16)" filter={`url(#raised-element-emboss-${uid})`}>
            <polygon 
              points="0,-4.8 1.1,-1.5 4.6,-1.5 1.8,0.6 2.8,3.9 0,1.9 -2.8,3.9 -1.8,0.6 -4.6,-1.5 -1.1,-1.5" 
              fill={`url(#embossed-letter-face-${uid})`} 
              stroke="#92400e" 
              strokeWidth="0.35" 
              strokeLinejoin="round" 
            />
          </g>

          {/* --- B. INNER CIRCULAR BAND (HIGH RELIEF EMBOSSED GOLD) --- */}
          {/* Arabic Quotation: وَقُل رَّبِّ زِدْنِي عِلْمًا along #crestArabicArc */}
          <text 
            fontSize="11.2" 
            fill="#78350f" 
            fontWeight="900" 
            fontFamily="'Scheherazade New', 'Amiri', 'Traditional Arabic', 'Noto Naskh Arabic', Arial, serif"
            letterSpacing="0.2"
            dx="0.5"
            dy="0.6"
            opacity="0.8"
          >
            <textPath href={`#crestArabicArc-${uid}`} startOffset="50%" textAnchor="middle">
              وَقُل رَّبِّ زِدْنِي عِلْمًا
            </textPath>
          </text>
          <text 
            fontSize="11.2" 
            fill="#ffffff" 
            fontWeight="900" 
            fontFamily="'Scheherazade New', 'Amiri', 'Traditional Arabic', 'Noto Naskh Arabic', Arial, serif"
            letterSpacing="0.2"
            dx="-0.3"
            dy="-0.3"
            opacity="0.95"
          >
            <textPath href={`#crestArabicArc-${uid}`} startOffset="50%" textAnchor="middle">
              وَقُل رَّبِّ زِدْنِي عِلْمًا
            </textPath>
          </text>
          <text 
            fontSize="11.2" 
            fill={`url(#embossed-letter-face-${uid})`} 
            stroke="#92400e"
            strokeWidth="0.3"
            fontWeight="900" 
            fontFamily="'Scheherazade New', 'Amiri', 'Traditional Arabic', 'Noto Naskh Arabic', Arial, serif"
            letterSpacing="0.2"
            filter={`url(#raised-text-emboss-${uid})`}
          >
            <textPath href={`#crestArabicArc-${uid}`} startOffset="50%" textAnchor="middle">
              وَقُل رَّبِّ زِدْنِي عِلْمًا
            </textPath>
          </text>

          {/* Education Department: SE&LD GOVT OF SINDH along #crestSeldArc */}
          <text 
            fontSize="8.2" 
            fill="#78350f" 
            fontWeight="900" 
            fontFamily="system-ui, -apple-system, 'Segoe UI', Arial, sans-serif" 
            letterSpacing="0.6"
            dx="0.4"
            dy="0.5"
            opacity="0.8"
          >
            <textPath href={`#crestSeldArc-${uid}`} startOffset="50%" textAnchor="middle">
              SE&amp;LD GOVT OF SINDH
            </textPath>
          </text>
          <text 
            fontSize="8.2" 
            fill="#ffffff" 
            fontWeight="900" 
            fontFamily="system-ui, -apple-system, 'Segoe UI', Arial, sans-serif" 
            letterSpacing="0.6"
            dx="-0.3"
            dy="-0.3"
            opacity="0.95"
          >
            <textPath href={`#crestSeldArc-${uid}`} startOffset="50%" textAnchor="middle">
              SE&amp;LD GOVT OF SINDH
            </textPath>
          </text>
          <text 
            fontSize="8.2" 
            fill={`url(#embossed-letter-face-${uid})`} 
            stroke="#92400e"
            strokeWidth="0.25"
            fontWeight="900" 
            fontFamily="system-ui, -apple-system, 'Segoe UI', Arial, sans-serif" 
            letterSpacing="0.6"
            filter={`url(#raised-text-emboss-${uid})`}
          >
            <textPath href={`#crestSeldArc-${uid}`} startOffset="50%" textAnchor="middle">
              SE&amp;LD GOVT OF SINDH
            </textPath>
          </text>

          {/* Inner Left & Right Separator Dots at Y=84 */}
          <circle cx="56" cy="84" r="2.0" fill={`url(#embossed-letter-face-${uid})`} stroke="#92400e" strokeWidth="0.35" filter={`url(#raised-element-emboss-${uid})`} />
          <circle cx="144" cy="84" r="2.0" fill={`url(#embossed-letter-face-${uid})`} stroke="#92400e" strokeWidth="0.35" filter={`url(#raised-element-emboss-${uid})`} />

          {/* --- C. CENTRAL CORE EMBLEM: KNOWLEDGE STAR & OPEN BOOK --- */}
          {/* Symmetrical Knowledge Rays */}
          <g opacity="0.95" filter={`url(#raised-element-emboss-${uid})`}>
            <line x1="100" y1="63" x2="100" y2="58" stroke="#ffffff" strokeWidth="1.2" strokeLinecap="round" />
            <line x1="95" y1="65" x2="90" y2="62" stroke="#fef08a" strokeWidth="1.0" strokeLinecap="round" />
            <line x1="105" y1="65" x2="110" y2="62" stroke="#fef08a" strokeWidth="1.0" strokeLinecap="round" />
          </g>

          {/* Upright Knowledge Star */}
          <g transform="translate(100, 67)" filter={`url(#raised-element-emboss-${uid})`}>
            <polygon 
              points="0,-4.5 1.4,-1.4 4.5,-1.4 2,0.7 3,3.9 0,1.9 -3,3.9 -2,0.7 -4.5,-1.4 -1.4,-1.4" 
              fill={`url(#embossed-letter-face-${uid})`} 
              stroke="#92400e" 
              strokeWidth="0.35" 
              strokeLinejoin="round" 
            />
          </g>

          {/* Center Open Book Illustration (Identical geometry to SchoolLogo) */}
          <g transform="translate(100, 84)" filter={`url(#raised-element-emboss-${uid})`}>
            {/* Book Bevel Shadow */}
            <path 
              d="M -17,13 C -8,16 0,13 0,13 C 0,13 8,16 17,13 L 17,14 C 8,17 0,14 0,14 C 0,14 -8,17 -17,14 Z" 
              fill="#78350f" 
              opacity="0.35" 
            />

            {/* Left Page (Curved open page in metallic embossed gold) */}
            <path 
              d="M -17,-8 C -8,-12 0,-8 0,-1 L 0,12 C -8,7 -17,10 -17,6 Z" 
              fill={`url(#embossed-letter-face-${uid})`} 
              stroke="#92400e" 
              strokeWidth="1.1" 
              strokeLinejoin="round" 
            />

            {/* Right Page */}
            <path 
              d="M 17,-8 C 8,-12 0,-8 0,-1 L 0,12 C 8,7 17,10 17,6 Z" 
              fill={`url(#embossed-letter-face-${uid})`} 
              stroke="#92400e" 
              strokeWidth="1.1" 
              strokeLinejoin="round" 
            />

            {/* Center Spine Line */}
            <line x1="0" y1="-2" x2="0" y2="13" stroke="#92400e" strokeWidth="1.3" strokeLinecap="round" />

            {/* Left Page Text Lines */}
            <line x1="-13" y1="-3" x2="-3" y2="-1" stroke="#92400e" strokeWidth="0.85" strokeLinecap="round" />
            <line x1="-13" y1="0" x2="-3" y2="2" stroke="#92400e" strokeWidth="0.85" strokeLinecap="round" />
            <line x1="-13" y1="3" x2="-3" y2="5" stroke="#92400e" strokeWidth="0.85" strokeLinecap="round" />

            {/* Right Page Text Lines */}
            <line x1="3" y1="-1" x2="13" y2="-3" stroke="#92400e" strokeWidth="0.85" strokeLinecap="round" />
            <line x1="3" y1="2" x2="13" y2="0" stroke="#92400e" strokeWidth="0.85" strokeLinecap="round" />
            <line x1="3" y1="5" x2="13" y2="3" stroke="#92400e" strokeWidth="0.85" strokeLinecap="round" />
          </g>

          {/* Symmetrical Laurel Branches Under Book */}
          <g stroke="#92400e" fill="none" strokeLinecap="round" filter={`url(#raised-element-emboss-${uid})`}>
            <path d="M 95,101 C 87,102 80,98 77,88" strokeWidth="0.9" />
            <circle cx="80" cy="93" r="1.3" fill={`url(#embossed-letter-face-${uid})`} stroke="#92400e" strokeWidth="0.3" />
            <circle cx="85" cy="98" r="1.3" fill={`url(#embossed-letter-face-${uid})`} stroke="#92400e" strokeWidth="0.3" />
            <circle cx="90" cy="100" r="1.3" fill={`url(#embossed-letter-face-${uid})`} stroke="#92400e" strokeWidth="0.3" />

            <path d="M 105,101 C 113,102 120,98 123,88" strokeWidth="0.9" />
            <circle cx="120" cy="93" r="1.3" fill={`url(#embossed-letter-face-${uid})`} stroke="#92400e" strokeWidth="0.3" />
            <circle cx="115" cy="98" r="1.3" fill={`url(#embossed-letter-face-${uid})`} stroke="#92400e" strokeWidth="0.3" />
            <circle cx="110" cy="100" r="1.3" fill={`url(#embossed-letter-face-${uid})`} stroke="#92400e" strokeWidth="0.3" />
          </g>

          {/* --- D. ATTACHED & CURVED BOTTOM BASE PATTI (پڙهندي سنڌ ته وڌندي سنڌ) --- */}
          {/* Identical geometry to SchoolLogo, hugging the bottom curve */}
          <g id="goldLogoBottomRibbonPatti">
            {/* Drop shadow behind ribbon */}
            <path 
              d="M 24,144 Q 100,163 176,144 L 176,165 Q 100,183 24,165 Z" 
              fill="#78350f" 
              opacity="0.35" 
            />

            {/* Left Ribbon Notch / Swallowtail End */}
            <g id="goldLeftRibbonWing" filter={`url(#raised-element-emboss-${uid})`}>
              <path 
                d="M 24,142 L 4,136 L 12,148 L 4,160 L 24,156 Z" 
                fill={`url(#embossed-letter-face-${uid})`} 
                stroke="#92400e" 
                strokeWidth="0.85" 
              />
              <polygon 
                points="24,142 24,163 14,152" 
                fill={`url(#ribbon-fold-grad-${uid})`} 
                stroke="#92400e" 
                strokeWidth="0.55" 
              />
            </g>

            {/* Right Ribbon Notch / Swallowtail End */}
            <g id="goldRightRibbonWing" filter={`url(#raised-element-emboss-${uid})`}>
              <path 
                d="M 176,142 L 196,136 L 188,148 L 196,160 L 176,156 Z" 
                fill={`url(#embossed-letter-face-${uid})`} 
                stroke="#92400e" 
                strokeWidth="0.85" 
              />
              <polygon 
                points="176,142 176,163 186,152" 
                fill={`url(#ribbon-fold-grad-${uid})`} 
                stroke="#92400e" 
                strokeWidth="0.55" 
              />
            </g>

            {/* Main Arched Ribbon Body */}
            <path 
              d="M 24,142 Q 100,159 176,142 L 176,163 Q 100,180 24,163 Z" 
              fill={`url(#logo-ribbon-face-grad-${uid})`} 
              stroke="#92400e" 
              strokeWidth="1.2" 
              filter={`url(#raised-element-emboss-${uid})`}
            />

            {/* Gold Pinstripes along Ribbon curve */}
            <path 
              d="M 27,144 Q 100,161 173,144" 
              fill="none" 
              stroke="#ffffff" 
              strokeWidth="0.75" 
              opacity="0.95" 
            />
            <path 
              d="M 27,161 Q 100,178 173,161" 
              fill="none" 
              stroke="#92400e" 
              strokeWidth="0.65" 
              opacity="0.8" 
            />

            {/* Sindhi Inscription curved along the ribbon: "پڙهندي سنڌ ته وڌندي سنڌ" */}
            {/* Pure shining embossed metallic gold */}
            <text 
              fontSize="13.5" 
              fill="#78350f" 
              fontWeight="900" 
              fontFamily="'Noto Sans Arabic', 'Scheherazade New', 'Amiri', 'Traditional Arabic', sans-serif"
              style={{ letterSpacing: '0.2px' }}
              dx="0.5"
              dy="0.7"
              opacity="0.8"
            >
              <textPath href={`#ribbonPattiArc-${uid}`} startOffset="50%" textAnchor="middle">
                پڙهندي سنڌ ته وڌندي سنڌ
              </textPath>
            </text>
            <text 
              fontSize="13.5" 
              fill="#ffffff" 
              fontWeight="900" 
              fontFamily="'Noto Sans Arabic', 'Scheherazade New', 'Amiri', 'Traditional Arabic', sans-serif"
              style={{ letterSpacing: '0.2px' }}
              dx="-0.3"
              dy="-0.3"
              opacity="0.95"
            >
              <textPath href={`#ribbonPattiArc-${uid}`} startOffset="50%" textAnchor="middle">
                پڙهندي سنڌ ته وڌندي سنڌ
              </textPath>
            </text>
            <text 
              fontSize="13.5" 
              fill={`url(#embossed-letter-face-${uid})`} 
              stroke="#92400e"
              strokeWidth="0.25"
              fontWeight="900" 
              fontFamily="'Noto Sans Arabic', 'Scheherazade New', 'Amiri', 'Traditional Arabic', sans-serif"
              style={{ letterSpacing: '0.2px' }}
              filter={`url(#raised-text-emboss-${uid})`}
            >
              <textPath href={`#ribbonPattiArc-${uid}`} startOffset="50%" textAnchor="middle">
                پڙهندي سنڌ ته وڌندي سنڌ
              </textPath>
            </text>
          </g>
        </>
      )}
    </g>

        {/* High-Gloss Luster Overlay for Pure Metallic Shine */}
        <circle cx="150" cy="150" r="130" fill={`url(#shining-gold-gloss-${uid})`} opacity="0.32" pointerEvents="none" />
      </svg>

      {subText && (
        <span className="block text-[8px] font-black text-amber-950 uppercase tracking-widest text-center mt-0.5">
          {subText}
        </span>
      )}
    </div>
  );
};
