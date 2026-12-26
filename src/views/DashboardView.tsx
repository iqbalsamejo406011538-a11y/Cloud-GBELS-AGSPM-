import React, { useState, useEffect, useRef } from 'react';
import {
  Users,
  Briefcase,
  GraduationCap,
  Award,
  CheckCircle2,
  Calendar,
  Sparkles,
  FileText,
  ScanLine,
  Stamp,
  Send,
  Printer,
  ChevronRight,
  TrendingUp,
  School,
  Clock,
  PieChart,
  Layers,
  UserCheck,
  Zap,
  BookOpen,
  Sliders,
  BarChart3,
  MapPin,
  Map as MapIcon,
  ExternalLink,
  Tag,
  Search,
  Baby,
  X,
  Filter,
  ArrowRight,
  Phone,
  ShieldCheck,
  Ticket,
  CalendarCheck2,
  CalendarDays,
  AlertCircle,
  Minimize2,
  Maximize2,
  Pause,
  Play,
  RefreshCw,
  LocateFixed,
  Volume2,
  VolumeX
} from 'lucide-react';
import { Student, Teacher, AttendanceRecord, TeacherAttendance, StudentClass, AttendanceStatus, MarksRecord, InstitutionalSettings, OutwardRegisterEntry, CertificateRecord, StudentTestRecord, SubjectItem } from '../types';
import { ALL_CLASSES } from '../lib/utils';
import {
  normalizeDateString,
  getStoredHolidays,
  getHolidayDetailsForDate,
  HOLIDAYS_UPDATED_EVENT,
  HolidaysMap
} from '../lib/holidays';
import {
  formatLocalYMD,
  getAcademicYearForDate,
  getAcademicYearBounds,
  getMondayToMondayRange,
  resolveCalendarYearForAcademicMonth,
  buildStudentAttendanceIndex,
  buildStaffAttendanceIndex,
  computeDailyRegisterScope,
  computeWeeklyRegisterScope,
  computeMonthlyRegisterScope,
  computeYearlyRegisterScope,
  computeIndividualStudentAnalytics
} from '../lib/attendanceStats';
import { StudentTokenSlip } from '../components/StudentTokenSlip';
import { SchoolMapPicker } from '../components/SchoolMapPicker';
import { StudentTestProgressPanel } from '../components/StudentTestProgressPanel';
import { UpperOfficeScannerModal, UpperOfficeInsertHandlers } from '../components/UpperOfficeScannerModal';
import {
  SCHOOL_GEOFENCE_RADIUS_FEET,
  SCHOOL_LOCATION_UPDATED_EVENT,
  useSchoolGeofence
} from '../lib/geofence';
import {
  isGeofenceVoiceEnabled,
  setGeofenceVoiceEnabled,
  speakGeofenceZoneAlert,
  VOICE_PREF_CHANGED_EVENT
} from '../lib/voiceAlert';

interface DashboardViewProps {
  settings: InstitutionalSettings;
  onSaveSettings?: (updated: InstitutionalSettings) => void;
  students?: Student[];
  teachers?: Teacher[];
  attendance?: AttendanceRecord[];
  teacherAttendance?: TeacherAttendance[];
  marks?: MarksRecord[];
  marksRecords?: MarksRecord[];
  certificates?: CertificateRecord[];
  outwardEntries?: OutwardRegisterEntry[];
  outwardRecords?: OutwardRegisterEntry[];
  setActiveTab?: (tab: any) => void;
  onNavigate?: (tab: any) => void;
  onSelectStudentForReport?: (studentId: string) => void;
  studentTestRecords?: StudentTestRecord[];
  subjects?: SubjectItem[];
  onAddStudentTestRecord?: (record: StudentTestRecord) => void;
  onDeleteStudentTestRecord?: (recordId: string) => void;
  upperOfficeInsertHandlers?: UpperOfficeInsertHandlers;
  geofenceState?: ReturnType<typeof useSchoolGeofence>;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December'
];
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const formatPct = (rate: number | null): string => {
  if (rate === null) return '—';
  return Number.isInteger(rate) ? `${rate}%` : `${rate.toFixed(1)}%`;
};

export const DashboardView: React.FC<DashboardViewProps> = ({
  settings,
  onSaveSettings,
  students = [],
  teachers = [],
  attendance = [],
  teacherAttendance = [],
  marks = [],
  marksRecords,
  certificates = [],
  outwardEntries,
  outwardRecords,
  setActiveTab,
  onNavigate,
  onSelectStudentForReport,
  studentTestRecords = [],
  subjects = [],
  onAddStudentTestRecord,
  onDeleteStudentTestRecord,
  upperOfficeInsertHandlers,
  geofenceState
}) => {
  const [chartMode, setChartMode] = useState<'gender' | 'class' | 'surname'>('gender');
  const [studentInspectMode, setStudentInspectMode] = useState<'attendance' | 'tests'>('attendance');
  const [isUpperOfficeScannerOpen, setIsUpperOfficeScannerOpen] = useState(() => {
    try {
      return typeof window !== 'undefined' && window.sessionStorage.getItem('gbels_upper_scanner_open') === '1';
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      window.sessionStorage.setItem('gbels_upper_scanner_open', isUpperOfficeScannerOpen ? '1' : '0');
    } catch {
      // Ignore storage error
    }
  }, [isUpperOfficeScannerOpen]);

  const allMarks = marksRecords && marksRecords.length > 0 ? marksRecords : marks;
  const allOutward = (outwardRecords && outwardRecords.length > 0 ? outwardRecords : (outwardEntries || [])) as any[];
  const navigate = (tab: string) => {
    if (onNavigate) onNavigate(tab);
    else if (setActiveTab) setActiveTab(tab);
  };

  const activeStudents = (students || []).filter(s => s.status === 'Active');
  const activeTeachers = (teachers || []).filter(t => t.status === 'Active');

  // Local Today & Period Selector States for Attendance Analytics
  const nowObj = new Date();
  const todayStr = formatLocalYMD(nowObj);
  const currentAcademicStart = getAcademicYearForDate(todayStr);

  const [attRefDate, setAttRefDate] = useState<string>(todayStr);
  const [attMonth, setAttMonth] = useState<number>(nowObj.getMonth() + 1);
  const [attYear, setAttYear] = useState<number>(nowObj.getFullYear());
  const [attSessionStartYear, setAttSessionStartYear] = useState<number>(currentAcademicStart);

  // Floating Holiday Box state & continuous roaming animation refs
  const [isHolidayBannerMinimized, setIsHolidayBannerMinimized] = useState<boolean>(false);
  const [isHolidayFloatPaused, setIsHolidayFloatPaused] = useState<boolean>(false);
  const dashboardRootRef = useRef<HTMLDivElement | null>(null);
  const floatingBoxRef = useRef<HTMLDivElement | null>(null);
  const isHolidayHoveredRef = useRef<boolean>(false);
  const isHolidayPausedRef = useRef<boolean>(false);

  // Individual Student Attendance Inspector States (Academic Year 1 Apr -> 1 Apr)
  const [attStudentSearch, setAttStudentSearch] = useState<string>('');
  const [attStudentClassFilter, setAttStudentClassFilter] = useState<StudentClass | 'ALL'>('ALL');
  const [selectedAttStudentId, setSelectedAttStudentId] = useState<string>('');
  const [studentAttSessionYear, setStudentAttSessionYear] = useState<number>(currentAcademicStart);
  const [studentAttMonth, setStudentAttMonth] = useState<number>(nowObj.getMonth() + 1);

  // Live Holidays Map (synced with School Calendar updates)
  const [holidaysMap, setHolidaysMap] = useState<HolidaysMap>(() => getStoredHolidays());
  useEffect(() => {
    const sync = () => setHolidaysMap(getStoredHolidays());
    window.addEventListener(HOLIDAYS_UPDATED_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(HOLIDAYS_UPDATED_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const todayHolidayDetail = React.useMemo(
    () => getHolidayDetailsForDate(todayStr, holidaysMap),
    [todayStr, holidaysMap]
  );

  useEffect(() => {
    isHolidayPausedRef.current = isHolidayFloatPaused;
  }, [isHolidayFloatPaused]);

  // Continuously float / roam the Holiday Notice Box across the entire Dashboard area
  useEffect(() => {
    if (!todayHolidayDetail.isHoliday) return;
    const boxEl = floatingBoxRef.current;
    if (!boxEl) return;

    const getBounds = () => {
      const dashRect = dashboardRootRef.current?.getBoundingClientRect();
      const boxRect = boxEl.getBoundingClientRect();
      const boxW = boxRect.width || 360;
      const boxH = boxRect.height || 180;

      const minX = Math.max(12, dashRect ? dashRect.left + 8 : 12);
      const rightEdge = Math.min(window.innerWidth, dashRect ? dashRect.right : window.innerWidth);
      const maxX = Math.max(minX, rightEdge - boxW - 12);

      const minY = Math.max(12, dashRect ? dashRect.top + 8 : 12);
      const bottomEdge = Math.min(window.innerHeight, dashRect ? dashRect.bottom : window.innerHeight);
      const maxY = Math.max(minY, bottomEdge - boxH - 12);

      return { minX, maxX, minY, maxY };
    };

    const initialBounds = getBounds();
    let x = initialBounds.minX + (initialBounds.maxX - initialBounds.minX) * 0.55;
    let y = initialBounds.minY + (initialBounds.maxY - initialBounds.minY) * 0.22;
    let vx = 72; // px per second horizontal speed
    let vy = 48; // px per second vertical speed
    let lastTime = performance.now();
    let rafId = 0;

    boxEl.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;

    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      const { minX, maxX, minY, maxY } = getBounds();

      if (!isHolidayHoveredRef.current && !isHolidayPausedRef.current) {
        x += vx * dt;
        y += vy * dt;

        if (x <= minX) {
          x = minX;
          vx = Math.abs(vx);
        } else if (x >= maxX) {
          x = maxX;
          vx = -Math.abs(vx);
        }

        if (y <= minY) {
          y = minY;
          vy = Math.abs(vy);
        } else if (y >= maxY) {
          y = maxY;
          vy = -Math.abs(vy);
        }
      } else {
        // Keep clamped within bounds if viewport resized or card expanded/minimized while paused
        x = Math.min(maxX, Math.max(minX, x));
        y = Math.min(maxY, Math.max(minY, y));
      }

      boxEl.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [todayHolidayDetail.isHoliday]);

  // 100% Offline Hardware GPS 100-Feet School Radius Geofence Monitoring
  const localGeofence = useSchoolGeofence(settings, SCHOOL_GEOFENCE_RADIUS_FEET, !geofenceState);
  const geofence = geofenceState || localGeofence;
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(() => isGeofenceVoiceEnabled());
  useEffect(() => {
    const onVoicePrefChanged = () => setVoiceEnabled(isGeofenceVoiceEnabled());
    window.addEventListener(VOICE_PREF_CHANGED_EVENT, onVoicePrefChanged);
    return () => window.removeEventListener(VOICE_PREF_CHANGED_EVENT, onVoicePrefChanged);
  }, []);
  const handleToggleGeofenceVoice = () => {
    const next = !voiceEnabled;
    setGeofenceVoiceEnabled(next);
    setVoiceEnabled(next);
    if (next) {
      speakGeofenceZoneAlert(geofence.isOutsideRadius ? 'outside' : 'inside', {
        force: true,
        fromUserGesture: true
      });
    }
  };
  const [isGeoBannerMinimized, setIsGeoBannerMinimized] = useState<boolean>(false);
  const [isGeoFloatPaused, setIsGeoFloatPaused] = useState<boolean>(false);
  const geoFloatingBoxRef = useRef<HTMLDivElement | null>(null);
  const isGeoHoveredRef = useRef<boolean>(false);
  const isGeoPausedRef = useRef<boolean>(false);
  const lastOutsideNotifRef = useRef<{ wasOutside: boolean; sentAt: number }>({ wasOutside: false, sentAt: 0 });

  // Fire an offline-capable local device notification when transitioning outside the 100 ft school boundary
  useEffect(() => {
    const prev = lastOutsideNotifRef.current;
    if (!geofence.isOutsideRadius) {
      lastOutsideNotifRef.current = { wasOutside: false, sentAt: prev.sentAt };
      return;
    }

    const nowMs = Date.now();
    const shouldNotify = !prev.wasOutside || nowMs - prev.sentAt > 120000;
    if (shouldNotify && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      try {
        const distFt = Math.round(geofence.distanceFeet || 0);
        new Notification('Outside 100 ft School Radius Alert', {
          body: `You are ${distFt.toLocaleString()} ft away from ${settings.shortName || settings.schoolName} (${geofence.isOffline ? 'Offline GPS' : 'Live GPS'}).`,
          tag: 'gbels-school-geofence-alert',
          renotify: true
        } as NotificationOptions);
      } catch {
        // Ignore on platforms restricting direct Notification constructor (dashboard floating alert remains active)
      }
      lastOutsideNotifRef.current = { wasOutside: true, sentAt: nowMs };
    } else {
      lastOutsideNotifRef.current = { wasOutside: true, sentAt: prev.sentAt };
    }
  }, [geofence.isOutsideRadius, geofence.distanceFeet, geofence.isOffline, settings.shortName, settings.schoolName]);

  const handleCalibratePinToCurrentGps = () => {
    if (!onSaveSettings || geofence.currentLat === null || geofence.currentLng === null) return;
    const fixedLat = geofence.currentLat.toFixed(6);
    const fixedLng = geofence.currentLng.toFixed(6);
    onSaveSettings({
      ...settings,
      latitude: fixedLat,
      longitude: fixedLng
    });
    window.dispatchEvent(
      new CustomEvent(SCHOOL_LOCATION_UPDATED_EVENT, {
        detail: { lat: parseFloat(fixedLat), lng: parseFloat(fixedLng) }
      })
    );
  };

  useEffect(() => {
    isGeoPausedRef.current = isGeoFloatPaused;
  }, [isGeoFloatPaused]);

  // Continuously float / roam the Outside-100ft Radius Alert across the Dashboard until inside <= 100 ft
  useEffect(() => {
    if (!geofence.isOutsideRadius) return;
    const boxEl = geoFloatingBoxRef.current;
    if (!boxEl) return;

    const getBounds = () => {
      const dashRect = dashboardRootRef.current?.getBoundingClientRect();
      const boxRect = boxEl.getBoundingClientRect();
      const boxW = boxRect.width || 360;
      const boxH = boxRect.height || 190;

      const minX = Math.max(12, dashRect ? dashRect.left + 8 : 12);
      const rightEdge = Math.min(window.innerWidth, dashRect ? dashRect.right : window.innerWidth);
      const maxX = Math.max(minX, rightEdge - boxW - 12);

      const minY = Math.max(12, dashRect ? dashRect.top + 8 : 12);
      const bottomEdge = Math.min(window.innerHeight, dashRect ? dashRect.bottom : window.innerHeight);
      const maxY = Math.max(minY, bottomEdge - boxH - 12);

      return { minX, maxX, minY, maxY };
    };

    const initialBounds = getBounds();
    let x = initialBounds.minX + (initialBounds.maxX - initialBounds.minX) * 0.14;
    let y = initialBounds.minY + (initialBounds.maxY - initialBounds.minY) * 0.58;
    let vx = 84; // px per second horizontal speed
    let vy = -58; // px per second vertical speed
    let lastTime = performance.now();
    let rafId = 0;

    boxEl.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;

    const step = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      const { minX, maxX, minY, maxY } = getBounds();

      if (!isGeoHoveredRef.current && !isGeoPausedRef.current) {
        x += vx * dt;
        y += vy * dt;

        if (x <= minX) {
          x = minX;
          vx = Math.abs(vx);
        } else if (x >= maxX) {
          x = maxX;
          vx = -Math.abs(vx);
        }

        if (y <= minY) {
          y = minY;
          vy = Math.abs(vy);
        } else if (y >= maxY) {
          y = maxY;
          vy = -Math.abs(vy);
        }
      } else {
        x = Math.min(maxX, Math.max(minX, x));
        y = Math.min(maxY, Math.max(minY, y));
      }

      boxEl.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [geofence.isOutsideRadius]);

  // Attendance Register Lookup Indices (matches Student & Staff Registers 100%)
  const studentAttendanceIndex = React.useMemo(
    () => buildStudentAttendanceIndex(attendance || []),
    [attendance]
  );
  const staffAttendanceIndex = React.useMemo(
    () => buildStaffAttendanceIndex(teacherAttendance || []),
    [teacherAttendance]
  );

  // Compute Exact Daily / Weekly (Mon-Mon) / Monthly / Yearly (1 Apr - 1 Apr) Working-Day Stats
  const periodAttendanceAnalytics = React.useMemo(() => {
    const { weekStartStr, weekEndStr } = getMondayToMondayRange(attRefDate || todayStr);
    const academicBounds = getAcademicYearBounds(attSessionStartYear);

    const daily = computeDailyRegisterScope(
      attRefDate || todayStr,
      students || [],
      teachers || [],
      studentAttendanceIndex,
      staffAttendanceIndex,
      holidaysMap
    );

    const weekly = computeWeeklyRegisterScope(
      weekStartStr,
      weekEndStr,
      todayStr,
      students || [],
      teachers || [],
      studentAttendanceIndex,
      staffAttendanceIndex,
      holidaysMap
    );

    const monthly = computeMonthlyRegisterScope(
      attYear,
      attMonth,
      todayStr,
      students || [],
      teachers || [],
      studentAttendanceIndex,
      staffAttendanceIndex,
      holidaysMap
    );

    const yearly = computeYearlyRegisterScope(
      attSessionStartYear,
      todayStr,
      students || [],
      teachers || [],
      studentAttendanceIndex,
      staffAttendanceIndex,
      holidaysMap
    );

    const todayLive = computeDailyRegisterScope(
      todayStr,
      students || [],
      teachers || [],
      studentAttendanceIndex,
      staffAttendanceIndex,
      holidaysMap
    );

    return {
      daily,
      weekly,
      monthly,
      yearly,
      todayLive,
      weekStartStr,
      weekEndStr,
      academicBounds
    };
  }, [
    students,
    teachers,
    studentAttendanceIndex,
    staffAttendanceIndex,
    holidaysMap,
    attRefDate,
    attMonth,
    attYear,
    attSessionStartYear,
    todayStr
  ]);

  // Individual Student Lookup filtered list & analytics
  const attStudentCandidates = React.useMemo(() => {
    const q = attStudentSearch.trim().toLowerCase();
    return (students || [])
      .filter(s => {
        if (attStudentClassFilter !== 'ALL' && s.currentClass !== attStudentClassFilter) return false;
        if (!q) return true;
        return (
          (s.name || '').toLowerCase().includes(q) ||
          (s.sindhiName || '').toLowerCase().includes(q) ||
          (s.grNo || '').toLowerCase().includes(q) ||
          (s.fatherName || '').toLowerCase().includes(q) ||
          (s.currentClass || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const ci = ALL_CLASSES.indexOf(a.currentClass) - ALL_CLASSES.indexOf(b.currentClass);
        return ci !== 0 ? ci : a.rollNo - b.rollNo;
      });
  }, [students, attStudentSearch, attStudentClassFilter]);

  const selectedAttStudent = React.useMemo(
    () => (students || []).find(s => s.id === selectedAttStudentId) || null,
    [students, selectedAttStudentId]
  );

  const selectedStudentAttendanceAnalytics = React.useMemo(() => {
    if (!selectedAttStudent) return null;
    return computeIndividualStudentAnalytics(
      selectedAttStudent,
      studentAttSessionYear,
      studentAttMonth,
      todayStr,
      studentAttendanceIndex,
      holidaysMap
    );
  }, [selectedAttStudent, studentAttendanceIndex, holidaysMap, studentAttSessionYear, studentAttMonth, todayStr]);

  // Keep todayAttendance alias for drill-down compatibility
  const todayAttendance = (attendance || []).filter(a => normalizeDateString(a.date) === todayStr);
  const attendanceRate = periodAttendanceAnalytics.todayLive.overall.rate !== null
    ? Math.round(periodAttendanceAnalytics.todayLive.overall.rate)
    : 0;

  // Class wise distribution
  const classBreakdown = ALL_CLASSES.map(cls => {
    const classStudents = activeStudents.filter(s => s.currentClass === cls);
    return {
      name: cls,
      count: classStudents.length,
      male: classStudents.filter(s => s.gender === 'Male').length,
      female: classStudents.filter(s => s.gender === 'Female').length
    };
  });

  // Enrollment Totals
  const totalBoys = activeStudents.filter(s => s.gender === 'Male').length;
  const totalGirls = activeStudents.filter(s => s.gender === 'Female').length;
  const totalStudents = activeStudents.length || 1;

  const boysPct = Math.round((totalBoys / totalStudents) * 100) || 50;
  const girlsPct = 100 - boysPct;

  // Surname / Caste wise distribution calculation
  const surnameBreakdown = React.useMemo(() => {
    const map = new Map<string, { count: number; male: number; female: number }>();
    activeStudents.forEach(s => {
      const raw = (s.casteSurname || '').trim();
      const name = raw ? raw.charAt(0).toUpperCase() + raw.slice(1) : 'Unspecified (اڻ ڄاڻايل)';
      const existing = map.get(name) || { count: 0, male: 0, female: 0 };
      existing.count += 1;
      if (s.gender === 'Male') existing.male += 1;
      else if (s.gender === 'Female') existing.female += 1;
      map.set(name, existing);
    });

    return Array.from(map.entries())
      .map(([name, data]) => ({
        name,
        count: data.count,
        male: data.male,
        female: data.female,
        percentage: totalStudents > 0 ? Math.round((data.count / totalStudents) * 100) : 0
      }))
      .sort((a, b) => {
        if (a.name.startsWith('Unspecified')) return 1;
        if (b.name.startsWith('Unspecified')) return -1;
        return b.count - a.count;
      });
  }, [activeStudents, totalStudents]);

  const [surnameFilterQuery, setSurnameFilterQuery] = useState('');

  // Real-time Student Search & Token state
  const [studentSearchQuery, setStudentSearchQuery] = useState('');
  const [selectedStudentPreview, setSelectedStudentPreview] = useState<Student | null>(null);
  const [selectedTokenStudent, setSelectedTokenStudent] = useState<Student | null>(null);

  // Drill-down Modal State
  interface DrillDownState {
    type: 'boys' | 'girls' | 'class' | 'surname' | 'all' | 'attendance' | 'teachers' | 'passed';
    value?: string;
    genderFilter?: 'Male' | 'Female';
    title: string;
    sindhiTitle?: string;
  }
  const [drillDown, setDrillDown] = useState<DrillDownState | null>(null);
  const [drillDownSearch, setDrillDownSearch] = useState('');

  // Real-time Student Search Results
  const searchResults = React.useMemo(() => {
    const q = studentSearchQuery.trim().toLowerCase();
    if (!q) return [];
    return (students || []).filter(s => {
      const matchName = (s.name || (s as any).fullName || '').toLowerCase().includes(q);
      const matchSindhi = (s.sindhiName || '').toLowerCase().includes(q);
      const matchGr = (s.grNo || '').toLowerCase().includes(q);
      const matchFather = (s.fatherName || '').toLowerCase().includes(q);
      const matchCaste = (s.casteSurname || '').toLowerCase().includes(q);
      const matchClass = (s.currentClass || '').toLowerCase().includes(q);
      const matchBform = (s.bFormNo || (s as any).bFormNumber || '').toLowerCase().includes(q);
      const matchContact = (s.contactNumber || '').toLowerCase().includes(q);
      return matchName || matchSindhi || matchGr || matchFather || matchCaste || matchClass || matchBform || matchContact;
    }).slice(0, 10);
  }, [students, studentSearchQuery]);

  // Drill-down students subset calculation
  const drillDownStudents = React.useMemo(() => {
    if (!drillDown) return [];
    let list: Student[] = [];
    if (drillDown.type === 'boys') {
      list = activeStudents.filter(s => s.gender === 'Male');
    } else if (drillDown.type === 'girls') {
      list = activeStudents.filter(s => s.gender === 'Female');
    } else if (drillDown.type === 'class') {
      list = activeStudents.filter(s => {
        const matchesClass = s.currentClass === drillDown.value;
        if (drillDown.genderFilter) {
          return matchesClass && s.gender === drillDown.genderFilter;
        }
        return matchesClass;
      });
    } else if (drillDown.type === 'surname') {
      if (drillDown.value?.startsWith('Unspecified')) {
        list = activeStudents.filter(s => !s.casteSurname || s.casteSurname.trim() === '');
      } else {
        list = activeStudents.filter(s => (s.casteSurname || '').trim().toLowerCase() === (drillDown.value || '').trim().toLowerCase());
      }
    } else if (drillDown.type === 'attendance') {
      const presentIds = new Set(
        todayAttendance.filter(a => a.status === 'Present' || a.status === 'Late').map(a => a.studentId)
      );
      list = activeStudents.filter(s => presentIds.has(s.id));
      if (list.length === 0) list = activeStudents;
    } else if (drillDown.type === 'passed') {
      list = activeStudents;
    } else {
      list = activeStudents;
    }

    if (drillDownSearch.trim()) {
      const q = drillDownSearch.trim().toLowerCase();
      return list.filter(s =>
        (s.name || (s as any).fullName || '').toLowerCase().includes(q) ||
        (s.grNo || '').toLowerCase().includes(q) ||
        (s.fatherName || '').toLowerCase().includes(q) ||
        (s.casteSurname || '').toLowerCase().includes(q) ||
        (s.currentClass || '').toLowerCase().includes(q)
      );
    }
    return list;
  }, [drillDown, activeStudents, todayAttendance, drillDownSearch]);

  // Calculate pass percentage from annual marks (no dummy fallback)
  const passedExams = (allMarks || []).filter(m => m.isPassed).length;
  const passRate = allMarks && allMarks.length > 0 ? Math.round((passedExams / allMarks.length) * 100) : null;

  // Colors for class circle chart
  const CLASS_COLORS = [
    '#3b82f6', // Kachi - Blue
    '#06b6d4', // Class 1 - Cyan
    '#10b981', // Class 2 - Emerald
    '#8b5cf6', // Class 3 - Violet
    '#ec4899', // Class 4 - Pink
    '#f59e0b', // Class 5 - Amber
    '#f97316', // Class 6 - Orange
    '#6366f1', // Class 7 - Indigo
    '#14b8a6', // Class 8 - Teal
  ];

  // Donut SVG Math calculations - Enriched Larger Size with Numbers & Visible Colors
  const renderGenderDonut = () => {
    const radius = 90;
    const strokeWidth = 32;
    const circumference = 2 * Math.PI * radius;
    const effectiveTotal = (totalBoys + totalGirls) || 1;
    const fBoys = totalBoys / effectiveTotal;
    const fGirls = totalGirls / effectiveTotal;

    const boysStroke = fBoys * circumference;
    const girlsStroke = fGirls * circumference;

    const boysAngleDeg = -90;
    const girlsAngleDeg = -90 + (fBoys * 360);

    // Angles in radians for text numbers
    const boysMidRad = (-90 + (fBoys * 180)) * (Math.PI / 180);
    const girlsMidRad = (girlsAngleDeg + (fGirls * 180)) * (Math.PI / 180);

    const xBoys = 120 + radius * Math.cos(boysMidRad);
    const yBoys = 120 + radius * Math.sin(boysMidRad);

    const xGirls = 120 + radius * Math.cos(girlsMidRad);
    const yGirls = 120 + radius * Math.sin(girlsMidRad);

    return (
      <svg className="w-64 h-64 sm:w-80 sm:h-80 drop-shadow-md transition-all duration-300" viewBox="0 0 240 240">
        {/* Background track */}
        <circle
          cx="120"
          cy="120"
          r={radius}
          fill="none"
          stroke="#f1f5f9"
          strokeWidth={strokeWidth}
          style={{ stroke: '#f1f5f9', fill: 'none' }}
        />

        {/* Boys Arc - Clickable with Rich Blue Color */}
        {totalBoys > 0 && (
          <circle
            cx="120"
            cy="120"
            r={radius}
            fill="none"
            stroke="#2563eb"
            strokeWidth={strokeWidth}
            strokeDasharray={`${boysStroke} ${circumference}`}
            strokeDashoffset={0}
            transform={`rotate(${boysAngleDeg} 120 120)`}
            style={{ stroke: '#2563eb', fill: 'none' }}
            className="transition-opacity duration-300 cursor-pointer hover:opacity-85"
            onClick={() => setDrillDown({ type: 'boys', title: 'Boys Pupils (ڇوڪرا)', sindhiTitle: 'ڇوڪرا شاگرد' })}
          >
            <title>Click to view all {totalBoys} Boys (ڇوڪرا)</title>
          </circle>
        )}

        {/* Girls Arc - Clickable with Rich Pink Color */}
        {totalGirls > 0 && (
          <circle
            cx="120"
            cy="120"
            r={radius}
            fill="none"
            stroke="#ec4899"
            strokeWidth={strokeWidth}
            strokeDasharray={`${girlsStroke} ${circumference}`}
            strokeDashoffset={0}
            transform={`rotate(${girlsAngleDeg} 120 120)`}
            style={{ stroke: '#ec4899', fill: 'none' }}
            className="transition-opacity duration-300 cursor-pointer hover:opacity-85"
            onClick={() => setDrillDown({ type: 'girls', title: 'Girls Pupils (ڇوڪريون)', sindhiTitle: 'ڇوڪريون شاگردياڻيون' })}
          >
            <title>Click to view all {totalGirls} Girls (ڇوڪريون)</title>
          </circle>
        )}

        {/* Data Numbers ON the Circle Arcs - Clickable */}
        {totalBoys > 0 && fBoys >= 0.05 && (
          <text
            x={xBoys}
            y={yBoys}
            fill="#ffffff"
            fontSize="15"
            fontWeight="900"
            textAnchor="middle"
            dominantBaseline="central"
            style={{ fill: '#ffffff' }}
            className="drop-shadow-xs cursor-pointer select-none"
            onClick={() => setDrillDown({ type: 'boys', title: 'Boys Pupils (ڇوڪرا)', sindhiTitle: 'ڇوڪرا شاگرد' })}
          >
            {totalBoys}
          </text>
        )}

        {totalGirls > 0 && fGirls >= 0.05 && (
          <text
            x={xGirls}
            y={yGirls}
            fill="#ffffff"
            fontSize="15"
            fontWeight="900"
            textAnchor="middle"
            dominantBaseline="central"
            style={{ fill: '#ffffff' }}
            className="drop-shadow-xs cursor-pointer select-none"
            onClick={() => setDrillDown({ type: 'girls', title: 'Girls Pupils (ڇوڪريون)', sindhiTitle: 'ڇوڪريون شاگردياڻيون' })}
          >
            {totalGirls}
          </text>
        )}
      </svg>
    );
  };

  const renderClassDonut = () => {
    const radius = 90;
    const strokeWidth = 32;
    const circumference = 2 * Math.PI * radius;
    const validTotal = classBreakdown.reduce((sum, item) => sum + item.count, 0) || totalStudents || 1;
    let currentAngleDeg = -90;

    const classArcElements: React.ReactNode[] = [];
    const classTextElements: React.ReactNode[] = [];

    classBreakdown.forEach((item, idx) => {
      if (item.count <= 0) return;
      const itemFraction = item.count / validTotal;
      const strokeLen = itemFraction * circumference;
      const angleSpanDeg = itemFraction * 360;
      const startAngle = currentAngleDeg;
      const midAngleRad = (startAngle + angleSpanDeg / 2) * (Math.PI / 180);
      currentAngleDeg += angleSpanDeg;

      const color = CLASS_COLORS[idx % CLASS_COLORS.length];

      classArcElements.push(
        <circle
          key={item.name}
          cx="120"
          cy="120"
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeDasharray={`${strokeLen} ${circumference}`}
          strokeDashoffset={0}
          transform={`rotate(${startAngle} 120 120)`}
          style={{ stroke: color, fill: 'none' }}
          className="transition-opacity duration-300 hover:opacity-85 cursor-pointer"
          onClick={() => setDrillDown({ type: 'class', value: item.name, title: `${item.name} Pupils`, sindhiTitle: `${item.name} جا شاگرد` })}
        >
          <title>Click to view {item.count} students of {item.name}</title>
        </circle>
      );

      // Render data number directly inside segment if segment is wide enough
      if (itemFraction >= 0.04) {
        const textX = 120 + radius * Math.cos(midAngleRad);
        const textY = 120 + radius * Math.sin(midAngleRad);
        classTextElements.push(
          <text
            key={`txt-${item.name}`}
            x={textX}
            y={textY}
            fill="#ffffff"
            fontSize={itemFraction > 0.1 ? "14" : "11"}
            fontWeight="900"
            textAnchor="middle"
            dominantBaseline="central"
            style={{ fill: '#ffffff' }}
            className="drop-shadow-xs cursor-pointer select-none"
            onClick={() => setDrillDown({ type: 'class', value: item.name, title: `${item.name} Pupils`, sindhiTitle: `${item.name} جا شاگرد` })}
          >
            {item.count}
          </text>
        );
      }
    });

    return (
      <svg className="w-64 h-64 sm:w-80 sm:h-80 drop-shadow-md transition-all duration-300" viewBox="0 0 240 240">
        <circle
          cx="120"
          cy="120"
          r={radius}
          fill="none"
          stroke="#f1f5f9"
          strokeWidth={strokeWidth}
          style={{ stroke: '#f1f5f9', fill: 'none' }}
        />
        {classArcElements}
        {classTextElements}
      </svg>
    );
  };

  const SURNAME_COLORS = [
    '#f59e0b', // Amber
    '#3b82f6', // Blue
    '#10b981', // Emerald
    '#8b5cf6', // Violet
    '#ec4899', // Pink
    '#06b6d4', // Cyan
    '#f97316', // Orange
    '#6366f1', // Indigo
    '#14b8a6', // Teal
    '#e11d48', // Rose
    '#84cc16', // Lime
    '#a855f7', // Purple
    '#94a3b8'  // Slate
  ];

  const renderSurnameDonut = () => {
    const radius = 90;
    const strokeWidth = 32;
    const circumference = 2 * Math.PI * radius;

    const arcElements: React.ReactNode[] = [];
    const textElements: React.ReactNode[] = [];

    // Take top 8 surnames for donut circle
    const topSurnames = surnameBreakdown.slice(0, 8);
    const topCount = topSurnames.reduce((acc, s) => acc + s.count, 0);
    const otherCount = Math.max(0, activeStudents.length - topCount);
    const items = [...topSurnames];
    if (otherCount > 0) {
      items.push({
        name: 'Other Surnames',
        count: otherCount,
        male: 0,
        female: 0,
        percentage: totalStudents > 0 ? Math.round((otherCount / totalStudents) * 100) : 0
      });
    }

    const validTotal = items.reduce((sum, item) => sum + item.count, 0) || totalStudents || 1;
    let currentAngleDeg = -90;

    items.forEach((item, idx) => {
      if (item.count <= 0) return;
      const itemFraction = item.count / validTotal;
      const strokeLen = itemFraction * circumference;
      const angleSpanDeg = itemFraction * 360;
      const startAngle = currentAngleDeg;
      const midAngleRad = (startAngle + angleSpanDeg / 2) * (Math.PI / 180);
      currentAngleDeg += angleSpanDeg;

      const color = SURNAME_COLORS[idx % SURNAME_COLORS.length];

      arcElements.push(
        <circle
          key={item.name}
          cx="120"
          cy="120"
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeDasharray={`${strokeLen} ${circumference}`}
          strokeDashoffset={0}
          transform={`rotate(${startAngle} 120 120)`}
          style={{ stroke: color, fill: 'none' }}
          className="transition-opacity duration-300 hover:opacity-85 cursor-pointer"
          onClick={() => setDrillDown({ type: 'surname', value: item.name, title: `Caste / Surname: ${item.name}`, sindhiTitle: `ذات / قوم: ${item.name}` })}
        >
          <title>Click to view {item.count} students with surname {item.name}</title>
        </circle>
      );

      if (itemFraction >= 0.05) {
        const textX = 120 + radius * Math.cos(midAngleRad);
        const textY = 120 + radius * Math.sin(midAngleRad);
        textElements.push(
          <text
            key={`txt-${item.name}`}
            x={textX}
            y={textY}
            fill="#ffffff"
            fontSize={itemFraction > 0.1 ? "13" : "10"}
            fontWeight="900"
            textAnchor="middle"
            dominantBaseline="central"
            style={{ fill: '#ffffff' }}
            className="drop-shadow-xs cursor-pointer select-none"
            onClick={() => setDrillDown({ type: 'surname', value: item.name, title: `Caste / Surname: ${item.name}`, sindhiTitle: `ذات / قوم: ${item.name}` })}
          >
            {item.count}
          </text>
        );
      }
    });

    return (
      <svg className="w-64 h-64 sm:w-80 sm:h-80 drop-shadow-md transition-all duration-300" viewBox="0 0 240 240">
        <circle
          cx="120"
          cy="120"
          r={radius}
          fill="none"
          stroke="#f1f5f9"
          strokeWidth={strokeWidth}
          style={{ stroke: '#f1f5f9', fill: 'none' }}
        />
        {arcElements}
        {textElements}
      </svg>
    );
  };

  return (
    <div ref={dashboardRootRef} className="space-y-6">
      {/* Continuously Moving Floating School Holiday Box (renders whenever today is a School Holiday or Sunday) */}
      {todayHolidayDetail.isHoliday && (
        <div
          ref={floatingBoxRef}
          onMouseEnter={() => {
            isHolidayHoveredRef.current = true;
          }}
          onMouseLeave={() => {
            isHolidayHoveredRef.current = false;
          }}
          className="no-print fixed top-0 left-0 z-40 max-w-sm w-[calc(100vw-2rem)] sm:w-96 bg-white/95 backdrop-blur-md border-2 border-rose-400 rounded-xl shadow-2xl overflow-hidden will-change-transform select-none"
          role="region"
          aria-label="School Holiday Notice"
        >
          {isHolidayBannerMinimized ? (
            <div className="px-3.5 py-2.5 bg-rose-50/95 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-bold text-rose-900 truncate">
                  Holiday: {todayHolidayDetail.title}
                </p>
                <p className="text-[11px] font-mono text-rose-700 truncate">
                  {todayHolidayDetail.dateKey} · {todayHolidayDetail.dayName}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsHolidayFloatPaused(prev => !prev)}
                  className="p-1.5 rounded-lg bg-white border border-rose-200 text-rose-800 hover:bg-rose-100 cursor-pointer"
                  title={isHolidayFloatPaused ? 'Resume floating motion' : 'Pause floating motion'}
                >
                  {isHolidayFloatPaused ? <Play size={13} /> : <Pause size={13} />}
                </button>
                <button
                  type="button"
                  onClick={() => setIsHolidayBannerMinimized(false)}
                  className="p-1.5 rounded-lg bg-white border border-rose-200 text-rose-800 hover:bg-rose-100 cursor-pointer"
                  title="Expand holiday details"
                >
                  <Maximize2 size={14} />
                </button>
              </div>
            </div>
          ) : (
            <div>
              <div className="px-4 py-2.5 bg-rose-700 text-white flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <CalendarDays size={16} className="shrink-0 text-amber-200" />
                  <span className="text-xs font-bold truncate">
                    {todayHolidayDetail.category || 'School Holiday Notice'}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => setIsHolidayFloatPaused(prev => !prev)}
                    className="p-1 rounded hover:bg-rose-800 text-rose-100 cursor-pointer"
                    title={isHolidayFloatPaused ? 'Resume floating motion' : 'Pause floating motion'}
                  >
                    {isHolidayFloatPaused ? <Play size={13} /> : <Pause size={13} />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsHolidayBannerMinimized(true)}
                    className="p-1 rounded hover:bg-rose-800 text-rose-100 cursor-pointer"
                    title="Minimize holiday notice"
                  >
                    <Minimize2 size={14} />
                  </button>
                </div>
              </div>

              <div className="p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-600 border-b border-slate-100 pb-2">
                  <span className="font-mono font-bold text-slate-900">
                    Date: {todayHolidayDetail.dateKey}
                  </span>
                  <span className="font-semibold text-rose-800">
                    {todayHolidayDetail.dayName} ({todayHolidayDetail.sindhiDayName})
                  </span>
                </div>

                <div>
                  <h3 className="text-sm font-bold text-slate-900 leading-snug">
                    {todayHolidayDetail.title}
                  </h3>
                  {todayHolidayDetail.sindhiTitle && (
                    <p className="text-xs font-semibold text-rose-800 font-sans mt-0.5" dir="rtl">
                      {todayHolidayDetail.sindhiTitle}
                    </p>
                  )}
                </div>

                {todayHolidayDetail.details && (
                  <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                    {todayHolidayDetail.details}
                  </p>
                )}

                {todayHolidayDetail.notificationRef && (
                  <p className="text-[11px] font-mono text-slate-500">
                    Notification Ref: {todayHolidayDetail.notificationRef}
                  </p>
                )}

                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11px] text-slate-500">
                    Excluded from working-day attendance
                  </span>
                  <button
                    type="button"
                    onClick={() => navigate('school_calendar')}
                    className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    School Calendar ↗
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Continuously Moving Outside-100ft School Radius Alert (works 100% offline via GPS until inside radius) */}
      {geofence.isOutsideRadius && (
        <div
          ref={geoFloatingBoxRef}
          onMouseEnter={() => {
            isGeoHoveredRef.current = true;
          }}
          onMouseLeave={() => {
            isGeoHoveredRef.current = false;
          }}
          className="no-print fixed top-0 left-0 z-[60] max-w-sm w-[calc(100vw-2rem)] sm:w-96 bg-white/95 backdrop-blur-md border-2 border-amber-500 rounded-xl shadow-2xl overflow-hidden will-change-transform select-none"
          role="alert"
          aria-live="assertive"
          aria-label="Outside 100ft School Location Radius Alert"
        >
          {isGeoBannerMinimized ? (
            <div className="px-3.5 py-2.5 bg-amber-50/95 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs font-extrabold text-amber-950 truncate flex items-center gap-1.5">
                  <MapPin size={13} className="text-rose-600 shrink-0" />
                  Outside School ({Math.round(geofence.distanceFeet || 0)} ft away)
                </p>
                <p className="text-[10.5px] font-mono text-amber-800 truncate">
                  Limit: {geofence.radiusFeet} ft · Saved Pin: {geofence.schoolLat?.toFixed(4)}, {geofence.schoolLng?.toFixed(4)}
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsGeoFloatPaused(prev => !prev)}
                  className="p-1.5 rounded-lg bg-white border border-amber-200 text-amber-900 hover:bg-amber-100 cursor-pointer"
                  title={isGeoFloatPaused ? 'Resume floating motion' : 'Pause floating motion'}
                >
                  {isGeoFloatPaused ? <Play size={13} /> : <Pause size={13} />}
                </button>
                <button
                  type="button"
                  onClick={() => setIsGeoBannerMinimized(false)}
                  className="p-1.5 rounded-lg bg-white border border-amber-200 text-amber-900 hover:bg-amber-100 cursor-pointer"
                  title="Expand geofence alert"
                >
                  <Maximize2 size={14} />
                </button>
              </div>
            </div>
          ) : (
            <div>
              <div className="px-4 py-2.5 bg-gradient-to-r from-amber-600 to-rose-600 text-white flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <AlertCircle size={16} className="shrink-0 text-amber-100 animate-pulse" />
                  <span className="text-xs font-extrabold tracking-tight truncate">
                    OUTSIDE SCHOOL {geofence.radiusFeet} FT RADIUS
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      speakGeofenceZoneAlert('outside', { force: true, fromUserGesture: true })
                    }
                    className="p-1 rounded hover:bg-black/20 text-white cursor-pointer"
                    title="Play voice alert now"
                  >
                    <Volume2 size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={handleToggleGeofenceVoice}
                    className="px-1.5 py-0.5 rounded bg-black/20 hover:bg-black/30 text-[10px] font-bold text-white cursor-pointer"
                    title={voiceEnabled ? 'Mute voice alerts' : 'Enable voice alerts'}
                  >
                    {voiceEnabled ? 'Voice ON' : 'Muted'}
                  </button>
                  <button
                    type="button"
                    onClick={() => geofence.refreshNow()}
                    className="p-1 rounded hover:bg-black/20 text-white cursor-pointer"
                    title="Refresh GPS distance now"
                  >
                    <RefreshCw size={13} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsGeoFloatPaused(prev => !prev)}
                    className="p-1 rounded hover:bg-black/20 text-white cursor-pointer"
                    title={isGeoFloatPaused ? 'Resume motion' : 'Pause motion'}
                  >
                    {isGeoFloatPaused ? <Play size={13} /> : <Pause size={13} />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsGeoBannerMinimized(true)}
                    className="p-1 rounded hover:bg-black/20 text-white cursor-pointer"
                    title="Minimize notification"
                  >
                    <Minimize2 size={14} />
                  </button>
                </div>
              </div>

              <div className="p-4 space-y-2.5">
                <div className="grid grid-cols-2 gap-2 text-xs bg-amber-50/90 border border-amber-200 rounded-lg p-2.5 tabular-nums">
                  <div>
                    <span className="block text-[10px] uppercase font-bold text-amber-800">Current Distance</span>
                    <strong className="text-base font-black text-rose-700">
                      {Math.round(geofence.distanceFeet || 0).toLocaleString()} ft
                    </strong>
                    <span className="text-[10.5px] font-mono text-slate-600 ml-1">
                      ({Math.round(geofence.distanceMeters || 0)}m)
                    </span>
                  </div>
                  <div>
                    <span className="block text-[10px] uppercase font-bold text-amber-800">School Boundary</span>
                    <strong className="text-base font-black text-emerald-700">
                      {geofence.radiusFeet} ft
                    </strong>
                    <span className="text-[10.5px] font-mono text-slate-600 ml-1">
                      {geofence.accuracyFeet ? `±${geofence.accuracyFeet}ft GPS` : 'GPS'}
                    </span>
                  </div>
                </div>

                <div className="space-y-1">
                  <p className="text-xs font-bold text-slate-900">
                    You are outside {settings.shortName || settings.schoolName} campus boundary.
                  </p>
                  <div className="grid grid-cols-1 gap-1 text-[10.5px] font-mono">
                    <p className="font-semibold text-blue-900 bg-blue-50 border border-blue-200 rounded-md px-2 py-1">
                      Saved School Pin: {geofence.schoolLat?.toFixed(6)}, {geofence.schoolLng?.toFixed(6)}
                    </p>
                    <p className="font-semibold text-slate-800 bg-slate-100 border border-slate-200 rounded-md px-2 py-1">
                      Your Device GPS: {geofence.currentLat?.toFixed(6)}, {geofence.currentLng?.toFixed(6)}{geofence.accuracyFeet ? ` (±${geofence.accuracyFeet} ft)` : ''}
                    </p>
                  </div>
                  <p className="text-xs font-semibold text-rose-800 font-sans pt-0.5" dir="rtl">
                    اوهان اسڪول جي محفوظ ڪيل لوڪيشن جي 100 فٽ حد کان ٻاهر آهيو
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1 text-[11px]">
                  <span className="inline-flex items-center gap-1 font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-md">
                    <LocateFixed size={11} />
                    {geofence.isFromCachedFix
                      ? geofence.isOffline
                        ? 'Offline Cached GPS (Updating...)'
                        : 'Cached GPS (Updating...)'
                      : geofence.isOffline
                      ? 'Offline Satellite GPS'
                      : 'Live Satellite GPS'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {onSaveSettings && geofence.currentLat !== null && geofence.currentLng !== null && !geofence.isLowAccuracy && (
                      <button
                        type="button"
                        onClick={handleCalibratePinToCurrentGps}
                        className="px-2 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
                        title="If you are physically inside the school right now, save this GPS spot as the School Location"
                      >
                        Set Pin Here
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        try { sessionStorage.setItem('gbels_settings_target_tab', 'location'); } catch {}
                        navigate('settings');
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-black text-white font-bold cursor-pointer"
                    >
                      School Pin ↗
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Calm Diagnostic Notice when device returns Approximate/Cell-Tower GPS instead of Precise Satellite GPS */}
      {geofence.status === 'low_accuracy' && (
        <div className="no-print bg-blue-50 border border-blue-200 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-blue-950">
          <div className="space-y-0.5 min-w-0">
            <div className="flex items-center gap-2 font-bold">
              <LocateFixed size={15} className="text-blue-700 shrink-0" />
              <span>
                Waiting for Precise GPS Lock (Current signal is coarse: ±{(geofence.accuracyFeet || 0).toLocaleString()} ft)
              </span>
            </div>
            <p className="text-[11px] text-blue-800">
              Saved School Pin: <strong className="font-mono">{geofence.schoolLat?.toFixed(6)}, {geofence.schoolLng?.toFixed(6)}</strong> · Cell/Wi-Fi reading looks {Math.round(geofence.distanceFeet || 0).toLocaleString()} ft off, so the 100 ft outside alert is paused until Precise GPS locks. Enable <strong>Precise Location</strong> or check near open sky.
            </p>
          </div>
          <button
            type="button"
            onClick={() => geofence.refreshNow()}
            className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer shrink-0 flex items-center gap-1.5"
          >
            <RefreshCw size={13} />
            Recheck Precise GPS
          </button>
        </div>
      )}

      {/* Explicit 1-Tap Location Permission Prompt when browser waits for user tap */}
      {geofence.permissionState === 'prompt' && geofence.status !== 'permission_denied' && geofence.status !== 'inside' && !geofence.isOutsideRadius && (
        <div className="no-print bg-amber-50 border-2 border-amber-400 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-950 shadow-sm">
          <div className="space-y-0.5 min-w-0">
            <p className="font-extrabold flex items-center gap-1.5">
              <LocateFixed size={15} className="text-amber-700 shrink-0" />
              Allow Live Location Access (Online &amp; Offline GPS)
            </p>
            <p className="text-[11px] text-amber-900">
              Tap <strong>Allow Location</strong> once so your device can automatically detect your live GPS against Saved School Pin ({geofence.schoolLat?.toFixed(6)}, {geofence.schoolLng?.toFixed(6)}) and trigger the {geofence.radiusFeet} ft moving alert whenever you step outside.
            </p>
          </div>
          <button
            type="button"
            onClick={() => geofence.refreshNow()}
            className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer shrink-0 shadow-xs"
          >
            Allow Location Access
          </button>
        </div>
      )}

      {/* Compact GPS Permission / Frame Policy Banner if Location is blocked */}
      {geofence.status === 'permission_denied' && (
        <div className="no-print bg-rose-50 border-2 border-rose-300 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-rose-950 shadow-sm">
          <div className="space-y-0.5 min-w-0">
            <div className="flex items-center gap-2 font-extrabold">
              <MapPin size={16} className="text-rose-700 shrink-0" />
              <span>
                {geofence.isBlockedByPolicy
                  ? 'Location Blocked by Preview Frame — Refresh Needed'
                  : 'Location Permission Blocked — Action Required'}
              </span>
            </div>
            <p className="text-[11px] text-rose-900">
              {geofence.errorMessage ||
                'Allow Precise Location permission in your browser/phone Site Settings so the 100 ft school radius alert works automatically online & offline.'}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {geofence.isBlockedByPolicy && (
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-black text-white font-bold cursor-pointer"
              >
                Reload App
              </button>
            )}
            <button
              type="button"
              onClick={() => geofence.refreshNow()}
              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold cursor-pointer"
            >
              Allow / Retry GPS
            </button>
          </div>
        </div>
      )}

      {/* Compact Live GPS Auto-Detection Strip when acquiring or cleanly inside Saved 100ft School Radius */}
      {(geofence.status === 'inside' ||
        ((geofence.status === 'acquiring' || geofence.status === 'unavailable') &&
          geofence.permissionState !== 'prompt')) && (
        <div
          className={`no-print rounded-2xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs border ${
            geofence.status === 'inside'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
              : geofence.status === 'unavailable'
              ? 'bg-amber-50 border-amber-200 text-amber-950'
              : 'bg-slate-100 border-slate-200 text-slate-800'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <LocateFixed
              size={15}
              className={
                geofence.status === 'inside'
                  ? 'text-emerald-600 shrink-0'
                  : geofence.status === 'unavailable'
                  ? 'text-amber-600 shrink-0'
                  : 'text-blue-600 animate-pulse shrink-0'
              }
            />
            <div className="min-w-0">
              {geofence.status === 'inside' ? (
                <span className="font-bold">
                  Inside Saved School {geofence.radiusFeet} ft Radius ·{' '}
                  <span className="font-mono">{Math.round(geofence.distanceFeet || 0)} ft</span> away
                  {geofence.accuracyFeet ? ` (±${geofence.accuracyFeet} ft GPS)` : ''}
                </span>
              ) : geofence.status === 'unavailable' ? (
                <span className="font-bold">
                  {geofence.errorMessage ||
                    'GPS signal unavailable — turn ON your phone Location/GPS toggle and retry.'}
                </span>
              ) : (
                <span className="font-semibold">
                  {geofence.errorMessage ||
                    (geofence.isOffline
                      ? `Locking onto offline GPS satellites (no internet needed) for Saved School ${geofence.radiusFeet} ft radius...`
                      : `Auto-detecting live device GPS (works online & offline) for Saved School ${geofence.radiusFeet} ft radius...`)}
                </span>
              )}
              {geofence.schoolLat !== null && geofence.schoolLng !== null && (
                <span className="block sm:inline sm:ml-2 text-[10.5px] font-mono opacity-80">
                  Saved Pin: {geofence.schoolLat.toFixed(6)}, {geofence.schoolLng.toFixed(6)}
                  {geofence.currentLat !== null && geofence.currentLng !== null
                    ? ` · Live GPS: ${geofence.currentLat.toFixed(6)}, ${geofence.currentLng.toFixed(6)}`
                    : ''}
                </span>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                speakGeofenceZoneAlert(geofence.status === 'inside' ? 'inside' : 'outside', {
                  force: true,
                  fromUserGesture: true
                })
              }
              className={`px-2 py-1 rounded-lg font-bold text-[11px] flex items-center gap-1 cursor-pointer ${
                geofence.status === 'inside'
                  ? 'bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-900'
                  : 'bg-slate-200 hover:bg-slate-300 text-slate-800'
              }`}
              title="Test voice sound now"
            >
              <Volume2 size={12} />
              <span>Test Voice</span>
            </button>
            <button
              type="button"
              onClick={handleToggleGeofenceVoice}
              className={`px-2 py-1 rounded-lg font-bold text-[11px] flex items-center gap-1 cursor-pointer ${
                voiceEnabled
                  ? 'bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200'
                  : 'bg-slate-200 hover:bg-slate-300 text-slate-700'
              }`}
              title={voiceEnabled ? 'Voice alert active — click to mute' : 'Voice alert muted — click to enable'}
            >
              {voiceEnabled ? <Volume2 size={12} /> : <VolumeX size={12} />}
              <span>{voiceEnabled ? 'Voice ON' : 'Muted'}</span>
            </button>
            <button
              type="button"
              onClick={() => geofence.refreshNow()}
              className={`px-2.5 py-1 rounded-lg font-bold text-[11px] flex items-center gap-1 cursor-pointer shrink-0 ${
                geofence.status === 'inside'
                  ? 'bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-900'
                  : 'bg-slate-800 hover:bg-slate-900 text-white'
              }`}
              title="Refresh live GPS check now"
            >
              <RefreshCw size={12} />
              {geofence.status === 'unavailable' ? 'Retry GPS' : 'Refresh GPS'}
            </button>
          </div>
        </div>
      )}

      {/* Top Banner with School Identity */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white rounded-2xl p-6 shadow-lg border border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-6 relative overflow-hidden">
        <div className="absolute -right-10 -bottom-10 w-64 h-64 bg-blue-600/10 rounded-full blur-3xl pointer-events-none"></div>
        <div className="absolute right-1/3 -top-10 w-48 h-48 bg-purple-600/10 rounded-full blur-3xl pointer-events-none"></div>

        <div className="space-y-2 max-w-2xl relative z-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-500/20 border border-blue-400/30 text-blue-200 text-xs font-semibold backdrop-blur-md">
            <Sparkles size={14} className="text-amber-300 animate-pulse" />
            <span>Official Institutional Suite • Session {settings.currentAcademicYear}</span>
          </div>
          <h1 className="text-2xl md:text-3xl font-black text-white tracking-tight">
            {settings.schoolName}
          </h1>
          <p className="text-xs md:text-sm text-slate-300 font-medium font-sans">
            {settings.sindhiUrduName}
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300 pt-1 font-mono">
            <span>SEMIS: <strong className="text-amber-300 font-bold">{settings.semisCode}</strong></span>
            <span>•</span>
            <span>Taluka/District: <strong className="text-white font-bold">{settings.taluka}, {settings.district}</strong></span>
            <span>•</span>
            <span>HM: <strong className="text-white font-bold">{settings.headmasterName}</strong></span>
          </div>
        </div>

        {/* Quick Action Hub - Colourful Styled Buttons */}
        <div className="flex flex-wrap md:flex-col gap-2.5 shrink-0 relative z-10">
          <button
            type="button"
            onClick={() => setIsUpperOfficeScannerOpen(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-xs shadow-md transition-all cursor-pointer"
          >
            <ScanLine size={16} />
            <span>Scan Upper Office Doc / PDF</span>
          </button>
          <button
            onClick={() => navigate('paper_generator')}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-xs shadow-md shadow-blue-900/30 border border-blue-400/30 transition-all transform hover:-translate-y-0.5 active:translate-y-0"
          >
            <FileText size={16} />
            <span>Paper Generator</span>
          </button>
          <button
            onClick={() => navigate('omr_scanner')}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white font-bold text-xs shadow-md shadow-emerald-900/30 border border-emerald-400/30 transition-all transform hover:-translate-y-0.5 active:translate-y-0"
          >
            <ScanLine size={16} />
            <span>OMR & MCQ Scanner</span>
          </button>
        </div>
      </div>

      {/* Real-time Student Quick Search & Instant Token Print Hub */}
      <div className="bg-white border-2 border-blue-500/30 rounded-2xl p-4 sm:p-5 shadow-xs relative">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white shadow-xs">
              <Search size={18} />
            </div>
            <div>
              <h2 className="font-extrabold text-slate-900 text-sm flex items-center gap-2 flex-wrap">
                <span>Student Quick Search & Token Hub</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800 border border-blue-200">
                  شاگرد ڳولا ۽ ٽوڪن سلپ
                </span>
              </h2>
              <p className="text-[11px] text-slate-500 font-medium">
                Search any student by Name, GR No, Caste (Samejo, etc.), B-Form, or Class to instantly view data & print token slip.
              </p>
            </div>
          </div>
          <span className="text-[10.5px] font-mono font-bold text-slate-600 bg-slate-100 px-3 py-1.5 rounded-lg border border-slate-200 self-start sm:self-auto">
            {activeStudents.length} Active Pupils
          </span>
        </div>

        {/* Input bar */}
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-blue-600" size={18} />
          <input
            type="text"
            value={studentSearchQuery}
            onChange={(e) => {
              setStudentSearchQuery(e.target.value);
              if (selectedStudentPreview) setSelectedStudentPreview(null);
            }}
            placeholder="Search student by Name, GR No (e.g. 101), Father Name, Caste (e.g. Samejo), B-Form, Class..."
            className="w-full bg-slate-50 focus:bg-white border-2 border-slate-200 focus:border-blue-500 rounded-xl pl-10 pr-10 py-3 text-sm text-slate-900 font-semibold focus:ring-4 focus:ring-blue-500/20 shadow-xs transition-all placeholder:text-slate-400 placeholder:font-normal"
          />
          {studentSearchQuery && (
            <button
              onClick={() => {
                setStudentSearchQuery('');
                setSelectedStudentPreview(null);
              }}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-lg hover:bg-slate-200 text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X size={16} />
            </button>
          )}
        </div>

        {/* Live Search Suggestions Dropdown */}
        {studentSearchQuery.trim() && !selectedStudentPreview && (
          <div className="mt-2 bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden divide-y divide-slate-100 max-h-72 overflow-y-auto z-20">
            {searchResults.length > 0 ? (
              searchResults.map(s => (
                <div
                  key={s.id}
                  onClick={() => setSelectedStudentPreview(s)}
                  className="p-3 hover:bg-blue-50/70 cursor-pointer flex items-center justify-between gap-3 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-lg bg-blue-100 text-blue-800 font-mono font-bold text-xs flex items-center justify-center shrink-0 overflow-hidden border border-blue-200">
                      {s.profilePhoto || (s as any).photoUrl ? (
                        <img src={s.profilePhoto || (s as any).photoUrl} alt={s.name} className="w-full h-full object-cover" />
                      ) : (
                        `GR${s.grNo}`
                      )}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-xs text-slate-900">{s.name}</span>
                        {s.sindhiName && (
                          <span className="text-[11px] font-bold text-blue-700 font-sans" dir="rtl">{s.sindhiName}</span>
                        )}
                        <span className="text-[10px] font-mono font-bold px-1.5 py-0.2 rounded bg-slate-100 text-slate-700 border border-slate-200">
                          GR: {s.grNo}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        S/O <strong>{s.fatherName}</strong> • Caste: <strong className="text-amber-800 font-semibold">{s.casteSurname || 'Samejo'}</strong> • {s.currentClass}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedTokenStudent(s);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                    >
                      <Ticket size={13} />
                      <span>Print Token</span>
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedStudentPreview(s);
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold text-xs border border-blue-200 transition-colors cursor-pointer"
                    >
                      View
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="p-4 text-center text-slate-500 text-xs">
                No student matched "{studentSearchQuery}". Try searching by GR number, Caste (e.g. Samejo), or Name.
              </div>
            )}
          </div>
        )}

        {/* Selected Student Preview Card with Quick Token Print Button */}
        {selectedStudentPreview && (
          <div className="mt-3 p-4 bg-gradient-to-r from-blue-50/90 via-emerald-50/50 to-slate-50 border border-blue-200 rounded-xl flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3 w-full md:w-auto">
              <div className="w-14 h-16 rounded-xl border-2 border-slate-700 bg-white overflow-hidden shadow-xs shrink-0 flex items-center justify-center">
                {selectedStudentPreview.profilePhoto || (selectedStudentPreview as any).photoUrl ? (
                  <img src={selectedStudentPreview.profilePhoto || (selectedStudentPreview as any).photoUrl} alt={selectedStudentPreview.name} className="w-full h-full object-cover" />
                ) : (
                  <UserCheck size={24} className="text-slate-400" />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-black text-sm text-slate-900">{selectedStudentPreview.name}</h3>
                  {selectedStudentPreview.sindhiName && (
                    <span className="text-xs font-bold text-blue-800 font-sans" dir="rtl">{selectedStudentPreview.sindhiName}</span>
                  )}
                  <span className="text-xs font-mono font-bold bg-blue-600 text-white px-2 py-0.5 rounded-md">
                    GR-{selectedStudentPreview.grNo}
                  </span>
                  <span className="text-xs font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-md border border-emerald-300">
                    {selectedStudentPreview.currentClass}
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-1">
                  Father: <strong>{selectedStudentPreview.fatherName}</strong> • Caste / Surname: <strong className="text-amber-800 bg-amber-100/80 px-1.5 py-0.2 rounded border border-amber-300">{selectedStudentPreview.casteSurname || 'Samejo'}</strong>
                </p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 mt-1 font-mono">
                  <span>B-Form: <strong>{selectedStudentPreview.bFormNo || selectedStudentPreview.bFormNumber || '—'}</strong></span>
                  <span>•</span>
                  <span>Contact: <strong>{selectedStudentPreview.contactNumber || '—'}</strong></span>
                  <span>•</span>
                  <span>Gender: <strong>{selectedStudentPreview.gender}</strong></span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0 w-full md:w-auto justify-end border-t md:border-t-0 pt-2 md:pt-0 border-slate-200">
              <button
                onClick={() => setSelectedStudentPreview(null)}
                className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors cursor-pointer"
              >
                Clear
              </button>
              <button
                onClick={() => {
                  if (onSelectStudentForReport) {
                    onSelectStudentForReport(selectedStudentPreview.id);
                  }
                  navigate('general_register');
                }}
                className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                <UserCheck size={14} />
                <span>Open in Register</span>
              </button>
              <button
                onClick={() => {
                  setSelectedAttStudentId(selectedStudentPreview.id);
                  setStudentInspectMode('attendance');
                  document.getElementById('dashboard-attendance-hub')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                title="View Monthly & Yearly Attendance Rate for this student"
              >
                <CalendarCheck2 size={14} />
                <span>Attendance Rate</span>
              </button>
              <button
                onClick={() => {
                  setSelectedAttStudentId(selectedStudentPreview.id);
                  setStudentInspectMode('tests');
                  document.getElementById('dashboard-attendance-hub')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                title="View Permanent Test Marks History & Graph"
              >
                <TrendingUp size={14} />
                <span>Test Marks & Graph</span>
              </button>
              <button
                onClick={() => setSelectedTokenStudent(selectedStudentPreview)}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs shadow-md transition-all flex items-center gap-2 cursor-pointer"
              >
                <Ticket size={16} />
                <span>Print Student Token (ٽوڪن سلپ)</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Colourful Action Quick Navigation Hub */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <button
          onClick={() => navigate('students')}
          className="flex items-center gap-2.5 p-3 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 text-white font-bold text-xs shadow-sm hover:shadow-md hover:scale-[1.02] transition-all border border-blue-400/30"
        >
          <div className="p-2 rounded-lg bg-white/20 backdrop-blur-md">
            <Users size={18} />
          </div>
          <div className="text-left">
            <span className="block text-white font-extrabold text-xs">Students</span>
            <span className="block text-[10px] text-blue-100 font-normal">Directory ({activeStudents.length})</span>
          </div>
        </button>

        <button
          onClick={() => navigate('annual_result_sheet')}
          className="flex items-center gap-2.5 p-3 rounded-xl bg-gradient-to-br from-amber-600 to-red-600 text-white font-bold text-xs shadow-sm hover:shadow-md hover:scale-[1.02] transition-all border border-amber-400/30 ring-2 ring-amber-400/20"
        >
          <div className="p-2 rounded-lg bg-white/20 backdrop-blur-md">
            <Award size={18} className="text-yellow-200" />
          </div>
          <div className="text-left">
            <span className="block text-white font-extrabold text-xs">Result Gazette</span>
            <span className="block text-[10px] text-amber-100 font-normal">12-Page PDF Replica</span>
          </div>
        </button>

        <button
          onClick={() => navigate('progress_reports')}
          className="flex items-center gap-2.5 p-3 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 text-white font-bold text-xs shadow-sm hover:shadow-md hover:scale-[1.02] transition-all border border-cyan-400/30"
        >
          <div className="p-2 rounded-lg bg-white/20 backdrop-blur-md">
            <FileText size={18} />
          </div>
          <div className="text-left">
            <span className="block text-white font-extrabold text-xs">Mark Sheets</span>
            <span className="block text-[10px] text-cyan-100 font-normal">Progress Reports</span>
          </div>
        </button>

        <button
          onClick={() => navigate('certificates')}
          className="flex items-center gap-2.5 p-3 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 text-white font-bold text-xs shadow-sm hover:shadow-md hover:scale-[1.02] transition-all border border-amber-400/30"
        >
          <div className="p-2 rounded-lg bg-white/20 backdrop-blur-md">
            <Stamp size={18} />
          </div>
          <div className="text-left">
            <span className="block text-white font-extrabold text-xs">Certificates</span>
            <span className="block text-[10px] text-amber-100 font-normal">SLC & Bonafide</span>
          </div>
        </button>

        <button
          onClick={() => navigate('general_register')}
          className="flex items-center gap-2.5 p-3 rounded-xl bg-gradient-to-br from-purple-600 to-indigo-700 text-white font-bold text-xs shadow-sm hover:shadow-md hover:scale-[1.02] transition-all border border-purple-400/30"
        >
          <div className="p-2 rounded-lg bg-white/20 backdrop-blur-md">
            <School size={18} />
          </div>
          <div className="text-left">
            <span className="block text-white font-extrabold text-xs">G.R. Register</span>
            <span className="block text-[10px] text-purple-100 font-normal">Class 1 - 8</span>
          </div>
        </button>

        <button
          onClick={() => navigate('kachi_register')}
          className="flex items-center gap-2.5 p-3 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 text-white font-bold text-xs shadow-sm hover:shadow-md hover:scale-[1.02] transition-all border border-amber-400/30 cursor-pointer"
        >
          <div className="p-2 rounded-lg bg-white/20 backdrop-blur-md">
            <Baby size={18} />
          </div>
          <div className="text-left">
            <span className="block text-white font-extrabold text-xs">Kachi Register</span>
            <span className="block text-[10px] text-amber-100 font-normal">ECE / Pre-Primary</span>
          </div>
        </button>

        <button
          onClick={() => navigate('outward_register')}
          className="flex items-center gap-2.5 p-3 rounded-xl bg-gradient-to-br from-rose-500 to-pink-600 text-white font-bold text-xs shadow-sm hover:shadow-md hover:scale-[1.02] transition-all border border-rose-400/30"
        >
          <div className="p-2 rounded-lg bg-white/20 backdrop-blur-md">
            <Send size={18} />
          </div>
          <div className="text-left">
            <span className="block text-white font-extrabold text-xs">Outward</span>
            <span className="block text-[10px] text-rose-100 font-normal">Dispatch Memos</span>
          </div>
        </button>

        <button
          onClick={() => navigate('teachers')}
          className="flex items-center gap-2.5 p-3 rounded-xl bg-gradient-to-br from-violet-600 to-purple-800 text-white font-bold text-xs shadow-sm hover:shadow-md hover:scale-[1.02] transition-all border border-violet-400/30"
        >
          <div className="p-2 rounded-lg bg-white/20 backdrop-blur-md">
            <GraduationCap size={18} />
          </div>
          <div className="text-left">
            <span className="block text-white font-extrabold text-xs">Faculty</span>
            <span className="block text-[10px] text-violet-100 font-normal">Staff ({activeTeachers.length})</span>
          </div>
        </button>
      </div>

      {/* Key Metric KPI Cards with Rich Colour Themes - All Clickable */}
      <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Enrolled Students */}
        <div 
          onClick={() => setDrillDown({ type: 'all', title: 'All Enrolled Active Pupils', sindhiTitle: 'سمورا داخلا ٿيل شاگرد' })}
          className="bg-gradient-to-br from-blue-500/10 via-white to-blue-50/50 p-5 rounded-2xl border border-blue-200/80 shadow-xs hover:border-blue-400 hover:shadow-md cursor-pointer transition-all group relative overflow-hidden"
          title="Click to view full list of active students"
        >
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-extrabold text-blue-900 uppercase tracking-wider">Total Pupils</p>
            <span className="text-[10px] font-extrabold text-blue-700 bg-blue-100 border border-blue-200 px-2.5 py-0.5 rounded-full">
              Kachi - 8th
            </span>
          </div>
          <h3 className="text-3xl font-black text-blue-950 mt-2">{activeStudents.length}</h3>
          <div className="mt-3 flex items-center justify-between text-xs text-blue-900 pt-2.5 border-t border-blue-100/80">
            <span className="font-medium">Active Students</span>
            <span className="flex items-center text-blue-600 font-bold group-hover:translate-x-1 transition-transform text-[11px]">
              View List <ChevronRight size={13} />
            </span>
          </div>
        </div>

        {/* Daily Attendance Rate - Accurate Live Overall (Working Days Only) */}
        <div 
          onClick={() => {
            document.getElementById('dashboard-attendance-hub')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
          className="bg-gradient-to-br from-emerald-500/10 via-white to-emerald-50/50 p-5 rounded-2xl border border-emerald-200/80 shadow-xs hover:border-emerald-400 hover:shadow-md cursor-pointer transition-all group relative overflow-hidden"
          title="Click to jump to Daily/Weekly/Monthly/Yearly Attendance Analytics"
        >
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-extrabold text-emerald-900 uppercase tracking-wider">Attendance Rate</p>
            <span className="text-[10px] font-extrabold text-emerald-700 bg-emerald-100 border border-emerald-200 px-2.5 py-0.5 rounded-full">
              {periodAttendanceAnalytics.todayLive.holidayInfo?.isHoliday
                ? 'Holiday'
                : periodAttendanceAnalytics.todayLive.overall.marked > 0
                ? 'Today Live'
                : 'Not Marked'}
            </span>
          </div>
          <h3 className="text-3xl font-black text-emerald-950 mt-2 font-mono tabular-nums">
            {periodAttendanceAnalytics.todayLive.holidayInfo?.isHoliday
              ? 'Holiday'
              : periodAttendanceAnalytics.todayLive.overall.rate !== null
              ? formatPct(periodAttendanceAnalytics.todayLive.overall.rate)
              : '0%'}
          </h3>
          <div className="mt-3 flex items-center justify-between text-xs text-emerald-900 pt-2.5 border-t border-emerald-100/80">
            <span className="font-medium truncate">
              {periodAttendanceAnalytics.todayLive.holidayInfo?.isHoliday
                ? `${periodAttendanceAnalytics.todayLive.holidayInfo.dayName} · ${periodAttendanceAnalytics.todayLive.holidayInfo.title}`
                : `Std: ${formatPct(periodAttendanceAnalytics.todayLive.students.rate)} • Staff: ${formatPct(periodAttendanceAnalytics.todayLive.staff.rate)}`}
            </span>
            <span className="flex items-center text-emerald-600 font-bold group-hover:translate-x-1 transition-transform text-[11px] shrink-0">
              Analytics <ChevronRight size={13} />
            </span>
          </div>
        </div>

        {/* Faculty & Staff */}
        <div 
          onClick={() => navigate('teachers')}
          className="bg-gradient-to-br from-purple-500/10 via-white to-purple-50/50 p-5 rounded-2xl border border-purple-200/80 shadow-xs hover:border-purple-400 hover:shadow-md cursor-pointer transition-all group relative overflow-hidden"
          title="Click to open staff portal"
        >
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-extrabold text-purple-900 uppercase tracking-wider">Faculty & Staff</p>
            <span className="text-[10px] font-extrabold text-purple-700 bg-purple-100 border border-purple-200 px-2.5 py-0.5 rounded-full">
              BPS 09-17
            </span>
          </div>
          <h3 className="text-3xl font-black text-purple-950 mt-2">{activeTeachers.length}</h3>
          <div className="mt-3 flex items-center justify-between text-xs text-purple-900 pt-2.5 border-t border-purple-100/80">
            <span className="font-medium">Active Staff</span>
            <span className="flex items-center text-purple-600 font-bold group-hover:translate-x-1 transition-transform text-[11px]">
              Staff Portal <ChevronRight size={13} />
            </span>
          </div>
        </div>

        {/* Academic Pass Rate - Navigates to Examination & Results System */}
        <div 
          onClick={() => navigate('results')}
          className="bg-gradient-to-br from-amber-500/10 via-white to-amber-50/50 p-5 rounded-2xl border border-amber-200/80 shadow-xs hover:border-amber-400 hover:shadow-md cursor-pointer transition-all group relative overflow-hidden"
          title="Click to open Examination & Results System"
        >
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-extrabold text-amber-900 uppercase tracking-wider">Pass Rate</p>
            <span className="text-[10px] font-extrabold text-amber-700 bg-amber-100 border border-amber-200 px-2.5 py-0.5 rounded-full">
              {allMarks && allMarks.length > 0 ? `${passedExams}/${allMarks.length} Passed` : 'No Exam Data'}
            </span>
          </div>
          <h3 className="text-3xl font-black text-amber-950 mt-2 tabular-nums">
            {passRate !== null ? `${passRate}%` : '—'}
          </h3>
          <div className="mt-3 flex items-center justify-between text-xs text-amber-900 pt-2.5 border-t border-amber-100/80">
            <span className="font-medium">
              {allMarks && allMarks.length > 0 ? 'Real Exam Results' : 'Enter Exam Marks'}
            </span>
            <span className="flex items-center text-amber-600 font-bold group-hover:translate-x-1 transition-transform text-[11px]">
              View Results <ChevronRight size={13} />
            </span>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* SCHOOL ATTENDANCE ANALYTICS HUB (DAILY / WEEKLY / MONTHLY / YEARLY)       */}
      {/* + INDIVIDUAL STUDENT MONTHLY & YEARLY ATTENDANCE INSPECTOR                */}
      {/* ========================================================================= */}
      <div id="dashboard-attendance-hub" className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
        {/* Top Bar with Period Pickers & Quick Register Links */}
        <div className="bg-gradient-to-r from-emerald-950 via-teal-900 to-slate-900 text-white px-5 py-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 shrink-0">
              <CalendarCheck2 size={20} />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-black text-sm sm:text-base tracking-tight text-white">
                  Overall School Attendance Analytics (Students & Staff)
                </h2>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/25 text-emerald-200 border border-emerald-400/30">
                  اسڪول شاگردن ۽ اسٽاف جي حاضري شرح
                </span>
              </div>
              <p className="text-[11px] text-slate-300 mt-0.5">
                Working-days-only calculation (Sundays & School Holidays excluded) • Weekly: Mon–Mon • Yearly: 1st April to Next Year 1st April.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="flex items-center gap-1.5 bg-white/10 border border-white/15 rounded-xl px-2.5 py-1.5">
              <span className="text-[10px] font-bold text-emerald-200 uppercase">Date / Week:</span>
              <input
                type="date"
                value={attRefDate}
                onChange={(e) => {
                  const v = e.target.value;
                  if (v) {
                    setAttRefDate(v);
                    const [y, m] = v.split('-').map(Number);
                    if (y) setAttYear(y);
                    if (m) setAttMonth(m);
                    setAttSessionStartYear(getAcademicYearForDate(v));
                  }
                }}
                className="bg-slate-900/70 text-white border border-white/20 rounded-lg px-2 py-0.5 text-[11px] font-mono font-bold focus:outline-none focus:ring-1 focus:ring-emerald-400"
              />
            </div>

            <div className="flex items-center gap-1 bg-white/10 border border-white/15 rounded-xl px-2.5 py-1.5">
              <select
                value={attMonth}
                onChange={(e) => setAttMonth(Number(e.target.value))}
                className="bg-slate-900/80 text-white border border-white/20 rounded-lg px-2 py-0.5 text-[11px] font-bold focus:outline-none"
                title="Monthly Rate Month"
              >
                {MONTH_NAMES.map((m, idx) => (
                  <option key={m} value={idx + 1}>{m}</option>
                ))}
              </select>
              <select
                value={attYear}
                onChange={(e) => setAttYear(Number(e.target.value))}
                className="bg-slate-900/80 text-white border border-white/20 rounded-lg px-2 py-0.5 text-[11px] font-mono font-bold focus:outline-none"
                title="Monthly Rate Year"
              >
                {[2024, 2025, 2026, 2027, 2028].map(yr => (
                  <option key={yr} value={yr}>{yr}</option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-1 bg-white/10 border border-white/15 rounded-xl px-2.5 py-1.5">
              <span className="text-[10px] font-bold text-amber-200 uppercase">Session:</span>
              <select
                value={attSessionStartYear}
                onChange={(e) => setAttSessionStartYear(Number(e.target.value))}
                className="bg-slate-900/80 text-white border border-white/20 rounded-lg px-2 py-0.5 text-[11px] font-mono font-bold focus:outline-none"
                title="Yearly Rate Session (1st April to Next Year 1st April)"
              >
                {[2024, 2025, 2026, 2027, 2028].map(yr => (
                  <option key={yr} value={yr}>
                    1 Apr {yr} – 1 Apr {yr + 1}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => navigate('school_calendar')}
              className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-[11px] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              School Calendar ↗
            </button>
            <button
              type="button"
              onClick={() => navigate('attendance')}
              className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-[11px] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Student Register ↗
            </button>
            <button
              type="button"
              onClick={() => navigate('teacher_attendance')}
              className="px-3 py-1.5 rounded-xl bg-purple-500 hover:bg-purple-400 text-white font-black text-[11px] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Staff Register ↗
            </button>
          </div>
        </div>

        {/* Selected Date Holiday Alert Strip (when attRefDate falls on Sunday or School Holiday) */}
        {periodAttendanceAnalytics.daily.holidayInfo?.isHoliday && (
          <div className="px-5 py-3 bg-rose-50 border-b border-rose-200 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2 text-rose-900">
              <CalendarDays size={16} className="text-rose-700 shrink-0" />
              <span className="font-bold">
                {periodAttendanceAnalytics.daily.holidayInfo.dateKey} ({periodAttendanceAnalytics.daily.holidayInfo.dayName})
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-bold">{periodAttendanceAnalytics.daily.holidayInfo.title}</span>
              {periodAttendanceAnalytics.daily.holidayInfo.details && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-rose-800">{periodAttendanceAnalytics.daily.holidayInfo.details}</span>
                </>
              )}
            </div>
            <button
              type="button"
              onClick={() => navigate('school_calendar')}
              className="text-rose-800 hover:text-rose-950 font-bold underline underline-offset-2 text-xs whitespace-nowrap shrink-0 cursor-pointer"
            >
              Manage in School Calendar
            </button>
          </div>
        )}

        {/* 4 Period Summary Cards: Daily, Weekly (Mon-Mon), Monthly, Yearly (1 Apr - 1 Apr) */}
        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 bg-slate-50/70 border-b border-slate-200">
          {[
            {
              key: 'daily',
              title: 'Daily Rate (روزاني)',
              subtitle: periodAttendanceAnalytics.daily.holidayInfo?.dayName
                ? `${attRefDate} (${periodAttendanceAnalytics.daily.holidayInfo.dayName.slice(0, 3)})`
                : attRefDate,
              accent: 'emerald',
              borderCls: 'border-emerald-200 hover:border-emerald-400',
              badgeCls: 'bg-emerald-100 text-emerald-800 border-emerald-200',
              barCls: 'bg-emerald-600',
              isDailyHoliday: Boolean(periodAttendanceAnalytics.daily.holidayInfo?.isHoliday),
              holidayTitle: periodAttendanceAnalytics.daily.holidayInfo?.title || '',
              data: periodAttendanceAnalytics.daily
            },
            {
              key: 'weekly',
              title: 'Weekly Rate (Mon → Mon)',
              subtitle: `${periodAttendanceAnalytics.weekStartStr} → ${periodAttendanceAnalytics.weekEndStr}`,
              accent: 'blue',
              borderCls: 'border-blue-200 hover:border-blue-400',
              badgeCls: 'bg-blue-100 text-blue-800 border-blue-200',
              barCls: 'bg-blue-600',
              isDailyHoliday: false,
              holidayTitle: '',
              data: periodAttendanceAnalytics.weekly
            },
            {
              key: 'monthly',
              title: 'Monthly Rate (مهينيوار)',
              subtitle: `${MONTH_NAMES[attMonth - 1]} ${attYear}`,
              accent: 'indigo',
              borderCls: 'border-indigo-200 hover:border-indigo-400',
              badgeCls: 'bg-indigo-100 text-indigo-800 border-indigo-200',
              barCls: 'bg-indigo-600',
              isDailyHoliday: false,
              holidayTitle: '',
              data: periodAttendanceAnalytics.monthly
            },
            {
              key: 'yearly',
              title: 'Yearly Rate (1 Apr – 1 Apr)',
              subtitle: `01 Apr ${attSessionStartYear} → 01 Apr ${attSessionStartYear + 1}`,
              accent: 'amber',
              borderCls: 'border-amber-200 hover:border-amber-400',
              badgeCls: 'bg-amber-100 text-amber-900 border-amber-200',
              barCls: 'bg-amber-600',
              isDailyHoliday: false,
              holidayTitle: '',
              data: periodAttendanceAnalytics.yearly
            }
          ].map(card => {
            const overallPct = card.data.overall.rate;
            const stdPct = card.data.students.rate;
            const stfPct = card.data.staff.rate;
            return (
              <div
                key={card.key}
                className={`bg-white rounded-2xl border ${card.borderCls} p-4 shadow-2xs transition-all flex flex-col justify-between space-y-3`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-slate-900">{card.title}</span>
                    <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${card.badgeCls} font-mono truncate max-w-[155px]`} title={card.subtitle}>
                      {card.subtitle}
                    </span>
                  </div>

                  {/* Overall Combined School Rate */}
                  <div className="mt-2.5 flex items-baseline justify-between">
                    <div>
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                        Overall Working-Days Rate
                      </span>
                      <span className="text-2xl font-black text-slate-950 font-mono tabular-nums">
                        {card.isDailyHoliday
                          ? 'Holiday'
                          : overallPct !== null
                          ? formatPct(overallPct)
                          : '0%'}
                      </span>
                    </div>
                    <span className="text-[10.5px] font-mono font-bold text-slate-600 tabular-nums">
                      {card.isDailyHoliday
                        ? 'Excluded'
                        : card.data.overall.workingSlots > 0
                        ? `${card.data.overall.present}/${card.data.overall.workingSlots}`
                        : 'No Entries'}
                    </span>
                  </div>

                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden mt-1.5">
                    <div
                      className={`h-full ${card.barCls} transition-all duration-500`}
                      style={{ width: `${card.isDailyHoliday ? 0 : Math.min(100, overallPct || 0)}%` }}
                    />
                  </div>
                </div>

                {/* Separate Students vs Staff Breakdown */}
                <div className="space-y-1.5 pt-2 border-t border-slate-100 text-[11px]">
                  {card.isDailyHoliday ? (
                    <div className="bg-rose-50 px-2.5 py-2 rounded-lg border border-rose-200 text-rose-900">
                      <p className="font-bold text-xs">{card.holidayTitle}</p>
                      <p className="text-[10px] text-rose-700 mt-0.5">
                        Non-working day (Sundays & Holidays excluded)
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="flex items-center justify-between bg-blue-50/70 px-2.5 py-1.5 rounded-lg border border-blue-100">
                        <div>
                          <span className="font-bold text-blue-950 block">Students (شاگرد)</span>
                          <span className="text-[10px] text-blue-700 font-mono tabular-nums">
                            P:{card.data.students.present} • A:{card.data.students.absent} • L:{card.data.students.leave}
                            {card.data.students.workingSlots > 0 ? ` / ${card.data.students.workingSlots}` : ''}
                            {card.data.students.daysLogged > 0 ? ` (${card.data.students.daysLogged}d)` : ''}
                          </span>
                        </div>
                        <span className="font-mono font-black text-sm text-blue-900 tabular-nums">
                          {stdPct !== null ? formatPct(stdPct) : '—'}
                        </span>
                      </div>

                      <div className="flex items-center justify-between bg-purple-50/70 px-2.5 py-1.5 rounded-lg border border-purple-100">
                        <div>
                          <span className="font-bold text-purple-950 block">Staff (اساتذہ / اسٽاف)</span>
                          <span className="text-[10px] text-purple-700 font-mono tabular-nums">
                            P:{card.data.staff.present} • A:{card.data.staff.absent} • L:{card.data.staff.leave}
                            {card.data.staff.workingSlots > 0 ? ` / ${card.data.staff.workingSlots}` : ''}
                            {card.data.staff.daysLogged > 0 ? ` (${card.data.staff.daysLogged}d)` : ''}
                          </span>
                        </div>
                        <span className="font-mono font-black text-sm text-purple-900 tabular-nums">
                          {stfPct !== null ? formatPct(stfPct) : '—'}
                        </span>
                      </div>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Individual Student Monthly & Yearly Attendance Lookup */}
        <div className="p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-teal-100 text-teal-800 border border-teal-200">
                <UserCheck size={18} />
              </div>
              <div>
                <h3 className="font-black text-slate-900 text-sm flex items-center gap-2 flex-wrap">
                  <span>Individual Student Attendance Rate (Monthly & Yearly)</span>
                  <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-teal-100 text-teal-800 border border-teal-200">
                    هر شاگرد جي مهينيوار ۽ سالياني حاضري چيڪ ڪريو
                  </span>
                </h3>
                <p className="text-[11px] text-slate-500">
                  Search or select any student to check their exact Monthly and Yearly attendance percentage, days present, absent, leave, and 12-month trend.
                </p>
              </div>
            </div>

            {/* Student Academic Year (1st Apr - 1st Apr) & Month Controls */}
            <div className="flex flex-wrap items-center gap-2 text-xs shrink-0">
              <div className="flex items-center gap-1.5 bg-slate-100 border border-slate-200 rounded-xl px-2.5 py-1.5">
                <CalendarDays size={14} className="text-teal-700" />
                <select
                  value={studentAttMonth}
                  onChange={(e) => setStudentAttMonth(Number(e.target.value))}
                  className="bg-white border border-slate-300 rounded-lg px-2 py-0.5 font-bold text-slate-900 text-xs focus:outline-none"
                >
                  {[4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3].map(m => (
                    <option key={m} value={m}>
                      {MONTH_NAMES[m - 1]} {resolveCalendarYearForAcademicMonth(studentAttSessionYear, m)}
                    </option>
                  ))}
                </select>
                <select
                  value={studentAttSessionYear}
                  onChange={(e) => setStudentAttSessionYear(Number(e.target.value))}
                  className="bg-white border border-slate-300 rounded-lg px-2 py-0.5 font-mono font-bold text-slate-900 text-xs focus:outline-none"
                >
                  {[2024, 2025, 2026, 2027, 2028].map(yr => (
                    <option key={yr} value={yr}>
                      1 Apr {yr} – 1 Apr {yr + 1}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Search & Select Student Controls */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-3">
              <select
                value={attStudentClassFilter}
                onChange={(e) => setAttStudentClassFilter(e.target.value as StudentClass | 'ALL')}
                className="w-full bg-slate-50 border border-slate-300 text-slate-900 rounded-xl px-3 py-2 text-xs font-bold focus:ring-2 focus:ring-teal-500 focus:outline-none"
              >
                <option value="ALL">All Classes ({students.length})</option>
                {ALL_CLASSES.map(cls => (
                  <option key={cls} value={cls}>{cls}</option>
                ))}
              </select>
            </div>

            <div className="md:col-span-4 relative">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-teal-600" />
              <input
                type="text"
                value={attStudentSearch}
                onChange={(e) => setAttStudentSearch(e.target.value)}
                placeholder="Search student by Name, GR No, Father..."
                className="w-full bg-slate-50 focus:bg-white border border-slate-300 focus:border-teal-500 rounded-xl pl-9 pr-8 py-2 text-xs font-semibold text-slate-900 focus:outline-none"
              />
              {attStudentSearch && (
                <button
                  type="button"
                  onClick={() => setAttStudentSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <div className="md:col-span-5">
              <select
                value={selectedAttStudentId}
                onChange={(e) => setSelectedAttStudentId(e.target.value)}
                className="w-full bg-teal-50/70 border-2 border-teal-300 text-slate-900 rounded-xl px-3 py-2 text-xs font-bold focus:ring-2 focus:ring-teal-500 focus:outline-none"
              >
                <option value="">-- Select Any Student to Inspect Attendance ({attStudentCandidates.length}) --</option>
                {attStudentCandidates.map(s => (
                  <option key={s.id} value={s.id}>
                    GR-{s.grNo} • {s.name} s/o {s.fatherName} ({s.currentClass})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Quick Search Match Chips when typing */}
          {attStudentSearch.trim() && attStudentCandidates.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {attStudentCandidates.slice(0, 8).map(s => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSelectedAttStudentId(s.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                    selectedAttStudentId === s.id
                      ? 'bg-teal-600 text-white border-teal-700 shadow-2xs'
                      : 'bg-slate-50 hover:bg-teal-50 text-slate-800 border-slate-200'
                  }`}
                >
                  GR-{s.grNo}: {s.name} ({s.currentClass})
                </button>
              ))}
            </div>
          )}

          {/* Selected Student Monthly & Yearly Attendance Report */}
          {selectedAttStudent && selectedStudentAttendanceAnalytics ? (
            <div className="bg-gradient-to-br from-slate-50 via-teal-50/30 to-white border-2 border-teal-200 rounded-2xl p-4 sm:p-5 space-y-4">
              {/* Student Profile Strip */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-teal-200/70">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-12 rounded-xl border border-teal-300 bg-white overflow-hidden shrink-0 flex items-center justify-center font-mono font-black text-xs text-teal-800">
                    {selectedAttStudent.photoUrl || (selectedAttStudent as any).profilePhoto ? (
                      <img
                        src={selectedAttStudent.photoUrl || (selectedAttStudent as any).profilePhoto}
                        alt={selectedAttStudent.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      `GR${selectedAttStudent.grNo}`
                    )}
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h4 className="font-black text-sm text-slate-900">{selectedAttStudent.name}</h4>
                      {selectedAttStudent.sindhiName && (
                        <span className="text-xs font-bold text-teal-800 font-sans" dir="rtl">
                          {selectedAttStudent.sindhiName}
                        </span>
                      )}
                      <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-slate-900 text-white">
                        GR-{selectedAttStudent.grNo}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-teal-100 text-teal-900 border border-teal-300">
                        {selectedAttStudent.currentClass}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Father: <strong>{selectedAttStudent.fatherName}</strong> • Roll No: <strong>{selectedAttStudent.rollNo}</strong>
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                  <div className="inline-flex items-center bg-slate-200/80 p-0.5 rounded-lg border border-slate-300 text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => setStudentInspectMode('attendance')}
                      className={`px-3 py-1 rounded-md transition-all cursor-pointer flex items-center gap-1.5 ${
                        studentInspectMode === 'attendance'
                          ? 'bg-teal-600 text-white shadow-xs'
                          : 'text-slate-700 hover:text-slate-900'
                      }`}
                    >
                      <CalendarCheck2 size={13} />
                      Attendance Analytics
                    </button>
                    <button
                      type="button"
                      onClick={() => setStudentInspectMode('tests')}
                      className={`px-3 py-1 rounded-md transition-all cursor-pointer flex items-center gap-1.5 ${
                        studentInspectMode === 'tests'
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'text-slate-700 hover:text-slate-900'
                      }`}
                    >
                      <TrendingUp size={13} />
                      Test Marks & Graph
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedAttStudentId('')}
                    className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-bold text-xs cursor-pointer"
                  >
                    Clear Student
                  </button>
                </div>
              </div>

              {studentInspectMode === 'tests' ? (
                <StudentTestProgressPanel
                  student={selectedAttStudent}
                  studentTestRecords={studentTestRecords}
                  marksRecords={allMarks}
                  subjects={subjects}
                  settings={settings}
                  onAddTestRecord={onAddStudentTestRecord}
                  onDeleteTestRecord={onDeleteStudentTestRecord}
                />
              ) : (
              /* Monthly + Yearly Dual Summary Cards */
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Selected Month Details */}
                <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-teal-700">
                        Monthly Attendance ({MONTH_NAMES[studentAttMonth - 1]} {resolveCalendarYearForAcademicMonth(studentAttSessionYear, studentAttMonth)})
                      </span>
                      <div className="flex items-baseline gap-2 mt-0.5">
                        <span className="text-3xl font-black text-slate-950 font-mono">
                          {selectedStudentAttendanceAnalytics.monthStats.rate !== null
                            ? formatPct(selectedStudentAttendanceAnalytics.monthStats.rate)
                            : '—'}
                        </span>
                        <span className="text-xs font-semibold text-slate-500">
                          {selectedStudentAttendanceAnalytics.monthStats.eligible
                            ? `(${selectedStudentAttendanceAnalytics.monthStats.present} / ${selectedStudentAttendanceAnalytics.monthStats.workingDays} working days)`
                            : '(Not yet admitted in this month)'}
                        </span>
                      </div>
                    </div>
                    <div className="flex gap-1.5 text-[10.5px] font-mono font-bold">
                      <span className="px-2 py-1 rounded bg-emerald-100 text-emerald-800">P: {selectedStudentAttendanceAnalytics.monthStats.present}</span>
                      <span className="px-2 py-1 rounded bg-rose-100 text-rose-800">A: {selectedStudentAttendanceAnalytics.monthStats.absent}</span>
                      <span className="px-2 py-1 rounded bg-amber-100 text-amber-800">L: {selectedStudentAttendanceAnalytics.monthStats.leave}</span>
                    </div>
                  </div>

                  {/* Day-by-Day Status Badges */}
                  <div>
                    <p className="text-[10px] font-bold text-slate-500 uppercase mb-1.5">
                      Day-by-Day Register Log ({MONTH_SHORT[studentAttMonth - 1]} 1 – {selectedStudentAttendanceAnalytics.dailyCells.length}):
                    </p>
                    <div className="grid grid-cols-10 sm:grid-cols-11 gap-1">
                      {selectedStudentAttendanceAnalytics.dailyCells.map(cell => {
                        const cls = cell.isBeforeAdmission
                          ? 'bg-slate-100 text-slate-400 border-slate-200'
                          : cell.status === 'Present'
                          ? 'bg-emerald-600 text-white border-emerald-700'
                          : cell.status === 'Late'
                          ? 'bg-amber-500 text-slate-950 border-amber-600'
                          : cell.status === 'Absent'
                          ? 'bg-rose-600 text-white border-rose-700'
                          : cell.status === 'Leave'
                          ? 'bg-sky-500 text-white border-sky-600'
                          : cell.isHoliday
                          ? 'bg-slate-200 text-slate-500 border-slate-300'
                          : 'bg-slate-50 text-slate-400 border-slate-200';
                        const shortCode = cell.isBeforeAdmission
                          ? '—'
                          : cell.status === 'Present'
                          ? 'P'
                          : cell.status === 'Late'
                          ? 'Lt'
                          : cell.status === 'Absent'
                          ? 'A'
                          : cell.status === 'Leave'
                          ? 'L'
                          : cell.isHoliday
                          ? (cell.isSunday ? 'S' : 'H')
                          : '–';
                        return (
                          <div
                            key={cell.day}
                            title={`${cell.dateKey}: ${
                              cell.isBeforeAdmission
                                ? 'Before Admission Date'
                                : cell.status || (cell.isFuture ? 'Upcoming' : 'Unmarked')
                            }`}
                            className={`rounded border px-1 py-0.5 text-center leading-tight ${cls}`}
                          >
                            <div className="text-[8.5px] opacity-80 font-mono">{cell.day}</div>
                            <div className="text-[9.5px] font-black">{shortCode}</div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Selected Year Details + 12-Month Breakdown */}
                <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-indigo-700">
                        Yearly Attendance (01 Apr {studentAttSessionYear} → 01 Apr {studentAttSessionYear + 1})
                      </span>
                      <div className="flex items-baseline gap-2 mt-0.5">
                        <span className="text-3xl font-black text-indigo-950 font-mono">
                          {selectedStudentAttendanceAnalytics.yearStats.rate !== null
                            ? formatPct(selectedStudentAttendanceAnalytics.yearStats.rate)
                            : '—'}
                        </span>
                        <span className="text-xs font-semibold text-slate-500">
                          {selectedStudentAttendanceAnalytics.yearStats.workingDays > 0
                            ? `(${selectedStudentAttendanceAnalytics.yearStats.present} / ${selectedStudentAttendanceAnalytics.yearStats.workingDays} working days • ${selectedStudentAttendanceAnalytics.yearStats.activeMonths}m)`
                            : '(No register records in session)'}
                        </span>
                      </div>
                    </div>
                    <div className="flex gap-1.5 text-[10.5px] font-mono font-bold">
                      <span className="px-2 py-1 rounded bg-emerald-100 text-emerald-800">P: {selectedStudentAttendanceAnalytics.yearStats.present}</span>
                      <span className="px-2 py-1 rounded bg-rose-100 text-rose-800">A: {selectedStudentAttendanceAnalytics.yearStats.absent}</span>
                      <span className="px-2 py-1 rounded bg-amber-100 text-amber-800">L: {selectedStudentAttendanceAnalytics.yearStats.leave}</span>
                    </div>
                  </div>

                  <div>
                    <p className="text-[10px] font-bold text-slate-500 uppercase mb-1.5">
                      12-Month Register Breakdown (Click any month to view days):
                    </p>
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                      {selectedStudentAttendanceAnalytics.monthlyBreakdown.map(mItem => {
                        const isActiveMonth = mItem.month === studentAttMonth;
                        const hasEntries = (mItem.hasRegisterData || mItem.marked > 0) && mItem.eligible && mItem.workingDays > 0;
                        return (
                          <button
                            key={mItem.month}
                            type="button"
                            onClick={() => setStudentAttMonth(mItem.month)}
                            className={`p-2 rounded-lg border text-left transition-all cursor-pointer ${
                              isActiveMonth
                                ? 'bg-indigo-600 text-white border-indigo-700 shadow-xs'
                                : hasEntries
                                ? 'bg-indigo-50/60 hover:bg-indigo-100 text-slate-900 border-indigo-200'
                                : 'bg-slate-50 hover:bg-slate-100 text-slate-400 border-slate-200'
                            }`}
                          >
                            <div className="flex items-center justify-between text-[10px] font-bold">
                              <span>{mItem.shortName}</span>
                              <span className="font-mono font-black">
                                {mItem.rate !== null ? formatPct(mItem.rate) : '—'}
                              </span>
                            </div>
                            <div className={`text-[9px] font-mono mt-0.5 ${isActiveMonth ? 'text-indigo-100' : 'text-slate-500'}`}>
                              {hasEntries
                                ? `${mItem.present}/${mItem.workingDays} days`
                                : !mItem.eligible
                                ? 'Not enrolled'
                                : 'No register'}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
              )}
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center text-xs text-slate-500">
              Select or search any student above to view their complete Monthly & Yearly attendance rate and day-by-day log.
            </div>
          )}
        </div>
      </div>

      {/* Main Grid: Enrollment Circle Chart & Class Breakdowns */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Left 2 Cols: Class Breakdown & Enrollment Circle Chart */}
        <div className="lg:col-span-2 space-y-6">
          
          {/* DEDICATED ENROLLMENT CIRCLE (DONUT) CHART CARD */}
          <div className="bg-white border border-slate-200/90 rounded-2xl shadow-xs overflow-hidden">
            <div className="bg-slate-50/80 px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600 text-white shadow-xs">
                  <PieChart size={18} />
                </div>
                <div>
                  <h2 className="font-bold text-slate-900 text-sm">Enrollment Circle Chart (صوابديدي دائري چارٽ)</h2>
                  <p className="text-[11px] text-slate-500 font-medium">Click any slice or card to filter & print student tokens</p>
                </div>
              </div>

              {/* Chart Toggle Mode Buttons */}
              <div className="flex items-center gap-1.5 bg-slate-200/70 p-1 rounded-xl border border-slate-300/60">
                <button
                  onClick={() => setChartMode('gender')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    chartMode === 'gender'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  👫 Gender Ratio
                </button>
                <button
                  onClick={() => setChartMode('class')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    chartMode === 'class'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  🏫 Class Breakdown
                </button>
                <button
                  onClick={() => setChartMode('surname')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                    chartMode === 'surname'
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'text-slate-700 hover:text-slate-900'
                  }`}
                >
                  🏷️ Caste / Surname (ذات)
                </button>
              </div>
            </div>

            <div className="p-6">
              <div className="flex flex-col md:flex-row items-center justify-around gap-8">
                
                {/* Donut Graphic Canvas with Centered Badge */}
                <div className="relative flex items-center justify-center shrink-0">
                  {chartMode === 'gender'
                    ? renderGenderDonut()
                    : chartMode === 'class'
                    ? renderClassDonut()
                    : renderSurnameDonut()}
                  
                  {/* Center Stat Inside Donut Circle - Interactive */}
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-4">
                    <button
                      onClick={() => setDrillDown({ type: 'all', title: 'All Enrolled Active Pupils', sindhiTitle: 'سمورا داخلا ٿيل شاگرد' })}
                      className="cursor-pointer hover:scale-105 transition-transform"
                      title="Click to view full student directory"
                    >
                      <span className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight leading-none block">
                        {activeStudents.length}
                      </span>
                      <span className="text-[10px] sm:text-xs font-extrabold uppercase tracking-wider text-slate-500 mt-1 block">
                        Total Pupils (ڪل شاگرد)
                      </span>
                    </button>

                    {chartMode === 'gender' ? (
                      <div className="flex items-center justify-center gap-1.5 mt-2.5">
                        <button
                          onClick={() => setDrillDown({ type: 'boys', title: 'Boys Pupils (ڇوڪرا)', sindhiTitle: 'ڇوڪرا شاگرد' })}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-100 hover:bg-blue-200 text-blue-900 border border-blue-200 text-xs font-extrabold shadow-2xs cursor-pointer hover:scale-105 transition-all"
                          title="Click to view all Boys"
                        >
                          👦 {totalBoys}
                        </button>
                        <button
                          onClick={() => setDrillDown({ type: 'girls', title: 'Girls Pupils (ڇوڪريون)', sindhiTitle: 'ڇوڪريون شاگردياڻيون' })}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-pink-100 hover:bg-pink-200 text-pink-900 border border-pink-200 text-xs font-extrabold shadow-2xs cursor-pointer hover:scale-105 transition-all"
                          title="Click to view all Girls"
                        >
                          👧 {totalGirls}
                        </button>
                      </div>
                    ) : chartMode === 'class' ? (
                      <button
                        onClick={() => setDrillDown({ type: 'all', title: 'All Class Enrolled Pupils', sindhiTitle: 'سمورا داخلا ٿيل شاگرد' })}
                        className="mt-2 text-[10px] font-extrabold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-2.5 py-0.5 rounded-full cursor-pointer hover:scale-105 transition-all"
                      >
                        Kachi – 8th Enrolled
                      </button>
                    ) : (
                      <button
                        onClick={() => setChartMode('surname')}
                        className="mt-2 text-[10px] font-extrabold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 px-2.5 py-0.5 rounded-full cursor-pointer hover:scale-105 transition-all"
                      >
                        {surnameBreakdown.length} Castes / ذاتيون
                      </button>
                    )}
                  </div>
                </div>

                {/* Donut Legend & Breakdown Details - All Clickable */}
                <div className="flex-1 space-y-4 w-full">
                  {chartMode === 'gender' ? (
                    <div className="space-y-3">
                      <div 
                        onClick={() => setDrillDown({ type: 'boys', title: 'Boys Pupils (ڇوڪرا)', sindhiTitle: 'ڇوڪرا شاگرد' })}
                        className="p-4 rounded-xl bg-blue-50/80 border border-blue-200/70 hover:border-blue-400 flex items-center justify-between shadow-2xs cursor-pointer hover:scale-[1.01] hover:shadow-md transition-all group"
                        title="Click to open full list of Boys"
                      >
                        <div className="flex items-center gap-3">
                          <span className="w-4 h-4 rounded-full bg-blue-600 border-2 border-white shadow-xs"></span>
                          <div>
                            <p className="text-xs font-bold text-blue-950 group-hover:text-blue-700 flex items-center gap-1.5">
                              <span>Boys (ڇوڪرا)</span>
                              <span className="text-[10px] font-normal text-blue-600 opacity-0 group-hover:opacity-100 transition-opacity">Click to view</span>
                            </p>
                            <p className="text-[11px] text-blue-700 font-medium">{totalBoys} Enrolled Pupils</p>
                          </div>
                        </div>
                        <span className="text-lg font-black text-blue-700 bg-white px-3 py-1 rounded-lg border border-blue-200 shadow-2xs group-hover:bg-blue-600 group-hover:text-white transition-colors">
                          {boysPct}%
                        </span>
                      </div>

                      <div 
                        onClick={() => setDrillDown({ type: 'girls', title: 'Girls Pupils (ڇوڪريون)', sindhiTitle: 'ڇوڪريون شاگردياڻيون' })}
                        className="p-4 rounded-xl bg-pink-50/80 border border-pink-200/70 hover:border-pink-400 flex items-center justify-between shadow-2xs cursor-pointer hover:scale-[1.01] hover:shadow-md transition-all group"
                        title="Click to open full list of Girls"
                      >
                        <div className="flex items-center gap-3">
                          <span className="w-4 h-4 rounded-full bg-pink-500 border-2 border-white shadow-xs"></span>
                          <div>
                            <p className="text-xs font-bold text-pink-950 group-hover:text-pink-700 flex items-center gap-1.5">
                              <span>Girls (ڇوڪريون)</span>
                              <span className="text-[10px] font-normal text-pink-600 opacity-0 group-hover:opacity-100 transition-opacity">Click to view</span>
                            </p>
                            <p className="text-[11px] text-pink-700 font-medium">{totalGirls} Enrolled Pupils</p>
                          </div>
                        </div>
                        <span className="text-lg font-black text-pink-700 bg-white px-3 py-1 rounded-lg border border-pink-200 shadow-2xs group-hover:bg-pink-600 group-hover:text-white transition-colors">
                          {girlsPct}%
                        </span>
                      </div>
                    </div>
                  ) : chartMode === 'class' ? (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {classBreakdown.map((clsItem, idx) => {
                        const pct = totalStudents > 0 ? Math.round((clsItem.count / totalStudents) * 100) : 0;
                        const color = CLASS_COLORS[idx % CLASS_COLORS.length];
                        return (
                          <div 
                            key={clsItem.name}
                            onClick={() => setDrillDown({ type: 'class', value: clsItem.name, title: `${clsItem.name} Pupils`, sindhiTitle: `${clsItem.name} جا شاگرد` })}
                            className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 hover:border-blue-400 hover:bg-white flex flex-col justify-between cursor-pointer hover:scale-105 hover:shadow-xs transition-all"
                            title={`Click to view ${clsItem.count} pupils of ${clsItem.name}`}
                          >
                            <div className="flex items-center gap-2">
                              <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }}></span>
                              <span className="text-xs font-bold text-slate-800 truncate">{clsItem.name}</span>
                            </div>
                            <div className="mt-2 flex items-baseline justify-between">
                              <span className="text-sm font-black text-slate-900">{clsItem.count}</span>
                              <span className="text-[10px] font-bold text-slate-500 font-mono">{pct}%</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-56 overflow-y-auto pr-1">
                        {surnameBreakdown.slice(0, 9).map((sItem, idx) => {
                          const color = SURNAME_COLORS[idx % SURNAME_COLORS.length];
                          return (
                            <div
                              key={sItem.name}
                              onClick={() => setDrillDown({ type: 'surname', value: sItem.name, title: `Caste / Surname: ${sItem.name}`, sindhiTitle: `ذات / قوم: ${sItem.name}` })}
                              className="p-2 rounded-xl bg-amber-50/50 border border-amber-200/80 hover:border-amber-400 hover:bg-white flex flex-col justify-between cursor-pointer hover:scale-105 hover:shadow-xs transition-all"
                              title={`Click to view students with surname ${sItem.name}`}
                            >
                              <div className="flex items-center gap-1.5">
                                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }}></span>
                                <span className="text-xs font-bold text-slate-900 truncate" title={sItem.name}>
                                  {sItem.name}
                                </span>
                              </div>
                              <div className="mt-1 flex items-baseline justify-between text-[11px]">
                                <span className="font-black text-amber-950 font-mono">{sItem.count} Pupils</span>
                                <span className="font-bold text-amber-700 font-mono text-[10px]">{sItem.percentage}%</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      <p className="text-[10.5px] text-slate-500 font-medium text-right">
                        Click any caste to view & print student list
                      </p>
                    </div>
                  )}

                  {/* Summary Bar */}
                  <div className="pt-2 flex items-center justify-between text-xs text-slate-600 font-medium border-t border-slate-100">
                    <span>Active Session: <strong className="text-slate-900">{settings.currentAcademicYear}</strong></span>
                    <button 
                      onClick={() => setDrillDown({ type: 'all', title: 'All Enrolled Active Pupils', sindhiTitle: 'سمورا داخلا ٿيل شاگرد' })}
                      className="text-blue-600 hover:text-blue-700 font-bold flex items-center gap-1 cursor-pointer"
                    >
                      View All Students <ChevronRight size={13} />
                    </button>
                  </div>
                </div>

              </div>
            </div>
          </div>

          {/* Class-wise Bar Progress Visualization - Clickable */}
          <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
            <div className="bg-slate-50/80 px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <GraduationCap className="text-blue-600" size={18} />
                <h2 className="font-bold text-slate-800 text-sm">Class-wise Gender Distribution</h2>
              </div>
              <span className="text-xs text-slate-500 font-medium">Click on any class or gender to drill down</span>
            </div>

            <div className="p-6 space-y-4">
              <div className="space-y-3">
                {classBreakdown.map((item) => {
                  const total = item.count;
                  const boyPct = total > 0 ? (item.male / total) * 100 : 0;
                  const girlPct = total > 0 ? (item.female / total) * 100 : 0;
                  return (
                    <div 
                      key={item.name} 
                      onClick={() => setDrillDown({ type: 'class', value: item.name, title: `${item.name} Pupils`, sindhiTitle: `${item.name} جا شاگرد` })}
                      className="space-y-1.5 p-3 rounded-xl bg-slate-50 border border-slate-200/80 hover:bg-white hover:border-blue-400 hover:shadow-xs transition-all cursor-pointer group"
                      title={`Click to view students of ${item.name}`}
                    >
                      <div className="flex items-center justify-between text-xs font-medium">
                        <span className="font-bold text-slate-900 group-hover:text-blue-600 transition-colors">{item.name}</span>
                        <div className="text-slate-600 font-mono font-semibold text-[11px] flex items-center gap-2">
                          <span>Total: <strong className="text-slate-900">{item.count}</strong></span>
                          <span>|</span>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setDrillDown({ type: 'class', value: item.name, genderFilter: 'Male', title: `${item.name} Boys (ڇوڪرا)`, sindhiTitle: `${item.name} ڇوڪرا` });
                            }}
                            className="text-blue-600 hover:underline px-1 py-0.5 rounded hover:bg-blue-50 cursor-pointer font-bold"
                          >
                            Boys: {item.male}
                          </button>
                          <span>|</span>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setDrillDown({ type: 'class', value: item.name, genderFilter: 'Female', title: `${item.name} Girls (ڇوڪريون)`, sindhiTitle: `${item.name} ڇوڪريون` });
                            }}
                            className="text-pink-600 hover:underline px-1 py-0.5 rounded hover:bg-pink-50 cursor-pointer font-bold"
                          >
                            Girls: {item.female}
                          </button>
                        </div>
                      </div>
                      <div className="w-full bg-slate-200 h-2.5 rounded-full overflow-hidden flex shadow-inner">
                        {boyPct > 0 && (
                          <div 
                            className="bg-blue-600 h-full transition-all duration-500" 
                            style={{ width: `${boyPct}%` }}
                          ></div>
                        )}
                        {girlPct > 0 && (
                          <div 
                            className="bg-pink-500 h-full transition-all duration-500" 
                            style={{ width: `${girlPct}%` }}
                          ></div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Colorful Footer Box */}
              <div className="mt-6 bg-gradient-to-r from-slate-900 via-blue-950 to-indigo-950 text-white p-5 rounded-2xl shadow-md flex flex-col sm:flex-row items-center justify-between gap-4 border border-blue-900">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 flex items-center justify-center font-black shadow">
                    <GraduationCap size={26} />
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-widest text-amber-300 font-bold">Institutional Summary</p>
                    <h3 className="text-xs font-bold text-white">{settings.schoolName}</h3>
                  </div>
                </div>
                <div className="flex items-center gap-4 bg-slate-800/90 px-5 py-2.5 rounded-xl border border-slate-700 text-center shrink-0">
                  <div>
                    <p className="text-[10px] uppercase font-bold text-blue-400">Boys</p>
                    <p className="text-lg font-black text-white">{totalBoys}</p>
                  </div>
                  <div className="w-px h-7 bg-slate-600"></div>
                  <div>
                    <p className="text-[10px] uppercase font-bold text-pink-400">Girls</p>
                    <p className="text-lg font-black text-white">{totalGirls}</p>
                  </div>
                  <div className="w-px h-7 bg-slate-600"></div>
                  <div>
                    <p className="text-[10px] uppercase font-bold text-amber-400">Total</p>
                    <p className="text-lg font-black text-amber-300">{activeStudents.length}</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Surname / Caste-Wise Distribution & Count Card */}
          <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
            <div className="bg-gradient-to-r from-amber-50/90 via-orange-50/50 to-slate-50 px-6 py-4 border-b border-amber-200/80 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-600 text-white shadow-xs">
                  <Tag size={17} />
                </div>
                <div>
                  <h2 className="font-black text-slate-900 text-sm flex items-center gap-1.5">
                    <span>Surname / Caste-Wise Student Distribution</span>
                    <span className="text-[11px] text-amber-800 font-bold bg-amber-100/90 px-2 py-0.5 rounded-full border border-amber-300">
                      ذات / قوم وار شاگردن جو تعداد
                    </span>
                  </h2>
                  <p className="text-[11px] text-slate-500 font-medium">
                    Comprehensive census of student family surnames & tribes
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button 
                  onClick={() => navigate('photo-studio')}
                  className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow-xs transition-colors cursor-pointer flex items-center gap-1.5"
                  title="Open Photo Studio to bulk update surnames for students"
                >
                  <Users size={13} />
                  <span>Bulk Update in Studio</span>
                </button>
              </div>
            </div>

            <div className="p-6 space-y-4">
              {/* Summary Metrics Row */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3 rounded-xl bg-amber-50/60 border border-amber-200 flex items-center justify-between">
                  <div>
                    <span className="text-[10.5px] uppercase font-bold text-amber-800">Unique Surnames</span>
                    <p className="text-xl font-black text-amber-950 font-mono">
                      {surnameBreakdown.filter(s => !s.name.startsWith('Unspecified')).length}
                    </p>
                  </div>
                  <Tag size={22} className="text-amber-500 opacity-60" />
                </div>

                <div className="p-3 rounded-xl bg-blue-50/60 border border-blue-200 flex items-center justify-between">
                  <div>
                    <span className="text-[10.5px] uppercase font-bold text-blue-800">Dominant Caste</span>
                    <p className="text-base font-black text-blue-950 truncate max-w-[140px]">
                      {surnameBreakdown.find(s => !s.name.startsWith('Unspecified'))?.name || '—'}
                    </p>
                    <span className="text-[10px] text-blue-600 font-mono font-bold">
                      {surnameBreakdown.find(s => !s.name.startsWith('Unspecified'))?.count || 0} Pupils (
                      {surnameBreakdown.find(s => !s.name.startsWith('Unspecified'))?.percentage || 0}%)
                    </span>
                  </div>
                  <Award size={22} className="text-blue-500 opacity-60" />
                </div>

                <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200 flex items-center justify-between">
                  <div>
                    <span className="text-[10.5px] uppercase font-bold text-emerald-800">Recorded Ratio</span>
                    <p className="text-xl font-black text-emerald-950 font-mono">
                      {totalStudents > 0
                        ? `${Math.round(
                            (activeStudents.filter(s => s.casteSurname && s.casteSurname.trim() !== '').length /
                              totalStudents) *
                              100
                          )}%`
                        : '0%'}
                    </p>
                    <span className="text-[10px] text-emerald-700 font-semibold">
                      {activeStudents.filter(s => s.casteSurname && s.casteSurname.trim() !== '').length} of {activeStudents.length} Students
                    </span>
                  </div>
                  <CheckCircle2 size={22} className="text-emerald-500 opacity-60" />
                </div>
              </div>

              {/* Search Box */}
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
                <input
                  type="text"
                  value={surnameFilterQuery}
                  onChange={(e) => setSurnameFilterQuery(e.target.value)}
                  placeholder="Filter surnames e.g. Samejo, Rahimoon, Bajeer..."
                  className="w-full bg-slate-50 focus:bg-white border border-slate-200 rounded-xl pl-8.5 pr-3 py-1.5 text-xs text-slate-900 focus:ring-2 focus:ring-amber-500 font-medium"
                />
              </div>

              {/* Surnames List with Progress Bars */}
              <div className="space-y-2.5 max-h-96 overflow-y-auto pr-1">
                {surnameBreakdown
                  .filter(item => {
                    if (!surnameFilterQuery.trim()) return true;
                    return item.name.toLowerCase().includes(surnameFilterQuery.toLowerCase().trim());
                  })
                  .map((item, idx) => {
                    const isUnspecified = item.name.startsWith('Unspecified');
                    const boyPct = item.count > 0 ? (item.male / item.count) * 100 : 0;
                    const girlPct = item.count > 0 ? (item.female / item.count) * 100 : 0;

                    return (
                      <div
                        key={item.name}
                        onClick={() => {
                          setDrillDown({
                            type: 'surname',
                            value: item.name,
                            title: `Caste / Surname: ${item.name} (${item.count} Pupils)`,
                            sindhiTitle: `ذات / قوم: ${item.name}`
                          });
                        }}
                        role="button"
                        tabIndex={0}
                        title={`Click to view all ${item.count} students with caste ${item.name}`}
                        className={`p-3 rounded-xl border transition-all cursor-pointer group ${
                          isUnspecified
                            ? 'bg-rose-50/50 border-rose-200 hover:bg-rose-100 hover:border-rose-300'
                            : 'bg-slate-50/60 border-slate-200/80 hover:bg-amber-50/80 hover:border-amber-300 hover:shadow-xs'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs font-medium mb-1.5">
                          <div className="flex items-center gap-2">
                            <span className={`w-5 h-5 rounded-md flex items-center justify-center font-mono font-bold text-[10px] ${
                              isUnspecified ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-900 group-hover:bg-amber-200'
                            }`}>
                              {idx + 1}
                            </span>
                            <span className={`font-bold group-hover:text-amber-900 ${isUnspecified ? 'text-rose-800' : 'text-slate-900'}`}>
                              {item.name}
                            </span>
                            <span className="text-[10px] text-amber-700/80 font-medium opacity-0 group-hover:opacity-100 transition-opacity">
                              (Click to open list ↗)
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            <span className="text-slate-600 font-mono font-semibold text-[11px]">
                              Total: <strong className="text-slate-900">{item.count}</strong> &nbsp;|&nbsp;{' '}
                              <span className="text-blue-600">👦 {item.male}</span> &nbsp;|&nbsp;{' '}
                              <span className="text-pink-600">👧 {item.female}</span>
                            </span>
                            <span className="font-mono font-black text-amber-900 bg-amber-100 border border-amber-200 px-2 py-0.5 rounded-md text-[10.5px]">
                              {item.percentage}%
                            </span>
                          </div>
                        </div>

                        {/* Dual-color Progress bar (Boys / Girls) */}
                        <div className="w-full bg-slate-200 h-2 rounded-full overflow-hidden flex shadow-inner">
                          {boyPct > 0 && (
                            <div
                              className="bg-blue-600 h-full transition-all duration-500"
                              style={{ width: `${boyPct}%` }}
                              title={`Boys: ${item.male} (${Math.round(boyPct)}%)`}
                            ></div>
                          )}
                          {girlPct > 0 && (
                            <div
                              className="bg-pink-500 h-full transition-all duration-500"
                              style={{ width: `${girlPct}%` }}
                              title={`Girls: ${item.female} (${Math.round(girlPct)}%)`}
                            ></div>
                          )}
                        </div>
                      </div>
                    );
                  })}
              </div>

              {/* Bottom Quick-Update Helper Alert if any students missing surname */}
              {activeStudents.some(s => !s.casteSurname || s.casteSurname.trim() === '') && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 flex items-center justify-between text-xs text-amber-900 gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-amber-600 font-bold text-sm">💡</span>
                    <span>
                      <strong>{activeStudents.filter(s => !s.casteSurname || s.casteSurname.trim() === '').length}</strong> students have no surname recorded.
                      Use the Bulk Profile Studio to assign Samejo, Rahimoon, etc., in 1 click!
                    </span>
                  </div>
                  <button
                    onClick={() => navigate('photo-studio')}
                    className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] shrink-0 transition-colors cursor-pointer"
                  >
                    Open Studio
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right 1 Col: Profile & Outward Logs */}
        <div className="space-y-6">
          {/* Institutional Information Profile Card */}
          <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
            <div className="bg-slate-50 px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-bold text-xs text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <School size={15} className="text-blue-600" /> Institutional Profile
              </h3>
              <span className="text-[10px] text-blue-700 font-mono font-bold bg-blue-100 px-2 py-0.5 rounded-full">
                Govt. Sindh
              </span>
            </div>

            <div className="p-5 space-y-3 text-xs">
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">School Name:</span>
                <span className="font-bold text-slate-900 text-right">{settings.shortName}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">SEMIS Code:</span>
                <span className="font-mono font-bold text-blue-600">{settings.semisCode}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Level:</span>
                <span className="font-semibold text-slate-800">Elementary (Kachi - 8th)</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">UC:</span>
                <span className="font-semibold text-slate-800">{settings.unionCouncil}</span>
              </div>
              <div className="flex justify-between py-1 border-b border-slate-100">
                <span className="text-slate-500">Headmaster:</span>
                <span className="font-bold text-slate-900">{settings.headmasterName}</span>
              </div>
              {settings.latitude && settings.longitude && (() => {
                const lat = parseFloat(settings.latitude || '24.3948');
                const lng = parseFloat(settings.longitude || '68.2231');

                return (
                  <div className="space-y-3 pt-2">
                    <SchoolMapPicker
                      initialLat={lat}
                      initialLng={lng}
                      height="200px"
                      readOnly={true}
                      schoolName={settings.schoolName}
                      schoolAddress={settings.schoolAddress}
                      semisCode={settings.semisCode}
                      radiusFeet={SCHOOL_GEOFENCE_RADIUS_FEET}
                      autoTrackDevice={false}
                      devicePosition={
                        geofence.currentLat !== null && geofence.currentLng !== null
                          ? {
                              lat: geofence.currentLat,
                              lng: geofence.currentLng,
                              accuracyMeters: geofence.accuracyMeters
                            }
                          : null
                      }
                    />

                    <div className="flex flex-wrap items-center justify-between gap-1.5 px-1">
                      <div className="space-y-0.5">
                        <span className="block text-[10px] text-slate-600 font-mono font-bold tabular-nums">
                          Saved Pin: {lat.toFixed(6)}, {lng.toFixed(6)} · {SCHOOL_GEOFENCE_RADIUS_FEET} ft Radius
                        </span>
                        {geofence.currentLat !== null && geofence.currentLng !== null && (
                          <span className="block text-[10px] text-blue-700 font-mono tabular-nums">
                            Device GPS: {geofence.currentLat.toFixed(6)}, {geofence.currentLng.toFixed(6)}{geofence.accuracyFeet ? ` (±${geofence.accuracyFeet} ft)` : ''}
                          </span>
                        )}
                        {geofence.distanceFeet !== null && (
                          <span
                            className={`inline-block text-[10px] font-bold px-1.5 py-0.5 rounded ${
                              geofence.isLowAccuracy
                                ? 'bg-blue-100 text-blue-900'
                                : geofence.isOutsideRadius
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {geofence.isLowAccuracy
                              ? `Coarse GPS (±${geofence.accuracyFeet} ft) — Waiting for Precise Lock`
                              : geofence.isOutsideRadius
                              ? `Outside Saved 100 ft (${Math.round(geofence.distanceFeet)} ft away)`
                              : `Inside Saved 100 ft (${Math.round(geofence.distanceFeet)} ft)`}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          try { sessionStorage.setItem('gbels_settings_target_tab', 'location'); } catch {}
                          navigate('settings');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 text-[10px] font-bold transition-all flex items-center gap-1 cursor-pointer"
                        title="Pinpoint & Adjust Saved School Coordinates"
                      >
                        <MapIcon size={12} />
                        <span>Change School Pin</span>
                      </button>
                    </div>
                  </div>
                );
              })()}
              <div className="pt-2">
                <button
                  onClick={() => navigate('settings')}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-slate-800 to-slate-900 hover:from-slate-700 hover:to-slate-800 text-white font-bold text-xs transition-all flex items-center justify-center gap-1.5 shadow-sm"
                >
                  Edit School Settings <ChevronRight size={14} />
                </button>
              </div>
            </div>
          </div>

          {/* Recent Outward Dispatch Memos */}
          <div className="bg-white border border-slate-200 rounded-2xl shadow-xs overflow-hidden">
            <div className="bg-slate-50 px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-bold text-xs text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <Send size={14} className="text-rose-600" /> Recent Dispatch
              </h3>
              <button
                onClick={() => navigate('outward_register')}
                className="text-[11px] text-blue-600 font-bold hover:underline"
              >
                View All
              </button>
            </div>

            <div className="p-5 space-y-2.5 text-xs">
              {allOutward.slice(0, 3).map((entry: any) => (
                <div key={entry.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 hover:border-slate-300">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-blue-600 text-[10px]">{entry.outwardNo || entry.dispatchNo}</span>
                    <span className="text-[10px] text-slate-400">{entry.date || entry.dispatchDate}</span>
                  </div>
                  <p className="font-semibold text-slate-900 mt-1 line-clamp-1">{entry.subject}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">To: {entry.addressedTo || entry.recipient}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* =========================================================================
          INTERACTIVE DRILL-DOWN MODAL FOR DASHBOARD BUTTONS / CHARTS / CASTE
      ========================================================================= */}
      {drillDown && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-5xl rounded-3xl shadow-2xl border border-slate-200 flex flex-col max-h-[90vh] overflow-hidden">
            {/* Header */}
            <div className="bg-gradient-to-r from-slate-900 via-blue-950 to-slate-900 text-white px-6 py-4 flex items-center justify-between border-b border-blue-900/40 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center text-blue-300">
                  <Filter size={20} />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-black tracking-tight text-white">{drillDown.title}</h2>
                    <span className="px-2.5 py-0.5 rounded-full bg-blue-500/30 border border-blue-400/30 text-blue-200 font-mono text-xs font-bold">
                      {drillDownStudents.length} Students
                    </span>
                  </div>
                  {drillDown.sindhiTitle && (
                    <p className="text-xs text-amber-300 font-medium font-serif mt-0.5">
                      {drillDown.sindhiTitle} • فلٽر ٿيل شاگردن جي مڪمل فهرست
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setDrillDown(null);
                    setDrillDownSearch('');
                  }}
                  className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-all cursor-pointer"
                  title="Close"
                >
                  <X size={18} />
                </button>
              </div>
            </div>

            {/* Filter & Search Bar */}
            <div className="p-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="relative flex-1 min-w-[240px]">
                <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={drillDownSearch}
                  onChange={(e) => setDrillDownSearch(e.target.value)}
                  placeholder="Filter by name, father name, GR No, caste..."
                  className="w-full bg-white border border-slate-300 rounded-xl pl-9.5 pr-4 py-2 text-xs font-medium text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                />
                {drillDownSearch && (
                  <button
                    onClick={() => setDrillDownSearch('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              {/* Gender Quick-Filter Pill buttons if class or surname */}
              {(drillDown.type === 'class' || drillDown.type === 'surname' || drillDown.type === 'all') && (
                <div className="flex items-center gap-1.5 bg-slate-200/80 p-1 rounded-xl text-xs font-bold">
                  <button
                    onClick={() => setDrillDown(prev => prev ? { ...prev, genderFilter: undefined } : null)}
                    className={`px-3 py-1 rounded-lg transition-all ${
                      !drillDown.genderFilter ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    All ({drillDownStudents.length})
                  </button>
                  <button
                    onClick={() => setDrillDown(prev => prev ? { ...prev, genderFilter: 'Male' } : null)}
                    className={`px-3 py-1 rounded-lg transition-all flex items-center gap-1 ${
                      drillDown.genderFilter === 'Male' ? 'bg-blue-600 text-white shadow-xs' : 'text-blue-700 hover:text-blue-900'
                    }`}
                  >
                    👦 Boys
                  </button>
                  <button
                    onClick={() => setDrillDown(prev => prev ? { ...prev, genderFilter: 'Female' } : null)}
                    className={`px-3 py-1 rounded-lg transition-all flex items-center gap-1 ${
                      drillDown.genderFilter === 'Female' ? 'bg-pink-600 text-white shadow-xs' : 'text-pink-700 hover:text-pink-900'
                    }`}
                  >
                    👧 Girls
                  </button>
                </div>
              )}
            </div>

            {/* Students List Table / Cards */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3">
              {drillDownStudents.length === 0 ? (
                <div className="text-center py-12">
                  <div className="w-16 h-16 mx-auto mb-3 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400">
                    <Users size={28} />
                  </div>
                  <h4 className="text-sm font-bold text-slate-700">No students found</h4>
                  <p className="text-xs text-slate-500 mt-1">Try refining your search keyword or filter.</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {drillDownStudents.map(student => (
                    <div
                      key={student.id}
                      className="bg-white border border-slate-200 hover:border-blue-400 rounded-2xl p-3.5 transition-all hover:shadow-md flex flex-col justify-between group"
                    >
                      <div className="flex items-start gap-3">
                        {/* Student Avatar / Photo */}
                        <div className="w-12 h-14 rounded-xl border border-slate-200 bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center">
                          {student.profilePhoto ? (
                            <img
                              src={student.profilePhoto}
                              alt={student.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center text-white font-bold text-sm">
                              {student.name ? student.name.charAt(0).toUpperCase() : 'S'}
                            </div>
                          )}
                        </div>

                        {/* Student Details */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-mono font-black text-xs text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-md">
                              GR #{student.grNo}
                            </span>
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              student.gender === 'Female' ? 'bg-pink-100 text-pink-700' : 'bg-blue-100 text-blue-700'
                            }`}>
                              {student.gender === 'Female' ? '👧 Girl' : '👦 Boy'}
                            </span>
                          </div>

                          <h4 className="text-xs font-bold text-slate-900 mt-1 truncate">
                            {student.name}
                          </h4>
                          {student.sindhiName && (
                            <p className="text-[11px] text-slate-500 font-serif -mt-0.5 truncate">
                              {student.sindhiName}
                            </p>
                          )}
                          <p className="text-[11px] text-slate-600 truncate mt-0.5">
                            <span className="text-slate-400">S/o / D/o:</span> {student.fatherName}
                          </p>

                          <div className="flex flex-wrap items-center gap-1.5 mt-2">
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
                              {student.currentClass}
                            </span>
                            {student.casteSurname && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200">
                                {student.casteSurname}
                              </span>
                            )}
                            {(student.bFormNo || student.bFormNumber) && (
                              <span className="text-[9.5px] font-mono text-slate-500 bg-slate-50 px-1.5 py-0.5 rounded border border-slate-200">
                                B-Form: {student.bFormNo || student.bFormNumber}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Action Buttons */}
                      <div className="flex items-center justify-between pt-3 mt-3 border-t border-slate-100 gap-2">
                        <button
                          onClick={() => {
                            setSelectedTokenStudent(student);
                          }}
                          className="flex-1 py-1.5 px-3 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-600 hover:to-amber-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs transition-all cursor-pointer"
                          title="Print Simple Token Style Slip"
                        >
                          <Ticket size={14} />
                          <span>Print Token (شاگرد ٽوڪن)</span>
                        </button>
                        <button
                          onClick={() => {
                            setDrillDown(null);
                            navigate('admission_register');
                          }}
                          className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors flex items-center gap-1 cursor-pointer"
                          title="Open in Admission Register"
                        >
                          <span>Full Profile</span>
                          <ChevronRight size={12} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500 shrink-0">
              <span className="font-medium">
                Showing <strong>{drillDownStudents.length}</strong> pupil records.
              </span>
              <button
                onClick={() => {
                  setDrillDown(null);
                  setDrillDownSearch('');
                }}
                className="px-4 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold transition-all cursor-pointer"
              >
                Close (بند ڪريو)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          PRINTABLE STUDENT TOKEN SLIP MODAL
      ========================================================================= */}
      {selectedTokenStudent && (
        <StudentTokenSlip
          student={selectedTokenStudent}
          settings={settings}
          onClose={() => setSelectedTokenStudent(null)}
        />
      )}

      {/* Upper Office Document / PDF / Picture Scanner -> Choose Module & Save Permanently */}
      <UpperOfficeScannerModal
        isOpen={isUpperOfficeScannerOpen}
        onClose={() => setIsUpperOfficeScannerOpen(false)}
        settings={settings}
        handlers={upperOfficeInsertHandlers || {}}
        onNavigate={(tab) => navigate(tab)}
      />
    </div>
  );
};

