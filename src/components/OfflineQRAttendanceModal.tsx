import React, { useState, useEffect, useRef } from 'react';
import {
  Camera,
  X,
  Volume2,
  VolumeX,
  CheckCircle2,
  AlertCircle,
  Users,
  GraduationCap,
  Sparkles,
  RefreshCw,
  Clock,
  Mic,
  QrCode,
  CheckCheck,
  UserCheck,
  HelpCircle,
  Upload
} from 'lucide-react';
import { Html5Qrcode } from 'html5-qrcode';
import {
  Student,
  Teacher,
  AttendanceRecord,
  TeacherAttendance,
  InstitutionalSettings,
  StaffCategory
} from '../types';
import { getStaffCategory } from '../lib/utils';
import { normalizeSyncDateKey } from '../lib/bidirectionalSyncCore';

interface OfflineQRAttendanceModalProps {
  isOpen: boolean;
  onClose: () => void;
  students: Student[];
  teachers: Teacher[];
  studentAttendance: AttendanceRecord[];
  teacherAttendance: TeacherAttendance[];
  onSaveStudentAttendance: (records: AttendanceRecord[]) => void;
  onSaveTeacherAttendance: (records: TeacherAttendance[]) => void;
  settings: InstitutionalSettings;
  defaultMode?: 'all' | 'students' | 'teachers';
}

interface ScannedEntityResult {
  type: 'student' | 'teacher';
  id: string;
  name: string;
  fatherName: string;
  photoUrl?: string;
  subtitle: string;
  badge: string;
  timestamp: string;
  alreadyMarked: boolean;
}

export const OfflineQRAttendanceModal: React.FC<OfflineQRAttendanceModalProps> = ({
  isOpen,
  onClose,
  students,
  teachers,
  studentAttendance,
  teacherAttendance,
  onSaveStudentAttendance,
  onSaveTeacherAttendance,
  settings,
  defaultMode = 'all'
}) => {
  const [activeMode, setActiveMode] = useState<'all' | 'students' | 'teachers'>(defaultMode);
  const [isScanning, setIsScanning] = useState(false);
  const [cameras, setCameras] = useState<Array<{ id: string; label: string }>>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');
  const [cameraError, setCameraError] = useState<string | null>(null);
  
  // Voice & Sound settings
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [voiceLanguage, setVoiceLanguage] = useState<'urdu' | 'sindhi_roman' | 'english'>('urdu');
  
  // Feedback popup state
  const [lastScanned, setLastScanned] = useState<ScannedEntityResult | null>(null);
  const [scanHistory, setScanHistory] = useState<ScannedEntityResult[]>([]);
  const [manualInput, setManualInput] = useState('');
  const [isSpeaking, setIsSpeaking] = useState(false);

  const scannerContainerId = 'offline-qr-reader-viewport';
  const html5QrcodeRef = useRef<Html5Qrcode | null>(null);
  const lastProcessedCodeRef = useRef<{ code: string; time: number } | null>(null);

  const todayDateStr = new Date().toISOString().split('T')[0];

  // 100% Offline Audio Chime via Web Audio API (Rich Double Beep Success Chime)
  const playChime = (success = true) => {
    if (!soundEnabled) return;
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const now = audioCtx.currentTime;

      if (success) {
        // High fidelity double beep success chime
        [0, 0.08].forEach((timeOffset, idx) => {
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(idx === 0 ? 587.33 : 880, now + timeOffset); // D5 then A5
          gain.gain.setValueAtTime(0.25, now + timeOffset);
          gain.gain.exponentialRampToValueAtTime(0.01, now + timeOffset + 0.15);
          osc.connect(gain);
          gain.connect(audioCtx.destination);
          osc.start(now + timeOffset);
          osc.stop(now + timeOffset + 0.15);
        });
      } else {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(250, now);
        osc.frequency.setValueAtTime(150, now + 0.12);
        gain.gain.setValueAtTime(0.3, now);
        gain.gain.exponentialRampToValueAtTime(0.01, now + 0.25);
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        osc.stop(now + 0.25);
      }
    } catch (e) {
      console.warn('Audio play error:', e);
    }
  };

  // Helper to normalize names and text so text-to-speech engine speaks full words, NEVER spells letter-by-letter
  const normalizeForSpeech = (rawText?: string): string => {
    if (!rawText) return '';
    let text = String(rawText).trim();

    // 1. Expand common name initials and honorifics that TTS tends to spell out letter-by-letter
    text = text
      .replace(/\bM[\.\s]+/gi, 'Muhammad ')
      .replace(/\bMd[\.\s]+/gi, 'Muhammad ')
      .replace(/\bMohd[\.\s]+/gi, 'Muhammad ')
      .replace(/\bSyed[\.\s]+/gi, 'Syed ')
      .replace(/\bMr[\.\s]+/gi, '')
      .replace(/\bMs[\.\s]+/gi, '')
      .replace(/\bMrs[\.\s]+/gi, '');

    // 2. If single letters are separated by spaces or dots (e.g. "A L I" or "A.L.I"), join them together into full word
    text = text.replace(/([A-Za-z])[\.\s]+(?=[A-Za-z]\b)/g, '$1');

    // 3. Remove all symbols, punctuation, quotes, brackets, underscores, dashes, hashes
    text = text.replace(/[\._\-\/\(\)\[\]\{\}#@!?,:;"'\`~+*=|\\]/g, ' ');

    // 4. Collapse multiple spaces
    text = text.replace(/\s+/g, ' ').trim();

    // 5. Convert every word to strict Title Case (First letter uppercase, rest lowercase)
    // E.g. "ALI" -> "Ali", "MUHAMMAD" -> "Muhammad", "AHMED" -> "Ahmed"
    // TTS engines will NEVER spell out Title Case words as acronyms!
    const titleCased = text
      .split(' ')
      .filter(Boolean)
      .map(word => {
        const lower = word.toLowerCase();
        return lower.charAt(0).toUpperCase() + lower.slice(1);
      })
      .join(' ');

    return titleCased;
  };

  // 100% Offline Voice Announcement via Browser SpeechSynthesis
  const speakAttendanceConfirmation = (
    name: string,
    type: 'student' | 'teacher',
    alreadyMarked = false,
    fatherName?: string,
    studentClass?: string,
    designation?: string,
    staffCategory?: StaffCategory | 'Teaching' | 'Non-Teaching'
  ) => {
    if (!voiceEnabled || typeof window === 'undefined') return;

    try {
      if (window.speechSynthesis) {
        window.speechSynthesis.cancel(); // Cancel any ongoing speech immediately
      }

      // Normalize names and titles so TTS pronounces whole fluent words and NEVER spells letters
      const cleanName = normalizeForSpeech(name);
      const cleanFather = normalizeForSpeech(fatherName);
      const cleanClass = studentClass ? studentClass.replace(/[\._\-\/\(\)\[\]#]/g, ' ').trim() : '';

      // Check if non-teaching staff to avoid calling them 'Ustaad / Teacher'
      const isNonTeaching = staffCategory === 'Non-Teaching' || (
        designation && [
          'junior clerk', 'naib qasid', 'lab assistant', 'chowkidar', 'sweeper',
          'accountant', 'office superintendent', 'driver', 'mali', 'daftari',
          'sanitary worker', 'security guard', 'clerk', 'peon', 'attendant'
        ].some(d => designation.toLowerCase().includes(d))
      );

      const sindhiStaffTitle = isNonTeaching ? 'Mulaazim' : 'Ustaad';
      const urduStaffTitle = isNonTeaching ? 'Staff Member' : 'Teacher';
      const englishStaffTitle = isNonTeaching ? 'Staff member' : 'Teacher';

      let textToSpeak = '';
      if (voiceLanguage === 'sindhi_roman') {
        if (alreadyMarked) {
          textToSpeak = type === 'student'
            ? `Shaagird ${cleanName}${cleanFather ? ` son of ${cleanFather}` : ''}${cleanClass ? ` class ${cleanClass}` : ''} ji attendance ag me lagi chuki aahe.`
            : `${sindhiStaffTitle} ${cleanName} ji attendance ag me lagi chuki aahe.`;
        } else {
          textToSpeak = type === 'student'
            ? `Shaagird ${cleanName}${cleanFather ? ` son of ${cleanFather}` : ''}${cleanClass ? ` class ${cleanClass}` : ''} ji attendance lagi vayi aahe. Present.`
            : `${sindhiStaffTitle} ${cleanName} ji attendance lagi vayi aahe. Present.`;
        }
      } else if (voiceLanguage === 'english') {
        if (alreadyMarked) {
          textToSpeak = type === 'student'
            ? `Student ${cleanName}${cleanFather ? `, son of ${cleanFather}` : ''}${cleanClass ? `, class ${cleanClass}` : ''}, attendance already marked for today.`
            : `${englishStaffTitle} ${cleanName}, attendance already marked for today.`;
        } else {
          textToSpeak = type === 'student'
            ? `Attendance marked for student ${cleanName}${cleanFather ? `, son of ${cleanFather}` : ''}${cleanClass ? `, class ${cleanClass}` : ''}. Present.`
            : `Attendance marked for ${englishStaffTitle.toLowerCase()} ${cleanName}. Present.`;
        }
      } else {
        // Urdu / Roman Urdu default - fluent natural pronunciation:
        if (alreadyMarked) {
          textToSpeak = type === 'student'
            ? `Student ${cleanName}${cleanFather ? `, son of ${cleanFather}` : ''}${cleanClass ? `, class ${cleanClass}` : ''} ki attendance pehle se lag chuki hai.`
            : `${urduStaffTitle} ${cleanName} ki attendance pehle se lag chuki hai.`;
        } else {
          textToSpeak = type === 'student'
            ? `Student ${cleanName}${cleanFather ? `, son of ${cleanFather}` : ''}${cleanClass ? `, class ${cleanClass}` : ''} ki attendance lag chuki hai. Present.`
            : `${urduStaffTitle} ${cleanName} ki attendance lag chuki hai. Present.`;
        }
      }

      if (window.speechSynthesis) {
        const utterance = new SpeechSynthesisUtterance(textToSpeak);
        // Rate 1.08 is brisk, snappy, yet completely safe from browser spelling bug
        utterance.rate = 1.08;
        utterance.pitch = 1.0;

        const voices = window.speechSynthesis.getVoices();
        const urduVoice = voices.find(v => v.lang.startsWith('ur') || v.name.toLowerCase().includes('urdu'));
        const hindiVoice = voices.find(v => v.lang.startsWith('hi') || v.name.toLowerCase().includes('hindi'));
        const regionalVoice = voices.find(v => v.lang.includes('PK') || v.lang.includes('IN'));

        if (voiceLanguage === 'english') {
          const engVoice = voices.find(v => v.lang.startsWith('en'));
          if (engVoice) utterance.voice = engVoice;
        } else if (urduVoice) {
          utterance.voice = urduVoice;
          utterance.lang = urduVoice.lang;
        } else if (hindiVoice) {
          utterance.voice = hindiVoice;
          utterance.lang = hindiVoice.lang;
        } else if (regionalVoice) {
          utterance.voice = regionalVoice;
        }

        utterance.onstart = () => setIsSpeaking(true);
        utterance.onend = () => setIsSpeaking(false);
        utterance.onerror = () => setIsSpeaking(false);

        window.speechSynthesis.speak(utterance);
      }
    } catch (err) {
      console.warn('Speech synthesis notice:', err);
      setIsSpeaking(false);
    }
  };

  // Helper to extract clean digits
  const getDigits = (str: string) => (str || '').replace(/\D/g, '');

  // Look up student or teacher from scanned QR code text
  const matchCodeToEntity = (codeText: string): { student?: Student; teacher?: Teacher } => {
    const raw = (codeText || '').trim();
    if (!raw) return {};
    const rawUpper = raw.toUpperCase();
    const rawDigits = getDigits(raw);

    // 1. Check if matches Student
    // Formats:
    // - SINDH-EDU-STUDENT-GR1042-Muhammad Ali
    // - GBELS-AGSPM-ADM-GR1042-Muhammad Ali
    // - GBELS-AGSPM-GR1042-Muhammad Ali
    // - GR:1042 or GR#1042 or GR1042 or raw 1042
    // - ID: st-12345
    // - B-Form: 41303-1234567-1
    if (activeMode === 'all' || activeMode === 'students') {
      // Direct GR number extraction via regex if present
      const grRegexMatch = rawUpper.match(/GR[:#\-\s]?([0-9A-Z]+)/);
      const extractedGr = grRegexMatch ? grRegexMatch[1] : null;

      const matchedStudent = students.find(s => {
        if (!s) return false;
        if (s.id && raw === s.id) return true;

        const sGr = (s.grNo || '').trim();
        const sGrUpper = sGr.toUpperCase();
        if (sGr) {
          if (extractedGr && sGrUpper === extractedGr) return true;
          if (rawUpper === sGrUpper || rawUpper === `GR:${sGrUpper}` || rawUpper === `GR#${sGrUpper}` || rawUpper === `GR${sGrUpper}`) return true;
          if (rawUpper.includes(`-GR${sGrUpper}-`) || rawUpper.includes(`-GR${sGrUpper}`) || rawUpper.includes(`GR:${sGrUpper}`) || rawUpper.includes(`GR#${sGrUpper}`)) return true;
          if (raw === sGr) return true;
        }

        // B-Form match (formatted or unformatted digits)
        const sBForm = (s.bFormNo || '').trim();
        if (sBForm && sBForm.length >= 7) {
          if (raw.includes(sBForm)) return true;
          const sBFormDigits = getDigits(sBForm);
          if (sBFormDigits.length === 13 && rawDigits.includes(sBFormDigits)) return true;
        }

        // Name match with father name
        if (s.name && s.fatherName && raw.toLowerCase().includes(s.name.toLowerCase()) && raw.toLowerCase().includes(s.fatherName.toLowerCase())) {
          return true;
        }

        return false;
      });

      if (matchedStudent) {
        return { student: matchedStudent };
      }
    }

    // 2. Check if matches Teacher
    // Formats:
    // - SELD-TEACHER-JOINING|NAME:...|PNO:10482910...
    // - GBELS-TCHR-10482910-...
    // - Personal No: 10482910 or P#10482910 or PNO:10482910 or PNO10482910
    // - CNIC: 41303-1234567-1
    // - ID: tchr-12345
    if (activeMode === 'all' || activeMode === 'teachers') {
      const pnoRegexMatch = rawUpper.match(/(?:PNO|P#|P)[:\-\s]?([0-9]{7,9})/);
      const extractedPno = pnoRegexMatch ? pnoRegexMatch[1] : null;

      const matchedTeacher = teachers.find(t => {
        if (!t) return false;
        if (t.id && raw === t.id) return true;

        const tPno = (t.personalNo || '').trim();
        if (tPno) {
          if (extractedPno && tPno === extractedPno) return true;
          if (raw === tPno || rawUpper === `P#${tPno}` || rawUpper === `PNO:${tPno}` || rawUpper === `PNO${tPno}`) return true;
          if (rawUpper.includes(`PNO:${tPno}`) || rawUpper.includes(`P#${tPno}`) || rawUpper.includes(`-${tPno}-`) || rawUpper.includes(`|PNO:${tPno}`)) return true;
          if (rawDigits.includes(tPno)) return true;
        }

        // CNIC match (formatted or unformatted digits)
        const tCnic = (t.cnic || '').trim();
        if (tCnic && tCnic.length >= 7) {
          if (raw.includes(tCnic)) return true;
          const tCnicDigits = getDigits(tCnic);
          if (tCnicDigits.length === 13 && rawDigits.includes(tCnicDigits)) return true;
        }

        // Teacher name match with designation
        if (t.name && raw.toLowerCase().includes(t.name.toLowerCase()) && (t.designation && raw.toLowerCase().includes(t.designation.toLowerCase()))) {
          return true;
        }

        return false;
      });

      if (matchedTeacher) {
        return { teacher: matchedTeacher };
      }
    }

    return {};
  };

  // Process a scanned QR code text
  const handleDecodedCode = (decodedText: string) => {
    const cleanText = (decodedText || '').trim();
    if (!cleanText) return;

    // Prevent duplicate triggers within 3 seconds for the exact same code
    const now = Date.now();
    if (
      lastProcessedCodeRef.current &&
      lastProcessedCodeRef.current.code === cleanText &&
      now - lastProcessedCodeRef.current.time < 3000
    ) {
      return;
    }
    lastProcessedCodeRef.current = { code: cleanText, time: now };

    const { student, teacher } = matchCodeToEntity(cleanText);

    const normToday = normalizeSyncDateKey(todayDateStr);

    if (student) {
      // Mark Student Attendance
      const existing = studentAttendance.find(
        a => a.studentId === student.id && normalizeSyncDateKey(a.date) === normToday
      );
      const isAlreadyPresent = existing && existing.status === 'Present';

      if (!isAlreadyPresent) {
        const updated = [
          ...studentAttendance.filter(
            a => !(a.studentId === student.id && normalizeSyncDateKey(a.date) === normToday)
          ),
          {
            id: existing ? existing.id : `att-${normToday}-${student.id.trim()}`,
            date: normToday,
            studentId: student.id.trim(),
            studentClass: student.currentClass,
            section: student.section,
            status: 'Present' as const,
            markedBy: 'QR Scanner (Offline)'
          }
        ];
        onSaveStudentAttendance(updated);
      }

      playChime(true);
      speakAttendanceConfirmation(student.name, 'student', isAlreadyPresent, student.fatherName, student.currentClass);

      const result: ScannedEntityResult = {
        type: 'student',
        id: student.id,
        name: student.name,
        fatherName: student.fatherName,
        photoUrl: student.photoUrl,
        subtitle: `G.R. No: #${student.grNo} • ${student.currentClass} (${student.section})`,
        badge: 'STUDENT (شاگرد)',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        alreadyMarked: !!isAlreadyPresent
      };

      setLastScanned(result);
      setScanHistory(prev => [result, ...prev.slice(0, 19)]);
      return;
    }

    if (teacher) {
      // Mark Teacher Attendance
      const currentTimeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      const existing = teacherAttendance.find(
        a => a.teacherId === teacher.id && normalizeSyncDateKey(a.date) === normToday
      );
      const isAlreadyPresent = existing && existing.status === 'Present';

      if (!isAlreadyPresent) {
        const updated = [
          ...teacherAttendance.filter(
            a => !(a.teacherId === teacher.id && normalizeSyncDateKey(a.date) === normToday)
          ),
          {
            id: existing ? existing.id : `t-att-${normToday}-${teacher.id.trim()}`,
            date: normToday,
            teacherId: teacher.id.trim(),
            status: 'Present' as const,
            timeIn: existing?.timeIn || currentTimeStr,
            timeOut: existing?.timeOut || '',
            remarks: 'QR ID Card Verified'
          }
        ];
        onSaveTeacherAttendance(updated);
      }

      playChime(true);
      speakAttendanceConfirmation(
        teacher.name,
        'teacher',
        isAlreadyPresent,
        teacher.fatherName,
        undefined,
        teacher.designation,
        getStaffCategory(teacher)
      );

      const result: ScannedEntityResult = {
        type: 'teacher',
        id: teacher.id,
        name: teacher.name,
        fatherName: teacher.fatherName,
        photoUrl: teacher.photoUrl,
        subtitle: `${teacher.designation} (BPS-${teacher.bpsGrade}) • PNO: #${teacher.personalNo}`,
        badge: 'STAFF (استاد / ملازم)',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        alreadyMarked: !!isAlreadyPresent
      };

      setLastScanned(result);
      setScanHistory(prev => [result, ...prev.slice(0, 19)]);
      return;
    }

    // No database match found
    playChime(false);
    const unknownText = voiceLanguage === 'sindhi_roman'
      ? "QR code not matched with any enrolled students or staff. Record me mojood na aahay."
      : voiceLanguage === 'urdu'
      ? "QR code not matched with any enrolled students or staff. Record me mojood nahi hai."
      : "QR code not matched with any enrolled students or staff.";
    
    // Speak unmatched message immediately
    if (voiceEnabled && typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(unknownText);
      utterance.rate = 1.10;
      utterance.pitch = 1.0;
      const voices = window.speechSynthesis.getVoices();
      const urduVoice = voices.find(v => v.lang.startsWith('ur') || v.name.toLowerCase().includes('urdu'));
      const engVoice = voices.find(v => v.lang.startsWith('en'));
      if (voiceLanguage === 'english' && engVoice) utterance.voice = engVoice;
      else if (urduVoice) utterance.voice = urduVoice;
      window.speechSynthesis.speak(utterance);
    }

    setLastScanned({
      type: 'student',
      id: 'unknown',
      name: 'QR code not matched with any enrolled students or staff',
      fatherName: 'Please scan a valid student or staff ID card QR code',
      subtitle: cleanText,
      badge: 'UNREGISTERED / NOT MATCHED',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      alreadyMarked: false
    });
  };

  // Start Camera
  const startCamera = async (deviceId?: string) => {
    setCameraError(null);
    try {
      if (html5QrcodeRef.current) {
        await stopCamera();
      }

      const html5Qrcode = new Html5Qrcode(scannerContainerId);
      html5QrcodeRef.current = html5Qrcode;

      const cameraConfig = deviceId
        ? { deviceId: { exact: deviceId } }
        : { facingMode: 'environment' };

      await html5Qrcode.start(
        cameraConfig,
        {
          fps: 30,
          qrbox: (viewfinderWidth, viewfinderHeight) => {
            const minDim = Math.min(viewfinderWidth, viewfinderHeight);
            return { width: Math.floor(minDim * 0.85), height: Math.floor(minDim * 0.85) };
          },
          aspectRatio: 1.0
        },
        (decodedText) => {
          handleDecodedCode(decodedText);
        },
        (_errorMessage) => {
          // ignore scan frame misses
        }
      );

      setIsScanning(true);
    } catch (err: any) {
      console.warn('Camera initiation notice:', err);
      setCameraError(err?.message || 'Could not start camera. Please enable webcam/camera access permissions.');
      setIsScanning(false);
    }
  };

  // Stop Camera
  const stopCamera = async () => {
    if (html5QrcodeRef.current && isScanning) {
      try {
        await html5QrcodeRef.current.stop();
        html5QrcodeRef.current.clear();
      } catch (err) {
        console.warn('Stop scanner warning:', err);
      }
    }
    html5QrcodeRef.current = null;
    setIsScanning(false);
  };

  // Mount/Unmount & Camera enumeration
  useEffect(() => {
    if (isOpen) {
      Html5Qrcode.getCameras()
        .then(devices => {
          if (devices && devices.length > 0) {
            setCameras(devices);
            // Default to back/environment camera if available
            const backCam = devices.find(d => d.label.toLowerCase().includes('back') || d.label.toLowerCase().includes('environment'));
            const camId = backCam ? backCam.id : devices[0].id;
            setSelectedCameraId(camId);
            startCamera(camId);
          } else {
            startCamera();
          }
        })
        .catch(err => {
          console.warn('Error fetching cameras:', err);
          startCamera();
        });
    } else {
      stopCamera();
      setLastScanned(null);
    }

    return () => {
      stopCamera();
    };
  }, [isOpen]);

  // Handle manual input submit (USB Barcode Gun scanner or keyboard input)
  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualInput.trim()) return;
    handleDecodedCode(manualInput.trim());
    setManualInput('');
  };

  // Handle uploaded ID Card image file
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const html5Qrcode = new Html5Qrcode('file-qr-temp-reader');
      const result = await html5Qrcode.scanFile(file, true);
      if (result) {
        handleDecodedCode(result);
      }
      html5Qrcode.clear();
    } catch (err) {
      playChime(false);
      alert('Could not read QR code from this image. Please ensure the QR code on the ID card is clear and well lit.');
    } finally {
      e.target.value = '';
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md z-50 flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
      <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-4xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white p-4 sm:p-5 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-400">
              <QrCode size={22} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-extrabold text-base sm:text-lg tracking-tight text-white flex items-center gap-1.5">
                  Offline QR ID Card Attendance Scanner
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500 text-slate-950 tracking-wider uppercase">
                  100% Offline
                </span>
              </div>
              <p className="text-xs text-slate-300">
                شاگردن ۽ استادن جي آءِ ڊي ڪارڊ مان خودڪار لائيو حاضري ۽ وائيس انائونسمينٽ
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Voice Language Selector */}
            <select
              value={voiceLanguage}
              onChange={(e) => setVoiceLanguage(e.target.value as any)}
              className="bg-slate-800 border border-slate-700 text-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-semibold focus:ring-2 focus:ring-emerald-400"
              title="Voice Announcement Language"
            >
              <option value="urdu">🗣️ Urdu / Roman (اردو)</option>
              <option value="sindhi_roman">🗣️ Sindhi (سنڌي)</option>
              <option value="english">🗣️ English</option>
            </select>

            {/* Voice toggle */}
            <button
              onClick={() => setVoiceEnabled(!voiceEnabled)}
              className={`p-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                voiceEnabled
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                  : 'bg-slate-800 border-slate-700 text-slate-400'
              }`}
              title={voiceEnabled ? 'Voice is Enabled (آواز آن آهي)' : 'Voice is Muted (آواز بند آهي)'}
            >
              {voiceEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
              <span className="hidden sm:inline">{voiceEnabled ? 'Voice On' : 'Voice Off'}</span>
            </button>

            <button
              onClick={onClose}
              className="p-2 rounded-xl bg-slate-800/80 hover:bg-slate-800 text-slate-300 hover:text-white transition-all cursor-pointer"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Mode Selector & Status Bar */}
        <div className="bg-slate-100 border-b border-slate-200 px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1">
            <span className="font-bold text-slate-600 mr-1 text-[11px]">Scan Target:</span>
            <button
              type="button"
              onClick={() => setActiveMode('all')}
              className={`px-3 py-1 rounded-lg font-bold text-xs transition-all cursor-pointer ${
                activeMode === 'all'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              All (شاگرد ۽ استاد)
            </button>
            <button
              type="button"
              onClick={() => setActiveMode('students')}
              className={`px-3 py-1 rounded-lg font-bold text-xs transition-all cursor-pointer ${
                activeMode === 'students'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              Students Only (شاگرد)
            </button>
            <button
              type="button"
              onClick={() => setActiveMode('teachers')}
              className={`px-3 py-1 rounded-lg font-bold text-xs transition-all cursor-pointer ${
                activeMode === 'teachers'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              Teachers Only (استاد)
            </button>
          </div>

          <div className="flex items-center gap-3 text-slate-600 text-[11px] font-medium">
            <span className="flex items-center gap-1">
              <Clock size={13} className="text-slate-500" />
              <span>Today: <strong className="font-mono text-slate-900">{todayDateStr}</strong></span>
            </span>
            <span className="flex items-center gap-1">
              <UserCheck size={13} className="text-emerald-600" />
              <span>Marked Today: <strong className="font-mono text-emerald-800">{scanHistory.length}</strong></span>
            </span>
          </div>
        </div>

        {/* Main Body */}
        <div className="p-4 sm:p-5 flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left Column: Live Camera Viewfinder */}
          <div className="lg:col-span-7 flex flex-col space-y-3">
            {/* Viewport Box */}
            <div className="relative bg-slate-950 rounded-2xl overflow-hidden border-2 border-slate-800 aspect-square sm:aspect-auto sm:h-[320px] flex items-center justify-center shadow-inner">
              <div id={scannerContainerId} className="w-full h-full object-cover"></div>

              {/* Scanning Laser Animation Overlay */}
              {isScanning && (
                <div className="absolute inset-0 pointer-events-none flex flex-col items-center justify-center">
                  <div className="w-[230px] h-[230px] border-2 border-emerald-400 rounded-2xl relative shadow-2xl">
                    <div className="absolute top-0 left-0 w-6 h-6 border-t-4 border-l-4 border-emerald-400 -mt-1 -ml-1 rounded-tl-lg"></div>
                    <div className="absolute top-0 right-0 w-6 h-6 border-t-4 border-r-4 border-emerald-400 -mt-1 -mr-1 rounded-tr-lg"></div>
                    <div className="absolute bottom-0 left-0 w-6 h-6 border-b-4 border-l-4 border-emerald-400 -mb-1 -ml-1 rounded-bl-lg"></div>
                    <div className="absolute bottom-0 right-0 w-6 h-6 border-b-4 border-r-4 border-emerald-400 -mb-1 -mr-1 rounded-br-lg"></div>
                    
                    {/* Laser Line */}
                    <div className="w-full h-0.5 bg-gradient-to-r from-transparent via-emerald-400 to-transparent shadow-[0_0_12px_#34d399] animate-bounce mt-24"></div>
                  </div>

                  <span className="mt-3 text-[11px] font-bold text-white bg-slate-900/90 px-3 py-1 rounded-full border border-emerald-400/50 flex items-center gap-1.5 shadow-lg">
                    <Sparkles size={12} className="text-emerald-400 animate-spin" />
                    <span>Position ID Card QR Inside Frame (ڪارڊ سامهون رکو)</span>
                  </span>
                </div>
              )}

              {cameraError && (
                <div className="absolute inset-0 bg-slate-950/90 flex flex-col items-center justify-center p-6 text-center text-rose-300 space-y-3 z-10">
                  <AlertCircle size={36} className="text-rose-400" />
                  <p className="text-xs font-semibold">{cameraError}</p>
                  <button
                    onClick={() => startCamera(selectedCameraId)}
                    className="px-4 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-md"
                  >
                    <RefreshCw size={13} />
                    <span>Retry Camera Access</span>
                  </button>
                </div>
              )}
            </div>

            {/* Camera Switcher & Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
              {cameras.length > 1 ? (
                <select
                  value={selectedCameraId}
                  onChange={(e) => {
                    setSelectedCameraId(e.target.value);
                    startCamera(e.target.value);
                  }}
                  className="bg-slate-50 border border-slate-300 text-slate-800 rounded-xl px-2.5 py-1.5 text-xs font-medium focus:ring-2 focus:ring-indigo-500"
                >
                  {cameras.map(cam => (
                    <option key={cam.id} value={cam.id}>
                      📷 {cam.label || `Camera ${cam.id.slice(0, 5)}`}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="text-[11px] text-slate-500 font-medium flex items-center gap-1">
                  <Camera size={13} className="text-emerald-600" />
                  <span>Webcam / Camera Active</span>
                </span>
              )}

              {/* Upload ID Card file button */}
              <label className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-xl text-xs flex items-center gap-1.5 cursor-pointer border border-slate-300 transition-colors">
                <Upload size={13} className="text-indigo-600" />
                <span>Upload Card Image</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>
              <div id="file-qr-temp-reader" className="hidden"></div>
            </div>

            {/* Manual Barcode Gun or Keyboard Input Form */}
            <form onSubmit={handleManualSubmit} className="pt-2 flex items-center gap-2">
              <input
                type="text"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder="Or scan with USB barcode scanner gun / enter GR or PNO..."
                className="flex-1 bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 font-mono focus:ring-2 focus:ring-indigo-500"
              />
              <button
                type="submit"
                className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer shrink-0"
              >
                Submit Code
              </button>
            </form>
          </div>

          {/* Right Column: Last Scanned Confirmation Card & Session Log */}
          <div className="lg:col-span-5 flex flex-col space-y-3">
            {/* Prominent Real-time Result Card */}
            {lastScanned ? (
              <div className={`rounded-2xl p-4 border-2 shadow-lg transition-all animate-in zoom-in-95 ${
                lastScanned.alreadyMarked
                  ? 'bg-amber-50 border-amber-300 text-amber-950'
                  : 'bg-emerald-50 border-emerald-400 text-emerald-950'
              }`}>
                <div className="flex items-center justify-between pb-2 border-b border-emerald-200/60">
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 size={18} className={lastScanned.alreadyMarked ? 'text-amber-600' : 'text-emerald-600'} />
                    <span className="font-black text-xs uppercase tracking-wider">
                      {lastScanned.alreadyMarked ? 'ALREADY MARKED (اڳ ۾ لڳل)' : 'ATTENDANCE MARKED (حاضري منظور)'}
                    </span>
                  </div>
                  <span className={`text-[10px] font-black px-2 py-0.5 rounded-full uppercase border ${
                    lastScanned.type === 'student'
                      ? 'bg-blue-100 text-blue-900 border-blue-300'
                      : 'bg-purple-100 text-purple-900 border-purple-300'
                  }`}>
                    {lastScanned.badge}
                  </span>
                </div>

                <div className="flex items-center gap-3.5 pt-3">
                  {lastScanned.photoUrl ? (
                    <img
                      src={lastScanned.photoUrl}
                      alt={lastScanned.name}
                      className="w-14 h-14 rounded-2xl object-cover border-2 border-emerald-500 shadow-md shrink-0"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-2xl bg-emerald-200 border-2 border-emerald-400 flex items-center justify-center font-black text-emerald-900 text-lg shrink-0">
                      {lastScanned.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}

                  <div className="flex-1 min-w-0">
                    <h4 className="font-extrabold text-sm sm:text-base text-slate-900 truncate">
                      {lastScanned.name}
                    </h4>
                    {lastScanned.fatherName && (
                      <p className="text-xs text-slate-700 truncate">
                        S/O, D/O: <strong>{lastScanned.fatherName}</strong>
                      </p>
                    )}
                    <p className="text-[11px] text-slate-600 font-mono truncate mt-0.5">
                      {lastScanned.subtitle}
                    </p>
                  </div>
                </div>

                {/* Voice Status Indicator */}
                <div className="mt-3 p-2 bg-white/80 border border-emerald-200 rounded-xl flex items-center justify-between text-xs">
                  <div className="flex items-center gap-1.5 text-emerald-900 font-bold">
                    <Mic size={14} className={isSpeaking ? 'text-rose-500 animate-pulse' : 'text-emerald-600'} />
                    <span>Voice Confirmed:</span>
                  </div>
                  <span className="font-medium text-[11px] text-slate-700 italic">
                    "{lastScanned.type === 'student' ? 'Student' : 'Teacher'} {lastScanned.name} {voiceLanguage === 'sindhi_roman' ? 'ji attendance lagi vayi aahe' : 'ki attendance lag chuki hai'}."
                  </span>
                </div>
              </div>
            ) : (
              <div className="bg-slate-50 border-2 border-dashed border-slate-300 rounded-2xl p-6 text-center text-slate-400 space-y-2 flex flex-col items-center justify-center">
                <QrCode size={38} className="text-slate-300" />
                <p className="text-xs font-bold text-slate-600">Waiting for QR Code...</p>
                <p className="text-[11px] text-slate-500 max-w-xs">
                  Point any Student ID Card or Teacher Credential QR code directly at the camera.
                </p>
              </div>
            )}

            {/* Session Live Log */}
            <div className="flex-1 flex flex-col min-h-0 bg-slate-50 rounded-2xl border border-slate-200 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                  <CheckCheck size={14} className="text-emerald-600" />
                  <span>Session Scan History ({scanHistory.length})</span>
                </span>
                {scanHistory.length > 0 && (
                  <button
                    onClick={() => setScanHistory([])}
                    className="text-[10px] text-rose-600 font-semibold hover:underline cursor-pointer"
                  >
                    Clear History
                  </button>
                )}
              </div>

              <div className="flex-1 overflow-y-auto max-h-52 space-y-1.5 custom-scrollbar pr-1">
                {scanHistory.length > 0 ? (
                  scanHistory.map((item, idx) => (
                    <div
                      key={idx}
                      className="p-2 bg-white rounded-xl border border-slate-200 flex items-center justify-between gap-2 text-xs shadow-2xs hover:border-emerald-300"
                    >
                      <div className="flex items-center gap-2 truncate">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${item.type === 'student' ? 'bg-blue-500' : 'bg-purple-500'}`}></span>
                        <div className="truncate">
                          <p className="font-bold text-slate-900 truncate text-[11.5px]">{item.name}</p>
                          <p className="text-[10px] text-slate-500 font-mono truncate">{item.subtitle}</p>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <span className="text-[10px] font-mono font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                          {item.timestamp}
                        </span>
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="text-center py-6 text-slate-400 text-[11px] italic">
                    No scans in this session yet.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="bg-slate-100 border-t border-slate-200 px-5 py-3 flex flex-wrap items-center justify-between gap-2 shrink-0 text-xs">
          <div className="flex items-center gap-2 text-slate-600 text-[11px]">
            <HelpCircle size={14} className="text-indigo-600 shrink-0" />
            <span>
              Voice feedback speaks aloud completely offline without internet using the device's native Speech Engine.
            </span>
          </div>

          <button
            onClick={onClose}
            className="px-5 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs transition-all shadow-xs cursor-pointer"
          >
            Close Scanner
          </button>
        </div>
      </div>
    </div>
  );
};
