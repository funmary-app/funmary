// 学内マップのデータ (.layia) を、ビルドのときに図形の並びへ変換する。
// Layia のパーサーは大きいので、端末へ送るコードには変換した結果だけを入れる。
import { basename } from 'node:path';
import layia from '@layia/vite-plugin';
import { LayiaError } from 'layia';

/** @typedef {import('../src/lib/campus-map.ts').MapArea} MapArea */
/** @typedef {import('layia').Building} Building */
/** @typedef {Building['floors'][number]} LayiaFloor */
/** @typedef {LayiaFloor['rooms'][number]} LayiaRoom */
/** @typedef {LayiaFloor['outlines'][number]} LayiaOutline */

/** 升目 1 つの、図の上の大きさ。CampusMap.svelte の文字の大きさや線の太さは、この値を前提にしている */
const CELL = 2;

/** @type {ReadonlySet<string>} */
const AREA_KINDS = new Set(
	/** @satisfies {MapArea['kind'][]} */ ([
		'classroom',
		'office',
		'facility',
		'other',
		'restroom',
		'elevator',
		'stairs',
		'space',
	]),
);

/**
 * 円 (楕円) なら、それを囲む長方形。Layia は、円を上の端から始まる 2 つの半円で表す
 * @param {LayiaRoom | LayiaOutline} area
 */
function ellipseOf({ parts, cuts }) {
	const [path, ...added] = parts;
	if (!path || added.length > 0 || cuts.length > 0 || path.sides.length !== 2) return;
	const [x, top] = path.start;
	const [{ to, arc }, back] = path.sides;
	if (!arc || !back.arc || arc.turn !== 0 || to[0] !== x) return;
	const [rx, ry] = arc.radii;
	if (back.arc.radii[0] !== rx || back.arc.radii[1] !== ry || to[1] - top !== ry * 2) return;
	return { x: (x - rx) * CELL, y: top * CELL, w: rx * 2 * CELL, h: ry * 2 * CELL };
}

/**
 * @param {Pick<LayiaOutline, 'parts' | 'cuts' | 'line'>} area
 * @returns {{ x: number; y: number }[]}
 */
function cornersOf({ parts, cuts, line }) {
	const [path, ...added] = parts;
	if (!path || added.length > 0 || cuts.length > 0 || path.sides.some((side) => side.arc)) {
		throw new LayiaError({ line, message: '学内マップに描けるのは、長方形、多角形、円だけです' });
	}
	const points = [path.start, ...path.sides.map((side) => side.to)];
	const first = path.start;
	const last = path.sides.at(-1)?.to ?? path.start;
	const closed = first[0] === last[0] && first[1] === last[1];
	return points.slice(0, closed ? -1 : undefined).map(([x, y]) => ({ x: x * CELL, y: y * CELL }));
}

/** @param {{ x: number; y: number }[]} corners */
function boundsOf(corners) {
	const xs = corners.map((corner) => corner.x);
	const ys = corners.map((corner) => corner.y);
	const [left, top] = [Math.min(...xs), Math.min(...ys)];
	return { x: left, y: top, w: Math.max(...xs) - left, h: Math.max(...ys) - top };
}

/** @param {LayiaRoom | LayiaOutline} area */
function shapeOf(area) {
	const ellipse = ellipseOf(area);
	if (ellipse) return { ...ellipse, round: true };
	const corners = cornersOf(area);
	const bounds = boundsOf(corners);
	const isRectangle =
		corners.length === 4 &&
		corners.every(
			({ x, y }) =>
				(x === bounds.x || x === bounds.x + bounds.w) &&
				(y === bounds.y || y === bounds.y + bounds.h),
		);
	return isRectangle ? bounds : { ...bounds, outline: corners };
}

/** @param {LayiaRoom} room */
function labelOf({ name, wrap }) {
	return name === '' ? [] : (wrap ?? [name]);
}

/** @param {LayiaRoom} room */
function labelBoxOf({ namePlace, line }) {
	if (!namePlace) return {};
	return { labelBox: boundsOf(cornersOf({ parts: [namePlace], cuts: [], line })) };
}

/**
 * @param {LayiaRoom} room
 * @returns {MapArea}
 */
function areaOf(room) {
	const [kind] = room.kinds;
	if (kind === undefined || !AREA_KINDS.has(kind)) {
		throw new LayiaError({
			line: room.line,
			message: `部屋の種類は、${[...AREA_KINDS].join('、')} のどれかにします`,
		});
	}
	return {
		kind: /** @type {MapArea['kind']} */ (kind),
		label: labelOf(room),
		...shapeOf(room),
		...labelBoxOf(room),
		...(kind === 'classroom' && { room: room.alias[0] ?? room.name }),
	};
}

/**
 * 1 つの建物の地図から、階ごとの図形を作る。
 * 学内マップに描けない部屋は、行番号の付いた LayiaError にする
 * @param {Building} building
 * @param {{ path: string }} file 地図のファイル。階の ID の前半は、拡張子を除いたファイル名にする ("main.layia" の 1 階は "main-1")
 */
export function mapFloors(building, { path }) {
	return building.floors.map((floor) => ({
		id: `${basename(path, '.layia')}-${floor.label}`,
		building: building.name,
		name: floor.name,
		tab: floor.label,
		slabs: floor.outlines.map(shapeOf),
		areas: floor.rooms.filter((room) => room.parts.length > 0).map(areaOf),
		marks: floor.rooms
			.filter((room) => room.parts.length === 0)
			.map(({ at: [x, y], name }) => ({ x: x * CELL, y: y * CELL, label: name })),
	}));
}

/** .layia を import すると、階ごとの図形 (MapFloor の配列) を返す Vite のプラグイン。部屋の重なりなどの警告でもビルドを止める */
export const layiaMaps = () => layia({ denyWarnings: true, transform: mapFloors });
