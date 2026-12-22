// The array includes every day through today, including days without study.
export function monthlyPeriods(dailySeconds: readonly number[], monthLength: number) {
  return [1, 8, 15, 22].map(start => {
    const end = start === 22 ? monthLength : start + 6;
    const days = dailySeconds.slice(start - 1, end);
    const seconds = days.reduce((sum, value) => sum + value, 0);
    return {
      start, end, seconds,
      elapsed: days.length,
      averageHours: days.length ? Math.round(seconds / (360 * days.length)) / 10 : null,
    };
  });
}
