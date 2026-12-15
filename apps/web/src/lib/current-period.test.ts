import { DEFAULT_PERIODS } from '@funmary/core';
import { describe, expect, it } from 'vitest';
import { currentOrNextPeriod } from './current-period.ts';

describe('currentOrNextPeriod', () => {
	it('授業中なら、その時限を返す', () => {
		expect(currentOrNextPeriod(DEFAULT_PERIODS, '10:30')).toBe(1);
		expect(currentOrNextPeriod(DEFAULT_PERIODS, '13:10')).toBe(3);
	});

	it('休み時間と授業の前なら、次の時限を返す', () => {
		expect(currentOrNextPeriod(DEFAULT_PERIODS, '08:00')).toBe(1);
		expect(currentOrNextPeriod(DEFAULT_PERIODS, '12:30')).toBe(3);
	});

	it('最後の時限が終わったあとは、最後の時限を返す', () => {
		expect(currentOrNextPeriod(DEFAULT_PERIODS, '21:00')).toBe(6);
	});
});
