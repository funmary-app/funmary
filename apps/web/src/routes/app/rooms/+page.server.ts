// 教室の利用状況。?date= の日の ?period= の時限に、授業のある教室とない教室を出す。
// 日付を省けば今日、時限を省けば今日なら授業中か次の時限、ほかの日なら 1 限
import { redirect, type ServerLoad } from '@sveltejs/kit';
import { buildRoomUsage } from '@funmary/api';
import { DEFAULT_PERIODS, addDays, findPeriod, jstDateTime } from '@funmary/core';
import { currentOrNextPeriod } from '#lib/current-period.ts';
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

	const periodParam = url.searchParams.get('period');
	const requested = periodParam === null ? undefined : findPeriod(Number(periodParam));
	if (periodParam !== null && requested === undefined) {
		redirect(303, date === null ? '/app/rooms' : `/app/rooms?date=${date}`);
	}
	const period =
		requested?.number ?? (day === now.date ? currentOrNextPeriod(DEFAULT_PERIODS, now.time) : 1);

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

	return {
		date: day,
		today: now.date,
		previous: addDays(day, -1),
		next: addDays(day, 1),
		period,
		periods: DEFAULT_PERIODS,
		note: usage.note,
		free: rooms.filter((room) => room.lessons.length === 0).map((room) => room.room),
		used: rooms.filter((room) => room.lessons.length > 0),
	};
};
