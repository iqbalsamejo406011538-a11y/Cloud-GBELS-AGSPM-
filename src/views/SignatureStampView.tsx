import React, { useState, useRef, useEffect } from 'react';
import {
  PenTool,
  Stamp,
  Upload,
  Trash2,
  Save,
  CheckCircle2,
  Sparkles,
  Sliders,
  RotateCcw,
  Palette,
  Eye,
  FileCheck,
  ShieldCheck,
  Plus,
  User,
  Award,
  Building,
  Check,
  Copy,
  Edit2,
  X,
  Layers,
  ChevronDown,
  Info,
  RefreshCw,
  UserCheck
} from 'lucide-react';
import { InstitutionalSettings, SavedSignatureItem, SavedStampItem, SignatureRoleCategory, Student, Teacher } from '../types';
import { processSignatureImage } from '../utils/signatureProcessor';

interface SignatureStampViewProps {
  settings: InstitutionalSettings;
  onSaveSettings: (settings: InstitutionalSettings) => void;
  students?: Student[];
  teachers?: Teacher[];
  onSaveTeachers?: (teachers: Teacher[]) => void;
  onNavigateTab?: (tab: any) => void;
}

export const SignatureStampView: React.FC<SignatureStampViewProps> = ({
  settings,
  onSaveSettings,
  students,
  teachers = [],
  onSaveTeachers,
  onNavigateTab
}) => {
  // Active Tab: 'signatures' | 'stamps' | 'workbench'
  const [activeTab, setActiveTab] = useState<'signatures' | 'stamps' | 'workbench'>('signatures');

  // Signatures list
  const [signatures, setSignatures] = useState<SavedSignatureItem[]>(() => {
    if (settings.savedSignatures && settings.savedSignatures.length > 0) {
      return settings.savedSignatures;
    }
    const list: SavedSignatureItem[] = [];
    if (settings.signatureUrl) {
      list.push({
        id: 'sig-hm-default',
        title: 'Headmaster / Principal Signature',
        holderName: settings.headmasterName || 'Headmaster',
        designation: settings.headmasterDesignation || 'Headmaster (BPS-14)',
        category: 'headmaster',
        imageUrl: settings.signatureUrl,
        inkColor: settings.signatureInkColor || 'blue',
        isDefault: true,
        createdAt: new Date().toISOString()
      });
    }
    if (settings.secondarySignatureUrl) {
      list.push({
        id: 'sig-teacher-default',
        title: 'Class Teacher / Incharge Signature',
        holderName: 'Class Teacher',
        designation: 'PST / JEST / Incharge',
        category: 'teacher',
        imageUrl: settings.secondarySignatureUrl,
        inkColor: 'black',
        isDefault: false,
        createdAt: new Date().toISOString()
      });
    }
    return list;
  });

  // Stamps list
  const [stamps, setStamps] = useState<SavedStampItem[]>(() => {
    if (settings.savedStamps && settings.savedStamps.length > 0) {
      return settings.savedStamps;
    }
    const list: SavedStampItem[] = [];
    if (settings.stampUrl) {
      list.push({
        id: 'stamp-hm-default',
        title: 'Official Headmaster Round Stamp',
        category: 'headmaster_stamp',
        imageUrl: settings.stampUrl,
        inkColor: settings.stampInkColor || 'violet',
        isDefault: true,
        createdAt: new Date().toISOString()
      });
    }
    return list;
  });

  // Modal / Creator State for Signature
  const [showSigModal, setShowSigModal] = useState<boolean>(false);
  const [editingSigId, setEditingSigId] = useState<string | null>(null);
  const [sigTeacherId, setSigTeacherId] = useState<string>('');
  const [sigTitle, setSigTitle] = useState<string>('');
  const [sigHolderName, setSigHolderName] = useState<string>('');
  const [sigDesignation, setSigDesignation] = useState<string>('');
  const [sigCategory, setSigCategory] = useState<SignatureRoleCategory>('headmaster');
  const [sigInkColor, setSigInkColor] = useState<'original' | 'blue' | 'black' | 'green'>('blue');
  const [sigThreshold, setSigThreshold] = useState<number>(205);
  const [sigContrast, setSigContrast] = useState<number>(1.4);
  const [sigPreviewUrl, setSigPreviewUrl] = useState<string>('');
  const [sigRawUrl, setSigRawUrl] = useState<string>('');
  const [isDrawingSig, setIsDrawingSig] = useState<boolean>(false);
  const [isProcessingSig, setIsProcessingSig] = useState<boolean>(false);

  // Modal / Creator State for Stamp
  const [showStampModal, setShowStampModal] = useState<boolean>(false);
  const [editingStampId, setEditingStampId] = useState<string | null>(null);
  const [stampTitle, setStampTitle] = useState<string>('');
  const [stampCategory, setStampCategory] = useState<'headmaster_stamp' | 'school_seal' | 'ddo_stamp' | 'exam_stamp' | 'other'>('headmaster_stamp');
  const [stampInkColor, setStampInkColor] = useState<'original' | 'violet' | 'red' | 'blue' | 'green'>('violet');
  const [stampThreshold, setStampThreshold] = useState<number>(210);
  const [stampContrast, setStampContrast] = useState<number>(1.4);
  const [stampPreviewUrl, setStampPreviewUrl] = useState<string>('');
  const [stampRawUrl, setStampRawUrl] = useState<string>('');
  const [isProcessingStamp, setIsProcessingStamp] = useState<boolean>(false);

  // Canvas drawing references
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isCanvasDrawing, setIsCanvasDrawing] = useState<boolean>(false);

  // Toast Notification
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Open New Signature Creator Modal
  const openNewSignatureModal = (presetCategory?: SignatureRoleCategory, teacher?: Teacher) => {
    setEditingSigId(null);
    setIsDrawingSig(false);
    setSigThreshold(205);
    setSigContrast(1.4);
    setSigPreviewUrl('');
    setSigRawUrl('');

    if (teacher) {
      setSigTeacherId(teacher.id);
      setSigTitle(`${teacher.name} Signature`);
      setSigHolderName(teacher.name);
      setSigDesignation(`${teacher.designation} (BPS-${teacher.bpsGrade})`);
      setSigCategory(teacher.designation === 'Headmaster' ? 'headmaster' : 'teacher');
      setSigInkColor('blue');
    } else if (presetCategory === 'headmaster' || (!presetCategory && signatures.length === 0)) {
      setSigTeacherId('');
      setSigTitle('Headmaster / Principal Signature');
      setSigHolderName(settings.headmasterName || 'Headmaster');
      setSigDesignation(settings.headmasterDesignation || 'Headmaster (BPS-14)');
      setSigCategory('headmaster');
      setSigInkColor('blue');
    } else if (presetCategory === 'teacher') {
      setSigTeacherId('');
      setSigTitle('Class Teacher / Incharge Signature');
      setSigHolderName('Class Teacher');
      setSigDesignation('Primary / Elementary Teacher');
      setSigCategory('teacher');
      setSigInkColor('black');
    } else if (presetCategory === 'non_teaching' || presetCategory === 'clerk') {
      setSigTeacherId('');
      setSigTitle('Junior Clerk / Non-Teaching Staff');
      setSigHolderName('Office Clerk / Assistant');
      setSigDesignation('Junior Clerk / Store Incharge');
      setSigCategory('clerk');
      setSigInkColor('black');
    } else if (presetCategory === 'exam_incharge') {
      setSigTeacherId('');
      setSigTitle('Examination Incharge Signature');
      setSigHolderName('Exam Committee Incharge');
      setSigDesignation('Senior Teacher / Controller');
      setSigCategory('exam_incharge');
      setSigInkColor('green');
    } else {
      setSigTeacherId('');
      setSigTitle('Official Signature');
      setSigHolderName('');
      setSigDesignation('');
      setSigCategory('other');
      setSigInkColor('blue');
    }

    setShowSigModal(true);
  };

  // Open Edit Signature
  const openEditSignature = (sig: SavedSignatureItem) => {
    setEditingSigId(sig.id);
    setSigTeacherId(sig.teacherId || '');
    setSigTitle(sig.title);
    setSigHolderName(sig.holderName);
    setSigDesignation(sig.designation);
    setSigCategory(sig.category);
    setSigInkColor(sig.inkColor || 'blue');
    setSigThreshold(sig.threshold || 205);
    setSigContrast(1.4);
    setSigPreviewUrl(sig.imageUrl);
    setSigRawUrl(sig.rawUrl || sig.imageUrl);
    setIsDrawingSig(false);
    setShowSigModal(true);
  };

  // Open New Stamp Modal
  const openNewStampModal = (category?: 'headmaster_stamp' | 'school_seal' | 'ddo_stamp' | 'exam_stamp' | 'other') => {
    setEditingStampId(null);
    setStampThreshold(210);
    setStampContrast(1.4);
    setStampPreviewUrl('');
    setStampRawUrl('');

    if (category === 'headmaster_stamp' || (!category && stamps.length === 0)) {
      setStampTitle('Headmaster Round Rubber Stamp');
      setStampCategory('headmaster_stamp');
      setStampInkColor('violet');
    } else if (category === 'school_seal') {
      setStampTitle('Government School Official Seal');
      setStampCategory('school_seal');
      setStampInkColor('violet');
    } else if (category === 'ddo_stamp') {
      setStampTitle('DDO / Taluka Education Office Stamp');
      setStampCategory('ddo_stamp');
      setStampInkColor('blue');
    } else {
      setStampTitle('Official Stamp');
      setStampCategory('other');
      setStampInkColor('violet');
    }

    setShowStampModal(true);
  };

  // Open Edit Stamp
  const openEditStamp = (st: SavedStampItem) => {
    setEditingStampId(st.id);
    setStampTitle(st.title);
    setStampCategory(st.category);
    setStampInkColor(st.inkColor || 'violet');
    setStampThreshold(st.threshold || 210);
    setStampContrast(1.4);
    setStampPreviewUrl(st.imageUrl);
    setStampRawUrl(st.rawUrl || st.imageUrl);
    setShowStampModal(true);
  };

  // Process Signature Upload/Tuning
  const handleProcessSignature = async (sourceUrl: string, color = sigInkColor, thresh = sigThreshold, cont = sigContrast) => {
    if (!sourceUrl) return;
    setIsProcessingSig(true);
    try {
      const processed = await processSignatureImage(sourceUrl, {
        inkColor: color,
        threshold: thresh,
        contrast: cont,
        autoTrim: true
      });
      setSigPreviewUrl(processed);
    } catch (e) {
      console.error(e);
    } finally {
      setIsProcessingSig(false);
    }
  };

  // Process Stamp Upload/Tuning
  const handleProcessStamp = async (sourceUrl: string, color = stampInkColor, thresh = stampThreshold, cont = stampContrast) => {
    if (!sourceUrl) return;
    setIsProcessingStamp(true);
    try {
      const processed = await processSignatureImage(sourceUrl, {
        inkColor: color,
        threshold: thresh,
        contrast: cont,
        autoTrim: true
      });
      setStampPreviewUrl(processed);
    } catch (e) {
      console.error(e);
    } finally {
      setIsProcessingStamp(false);
    }
  };

  // Upload handler for signature photo
  const handleSignatureFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      const result = ev.target?.result as string;
      setSigRawUrl(result);
      handleProcessSignature(result, sigInkColor, sigThreshold, sigContrast);
      showToast('Signature uploaded — 100% transparent ink background extracted!');
    };
    reader.readAsDataURL(file);
  };

  // Upload handler for stamp photo
  const handleStampFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
      const result = ev.target?.result as string;
      setStampRawUrl(result);
      handleProcessStamp(result, stampInkColor, stampThreshold, stampContrast);
      showToast('Stamp uploaded — zero-background transparent seal extracted!');
    };
    reader.readAsDataURL(file);
  };

  // Drawing Pad Canvas Handlers
  const startCanvasDraw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    setIsCanvasDrawing(true);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;

    ctx.beginPath();
    ctx.moveTo(clientX - rect.left, clientY - rect.top);
  };

  const drawOnCanvas = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isCanvasDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;

    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = sigInkColor === 'blue' ? '#0f42b3' : sigInkColor === 'black' ? '#141416' : '#047857';

    ctx.lineTo(clientX - rect.left, clientY - rect.top);
    ctx.stroke();
  };

  const stopCanvasDraw = () => {
    setIsCanvasDrawing(false);
  };

  const clearDrawingCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  const saveDrawnSignature = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    setSigRawUrl(dataUrl);
    await handleProcessSignature(dataUrl, sigInkColor, 240, sigContrast);
    setIsDrawingSig(false);
    showToast('Drawn digital signature captured in transparent ink!');
  };

  // Save Signature Item into List & Update Settings
  const handleSaveSignatureItem = () => {
    if (!sigPreviewUrl) {
      alert('Please upload or draw a signature before saving.');
      return;
    }

    const newItem: SavedSignatureItem = {
      id: editingSigId || `sig-${Date.now()}`,
      teacherId: sigTeacherId || undefined,
      title: sigTitle || 'Authorized Signature',
      holderName: sigHolderName || 'Authorized Officer',
      designation: sigDesignation || 'Officer Incharge',
      category: sigCategory,
      imageUrl: sigPreviewUrl,
      rawUrl: sigRawUrl,
      inkColor: sigInkColor,
      threshold: sigThreshold,
      isDefault: editingSigId
        ? signatures.find(s => s.id === editingSigId)?.isDefault ?? (signatures.length === 0)
        : signatures.length === 0,
      createdAt: new Date().toISOString()
    };

    let updatedList: SavedSignatureItem[];
    if (editingSigId) {
      updatedList = signatures.map(s => (s.id === editingSigId ? newItem : s));
    } else {
      updatedList = [...signatures, newItem];
    }

    // If linked with a registered teacher, auto-update teacher's record
    if (sigTeacherId && teachers && onSaveTeachers) {
      const updatedTeachers = teachers.map(t => {
        if (t.id === sigTeacherId) {
          return { ...t, signatureUrl: sigPreviewUrl };
        }
        return t;
      });
      onSaveTeachers(updatedTeachers);
    }

    // Identify primary headmaster signature to maintain backward compatibility
    const defaultSig = updatedList.find(s => s.isDefault) || updatedList[0];
    const teacherSig = updatedList.find(s => s.category === 'teacher' || s.category === 'clerk');

    const updatedSettings: InstitutionalSettings = {
      ...settings,
      savedSignatures: updatedList,
      savedStamps: stamps,
      signatureUrl: defaultSig?.imageUrl || sigPreviewUrl,
      secondarySignatureUrl: teacherSig?.imageUrl || settings.secondarySignatureUrl,
      signatureInkColor: sigInkColor,
      enableRealInkBlend: true
    };

    setSignatures(updatedList);
    onSaveSettings(updatedSettings);
    setShowSigModal(false);
    showToast(`Signature "${newItem.title}" saved & linked successfully!`);
  };

  // Save Stamp Item into List & Update Settings
  const handleSaveStampItem = () => {
    if (!stampPreviewUrl) {
      alert('Please upload an official stamp impression before saving.');
      return;
    }

    const newItem: SavedStampItem = {
      id: editingStampId || `stamp-${Date.now()}`,
      title: stampTitle || 'Official School Stamp',
      category: stampCategory,
      imageUrl: stampPreviewUrl,
      rawUrl: stampRawUrl,
      inkColor: stampInkColor,
      threshold: stampThreshold,
      isDefault: editingStampId
        ? stamps.find(s => s.id === editingStampId)?.isDefault ?? (stamps.length === 0)
        : stamps.length === 0,
      createdAt: new Date().toISOString()
    };

    let updatedList: SavedStampItem[];
    if (editingStampId) {
      updatedList = stamps.map(s => (s.id === editingStampId ? newItem : s));
    } else {
      updatedList = [...stamps, newItem];
    }

    const defaultStamp = updatedList.find(s => s.isDefault) || updatedList[0];

    const updatedSettings: InstitutionalSettings = {
      ...settings,
      savedSignatures: signatures,
      savedStamps: updatedList,
      stampUrl: defaultStamp?.imageUrl || stampPreviewUrl,
      stampInkColor: stampInkColor,
      enableRealInkBlend: true
    };

    setStamps(updatedList);
    onSaveSettings(updatedSettings);
    setShowStampModal(false);
    showToast(`Official Seal "${newItem.title}" saved successfully!`);
  };

  // Set Default Signature
  const handleSetDefaultSignature = (id: string) => {
    const updatedList = signatures.map(s => ({
      ...s,
      isDefault: s.id === id
    }));
    const defaultItem = updatedList.find(s => s.id === id);

    const updatedSettings: InstitutionalSettings = {
      ...settings,
      savedSignatures: updatedList,
      signatureUrl: defaultItem?.imageUrl || settings.signatureUrl,
      signatureInkColor: defaultItem?.inkColor || settings.signatureInkColor
    };

    setSignatures(updatedList);
    onSaveSettings(updatedSettings);
    showToast(`Set "${defaultItem?.title}" as Primary Headmaster Signature.`);
  };

  // Set Default Stamp
  const handleSetDefaultStamp = (id: string) => {
    const updatedList = stamps.map(s => ({
      ...s,
      isDefault: s.id === id
    }));
    const defaultItem = updatedList.find(s => s.id === id);

    const updatedSettings: InstitutionalSettings = {
      ...settings,
      savedStamps: updatedList,
      stampUrl: defaultItem?.imageUrl || settings.stampUrl,
      stampInkColor: defaultItem?.inkColor || settings.stampInkColor
    };

    setStamps(updatedList);
    onSaveSettings(updatedSettings);
    showToast(`Set "${defaultItem?.title}" as Primary Official Stamp.`);
  };

  // Delete Signature
  const handleDeleteSignature = (id: string) => {
    if (!confirm('Are you sure you want to remove this saved signature?')) return;
    const updatedList = signatures.filter(s => s.id !== id);
    const defaultSig = updatedList.find(s => s.isDefault) || updatedList[0];

    const updatedSettings: InstitutionalSettings = {
      ...settings,
      savedSignatures: updatedList,
      signatureUrl: defaultSig?.imageUrl || ''
    };

    setSignatures(updatedList);
    onSaveSettings(updatedSettings);
    showToast('Signature removed.');
  };

  // Delete Stamp
  const handleDeleteStamp = (id: string) => {
    if (!confirm('Are you sure you want to remove this saved stamp?')) return;
    const updatedList = stamps.filter(s => s.id !== id);
    const defaultStamp = updatedList.find(s => s.id !== id);

    const updatedSettings: InstitutionalSettings = {
      ...settings,
      savedStamps: updatedList,
      stampUrl: defaultStamp?.imageUrl || ''
    };

    setStamps(updatedList);
    onSaveSettings(updatedSettings);
    showToast('Stamp removed.');
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white px-5 py-3.5 rounded-xl shadow-2xl border border-slate-700 flex items-center gap-3 animate-in fade-in slide-in-from-bottom-5">
          <CheckCircle2 size={18} className="text-emerald-400 shrink-0" />
          <span className="text-xs font-bold">{toastMessage}</span>
        </div>
      )}

      {/* Header Banner */}
      <div className="bg-white border border-slate-200 p-6 rounded-2xl shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-blue-50 border border-blue-100 text-blue-700 text-xs font-semibold mb-2">
            <Sparkles size={14} />
            <span>Zero-Background Real Ink Studio (بغير بيڪ گرائونڊ فريم دستخط ۽ مهر سينٽر)</span>
          </div>
          <h1 className="text-xl md:text-2xl font-black text-slate-900 tracking-tight">
            Multi-Signature & Stamp Vault (دستخط ۽ سرڪاري مهر مئنيجر)
          </h1>
          <p className="text-xs md:text-sm text-slate-500 mt-1 font-medium max-w-3xl">
            Save multiple official signatures (Headmaster, Class Teachers, Non-Teaching Clerks) and official school stamps. White paper backgrounds and rectangular borders are 100% eliminated so ink blends naturally on certificates, slips, and official reports.
          </p>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            onClick={() => openNewSignatureModal()}
            className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-xs transition-all cursor-pointer active:scale-95"
          >
            <Plus size={15} /> + Add Signature (نئين صحيح)
          </button>
          <button
            onClick={() => openNewStampModal()}
            className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold flex items-center gap-2 shadow-xs transition-all cursor-pointer active:scale-95"
          >
            <Stamp size={15} /> + Add Stamp (نئين مهر)
          </button>
        </div>
      </div>

      {/* Navigation Switcher Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
        <button
          onClick={() => setActiveTab('signatures')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'signatures'
              ? 'bg-blue-600 text-white shadow-xs'
              : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <PenTool size={14} />
          <span>Saved Signatures Library ({signatures.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('stamps')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'stamps'
              ? 'bg-indigo-600 text-white shadow-xs'
              : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Stamp size={14} />
          <span>Saved Official Seals / Stamps ({stamps.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('workbench')}
          className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            activeTab === 'workbench'
              ? 'bg-emerald-700 text-white shadow-xs'
              : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200'
          }`}
        >
          <Sparkles size={14} />
          <span>Real Paper Verification Workbench</span>
        </button>
      </div>

      {/* TAB 1: SAVED SIGNATURES LIBRARY */}
      {activeTab === 'signatures' && (
        <div className="space-y-6">
          {/* Quick Category Starter Pills */}
          <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
              <Layers size={15} className="text-blue-600" />
              <span>Quick Create by Role:</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => openNewSignatureModal('headmaster')}
                className="px-3 py-1.5 rounded-lg bg-white hover:bg-blue-50 border border-slate-300 hover:border-blue-300 text-slate-800 text-[11px] font-bold flex items-center gap-1.5 shadow-2xs cursor-pointer"
              >
                <User size={13} className="text-blue-600" /> Headmaster / HM
              </button>
              <button
                onClick={() => openNewSignatureModal('teacher')}
                className="px-3 py-1.5 rounded-lg bg-white hover:bg-blue-50 border border-slate-300 hover:border-blue-300 text-slate-800 text-[11px] font-bold flex items-center gap-1.5 shadow-2xs cursor-pointer"
              >
                <Award size={13} className="text-emerald-600" /> Class Teacher / Incharge
              </button>
              <button
                onClick={() => openNewSignatureModal('clerk')}
                className="px-3 py-1.5 rounded-lg bg-white hover:bg-blue-50 border border-slate-300 hover:border-blue-300 text-slate-800 text-[11px] font-bold flex items-center gap-1.5 shadow-2xs cursor-pointer"
              >
                <Building size={13} className="text-amber-600" /> Non-Teaching / Junior Clerk
              </button>
              <button
                onClick={() => openNewSignatureModal('exam_incharge')}
                className="px-3 py-1.5 rounded-lg bg-white hover:bg-blue-50 border border-slate-300 hover:border-blue-300 text-slate-800 text-[11px] font-bold flex items-center gap-1.5 shadow-2xs cursor-pointer"
              >
                <ShieldCheck size={13} className="text-purple-600" /> Exam Incharge
              </button>
            </div>
          </div>

          {/* Signatures Grid */}
          {signatures.length === 0 ? (
            <div className="bg-white border-2 border-dashed border-slate-300 p-12 rounded-2xl text-center space-y-4">
              <div className="w-16 h-16 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto shadow-inner">
                <PenTool size={32} />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-800">No Signatures Saved Yet</h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Add your official signatures for Headmaster, Class Teachers, and Non-Teaching Staff. You can upload a photo of paper signature or draw with your finger/touchpad directly!
                </p>
              </div>
              <button
                onClick={() => openNewSignatureModal('headmaster')}
                className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-2 shadow-xs cursor-pointer"
              >
                <Plus size={16} /> Add First Signature
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {signatures.map((sig) => (
                <div
                  key={sig.id}
                  className={`bg-white border rounded-2xl p-5 shadow-xs flex flex-col justify-between transition-all relative ${
                    sig.isDefault
                      ? 'border-blue-500 ring-2 ring-blue-500/20'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {/* Top Header */}
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className={`w-2 h-2 rounded-full ${
                            sig.category === 'headmaster' ? 'bg-blue-600' :
                            sig.category === 'teacher' ? 'bg-emerald-600' :
                            sig.category === 'clerk' ? 'bg-amber-600' : 'bg-purple-600'
                          }`} />
                          <h3 className="text-sm font-bold text-slate-900 leading-tight">{sig.title}</h3>
                        </div>
                        <p className="text-[11px] font-semibold text-slate-600 mt-0.5">
                          {sig.holderName} <span className="text-slate-400 font-normal">({sig.designation})</span>
                        </p>
                      </div>

                      {sig.isDefault ? (
                        <span className="px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 text-[10px] font-bold border border-blue-200 whitespace-nowrap">
                          ★ Primary HM
                        </span>
                      ) : (
                        <button
                          onClick={() => handleSetDefaultSignature(sig.id)}
                          className="text-[10px] text-slate-500 hover:text-blue-700 font-semibold underline cursor-pointer"
                        >
                          Make Primary
                        </button>
                      )}
                    </div>

                    {/* Signature Isolated Ink Canvas with Transparency Checkerboard */}
                    <div className="h-32 bg-white rounded-xl border border-slate-200 p-3 shadow-inner relative flex items-center justify-center overflow-hidden">
                      {/* Checkerboard Pattern for transparent verification */}
                      <div
                        className="absolute inset-0 opacity-20"
                        style={{
                          backgroundImage: 'radial-gradient(#64748b 1px, transparent 1px)',
                          backgroundSize: '10px 10px'
                        }}
                      />
                      <img
                        src={sig.imageUrl}
                        alt={sig.title}
                        className="max-h-full max-w-full object-contain relative z-10"
                        style={{ mixBlendMode: 'multiply' }}
                      />
                    </div>

                    {/* Metadata Badges */}
                    <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                      <span className="capitalize font-medium flex items-center gap-1">
                        Ink: <strong className="text-slate-700">{sig.inkColor || 'Blue'}</strong>
                      </span>
                      <span className="text-emerald-700 font-bold flex items-center gap-1">
                        <CheckCircle2 size={12} /> 100% Transparent
                      </span>
                    </div>
                  </div>

                  {/* Actions Bar */}
                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <button
                      onClick={() => openEditSignature(sig)}
                      className="px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center gap-1.5 border border-slate-200 cursor-pointer"
                    >
                      <Edit2 size={12} /> Edit / Fine-Tune
                    </button>
                    <button
                      onClick={() => handleDeleteSignature(sig.id)}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition-colors cursor-pointer"
                      title="Delete Signature"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: SAVED OFFICIAL STAMPS LIBRARY */}
      {activeTab === 'stamps' && (
        <div className="space-y-6">
          {/* Quick Create Stamp Bar */}
          <div className="bg-slate-50 border border-slate-200 p-4 rounded-xl flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
              <Stamp size={15} className="text-indigo-600" />
              <span>Official Stamp Types:</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => openNewStampModal('headmaster_stamp')}
                className="px-3 py-1.5 rounded-lg bg-white hover:bg-indigo-50 border border-slate-300 hover:border-indigo-300 text-slate-800 text-[11px] font-bold flex items-center gap-1.5 shadow-2xs cursor-pointer"
              >
                <Stamp size={13} className="text-indigo-600" /> HM Round Stamp
              </button>
              <button
                onClick={() => openNewStampModal('school_seal')}
                className="px-3 py-1.5 rounded-lg bg-white hover:bg-indigo-50 border border-slate-300 hover:border-indigo-300 text-slate-800 text-[11px] font-bold flex items-center gap-1.5 shadow-2xs cursor-pointer"
              >
                <Building size={13} className="text-purple-600" /> School Emblem Seal
              </button>
              <button
                onClick={() => openNewStampModal('ddo_stamp')}
                className="px-3 py-1.5 rounded-lg bg-white hover:bg-indigo-50 border border-slate-300 hover:border-indigo-300 text-slate-800 text-[11px] font-bold flex items-center gap-1.5 shadow-2xs cursor-pointer"
              >
                <Award size={13} className="text-blue-600" /> Taluka / DDO Stamp
              </button>
            </div>
          </div>

          {/* Stamps Grid */}
          {stamps.length === 0 ? (
            <div className="bg-white border-2 border-dashed border-slate-300 p-12 rounded-2xl text-center space-y-4">
              <div className="w-16 h-16 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto shadow-inner">
                <Stamp size={32} />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-800">No Official Seals / Stamps Saved Yet</h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Upload an impression of your school's official rubber stamp. White paper borders are fully removed with zero rectangular frame.
                </p>
              </div>
              <button
                onClick={() => openNewStampModal('headmaster_stamp')}
                className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold inline-flex items-center gap-2 shadow-xs cursor-pointer"
              >
                <Plus size={16} /> Upload First Stamp
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {stamps.map((st) => (
                <div
                  key={st.id}
                  className={`bg-white border rounded-2xl p-5 shadow-xs flex flex-col justify-between transition-all relative ${
                    st.isDefault
                      ? 'border-indigo-500 ring-2 ring-indigo-500/20'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 leading-tight">{st.title}</h3>
                        <p className="text-[11px] text-slate-500 mt-0.5">{settings.schoolName}</p>
                      </div>

                      {st.isDefault ? (
                        <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-bold border border-indigo-200 whitespace-nowrap">
                          ★ Default Seal
                        </span>
                      ) : (
                        <button
                          onClick={() => handleSetDefaultStamp(st.id)}
                          className="text-[10px] text-slate-500 hover:text-indigo-700 font-semibold underline cursor-pointer"
                        >
                          Make Default
                        </button>
                      )}
                    </div>

                    {/* Stamp Isolated Image */}
                    <div className="h-36 bg-white rounded-xl border border-slate-200 p-3 shadow-inner relative flex items-center justify-center overflow-hidden">
                      <div
                        className="absolute inset-0 opacity-20"
                        style={{
                          backgroundImage: 'radial-gradient(#64748b 1px, transparent 1px)',
                          backgroundSize: '10px 10px'
                        }}
                      />
                      <img
                        src={st.imageUrl}
                        alt={st.title}
                        className="max-h-full max-w-full object-contain relative z-10 rounded-full"
                        style={{ mixBlendMode: 'multiply' }}
                      />
                    </div>

                    {/* Badges */}
                    <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1">
                      <span className="capitalize font-medium">
                        Tone: <strong className="text-slate-700">{st.inkColor || 'Violet'}</strong>
                      </span>
                      <span className="text-emerald-700 font-bold flex items-center gap-1">
                        <CheckCircle2 size={12} /> Zero Frame Blend
                      </span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <button
                      onClick={() => openEditStamp(st)}
                      className="px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold flex items-center gap-1.5 border border-slate-200 cursor-pointer"
                    >
                      <Edit2 size={12} /> Edit / Fine-Tune
                    </button>
                    <button
                      onClick={() => handleDeleteStamp(st.id)}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition-colors cursor-pointer"
                      title="Delete Stamp"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: REALISTIC PAPER INK VERIFICATION WORKBENCH */}
      {activeTab === 'workbench' && (
        <div className="bg-white border border-slate-200 p-6 rounded-2xl shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <Sparkles className="text-amber-500" size={18} />
                Real Paper Ink Simulation (اصلي ڪاغذ تي بغير بڪس حقيقي انڪ ٽيسٽ)
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Notice how the ink organically sits across dotted signature lines and text without any grey box or white rectangle background.
              </p>
            </div>
            <span className="text-[11px] bg-emerald-100 text-emerald-800 font-bold px-3 py-1 rounded-full w-fit">
              ✓ 100% Transparent Knockout Active
            </span>
          </div>

          {/* Paper Canvas */}
          <div
            className="relative bg-[#fffef9] border-2 border-amber-900/30 p-8 rounded-xl shadow-md min-h-[300px] select-none overflow-hidden"
            style={{
              backgroundImage: 'radial-gradient(#e2d9c8 1px, transparent 1px)',
              backgroundSize: '16px 16px'
            }}
          >
            {/* Sample Official document text lines */}
            <div className="space-y-3 max-w-2xl text-xs text-slate-800 leading-relaxed font-serif">
              <p className="text-justify indent-6">
                "This is to certify that <strong className="font-sans font-bold text-slate-950 uppercase border-b border-dotted border-slate-700 px-1">MUHAMMAD ALI SAMEJO</strong>, son of <strong>GHULAM MUSTAFA</strong>, bearing General Register Number <strong className="font-mono font-bold text-slate-950">GR-1042</strong>, was a bonafide student of <strong>{settings.schoolName}</strong>."
              </p>
              <div className="h-px bg-amber-900/20 w-full my-4" />
            </div>

            {/* Signatures & Stamp Row */}
            <div className="mt-12 pt-6 border-t-2 border-amber-900/50 grid grid-cols-3 items-end text-center text-xs text-slate-700 relative font-sans">
              {/* Left: Class Teacher */}
              <div className="relative">
                {signatures.find(s => s.category === 'teacher') && (
                  <div
                    style={{ mixBlendMode: 'multiply' }}
                    className="absolute -top-12 left-1/2 -translate-x-1/2 w-28 pointer-events-none"
                  >
                    <img
                      src={signatures.find(s => s.category === 'teacher')?.imageUrl}
                      alt="Class Teacher Signature"
                      className="w-full h-auto object-contain"
                    />
                  </div>
                )}
                <p className="border-b border-dotted border-slate-700 pb-2 mx-4"></p>
                <p className="font-bold text-slate-900 mt-1">Prepared & Verified By</p>
                <p className="text-[10px] text-slate-500">Class Teacher / Incharge</p>
              </div>

              {/* Center: Stamp */}
              <div className="relative">
                {stamps.length > 0 && (
                  <div
                    style={{ mixBlendMode: 'multiply' }}
                    className="absolute -top-14 left-1/2 -translate-x-1/2 w-24 h-24 pointer-events-none"
                  >
                    <img
                      src={(stamps.find(s => s.isDefault) || stamps[0]).imageUrl}
                      alt="Official Stamp"
                      className="w-full h-full object-contain rounded-full"
                    />
                  </div>
                )}
                <p className="border-b border-dotted border-slate-700 pb-2 mx-4"></p>
                <p className="font-bold text-slate-900 mt-1">Official School Seal</p>
                <p className="text-[10px] text-slate-500">SELD Govt of Sindh</p>
              </div>

              {/* Right: Headmaster */}
              <div className="relative">
                {signatures.length > 0 && (
                  <div
                    style={{ mixBlendMode: 'multiply' }}
                    className="absolute -top-12 left-1/2 -translate-x-1/2 w-32 pointer-events-none"
                  >
                    <img
                      src={(signatures.find(s => s.isDefault || s.category === 'headmaster') || signatures[0]).imageUrl}
                      alt="Headmaster Signature"
                      className="w-full h-auto object-contain"
                    />
                  </div>
                )}
                <p className="border-b border-dotted border-slate-700 pb-2 mx-4"></p>
                <p className="font-bold text-slate-900 mt-1">{settings.headmasterName || 'Headmaster'}</p>
                <p className="text-[10px] text-slate-500">{settings.headmasterDesignation || 'Headmaster (BPS-14)'}</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: SIGNATURE CREATOR & BACKGROUND CLEANER */}
      {showSigModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-xl w-full p-6 space-y-5 animate-in fade-in zoom-in-95">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center font-bold">
                  <PenTool size={16} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {editingSigId ? 'Edit Signature & Clean Ink' : 'Add New Official Signature'}
                  </h3>
                  <p className="text-[11px] text-slate-500">Extracts 100% pure transparent ink without any white/grey box</p>
                </div>
              </div>
              <button
                onClick={() => setShowSigModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Form Fields */}
            <div className="space-y-3 text-xs">
              {/* Teacher Selector Helper */}
              {teachers.length > 0 && (
                <div className="bg-blue-50/70 border border-blue-200 p-2.5 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-blue-900 font-bold">
                    <UserCheck size={14} className="text-blue-600 shrink-0" />
                    <span>Auto-fill from Registered Staff Member:</span>
                  </div>
                  <select
                    value={sigTeacherId}
                    onChange={(e) => {
                      const tId = e.target.value;
                      setSigTeacherId(tId);
                      if (tId) {
                        const selTeacher = teachers.find(t => t.id === tId);
                        if (selTeacher) {
                          setSigHolderName(selTeacher.name);
                          setSigDesignation(`${selTeacher.designation} (BPS-${selTeacher.bpsGrade})`);
                          setSigTitle(`${selTeacher.name} Signature`);
                          setSigCategory(selTeacher.designation === 'Headmaster' ? 'headmaster' : 'teacher');
                        }
                      }
                    }}
                    className="bg-white border border-blue-300 text-blue-950 font-bold rounded-lg px-2.5 py-1.5 focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">-- Choose Staff / Teacher --</option>
                    {teachers.map(t => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.designation} - BPS-{t.bpsGrade})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="font-bold text-slate-700">Signature Title / Label:</label>
                  <input
                    type="text"
                    value={sigTitle}
                    onChange={(e) => setSigTitle(e.target.value)}
                    placeholder="e.g. Headmaster Signature"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-medium text-slate-900 focus:bg-white focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-700">Signatory Role Category:</label>
                  <select
                    value={sigCategory}
                    onChange={(e) => setSigCategory(e.target.value as any)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-medium text-slate-900 focus:bg-white focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="headmaster">Headmaster / Principal (HM)</option>
                    <option value="teacher">Class Teacher / Incharge (PST/JEST)</option>
                    <option value="clerk">Non-Teaching / Junior Clerk</option>
                    <option value="exam_incharge">Examination Controller</option>
                    <option value="other">Other Official</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-700">Person's Full Name:</label>
                  <input
                    type="text"
                    value={sigHolderName}
                    onChange={(e) => setSigHolderName(e.target.value)}
                    placeholder="e.g. Iqbal Ahmed Samejo"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-medium text-slate-900"
                  />
                </div>

                <div className="space-y-1">
                  <label className="font-bold text-slate-700">Official Designation & Grade:</label>
                  <input
                    type="text"
                    value={sigDesignation}
                    onChange={(e) => setSigDesignation(e.target.value)}
                    placeholder="e.g. Headmaster (BPS-14)"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-medium text-slate-900"
                  />
                </div>
              </div>
            </div>

            {/* Upload vs Draw Tab Selector */}
            <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
              <button
                type="button"
                onClick={() => setIsDrawingSig(false)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                  !isDrawingSig ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Upload size={13} /> Upload Photo of Signature
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsDrawingSig(true);
                  setTimeout(() => clearDrawingCanvas(), 100);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer ${
                  isDrawingSig ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <PenTool size={13} /> Draw Digital Signature on Screen
              </button>
            </div>

            {/* Upload Mode */}
            {!isDrawingSig ? (
              <div className="space-y-3">
                <div className="border-2 border-dashed border-slate-300 hover:border-blue-500 rounded-xl p-5 text-center bg-slate-50 relative group transition-colors">
                  <Upload className="mx-auto text-blue-600 mb-1" size={24} />
                  <p className="text-xs font-bold text-slate-800">Choose Signature Image (Photo / Scan)</p>
                  <p className="text-[10px] text-slate-400">
                    Snap a photo of signature written on paper. Studio will automatically eliminate all background paper.
                  </p>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleSignatureFileUpload}
                    className="absolute inset-0 opacity-0 cursor-pointer"
                  />
                </div>
              </div>
            ) : (
              /* Drawing Pad Mode */
              <div className="space-y-2">
                <p className="text-[11px] text-slate-600 font-semibold">
                  Draw with mouse or fingertip on touchscreen below:
                </p>
                <canvas
                  ref={canvasRef}
                  width={460}
                  height={150}
                  onMouseDown={startCanvasDraw}
                  onMouseMove={drawOnCanvas}
                  onMouseUp={stopCanvasDraw}
                  onMouseLeave={stopCanvasDraw}
                  onTouchStart={startCanvasDraw}
                  onTouchMove={drawOnCanvas}
                  onTouchEnd={stopCanvasDraw}
                  className="w-full h-36 bg-white rounded-xl border border-slate-300 touch-none cursor-crosshair shadow-inner"
                />
                <div className="flex justify-between items-center pt-1">
                  <button
                    type="button"
                    onClick={clearDrawingCanvas}
                    className="px-3 py-1 text-xs text-rose-600 font-bold hover:bg-rose-50 rounded-lg border border-rose-200 cursor-pointer"
                  >
                    Clear Drawing
                  </button>
                  <button
                    type="button"
                    onClick={saveDrawnSignature}
                    className="px-4 py-1.5 bg-blue-600 text-white rounded-lg text-xs font-bold shadow-xs cursor-pointer"
                  >
                    Apply Drawn Ink
                  </button>
                </div>
              </div>
            )}

            {/* Live Cutout Preview & Tuning Controls */}
            {sigPreviewUrl && (
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                  <span>Transparent Cutout Preview (بغير بڪس تصديق):</span>
                  <span className="text-emerald-700 flex items-center gap-1 font-semibold text-[11px]">
                    <Check size={13} /> Zero Background Box
                  </span>
                </div>

                {/* Checkerboard preview */}
                <div className="h-24 bg-white rounded-xl border border-slate-300 p-2 shadow-inner relative flex items-center justify-center overflow-hidden">
                  <div
                    className="absolute inset-0 opacity-20"
                    style={{
                      backgroundImage: 'radial-gradient(#64748b 1px, transparent 1px)',
                      backgroundSize: '10px 10px'
                    }}
                  />
                  <img
                    src={sigPreviewUrl}
                    alt="Processed Signature"
                    className="max-h-full max-w-full object-contain relative z-10"
                    style={{ mixBlendMode: 'multiply' }}
                  />
                </div>

                {/* Ink Color Tinting */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold text-slate-700">Ink Color Tint:</span>
                  <div className="grid grid-cols-4 gap-1.5 text-xs font-bold">
                    {[
                      { id: 'blue', label: 'Blue Pen', color: 'bg-blue-600 text-white' },
                      { id: 'black', label: 'Black Ink', color: 'bg-slate-900 text-white' },
                      { id: 'green', label: 'Green Ink', color: 'bg-emerald-700 text-white' },
                      { id: 'original', label: 'Original', color: 'bg-slate-200 text-slate-800' }
                    ].map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setSigInkColor(item.id as any);
                          handleProcessSignature(sigRawUrl || sigPreviewUrl, item.id as any, sigThreshold, sigContrast);
                        }}
                        className={`py-1.5 rounded-lg text-center cursor-pointer ${
                          sigInkColor === item.id ? `${item.color} ring-2 ring-blue-400` : 'bg-white border border-slate-300 text-slate-700'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Paper Background Cutoff Sensitivity Slider */}
                <div className="space-y-1">
                  <div className="flex justify-between text-[10px] text-slate-600 font-semibold">
                    <span>Background Knockout Sensitivity (Cutoff):</span>
                    <span className="font-mono text-blue-600">{sigThreshold}</span>
                  </div>
                  <input
                    type="range"
                    min={150}
                    max={245}
                    value={sigThreshold}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setSigThreshold(val);
                      handleProcessSignature(sigRawUrl || sigPreviewUrl, sigInkColor, val, sigContrast);
                    }}
                    className="w-full accent-blue-600 cursor-pointer"
                  />
                </div>
              </div>
            )}

            {/* Modal Footer */}
            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowSigModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveSignatureItem}
                disabled={!sigPreviewUrl || isProcessingSig}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-xs flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Save size={15} /> Save Signature to Library
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: STAMP CREATOR & BACKGROUND CLEANER */}
      {showStampModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-xl w-full p-6 space-y-5 animate-in fade-in zoom-in-95">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-700 flex items-center justify-center font-bold">
                  <Stamp size={16} />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {editingStampId ? 'Edit Official Stamp & Clean Seal' : 'Add New Official Seal / Rubber Stamp'}
                  </h3>
                  <p className="text-[11px] text-slate-500">Eliminates paper borders so stamp blends into official certificates</p>
                </div>
              </div>
              <button
                onClick={() => setShowStampModal(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {/* Form */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="space-y-1">
                <label className="font-bold text-slate-700">Stamp Title / Label:</label>
                <input
                  type="text"
                  value={stampTitle}
                  onChange={(e) => setStampTitle(e.target.value)}
                  placeholder="e.g. Official Headmaster Stamp"
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-medium text-slate-900"
                />
              </div>

              <div className="space-y-1">
                <label className="font-bold text-slate-700">Stamp Category:</label>
                <select
                  value={stampCategory}
                  onChange={(e) => setStampCategory(e.target.value as any)}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg font-medium text-slate-900"
                >
                  <option value="headmaster_stamp">Headmaster Round Stamp</option>
                  <option value="school_seal">School Official Emblem Seal</option>
                  <option value="ddo_stamp">Taluka / DDO Stamp</option>
                  <option value="exam_stamp">Exam Center Stamp</option>
                  <option value="other">Other Official Stamp</option>
                </select>
              </div>
            </div>

            {/* File Upload */}
            <div className="border-2 border-dashed border-slate-300 hover:border-indigo-500 rounded-xl p-5 text-center bg-slate-50 relative group transition-colors">
              <Upload className="mx-auto text-indigo-600 mb-1" size={24} />
              <p className="text-xs font-bold text-slate-800">Upload Stamp Image (Photo / Scan)</p>
              <p className="text-[10px] text-slate-400">
                Stamp on plain white paper and take a photo. White background is converted into pure transparent alpha.
              </p>
              <input
                type="file"
                accept="image/*"
                onChange={handleStampFileUpload}
                className="absolute inset-0 opacity-0 cursor-pointer"
              />
            </div>

            {/* Cutout Preview & Tone Controls */}
            {stampPreviewUrl && (
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
                <div className="flex items-center justify-between text-xs font-bold text-slate-800">
                  <span>Transparent Stamp Cutout:</span>
                  <span className="text-emerald-700 flex items-center gap-1 font-semibold text-[11px]">
                    <Check size={13} /> Zero Background Frame
                  </span>
                </div>

                <div className="h-28 bg-white rounded-xl border border-slate-300 p-2 shadow-inner relative flex items-center justify-center overflow-hidden">
                  <div
                    className="absolute inset-0 opacity-20"
                    style={{
                      backgroundImage: 'radial-gradient(#64748b 1px, transparent 1px)',
                      backgroundSize: '10px 10px'
                    }}
                  />
                  <img
                    src={stampPreviewUrl}
                    alt="Processed Stamp"
                    className="max-h-full max-w-full object-contain relative z-10 rounded-full"
                    style={{ mixBlendMode: 'multiply' }}
                  />
                </div>

                {/* Stamp Color Tone */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-bold text-slate-700">Rubber Stamp Tone:</span>
                  <div className="grid grid-cols-4 gap-1.5 text-xs font-bold">
                    {[
                      { id: 'violet', label: 'Violet Seal', color: 'bg-purple-700 text-white' },
                      { id: 'red', label: 'Official Red', color: 'bg-rose-700 text-white' },
                      { id: 'blue', label: 'Navy Blue', color: 'bg-blue-700 text-white' },
                      { id: 'original', label: 'Original', color: 'bg-slate-200 text-slate-800' }
                    ].map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setStampInkColor(item.id as any);
                          handleProcessStamp(stampRawUrl || stampPreviewUrl, item.id as any, stampThreshold, stampContrast);
                        }}
                        className={`py-1.5 rounded-lg text-center cursor-pointer ${
                          stampInkColor === item.id ? `${item.color} ring-2 ring-indigo-400` : 'bg-white border border-slate-300 text-slate-700'
                        }`}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Sensitivity Slider */}
                <div className="space-y-1">
                  <div className="flex justify-between text-[10px] text-slate-600 font-semibold">
                    <span>Background Knockout Sensitivity:</span>
                    <span className="font-mono text-indigo-600">{stampThreshold}</span>
                  </div>
                  <input
                    type="range"
                    min={160}
                    max={245}
                    value={stampThreshold}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setStampThreshold(val);
                      handleProcessStamp(stampRawUrl || stampPreviewUrl, stampInkColor, val, stampContrast);
                    }}
                    className="w-full accent-indigo-600 cursor-pointer"
                  />
                </div>
              </div>
            )}

            {/* Footer */}
            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowStampModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveStampItem}
                disabled={!stampPreviewUrl || isProcessingStamp}
                className="px-5 py-2 rounded-xl text-xs font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Save size={15} /> Save Stamp to Library
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
