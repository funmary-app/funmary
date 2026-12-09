// 公開シラバスから科目を取り込む定期処理。シラバスは年度の初めに公開されたあとほとんど変わらず、大学のサーバーへの負担も減らしたいので、普段は週に 1 回だけ科目の一覧を取る。詳細は、未取得の科目をすべてと、30 日以上前に取った科目を古い順に 1 回 30 件まで取り直す。
// 新年度の公開を待つ時期 (3 月 1 日から 4 月 15 日) と、今年度の科目が 1 件もないときは、毎日確かめる。
// 新年度のシラバスがまだ公開されていなければ、前年度のものを使い続ける。
import { isSourceDisabled, shouldAttempt, type SourceHealth } from '@funmary/core';
import type { FetchSyllabusResult, SyllabusListRow } from '@funmary/sources';
import { PORTAL_ORIGIN } from '@funmary/sources';
import type { JobDefinition } from './runner.ts';
import { failSource, japanDate, succeedSource, type SourceRun } from './source-run.ts';

/** SOURCES_DISABLED と source_status で使う、取得元の名前 */
export const SYLLABUS_SOURCE = 'syllabus';

/** 詳細を取り直す対象になるまでの間隔 */
const DETAIL_REFRESH_MS = 30 * 24 * 60 * 60 * 1000;
/**
 * 1 回の実行で取り直す詳細の上限。全科目の取得日は最初の取り込みでそろうので、上限がないと、全科目 (約 340 件) が同じ日に期限切れになり、1 回で取り直すことになる
 */
const MAX_DETAIL_REFRESHES = 30;

/** 詳細を取りに行く科目。未取得の科目はすべて選び、取り直しは古い順に上限まで選ぶ */
const selectDetailsToFetch = (
	rows: readonly SyllabusListRow[],
	updatedAtById: ReadonlyMap<string, Date>,
	at: Date,
) => {
	const missing = rows.filter((row) => !updatedAtById.has(row.lessonId));
	const stale = rows
		.flatMap((row) => {
			const updatedAt = updatedAtById.get(row.lessonId);
			return updatedAt && at.getTime() - updatedAt.getTime() >= DETAIL_REFRESH_MS
				? [{ row, updatedAt }]
				: [];
		})
		.sort((a, b) => a.updatedAt.getTime() - b.updatedAt.getTime())
		.slice(0, MAX_DETAIL_REFRESHES)
		.map(({ row }) => row);
	return new Set([...missing, ...stale].map((row) => row.lessonId));
};
/** 科目の一覧を取りに行く間隔。毎日動くが、前回の成功からこれだけたつまでは取りに行かない (実行の時刻の揺れで 7 日に届かない日があるので、6 日にする) */
const LIST_INTERVAL_MS = 6 * 24 * 60 * 60 * 1000;

/** 新年度のシラバスの公開を待つ時期 (日本時間の 3 月 1 日から 4 月 15 日)。この間は毎日確かめる */
function isAwaitingNewYear(today: string): boolean {
	const month = Number(today.slice(5, 7));
	const day = Number(today.slice(8, 10));
	return month === 3 || (month === 4 && day <= 15);
}
/** 次に試すまでの間隔 (失敗のあとの待ちの基準) */
const INTERVAL_MS = 12 * 60 * 60 * 1000;
/** 詳細を取りに行った科目のうち、読めなかったものがこの割合を超えたら、管理者に知らせる */
const FAILED_DETAIL_ALERT_RATIO = 0.2;

export interface ImportSyllabusDeps {
	readonly fetchCatalog: (input: {
		academicYear: number;
		selectDetails: (rows: readonly SyllabusListRow[]) => ReadonlySet<string>;
		signal: AbortSignal;
	}) => Promise<FetchSyllabusResult>;
	/** SOURCES_DISABLED */
	readonly disabledSources: readonly string[];
	readonly health: {
		load(source: string): SourceHealth;
		save(source: string, health: SourceHealth): void;
	};
	readonly subjects: {
		updatedAtBySyllabus(academicYear: number): Map<string, Date>;
		upsert(
			input: {
				academicYear: number;
				syllabusId: string;
				name: string;
				teacher: string | null;
				credits: number | null;
				term: string;
				attributes: Record<string, string>;
				syllabus: Record<string, string>;
				syllabusUrl: string | null;
			},
			now: Date,
		): number;
		latestYear(): number | null;
	};
	readonly alert: (alert: {
		severity: 'info' | 'warn' | 'error';
		title: string;
		message?: string;
		key?: string;
	}) => Promise<unknown>;
}

/** Map を、外から来た文字列がキーでも安全な、値の入れ物 (Record) にする */
const toRecord = (map: ReadonlyMap<string, string>): Record<string, string> =>
	Object.fromEntries(map);

export function createImportSyllabusJob(deps: ImportSyllabusDeps): JobDefinition {
	return {
		name: 'import-syllabus',
		// 日本時間の 5 時
		schedule: '0 5 * * *',
		// 全科目の詳細を取り直す日は、2 秒おきに 350 回ほどで、15 分ほどかかる
		timeoutMs: 40 * 60 * 1000,
		jitterMs: 10 * 60 * 1000,
		async run({ now, signal, log }) {
			const at = now();
			if (isSourceDisabled(deps.disabledSources, SYLLABUS_SOURCE)) {
				return '公開シラバスの取得は、SOURCES_DISABLED で無効にされています';
			}
			const health = deps.health.load(SYLLABUS_SOURCE);
			if (!shouldAttempt(health, at)) {
				return `不調のあとの待ち時間なので、${health.nextAttemptAt?.toISOString() ?? ''} まで待っています`;
			}
			const run: SourceRun = {
				label: '公開シラバス',
				source: SYLLABUS_SOURCE,
				health,
				save: (next) => deps.health.save(SYLLABUS_SOURCE, next),
				alert: deps.alert,
				at,
				intervalMs: INTERVAL_MS,
			};

			const { academicYear, today } = japanDate(at);
			const hasThisYear = deps.subjects.updatedAtBySyllabus(academicYear).size > 0;
			const lastSuccessAt = health.lastSuccessAt;
			if (
				hasThisYear &&
				lastSuccessAt &&
				at.getTime() - lastSuccessAt.getTime() < LIST_INTERVAL_MS &&
				!isAwaitingNewYear(today)
			) {
				return `前回の取得から 6 日たっていないので、次の週まで待ちます (最後の成功: ${lastSuccessAt.toISOString()})`;
			}
			// 新年度がまだ公開されていなければ、前年度を取り込む
			let notice = '';
			let result: FetchSyllabusResult | undefined;
			let usedYear = academicYear;
			for (const year of [academicYear, academicYear - 1]) {
				const stored = deps.subjects.updatedAtBySyllabus(year);
				result = await deps.fetchCatalog({
					academicYear: year,
					selectDetails: (rows) => selectDetailsToFetch(rows, stored, at),
					signal,
				});
				usedYear = year;
				if (result.kind !== 'year-unavailable') break;
				notice = `${year} 年度のシラバスは、まだ公開されていません。前年度を使い続けます。`;
			}

			if (!result || result.kind === 'year-unavailable') {
				return failSource(run, '公開シラバスに、今年度と前年度のどちらの科目もありません');
			}
			if (result.kind === 'structure-changed') {
				return failSource(run, result.message, { title: '公開シラバスの画面の形が変わりました' });
			}
			if (result.kind === 'failed') return failSource(run, result.message, undefined, result);

			let saved = 0;
			let fetchedDetails = 0;
			for (const entry of result.entries) {
				if (!entry.detail) continue;
				fetchedDetails++;
				const { detail } = entry;
				deps.subjects.upsert(
					{
						academicYear: usedYear,
						syllabusId: entry.row.lessonId,
						name: detail.name,
						teacher: detail.teacher,
						credits: detail.credits,
						term: detail.term,
						attributes: toRecord(detail.attributes),
						syllabus: toRecord(detail.sections),
						syllabusUrl: `${PORTAL_ORIGIN}/Lesson/Syllabus?lesson_id=${entry.row.lessonId}&year=${usedYear}`,
					},
					at,
				);
				saved++;
			}

			const attempted = fetchedDetails + result.failedDetails;
			if (result.failedEntries.length > 0) {
				// 公開シラバスの授業名と失敗の理由なので、個人情報ではない。ログに残して、原因を追えるようにする
				log.warn(
					`公開シラバスの詳細を読めなかった科目: ${result.failedEntries
						.map((e) => `${e.name} (${e.lessonId}): ${e.reason}`)
						.join('、')}`,
				);
			}
			if (attempted > 0 && result.failedDetails / attempted > FAILED_DETAIL_ALERT_RATIO) {
				const names = result.failedEntries.map((e) => `${e.name} (${e.reason})`).join('、');
				await deps.alert({
					severity: 'warn',
					title: '公開シラバスの詳細を読めない科目が多くなっています',
					message: `${attempted} 件のうち ${result.failedDetails} 件を読めませんでした: ${names}`,
					key: 'syllabus:detail-failures',
				});
			}
			await succeedSource(run);
			return (
				`${usedYear} 年度: 科目 ${result.entries.length} 件、詳細を取り直したもの ${saved} 件、` +
				`読めなかったもの ${result.failedDetails} 件` +
				(notice ? ` (${notice})` : '')
			);
		},
	};
}
