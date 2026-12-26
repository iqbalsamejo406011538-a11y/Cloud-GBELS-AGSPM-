import { QRCodeSVG } from 'qrcode.react';
import Editor from 'react-simple-wysiwyg';
import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  FileText,
  Printer,
  Plus,
  Trash2,
  Save,
  ChevronRight,
  Search,
  CheckCircle2,
  Sparkles,
  Clock,
  Languages,
  Undo2,
  Archive,
  Megaphone,
  Maximize2,
  ZoomIn,
  ZoomOut
} from 'lucide-react';
import { InstitutionalSettings, OutwardDakRecord, DigitalArchiveEntry } from '../types';
import { triggerPrint, generateFullOutwardNo } from '../lib/utils';
import { captureToPdf } from '../lib/pdf-utils';
import { SchoolLogo } from '../components/SchoolLogo';
import { DraggableSignatureStampOverlay } from '../components/DraggableSignatureStampOverlay';
import {
  MULTILINGUAL_TEMPLATES,
  CIRCULAR_TEMPLATES,
  MultilingualLetterTemplate,
  translateLetterText,
  translateFullLetterWithAi,
  translateTextWithAi,
  LetterLanguage
} from '../utils/letterTranslator';
import { CLOUD_CONFIG_UPDATED_EVENT, syncOfficeLettersToCloud } from '../lib/firestoreSync';
import { getActiveAuthenticatedUser } from '../lib/auth';
import { isAdminRole } from '../lib/cloudRbac';

export type OfficeDocType = 'letter' | 'circular';

interface OfficeLetter {
  id: string;
  docType?: OfficeDocType;
  circularHeading?: string;
  refNo: string;
  date: string;
  addressedToName: string;
  addressedToTitle: string;
  addressedToAddress: string;
  subject: string;
  content: string; // HTML or paragraphs separated by double newline
  copiesTo: string[]; // Carbon copy / distribution list
  signatoryName: string;
  signatoryDesignation: string;
  signatorySchool: string;
  showStamp: boolean;
  showWatermark: boolean;
  showQrCode: boolean;
  showToSection?: boolean;
  showSubjectSection?: boolean;
  showCopiesToSection?: boolean;
  category: string;
  language?: LetterLanguage;
  signatureGap?: number; // Space in pixels between content and signature
  contentPaddingX?: number; // Custom horizontal padding for width control
  fontSize?: number; // Custom font size for body content
  footerGap?: number; // Gap before the footer (QR code line)
  printScale?: number; // Manual A4 fit percentage (80 - 100)
}

const ALLOWED_HTML_TAGS = new Set([
  'P',
  'DIV',
  'BR',
  'B',
  'STRONG',
  'I',
  'EM',
  'U',
  'UL',
  'OL',
  'LI',
  'SPAN',
  'H1',
  'H2',
  'H3',
  'H4',
  'BLOCKQUOTE'
]);

function escapeHtmlText(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeLetterHtml(rawHtml: string): string {
  if (!rawHtml) return '';
  if (typeof window === 'undefined' || typeof DOMParser === 'undefined') {
    return rawHtml
      .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
      .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '')
      .replace(/\son\w+="[^"]*"/gi, '')
      .replace(/\son\w+='[^']*'/gi, '');
  }

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(`<div>${rawHtml}</div>`, 'text/html');
    const root = doc.body.firstElementChild;
    if (!root) return '';

    const cleanNode = (node: Node): string => {
      if (node.nodeType === Node.TEXT_NODE) {
        return escapeHtmlText(node.textContent || '');
      }
      if (node.nodeType !== Node.ELEMENT_NODE) {
        return '';
      }
      const el = node as Element;
      const tag = el.tagName.toUpperCase();
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'IFRAME' || tag === 'OBJECT' || tag === 'EMBED') {
        return '';
      }

      const childrenHtml = Array.from(el.childNodes).map(cleanNode).join('');

      if (!ALLOWED_HTML_TAGS.has(tag)) {
        return childrenHtml;
      }

      const lowerTag = tag.toLowerCase();
      if (lowerTag === 'br') return '<br />';

      // Preserve safe alignment & direction only if present
      const attrs: string[] = [];
      const dir = el.getAttribute('dir');
      if (dir === 'rtl' || dir === 'ltr') {
        attrs.push(`dir="${dir}"`);
      }
      const align = el.getAttribute('align');
      if (align && /^(left|right|center|justify)$/i.test(align)) {
        attrs.push(`style="text-align:${align.toLowerCase()}"`);
      }

      const attrStr = attrs.length > 0 ? ' ' + attrs.join(' ') : '';
      return `<${lowerTag}${attrStr}>${childrenHtml}</${lowerTag}>`;
    };

    return Array.from(root.childNodes).map(cleanNode).join('');
  } catch {
    return escapeHtmlText(rawHtml);
  }
}

function formatBodyForHtml(rawContent: string): string {
  if (!rawContent || !rawContent.trim()) return '';
  const hasHtmlTags = /<(?:p|div|br|ul|ol|li|b|strong|i|em|u|h[1-6]|blockquote)\b[^>]*>/i.test(rawContent);
  if (hasHtmlTags) {
    return sanitizeLetterHtml(rawContent);
  }

  const paragraphs = rawContent
    .split(/\n{2,}/)
    .map(p => p.trim())
    .filter(Boolean);

  if (paragraphs.length === 0) return '';
  return paragraphs
    .map(para => `<p>${escapeHtmlText(para).replace(/\n/g, '<br />')}</p>`)
    .join('');
}

function htmlToPlainText(rawContent: string): string {
  if (!rawContent) return '';
  if (!/<[a-z][\s\S]*>/i.test(rawContent)) {
    return rawContent;
  }
  return rawContent
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|div|li|h[1-6]|blockquote)>/gi, '\n\n')
    .replace(/<li[^>]*>/gi, '• ')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

interface OfficeLettersViewProps {
  settings: InstitutionalSettings;
  onSaveOutward?: (records: any[]) => void;
  onIssueOutward?: (data: Partial<OutwardDakRecord>) => OutwardDakRecord;
  outwardRecords?: OutwardDakRecord[];
  onSaveArchive?: (archive: DigitalArchiveEntry[]) => void;
  onAutoArchive?: (entries: DigitalArchiveEntry | DigitalArchiveEntry[]) => void;
  archive?: DigitalArchiveEntry[];
}

export const OfficeLettersView: React.FC<OfficeLettersViewProps> = ({
  settings,
  onSaveOutward,
  onIssueOutward,
  outwardRecords = [],
  onSaveArchive,
  onAutoArchive,
  archive = []
}) => {
  const [letters, setLetters] = useState<OfficeLetter[]>([]);
  const [activeLetter, setActiveLetter] = useState<OfficeLetter>({
    id: 'letter-temp',
    docType: 'letter',
    circularHeading: 'OFFICE CIRCULAR',
    refNo: '',
    date: '',
    addressedToTitle: '',
    addressedToName: '',
    addressedToAddress: '',
    subject: '',
    content: '',
    copiesTo: [''],
    signatoryName: '',
    signatoryDesignation: '',
    signatorySchool: '',
    showStamp: true,
    showWatermark: true,
    showQrCode: true,
    showToSection: true,
    showSubjectSection: true,
    showCopiesToSection: true,
    category: 'Official Letter',
    language: 'en',
    signatureGap: 34,
    contentPaddingX: 44,
    fontSize: 13.5,
    footerGap: 8,
    printScale: 100
  });

  const [aiPrompt, setAiPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTemplateIndex, setSelectedTemplateIndex] = useState<number | null>(null);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [currentLang, setCurrentLang] = useState<LetterLanguage>('en');
  const [historyLetter, setHistoryLetter] = useState<OfficeLetter | null>(null);
  const [translationNotice, setTranslationNotice] = useState<string | null>(null);
  const [isArchiving, setIsArchiving] = useState(false);
  const [selectedLetterIds, setSelectedLetterIds] = useState<Set<string>>(new Set());
  const [previewZoomMode, setPreviewZoomMode] = useState<'fit' | 0.75 | 1>('fit');
  const [fitScale, setFitScale] = useState<number>(1);
  const [autoA4Scale, setAutoA4Scale] = useState<number>(1);
  const previewViewportRef = useRef<HTMLDivElement | null>(null);
  const innerSheetMeasureRef = useRef<HTMLDivElement | null>(null);

  const currentDocType: OfficeDocType = activeLetter.docType || 'letter';
  const activeTemplateList: MultilingualLetterTemplate[] =
    currentDocType === 'circular' ? CIRCULAR_TEMPLATES : MULTILINGUAL_TEMPLATES;

  // Measure preview container width so A4 sheet (794px x 1122px) scales proportionally without distortion or auto-zoom
  useEffect(() => {
    const el = previewViewportRef.current;
    if (!el) return;

    const updateScale = () => {
      const availableW = Math.max(260, el.clientWidth - 24);
      const ratio = Math.min(1, availableW / 794);
      setFitScale(Number(ratio.toFixed(3)));
    };

    updateScale();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(updateScale);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateScale);
    return () => window.removeEventListener('resize', updateScale);
  }, []);

  // Measure inner printable content height so A4 single-page print never clips or spills to Page 2
  useEffect(() => {
    const measureEl = innerSheetMeasureRef.current;
    if (!measureEl) return;
    const raf = requestAnimationFrame(() => {
      const contentH = measureEl.scrollHeight;
      // Printable A4 height (296mm ~ 1118px) minus top/bottom padding (~48px) => ~1070px safe target
      const maxSafeHeight = 1068;
      if (contentH > maxSafeHeight) {
        const computed = Math.max(0.76, Math.min(1, maxSafeHeight / contentH));
        setAutoA4Scale(Number(computed.toFixed(3)));
      } else {
        setAutoA4Scale(1);
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [
    activeLetter.content,
    activeLetter.subject,
    activeLetter.addressedToTitle,
    activeLetter.addressedToName,
    activeLetter.addressedToAddress,
    activeLetter.copiesTo,
    activeLetter.fontSize,
    activeLetter.signatureGap,
    activeLetter.footerGap,
    activeLetter.docType,
    activeLetter.showToSection,
    activeLetter.showSubjectSection,
    activeLetter.showCopiesToSection,
    currentLang
  ]);

  // Load existing letters and subscribe to real-time Cloud Firestore updates
  useEffect(() => {
    const loadLettersFromStorage = (fromCloud = false) => {
      const stored = localStorage.getItem('gbels_office_letters');
      if (stored) {
        try {
          const parsed = JSON.parse(stored);
          if (Array.isArray(parsed)) {
            setLetters(parsed);
            if (!fromCloud && parsed.length > 0) {
              setActiveLetter({
                ...parsed[0],
                docType: parsed[0].docType || 'letter',
                language: parsed[0].language || 'en',
                printScale: parsed[0].printScale || 100
              });
              setCurrentLang(parsed[0].language || 'en');
            } else if (!fromCloud && parsed.length === 0) {
              loadDefaultLetter();
            }
            return;
          }
        } catch (e) {
          if (!fromCloud) loadDefaultLetter();
          return;
        }
      }
      if (!fromCloud) {
        loadDefaultLetter();
      }
    };

    loadLettersFromStorage(false);
    const onCloudSync = () => loadLettersFromStorage(true);
    window.addEventListener(CLOUD_CONFIG_UPDATED_EVENT, onCloudSync);
    window.addEventListener('storage', onCloudSync);
    return () => {
      window.removeEventListener(CLOUD_CONFIG_UPDATED_EVENT, onCloudSync);
      window.removeEventListener('storage', onCloudSync);
    };
  }, []);

  const loadDefaultLetter = () => {
    const today = new Date().toISOString().split('-')[0];
    const ref = generateFullOutwardNo(outwardRecords, 'Official Letter', today);

    const initialLetter: OfficeLetter = {
      id: `letter-${Date.now()}`,
      docType: 'letter',
      circularHeading: 'OFFICE CIRCULAR',
      refNo: ref,
      date: new Date().toISOString().split('T')[0],
      addressedToTitle: 'The Taluka Education Officer (E,S&HS)',
      addressedToName: 'Taluka Education Department Office',
      addressedToAddress: 'Dahli, District Tharparkar, Govt. of Sindh',
      subject: 'SUBMISSION OF MONTHLY PROGRESS REPORT AND ACADEMIC DATA VERIFICATION FOR THE SESSION.',
      content: formatBodyForHtml(
        "I have the honor to submit herewith the detailed monthly progress report of Government Boys Elementary School Abdul Ghafoor Samejo Paro Mehlani, Taluka Dahli, District Tharparkar, for your kind perusal and review.\n\nThe report covers critical performance metrics including student daily attendance rates, teacher attendance logging, and the progression of the newly integrated digital register system. Our overall attendance rate has reached a commendable 92%, and the curriculum implementation is proceeding strictly in line with the prescribed national framework guidelines.\n\nWe express our deepest appreciation for your continuous support, leadership, and regular guidance towards improving elementary school standards in the Tharparkar district."
      ),
      copiesTo: [
        'The District Education Officer (E,S&HS), Tharparkar @ Mithi for favor of kind information.',
        'The Director of Schools Education (Primary & Elementary), Mirpurkhas Region.',
        'Office File Copy.'
      ],
      signatoryName: settings.headmasterName || 'Iqbal Ahmed Samejo',
      signatoryDesignation: settings.headmasterDesignation || 'HEAD MASTER',
      signatorySchool: settings.schoolName || 'GBELS ABDUL GHAFOOR SAMEJO',
      showStamp: true,
      showWatermark: true,
      showQrCode: true,
      showToSection: true,
      showSubjectSection: true,
      showCopiesToSection: true,
      category: 'Official Letter',
      language: 'en',
      signatureGap: 36,
      contentPaddingX: 46,
      fontSize: 13.5,
      footerGap: 8,
      printScale: 100
    };
    setActiveLetter(initialLetter);
    setCurrentLang('en');
  };

  // Switch template with respect to currently selected language and docType
  const handleApplyTemplate = (index: number, lang: LetterLanguage = currentLang, listOverride?: MultilingualLetterTemplate[]) => {
    const sourceList = listOverride || activeTemplateList;
    const template = sourceList[index];
    if (!template) return;

    const targetDocType: OfficeDocType = template.docType === 'circular' ? 'circular' : 'letter';
    setSelectedTemplateIndex(index);
    const todayYear = new Date().toISOString().split('-')[0];
    const ref = generateFullOutwardNo(
      outwardRecords,
      targetDocType === 'circular' ? 'Official Circular' : 'Official Letter',
      todayYear
    );

    setActiveLetter(prev => ({
      ...prev,
      id: prev.id === 'letter-temp' ? `letter-${Date.now()}` : prev.id,
      docType: targetDocType,
      circularHeading:
        targetDocType === 'circular'
          ? lang === 'sd'
            ? 'آفيس سرڪيولر'
            : lang === 'ur'
            ? 'دفتری سرکلر'
            : 'OFFICE CIRCULAR'
          : prev.circularHeading,
      refNo: ref,
      date: new Date().toISOString().split('T')[0],
      addressedToTitle: template.addressedToTitle[lang] || template.addressedToTitle.en,
      addressedToName: template.addressedToName[lang] || template.addressedToName.en,
      addressedToAddress: template.addressedToAddress[lang] || template.addressedToAddress.en,
      subject: template.subject[lang] || template.subject.en,
      content: formatBodyForHtml(template.content[lang] || template.content.en),
      copiesTo: [...(template.copiesTo[lang] || template.copiesTo.en)],
      signatoryName: settings.headmasterName || prev.signatoryName,
      signatoryDesignation:
        lang === 'sd'
          ? 'هيڊماستر'
          : lang === 'ur'
          ? 'ہیڈ ماسٹر'
          : settings.headmasterDesignation || prev.signatoryDesignation || 'HEAD MASTER',
      signatorySchool: settings.schoolName || prev.signatorySchool,
      showStamp: prev.showStamp,
      showWatermark: prev.showWatermark,
      showQrCode: prev.showQrCode,
      showToSection: prev.showToSection ?? true,
      showSubjectSection: prev.showSubjectSection ?? true,
      showCopiesToSection: prev.showCopiesToSection ?? true,
      category: template.category,
      language: lang,
      signatureGap: prev.signatureGap ?? 36,
      contentPaddingX: prev.contentPaddingX ?? 46,
      fontSize: prev.fontSize ?? 13.5,
      footerGap: prev.footerGap ?? 8,
      printScale: prev.printScale ?? 100
    }));
  };

  const handleSwitchDocType = (mode: OfficeDocType) => {
    if (mode === currentDocType) return;
    if (mode === 'circular') {
      const hasCustomDraft = activeLetter.subject.trim() || htmlToPlainText(activeLetter.content).trim();
      if (!hasCustomDraft || selectedTemplateIndex !== null) {
        handleApplyTemplate(0, currentLang, CIRCULAR_TEMPLATES);
      } else {
        setActiveLetter(prev => ({
          ...prev,
          docType: 'circular',
          category: 'Official Circular',
          circularHeading:
            currentLang === 'sd' ? 'آفيس سرڪيولر' : currentLang === 'ur' ? 'دفتری سرکلر' : 'OFFICE CIRCULAR'
        }));
      }
    } else {
      setActiveLetter(prev => ({
        ...prev,
        docType: 'letter',
        category: 'Official Letter'
      }));
    }
  };

  const handleGenerateAI = async () => {
    if (!aiPrompt.trim()) return;
    setIsGenerating(true);
    try {
      const isCircular = currentDocType === 'circular';
      const response = await fetch('/api/gemini', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: `Generate an official school ${isCircular ? 'CIRCULAR (general office order/notice for staff, students, and/or parents with clear numbered points)' : 'letter'} based on this request/context: "${aiPrompt}".
          Language: ${currentLang === 'sd' ? 'Sindhi (سنڌي)' : currentLang === 'ur' ? 'Urdu (اردو)' : 'English'}
          
          You MUST respond in valid JSON format with exactly these two keys:
          - "subject": A professional, formal subject line in ALL CAPS (if English) suitable for an official Sindh Education Department ${isCircular ? 'circular' : 'letter'}.
          - "content": The formal body paragraphs ${isCircular ? '(with numbered instructions 1., 2., 3. where appropriate)' : ''}, separated by double newlines (\\n\\n). Do not include headers, ref no, date, or signature block.`,
          systemInstruction: `You are an expert school administrative assistant proficient in official ${isCircular ? 'Office Circulars' : 'correspondence'} for the Sindh Education Department. Always respond strictly in valid JSON format with keys 'subject' and 'content'.`
        }),
      });
      const data = await response.json();
      if (data.text) {
        let rawText = data.text.trim();
        rawText = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');

        try {
          const firstBrace = rawText.indexOf('{');
          const lastBrace = rawText.lastIndexOf('}');
          const candidate = (firstBrace !== -1 && lastBrace !== -1) ? rawText.substring(firstBrace, lastBrace + 1) : rawText;
          const parsed = JSON.parse(candidate);
          setSelectedTemplateIndex(null);
          setActiveLetter(prev => ({
            ...prev,
            subject: parsed.subject || prev.subject,
            content: formatBodyForHtml(parsed.content || rawText)
          }));
        } catch (jsonErr) {
          setSelectedTemplateIndex(null);
          setActiveLetter(prev => ({ ...prev, content: formatBodyForHtml(data.text) }));
        }
        setAiPrompt('');
      } else if (data.error) {
        setTranslationNotice('AI Error: ' + data.error);
        setTimeout(() => setTranslationNotice(null), 3500);
      }
    } catch (error) {
      console.error("AI Generation failed", error);
      setTranslationNotice('Failed to generate content. Please try again.');
      setTimeout(() => setTranslationNotice(null), 3500);
    } finally {
      setIsGenerating(false);
    }
  };

  const handlePrintExactA4 = () => {
    triggerPrint('portrait', '0mm');
  };

  const handleArchiveAndPrint = async () => {
    setIsArchiving(true);
    
    // 1. Save and register if needed
    const savedLetter = handleSaveLetter();
    const isCircular = (savedLetter?.docType || currentDocType) === 'circular';
    const docLabel = isCircular ? 'Circular' : 'Letter';
    const archiveCategory = isCircular ? 'Official Document' : 'Official Letter';
    
    // 2. Capture
    setTimeout(async () => {
      const entry = await captureToPdf(
        'letterhead-printable-canvas',
        `${(activeLetter.subject || docLabel).replace(/[^a-z0-9]/gi, '_')}.pdf`,
        `${docLabel}: ${activeLetter.subject || activeLetter.refNo}`,
        archiveCategory,
        {
          refNo: activeLetter.refNo || savedLetter?.refNo
        }
      );

      if (entry) {
        if (onAutoArchive) {
          onAutoArchive(entry);
        } else if (onSaveArchive) {
          onSaveArchive([entry, ...archive]);
        }
      }
      
      setIsArchiving(false);
      handlePrintExactA4();
    }, 500);
  };

  // Translate Complete Letter / Circular (Subject, Body, Address, CC, Signatory) to target language (Sindhi, Urdu, English)
  const handleTranslateContent = async (targetLang: LetterLanguage) => {
    if (targetLang === currentLang && activeLetter.language === targetLang) return;

    // Save previous state for Undo
    setHistoryLetter({ ...activeLetter });
    setIsTranslating(true);
    const targetLangLabel =
      targetLang === 'sd' ? 'Sindhi (سنڌي)' : targetLang === 'ur' ? 'Urdu (اردو)' : 'English';
    const docLabel = currentDocType === 'circular' ? 'circular' : 'letter';
    setTranslationNotice(`Translating entire ${docLabel} into ${targetLangLabel}...`);

    const plainBody = htmlToPlainText(activeLetter.content);

    try {
      // Dynamic intelligent AI translation of the complete letter/circular with comprehensive fallback
      const translated = await translateFullLetterWithAi(
        { ...activeLetter, content: plainBody },
        targetLang,
        currentLang
      );

      setActiveLetter(prev => ({
        ...prev,
        ...translated,
        content: formatBodyForHtml(translated.content || plainBody),
        circularHeading:
          prev.docType === 'circular'
            ? targetLang === 'sd'
              ? 'آفيس سرڪيولر'
              : targetLang === 'ur'
              ? 'دفتری سرکلر'
              : 'OFFICE CIRCULAR'
            : prev.circularHeading,
        language: targetLang
      }));

      setCurrentLang(targetLang);
      setTranslationNotice(`Complete ${docLabel} translated into ${targetLangLabel} successfully!`);
    } catch (error) {
      console.error("Translation error:", error);
      // Fallback
      const translatedSubject = translateLetterText(activeLetter.subject, targetLang, currentLang);
      const translatedContent = translateLetterText(plainBody, targetLang, currentLang);
      const translatedToTitle = translateLetterText(activeLetter.addressedToTitle, targetLang, currentLang);
      const translatedToName = translateLetterText(activeLetter.addressedToName, targetLang, currentLang);
      const translatedToAddress = translateLetterText(activeLetter.addressedToAddress, targetLang, currentLang);
      const translatedCopies = activeLetter.copiesTo.map(cc => translateLetterText(cc, targetLang, currentLang));
      const translatedDesignation =
        targetLang === 'sd' ? 'هيڊماستر' : targetLang === 'ur' ? 'ہیڈ ماسٹر' : 'HEAD MASTER';

      setActiveLetter(prev => ({
        ...prev,
        subject: translatedSubject,
        content: formatBodyForHtml(translatedContent),
        addressedToTitle: translatedToTitle,
        addressedToName: translatedToName,
        addressedToAddress: translatedToAddress,
        copiesTo: translatedCopies,
        signatoryDesignation: translatedDesignation,
        circularHeading:
          prev.docType === 'circular'
            ? targetLang === 'sd'
              ? 'آفيس سرڪيولر'
              : targetLang === 'ur'
              ? 'دفتری سرکلر'
              : 'OFFICE CIRCULAR'
            : prev.circularHeading,
        language: targetLang
      }));

      setCurrentLang(targetLang);
      setTranslationNotice(`${currentDocType === 'circular' ? 'Circular' : 'Letter'} translated into ${targetLangLabel}`);
    } finally {
      setIsTranslating(false);
      setTimeout(() => setTranslationNotice(null), 3500);
    }
  };

  // Translate ONLY the Subject to target language
  const handleTranslateSubjectOnly = async (targetLang: LetterLanguage) => {
    if (!activeLetter.subject.trim()) return;

    setHistoryLetter({ ...activeLetter });
    setIsTranslating(true);
    const targetLangLabel =
      targetLang === 'sd' ? 'Sindhi (سنڌي)' : targetLang === 'ur' ? 'Urdu (اردو)' : 'English';
    setTranslationNotice(`Translating subject into ${targetLangLabel}...`);

    try {
      const translatedSubject = await translateTextWithAi(activeLetter.subject, targetLang, currentLang);
      setActiveLetter(prev => ({
        ...prev,
        subject: translatedSubject,
        language: targetLang
      }));
      setCurrentLang(targetLang);
      setTranslationNotice(`Subject translated into ${targetLangLabel} successfully!`);
    } catch (err) {
      const fallbackSubject = translateLetterText(activeLetter.subject, targetLang, currentLang);
      setActiveLetter(prev => ({
        ...prev,
        subject: fallbackSubject,
        language: targetLang
      }));
      setCurrentLang(targetLang);
      setTranslationNotice(`Subject translated into ${targetLangLabel}`);
    } finally {
      setIsTranslating(false);
      setTimeout(() => setTranslationNotice(null), 3500);
    }
  };

  // Translate ONLY the Recipient / To Section
  const handleTranslateAddressOnly = (targetLang: LetterLanguage) => {
    setHistoryLetter({ ...activeLetter });
    const targetLangLabel =
      targetLang === 'sd' ? 'Sindhi (سنڌي)' : targetLang === 'ur' ? 'Urdu (اردو)' : 'English';
    
    const translatedToTitle = translateLetterText(activeLetter.addressedToTitle, targetLang, currentLang);
    const translatedToName = translateLetterText(activeLetter.addressedToName, targetLang, currentLang);
    const translatedToAddress = translateLetterText(activeLetter.addressedToAddress, targetLang, currentLang);

    setActiveLetter(prev => ({
      ...prev,
      addressedToTitle: translatedToTitle,
      addressedToName: translatedToName,
      addressedToAddress: translatedToAddress,
      language: targetLang
    }));
    setCurrentLang(targetLang);
    setTranslationNotice(`Recipient address translated into ${targetLangLabel}`);
    setTimeout(() => setTranslationNotice(null), 3500);
  };

  // Translate ONLY the Carbon Copy (CC) items
  const handleTranslateCopiesOnly = (targetLang: LetterLanguage) => {
    setHistoryLetter({ ...activeLetter });
    const targetLangLabel =
      targetLang === 'sd' ? 'Sindhi (سنڌي)' : targetLang === 'ur' ? 'Urdu (اردو)' : 'English';

    const translatedCopies = activeLetter.copiesTo.map(cc => translateLetterText(cc, targetLang, currentLang));
    setActiveLetter(prev => ({
      ...prev,
      copiesTo: translatedCopies,
      language: targetLang
    }));
    setCurrentLang(targetLang);
    setTranslationNotice(`CC items translated into ${targetLangLabel}`);
    setTimeout(() => setTranslationNotice(null), 3500);
  };

  // Translate ONLY the Body Content text to target language
  const handleTranslateBodyOnly = async (targetLang: LetterLanguage) => {
    const plainBody = htmlToPlainText(activeLetter.content);
    if (!plainBody.trim()) return;

    setHistoryLetter({ ...activeLetter });
    setIsTranslating(true);
    const targetLangLabel =
      targetLang === 'sd' ? 'Sindhi (سنڌي)' : targetLang === 'ur' ? 'Urdu (اردو)' : 'English';
    setTranslationNotice(`Translating body into ${targetLangLabel}...`);

    try {
      const translatedBody = await translateTextWithAi(plainBody, targetLang, currentLang);
      setActiveLetter(prev => ({
        ...prev,
        content: formatBodyForHtml(translatedBody),
        language: targetLang
      }));
      setCurrentLang(targetLang);
      setTranslationNotice(`Body translated into ${targetLangLabel} successfully!`);
    } catch (err) {
      console.error("Body translation error:", err);
      const fallbackBody = translateLetterText(plainBody, targetLang, currentLang);
      setActiveLetter(prev => ({
        ...prev,
        content: formatBodyForHtml(fallbackBody),
        language: targetLang
      }));
      setCurrentLang(targetLang);
      setTranslationNotice(`Body translated into ${targetLangLabel}`);
    } finally {
      setIsTranslating(false);
      setTimeout(() => setTranslationNotice(null), 3500);
    }
  };

  // Revert / Undo translation
  const handleRevertTranslation = () => {
    if (historyLetter) {
      setActiveLetter({ ...historyLetter });
      setCurrentLang(historyLetter.language || 'en');
      setHistoryLetter(null);
      setTranslationNotice('Translation reverted successfully.');
      setTimeout(() => setTranslationNotice(null), 3000);
    }
  };

  // Add a new CC line
  const handleAddCc = () => {
    setActiveLetter(prev => ({
      ...prev,
      copiesTo: [...prev.copiesTo, '']
    }));
  };

  // Remove a CC line
  const handleRemoveCc = (idx: number) => {
    const updated = activeLetter.copiesTo.filter((_, i) => i !== idx);
    setActiveLetter(prev => ({
      ...prev,
      copiesTo: updated.length > 0 ? updated : ['']
    }));
  };

  // Change individual CC input
  const handleCcChange = (idx: number, val: string) => {
    const updated = [...activeLetter.copiesTo];
    updated[idx] = val;
    setActiveLetter(prev => ({
      ...prev,
      copiesTo: updated
    }));
  };

  // Save active letter/circular to local storage list
  const handleSaveLetter = (): OfficeLetter => {
    let letterToSave: OfficeLetter = {
      ...activeLetter,
      docType: activeLetter.docType || 'letter',
      language: currentLang
    };
    const isCircular = letterToSave.docType === 'circular';
    
    // Auto-generate outward number if it's a new document or using a temp/placeholder ref
    const isNewOrTemp = letterToSave.id === 'letter-temp' || letterToSave.refNo.includes('HM-OFFICE/') || !letterToSave.refNo;
    
    if (isNewOrTemp && onIssueOutward) {
      const issued = onIssueOutward({
        subject: letterToSave.subject,
        recipient: `${letterToSave.addressedToTitle}${letterToSave.addressedToName ? `, ${letterToSave.addressedToName}` : ''}`,
        category: isCircular ? 'Official Circular' : 'Official Letter',
        dispatchDate: letterToSave.date,
        date: letterToSave.date,
        remarks: isCircular ? 'Auto-logged Circular from HM Office Module' : 'Auto-logged from HM Office Letters Module'
      });
      letterToSave.refNo = issued.dispatchNo || issued.outwardNo || '';
    }

    if (letterToSave.id === 'letter-temp') {
      letterToSave.id = `${isCircular ? 'circular' : 'letter'}-${Date.now()}`;
    }

    const index = letters.findIndex(l => l.id === letterToSave.id);
    let updatedList = [...letters];
    if (index > -1) {
      updatedList[index] = letterToSave;
    } else {
      updatedList = [letterToSave, ...updatedList];
    }

    setLetters(updatedList);
    localStorage.setItem('gbels_office_letters', JSON.stringify(updatedList));
    const activeUser = getActiveAuthenticatedUser();
    const canDel = isAdminRole(activeUser?.role) || Boolean(activeUser?.permissions?.canDeleteRecords);
    syncOfficeLettersToCloud(updatedList, canDel).catch((err) =>
      console.warn('Cloud sync warning for Office Letters:', err)
    );
    setActiveLetter(letterToSave);

    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2000);
    return letterToSave;
  };

  // Create absolute fresh blank letter or circular
  const handleCreateNewBlank = (docType: OfficeDocType = 'letter') => {
    const todayYear = new Date().toISOString().split('-')[0];
    const isCircular = docType === 'circular';
    const ref = generateFullOutwardNo(
      outwardRecords,
      isCircular ? 'Official Circular' : 'Official Letter',
      todayYear
    );

    setActiveLetter({
      id: `${isCircular ? 'circular' : 'letter'}-${Date.now()}`,
      docType,
      circularHeading: isCircular ? 'OFFICE CIRCULAR' : undefined,
      refNo: ref,
      date: new Date().toISOString().split('T')[0],
      addressedToTitle: isCircular ? 'All Teaching & Non-Teaching Staff, Students & Parents' : '',
      addressedToName: isCircular ? (settings.schoolName || 'GBELS Abdul Ghafoor Samejo') : '',
      addressedToAddress: isCircular ? `Taluka ${settings.taluka || 'Dahli'}, District ${settings.district || 'Tharparkar'}` : '',
      subject: '',
      content: '',
      copiesTo: isCircular
        ? ['All Staff & Notice Board for compliance.', 'Office Circular Guard File.']
        : [''],
      signatoryName: settings.headmasterName,
      signatoryDesignation: settings.headmasterDesignation,
      signatorySchool: settings.schoolName,
      showStamp: true,
      showWatermark: true,
      showQrCode: true,
      showToSection: true,
      showSubjectSection: true,
      showCopiesToSection: true,
      category: isCircular ? 'Official Circular' : 'Official Letter',
      language: 'en',
      signatureGap: 34,
      contentPaddingX: 46,
      fontSize: 13.5,
      footerGap: 8,
      printScale: 100
    });
    setSelectedTemplateIndex(null);
    setCurrentLang('en');
    setHistoryLetter(null);
  };

  // Delete letter
  const handleDeleteLetter = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const activeUser = getActiveAuthenticatedUser();
    const canDel = isAdminRole(activeUser?.role) || Boolean(activeUser?.permissions?.canDeleteRecords);
    if (!canDel) {
      alert('Only Admin or authorized staff with Delete permission can delete archived office letters.');
      return;
    }
    if (window.confirm('Are you sure you want to permanently delete this letter from the archives?')) {
      const updated = letters.filter(l => l.id !== id);
      setLetters(updated);
      localStorage.setItem('gbels_office_letters', JSON.stringify(updated));
      syncOfficeLettersToCloud(updated, true).catch((err) =>
        console.warn('Cloud sync warning deleting Office Letter:', err)
      );
      setSelectedLetterIds(prev => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      if (activeLetter.id === id) {
        if (updated.length > 0) {
          setActiveLetter({ ...updated[0] });
          setCurrentLang(updated[0].language || 'en');
        } else {
          loadDefaultLetter();
        }
      }
    }
  };

  const handleToggleSelectAllLetters = () => {
    if (selectedLetterIds.size > 0 && selectedLetterIds.size === filteredLetters.length) {
      setSelectedLetterIds(new Set());
    } else {
      setSelectedLetterIds(new Set(filteredLetters.map(l => l.id)));
    }
  };

  const handleToggleSelectLetter = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setSelectedLetterIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleDeleteSelectedLetters = () => {
    if (selectedLetterIds.size === 0) return;
    const activeUser = getActiveAuthenticatedUser();
    const canDel = isAdminRole(activeUser?.role) || Boolean(activeUser?.permissions?.canDeleteRecords);
    if (!canDel) {
      alert('Only Admin or authorized staff with Delete permission can delete archived office letters.');
      return;
    }
    const count = selectedLetterIds.size;
    if (window.confirm(`Are you sure you want to permanently delete ${count} selected archived letter${count > 1 ? 's' : ''}?`)) {
      const updated = letters.filter(l => !selectedLetterIds.has(l.id));
      setLetters(updated);
      localStorage.setItem('gbels_office_letters', JSON.stringify(updated));
      syncOfficeLettersToCloud(updated, true).catch((err) =>
        console.warn('Cloud sync warning deleting Office Letters:', err)
      );
      if (selectedLetterIds.has(activeLetter.id)) {
        if (updated.length > 0) {
          setActiveLetter({ ...updated[0] });
          setCurrentLang(updated[0].language || 'en');
        } else {
          loadDefaultLetter();
        }
      }
      setSelectedLetterIds(new Set());
    }
  };

  // Select archived letter to edit
  const handleSelectArchived = (letter: OfficeLetter) => {
    setActiveLetter({ ...letter });
    setCurrentLang(letter.language || 'en');
    setSelectedTemplateIndex(null);
  };

  const isRtl = currentLang === 'sd' || currentLang === 'ur';

  // Filter archived letters
  const filteredLetters = letters.filter(
    l =>
      l.refNo.toLowerCase().includes(searchQuery.toLowerCase()) ||
      l.subject.toLowerCase().includes(searchQuery.toLowerCase()) ||
      l.addressedToTitle.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const sanitizedContentHtml = useMemo(
    () => formatBodyForHtml(activeLetter.content),
    [activeLetter.content]
  );

  const editorHtmlValue = useMemo(
    () => formatBodyForHtml(activeLetter.content),
    [activeLetter.content]
  );

  const effectivePreviewScale = previewZoomMode === 'fit' ? fitScale : previewZoomMode;
  const userPrintScale = (activeLetter.printScale ?? 100) / 100;
  const effectiveA4PrintScale = Number(Math.min(autoA4Scale, userPrintScale).toFixed(3));
  const isCircularDoc = currentDocType === 'circular';

  return (
    <div className="space-y-6 office-letters-root print:space-y-0 print:m-0 print:p-0">
      {/* Toast Notification */}
      {translationNotice && (
        <div className="no-print fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-2xl border border-slate-700 flex items-center gap-3 animate-in fade-in slide-in-from-bottom-5">
          <CheckCircle2 size={18} className="text-emerald-400 shrink-0" />
          <span className="text-xs font-semibold">{translationNotice}</span>
        </div>
      )}

      {/* Header Banner - Hidden in Print */}
      <div className="no-print bg-white border border-slate-200 p-5 rounded-xl shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-lg md:text-xl font-bold text-slate-900 flex items-center gap-2">
            {isCircularDoc ? (
              <Megaphone className="text-amber-600 shrink-0" size={24} />
            ) : (
              <FileText className="text-purple-600 shrink-0" size={24} />
            )}
            <span>HM Office Dispatch, Letters & Circulars</span>
          </h1>
          <p className="text-xs text-slate-500">
            سرڪاري خط ۽ سرڪيولر ٺاهيو، سنڌي، اردو ۽ انگريزي ۾ ترجمو ڪريو ۽ سڌو A4 پيج تي پرنٽ ڪريو.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => handleCreateNewBlank('letter')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs border border-slate-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus size={15} />
            <span>New Letter (نئون خط)</span>
          </button>

          <button
            type="button"
            onClick={() => handleCreateNewBlank('circular')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold text-xs border border-amber-300 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Megaphone size={15} />
            <span>New Circular (نئون سرڪيولر)</span>
          </button>

          <button
            type="button"
            onClick={handleSaveLetter}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition-colors shadow-xs cursor-pointer whitespace-nowrap shrink-0"
          >
            <Save size={15} />
            <span>{saveSuccess ? 'Saved!' : isCircularDoc ? 'Save Circular' : 'Save Letter'}</span>
          </button>

          <button
            type="button"
            onClick={handleArchiveAndPrint}
            disabled={isArchiving}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs transition-colors shadow-xs cursor-pointer disabled:bg-indigo-300 whitespace-nowrap shrink-0"
          >
            {isArchiving ? (
              <>
                <Archive size={15} className="animate-pulse" />
                <span>Archiving...</span>
              </>
            ) : (
              <>
                <Archive size={15} />
                <span>Archive & Print</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handlePrintExactA4}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs transition-colors shadow-xs cursor-pointer whitespace-nowrap shrink-0"
          >
            <Printer size={15} />
            <span>Print A4</span>
          </button>
        </div>
      </div>

      {/* Main Container Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start office-letters-workspace print:block print:w-full print:m-0 print:p-0">
        {/* Left Column: Form Editor & Translation Controls (5/12 cols) - Hidden in Print */}
        <div className="no-print lg:col-span-5 space-y-6">
          {/* Document Mode Switcher (Letter vs Official Circular) */}
          <div className="bg-white border border-slate-200 p-2 rounded-xl shadow-xs grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => handleSwitchDocType('letter')}
              className={`py-2.5 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
                !isCircularDoc
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              <FileText size={15} />
              <span>Official Letter (خط)</span>
            </button>

            <button
              type="button"
              onClick={() => handleSwitchDocType('circular')}
              className={`py-2.5 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
                isCircularDoc
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'bg-slate-50 text-slate-600 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              <Megaphone size={15} />
              <span>Circular (سرڪيولر)</span>
            </button>
          </div>

          {/* TRANSLATION BAR (ترجمو: سنڌي، اردو، انگريزي) */}
          <div className="bg-gradient-to-r from-purple-900 to-indigo-900 text-white p-4 rounded-xl shadow-md space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Languages className="text-amber-300" size={18} />
                <h3 className="text-xs font-bold uppercase tracking-wider text-amber-100">
                  Translate {isCircularDoc ? 'Circular' : 'Letter'} Content (مواد جو ترجمو)
                </h3>
              </div>
              {historyLetter && (
                <button
                  onClick={handleRevertTranslation}
                  className="text-[10px] text-amber-200 hover:text-white flex items-center gap-1 bg-white/10 hover:bg-white/20 px-2 py-1 rounded transition-colors cursor-pointer"
                  title="Revert to previous text"
                >
                  <Undo2 size={12} /> Revert
                </button>
              )}
            </div>

            <p className="text-[11px] text-purple-200 leading-snug">
              عنوان (Subject)، متن (Content)، پتو بلاڪ ۽ سي سي نقل کي فوري طور مڪمل سنڌي، اردو يا انگريزي ۾ بدلايو:
            </p>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={isTranslating}
                onClick={() => handleTranslateContent('sd')}
                className={`py-2 px-2.5 rounded-lg text-xs font-bold transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer disabled:opacity-60 ${
                  currentLang === 'sd'
                    ? 'bg-amber-400 text-slate-950 shadow-md ring-2 ring-white scale-[1.02]'
                    : 'bg-white/15 hover:bg-white/25 text-white'
                }`}
              >
                <span className="text-[13px] font-black flex items-center gap-1">
                  {isTranslating && currentLang !== 'sd' ? <Clock size={12} className="animate-spin" /> : null}
                  سنڌي (Sindhi)
                </span>
                <span className="text-[9px] opacity-80 font-normal">
                  {isTranslating ? 'مڪمل ترجماڻي...' : 'Full Translate (SD)'}
                </span>
              </button>

              <button
                type="button"
                disabled={isTranslating}
                onClick={() => handleTranslateContent('ur')}
                className={`py-2 px-2.5 rounded-lg text-xs font-bold transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer disabled:opacity-60 ${
                  currentLang === 'ur'
                    ? 'bg-amber-400 text-slate-950 shadow-md ring-2 ring-white scale-[1.02]'
                    : 'bg-white/15 hover:bg-white/25 text-white'
                }`}
              >
                <span className="text-[13px] font-black flex items-center gap-1">
                  {isTranslating && currentLang !== 'ur' ? <Clock size={12} className="animate-spin" /> : null}
                  اردو (Urdu)
                </span>
                <span className="text-[9px] opacity-80 font-normal">
                  {isTranslating ? 'مکمل ترجمہ...' : 'Full Translate (UR)'}
                </span>
              </button>

              <button
                type="button"
                disabled={isTranslating}
                onClick={() => handleTranslateContent('en')}
                className={`py-2 px-2.5 rounded-lg text-xs font-bold transition-all flex flex-col items-center justify-center gap-0.5 cursor-pointer disabled:opacity-60 ${
                  currentLang === 'en'
                    ? 'bg-amber-400 text-slate-950 shadow-md ring-2 ring-white scale-[1.02]'
                    : 'bg-white/15 hover:bg-white/25 text-white'
                }`}
              >
                <span className="text-[13px] font-black flex items-center gap-1">
                  {isTranslating && currentLang !== 'en' ? <Clock size={12} className="animate-spin" /> : null}
                  English
                </span>
                <span className="text-[9px] opacity-80 font-normal">
                  {isTranslating ? 'Translating...' : 'Full Translate (EN)'}
                </span>
              </button>
            </div>
          </div>

          {/* Preset Templates Quick Loader */}
          <div className="bg-white border border-slate-200 p-4 rounded-xl shadow-xs">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles className="text-amber-500" size={14} />
                {isCircularDoc ? 'Official Circular Templates' : 'Official Sindh Letter Templates'}
              </h3>
              <span className="text-[10px] font-bold text-purple-700 bg-purple-50 px-2 py-0.5 rounded">
                {currentLang === 'sd' ? 'سنڌي نمونا' : currentLang === 'ur' ? 'اردو نمونے' : '3 Languages Ready'}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-1.5">
              {activeTemplateList.map((tpl, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => handleApplyTemplate(i, currentLang, activeTemplateList)}
                  className={`w-full text-left p-2.5 rounded-lg text-xs font-medium border transition-all flex items-center justify-between cursor-pointer ${
                    selectedTemplateIndex === i
                      ? isCircularDoc
                        ? 'bg-amber-50 border-amber-300 text-amber-900 font-semibold shadow-2xs'
                        : 'bg-purple-50 border-purple-300 text-purple-700 font-semibold shadow-2xs'
                      : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-600'
                  }`}
                >
                  <div className="truncate">
                    <span className="block text-[10px] uppercase font-bold text-slate-400 font-mono tracking-tight">
                      {tpl.category}
                    </span>
                    <span className="truncate block font-medium mt-0.5">
                      {tpl.name[currentLang] || tpl.name.en}
                    </span>
                  </div>
                  <ChevronRight size={14} className="shrink-0 text-slate-400" />
                </button>
              ))}
            </div>
          </div>

          {/* Core Letter Editor Fields */}
          <div className="bg-white border border-slate-200 p-5 rounded-xl shadow-xs space-y-4">
            <div className="border-b border-slate-100 pb-2 flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                {isCircularDoc ? 'Circular Fields Editor' : 'Letterhead Fields Editor'}
              </h3>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold text-slate-500">Writing Mode:</span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded border uppercase ${
                    isRtl
                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                      : 'bg-blue-50 text-blue-700 border-blue-100'
                  }`}
                >
                  {currentLang === 'sd' ? 'سنڌي (RTL)' : currentLang === 'ur' ? 'اردو (RTL)' : 'English (LTR)'}
                </span>
              </div>
            </div>

            {/* Circular Banner Title field when in Circular mode */}
            {isCircularDoc && (
              <div>
                <label className="text-[10px] font-bold uppercase text-amber-700 block mb-1">
                  Circular Heading / Title (سرڪيولر جو عنوان)
                </label>
                <input
                  type="text"
                  dir={isRtl ? 'rtl' : 'ltr'}
                  value={activeLetter.circularHeading ?? 'OFFICE CIRCULAR'}
                  onChange={e => setActiveLetter({ ...activeLetter, circularHeading: e.target.value })}
                  placeholder="e.g. OFFICE CIRCULAR / URGENT CIRCULAR / آفيس سرڪيولر"
                  className="w-full bg-amber-50/70 border border-amber-200 focus:bg-white text-base md:text-xs rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-amber-500 font-black tracking-wide text-slate-900"
                />
              </div>
            )}

            {/* Row 1: Ref No & Date */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500 block mb-1">
                  {isCircularDoc ? 'Circular No (سرڪيولر نمبر)' : 'Dispatch Ref No (نمبر)'}
                </label>
                <input
                  type="text"
                  value={activeLetter.refNo}
                  onChange={e => setActiveLetter({ ...activeLetter, refNo: e.target.value })}
                  placeholder="e.g., GBELS/THAR/102"
                  className="w-full bg-slate-50 border border-slate-200 focus:bg-white text-base md:text-xs rounded-lg px-3 py-2 md:py-1.5 outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase text-slate-500 block mb-1">
                  {isCircularDoc ? 'Circular Date (تاريخ)' : 'Dispatch Date (تاريخ)'}
                </label>
                <input
                  type="date"
                  value={activeLetter.date}
                  onChange={e => setActiveLetter({ ...activeLetter, date: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 focus:bg-white text-base md:text-xs rounded-lg px-3 py-2 md:py-1.5 outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all font-mono"
                />
              </div>
            </div>

            {/* Recipient / Circulation Address Block */}
            <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[9px] font-black uppercase tracking-wider text-slate-500 block">
                  {isCircularDoc ? '"Circulated To" / اطلاع لاءِ بلاڪ' : '"To" Section / ايڊريس بلاڪ'}
                </span>
                <div className="flex items-center gap-1 text-[9px]">
                  <button
                    type="button"
                    onClick={() => handleTranslateAddressOnly('sd')}
                    className="px-1.5 py-0.5 rounded bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold border border-amber-300 transition-colors cursor-pointer"
                    title="Translate address into Sindhi"
                  >
                    سنڌي
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTranslateAddressOnly('ur')}
                    className="px-1.5 py-0.5 rounded bg-emerald-100 hover:bg-emerald-200 text-emerald-900 font-bold border border-emerald-300 transition-colors cursor-pointer"
                    title="Translate address into Urdu"
                  >
                    اردو
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTranslateAddressOnly('en')}
                    className="px-1.5 py-0.5 rounded bg-blue-100 hover:bg-blue-200 text-blue-900 font-bold border border-blue-300 transition-colors cursor-pointer"
                    title="Translate address into English"
                  >
                    EN
                  </button>
                </div>
              </div>
              <div>
                <input
                  type="text"
                  value={activeLetter.addressedToTitle}
                  dir={isRtl ? 'rtl' : 'ltr'}
                  onChange={e => {
                    setSelectedTemplateIndex(null);
                    setActiveLetter({ ...activeLetter, addressedToTitle: e.target.value });
                  }}
                  placeholder="Recipient Title (e.g. The District Education Officer)"
                  className="w-full bg-white border border-slate-200 text-base md:text-xs rounded px-2.5 py-1.5 sm:py-1 outline-none focus:ring-1 focus:ring-purple-500 font-semibold"
                />
              </div>
              <div>
                <input
                  type="text"
                  value={activeLetter.addressedToName}
                  dir={isRtl ? 'rtl' : 'ltr'}
                  onChange={e => {
                    setSelectedTemplateIndex(null);
                    setActiveLetter({ ...activeLetter, addressedToName: e.target.value });
                  }}
                  placeholder="Recipient Office / Department Name"
                  className="w-full bg-white border border-slate-200 text-base md:text-xs rounded px-2.5 py-1.5 sm:py-1 outline-none focus:ring-1 focus:ring-purple-500"
                />
              </div>
              <div>
                <input
                  type="text"
                  value={activeLetter.addressedToAddress}
                  dir={isRtl ? 'rtl' : 'ltr'}
                  onChange={e => {
                    setSelectedTemplateIndex(null);
                    setActiveLetter({ ...activeLetter, addressedToAddress: e.target.value });
                  }}
                  placeholder="Office City / Location Address"
                  className="w-full bg-white border border-slate-200 text-base md:text-xs rounded px-2.5 py-1.5 sm:py-1 outline-none focus:ring-1 focus:ring-purple-500"
                />
              </div>
            </div>

            {/* Subject Section */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[10px] font-bold uppercase text-slate-700 block">
                  Subject (موضوع)
                </label>
                <div className="flex items-center gap-1 text-[9px]">
                  <button
                    type="button"
                    disabled={isTranslating || !activeLetter.subject.trim()}
                    onClick={() => handleTranslateSubjectOnly('sd')}
                    className="px-1.5 py-0.5 rounded bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold border border-amber-300 transition-colors cursor-pointer disabled:opacity-50"
                    title="Translate subject into Sindhi"
                  >
                    سنڌي
                  </button>
                  <button
                    type="button"
                    disabled={isTranslating || !activeLetter.subject.trim()}
                    onClick={() => handleTranslateSubjectOnly('ur')}
                    className="px-1.5 py-0.5 rounded bg-emerald-100 hover:bg-emerald-200 text-emerald-900 font-bold border border-emerald-300 transition-colors cursor-pointer disabled:opacity-50"
                    title="Translate subject into Urdu"
                  >
                    اردو
                  </button>
                  <button
                    type="button"
                    disabled={isTranslating || !activeLetter.subject.trim()}
                    onClick={() => handleTranslateSubjectOnly('en')}
                    className="px-1.5 py-0.5 rounded bg-blue-100 hover:bg-blue-200 text-blue-900 font-bold border border-blue-300 transition-colors cursor-pointer disabled:opacity-50"
                    title="Translate subject into English"
                  >
                    EN
                  </button>
                </div>
              </div>
              <textarea
                rows={2}
                dir={isRtl ? 'rtl' : 'ltr'}
                value={activeLetter.subject}
                onChange={e => {
                  setSelectedTemplateIndex(null);
                  setActiveLetter({ ...activeLetter, subject: e.target.value });
                }}
                placeholder="Subject of the Correspondence"
                className={`w-full bg-slate-50 border border-slate-200 focus:bg-white text-base md:text-xs rounded-lg px-3 py-2 sm:py-1.5 outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all font-bold text-slate-800 ${
                  !isRtl ? 'uppercase' : ''
                }`}
              />
            </div>

            {/* AI Generator Section */}
            <div className="p-3 bg-purple-50 rounded-lg border border-purple-100 space-y-2">
              <div className="flex items-center gap-2 mb-1">
                <div className="p-1 bg-purple-600 rounded-md">
                  <Sparkles size={12} className="text-white" />
                </div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-purple-700">
                  {isCircularDoc ? 'Smart AI Circular Assistant' : 'Smart AI Letter Assistant'}
                </span>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={aiPrompt}
                  onChange={e => setAiPrompt(e.target.value)}
                  placeholder={
                    isCircularDoc
                      ? 'Describe circular (e.g. Winter school timing change or PTM notice...)'
                      : 'Describe the letter (e.g. Request for building repair...)'
                  }
                  className="flex-1 bg-white border border-purple-200 text-base md:text-xs rounded-lg px-3 py-2 md:py-1.5 outline-none focus:ring-2 focus:ring-purple-500 transition-all"
                  onKeyDown={e => e.key === 'Enter' && handleGenerateAI()}
                />
                <button
                  type="button"
                  onClick={handleGenerateAI}
                  disabled={isGenerating || !aiPrompt.trim()}
                  className="bg-purple-600 hover:bg-purple-700 disabled:bg-purple-300 text-white text-[10px] font-bold px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  {isGenerating ? (
                    <>
                      <Clock size={12} className="animate-spin" />
                      Drafting...
                    </>
                  ) : (
                    <>
                      <Sparkles size={12} />
                      Generate
                    </>
                  )}
                </button>
              </div>
              <p className="text-[9px] text-purple-500 font-medium">
                AI will automatically draft the official subject and {isCircularDoc ? 'circular instructions' : 'letter content'} based on your prompt above.
              </p>
            </div>

            {/* Main Content paragraphs with Direct In-Place Translation Bar (16px zoom-free editor) */}
            <div>
              <div className="flex items-center justify-between mb-1.5 flex-wrap gap-1">
                <label className="text-[10px] font-bold uppercase text-slate-700 block">
                  {isCircularDoc ? 'Circular Body Content (سرڪيولر متن)' : 'Letter Body Content (متن)'}
                </label>
                <div className="flex items-center gap-1 text-[10px]">
                  <span className="text-slate-400 font-medium hidden sm:inline">Translate Body:</span>
                  <button
                    type="button"
                    disabled={isTranslating || !activeLetter.content.trim()}
                    onClick={() => handleTranslateBodyOnly('sd')}
                    className="px-2 py-0.5 rounded bg-amber-50 hover:bg-amber-100 text-amber-900 font-bold border border-amber-300 transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1"
                    title="Translate entire body into authentic Sindhi"
                  >
                    <span>سنڌي (SD)</span>
                  </button>
                  <button
                    type="button"
                    disabled={isTranslating || !activeLetter.content.trim()}
                    onClick={() => handleTranslateBodyOnly('ur')}
                    className="px-2 py-0.5 rounded bg-emerald-50 hover:bg-emerald-100 text-emerald-900 font-bold border border-emerald-300 transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1"
                    title="Translate entire body into formal Urdu"
                  >
                    <span>اردو (UR)</span>
                  </button>
                  <button
                    type="button"
                    disabled={isTranslating || !activeLetter.content.trim()}
                    onClick={() => handleTranslateBodyOnly('en')}
                    className="px-2 py-0.5 rounded bg-blue-50 hover:bg-blue-100 text-blue-900 font-bold border border-blue-300 transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1"
                    title="Translate entire body into English"
                  >
                    <span>English</span>
                  </button>
                </div>
              </div>
              <div
                dir={isRtl ? 'rtl' : 'ltr'}
                className={`bg-white text-[16px] leading-relaxed touch-manipulation ${isRtl ? 'font-serif' : 'font-sans'}`}
                style={{ fontSize: '16px', touchAction: 'manipulation' }}
              >
                <Editor
                  value={editorHtmlValue}
                  onChange={e => {
                    setSelectedTemplateIndex(null);
                    setActiveLetter(prev => ({ ...prev, content: sanitizeLetterHtml(e.target.value) }));
                  }}
                  containerProps={{
                    style: {
                      minHeight: '220px',
                      fontSize: '16px',
                      lineHeight: '1.65',
                      fontFamily: 'inherit',
                      borderColor: '#cbd5e1',
                      borderRadius: '0.5rem',
                      touchAction: 'manipulation'
                    }
                  }}
                />
              </div>
            </div>

            {/* Carbon Copy (CC) List */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[10px] font-bold uppercase text-slate-500 block">
                  Copy Forwarded to (CC Section)
                </label>
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1 text-[9px]">
                    <button
                      type="button"
                      onClick={() => handleTranslateCopiesOnly('sd')}
                      className="px-1.5 py-0.5 rounded bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold border border-amber-300 transition-colors cursor-pointer"
                      title="Translate CC lines into Sindhi"
                    >
                      سنڌي
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTranslateCopiesOnly('ur')}
                      className="px-1.5 py-0.5 rounded bg-emerald-100 hover:bg-emerald-200 text-emerald-900 font-bold border border-emerald-300 transition-colors cursor-pointer"
                      title="Translate CC lines into Urdu"
                    >
                      اردو
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTranslateCopiesOnly('en')}
                      className="px-1.5 py-0.5 rounded bg-blue-100 hover:bg-blue-200 text-blue-900 font-bold border border-blue-300 transition-colors cursor-pointer"
                      title="Translate CC lines into English"
                    >
                      EN
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddCc}
                    className="text-[10px] text-purple-600 hover:text-purple-800 font-bold flex items-center gap-0.5 cursor-pointer ml-1"
                  >
                    <Plus size={12} /> Add CC
                  </button>
                </div>
              </div>

              <div className="space-y-1.5 max-h-40 overflow-y-auto custom-scrollbar pr-1">
                {activeLetter.copiesTo.map((cc, i) => (
                  <div key={i} className="flex items-center gap-1.5">
                    <span className="text-xs font-bold text-slate-400 font-mono w-4">
                      {i + 1}.
                    </span>
                    <input
                      type="text"
                      dir={isRtl ? 'rtl' : 'ltr'}
                      value={cc}
                      onChange={e => handleCcChange(i, e.target.value)}
                      placeholder="e.g. The District Education Officer"
                      className="flex-1 bg-slate-50 border border-slate-200 text-base md:text-xs rounded px-2.5 py-1.5 sm:py-1 outline-none focus:ring-1 focus:ring-blue-500"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveCc(i)}
                      className="p-1 rounded text-red-500 hover:bg-red-50 hover:text-red-700 shrink-0 cursor-pointer"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Signature custom override */}
            <div className="p-3 bg-purple-50/50 rounded-lg border border-purple-100 space-y-2">
              <span className="text-[9px] font-black uppercase tracking-wider text-purple-700 block">
                Headmaster Signatory Override
              </span>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <input
                    type="text"
                    value={activeLetter.signatoryName}
                    onChange={e => setActiveLetter({ ...activeLetter, signatoryName: e.target.value })}
                    placeholder="Headmaster Name"
                    className="w-full bg-white border border-slate-200 text-base md:text-xs rounded px-2.5 py-1.5 sm:py-1 outline-none focus:ring-1 focus:ring-purple-500 font-bold"
                  />
                </div>
                <div>
                  <input
                    type="text"
                    value={activeLetter.signatoryDesignation}
                    onChange={e =>
                      setActiveLetter({ ...activeLetter, signatoryDesignation: e.target.value })
                    }
                    placeholder="Designation e.g., Headmaster"
                    className="w-full bg-white border border-slate-200 text-base md:text-xs rounded px-2.5 py-1.5 sm:py-1 outline-none focus:ring-1 focus:ring-purple-500"
                  />
                </div>
              </div>
            </div>

            {/* Display Toggles */}
            <div className="space-y-4 pt-2 border-t border-slate-100">
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <label className="text-[10px] font-bold uppercase text-slate-500 block">
                      Content Width Margin
                    </label>
                    <span className="text-[10px] font-mono font-bold text-purple-600 bg-purple-50 px-2 py-0.5 rounded">
                      {activeLetter.contentPaddingX || 48}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min="10"
                    max="100"
                    step="2"
                    value={activeLetter.contentPaddingX || 48}
                    onChange={e => setActiveLetter({ ...activeLetter, contentPaddingX: parseInt(e.target.value) })}
                    className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-purple-600"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <label className="text-[10px] font-bold uppercase text-slate-500 block">
                      Font Size
                    </label>
                    <span className="text-[10px] font-mono font-bold text-purple-600 bg-purple-50 px-2 py-0.5 rounded">
                      {activeLetter.fontSize || 14}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min="10"
                    max="24"
                    step="0.5"
                    value={activeLetter.fontSize || 14}
                    onChange={e => setActiveLetter({ ...activeLetter, fontSize: parseFloat(e.target.value) })}
                    className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-purple-600"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <label className="text-[10px] font-bold uppercase text-slate-500 block">
                      Signature Spacing (دستخط جو فاصلو)
                    </label>
                    <span className="text-[10px] font-mono font-bold text-purple-600 bg-purple-50 px-2 py-0.5 rounded">
                      {activeLetter.signatureGap ?? 40}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min="10"
                    max="220"
                    step="5"
                    value={activeLetter.signatureGap ?? 40}
                    onChange={e => setActiveLetter({ ...activeLetter, signatureGap: parseInt(e.target.value) })}
                    className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-purple-600"
                  />
                  <div className="flex items-center gap-1.5 pt-0.5">
                    {[
                      { label: 'Tight', val: 20 },
                      { label: 'Normal', val: 40 },
                      { label: 'Medium', val: 70 },
                      { label: 'Wide', val: 110 },
                      { label: 'Max', val: 160 }
                    ].map(preset => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setActiveLetter({ ...activeLetter, signatureGap: preset.val })}
                        className={`text-[9px] px-2 py-0.5 rounded font-bold transition-all border ${
                          (activeLetter.signatureGap ?? 40) === preset.val
                            ? 'bg-purple-600 text-white border-purple-600 shadow-2xs'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
                
                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <label className="text-[10px] font-bold uppercase text-slate-500 block">
                      Footer QR Gap (هيٺين پٽي جو فاصلو)
                    </label>
                    <span className="text-[10px] font-mono font-bold text-purple-600 bg-purple-50 px-2 py-0.5 rounded">
                      {activeLetter.footerGap ?? 8}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min="4"
                    max="48"
                    step="2"
                    value={activeLetter.footerGap ?? 8}
                    onChange={e => setActiveLetter({ ...activeLetter, footerGap: parseInt(e.target.value) })}
                    className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-purple-600"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex justify-between items-center">
                    <label className="text-[10px] font-bold uppercase text-slate-500 block">
                      A4 Page Fit Scale (A4 پيج فٽ)
                    </label>
                    <span className="text-[10px] font-mono font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded">
                      {Math.round(effectiveA4PrintScale * 100)}% {autoA4Scale < 1 ? '(Auto-Fit)' : ''}
                    </span>
                  </div>
                  <input
                    type="range"
                    min="75"
                    max="100"
                    step="1"
                    value={activeLetter.printScale ?? 100}
                    onChange={e => setActiveLetter({ ...activeLetter, printScale: parseInt(e.target.value) })}
                    className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-emerald-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <label className="flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={activeLetter.showToSection ?? true}
                    onChange={e => setActiveLetter({ ...activeLetter, showToSection: e.target.checked })}
                    className="rounded text-purple-600 focus:ring-purple-500 w-3.5 h-3.5"
                  />
                  <span className="text-[10px] font-semibold text-slate-600">To Section</span>
                </label>

                <label className="flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={activeLetter.showSubjectSection ?? true}
                    onChange={e => setActiveLetter({ ...activeLetter, showSubjectSection: e.target.checked })}
                    className="rounded text-purple-600 focus:ring-purple-500 w-3.5 h-3.5"
                  />
                  <span className="text-[10px] font-semibold text-slate-600">Subject</span>
                </label>

                <label className="flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={activeLetter.showCopiesToSection ?? true}
                    onChange={e => setActiveLetter({ ...activeLetter, showCopiesToSection: e.target.checked })}
                    className="rounded text-purple-600 focus:ring-purple-500 w-3.5 h-3.5"
                  />
                  <span className="text-[10px] font-semibold text-slate-600">CC Section</span>
                </label>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <label className="flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={activeLetter.showStamp}
                    onChange={e => setActiveLetter({ ...activeLetter, showStamp: e.target.checked })}
                    className="rounded text-purple-600 focus:ring-purple-500 w-3.5 h-3.5"
                  />
                  <span className="text-[10px] font-semibold text-slate-600">Stamp/Seal</span>
                </label>

                <label className="flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={activeLetter.showWatermark}
                    onChange={e => setActiveLetter({ ...activeLetter, showWatermark: e.target.checked })}
                    className="rounded text-purple-600 focus:ring-purple-500 w-3.5 h-3.5"
                  />
                  <span className="text-[10px] font-semibold text-slate-600">Watermark</span>
                </label>

                <label className="flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={activeLetter.showQrCode}
                    onChange={e => setActiveLetter({ ...activeLetter, showQrCode: e.target.checked })}
                    className="rounded text-purple-600 focus:ring-purple-500 w-3.5 h-3.5"
                  />
                  <span className="text-[10px] font-semibold text-slate-600">Secure QR</span>
                </label>
              </div>
            </div>
          </div>

          {/* Archived Letters List */}
          <div className="bg-white border border-slate-200 p-5 rounded-xl shadow-xs space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1">
                <Clock size={14} className="text-slate-500" />
                HM Office Letter Archive ({letters.length})
              </h3>
              {filteredLetters.length > 0 && (
                <button
                  type="button"
                  onClick={handleToggleSelectAllLetters}
                  className="text-[10px] text-purple-700 hover:text-purple-900 font-bold cursor-pointer"
                >
                  {selectedLetterIds.size > 0 && selectedLetterIds.size === filteredLetters.length
                    ? 'Deselect All'
                    : 'Select All'}
                </button>
              )}
            </div>

            {/* Bulk Delete Bar for Letters */}
            {selectedLetterIds.size > 0 && (
              <div className="bg-rose-50 border border-rose-300 rounded-lg p-2.5 flex items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-rose-800 text-[11px]">
                  <span className="w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center text-[10px]">
                    {selectedLetterIds.size}
                  </span>
                  <span>{selectedLetterIds.size} Selected</span>
                </div>
                <button
                  type="button"
                  onClick={handleDeleteSelectedLetters}
                  className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-700 text-white font-bold text-[11px] flex items-center gap-1 shadow-xs cursor-pointer"
                >
                  <Trash2 size={12} />
                  <span>Delete Selected</span>
                </button>
              </div>
            )}

            {/* Quick search */}
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" size={13} />
              <input
                type="text"
                placeholder="Search dispatch ref, subject..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full bg-slate-50 text-base md:text-xs rounded-lg pl-8 pr-3 py-1.5 border border-slate-200 focus:outline-none focus:bg-white focus:ring-1 focus:ring-purple-500 transition-all"
              />
            </div>

            <div className="space-y-1.5 max-h-60 overflow-y-auto custom-scrollbar pr-1">
              {filteredLetters.length === 0 ? (
                <p className="text-[11px] text-slate-400 text-center py-4">No letters archived yet.</p>
              ) : (
                filteredLetters.map(l => {
                  const isSelected = selectedLetterIds.has(l.id);
                  return (
                  <div
                    key={l.id}
                    onClick={() => handleSelectArchived(l)}
                    className={`p-2 rounded-lg border text-left cursor-pointer transition-all flex items-start justify-between gap-2 group ${
                      isSelected
                        ? 'bg-rose-50/80 border-rose-300 ring-1 ring-rose-200'
                        : activeLetter.id === l.id
                        ? 'bg-purple-50 border-purple-200 shadow-2xs'
                        : 'bg-white hover:bg-slate-50 border-slate-200'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      onChange={(e) => handleToggleSelectLetter(l.id, e as any)}
                      className="w-3.5 h-3.5 rounded border-slate-300 text-purple-600 focus:ring-purple-500 cursor-pointer shrink-0 mt-0.5"
                    />
                    <div className="truncate flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[9px] font-mono font-bold text-slate-400">{l.refNo}</span>
                        <span
                          className={`text-[8.5px] font-black px-1.5 py-0.2 rounded uppercase ${
                            l.docType === 'circular'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {l.docType === 'circular' ? 'Circular' : 'Letter'}
                        </span>
                        {l.language && (
                          <span className="text-[8.5px] font-black px-1.5 py-0.2 rounded bg-purple-100 text-purple-800 uppercase">
                            {l.language}
                          </span>
                        )}
                      </div>
                      <strong className="block text-xs text-slate-800 truncate mt-0.5">
                        {l.subject}
                      </strong>
                      <span className="block text-[9px] text-slate-500 mt-0.5 font-mono">
                        {l.date} • {l.addressedToTitle}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={e => handleDeleteLetter(l.id, e)}
                      className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 shrink-0 self-center cursor-pointer"
                      title="Delete from archive"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Right Column: High Fidelity A4 Printable Letterhead / Circular Preview (7/12 cols) */}
        <div
          ref={previewViewportRef}
          className="lg:col-span-7 bg-slate-200/70 border border-slate-300/80 rounded-xl p-3 sm:p-5 shadow-inner relative flex flex-col items-center office-letters-preview-col print:p-0 print:m-0 print:bg-transparent print:shadow-none print:border-none print:w-full print:block print:overflow-visible"
        >
          {/* Preview Controls Bar - Hidden in Print */}
          <div className="no-print w-full flex flex-wrap items-center justify-between gap-2 mb-3 bg-white/95 border border-slate-200 px-3 py-2 rounded-lg shadow-2xs">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
              <span className="uppercase tracking-wider text-[10px] text-slate-500">A4 Sheet Preview (210 × 297 mm)</span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                1 Page A4 Fit: {Math.round(effectiveA4PrintScale * 100)}%
              </span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPreviewZoomMode('fit')}
                className={`px-2 py-1 rounded text-[10px] font-bold flex items-center gap-1 cursor-pointer border ${
                  previewZoomMode === 'fit'
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Maximize2 size={11} />
                <span>Fit Width</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewZoomMode(0.75)}
                className={`px-2 py-1 rounded text-[10px] font-bold flex items-center gap-1 cursor-pointer border ${
                  previewZoomMode === 0.75
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <ZoomOut size={11} />
                <span>75%</span>
              </button>
              <button
                type="button"
                onClick={() => setPreviewZoomMode(1)}
                className={`px-2 py-1 rounded text-[10px] font-bold flex items-center gap-1 cursor-pointer border ${
                  previewZoomMode === 1
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <ZoomIn size={11} />
                <span>100%</span>
              </button>
            </div>
          </div>

          <style dangerouslySetInnerHTML={{ __html: `
            .letter-prose p { margin-bottom: 0.65em; }
            .letter-prose p:last-child { margin-bottom: 0; }
            .letter-prose ul, .letter-prose ol { margin: 0.4em 0 0.65em 1.25em; }
            .rtl-prose ul, .rtl-prose ol { margin: 0.4em 1.25em 0.65em 0; }
            @media print {
              @page {
                size: A4 portrait;
                margin: 0mm !important;
              }
              html, body {
                width: 210mm !important;
                background: #ffffff !important;
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
                margin: 0 !important;
                padding: 0 !important;
              }
              .office-letters-root,
              .office-letters-workspace,
              .office-letters-preview-col {
                display: block !important;
                width: 210mm !important;
                max-width: 210mm !important;
                padding: 0 !important;
                margin: 0 !important;
                background: transparent !important;
                box-shadow: none !important;
                border: none !important;
                min-height: 0 !important;
                overflow: visible !important;
              }
              .office-letters-screen-scale-wrapper {
                width: 210mm !important;
                height: 296mm !important;
                transform: none !important;
                margin: 0 !important;
                padding: 0 !important;
                overflow: visible !important;
              }
              #letterhead-printable-canvas {
                page: portrait-cert;
                width: 210mm !important;
                min-width: 210mm !important;
                max-width: 210mm !important;
                height: 296mm !important;
                min-height: 296mm !important;
                max-height: 296mm !important;
                box-sizing: border-box !important;
                margin: 0 auto !important;
                box-shadow: none !important;
                border: none !important;
                overflow: hidden !important;
                page-break-inside: avoid !important;
                break-inside: avoid !important;
                page-break-after: avoid !important;
                break-after: avoid !important;
                display: flex !important;
                flex-direction: column !important;
                justify-content: space-between !important;
                background: #ffffff !important;
                transform: none !important;
              }
              .no-print {
                display: none !important;
              }
            }
          ` }} />

          <div className="w-full overflow-x-auto flex justify-center print:overflow-visible print:block">
            <div
              className="office-letters-screen-scale-wrapper shrink-0 print:w-[210mm] print:h-[296mm]"
              style={{
                width: `${Math.round(794 * effectivePreviewScale)}px`,
                height: `${Math.round(1122 * effectivePreviewScale)}px`
              }}
            >
              <div
                id="letterhead-printable-canvas"
                dir={isRtl ? 'rtl' : 'ltr'}
                className={`bg-white text-slate-950 border border-slate-300 shadow-lg w-[794px] h-[1122px] relative flex flex-col justify-between origin-top-left print:w-[210mm] print:h-[296mm] print:shadow-none print:border-0 print:m-0 print:overflow-hidden font-serif`}
                style={{
                  boxSizing: 'border-box',
                  transform: `scale(${effectivePreviewScale})`,
                  transformOrigin: 'top left',
                  paddingLeft: `${activeLetter.contentPaddingX || 46}px`,
                  paddingRight: `${activeLetter.contentPaddingX || 46}px`,
                  paddingTop: '24px',
                  paddingBottom: '18px'
                }}
              >
                {/* Interactive Draggable Signature & Stamp Overlay with Real Ink Blend */}
                <DraggableSignatureStampOverlay
                  settings={settings}
                  defaultSigPos={{ x: 62, y: 78, width: 140 }}
                  defaultStampPos={{ x: 55, y: 76, width: 95 }}
                />

                {/* Watermark Logo Layer */}
                {activeLetter.showWatermark && (
                  <div
                    className="absolute inset-0 flex items-center justify-center pointer-events-none select-none z-0"
                    style={{ opacity: settings.watermarkOpacity / 100 || 0.08 }}
                  >
                    <div className="border-4 border-slate-400 p-8 rounded-full flex flex-col items-center justify-center w-80 h-80 text-center">
                      <SchoolLogo
                        size={140}
                        schoolNameText={settings.schoolName}
                        semisCodeText={`SEMIS: ${settings.semisCode}`}
                        colorTheme={settings.logoColorTheme}
                      />
                      <p className="text-[10px] font-sans font-bold tracking-widest text-slate-900 mt-2">
                        GOVT. OF SINDH
                      </p>
                      <p className="text-[8px] font-sans font-extrabold text-slate-800">
                        SEMIS: {settings.semisCode}
                      </p>
                    </div>
                  </div>
                )}

                {/* Auto-Fit Inner A4 Container (ensures 100% single-page A4 print without clipping/spill) */}
                <div
                  ref={innerSheetMeasureRef}
                  className="z-10 relative flex flex-col justify-between flex-1"
                  style={
                    effectiveA4PrintScale < 1
                      ? {
                          transform: `scale(${effectiveA4PrintScale})`,
                          transformOrigin: 'top center',
                          width: `${(100 / effectiveA4PrintScale).toFixed(2)}%`,
                          marginLeft: `${(-((100 / effectiveA4PrintScale) - 100) / 2).toFixed(2)}%`
                        }
                      : undefined
                  }
                >
                  {/* Top & Main Document Content */}
                  <div>
                    {/* Official Sindh Govt. Letterhead Header */}
                    <div className="relative z-10 flex items-start justify-between gap-3 pb-3.5 border-b-2 border-slate-900/70 mb-4">
                      <SchoolLogo
                        size={74}
                        schoolNameText={settings.schoolName}
                        semisCodeText={`SEMIS: ${settings.semisCode}`}
                        colorTheme={settings.logoColorTheme}
                        className="shrink-0 mt-0.5 shadow-none print:shadow-none"
                      />

                      <div className="flex-1 text-center px-1">
                        <p className="text-[10px] font-black uppercase tracking-widest text-slate-950 font-sans">
                          Government of Sindh • School Education & Literacy Department
                        </p>
                        <h2 className="text-lg font-black uppercase tracking-tight text-slate-950 mt-0.5 font-serif">
                          {settings.schoolName}
                        </h2>
                        <p className="text-xs font-bold text-slate-800 mt-0.5">
                          {settings.sindhiUrduName}
                        </p>
                        <p className="text-[10px] text-slate-700 font-mono mt-1 font-semibold">
                          SEMIS Code: <strong>{settings.semisCode}</strong> • UC: <strong>{settings.unionCouncil}</strong> • Taluka: <strong>{settings.taluka}</strong> • District: <strong>{settings.district}</strong>
                        </p>
                      </div>

                      <div className="w-[64px] shrink-0" />
                    </div>

                    {/* Circular Official Banner (Shown ONLY in Circular Mode) */}
                    {isCircularDoc && (
                      <div className="mb-3.5 text-center">
                        <div className="inline-block border-y-2 border-slate-950 px-8 py-1 bg-slate-50 print:bg-transparent">
                          <h3 className="text-sm font-black uppercase tracking-[0.2em] text-slate-950 font-sans">
                            {activeLetter.circularHeading ||
                              (currentLang === 'sd' ? 'آفيس سرڪيولر' : currentLang === 'ur' ? 'دفتری سرکلر' : 'OFFICE CIRCULAR')}
                          </h3>
                        </div>
                      </div>
                    )}

                    {/* Reference & Date Line */}
                    <div className="flex justify-between items-center text-[11px] font-sans font-bold border-b border-slate-200 pb-2 mb-4 text-slate-800">
                      <div className="flex items-center gap-1">
                        <span>
                          {isCircularDoc
                            ? isRtl
                              ? 'سرڪيولر نمبر:'
                              : 'CIRCULAR NO:'
                            : isRtl
                            ? 'نمبر:'
                            : 'NO:'}
                        </span>
                        <span className="font-mono bg-slate-100 print:bg-transparent px-1.5 py-0.5 rounded text-xs text-slate-950">
                          {activeLetter.refNo || 'GBELS/THAR/HM-OFC/2026/______'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <span>{isRtl ? 'تاريخ:' : 'Dated, the:'}</span>
                        <span className="font-mono bg-slate-100 print:bg-transparent px-1.5 py-0.5 rounded text-xs text-slate-950">
                          {activeLetter.date
                            ? new Date(activeLetter.date).toLocaleDateString('en-GB', {
                                day: '2-digit',
                                month: '2-digit',
                                year: 'numeric'
                              })
                            : '___/___/2026'}
                        </span>
                      </div>
                    </div>

                    {/* Recipient / Circulated To Block */}
                    {activeLetter.showToSection !== false && (
                      isCircularDoc ? (
                        <div className="mb-4 border border-slate-300 bg-slate-50/70 print:bg-transparent rounded px-3.5 py-2 text-xs font-semibold text-slate-900">
                          <div className="flex flex-wrap items-baseline gap-1.5">
                            <span className="font-black uppercase text-slate-950 font-sans text-[11px] shrink-0">
                              {isRtl
                                ? currentLang === 'sd'
                                  ? 'اطلاع ۽ عملدرآمد لاءِ:'
                                  : 'برائے آگاہی و عملدرآمد:'
                                : 'CIRCULATED TO:'}
                            </span>
                            <span className="font-bold text-slate-950">
                              {activeLetter.addressedToTitle || 'All Teaching & Non-Teaching Staff, Students & Parents'}
                            </span>
                          </div>
                          {(activeLetter.addressedToName || activeLetter.addressedToAddress) && (
                            <p className="text-[11px] text-slate-700 mt-0.5">
                              {[activeLetter.addressedToName, activeLetter.addressedToAddress].filter(Boolean).join(' • ')}
                            </p>
                          )}
                        </div>
                      ) : (
                        <div className="text-xs leading-normal mb-4 space-y-0.5 font-semibold text-slate-900">
                          <p className="font-black text-slate-950 text-sm">
                            {isRtl ? (currentLang === 'sd' ? 'محترم،' : 'بخدمت جناب،') : 'To,'}
                          </p>
                          <div className={`${isRtl ? 'pr-6' : 'pl-6'} space-y-0.5`}>
                            <p className="font-black tracking-tight text-[13px]">
                              {activeLetter.addressedToTitle || '___________________________'}
                            </p>
                            <p>
                              {activeLetter.addressedToName || '___________________________'}
                            </p>
                            <p className="text-slate-700">
                              {activeLetter.addressedToAddress || '___________________________'}
                            </p>
                          </div>
                        </div>
                      )
                    )}

                    {/* Subject Line (BOLD AND UNDERLINED) */}
                    {activeLetter.showSubjectSection !== false && (
                      <div className="mb-4 leading-relaxed text-xs">
                        <div className="flex items-start gap-1.5">
                          <span className="font-black shrink-0 text-slate-950">
                            {isRtl ? (currentLang === 'sd' ? 'عنوان / موضوع:' : 'موضوع / عنوان:') : 'SUBJECT:'}
                          </span>
                          <p
                            className={`font-black underline text-slate-950 text-[13px] leading-snug ${
                              isRtl ? 'text-right' : 'text-left'
                            }`}
                          >
                            {activeLetter.subject || '__________________________________________________________________'}
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Letter / Circular Content Body */}
                    <div className="text-xs sm:text-[13px] leading-relaxed text-slate-900 text-justify pr-1 max-w-none">
                      {sanitizedContentHtml ? (
                        <div
                          dangerouslySetInnerHTML={{ __html: sanitizedContentHtml }}
                          className={`letter-prose ${isRtl ? 'leading-loose rtl-prose text-right' : 'ltr-prose text-justify'}`}
                          style={{ fontSize: `${activeLetter.fontSize || 13.5}px` }}
                        />
                      ) : (
                        <div className="py-10 text-center text-slate-400 border border-dashed border-slate-200 rounded-lg">
                          No {isCircularDoc ? 'circular' : 'letter'} body drafted yet. Use the left form, quick templates, or AI draft.
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Bottom Section: Signatures, Carbon Copies & Verification QR Footer */}
                  <div className="mt-auto pt-3">
                    <div
                      style={{
                        marginBottom: `${activeLetter.footerGap ?? 8}px`
                      }}
                    >
                      <div className="flex flex-row items-end justify-between gap-6 w-full">
                        {/* Carbon Copy / Distribution List Section */}
                        <div className={`flex-1 max-w-[56%] ${isRtl ? 'text-right' : 'text-left'}`}>
                          {activeLetter.showCopiesToSection !== false && activeLetter.copiesTo.some(cc => cc.trim() !== '') && (
                            <div className="text-[10px] font-sans border-t border-slate-400 pt-1.5 text-slate-800 leading-relaxed">
                              <p className="font-black uppercase text-slate-950 tracking-wider text-[10px]">
                                {isCircularDoc
                                  ? isRtl
                                    ? currentLang === 'sd'
                                      ? 'عملدرآمد ۽ اطلاع لاءِ ڪاپي:'
                                      : 'نقل برائے اطلاع و عملدرآمد:'
                                    : 'Copy for information & strict compliance to:'
                                  : isRtl
                                  ? currentLang === 'sd'
                                    ? 'ڪاپي ڄاڻ ۽ ضروري ڪارروائي لاءِ پيش آهي:'
                                    : 'نقل برائے معلومات و ضروری کارروائی ارسال ہے:'
                                  : 'A copy is forwarded for information & necessary action to:'}
                              </p>
                              <ol className="list-none pl-1 pr-1 space-y-0.5 mt-1 text-[9.5px]">
                                {activeLetter.copiesTo
                                  .filter(cc => cc.trim() !== '')
                                  .map((cc, i) => (
                                    <li key={i} className="flex items-start gap-1">
                                      <span className="font-bold shrink-0">{i + 1}.</span>
                                      <span>{cc}</span>
                                    </li>
                                  ))}
                              </ol>
                            </div>
                          )}
                        </div>

                        {/* Signature Block */}
                        <div className="shrink-0 flex justify-end">
                          <div className={`text-center min-w-56 max-w-68 space-y-0.5 ${isRtl ? 'font-serif' : 'font-sans'}`}>
                            <div
                              className="relative flex flex-col justify-end"
                              style={{ height: `${Math.max(24, activeLetter.signatureGap ?? 34)}px` }}
                            >
                              <div className="w-full border-b border-dotted border-slate-600 mb-1 mx-auto"></div>

                              {activeLetter.showStamp && (
                                <div className="absolute -top-3 left-3 w-20 h-20 border border-dashed border-slate-300 rounded-full flex flex-col items-center justify-center text-center -rotate-12 pointer-events-none select-none z-0">
                                  <span className="text-[7px] text-slate-400 font-bold uppercase tracking-widest">
                                    {isRtl ? (currentLang === 'sd' ? 'هتي سرڪاري' : 'یہاں سرکاری') : 'Place physical'}
                                  </span>
                                  <span className="text-[8px] text-slate-400 font-black uppercase my-0.5">
                                    {isRtl ? (currentLang === 'sd' ? 'مهر ۽ صحيح' : 'مہر و دستخط') : 'Stamp & Seal'}
                                  </span>
                                </div>
                              )}
                            </div>

                            <div className="pt-1.5 text-center leading-snug">
                              {activeLetter.signatoryName && (
                                <p className="font-bold text-slate-900 text-xs mb-0.5">
                                  {activeLetter.signatoryName}
                                </p>
                              )}
                              <p className="font-black text-slate-950 text-xs uppercase tracking-wider">
                                {activeLetter.signatoryDesignation || (currentLang === 'sd' ? 'هيڊماستر' : currentLang === 'ur' ? 'ہیڈ ماسٹر' : 'HEAD MASTER')}
                              </p>
                              <p className="font-bold text-slate-950 text-[11px] uppercase tracking-tight">
                                {isRtl
                                  ? (settings.sindhiUrduName || (currentLang === 'sd' ? 'گورنمينٽ بوائز ايليمينٽري اسڪول عبدالغفور سميجو' : 'گورنمنٹ بوائز ایلیمنٹری اسکول عبدالغفور سمیجو'))
                                  : (activeLetter.signatorySchool || settings.schoolName || 'GBELS ABDUL GHAFOOR SAMEJO')}
                              </p>
                              <p className="font-bold text-slate-900 text-[10px] uppercase">
                                {isRtl
                                  ? (currentLang === 'sd' ? `پڙو ${settings.unionCouncil || 'مهلاڻي'}، تعلقو ${settings.taluka || 'ڏاهلي'}` : `پڑو ${settings.unionCouncil || 'مھلانی'}، تعلقہ ${settings.taluka || 'ڈاھلی'}`)
                                  : `${settings.unionCouncil || 'MEHLANI'} TALUKA ${settings.taluka || 'DAHLI'}`}
                              </p>
                              <p className="font-black text-slate-950 text-[10px] uppercase tracking-wider">
                                {isRtl
                                  ? (currentLang === 'sd' ? `ضلعو ${settings.district || 'ٿرپارڪر'}` : `ضلع ${settings.district || 'تھرپارکر'}`)
                                  : `DISTRICT ${settings.district || 'THARPARKAR'}`}
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Official Seal / Verification QR Code footer */}
                    <div className="border-t-2 border-slate-900 pt-1.5 pb-0 flex items-center justify-between text-[8px] font-sans text-slate-500 shrink-0">
                      <div className="flex items-center gap-2">
                        {activeLetter.showQrCode && (
                          <QRCodeSVG
                            value={activeLetter.refNo || 'GBELS-OUTWARD-REF'}
                            className="w-9 h-9 border border-slate-200 p-0.5 rounded shadow-2xs"
                          />
                        )}
                        <div className="text-left leading-normal">
                          <p className="font-bold text-slate-800">
                            {isCircularDoc ? 'OFFICIAL CIRCULAR REF' : 'SECURE DISPATCH REF'}
                          </p>
                          <p>VERIFIED SINDH ED-CORR PORTAL</p>
                          <p className="font-mono">{activeLetter.refNo || 'N/A'}</p>
                        </div>
                      </div>

                      <div className="text-right leading-relaxed">
                        <p className="font-bold text-slate-800 uppercase">{settings.schoolName}</p>
                        <p className="font-mono text-slate-600">
                          CONTACT: <strong>{settings.contactNumber}</strong>
                          {settings.emailAddress ? (
                            <span>
                              {' '}
                              • EMAIL: <strong>{settings.emailAddress}</strong>
                            </span>
                          ) : null}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
