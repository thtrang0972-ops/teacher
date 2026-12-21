import {
  Student,
  StudentWeeklyRecord,
  WeekInfo,
  ClassMetadata,
  MorningDutyRecord,
  AfternoonRecord,
  UserRoleType,
  WeeklyRemarksStore,
  UserAccount,
  ScoreAdjustmentLog,
} from '../types/discipline';
import {
  INITIAL_METADATA,
  INITIAL_STUDENTS,
  INITIAL_WEEKS,
  INITIAL_WEEK4_RECORDS,
  INITIAL_MORNING_DUTY_RECORDS,
  INITIAL_AFTERNOON_RECORDS,
  INITIAL_WEEKLY_REMARKS,
  INITIAL_ACCOUNTS,
} from '../data/initialData';

const STORAGE_KEYS = {
  METADATA: 'cn_nene_metadata_v1',
  STUDENTS: 'cn_nene_students_v1',
  WEEKS: 'cn_nene_weeks_v1',
  CURRENT_WEEK_ID: 'cn_nene_current_week_id_v1',
  RECORDS: 'cn_nene_weekly_records_v1',
  MORNING_DUTY: 'cn_nene_morning_duty_v1',
  AFTERNOON: 'cn_nene_afternoon_v1',
  CURRENT_USER_ROLE: 'cn_nene_user_role_v1',
  WEEKLY_REMARKS: 'cn_nene_weekly_remarks_v1',
  ACCOUNTS: 'cn_nene_accounts_v1',
  CURRENT_ACCOUNT_ID: 'cn_nene_current_acc_id_v1',
  AUDIT_LOGS: 'cn_nene_audit_logs_v1',
};

export interface AppState {
  metadata: ClassMetadata;
  students: Student[];
  weeks: WeekInfo[];
  currentWeekId: number;
  currentUserRole: UserRoleType;
  currentAccountId: string;
  accounts: UserAccount[];
  weeklyRecords: Record<number, Record<string, StudentWeeklyRecord>>;
  morningDutyRecords: MorningDutyRecord[];
  afternoonRecords: AfternoonRecord[];
  weeklyRemarks: Record<number, WeeklyRemarksStore>;
}

/**
 * Chuẩn hóa và khôi phục toàn bộ ghi nhận của tất cả các tuần theo danh sách học sinh hiện tại.
 * Tự động ánh xạ bản ghi từ các mã ID cũ (hs-1, hs-imp-...-1) dựa trên STT để bảo toàn 100% dữ liệu đã nhập.
 */
export function normalizeWeeklyRecordsForStudents(
  weeklyRecords: Record<number, Record<string, StudentWeeklyRecord>>,
  students: Student[]
): Record<number, Record<string, StudentWeeklyRecord>> {
  if (!students || students.length === 0 || !weeklyRecords) return weeklyRecords || {};

  const normalized: Record<number, Record<string, StudentWeeklyRecord>> = {};

  for (const [wIdStr, weekRecs] of Object.entries(weeklyRecords)) {
    const wId = Number(wIdStr);
    if (!weekRecs || typeof weekRecs !== 'object') continue;

    const normalizedWeek: Record<string, StudentWeeklyRecord> = {};
    const existingKeys = Object.keys(weekRecs);

    students.forEach((s) => {
      // 1. Khớp chính xác ID hiện tại
      let rec = weekRecs[s.id];

      // 2. Khớp theo STT nếu bản ghi được lưu với ID của lần tải danh sách trước (hs-1, hs-imp-...-1)
      if (!rec) {
        const candidateKeys = existingKeys.filter(
          (k) => k.endsWith(`-${s.stt}`) || k === `hs-${s.stt}` || k === String(s.stt)
        );
        if (candidateKeys.length > 0) {
          const keyWithData = candidateKeys.find((k) => {
            const r = weekRecs[k];
            if (!r) return false;
            return (
              (r.diTre || 0) > 0 ||
              (r.nghiCP || 0) > 0 ||
              (r.nghiKP || 0) > 0 ||
              (r.boTiet || 0) > 0 ||
              (r.ktbKlbKsb || 0) > 0 ||
              (r.khongDongPhuc2 || 0) > 0 ||
              (r.diemTot || 0) > 0 ||
              (r.phatBieu || 0) > 0 ||
              (r.khongDongPhuc5 || 0) > 0 ||
              (r.matTratTu || 0) > 0 ||
              (r.khongThamGiaVS || 0) > 0 ||
              (r.noiTuc || 0) > 0 ||
              (r.xaRac || 0) > 0 ||
              (r.trucVSBan || 0) > 0 ||
              (r.huHongTS || 0) > 0 ||
              (r.voLeGV || 0) > 0 ||
              (r.dungDienThoai || 0) > 0 ||
              (r.viPhamKhac || 0) > 0 ||
              !!r.note
            );
          });
          rec = weekRecs[keyWithData || candidateKeys[0]];
        }
      }

      normalizedWeek[s.id] = rec
        ? {
            studentId: s.id,
            diTre: rec.diTre || 0,
            nghiCP: rec.nghiCP || 0,
            nghiKP: rec.nghiKP || 0,
            boTiet: rec.boTiet || 0,
            ktbKlbKsb: rec.ktbKlbKsb || 0,
            khongDongPhuc2: rec.khongDongPhuc2 || 0,
            diemTot: rec.diemTot || 0,
            phatBieu: rec.phatBieu || 0,
            khongDongPhuc5: rec.khongDongPhuc5 || 0,
            matTratTu: rec.matTratTu || 0,
            khongThamGiaVS: rec.khongThamGiaVS || 0,
            noiTuc: rec.noiTuc || 0,
            xaRac: rec.xaRac || 0,
            trucVSBan: rec.trucVSBan || 0,
            huHongTS: rec.huHongTS || 0,
            voLeGV: rec.voLeGV || 0,
            dungDienThoai: rec.dungDienThoai || 0,
            viPhamKhac: rec.viPhamKhac || 0,
            note: rec.note || '',
          }
        : {
            studentId: s.id,
            diTre: 0,
            nghiCP: 0,
            nghiKP: 0,
            boTiet: 0,
            ktbKlbKsb: 0,
            khongDongPhuc2: 0,
            diemTot: 0,
            phatBieu: 0,
            khongDongPhuc5: 0,
            matTratTu: 0,
            khongThamGiaVS: 0,
            noiTuc: 0,
            xaRac: 0,
            trucVSBan: 0,
            huHongTS: 0,
            voLeGV: 0,
            dungDienThoai: 0,
            viPhamKhac: 0,
            note: '',
          };
    });

    normalized[wId] = normalizedWeek;
  }

  // Khởi tạo tuần 6 nếu chưa có
  if (students.length > 0 && !normalized[6]) {
    const cleanW6: Record<string, StudentWeeklyRecord> = {};
    students.forEach((s) => {
      cleanW6[s.id] = {
        studentId: s.id,
        diTre: 0,
        nghiCP: 0,
        nghiKP: 0,
        boTiet: 0,
        ktbKlbKsb: 0,
        khongDongPhuc2: 0,
        diemTot: 0,
        phatBieu: 0,
        khongDongPhuc5: 0,
        matTratTu: 0,
        khongThamGiaVS: 0,
        noiTuc: 0,
        xaRac: 0,
        trucVSBan: 0,
        huHongTS: 0,
        voLeGV: 0,
        dungDienThoai: 0,
        viPhamKhac: 0,
        note: '',
      };
    });
    normalized[6] = cleanW6;
  }

  return normalized;
}

export function loadAppState():AppState {throw Error("Firebase required")}
export function saveAppState(state:AppState):void {}
export function resetToInitialData(): AppState {
  
  return {
    metadata: INITIAL_METADATA,
    students: INITIAL_STUDENTS,
    weeks: INITIAL_WEEKS,
    currentWeekId: 4,
    currentUserRole: 'gvcn',
    currentAccountId: 'acc-gvcn',
    accounts: INITIAL_ACCOUNTS,
    weeklyRecords: { 4: INITIAL_WEEK4_RECORDS },
    morningDutyRecords: INITIAL_MORNING_DUTY_RECORDS,
    afternoonRecords: INITIAL_AFTERNOON_RECORDS,
    weeklyRemarks: INITIAL_WEEKLY_REMARKS,
  };
}

export function exportBackupJSON(state: AppState): void {
  const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(state, null, 2));
  const downloadAnchor = document.createElement('a');
  downloadAnchor.setAttribute('href', dataStr);
  const dateStr = new Date().toISOString().slice(0, 10);
  downloadAnchor.setAttribute('download', `NeNep_Lop_${state.metadata.className}_${dateStr}.json`);
  document.body.appendChild(downloadAnchor);
  downloadAnchor.click();
  downloadAnchor.remove();
}

// ============================================================================
// QUẢN LÝ NHẬT KÝ CHỈNH SỬA ĐIỂM (AUDIT LOGS)
// ============================================================================
export function loadAuditLogs(): ScoreAdjustmentLog[] {
  try {
    const raw = null;
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveAuditLogs(logs: ScoreAdjustmentLog[]): void {
  try {
    return;
  } catch (err) {
    console.error('Không thể lưu nhật ký sửa điểm:', err);
  }
}

export function addAuditLog(entry: Omit<ScoreAdjustmentLog, 'id' | 'timestamp'>): ScoreAdjustmentLog {
  const newLog: ScoreAdjustmentLog = {
    ...entry,
    id: `log-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
    timestamp: new Date().toISOString(),
  };
  const currentLogs = loadAuditLogs();
  const updatedLogs = [newLog, ...currentLogs];
  saveAuditLogs(updatedLogs);
  return newLog;
}
