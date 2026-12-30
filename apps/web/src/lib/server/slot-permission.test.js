import { describe, expect, it } from 'vitest';
import {
	readSlotSharingMode,
	saveSlotSharingMode,
	SLOT_SHARING_MODE_KEY,
} from './slot-permission.ts';

function fakeSettings(initial = null) {
	let value = initial;
	return {
		get: (key) => (key === SLOT_SHARING_MODE_KEY ? value : null),
		set: (key, v) => {
			if (key === SLOT_SHARING_MODE_KEY) value = v;
		},
	};
}

describe('readSlotSharingMode', () => {
	it('保存していなければ open', () => {
		expect(readSlotSharingMode(fakeSettings())).toBe('open');
	});

	it('壊れた値なら open', () => {
		expect(readSlotSharingMode(fakeSettings('unknown'))).toBe('open');
		expect(readSlotSharingMode(fakeSettings({ mode: 'moderated' }))).toBe('open');
	});

	it('保存した値をそのまま返す', () => {
		const settings = fakeSettings();
		const now = new Date('2026-10-01T00:00:00Z');
		for (const mode of ['open', 'moderated', 'closed']) {
			saveSlotSharingMode(settings, mode, now);
			expect(readSlotSharingMode(settings)).toBe(mode);
		}
	});
});
