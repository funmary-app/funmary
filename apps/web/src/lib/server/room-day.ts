// 教室の利用状況の、1 日分。画面のはじめの読み込みと、ほかの日を読み直すエンドポイントで同じ形を返す。
// 時限ごとに分けずに返し、時限の切り替えは画面の中で行う
import { buildRoomUsage } from '@funmary/api';
import { findMapRoom } from '#lib/campus-map.ts';
import { getServices } from '#lib/server/services.ts';
import { subjectPathParams } from '#lib/subject-path.ts';

export function roomDay(date: string) {
	const usage = buildRoomUsage(getServices(), date);
	return {
		date,
		note: usage.note,
		rooms: usage.rooms.map(({ room, lessons }) => ({
			room,
			/** 地図の上の教室の名前。地図にない教室なら null */
			onMap: findMapRoom(room)?.name ?? null,
			lessons: lessons.map((lesson) => ({
				key: String(lesson.subjectId),
				period: lesson.period,
				subjectName: lesson.subjectName,
				subjectPath: subjectPathParams(lesson),
				status: lesson.status,
			})),
		})),
	};
}

export type RoomDay = ReturnType<typeof roomDay>;
