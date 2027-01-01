/** メールの送受信で使えるアドレスの長さの上限 (RFC 5321) */
const MAX_LENGTH = 254;

/**
 * メールアドレスの形をしているか。実在するかは確かめない
 *
 * @example
 * isEmailAddress('a@example.com') // => true
 * isEmailAddress('a@example') // => false
 */
export function isEmailAddress(value: string): boolean {
	// ドメインの区切りごとの文字から点を除く。除かないと、点の続く入力で、一致の試し直しが入力の長さの 2 乗で増える
	return value.length <= MAX_LENGTH && /^[^@\s]+@[^@\s.]+(?:\.[^@\s.]+)+$/.test(value);
}
