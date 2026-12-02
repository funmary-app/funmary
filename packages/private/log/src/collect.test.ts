import { describe, expect, it } from 'vitest';
import { collectLogs } from './collect.ts';
import { createLogger } from './logger.ts';

function quietLogger(level: 'debug' | 'info' = 'info') {
	const written: string[] = [];
	const logger = createLogger({
		level,
		format: 'text',
		mode: 'production',
		write: (line) => written.push(line),
		now: () => new Date('2026-12-01T00:00:00.000Z'),
	});
	return { logger, written };
}

describe('collectLogs', () => {
	it('中で出したログを、時刻、レベル、タグ付きで集める。await の先で出したものも含める', async () => {
		const { logger } = quietLogger();
		const { result, lines } = await collectLogs(async () => {
			logger.withTag('scrape-portal').info('始めます');
			await new Promise((resolve) => setTimeout(resolve, 1));
			logger.withTag('portal').error('接続できませんでした');
			return 'done';
		});
		expect(result).toBe('done');
		expect(lines).toEqual([
			'2026-12-01T00:00:00.000Z INFO [scrape-portal] 始めます',
			'2026-12-01T00:00:00.000Z ERROR [portal] 接続できませんでした',
		]);
	});

	it('外や、並行して動く別の処理で出したログは混ぜない', async () => {
		const { logger } = quietLogger();
		logger.info('前');
		let release = () => {};
		const other = new Promise<void>((resolve) => {
			release = resolve;
		}).then(() => logger.info('別の処理'));
		const collected = collectLogs(async () => {
			release();
			await other;
			logger.info('中');
		});
		logger.info('後');
		expect((await collected).lines).toEqual(['2026-12-01T00:00:00.000Z INFO 中']);
	});

	it('レベルの設定で出さない debug も集める。秘密の値は伏せる', async () => {
		const { logger, written } = quietLogger('info');
		const { lines } = await collectLogs(async () => {
			logger.debug('GET /Login?token=abcdefabcdefabcdefabcdef 200 (120 ms)');
			await Promise.resolve();
		});
		expect(written).toEqual([]);
		expect(lines).toEqual(['2026-12-01T00:00:00.000Z DEBUG GET /Login?token=*** 200 (120 ms)']);
	});
});
