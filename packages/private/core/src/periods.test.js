import { describe, expect, it } from 'vitest';
import { DEFAULT_PERIODS, findPeriod } from './periods.ts';

describe('findPeriod', () => {
	it('番号に対応する時限を返す', () => {
		expect(findPeriod(3)).toEqual({ number: 3, start: '13:10', end: '14:40' });
	});

	it('存在しない番号なら undefined を返す', () => {
		expect(findPeriod(0)).toBeUndefined();
		expect(findPeriod(7)).toBeUndefined();
	});

	it('渡した時限の一覧から探す', () => {
		const custom = [{ number: 1, start: '08:50', end: '10:20' }];
		expect(findPeriod(1, custom)).toEqual(custom[0]);
	});
});

describe('DEFAULT_PERIODS', () => {
	it('時限は 1 から順に並び、前の時限が終わってから次が始まる', () => {
		expect(DEFAULT_PERIODS.map((period) => period.number)).toEqual(
			DEFAULT_PERIODS.map((_, index) => index + 1),
		);
		const times = DEFAULT_PERIODS.flatMap((period) => [period.start, period.end]);
		expect(times).toEqual([...new Set(times)].toSorted());
	});
});
