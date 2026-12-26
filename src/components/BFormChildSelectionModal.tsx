import React, { useState } from 'react';
import {
  X,
  Baby,
  User,
  ShieldCheck,
  CheckCircle2,
  Check,
  Sparkles,
  Zap,
  Calendar,
  CreditCard,
  FileText,
  Copy,
  Users,
  AlertCircle,
  Plus,
  RefreshCw,
  Eye,
  Phone
} from 'lucide-react';
import { Student } from '../types';
import { DetectedChildInfo } from '../utils/offlineDocScanner';

export interface BFormScanData {
  documentType: 'B_FORM' | 'CNIC' | 'UNKNOWN';
  imageUrl: string;
  fatherName?: string;
  fatherCnic?: string;
  motherName?: string;
  motherCnic?: string;
  children: DetectedChildInfo[];
  allDetectedIds?: string[];
  scanSource?: 'ai_cloud' | 'offline_ocr';
}

interface BFormChildSelectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  scanData: BFormScanData;
  students: Student[];
  currentStudentId?: string; // Currently active student being edited/viewed
  onSelectChild: (selected: {
    child: DetectedChildInfo;
    fatherName?: string;
    fatherCnic?: string;
    motherName?: string;
    motherCnic?: string;
    guardianPhone?: string;
    imageUrl: string;
    targetStudentId?: string;
    selectedFields: {
      bFormNo: boolean;
      name: boolean;
      fatherName: boolean;
      fatherCnic: boolean;
      guardianPhone: boolean;
      dob: boolean;
      gender: boolean;
      documentImage: boolean;
    };
  }) => void;
  onRescan?: (mode: 'offline' | 'ai') => void;
  isScanning?: boolean;
}

export const BFormChildSelectionModal: React.FC<BFormChildSelectionModalProps> = ({
  isOpen,
  onClose,
  scanData,
  students,
  currentStudentId,
  onSelectChild,
  onRescan,
  isScanning = false
}) => {
  if (!isOpen) return null;

  // Selected child index
  const [selectedChildIndex, setSelectedChildIndex] = useState<number>(0);
  const [targetStudentId, setTargetStudentId] = useState<string>(currentStudentId || '');
  const [guardianPhone, setGuardianPhone] = useState<string>(() => {
    const matched = students.find(s => s.id === (currentStudentId || ''));
    return matched?.guardianPhone || '';
  });
  const [previewImageZoom, setPreviewImageZoom] = useState<boolean>(false);

  // Editable child list in case user wants to tweak a typo from scan
  const [childrenList, setChildrenList] = useState<DetectedChildInfo[]>(
    scanData.children && scanData.children.length > 0
      ? scanData.children
      : [
          {
            serial: 1,
            childName: 'Child 1',
            idNumber: scanData.allDetectedIds?.[0] || '41303-0000000-0',
            gender: 'Male',
            dob: ''
          }
        ]
  );

  // Field population checkboxes
  const [fieldsToPopulate, setFieldsToPopulate] = useState({
    bFormNo: true,
    name: false, // Default false to avoid overwriting existing student name unless intended
    fatherName: true,
    fatherCnic: true,
    guardianPhone: true,
    dob: true,
    gender: true,
    documentImage: true
  });

  const selectedChild = childrenList[selectedChildIndex] || childrenList[0];

  // Helper to check if a child matches an enrolled student
  const findMatchingStudent = (child: DetectedChildInfo) => {
    if (!child) return null;
    return students.find(s => {
      const matchBForm = s.bFormNo && child.idNumber && s.bFormNo.replace(/[^0-9]/g, '') === child.idNumber.replace(/[^0-9]/g, '');
      const matchName = s.name.toLowerCase().trim() === child.childName.toLowerCase().trim();
      return matchBForm || (matchName && s.fatherName.toLowerCase().trim() === (scanData.fatherName || '').toLowerCase().trim());
    });
  };

  const handleApply = () => {
    if (!selectedChild) return;
    onSelectChild({
      child: selectedChild,
      fatherName: scanData.fatherName,
      fatherCnic: scanData.fatherCnic,
      motherName: scanData.motherName,
      motherCnic: scanData.motherCnic,
      guardianPhone: guardianPhone.trim() || undefined,
      imageUrl: scanData.imageUrl,
      targetStudentId: targetStudentId || undefined,
      selectedFields: fieldsToPopulate
    });
    onClose();
  };

  const handleAddCustomChild = () => {
    const newSerial = childrenList.length + 1;
    const newChild: DetectedChildInfo = {
      serial: newSerial,
      childName: `Child ${newSerial}`,
      idNumber: '41303-',
      gender: 'Male',
      dob: ''
    };
    setChildrenList([...childrenList, newChild]);
    setSelectedChildIndex(childrenList.length);
  };

  const updateChildField = (index: number, field: keyof DetectedChildInfo, value: any) => {
    setChildrenList(prev => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      return copy;
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/75 backdrop-blur-xs flex items-center justify-center p-3 md:p-6 overflow-y-auto animate-in fade-in zoom-in-95">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-4xl w-full max-h-[94vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="bg-gradient-to-r from-emerald-800 via-teal-800 to-emerald-900 text-white p-4 shrink-0 flex items-center justify-between shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
              <Baby size={22} className="text-emerald-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-black text-sm sm:text-base tracking-wide">
                  NADRA B-Form / Child Identification Selection
                </h3>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                  scanData.scanSource === 'offline_ocr'
                    ? 'bg-amber-400 text-amber-950'
                    : 'bg-emerald-300 text-emerald-950'
                }`}>
                  {scanData.scanSource === 'offline_ocr' ? '⚡ Offline Scan' : '🧠 AI OCR'}
                </span>
              </div>
              <p className="text-xs text-teal-100 font-urdu mt-0.5">
                بي فارم مان لاڳاپيل ٻار چونڊيو ۽ تفصيل خودڪار طريقي سان فارم ۾ ڀريو
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onRescan && (
              <div className="hidden sm:flex items-center gap-1 bg-white/10 p-1 rounded-xl border border-white/20">
                <button
                  type="button"
                  onClick={() => onRescan('offline')}
                  disabled={isScanning}
                  className="px-2.5 py-1 text-[11px] font-bold rounded-lg hover:bg-white/20 text-white flex items-center gap-1 transition-all cursor-pointer disabled:opacity-50"
                  title="Fast Offline OCR without internet"
                >
                  <Zap size={12} className="text-amber-300" />
                  <span>Offline</span>
                </button>
                <button
                  type="button"
                  onClick={() => onRescan('ai')}
                  disabled={isScanning}
                  className="px-2.5 py-1 text-[11px] font-bold rounded-lg hover:bg-white/20 text-white flex items-center gap-1 transition-all cursor-pointer disabled:opacity-50"
                  title="Deep Cloud AI Scan"
                >
                  <Sparkles size={12} className="text-emerald-300" />
                  <span>AI Cloud</span>
                </button>
              </div>
            )}
            <button
              onClick={onClose}
              className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer text-white"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Parent & Document Summary Strip */}
        <div className="bg-slate-50 border-b border-slate-200 p-3 shrink-0">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            {/* Scanned Doc Thumbnail */}
            <div className="flex items-center gap-2.5 bg-white p-2 rounded-xl border border-slate-200">
              <div
                onClick={() => setPreviewImageZoom(!previewImageZoom)}
                className="w-12 h-10 rounded-lg overflow-hidden bg-slate-100 border border-slate-300 shrink-0 cursor-pointer relative group"
                title="Click to expand B-Form preview"
              >
                <img
                  src={scanData.imageUrl}
                  alt="Scanned B-Form"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                />
                <div className="absolute inset-0 bg-black/30 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                  <Eye size={12} className="text-white" />
                </div>
              </div>
              <div className="truncate">
                <span className="font-bold text-slate-800 block truncate text-[11px]">
                  Scanned B-Form / CRC
                </span>
                <span className="text-[10px] text-emerald-700 font-bold bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200">
                  {childrenList.length} Child(ren) Found
                </span>
              </div>
            </div>

            {/* Father's Info */}
            <div className="bg-white p-2 rounded-xl border border-slate-200 flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center shrink-0">
                <ShieldCheck size={16} />
              </div>
              <div className="truncate">
                <span className="text-[10px] text-slate-500 font-semibold block">Father's Information (والد):</span>
                <div className="font-bold text-slate-900 truncate text-[11px]">
                  {scanData.fatherName || 'Father Name Detected'}
                </div>
                <div className="font-mono text-[10.5px] font-black text-blue-900">
                  {scanData.fatherCnic || '—'}
                </div>
              </div>
            </div>

            {/* Mother / Family ID */}
            <div className="bg-white p-2 rounded-xl border border-slate-200 flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-700 flex items-center justify-center shrink-0">
                <Users size={16} />
              </div>
              <div className="truncate">
                <span className="text-[10px] text-slate-500 font-semibold block">Family / Mother CNIC:</span>
                <div className="font-bold text-slate-900 truncate text-[11px]">
                  {scanData.motherName || 'Mother / Family Head'}
                </div>
                <div className="font-mono text-[10.5px] font-black text-purple-900">
                  {scanData.motherCnic || '—'}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Main Content (Split: Left = Children List, Right = Preview & Target) */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-5 grid grid-cols-1 md:grid-cols-12 gap-4">
          {/* Left Column: Children List from B-Form (7 cols) */}
          <div className="md:col-span-7 space-y-3">
            <div className="flex items-center justify-between">
              <label className="font-extrabold text-slate-900 text-xs flex items-center gap-1.5">
                <Baby size={16} className="text-emerald-700" />
                <span>Select Registered Child (اندراج ٿيل ٻار چونڊيو):</span>
              </label>
              <button
                type="button"
                onClick={handleAddCustomChild}
                className="text-[11px] font-bold text-emerald-700 hover:text-emerald-900 flex items-center gap-1 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200 cursor-pointer transition-colors"
              >
                <Plus size={12} /> Add Child Manually
              </button>
            </div>

            {/* Scrollable Children Cards */}
            <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
              {childrenList.map((child, idx) => {
                const isSelected = selectedChildIndex === idx;
                const matchedStd = findMatchingStudent(child);

                return (
                  <div
                    key={idx}
                    onClick={() => setSelectedChildIndex(idx)}
                    className={`p-3 rounded-2xl border-2 transition-all cursor-pointer relative ${
                      isSelected
                        ? 'bg-emerald-50/90 border-emerald-600 shadow-md ring-2 ring-emerald-500/20'
                        : 'bg-white border-slate-200 hover:border-slate-300 hover:bg-slate-50/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-3">
                        {/* Serial Circle */}
                        <div className={`w-8 h-8 rounded-xl font-black text-xs flex items-center justify-center shrink-0 ${
                          isSelected
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'bg-slate-100 text-slate-700 border border-slate-300'
                        }`}>
                          #{child.serial || idx + 1}
                        </div>

                        {/* Child Details */}
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={child.childName}
                              onChange={(e) => updateChildField(idx, 'childName', e.target.value)}
                              onClick={(e) => e.stopPropagation()}
                              className={`font-black text-sm bg-transparent border-b border-dashed focus:border-emerald-600 focus:bg-white px-1 py-0.5 rounded outline-hidden ${
                                isSelected ? 'text-emerald-950 border-emerald-300' : 'text-slate-800 border-slate-300'
                              }`}
                              placeholder="Child Name"
                            />
                            {child.gender && (
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                                child.gender === 'Female'
                                  ? 'bg-rose-100 text-rose-800'
                                  : 'bg-blue-100 text-blue-800'
                              }`}>
                                {child.gender}
                              </span>
                            )}
                          </div>

                          {/* 13-Digit B-Form Number Input */}
                          <div className="flex items-center gap-1.5">
                            <CreditCard size={13} className="text-slate-400 shrink-0" />
                            <input
                              type="text"
                              value={child.idNumber}
                              onChange={(e) => updateChildField(idx, 'idNumber', e.target.value)}
                              onClick={(e) => e.stopPropagation()}
                              maxLength={15}
                              className={`font-mono font-black text-xs tracking-wider bg-transparent border-b border-dashed focus:border-emerald-600 focus:bg-white px-1 py-0.5 rounded outline-hidden ${
                                isSelected ? 'text-emerald-900 border-emerald-400' : 'text-slate-700 border-slate-300'
                              }`}
                              placeholder="41303-XXXXXXX-X"
                            />
                          </div>

                          {/* DOB if available */}
                          {child.dob && (
                            <div className="flex items-center gap-1 text-[11px] text-slate-500 font-medium">
                              <Calendar size={11} className="text-slate-400" />
                              <span>DOB: <strong>{child.dob}</strong></span>
                            </div>
                          )}

                          {/* Matching Enrolled Student Badge */}
                          {matchedStd && (
                            <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 border border-indigo-200 text-indigo-900 text-[10px] font-bold mt-1">
                              <User size={10} className="text-indigo-600" />
                              <span>Matched: {matchedStd.name} ({matchedStd.currentClass}, GR #{matchedStd.grNo})</span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Selection Radio / Badge */}
                      <div className="shrink-0 flex items-center">
                        <div className={`w-6 h-6 rounded-full flex items-center justify-center ${
                          isSelected ? 'bg-emerald-600 text-white' : 'border-2 border-slate-300 bg-white'
                        }`}>
                          {isSelected && <Check size={14} className="stroke-[3]" />}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Note box */}
            <div className="bg-amber-50/90 border border-amber-200 rounded-xl p-2.5 text-[11px] text-amber-900 flex items-start gap-2">
              <AlertCircle size={14} className="text-amber-700 shrink-0 mt-0.5" />
              <div>
                <strong>B-Form Rule:</strong> A NADRA B-Form contains individual registration numbers for all children. Selecting a child guarantees their specific identity number is saved to their school profile.
              </div>
            </div>
          </div>

          {/* Right Column: Target Student & Fields Auto-Population Controls (5 cols) */}
          <div className="md:col-span-5 bg-slate-50 p-4 rounded-2xl border border-slate-200 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              {/* Target Student Selector */}
              <div>
                <label className="block text-xs font-extrabold text-slate-800 mb-1">
                  Target Student Profile / شاگرد چونڊيو:
                </label>
                <select
                  value={targetStudentId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setTargetStudentId(nextId);
                    const matched = students.find(s => s.id === nextId);
                    if (matched?.guardianPhone && !guardianPhone.trim()) {
                      setGuardianPhone(matched.guardianPhone);
                    }
                  }}
                  className="w-full px-3 py-2 text-base sm:text-xs rounded-xl border border-slate-300 bg-white font-semibold text-slate-800 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-hidden"
                >
                  <option value="">Apply to Current Open Form / Active Student</option>
                  {students.map(st => (
                    <option key={st.id} value={st.id}>
                      {st.name} s/o {st.fatherName} ({st.currentClass} - GR #{st.grNo})
                    </option>
                  ))}
                </select>
              </div>

              {/* Parents Mobile Number Input */}
              <div>
                <label className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800 mb-1">
                  <Phone size={12} className="text-emerald-600" />
                  <span>Parents Mobile No (والدين جو موبائل نمبر):</span>
                </label>
                <input
                  type="tel"
                  inputMode="tel"
                  value={guardianPhone}
                  onChange={(e) => setGuardianPhone(e.target.value)}
                  placeholder="03XX-XXXXXXX"
                  className="w-full px-3 py-2 text-base sm:text-xs font-mono font-bold rounded-xl border border-slate-300 bg-white text-slate-900 focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 outline-hidden"
                />
              </div>

              {/* Selected Child Details Summary */}
              {selectedChild && (
                <div className="bg-white p-3 rounded-xl border border-emerald-200 space-y-1.5 shadow-2xs">
                  <div className="flex items-center justify-between text-[11px] font-bold text-emerald-950 border-b border-emerald-100 pb-1">
                    <span>Child Selected for Population:</span>
                    <span className="font-mono bg-emerald-100 text-emerald-800 px-1.5 py-0.2 rounded text-[10px]">
                      Child #{selectedChild.serial}
                    </span>
                  </div>
                  <div className="text-xs">
                    <div className="font-bold text-slate-900">{selectedChild.childName}</div>
                    <div className="font-mono font-black text-emerald-700 text-xs">{selectedChild.idNumber}</div>
                    {selectedChild.gender && (
                      <div className="text-[11px] text-slate-600">Gender: {selectedChild.gender}</div>
                    )}
                  </div>
                </div>
              )}

              {/* Checkboxes for Which Fields to Populate */}
              <div>
                <label className="block text-xs font-extrabold text-slate-800 mb-1.5">
                  Fields to Auto-Populate (فارم ۾ ڇا ڀرجي):
                </label>
                <div className="space-y-1.5 text-xs bg-white p-2.5 rounded-xl border border-slate-200">
                  <label className="flex items-center gap-2 cursor-pointer font-bold text-emerald-900">
                    <input
                      type="checkbox"
                      checked={fieldsToPopulate.bFormNo}
                      onChange={(e) => setFieldsToPopulate({ ...fieldsToPopulate, bFormNo: e.target.checked })}
                      className="rounded text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>B-Form / Identity Number ({selectedChild?.idNumber || '—'})</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                    <input
                      type="checkbox"
                      checked={fieldsToPopulate.name}
                      onChange={(e) => setFieldsToPopulate({ ...fieldsToPopulate, name: e.target.checked })}
                      className="rounded text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>Child Name ({selectedChild?.childName || '—'})</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                    <input
                      type="checkbox"
                      checked={fieldsToPopulate.fatherName}
                      onChange={(e) => setFieldsToPopulate({ ...fieldsToPopulate, fatherName: e.target.checked })}
                      className="rounded text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>Father Name ({scanData.fatherName || '—'})</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                    <input
                      type="checkbox"
                      checked={fieldsToPopulate.fatherCnic}
                      onChange={(e) => setFieldsToPopulate({ ...fieldsToPopulate, fatherCnic: e.target.checked })}
                      className="rounded text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>Father CNIC ({scanData.fatherCnic || '—'})</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                    <input
                      type="checkbox"
                      checked={fieldsToPopulate.guardianPhone}
                      onChange={(e) => setFieldsToPopulate({ ...fieldsToPopulate, guardianPhone: e.target.checked })}
                      className="rounded text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>Parents Mobile ({guardianPhone.trim() || '—'})</span>
                  </label>

                  {selectedChild?.dob && (
                    <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                      <input
                        type="checkbox"
                        checked={fieldsToPopulate.dob}
                        onChange={(e) => setFieldsToPopulate({ ...fieldsToPopulate, dob: e.target.checked })}
                        className="rounded text-emerald-600 focus:ring-emerald-500"
                      />
                      <span>Date of Birth ({selectedChild.dob})</span>
                    </label>
                  )}

                  <label className="flex items-center gap-2 cursor-pointer text-slate-700">
                    <input
                      type="checkbox"
                      checked={fieldsToPopulate.documentImage}
                      onChange={(e) => setFieldsToPopulate({ ...fieldsToPopulate, documentImage: e.target.checked })}
                      className="rounded text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>Attach Scanned B-Form Image Document</span>
                  </label>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="pt-2 border-t border-slate-200 space-y-2">
              <button
                type="button"
                onClick={handleApply}
                className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-bold text-xs shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <CheckCircle2 size={16} />
                <span>Populate Student Details (تفصيل ڀريو)</span>
              </button>

              <button
                type="button"
                onClick={onClose}
                className="w-full py-2 px-3 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-100 font-bold text-xs transition-colors cursor-pointer text-center"
              >
                Cancel / منسوخ ڪريو
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Expanded Document Zoom Lightbox */}
      {previewImageZoom && (
        <div
          className="fixed inset-0 z-[60] bg-black/90 flex flex-col items-center justify-center p-4 backdrop-blur-md"
          onClick={() => setPreviewImageZoom(false)}
        >
          <div className="absolute top-4 right-4 flex items-center gap-2">
            <button
              onClick={() => setPreviewImageZoom(false)}
              className="px-3 py-1.5 bg-white/20 hover:bg-white/30 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer flex items-center gap-1"
            >
              <X size={16} /> Close Preview
            </button>
          </div>
          <div className="max-w-5xl max-h-[85vh] overflow-auto rounded-xl shadow-2xl p-2 bg-slate-900 border border-slate-700">
            <img
              src={scanData.imageUrl}
              alt="High-Res B-Form Document"
              className="max-h-[80vh] w-auto object-contain mx-auto rounded"
            />
          </div>
          <p className="text-white/70 text-xs mt-2">Click anywhere to close full preview</p>
        </div>
      )}
    </div>
  );
};
