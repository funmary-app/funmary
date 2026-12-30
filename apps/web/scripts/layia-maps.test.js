import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parse } from 'layia';
import { build } from 'vite';
import { describe, expect, it } from 'vitest';
import { layiaMaps, mapFloors } from './layia-maps.js';

/** @param {string} contents 階の中身 */
const floorOf = (contents) =>
	mapFloors(parse(`building: "架空棟"\nfloor 2 [架空棟 2 階] {\n${contents}\n}`), {
		path: '/maps/sample.layia',
	})[0];

describe('mapFloors', () => {
	it('階ごとに、床と部屋を、升目 1 つの大きさを 2 とした図の座標で返す', () => {
		const floor = floorOf(`
			outline at 0,0 10x6
			[食堂] at 1,2 4x3 .facility
			[] at 6,0 2x2 .stairs
		`);
		expect(floor).toEqual({
			id: 'sample-2',
			building: '架空棟',
			name: '架空棟 2 階',
			tab: '2',
			slabs: [{ x: 0, y: 0, w: 20, h: 12 }],
			areas: [
				{ kind: 'facility', label: ['食堂'], x: 2, y: 4, w: 8, h: 6 },
				{ kind: 'stairs', label: [], x: 12, y: 0, w: 4, h: 4 },
			],
			marks: [],
		});
	});

	it('教室は、時間割での名前を別名から取り、別名がなければ部屋の名前を使う', () => {
		const floor = floorOf(`
			[第一工房] at 0,0 2x2 .classroom { alias: "一工" }
			[101] at 2,0 2x2 .classroom
		`);
		expect(floor?.areas).toMatchObject([
			{ label: ['第一工房'], room: '一工' },
			{ label: ['101'], room: '101' },
		]);
	});

	it('{wrap} の位置で、図に出す名前の行を分ける', () => {
		const floor = floorOf('[映像{wrap}スタジオ] at 0,0 4x4 .facility');
		expect(floor?.areas[0]?.label).toEqual(['映像', 'スタジオ']);
	});

	it('name at があれば、部屋の形とは別に、文字を置く長方形を返す', () => {
		const floor = floorOf('[図書室] at 1,2 6x20 .facility { name at 0,8 6x4 }');
		expect(floor?.areas).toEqual([
			{
				kind: 'facility',
				label: ['図書室'],
				x: 2,
				y: 4,
				w: 12,
				h: 40,
				labelBox: { x: 2, y: 20, w: 12, h: 8 },
			},
		]);
	});

	it('多角形は、囲む長方形と頂点を返す', () => {
		const floor = floorOf('[展望室] at 1,1 shape 0,0 2,0 4,6 0,6 .facility');
		expect(floor?.areas[0]).toEqual({
			kind: 'facility',
			label: ['展望室'],
			x: 2,
			y: 2,
			w: 8,
			h: 12,
			outline: [
				{ x: 2, y: 2 },
				{ x: 6, y: 2 },
				{ x: 10, y: 14 },
				{ x: 2, y: 14 },
			],
		});
	});

	it('円の部屋は、円を囲む長方形に round を付けて返す', () => {
		const floor = floorOf('[円形広場] at 1.5,2 5x4 round .space');
		expect(floor?.areas).toEqual([
			{ kind: 'space', label: ['円形広場'], x: 3, y: 4, w: 10, h: 8, round: true },
		]);
	});

	it('大きさのない部屋は、文字だけの目印にする', () => {
		const floor = floorOf('[出入口] at 3,5 .entrance');
		expect(floor).toMatchObject({ areas: [], marks: [{ x: 6, y: 10, label: '出入口' }] });
	});

	it.each([
		['知らない種類', '[食堂] at 0,0 2x2 .cafeteria'],
		['種類のない部屋', '[食堂] at 0,0 2x2'],
		['図に描けない、回した楕円', '[食堂] at 0,0 turn 30deg 4x2 round .facility'],
		['図に描けない、一部だけ丸い形', '[食堂] at 0,0 shape 0,0 4,0 ~6,2 4,4 0,4 .facility'],
		['図に描けない切り取り', '[食堂] at 0,0 4x4 .facility { cut at 1,1 1x1 }'],
	])('%sは、その行の番号の付いたエラーにする', (_, contents) => {
		expect(() => floorOf(contents)).toThrow(expect.objectContaining({ line: 3 }));
	});
});

describe('layiaMaps', () => {
	it('部屋が重なっているだけの警告でも、ファイルと行を示してビルドを止める', async () => {
		const folder = await mkdtemp(join(tmpdir(), 'funmary-layia-'));
		try {
			const map = join(folder, 'sample.layia');
			await writeFile(
				map,
				'floor 1 {\n[食堂] at 0,0 2x2 .facility\n[売店] at 1,0 2x2 .facility\n}\n',
			);
			const result = build({
				root: folder,
				configFile: false,
				logLevel: 'silent',
				plugins: [layiaMaps()],
				build: { write: false, rolldownOptions: { input: map } },
			});
			await expect(result).rejects.toThrow(/sample\.layia:3/);
		} finally {
			await rm(folder, { recursive: true, force: true });
		}
	});
});
