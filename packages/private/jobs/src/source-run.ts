// 取得元 (ポータル、公開シラバスなど) の定期処理に共通の部品。
// 失敗を数えて保存し、不調になった 1 回だけ管理者に知らせて例外にする。成功は、回復したときだけ知らせる。
import { recordFailure, recordSuccess, type SourceHealth } from '@funmary/core';

const JST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** 日本時間の日付 (YYYY-MM-DD) と、年度 (4 月から 3 月まで) */
export function japanDate(now: Date): { today: string; academicYear: number } {
	const jst = new Date(now.getTime() + JST_OFFSET_MS);
	const year = jst.getUTCFullYear();
	return {
		today: jst.toISOString().slice(0, 10),
		academicYear: jst.getUTCMonth() >= 3 ? year : year - 1,
	};
}

export interface SourceAlert {
	severity: 'info' | 'warn' | 'error';
	title: string;
	message?: string;
	key?: string;
}

export interface SourceRun {
	/** 表示に使う、取得元の名前 (例: ポータル) */
	readonly label: string;
	/** 通知の key の接頭辞と、source_status の名前 (例: portal) */
	readonly source: string;
	readonly health: SourceHealth;
	readonly save: (health: SourceHealth) => void;
	readonly alert: (alert: SourceAlert) => Promise<unknown>;
	readonly at: Date;
	readonly intervalMs: number;
}

/** 取得元が、こちらからの接続を拒んでいる疑い (403、429) と、次に試してよい時刻 (Retry-After) */
export interface RefusedFetch {
	readonly blocked: boolean;
	readonly retryAfter: Date | null;
}

/**
 * 失敗を記録して、例外にする。alertNow があれば、不調になるのを待たずに、すぐ知らせる。
 * refused で遮断の疑いを伝えると、間を空けたうえで、すぐ知らせる (不調になるまで待つと、知るのが何日も遅れるため)
 */
export async function failSource(
	run: SourceRun,
	message: string,
	alertNow?: { title: string },
	refused?: RefusedFetch,
): Promise<never> {
	const { health: next, becameUnhealthy } = recordFailure(run.health, run.at, message, {
		intervalMs: run.intervalMs,
		notBefore: refused?.retryAfter ?? null,
		blocked: refused?.blocked ?? false,
	});
	run.save(next);
	if (alertNow) {
		await run.alert({
			severity: 'error',
			title: alertNow.title,
			message,
			key: `${run.source}:structure`,
		});
	} else if (refused?.blocked) {
		await run.alert({
			severity: 'error',
			title: `${run.label}への接続を拒まれています (遮断の可能性)`,
			message,
			key: `${run.source}:blocked`,
		});
	} else if (becameUnhealthy) {
		await run.alert({
			severity: 'error',
			title: `${run.label}の取得が不調です (${next.consecutiveFailures} 回続けて失敗)`,
			message,
			key: `${run.source}:unhealthy`,
		});
	}
	throw new Error(message);
}

/** 成功を記録する。不調から回復したときは、管理者に知らせる */
export async function succeedSource(
	run: SourceRun,
	options: { contentHash?: string } = {},
): Promise<void> {
	const { health: next, recovered } = recordSuccess(run.health, run.at, {
		intervalMs: run.intervalMs,
		...options,
	});
	run.save(next);
	if (recovered) {
		await run.alert({
			severity: 'info',
			title: `${run.label}の取得が回復しました`,
			key: `${run.source}:recovered`,
		});
	}
}
