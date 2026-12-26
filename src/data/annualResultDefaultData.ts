import { Student } from '../types';

export interface SubjectMarks {
  english?: number | null;
  mathematics?: number | null;
  science?: number | null;
  sindhi?: number | null;
  socialStudy?: number | null;
  urdu?: number | null;
  islamiyat?: number | null;
  computer?: number | null;
  arabic?: number | null;
}

export interface AnnualResultStudent {
  id: string;
  sNo: number;
  grNo: string;
  seatNo: string;
  studentName: string;
  fatherName: string;
  studentClass: string; // 'Class-I', 'Class-II', ..., 'Class-VIII'
  gender: 'Male' | 'Female';
  marks: SubjectMarks;
  totalMarks: number | null;
  obtainMarks: number | null;
  percentage: number | null;
  rank: string; // '1st', '2nd', '3rd', ... or '-'
  remarks: string;
  isPolicyPromotion?: boolean;
}

export interface ClassSummaryStat {
  sNo: number;
  className: string;
  boys: number;
  girls: number;
  total: number;
}

// Full 189 student data matching PDF 1 & PDF 2 of GBELS Abdul Ghafoor Samejo Paro Mehlani
export const DEFAULT_ANNUAL_RESULT_STUDENTS: AnnualResultStudent[] = [
  // ==================== CLASS - I (37 Students: 23 Boys, 14 Girls) ====================
  { id: 'res-1-1', sNo: 1, grNo: '147', seatNo: '-', studentName: 'RIZWAN ALI', fatherName: 'ABDUL MUTLIB', studentClass: 'Class-I', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-II* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-1-2', sNo: 2, grNo: '148', seatNo: '-', studentName: 'NAVEED AHMED', fatherName: 'MUHAMMAD HASSAN', studentClass: 'Class-I', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-II* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-1-3', sNo: 3, grNo: '149', seatNo: '-', studentName: 'SAJJAD ALI', fatherName: 'JAVED AHMED', studentClass: 'Class-I', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-II* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-1-4', sNo: 4, grNo: '150', seatNo: '-', studentName: 'FARHAN', fatherName: 'MUHAMMAD RAHIM', studentClass: 'Class-I', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-II* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-1-5', sNo: 5, grNo: '151', seatNo: '-', studentName: 'AWEESAN', fatherName: 'MUHAMMAD RAHIM', studentClass: 'Class-I', gender: 'Female', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-II* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-1-6', sNo: 6, grNo: '152', seatNo: '-', studentName: 'SHAHID', fatherName: 'RASOOL BUX', studentClass: 'Class-I', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-II* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-1-7', sNo: 7, grNo: '153', seatNo: '-', studentName: 'SHAHZAD ALI', fatherName: 'RASOOL BUX', studentClass: 'Class-I', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-II* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-1-8', sNo: 8, grNo: '154', seatNo: '-', studentName: 'AZIZULLAH', fatherName: 'MUHAMMAD HASSAN', studentClass: 'Class-I', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-II* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-1-9', sNo: 9, grNo: '157', seatNo: '-', studentName: 'ABDUL RASHEED', fatherName: 'FAIZ MUHAMMAD', studentClass: 'Class-I', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-II* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-1-10', sNo: 10, grNo: '158', seatNo: '-', studentName: 'ANEESA', fatherName: 'FAIZ MUHAMMAD', studentClass: 'Class-I', gender: 'Female', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-II* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-1-11', sNo: 11, grNo: '159', seatNo: '-', studentName: 'SALMA', fatherName: 'ABDULLAH', studentClass: 'Class-I', gender: 'Female', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-II* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-1-12', sNo: 12, grNo: '162', seatNo: '-', studentName: 'SAMAYA', fatherName: 'MUHAMMAD HASSAN', studentClass: 'Class-I', gender: 'Female', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-II* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-1-13', sNo: 13, grNo: '164', seatNo: '-', studentName: 'ASAD ALI', fatherName: 'ABDUL KHALIQUE', studentClass: 'Class-I', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-II* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-1-14', sNo: 14, grNo: '167', seatNo: '-', studentName: 'MUNEER', fatherName: 'MUHAMMAD ALI', studentClass: 'Class-I', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-II* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-1-15', sNo: 15, grNo: '168', seatNo: '-', studentName: 'NAZEER AHMED', fatherName: 'NAWAZ ALI', studentClass: 'Class-I', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-II* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-1-16', sNo: 16, grNo: '169', seatNo: '-', studentName: 'ANEESA', fatherName: 'NAWAZ ALI', studentClass: 'Class-I', gender: 'Female', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-II* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-1-17', sNo: 17, grNo: '170', seatNo: '-', studentName: 'SHEHNAZ', fatherName: 'KAMAL UL DIN', studentClass: 'Class-I', gender: 'Female', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-II* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-1-18', sNo: 18, grNo: '171', seatNo: '-', studentName: 'SAMEENA', fatherName: 'MUHAMMAD RAHIM', studentClass: 'Class-I', gender: 'Female', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-II* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-1-19', sNo: 19, grNo: '172', seatNo: '-', studentName: 'IMRAN', fatherName: 'NIAZ AHMED', studentClass: 'Class-I', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-II* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-1-20', sNo: 20, grNo: '173', seatNo: '-', studentName: 'SHEHZAD AHMED', fatherName: 'ATTAULLAH', studentClass: 'Class-I', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-II* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-1-21', sNo: 21, grNo: '174', seatNo: '-', studentName: 'ZAREENA', fatherName: 'ALI HASSAN', studentClass: 'Class-I', gender: 'Female', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-II* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-1-22', sNo: 22, grNo: '175', seatNo: '-', studentName: 'WAQAR ALI', fatherName: 'JIMAL UL DIN', studentClass: 'Class-I', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-II* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-1-23', sNo: 23, grNo: '176', seatNo: '-', studentName: 'KALSOOM', fatherName: 'RAHMATULLAH', studentClass: 'Class-I', gender: 'Female', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-II* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-1-24', sNo: 24, grNo: '177', seatNo: '-', studentName: 'HAFEEZAN', fatherName: 'RAHMATULLAH', studentClass: 'Class-I', gender: 'Female', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-II* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-1-25', sNo: 25, grNo: '183', seatNo: '-', studentName: 'UBEDULLAH', fatherName: 'ATTA MUHAMMAD', studentClass: 'Class-I', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-II* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-1-26', sNo: 26, grNo: '184', seatNo: '-', studentName: 'AMINA', fatherName: 'ABBAS ALI', studentClass: 'Class-I', gender: 'Female', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-II* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-1-27', sNo: 27, grNo: '185', seatNo: '-', studentName: 'SAIMAN', fatherName: 'ABBAS ALI', studentClass: 'Class-I', gender: 'Female', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-II* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-1-28', sNo: 28, grNo: '186', seatNo: '-', studentName: 'SHAHID ALI', fatherName: 'ABBAS ALI', studentClass: 'Class-I', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-II* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-1-29', sNo: 29, grNo: '187', seatNo: '-', studentName: 'RUKHSANA', fatherName: 'ABDUL KHALIQUE', studentClass: 'Class-I', gender: 'Female', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-II* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-1-30', sNo: 30, grNo: '188', seatNo: '-', studentName: 'AWESAN', fatherName: 'RAFIQUE', studentClass: 'Class-I', gender: 'Female', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-II* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-1-31', sNo: 31, grNo: '191', seatNo: '-', studentName: 'MUHAMMAD USMAN', fatherName: 'ABDUL HALEEM', studentClass: 'Class-I', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-II* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-1-32', sNo: 32, grNo: '199', seatNo: '-', studentName: 'NAZEER AHMED', fatherName: 'AHSAN', studentClass: 'Class-I', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-II* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-1-33', sNo: 33, grNo: '201', seatNo: '-', studentName: 'ALLAH-U-DIN', fatherName: 'SHER KHAN', studentClass: 'Class-I', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-II* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-1-34', sNo: 34, grNo: '202', seatNo: '-', studentName: 'HIDAYATULLAH', fatherName: 'NOOR MUHAMMAD', studentClass: 'Class-I', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-II* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-1-35', sNo: 35, grNo: '146', seatNo: '-', studentName: 'JAWEED AHMED', fatherName: 'LAKHMIR', studentClass: 'Class-I', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-II* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-1-36', sNo: 36, grNo: '160', seatNo: '-', studentName: 'NIAZ AHMED', fatherName: 'KAMAL UL DIN', studentClass: 'Class-I', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-II* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-1-37', sNo: 37, grNo: '161', seatNo: '-', studentName: 'NAWAZ AHMED', fatherName: 'KAMAL UL DIN', studentClass: 'Class-I', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-II* as per SE&LD Policy', isPolicyPromotion: true },

  // ==================== CLASS - II (17 Students: 14 Boys, 3 Girls) ====================
  { id: 'res-2-1', sNo: 1, grNo: '61', seatNo: '-', studentName: 'SALAM UL DIN', fatherName: 'AMIR HASSAN', studentClass: 'Class-II', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-III* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-2-2', sNo: 2, grNo: '62', seatNo: '-', studentName: 'MUHAMMAD ALI', fatherName: 'SHER MUHAMMAD', studentClass: 'Class-II', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-III* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-2-3', sNo: 3, grNo: '63', seatNo: '-', studentName: 'SHAHIDULLAH', fatherName: 'ABDUL KHALIQUE', studentClass: 'Class-II', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-III* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-2-4', sNo: 4, grNo: '64', seatNo: '-', studentName: 'SADDAM HUSSAIN', fatherName: 'ABDUL MUTLIB', studentClass: 'Class-II', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-III* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-2-5', sNo: 5, grNo: '65', seatNo: '-', studentName: 'AMNA', fatherName: 'JIMAL U DIN', studentClass: 'Class-II', gender: 'Female', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-III* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-2-6', sNo: 6, grNo: '66', seatNo: '-', studentName: 'ASIF ALI', fatherName: 'JIMAL U DIN', studentClass: 'Class-II', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-III* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-2-7', sNo: 7, grNo: '67', seatNo: '-', studentName: 'ATTAULLAH', fatherName: 'MUHAMMAD YOUNIS', studentClass: 'Class-II', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-III* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-2-8', sNo: 8, grNo: '68', seatNo: '-', studentName: 'SANAULLAH', fatherName: 'MUHAMMAD YOUNIS', studentClass: 'Class-II', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-III* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-2-9', sNo: 9, grNo: '69', seatNo: '-', studentName: 'ZAKAULLAH', fatherName: 'MUHAMMAD YOUNIS', studentClass: 'Class-II', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-III* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-2-10', sNo: 10, grNo: '70', seatNo: '-', studentName: 'QAIMAN', fatherName: 'ATTAULLAH', studentClass: 'Class-II', gender: 'Female', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-III* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-2-11', sNo: 11, grNo: '71', seatNo: '-', studentName: 'SAIMAN', fatherName: 'ATTAULLAH', studentClass: 'Class-II', gender: 'Female', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-III* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-2-12', sNo: 12, grNo: '72', seatNo: '-', studentName: 'SARFARAZ', fatherName: 'ATTAULLAH', studentClass: 'Class-II', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-III* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-2-13', sNo: 13, grNo: '75', seatNo: '-', studentName: 'RAFFIQUE AHMED', fatherName: 'ABDUL MUTLIB', studentClass: 'Class-II', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-III* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-2-14', sNo: 14, grNo: '130', seatNo: '-', studentName: 'RAJAB ALI', fatherName: 'FAIZ MUHAMMAD', studentClass: 'Class-II', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-III* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-2-15', sNo: 15, grNo: '131', seatNo: '-', studentName: 'ABDUL BASIT', fatherName: 'FAIZ MUHAMMAD', studentClass: 'Class-II', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-III* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-2-16', sNo: 16, grNo: '144', seatNo: '-', studentName: 'KHALID', fatherName: 'SAKHI MUHAMMAD', studentClass: 'Class-II', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-III* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-2-17', sNo: 17, grNo: '145', seatNo: '-', studentName: 'RAFIQUE AHMED', fatherName: 'AYOUB ALI', studentClass: 'Class-II', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-III* as per SE&LD Policy', isPolicyPromotion: true },

  // ==================== CLASS - III (12 Students: 11 Boys, 1 Girl) ====================
  { id: 'res-3-1', sNo: 1, grNo: '22', seatNo: '-', studentName: 'ABUBAKAR ALI', fatherName: 'ROSHANULDIN', studentClass: 'Class-III', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-IV* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-3-2', sNo: 2, grNo: '25', seatNo: '-', studentName: 'RIZWAN ALI', fatherName: 'ALLAH JURIO', studentClass: 'Class-III', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-IV* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-3-3', sNo: 3, grNo: '31', seatNo: '-', studentName: 'MUJEEBULLAH', fatherName: 'MUHAMMAD TAYAB', studentClass: 'Class-III', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-IV* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-3-4', sNo: 4, grNo: '33', seatNo: '-', studentName: 'RAFIQUE AHMED', fatherName: 'MUHAMMAD HAYAT', studentClass: 'Class-III', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-IV* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-3-5', sNo: 5, grNo: '34', seatNo: '-', studentName: 'NAZEER AHMED', fatherName: 'MIANDAD', studentClass: 'Class-III', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-IV* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-3-6', sNo: 6, grNo: '48', seatNo: '-', studentName: 'KAMRAN ALI', fatherName: 'NIAZ AHMED', studentClass: 'Class-III', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-IV* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-3-7', sNo: 7, grNo: '103', seatNo: '-', studentName: 'RAZIA', fatherName: 'JUMA KHAN', studentClass: 'Class-III', gender: 'Female', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-IV* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-3-8', sNo: 8, grNo: '108', seatNo: '-', studentName: 'ZAKAULLAH', fatherName: 'EIDAL', studentClass: 'Class-III', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-IV* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-3-9', sNo: 9, grNo: '109', seatNo: '-', studentName: 'ASIF ALI', fatherName: 'MUHAMMAD RAHIM', studentClass: 'Class-III', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-IV* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-3-10', sNo: 10, grNo: '126', seatNo: '-', studentName: 'RIZWAN ALI', fatherName: 'QURBAN ALI', studentClass: 'Class-III', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-IV* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-3-11', sNo: 11, grNo: '196', seatNo: '-', studentName: 'ZULFIQUAR ALI', fatherName: 'JUMO KHAN', studentClass: 'Class-III', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-IV* as per SE&LD Policy', isPolicyPromotion: true },
  { id: 'res-3-12', sNo: 12, grNo: '197', seatNo: '-', studentName: 'FAHAD MUSTAFA', fatherName: 'SHER MUHAMMAD', studentClass: 'Class-III', gender: 'Male', marks: {}, totalMarks: null, obtainMarks: null, percentage: null, rank: '-', remarks: '*Promoted to class-IV* as per SE&LD Policy', isPolicyPromotion: true },

  // ==================== CLASS - IV (39 Students: 30 Boys, 9 Girls) ====================
  { id: 'res-4-1', sNo: 1, grNo: '110', seatNo: '29', studentName: 'SAINAN', fatherName: 'ABDUL KARIM', studentClass: 'Class-IV', gender: 'Female', marks: { english: 98, mathematics: 95, science: 78, sindhi: 77, socialStudy: 57, islamiyat: 82 }, totalMarks: 700, obtainMarks: 583, percentage: 83.29, rank: '1st', remarks: '*PASS* Promoted to Class-V' },
  { id: 'res-4-2', sNo: 2, grNo: '41', seatNo: '12', studentName: 'NASIR ALI', fatherName: 'RASOOL BUX', studentClass: 'Class-IV', gender: 'Male', marks: { english: 51, mathematics: 88, science: 86, sindhi: 85, socialStudy: 96, islamiyat: 86 }, totalMarks: 700, obtainMarks: 570, percentage: 81.43, rank: '2nd', remarks: '*PASS* Promoted to Class-V' },
  { id: 'res-4-3', sNo: 3, grNo: '123', seatNo: '34', studentName: 'REHANA', fatherName: 'AMIR HASSAN', studentClass: 'Class-IV', gender: 'Female', marks: { english: 80, mathematics: 89, science: 96, sindhi: 93, socialStudy: 63, islamiyat: 43 }, totalMarks: 700, obtainMarks: 560, percentage: 80.00, rank: '3rd', remarks: '*PASS* Promoted to Class-V' },
  { id: 'res-4-4', sNo: 4, grNo: '17', seatNo: '1', studentName: 'ABDUL HAFEEZ', fatherName: 'RAHMATULLAH', studentClass: 'Class-IV', gender: 'Male', marks: { english: 79, mathematics: 66, science: 98, sindhi: 78, socialStudy: 71, islamiyat: 73 }, totalMarks: 700, obtainMarks: 559, percentage: 79.86, rank: '4th', remarks: '*PASS* Promoted to Class-V' },
  { id: 'res-4-5', sNo: 5, grNo: '39', seatNo: '10', studentName: 'SHAHNAWAZ', fatherName: 'MUHAMMAD RAHIM', studentClass: 'Class-IV', gender: 'Male', marks: { english: 50, mathematics: 97, science: 66, sindhi: 66, socialStudy: 86, islamiyat: 93 }, totalMarks: 700, obtainMarks: 550, percentage: 78.57, rank: '5th', remarks: '*PASS* Promoted to Class-V' },
  { id: 'res-4-6', sNo: 6, grNo: '42', seatNo: '13', studentName: 'ABDUL RAZZAQUE', fatherName: 'ROSHANULDIN', studentClass: 'Class-IV', gender: 'Male', marks: { english: 54, mathematics: 95, science: 56, sindhi: 79, socialStudy: 61, islamiyat: 95 }, totalMarks: 700, obtainMarks: 536, percentage: 76.57, rank: '6th', remarks: '*PASS* Promoted to Class-V' },
  { id: 'res-4-7', sNo: 7, grNo: '141', seatNo: '37', studentName: 'KIFAYATULLAH', fatherName: 'ALI HASSAN', studentClass: 'Class-IV', gender: 'Male', marks: { english: 91, mathematics: 63, science: 87, sindhi: 84, socialStudy: 78, islamiyat: 61 }, totalMarks: 700, obtainMarks: 534, percentage: 76.29, rank: '7th', remarks: '*PASS* Promoted to Class-V' },
  { id: 'res-4-8', sNo: 8, grNo: '40', seatNo: '11', studentName: 'MIR MUHAMMAD', fatherName: 'MUHAMMAD RAHIM', studentClass: 'Class-IV', gender: 'Male', marks: { english: 79, mathematics: 74, science: 83, sindhi: 60, socialStudy: 69, islamiyat: 96 }, totalMarks: 700, obtainMarks: 533, percentage: 76.14, rank: '8th', remarks: '*PASS* Promoted to Class-V' },
  { id: 'res-4-9', sNo: 9, grNo: '101', seatNo: '26', studentName: 'IMTIYAZ ALI', fatherName: 'MIR HASSAN', studentClass: 'Class-IV', gender: 'Male', marks: { english: 91, mathematics: 51, science: 43, sindhi: 96, socialStudy: 80, islamiyat: 95 }, totalMarks: 700, obtainMarks: 532, percentage: 76.00, rank: '9th', remarks: '*PASS* Promoted to Class-V' },
  { id: 'res-4-10', sNo: 10, grNo: '82', seatNo: '25', studentName: 'SANAULLAH', fatherName: 'MUHAMMAD EIDAL', studentClass: 'Class-IV', gender: 'Male', marks: { english: 55, mathematics: 82, science: 98, sindhi: 87, socialStudy: 91, islamiyat: 56 }, totalMarks: 700, obtainMarks: 530, percentage: 75.71, rank: '10th', remarks: '*PASS* Promoted to Class-V' },
  { id: 'res-4-11', sNo: 11, grNo: '81', seatNo: '24', studentName: 'SIKANDAR ALI', fatherName: 'MUHAMMAD ALAM', studentClass: 'Class-IV', gender: 'Male', marks: { english: 52, mathematics: 99, science: 75, sindhi: 74, socialStudy: 79, islamiyat: 65 }, totalMarks: 700, obtainMarks: 526, percentage: 75.14, rank: '11th', remarks: '*PASS* Promoted to Class-V' },
  { id: 'res-4-12', sNo: 12, grNo: '23', seatNo: '4', studentName: 'BASEER AHMED', fatherName: 'MIANDAD', studentClass: 'Class-IV', gender: 'Male', marks: { english: 63, mathematics: 87, science: 44, sindhi: 85, socialStudy: 96, islamiyat: 48 }, totalMarks: 700, obtainMarks: 520, percentage: 74.29, rank: '12th', remarks: '*PASS* Promoted to Class-V' },
  { id: 'res-4-13', sNo: 13, grNo: '119', seatNo: '30', studentName: 'FATIMA', fatherName: 'RASOOL BUX', studentClass: 'Class-IV', gender: 'Female', marks: { english: 56, mathematics: 88, science: 79, sindhi: 44, socialStudy: 67, islamiyat: 91 }, totalMarks: 700, obtainMarks: 515, percentage: 73.57, rank: '13th', remarks: '*PASS* Promoted to Class-V' },
  { id: 'res-4-14', sNo: 14, grNo: '58', seatNo: '21', studentName: 'IQBAL AHMED', fatherName: 'MIR HASSAN', studentClass: 'Class-IV', gender: 'Male', marks: { english: 75, mathematics: 62, science: 51, sindhi: 60, socialStudy: 77, islamiyat: 83 }, totalMarks: 700, obtainMarks: 506, percentage: 72.29, rank: '14th', remarks: '*PASS* Promoted to Class-V' },
  { id: 'res-4-15', sNo: 15, grNo: '43', seatNo: '14', studentName: 'ZAKAULLAH', fatherName: 'MUHAMMAD RAHIM', studentClass: 'Class-IV', gender: 'Male', marks: { english: 46, mathematics: 58, science: 90, sindhi: 61, socialStudy: 96, islamiyat: 61 }, totalMarks: 700, obtainMarks: 504, percentage: 72.00, rank: '15th', remarks: '*PASS* Promoted to Class-V' },
  { id: 'res-4-16', sNo: 16, grNo: '121', seatNo: '32', studentName: 'IMTIYAZ ALI', fatherName: 'ABDUL KARIM', studentClass: 'Class-IV', gender: 'Male', marks: { english: 95, mathematics: 40, science: 61, sindhi: 90, socialStudy: 81, islamiyat: 52 }, totalMarks: 700, obtainMarks: 504, percentage: 72.00, rank: '16th', remarks: '*PASS* Promoted to Class-V' },
  { id: 'res-4-17', sNo: 17, grNo: '19', seatNo: '3', studentName: 'SHAHNAWAZ', fatherName: 'ABDUL RAUF', studentClass: 'Class-IV', gender: 'Male', marks: { english: 98, mathematics: 69, science: 65, sindhi: 68, socialStudy: 93, islamiyat: 60 }, totalMarks: 700, obtainMarks: 503, percentage: 71.86, rank: '17th', remarks: '*PASS* Promoted to Class-V' },
  { id: 'res-4-18', sNo: 18, grNo: '122', seatNo: '33', studentName: 'AMEERAN', fatherName: 'MUHAMMAD HASSAN', studentClass: 'Class-IV', gender: 'Female', marks: { english: 51, mathematics: 90, science: 88, sindhi: 59, socialStudy: 59, islamiyat: 89 }, totalMarks: 700, obtainMarks: 497, percentage: 71.00, rank: '18th', remarks: '*PASS* Promoted to Class-V' },
  { id: 'res-4-19', sNo: 19, grNo: '59', seatNo: '22', studentName: 'AKRAM ALI', fatherName: 'SOBDAR', studentClass: 'Class-IV', gender: 'Male', marks: { english: 66, mathematics: 95, science: 47, sindhi: 55, socialStudy: 67, islamiyat: 87 }, totalMarks: 700, obtainMarks: 489, percentage: 69.86, rank: '19th', remarks: '*PASS* Promoted to Class-V' },
  { id: 'res-4-20', sNo: 20, grNo: '60', seatNo: '23', studentName: 'MUHAMMAD ILIYAS', fatherName: 'GHULLAM MUHAMMAD', studentClass: 'Class-IV', gender: 'Male', marks: { english: 46, mathematics: 71, science: 96, sindhi: 97, socialStudy: 71, islamiyat: 43 }, totalMarks: 700, obtainMarks: 489, percentage: 69.86, rank: '20th', remarks: '*PASS* Promoted to Class-V' },
  { id: 'res-4-21', sNo: 21, grNo: '18', seatNo: '2', studentName: 'RABNAWAZ', fatherName: 'ABDUL RAUF', studentClass: 'Class-IV', gender: 'Male', marks: { english: 68, mathematics: 55, science: 80, sindhi: 83, socialStudy: 66, islamiyat: 66 }, totalMarks: 700, obtainMarks: 484, percentage: 69.14, rank: '21st', remarks: '*PASS* Promoted to Class-V' },
  { id: 'res-4-22', sNo: 22, grNo: '26', seatNo: '6', studentName: 'IMTIYAZ ALI', fatherName: 'MUHAMMAD TAYAB', studentClass: 'Class-IV', gender: 'Male', marks: { english: 43, mathematics: 86, science: 61, sindhi: 58, socialStudy: 82, islamiyat: 57 }, totalMarks: 700, obtainMarks: 482, percentage: 68.86, rank: '22nd', remarks: '*PASS* Promoted to Class-V' },
  { id: 'res-4-23', sNo: 23, grNo: '120', seatNo: '31', studentName: 'MUSTAFA', fatherName: 'ABDUL KARIM', studentClass: 'Class-IV', gender: 'Male', marks: { english: 95, mathematics: 44, science: 89, sindhi: 60, socialStudy: 40, islamiyat: 91 }, totalMarks: 700, obtainMarks: 482, percentage: 68.86, rank: '23rd', remarks: '*PASS* Promoted to Class-V' },
  { id: 'res-4-24', sNo: 24, grNo: '27', seatNo: '7', studentName: 'SHAMSHAD ALI', fatherName: 'MUHAMMAD TAYAB', studentClass: 'Class-IV', gender: 'Male', marks: { english: 71, mathematics: 68, science: 50, sindhi: 54, socialStudy: 45, islamiyat: 97 }, totalMarks: 700, obtainMarks: 480, percentage: 68.57, rank: '24th', remarks: '*PASS* Promoted to Class-V' },
  { id: 'res-4-25', sNo: 25, grNo: '29', seatNo: '8', studentName: 'ZEENAT', fatherName: 'ABDUL HALEEM', studentClass: 'Class-IV', gender: 'Female', marks: { english: 41, mathematics: 83, science: 83, sindhi: 54, socialStudy: 96, islamiyat: 57 }, totalMarks: 700, obtainMarks: 471, percentage: 67.29, rank: '25th', remarks: '*PASS* Promoted to Class-V' },
  { id: 'res-4-26', sNo: 26, grNo: '50', seatNo: '16', studentName: 'ABDUL JABBAR', fatherName: 'AMIR HASSAN', studentClass: 'Class-IV', gender: 'Male', marks: { english: 48, mathematics: 86, science: 49, sindhi: 64, socialStudy: 90, islamiyat: 78 }, totalMarks: 700, obtainMarks: 471, percentage: 67.29, rank: '26th', remarks: '*PASS* Promoted to Class-V' },
  { id: 'res-4-27', sNo: 27, grNo: '52', seatNo: '18', studentName: 'AHMED ALI', fatherName: 'SHER MUHAMMAD', studentClass: 'Class-IV', gender: 'Male', marks: { english: 44, mathematics: 42, science: 69, sindhi: 84, socialStudy: 61, islamiyat: 78 }, totalMarks: 700, obtainMarks: 466, percentage: 66.57, rank: '27th', remarks: '*PASS* Promoted to Class-V' },
  { id: 'res-4-28', sNo: 28, grNo: '107', seatNo: '28', studentName: 'AFSANA', fatherName: 'KHAMISO KHAN', studentClass: 'Class-IV', gender: 'Female', marks: { english: 95, mathematics: 43, science: 74, sindhi: 57, socialStudy: 87, islamiyat: 59 }, totalMarks: 700, obtainMarks: 463, percentage: 66.14, rank: '28th', remarks: '*PASS* Promoted to Class-V' },
  { id: 'res-4-29', sNo: 29, grNo: '49', seatNo: '15', studentName: 'SHAMSHAD ALI', fatherName: 'NIAZ AHMED', studentClass: 'Class-IV', gender: 'Male', marks: { english: 61, mathematics: 54, science: 78, sindhi: 82, socialStudy: 57, islamiyat: 53 }, totalMarks: 700, obtainMarks: 462, percentage: 66.00, rank: '29th', remarks: '*PASS* Promoted to Class-V' },
  { id: 'res-4-30', sNo: 30, grNo: '203', seatNo: '39', studentName: 'NOOR HASSAN', fatherName: 'MUHAMMAD AYOOB', studentClass: 'Class-IV', gender: 'Male', marks: { english: 44, mathematics: 46, science: 49, sindhi: 82, socialStudy: 62, islamiyat: 92 }, totalMarks: 700, obtainMarks: 461, percentage: 65.86, rank: '30th', remarks: '*PASS* Promoted to Class-V' },
  { id: 'res-4-31', sNo: 31, grNo: '24', seatNo: '5', studentName: 'IRFAN ALI', fatherName: 'ALLAH JURIO', studentClass: 'Class-IV', gender: 'Male', marks: { english: 59, mathematics: 43, science: 90, sindhi: 80, socialStudy: 67, islamiyat: 43 }, totalMarks: 700, obtainMarks: 460, percentage: 65.71, rank: '31st', remarks: '*PASS* Promoted to Class-V' },
  { id: 'res-4-32', sNo: 32, grNo: '125', seatNo: '36', studentName: 'NAZIA', fatherName: 'SHER MUHAMMAD', studentClass: 'Class-IV', gender: 'Female', marks: { english: 57, mathematics: 83, science: 71, sindhi: 56, socialStudy: 44, islamiyat: 70 }, totalMarks: 700, obtainMarks: 455, percentage: 65.00, rank: '32nd', remarks: '*PASS* Promoted to Class-V' },
  { id: 'res-4-33', sNo: 33, grNo: '102', seatNo: '27', studentName: 'MUMTAZ ALI', fatherName: 'MIR HASSAN', studentClass: 'Class-IV', gender: 'Male', marks: { english: 62, mathematics: 65, science: 43, sindhi: 74, socialStudy: 45, islamiyat: 92 }, totalMarks: 700, obtainMarks: 454, percentage: 64.86, rank: '33rd', remarks: '*PASS* Promoted to Class-V' },
  { id: 'res-4-34', sNo: 34, grNo: '124', seatNo: '35', studentName: 'SEWANA', fatherName: 'NOOR MUHAMMAD', studentClass: 'Class-IV', gender: 'Female', marks: { english: 74, mathematics: 56, science: 56, sindhi: 88, socialStudy: 58, islamiyat: 77 }, totalMarks: 700, obtainMarks: 454, percentage: 64.86, rank: '34th', remarks: '*PASS* Promoted to Class-V' },
  { id: 'res-4-35', sNo: 35, grNo: '54', seatNo: '20', studentName: 'SARFARAZ AHMED', fatherName: 'HAJI MUHAMMAD', studentClass: 'Class-IV', gender: 'Male', marks: { english: 85, mathematics: 66, science: 69, sindhi: 43, socialStudy: 73, islamiyat: 59 }, totalMarks: 700, obtainMarks: 448, percentage: 64.00, rank: '35th', remarks: '*PASS* Promoted to Class-V' },
  { id: 'res-4-36', sNo: 36, grNo: '51', seatNo: '17', studentName: 'YASEEN', fatherName: 'MUHAMMAD HASSAN', studentClass: 'Class-IV', gender: 'Male', marks: { english: 42, mathematics: 60, science: 79, sindhi: 56, socialStudy: 61, islamiyat: 95 }, totalMarks: 700, obtainMarks: 445, percentage: 63.57, rank: '36th', remarks: '*PASS* Promoted to Class-V' },
  { id: 'res-4-37', sNo: 37, grNo: '163', seatNo: '38', studentName: 'FAROOQUE AHMED', fatherName: 'AMEER HASSAN', studentClass: 'Class-IV', gender: 'Male', marks: { english: 47, mathematics: 56, science: 82, sindhi: 65, socialStudy: 71, islamiyat: 65 }, totalMarks: 700, obtainMarks: 427, percentage: 61.00, rank: '37th', remarks: '*PASS* Promoted to Class-V' },
  { id: 'res-4-38', sNo: 38, grNo: '38', seatNo: '9', studentName: 'SAINAN', fatherName: 'NOOR MUHAMMAD', studentClass: 'Class-IV', gender: 'Female', marks: { english: 49, mathematics: 43, science: 58, sindhi: 55, socialStudy: 61, islamiyat: 44 }, totalMarks: 700, obtainMarks: 397, percentage: 56.71, rank: '38th', remarks: '*PASS* Promoted to Class-V' },
  { id: 'res-4-39', sNo: 39, grNo: '53', seatNo: '19', studentName: 'SHOAIB', fatherName: 'MUHAMMAD HASSAN', studentClass: 'Class-IV', gender: 'Male', marks: { english: 54, mathematics: 54, science: 69, sindhi: 41, socialStudy: 46, islamiyat: 92 }, totalMarks: 700, obtainMarks: 397, percentage: 56.71, rank: '39th', remarks: '*PASS* Promoted to Class-V' },

  // ==================== CLASS - V (17 Students: 9 Boys, 8 Girls) ====================
  { id: 'res-5-1', sNo: 1, grNo: '112', seatNo: '45', studentName: 'SALEEMAT', fatherName: 'MIR HASSAN', studentClass: 'Class-V', gender: 'Female', marks: { english: 99, mathematics: 88, science: 85, sindhi: 96, socialStudy: 56, islamiyat: 96 }, totalMarks: 700, obtainMarks: 608, percentage: 86.86, rank: '1st', remarks: '*PASS* Promoted to Class-VI' },
  { id: 'res-5-2', sNo: 2, grNo: '193', seatNo: '54', studentName: 'AQSA', fatherName: 'SHOUKAT ALI', studentClass: 'Class-V', gender: 'Female', marks: { english: 80, mathematics: 82, science: 86, sindhi: 84, socialStudy: 85, islamiyat: 75 }, totalMarks: 700, obtainMarks: 570, percentage: 81.43, rank: '2nd', remarks: '*PASS* Promoted to Class-VI' },
  { id: 'res-5-3', sNo: 3, grNo: '194', seatNo: '55', studentName: 'SUMAYA', fatherName: 'HAJI MUHAMMAD', studentClass: 'Class-V', gender: 'Female', marks: { english: 87, mathematics: 52, science: 91, sindhi: 40, socialStudy: 98, islamiyat: 60 }, totalMarks: 700, obtainMarks: 518, percentage: 74.00, rank: '3rd', remarks: '*PASS* Promoted to Class-VI' },
  { id: 'res-5-4', sNo: 4, grNo: '57', seatNo: '41', studentName: 'AMANULLAH', fatherName: 'SOBDAR', studentClass: 'Class-V', gender: 'Male', marks: { english: 89, mathematics: 99, science: 76, sindhi: 74, socialStudy: 59, islamiyat: 65 }, totalMarks: 700, obtainMarks: 506, percentage: 72.29, rank: '4th', remarks: '*PASS* Promoted to Class-VI' },
  { id: 'res-5-5', sNo: 5, grNo: '192', seatNo: '53', studentName: 'SHAHZIA', fatherName: 'JUMA KHAN', studentClass: 'Class-V', gender: 'Female', marks: { english: 89, mathematics: 46, science: 82, sindhi: 88, socialStudy: 48, islamiyat: 63 }, totalMarks: 700, obtainMarks: 503, percentage: 71.86, rank: '5th', remarks: '*PASS* Promoted to Class-VI' },
  { id: 'res-5-6', sNo: 6, grNo: '133', seatNo: '50', studentName: 'AMANULLAH', fatherName: 'MOHIB ALI', studentClass: 'Class-V', gender: 'Male', marks: { english: 66, mathematics: 42, science: 91, sindhi: 93, socialStudy: 49, islamiyat: 62 }, totalMarks: 700, obtainMarks: 502, percentage: 71.71, rank: '6th', remarks: '*PASS* Promoted to Class-VI' },
  { id: 'res-5-7', sNo: 7, grNo: '117', seatNo: '47', studentName: 'NAZIA', fatherName: 'JUMA KHAN', studentClass: 'Class-V', gender: 'Female', marks: { english: 49, mathematics: 64, science: 78, sindhi: 73, socialStudy: 88, islamiyat: 77 }, totalMarks: 700, obtainMarks: 495, percentage: 70.71, rank: '7th', remarks: '*PASS* Promoted to Class-VI' },
  { id: 'res-5-8', sNo: 8, grNo: '86', seatNo: '43', studentName: 'SHOEB', fatherName: 'MUHAMMAD ALI', studentClass: 'Class-V', gender: 'Male', marks: { english: 73, mathematics: 94, science: 55, sindhi: 79, socialStudy: 42, islamiyat: 50 }, totalMarks: 700, obtainMarks: 490, percentage: 70.00, rank: '8th', remarks: '*PASS* Promoted to Class-VI' },
  { id: 'res-5-9', sNo: 9, grNo: '204', seatNo: '56', studentName: 'GHULAM MUSTAFA', fatherName: 'MUHAMMAD SULLEMAN', studentClass: 'Class-V', gender: 'Male', marks: { english: 87, mathematics: 87, science: 72, sindhi: 65, socialStudy: 50, islamiyat: 52 }, totalMarks: 700, obtainMarks: 488, percentage: 69.71, rank: '9th', remarks: '*PASS* Promoted to Class-VI' },
  { id: 'res-5-10', sNo: 10, grNo: '132', seatNo: '49', studentName: 'BASHIR AHMED', fatherName: 'MUHAMMAD JUMAN', studentClass: 'Class-V', gender: 'Male', marks: { english: 78, mathematics: 40, science: 46, sindhi: 89, socialStudy: 62, islamiyat: 83 }, totalMarks: 700, obtainMarks: 476, percentage: 68.00, rank: '10th', remarks: '*PASS* Promoted to Class-VI' },
  { id: 'res-5-11', sNo: 11, grNo: '77', seatNo: '42', studentName: 'AKHTAR ALI', fatherName: 'JIMAL U DIN', studentClass: 'Class-V', gender: 'Male', marks: { english: 43, mathematics: 71, science: 72, sindhi: 73, socialStudy: 51, islamiyat: 73 }, totalMarks: 700, obtainMarks: 471, percentage: 67.29, rank: '11th', remarks: '*PASS* Promoted to Class-VI' },
  { id: 'res-5-12', sNo: 12, grNo: '111', seatNo: '44', studentName: 'AFSANA', fatherName: 'ABDUL REHMAN', studentClass: 'Class-V', gender: 'Female', marks: { english: 85, mathematics: 48, science: 86, sindhi: 57, socialStudy: 56, islamiyat: 95 }, totalMarks: 700, obtainMarks: 467, percentage: 66.71, rank: '12th', remarks: '*PASS* Promoted to Class-VI' },
  { id: 'res-5-13', sNo: 13, grNo: '140', seatNo: '51', studentName: 'SAIDULLH', fatherName: 'ALI HASSAN', studentClass: 'Class-V', gender: 'Male', marks: { english: 52, mathematics: 77, science: 91, sindhi: 72, socialStudy: 45, islamiyat: 57 }, totalMarks: 700, obtainMarks: 464, percentage: 66.29, rank: '13th', remarks: '*PASS* Promoted to Class-VI' },
  { id: 'res-5-14', sNo: 14, grNo: '21', seatNo: '40', studentName: 'MAROOF ALI', fatherName: 'MUHAMMAD HAYAT', studentClass: 'Class-V', gender: 'Male', marks: { english: 64, mathematics: 44, science: 58, sindhi: 44, socialStudy: 99, islamiyat: 93 }, totalMarks: 700, obtainMarks: 444, percentage: 63.43, rank: '14th', remarks: '*PASS* Promoted to Class-VI' },
  { id: 'res-5-15', sNo: 15, grNo: '182', seatNo: '52', studentName: 'SHAHID ALI', fatherName: 'ATTA MUHAMMAD', studentClass: 'Class-V', gender: 'Male', marks: { english: 76, mathematics: 43, science: 40, sindhi: 56, socialStudy: 58, islamiyat: 75 }, totalMarks: 700, obtainMarks: 439, percentage: 62.71, rank: '15th', remarks: '*PASS* Promoted to Class-VI' },
  { id: 'res-5-16', sNo: 16, grNo: '118', seatNo: '48', studentName: 'SALEEMAT', fatherName: 'RASOOL BUX', studentClass: 'Class-V', gender: 'Female', marks: { english: 63, mathematics: 54, science: 51, sindhi: 66, socialStudy: 66, islamiyat: 68 }, totalMarks: 700, obtainMarks: 434, percentage: 62.00, rank: '16th', remarks: '*PASS* Promoted to Class-VI' },
  { id: 'res-5-17', sNo: 17, grNo: '116', seatNo: '46', studentName: 'AFSANA', fatherName: 'JUMA KHAN', studentClass: 'Class-V', gender: 'Female', marks: { english: 62, mathematics: 58, science: 49, sindhi: 85, socialStudy: 40, islamiyat: 72 }, totalMarks: 700, obtainMarks: 412, percentage: 58.86, rank: '17th', remarks: '*PASS* Promoted to Class-VI' },

  // ==================== CLASS - VI (27 Students: 18 Boys, 9 Girls) ====================
  { id: 'res-6-1', sNo: 1, grNo: '155', seatNo: '72', studentName: 'ABDUL QAYOOM', fatherName: 'MAQBOOL AHMED', studentClass: 'Class-VI', gender: 'Male', marks: { english: 77, mathematics: 94, science: 65, sindhi: 62, socialStudy: 93, islamiyat: 40, computer: 82, arabic: 96 }, totalMarks: 900, obtainMarks: 681, percentage: 75.67, rank: '1st', remarks: '*PASS* Promoted to Class-VII' },
  { id: 'res-6-2', sNo: 2, grNo: '178', seatNo: '76', studentName: 'HAKEEMAN', fatherName: 'GHULLAM MUHAMMAD', studentClass: 'Class-VI', gender: 'Female', marks: { english: 53, mathematics: 59, science: 49, sindhi: 78, socialStudy: 80, islamiyat: 83, computer: 97, arabic: 85 }, totalMarks: 900, obtainMarks: 680, percentage: 75.56, rank: '2nd', remarks: '*PASS* Promoted to Class-VII' },
  { id: 'res-6-3', sNo: 3, grNo: '198', seatNo: '82', studentName: 'ASMA', fatherName: 'CHINASAR', studentClass: 'Class-VI', gender: 'Female', marks: { english: 76, mathematics: 91, science: 76, sindhi: 71, socialStudy: 94, islamiyat: 92, computer: 52, arabic: 77 }, totalMarks: 900, obtainMarks: 672, percentage: 74.67, rank: '3rd', remarks: '*PASS* Promoted to Class-VII' },
  { id: 'res-6-4', sNo: 4, grNo: '83', seatNo: '68', studentName: 'SIKANDAR ALI', fatherName: 'JALAL U DIN', studentClass: 'Class-VI', gender: 'Male', marks: { english: 94, mathematics: 87, science: 63, sindhi: 97, socialStudy: 59, islamiyat: 78, computer: 44, arabic: 83 }, totalMarks: 900, obtainMarks: 669, percentage: 74.33, rank: '4th', remarks: '*PASS* Promoted to Class-VII' },
  { id: 'res-6-5', sNo: 5, grNo: '165', seatNo: '74', studentName: 'ZOHAIB ALI', fatherName: 'ISLAM UL DIN', studentClass: 'Class-VI', gender: 'Male', marks: { english: 48, mathematics: 79, science: 72, sindhi: 75, socialStudy: 62, islamiyat: 89, computer: 71, arabic: 90 }, totalMarks: 900, obtainMarks: 667, percentage: 74.11, rank: '5th', remarks: '*PASS* Promoted to Class-VII' },
  { id: 'res-6-6', sNo: 6, grNo: '73', seatNo: '66', studentName: 'KAMRAN ALI', fatherName: 'KHAN MUHAMMAD', studentClass: 'Class-VI', gender: 'Male', marks: { english: 73, mathematics: 58, science: 67, sindhi: 90, socialStudy: 53, islamiyat: 54, computer: 90, arabic: 82 }, totalMarks: 900, obtainMarks: 660, percentage: 73.33, rank: '6th', remarks: '*PASS* Promoted to Class-VII' },
  { id: 'res-6-7', sNo: 7, grNo: '113', seatNo: '69', studentName: 'RUKHSANA', fatherName: 'KHAMISO KHAN', studentClass: 'Class-VI', gender: 'Female', marks: { english: 73, mathematics: 45, science: 60, sindhi: 45, socialStudy: 57, islamiyat: 86, computer: 93, arabic: 98 }, totalMarks: 900, obtainMarks: 655, percentage: 72.78, rank: '7th', remarks: '*PASS* Promoted to Class-VII' },
  { id: 'res-6-8', sNo: 8, grNo: '74', seatNo: '67', studentName: 'AFSAD ALI', fatherName: 'ABDUL JABBAR', studentClass: 'Class-VI', gender: 'Male', marks: { english: 66, mathematics: 64, science: 68, sindhi: 62, socialStudy: 68, islamiyat: 81, computer: 82, arabic: 98 }, totalMarks: 900, obtainMarks: 653, percentage: 72.56, rank: '8th', remarks: '*PASS* Promoted to Class-VII' },
  { id: 'res-6-9', sNo: 9, grNo: '30', seatNo: '59', studentName: 'IMRAN AHMED', fatherName: 'ABDUL RAUF', studentClass: 'Class-VI', gender: 'Male', marks: { english: 51, mathematics: 44, science: 60, sindhi: 60, socialStudy: 97, islamiyat: 90, computer: 67, arabic: 74 }, totalMarks: 900, obtainMarks: 639, percentage: 71.00, rank: '9th', remarks: '*PASS* Promoted to Class-VII' },
  { id: 'res-6-10', sNo: 10, grNo: '35', seatNo: '61', studentName: 'AKRAM ALI', fatherName: 'MUHAMMAD HANIF', studentClass: 'Class-VI', gender: 'Male', marks: { english: 95, mathematics: 68, science: 87, sindhi: 91, socialStudy: 64, islamiyat: 51, computer: 47, arabic: 76 }, totalMarks: 900, obtainMarks: 639, percentage: 71.00, rank: '10th', remarks: '*PASS* Promoted to Class-VII' },
  { id: 'res-6-11', sNo: 11, grNo: '37', seatNo: '63', studentName: 'HANIFAN', fatherName: 'MIANDAD', studentClass: 'Class-VI', gender: 'Female', marks: { english: 52, mathematics: 47, science: 59, sindhi: 84, socialStudy: 78, islamiyat: 94, computer: 58, arabic: 95 }, totalMarks: 900, obtainMarks: 639, percentage: 71.00, rank: '11th', remarks: '*PASS* Promoted to Class-VII' },
  { id: 'res-6-12', sNo: 12, grNo: '195', seatNo: '83', studentName: 'GUL MUHAMMAD', fatherName: 'ARBAB ALI', studentClass: 'Class-VI', gender: 'Male', marks: { english: 84, mathematics: 80, science: 93, sindhi: 92, socialStudy: 53, islamiyat: 68, computer: 47, arabic: 59 }, totalMarks: 900, obtainMarks: 638, percentage: 70.89, rank: '12th', remarks: '*PASS* Promoted to Class-VII' },
  { id: 'res-6-13', sNo: 13, grNo: '28', seatNo: '58', studentName: 'BARKAT ALI', fatherName: 'SAKHI', studentClass: 'Class-VI', gender: 'Male', marks: { english: 50, mathematics: 52, science: 80, sindhi: 93, socialStudy: 66, islamiyat: 83, computer: 46, arabic: 95 }, totalMarks: 900, obtainMarks: 634, percentage: 70.44, rank: '13th', remarks: '*PASS* Promoted to Class-VII' },
  { id: 'res-6-14', sNo: 14, grNo: '166', seatNo: '75', studentName: 'ALI MUHAMMAD', fatherName: 'GHULAM RASOOL', studentClass: 'Class-VI', gender: 'Male', marks: { english: 64, mathematics: 91, science: 67, sindhi: 53, socialStudy: 98, islamiyat: 87, computer: 54, arabic: 51 }, totalMarks: 900, obtainMarks: 633, percentage: 70.33, rank: '14th', remarks: '*PASS* Promoted to Class-VII' },
  { id: 'res-6-15', sNo: 15, grNo: '190', seatNo: '81', studentName: 'ALI MURTAZA', fatherName: 'KARIM BUX', studentClass: 'Class-VI', gender: 'Male', marks: { english: 90, mathematics: 79, science: 66, sindhi: 62, socialStudy: 52, islamiyat: 47, computer: 93, arabic: 78 }, totalMarks: 900, obtainMarks: 608, percentage: 67.56, rank: '15th', remarks: '*PASS* Promoted to Class-VII' },
  { id: 'res-6-16', sNo: 16, grNo: '20', seatNo: '57', studentName: 'SHAHID ALI', fatherName: 'ABDUL HALEEM', studentClass: 'Class-VI', gender: 'Male', marks: { english: 42, mathematics: 81, science: 64, sindhi: 45, socialStudy: 99, islamiyat: 90, computer: 41, arabic: 61 }, totalMarks: 900, obtainMarks: 602, percentage: 66.89, rank: '16th', remarks: '*PASS* Promoted to Class-VII' },
  { id: 'res-6-17', sNo: 17, grNo: '114', seatNo: '70', studentName: 'NAZEERAN', fatherName: 'SHAMASUDIN', studentClass: 'Class-VI', gender: 'Female', marks: { english: 58, mathematics: 44, science: 72, sindhi: 94, socialStudy: 77, islamiyat: 67, computer: 53, arabic: 52 }, totalMarks: 900, obtainMarks: 596, percentage: 66.22, rank: '17th', remarks: '*PASS* Promoted to Class-VII' },
  { id: 'res-6-18', sNo: 18, grNo: '189', seatNo: '80', studentName: 'KAMRAN', fatherName: 'JIMSHER', studentClass: 'Class-VI', gender: 'Male', marks: { english: 66, mathematics: 79, science: 66, sindhi: 81, socialStudy: 53, islamiyat: 40, computer: 42, arabic: 67 }, totalMarks: 900, obtainMarks: 582, percentage: 64.67, rank: '18th', remarks: '*PASS* Promoted to Class-VII' },
  { id: 'res-6-19', sNo: 19, grNo: '179', seatNo: '77', studentName: 'ASMA', fatherName: 'MUHAMMAD QASIM', studentClass: 'Class-VI', gender: 'Female', marks: { english: 82, mathematics: 61, science: 60, sindhi: 54, socialStudy: 95, islamiyat: 45, computer: 65, arabic: 76 }, totalMarks: 900, obtainMarks: 579, percentage: 64.33, rank: '19th', remarks: '*PASS* Promoted to Class-VII' },
  { id: 'res-6-20', sNo: 20, grNo: '181', seatNo: '79', studentName: 'MUHAMMAD IBRAHIM', fatherName: 'MUHAMMAD HANIF', studentClass: 'Class-VI', gender: 'Male', marks: { english: 78, mathematics: 56, science: 62, sindhi: 47, socialStudy: 80, islamiyat: 99, computer: 44, arabic: 59 }, totalMarks: 900, obtainMarks: 569, percentage: 63.22, rank: '20th', remarks: '*PASS* Promoted to Class-VII' },
  { id: 'res-6-21', sNo: 21, grNo: '36', seatNo: '62', studentName: 'NAZEERAN', fatherName: 'NOOR MUHAMMAD', studentClass: 'Class-VI', gender: 'Female', marks: { english: 73, mathematics: 42, science: 94, sindhi: 49, socialStudy: 73, islamiyat: 68, computer: 54, arabic: 57 }, totalMarks: 900, obtainMarks: 565, percentage: 62.78, rank: '21st', remarks: '*PASS* Promoted to Class-VII' },
  { id: 'res-6-22', sNo: 22, grNo: '32', seatNo: '60', studentName: 'IRFAN ALI', fatherName: 'ROSHANULDIN', studentClass: 'Class-VI', gender: 'Male', marks: { english: 72, mathematics: 87, science: 65, sindhi: 60, socialStudy: 90, islamiyat: 52, computer: 53, arabic: 42 }, totalMarks: 900, obtainMarks: 563, percentage: 62.56, rank: '22nd', remarks: '*PASS* Promoted to Class-VII' },
  { id: 'res-6-23', sNo: 23, grNo: '47', seatNo: '64', studentName: 'KALSOOM', fatherName: 'SOBDAR', studentClass: 'Class-VI', gender: 'Female', marks: { english: 42, mathematics: 49, science: 73, sindhi: 66, socialStudy: 83, islamiyat: 41, computer: 48, arabic: 71 }, totalMarks: 900, obtainMarks: 562, percentage: 62.44, rank: '23rd', remarks: '*PASS* Promoted to Class-VII' },
  { id: 'res-6-24', sNo: 24, grNo: '56', seatNo: '65', studentName: 'ABBAS ALI', fatherName: 'MUHAMMAD QASIM', studentClass: 'Class-VI', gender: 'Male', marks: { english: 55, mathematics: 49, science: 65, sindhi: 69, socialStudy: 47, islamiyat: 79, computer: 54, arabic: 80 }, totalMarks: 900, obtainMarks: 558, percentage: 62.00, rank: '24th', remarks: '*PASS* Promoted to Class-VII' },
  { id: 'res-6-25', sNo: 25, grNo: '180', seatNo: '78', studentName: 'ABUBAKAR', fatherName: 'MUHAMMAD HANIF', studentClass: 'Class-VI', gender: 'Male', marks: { english: 56, mathematics: 65, science: 73, sindhi: 69, socialStudy: 71, islamiyat: 60, computer: 40, arabic: 49 }, totalMarks: 900, obtainMarks: 557, percentage: 61.89, rank: '25th', remarks: '*PASS* Promoted to Class-VII' },
  { id: 'res-6-26', sNo: 26, grNo: '156', seatNo: '73', studentName: 'ALI NAWAZ', fatherName: 'GUL MUHAMMAD', studentClass: 'Class-VI', gender: 'Male', marks: { english: 41, mathematics: 64, science: 59, sindhi: 86, socialStudy: 64, islamiyat: 56, computer: 71, arabic: 56 }, totalMarks: 900, obtainMarks: 543, percentage: 60.33, rank: '26th', remarks: '*PASS* Promoted to Class-VII' },
  { id: 'res-6-27', sNo: 27, grNo: '115', seatNo: '71', studentName: 'FARZANA', fatherName: 'MUHAMMAD HAYAT', studentClass: 'Class-VI', gender: 'Female', marks: { english: 52, mathematics: 46, science: 43, sindhi: 42, socialStudy: 80, islamiyat: 68, computer: 64, arabic: 55 }, totalMarks: 900, obtainMarks: 515, percentage: 57.22, rank: '27th', remarks: '*PASS* Promoted to Class-VII' },

  // ==================== CLASS - VII (33 Students: 24 Boys, 9 Girls) ====================
  { id: 'res-7-1', sNo: 1, grNo: '8', seatNo: '90', studentName: 'JASMAN', fatherName: 'MUHAMMAD QASIM', studentClass: 'Class-VII', gender: 'Male', marks: { english: 82, mathematics: 72, science: 60, sindhi: 93, socialStudy: 76, islamiyat: 85, computer: 88, arabic: 97 }, totalMarks: 900, obtainMarks: 745, percentage: 82.78, rank: '1st', remarks: '*PASS* Promoted to Class-VIII' },
  { id: 'res-7-2', sNo: 2, grNo: '10', seatNo: '92', studentName: 'ASSADULLAH', fatherName: 'ABDUL HAKEEM', studentClass: 'Class-VII', gender: 'Male', marks: { english: 94, mathematics: 96, science: 94, sindhi: 42, socialStudy: 85, islamiyat: 92, computer: 78, arabic: 73 }, totalMarks: 900, obtainMarks: 728, percentage: 80.89, rank: '2nd', remarks: '*PASS* Promoted to Class-VIII' },
  { id: 'res-7-3', sNo: 3, grNo: '87', seatNo: '109', studentName: 'SHOAIB ALI', fatherName: 'ABDULLAH', studentClass: 'Class-VII', gender: 'Male', marks: { english: 49, mathematics: 63, science: 94, sindhi: 89, socialStudy: 93, islamiyat: 94, computer: 80, arabic: 97 }, totalMarks: 900, obtainMarks: 701, percentage: 77.89, rank: '3rd', remarks: '*PASS* Promoted to Class-VIII' },
  { id: 'res-7-4', sNo: 4, grNo: '79', seatNo: '105', studentName: 'NAJEEBULLAH', fatherName: 'HAJI KHAN', studentClass: 'Class-VII', gender: 'Male', marks: { english: 78, mathematics: 89, science: 78, sindhi: 82, socialStudy: 74, islamiyat: 54, computer: 59, arabic: 98 }, totalMarks: 900, obtainMarks: 692, percentage: 76.89, rank: '4th', remarks: '*PASS* Promoted to Class-VIII' },
  { id: 'res-7-5', sNo: 5, grNo: '200', seatNo: '116', studentName: 'HAMADULLAH', fatherName: 'ALI MUHAMMAD', studentClass: 'Class-VII', gender: 'Male', marks: { english: 99, mathematics: 81, science: 74, sindhi: 45, socialStudy: 59, islamiyat: 85, computer: 78, arabic: 67 }, totalMarks: 900, obtainMarks: 683, percentage: 75.89, rank: '5th', remarks: '*PASS* Promoted to Class-VIII' },
  { id: 'res-7-6', sNo: 6, grNo: '15', seatNo: '97', studentName: 'KALSOOM', fatherName: 'HAJI MUHAMMAD', studentClass: 'Class-VII', gender: 'Female', marks: { english: 92, mathematics: 77, science: 84, sindhi: 86, socialStudy: 55, islamiyat: 44, computer: 81, arabic: 94 }, totalMarks: 900, obtainMarks: 675, percentage: 75.00, rank: '6th', remarks: '*PASS* Promoted to Class-VIII' },
  { id: 'res-7-7', sNo: 7, grNo: '127', seatNo: '112', studentName: 'SHAHNAWAZ', fatherName: 'ROSHAN ALI', studentClass: 'Class-VII', gender: 'Male', marks: { english: 86, mathematics: 80, science: 71, sindhi: 83, socialStudy: 84, islamiyat: 60, computer: 66, arabic: 60 }, totalMarks: 900, obtainMarks: 669, percentage: 74.33, rank: '7th', remarks: '*PASS* Promoted to Class-VIII' },
  { id: 'res-7-8', sNo: 8, grNo: '13', seatNo: '95', studentName: 'HANEEFA', fatherName: 'MUHAMMAD SALEEM', studentClass: 'Class-VII', gender: 'Female', marks: { english: 59, mathematics: 71, science: 83, sindhi: 81, socialStudy: 93, islamiyat: 53, computer: 78, arabic: 69 }, totalMarks: 900, obtainMarks: 662, percentage: 73.56, rank: '8th', remarks: '*PASS* Promoted to Class-VIII' },
  { id: 'res-7-9', sNo: 9, grNo: '46', seatNo: '101', studentName: 'GHULAM MUSTAFA', fatherName: 'SHAMASUDIN', studentClass: 'Class-VII', gender: 'Male', marks: { english: 58, mathematics: 79, science: 98, sindhi: 87, socialStudy: 48, islamiyat: 43, computer: 69, arabic: 91 }, totalMarks: 900, obtainMarks: 656, percentage: 72.89, rank: '9th', remarks: '*PASS* Promoted to Class-VIII' },
  { id: 'res-7-10', sNo: 10, grNo: '84', seatNo: '107', studentName: 'ALLAH BACHAYO', fatherName: 'NAWAB ALI', studentClass: 'Class-VII', gender: 'Male', marks: { english: 62, mathematics: 65, science: 57, sindhi: 80, socialStudy: 71, islamiyat: 95, computer: 84, arabic: 60 }, totalMarks: 900, obtainMarks: 650, percentage: 72.22, rank: '10th', remarks: '*PASS* Promoted to Class-VIII' },
  { id: 'res-7-11', sNo: 11, grNo: '128', seatNo: '113', studentName: 'MALOOKAN', fatherName: 'ALLAH BACHAYO', studentClass: 'Class-VII', gender: 'Female', marks: { english: 66, mathematics: 68, science: 53, sindhi: 99, socialStudy: 93, islamiyat: 74, computer: 58, arabic: 97 }, totalMarks: 900, obtainMarks: 650, percentage: 72.22, rank: '11th', remarks: '*PASS* Promoted to Class-VIII' },
  { id: 'res-7-12', sNo: 12, grNo: '11', seatNo: '93', studentName: 'KHALID MEHMOOD', fatherName: 'MUHAMMAD RAHIM', studentClass: 'Class-VII', gender: 'Male', marks: { english: 41, mathematics: 86, science: 86, sindhi: 83, socialStudy: 85, islamiyat: 50, computer: 77, arabic: 93 }, totalMarks: 900, obtainMarks: 643, percentage: 71.44, rank: '12th', remarks: '*PASS* Promoted to Class-VIII' },
  { id: 'res-7-13', sNo: 13, grNo: '138', seatNo: '115', studentName: 'JAVEED AHMED', fatherName: 'MUHAMMAD HASSAN', studentClass: 'Class-VII', gender: 'Male', marks: { english: 70, mathematics: 68, science: 65, sindhi: 67, socialStudy: 98, islamiyat: 66, computer: 64, arabic: 86 }, totalMarks: 900, obtainMarks: 641, percentage: 71.22, rank: '13th', remarks: '*PASS* Promoted to Class-VIII' },
  { id: 'res-7-14', sNo: 14, grNo: '9', seatNo: '91', studentName: 'HASEENA', fatherName: 'SHOUKAT ALI', studentClass: 'Class-VII', gender: 'Female', marks: { english: 40, mathematics: 95, science: 42, sindhi: 59, socialStudy: 89, islamiyat: 96, computer: 88, arabic: 60 }, totalMarks: 900, obtainMarks: 637, percentage: 70.78, rank: '14th', remarks: '*PASS* Promoted to Class-VIII' },
  { id: 'res-7-15', sNo: 15, grNo: '6', seatNo: '88', studentName: 'MIR HASSAN', fatherName: 'SAKHI', studentClass: 'Class-VII', gender: 'Male', marks: { english: 64, mathematics: 59, science: 40, sindhi: 81, socialStudy: 64, islamiyat: 86, computer: 99, arabic: 44 }, totalMarks: 900, obtainMarks: 609, percentage: 67.67, rank: '15th', remarks: '*PASS* Promoted to Class-VIII' },
  { id: 'res-7-16', sNo: 16, grNo: '76', seatNo: '103', studentName: 'AMANULLAH', fatherName: 'MUHAMMAD SACHAL', studentClass: 'Class-VII', gender: 'Male', marks: { english: 40, mathematics: 92, science: 60, sindhi: 57, socialStudy: 53, islamiyat: 95, computer: 72, arabic: 54 }, totalMarks: 900, obtainMarks: 605, percentage: 67.22, rank: '16th', remarks: '*PASS* Promoted to Class-VIII' },
  { id: 'res-7-17', sNo: 17, grNo: '78', seatNo: '104', studentName: 'MUJEEBULLAH', fatherName: 'KHAMISO KHAN', studentClass: 'Class-VII', gender: 'Male', marks: { english: 79, mathematics: 53, science: 63, sindhi: 82, socialStudy: 43, islamiyat: 61, computer: 87, arabic: 54 }, totalMarks: 900, obtainMarks: 601, percentage: 66.78, rank: '17th', remarks: '*PASS* Promoted to Class-VIII' },
  { id: 'res-7-18', sNo: 18, grNo: '1', seatNo: '84', studentName: 'ABUBAKAR ALI', fatherName: 'ABDUL HALEEM', studentClass: 'Class-VII', gender: 'Male', marks: { english: 47, mathematics: 83, science: 64, sindhi: 72, socialStudy: 62, islamiyat: 66, computer: 73, arabic: 51 }, totalMarks: 900, obtainMarks: 599, percentage: 66.56, rank: '18th', remarks: '*PASS* Promoted to Class-VIII' },
  { id: 'res-7-19', sNo: 19, grNo: '7', seatNo: '89', studentName: 'ASYAT', fatherName: 'GHULLAM MUHAMMAD', studentClass: 'Class-VII', gender: 'Female', marks: { english: 51, mathematics: 80, science: 68, sindhi: 61, socialStudy: 62, islamiyat: 63, computer: 87, arabic: 55 }, totalMarks: 900, obtainMarks: 598, percentage: 66.44, rank: '19th', remarks: '*PASS* Promoted to Class-VIII' },
  { id: 'res-7-20', sNo: 20, grNo: '45', seatNo: '100', studentName: 'ABDUL QADEER', fatherName: 'NAWAZ ALI', studentClass: 'Class-VII', gender: 'Male', marks: { english: 52, mathematics: 63, science: 49, sindhi: 89, socialStudy: 63, islamiyat: 54, computer: 97, arabic: 41 }, totalMarks: 900, obtainMarks: 584, percentage: 64.89, rank: '20th', remarks: '*PASS* Promoted to Class-VIII' },
  { id: 'res-7-21', sNo: 21, grNo: '136', seatNo: '114', studentName: 'ASIF ALI', fatherName: 'ABDUL KHALIQUE', studentClass: 'Class-VII', gender: 'Male', marks: { english: 47, mathematics: 78, science: 95, sindhi: 43, socialStudy: 97, islamiyat: 49, computer: 53, arabic: 78 }, totalMarks: 900, obtainMarks: 584, percentage: 64.89, rank: '21st', remarks: '*PASS* Promoted to Class-VIII' },
  { id: 'res-7-22', sNo: 22, grNo: '16', seatNo: '98', studentName: 'BASEERAN', fatherName: 'SHAMASUDIN', studentClass: 'Class-VII', gender: 'Female', marks: { english: 66, mathematics: 60, science: 98, sindhi: 57, socialStudy: 41, islamiyat: 45, computer: 51, arabic: 70 }, totalMarks: 900, obtainMarks: 582, percentage: 64.67, rank: '22nd', remarks: '*PASS* Promoted to Class-VIII' },
  { id: 'res-7-23', sNo: 23, grNo: '55', seatNo: '102', studentName: 'ASHRAF', fatherName: 'KHAMISO KHAN', studentClass: 'Class-VII', gender: 'Male', marks: { english: 93, mathematics: 41, science: 40, sindhi: 81, socialStudy: 74, islamiyat: 63, computer: 63, arabic: 79 }, totalMarks: 900, obtainMarks: 578, percentage: 64.22, rank: '23rd', remarks: '*PASS* Promoted to Class-VIII' },
  { id: 'res-7-24', sNo: 24, grNo: '104', seatNo: '110', studentName: 'NAZIA', fatherName: 'SOOMAR', studentClass: 'Class-VII', gender: 'Female', marks: { english: 43, mathematics: 80, science: 49, sindhi: 77, socialStudy: 90, islamiyat: 77, computer: 60, arabic: 45 }, totalMarks: 900, obtainMarks: 568, percentage: 63.11, rank: '24th', remarks: '*PASS* Promoted to Class-VIII' },
  { id: 'res-7-25', sNo: 25, grNo: '44', seatNo: '99', studentName: 'ASSADULLAH', fatherName: 'MUHAMMAD RAHIM', studentClass: 'Class-VII', gender: 'Male', marks: { english: 73, mathematics: 57, science: 42, sindhi: 41, socialStudy: 69, islamiyat: 59, computer: 77, arabic: 55 }, totalMarks: 900, obtainMarks: 567, percentage: 63.00, rank: '25th', remarks: '*PASS* Promoted to Class-VIII' },
  { id: 'res-7-26', sNo: 26, grNo: '2', seatNo: '85', studentName: 'FAROOQUE AHMED', fatherName: 'MUHAMMAD HAYAT', studentClass: 'Class-VII', gender: 'Male', marks: { english: 47, mathematics: 54, science: 43, sindhi: 75, socialStudy: 84, islamiyat: 51, computer: 68, arabic: 61 }, totalMarks: 900, obtainMarks: 558, percentage: 62.00, rank: '26th', remarks: '*PASS* Promoted to Class-VIII' },
  { id: 'res-7-27', sNo: 27, grNo: '80', seatNo: '106', studentName: 'ABDUL RASHEED', fatherName: 'ISLAM U DIN', studentClass: 'Class-VII', gender: 'Male', marks: { english: 66, mathematics: 56, science: 41, sindhi: 94, socialStudy: 63, islamiyat: 53, computer: 64, arabic: 64 }, totalMarks: 900, obtainMarks: 558, percentage: 62.00, rank: '27th', remarks: '*PASS* Promoted to Class-VIII' },
  { id: 'res-7-28', sNo: 28, grNo: '12', seatNo: '94', studentName: 'ASIF ALI', fatherName: 'GHULLAM MUHAMMAD', studentClass: 'Class-VII', gender: 'Male', marks: { english: 60, mathematics: 95, science: 42, sindhi: 50, socialStudy: 74, islamiyat: 49, computer: 74, arabic: 52 }, totalMarks: 900, obtainMarks: 554, percentage: 61.56, rank: '28th', remarks: '*PASS* Promoted to Class-VIII' },
  { id: 'res-7-29', sNo: 29, grNo: '14', seatNo: '96', studentName: 'RUKHSANA', fatherName: 'SHER MUHAMMAD', studentClass: 'Class-VII', gender: 'Female', marks: { english: 46, mathematics: 41, science: 47, sindhi: 55, socialStudy: 95, islamiyat: 72, computer: 63, arabic: 73 }, totalMarks: 900, obtainMarks: 552, percentage: 61.33, rank: '29th', remarks: '*PASS* Promoted to Class-VIII' },
  { id: 'res-7-30', sNo: 30, grNo: '85', seatNo: '108', studentName: 'SHAFIQUE AHMED', fatherName: 'BILAL', studentClass: 'Class-VII', gender: 'Male', marks: { english: 54, mathematics: 71, science: 77, sindhi: 57, socialStudy: 55, islamiyat: 52, computer: 60, arabic: 53 }, totalMarks: 900, obtainMarks: 541, percentage: 60.11, rank: '30th', remarks: '*PASS* Promoted to Class-VIII' },
  { id: 'res-7-31', sNo: 31, grNo: '105', seatNo: '111', studentName: 'BASHIR AHMED', fatherName: 'ABDUL HALEEM', studentClass: 'Class-VII', gender: 'Male', marks: { english: 40, mathematics: 45, science: 77, sindhi: 75, socialStudy: 47, islamiyat: 43, computer: 76, arabic: 82 }, totalMarks: 900, obtainMarks: 535, percentage: 59.44, rank: '31st', remarks: '*PASS* Promoted to Class-VIII' },
  { id: 'res-7-32', sNo: 32, grNo: '3', seatNo: '86', studentName: 'AKRAM ALI', fatherName: 'JAM UL DIN', studentClass: 'Class-VII', gender: 'Male', marks: { english: 54, mathematics: 57, science: 72, sindhi: 58, socialStudy: 72, islamiyat: 49, computer: 62, arabic: 43 }, totalMarks: 900, obtainMarks: 526, percentage: 58.44, rank: '32nd', remarks: '*PASS* Promoted to Class-VIII' },
  { id: 'res-7-33', sNo: 33, grNo: '4', seatNo: '87', studentName: 'ABDUL JABBAR', fatherName: 'ABDUL REHMAN', studentClass: 'Class-VII', gender: 'Male', marks: { english: 51, mathematics: 54, science: 74, sindhi: 62, socialStudy: 45, islamiyat: 60, computer: 54, arabic: 51 }, totalMarks: 900, obtainMarks: 513, percentage: 57.00, rank: '33rd', remarks: '*PASS* Promoted to Class-VIII' },

  // ==================== CLASS - VIII (7 Students: 7 Boys, 0 Girls) ====================
  { id: 'res-8-1', sNo: 1, grNo: '129', seatNo: '117', studentName: 'HIDAYATULLAH', fatherName: 'NAWAZ ALI', studentClass: 'Class-VIII', gender: 'Male', marks: { english: 61, mathematics: 75, science: 48, sindhi: 97, socialStudy: 94, islamiyat: 95, computer: 74, arabic: 97 }, totalMarks: 900, obtainMarks: 735, percentage: 81.67, rank: '1st', remarks: '*PASS* Leaving Certificate Issued' },
  { id: 'res-8-2', sNo: 2, grNo: '143', seatNo: '123', studentName: 'SHAHAB UD DIN', fatherName: 'KAMAL', studentClass: 'Class-VIII', gender: 'Male', marks: { english: 96, mathematics: 71, science: 83, sindhi: 52, socialStudy: 88, islamiyat: 74, computer: 62, arabic: 90 }, totalMarks: 900, obtainMarks: 707, percentage: 78.56, rank: '2nd', remarks: '*PASS* Leaving Certificate Issued' },
  { id: 'res-8-3', sNo: 3, grNo: '134', seatNo: '118', studentName: 'IRFAN ALI', fatherName: 'MUHAMMAD RAHIM', studentClass: 'Class-VIII', gender: 'Male', marks: { english: 86, mathematics: 41, science: 84, sindhi: 55, socialStudy: 98, islamiyat: 96, computer: 87, arabic: 82 }, totalMarks: 900, obtainMarks: 702, percentage: 78.00, rank: '3rd', remarks: '*PASS* Leaving Certificate Issued' },
  { id: 'res-8-4', sNo: 4, grNo: '137', seatNo: '120', studentName: 'SHAH NAWAZ', fatherName: 'GUL MUHAMMAD', studentClass: 'Class-VIII', gender: 'Male', marks: { english: 73, mathematics: 84, science: 40, sindhi: 44, socialStudy: 68, islamiyat: 83, computer: 96, arabic: 70 }, totalMarks: 900, obtainMarks: 633, percentage: 70.33, rank: '4th', remarks: '*PASS* Leaving Certificate Issued' },
  { id: 'res-8-5', sNo: 5, grNo: '135', seatNo: '119', studentName: 'RASHID ALI', fatherName: 'ABDUL MALIK', studentClass: 'Class-VIII', gender: 'Male', marks: { english: 72, mathematics: 77, science: 73, sindhi: 96, socialStudy: 42, islamiyat: 56, computer: 92, arabic: 44 }, totalMarks: 900, obtainMarks: 594, percentage: 66.00, rank: '5th', remarks: '*PASS* Leaving Certificate Issued' },
  { id: 'res-8-6', sNo: 6, grNo: '142', seatNo: '122', studentName: 'IRFAN ALI', fatherName: 'ROSHAN DIN', studentClass: 'Class-VIII', gender: 'Male', marks: { english: 45, mathematics: 80, science: 50, sindhi: 52, socialStudy: 50, islamiyat: 49, computer: 72, arabic: 95 }, totalMarks: 900, obtainMarks: 591, percentage: 65.67, rank: '6th', remarks: '*PASS* Leaving Certificate Issued' },
  { id: 'res-8-7', sNo: 7, grNo: '139', seatNo: '121', studentName: 'NAIMATULLAH', fatherName: 'AMEER HASSAN', studentClass: 'Class-VIII', gender: 'Male', marks: { english: 53, mathematics: 75, science: 55, sindhi: 48, socialStudy: 96, islamiyat: 40, computer: 77, arabic: 68 }, totalMarks: 900, obtainMarks: 572, percentage: 63.56, rank: '7th', remarks: '*PASS* Leaving Certificate Issued' }
];

export const RESULT_CLASSES = [
  'Class-I',
  'Class-II',
  'Class-III',
  'Class-IV',
  'Class-V',
  'Class-VI',
  'Class-VII',
  'Class-VIII'
];

/**
 * Calculates the dynamic Class Summary (Boys, Girls, Total) matching PDF 2
 */
export function calculateClassSummary(students: AnnualResultStudent[]): {
  classSummaries: ClassSummaryStat[];
  totalBoys: number;
  totalGirls: number;
  grandTotal: number;
} {
  let totalBoys = 0;
  let totalGirls = 0;
  let grandTotal = 0;

  const classSummaries: ClassSummaryStat[] = RESULT_CLASSES.map((clsName, idx) => {
    const inClass = students.filter(s => s.studentClass === clsName);
    const boys = inClass.filter(s => s.gender === 'Male').length;
    const girls = inClass.filter(s => s.gender === 'Female').length;
    const total = inClass.length;

    totalBoys += boys;
    totalGirls += girls;
    grandTotal += total;

    return {
      sNo: idx + 1,
      className: clsName,
      boys,
      girls,
      total
    };
  });

  return { classSummaries, totalBoys, totalGirls, grandTotal };
}

/**
 * Re-computes obtain marks, percentages, ranks, and remarks for a list of students
 */
export function recalculateAllStudentMetrics(students: AnnualResultStudent[]): AnnualResultStudent[] {
  // Process class by class to assign relative ranks
  const updatedList: AnnualResultStudent[] = [];

  RESULT_CLASSES.forEach(cls => {
    const classStudents = students.filter(s => s.studentClass === cls);

    // Primary classes (I, II, III) default to SE&LD policy promotion if marks are empty
    if (['Class-I', 'Class-II', 'Class-III'].includes(cls)) {
      const targetNext = cls === 'Class-I' ? 'class-II' : cls === 'Class-II' ? 'class-III' : 'class-IV';
      classStudents.forEach((student, idx) => {
        const hasMarks = Object.values(student.marks).some(v => v !== null && v !== undefined);
        if (!hasMarks || student.isPolicyPromotion) {
          updatedList.push({
            ...student,
            sNo: idx + 1,
            totalMarks: null,
            obtainMarks: null,
            percentage: null,
            rank: '-',
            remarks: `*Promoted to ${targetNext}* as per SE&LD Policy`,
            isPolicyPromotion: true
          });
        } else {
          // If custom marks exist for Class I-III
          const sum = Object.values(student.marks).reduce((acc: number, curr) => (typeof curr === 'number' ? acc + curr : acc), 0);
          const totalMax = 700;
          const pct = Math.round(((sum / totalMax) * 100) * 100) / 100;
          updatedList.push({
            ...student,
            sNo: idx + 1,
            totalMarks: totalMax,
            obtainMarks: sum,
            percentage: pct,
            remarks: `*PASS* Promoted to ${targetNext}`
          });
        }
      });
      return;
    }

    // Classes IV and V: 7 subjects -> Total Marks = 700
    // Classes VI, VII, VIII: 9 subjects -> Total Marks = 900
    const totalMax = ['Class-IV', 'Class-V'].includes(cls) ? 700 : 900;
    const targetNext = cls === 'Class-IV' ? 'Class-V' : cls === 'Class-V' ? 'Class-VI' : cls === 'Class-VI' ? 'Class-VII' : cls === 'Class-VII' ? 'Class-VIII' : 'Leaving Certificate Issued';

    // Calculate score for each
    const scored = classStudents.map(student => {
      const m = student.marks;
      let sum = 0;
      let count = 0;
      const keys = ['english', 'mathematics', 'science', 'sindhi', 'socialStudy', 'urdu', 'islamiyat', 'computer', 'arabic'] as const;
      keys.forEach(k => {
        const val = m[k];
        if (typeof val === 'number') {
          sum += val;
          count++;
        }
      });

      const finalSum = count > 0 ? sum : student.obtainMarks || 0;
      const pct = Math.round(((finalSum / totalMax) * 100) * 100) / 100;

      return {
        ...student,
        totalMarks: totalMax,
        obtainMarks: finalSum,
        percentage: pct
      };
    });

    // Sort by Obtained Marks descending to assign rank
    const sorted = [...scored].sort((a, b) => (b.obtainMarks || 0) - (a.obtainMarks || 0));

    sorted.forEach((item, index) => {
      const rankNum = index + 1;
      const rankStr = rankNum === 1 ? '1st' : rankNum === 2 ? '2nd' : rankNum === 3 ? '3rd' : `${rankNum}th`;
      const isPass = (item.percentage || 0) >= 33;

      let defaultRemark = '';
      if (cls === 'Class-VIII') {
        defaultRemark = isPass ? '*PASS* Leaving Certificate Issued' : '*FAIL* Retained in Class-VIII';
      } else {
        defaultRemark = isPass ? `*PASS* Promoted to ${targetNext}` : `*FAIL* Retained in ${cls}`;
      }

      updatedList.push({
        ...item,
        sNo: rankNum,
        rank: rankStr,
        remarks: item.remarks && !item.remarks.startsWith('*PASS*') && !item.remarks.startsWith('*FAIL*')
          ? item.remarks
          : defaultRemark
      });
    });
  });

  return updatedList;
}

/**
 * Bulk generates random integer marks in specified min-max range for students
 */
export function generateRandomMarksForStudents(
  currentStudents: AnnualResultStudent[],
  minMarks: number = 50,
  maxMarks: number = 90,
  targetClassFilter: string = 'ALL_EVALUATION' // 'ALL_EVALUATION' | 'ALL' | 'Class-IV' | etc.
): AnnualResultStudent[] {
  const min = Math.max(0, Math.min(100, minMarks));
  const max = Math.max(min, Math.min(100, maxMarks));

  const randomBetween = (low: number, high: number) => {
    return Math.floor(Math.random() * (high - low + 1)) + low;
  };

  const modified = currentStudents.map(std => {
    const isTarget =
      targetClassFilter === 'ALL'
        ? true
        : targetClassFilter === 'ALL_EVALUATION'
        ? ['Class-IV', 'Class-V', 'Class-VI', 'Class-VII', 'Class-VIII'].includes(std.studentClass)
        : std.studentClass === targetClassFilter;

    if (!isTarget) return std;

    // For Class I-III if not forced to ALL
    if (['Class-I', 'Class-II', 'Class-III'].includes(std.studentClass) && targetClassFilter !== 'ALL' && targetClassFilter !== std.studentClass) {
      return std;
    }

    const isSenior = ['Class-VI', 'Class-VII', 'Class-VIII'].includes(std.studentClass);

    const newMarks: SubjectMarks = {
      english: randomBetween(min, max),
      mathematics: randomBetween(min, max),
      science: randomBetween(min, max),
      sindhi: randomBetween(min, max),
      socialStudy: randomBetween(min, max),
      islamiyat: randomBetween(min, max),
      urdu: null, // As in PDF, primary/elementary Urdu subject is hyphenated or combined with Sindhi/Language
      computer: isSenior ? randomBetween(min, max) : null,
      arabic: isSenior ? randomBetween(min, max) : null
    };

    return {
      ...std,
      marks: newMarks,
      isPolicyPromotion: false
    };
  });

  return recalculateAllStudentMetrics(modified);
}

/**
 * Advanced Multi-Subject & Class Specific Random Marks Generator
 * Allows user to choose a class, multi-select subjects, set min/max range,
 * and bulk fill random marks for only the selected subjects and students.
 */
export function generateRandomMarksForSpecificSubjects(
  currentStudents: AnnualResultStudent[],
  targetClass: string,
  selectedSubjects: (keyof SubjectMarks)[],
  minMarks: number = 50,
  maxMarks: number = 90
): AnnualResultStudent[] {
  const min = Math.max(0, Math.min(100, Math.round(minMarks)));
  const max = Math.max(min, Math.min(100, Math.round(maxMarks)));

  const randomBetween = (low: number, high: number) => {
    return Math.floor(Math.random() * (high - low + 1)) + low;
  };

  const modified = currentStudents.map(std => {
    const isTarget =
      targetClass === 'ALL'
        ? true
        : targetClass === 'ALL_EVALUATION'
        ? ['Class-IV', 'Class-V', 'Class-VI', 'Class-VII', 'Class-VIII'].includes(std.studentClass)
        : std.studentClass === targetClass;

    if (!isTarget) return std;

    const currentMarks = { ...std.marks };

    selectedSubjects.forEach(subjKey => {
      currentMarks[subjKey] = randomBetween(min, max);
    });

    return {
      ...std,
      marks: currentMarks,
      isPolicyPromotion: ['Class-I', 'Class-II', 'Class-III'].includes(std.studentClass) && selectedSubjects.length === 0
    };
  });

  return recalculateAllStudentMetrics(modified);
}

/**
 * Normalizes app StudentClass (e.g. 'Class 1', 'Class 5', 'Kachi') to Annual Gazette format ('Class-I', etc.)
 */
export function normalizeStudentClassToGazette(rawClass: string): string {
  const c = (rawClass || '').toLowerCase().trim();
  if (c.includes('1') || c.includes('one') || c.includes('kachi') || c.includes('nursery') || c.includes('ece')) return 'Class-I';
  if (c.includes('2') || c.includes('two')) return 'Class-II';
  if (c.includes('3') || c.includes('three')) return 'Class-III';
  if (c.includes('4') || c.includes('four')) return 'Class-IV';
  if (c.includes('5') || c.includes('five')) return 'Class-V';
  if (c.includes('6') || c.includes('six')) return 'Class-VI';
  if (c.includes('7') || c.includes('seven')) return 'Class-VII';
  if (c.includes('8') || c.includes('eight')) return 'Class-VIII';
  return 'Class-I';
}

/**
 * Converts live enrolled app students into AnnualResultStudent records,
 * preserving any marks already entered.
 */
export function mapEnrolledStudentsToAnnualResults(
  enrolledStudents: Student[],
  existingResults: AnnualResultStudent[] = []
): AnnualResultStudent[] {
  if (!enrolledStudents || enrolledStudents.length === 0) {
    return existingResults.length > 0 ? existingResults : DEFAULT_ANNUAL_RESULT_STUDENTS;
  }

  // Create lookup for existing marks
  const existingMap = new Map<string, AnnualResultStudent>();
  existingResults.forEach(r => {
    if (r.grNo) existingMap.set(r.grNo.trim().toLowerCase(), r);
    if (r.id) existingMap.set(r.id.toLowerCase(), r);
  });

  const classOrder: Record<string, number> = {
    'Class-I': 1,
    'Class-II': 2,
    'Class-III': 3,
    'Class-IV': 4,
    'Class-V': 5,
    'Class-VI': 6,
    'Class-VII': 7,
    'Class-VIII': 8
  };

  // Sort enrolled students by class then GR# / Roll#
  const activeStudents = enrolledStudents.filter(s => s.status === 'Active' || !s.status);
  const pool = activeStudents.length > 0 ? activeStudents : enrolledStudents;

  const mapped: AnnualResultStudent[] = pool.map((s, idx) => {
    const normClass = normalizeStudentClassToGazette(s.currentClass);
    const existing = existingMap.get((s.grNo || '').trim().toLowerCase()) || existingMap.get(s.id.toLowerCase());

    const isPolicy = ['Class-I', 'Class-II', 'Class-III'].includes(normClass);
    const targetNext = normClass === 'Class-I' ? 'class-II' : normClass === 'Class-II' ? 'class-III' : 'class-IV';

    return {
      id: s.id || `std-${idx + 1}`,
      sNo: idx + 1,
      grNo: s.grNo || `${idx + 1}`,
      seatNo: s.rollNo ? String(s.rollNo) : (existing?.seatNo && existing.seatNo !== '-' ? existing.seatNo : '-'),
      studentName: (s.name || '').toUpperCase().trim(),
      fatherName: (s.fatherName || '').toUpperCase().trim(),
      studentClass: normClass,
      gender: s.gender === 'Female' ? 'Female' : 'Male',
      marks: existing?.marks ? { ...existing.marks } : {},
      totalMarks: existing?.totalMarks ?? (isPolicy ? null : normClass === 'Class-IV' || normClass === 'Class-V' ? 700 : 900),
      obtainMarks: existing?.obtainMarks ?? null,
      percentage: existing?.percentage ?? null,
      rank: existing?.rank ?? '-',
      remarks: existing?.remarks ?? (isPolicy ? `*Promoted to ${targetNext}* as per SE&LD Policy` : '*PASS* Promoted'),
      isPolicyPromotion: isPolicy && (!existing?.marks || Object.values(existing.marks).every(v => v === null || v === undefined))
    };
  });

  // Sort by class order then GR
  mapped.sort((a, b) => {
    const orderA = classOrder[a.studentClass] || 99;
    const orderB = classOrder[b.studentClass] || 99;
    if (orderA !== orderB) return orderA - orderB;
    const grA = parseInt(a.grNo.replace(/\D/g, ''), 10) || 0;
    const grB = parseInt(b.grNo.replace(/\D/g, ''), 10) || 0;
    return grA - grB;
  });

  return recalculateAllStudentMetrics(mapped);
}

