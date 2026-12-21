import {
  Student,
  StudentWeeklyRecord,
  WeekInfo,
  MorningDutyRecord,
  AfternoonRecord,
} from '../types/discipline';
import {
  AnonymousStudentWeekData,
  AnonymousWeekHistory,
  EarlyWarningItem,
  EarlyWarningsResponse,
} from '../types/ai';
import { calculateStudentScore, CRITERIA_LIST } from './scoring';

const VIOLATION_CRITERIA = CRITERIA_LIST.filter((c) => !c.isBonus);

const SEVERE_VIOLATION_KEYS = new Set<string>([
  'nghiKP',
  'boTiet',
  'dungDienThoai',
  'voLeGV',
  'huHongTS',
]);

const ACADEMIC_VIOLATION_KEYS = new Set<string>(['ktbKlbKsb']);
const ATTENDANCE_VIOLATION_KEYS = new Set<string>(['diTre', 'nghiCP', 'nghiKP', 'boTiet']);

export interface BuildAnonymizedPayloadInput {
  students: Student[];
  weeks: WeekInfo[];
  currentWeekId: number;
  weeklyRecords?: Record<number, Record<string, StudentWeeklyRecord>>;
  morningDuties?: MorningDutyRecord[];
  afternoonSessions?: AfternoonRecord[];
  maxWeeks?: number;
}

export interface AnonymizedEarlyWarningPayload {
  anonymousHistory: AnonymousWeekHistory[];
  codeMap: Record<string, Student>;
  analyzedWeeks: string[];
  hasAnyRecordedData: boolean;
  resolvedRecordsByWeek: Record<number, Record<string, StudentWeeklyRecord>>;
  weekList: WeekInfo[];
}

function cleanWeekLabel(name: string, weekId: number): string {
  const cleaned = (name || `Tuần ${weekId}`).replace(/\s*\([^)]*\)\s*/g, '').trim();
  return cleaned || `Tuần ${weekId}`;
}

export function hasNonZeroEntry(rec?: StudentWeeklyRecord): boolean {
  if (!rec) return false;
  for (const crit of CRITERIA_LIST) {
    if (Number(rec[crit.key] || 0) > 0) return true;
  }
  return Boolean(rec.note && rec.note.trim().length > 0);
}

/**
 * Tìm bản ghi tuần của học sinh từ Firebase/local state.
 * Ưu tiên khớp chính xác student.id; nếu dữ liệu cũ dùng hậu tố STT (vd: hs-1) thì khớp dự phòng theo STT.
 */
function findStudentWeeklyRecord(
  student: Student,
  weekRecordMap?: Record<string, StudentWeeklyRecord>
): StudentWeeklyRecord | undefined {
  if (!weekRecordMap) return undefined;
  if (weekRecordMap[student.id]) {
    return weekRecordMap[student.id];
  }
  const sttSuffix = `-${student.stt}`;
  for (const [key, rec] of Object.entries(weekRecordMap)) {
    if (key.endsWith(sttSuffix)) {
      return rec;
    }
  }
  return undefined;
}

function extractViolations(record: StudentWeeklyRecord): Record<string, number> {
  const result: Record<string, number> = {};
  for (const crit of VIOLATION_CRITERIA) {
    const val = Number(record[crit.key] || 0);
    if (val > 0) {
      result[crit.key] = val;
    }
  }
  // Bổ sung trường không đồng phục mức nặng nếu có trong dữ liệu cũ
  const heavyUniform = Number(record.khongDongPhuc5 || 0);
  if (heavyUniform > 0) {
    result.khongDongPhuc5 = heavyUniform;
  }
  return result;
}

/**
 * Chuẩn hóa dữ liệu thực tế theo từng tuần (không dùng lại điểm tuần hiện tại cho tuần cũ)
 * và ẩn danh hoàn toàn thông tin học sinh (HS_01, HS_02...) trước khi gửi tới AI.
 */
export function buildAnonymizedEarlyWarningPayload(
  input: BuildAnonymizedPayloadInput
): AnonymizedEarlyWarningPayload {
  const {
    students,
    weeks,
    currentWeekId,
    weeklyRecords = {},
    morningDuties = [],
    afternoonSessions = [],
    maxWeeks = 6,
  } = input;

  const sortedStudents = [...students].sort((a, b) => (a.stt || 0) - (b.stt || 0));
  const codeMap: Record<string, Student> = {};
  const idToCode: Record<string, string> = {};

  sortedStudents.forEach((student, idx) => {
    const code = `HS_${String(idx + 1).padStart(2, '0')}`;
    codeMap[code] = student;
    idToCode[student.id] = code;
  });

  // Lọc các tuần <= currentWeekId theo thứ tự tăng dần
  const candidateWeeks = [...weeks]
    .filter((w) => w.id <= currentWeekId)
    .sort((a, b) => a.id - b.id);

  // Xác định tuần nào thực sự có dữ liệu ghi nhận trong Firebase
  const weekHasData = (wId: number): boolean => {
    const wRec = weeklyRecords[wId];
    if (wRec && Object.values(wRec).some((r) => hasNonZeroEntry(r))) {
      return true;
    }
    if (morningDuties.some((m) => m.weekId === wId)) return true;
    if (afternoonSessions.some((a) => a.weekId === wId)) return true;
    return false;
  };

  // Lấy tối đa `maxWeeks` tuần gần nhất có dữ liệu thực tế (+ tuần hiện tại nếu có)
  const recordedCandidateWeeks = candidateWeeks.filter(
    (w) => weekHasData(w.id) || w.id === currentWeekId
  );
  const selectedWeeks = (
    recordedCandidateWeeks.length > 0 ? recordedCandidateWeeks : candidateWeeks
  ).slice(-maxWeeks);

  // Nếu weeks array không chứa currentWeekId (hiếm gặp), vẫn tạo mục cho currentWeekId
  if (selectedWeeks.length === 0 && currentWeekId > 0) {
    selectedWeeks.push({
      id: currentWeekId,
      name: `Tuần ${currentWeekId}`,
      startDate: '',
      endDate: '',
      semester: 1,
      schoolYear: '',
    });
  }

  let hasAnyRecordedData = false;
  const resolvedRecordsByWeek: Record<number, Record<string, StudentWeeklyRecord>> = {};

  const anonymousHistory: AnonymousWeekHistory[] = selectedWeeks.map((week) => {
    const rawWeekRecords = weeklyRecords[week.id] || {};
    const weekMorning = morningDuties.filter((m) => m.weekId === week.id);
    const weekAfternoon = afternoonSessions.filter((a) => a.weekId === week.id);

    if (weekMorning.length > 0 || weekAfternoon.length > 0) {
      hasAnyRecordedData = true;
    }

    const resolvedMap: Record<string, StudentWeeklyRecord> = {};
    const scores: AnonymousStudentWeekData[] = sortedStudents.map((student) => {
      const record = findStudentWeeklyRecord(student, rawWeekRecords);
      if (hasNonZeroEntry(record)) {
        hasAnyRecordedData = true;
      }
      const calc = calculateStudentScore(student, record);
      resolvedMap[student.id] = calc.record;

      const morningDutyCount = weekMorning.filter(
        (m) => m.studentId === student.id
      ).length;
      const afternoonDutyCount = weekAfternoon.filter(
        (a) => a.studentId === student.id
      ).length;

      return {
        studentCode: idToCode[student.id],
        groupId: student.groupId,
        finalScore: calc.finalScore,
        totalPenalty: calc.totalPenalty,
        totalBonus: calc.totalBonus,
        classification: calc.classification,
        violations: extractViolations(calc.record),
        bonuses: {
          diemTot: Number(calc.record.diemTot || 0),
          phatBieu: Number(calc.record.phatBieu || 0),
        },
        morningDutyCount,
        afternoonDutyCount,
      };
    });

    resolvedRecordsByWeek[week.id] = resolvedMap;

    return {
      weekId: week.id,
      weekName: cleanWeekLabel(week.name, week.id),
      morningDutiesCount: weekMorning.length,
      afternoonSessionsCount: weekAfternoon.length,
      scores,
    };
  });

  // Chỉ giữ lại các tuần có phát sinh dữ liệu thật để phân tích xu hướng (nhưng giữ ít nhất tuần cuối nếu toàn lớp 0 vi phạm)
  const effectiveHistory = anonymousHistory.filter(
    (h) =>
      h.morningDutiesCount > 0 ||
      h.afternoonSessionsCount > 0 ||
      h.scores.some(
        (s) =>
          s.totalPenalty > 0 ||
          s.totalBonus > 0 ||
          Object.keys(s.violations).length > 0
      )
  );

  const finalHistory =
    effectiveHistory.length > 0 ? effectiveHistory : anonymousHistory;

  const analyzedWeeks = finalHistory.map((h) => h.weekName);
  const weekList = selectedWeeks.filter((w) =>
    finalHistory.some((h) => h.weekId === w.id)
  );

  return {
    anonymousHistory: finalHistory,
    codeMap,
    analyzedWeeks,
    hasAnyRecordedData,
    resolvedRecordsByWeek,
    weekList,
  };
}

function getCriterionName(key: string): string {
  const found = CRITERIA_LIST.find((c) => c.key === key);
  if (found) return found.name;
  if (key === 'khongDongPhuc5') return 'Không đồng phục (mức nặng)';
  return key;
}

/**
 * Thay thế mã ẩn danh (HS_01...) nếu AI lỡ nhắc trong câu mô tả bằng tên thật cục bộ trên máy GVCN.
 */
function replaceAnonymousCodes(
  text: string,
  codeMap: Record<string, Student>
): string {
  if (!text) return '';
  return text.replace(/\bHS_\d{2,3}\b/g, (token) => {
    const student = codeMap[token];
    return student ? student.name : token;
  });
}

/**
 * Khôi phục thông tin định danh học sinh ở phía trình duyệt từ phản hồi ẩn danh của AI.
 */
export function hydrateWarningsFromAnonymous(
  raw: {
    warnings?: Array<any>;
    overallClassInsight?: string;
    topPriorities?: string[];
  },
  codeMap: Record<string, Student>,
  options: {
    analyzedWeeks: string[];
    analysisNotice?: string;
  }
): EarlyWarningsResponse {
  const rawWarnings = Array.isArray(raw?.warnings) ? raw.warnings : [];
  const hydratedWarnings: EarlyWarningItem[] = [];

  rawWarnings.forEach((item, idx) => {
    const code = String(item?.studentCode || item?.studentId || '').trim();
    const isGroup = item?.level === 'group';
    const student = code ? codeMap[code] : undefined;

    if (!isGroup && !student) {
      return;
    }

    const validLevel: EarlyWarningItem['level'] =
      item?.level === 'high' ||
      item?.level === 'medium' ||
      item?.level === 'positive' ||
      item?.level === 'group'
        ? item.level
        : 'medium';

    const validCategory: EarlyWarningItem['category'] =
      item?.category === 'academic' ||
      item?.category === 'discipline' ||
      item?.category === 'attendance' ||
      item?.category === 'improvement'
        ? item.category
        : 'discipline';

    const validAction: EarlyWarningItem['suggestedAction'] =
      item?.suggestedAction === 'contact_parent' ||
      item?.suggestedAction === 'praise' ||
      item?.suggestedAction === 'counsel' ||
      item?.suggestedAction === 'assign_mentor'
        ? item.suggestedAction
        : validLevel === 'positive'
        ? 'praise'
        : validLevel === 'high'
        ? 'contact_parent'
        : 'counsel';

    hydratedWarnings.push({
      id: String(item?.id || `ai-warn-${idx + 1}`),
      studentId: student ? student.id : '',
      studentName: student ? student.name : `Nhóm ${Number(item?.groupId || 1)}`,
      groupId: student ? student.groupId : Number(item?.groupId || 1),
      level: validLevel,
      category: validCategory,
      title: replaceAnonymousCodes(String(item?.title || 'Cảnh báo nề nếp'), codeMap),
      description: replaceAnonymousCodes(String(item?.description || ''), codeMap),
      trendData: replaceAnonymousCodes(String(item?.trendData || ''), codeMap),
      recommendation: replaceAnonymousCodes(
        String(item?.recommendation || 'GVCN theo dõi và trao đổi kịp thời với học sinh.'),
        codeMap
      ),
      suggestedAction: validAction,
    });
  });

  return {
    warnings: hydratedWarnings,
    overallClassInsight: replaceAnonymousCodes(
      String(raw?.overallClassInsight || ''),
      codeMap
    ),
    topPriorities: Array.isArray(raw?.topPriorities)
      ? raw.topPriorities.map((p) => replaceAnonymousCodes(String(p), codeMap)).filter(Boolean)
      : [],
    analysisSource: 'gemini',
    analysisNotice: options.analysisNotice,
    analyzedWeeks: options.analyzedWeeks,
  };
}

/**
 * Bộ phân tích dự phòng bằng JavaScript sử dụng 100% dữ liệu thực tế từ Firebase.
 * Phát hiện đủ 5 nhóm tín hiệu:
 * 1. Đi trễ nhiều lần
 * 2. Nghỉ học không phép
 * 3. Vi phạm nề nếp lặp lại
 * 4. Điểm thi đua giảm qua nhiều tuần
 * 5. Học sinh có sự tiến bộ
 */
export function analyzeEarlyWarningsLocally(
  input: BuildAnonymizedPayloadInput & {
    className?: string;
    notice?: string;
  }
): EarlyWarningsResponse {
  const payload = buildAnonymizedEarlyWarningPayload(input);
  const { anonymousHistory, codeMap, analyzedWeeks, hasAnyRecordedData } = payload;
  const className = input.className || '9A3';

  if (!input.students || input.students.length === 0) {
    throw new Error('Chưa có danh sách học sinh để phân tích.');
  }

  if (!hasAnyRecordedData || anonymousHistory.length === 0) {
    throw new Error(
      'Chưa có dữ liệu ghi nhận nề nếp thực tế cho tuần đang chọn hoặc các tuần trước.'
    );
  }

  const latestWeek = anonymousHistory[anonymousHistory.length - 1];
  const prevWeek =
    anonymousHistory.length >= 2
      ? anonymousHistory[anonymousHistory.length - 2]
      : null;

  const warnings: EarlyWarningItem[] = [];
  const warningKeys = new Set<string>();

  const pushWarning = (item: EarlyWarningItem) => {
    if (warningKeys.has(item.id)) return;
    warningKeys.add(item.id);
    warnings.push(item);
  };

  let totalLateCount = 0;
  let totalUnexcusedCount = 0;
  let totalRepeatedViolationStudents = 0;
  let totalDecliningStudents = 0;
  let totalImprovingStudents = 0;

  // Đếm tổng lượt vi phạm theo từng tiêu chí ở toàn bộ các tuần phân tích
  const classViolationTotals: Record<string, number> = {};

  // Phân tích từng học sinh dựa trên lịch sử thực tế qua nhiều tuần
  const studentCodes = Object.keys(codeMap);

  for (const code of studentCodes) {
    const student = codeMap[code];
    const timeline = anonymousHistory
      .map((w) => {
        const sc = w.scores.find((s) => s.studentCode === code);
        return sc
          ? {
              weekId: w.weekId,
              weekName: w.weekName,
              ...sc,
            }
          : null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (timeline.length === 0) continue;

    const latest = timeline[timeline.length - 1];
    const previous = timeline.length >= 2 ? timeline[timeline.length - 2] : null;
    const scoreChain = timeline
      .map((t) => `${t.weekName}: ${t.finalScore}đ`)
      .join(' → ');

    // Cộng dồn thống kê vi phạm từng tiêu chí qua các tuần
    const perCriterionTotal: Record<string, number> = {};
    const perCriterionWeeks: Record<string, string[]> = {};
    for (const t of timeline) {
      for (const [k, v] of Object.entries(t.violations)) {
        if (v > 0) {
          perCriterionTotal[k] = (perCriterionTotal[k] || 0) + v;
          perCriterionWeeks[k] = perCriterionWeeks[k] || [];
          perCriterionWeeks[k].push(`${t.weekName} (${v})`);
          classViolationTotals[k] = (classViolationTotals[k] || 0) + v;
        }
      }
    }

    // Dữ liệu trực 15p & trái buổi thực tế
    const lateMorningRecords = (input.morningDuties || []).filter(
      (m) =>
        m.studentId === student.id &&
        m.violationType === 'diTre15p' &&
        anonymousHistory.some((h) => h.weekId === m.weekId)
    );
    const unexcusedAfternoonRecords = (input.afternoonSessions || []).filter(
      (a) =>
        a.studentId === student.id &&
        a.violationType === 'vangKP' &&
        anonymousHistory.some((h) => h.weekId === a.weekId)
    );

    const lateLatest = Number(latest.violations.diTre || 0);
    const lateTotal =
      Number(perCriterionTotal.diTre || 0) + lateMorningRecords.length;
    totalLateCount += lateTotal;

    const nghiKPLatest = Number(latest.violations.nghiKP || 0);
    const nghiKPTotal =
      Number(perCriterionTotal.nghiKP || 0) + unexcusedAfternoonRecords.length;
    totalUnexcusedCount += nghiKPTotal;

    // 1. ĐI TRỄ NHIỀU LẦN
    if (lateLatest >= 2 || lateTotal >= 3) {
      const isHigh = lateLatest >= 3 || lateTotal >= 4;
      const weekDetail = (perCriterionWeeks.diTre || []).join(', ');
      pushWarning({
        id: `warn-${student.id}-late`,
        studentId: student.id,
        studentName: student.name,
        groupId: student.groupId,
        level: isHigh ? 'high' : 'medium',
        category: 'attendance',
        title: `${student.name} đi trễ nhiều lần (${lateTotal} lượt)`,
        description: `Ghi nhận đi trễ ${lateTotal} lượt trong giai đoạn phân tích${
          weekDetail ? ` [${weekDetail}]` : ''
        }${
          lateMorningRecords.length > 0
            ? `, kèm ${lateMorningRecords.length} lượt trễ 15p đầu giờ`
            : ''
        }. Hiện đạt ${latest.finalScore}/100đ (${latest.weekName}).`,
        trendData: `Đi trễ: ${lateTotal} lượt | ${latest.weekName}: ${latest.finalScore}đ`,
        recommendation:
          'Trao đổi riêng để tìm nguyên nhân giờ giấc di chuyển, đồng thời phối hợp phụ huynh nhắc nhở em đến lớp sớm trước giờ truy bài 15 phút.',
        suggestedAction: isHigh ? 'contact_parent' : 'counsel',
      });
    }

    // 2. NGHỈ HỌC KHÔNG PHÉP
    if (nghiKPLatest >= 1 || nghiKPTotal >= 1) {
      const weekDetail = (perCriterionWeeks.nghiKP || []).join(', ');
      pushWarning({
        id: `warn-${student.id}-nghikp`,
        studentId: student.id,
        studentName: student.name,
        groupId: student.groupId,
        level: 'high',
        category: 'attendance',
        title: `${student.name} nghỉ học không phép (${nghiKPTotal} buổi)`,
        description: `Phát sinh nghỉ học không phép ${nghiKPTotal} buổi${
          weekDetail ? ` [${weekDetail}]` : ''
        }${
          unexcusedAfternoonRecords.length > 0
            ? ` (trong đó ${unexcusedAfternoonRecords.length} buổi học trái buổi)`
            : ''
        }. Điểm rèn luyện hiện tại: ${latest.finalScore}/100đ (${latest.classification}).`,
        trendData: `Nghỉ KP: ${nghiKPTotal} buổi | ${latest.weekName}: ${latest.finalScore}đ`,
        recommendation:
          'Liên hệ ngay với phụ huynh để xác minh tình trạng đi học, đảm bảo an toàn và chấn chỉnh kỷ luật chuyên cần.',
        suggestedAction: 'contact_parent',
      });
    }

    // 3. VI PHẠM NỀ NẾP LẶP LẠI (hoặc vi phạm nghiêm trọng)
    const repeatedDetails: Array<{
      key: string;
      name: string;
      total: number;
      weeksCount: number;
      latestCount: number;
      weekBreakdown: string;
    }> = [];

    for (const [key, total] of Object.entries(perCriterionTotal)) {
      if (key === 'diTre' || key === 'nghiKP') continue; // Đã phân tích riêng ở mục 1 & 2
      const weeksCount = (perCriterionWeeks[key] || []).length;
      const latestCount = Number(latest.violations[key] || 0);
      const isRepeated = weeksCount >= 2 || total >= 3 || latestCount >= 2;
      const isSevere = SEVERE_VIOLATION_KEYS.has(key) && total >= 1;

      if (isRepeated || isSevere) {
        repeatedDetails.push({
          key,
          name: getCriterionName(key),
          total,
          weeksCount,
          latestCount,
          weekBreakdown: (perCriterionWeeks[key] || []).join(', '),
        });
      }
    }

    if (repeatedDetails.length > 0) {
      totalRepeatedViolationStudents += 1;
      repeatedDetails.sort((a, b) => b.total - a.total || b.weeksCount - a.weeksCount);
      const primary = repeatedDetails[0];
      const hasSevere = repeatedDetails.some((d) => SEVERE_VIOLATION_KEYS.has(d.key));
      const isHigh =
        hasSevere || primary.weeksCount >= 3 || primary.total >= 4 || latest.finalScore < 75;
      const category = ACADEMIC_VIOLATION_KEYS.has(primary.key)
        ? 'academic'
        : ATTENDANCE_VIOLATION_KEYS.has(primary.key)
        ? 'attendance'
        : 'discipline';

      const summaryList = repeatedDetails
        .slice(0, 3)
        .map((d) => `${d.name}: ${d.total} lượt [${d.weekBreakdown}]`)
        .join('; ');

      pushWarning({
        id: `warn-${student.id}-repeat`,
        studentId: student.id,
        studentName: student.name,
        groupId: student.groupId,
        level: isHigh ? 'high' : 'medium',
        category,
        title: hasSevere
          ? `${student.name} có vi phạm nghiêm trọng / lặp lại`
          : `${student.name} lặp lại lỗi ${primary.name} (${primary.total} lượt)`,
        description: `Ghi nhận vi phạm lặp lại qua ${
          primary.weeksCount
        } tuần: ${summaryList}. Diễn biến điểm: ${scoreChain}.`,
        trendData: `${primary.name}: ${primary.total} lượt (${primary.weeksCount} tuần)`,
        recommendation: isHigh
          ? 'GVCN gặp trực tiếp học sinh để lập cam kết khắc phục và trao đổi với phụ huynh phối hợp giám sát.'
          : 'Nhắc nhở cụ thể trong tiết sinh hoạt lớp và giao nhóm trưởng theo dõi kèm cặp trong tuần tới.',
        suggestedAction: isHigh ? 'contact_parent' : 'assign_mentor',
      });
    }

    // 4. ĐIỂM THI ĐUA GIẢM QUA NHIỀU TUẦN
    if (timeline.length >= 2 && previous) {
      const dropFromPrev = previous.finalScore - latest.finalScore;
      const peak = timeline.reduce(
        (max, curr) => (curr.finalScore > max.finalScore ? curr : max),
        timeline[0]
      );
      const dropFromPeak = peak.finalScore - latest.finalScore;
      const monotonicDown =
        timeline.length >= 3 &&
        timeline[timeline.length - 3].finalScore > previous.finalScore &&
        previous.finalScore > latest.finalScore;

      if (
        dropFromPrev >= 6 ||
        (dropFromPeak >= 8 && latest.finalScore < peak.finalScore) ||
        (monotonicDown && dropFromPeak >= 4)
      ) {
        totalDecliningStudents += 1;
        const effectiveDrop = Math.max(dropFromPrev, dropFromPeak);
        const isHigh =
          effectiveDrop >= 10 || latest.finalScore < 75 || (monotonicDown && effectiveDrop >= 6);

        pushWarning({
          id: `warn-${student.id}-decline`,
          studentId: student.id,
          studentName: student.name,
          groupId: student.groupId,
          level: isHigh ? 'high' : 'medium',
          category: latest.violations.ktbKlbKsb > 0 ? 'academic' : 'discipline',
          title: `${student.name} giảm điểm thi đua (-${effectiveDrop}đ)`,
          description: `Điểm rèn luyện có xu hướng đi xuống qua các tuần (${scoreChain})${
            latest.totalPenalty > 0
              ? `. Riêng ${latest.weekName} bị trừ -${latest.totalPenalty}đ`
              : ''
          }.`,
          trendData: scoreChain,
          recommendation: isHigh
            ? 'Cần trao đổi sớm với phụ huynh và tìm hiểu nguyên nhân khiến em sa sút phong độ trong các tuần gần đây.'
            : 'Theo dõi sát trong tuần tới, động viên em lấy lại phong độ và giảm lỗi bị trừ điểm.',
          suggestedAction: isHigh ? 'contact_parent' : 'counsel',
        });
      }
    }

    // 5. HỌC SINH CÓ SỰ TIẾN BỘ
    if (timeline.length >= 2 && previous) {
      const gainFromPrev = latest.finalScore - previous.finalScore;
      const prevAvg =
        timeline
          .slice(0, -1)
          .reduce((sum, item) => sum + item.finalScore, 0) /
        (timeline.length - 1);
      const gainFromAvg = Math.round((latest.finalScore - prevAvg) * 10) / 10;
      const penaltyReduced = previous.totalPenalty - latest.totalPenalty;

      const clearlyImproved =
        (gainFromPrev >= 4 && latest.finalScore >= 85) ||
        (gainFromAvg >= 5 && latest.finalScore >= 88) ||
        (penaltyReduced >= 4 && latest.totalPenalty <= 2 && latest.finalScore >= 92);

      if (clearlyImproved) {
        totalImprovingStudents += 1;
        pushWarning({
          id: `warn-${student.id}-improve`,
          studentId: student.id,
          studentName: student.name,
          groupId: student.groupId,
          level: 'positive',
          category: 'improvement',
          title: `${student.name} tiến bộ rõ rệt (+${Math.max(
            gainFromPrev,
            Math.round(gainFromAvg)
          )}đ)`,
          description: `Diễn biến tích cực qua các tuần: ${scoreChain}${
            penaltyReduced > 0
              ? `, giảm ${penaltyReduced}đ bị trừ so với ${previous.weekName}`
              : ''
          }${
            latest.totalBonus > 0 ? `, đạt +${latest.totalBonus}đ cộng khen thưởng` : ''
          }.`,
          trendData: scoreChain,
          recommendation:
            'Tuyên dương kịp thời trước lớp trong tiết sinh hoạt tuần để khích lệ em tiếp tục duy trì đà tiến bộ.',
          suggestedAction: 'praise',
        });
      }
    } else if (
      latest.finalScore >= 96 &&
      latest.totalPenalty === 0 &&
      (latest.bonuses.diemTot >= 2 || latest.bonuses.phatBieu >= 3)
    ) {
      totalImprovingStudents += 1;
      pushWarning({
        id: `warn-${student.id}-positive`,
        studentId: student.id,
        studentName: student.name,
        groupId: student.groupId,
        level: 'positive',
        category: 'improvement',
        title: `${student.name} giữ vững phong độ tốt (+${latest.totalBonus}đ)`,
        description: `Đạt ${latest.finalScore}/100đ tại ${latest.weekName}, không có vi phạm và tích cực đạt ${latest.bonuses.diemTot} điểm tốt, ${latest.bonuses.phatBieu} lượt phát biểu.`,
        trendData: `${latest.weekName}: ${latest.finalScore}đ (+${latest.totalBonus}đ)`,
        recommendation:
          'Biểu dương gương mẫu trong giờ sinh hoạt lớp để lan tỏa tinh thần thi đua tới các bạn trong nhóm.',
        suggestedAction: 'praise',
      });
    }
  }

  // Trường hợp học sinh không có tiến bộ so với tuần trước nhưng đang có tuần hiện tại đặc biệt nổi bật
  if (totalImprovingStudents === 0) {
    const topPositive = [...latestWeek.scores]
      .filter((s) => s.totalBonus > 0 && s.totalPenalty === 0 && s.finalScore >= 95)
      .sort((a, b) => b.totalBonus - a.totalBonus || b.finalScore - a.finalScore)
      .slice(0, 3);

    for (const sc of topPositive) {
      const student = codeMap[sc.studentCode];
      if (!student) continue;
      totalImprovingStudents += 1;
      pushWarning({
        id: `warn-${student.id}-top`,
        studentId: student.id,
        studentName: student.name,
        groupId: student.groupId,
        level: 'positive',
        category: 'improvement',
        title: `${student.name} tích cực thi đua (+${sc.totalBonus}đ)`,
        description: `Tại ${latestWeek.weekName}, em đạt ${sc.finalScore}/100đ, không vi phạm và tích cực đóng góp (+${sc.totalBonus}đ thưởng).`,
        trendData: `${latestWeek.weekName}: ${sc.finalScore}đ (+${sc.totalBonus}đ)`,
        recommendation:
          'Tuyên dương trước tập thể lớp để duy trì động lực học tập và nề nếp.',
        suggestedAction: 'praise',
      });
    }
  }

  // Kiểm tra nhóm có dấu hiệu sa sút thực tế
  const groupIds = Array.from(new Set(input.students.map((s) => s.groupId))).sort(
    (a, b) => a - b
  );
  for (const gId of groupIds) {
    const latestGroupScores = latestWeek.scores.filter((s) => s.groupId === gId);
    if (latestGroupScores.length === 0) continue;
    const latestAvg =
      Math.round(
        (latestGroupScores.reduce((sum, s) => sum + s.finalScore, 0) /
          latestGroupScores.length) *
          10
      ) / 10;

    let prevAvg: number | null = null;
    if (prevWeek) {
      const prevGroupScores = prevWeek.scores.filter((s) => s.groupId === gId);
      if (prevGroupScores.length > 0) {
        prevAvg =
          Math.round(
            (prevGroupScores.reduce((sum, s) => sum + s.finalScore, 0) /
              prevGroupScores.length) *
              10
          ) / 10;
      }
    }

    const groupWarnedCount = warnings.filter(
      (w) => w.groupId === gId && (w.level === 'high' || w.level === 'medium')
    ).length;

    const dropped = prevAvg !== null ? Math.round((prevAvg - latestAvg) * 10) / 10 : 0;
    if (dropped >= 4 || (latestAvg < 85 && groupWarnedCount >= 2)) {
      pushWarning({
        id: `warn-group-${gId}`,
        studentId: '',
        studentName: `Nhóm ${gId}`,
        groupId: gId,
        level: 'group',
        category: 'discipline',
        title: `Nhóm ${gId} cần nhắc nhở đôn đốc (TB ${latestAvg}đ)`,
        description:
          prevAvg !== null
            ? `Điểm trung bình Nhóm ${gId} giảm từ ${prevAvg}đ (${prevWeek?.weekName}) xuống ${latestAvg}đ (${latestWeek.weekName}), hiện có ${groupWarnedCount} mục cảnh báo cá nhân.`
            : `Điểm trung bình Nhóm ${gId} đạt ${latestAvg}đ tại ${latestWeek.weekName}, có ${groupWarnedCount} mục cảnh báo cá nhân cần theo dõi.`,
        trendData:
          prevAvg !== null ? `${prevAvg}đ → ${latestAvg}đ` : `TB nhóm: ${latestAvg}đ`,
        recommendation:
          'Làm việc với Nhóm trưởng để rà soát lỗi phổ biến trong nhóm, phân công bạn kèm cặp và theo dõi sát hơn trong tuần tới.',
        suggestedAction: 'assign_mentor',
      });
    }
  }

  // Sắp xếp ưu tiên: Báo động đỏ -> Cần lưu ý -> Nhóm -> Tiến bộ
  // Đồng thời ưu tiên theo mức độ thực tế (nghỉ KP, đi trễ, giảm điểm sâu, lỗi lặp lại nhiều lần)
  const signalWeight = (w: EarlyWarningItem): number => {
    if (w.id.endsWith('-nghikp')) return 100;
    if (w.id.endsWith('-late')) return 80;
    if (w.id.endsWith('-decline')) return 70;
    if (w.id.endsWith('-repeat')) return 60;
    return 50;
  };
  const priorityOrder: Record<EarlyWarningItem['level'], number> = {
    high: 0,
    medium: 1,
    group: 2,
    positive: 3,
  };
  warnings.sort(
    (a, b) =>
      priorityOrder[a.level] - priorityOrder[b.level] ||
      signalWeight(b) - signalWeight(a)
  );

  // Giữ đầy đủ các nhóm tín hiệu chính (ưu tiên tất cả nghỉ KP & đi trễ, giảm điểm và lỗi lặp lại nổi bật)
  const highAndMediumAll = warnings.filter((w) => w.level === 'high' || w.level === 'medium');
  const selectedHM: EarlyWarningItem[] = [];
  const selectedHMIds = new Set<string>();
  const addUnique = (item: EarlyWarningItem) => {
    if (!selectedHMIds.has(item.id)) {
      selectedHMIds.add(item.id);
      selectedHM.push(item);
    }
  };
  // Đảm bảo giữ mọi cảnh báo nghỉ không phép và đi trễ nhiều lần
  highAndMediumAll
    .filter((w) => w.id.endsWith('-nghikp') || w.id.endsWith('-late'))
    .forEach(addUnique);
  // Bổ sung các học sinh giảm điểm qua nhiều tuần (tối đa 6)
  highAndMediumAll
    .filter((w) => w.id.endsWith('-decline'))
    .slice(0, 6)
    .forEach(addUnique);
  // Bổ sung các học sinh lặp lại lỗi nhiều nhất cho đến tối đa 20 mục cảnh báo
  for (const w of highAndMediumAll) {
    if (selectedHM.length >= 20) break;
    addUnique(w);
  }
  selectedHM.sort(
    (a, b) =>
      priorityOrder[a.level] - priorityOrder[b.level] ||
      signalWeight(b) - signalWeight(a)
  );

  const groupWarnings = warnings.filter((w) => w.level === 'group');
  const positiveWarnings = warnings.filter((w) => w.level === 'positive').slice(0, 6);
  const finalWarnings = [...selectedHM, ...groupWarnings, ...positiveWarnings];

  // Xây dựng nhận định tổng quan dựa 100% trên số liệu thật
  const topViolationEntries = Object.entries(classViolationTotals)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);

  const avgLatest =
    latestWeek.scores.length > 0
      ? Math.round(
          (latestWeek.scores.reduce((sum, s) => sum + s.finalScore, 0) /
            latestWeek.scores.length) *
            10
        ) / 10
      : 0;

  const weekRangeText =
    analyzedWeeks.length > 1
      ? `${analyzedWeeks[0]} – ${analyzedWeeks[analyzedWeeks.length - 1]}`
      : analyzedWeeks[0];

  const topViolationText =
    topViolationEntries.length > 0
      ? topViolationEntries
          .map(([k, count]) => `${getCriterionName(k)} (${count} lượt)`)
          .join(', ')
      : 'không có lỗi vi phạm nổi bật';

  const highCount = selectedHM.filter((w) => w.level === 'high').length;
  const mediumCount = selectedHM.filter((w) => w.level === 'medium').length;
  const extraCount = Math.max(0, highAndMediumAll.length - selectedHM.length);

  const overallClassInsight = `Phân tích dữ liệu thực tế lớp ${className} giai đoạn ${weekRangeText} (${input.students.length} HS, điểm TB ${latestWeek.weekName}: ${avgLatest}/100đ). Hệ thống hiển thị ${highCount} cảnh báo mức cao, ${mediumCount} trường hợp cần lưu ý${
    extraCount > 0 ? ` (ưu tiên từ tổng ${highAndMediumAll.length} tín hiệu)` : ''
  } và ${positiveWarnings.length} học sinh tiến bộ/tích cực. Lỗi nổi bật nhất qua các tuần: ${topViolationText}.`;

  const topPriorities: string[] = [];
  if (totalUnexcusedCount > 0) {
    topPriorities.push(`Xác minh và xử lý ${totalUnexcusedCount} lượt nghỉ học không phép`);
  }
  if (totalLateCount >= 2) {
    topPriorities.push(`Chấn chỉnh tình trạng đi trễ (${totalLateCount} lượt ghi nhận)`);
  }
  if (totalDecliningStudents > 0) {
    topPriorities.push(`Hỗ trợ ${totalDecliningStudents} học sinh có điểm thi đua giảm`);
  }
  if (totalRepeatedViolationStudents > 0) {
    topPriorities.push(
      `Theo dõi ${totalRepeatedViolationStudents} học sinh lặp lại lỗi nề nếp`
    );
  }
  if (topPriorities.length === 0) {
    topPriorities.push('Duy trì nề nếp ổn định và biểu dương các cá nhân tích cực');
  }

  return {
    warnings: finalWarnings,
    overallClassInsight,
    topPriorities: topPriorities.slice(0, 4),
    analysisSource: 'fallback',
    analysisNotice:
      input.notice ||
      'Đang sử dụng bộ phân tích dự phòng bằng JavaScript trên dữ liệu thực tế Firebase.',
    analyzedWeeks,
  };
}
