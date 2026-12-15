// 教室の利用状況。?date= の日の ?period= の時限に、授業のある教室とない教室を出す。
// ?period= は 1 から 6 の時限のほか、now (今。今日だけ) と other (1 限より前と 6 限より後)。
// 省けば、今日なら now、ほかの日なら 1 限。now で授業の時間でないときと other は、出せる授業がない。
// ?room= の教室を地図で示す。地図の階は ?floor=、なければ選んだ教室の階、それもなければ本部棟 3 階
import { redirect, type ServerLoad } from '@sveltejs/kit';
import { buildRoomUsage } from '@funmary/api';
import { DEFAULT_PERIODS, addDays, findPeriod, jstDateTime } from '@funmary/core';
import { findMapFloor, findMapRoom } from '#lib/campus-map.ts';
import { periodNow } from '#lib/current-period.ts';
import { requireSignedIn } from '#lib/server/admin.ts';
import { parseDateParam } from '#lib/server/date-param.ts';
import { getServices } from '#lib/server/services.ts';
import { subjectPathParams } from '#lib/subject-path.ts';

export const load: ServerLoad = ({ locals, url }) => {
	requireSignedIn(locals);
	const now = jstDateTime(new Date());
	const dateParam = url.searchParams.get('date');
	const date = parseDateParam(dateParam);
	if (dateParam !== null && date === null) redirect(303, '/app/rooms');
	const day = date ?? now.date;

	const isToday = day === now.date;
	const selection = parseSelection(url.searchParams.get('period'), isToday);
	if (selection === undefined) {
		redirect(303, date === null ? '/app/rooms' : `/app/rooms?date=${date}`);
	}
	/** 授業を出す時限。出せる授業がないときは null */
	const period =
		selection === 'now'
			? periodNow(DEFAULT_PERIODS, now.time)
			: selection === 'other'
				? null
				: selection;

	const usage = buildRoomUsage(getServices(), day);
	const rooms = usage.rooms.map(({ room, lessons }) => ({
		room,
		lessons: lessons
			.filter((lesson) => lesson.period === period)
			.map((lesson) => ({
				key: `${lesson.subjectId}`,
				subjectName: lesson.subjectName,
				subjectPath: subjectPathParams(lesson),
				status: lesson.status,
			})),
	}));

	const selected = findMapRoom(url.searchParams.get('room') ?? '');
	const floor =
		findMapFloor(url.searchParams.get('floor') ?? '') ?? findMapFloor(selected?.floor ?? 'main-3')!;
	const usedRooms = rooms.flatMap((room) => {
		const onMap = room.lessons.length > 0 ? findMapRoom(room.room) : null;
		return onMap ? [onMap.name] : [];
	});

	return {
		date: day,
		today: now.date,
		previous: addDays(day, -1),
		next: addDays(day, 1),
		selection,
		period,
		periods: DEFAULT_PERIODS,
		note: usage.note,
		floor: floor.id,
		selectedRoom: selected?.name ?? null,
		selectedFloor: selected?.floor ?? null,
		usedRooms,
		free: rooms
			.filter((room) => room.lessons.length === 0)
			.map((room) => ({ room: room.room, onMap: findMapRoom(room.room)?.name ?? null })),
		used: rooms
			.filter((room) => room.lessons.length > 0)
			.map((room) => ({ ...room, onMap: findMapRoom(room.room)?.name ?? null })),
	};
};

/** ?period= を読む。省けば今日は now、ほかの日は 1 限。読めない値と、今日でない日の now は undefined */
function parseSelection(
	param: string | null,
	isToday: boolean,
): number | 'now' | 'other' | undefined {
	if (param === null) return isToday ? 'now' : 1;
	if (param === 'other') return 'other';
	if (param === 'now') return isToday ? 'now' : undefined;
	return findPeriod(Number(param))?.number;
}
