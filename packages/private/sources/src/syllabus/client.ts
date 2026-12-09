// 公開シラバスから、その年度の全科目を集める。ログインは要らない。
// 流れ: 検索画面を開く → 年度を指定して検索 → ページ送りで一覧を集める → 必要な科目だけ詳細を取る。
// ページ送りは ASP.NET の __doPostBack なので、前のページの hidden の値を送って次のページを頼む。
// 外への通信なので、定期処理からだけ呼ぶ。リクエストの間には待ちを入れ、大学のサーバーに負荷をかけない。
import {
	describeResponseFailure,
	describeThrownFailure,
	type FetchFailure,
} from '../net/failure.ts';
import {
	createPortalSession,
	PORTAL_ORIGIN,
	PortalError,
	readHtml,
	type PortalFetch,
} from '../portal/http.ts';
import { parseSyllabusDetail, type SyllabusDetail } from './detail.ts';
import {
	parseSearchForm,
	parseSyllabusList,
	type SearchForm,
	type SyllabusListRow,
} from './list.ts';

const LIST_URL = `${PORTAL_ORIGIN}/Lesson/SyllabusList?module=2`;
const GRID_TARGET = 'ctl00$MainContent$GridView';
/** リクエストとリクエストの間に空ける、最短の時間 */
const DEFAULT_INTERVAL_MS = 2000;
/** 暴走を止める上限 (2026 年度は 341 件、18 ページ) */
const MAX_PAGES = 100;
const MAX_ENTRIES = 5000;
/** 集めた件数が、検索結果の件数のこの割合に満たなければ、失敗とみなす */
const MIN_COLLECTED_RATIO = 0.9;
/** 読めなかった科目を、ログと知らせに残す上限の件数 */
const MAX_FAILED_ENTRIES = 20;

export interface FetchSyllabusDeps {
	readonly fetch: PortalFetch;
	readonly academicYear: number;
	/** 集めた一覧から、詳細を取りに行く科目の授業番号 (lessonId) を選ぶ。選ばなかった科目は、詳細を取らずに返す */
	readonly selectDetails: (rows: readonly SyllabusListRow[]) => ReadonlySet<string>;
	readonly requestIntervalMs?: number;
	readonly sleep?: (ms: number) => Promise<void>;
	/** 中断の合図。定期処理の締め切りや停止で、abort される */
	readonly signal?: AbortSignal;
}

export interface SyllabusEntry {
	readonly row: SyllabusListRow;
	/** 詳細を取らなかった、または読めなかった場合は null */
	readonly detail: SyllabusDetail | null;
}

/** 詳細を取りに行ったが読めなかった科目。原因を診断できるよう、授業名と理由を残す */
export interface FailedSyllabusDetail {
	readonly lessonId: string;
	readonly name: string;
	readonly reason: string;
}

export type FetchSyllabusResult =
	| {
			readonly kind: 'ok';
			readonly year: number;
			readonly entries: readonly SyllabusEntry[];
			/** 詳細を取りに行ったが、読めなかった科目の数 */
			readonly failedDetails: number;
			/** 読めなかった科目。あまりに多ければ、ログを埋めないよう先頭だけ */
			readonly failedEntries: readonly FailedSyllabusDetail[];
	  }
	/** 画面の年度の選択肢に、その年度がない (新年度のシラバスがまだ公開されていない) */
	| { readonly kind: 'year-unavailable'; readonly availableYears: readonly number[] }
	| { readonly kind: 'structure-changed'; readonly message: string }
	| {
			readonly kind: 'failed';
			readonly message: string;
			/** 403 や 429 で、こちらからの接続を拒まれている疑いがある */
			readonly blocked: boolean;
			/** Retry-After で指定された、次に試してよい時刻 */
			readonly retryAfter: Date | null;
	  };

class Stop extends Error {}

/** 成功しなかった応答。科目ごとの失敗として数えるか、取得ごと止めるかを、種類で決める */
class ResponseFailure extends Error {
	readonly failure: FetchFailure;

	constructor(failure: FetchFailure) {
		super(failure.message);
		this.failure = failure;
	}
}

/**
 * 1 科目の失敗では済まず、取得ごと止める失敗か。
 * 遮断の疑いやメンテナンスの最中に残りの科目を取りに行くと、相手への負荷と遮断の理由を増やすだけになる
 */
function stopsWholeRun(error: unknown): boolean {
	if (error instanceof ResponseFailure) {
		return error.failure.blocked || error.failure.kind === 'unavailable';
	}
	if (error instanceof Stop || error instanceof PortalError) return false;
	const { kind } = describeThrownFailure(error);
	return kind === 'dns' || kind === 'connect-timeout' || kind === 'connection-refused';
}

const failed = (message: string, failure?: FetchFailure): FetchSyllabusResult => ({
	kind: 'failed',
	message,
	blocked: failure?.blocked ?? false,
	retryAfter: failure?.retryAfter ?? null,
});

const form = (entries: Iterable<[string, string]>) => new URLSearchParams([...entries]).toString();

/**
 * 検索やページ送りの POST の本文。hidden の値と、年度を送る。
 * ページには空の __EVENTTARGET と __EVENTARGUMENT があるので、同じ名前は後の値で上書きする。
 * 重ねて送ると、ASP.NET は値を , でつないで読み、ページ送りと分からずに 1 ページ目を返す
 */
function searchBody(
	searchForm: SearchForm,
	hidden: ReadonlyMap<string, string>,
	year: number,
	extra: readonly [string, string][],
): string {
	return form(new Map([...hidden, [searchForm.yearField, String(year)], ...extra]));
}

export async function fetchSyllabusCatalog(deps: FetchSyllabusDeps): Promise<FetchSyllabusResult> {
	const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
	const interval = Math.max(deps.requestIntervalMs ?? DEFAULT_INTERVAL_MS, 0);
	const session = createPortalSession(deps.fetch);
	let first = true;

	/** リクエストの前に、中断の確認と、待ちを入れる (最初の 1 回は待たない) */
	const pace = async () => {
		if (deps.signal?.aborted) throw new Stop('中断されました');
		if (!first) await sleep(interval);
		first = false;
		if (deps.signal?.aborted) throw new Stop('中断されました');
	};
	const get = async (url: string) => {
		await pace();
		const response = await session.request(url);
		if (!response.ok) throw new ResponseFailure(describeResponseFailure(response, new Date()));
		return readHtml(response);
	};
	const post = async (body: string) => {
		await pace();
		const response = await session.request(LIST_URL, { method: 'POST', body });
		if (!response.ok) throw new ResponseFailure(describeResponseFailure(response, new Date()));
		return readHtml(response);
	};

	try {
		const searchPage = parseSearchForm(await get(LIST_URL));
		if (searchPage.kind === 'invalid') {
			return {
				kind: 'structure-changed',
				message: `シラバスの検索画面の形が変わりました: ${searchPage.reason}`,
			};
		}
		const searchForm = searchPage.form;
		if (!searchForm.years.includes(deps.academicYear)) {
			return { kind: 'year-unavailable', availableYears: searchForm.years };
		}

		// 検索。学期などは指定せず、その年度の全科目を出す
		let page = parseSyllabusList(
			await post(
				searchBody(searchForm, searchForm.hidden, deps.academicYear, [
					[searchForm.submitField, searchForm.submitValue],
				]),
			),
		);
		if (page.kind === 'invalid') {
			return {
				kind: 'structure-changed',
				message: `シラバスの検索結果の形が変わりました: ${page.reason}`,
			};
		}

		const total = page.total;
		const rows = new Map<string, SyllabusListRow>();
		for (const row of page.rows) rows.set(row.lessonId, row);
		const perPage = Math.max(page.rows.length, 1);
		const pageCount = Math.min(Math.ceil(total / perPage), MAX_PAGES);
		for (let number = 2; number <= pageCount; number++) {
			const previous = page;
			const next = parseSyllabusList(
				await post(
					searchBody(searchForm, previous.hidden, deps.academicYear, [
						['__EVENTTARGET', GRID_TARGET],
						['__EVENTARGUMENT', `Page$${number}`],
					]),
				),
			);
			if (next.kind === 'invalid') {
				return {
					kind: 'structure-changed',
					message: `${number} ページ目の形が変わりました: ${next.reason}`,
				};
			}
			for (const row of next.rows) rows.set(row.lessonId, row);
			if (rows.size > MAX_ENTRIES) return failed('科目の数が多すぎます');
			page = next;
		}
		if (rows.size < total * MIN_COLLECTED_RATIO) {
			return failed(`検索結果は ${total} 件ですが、${rows.size} 件しか集まりませんでした`);
		}

		const selected = deps.selectDetails([...rows.values()]);
		const entries: SyllabusEntry[] = [];
		const failedEntries: FailedSyllabusDetail[] = [];
		let failedDetails = 0;
		for (const row of rows.values()) {
			if (!selected.has(row.lessonId)) {
				entries.push({ row, detail: null });
				continue;
			}
			const url = `${PORTAL_ORIGIN}/Lesson/Syllabus?lesson_id=${encodeURIComponent(row.lessonId)}&year=${row.year}`;
			const fail = (reason: string) => {
				failedDetails++;
				if (failedEntries.length < MAX_FAILED_ENTRIES) {
					failedEntries.push({ lessonId: row.lessonId, name: row.name, reason });
				}
				entries.push({ row, detail: null });
			};
			try {
				const parsed = parseSyllabusDetail(await get(url));
				if (parsed.kind === 'ok') entries.push({ row, detail: parsed.detail });
				else if (parsed.kind === 'no-term') entries.push({ row, detail: null });
				else fail(parsed.reason);
			} catch (error) {
				// 中断と、相手に拒まれているときは、そのまま止める。1 科目の失敗は、数えて続ける
				if (error instanceof Stop && error.message === '中断されました') throw error;
				if (stopsWholeRun(error)) throw error;
				fail(
					error instanceof ResponseFailure || error instanceof PortalError
						? error.message
						: describeThrownFailure(error).message,
				);
			}
		}
		return { kind: 'ok', year: deps.academicYear, entries, failedDetails, failedEntries };
	} catch (error) {
		if (error instanceof ResponseFailure) {
			return failed(`公開シラバスから取得できませんでした: ${error.message}`, error.failure);
		}
		const reason =
			error instanceof Stop || error instanceof PortalError
				? error.message
				: describeThrownFailure(error).message;
		return failed(`公開シラバスから取得できませんでした: ${reason}`);
	}
}
