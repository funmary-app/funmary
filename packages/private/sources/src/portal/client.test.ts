import { readFileSync } from 'node:fs';
import desktopUserAgents from 'top-user-agents/desktop';
import { describe, expect, it } from 'vitest';
import { fetchPortalPage } from './client.ts';
import type { PortalFetch } from './http.ts';

const loginHtml = readFileSync(new URL('./fixtures/login.html', import.meta.url), 'utf8');
const lectureHtml = readFileSync(new URL('./fixtures/all-kinds.html', import.meta.url), 'utf8');

const NOW = new Date('2026-10-01T00:00:00Z');
const CREDENTIALS = { userId: 'u1', password: 'secret-pw' };

interface Call {
	readonly method: string;
	readonly url: string;
	readonly cookie: string | null;
	readonly body: string | null;
	readonly userAgent: string | null;
	readonly redirect: string | undefined;
	readonly headers: Headers;
}

const html = (body: string, init: ResponseInit = {}) =>
	new Response(body, {
		...init,
		headers: { 'Content-Type': 'text/html; charset=utf-8', ...init.headers },
	});

/** ポータルの代わり。ログインの POST が正しければ、Cookie を渡して 302 で返し、その Cookie があれば一覧を返す */
function fakePortal(
	options: { loginOk?: boolean; lecture?: (cookie: string | null) => Response } = {},
) {
	const calls: Call[] = [];
	const fetch: PortalFetch = (url, init) => {
		const headers = new Headers(init?.headers);
		const call: Call = {
			method: init?.method ?? 'GET',
			url,
			cookie: headers.get('Cookie'),
			body: typeof init?.body === 'string' ? init.body : null,
			userAgent: headers.get('User-Agent'),
			redirect: init?.redirect,
			headers,
		};
		calls.push(call);
		const path = new URL(url).pathname;
		if (path === '/Login' && call.method === 'GET') {
			return Promise.resolve(
				html(loginHtml, { headers: { 'Set-Cookie': 'ASP.NET_SessionId=anon; path=/; HttpOnly' } }),
			);
		}
		if (path === '/Login' && call.method === 'POST') {
			if (options.loginOk === false) return Promise.resolve(html(loginHtml));
			return Promise.resolve(
				new Response(null, {
					status: 302,
					headers: [
						['Location', '/Pt/Home'],
						['Set-Cookie', '.ASPXAUTH=authed; path=/; HttpOnly'],
					],
				}),
			);
		}
		if (path === '/Pt/Home') return Promise.resolve(html('<html><body>ホーム</body></html>'));
		if (path === '/Pt/CSLecture') {
			if (options.lecture) return Promise.resolve(options.lecture(call.cookie));
			return Promise.resolve(
				call.cookie?.includes('.ASPXAUTH=authed') ? html(lectureHtml) : html(loginHtml),
			);
		}
		return Promise.resolve(new Response('not found', { status: 404 }));
	};
	return { fetch, calls };
}

describe('ポータルの一覧の取得', () => {
	it('ログインして、同じ Cookie で一覧を取得する', async () => {
		const portal = fakePortal();
		const result = await fetchPortalPage({
			fetch: portal.fetch,
			credentials: CREDENTIALS,
			lastAttemptAt: null,
			now: NOW,
		});
		expect(result).toMatchObject({ kind: 'ok', html: lectureHtml });
		expect(portal.calls.map((c) => `${c.method} ${new URL(c.url).pathname}`)).toEqual([
			'GET /Login',
			'POST /Login',
			'GET /Pt/CSLecture',
		]);
		// ログインの POST には、最初の応答の Cookie を付け、一覧には、ログイン後の Cookie を付ける
		expect(portal.calls[1]!.cookie).toContain('ASP.NET_SessionId=anon');
		expect(portal.calls[2]!.cookie).toContain('.ASPXAUTH=authed');
		const body = new URLSearchParams(portal.calls[1]!.body!);
		expect(body.get('ctl00$MainContent$LoginId')).toBe('u1');
		expect(body.get('ctl00$MainContent$TargetYearList')).toBe('2026');
		expect(body.get('__VIEWSTATE')).toBe('dummy-viewstate+/=');
	});

	it('リダイレクトは自分でたどり、通信はポータルのホストだけに向ける', async () => {
		const portal = fakePortal();
		await fetchPortalPage({
			fetch: portal.fetch,
			credentials: CREDENTIALS,
			lastAttemptAt: null,
			now: NOW,
		});
		expect(portal.calls.every((c) => c.redirect === 'manual')).toBe(true);
		expect(portal.calls.every((c) => new URL(c.url).host === 'students.fun.ac.jp')).toBe(true);
	});

	it('User-Agent は、一般的なブラウザのものにする', async () => {
		const portal = fakePortal();
		await fetchPortalPage({
			fetch: portal.fetch,
			credentials: CREDENTIALS,
			lastAttemptAt: null,
			now: NOW,
		});
		expect(portal.calls[0]!.userAgent).toBe(desktopUserAgents[0]);
		expect(portal.calls[0]!.userAgent).toMatch(/^Mozilla\/5\.0 .*Chrome\//);
	});

	it('ブラウザが画面を開くときと同じ組のヘッダーを送り、ログインの送信には Origin と Referer を付ける', async () => {
		const portal = fakePortal();
		await fetchPortalPage({
			fetch: portal.fetch,
			credentials: CREDENTIALS,
			lastAttemptAt: null,
			now: NOW,
		});
		const [first, login, lecture] = portal.calls.map((c) => c.headers);
		expect(first!.get('Accept')).toMatch(/^text\/html,application\/xhtml\+xml,/);
		expect(first!.get('Accept-Language')).toMatch(/^ja\b/);
		expect(first!.get('Sec-Fetch-Mode')).toBe('navigate');
		expect(first!.get('Sec-Fetch-Site')).toBe('none');
		expect(first!.get('Referer')).toBeNull();
		expect(login!.get('Origin')).toBe('https://students.fun.ac.jp');
		expect(login!.get('Referer')).toBe('https://students.fun.ac.jp/Login');
		expect(login!.get('Sec-Fetch-Site')).toBe('same-origin');
		expect(lecture!.get('Origin')).toBeNull();
	});

	it('各段階の HTTP の状態とかかった時間を、trace に 1 行ずつ渡す', async () => {
		const portal = fakePortal();
		const trace: string[] = [];
		await fetchPortalPage({
			fetch: portal.fetch,
			credentials: CREDENTIALS,
			lastAttemptAt: null,
			now: NOW,
			trace: (line) => trace.push(line),
		});
		expect(trace.map((line) => line.replace(/\d+ ms/, 'N ms'))).toEqual([
			'GET /Login → 200 (N ms)',
			'POST /Login → 302 (N ms)',
			'GET /Pt/CSLecture → 200 (N ms)',
		]);
	});

	it('接続できないときは、失敗の種類と原因を返し、trace にも残す', async () => {
		const cause = Object.assign(
			new Error('Connect Timeout Error (attempted addresses: 192.0.2.1:443, timeout: 10000ms)'),
			{ name: 'ConnectTimeoutError', code: 'UND_ERR_CONNECT_TIMEOUT' },
		);
		const trace: string[] = [];
		const result = await fetchPortalPage({
			fetch: () => Promise.reject(new TypeError('fetch failed', { cause })),
			credentials: CREDENTIALS,
			lastAttemptAt: null,
			now: NOW,
			trace: (line) => trace.push(line),
		});
		expect(result).toEqual({
			kind: 'failed',
			message:
				'ポータルから取得できませんでした: 接続がタイムアウトしました (相手の停止か、遮断の可能性): TypeError: fetch failed ← ConnectTimeoutError [UND_ERR_CONNECT_TIMEOUT]: Connect Timeout Error (attempted addresses: 192.0.2.1:443, timeout: 10000ms)',
			blocked: false,
			retryAfter: null,
		});
		expect(trace).toHaveLength(1);
		expect(trace[0]).toMatch(/^GET \/Login → 失敗 \(\d+ ms\)$/);
	});

	it('403 は遮断の疑いとして返し、Retry-After の時刻を伝える', async () => {
		const result = await fetchPortalPage({
			fetch: () =>
				Promise.resolve(
					new Response('denied', {
						status: 403,
						headers: { Server: 'awselb/2.0', 'Retry-After': '3600' },
					}),
				),
			credentials: CREDENTIALS,
			lastAttemptAt: null,
			now: NOW,
		});
		expect(result).toEqual({
			kind: 'failed',
			message:
				'ログイン画面を取得できませんでした: HTTP 403 で拒否されました (遮断の可能性) (Server: awselb/2.0, Retry-After: 3600, Content-Type: text/plain;charset=UTF-8)',
			blocked: true,
			retryAfter: new Date('2026-10-01T01:00:00Z'),
		});
	});

	it('前回の試みから 60 分たっていなければ、通信せずに断る', async () => {
		const portal = fakePortal();
		const result = await fetchPortalPage({
			fetch: portal.fetch,
			credentials: CREDENTIALS,
			lastAttemptAt: new Date(NOW.getTime() - 59 * 60 * 1000),
			now: NOW,
		});
		expect(result.kind).toBe('throttled');
		expect(portal.calls).toHaveLength(0);
	});

	it('ログインに失敗したら (ログイン画面に戻されたら)、失敗として返し、再試行しない', async () => {
		const portal = fakePortal({ loginOk: false });
		const result = await fetchPortalPage({
			fetch: portal.fetch,
			credentials: CREDENTIALS,
			lastAttemptAt: null,
			now: NOW,
		});
		expect(result).toMatchObject({ kind: 'login-failed' });
		expect(portal.calls.filter((c) => c.method === 'POST')).toHaveLength(1);
	});

	it('失敗の説明に、パスワードを載せない', async () => {
		const portal = fakePortal({ loginOk: false });
		const result = await fetchPortalPage({
			fetch: portal.fetch,
			credentials: CREDENTIALS,
			lastAttemptAt: null,
			now: NOW,
		});
		expect(JSON.stringify(result)).not.toContain('secret-pw');
	});

	it('一覧がログイン画面だったら、セッション切れとして失敗にする', async () => {
		const portal = fakePortal({ lecture: () => html(loginHtml) });
		const result = await fetchPortalPage({
			fetch: portal.fetch,
			credentials: CREDENTIALS,
			lastAttemptAt: null,
			now: NOW,
		});
		expect(result.kind).toBe('login-failed');
	});

	it('ログイン画面の構造が変わっていたら、ログインを試みずに知らせる', async () => {
		const calls: string[] = [];
		const result = await fetchPortalPage({
			fetch: (url, init) => {
				calls.push(`${init?.method ?? 'GET'} ${url}`);
				return Promise.resolve(html('<html><body>メンテナンス中</body></html>'));
			},
			credentials: CREDENTIALS,
			lastAttemptAt: null,
			now: NOW,
		});
		expect(result.kind).toBe('structure-changed');
		expect(calls).toHaveLength(1);
	});

	it('HTML でない応答は捨てる', async () => {
		const result = await fetchPortalPage({
			fetch: () =>
				Promise.resolve(new Response('{}', { headers: { 'Content-Type': 'application/json' } })),
			credentials: CREDENTIALS,
			lastAttemptAt: null,
			now: NOW,
		});
		expect(result.kind).toBe('failed');
	});

	it('5 MB を超える応答は、読むのをやめる', async () => {
		const big = 'a'.repeat(5 * 1024 * 1024 + 1);
		const result = await fetchPortalPage({
			fetch: () => Promise.resolve(html(big)),
			credentials: CREDENTIALS,
			lastAttemptAt: null,
			now: NOW,
		});
		expect(result.kind).toBe('failed');
	});

	it('別のホストへのリダイレクトには、従わない', async () => {
		const result = await fetchPortalPage({
			fetch: () =>
				Promise.resolve(
					new Response(null, { status: 302, headers: { Location: 'https://evil.example/' } }),
				),
			credentials: CREDENTIALS,
			lastAttemptAt: null,
			now: NOW,
		});
		expect(result.kind).toBe('failed');
	});
});
