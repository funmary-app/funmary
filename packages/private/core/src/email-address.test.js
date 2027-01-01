import { describe, expect, it } from 'vitest';
import { isEmailAddress } from './email-address.ts';

describe('isEmailAddress', () => {
	it.each(['a@example.com', 'first.last+tag@sub.example.ac.jp'])(
		'メールアドレスの形なら true (%s)',
		(value) => {
			expect(isEmailAddress(value)).toBe(true);
		},
	);

	it.each([
		['空', ''],
		['@ がない', 'example.com'],
		['@ の前がない', '@example.com'],
		['@ が 2 つある', 'a@b@example.com'],
		['空白がある', 'a b@example.com'],
		['ドメインに点がない', 'a@example'],
		['ドメインの点が続く', 'a@example..com'],
		['ドメインが点で終わる', 'a@example.com.'],
	])('%sなら false', (_reason, value) => {
		expect(isEmailAddress(value)).toBe(false);
	});

	it('254 文字までを受け付け、255 文字からは false', () => {
		const domain = '@example.com';
		const emailOfLength = (length) => 'a'.repeat(length - domain.length) + domain;
		expect(isEmailAddress(emailOfLength(254))).toBe(true);
		expect(isEmailAddress(emailOfLength(255))).toBe(false);
	});
});
