import { DEFAULT_PERIODS } from '@funmary/core';
import { describe, expect, it } from 'vitest';
import { periodNow } from './current-period.ts';

describe('periodNow', () => {
	it('授業中なら、その時限を返す', () => {
		expect(periodNow(DEFAULT_PERIODS, '10:30')).toBe(1);
		expect(periodNow(DEFAULT_PERIODS, '13:10')).toBe(3);
	});

	it('時限のあいだの休み時間なら、次の時限を返す', () => {
		expect(periodNow(DEFAULT_PERIODS, '10:35')).toBe(2);
		expect(periodNow(DEFAULT_PERIODS, '12:30')).toBe(3);
	});

	it('1 限より前と、最後の時限より後は null', () => {
		expect(periodNow(DEFAULT_PERIODS, '08:59')).toBeNull();
		expect(periodNow(DEFAULT_PERIODS, '19:41')).toBeNull();
	});
});
