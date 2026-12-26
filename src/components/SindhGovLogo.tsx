import React, { useState, useEffect } from 'react';
import sindhLogoAsset from '../assets/sindh-logo.svg';
import { CLOUD_CONFIG_UPDATED_EVENT } from '../lib/firestoreSync';

export interface SindhGovLogoProps {
  size?: number;
  className?: string;
  customLogoUrl?: string;
}

export const SindhGovLogo: React.FC<SindhGovLogoProps> = ({ 
  size = 64, 
  className = '', 
  customLogoUrl 
}) => {
  const [imgError, setImgError] = useState(false);
  const [activeCustomUrl, setActiveCustomUrl] = useState<string | null>(() => {
    if (customLogoUrl) return customLogoUrl;
    if (typeof window !== 'undefined') {
      return localStorage.getItem('seld_sindh_logo_custom') || null;
    }
    return null;
  });

  useEffect(() => {
    if (customLogoUrl) {
      setActiveCustomUrl(customLogoUrl);
      setImgError(false);
    } else {
      const stored = typeof window !== 'undefined' ? localStorage.getItem('seld_sindh_logo_custom') : null;
      setActiveCustomUrl(stored);
    }
  }, [customLogoUrl]);

  useEffect(() => {
    const handleLogoUpdate = () => {
      const stored = localStorage.getItem('seld_sindh_logo_custom');
      setActiveCustomUrl(stored);
      setImgError(false);
    };
    window.addEventListener('sindh-logo-updated', handleLogoUpdate);
    window.addEventListener('storage', handleLogoUpdate);
    window.addEventListener(CLOUD_CONFIG_UPDATED_EVENT, handleLogoUpdate);
    return () => {
      window.removeEventListener('sindh-logo-updated', handleLogoUpdate);
      window.removeEventListener('storage', handleLogoUpdate);
      window.removeEventListener(CLOUD_CONFIG_UPDATED_EVENT, handleLogoUpdate);
    };
  }, []);

  const logoSource = activeCustomUrl || sindhLogoAsset || '/sindh-logo.svg';

  // Primary: Render the exact official Government of Sindh Emblem sent by the user
  if (!imgError) {
    return (
      <div
        className={`relative inline-flex items-center justify-center shrink-0 ${className}`}
        style={{
          width: `${size}px`,
          height: `${size}px`,
          minWidth: `${size}px`,
          minHeight: `${size}px`,
          maxWidth: `${size}px`,
          maxHeight: `${size}px`
        }}
        title="Government of Sindh - Official Emblem (حکومت سندھ)"
      >
        <img
          src={logoSource}
          alt="Government of Sindh Logo (حڪومت سنڌ)"
          onError={() => setImgError(true)}
          className="w-full h-full object-contain block select-none drop-shadow-xs"
        />
      </div>
    );
  }

  // Fallback SVG if image loading encounters an issue
  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 ${className}`}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        minWidth: `${size}px`,
        minHeight: `${size}px`,
        maxWidth: `${size}px`,
        maxHeight: `${size}px`
      }}
      title="Government of Sindh - Official Emblem (حکومت سندھ)"
    >
      <svg
        viewBox="0 0 220 230"
        style={{
          width: '100%',
          height: '100%',
          display: 'block'
        }}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        shapeRendering="geometricPrecision"
        textRendering="geometricPrecision"
      >
        <defs>
          {/* Crescent Calligraphy Arc Path */}
          <path id="sindhPhotoCrescentArc" d="M 30,118 C 42,176 80,208 110,208 C 140,208 178,176 190,118" fill="none" />
        </defs>

        {/* 1. TOP 5-POINTED STAR AT APEX */}
        <g stroke="#000000" strokeWidth="2.2" strokeLinejoin="round" fill="#ffffff">
          <polygon
            points="110,8 115,22 129,22 118,31 122,45 110,36 98,45 102,31 91,22 105,22"
          />
          {/* Inner details of star */}
          <line x1="110" y1="8" x2="110" y2="36" strokeWidth="1.2" />
          <line x1="102" y1="31" x2="115" y2="22" strokeWidth="1" />
          <line x1="118" y1="31" x2="105" y2="22" strokeWidth="1" />
        </g>

        {/* 2. CRESCENT MOON (BOTTOM BAND) */}
        {/* Outer and Inner curve creating the prominent upward pointing crescent */}
        <path
          d="M 24,102 C 16,146 36,192 74,215 C 96,225 124,225 146,215 C 184,192 204,146 196,102 C 190,140 170,178 140,192 C 122,198 98,198 80,192 C 50,178 30,140 24,102 Z"
          fill="#ffffff"
          stroke="#000000"
          strokeWidth="3.2"
          strokeLinejoin="round"
        />

        {/* Calligraphy inside the crescent: "حکومت سندھ حکومت سنڌ" */}
        <text
          fontSize="15"
          fontWeight="900"
          fontFamily="'Noto Naskh Arabic', 'Scheherazade New', 'Amiri', 'Traditional Arabic', Tahoma, sans-serif"
          fill="#000000"
          stroke="#000000"
          strokeWidth="0.4"
          letterSpacing="0.6"
          direction="rtl"
        >
          <textPath href="#sindhPhotoCrescentArc" startOffset="50%" textAnchor="middle">
            حکومت سندھ حکومت سنڌ
          </textPath>
        </text>

        {/* 3. CENTRAL POINTED ONION-DOME ARCH / SHIELD */}
        {/* Outer Dome Outline */}
        <path
          d="M 110,40 C 126,58 144,78 144,114 C 144,142 130,154 110,157 C 90,154 76,142 76,114 C 76,78 94,58 110,40 Z"
          fill="#ffffff"
          stroke="#000000"
          strokeWidth="3"
          strokeLinejoin="round"
        />

        {/* Inner Dome Contour */}
        <path
          d="M 110,46 C 123,62 139,80 139,114 C 139,138 127,149 110,152 C 93,149 81,138 81,114 C 81,80 97,62 110,46 Z"
          fill="#ffffff"
          stroke="#000000"
          strokeWidth="1.2"
        />

        {/* Horizontal parallel lines filling the background of the dome (Indus River waves) */}
        <g stroke="#000000" strokeWidth="1.6" strokeLinecap="round">
          <line x1="94" y1="62" x2="126" y2="62" />
          <line x1="89" y1="70" x2="131" y2="70" />
          <line x1="86" y1="78" x2="134" y2="78" />
          <line x1="84" y1="86" x2="136" y2="86" />
          <line x1="83" y1="94" x2="137" y2="94" />
          <line x1="83" y1="102" x2="137" y2="102" />
          <line x1="84" y1="110" x2="136" y2="110" />
          <line x1="86" y1="118" x2="134" y2="118" />
          <line x1="89" y1="126" x2="131" y2="126" />
          <line x1="94" y1="134" x2="126" y2="134" />
        </g>

        {/* Agricultural Motif (Wheat sheaf and cotton stalk in bold silhouette) */}
        <g fill="#000000" stroke="#000000" strokeWidth="1" strokeLinejoin="round">
          {/* Central Stem */}
          <line x1="110" y1="146" x2="110" y2="74" strokeWidth="2.5" strokeLinecap="round" />
          
          {/* Left Grain Ears */}
          <ellipse cx="104" cy="80" rx="3.5" ry="6" transform="rotate(-30 104 80)" fill="#000000" />
          <ellipse cx="102" cy="94" rx="3.5" ry="6" transform="rotate(-35 102 94)" fill="#000000" />
          <ellipse cx="103" cy="108" rx="3.5" ry="6" transform="rotate(-30 103 108)" fill="#000000" />
          <ellipse cx="104" cy="122" rx="3.5" ry="6" transform="rotate(-25 104 122)" fill="#000000" />

          {/* Right Grain Ears */}
          <ellipse cx="116" cy="80" rx="3.5" ry="6" transform="rotate(30 116 80)" fill="#000000" />
          <ellipse cx="118" cy="94" rx="3.5" ry="6" transform="rotate(35 118 94)" fill="#000000" />
          <ellipse cx="117" cy="108" rx="3.5" ry="6" transform="rotate(30 117 108)" fill="#000000" />
          <ellipse cx="116" cy="122" rx="3.5" ry="6" transform="rotate(25 116 122)" fill="#000000" />

          {/* Top Grain */}
          <ellipse cx="110" cy="72" rx="3.2" ry="6" fill="#000000" />

          {/* Grain Awns / Spikes */}
          <line x1="110" y1="68" x2="110" y2="58" strokeWidth="1.4" />
          <line x1="102" y1="76" x2="94" y2="68" strokeWidth="1.2" />
          <line x1="118" y1="76" x2="126" y2="68" strokeWidth="1.2" />
          <line x1="100" y1="90" x2="90" y2="82" strokeWidth="1.2" />
          <line x1="120" y1="90" x2="130" y2="82" strokeWidth="1.2" />

          {/* Cotton Boll Base */}
          <circle cx="110" cy="132" r="5" fill="#ffffff" stroke="#000000" strokeWidth="2" />
          <path d="M 106,134 Q 110,144 114,134 Z" fill="#000000" />
        </g>

        {/* 4. LAUREL WREATH (LEAVES ON LEFT & RIGHT SIDES) */}
        {/* Left Laurel Branch */}
        <g stroke="#000000" strokeWidth="1.8" fill="#ffffff" strokeLinejoin="round">
          {/* Cluster 1 - Top Left */}
          <path d="M 86,46 Q 72,46 70,56 Q 84,54 86,46 Z" fill="#ffffff" />
          <path d="M 84,48 Q 72,36 62,48 Q 74,52 84,48 Z" fill="#ffffff" />
          <path d="M 88,48 Q 80,36 74,38 Q 82,46 88,48 Z" fill="#ffffff" />

          {/* Cluster 2 - Upper Left */}
          <path d="M 72,66 Q 56,66 54,78 Q 70,74 72,66 Z" fill="#ffffff" />
          <path d="M 70,68 Q 54,58 48,70 Q 62,72 70,68 Z" fill="#ffffff" />
          <path d="M 74,68 Q 66,56 60,60 Q 68,68 74,68 Z" fill="#ffffff" />

          {/* Cluster 3 - Mid Left */}
          <path d="M 62,92 Q 44,92 42,106 Q 60,100 62,92 Z" fill="#ffffff" />
          <path d="M 60,94 Q 42,84 38,98 Q 52,98 60,94 Z" fill="#ffffff" />
          <path d="M 64,94 Q 54,82 48,86 Q 56,94 64,94 Z" fill="#ffffff" />

          {/* Cluster 4 - Lower Mid Left */}
          <path d="M 56,120 Q 38,122 38,136 Q 54,128 56,120 Z" fill="#ffffff" />
          <path d="M 54,122 Q 36,112 34,126 Q 48,124 54,122 Z" fill="#ffffff" />

          {/* Cluster 5 - Bottom Left Base */}
          <path d="M 58,146 Q 42,150 44,164 Q 60,154 58,146 Z" fill="#ffffff" />
          <path d="M 66,164 Q 52,170 56,182 Q 70,172 66,164 Z" fill="#ffffff" />
        </g>

        {/* Right Laurel Branch */}
        <g stroke="#000000" strokeWidth="1.8" fill="#ffffff" strokeLinejoin="round">
          {/* Cluster 1 - Top Right */}
          <path d="M 134,46 Q 148,46 150,56 Q 136,54 134,46 Z" fill="#ffffff" />
          <path d="M 136,48 Q 148,36 158,48 Q 146,52 136,48 Z" fill="#ffffff" />
          <path d="M 132,48 Q 140,36 146,38 Q 138,46 132,48 Z" fill="#ffffff" />

          {/* Cluster 2 - Upper Right */}
          <path d="M 148,66 Q 164,66 166,78 Q 150,74 148,66 Z" fill="#ffffff" />
          <path d="M 150,68 Q 166,58 172,70 Q 158,72 150,68 Z" fill="#ffffff" />
          <path d="M 146,68 Q 154,56 160,60 Q 152,68 146,68 Z" fill="#ffffff" />

          {/* Cluster 3 - Mid Right */}
          <path d="M 158,92 Q 176,92 178,106 Q 160,100 158,92 Z" fill="#ffffff" />
          <path d="M 160,94 Q 178,84 182,98 Q 168,98 160,94 Z" fill="#ffffff" />
          <path d="M 156,94 Q 166,82 172,86 Q 164,94 156,94 Z" fill="#ffffff" />

          {/* Cluster 4 - Lower Mid Right */}
          <path d="M 164,120 Q 182,122 182,136 Q 166,128 164,120 Z" fill="#ffffff" />
          <path d="M 166,122 Q 184,112 186,126 Q 172,124 166,122 Z" fill="#ffffff" />

          {/* Cluster 5 - Bottom Right Base */}
          <path d="M 162,146 Q 178,150 176,164 Q 160,154 162,146 Z" fill="#ffffff" />
          <path d="M 154,164 Q 168,170 164,182 Q 150,172 154,164 Z" fill="#ffffff" />
        </g>
      </svg>
    </div>
  );
};
