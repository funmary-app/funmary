// 学内マップの図形。本部棟 1 階から 5 階と、研究棟 1 階、2 階の、部屋の並びを持つ。
// データは、サブモジュールの fun-map/ (https://github.com/funmary-app/fun-map) に建物ごとの .layia がある。ビルドのときに図形へ変換する。

import { splitRoomNames } from '@funmary/core';
import mainFloors from './fun-map/maps/main.layia';
import researchFloors from './fun-map/maps/research.layia';

export type FloorId =
	'main-1' | 'main-2' | 'main-3' | 'main-4' | 'main-5' | 'research-1' | 'research-2';

export interface Rect {
	readonly x: number;
	readonly y: number;
	readonly w: number;
	readonly h: number;
}

/**
 * 床や部屋の形。ふつうは長方形で、斜めの辺がある所だけ outline に頂点を並べ、円は round を付ける。
 * どちらのときも、x, y, w, h は形を囲む長方形
 */
export interface Shape extends Rect {
	readonly outline?: readonly { readonly x: number; readonly y: number }[];
	readonly round?: boolean;
}

/**
 * 図に描く区画。classroom は時間割に出る教室で、授業の有無で色を変える。
 * office は番号のある研究室やゼミ室、facility は名前のある部屋、other は名前を出さない部屋 (倉庫など)。
 * restroom はトイレ、elevator はエレベーター、stairs は階段、space は通路の中の名前のある場所 (床の色のまま、輪郭と名前を出す)
 */
export interface MapArea extends Shape {
	readonly kind:
		'classroom' | 'office' | 'facility' | 'other' | 'restroom' | 'elevator' | 'stairs' | 'space';
	/** 名前を置く長方形。なければ、部屋の真ん中に置く */
	readonly labelBox?: Rect;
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
	/** 床の外形。重なってよい */
	readonly slabs: readonly Shape[];
	readonly areas: readonly MapArea[];
	/** 出入口と、ほかの建物へのつながり。通路の中の、文字の中心の位置 */
	readonly marks: readonly { readonly x: number; readonly y: number; readonly label: string }[];
}

export const MAP_FLOORS: readonly MapFloor[] = [...mainFloors, ...researchFloors];

/** どの階も同じ大きさの枠に描き、階を切り替えても地図の高さが変わらないようにする */
export const MAP_FRAME = {
	width: Math.max(...MAP_FLOORS.flatMap(({ slabs }) => slabs.map((slab) => slab.x + slab.w))),
	height: Math.max(...MAP_FLOORS.flatMap(({ slabs }) => slabs.map((slab) => slab.y + slab.h))),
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
 * findMapRoom('E工房(364)') // => { name: 'エレ工', floor: 'main-3', area: {...} }
 * findMapRoom('494') // => { name: '494C&D', floor: 'main-4', area: {...} }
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
