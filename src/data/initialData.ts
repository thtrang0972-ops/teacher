import {
  Student,
  StudentWeeklyRecord,
  WeekInfo,
  ClassMetadata,
  MorningDutyRecord,
  AfternoonRecord,
  WeeklyRemarksStore,
  UserAccount,
} from '../types/discipline';

export const INITIAL_METADATA: ClassMetadata = {
  schoolName: 'Trường TH và THCS Phước Hưng',
  className: '9A3',
  grade: 9,
  semester: 1,
  homeroomTeacher: 'Cô Nguyễn Thị Thuỳ Trang',
  monitorName: '',
  academicViceMonitorName: '',
  laborViceMonitorName: '',
  disciplineViceMonitorName: '',
  groupLeaders: {},
  viceMonitorName: '',
  academicYear: '2026 - 2027',
};

export const INITIAL_WEEKS: WeekInfo[] = [
  { id: 1, name: 'Tuần 1', startDate: '2026-09-07', endDate: '2026-09-13', semester: 1, schoolYear: '2026 - 2027' },
  { id: 2, name: 'Tuần 2', startDate: '2026-09-14', endDate: '2026-09-20', semester: 1, schoolYear: '2026 - 2027' },
  { id: 3, name: 'Tuần 3', startDate: '2026-09-21', endDate: '2026-09-27', semester: 1, schoolYear: '2026 - 2027' },
  { id: 4, name: 'Tuần 4', startDate: '2026-09-28', endDate: '2026-10-04', semester: 1, schoolYear: '2026 - 2027' },
  { id: 5, name: 'Tuần 5', startDate: '2026-10-05', endDate: '2026-10-11', semester: 1, schoolYear: '2026 - 2027' },
  { id: 6, name: 'Tuần 6', startDate: '2026-10-12', endDate: '2026-10-18', semester: 1, schoolYear: '2026 - 2027' },
  { id: 7, name: 'Tuần 7', startDate: '2026-10-19', endDate: '2026-10-25', semester: 1, schoolYear: '2026 - 2027' },
  { id: 8, name: 'Tuần 8', startDate: '2026-10-26', endDate: '2026-11-01', semester: 1, schoolYear: '2026 - 2027' },
  { id: 9, name: 'Tuần 9', startDate: '2026-11-02', endDate: '2026-11-08', semester: 1, schoolYear: '2026 - 2027' },
  { id: 10, name: 'Tuần 10', startDate: '2026-11-09', endDate: '2026-11-15', semester: 1, schoolYear: '2026 - 2027' },
  { id: 11, name: 'Tuần 11', startDate: '2026-11-16', endDate: '2026-11-22', semester: 1, schoolYear: '2026 - 2027' },
  { id: 12, name: 'Tuần 12', startDate: '2026-11-23', endDate: '2026-11-29', semester: 1, schoolYear: '2026 - 2027' },
  { id: 13, name: 'Tuần 13', startDate: '2026-11-30', endDate: '2026-12-06', semester: 1, schoolYear: '2026 - 2027' },
  { id: 14, name: 'Tuần 14', startDate: '2026-12-07', endDate: '2026-12-13', semester: 1, schoolYear: '2026 - 2027' },
  { id: 15, name: 'Tuần 15', startDate: '2026-12-14', endDate: '2026-12-20', semester: 1, schoolYear: '2026 - 2027' },
  { id: 16, name: 'Tuần 16', startDate: '2026-12-21', endDate: '2026-12-27', semester: 1, schoolYear: '2026 - 2027' },
  { id: 17, name: 'Tuần 17', startDate: '2026-12-28', endDate: '2027-01-03', semester: 1, schoolYear: '2026 - 2027' },
  { id: 18, name: 'Tuần 18 (Sơ kết HKI)', startDate: '2027-01-04', endDate: '2027-01-10', semester: 1, schoolYear: '2026 - 2027' },
];

// Danh sách học sinh: ban đầu rỗng, chỉ nhập đúng theo danh sách tải lên
export const INITIAL_STUDENTS: Student[] = [];

// Dữ liệu sổ nề nếp ban đầu rỗng, tự động điền khi có học sinh
export const INITIAL_WEEK4_RECORDS: Record<string, StudentWeeklyRecord> = {};

// Ghi nhận mẫu 15 phút đầu giờ Tuần 4
export const INITIAL_MORNING_DUTY_RECORDS:MorningDutyRecord[]=[];
export const INITIAL_AFTERNOON_RECORDS:AfternoonRecord[]=[];
export const INITIAL_WEEKLY_REMARKS:Record<number,WeeklyRemarksStore>={};
export const INITIAL_ACCOUNTS:UserAccount[]=[];
