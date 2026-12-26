import React, { useEffect, useState, useId } from 'react';
import { loadPermanentRecord } from '../lib/indexedDBStorage';
import { LogoColorTheme } from '../types';

export interface LogoThemeDetails {
  id: LogoColorTheme;
  name: string;
  sindhiName: string;
  badgeBg: string;
  description: string;
  // Outer Ring
  outerRingFill: string;
  outerRingStroke: string;
  outerRingDashed: string;
  schoolNameFill: string;
  semisCodeFill: string;
  starsFill: string;
  // Inner Ring
  innerRingFill: string;
  innerRingStroke: string;
  arabicFill: string;
  seldFill: string;
  dotsFill: string;
  // Center Medallion
  centerBg: string;
  centerStroke: string;
  bookStroke: string;
  bookPageFill: string;
  bookPageShade: string;
  bookLineStroke: string;
  bookSpineStroke: string;
  starFill: string;
  starStroke: string;
  raysStroke: string;
  laurelStroke: string;
  laurelBerries: string;
  // Ribbon Base Patti
  ribbonGradStart: string;
  ribbonGradMid: string;
  ribbonGradEnd: string;
  ribbonFoldGradStart: string;
  ribbonFoldGradEnd: string;
  ribbonWingFill: string;
  ribbonStroke: string;
  ribbonTextFill: string;
  ribbonPinstripeTop: string;
  ribbonPinstripeBottom: string;
  claspsFill: string;
  claspsStroke: string;
  // Gold Gradients
  goldStart: string;
  goldMid: string;
  goldEnd: string;
  isPrintLight?: boolean;
}

export const LOGO_THEMES: Record<LogoColorTheme, LogoThemeDetails> = {
  emerald: {
    id: 'emerald',
    name: 'Sindh Emerald Green & Gold',
    sindhiName: 'سنڌ حڪومت زمردي سائي ۽ سونھري',
    badgeBg: 'bg-emerald-600',
    description: 'Official vibrant Sindh Education colors with luminous gold accents and high print clarity.',
    outerRingFill: '#047857',
    outerRingStroke: 'url(#logoGold)',
    outerRingDashed: '#6ee7b7',
    schoolNameFill: '#ffffff',
    semisCodeFill: '#fef08a',
    starsFill: 'url(#logoGold)',
    innerRingFill: '#065f46',
    innerRingStroke: '#047857',
    arabicFill: '#fef08a',
    seldFill: '#ffffff',
    dotsFill: 'url(#logoGold)',
    centerBg: '#ffffff',
    centerStroke: 'url(#logoGold)',
    bookStroke: '#047857',
    bookPageFill: '#ffffff',
    bookPageShade: '#f0fdf4',
    bookLineStroke: '#059669',
    bookSpineStroke: '#047857',
    starFill: 'url(#logoGold)',
    starStroke: '#b45309',
    raysStroke: '#f59e0b',
    laurelStroke: 'url(#logoGold)',
    laurelBerries: 'url(#logoGold)',
    ribbonGradStart: '#fde047',
    ribbonGradMid: '#f59e0b',
    ribbonGradEnd: '#fde047',
    ribbonFoldGradStart: '#78350f',
    ribbonFoldGradEnd: '#b45309',
    ribbonWingFill: '#f59e0b',
    ribbonStroke: '#78350f',
    ribbonTextFill: '#000000',
    ribbonPinstripeTop: '#ffffff',
    ribbonPinstripeBottom: '#78350f',
    claspsFill: 'url(#logoGold)',
    claspsStroke: '#92400e',
    goldStart: '#fef08a',
    goldMid: '#f59e0b',
    goldEnd: '#b45309'
  },
  'royal-blue': {
    id: 'royal-blue',
    name: 'Royal Academic Blue & Gold',
    sindhiName: 'شاهي نيرو ۽ سونھري (روشن)',
    badgeBg: 'bg-blue-600',
    description: 'Vibrant university royal blue with radiant gold trims, distinct and crisp.',
    outerRingFill: '#1d4ed8',
    outerRingStroke: 'url(#logoGold)',
    outerRingDashed: '#93c5fd',
    schoolNameFill: '#ffffff',
    semisCodeFill: '#fef08a',
    starsFill: 'url(#logoGold)',
    innerRingFill: '#1e40af',
    innerRingStroke: '#2563eb',
    arabicFill: '#fef08a',
    seldFill: '#ffffff',
    dotsFill: 'url(#logoGold)',
    centerBg: '#ffffff',
    centerStroke: 'url(#logoGold)',
    bookStroke: '#1d4ed8',
    bookPageFill: '#ffffff',
    bookPageShade: '#eff6ff',
    bookLineStroke: '#3b82f6',
    bookSpineStroke: '#1d4ed8',
    starFill: 'url(#logoGold)',
    starStroke: '#b45309',
    raysStroke: '#f59e0b',
    laurelStroke: 'url(#logoGold)',
    laurelBerries: 'url(#logoGold)',
    ribbonGradStart: '#fde047',
    ribbonGradMid: '#f59e0b',
    ribbonGradEnd: '#fde047',
    ribbonFoldGradStart: '#172554',
    ribbonFoldGradEnd: '#78350f',
    ribbonWingFill: '#f59e0b',
    ribbonStroke: '#78350f',
    ribbonTextFill: '#000000',
    ribbonPinstripeTop: '#ffffff',
    ribbonPinstripeBottom: '#78350f',
    claspsFill: 'url(#logoGold)',
    claspsStroke: '#92400e',
    goldStart: '#fef08a',
    goldMid: '#f59e0b',
    goldEnd: '#b45309'
  },
  'print-contrast': {
    id: 'print-contrast',
    name: 'High-Contrast Print (White & Crisp)',
    sindhiName: 'پرنٽ فرينڊلي (اڇو پس منظر - روشنائي بچايو)',
    badgeBg: 'bg-slate-800 border border-slate-300',
    description: 'Specially engineered for paper printing. Clean light background with dark bold typography so every word is readable without toner smudge.',
    outerRingFill: '#ffffff',
    outerRingStroke: '#0f172a',
    outerRingDashed: '#0284c7',
    schoolNameFill: '#0f172a',
    semisCodeFill: '#0369a1',
    starsFill: '#b45309',
    innerRingFill: '#f8fafc',
    innerRingStroke: '#0f172a',
    arabicFill: '#047857',
    seldFill: '#0f172a',
    dotsFill: '#b45309',
    centerBg: '#ffffff',
    centerStroke: '#0f172a',
    bookStroke: '#0f172a',
    bookPageFill: '#ffffff',
    bookPageShade: '#f1f5f9',
    bookLineStroke: '#475569',
    bookSpineStroke: '#0284c7',
    starFill: '#d97706',
    starStroke: '#78350f',
    raysStroke: '#d97706',
    laurelStroke: '#047857',
    laurelBerries: '#d97706',
    ribbonGradStart: '#fde047',
    ribbonGradMid: '#f59e0b',
    ribbonGradEnd: '#fde047',
    ribbonFoldGradStart: '#78350f',
    ribbonFoldGradEnd: '#b45309',
    ribbonWingFill: '#f59e0b',
    ribbonStroke: '#0f172a',
    ribbonTextFill: '#000000',
    ribbonPinstripeTop: '#ffffff',
    ribbonPinstripeBottom: '#78350f',
    claspsFill: '#d97706',
    claspsStroke: '#78350f',
    goldStart: '#fef08a',
    goldMid: '#f59e0b',
    goldEnd: '#b45309',
    isPrintLight: true
  },
  'classic-navy': {
    id: 'classic-navy',
    name: 'Classic Navy & Rich Gold',
    sindhiName: 'ڪلاسيڪل نيوي بليو ۽ گولڊ',
    badgeBg: 'bg-slate-900',
    description: 'Traditional deep navy with brightened typography and high-contrast lettering.',
    outerRingFill: '#1e3a8a',
    outerRingStroke: 'url(#logoGold)',
    outerRingDashed: '#38bdf8',
    schoolNameFill: '#ffffff',
    semisCodeFill: '#fbbf24',
    starsFill: 'url(#logoGold)',
    innerRingFill: '#172554',
    innerRingStroke: '#1e40af',
    arabicFill: '#fef08a',
    seldFill: '#ffffff',
    dotsFill: 'url(#logoGold)',
    centerBg: '#ffffff',
    centerStroke: 'url(#logoGold)',
    bookStroke: '#1e3a8a',
    bookPageFill: '#ffffff',
    bookPageShade: '#f8fafc',
    bookLineStroke: '#64748b',
    bookSpineStroke: '#0284c7',
    starFill: 'url(#logoGold)',
    starStroke: '#92400e',
    raysStroke: '#f59e0b',
    laurelStroke: 'url(#logoGold)',
    laurelBerries: 'url(#logoGold)',
    ribbonGradStart: '#fde047',
    ribbonGradMid: '#f59e0b',
    ribbonGradEnd: '#fde047',
    ribbonFoldGradStart: '#78350f',
    ribbonFoldGradEnd: '#b45309',
    ribbonWingFill: '#f59e0b',
    ribbonStroke: 'url(#logoGold)',
    ribbonTextFill: '#000000',
    ribbonPinstripeTop: '#ffffff',
    ribbonPinstripeBottom: '#78350f',
    claspsFill: 'url(#logoGold)',
    claspsStroke: '#92400e',
    goldStart: '#fef08a',
    goldMid: '#f59e0b',
    goldEnd: '#b45309'
  },
  maroon: {
    id: 'maroon',
    name: 'Academic Maroon & Gold',
    sindhiName: 'اڪيڊمڪ ميرون / سرخ ۽ سونھري',
    badgeBg: 'bg-rose-800',
    description: 'Prestigious academic crimson and maroon with brilliant gold and crisp white text.',
    outerRingFill: '#9f1239',
    outerRingStroke: 'url(#logoGold)',
    outerRingDashed: '#fda4af',
    schoolNameFill: '#ffffff',
    semisCodeFill: '#fef08a',
    starsFill: 'url(#logoGold)',
    innerRingFill: '#881337',
    innerRingStroke: '#be123c',
    arabicFill: '#fef08a',
    seldFill: '#ffffff',
    dotsFill: 'url(#logoGold)',
    centerBg: '#ffffff',
    centerStroke: 'url(#logoGold)',
    bookStroke: '#881337',
    bookPageFill: '#ffffff',
    bookPageShade: '#fff1f2',
    bookLineStroke: '#be123c',
    bookSpineStroke: '#881337',
    starFill: 'url(#logoGold)',
    starStroke: '#b45309',
    raysStroke: '#f59e0b',
    laurelStroke: 'url(#logoGold)',
    laurelBerries: 'url(#logoGold)',
    ribbonGradStart: '#fde047',
    ribbonGradMid: '#f59e0b',
    ribbonGradEnd: '#fde047',
    ribbonFoldGradStart: '#78350f',
    ribbonFoldGradEnd: '#b45309',
    ribbonWingFill: '#f59e0b',
    ribbonStroke: 'url(#logoGold)',
    ribbonTextFill: '#000000',
    ribbonPinstripeTop: '#ffffff',
    ribbonPinstripeBottom: '#78350f',
    claspsFill: 'url(#logoGold)',
    claspsStroke: '#92400e',
    goldStart: '#fef08a',
    goldMid: '#f59e0b',
    goldEnd: '#b45309'
  },
  teal: {
    id: 'teal',
    name: 'Oceanic Teal & Gold',
    sindhiName: 'سمنڊي ٽيل ۽ سونھري',
    badgeBg: 'bg-teal-700',
    description: 'Modern turquoise and ocean teal, fresh and lively for modern school branding.',
    outerRingFill: '#0f766e',
    outerRingStroke: 'url(#logoGold)',
    outerRingDashed: '#5eead4',
    schoolNameFill: '#ffffff',
    semisCodeFill: '#fef08a',
    starsFill: 'url(#logoGold)',
    innerRingFill: '#115e59',
    innerRingStroke: '#0d9488',
    arabicFill: '#fef08a',
    seldFill: '#ffffff',
    dotsFill: 'url(#logoGold)',
    centerBg: '#ffffff',
    centerStroke: 'url(#logoGold)',
    bookStroke: '#0f766e',
    bookPageFill: '#ffffff',
    bookPageShade: '#f0fdfa',
    bookLineStroke: '#14b8a6',
    bookSpineStroke: '#0f766e',
    starFill: 'url(#logoGold)',
    starStroke: '#b45309',
    raysStroke: '#f59e0b',
    laurelStroke: 'url(#logoGold)',
    laurelBerries: 'url(#logoGold)',
    ribbonGradStart: '#fde047',
    ribbonGradMid: '#f59e0b',
    ribbonGradEnd: '#fde047',
    ribbonFoldGradStart: '#78350f',
    ribbonFoldGradEnd: '#b45309',
    ribbonWingFill: '#f59e0b',
    ribbonStroke: 'url(#logoGold)',
    ribbonTextFill: '#000000',
    ribbonPinstripeTop: '#ffffff',
    ribbonPinstripeBottom: '#78350f',
    claspsFill: 'url(#logoGold)',
    claspsStroke: '#92400e',
    goldStart: '#fef08a',
    goldMid: '#f59e0b',
    goldEnd: '#b45309'
  },
  monochrome: {
    id: 'monochrome',
    name: 'Monochrome Black & White (Laser Print)',
    sindhiName: 'ڪارو ۽ اڇو ليزر پرنٽ (فوٽو اسٽيٽ فرينڊلي)',
    badgeBg: 'bg-zinc-800 border border-zinc-400',
    description: '100% grayscale black & white with razor-sharp contours. Ideal for photocopies and black-and-white laser printers.',
    outerRingFill: '#ffffff',
    outerRingStroke: '#000000',
    outerRingDashed: '#52525b',
    schoolNameFill: '#000000',
    semisCodeFill: '#000000',
    starsFill: '#000000',
    innerRingFill: '#f4f4f5',
    innerRingStroke: '#000000',
    arabicFill: '#000000',
    seldFill: '#000000',
    dotsFill: '#000000',
    centerBg: '#ffffff',
    centerStroke: '#000000',
    bookStroke: '#000000',
    bookPageFill: '#ffffff',
    bookPageShade: '#e4e4e7',
    bookLineStroke: '#3f3f46',
    bookSpineStroke: '#000000',
    starFill: '#000000',
    starStroke: '#000000',
    raysStroke: '#000000',
    laurelStroke: '#000000',
    laurelBerries: '#000000',
    ribbonGradStart: '#ffffff',
    ribbonGradMid: '#f4f4f5',
    ribbonGradEnd: '#ffffff',
    ribbonFoldGradStart: '#000000',
    ribbonFoldGradEnd: '#3f3f46',
    ribbonWingFill: '#ffffff',
    ribbonStroke: '#000000',
    ribbonTextFill: '#000000',
    ribbonPinstripeTop: '#000000',
    ribbonPinstripeBottom: '#71717a',
    claspsFill: '#ffffff',
    claspsStroke: '#000000',
    goldStart: '#e4e4e7',
    goldMid: '#a1a1aa',
    goldEnd: '#3f3f46',
    isPrintLight: true
  }
};

export interface SchoolLogoProps {
  size?: number;
  className?: string;
  schoolNameText?: string;
  semisCodeText?: string;
  hideText?: boolean;
  colorTheme?: LogoColorTheme;
  fontWeight?: 'normal' | 'semibold' | 'bold' | 'black' | string;
  fontSizeModifier?: number;
  letterSpacingModifier?: number;
  textTransform?: 'uppercase' | 'capitalize' | 'original';
  customLogoUrl?: string;
}

export const SchoolLogo: React.FC<SchoolLogoProps> = ({ 
  size, 
  className = '',
  schoolNameText = 'GBELS ABDUL GHAFOOR SAMEJO',
  semisCodeText = 'SEMIS CODE: 406011538',
  hideText = false,
  colorTheme,
  fontWeight: propFontWeight,
  fontSizeModifier: propFontSizeMod,
  letterSpacingModifier: propLetterSpacingMod,
  textTransform: propTextTransform,
  customLogoUrl
}) => {
  // Listen for storage changes so all instances dynamically update when user switches theme or logo settings
  const [activeTheme, setActiveTheme] = useState<LogoColorTheme>(() => {
    if (colorTheme) return colorTheme;
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('gbels_logo_color_theme') as LogoColorTheme;
      if (stored && LOGO_THEMES[stored]) return stored;
    }
    return 'emerald';
  });

  const [activeCustomLogo, setActiveCustomLogo] = useState<string | null>(() => {
    if (customLogoUrl) return customLogoUrl;
    if (typeof window !== 'undefined') {
      return localStorage.getItem('gbels_custom_logo_url') || null;
    }
    return null;
  });
  const [imgError, setImgError] = useState(false);

  const [storedConfig, setStoredConfig] = useState(() => {
    if (typeof window === 'undefined') {
      return { size: 76, fontWeight: 'bold', fontSizeMod: 0, letterSpacingMod: 0, textTransform: 'uppercase' };
    }
    return {
      size: Number(localStorage.getItem('gbels_logo_size')) || 76,
      fontWeight: localStorage.getItem('gbels_logo_font_weight') || 'bold',
      fontSizeMod: Number(localStorage.getItem('gbels_logo_font_size_mod')) || 0,
      letterSpacingMod: Number(localStorage.getItem('gbels_logo_letter_spacing')) || 0,
      textTransform: localStorage.getItem('gbels_logo_name_transform') || 'uppercase'
    };
  });

  useEffect(() => {
    if (colorTheme) {
      setActiveTheme(colorTheme);
    }
    if (customLogoUrl !== undefined) {
      setActiveCustomLogo(customLogoUrl || null);
      setImgError(false);
    }
    // Also check permanent vault in IndexedDB if state is empty
    loadPermanentRecord<string>('gbels_custom_logo_url').then(vaultLogo => {
      if (vaultLogo) {
        setActiveCustomLogo(prev => prev || vaultLogo);
      }
    }).catch(() => {});

    const handleConfigChange = () => {
      const storedTheme = localStorage.getItem('gbels_logo_color_theme') as LogoColorTheme;
      if (storedTheme && LOGO_THEMES[storedTheme]) {
        setActiveTheme(storedTheme);
      }
      const custom = localStorage.getItem('gbels_custom_logo_url');
      if (custom) {
        setActiveCustomLogo(custom);
      } else {
        loadPermanentRecord<string>('gbels_custom_logo_url').then(vaultLogo => {
          setActiveCustomLogo(vaultLogo || null);
        }).catch(() => {});
      }
      setImgError(false);
      setStoredConfig({
        size: Number(localStorage.getItem('gbels_logo_size')) || 76,
        fontWeight: localStorage.getItem('gbels_logo_font_weight') || 'bold',
        fontSizeMod: Number(localStorage.getItem('gbels_logo_font_size_mod')) || 0,
        letterSpacingMod: Number(localStorage.getItem('gbels_logo_letter_spacing')) || 0,
        textTransform: localStorage.getItem('gbels_logo_name_transform') || 'uppercase'
      });
    };
    window.addEventListener('logo-theme-changed', handleConfigChange);
    window.addEventListener('storage', handleConfigChange);
    return () => {
      window.removeEventListener('logo-theme-changed', handleConfigChange);
      window.removeEventListener('storage', handleConfigChange);
    };
  }, [colorTheme, customLogoUrl]);

  const theme = LOGO_THEMES[activeTheme] || LOGO_THEMES.emerald;
  const reactId = useId();
  const uid = reactId.replace(/[^a-zA-Z0-9]/g, '');

  // Computed dimensions: prioritize explicit size prop, else use stored config size
  const actualSize = size !== undefined ? size : storedConfig.size;

  // Format school name for the circular seal - Strictly GBELS ABDUL GHAFOOR SAMEJO (No PARO MEHLANI):
  const rawSchoolName = (schoolNameText || '').trim();
  let cleanSchoolName = (rawSchoolName || 'GBELS ABDUL GHAFOOR SAMEJO')
    .replace(/GOVERNMENT\s+BOYS\s+ELEMENTARY\s+LOWER\s+SECONDARY\s+SCHOOL/gi, 'GBELS')
    .replace(/GOVERNMENT\s+BOYS\s+ELEMENTARY\s+SCHOOL/gi, 'GBELS')
    .replace(/GOVERNMENT\s+BOYS\s+PRIMARY\s+SCHOOL/gi, 'GBPS')
    .replace(/GOVERNMENT\s+BOYS\s+HIGH\s+SCHOOL/gi, 'GBHS')
    .replace(/GOVERNMENT\s+GIRLS\s+PRIMARY\s+SCHOOL/gi, 'GGPS')
    .replace(/GOVERNMENT\s+GIRLS\s+ELEMENTARY\s+SCHOOL/gi, 'GGELS')
    .replace(/GOVERNMENT\s+GIRLS\s+HIGH\s+SCHOOL/gi, 'GGHS')
    .replace(/\bPARO\s+MEHLANI\b/gi, '')
    .replace(/\bPARO\b/gi, '')
    .replace(/\bMEHLANI\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();

  // If cleaning leaves empty or missing, fallback to strict name
  if (!cleanSchoolName) {
    cleanSchoolName = 'GBELS ABDUL GHAFOOR SAMEJO';
  }

  const chosenTransform = propTextTransform || storedConfig.textTransform;
  if (chosenTransform === 'uppercase') {
    cleanSchoolName = cleanSchoolName.toUpperCase();
  } else if (chosenTransform === 'capitalize') {
    cleanSchoolName = cleanSchoolName.toLowerCase().replace(/\b\w/g, l => l.toUpperCase());
  }

  // Natural font sizing and letter-spacing for razor-sharp vector clarity (Arc is ~201px, safe top arc is ~160px)
  let baseFontSize = 11.0;
  let baseLetterSpacing = 0.5;
  if (cleanSchoolName.length > 40) {
    baseFontSize = 7.5;
    baseLetterSpacing = 0.05;
  } else if (cleanSchoolName.length > 32) {
    baseFontSize = 8.4;
    baseLetterSpacing = 0.15;
  } else if (cleanSchoolName.length > 25) {
    baseFontSize = 9.4;
    baseLetterSpacing = 0.3;
  } else if (cleanSchoolName.length > 18) {
    baseFontSize = 10.2;
    baseLetterSpacing = 0.4;
  }

  const fontSizeMod = propFontSizeMod !== undefined ? propFontSizeMod : storedConfig.fontSizeMod;
  const letterSpacingMod = propLetterSpacingMod !== undefined ? propLetterSpacingMod : storedConfig.letterSpacingMod;

  const schoolNameFontSize = Math.max(5, (baseFontSize + fontSizeMod)).toFixed(1);
  const schoolNameLetterSpacing = Math.max(0, (baseLetterSpacing + letterSpacingMod)).toFixed(2);

  const activeWeight = propFontWeight || storedConfig.fontWeight;
  const svgFontWeight = activeWeight === 'black' ? '900' : activeWeight === 'normal' ? '500' : activeWeight === 'semibold' ? '600' : '800';

  const semisFontSize = Math.max(6, (10.0 + (fontSizeMod * 0.7))).toFixed(1);

  if (activeCustomLogo && !imgError) {
    return (
      <div 
        className={`relative flex items-center justify-center shrink-0 transition-transform ${className}`}
        style={{ 
          width: `${actualSize}px`, 
          height: `${actualSize}px`, 
          minWidth: `${actualSize}px`, 
          minHeight: `${actualSize}px`,
          maxWidth: `${actualSize}px`, 
          maxHeight: `${actualSize}px` 
        }}
        title={`${cleanSchoolName} • ${semisCodeText} - Official School Logo`}
      >
        <img 
          src={activeCustomLogo} 
          alt={cleanSchoolName}
          onError={() => setImgError(true)}
          className="w-full h-full object-contain drop-shadow-xs print:drop-shadow-none"
        />
      </div>
    );
  }

  return (
    <div 
      className={`relative flex items-center justify-center shrink-0 transition-transform ${className}`}
      style={{ 
        width: `${actualSize}px`, 
        height: `${actualSize}px`, 
        minWidth: `${actualSize}px`, 
        minHeight: `${actualSize}px`,
        maxWidth: `${actualSize}px`, 
        maxHeight: `${actualSize}px` 
      }}
      title={`${schoolNameText} • ${semisCodeText} - Official School Emblem (${theme.name})`}
    >
      <svg 
        viewBox="0 0 200 200" 
        style={{ 
          width: '100%', 
          height: '100%', 
        }} 
        className="block print:drop-shadow-none" 
        xmlns="http://www.w3.org/2000/svg"
        shapeRendering="geometricPrecision"
        textRendering="geometricPrecision"
      >
        <defs>
          {/* Metallic Gold Gradient */}
          <linearGradient id="logoGold" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={theme.goldStart} />
            <stop offset="50%" stopColor={theme.goldMid} />
            <stop offset="100%" stopColor={theme.goldEnd} />
          </linearGradient>

          {/* Theme Ribbon Gradient for Base Patti */}
          <linearGradient id="ribbonGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={theme.ribbonGradStart} />
            <stop offset="25%" stopColor={theme.ribbonGradMid} />
            <stop offset="50%" stopColor={theme.ribbonGradMid} />
            <stop offset="75%" stopColor={theme.ribbonGradMid} />
            <stop offset="100%" stopColor={theme.ribbonGradEnd} />
          </linearGradient>

          {/* Ribbon Fold Shading Gradient */}
          <linearGradient id="ribbonFoldGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={theme.ribbonFoldGradStart} />
            <stop offset="100%" stopColor={theme.ribbonFoldGradEnd} />
          </linearGradient>

          {/* Circular Paths for Round Crest Text - Center at (100, 84), uniquely scoped per instance */}
          {/* Outer Ring - Top Arc (Radius = 60.5): Perfectly centered between 55 and 72 */}
          <path id={`crestTopArc-${uid}`} d="M 39.5,84 A 60.5,60.5 0 0,1 160.5,84" fill="none" />
          
          {/* Outer Ring - Bottom Arc (Radius = 67.5): SEMIS CODE centered between 55 and 72 */}
          <path id={`crestBottomArc-${uid}`} d="M 32.5,84 A 67.5,67.5 0 0,0 167.5,84" fill="none" />

          {/* Inner Medallion - Top Arc (Radius = 41.5): Arabic Quotation centered between 35 and 53 */}
          <path id={`crestArabicArc-${uid}`} d="M 58.5,84 A 41.5,41.5 0 0,1 141.5,84" fill="none" />

          {/* Inner Medallion - Bottom Arc (Radius = 47.0): "SE&LD GOVT OF SINDH" centered between 35 and 53 */}
          <path id={`crestSeldArc-${uid}`} d="M 53,84 A 47,47 0 0,0 147,84" fill="none" />

          {/* Base Ribbon Banner Arc: Elegantly curved and attached along the bottom base */}
          <path id={`ribbonPattiArc-${uid}`} d="M 28,154 Q 100,172 172,154" fill="none" />
        </defs>

        {/* 1. Main Round Seal (Center: 100, 84, Radius: 77) */}
        <g id="roundSealMedallion">
          {/* Outer shadow for circular medallion - hidden in print for seamless paper integration */}
          <circle cx="100" cy="85" r="77" fill="#000000" opacity="0.10" className="print:hidden logo-shadow" />

          {/* Outer Border */}
          <circle 
            cx="100" 
            cy="84" 
            r="77" 
            fill="#ffffff" 
            stroke={theme.outerRingStroke} 
            strokeWidth="2.5" 
          />
          
          {/* Outer Circular Band */}
          <circle 
            cx="100" 
            cy="84" 
            r="74" 
            fill={theme.outerRingFill} 
            stroke={theme.outerRingStroke} 
            strokeWidth="1.2" 
          />
          <circle 
            cx="100" 
            cy="84" 
            r="72" 
            fill="none" 
            stroke={theme.outerRingDashed} 
            strokeWidth="0.7" 
            strokeDasharray="2.5,1.5" 
            opacity="0.8" 
          />

          {/* Middle Ring Separator & Inner Medallion Background */}
          <circle 
            cx="100" 
            cy="84" 
            r="55" 
            fill="url(#logoGold)" 
            stroke={theme.goldEnd} 
            strokeWidth="0.8" 
          />
          <circle 
            cx="100" 
            cy="84" 
            r="53" 
            fill={theme.innerRingFill} 
            stroke={theme.innerRingStroke} 
            strokeWidth="1" 
          />
          <circle 
            cx="100" 
            cy="84" 
            r="35" 
            fill={theme.centerBg} 
            stroke={theme.centerStroke} 
            strokeWidth="1.2" 
          />

          {!hideText && (
            <>
              {/* --- OUTER CIRCULAR BAND (HIGH CONTRAST & RAZOR-SHARP VECTOR FOR PRINT) --- */}
              {/* Outer Top Arc: School Name (Single-pass pure vector fill - NO stroke, NO textLength squishing, NO double-text) */}
              <text 
                fontSize={schoolNameFontSize} 
                fill={theme.schoolNameFill} 
                fontWeight={svgFontWeight} 
                fontFamily="'Arial', 'Helvetica Neue', 'Segoe UI', system-ui, sans-serif" 
                letterSpacing={schoolNameLetterSpacing}
              >
                <textPath 
                  href={`#crestTopArc-${uid}`} 
                  startOffset="50%" 
                  textAnchor="middle"
                >
                  {cleanSchoolName}
                </textPath>
              </text>

              {/* Outer Bottom Arc: SEMIS Code */}
              <text 
                fontSize={semisFontSize} 
                fill={theme.semisCodeFill} 
                fontWeight={svgFontWeight} 
                fontFamily="'Arial', 'Helvetica Neue', 'Segoe UI', system-ui, sans-serif" 
                letterSpacing="0.8"
              >
                <textPath href={`#crestBottomArc-${uid}`} startOffset="50%" textAnchor="middle">
                  {semisCodeText}
                </textPath>
              </text>

              {/* Outer Left & Right Separator Stars (Enlarged & positioned at edges of SEMIS Code - NO overlap with School Name) */}
              <g transform="translate(40.4, 108.7) rotate(-16)">
                <polygon 
                  points="0,-4.8 1.1,-1.5 4.6,-1.5 1.8,0.6 2.8,3.9 0,1.9 -2.8,3.9 -1.8,0.6 -4.6,-1.5 -1.1,-1.5" 
                  fill={theme.starsFill} 
                  stroke={theme.isPrintLight ? theme.outerRingStroke : theme.goldEnd || '#92400e'} 
                  strokeWidth="0.35" 
                  strokeLinejoin="round" 
                />
              </g>
              <g transform="translate(159.6, 108.7) rotate(16)">
                <polygon 
                  points="0,-4.8 1.1,-1.5 4.6,-1.5 1.8,0.6 2.8,3.9 0,1.9 -2.8,3.9 -1.8,0.6 -4.6,-1.5 -1.1,-1.5" 
                  fill={theme.starsFill} 
                  stroke={theme.isPrintLight ? theme.outerRingStroke : theme.goldEnd || '#92400e'} 
                  strokeWidth="0.35" 
                  strokeLinejoin="round" 
                />
              </g>

              {/* --- INNER CIRCULAR BAND (GOLE STYLE - BOLD & CLEAR) --- */}
              {/* Arabic Quotation (Circular Top Arc in Inner Band, perfectly centered away from lines) */}
              <text 
                fontSize="11.2" 
                fill={theme.arabicFill} 
                fontWeight="900" 
                fontFamily="'Traditional Arabic', 'Scheherazade New', 'Amiri', 'Noto Naskh Arabic', Arial, serif"
                style={{ 
                  letterSpacing: '0.2px'
                }}
              >
                <textPath href={`#crestArabicArc-${uid}`} startOffset="50%" textAnchor="middle">
                  وَقُل رَّبِّ زِدْنِي عِلْمًا
                </textPath>
              </text>

              {/* SELD Govt Of Sindh (Circular Bottom Arc in Inner Band, perfectly centered) */}
              <text 
                fontSize="8.2" 
                fill={theme.seldFill} 
                fontWeight="900" 
                fontFamily="system-ui, -apple-system, 'Segoe UI', Arial, sans-serif" 
                letterSpacing="0.6"
              >
                <textPath href={`#crestSeldArc-${uid}`} startOffset="50%" textAnchor="middle">
                  SE&amp;LD GOVT OF SINDH
                </textPath>
              </text>

              {/* Inner Left & Right Separator Dots at Y=84 */}
              <circle cx="56" cy="84" r="2.0" fill={theme.dotsFill} />
              <circle cx="144" cy="84" r="2.0" fill={theme.dotsFill} />
            </>
          )}

          {/* Central Core Emblem (Knowledge Star & Open Book) */}
          {/* Symmetrical Knowledge Rays */}
          <g opacity="0.75">
            <line x1="100" y1="63" x2="100" y2="58" stroke={theme.raysStroke} strokeWidth="1.1" strokeLinecap="round" />
            <line x1="95" y1="65" x2="90" y2="62" stroke={theme.raysStroke} strokeWidth="0.9" strokeLinecap="round" />
            <line x1="105" y1="65" x2="110" y2="62" stroke={theme.raysStroke} strokeWidth="0.9" strokeLinecap="round" />
          </g>

          {/* Upright Golden Star */}
          <g transform="translate(100, 67)">
            <polygon 
              points="0,-4.5 1.4,-1.4 4.5,-1.4 2,0.7 3,3.9 0,1.9 -3,3.9 -2,0.7 -4.5,-1.4 -1.4,-1.4" 
              fill={theme.starFill} 
              stroke={theme.starStroke} 
              strokeWidth="0.4" 
              strokeLinejoin="round" 
            />
          </g>

          {/* Center Open Book Illustration (Strictly Symmetrical & Straight) */}
          <g transform="translate(100, 84)">
            {/* Book Shadow */}
            <path d="M -17,13 C -8,16 0,13 0,13 C 0,13 8,16 17,13 L 17,14 C 8,17 0,14 0,14 C 0,14 -8,17 -17,14 Z" fill="#94a3b8" opacity="0.30" />

            {/* Left Page */}
            <path d="M -17,-8 C -8,-12 0,-8 0,-1 L 0,12 C -8,7 -17,10 -17,6 Z" fill={theme.bookPageFill} stroke={theme.bookStroke} strokeWidth="1.2" strokeLinejoin="round" />

            {/* Right Page */}
            <path d="M 17,-8 C 8,-12 0,-8 0,-1 L 0,12 C 8,7 17,10 17,6 Z" fill={theme.bookPageShade} stroke={theme.bookStroke} strokeWidth="1.2" strokeLinejoin="round" />

            {/* Center Spine Line */}
            <line x1="0" y1="-2" x2="0" y2="13" stroke={theme.bookSpineStroke} strokeWidth="1.3" strokeLinecap="round" />

            {/* Left Page Text Lines */}
            <line x1="-13" y1="-3" x2="-3" y2="-1" stroke={theme.bookLineStroke} strokeWidth="0.9" strokeLinecap="round" />
            <line x1="-13" y1="0" x2="-3" y2="2" stroke={theme.bookLineStroke} strokeWidth="0.9" strokeLinecap="round" />
            <line x1="-13" y1="3" x2="-3" y2="5" stroke={theme.bookLineStroke} strokeWidth="0.9" strokeLinecap="round" />

            {/* Right Page Text Lines */}
            <line x1="3" y1="-1" x2="13" y2="-3" stroke={theme.bookLineStroke} strokeWidth="0.9" strokeLinecap="round" />
            <line x1="3" y1="2" x2="13" y2="0" stroke={theme.bookLineStroke} strokeWidth="0.9" strokeLinecap="round" />
            <line x1="3" y1="5" x2="13" y2="3" stroke={theme.bookLineStroke} strokeWidth="0.9" strokeLinecap="round" />
          </g>

          {/* Symmetrical Laurel Branches Under Book */}
          <g stroke={theme.laurelStroke} fill="none" strokeLinecap="round">
            <path d="M 95,101 C 87,102 80,98 77,88" strokeWidth="0.9" />
            <circle cx="80" cy="93" r="1.2" fill={theme.laurelBerries} />
            <circle cx="85" cy="98" r="1.2" fill={theme.laurelBerries} />
            <circle cx="90" cy="100" r="1.2" fill={theme.laurelBerries} />

            <path d="M 105,101 C 113,102 120,98 123,88" strokeWidth="0.9" />
            <circle cx="120" cy="93" r="1.2" fill={theme.laurelBerries} />
            <circle cx="115" cy="98" r="1.2" fill={theme.laurelBerries} />
            <circle cx="110" cy="100" r="1.2" fill={theme.laurelBerries} />
          </g>
        </g>

        {/* 2. ATTACHED & CURVED BOTTOM BASE PATTI (پڙهندي سنڌ ته وڌندي سنڌ) */}
        {/* Physically attached and hugging the bottom curve of the round logo seal */}
        <g id="bottomBaseRibbonPatti">
          {/* Drop shadow behind ribbon and connection joint - hidden in print */}
          <path 
            d="M 24,144 Q 100,163 176,144 L 176,165 Q 100,183 24,165 Z" 
            fill="#000000" 
            opacity="0.25" 
            className="print:hidden logo-shadow"
          />

          {/* Left Ribbon Notch / Swallowtail End */}
          <g id="leftRibbonWing">
            {/* Swallowtail Flag */}
            <path 
              d="M 24,142 L 4,136 L 12,148 L 4,160 L 24,156 Z" 
              fill={theme.ribbonWingFill} 
              stroke={theme.ribbonStroke} 
              strokeWidth="0.8" 
            />
            {/* 3D Fold Shading */}
            <polygon 
              points="24,142 24,163 14,152" 
              fill="url(#ribbonFoldGrad)" 
              stroke={theme.ribbonStroke} 
              strokeWidth="0.6" 
            />
          </g>

          {/* Right Ribbon Notch / Swallowtail End */}
          <g id="rightRibbonWing">
            {/* Swallowtail Flag */}
            <path 
              d="M 176,142 L 196,136 L 188,148 L 196,160 L 176,156 Z" 
              fill={theme.ribbonWingFill} 
              stroke={theme.ribbonStroke} 
              strokeWidth="0.8" 
            />
            {/* 3D Fold Shading */}
            <polygon 
              points="176,142 176,163 186,152" 
              fill="url(#ribbonFoldGrad)" 
              stroke={theme.ribbonStroke} 
              strokeWidth="0.6" 
            />
          </g>

          {/* Main Arched & Curved Ribbon Body (Physically overlapping the circular seal at Y=159) */}
          <path 
            d="M 24,142 Q 100,159 176,142 L 176,163 Q 100,180 24,163 Z" 
            fill="url(#ribbonGrad)" 
            stroke={theme.ribbonStroke} 
            strokeWidth="1.3" 
          />

          {/* Elegant Inner Gold Pinstripes following the curve */}
          <path 
            d="M 27,144 Q 100,161 173,144" 
            fill="none" 
            stroke={theme.ribbonPinstripeTop} 
            strokeWidth="0.65" 
            opacity="0.9" 
          />
          <path 
            d="M 27,161 Q 100,178 173,161" 
            fill="none" 
            stroke={theme.ribbonPinstripeBottom} 
            strokeWidth="0.65" 
            opacity="0.8" 
          />

          {/* Sindhi Inscription curved along the ribbon - Pristine, Bold & Crystal Clear in Solid Black for Print */}
          <text 
            fontSize="13.5" 
            fill={theme.ribbonTextFill || '#000000'} 
            stroke="#ffffff"
            strokeWidth="0.3"
            paintOrder="stroke fill"
            fontWeight="900" 
            fontFamily="'Noto Sans Arabic', 'Scheherazade New', 'Amiri', 'Traditional Arabic', sans-serif"
            style={{ 
              letterSpacing: '0.2px'
            }}
            className="print:fill-black font-black"
          >
            <textPath href={`#ribbonPattiArc-${uid}`} startOffset="50%" textAnchor="middle">
              پڙهندي سنڌ ته وڌندي سنڌ
            </textPath>
          </text>
        </g>
      </svg>
    </div>
  );
};
