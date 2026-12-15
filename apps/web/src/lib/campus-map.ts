// 学内マップの図形。本部棟 1 階から 5 階と、研究棟 1 階、2 階の、部屋の並びを持つ。
// 建物を東西 48 列の升目に分け、床の外形と部屋を升目の上の長方形で表す。右が東 (正面入口の側)、左が西 (研究棟の側)。
// 床のうち部屋を置かない所が通路になる。吹き抜けや屋外は床に含めない。
// 研究棟 2 階は、東の通路で本部棟 3 階のモールの西の端とつながる。並びは公開の資料から読んだもので、測量した図面ではない。

import { splitRoomNames } from '@funmary/core';

export type FloorId =
	'main-1' | 'main-2' | 'main-3' | 'main-4' | 'main-5' | 'research-1' | 'research-2';

export interface Rect {
	readonly x: number;
	readonly y: number;
	readonly w: number;
	readonly h: number;
}

/**
 * 床や部屋の形。ふつうは長方形で、斜めの辺がある所だけ outline に頂点を並べる。
 * outline があるときの x, y, w, h は、形の内側に収まる、文字を置く長方形
 */
export interface Shape extends Rect {
	readonly outline?: readonly { readonly x: number; readonly y: number }[];
}

/**
 * 図に描く区画。classroom は時間割に出る教室で、授業の有無で色を変える。
 * office は番号のある研究室やゼミ室、facility は名前のある部屋、other は名前を出さない部屋 (倉庫など)。
 * restroom はトイレ、elevator はエレベーター、stairs は階段、space は通路の中の名前のある場所 (床の色のまま名前だけ出す)
 */
export interface MapArea extends Shape {
	readonly kind:
		'classroom' | 'office' | 'facility' | 'other' | 'restroom' | 'elevator' | 'stairs' | 'space';
	/** 図に出す文字。行ごとに分ける */
	readonly label: readonly string[];
	/** 時間割の教室の名前 (classroom のとき)。findMapRoom で引く */
	readonly room?: string;
}

export interface MapFloor {
	readonly id: FloorId;
	readonly building: '本部棟' | '研究棟';
	/** 例: "本部棟 3 階" */
	readonly name: string;
	/** 階を選ぶボタンの表記 (階の数字) */
	readonly tab: string;
	readonly width: number;
	readonly height: number;
	/** 床の外形。重なってよい */
	readonly slabs: readonly Shape[];
	readonly areas: readonly MapArea[];
	/** 出入口と、ほかの建物へのつながり。通路の中の、文字の中心の位置 */
	readonly marks: readonly { readonly x: number; readonly y: number; readonly label: string }[];
}

/** 升目 1 つの、図の上の大きさ。文字の大きさや線の太さは、この値を前提にしている */
const CELL = 2;

const rect = (x: number, y: number, w: number, h: number): Rect => ({
	x: x * CELL,
	y: y * CELL,
	w: w * CELL,
	h: h * CELL,
});

const area = (
	kind: MapArea['kind'],
	label: readonly string[],
	x: number,
	y: number,
	w: number,
	h: number,
): MapArea => ({ kind, label, ...rect(x, y, w, h) });

const classroom = (
	room: string,
	x: number,
	y: number,
	w: number,
	h: number,
	label: readonly string[] = [room],
): MapArea => ({ ...area('classroom', label, x, y, w, h), room });

const facility = (label: readonly string[], x: number, y: number, w: number, h: number) =>
	area('facility', label, x, y, w, h);
const other = (x: number, y: number, w: number, h: number) => area('other', [], x, y, w, h);
const restroom = (x: number, y: number, w: number, h: number) => area('restroom', [], x, y, w, h);
const elevator = (x: number, y: number, w: number, h: number) =>
	area('elevator', ['EV'], x, y, w, h);
const stairs = (x: number, y: number, w: number, h: number) => area('stairs', [], x, y, w, h);

/** 升目の頂点の列を、図の上の座標にする */
const outline = (points: readonly (readonly [number, number])[]) =>
	points.map(([x, y]) => ({ x: x * CELL, y: y * CELL }));

/** デルタビスタは、通路に接する北の端が細く、東の辺が斜めになっている */
const DELTA_VISTA_OUTLINE = outline([
	[12, 45],
	[14, 45],
	[16, 56],
	[12, 56],
]);
const office = (number: string, x: number, y: number, w: number, h: number) =>
	area('office', [number], x, y, w, h);

/** 番号の付いた部屋を、西から東へ同じ幅で並べる */
const officeRow = (numbers: readonly string[], x: number, y: number, w: number, h: number) =>
	numbers.map((number, index) => office(number, x + index * w, y, w, h));

/** 番号の付いた部屋を、北から南へ同じ高さで並べる */
const officeColumn = (numbers: readonly string[], x: number, y: number, w: number, h: number) =>
	numbers.map((number, index) => office(number, x, y + index * h, w, h));

/** 155 から 151 のような、大きい番号から順の連番を作る */
const descending = (prefix: string, from: number, to: number) =>
	Array.from({ length: from - to + 1 }, (_, index) => `${prefix}${from - index}`);

const mark = (x: number, y: number, label: string) => ({ x: x * CELL, y: y * CELL, label });

const floor = (
	meta: Pick<MapFloor, 'id' | 'building' | 'name' | 'tab'>,
	size: { readonly columns: number; readonly rows: number },
	slabs: readonly Shape[],
	areas: readonly MapArea[],
	marks: MapFloor['marks'] = [],
): MapFloor => ({
	...meta,
	width: size.columns * CELL,
	height: size.rows * CELL,
	slabs,
	areas,
	marks,
});

export const MAP_FLOORS: readonly MapFloor[] = [
	floor(
		{ id: 'main-1', building: '本部棟', name: '本部棟 1 階', tab: '1' },
		{ columns: 48, rows: 27 },
		[rect(0, 7, 42, 20), rect(40, 0, 8, 27)],
		[
			other(40, 0, 8, 7),
			other(40, 7, 2, 3),
			other(42, 7, 6, 4),
			other(1, 8, 1, 6),
			...officeRow(descending('', 155, 151), 2, 8, 2, 2),
			...officeRow(descending('', 135, 131), 2, 10, 2, 4),
			restroom(13, 8, 3, 6),
			other(16, 8, 2, 2),
			stairs(16, 10, 2, 4),
			...officeRow(descending('', 150, 143), 18, 8, 2, 2),
			...officeRow(descending('', 130, 122), 18, 10, 2, 4),
			restroom(34, 8, 2, 2),
			restroom(37, 8, 3, 2),
			other(37, 10, 1, 4),
			office('121', 38, 10, 2, 4),
			stairs(40, 10, 2, 4),
			facility(['食堂'], 42, 11, 6, 16),
			other(0, 15, 12, 6),
			classroom('アトリエ', 0, 21, 12, 6),
			other(18, 15, 18, 3),
			elevator(38, 16, 2, 2),
			area('space', ['プレゼンテー', 'ションベイ B'], 18, 22, 6, 5),
			area('space', ['プレゼンテー', 'ションベイ G'], 24, 22, 6, 5),
			area('space', ['プレゼンテー', 'ションベイ R'], 30, 22, 6, 5),
		],
		[mark(39, 26, '出入口')],
	),
	floor(
		{ id: 'main-2', building: '本部棟', name: '本部棟 2 階', tab: '2' },
		{ columns: 48, rows: 19 },
		[rect(0, 0, 48, 13), rect(36, 13, 2, 6), rect(38, 15, 2, 2)],
		[
			office('255', 1, 1, 3, 2),
			...officeRow(descending('', 254, 251), 4, 1, 2, 2),
			other(1, 3, 1, 4),
			...officeRow(descending('', 235, 231), 2, 3, 2, 4),
			restroom(13, 1, 3, 6),
			other(16, 1, 2, 2),
			stairs(16, 3, 2, 4),
			...officeRow(descending('', 250, 243), 18, 1, 2, 2),
			...officeRow(descending('', 230, 222), 18, 3, 2, 4),
			restroom(34, 1, 2, 2),
			restroom(37, 1, 3, 2),
			other(37, 3, 1, 4),
			office('221', 38, 3, 2, 4),
			other(40, 0, 2, 3),
			stairs(40, 3, 2, 4),
			other(42, 0, 6, 7),
			facility(['購買'], 42, 7, 6, 6),
			other(0, 8, 12, 5),
			stairs(16, 9, 2, 4),
			other(18, 8, 17, 2),
			stairs(40, 9, 2, 4),
			elevator(38, 15, 2, 2),
		],
	),
	floor(
		{ id: 'main-3', building: '本部棟', name: '本部棟 3 階', tab: '3' },
		{ columns: 48, rows: 61 },
		[
			rect(0, 0, 18, 18),
			rect(18, 6, 30, 12),
			rect(0, 18, 48, 26),
			rect(42, 44, 6, 17),
			rect(36, 44, 2, 12),
			rect(38, 52, 2, 2),
		],
		[
			classroom('体育館', 0, 0, 12, 18),
			facility(['トレーニング', 'ルーム'], 12, 0, 6, 6),
			restroom(12, 6, 4, 4),
			other(12, 10, 1, 2),
			stairs(14, 10, 2, 2),
			other(12, 14, 4, 4),
			facility(['工房'], 18, 6, 6, 12),
			classroom('E工房', 24, 6, 6, 12, ['エレクトロ', 'ニクス工房']),
			facility(['医務室'], 30, 6, 6, 2),
			facility(['映像音響', 'スタジオ'], 30, 8, 6, 4),
			facility(['社会連携', 'センター'], 30, 12, 6, 6),
			other(38, 6, 6, 2),
			other(44, 6, 4, 3),
			other(38, 9, 4, 3),
			other(42, 9, 6, 2),
			restroom(38, 12, 2, 6),
			stairs(40, 12, 2, 5),
			facility(['ミュージアム'], 42, 11, 6, 7),
			stairs(14, 20, 2, 2),
			elevator(34, 20, 2, 2),
			stairs(38, 20, 2, 2),
			classroom('大講義室', 0, 24, 12, 7),
			other(12, 24, 1, 7),
			facility(['心理学', '実験室'], 13, 24, 3, 5),
			other(13, 29, 3, 2),
			classroom('365', 18, 24, 6, 7),
			classroom('364', 24, 24, 6, 7),
			classroom('363', 30, 24, 6, 7),
			other(36, 24, 4, 2),
			restroom(36, 26, 2, 5),
			other(38, 26, 2, 5),
			facility(['情報', 'ライブラリー'], 42, 24, 6, 37),
			office('355', 1, 32, 3, 2),
			...officeRow(descending('', 354, 351), 4, 32, 2, 2),
			other(1, 34, 1, 4),
			...officeRow(descending('', 335, 331), 2, 34, 2, 4),
			restroom(12, 32, 4, 4),
			other(12, 36, 4, 2),
			...officeRow(descending('', 350, 342), 18, 32, 2, 2),
			...officeRow(descending('', 330, 322), 18, 34, 2, 4),
			restroom(36, 32, 4, 2),
			office('321', 36, 34, 2, 4),
			other(38, 34, 2, 4),
			other(0, 39, 12, 5),
			other(18, 39, 2, 2),
			other(21, 39, 14, 2),
			stairs(16, 40, 2, 4),
			stairs(40, 40, 2, 4),
			stairs(14, 42, 2, 2),
			stairs(38, 42, 2, 2),
			elevator(38, 52, 2, 2),
		],
		[mark(3, 21, '研究棟へ'), mark(45, 21, '正面入口')],
	),
	floor(
		{ id: 'main-4', building: '本部棟', name: '本部棟 4 階', tab: '4' },
		{ columns: 48, rows: 56 },
		[
			rect(0, 0, 12, 18),
			rect(12, 6, 4, 20),
			rect(18, 6, 30, 12),
			rect(36, 18, 2, 8),
			rect(38, 20, 2, 2),
			rect(34, 20, 2, 2),
			rect(42, 18, 1, 8),
			rect(0, 24, 16, 13),
			rect(18, 24, 22, 13),
			rect(42, 24, 6, 20),
			rect(12, 37, 2, 7),
			rect(14, 42, 2, 2),
			rect(36, 37, 2, 7),
			rect(38, 42, 2, 2),
			rect(12, 44, 26, 1),
			{ ...rect(12, 50, 3, 6), outline: DELTA_VISTA_OUTLINE },
			rect(36, 45, 2, 11),
			rect(38, 52, 2, 4),
			rect(40, 54, 2, 2),
			rect(42, 44, 6, 12),
		],
		[
			facility(['体育館'], 0, 0, 12, 18),
			restroom(14, 6, 2, 4),
			stairs(14, 10, 2, 2),
			office('406', 14, 13, 2, 5),
			stairs(14, 20, 2, 2),
			classroom('495', 18, 6, 6, 6, ['495C&D']),
			classroom('494', 24, 6, 6, 6, ['494C&D']),
			classroom('493', 30, 6, 6, 6),
			classroom('485', 18, 13, 6, 5),
			classroom('484', 24, 13, 6, 5),
			classroom('483', 30, 13, 6, 5),
			other(40, 6, 2, 2),
			facility(['事務局'], 42, 6, 6, 10),
			facility(['局長室'], 43, 16, 5, 2),
			restroom(38, 13, 2, 5),
			stairs(40, 13, 2, 5),
			elevator(34, 20, 2, 2),
			stairs(38, 20, 2, 2),
			...officeRow(descending('S-', 15, 10), 0, 24, 2, 2),
			other(14, 24, 1, 2),
			restroom(15, 24, 1, 2),
			...officeRow(descending('S-', 9, 1), 18, 24, 2, 2),
			other(38, 24, 2, 2),
			other(43, 24, 2, 2),
			facility(['理事室'], 45, 24, 3, 3),
			other(1, 27, 1, 4),
			...officeRow(descending('', 435, 431), 2, 27, 2, 4),
			restroom(14, 27, 2, 3),
			other(14, 30, 2, 1),
			other(18, 27, 1, 4),
			...officeRow(descending('', 429, 422), 20, 27, 2, 4),
			restroom(38, 27, 2, 3),
			other(38, 30, 2, 1),
			facility(['秘書室'], 43, 26, 2, 5),
			facility(['学長室'], 45, 27, 3, 4),
			office('M402', 14, 31, 2, 3),
			office('M401', 14, 34, 2, 3),
			other(0, 32, 12, 5),
			other(18, 32, 18, 3),
			other(18, 35, 6, 2),
			facility(['メタ学習ラボ'], 24, 35, 6, 2),
			other(30, 35, 6, 2),
			facility(['特別', '応接室'], 43, 31, 5, 4),
			other(43, 35, 4, 1),
			facility(['サーバー', '事務室'], 43, 37, 3, 3),
			restroom(46, 37, 2, 3),
			facility(['サーバー', 'コンピュータ室'], 43, 40, 5, 4),
			stairs(14, 42, 2, 2),
			stairs(38, 42, 2, 2),
			{ ...facility(['デルタ', 'ビスタ'], 12, 50, 3, 6), outline: DELTA_VISTA_OUTLINE },
			elevator(38, 52, 2, 2),
			facility(['講堂'], 42, 44, 6, 12),
		],
	),
	floor(
		{ id: 'main-5', building: '本部棟', name: '本部棟 5 階', tab: '5' },
		{ columns: 48, rows: 56 },
		[
			rect(0, 0, 16, 3),
			rect(0, 3, 1, 15),
			rect(12, 3, 4, 15),
			rect(0, 17, 16, 1),
			rect(18, 6, 18, 12),
			rect(16, 12, 26, 1),
			rect(36, 13, 4, 5),
			rect(42, 6, 6, 12),
			rect(12, 18, 4, 6),
			rect(34, 20, 2, 2),
			rect(36, 18, 4, 6),
			rect(0, 24, 16, 8),
			rect(16, 24, 2, 1),
			rect(16, 29, 2, 1),
			rect(18, 24, 22, 8),
			rect(40, 29, 2, 1),
			rect(42, 24, 6, 20),
			rect(12, 32, 2, 12),
			rect(14, 42, 2, 2),
			rect(36, 32, 2, 24),
			rect(38, 41, 4, 1),
			rect(38, 42, 2, 2),
			rect(38, 52, 2, 2),
			rect(42, 44, 6, 12),
		],
		[
			other(0, 0, 14, 2),
			other(14, 0, 2, 10),
			stairs(14, 10, 2, 2),
			restroom(14, 13, 2, 5),
			classroom('595', 18, 6, 6, 6),
			classroom('594', 24, 6, 6, 6),
			classroom('593', 30, 6, 6, 6),
			classroom('585', 18, 13, 6, 5),
			classroom('584', 24, 13, 6, 5),
			classroom('583', 30, 13, 6, 5),
			restroom(38, 13, 2, 5),
			facility(['共同', '研究室'], 42, 6, 6, 12),
			stairs(14, 20, 2, 2),
			elevator(34, 20, 2, 2),
			stairs(38, 20, 2, 2),
			...officeRow(descending('', 536, 531), 0, 25, 2, 4),
			other(14, 25, 2, 4),
			restroom(18, 25, 1, 4),
			...officeRow(descending('', 529, 522), 20, 25, 2, 4),
			other(38, 24, 2, 5),
			facility(['会議室'], 44, 24, 4, 8),
			other(0, 30, 12, 2),
			other(14, 30, 2, 2),
			other(18, 30, 18, 2),
			office('M502', 38, 30, 2, 2),
			office('M501', 44, 32, 4, 2),
			other(43, 36, 4, 2),
			restroom(43, 38, 4, 3),
			facility(['調整室'], 43, 42, 4, 2),
			stairs(14, 42, 2, 2),
			stairs(38, 42, 2, 2),
			elevator(38, 52, 2, 2),
			classroom('講堂', 42, 44, 6, 12),
		],
	),
	floor(
		{ id: 'research-1', building: '研究棟', name: '研究棟 1 階', tab: '1' },
		{ columns: 48, rows: 30 },
		[rect(0, 0, 22, 30), rect(22, 0, 4, 24)],
		[
			...officeColumn(['R611', 'R610'], 0, 0, 4, 2),
			stairs(0, 6, 4, 2),
			...officeColumn(descending('R', 609, 604), 0, 8, 4, 2),
			stairs(0, 20, 4, 2),
			...officeColumn(descending('R', 603, 601), 0, 24, 4, 2),
			other(5, 0, 3, 3),
			office('R627', 8, 0, 3, 3),
			other(5, 4, 3, 20),
			...officeColumn(descending('R', 626, 622), 8, 4, 3, 4),
			other(5, 25, 3, 5),
			office('R621', 8, 25, 3, 3),
			other(8, 28, 2, 2),
			other(10, 28, 1, 2),
			...officeColumn(['R637', 'R636'], 13, 0, 4, 4),
			office('R635', 13, 8, 4, 3),
			office('R634', 13, 11, 4, 3),
			office('R633', 13, 14, 4, 2),
			office('R632', 13, 16, 4, 4),
			office('R631', 13, 22, 4, 4),
			restroom(13, 26, 4, 4),
			other(17, 14, 4, 2),
			office('R642', 17, 16, 4, 4),
			elevator(17, 22, 2, 2),
			stairs(19, 22, 2, 2),
			office('R641', 17, 24, 5, 4),
			other(17, 28, 5, 2),
			...officeColumn(['R657', 'R656'], 22, 0, 4, 2),
			stairs(22, 6, 4, 2),
			...officeColumn(descending('R', 655, 652), 22, 8, 4, 2),
			office('R651', 22, 16, 4, 6),
			other(22, 22, 4, 2),
		],
	),
	floor(
		{ id: 'research-2', building: '研究棟', name: '研究棟 2 階', tab: '2' },
		{ columns: 48, rows: 30 },
		[
			rect(0, 0, 5, 30),
			rect(8, 0, 2, 3),
			rect(5, 3, 8, 1),
			rect(9, 8, 2, 12),
			rect(11, 3, 2, 22),
			rect(5, 24, 8, 1),
			rect(8, 25, 2, 5),
			rect(10, 28, 1, 2),
			rect(15, 0, 2, 9),
			rect(13, 9, 9, 1),
			rect(21, 0, 1, 14),
			rect(22, 0, 4, 20),
			rect(13, 14, 13, 6),
			rect(13, 20, 30, 2),
			rect(16, 22, 6, 2),
			rect(16, 24, 1, 6),
			rect(13, 26, 3, 4),
			rect(17, 28, 5, 2),
			rect(22, 22, 9, 2),
			rect(31, 22, 12, 8),
			rect(43, 20, 5, 10),
		],
		[
			...officeColumn(['R711', 'R710'], 0, 0, 4, 2),
			stairs(0, 6, 4, 2),
			office('R709', 0, 8, 4, 2),
			other(0, 10, 4, 4),
			...officeColumn(descending('R', 706, 704), 0, 14, 4, 2),
			stairs(0, 20, 4, 2),
			...officeColumn(descending('R', 703, 701), 0, 24, 4, 2),
			other(8, 0, 2, 3),
			classroom('R725', 9, 8, 2, 4),
			office('R724', 9, 12, 2, 4),
			office('R723', 9, 16, 2, 4),
			other(8, 25, 2, 5),
			other(10, 28, 1, 2),
			other(15, 0, 2, 9),
			...officeColumn(['R757', 'R756'], 22, 0, 4, 2),
			stairs(22, 6, 4, 2),
			...officeColumn(descending('R', 755, 753), 22, 8, 4, 2),
			other(13, 14, 2, 2),
			other(15, 14, 2, 2),
			office('R731', 13, 16, 4, 4),
			other(17, 14, 9, 6),
			elevator(17, 22, 2, 2),
			stairs(19, 22, 2, 2),
			other(21, 22, 1, 2),
			office('R751', 22, 22, 4, 2),
			other(26, 22, 5, 2),
			restroom(13, 26, 3, 4),
			other(17, 28, 5, 2),
			classroom('R781', 31, 22, 4, 8),
			classroom('R782', 35, 22, 4, 8),
			elevator(39, 22, 2, 2),
			stairs(39, 26, 1, 2),
			restroom(41, 26, 2, 4),
			restroom(39, 28, 2, 2),
			classroom('R791', 43, 20, 5, 10),
		],
		[mark(28, 21, '本部棟へ')],
	),
];

/** どの階も同じ大きさの枠に描き、階を切り替えても地図の高さが変わらないようにする */
export const MAP_FRAME = {
	width: Math.max(...MAP_FLOORS.map((floor) => floor.width)),
	height: Math.max(...MAP_FLOORS.map((floor) => floor.height)),
};

const ROOMS = new Map(
	MAP_FLOORS.flatMap((floor) =>
		floor.areas.flatMap((area) =>
			area.kind === 'classroom' && area.room
				? [[area.room, { floor: floor.id, area }] as const]
				: [],
		),
	),
);

/**
 * 時間割の教室名から、地図の上の教室を引く。地図にない教室 (オンラインなど) は null。
 *
 * @example
 * findMapRoom('３６３') // => { name: '363', floor: 'main-3', area: {...} }
 * findMapRoom('E工房(364)') // => { name: 'E工房', floor: 'main-3', area: {...} }
 * findMapRoom('494C&D') // => { name: '494', floor: 'main-4', area: {...} }
 */
export function findMapRoom(
	name: string,
): { readonly name: string; readonly floor: FloorId; readonly area: MapArea } | null {
	// 一覧の教室と同じ名前にそろえてから引く。書き方の違いは splitRoomNames がそろえる
	const [key] = splitRoomNames(name);
	const found = key === undefined ? undefined : ROOMS.get(key);
	return key !== undefined && found ? { name: key, ...found } : null;
}

export function findMapFloor(id: string): MapFloor | undefined {
	return MAP_FLOORS.find((floor) => floor.id === id);
}
