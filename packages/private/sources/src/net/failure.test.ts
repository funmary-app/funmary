import { describe, expect, it } from 'vitest';
import { describeResponseFailure, describeThrownFailure } from './failure.ts';

const NOW = new Date('2026-12-01T00:00:00Z');

/** Node.js の fetch (undici) が投げる形。外側は TypeError('fetch failed') で、原因は cause に入る */
const fetchFailed = (cause: Error) => new TypeError('fetch failed', { cause });
const codedError = (name: string, code: string, message: string) =>
	Object.assign(new Error(message), { name, code });

describe('describeThrownFailure', () => {
	it('接続のタイムアウトを見分け、原因の連鎖を code と接続先ごと残す', () => {
		const failure = describeThrownFailure(
			fetchFailed(
				codedError(
					'ConnectTimeoutError',
					'UND_ERR_CONNECT_TIMEOUT',
					'Connect Timeout Error (attempted addresses: 192.0.2.1:443, 192.0.2.2:443, timeout: 10000ms)',
				),
			),
		);
		expect(failure).toEqual({
			kind: 'connect-timeout',
			message:
				'接続がタイムアウトしました (相手の停止か、遮断の可能性): TypeError: fetch failed ← ConnectTimeoutError [UND_ERR_CONNECT_TIMEOUT]: Connect Timeout Error (attempted addresses: 192.0.2.1:443, 192.0.2.2:443, timeout: 10000ms)',
			blocked: false,
			retryAfter: null,
		});
	});

	it('名前解決の失敗、接続の拒否、接続の切断を見分ける', () => {
		const kindOf = (code: string) =>
			describeThrownFailure(fetchFailed(codedError('Error', code, `x ${code}`))).kind;
		expect(kindOf('ENOTFOUND')).toBe('dns');
		expect(kindOf('EAI_AGAIN')).toBe('dns');
		expect(kindOf('ECONNREFUSED')).toBe('connection-refused');
		expect(kindOf('ECONNRESET')).toBe('connection-reset');
		expect(kindOf('UND_ERR_SOCKET')).toBe('connection-reset');
		expect(kindOf('CERT_HAS_EXPIRED')).toBe('tls');
	});

	it('AbortSignal.timeout による中断は、応答のタイムアウトにする', () => {
		const failure = describeThrownFailure(
			new DOMException('The operation was aborted due to timeout', 'TimeoutError'),
		);
		expect(failure.kind).toBe('response-timeout');
		expect(failure.message).toBe(
			'応答がタイムアウトしました: TimeoutError: The operation was aborted due to timeout',
		);
	});

	it('見分けられない例外は、内容だけを残す', () => {
		expect(describeThrownFailure('壊れた')).toEqual({
			kind: 'unknown',
			message: '取得できませんでした: 壊れた',
			blocked: false,
			retryAfter: null,
		});
	});
});

describe('describeResponseFailure', () => {
	it('403 は遮断の疑いにし、原因を見分ける手がかりのヘッダーだけを残す', () => {
		const failure = describeResponseFailure(
			new Response('denied', {
				status: 403,
				headers: [
					['Server', 'awselb/2.0'],
					['Content-Type', 'text/html'],
					['Set-Cookie', 'session=abc'],
				],
			}),
			NOW,
		);
		expect(failure).toEqual({
			kind: 'forbidden',
			message:
				'HTTP 403 で拒否されました (遮断の可能性) (Server: awselb/2.0, Content-Type: text/html)',
			blocked: true,
			retryAfter: null,
		});
	});

	it('429 は遮断の疑いにし、Retry-After の秒数から次に試してよい時刻を出す', () => {
		const failure = describeResponseFailure(
			new Response(null, { status: 429, headers: { 'Retry-After': '120' } }),
			NOW,
		);
		expect(failure.kind).toBe('rate-limited');
		expect(failure.blocked).toBe(true);
		expect(failure.retryAfter).toEqual(new Date('2026-12-01T00:02:00Z'));
	});

	it('503 の Retry-After の日時を読む。遮断の疑いにはしない', () => {
		const failure = describeResponseFailure(
			new Response(null, {
				status: 503,
				headers: { 'Retry-After': 'Tue, 01 Dec 2026 03:00:00 GMT' },
			}),
			NOW,
		);
		expect(failure.kind).toBe('unavailable');
		expect(failure.blocked).toBe(false);
		expect(failure.retryAfter).toEqual(new Date('2026-12-01T03:00:00Z'));
	});

	it('Retry-After が読めない、過去、24 時間より先のときは、読めない値と 24 時間後に丸める', () => {
		const retryAfterOf = (value: string) =>
			describeResponseFailure(
				new Response(null, { status: 503, headers: { 'Retry-After': value } }),
				NOW,
			).retryAfter;
		expect(retryAfterOf('soon')).toBeNull();
		expect(retryAfterOf('Mon, 30 Nov 2026 00:00:00 GMT')).toBeNull();
		expect(retryAfterOf(String(7 * 24 * 60 * 60))).toEqual(new Date('2026-12-02T00:00:00Z'));
	});

	it('そのほかの状態は、番号だけを伝える', () => {
		expect(describeResponseFailure(new Response(null, { status: 500 }), NOW)).toEqual({
			kind: 'http-error',
			message: 'HTTP 500 が返りました',
			blocked: false,
			retryAfter: null,
		});
	});
});
