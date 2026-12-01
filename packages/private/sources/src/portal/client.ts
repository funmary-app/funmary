// 学生ポータルにログインして、休講などの一覧 (Pt/CSLecture) の HTML を取得する。
// 外部への通信なので、定期処理からだけ呼ぶ。1 回で行うのは、ログイン画面の取得、ログインの POST、一覧の取得だけ。
// ログインの POST は再試行しない (パスワードが違うときに、繰り返してロックされないようにするため)。
// 通信 (fetch) は差し替えられる。通信の共通の決まりは http.ts にある。
import { describeResponseFailure, describeThrownFailure } from '../net/failure.ts';
import {
	createPortalSession,
	PORTAL_ORIGIN,
	PortalError,
	readHtml,
	type PortalFetch,
} from './http.ts';
import { buildLoginBody, parseLoginForm } from './login-form.ts';
import { portalAttemptAllowed } from './throttle.ts';

export interface FetchPortalDeps {
	readonly fetch: PortalFetch;
	readonly credentials: { readonly userId: string; readonly password: string };
	/** 前回ポータルに接続を試みた時刻 (成功でも失敗でも)。60 分たつまでは接続しない */
	readonly lastAttemptAt: Date | null;
	readonly now: Date;
	/** リクエストごとの HTTP の状態とかかった時間を、1 行ずつ受け取る */
	readonly trace?: (line: string) => void;
}

export type FetchPortalResult =
	| { readonly kind: 'ok'; readonly html: string }
	/** 前回の試みから、下限の時間がたっていない。retryAt 以降に試す */
	| { readonly kind: 'throttled'; readonly retryAt: Date }
	/** ID かパスワードが違う、またはセッションが切れた */
	| { readonly kind: 'login-failed'; readonly message: string }
	/** ログイン画面の形が、読めるものと変わった */
	| { readonly kind: 'structure-changed'; readonly message: string }
	| {
			readonly kind: 'failed';
			readonly message: string;
			/** 403 や 429 で、こちらからの接続を拒まれている疑いがある */
			readonly blocked: boolean;
			/** ポータルが Retry-After で指定した、次に試してよい時刻 */
			readonly retryAfter: Date | null;
	  };

export async function fetchPortalPage(deps: FetchPortalDeps): Promise<FetchPortalResult> {
	const decision = portalAttemptAllowed(deps.lastAttemptAt, deps.now);
	if (!decision.allowed) return { kind: 'throttled', retryAt: decision.retryAt };

	const session = createPortalSession(deps.fetch, deps.trace);
	const failedResponse = (page: string, response: Response): FetchPortalResult => {
		const failure = describeResponseFailure(response, deps.now);
		return {
			kind: 'failed',
			message: `${page}を取得できませんでした: ${failure.message}`,
			blocked: failure.blocked,
			retryAfter: failure.retryAfter,
		};
	};
	try {
		const loginPage = await session.request(`${PORTAL_ORIGIN}/Login`);
		if (!loginPage.ok) return failedResponse('ログイン画面', loginPage);
		const parsed = parseLoginForm(await readHtml(loginPage));
		if (parsed.kind === 'invalid') {
			return {
				kind: 'structure-changed',
				message: `ログイン画面の形が変わりました: ${parsed.reason}`,
			};
		}

		const posted = await session.request(`${PORTAL_ORIGIN}/Login`, {
			method: 'POST',
			body: buildLoginBody(parsed.form, deps.credentials),
			follow: false,
		});
		// ログインに成功すると、ログイン後の画面への 302 が返る。ログイン画面がそのまま返れば、失敗している
		if (posted.status < 300 || posted.status >= 400) {
			return { kind: 'login-failed', message: 'ログインできませんでした (ID かパスワードの誤り)' };
		}

		const lecture = await session.request(`${PORTAL_ORIGIN}/Pt/CSLecture`);
		if (!lecture.ok) return failedResponse('休講一覧', lecture);
		const html = await readHtml(lecture);
		if (parseLoginForm(html).kind === 'ok') {
			return { kind: 'login-failed', message: 'ログインのあと、ログイン画面に戻されました' };
		}
		return { kind: 'ok', html };
	} catch (error) {
		const reason =
			error instanceof PortalError ? error.message : describeThrownFailure(error).message;
		return {
			kind: 'failed',
			message: `ポータルから取得できませんでした: ${reason}`,
			blocked: false,
			retryAfter: null,
		};
	}
}
