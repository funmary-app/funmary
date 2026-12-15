import type { Period } from '@funmary/core';

/**
 * time ("HH:MM") に授業中の時限、休み時間や授業の前なら次の時限の番号。
 * 最後の時限が終わったあとは、最後の時限を返す。periods は時刻の順に並んでいること。
 */
export function currentOrNextPeriod(periods: readonly Period[], time: string): number {
	return (periods.find((period) => time <= period.end) ?? periods.at(-1)!).number;
}
