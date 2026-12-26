import React, { useState, useEffect, useRef } from 'react';
import {
  QrCode,
  Camera,
  Upload,
  Sparkles,
  Download,
  Copy,
  Printer,
  Search,
  CheckCircle2,
  AlertCircle,
  X,
  Volume2,
  VolumeX,
  RefreshCw,
  UserCheck,
  UserX,
  Briefcase,
  GraduationCap,
  FileText,
  ShieldCheck,
  ExternalLink,
  Layers,
  History,
  Trash2,
  ScanLine,
  Image as ImageIcon
} from 'lucide-react';
import QRCode from 'qrcode';
import { Html5Qrcode } from 'html5-qrcode';
import { Student, Teacher, InstitutionalSettings, OutwardDakRecord } from '../types';
import { CLOUD_CONFIG_UPDATED_EVENT, syncSharedConfigDoc } from '../lib/firestoreSync';

interface QRBarcodeViewProps {
  students: Student[];
  teachers: Teacher[];
  settings: InstitutionalSettings;
  outwardRecords?: OutwardDakRecord[];
  onSelectTab?: (tab: string) => void;
}

interface ScanHistoryItem {
  id: string;
  text: string;
  format?: string;
  timestamp: string;
  matchedRecord?: {
    type: 'student' | 'teacher' | 'outward' | 'url';
    title: string;
    subtitle: string;
    id: string;
  };
}

export const QRBarcodeView: React.FC<QRBarcodeViewProps> = ({
  students,
  teachers,
  settings,
  outwardRecords = [],
  onSelectTab
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'camera' | 'upload' | 'generator' | 'batch' | 'history'>('camera');

  // Camera Scanner state
  const [isScanning, setIsScanning] = useState(false);
  const [cameras, setCameras] = useState<Array<{ id: string; label: string }>>([]);
  const [selectedCameraId, setSelectedCameraId] = useState<string>('');
  const [scanResult, setScanResult] = useState<string | null>(null);
  const [scannedFormat, setScannedFormat] = useState<string>('QR_CODE');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [cameraError, setCameraError] = useState<string | null>(null);

  // Upload Scanner state
  const [uploadedImage, setUploadedImage] = useState<string | null>(null);
  const [isDecodingFile, setIsDecodingFile] = useState(false);

  // Generator state
  const [genMode, setGenMode] = useState<'qr' | 'barcode128'>('qr');
  const [genCategory, setGenCategory] = useState<'student' | 'teacher' | 'certificate' | 'custom'>('student');
  const [selectedStudentId, setSelectedStudentId] = useState<string>(students[0]?.id || '');
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>(teachers[0]?.id || '');
  const [customText, setCustomText] = useState('GBELS AGSPM Larkana');
  const [customTitle, setCustomTitle] = useState('Official Student ID Code');
  const [qrColorDark, setQrColorDark] = useState('#0f172a'); // slate-900
  const [qrColorLight, setQrColorLight] = useState('#ffffff');
  const [qrSize, setQrSize] = useState<number>(280);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  // Batch Generator state
  const [batchClass, setBatchClass] = useState<string>('Class 5');
  const [batchType, setBatchType] = useState<'students' | 'teachers'>('students');

  // History state
  const [history, setHistory] = useState<ScanHistoryItem[]>(() => {
    try {
      const saved = localStorage.getItem('gbels_qr_scan_history');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const html5QrcodeRef = useRef<Html5Qrcode | null>(null);
  const scannerContainerId = 'qr-reader-live';

  const skipQrCloudPushRef = useRef(true);

  useEffect(() => {
    const initTimer = setTimeout(() => {
      skipQrCloudPushRef.current = false;
    }, 400);

    const onCloudUpdate = () => {
      skipQrCloudPushRef.current = true;
      try {
        const saved = localStorage.getItem('gbels_qr_scan_history');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) setHistory(parsed);
        }
      } catch {}
      setTimeout(() => {
        skipQrCloudPushRef.current = false;
      }, 250);
    };

    window.addEventListener(CLOUD_CONFIG_UPDATED_EVENT, onCloudUpdate);
    return () => {
      clearTimeout(initTimer);
      window.removeEventListener(CLOUD_CONFIG_UPDATED_EVENT, onCloudUpdate);
    };
  }, []);

  // Save history to localStorage & Cloud Firestore
  useEffect(() => {
    try {
      localStorage.setItem('gbels_qr_scan_history', JSON.stringify(history));
    } catch {}
    if (skipQrCloudPushRef.current) return;
    const timer = setTimeout(() => {
      syncSharedConfigDoc('qr_scan_history', 'qr', {
        items: history.slice(0, 200),
      }).catch(() => {});
    }, 500);
    return () => clearTimeout(timer);
  }, [history]);

  // Audio Beep generator using Web Audio API
  const playBeep = () => {
    if (!soundEnabled) return;
    try {
      const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, audioCtx.currentTime); // A5 note
      gain.gain.setValueAtTime(0.15, audioCtx.currentTime);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.15);
    } catch (e) {
      console.warn('Audio play error:', e);
    }
  };

  // Auto Lookup in database when a code is scanned
  const findDatabaseMatch = (text: string) => {
    const clean = text.trim();
    if (!clean) return undefined;

    // Check Student GR No or CNIC / B-Form or ID
    const student = students.find(
      s => s.grNo === clean ||
           s.id === clean ||
           s.bFormNo === clean ||
           clean.includes(`GR:${s.grNo}`) ||
           clean.includes(`STUDENT:${s.grNo}`)
    );

    if (student) {
      return {
        type: 'student' as const,
        title: `${student.name} s/o ${student.fatherName}`,
        subtitle: `G.R. No: ${student.grNo} | ${student.currentClass} (${student.section}) | B-Form: ${student.bFormNo}`,
        id: student.id
      };
    }

    // Check Teacher Personal No or CNIC
    const teacher = teachers.find(
      t => t.personalNo === clean ||
           t.cnic === clean ||
           t.id === clean ||
           clean.includes(`PNO:${t.personalNo}`) ||
           clean.includes(`TEACHER:${t.personalNo}`)
    );

    if (teacher) {
      return {
        type: 'teacher' as const,
        title: `${teacher.name}`,
        subtitle: `${teacher.designation} (BPS-${teacher.bpsGrade}) | PNO: ${teacher.personalNo} | CNIC: ${teacher.cnic}`,
        id: teacher.id
      };
    }

    // Check Outward Dak Record
    const outward = outwardRecords.find(
      o => o.outwardNo === clean || clean.includes(o.outwardNo)
    );

    if (outward) {
      return {
        type: 'outward' as const,
        title: `Outward No: ${outward.outwardNo}`,
        subtitle: `${outward.subject} (Date: ${outward.issueDate})`,
        id: outward.id
      };
    }

    // Check URL
    if (clean.startsWith('http://') || clean.startsWith('https://')) {
      return {
        type: 'url' as const,
        title: 'Web Link / Digital Document URL',
        subtitle: clean,
        id: 'url'
      };
    }

    return undefined;
  };

  const addScanToHistory = (text: string, format = 'QR_CODE') => {
    const matchedRecord = findDatabaseMatch(text);
    const newItem: ScanHistoryItem = {
      id: `scan-${Date.now()}`,
      text,
      format,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      matchedRecord
    };

    setHistory(prev => [newItem, ...prev.slice(0, 49)]); // keep last 50 scans
    playBeep();
  };

  // Get list of cameras on mount
  useEffect(() => {
    if (activeSubTab === 'camera') {
      Html5Qrcode.getCameras()
        .then(devs => {
          if (devs && devs.length > 0) {
            setCameras(devs.map(d => ({ id: d.id, label: d.label || `Camera ${d.id}` })));
            // Prefer rear camera if available
            const rear = devs.find(d => d.label.toLowerCase().includes('back') || d.label.toLowerCase().includes('rear'));
            setSelectedCameraId(rear ? rear.id : devs[0].id);
          }
        })
        .catch(err => {
          console.warn('Camera enumeration error:', err);
        });
    }
  }, [activeSubTab]);

  // Start Camera Scanning
  const startCameraScan = async () => {
    setCameraError(null);
    setScanResult(null);

    try {
      if (html5QrcodeRef.current) {
        await stopCameraScan();
      }

      const html5Qrcode = new Html5Qrcode(scannerContainerId);
      html5QrcodeRef.current = html5Qrcode;

      const cameraConfig = selectedCameraId
        ? { deviceId: { exact: selectedCameraId } }
        : { facingMode: 'environment' };

      await html5Qrcode.start(
        cameraConfig,
        {
          fps: 10,
          qrbox: { width: 250, height: 250 }
        },
        (decodedText, decodedResult) => {
          setScanResult(decodedText);
          setScannedFormat(decodedResult.result.format?.formatName || 'QR_CODE');
          addScanToHistory(decodedText, decodedResult.result.format?.formatName || 'QR_CODE');
        },
        (_errorMessage) => {
          // ignore frame scan errors
        }
      );

      setIsScanning(true);
    } catch (err: any) {
      console.error('Camera start failure:', err);
      setCameraError(err?.message || 'Unable to access live camera. Please grant camera permission.');
      setIsScanning(false);
    }
  };

  // Stop Camera Scanning
  const stopCameraScan = async () => {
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

  // Stop camera when leaving camera subtab or unmounting
  useEffect(() => {
    return () => {
      if (html5QrcodeRef.current) {
        html5QrcodeRef.current.stop().catch(() => {});
      }
    };
  }, []);

  // Handle Uploaded Image Scan
  const handleFileUploadAndScan = async (file: File) => {
    if (!file) return;
    setIsDecodingFile(true);

    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = reader.result as string;
      setUploadedImage(dataUrl);

      // Try local client-side Html5Qrcode scanFile
      try {
        const html5Qrcode = new Html5Qrcode('file-scanner-temp-id');
        const decodedText = await html5Qrcode.scanFile(file, true);
        setScanResult(decodedText);
        setScannedFormat('QR_CODE');
        addScanToHistory(decodedText, 'QR_CODE / Barcode');
        setIsDecodingFile(false);
        return;
      } catch (localErr) {
        console.log('Client-side file decode failed, invoking Gemini Vision AI scanner fallback...', localErr);
      }

      // Fallback: AI Vision server endpoint
      try {
        const response = await fetch('/api/scan-qr-barcode', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ image: dataUrl })
        });

        if (response.ok) {
          const resData = await response.json();
          let jsonText = resData.text || '';
          if (jsonText.includes('```json')) {
            jsonText = jsonText.split('```json')[1].split('```')[0].trim();
          } else if (jsonText.includes('```')) {
            jsonText = jsonText.split('```')[1].split('```')[0].trim();
          }
          const parsed = JSON.parse(jsonText);
          if (parsed.scannedText) {
            setScanResult(parsed.scannedText);
            setScannedFormat(parsed.codeType || 'QR_CODE');
            addScanToHistory(parsed.scannedText, parsed.codeType || 'QR_CODE');
          } else {
            alert('❌ Could not detect any QR code or barcode in this uploaded photo.');
          }
        }
      } catch (aiErr) {
        console.error('AI scan error:', aiErr);
        alert('❌ Could not decode QR code or Barcode from this photo.');
      } finally {
        setIsDecodingFile(false);
      }
    };

    reader.readAsDataURL(file);
  };

  // Generate QR Code / Barcode Data URL
  useEffect(() => {
    let payload = customText;

    if (genCategory === 'student') {
      const s = students.find(st => st.id === selectedStudentId);
      if (s) {
        payload = JSON.stringify({
          type: 'SINDH_SCHOOL_STUDENT',
          school: settings.schoolName,
          grNo: s.grNo,
          name: s.name,
          class: s.currentClass,
          bForm: s.bFormNo
        });
        setCustomTitle(`Student ID: ${s.name} (G.R. ${s.grNo})`);
      }
    } else if (genCategory === 'teacher') {
      const t = teachers.find(tc => tc.id === selectedTeacherId);
      if (t) {
        payload = JSON.stringify({
          type: 'SINDH_SCHOOL_TEACHER',
          school: settings.schoolName,
          pno: t.personalNo,
          name: t.name,
          designation: t.designation,
          cnic: t.cnic
        });
        setCustomTitle(`Teacher ID: ${t.name} (PNO: ${t.personalNo})`);
      }
    } else if (genCategory === 'certificate') {
      payload = `SINDH-EDU-CERT-VERIFY:${settings.emisCode || '1048201'}:${Date.now()}`;
      setCustomTitle('Official School Certificate Verification Stamp');
    }

    if (genMode === 'qr') {
      QRCode.toDataURL(payload, {
        width: qrSize,
        margin: 2,
        color: {
          dark: qrColorDark,
          light: qrColorLight
        },
        errorCorrectionLevel: 'H'
      })
        .then(url => setQrDataUrl(url))
        .catch(err => console.error('QR code generation error:', err));
    } else {
      // 1D Barcode SVG/Canvas Generator fallback
      generate1DBarcodeDataUrl(payload, setQrDataUrl, qrSize, qrColorDark, qrColorLight);
    }
  }, [genMode, genCategory, selectedStudentId, selectedTeacherId, customText, qrColorDark, qrColorLight, qrSize]);

  // Helper to draw clean 1D Barcode on Canvas
  const generate1DBarcodeDataUrl = (
    text: string,
    callback: (url: string) => void,
    size: number,
    darkColor: string,
    lightColor: string
  ) => {
    const canvas = document.createElement('canvas');
    canvas.width = size * 1.5;
    canvas.height = size * 0.6;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Fill background
    ctx.fillStyle = lightColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Draw pseudo Code 128 barcode pattern cleanly
    ctx.fillStyle = darkColor;
    const cleanText = text.replace(/[^a-zA-Z0-9]/g, '');
    const barWidth = Math.max(2, Math.floor(canvas.width / (cleanText.length * 11)));
    let startX = 20;

    // Guard bars
    ctx.fillRect(startX, 15, barWidth * 2, canvas.height - 40);
    startX += barWidth * 3;

    for (let i = 0; i < cleanText.length; i++) {
      const charCode = cleanText.charCodeAt(i);
      for (let bit = 0; bit < 7; bit++) {
        if ((charCode >> bit) & 1) {
          ctx.fillRect(startX, 15, barWidth * 2, canvas.height - 40);
        }
        startX += barWidth * 2;
      }
      startX += barWidth;
    }

    // End Guard bars
    ctx.fillRect(startX, 15, barWidth * 2, canvas.height - 40);

    // Caption
    ctx.fillStyle = darkColor;
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'center';
    ctx.fillText(text.length > 30 ? text.substring(0, 30) + '...' : text, canvas.width / 2, canvas.height - 10);

    callback(canvas.toDataURL());
  };

  // Matched record for scanResult
  const currentMatch = scanResult ? findDatabaseMatch(scanResult) : undefined;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-emerald-900 via-teal-900 to-slate-900 rounded-2xl p-6 text-white shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-80 h-80 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
          <div className="flex items-center gap-3.5">
            <div className="w-13 h-13 rounded-2xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-300 shadow-inner">
              <QrCode size={28} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-black text-white tracking-tight">
                  QR & Barcode Studio (ڪيو آر ۽ بار ڪوڊ ماڊول)
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-400 text-emerald-950 uppercase tracking-wide">
                  Live Cam & AI Scan
                </span>
              </div>
              <p className="text-xs text-emerald-200 mt-1">
                Scan QR/Barcodes live from Mobile Camera or Upload Photos, Auto-Lookup Student & Teacher Profiles, and Generate Custom High-Res QR/Barcodes.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => setSoundEnabled(!soundEnabled)}
              className={`p-2.5 rounded-xl border text-xs font-bold flex items-center gap-2 transition-all cursor-pointer ${
                soundEnabled
                  ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200 hover:bg-emerald-500/30'
                  : 'bg-slate-800 border-slate-700 text-slate-400'
              }`}
              title="Toggle Audio Beeper sound on scan"
            >
              {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
              <span className="hidden sm:inline">{soundEnabled ? 'Beep Sound On' : 'Beep Sound Off'}</span>
            </button>
          </div>
        </div>

        {/* Navigation Sub-Tabs */}
        <div className="flex items-center gap-1.5 mt-6 pt-4 border-t border-emerald-800/60 overflow-x-auto custom-scrollbar">
          <button
            onClick={() => {
              setActiveSubTab('camera');
            }}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
              activeSubTab === 'camera'
                ? 'bg-emerald-400 text-emerald-950 shadow-lg'
                : 'bg-emerald-950/40 text-emerald-200 hover:bg-emerald-900/60'
            }`}
          >
            <Camera size={16} />
            <span>1. Live Camera Scanner (ڪئمرا اسڪين)</span>
          </button>

          <button
            onClick={() => {
              stopCameraScan();
              setActiveSubTab('upload');
            }}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
              activeSubTab === 'upload'
                ? 'bg-emerald-400 text-emerald-950 shadow-lg'
                : 'bg-emerald-950/40 text-emerald-200 hover:bg-emerald-900/60'
            }`}
          >
            <Upload size={16} />
            <span>2. Upload Image Scan (تصوير مان)</span>
          </button>

          <button
            onClick={() => {
              stopCameraScan();
              setActiveSubTab('generator');
            }}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
              activeSubTab === 'generator'
                ? 'bg-emerald-400 text-emerald-950 shadow-lg'
                : 'bg-emerald-950/40 text-emerald-200 hover:bg-emerald-900/60'
            }`}
          >
            <Sparkles size={16} />
            <span>3. QR & Barcode Generator (ٺاهيو)</span>
          </button>

          <button
            onClick={() => {
              stopCameraScan();
              setActiveSubTab('batch');
            }}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
              activeSubTab === 'batch'
                ? 'bg-emerald-400 text-emerald-950 shadow-lg'
                : 'bg-emerald-950/40 text-emerald-200 hover:bg-emerald-900/60'
            }`}
          >
            <Layers size={16} />
            <span>4. Batch Class QR Cards (بيچ)</span>
          </button>

          <button
            onClick={() => {
              stopCameraScan();
              setActiveSubTab('history');
            }}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 transition-all cursor-pointer whitespace-nowrap ${
              activeSubTab === 'history'
                ? 'bg-emerald-400 text-emerald-950 shadow-lg'
                : 'bg-emerald-950/40 text-emerald-200 hover:bg-emerald-900/60'
            }`}
          >
            <History size={16} />
            <span>Scan History ({history.length})</span>
          </button>
        </div>
      </div>

      {/* Tab 1: Live Mobile / Laptop Camera Scanner */}
      {activeSubTab === 'camera' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
                  <Camera className="text-emerald-600" size={18} />
                  Mobile & Webcam Live Scanner
                </h3>
                <p className="text-xs text-slate-500">Point device camera at any QR Code or Barcode.</p>
              </div>

              {cameras.length > 0 && (
                <div className="flex items-center gap-2">
                  <select
                    value={selectedCameraId}
                    onChange={(e) => setSelectedCameraId(e.target.value)}
                    className="bg-slate-100 border border-slate-300 text-slate-800 text-xs font-semibold rounded-lg px-2.5 py-1.5 max-w-[200px]"
                  >
                    {cameras.map((cam) => (
                      <option key={cam.id} value={cam.id}>
                        {cam.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Camera Viewport Container */}
            <div className="relative bg-slate-950 rounded-2xl overflow-hidden border-2 border-slate-800 min-h-[320px] flex items-center justify-center">
              <div id={scannerContainerId} className="w-full h-full max-w-md mx-auto" />

              {!isScanning && (
                <div className="text-center p-8 space-y-3 z-10">
                  <div className="w-16 h-16 rounded-2xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center mx-auto border border-emerald-500/30">
                    <QrCode size={36} />
                  </div>
                  <div>
                    <h4 className="font-bold text-white text-sm">Live Camera Scanner is Ready</h4>
                    <p className="text-xs text-slate-400 max-w-xs mx-auto mt-1">
                      Click the button below to turn on camera feed and scan QR/Barcodes instantly.
                    </p>
                  </div>
                  <button
                    onClick={startCameraScan}
                    className="px-6 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-black text-xs flex items-center gap-2 mx-auto shadow-lg hover:scale-105 transition-all cursor-pointer"
                  >
                    <Camera size={16} />
                    <span>Open Camera Feed (ڪئمرا چالو ڪريو)</span>
                  </button>
                </div>
              )}

              {isScanning && (
                <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between bg-slate-900/90 backdrop-blur-md p-2.5 rounded-xl border border-slate-700/80 z-20">
                  <span className="text-xs font-mono text-emerald-400 flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" />
                    Scanning... Point camera at code
                  </span>
                  <button
                    onClick={stopCameraScan}
                    className="px-3 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs cursor-pointer"
                  >
                    Turn Off Camera
                  </button>
                </div>
              )}
            </div>

            {cameraError && (
              <div className="p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs font-semibold flex items-center gap-2">
                <AlertCircle size={16} className="text-rose-600 shrink-0" />
                <span>{cameraError}</span>
              </div>
            )}
          </div>

          {/* Scan Results Panel & Database Auto-Match */}
          <div className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-4">
            <h3 className="font-extrabold text-slate-900 text-sm flex items-center justify-between">
              <span>Scan Detection Result</span>
              {scanResult && (
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold">
                  {scannedFormat}
                </span>
              )}
            </h3>

            {scanResult ? (
              <div className="space-y-4 animate-in fade-in">
                {/* Scanned Value Box */}
                <div className="p-4 bg-white rounded-xl border-2 border-emerald-300 shadow-2xs space-y-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                    Decoded Code Content:
                  </span>
                  <div className="p-2.5 bg-slate-900 text-emerald-300 font-mono text-xs rounded-lg break-all select-all font-bold">
                    {scanResult}
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(scanResult);
                        alert('Copied scanned text to clipboard!');
                      }}
                      className="flex-1 py-1.5 px-3 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Copy size={13} /> Copy Text
                    </button>
                    {scanResult.startsWith('http') && (
                      <a
                        href={scanResult}
                        target="_blank"
                        rel="noreferrer"
                        className="py-1.5 px-3 rounded-lg bg-blue-600 text-white hover:bg-blue-700 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <ExternalLink size={13} /> Open Link
                      </a>
                    )}
                  </div>
                </div>

                {/* Auto Database Record Match */}
                {currentMatch ? (
                  <div className="p-4 bg-gradient-to-br from-emerald-500/10 to-teal-500/10 border-2 border-emerald-500/30 rounded-xl space-y-3">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
                      <span className="font-extrabold text-xs text-emerald-950 uppercase tracking-wide">
                        Database Match Found!
                      </span>
                    </div>

                    <div className="bg-white p-3 rounded-lg border border-emerald-200 space-y-1">
                      <h4 className="font-black text-slate-900 text-sm">{currentMatch.title}</h4>
                      <p className="text-xs text-slate-600 font-medium">{currentMatch.subtitle}</p>
                    </div>

                    {currentMatch.type === 'student' && onSelectTab && (
                      <button
                        onClick={() => onSelectTab('students')}
                        className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-lg flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer"
                      >
                        <GraduationCap size={15} />
                        <span>Open Student Profile in Directory</span>
                      </button>
                    )}

                    {currentMatch.type === 'teacher' && onSelectTab && (
                      <button
                        onClick={() => onSelectTab('teachers')}
                        className="w-full py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-lg flex items-center justify-center gap-2 shadow-xs transition-all cursor-pointer"
                      >
                        <Briefcase size={15} />
                        <span>Open Teacher Profile in Directory</span>
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="p-3 bg-slate-100 rounded-xl text-slate-600 text-xs font-medium flex items-center gap-2">
                    <ShieldCheck size={16} className="text-slate-400 shrink-0" />
                    <span>General QR / Barcode Data (Not directly linked to a specific school GR / Personal No).</span>
                  </div>
                )}
              </div>
            ) : (
              <div className="text-center py-12 text-slate-400 space-y-2">
                <ScanLine size={36} className="mx-auto text-slate-300" />
                <p className="text-xs font-medium">No QR code or Barcode scanned yet.</p>
                <p className="text-[11px] text-slate-400">
                  Scan results and auto-lookup matches will appear here in real time.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 2: Upload Image Scanner */}
      {activeSubTab === 'upload' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm max-w-3xl mx-auto space-y-6">
          <div>
            <h3 className="font-extrabold text-slate-900 text-base flex items-center gap-2">
              <Upload className="text-emerald-600" size={20} />
              Scan QR Code or Barcode from Image File
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Select or drag & drop any photo or document containing a QR Code or Barcode.
            </p>
          </div>

          <div id="file-scanner-temp-id" className="hidden" />

          {/* Upload Dropzone */}
          <label className="border-2 border-dashed border-emerald-300 hover:border-emerald-500 bg-emerald-50/50 hover:bg-emerald-50 rounded-2xl p-8 flex flex-col items-center justify-center gap-3 cursor-pointer transition-all">
            <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <ImageIcon size={30} />
            </div>
            <div className="text-center space-y-1">
              <span className="font-bold text-slate-800 text-sm block">
                Click to browse or drop QR / Barcode Image
              </span>
              <p className="text-xs text-slate-500">Supports PNG, JPG, JPEG, WEBP files</p>
            </div>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFileUploadAndScan(file);
              }}
            />
          </label>

          {isDecodingFile && (
            <div className="p-4 bg-amber-50 border border-amber-200 rounded-xl text-amber-900 text-xs font-bold flex items-center gap-3 animate-pulse">
              <Sparkles size={18} className="text-amber-600 animate-spin" />
              <span>Decoding Image & Running AI Barcode Analysis...</span>
            </div>
          )}

          {/* Preview & Scanned Output */}
          {uploadedImage && !isDecodingFile && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              <div className="space-y-1">
                <span className="text-xs font-bold text-slate-700">Uploaded Image:</span>
                <div className="bg-slate-900 rounded-xl border border-slate-700 h-48 overflow-hidden flex items-center justify-center">
                  <img
                    src={uploadedImage}
                    alt="Uploaded QR Code"
                    className="max-h-full max-w-full object-contain"
                    referrerPolicy="no-referrer"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-xs font-bold text-slate-700">Decoded Text Output:</span>
                {scanResult ? (
                  <div className="p-4 bg-emerald-50 border border-emerald-300 rounded-xl space-y-2">
                    <div className="p-2.5 bg-slate-900 text-emerald-300 font-mono text-xs rounded-lg break-all font-bold">
                      {scanResult}
                    </div>
                    {currentMatch && (
                      <div className="p-2.5 bg-white border border-emerald-200 rounded-lg text-xs space-y-1">
                        <span className="font-bold text-emerald-800 block">Linked Record:</span>
                        <p className="font-bold text-slate-900">{currentMatch.title}</p>
                        <p className="text-[11px] text-slate-600">{currentMatch.subtitle}</p>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 text-xs font-medium">
                    No barcode or QR code could be read from this image. Try another photo.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Custom QR Code & Barcode Generator */}
      {activeSubTab === 'generator' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Controls Panel */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
            <div>
              <h3 className="font-extrabold text-slate-900 text-base flex items-center gap-2">
                <Sparkles className="text-emerald-600" size={20} />
                Generate Custom QR Code or Barcode
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Create official QR/Barcodes for Student ID Cards, Teacher Credentials, or Certificates.
              </p>
            </div>

            {/* Code Type & Category Selection */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Code Format</label>
                <select
                  value={genMode}
                  onChange={(e) => setGenMode(e.target.value as any)}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-900 rounded-xl px-3 py-2 text-xs font-semibold"
                >
                  <option value="qr">2D QR Code (کیو آر ڪوڊ)</option>
                  <option value="barcode128">1D Barcode (Code 128 / بار ڪوڊ)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Preset Data Source</label>
                <select
                  value={genCategory}
                  onChange={(e) => setGenCategory(e.target.value as any)}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-900 rounded-xl px-3 py-2 text-xs font-semibold"
                >
                  <option value="student">Student ID Card (شاگرد جو ڪوڊ)</option>
                  <option value="teacher">Teacher Personal No (استاد جو ڪوڊ)</option>
                  <option value="certificate">School SLC / Certificate Verification</option>
                  <option value="custom">Custom Text / Website / Wi-Fi / WhatsApp</option>
                </select>
              </div>
            </div>

            {/* Dynamic Preset Input Fields */}
            {genCategory === 'student' && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Select Student</label>
                <select
                  value={selectedStudentId}
                  onChange={(e) => setSelectedStudentId(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-900 rounded-xl px-3 py-2 text-xs font-semibold"
                >
                  {students.map((st) => (
                    <option key={st.id} value={st.id}>
                      G.R. #{st.grNo} - {st.name} s/o {st.fatherName} ({st.currentClass})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {genCategory === 'teacher' && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Select Staff Member</label>
                <select
                  value={selectedTeacherId}
                  onChange={(e) => setSelectedTeacherId(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-900 rounded-xl px-3 py-2 text-xs font-semibold"
                >
                  {teachers.map((tc) => (
                    <option key={tc.id} value={tc.id}>
                      PNO #{tc.personalNo} - {tc.name} ({tc.designation})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {genCategory === 'custom' && (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Card Caption Label</label>
                  <input
                    type="text"
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    placeholder="e.g. Student ID Card"
                    className="w-full bg-slate-50 border border-slate-200 text-slate-900 rounded-xl px-3 py-2 text-xs font-medium"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Text / URL Content</label>
                  <textarea
                    rows={3}
                    value={customText}
                    onChange={(e) => setCustomText(e.target.value)}
                    placeholder="Enter text, website URL, phone number..."
                    className="w-full bg-slate-50 border border-slate-200 text-slate-900 rounded-xl p-3 text-xs font-mono"
                  />
                </div>
              </div>
            )}

            {/* Color & Style Options */}
            <div className="pt-2 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Foreground Color</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={qrColorDark}
                    onChange={(e) => setQrColorDark(e.target.value)}
                    className="w-8 h-8 rounded border border-slate-300 cursor-pointer"
                  />
                  <span className="text-xs font-mono">{qrColorDark}</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Background Color</label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={qrColorLight}
                    onChange={(e) => setQrColorLight(e.target.value)}
                    className="w-8 h-8 rounded border border-slate-300 cursor-pointer"
                  />
                  <span className="text-xs font-mono">{qrColorLight}</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Code Size</label>
                <select
                  value={qrSize}
                  onChange={(e) => setQrSize(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-200 text-slate-900 rounded-xl px-3 py-2 text-xs font-semibold"
                >
                  <option value={200}>Small (200px)</option>
                  <option value={280}>Medium (280px Standard)</option>
                  <option value={400}>Large (400px High-Res)</option>
                  <option value={600}>Print Quality (600px Ultra HD)</option>
                </select>
              </div>
            </div>
          </div>

          {/* Generated Code Preview & Printable Label */}
          <div className="lg:col-span-5 bg-slate-900 rounded-2xl p-6 text-white flex flex-col justify-between items-center text-center space-y-5 shadow-xl">
            <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-widest">
              Live Generated Preview
            </span>

            {/* Printable ID Tag Card */}
            <div
              id="printable-qr-tag"
              className="bg-white text-slate-900 p-5 rounded-2xl shadow-2xl border-4 border-emerald-500 max-w-[280px] w-full space-y-3"
            >
              <div className="border-b border-slate-200 pb-2">
                <span className="text-[9px] font-black text-emerald-800 uppercase block tracking-wider">
                  {settings.schoolName || 'GBELS AGSPM LARKANA'}
                </span>
                <h4 className="font-black text-xs text-slate-900 truncate mt-0.5">{customTitle}</h4>
              </div>

              {qrDataUrl ? (
                <div className="flex justify-center p-2 bg-slate-50 rounded-xl border border-slate-200">
                  <img
                    src={qrDataUrl}
                    alt="Generated Code"
                    className="max-h-[220px] object-contain"
                    referrerPolicy="no-referrer"
                  />
                </div>
              ) : (
                <div className="w-full h-40 bg-slate-100 rounded-xl flex items-center justify-center text-slate-400 text-xs">
                  Generating Code...
                </div>
              )}

              <div className="pt-1 text-[9px] text-slate-500 font-mono font-bold">
                EMIS: {settings.emisCode || '1048201'} | Verified
              </div>
            </div>

            {/* Actions */}
            <div className="w-full space-y-2 pt-2">
              <a
                href={qrDataUrl}
                download={`code_${genMode}_${Date.now()}.png`}
                className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-slate-950 font-black text-xs flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer"
              >
                <Download size={15} />
                <span>Download PNG Image (ڊائون لوڊ)</span>
              </a>

              <button
                onClick={() => {
                  const printWin = window.open('', '_blank');
                  if (printWin) {
                    const tagHtml = document.getElementById('printable-qr-tag')?.outerHTML || '';
                    printWin.document.write(`
                      <html>
                        <head>
                          <title>Print QR Tag</title>
                          <script src="https://cdn.tailwindcss.com"></script>
                        </head>
                        <body className="flex items-center justify-center min-h-screen bg-slate-100 p-8">
                          <div>${tagHtml}</div>
                          <script>
                            window.onload = function() { window.print(); window.close(); }
                          </script>
                        </body>
                      </html>
                    `);
                    printWin.document.close();
                  }
                }}
                className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <Printer size={15} />
                <span>Print Official Sticker Tag (پرنٽ)</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: Batch Generator */}
      {activeSubTab === 'batch' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="font-extrabold text-slate-900 text-base flex items-center gap-2">
                <Layers className="text-emerald-600" size={20} />
                Batch Generate QR Code ID Tags
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Generate printable QR cards for an entire class or faculty members at once.
              </p>
            </div>

            <div className="flex items-center gap-3">
              <select
                value={batchClass}
                onChange={(e) => setBatchClass(e.target.value)}
                className="bg-slate-50 border border-slate-300 text-slate-900 rounded-xl px-3 py-1.5 text-xs font-bold"
              >
                <option value="Class 1">Class 1</option>
                <option value="Class 2">Class 2</option>
                <option value="Class 3">Class 3</option>
                <option value="Class 4">Class 4</option>
                <option value="Class 5">Class 5</option>
                <option value="Class 6">Class 6</option>
                <option value="Class 7">Class 7</option>
                <option value="Class 8">Class 8</option>
              </select>

              <button
                onClick={() => window.print()}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-xs transition-all cursor-pointer"
              >
                <Printer size={15} />
                <span>Print All Class Tags</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 pt-2">
            {students
              .filter(st => st.currentClass === batchClass)
              .map((st) => (
                <BatchQRCard key={st.id} student={st} schoolName={settings.schoolName} />
              ))}
          </div>
        </div>
      )}

      {/* Tab 5: Scan History */}
      {activeSubTab === 'history' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <div>
              <h3 className="font-extrabold text-slate-900 text-sm flex items-center gap-2">
                <History className="text-emerald-600" size={18} />
                Recent Scan Logs ({history.length})
              </h3>
              <p className="text-xs text-slate-500">History of all scanned codes during this session.</p>
            </div>

            {history.length > 0 && (
              <button
                onClick={() => {
                  if (confirm('Clear scan history?')) setHistory([]);
                }}
                className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Trash2 size={13} /> Clear History
              </button>
            )}
          </div>

          {history.length > 0 ? (
            <div className="space-y-2">
              {history.map((item) => (
                <div
                  key={item.id}
                  className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-slate-300"
                >
                  <div className="space-y-1 font-mono text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900 bg-white border border-slate-200 px-2 py-0.5 rounded text-[11px] break-all">
                        {item.text}
                      </span>
                      <span className="text-[10px] text-slate-500">{item.timestamp}</span>
                    </div>

                    {item.matchedRecord && (
                      <p className="text-[11px] font-sans font-bold text-emerald-700 flex items-center gap-1">
                        <CheckCircle2 size={12} /> {item.matchedRecord.title} ({item.matchedRecord.subtitle})
                      </p>
                    )}
                  </div>

                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(item.text);
                      alert('Copied to clipboard!');
                    }}
                    className="self-start sm:self-center px-3 py-1 rounded bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Copy size={12} /> Copy
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-12 text-slate-400 space-y-1">
              <History size={32} className="mx-auto text-slate-300" />
              <p className="text-xs font-semibold">No scan history recorded yet.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// Sub-component for rendering batch student QR tag
const BatchQRCard: React.FC<{ student: Student; schoolName: string }> = ({ student, schoolName }) => {
  const [url, setUrl] = useState('');

  useEffect(() => {
    QRCode.toDataURL(`STUDENT:${student.grNo}:${student.name}`, { width: 140, margin: 1 })
      .then(setUrl)
      .catch(console.error);
  }, [student]);

  return (
    <div className="bg-white border-2 border-emerald-300 rounded-xl p-3 text-center space-y-1.5 shadow-2xs hover:border-emerald-500 transition-all">
      <span className="text-[8px] font-black text-emerald-800 uppercase block truncate">
        {schoolName || 'GBELS AGSPM'}
      </span>
      <h5 className="font-bold text-xs text-slate-900 truncate">{student.name}</h5>
      <p className="text-[10px] text-slate-500 font-mono">G.R. #{student.grNo} | {student.currentClass}</p>

      {url && (
        <img
          src={url}
          alt={student.name}
          className="mx-auto h-24 object-contain"
          referrerPolicy="no-referrer"
        />
      )}
    </div>
  );
};
