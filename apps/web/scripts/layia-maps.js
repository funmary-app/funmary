// 学内マップのデータ (.layia) を、ビルドのときに図形の並びへ変換する。
// Layia のパーサーは大きいので、端末へ送るコードには変換した結果だけを入れる。
import { basename } from 'node:path';
import { LayiaError, check, parse } from 'layia';

/** @typedef {import('../src/lib/campus-map.ts').MapArea} MapArea */
/** @typedef {import('../src/lib/campus-map.ts').MapFloor} MapFloor */
/** @typedef {ReturnType<typeof parse>['floors'][number]} LayiaFloor */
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

/** 文字を置く長方形の書き方。例: "12,50 3x6" */
const LABEL_BOX = /^(\d+),(\d+) (\d+)x(\d+)$/;

/**
 * @param {LayiaRoom | LayiaOutline} area
 * @returns {{ x: number; y: number }[]}
 */
function cornersOf({ parts, cuts, line }) {
	const [path, ...added] = parts;
	if (!path || added.length > 0 || cuts.length > 0 || path.sides.some((side) => side.arc)) {
		throw new LayiaError({ line, message: '学内マップに描けるのは、長方形と多角形だけです' });
	}
	const points = [path.start, ...path.sides.map((side) => side.to)];
	const [first, last] = [path.start, points[points.length - 1]];
	const closed = first[0] === last[0] && first[1] === last[1];
	return points.slice(0, closed ? -1 : undefined).map(([x, y]) => ({ x: x * CELL, y: y * CELL }));
}

/** @param {LayiaRoom | LayiaOutline} area */
function shapeOf(area) {
	const corners = cornersOf(area);
	const xs = corners.map((corner) => corner.x);
	const ys = corners.map((corner) => corner.y);
	const [left, right] = [Math.min(...xs), Math.max(...xs)];
	const [top, bottom] = [Math.min(...ys), Math.max(...ys)];
	const bounds = { x: left, y: top, w: right - left, h: bottom - top };
	const isRectangle =
		corners.length === 4 &&
		corners.every(({ x, y }) => (x === left || x === right) && (y === top || y === bottom));
	return isRectangle ? bounds : { ...bounds, outline: corners };
}

/** @param {LayiaRoom} room */
function labelOf({ name, custom, line }) {
	const lines = custom.get('x-funmary-lines');
	if (lines === undefined) return name === '' ? [] : [name];
	const label = String(lines).split('/');
	if (label.join('') !== name) {
		throw new LayiaError({ line, message: `x-funmary-lines をつなげても「${name}」になりません` });
	}
	return label;
}

/** @param {LayiaRoom} room */
function labelBoxOf({ custom, line }) {
	const value = custom.get('x-funmary-label-box');
	if (value === undefined) return {};
	const match = LABEL_BOX.exec(String(value));
	if (!match) {
		throw new LayiaError({ line, message: 'x-funmary-label-box は "12,50 3x6" のように書きます' });
	}
	const [x, y, w, h] = match.slice(1).map((number) => Number(number) * CELL);
	return { x, y, w, h };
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
 * 1 つの建物の .layia から、階ごとの図形を作る。
 * 書き間違いと、部屋の重なりなどの警告は、行番号の付いた LayiaError にする
 * @param {string} source
 * @param {string} buildingId 階の ID の前半。"main" なら、1 階は "main-1" になる
 */
export function mapFloors(source, buildingId) {
	const building = parse(source);
	const [warning] = check(source);
	if (warning) throw new LayiaError(warning);
	return building.floors.map((floor) => ({
		id: `${buildingId}-${floor.label}`,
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

/**
 * .layia を import すると、階ごとの図形 (MapFloor の配列) を返す Vite のプラグイン
 * @returns {import('vite').Plugin}
 */
export function layiaMaps() {
	return {
		name: 'funmary-layia-maps',
		transform(source, id) {
			if (!id.endsWith('.layia')) return;
			try {
				const floors = mapFloors(source, basename(id, '.layia'));
				return { code: `export default ${JSON.stringify(floors)};`, map: null };
			} catch (error) {
				if (!(error instanceof LayiaError)) throw error;
				this.error({ message: error.message, loc: { file: id, line: error.line, column: 0 } });
			}
		},
	};
}
