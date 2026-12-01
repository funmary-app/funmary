// 1 回の処理の中で出たログだけを集める。定期処理が失敗したときに、その回のログを管理者に渡すために使う。
// 非同期の文脈 (AsyncLocalStorage) で見分けるので、並行して動くほかの処理や HTTP の応答のログは混ざらない。
import { AsyncLocalStorage } from 'node:async_hooks';
import type { LogLevel } from './logger.ts';

/** 1 回の処理で集める行の上限。超えたら古い行から捨てる (長く動く処理でメモリを使い切らないため) */
const MAX_LINES = 1000;

const storage = new AsyncLocalStorage<string[]>();

/**
 * run の中で、@funmary/log のロガーが出したログを集める。
 * ロガーのレベルの設定で出さない debug も集める。秘密の値は、ロガーが伏せたあとのものを集める。
 *
 * @example
 * const { result, lines } = await collectLogs(() => job.run(context));
 * // lines: ['2026-12-01T00:00:00.000Z ERROR [portal] 接続できませんでした', ...]
 */
export async function collectLogs<T>(
	run: () => Promise<T>,
): Promise<{ readonly result: T; readonly lines: readonly string[] }> {
	const lines: string[] = [];
	const result = await storage.run(lines, run);
	return { result, lines };
}

/** ロガーが、伏せたあとの 1 件を渡す。collectLogs の外では何もしない */
export function appendCollectedLog(
	at: Date,
	level: LogLevel,
	tag: string | undefined,
	message: string,
): void {
	const lines = storage.getStore();
	if (!lines) return;
	lines.push(`${at.toISOString()} ${level.toUpperCase()} ${tag ? `[${tag}] ` : ''}${message}`);
	if (lines.length > MAX_LINES) lines.shift();
}
