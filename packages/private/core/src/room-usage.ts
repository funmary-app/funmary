// 教室ごとの授業の有無。教室の利用状況の画面が、その日の時限ごとに使う。
import type { LessonStatus } from './timetable.ts';

export interface RoomUsage<T> {
	readonly room: string;
	readonly lessons: readonly T[];
}

const ONLINE = /^(?:オンライン|online)$/i;
/** 「オンライン (593)」。教室から配信するので、その教室を使う */
const ONLINE_FROM_ROOM = /^(?:オンライン|online)\s*\((.+)\)$/i;
/**
 * 教室名の後ろの括弧の補足。時間割の PDF の「E工房(364)」は、エレ工が 364 と別の教室なので、
 * 括弧の中を教室に数えずに外す
 */
const TRAILING_NOTE = /\s*\(.*\)$/;
/** 時間割の PDF は「E工房」と書く。学生の呼び方のエレ工にそろえる */
const ELECTRONICS_WORKSHOP = 'E工房';
/** ポータルは「494C&D」、時間割の PDF は「494」と書く。区画の記号を一度外して番号にする */
const ROOM_SECTIONS = /^(\d+)[A-Z](?:&[A-Z])*$/;
/** 区画に分かれた教室は、区画の記号まで付けて呼ぶことが多いので、その呼び方にそろえる */
const SECTIONED_ROOMS = new Map([
	['494', '494C&D'],
	['495', '495C&D'],
]);

/** 1 つの教室名を、同じ教室なら同じ名前になる形にする。教室でないもの (オンラインだけ) は null */
function canonicalRoomName(name: string): string | null {
	const trimmed = name.trim();
	const fromRoom = ONLINE_FROM_ROOM.exec(trimmed)?.[1];
	if (fromRoom !== undefined) return canonicalRoomName(fromRoom);
	if (trimmed === '' || ONLINE.test(trimmed)) return null;
	const withoutNote = trimmed.replace(TRAILING_NOTE, '') || trimmed;
	if (withoutNote === ELECTRONICS_WORKSHOP) return 'エレ工';
	const number = ROOM_SECTIONS.exec(withoutNote)?.[1] ?? withoutNote;
	return SECTIONED_ROOMS.get(number) ?? number;
}

/**
 * 時間割の枠の教室の欄を、教室ごとに分ける。全角と半角はそろえ、オンラインは教室ではないので除く。
 * 同じ教室の書き方の違い (「494」と「494C&D」、「E工房(364)」と「E工房」と「エレ工」) は、1 つの名前にそろえる。
 *
 * @example
 * splitRoomNames('363, 364・ｱﾄﾘｴ') // => ['363', '364', 'アトリエ']
 * splitRoomNames('講堂/ｵﾝﾗｲﾝ') // => ['講堂']
 * splitRoomNames('オンライン (593)、494') // => ['593', '494C&D']
 */
export function splitRoomNames(room: string | null): string[] {
	if (room === null) return [];
	return room
		.normalize('NFKC')
		.split(/[,、・/]/)
		.flatMap((name) => canonicalRoomName(name) ?? []);
}

/** 「494C&D」のような区画の記号付きも、番号の教室として番号の順に並べる */
const ROOM_NUMBER = /^\d+/;

function compareRoomNames(a: string, b: string): number {
	const aNumber = ROOM_NUMBER.exec(a)?.[0];
	const bNumber = ROOM_NUMBER.exec(b)?.[0];
	if (aNumber !== undefined && bNumber !== undefined) return Number(aNumber) - Number(bNumber);
	if (aNumber !== bNumber) return aNumber !== undefined ? -1 : 1;
	return a.localeCompare(b, 'ja');
}

/**
 * 時間割の枠に書かれた教室と、展開した授業から、教室ごとの授業の一覧を作る。
 * 授業のない教室も lessons を空にして並べる。休講の授業は、教室を使わないものとして除く。
 * 教室は、番号の教室を番号の順に、名前の教室をその後に並べる。
 *
 * @example
 * roomUsage(['363', '364'], [{ room: '363', status: 'normal' }])
 * // => [{ room: '363', lessons: [...] }, { room: '364', lessons: [] }]
 */
export function roomUsage<
	T extends { readonly room: string | null; readonly status: LessonStatus },
>(knownRooms: Iterable<string | null>, lessons: readonly T[]): RoomUsage<T>[] {
	const byRoom = new Map<string, T[]>();
	for (const room of knownRooms) {
		for (const name of splitRoomNames(room)) if (!byRoom.has(name)) byRoom.set(name, []);
	}
	for (const lesson of lessons) {
		if (lesson.status === 'cancelled') continue;
		for (const name of splitRoomNames(lesson.room)) {
			byRoom.set(name, [...(byRoom.get(name) ?? []), lesson]);
		}
	}
	return [...byRoom]
		.sort(([a], [b]) => compareRoomNames(a, b))
		.map(([room, roomLessons]) => ({ room, lessons: roomLessons }));
}
