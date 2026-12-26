import React, { useState, useRef, useEffect } from 'react';
import {
  Camera,
  Upload,
  X,
  Trash2,
  Check,
  Search,
  Image as ImageIcon,
  Loader2,
  Sparkles,
  UserCheck,
  Zap,
  RotateCcw,
  Sliders,
  Users,
  CheckCircle2,
  Download,
  AlertCircle,
  SunMedium,
  Contrast,
  Wand2,
  Maximize2,
  Smartphone,
  Cpu,
  FileText,
  CreditCard,
  ScanLine,
  Eye,
  RefreshCw,
  FileCheck,
  UserPlus,
  Baby,
  ShieldCheck,
  WifiOff,
  Wifi,
  RotateCw,
  Phone
} from 'lucide-react';
import { Student, StudentClass } from '../types';
import { ALL_CLASSES } from '../lib/utils';
import {
  removeBackgroundFastMobile,
  removeBackgroundSafeAI,
  compositeOverBackground,
  downscaleImage
} from '../utils/photoProcessor';
import { savePermanentStudentMedia } from '../lib/indexedDBStorage';
import {
  runOfflineDocScan,
  rotateImageDataUrl,
  formatNadra13,
  DetectedChildInfo,
  DocScanResult
} from '../utils/offlineDocScanner';
import { BFormChildSelectionModal, BFormScanData } from '../components/BFormChildSelectionModal';
import { BulkProfileUpdater } from '../components/BulkProfileUpdater';

interface PhotoStudioViewProps {
  students: Student[];
  onSaveStudents: (students: Student[]) => void;
}

export type StudioDocType = 'photo' | 'bForm' | 'fatherCnic' | 'bulkUpdate';

export interface PhotoItem {
  id: string;
  category: StudioDocType;
  originalFile?: File;
  originalPreview: string;
  transparentCutoutUrl: string | null; // Cached transparent cutout
  processedUrl: string | null; // Composite photo displayed
  status: 'pending' | 'processing' | 'done' | 'error';
  progressPercent?: number;
  progressStep?: string;
  selectedStudentId: string;
  selectedStudentIds?: string[]; // Multiple students (siblings) for B-Form / Father CNIC
  childIdAssignments?: Record<string, string>; // Maps studentId -> specific child bFormNo
  searchQuery: string;
  extractedIdNumber?: string;
  allDetectedIds?: string[]; // Multiple 13-digit numbers detected on document
  detectedChildren?: DetectedChildInfo[]; // Children detected in B-Form table
  fatherName?: string;
  fatherCnic?: string;
  motherCnic?: string;
  guardianPhone?: string;
  scanSource?: 'ai_cloud' | 'offline_ocr';
  isExtractingId?: boolean;
  bgColor: string; // '#ffffff' default
  includeGrBadge: boolean;
  tolerance: number; // 42 default
  feathering: number; // 2 default
  brightness: number; // 100 default
  contrast: number; // 100 default
  showStudioSliders?: boolean;
}

const BG_COLOR_PRESETS = [
  { name: 'Pure White (سرڪاري وائيٽ)', value: '#ffffff', border: 'border-slate-300' },
  { name: 'Light Sky (هلڪو نيرو)', value: '#e0f2fe', border: 'border-sky-300' },
  { name: 'Passport Blue (پاسپورٽ بليو)', value: '#0055a4', border: 'border-blue-600' },
  { name: 'Off White', value: '#f8fafc', border: 'border-slate-200' },
  { name: 'Studio Gray', value: '#e2e8f0', border: 'border-slate-400' },
  { name: 'Deep Crimson', value: '#991b1b', border: 'border-red-700' }
];

export const PhotoStudioView: React.FC<PhotoStudioViewProps> = ({
  students,
  onSaveStudents
}) => {
  const [activeStudioMode, setActiveStudioMode] = useState<StudioDocType>('photo');
  const [photos, setPhotos] = useState<PhotoItem[]>([]);
  const [engineMode, setEngineMode] = useState<'mobile_fast' | 'deep_ai'>('deep_ai');
  const [isProcessingBatch, setIsProcessingBatch] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number } | null>(null);
  const [globalBgColor, setGlobalBgColor] = useState('#ffffff');
  const [globalIncludeGrBadge, setGlobalIncludeGrBadge] = useState(true);
  const [classFilter, setClassFilter] = useState<StudentClass | 'All'>('All');
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<'user' | 'environment'>('user');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [activeChildModalPhotoId, setActiveChildModalPhotoId] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const nativeCameraInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Show temporary toast message
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 3500);
  };

  // Auto 13-Digit Pakistani CNIC / B-Form Child List Extraction using Fast AI & 100% Offline OCR
  const extractIdFromPhotoItem = async (
    photoId: string,
    customImage?: string,
    mode?: StudioDocType,
    forceOffline: boolean = false
  ) => {
    const item = photos.find(p => p.id === photoId);
    const targetMode = mode || item?.category || activeStudioMode;
    const imageUrl = customImage || item?.originalPreview;
    if (!imageUrl) return;

    setPhotos(prev => prev.map(p => p.id === photoId ? { ...p, isExtractingId: true } : p));
    showToast(
      forceOffline || !navigator.onLine
        ? `⚡ Fast Offline Scanning ${targetMode === 'bForm' ? 'B-Form Child List' : 'CNIC'}...`
        : `Scanning ${targetMode === 'bForm' ? 'B-Form Child List' : 'CNIC'} for 13-digit numbers...`
    );

    const docTypeParam = targetMode === 'bForm' ? 'B_FORM' : 'CNIC';
    let detectedNumber = '';
    let allDetected: string[] = [];
    let childrenList: DetectedChildInfo[] = [];
    let detectedFatherCnic = '';
    let detectedMotherCnic = '';
    let source: 'ai_cloud' | 'offline_ocr' = 'ai_cloud';

    const runOfflineFallback = async () => {
      try {
        const offResult = await runOfflineDocScan(imageUrl, targetMode);
        if (offResult.children && offResult.children.length > 0) {
          childrenList = offResult.children;
        }
        if (offResult.fatherCnic) detectedFatherCnic = offResult.fatherCnic;
        if (offResult.motherCnic) detectedMotherCnic = offResult.motherCnic;
        if (offResult.allDetectedIds && offResult.allDetectedIds.length > 0) {
          allDetected = offResult.allDetectedIds;
        }
        detectedNumber = offResult.primaryId || (allDetected.length > 0 ? allDetected[0] : '');
        source = 'offline_ocr';
      } catch (err) {
        console.warn('Offline OCR error:', err);
      }
    };

    if (!forceOffline && navigator.onLine) {
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 12000); // 12s timeout for reliable response

        const res = await fetch('/api/extract-id-document', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            imageBase64: imageUrl,
            documentType: docTypeParam
          })
        });
        clearTimeout(timeoutId);

        if (res.ok) {
          const data = await res.json();
          if (data.idNumber) detectedNumber = data.idNumber;
          if (Array.isArray(data.children) && data.children.length > 0) {
            childrenList = data.children;
            // Ensure first child ID is selected in B-Form mode (not parent CNIC)
            if (targetMode === 'bForm') {
              detectedNumber = data.children[0].idNumber;
            }
          }
          if (data.fatherCnic) detectedFatherCnic = data.fatherCnic;
          if (data.motherCnic) detectedMotherCnic = data.motherCnic;
          if (Array.isArray(data.allDetectedIds) && data.allDetectedIds.length > 0) {
            allDetected = data.allDetectedIds;
          }
          source = 'ai_cloud';

          // If cloud returned no IDs at all, run instant multi-orientation offline OCR fallback
          if (!detectedNumber && allDetected.length === 0 && childrenList.length === 0) {
            await runOfflineFallback();
          }
        } else {
          await runOfflineFallback();
        }
      } catch (e) {
        console.warn('Backend fetch error or timeout, switching to instant offline OCR...', e);
        await runOfflineFallback();
      }
    } else {
      // Direct offline execution
      await runOfflineFallback();
    }

    if (!detectedNumber && allDetected.length > 0) {
      detectedNumber = allDetected[0];
    }

    // Auto-match child to selected student name if available
    let autoAssignedMap: Record<string, string> = item?.childIdAssignments || {};
    const selectedStd = students.find(s => s.id === item?.selectedStudentId);
    if (selectedStd && childrenList.length > 0) {
      const stdNameLower = selectedStd.name.toLowerCase().trim();
      const matchedChild = childrenList.find(c => {
        const cName = c.childName.toLowerCase().trim();
        return cName.includes(stdNameLower) || stdNameLower.includes(cName);
      });
      if (matchedChild) {
        detectedNumber = matchedChild.idNumber;
        autoAssignedMap = { ...autoAssignedMap, [selectedStd.id]: matchedChild.idNumber };
      }
    }

    setPhotos(prev => prev.map(p => {
      if (p.id !== photoId) return p;
      return {
        ...p,
        isExtractingId: false,
        extractedIdNumber: detectedNumber || p.extractedIdNumber || '',
        allDetectedIds: allDetected.length > 0 ? allDetected : p.allDetectedIds || [],
        detectedChildren: childrenList.length > 0 ? childrenList : (p.detectedChildren || []),
        fatherCnic: detectedFatherCnic || p.fatherCnic || '',
        motherCnic: detectedMotherCnic || p.motherCnic || '',
        childIdAssignments: autoAssignedMap,
        scanSource: source
      };
    }));

    const isOfflineScan = (source as string) === 'offline_ocr';

    if (targetMode === 'bForm') {
      if (childrenList.length > 0) {
        showToast(`✓ Fetched ${childrenList.length} Child ID(s) from B-Form list! (${isOfflineScan ? 'Offline' : 'AI'})`);
      } else if (detectedNumber) {
        showToast(`✓ Detected B-Form No: ${detectedNumber} (${isOfflineScan ? 'Offline' : 'AI'})`);
      } else {
        showToast('⚠️ No 13-digit child number detected. You can enter manually or retry scan.');
      }
    } else {
      if (detectedNumber) {
        showToast(`✓ Detected CNIC: ${detectedNumber} (${isOfflineScan ? 'Offline' : 'AI'})`);
      } else {
        showToast('⚠️ No 13-digit number detected. Try Rotate 90° or ensure the 13-digit CNIC number is clearly visible.');
      }
    }
  };

  // Handle child selection from BFormChildSelectionModal
  const handleChildModalSelection = (selected: {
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
  }) => {
    if (!activeChildModalPhotoId) return;
    const activePhoto = photos.find(p => p.id === activeChildModalPhotoId);
    const targetStdId = selected.targetStudentId || activePhoto?.selectedStudentId;
    const modalPhone = (selected.guardianPhone || activePhoto?.guardianPhone || '').trim();

    setPhotos(prev =>
      prev.map(p => {
        if (p.id !== activeChildModalPhotoId) return p;
        const updatedMap = targetStdId
          ? { ...(p.childIdAssignments || {}), [targetStdId]: selected.child.idNumber }
          : p.childIdAssignments;
        return {
          ...p,
          extractedIdNumber: selected.child.idNumber,
          selectedStudentId: targetStdId || p.selectedStudentId,
          fatherName: selected.fatherName || p.fatherName,
          fatherCnic: selected.fatherCnic || p.fatherCnic,
          motherCnic: selected.motherCnic || p.motherCnic,
          guardianPhone: modalPhone || p.guardianPhone,
          childIdAssignments: updatedMap
        };
      })
    );

    if (targetStdId) {
      const targetStudent = students.find(s => s.id === targetStdId);
      if (targetStudent) {
        const updatedStd: Student = {
          ...targetStudent,
          bFormNo: selected.selectedFields.bFormNo ? selected.child.idNumber : targetStudent.bFormNo,
          name: selected.selectedFields.name && selected.child.childName ? selected.child.childName : targetStudent.name,
          fatherName: selected.selectedFields.fatherName && selected.fatherName ? selected.fatherName : targetStudent.fatherName,
          fatherCnic: selected.selectedFields.fatherCnic && selected.fatherCnic ? selected.fatherCnic : targetStudent.fatherCnic,
          guardianPhone: selected.selectedFields.guardianPhone && modalPhone ? modalPhone : targetStudent.guardianPhone,
          dob: selected.selectedFields.dob && selected.child.dob ? selected.child.dob : targetStudent.dob,
          gender: selected.selectedFields.gender && selected.child.gender ? (selected.child.gender as any) : targetStudent.gender,
          bFormUrl: selected.selectedFields.documentImage ? selected.imageUrl : targetStudent.bFormUrl
        };

        savePermanentStudentMedia({
          studentId: updatedStd.id,
          photoUrl: updatedStd.photoUrl,
          bFormUrl: updatedStd.bFormUrl,
          parentCnicUrl: updatedStd.parentCnicUrl,
          bFormNo: updatedStd.bFormNo,
          fatherCnic: updatedStd.fatherCnic,
          guardianPhone: updatedStd.guardianPhone,
          updatedAt: new Date().toISOString()
        }).catch(console.warn);

        const updatedAll = students.map(s => s.id === targetStdId ? updatedStd : s);
        onSaveStudents(updatedAll);

        showToast(`✓ Applied B-Form details${modalPhone ? ` & Mobile (${modalPhone})` : ''} for "${selected.child.childName}" to student profile!`);
      }
    } else {
      showToast(`✓ Selected Child: ${selected.child.childName} (${selected.child.idNumber})`);
    }

    setActiveChildModalPhotoId(null);
  };

  // Upload Photos from device with instant async downscaling
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const filesArray: File[] = Array.from(e.target.files);
      const isDoc = activeStudioMode !== 'photo';
      showToast(`Loading & optimizing ${filesArray.length} ${isDoc ? 'document(s)' : 'photo(s)'}...`);

      const newItems: PhotoItem[] = [];
      for (const file of filesArray) {
        try {
          // Documents (CNIC / B-Form) keep up to 2200px in both horizontal & vertical orientations
          const maxW = isDoc ? 2200 : 360;
          const maxH = isDoc ? 2200 : 480;
          const downscaled = await downscaleImage(file, maxW, maxH);
          const itemId = `item-${Date.now()}-${Math.random().toString(36).substring(5)}`;
          newItems.push({
            id: itemId,
            category: activeStudioMode,
            originalFile: file,
            originalPreview: downscaled.dataUrl,
            transparentCutoutUrl: null,
            processedUrl: null,
            status: 'pending',
            selectedStudentId: '',
            selectedStudentIds: [],
            searchQuery: '',
            extractedIdNumber: '',
            allDetectedIds: [],
            isExtractingId: false,
            bgColor: globalBgColor,
            includeGrBadge: globalIncludeGrBadge,
            tolerance: 44,
            feathering: 2,
            brightness: 100,
            contrast: 100,
            showStudioSliders: false
          });
        } catch (err) {
          console.error('Failed to downscale image:', err);
        }
      }

      setPhotos(prev => [...newItems, ...prev]);
      showToast(`${newItems.length} item(s) ready in workspace.`);

      // If document mode, auto trigger OCR extraction!
      if (isDoc) {
        newItems.forEach(item => {
          extractIdFromPhotoItem(item.id, item.originalPreview, activeStudioMode);
        });
      }
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // -------------------------------------------------------------
  // NON-BLOCKING BACKGROUND REMOVAL (Zero-Lag Mobile & Safe Deep AI)
  // -------------------------------------------------------------
  const processBackgroundRemoval = async (
    photoId: string,
    optionsOverride?: {
      bgColor?: string;
      tolerance?: number;
      feathering?: number;
      brightness?: number;
      contrast?: number;
    }
  ) => {
    const targetPhoto = photos.find(p => p.id === photoId);
    if (!targetPhoto) return;

    setPhotos(prev =>
      prev.map(p =>
        p.id === photoId
          ? {
              ...p,
              status: 'processing',
              progressPercent: 20,
              progressStep: engineMode === 'mobile_fast' ? '⚡ Fast Mobile Matting...' : '🧠 AI Segmenting...'
            }
          : p
      )
    );

    const chosenBgColor = optionsOverride?.bgColor || targetPhoto.bgColor || globalBgColor;
    const tolerance = optionsOverride?.tolerance ?? targetPhoto.tolerance;
    const feathering = optionsOverride?.feathering ?? targetPhoto.feathering;
    const brightness = optionsOverride?.brightness ?? targetPhoto.brightness;
    const contrast = optionsOverride?.contrast ?? targetPhoto.contrast;

    try {
      let result;
      if (engineMode === 'deep_ai') {
        result = await removeBackgroundSafeAI(targetPhoto.originalPreview, {
          bgColor: chosenBgColor,
          brightness,
          contrast,
          onProgress: (percent, step) => {
            setPhotos(prev =>
              prev.map(p =>
                p.id === photoId ? { ...p, progressPercent: percent, progressStep: step } : p
              )
            );
          }
        });
      } else {
        // Ultra-Fast Mobile Engine
        result = await removeBackgroundFastMobile(targetPhoto.originalPreview, {
          bgColor: chosenBgColor,
          tolerance,
          feathering,
          brightness,
          contrast,
          onProgress: (percent, step) => {
            setPhotos(prev =>
              prev.map(p =>
                p.id === photoId ? { ...p, progressPercent: percent, progressStep: step } : p
              )
            );
          }
        });
      }

      setPhotos(prev =>
        prev.map(p =>
          p.id === photoId
            ? {
                ...p,
                transparentCutoutUrl: result.transparentCutoutUrl,
                processedUrl: result.compositeDataUrl,
                bgColor: chosenBgColor,
                tolerance,
                feathering,
                brightness,
                contrast,
                status: 'done',
                progressPercent: 100,
                progressStep: 'Finished'
              }
            : p
        )
      );

      showToast(`✓ Background updated cleanly (${result.executionTimeMs ? result.executionTimeMs + 'ms' : 'Ready'})!`);
    } catch (err) {
      console.error('Background processing error:', err);
      setPhotos(prev =>
        prev.map(p => (p.id === photoId ? { ...p, status: 'error', progressStep: 'Failed to process' } : p))
      );
      showToast('Could not process photo background.');
    }
  };

  // -------------------------------------------------------------
  // RECOLOR BACKGROUND OR APPLY LIGHTING ADJUSTMENTS INSTANTLY (1ms)
  // -------------------------------------------------------------
  const updateStudioSettings = async (
    photoId: string,
    updates: {
      bgColor?: string;
      tolerance?: number;
      feathering?: number;
      brightness?: number;
      contrast?: number;
    }
  ) => {
    const targetPhoto = photos.find(p => p.id === photoId);
    if (!targetPhoto) return;

    const newBgColor = updates.bgColor ?? targetPhoto.bgColor;
    const newTolerance = updates.tolerance ?? targetPhoto.tolerance;
    const newFeathering = updates.feathering ?? targetPhoto.feathering;
    const newBrightness = updates.brightness ?? targetPhoto.brightness;
    const newContrast = updates.contrast ?? targetPhoto.contrast;

    // Update state immediately
    setPhotos(prev =>
      prev.map(p =>
        p.id === photoId
          ? {
              ...p,
              bgColor: newBgColor,
              tolerance: newTolerance,
              feathering: newFeathering,
              brightness: newBrightness,
              contrast: newContrast
            }
          : p
      )
    );

    // If we only changed color/brightness/contrast and already have a cutout, recomposite in 1ms!
    const isToleranceOrFeatherChanged =
      updates.tolerance !== undefined || updates.feathering !== undefined;

    if (targetPhoto.transparentCutoutUrl && !isToleranceOrFeatherChanged) {
      try {
        const newComposite = await compositeOverBackground(targetPhoto.transparentCutoutUrl, {
          bgColor: newBgColor,
          brightness: newBrightness,
          contrast: newContrast
        });

        setPhotos(prev =>
          prev.map(p => (p.id === photoId ? { ...p, processedUrl: newComposite } : p))
        );
      } catch (err) {
        console.error('Failed to recomposite:', err);
      }
    } else {
      // Re-run fast mobile segmentation with new tolerance/parameters
      processBackgroundRemoval(photoId, {
        bgColor: newBgColor,
        tolerance: newTolerance,
        feathering: newFeathering,
        brightness: newBrightness,
        contrast: newContrast
      });
    }
  };

  // Revert photo back to original state
  const revertToOriginal = (photoId: string) => {
    setPhotos(prev =>
      prev.map(p =>
        p.id === photoId
          ? {
              ...p,
              transparentCutoutUrl: null,
              processedUrl: null,
              status: 'pending',
              brightness: 100,
              contrast: 100,
              tolerance: 44,
              feathering: 2
            }
          : p
      )
    );
    showToast('Reverted to original photo.');
  };

  // Batch process all photos with Clean Background
  const handleBatchBackground = async () => {
    if (photos.length === 0 || isProcessingBatch) return;

    setIsProcessingBatch(true);
    setBatchProgress({ current: 0, total: photos.length });

    for (let i = 0; i < photos.length; i++) {
      const p = photos[i];
      setBatchProgress({ current: i + 1, total: photos.length });
      await processBackgroundRemoval(p.id, { bgColor: globalBgColor });
    }

    setIsProcessingBatch(false);
    setBatchProgress(null);
    showToast(`✓ All ${photos.length} photos converted to studio white background!`);
  };

  // Remove photo card
  const removePhoto = (id: string) => {
    setPhotos(prev => prev.filter(p => p.id !== id));
  };

  // Rotate document preview 90° clockwise
  const rotateDocumentPhoto = async (photoId: string) => {
    const target = photos.find(p => p.id === photoId);
    if (!target) return;
    try {
      const rotated = await rotateImageDataUrl(target.originalPreview, 90);
      setPhotos(prev => prev.map(p => (p.id === photoId ? { ...p, originalPreview: rotated } : p)));
      showToast('↻ Document rotated 90°');
    } catch (err) {
      console.warn('Failed to rotate image:', err);
    }
  };

  // Update photo search query
  const updateSearchQuery = (id: string, query: string) => {
    setPhotos(prev => prev.map(p => (p.id === id ? { ...p, searchQuery: query } : p)));
  };

  // Select student for photo (single or primary)
  const selectStudent = (photoId: string, studentId: string) => {
    const picked = students.find(s => s.id === studentId);
    setPhotos(prev =>
      prev.map(p => {
        if (p.id !== photoId) return p;
        const nextPhone = p.guardianPhone && p.guardianPhone.trim()
          ? p.guardianPhone
          : (picked?.guardianPhone || '');
        return {
          ...p,
          selectedStudentId: studentId,
          selectedStudentIds: studentId ? [studentId] : [],
          guardianPhone: studentId ? nextPhone : p.guardianPhone,
          searchQuery: ''
        };
      })
    );
  };

  // Toggle student selection for multi-student documents (CNIC / B-Form)
  const toggleStudentSelection = (photoId: string, studentId: string) => {
    const picked = students.find(s => s.id === studentId);
    setPhotos(prev =>
      prev.map(p => {
        if (p.id !== photoId) return p;
        const currentList = p.selectedStudentIds && p.selectedStudentIds.length > 0
          ? p.selectedStudentIds
          : p.selectedStudentId ? [p.selectedStudentId] : [];
        const exists = currentList.includes(studentId);
        const nextList = exists
          ? currentList.filter(id => id !== studentId)
          : [...currentList, studentId];
        const nextPhone = !exists && (!p.guardianPhone || !p.guardianPhone.trim()) && picked?.guardianPhone
          ? picked.guardianPhone
          : p.guardianPhone;
        return {
          ...p,
          selectedStudentIds: nextList,
          selectedStudentId: nextList[0] || '',
          guardianPhone: nextPhone,
          searchQuery: ''
        };
      })
    );
  };

  // Remove single student from document selection
  const removeStudentFromDocument = (photoId: string, studentId: string) => {
    setPhotos(prev =>
      prev.map(p => {
        if (p.id !== photoId) return p;
        const currentList = p.selectedStudentIds && p.selectedStudentIds.length > 0
          ? p.selectedStudentIds
          : p.selectedStudentId ? [p.selectedStudentId] : [];
        const nextList = currentList.filter(id => id !== studentId);
        return {
          ...p,
          selectedStudentIds: nextList,
          selectedStudentId: nextList[0] || ''
        };
      })
    );
  };

  // Auto-find and select all siblings sharing the same father name
  const autoSelectSiblings = (photoId: string, seedStudentId: string) => {
    const seedStudent = students.find(s => s.id === seedStudentId);
    if (!seedStudent || !seedStudent.fatherName) return;

    const normalizedFather = seedStudent.fatherName.trim().toLowerCase();
    const siblingStudents = students.filter(s =>
      s.fatherName && s.fatherName.trim().toLowerCase() === normalizedFather
    );

    const siblingIds = siblingStudents.map(s => s.id);

    setPhotos(prev =>
      prev.map(p => {
        if (p.id !== photoId) return p;
        const current = p.selectedStudentIds && p.selectedStudentIds.length > 0
          ? p.selectedStudentIds
          : p.selectedStudentId ? [p.selectedStudentId] : [];
        const merged = Array.from(new Set([...current, ...siblingIds]));
        return {
          ...p,
          selectedStudentIds: merged,
          selectedStudentId: merged[0] || p.selectedStudentId || ''
        };
      })
    );

    showToast(`✓ Auto-selected ${siblingStudents.length} sibling(s) sharing father name "${seedStudent.fatherName}"!`);
  };

  // -------------------------------------------------------------
  // APPLY & SAVE DIRECTLY TO STUDENT PROFILE IN DATABASE / STATE
  // -------------------------------------------------------------
  const applyAndSaveToStudent = (photoId: string) => {
    const photo = photos.find(p => p.id === photoId);
    if (!photo) return;

    const currentCategory = photo.category || activeStudioMode;
    const isDoc = currentCategory !== 'photo';

    // Retrieve all targeted student IDs
    const targetStudentIds = (isDoc && photo.selectedStudentIds && photo.selectedStudentIds.length > 0)
      ? photo.selectedStudentIds
      : photo.selectedStudentId ? [photo.selectedStudentId] : [];

    if (targetStudentIds.length === 0) {
      showToast('⚠️ Please select at least one student first.');
      return;
    }

    const targetStudents = students.filter(s => targetStudentIds.includes(s.id));
    if (targetStudents.length === 0) return;
    const enteredPhone = (photo.guardianPhone || '').trim();

    if (currentCategory === 'bForm') {
      const defaultBFormNum = (photo.extractedIdNumber || '').trim();
      const targetIdSet = new Set(targetStudentIds);

      targetStudents.forEach(st => {
        const studentSpecificBForm = (photo.childIdAssignments?.[st.id] || defaultBFormNum || st.bFormNo || '').trim();
        const fatherCnicToSave = photo.fatherCnic || st.fatherCnic || '';
        const phoneToSave = enteredPhone || st.guardianPhone || '';

        savePermanentStudentMedia({
          studentId: st.id,
          photoUrl: st.photoUrl,
          bFormUrl: photo.originalPreview,
          parentCnicUrl: st.parentCnicUrl,
          bFormNo: studentSpecificBForm,
          fatherCnic: fatherCnicToSave,
          guardianPhone: phoneToSave,
          updatedAt: new Date().toISOString()
        }).catch(console.warn);
      });

      const updatedStudents = students.map(s => {
        if (targetIdSet.has(s.id)) {
          const studentSpecificBForm = (photo.childIdAssignments?.[s.id] || defaultBFormNum || s.bFormNo || '').trim();
          return {
            ...s,
            bFormUrl: photo.originalPreview,
            bFormNo: studentSpecificBForm,
            fatherCnic: photo.fatherCnic || s.fatherCnic,
            guardianPhone: enteredPhone || s.guardianPhone
          };
        }
        return s;
      });

      onSaveStudents(updatedStudents);
      const namesList = targetStudents.map(s => s.name).join(', ');
      showToast(`✓ B-Form${enteredPhone ? ` & Mobile (${enteredPhone})` : ''} permanently saved to ${targetStudents.length} student profile(s): ${namesList}!`);
      return;
    }

    if (currentCategory === 'fatherCnic') {
      const cnicNum = (photo.extractedIdNumber || '').trim();
      const targetIdSet = new Set(targetStudentIds);

      targetStudents.forEach(st => {
        const phoneToSave = enteredPhone || st.guardianPhone || '';
        savePermanentStudentMedia({
          studentId: st.id,
          photoUrl: st.photoUrl,
          bFormUrl: st.bFormUrl,
          parentCnicUrl: photo.originalPreview,
          bFormNo: st.bFormNo,
          fatherCnic: cnicNum || st.fatherCnic,
          guardianPhone: phoneToSave,
          updatedAt: new Date().toISOString()
        }).catch(console.warn);
      });

      const updatedStudents = students.map(s => {
        if (targetIdSet.has(s.id)) {
          return {
            ...s,
            parentCnicUrl: photo.originalPreview,
            fatherCnic: cnicNum || s.fatherCnic,
            guardianPhone: enteredPhone || s.guardianPhone
          };
        }
        return s;
      });

      onSaveStudents(updatedStudents);
      const namesList = targetStudents.map(s => s.name).join(', ');
      showToast(`✓ Father's CNIC ${cnicNum ? `(${cnicNum})` : ''}${enteredPhone ? ` & Mobile (${enteredPhone})` : ''} permanently saved to ${targetStudents.length} student profile(s): ${namesList}!`);
      return;
    }

    // Default: Student passport photo
    const student = targetStudents[0];
    if (!student) return;
    const sourceUrl = photo.processedUrl || photo.originalPreview;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Crisp passport photo dimensions (280 x 360)
      canvas.width = 280;
      canvas.height = 360;

      // Fill background
      ctx.fillStyle = photo.bgColor || '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Draw student photo centered
      const scale = Math.max(canvas.width / img.width, canvas.height / img.height);
      const nw = img.width * scale;
      const nh = img.height * scale;
      const nx = (canvas.width - nw) / 2;
      const ny = (canvas.height - nh) / 2;

      ctx.drawImage(img, nx, ny, nw, nh);

      // Optional Official Bottom Identification Banner (GR & Class)
      if (photo.includeGrBadge) {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
        ctx.fillRect(0, canvas.height - 30, canvas.width, 30);

        ctx.fillStyle = '#fef08a'; // Yellow text
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          `GR-${student.grNo} • ${student.currentClass}`,
          canvas.width / 2,
          canvas.height - 15
        );
      }

      const finalPhotoDataUrl = canvas.toDataURL('image/jpeg', 0.82);
      const phoneToSave = enteredPhone || student.guardianPhone || '';

      // Save directly to IndexedDB permanent vault so it NEVER drops!
      savePermanentStudentMedia({
        studentId: student.id,
        photoUrl: finalPhotoDataUrl,
        bFormUrl: student.bFormUrl,
        parentCnicUrl: student.parentCnicUrl,
        bFormNo: student.bFormNo,
        fatherCnic: student.fatherCnic,
        guardianPhone: phoneToSave,
        updatedAt: new Date().toISOString()
      }).catch(console.warn);

      // Update student profile in main application state & localStorage
      const updatedStudents = students.map(s =>
        s.id === student.id ? { ...s, photoUrl: finalPhotoDataUrl, guardianPhone: phoneToSave } : s
      );

      onSaveStudents(updatedStudents);
      showToast(`✓ Profile photo${enteredPhone ? ` & Mobile (${enteredPhone})` : ''} saved permanently for ${student.name} (GR: ${student.grNo})!`);
    };

    img.src = sourceUrl;
  };

  // Download individual passport photo
  const downloadSinglePhoto = (photo: PhotoItem) => {
    const url = photo.processedUrl || photo.originalPreview;
    const a = document.createElement('a');
    a.href = url;
    a.download = `student-passport-${Date.now()}.jpg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  // -------------------------------------------------------------
  // WEBCAM / MOBILE LIVE CAMERA INTEGRATION
  // -------------------------------------------------------------
  const startCamera = async (facingModeOverride?: 'user' | 'environment') => {
    const targetFacing = facingModeOverride || cameraFacing;
    if (facingModeOverride) {
      setCameraFacing(facingModeOverride);
    }
    setIsCameraActive(true);
    setCameraError(null);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    try {
      const isDocMode = activeStudioMode !== 'photo';
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: isDocMode ? 1600 : 640 },
          height: { ideal: isDocMode ? 1200 : 480 },
          facingMode: targetFacing
        },
        audio: false
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
      }
    } catch (err: any) {
      console.error('Camera error:', err);
      const isDenied =
        err?.name === 'NotAllowedError' ||
        err?.name === 'PermissionDeniedError' ||
        (err?.message && (err.message.toLowerCase().includes('permission') || err.message.toLowerCase().includes('denied')));
      
      if (isDenied) {
        setCameraError('Camera permission was denied. Tap "📸 Phone Camera" to capture directly or allow camera in browser site settings.');
      } else {
        setCameraError('Unable to access camera. Please check permissions or upload photos from device.');
      }
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    setIsCameraActive(false);
  };

  const captureCameraPhoto = async () => {
    if (!videoRef.current) return;
    const canvas = document.createElement('canvas');
    const isDoc = activeStudioMode !== 'photo';
    canvas.width = isDoc ? 1600 : 360;
    canvas.height = isDoc ? 1200 : 480;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Draw camera frame centered into aspect ratio
    const vw = videoRef.current.videoWidth || 640;
    const vh = videoRef.current.videoHeight || 480;
    const scale = Math.max(canvas.width / vw, canvas.height / vh);
    const sw = vw * scale;
    const sh = vh * scale;
    const sx = (canvas.width - sw) / 2;
    const sy = (canvas.height - sh) / 2;

    ctx.drawImage(videoRef.current, sx, sy, sw, sh);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);

    const newPhotoId = `item-cam-${Date.now()}`;
    const newPhoto: PhotoItem = {
      id: newPhotoId,
      category: activeStudioMode,
      originalPreview: dataUrl,
      transparentCutoutUrl: null,
      processedUrl: null,
      status: 'pending',
      selectedStudentId: '',
      searchQuery: '',
      extractedIdNumber: '',
      isExtractingId: false,
      bgColor: globalBgColor,
      includeGrBadge: globalIncludeGrBadge,
      tolerance: 44,
      feathering: 2,
      brightness: 100,
      contrast: 100,
      showStudioSliders: false
    };

    setPhotos(prev => [newPhoto, ...prev]);
    showToast(`${isDoc ? (activeStudioMode === 'bForm' ? 'B-Form' : 'Father CNIC') : 'Photo'} captured!`);

    if (activeStudioMode === 'photo') {
      setTimeout(() => {
        processBackgroundRemoval(newPhotoId, { bgColor: globalBgColor });
      }, 100);
    } else {
      extractIdFromPhotoItem(newPhotoId, dataUrl, activeStudioMode);
    }
  };

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach(t => t.stop());
      }
    };
  }, []);

  return (
    <div className="space-y-5">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-2xl border border-slate-700 flex items-center gap-3 animate-in fade-in slide-in-from-bottom-5">
          <CheckCircle2 size={18} className="text-emerald-400 shrink-0" />
          <span className="text-xs font-semibold">{toastMessage}</span>
        </div>
      )}

      {/* Primary Studio Mode Switcher: Passport Photos vs B-Form vs Father's CNIC */}
      <div className="bg-white border border-slate-200 p-2 sm:p-2.5 rounded-2xl shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100/90 rounded-xl">
          <button
            onClick={() => setActiveStudioMode('photo')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg font-black text-xs transition-all cursor-pointer ${
              activeStudioMode === 'photo'
                ? 'bg-purple-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/80'
            }`}
          >
            <Camera size={15} />
            <span>📸 Passport Photos (شاگردن جا فوٽو)</span>
          </button>

          <button
            onClick={() => setActiveStudioMode('bForm')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg font-black text-xs transition-all cursor-pointer ${
              activeStudioMode === 'bForm'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/80'
            }`}
          >
            <FileText size={15} />
            <span>📄 Student B-Form (شاگرد جو بي فارم)</span>
          </button>

          <button
            onClick={() => setActiveStudioMode('fatherCnic')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg font-black text-xs transition-all cursor-pointer ${
              activeStudioMode === 'fatherCnic'
                ? 'bg-blue-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/80'
            }`}
          >
            <CreditCard size={15} />
            <span>🪪 Father's CNIC (والد جو سڃاڻپ ڪارڊ)</span>
          </button>

          <button
            onClick={() => setActiveStudioMode('bulkUpdate')}
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg font-black text-xs transition-all cursor-pointer ${
              activeStudioMode === 'bulkUpdate'
                ? 'bg-amber-600 text-white shadow-sm'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/80'
            }`}
          >
            <Users size={15} />
            <span>👥 Bulk Profile & Caste (گڏيل پروفائل ۽ ذات اپڊيٽر)</span>
          </button>
        </div>

        <div className="flex items-center gap-2 px-2 text-xs font-semibold text-slate-500">
          <span className="inline-flex items-center gap-1.5 text-emerald-800 bg-emerald-50 px-3 py-1.5 rounded-lg border border-emerald-200">
            <CheckCircle2 size={14} className="text-emerald-600" />
            <span>Permanent Vault IndexedDB Active</span>
          </span>
        </div>
      </div>

      {/* Render Bulk Profile & Caste Updater if activeStudioMode is 'bulkUpdate' */}
      {activeStudioMode === 'bulkUpdate' ? (
        <BulkProfileUpdater
          students={students}
          onSaveStudents={onSaveStudents}
          onToast={showToast}
        />
      ) : (
        <>
          {/* Top Main Banner & Action Controls */}
      <div className="bg-white border border-slate-200 p-4 sm:p-5 rounded-2xl shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className={`w-11 h-11 rounded-xl flex items-center justify-center font-bold shrink-0 ${
              activeStudioMode === 'photo' ? 'bg-purple-600/10 text-purple-700' :
              activeStudioMode === 'bForm' ? 'bg-emerald-600/10 text-emerald-700' :
              'bg-blue-600/10 text-blue-700'
            }`}>
              {activeStudioMode === 'photo' ? <Zap size={24} /> :
               activeStudioMode === 'bForm' ? <FileText size={24} /> :
               <CreditCard size={24} />}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">
                  {activeStudioMode === 'photo' && 'Mobile-Optimized Student Photo Studio (اسٽوڊيو فوٽو)'}
                  {activeStudioMode === 'bForm' && 'Student B-Form Capture & Auto OCR Studio (شاگرد بي فارم سسٽم)'}
                  {activeStudioMode === 'fatherCnic' && "Father's CNIC Capture & Auto OCR Studio (والد سڃاڻپ ڪارڊ سسٽم)"}
                </h1>
                <span className="bg-emerald-100 text-emerald-800 text-[10px] font-extrabold px-2 py-0.5 rounded-full uppercase tracking-wider flex items-center gap-1">
                  <Smartphone size={11} /> 100% Zero-Lag Mobile Engine
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {activeStudioMode === 'photo' && 'موبائل تي بغير ڪنهن هينگ يا ليگ جي فوري اڇو بيڪ گرائونڊ (Pure White BG) ۽ شاگرد جي پروفائل ۾ محفوظ ڪرڻ.'}
                {activeStudioMode === 'bForm' && 'شاگردن جو بي فارم تصوير محفوظ ڪريو ۽ تصوير مان آٽو 13-ڊجٽ بي فارم نمبر حاصل ڪري پروفائل ڊيٽا اپڊيٽ ڪريو.'}
                {activeStudioMode === 'fatherCnic' && 'والد جو شناختي ڪارڊ تصوير محفوظ ڪريو ۽ تصوير مان آٽو 13-ڊجٽ شناختي ڪارڊ نمبر حاصل ڪري پروفائل اپڊيٽ ڪريو.'}
              </p>
            </div>
          </div>

          {/* Engine Mode Toggle + Action Buttons */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Mode Switcher (only for passport photos) */}
            {activeStudioMode === 'photo' && (
              <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs">
                <button
                  onClick={() => setEngineMode('mobile_fast')}
                  className={`px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 transition-all cursor-pointer ${
                    engineMode === 'mobile_fast'
                      ? 'bg-white text-purple-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                  title="Fastest local processing - never hangs mobile"
                >
                  <Zap size={13} className="text-amber-500" />
                  <span>Fast Mobile (فاسٽ)</span>
                </button>
                <button
                  onClick={() => setEngineMode('deep_ai')}
                  className={`px-2.5 py-1 rounded-lg font-bold flex items-center gap-1 transition-all cursor-pointer ${
                    engineMode === 'deep_ai'
                      ? 'bg-white text-purple-700 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                  title="Neural vision segmentation (for PC or high-speed Wi-Fi)"
                >
                  <Cpu size={13} className="text-blue-500" />
                  <span>Deep AI</span>
                </button>
              </div>
            )}

            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileUpload}
              multiple
              accept="image/*"
              className="hidden"
            />
            <input
              type="file"
              ref={nativeCameraInputRef}
              onChange={handleFileUpload}
              accept="image/*"
              capture="user"
              className="hidden"
            />
            <button
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-purple-50 text-purple-700 hover:bg-purple-100 font-bold text-xs transition-colors cursor-pointer"
            >
              <Upload size={15} />
              <span>
                {activeStudioMode === 'photo' && 'Upload Photos'}
                {activeStudioMode === 'bForm' && 'Upload B-Forms'}
                {activeStudioMode === 'fatherCnic' && 'Upload Father CNICs'}
              </span>
            </button>

            <button
              onClick={() => {
                if (isCameraActive) {
                  stopCamera();
                } else {
                  startCamera();
                }
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl font-bold text-xs transition-colors cursor-pointer ${
                isCameraActive
                  ? 'bg-rose-100 text-rose-700 hover:bg-rose-200'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
              }`}
            >
              <Camera size={15} />
              <span>{isCameraActive ? 'Close Camera' : 'Live Camera'}</span>
            </button>

            <button
              onClick={() => nativeCameraInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-50 text-indigo-700 hover:bg-indigo-100 font-bold text-xs transition-colors cursor-pointer"
              title="Capture directly with phone camera app"
            >
              <Camera size={15} />
              <span>📸 Phone Camera</span>
            </button>

            {photos.length > 0 && (
              <button
                onClick={handleBatchBackground}
                disabled={isProcessingBatch}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shadow-xs transition-colors cursor-pointer disabled:opacity-50"
              >
                {isProcessingBatch ? (
                  <>
                    <Loader2 size={14} className="animate-spin text-purple-400" />
                    <span>
                      ({batchProgress?.current}/{batchProgress?.total})...
                    </span>
                  </>
                ) : (
                  <>
                    <Wand2 size={14} className="text-purple-400" />
                    <span>White BG All ({photos.length})</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Global Controls & Filters Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3 mt-4 pt-3.5 border-t border-slate-100 text-xs">
          {/* Default Background Color Choice */}
          <div>
            <label className="block text-[10.5px] font-bold text-slate-700 uppercase mb-1">
              Default Background Color
            </label>
            <div className="flex items-center gap-1.5">
              {BG_COLOR_PRESETS.map(preset => (
                <button
                  key={preset.value}
                  onClick={() => setGlobalBgColor(preset.value)}
                  className={`w-6 h-6 rounded-full border-2 cursor-pointer transition-transform ${
                    globalBgColor === preset.value
                      ? 'scale-110 ring-2 ring-purple-600 ring-offset-1'
                      : 'opacity-70 hover:opacity-100'
                  } ${preset.border}`}
                  style={{ backgroundColor: preset.value }}
                  title={preset.name}
                />
              ))}
              <span className="text-[11px] font-bold text-slate-700 ml-1 truncate">
                {BG_COLOR_PRESETS.find(p => p.value === globalBgColor)?.name.split(' ')[0]}
              </span>
            </div>
          </div>

          {/* Include GR Number Badge on Passport */}
          <div>
            <label className="block text-[10.5px] font-bold text-slate-700 uppercase mb-1">
              Passport Bottom Badge
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer mt-1">
              <input
                type="checkbox"
                checked={globalIncludeGrBadge}
                onChange={e => setGlobalIncludeGrBadge(e.target.checked)}
                className="rounded text-purple-600 focus:ring-0"
              />
              <span className="text-xs font-semibold text-slate-800">
                Overlay GR Strip (GR-101)
              </span>
            </label>
          </div>

          {/* Filter Students Dropdown by Class */}
          <div>
            <label className="block text-[10.5px] font-bold text-slate-700 uppercase mb-1">
              Filter Students by Class
            </label>
            <select
              value={classFilter}
              onChange={e => setClassFilter(e.target.value as StudentClass | 'All')}
              className="w-full bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-800 focus:ring-2 focus:ring-purple-500"
            >
              <option value="All">All Classes (سڀ ڪلاس)</option>
              {ALL_CLASSES.map(cls => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>
          </div>

          {/* Registered count */}
          <div className="flex items-center justify-start sm:justify-end gap-2 text-slate-500 font-medium">
            <Users size={15} />
            <span>{students.length} Total Students</span>
          </div>
        </div>
      </div>

      {/* Live Camera View Box (When Active) */}
      {isCameraActive && (
        <div className="bg-slate-900 text-white rounded-2xl p-4 sm:p-5 shadow-lg border border-slate-800">
          <div className="flex items-center justify-between pb-3 border-b border-slate-800 mb-3">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-ping" />
              <h3 className="text-xs sm:text-sm font-bold tracking-wide">Live Student Camera Capture</h3>
            </div>
            <button
              onClick={stopCamera}
              className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-slate-800"
            >
              <X size={18} />
            </button>
          </div>

          {cameraError ? (
            <div className="bg-rose-900/30 border border-rose-700 text-rose-300 p-3 rounded-xl text-xs flex items-center gap-2">
              <AlertCircle size={16} />
              <span>{cameraError}</span>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <div className="relative w-full max-w-xs aspect-[3/4] bg-black rounded-xl overflow-hidden border-2 border-slate-700 shadow-inner flex items-center justify-center">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover"
                />
                {/* Passport Portrait Guide Overlay */}
                <div className="absolute inset-0 pointer-events-none border border-dashed border-white/40 m-4 rounded-xl flex flex-col items-center justify-center">
                  <div className="w-32 h-44 border-2 border-amber-400/80 rounded-full opacity-70 flex items-center justify-center">
                    <span className="text-[9px] text-amber-300 font-bold bg-black/60 px-2 py-0.5 rounded">
                      Align Face Here
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-2.5 items-center sm:items-start text-center sm:text-left">
                <div className="flex items-center gap-2 mb-1">
                  <button
                    onClick={() => startCamera('user')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                      cameraFacing === 'user' ? 'bg-purple-600 text-white shadow-md' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    <span>👤 Front Camera</span>
                  </button>
                  <button
                    onClick={() => startCamera('environment')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                      cameraFacing === 'environment' ? 'bg-purple-600 text-white shadow-md' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    <span>🔄 Back Camera</span>
                  </button>
                </div>

                <button
                  onClick={captureCameraPhoto}
                  className="px-5 py-3 bg-purple-600 hover:bg-purple-500 text-white font-black text-xs sm:text-sm rounded-xl shadow-lg flex items-center gap-2 cursor-pointer transform active:scale-95 transition-transform"
                >
                  <Camera size={18} />
                  <span>Snap Photo & Auto Clean BG</span>
                </button>
                <p className="text-[11px] text-slate-400 max-w-xs">
                  Switch between front and back mobile camera effortlessly.
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Main Student Cards Grid (Passport Photos vs B-Form vs Father's CNIC) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        {photos
          .filter(photo => (photo.category || 'photo') === activeStudioMode)
          .map((photo, index) => {
            const query = photo.searchQuery.trim().toLowerCase();
            const filteredStudents = students
              .filter(s => {
                if (classFilter !== 'All' && s.currentClass !== classFilter) return false;
                if (!query) return true;
                return (
                  s.name.toLowerCase().includes(query) ||
                  s.fatherName.toLowerCase().includes(query) ||
                  s.grNo.toLowerCase().includes(query) ||
                  s.rollNo.toString().includes(query) ||
                  s.currentClass.toLowerCase().includes(query)
                );
              })
              .slice(0, 15);

            const selectedStudent = students.find(s => s.id === photo.selectedStudentId);
            const isDocMode = activeStudioMode !== 'photo';

            return (
              <div
                key={photo.id}
                className={`bg-white border rounded-2xl overflow-hidden shadow-xs hover:shadow-md transition-all flex flex-col ${
                  activeStudioMode === 'bForm'
                    ? 'border-emerald-200 hover:border-emerald-400'
                    : activeStudioMode === 'fatherCnic'
                    ? 'border-blue-200 hover:border-blue-400'
                    : 'border-slate-200 hover:border-purple-300'
                }`}
              >
                {/* Card Header Bar */}
                <div className="bg-slate-100/80 px-3 py-2 border-b border-slate-200 flex items-center justify-between text-xs font-bold text-slate-700">
                  <span className="flex items-center gap-1.5">
                    <span className="w-5 h-5 rounded-full bg-slate-900 text-white font-mono text-[10px] flex items-center justify-center">
                      {index + 1}
                    </span>
                    <span>
                      {activeStudioMode === 'photo' && 'Passport Photo'}
                      {activeStudioMode === 'bForm' && '📄 B-Form Document'}
                      {activeStudioMode === 'fatherCnic' && "🪪 Father's CNIC Document"}
                    </span>
                  </span>

                  <div className="flex items-center gap-1">
                    {/* Background color presets for photos only */}
                    {!isDocMode && (
                      <div className="flex items-center gap-1 bg-white px-1.5 py-0.5 rounded-md border border-slate-200">
                        {BG_COLOR_PRESETS.map(preset => (
                          <button
                            key={preset.value}
                            onClick={() => updateStudioSettings(photo.id, { bgColor: preset.value })}
                            className={`w-3.5 h-3.5 rounded-full border cursor-pointer transition-transform ${
                              photo.bgColor === preset.value ? 'ring-2 ring-purple-600 scale-110' : ''
                            }`}
                            style={{ backgroundColor: preset.value }}
                            title={preset.name}
                          />
                        ))}
                      </div>
                    )}

                    {!isDocMode && photo.transparentCutoutUrl && (
                      <button
                        onClick={() => revertToOriginal(photo.id)}
                        className="text-slate-400 hover:text-slate-700 p-1 rounded hover:bg-slate-200"
                        title="Revert to Original"
                      >
                        <RotateCcw size={13} />
                      </button>
                    )}

                    <button
                      onClick={() => downloadSinglePhoto(photo)}
                      className="text-slate-400 hover:text-blue-600 p-1 rounded hover:bg-blue-50"
                      title="Download Image"
                    >
                      <Download size={13} />
                    </button>

                    <button
                      onClick={() => removePhoto(photo.id)}
                      className="text-slate-400 hover:text-rose-600 p-1 rounded hover:bg-rose-50"
                      title="Remove"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>

                {/* VISUAL DISPLAY: Photo Dual Comparison vs Document Preview */}
                {!isDocMode ? (
                  <>
                    {/* Dual Photo Display (Original vs Studio White) */}
                    <div className="grid grid-cols-2 gap-px bg-slate-200 relative">
                      {/* Original Photo */}
                      <div className="bg-slate-50 relative aspect-[3/4] flex items-center justify-center overflow-hidden">
                        <img
                          src={photo.originalPreview}
                          alt="Original"
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute top-1.5 left-1.5 bg-black/60 text-white text-[9px] font-bold px-1.5 py-0.5 rounded backdrop-blur-xs">
                          Original
                        </div>
                      </div>

                      {/* Processed White Background Photo */}
                      <div
                        className="relative aspect-[3/4] flex items-center justify-center overflow-hidden"
                        style={{ backgroundColor: photo.bgColor || '#ffffff' }}
                      >
                        {photo.processedUrl ? (
                          <img
                            src={photo.processedUrl}
                            alt="Studio Background"
                            className="w-full h-full object-cover"
                          />
                        ) : photo.status === 'processing' ? (
                          <div className="flex flex-col items-center text-slate-700 gap-1.5 p-3 text-center w-full">
                            <Loader2 size={24} className="animate-spin text-purple-600" />
                            <span className="text-[10px] font-black text-purple-900">
                              {photo.progressStep || 'Segmenting...'}
                            </span>
                            {photo.progressPercent !== undefined && (
                              <div className="w-4/5 bg-slate-200 h-1.5 rounded-full overflow-hidden mt-0.5">
                                <div
                                  className="bg-purple-600 h-full transition-all duration-200 rounded-full"
                                  style={{ width: `${photo.progressPercent}%` }}
                                />
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="flex flex-col items-center text-slate-400 text-center p-3">
                            <ImageIcon size={26} className="mb-1 opacity-50" />
                            <span className="text-[10px] font-medium text-slate-500">
                              Tap "Clean White BG" below
                            </span>
                          </div>
                        )}

                        {photo.processedUrl && (
                          <div className="absolute top-1.5 right-1.5 bg-emerald-600 text-white text-[8.5px] font-black px-1.5 py-0.5 rounded shadow-xs flex items-center gap-0.5">
                            <Check size={10} /> Ready
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Background Conversion Action Bar */}
                    <div className="p-2.5 bg-slate-50 border-b border-slate-200 flex items-center gap-2">
                      <button
                        onClick={() => processBackgroundRemoval(photo.id)}
                        disabled={photo.status === 'processing'}
                        className="flex-1 py-2 px-3 bg-purple-700 hover:bg-purple-800 text-white font-black text-xs rounded-xl shadow-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <Sparkles size={13} className="text-amber-300" />
                        <span>Clean White BG (اڇو بيڪ گرائونڊ)</span>
                      </button>

                      <button
                        onClick={() =>
                          setPhotos(prev =>
                            prev.map(p =>
                              p.id === photo.id
                                ? { ...p, showStudioSliders: !p.showStudioSliders }
                                : p
                            )
                          )
                        }
                        className={`p-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                          photo.showStudioSliders
                            ? 'bg-purple-100 text-purple-800 border-purple-300'
                            : 'bg-white hover:bg-slate-100 text-slate-700 border-slate-300'
                        }`}
                        title="Studio Sensitivity & Lighting Controls"
                      >
                        <Sliders size={13} />
                      </button>
                    </div>

                    {/* Collapsible Studio Sensitivity & Lighting Tuners */}
                    {photo.showStudioSliders && (
                      <div className="p-3 bg-purple-50/70 border-b border-purple-200 space-y-2.5 text-xs">
                        <div>
                          <div className="flex items-center justify-between text-[10.5px] font-bold text-slate-700">
                            <span>BG Sensitivity / Tolerance: {photo.tolerance}</span>
                            <button
                              onClick={() =>
                                updateStudioSettings(photo.id, {
                                  tolerance: 44,
                                  feathering: 2,
                                  brightness: 100,
                                  contrast: 100
                                })
                              }
                              className="text-[10px] text-purple-700 hover:underline"
                            >
                              Reset Defaults
                            </button>
                          </div>
                          <input
                            type="range"
                            min={20}
                            max={75}
                            value={photo.tolerance}
                            onChange={e => updateStudioSettings(photo.id, { tolerance: Number(e.target.value) })}
                            className="w-full h-1.5 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-purple-600"
                          />
                          <div className="flex justify-between text-[9px] text-slate-400 font-medium">
                            <span>Sharp Edge</span>
                            <span>Deep Wall Clean</span>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-1 border-t border-purple-200/60">
                          <div>
                            <span className="flex items-center gap-1 text-[10px] font-bold text-slate-700 mb-0.5">
                              <SunMedium size={12} className="text-amber-500" /> Bright ({photo.brightness}%)
                            </span>
                            <input
                              type="range"
                              min={70}
                              max={135}
                              value={photo.brightness}
                              onChange={e => updateStudioSettings(photo.id, { brightness: Number(e.target.value) })}
                              className="w-full h-1 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-purple-600"
                            />
                          </div>
                          <div>
                            <span className="flex items-center gap-1 text-[10px] font-bold text-slate-700 mb-0.5">
                              <Contrast size={12} className="text-blue-500" /> Contrast ({photo.contrast}%)
                            </span>
                            <input
                              type="range"
                              min={75}
                              max={135}
                              value={photo.contrast}
                              onChange={e => updateStudioSettings(photo.id, { contrast: Number(e.target.value) })}
                              className="w-full h-1 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-purple-600"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </>
                ) : (
                  <>
                    {/* Document Display Preview */}
                    <div className="relative bg-slate-900/5 aspect-[16/10] overflow-hidden flex items-center justify-center p-2 border-b border-slate-200">
                      <img
                        src={photo.originalPreview}
                        alt="Document Preview"
                        className="max-h-full max-w-full object-contain rounded-lg shadow-xs"
                      />
                      <div className="absolute bottom-2 left-2 bg-slate-900/85 text-white text-[9px] font-bold px-2 py-0.5 rounded backdrop-blur-xs flex items-center gap-1">
                        <ScanLine size={10} className="text-amber-300" />
                        <span>High-Res NADRA Document</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => rotateDocumentPhoto(photo.id)}
                        className="absolute bottom-2 right-2 bg-white/95 hover:bg-white text-slate-800 border border-slate-300 text-[9.5px] font-bold px-2 py-0.5 rounded-md shadow-xs flex items-center gap-1 cursor-pointer transition-colors"
                        title="Rotate Document 90°"
                      >
                        <RotateCw size={10} />
                        <span>Rotate 90°</span>
                      </button>
                      {photo.scanSource && (
                        <div className={`absolute top-2 right-2 text-[9px] font-bold px-2 py-0.5 rounded-md backdrop-blur-xs flex items-center gap-1 shadow-xs ${
                          photo.scanSource === 'offline_ocr'
                            ? 'bg-amber-600/90 text-white border border-amber-400'
                            : 'bg-emerald-600/90 text-white border border-emerald-400'
                        }`}>
                          {photo.scanSource === 'offline_ocr' ? <WifiOff size={10} /> : <Wifi size={10} />}
                          <span>{photo.scanSource === 'offline_ocr' ? 'Offline OCR Mode' : 'Deep AI Cloud'}</span>
                        </div>
                      )}
                    </div>

                    {/* Auto 13-Digit ID Extraction & Verification Box */}
                    <div className="p-3 bg-slate-50/90 border-b border-slate-200 space-y-2.5">
                      {/* Scanning Status */}
                      {photo.isExtractingId ? (
                        <div className="flex items-center justify-center gap-2 p-2.5 bg-purple-50 border border-purple-200 rounded-xl text-xs text-purple-800 font-bold">
                          <Loader2 size={14} className="animate-spin text-purple-600" />
                          <span>Auto-scanning 13-digit numbers & child list...</span>
                        </div>
                      ) : null}

                      {/* B-FORM SPECIFIC: CHILDREN LIST (ٻارن جي تفصيل) */}
                      {activeStudioMode === 'bForm' && (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between text-[11px] font-bold text-slate-800">
                            <span className="flex items-center gap-1 text-emerald-800">
                              <Baby size={13} className="text-emerald-600" />
                              <span>B-Form Child List (ٻارن جي لسٽ):</span>
                            </span>
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-[10px] text-emerald-700 font-bold bg-emerald-100 px-1.5 py-0.2 rounded">
                                {photo.detectedChildren?.length || 0} child(ren) detected
                              </span>
                              <button
                                type="button"
                                onClick={() => setActiveChildModalPhotoId(photo.id)}
                                className="text-[10px] text-white font-bold bg-emerald-700 hover:bg-emerald-800 px-2 py-0.5 rounded-lg flex items-center gap-1 cursor-pointer transition-colors shadow-2xs"
                              >
                                <Baby size={10} /> Selection Modal
                              </button>
                            </div>
                          </div>

                          {photo.detectedChildren && photo.detectedChildren.length > 0 ? (
                            <div className="grid grid-cols-1 gap-1.5 max-h-48 overflow-y-auto pr-1">
                              {photo.detectedChildren.map((child, idx) => {
                                const isSelected = photo.extractedIdNumber === child.idNumber;
                                return (
                                  <button
                                    key={`${child.idNumber}-${idx}`}
                                    type="button"
                                    onClick={() => {
                                      setPhotos(prev =>
                                        prev.map(p => {
                                          if (p.id !== photo.id) return p;
                                          const primaryStdId = p.selectedStudentId || p.selectedStudentIds?.[0];
                                          const updatedMap = primaryStdId
                                            ? { ...(p.childIdAssignments || {}), [primaryStdId]: child.idNumber }
                                            : p.childIdAssignments;
                                          return {
                                            ...p,
                                            extractedIdNumber: child.idNumber,
                                            childIdAssignments: updatedMap
                                          };
                                        })
                                      );
                                      showToast(`✓ Selected Child #${child.serial}: ${child.childName} (${child.idNumber})`);
                                    }}
                                    className={`w-full text-left p-2 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                                      isSelected
                                        ? 'bg-emerald-600 text-white border-emerald-700 shadow-xs'
                                        : 'bg-white hover:bg-emerald-50 text-slate-800 border-slate-200'
                                    }`}
                                  >
                                    <div className="flex items-center gap-2 truncate">
                                      <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-black shrink-0 ${
                                        isSelected ? 'bg-white text-emerald-800' : 'bg-emerald-100 text-emerald-800'
                                      }`}>
                                        {child.serial || idx + 1}
                                      </span>
                                      <div className="truncate">
                                        <div className="text-xs font-bold truncate">
                                          {child.childName || `Child ${idx + 1}`}
                                          {child.gender && (
                                            <span className={`ml-1 text-[9px] font-normal px-1 py-0.2 rounded ${
                                              isSelected ? 'bg-emerald-700 text-emerald-100' : 'bg-slate-100 text-slate-600'
                                            }`}>
                                              {child.gender}
                                            </span>
                                          )}
                                        </div>
                                      </div>
                                    </div>

                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <span className={`font-mono text-xs font-black px-1.5 py-0.5 rounded tracking-wider ${
                                        isSelected ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-emerald-950 border border-slate-200'
                                      }`}>
                                        {child.idNumber}
                                      </span>
                                      {isSelected && <CheckCircle2 size={14} className="text-white shrink-0" />}
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl text-center">
                              <p className="text-[11px] text-amber-900 font-medium">
                                No children table extracted automatically yet.
                              </p>
                              <div className="flex justify-center gap-2 mt-1.5">
                                <button
                                  type="button"
                                  onClick={() => extractIdFromPhotoItem(photo.id, undefined, 'bForm', true)}
                                  className="px-2 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-[10.5px] font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <Zap size={11} /> ⚡ Fast Offline Scan (آف لائن اسڪين)
                                </button>
                                <button
                                  type="button"
                                  onClick={() => extractIdFromPhotoItem(photo.id, undefined, 'bForm', false)}
                                  className="px-2 py-1 bg-purple-600 hover:bg-purple-700 text-white rounded-lg text-[10.5px] font-bold flex items-center gap-1 cursor-pointer"
                                >
                                  <Sparkles size={11} /> 🧠 AI Cloud Scan
                                </button>
                              </div>
                            </div>
                          )}

                          {/* Sibling Individual Child ID Assignment (When multiple students are selected) */}
                          {photo.selectedStudentIds && photo.selectedStudentIds.length > 1 && photo.detectedChildren && photo.detectedChildren.length > 1 && (
                            <div className="p-2 bg-indigo-50/80 border border-indigo-200 rounded-xl space-y-1.5 mt-2">
                              <div className="flex items-center justify-between text-[10px] font-bold text-indigo-950">
                                <span>Assign Specific Child ID to Each Sibling (ڀائرن کي چونڊيو):</span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const newMap: Record<string, string> = {};
                                    photo.selectedStudentIds?.forEach((stdId, sIdx) => {
                                      if (photo.detectedChildren && photo.detectedChildren[sIdx]) {
                                        newMap[stdId] = photo.detectedChildren[sIdx].idNumber;
                                      }
                                    });
                                    setPhotos(prev =>
                                      prev.map(p =>
                                        p.id === photo.id ? { ...p, childIdAssignments: newMap } : p
                                      )
                                    );
                                    showToast('✓ Auto-assigned Child 1, Child 2 in sequence to selected siblings!');
                                  }}
                                  className="text-[9.5px] text-indigo-700 hover:text-indigo-900 underline font-bold cursor-pointer"
                                >
                                  ⚡ Auto-Assign 1-by-1
                                </button>
                              </div>
                              <div className="space-y-1">
                                {photo.selectedStudentIds.map((stdId, sIdx) => {
                                  const st = students.find(s => s.id === stdId);
                                  if (!st) return null;
                                  const currentAssigned = photo.childIdAssignments?.[stdId] || (sIdx === 0 ? photo.extractedIdNumber : '');
                                  return (
                                    <div key={stdId} className="flex items-center justify-between gap-1 text-[10.5px] bg-white p-1.5 rounded-lg border border-indigo-100">
                                      <span className="font-bold text-slate-800 truncate max-w-[100px]">
                                        {st.name} ({st.currentClass})
                                      </span>
                                      <select
                                        value={currentAssigned || ''}
                                        onChange={e => {
                                          const val = e.target.value;
                                          setPhotos(prev =>
                                            prev.map(p => {
                                              if (p.id !== photo.id) return p;
                                              const updated = { ...(p.childIdAssignments || {}), [stdId]: val };
                                              return {
                                                ...p,
                                                childIdAssignments: updated,
                                                extractedIdNumber: sIdx === 0 ? val : p.extractedIdNumber
                                              };
                                            })
                                          );
                                        }}
                                        className="bg-indigo-50/50 border border-indigo-200 text-indigo-950 font-mono text-[10px] font-bold rounded px-1.5 py-0.5 focus:outline-none"
                                      >
                                        <option value="">Select Child ID...</option>
                                        {photo.detectedChildren?.map((c, cIdx) => (
                                          <option key={c.idNumber} value={c.idNumber}>
                                            #{c.serial || cIdx + 1}: {c.childName} ({c.idNumber})
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {/* Parents Information Badge (Father / Mother CNIC on B-Form) */}
                          {photo.fatherCnic && (
                            <div className="p-1.5 bg-slate-100 border border-slate-200 rounded-lg flex items-center justify-between text-[10px]">
                              <span className="font-medium text-slate-700 flex items-center gap-1">
                                <ShieldCheck size={11} className="text-blue-600" />
                                <span>Father CNIC on B-Form:</span>
                                <strong className="font-mono text-slate-900">{photo.fatherCnic}</strong>
                              </span>
                              <span className="text-slate-500 font-medium">Auto-applied</span>
                            </div>
                          )}
                        </div>
                      )}

                      {/* CNIC MODE: CARDHOLDER ID & MULTI-ID CHOOSER */}
                      {activeStudioMode === 'fatherCnic' && (
                        <div className="space-y-2">
                          {photo.extractedIdNumber && (
                            <div className="p-2 bg-blue-50 border border-blue-300 rounded-xl flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 text-xs text-blue-900">
                                <CheckCircle2 size={14} className="text-blue-600 shrink-0" />
                                <span className="font-bold text-[11px]">Father CNIC:</span>
                              </div>
                              <span className="font-mono font-black text-blue-950 text-xs sm:text-sm bg-white px-2 py-0.5 rounded border border-blue-300 tracking-wider">
                                {photo.extractedIdNumber}
                              </span>
                            </div>
                          )}

                          {/* Multiple Detected Numbers on Card */}
                          {photo.allDetectedIds && photo.allDetectedIds.length > 1 && (
                            <div className="p-2 bg-blue-50/70 border border-blue-200 rounded-xl space-y-1">
                              <div className="flex items-center justify-between text-[10px] font-bold text-blue-900">
                                <span>Detected Numbers on Card:</span>
                                <span className="font-mono text-blue-700">{photo.allDetectedIds.length} found</span>
                              </div>
                              <div className="flex flex-wrap gap-1">
                                {photo.allDetectedIds.map((idNum) => {
                                  const isSelected = photo.extractedIdNumber === idNum;
                                  return (
                                    <button
                                      key={idNum}
                                      type="button"
                                      onClick={() =>
                                        setPhotos(prev =>
                                          prev.map(p =>
                                            p.id === photo.id ? { ...p, extractedIdNumber: idNum } : p
                                          )
                                        )
                                      }
                                      className={`px-2 py-0.5 rounded-lg text-[10.5px] font-mono font-black transition-all cursor-pointer border ${
                                        isSelected
                                          ? 'bg-blue-700 text-white border-blue-800 shadow-xs'
                                          : 'bg-white hover:bg-blue-100 text-slate-800 border-slate-300'
                                      }`}
                                    >
                                      {idNum} {isSelected && '✓'}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Manual Verification / Input Field */}
                      <div>
                        <div className="flex items-center justify-between text-[10.5px] font-bold text-slate-700 mb-1">
                          <span className="flex items-center gap-1">
                            {activeStudioMode === 'bForm' ? <FileText size={12} className="text-emerald-600" /> : <CreditCard size={12} className="text-blue-600" />}
                            <span>{activeStudioMode === 'bForm' ? 'Active Student B-Form No (بي فارم نمبر)' : "Father's CNIC No (سڃاڻپ ڪارڊ نمبر)"}</span>
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => extractIdFromPhotoItem(photo.id, undefined, activeStudioMode, true)}
                              disabled={photo.isExtractingId}
                              className="text-amber-700 hover:text-amber-900 font-bold flex items-center gap-0.5 text-[9.5px] cursor-pointer disabled:opacity-50"
                              title="100% Offline Local Scan"
                            >
                              <Zap size={9} /> Offline Scan
                            </button>
                            <span className="text-slate-300">|</span>
                            <button
                              type="button"
                              onClick={() => extractIdFromPhotoItem(photo.id, undefined, activeStudioMode, false)}
                              disabled={photo.isExtractingId}
                              className="text-purple-700 hover:text-purple-900 font-bold flex items-center gap-0.5 text-[9.5px] cursor-pointer disabled:opacity-50"
                              title="Cloud Deep AI Scan"
                            >
                              <RefreshCw size={9} /> AI Scan
                            </button>
                          </div>
                        </div>

                        <input
                          type="text"
                          placeholder="e.g. 43203-1234567-1"
                          value={photo.extractedIdNumber || ''}
                          onChange={e =>
                            setPhotos(prev =>
                              prev.map(p =>
                                p.id === photo.id
                                  ? { ...p, extractedIdNumber: e.target.value }
                                  : p
                              )
                            )
                          }
                          className="w-full bg-white border border-slate-300 text-slate-900 font-mono font-black text-base sm:text-sm rounded-xl px-3 py-2 focus:ring-2 focus:ring-purple-500 focus:outline-none"
                        />
                      </div>

                      {/* Parents Mobile Number Input (Father CNIC & B-Form Modes) */}
                      <div className="pt-1">
                        <div className="flex items-center justify-between text-[10.5px] font-bold text-slate-700 mb-1">
                          <span className="flex items-center gap-1">
                            <Phone size={12} className="text-emerald-600" />
                            <span>Parents Mobile No (والدين جو موبائل نمبر)</span>
                          </span>
                          <span className="text-[9.5px] text-emerald-700 font-semibold">
                            Auto-Saved Permanently
                          </span>
                        </div>
                        <input
                          type="tel"
                          inputMode="tel"
                          placeholder="e.g. 0349-1434794"
                          value={photo.guardianPhone || ''}
                          onChange={e =>
                            setPhotos(prev =>
                              prev.map(p =>
                                p.id === photo.id
                                  ? { ...p, guardianPhone: e.target.value }
                                  : p
                              )
                            )
                          }
                          className="w-full bg-white border border-slate-300 text-slate-900 font-mono font-bold text-base sm:text-sm rounded-xl px-3 py-2 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  </>
                )}

                {/* SEARCHABLE STUDENT SELECTOR BOX */}
                <div className="p-3.5 flex-1 flex flex-col gap-2.5">
                  {/* Multi-Student Selection for B-Form / CNIC, Single for Passport Photo */}
                  {activeStudioMode !== 'photo' ? (
                    <div className="space-y-2">
                      {/* Top Action Row with Auto-Sibling Button */}
                      <div className="flex items-center justify-between">
                        <label className="block text-[10.5px] font-bold text-slate-700 uppercase">
                          Target Students ({photo.selectedStudentIds?.length || (photo.selectedStudentId ? 1 : 0)})
                        </label>
                        {(photo.selectedStudentIds?.length || 0) > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              const firstId = photo.selectedStudentIds?.[0] || photo.selectedStudentId;
                              if (firstId) autoSelectSiblings(photo.id, firstId);
                            }}
                            className="px-2 py-0.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-900 font-bold text-[10px] flex items-center gap-1 transition-colors cursor-pointer"
                            title="Find and select all enrolled brothers/sisters of this father"
                          >
                            <Users size={11} className="text-indigo-600" />
                            <span>Auto-Add Siblings (ٻيا ڀائر چونڊيو)</span>
                          </button>
                        )}
                      </div>

                      {/* Selected Student Chips */}
                      {((photo.selectedStudentIds && photo.selectedStudentIds.length > 0) || photo.selectedStudentId) && (
                        <div className="flex flex-wrap gap-1 max-h-24 overflow-y-auto p-1.5 bg-slate-50 rounded-xl border border-slate-200">
                          {(photo.selectedStudentIds && photo.selectedStudentIds.length > 0
                            ? photo.selectedStudentIds
                            : [photo.selectedStudentId]
                          ).map(stdId => {
                            const st = students.find(s => s.id === stdId);
                            if (!st) return null;
                            return (
                              <div
                                key={st.id}
                                className="inline-flex items-center gap-1 bg-white border border-slate-300 rounded-lg px-2 py-0.5 text-[10px] font-medium shadow-2xs"
                              >
                                <span className="font-bold text-slate-900 truncate max-w-[110px]">{st.name}</span>
                                <span className="text-[9px] text-slate-500 font-mono">({st.currentClass})</span>
                                <button
                                  type="button"
                                  onClick={() => removeStudentFromDocument(photo.id, st.id)}
                                  className="text-slate-400 hover:text-rose-600 cursor-pointer ml-0.5"
                                  title="Remove"
                                >
                                  <X size={11} />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Search Bar */}
                      <div className="relative">
                        <input
                          type="text"
                          placeholder="Search student or father name..."
                          value={photo.searchQuery}
                          onChange={e => updateSearchQuery(photo.id, e.target.value)}
                          className="w-full bg-slate-50 border border-slate-300 text-slate-900 rounded-xl pl-7 pr-3 py-1.5 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-purple-500 focus:bg-white"
                        />
                        <Search size={13} className="absolute left-2 top-2 text-slate-400" />
                        {photo.searchQuery && (
                          <button
                            onClick={() => updateSearchQuery(photo.id, '')}
                            className="absolute right-2 top-2 text-slate-400 hover:text-slate-600"
                          >
                            <X size={12} />
                          </button>
                        )}
                      </div>

                      {/* Dropdown list of students with checkboxes */}
                      <div className="bg-white border border-slate-200 rounded-xl shadow-xs max-h-36 overflow-y-auto divide-y divide-slate-100 text-xs">
                        {filteredStudents.length === 0 ? (
                          <div className="p-2.5 text-center text-slate-400 text-[10.5px]">
                            No student found matching "{photo.searchQuery}"
                          </div>
                        ) : (
                          filteredStudents.map(s => {
                            const isSelected = (photo.selectedStudentIds || []).includes(s.id) || photo.selectedStudentId === s.id;
                            return (
                              <button
                                key={s.id}
                                type="button"
                                onClick={() => toggleStudentSelection(photo.id, s.id)}
                                className={`w-full text-left px-3 py-1.5 transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                                  isSelected ? 'bg-indigo-50/70' : 'hover:bg-slate-50'
                                }`}
                              >
                                <div className="flex items-center gap-2 truncate">
                                  <input
                                    type="checkbox"
                                    checked={isSelected}
                                    onChange={() => {}}
                                    className="rounded text-indigo-600 focus:ring-indigo-500 cursor-pointer pointer-events-none"
                                  />
                                  <div className="truncate">
                                    <span className="font-bold text-slate-900 block truncate text-xs">
                                      {s.name} <span className="font-normal text-slate-500 text-[10px]">s/o {s.fatherName}</span>
                                    </span>
                                    <span className="text-[9.5px] text-purple-700 font-semibold">
                                      {s.currentClass} • Roll {s.rollNo}
                                    </span>
                                  </div>
                                </div>
                                <span className="bg-slate-100 text-slate-700 font-mono text-[9.5px] font-bold px-1.5 py-0.5 rounded shrink-0">
                                  GR-{s.grNo}
                                </span>
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  ) : (
                    /* Single Student Selection for Passport Photo Mode */
                    <div className="space-y-1">
                      <label className="block text-[10.5px] font-bold text-slate-700 uppercase">
                        Select Student from App List (شاگرد چونڊيو)
                      </label>

                      {/* Selected Student Banner or Search Input */}
                      {selectedStudent ? (
                        <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-2 flex items-center justify-between gap-2 shadow-xs">
                          <div className="flex items-center gap-2 overflow-hidden">
                            <div className="w-9 h-9 rounded-lg bg-emerald-200 text-emerald-900 flex items-center justify-center font-bold text-xs shrink-0 overflow-hidden border border-emerald-300">
                              {selectedStudent.photoUrl ? (
                                <img
                                  src={selectedStudent.photoUrl}
                                  alt="Current"
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <span className="text-[10px]">GR-{selectedStudent.grNo}</span>
                              )}
                            </div>
                            <div className="truncate">
                              <p className="text-xs font-black text-emerald-950 uppercase truncate">
                                {selectedStudent.name}
                              </p>
                              <p className="text-[10px] text-emerald-800 font-semibold truncate">
                                F/Name: {selectedStudent.fatherName} • {selectedStudent.currentClass}
                              </p>
                              <p className="text-[9px] font-mono text-emerald-700">
                                GR: <strong>{selectedStudent.grNo}</strong> • Roll: {selectedStudent.rollNo}
                              </p>
                            </div>
                          </div>

                          <button
                            onClick={() => selectStudent(photo.id, '')}
                            className="text-emerald-700 hover:text-emerald-900 p-1 rounded-lg hover:bg-emerald-100 shrink-0 cursor-pointer"
                            title="Change Student"
                          >
                            <X size={15} />
                          </button>
                        </div>
                      ) : (
                        <div className="relative">
                          <div className="relative">
                            <input
                              type="text"
                              placeholder="Search Name, GR No, Roll..."
                              value={photo.searchQuery}
                              onChange={e => updateSearchQuery(photo.id, e.target.value)}
                              className="w-full bg-slate-50 border border-slate-300 text-slate-900 rounded-xl pl-7 pr-3 py-1.5 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-purple-500 focus:bg-white"
                            />
                            <Search
                              size={13}
                              className="absolute left-2 top-2 text-slate-400"
                            />
                            {photo.searchQuery && (
                              <button
                                onClick={() => updateSearchQuery(photo.id, '')}
                                className="absolute right-2 top-2 text-slate-400 hover:text-slate-600"
                              >
                                <X size={12} />
                              </button>
                            )}
                          </div>

                          {/* Dropdown list of students */}
                          <div className="mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-40 overflow-y-auto divide-y divide-slate-100 text-xs">
                            {filteredStudents.length === 0 ? (
                              <div className="p-2.5 text-center text-slate-400 text-[10.5px]">
                                No student found matching "{photo.searchQuery}"
                              </div>
                            ) : (
                              filteredStudents.map(s => (
                                <button
                                  key={s.id}
                                  onClick={() => selectStudent(photo.id, s.id)}
                                  className="w-full text-left px-3 py-1.5 hover:bg-purple-50/80 transition-colors flex items-center justify-between gap-2 cursor-pointer"
                                >
                                  <div className="truncate">
                                    <span className="font-bold text-slate-900 block truncate text-xs">
                                      {s.name}{' '}
                                      <span className="font-normal text-slate-500 text-[10px]">
                                        s/o {s.fatherName}
                                      </span>
                                    </span>
                                    <span className="text-[9.5px] text-purple-700 font-semibold">
                                      {s.currentClass} • Roll {s.rollNo}
                                    </span>
                                  </div>
                                  <span className="bg-slate-100 text-slate-700 font-mono text-[9.5px] font-bold px-1.5 py-0.5 rounded shrink-0">
                                    GR-{s.grNo}
                                  </span>
                                </button>
                              ))
                            )}
                          </div>
                        </div>
                      )}

                      {/* Parents Mobile Number Input in Passport Photo Mode */}
                      <div className="pt-2">
                        <label className="flex items-center justify-between text-[10.5px] font-bold text-slate-700 mb-1">
                          <span className="flex items-center gap-1">
                            <Phone size={12} className="text-emerald-600" />
                            <span>Parents Mobile No (والدين جو موبائل نمبر)</span>
                          </span>
                          {selectedStudent?.guardianPhone && (
                            <span className="text-[9.5px] text-emerald-700 font-mono">
                              Saved: {selectedStudent.guardianPhone}
                            </span>
                          )}
                        </label>
                        <input
                          type="tel"
                          inputMode="tel"
                          placeholder="e.g. 0349-1434794"
                          value={photo.guardianPhone || ''}
                          onChange={e =>
                            setPhotos(prev =>
                              prev.map(p =>
                                p.id === photo.id
                                  ? { ...p, guardianPhone: e.target.value }
                                  : p
                              )
                            )
                          }
                          className="w-full bg-slate-50 focus:bg-white border border-slate-300 text-slate-900 font-mono font-bold text-base sm:text-xs rounded-xl px-3 py-2 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                        />
                      </div>
                    </div>
                  )}

                  {/* Primary Action: Apply & Save to Student Profile */}
                  <div className="mt-auto pt-1">
                    {(() => {
                      const targetCount = photo.selectedStudentIds && photo.selectedStudentIds.length > 0
                        ? photo.selectedStudentIds.length
                        : photo.selectedStudentId ? 1 : 0;
                      const hasSelected = targetCount > 0;

                      return (
                        <button
                          onClick={() => applyAndSaveToStudent(photo.id)}
                          disabled={!hasSelected}
                          className={`w-full py-2.5 rounded-xl font-black text-xs flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer ${
                            hasSelected
                              ? activeStudioMode === 'bForm'
                                ? 'bg-emerald-700 hover:bg-emerald-800 text-white shadow-emerald-700/20'
                                : activeStudioMode === 'fatherCnic'
                                ? 'bg-blue-700 hover:bg-blue-800 text-white shadow-blue-700/20'
                                : 'bg-purple-700 hover:bg-purple-800 text-white shadow-purple-700/20'
                              : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                          }`}
                        >
                          <UserCheck size={14} />
                          <span>
                            {activeStudioMode === 'photo' && 'Save Photo to Student Profile (محفوظ ڪريو)'}
                            {activeStudioMode === 'bForm' && (targetCount > 1 ? `Save B-Form to All ${targetCount} Siblings (محفوظ ڪريو)` : 'Save B-Form & Number to Profile (محفوظ ڪريو)')}
                            {activeStudioMode === 'fatherCnic' && (targetCount > 1 ? `Save CNIC to All ${targetCount} Siblings (محفوظ ڪريو)` : 'Save CNIC & Number to Profile (محفوظ ڪريو)')}
                          </span>
                        </button>
                      );
                    })()}
                  </div>
                </div>
              </div>
            );
          })}

        {/* Empty State for current mode */}
        {photos.filter(p => (p.category || 'photo') === activeStudioMode).length === 0 && (
          <div className="col-span-full py-14 border-2 border-dashed border-slate-300 rounded-2xl flex flex-col items-center justify-center text-center p-6 bg-slate-50/50">
            <div className={`w-14 h-14 rounded-2xl flex items-center justify-center mb-3 ${
              activeStudioMode === 'photo' ? 'bg-purple-100 text-purple-600' :
              activeStudioMode === 'bForm' ? 'bg-emerald-100 text-emerald-600' :
              'bg-blue-100 text-blue-600'
            }`}>
              {activeStudioMode === 'photo' ? <Zap size={28} /> :
               activeStudioMode === 'bForm' ? <FileText size={28} /> :
               <CreditCard size={28} />}
            </div>
            <h3 className="text-sm sm:text-base font-bold text-slate-800 mb-1">
              {activeStudioMode === 'photo' && 'No Student Photos in Workspace'}
              {activeStudioMode === 'bForm' && 'No Student B-Forms in Workspace'}
              {activeStudioMode === 'fatherCnic' && "No Father's CNIC Cards in Workspace"}
            </h3>
            <p className="text-xs text-slate-500 max-w-md mb-4 leading-relaxed">
              {activeStudioMode === 'photo' && 'Upload student photos or capture with mobile camera. Backgrounds are converted instantly with zero mobile lag!'}
              {activeStudioMode === 'bForm' && 'Upload or snap pictures of Student B-Forms / CRC. The system will automatically detect the 13-digit ID and update student profile.'}
              {activeStudioMode === 'fatherCnic' && "Upload or snap pictures of Father's CNIC. The system will automatically detect the 13-digit ID number and update student profile."}
            </p>
            <div className="flex flex-wrap gap-2 justify-center">
              <button
                onClick={() => fileInputRef.current?.click()}
                className={`px-4 py-2.5 text-white rounded-xl font-bold text-xs shadow-xs transition-colors cursor-pointer flex items-center gap-1.5 ${
                  activeStudioMode === 'photo' ? 'bg-purple-700 hover:bg-purple-800' :
                  activeStudioMode === 'bForm' ? 'bg-emerald-700 hover:bg-emerald-800' :
                  'bg-blue-700 hover:bg-blue-800'
                }`}
              >
                <Upload size={15} />
                <span>
                  {activeStudioMode === 'photo' && 'Upload Photos from Device'}
                  {activeStudioMode === 'bForm' && 'Upload B-Forms from Device'}
                  {activeStudioMode === 'fatherCnic' && 'Upload CNICs from Device'}
                </span>
              </button>
              <button
                onClick={startCamera}
                className="px-4 py-2.5 bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 rounded-xl font-bold text-xs shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <Camera size={15} />
                <span>Open Live Camera</span>
              </button>
            </div>
          </div>
        )}
      </div>
      </>
      )}

      {/* B-Form Child Selection Modal */}
      {activeChildModalPhotoId && (() => {
        const modalPhoto = photos.find(p => p.id === activeChildModalPhotoId);
        if (!modalPhoto) return null;

        const scanData: BFormScanData = {
          documentType: modalPhoto.category === 'bForm' ? 'B_FORM' : 'CNIC',
          imageUrl: modalPhoto.originalPreview,
          fatherName: modalPhoto.fatherName,
          fatherCnic: modalPhoto.fatherCnic,
          motherName: modalPhoto.motherCnic ? 'Mother / Family Head' : undefined,
          motherCnic: modalPhoto.motherCnic,
          children: modalPhoto.detectedChildren || [],
          allDetectedIds: modalPhoto.allDetectedIds || [],
          scanSource: modalPhoto.scanSource || 'offline_ocr'
        };

        return (
          <BFormChildSelectionModal
            isOpen={true}
            onClose={() => setActiveChildModalPhotoId(null)}
            scanData={scanData}
            students={students}
            currentStudentId={modalPhoto.selectedStudentId || modalPhoto.selectedStudentIds?.[0]}
            onSelectChild={handleChildModalSelection}
            onRescan={(mode) => extractIdFromPhotoItem(modalPhoto.id, undefined, 'bForm', mode === 'offline')}
            isScanning={modalPhoto.isExtractingId}
          />
        );
      })()}
    </div>
  );
};
