// 学内マップの図形。本部棟 1 階から 5 階と、研究棟 1 階、2 階の、部屋のおおよその位置を持つ。
// 座標は、本部棟の東西の幅を 100 とした値で、上が北、右が東 (正面入口の側)。
// 研究棟 2 階は、東の端で本部棟 3 階のモールの西の端とつながる。
// 位置は公開の資料から読んだおおよそのもので、測量した図面ではない。

export type FloorId =
	'main-1' | 'main-2' | 'main-3' | 'main-4' | 'main-5' | 'research-1' | 'research-2';

export interface Rect {
	readonly x: number;
	readonly y: number;
	readonly w: number;
	readonly h: number;
}

/**
 * 図に描く区画。classroom は時間割に出る教室で、授業の有無で色を変える。
 * facility は名前を出すほかの部屋、office は名前を出さない研究室などの並び、hall は廊下やモールなどの通れる所
 */
export interface MapArea extends Rect {
	readonly kind: 'classroom' | 'facility' | 'office' | 'hall';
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
	/** 床のある範囲。重なってよい */
	readonly slabs: readonly Rect[];
	readonly areas: readonly MapArea[];
	/** 出入口と、ほかの建物へのつながり */
	readonly marks: readonly { readonly x: number; readonly y: number; readonly label: string }[];
}

const rect = (x: number, y: number, w: number, h: number): Rect => ({ x, y, w, h });

const classroom = (room: string, x: number, y: number, w: number, h: number): MapArea => ({
	kind: 'classroom',
	room,
	label: [room],
	...rect(x, y, w, h),
});

const facility = (
	label: readonly string[],
	x: number,
	y: number,
	w: number,
	h: number,
): MapArea => ({
	kind: 'facility',
	label,
	...rect(x, y, w, h),
});

const offices = (x: number, y: number, w: number, h: number): MapArea => ({
	kind: 'office',
	label: [],
	...rect(x, y, w, h),
});

const hall = (label: readonly string[], x: number, y: number, w: number, h: number): MapArea => ({
	kind: 'hall',
	label,
	...rect(x, y, w, h),
});

export const MAP_FLOORS: readonly MapFloor[] = [
	{
		id: 'main-1',
		building: '本部棟',
		name: '本部棟 1 階',
		tab: '1',
		width: 100,
		height: 56,
		slabs: [rect(0, 14.4, 100, 41.6), rect(83.5, 0, 16.5, 14.4)],
		areas: [
			offices(2.2, 16.8, 22.5, 11.8),
			offices(37.7, 16.8, 36.9, 11.8),
			hall(['スタジオ'], 26, 30, 48, 14),
			classroom('アトリエ', 0, 43.9, 24.7, 12.1),
			facility(['プレゼンテーションベイ'], 37.7, 45.7, 37.2, 10.3),
			facility(['食堂'], 87.6, 23, 12.4, 33),
		],
		marks: [{ x: 81.5, y: 56, label: '出入口' }],
	},
	{
		id: 'main-2',
		building: '本部棟',
		name: '本部棟 2 階',
		tab: '2',
		width: 100,
		height: 39.2,
		slabs: [rect(0, 0, 100, 26.8), rect(74.9, 26.8, 8.6, 12.4)],
		areas: [
			offices(2.2, 2.2, 22.5, 11.8),
			offices(37.7, 2.2, 36.9, 11.8),
			hall(['スタジオ'], 26, 16, 48, 10.8),
			facility(['売店'], 87.6, 14.8, 12.4, 12),
		],
		marks: [],
	},
	{
		id: 'main-3',
		building: '本部棟',
		name: '本部棟 3 階',
		tab: '3',
		width: 100,
		height: 126.6,
		slabs: [
			rect(0, 0, 37.7, 91.1),
			rect(37.7, 12.4, 62.3, 78.7),
			rect(87.6, 91.1, 12.4, 35.5),
			rect(74.9, 91.1, 4.4, 25.2),
		],
		areas: [
			classroom('体育館', 0, 0, 24.7, 37.1),
			facility(['トレーニング', 'ルーム'], 25, 0, 12.4, 12),
			facility(['工房'], 37.7, 12.4, 12.1, 24.7),
			{ ...classroom('E工房', 50.2, 12.4, 12, 24.7), label: ['エレクトロ', 'ニクス工房'] },
			facility(['社会連携', 'センター'], 62.6, 25, 12, 12.1),
			facility(['ミュージアム'], 87.6, 23, 12.4, 14.1),
			hall(['モール'], 0, 37.2, 100, 12.6),
			classroom('大講義室', 0, 50.2, 24.7, 13.8),
			classroom('365', 37.7, 50.2, 12.1, 13.8),
			classroom('364', 50.2, 50.2, 12, 13.8),
			classroom('363', 62.6, 50.2, 12, 13.8),
			offices(2.2, 66.7, 22.5, 12),
			offices(37.7, 66.7, 45.8, 12),
			facility(['情報', 'ライブラリー'], 87.6, 49.8, 12.4, 76.8),
		],
		marks: [
			{ x: 0, y: 43.5, label: '研究棟へ' },
			{ x: 100, y: 43.5, label: '正面入口' },
		],
	},
	{
		id: 'main-4',
		building: '本部棟',
		name: '本部棟 4 階',
		tab: '4',
		width: 100,
		height: 116.3,
		slabs: [
			rect(25, 12.4, 75, 24.7),
			rect(0, 49.6, 83.5, 27.2),
			rect(25, 12.4, 8, 103.9),
			rect(74.9, 12.4, 8.6, 103.9),
			rect(87.6, 12.4, 12.4, 103.9),
			rect(25, 91.1, 50, 2.7),
			rect(33, 37.1, 4.7, 12.5),
			rect(70.2, 37.1, 4.7, 12.5),
		],
		areas: [
			facility(['体育館', '(吹き抜け)'], 0, 0, 24.7, 37.1),
			classroom('495', 37.7, 12.4, 12.1, 12.1),
			classroom('494', 50.2, 12.4, 12, 12.1),
			classroom('493', 62.6, 12.4, 12, 12.1),
			facility(['485'], 37.7, 27, 12.1, 10.1),
			classroom('484', 50.2, 27, 12, 10.1),
			facility(['483'], 62.6, 27, 12, 10.1),
			facility(['事務局'], 87.6, 12.4, 12.4, 20.5),
			offices(0, 51.6, 24.7, 12),
			offices(37.7, 51.6, 37.2, 12),
			facility(['講堂', '(吹き抜け)'], 87.6, 91.7, 12.4, 24.6),
			facility(['デルタ', 'ビスタ'], 25, 93.9, 8, 22.4),
		],
		marks: [],
	},
	{
		id: 'main-5',
		building: '本部棟',
		name: '本部棟 5 階',
		tab: '5',
		width: 100,
		height: 116.3,
		slabs: [
			rect(0, 0, 33, 37.1),
			rect(25, 24.5, 62.6, 2.6),
			rect(37.7, 12.4, 37.2, 24.7),
			rect(0, 49.6, 74.9, 16.8),
			rect(25, 37.1, 8, 54),
			rect(74.9, 12.4, 8.6, 103.9),
			rect(87.6, 12.4, 12.4, 24.7),
			rect(87.6, 49.6, 12.4, 66.7),
			rect(83.5, 49.6, 4.1, 5),
		],
		areas: [
			facility(['体育館の上 (屋外)'], 2.2, 6.3, 22.5, 28.7),
			classroom('595', 37.7, 12.4, 12.1, 12.1),
			classroom('594', 50.2, 12.4, 12, 12.1),
			classroom('593', 62.6, 12.4, 12, 12.1),
			classroom('585', 37.7, 27, 12.1, 10.1),
			classroom('584', 50.2, 27, 12, 10.1),
			classroom('583', 62.6, 27, 12, 10.1),
			facility(['共同', '研究室'], 87.6, 12.4, 12.4, 24.7),
			offices(0, 52, 24.7, 7.7),
			offices(41.4, 52, 33.5, 7.7),
			classroom('講堂', 87.6, 91.7, 12.4, 24.6),
		],
		marks: [],
	},
	{
		id: 'research-1',
		building: '研究棟',
		name: '研究棟 1 階',
		tab: '1',
		width: 54.2,
		height: 62.2,
		slabs: [rect(0, 0, 54.2, 49.8), rect(0, 49.8, 45.7, 12.4)],
		areas: [
			offices(0, 0, 7.9, 62.2),
			offices(16.8, 0, 7.9, 57.5),
			offices(27.2, 0, 7.9, 62.2),
			offices(46.3, 0, 7.9, 46.5),
			hall(['コアスペース'], 8.4, 4, 7.9, 50),
			facility(['実験室'], 35.6, 33.6, 9.2, 14),
		],
		marks: [],
	},
	{
		id: 'research-2',
		building: '研究棟',
		name: '研究棟 2 階',
		tab: '2',
		width: 100,
		height: 62.2,
		slabs: [
			rect(0, 0, 10.4, 62.2),
			rect(10.4, 0, 12.3, 8.1),
			rect(10.4, 49.8, 16.8, 12.4),
			rect(22.7, 5.8, 4.5, 56.4),
			rect(27.2, 28.8, 27, 20.5),
			rect(27.2, 5.8, 8, 15),
			rect(43.6, 0, 10.6, 41),
			rect(54.2, 41, 45.8, 8.3),
			rect(64.6, 41, 35.4, 21.2),
		],
		areas: [
			offices(0, 0, 7.9, 62.2),
			offices(43.6, 0, 10.6, 28.8),
			classroom('R725', 18.8, 16.8, 3.9, 7.6),
			facility(['R731'], 27.2, 33.3, 7.9, 7.7),
			classroom('R781', 64.6, 45.9, 8.2, 16),
			classroom('R782', 73.2, 45.9, 7.9, 16),
			classroom('R791', 90, 41.8, 10, 20.1),
		],
		marks: [{ x: 100, y: 41, label: '本部棟へ' }],
	},
];

/** 全角と半角をそろえ、前後の空白を除く。「E工房(364)」のような括弧の補足は外す */
const normalizeRoomName = (name: string) =>
	name
		.normalize('NFKC')
		.replace(/\s*\(.*\)\s*$/, '')
		.trim();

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
 */
export function findMapRoom(
	name: string,
): { readonly name: string; readonly floor: FloorId; readonly area: MapArea } | null {
	const key = normalizeRoomName(name);
	const found = ROOMS.get(key);
	return found ? { name: key, ...found } : null;
}

export function findMapFloor(id: string): MapFloor | undefined {
	return MAP_FLOORS.find((floor) => floor.id === id);
}
