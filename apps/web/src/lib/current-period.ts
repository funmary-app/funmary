import type { Period } from '@funmary/core';

/**
 * time ("HH:MM") に授業中の時限の番号。時限のあいだの休み時間なら、次の時限を返す。
 * 最初の時限より前と、最後の時限より後は null。periods は時刻の順に並んでいること。
 *
 * @example
 * periodNow(DEFAULT_PERIODS, '12:30') // => 3 (昼休みは 3 限の前)
 * periodNow(DEFAULT_PERIODS, '20:00') // => null
 */
export function periodNow(periods: readonly Period[], time: string): number | null {
	if (time < periods[0].start) return null;
	return periods.find((period) => time <= period.end)?.number ?? null;
}
