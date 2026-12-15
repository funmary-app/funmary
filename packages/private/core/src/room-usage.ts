// 教室ごとの授業の有無。教室の利用状況の画面が、その日の時限ごとに使う。
import type { LessonStatus } from './timetable.ts';

export interface RoomUsage<T> {
	readonly room: string;
	readonly lessons: readonly T[];
}

const ONLINE = /^(オンライン|online)$/i;

/**
 * 時間割の枠の教室の欄を、教室ごとに分ける。全角と半角はそろえ、オンラインは教室ではないので除く。
 *
 * @example
 * splitRoomNames('363, 364・ｱﾄﾘｴ') // => ['363', '364', 'アトリエ']
 * splitRoomNames('講堂/ｵﾝﾗｲﾝ') // => ['講堂']
 */
export function splitRoomNames(room: string | null): string[] {
	if (room === null) return [];
	return room
		.normalize('NFKC')
		.split(/[,、・/]/)
		.map((name) => name.trim())
		.filter((name) => name !== '' && !ONLINE.test(name));
}

const NUMBERED_ROOM = /^\d+$/;

function compareRoomNames(a: string, b: string): number {
	const aNumbered = NUMBERED_ROOM.test(a);
	const bNumbered = NUMBERED_ROOM.test(b);
	if (aNumbered && bNumbered) return Number(a) - Number(b);
	if (aNumbered !== bNumbered) return aNumbered ? -1 : 1;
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
