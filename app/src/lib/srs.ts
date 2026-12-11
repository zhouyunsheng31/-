// 艾宾浩斯遗忘曲线：学习后第 1、2、4、7、15、30 天复习
export const EBBINGHAUS_DAYS = [1, 2, 4, 7, 15, 30] as const;

export function isDateStr(s: unknown): s is string {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);
}

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function diffDays(a: string, b: string): number {
  const pa = a.split("-").map(Number);
  const pb = b.split("-").map(Number);
  return Math.round(
    (Date.UTC(pa[0], pa[1] - 1, pa[2]) - Date.UTC(pb[0], pb[1] - 1, pb[2])) /
      86400000,
  );
}

export function buildSchedule(studyDate: string) {
  return EBBINGHAUS_DAYS.map((d, i) => ({
    round: i + 1,
    scheduledDate: addDays(studyDate, d),
  }));
}
