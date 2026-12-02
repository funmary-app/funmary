// 取得元への通信の失敗を、原因を見分けられる 1 行の説明にする。
// ログと取得元の状態に残し、相手の停止なのか、こちらからの接続だけが遮断されたのかを、あとから見分けられるようにする。
// 取得の結果に秘密の値は入らないが、Cookie のヘッダーは残さない。

export type FetchFailureKind =
	| 'dns'
	| 'connect-timeout'
	| 'connection-refused'
	| 'connection-reset'
	| 'tls'
	| 'response-timeout'
	| 'forbidden'
	| 'rate-limited'
	| 'unavailable'
	| 'http-error'
	| 'unknown';

export interface FetchFailure {
	readonly kind: FetchFailureKind;
	/** 種類の説明と原因をつないだ 1 行 */
	readonly message: string;
	/** 403 や 429 など、こちらからの接続を拒まれている疑いがある */
	readonly blocked: boolean;
	/** 相手が Retry-After で指定した、次に試してよい時刻 */
	readonly retryAfter: Date | null;
}

/** Retry-After をこれより先まで信じない (ヘッダーの誤りで、取得が何日も止まらないように) */
const MAX_RETRY_AFTER_MS = 24 * 60 * 60 * 1000;
/** 原因の連鎖をたどる深さの上限 (cause が自分を指す例外でも止まるように) */
const MAX_CAUSE_DEPTH = 5;
/** 失敗の理由を見分ける手がかりになる応答のヘッダー */
const CLUE_HEADERS = ['Server', 'Retry-After', 'Content-Type'] as const;

function summaryOf(kind: FetchFailureKind, status?: number): string {
	switch (kind) {
		case 'dns':
			return '名前解決できませんでした (DNS)';
		case 'connect-timeout':
			return '接続がタイムアウトしました (相手の停止か、遮断の可能性)';
		case 'connection-refused':
			return '接続を拒否されました';
		case 'connection-reset':
			return '接続を途中で切られました';
		case 'tls':
			return 'TLS の接続に失敗しました';
		case 'response-timeout':
			return '応答がタイムアウトしました';
		case 'forbidden':
			return 'HTTP 403 で拒否されました (遮断の可能性)';
		case 'rate-limited':
			return 'HTTP 429 で回数を制限されました (遮断の可能性)';
		case 'unavailable':
			return 'HTTP 503 で一時的に使えません (メンテナンスの可能性)';
		case 'http-error':
			return `HTTP ${status} が返りました`;
		case 'unknown':
			return '取得できませんでした';
	}
}

function kindOfCode(code: string): FetchFailureKind | null {
	if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') return 'dns';
	if (code === 'UND_ERR_CONNECT_TIMEOUT' || code === 'ETIMEDOUT') return 'connect-timeout';
	if (code === 'ECONNREFUSED') return 'connection-refused';
	if (code === 'ECONNRESET' || code === 'UND_ERR_SOCKET' || code === 'EPIPE') {
		return 'connection-reset';
	}
	if (code === 'UND_ERR_HEADERS_TIMEOUT' || code === 'UND_ERR_BODY_TIMEOUT') {
		return 'response-timeout';
	}
	if (/CERT|^ERR_TLS_|^ERR_SSL_/.test(code)) return 'tls';
	return null;
}

/** 例外と、その cause を外側から順に並べる */
function causeChain(error: unknown): unknown[] {
	const chain: unknown[] = [];
	let current: unknown = error;
	while (current !== undefined && chain.length < MAX_CAUSE_DEPTH) {
		chain.push(current);
		current = current instanceof Error ? current.cause : undefined;
	}
	return chain;
}

const codeOf = (error: unknown): string | null => {
	if (!(error instanceof Error) || !('code' in error)) return null;
	return typeof error.code === 'string' ? error.code : null;
};

function describeOne(error: unknown): string {
	if (!(error instanceof Error)) return String(error);
	const code = codeOf(error);
	return `${error.name}${code ? ` [${code}]` : ''}: ${error.message}`;
}

/**
 * fetch が投げた例外を、失敗の種類と原因の連鎖にする。
 * Node.js の fetch は、どの失敗も TypeError('fetch failed') で包み、本当の原因を cause に入れる。
 *
 * @example
 * try { await fetch(url) } catch (error) { log.error(describeThrownFailure(error).message) }
 * // 接続がタイムアウトしました (...): TypeError: fetch failed ← ConnectTimeoutError [UND_ERR_CONNECT_TIMEOUT]: ...
 */
export function describeThrownFailure(error: unknown): FetchFailure {
	const chain = causeChain(error);
	const isTimeoutAbort = chain.some((e) => e instanceof Error && e.name === 'TimeoutError');
	// 内側の原因ほど具体的なので、内側から見分ける
	const kind =
		chain
			.map(codeOf)
			.reverse()
			.map((code) => (code ? kindOfCode(code) : null))
			.find((found) => found !== null) ?? (isTimeoutAbort ? 'response-timeout' : 'unknown');
	return {
		kind,
		message: `${summaryOf(kind)}: ${chain.map(describeOne).join(' ← ')}`,
		blocked: false,
		retryAfter: null,
	};
}

function parseRetryAfter(value: string | null, now: Date): Date | null {
	if (value === null) return null;
	const trimmed = value.trim();
	const at = /^\d+$/.test(trimmed) ? now.getTime() + Number(trimmed) * 1000 : Date.parse(trimmed);
	if (Number.isNaN(at) || at <= now.getTime()) return null;
	return new Date(Math.min(at, now.getTime() + MAX_RETRY_AFTER_MS));
}

/**
 * 成功しなかった応答を、失敗の種類と、見分ける手がかりのヘッダーにする。本文は読まない。
 *
 * @example
 * if (!response.ok) return { kind: 'failed', failure: describeResponseFailure(response, now) };
 */
export function describeResponseFailure(response: Response, now: Date): FetchFailure {
	const { status } = response;
	const kind: FetchFailureKind =
		status === 403
			? 'forbidden'
			: status === 429
				? 'rate-limited'
				: status === 503
					? 'unavailable'
					: 'http-error';
	const clues = CLUE_HEADERS.flatMap((name) => {
		const value = response.headers.get(name);
		return value === null ? [] : [`${name}: ${value}`];
	});
	return {
		kind,
		message: `${summaryOf(kind, status)}${clues.length > 0 ? ` (${clues.join(', ')})` : ''}`,
		blocked: kind === 'forbidden' || kind === 'rate-limited',
		retryAfter: parseRetryAfter(response.headers.get('Retry-After'), now),
	};
}
