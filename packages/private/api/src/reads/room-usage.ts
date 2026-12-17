// 教室の利用状況。その日に、どの教室でどの授業があるかを、全科目の時間割の枠から作る。
// 分かるのは時間割の枠が登録された授業だけで、授業以外の教室の予約は含まない。
import { academicYearOf, isSubjectSearchable, roomUsage, type CalendarDate } from '@funmary/core';
import type { CourseStore, SubjectStore } from '@funmary/db';
import {
	listPeriods,
	toPublicDay,
	toPublicLesson,
	type PublicDay,
	type PublicLesson,
} from './public-data.ts';
import {
	expandSubjects,
	type DayNote,
	type TimetableLesson,
	type TimetableSources,
} from './user-timetable.ts';

export interface RoomUsageSources extends Pick<
	TimetableSources,
	'classChanges' | 'academicCalendar' | 'holidays' | 'estimateHolidays'
> {
	readonly courses: Pick<CourseStore, 'listSlotsIn'>;
	readonly subjects: Pick<SubjectStore, 'listSummaries'>;
}

export interface RoomUsageDay {
	readonly date: CalendarDate;
	/** 祝日や全学の休講日など、その日の事情。なければ null */
	readonly note: DayNote | null;
	/** 時間割の枠にある教室ごとの、その日の授業。休講の授業は含まない */
	readonly rooms: readonly {
		readonly room: string;
		readonly lessons: readonly TimetableLesson[];
	}[];
}

/**
 * その日の、教室ごとの授業。履修登録の有無に関わらず、その年度の全科目の共有の枠から作る。
 * 利用者が足した科目は、「科目を探す」に出るもの (公開のもの) だけを含める。
 *
 * @example
 * const day = buildRoomUsage(sources, '2026-10-13');
 * const free = day.rooms.filter((r) => !r.lessons.some((l) => l.period === 3));
 */
export function buildRoomUsage(sources: RoomUsageSources, date: CalendarDate): RoomUsageDay {
	const year = academicYearOf(date);
	const slots = sources.courses.listSlotsIn(year);
	const subjects = sources.subjects
		.listSummaries(year)
		.filter(isSubjectSearchable)
		.map((subject) => ({
			subject,
			slots: slots.filter((slot) => slot.subjectId === subject.id),
		}))
		.filter(({ slots: subjectSlots }) => subjectSlots.length > 0);
	const timetable = expandSubjects(sources, subjects, { start: date, end: date });
	return {
		date,
		note: timetable.notes.get(date) ?? null,
		rooms: roomUsage(
			subjects.flatMap(({ slots: subjectSlots }) => subjectSlots.map((slot) => slot.room)),
			timetable.lessons,
		),
	};
}

export interface PublicRoomUsage {
	readonly date: CalendarDate;
	/** 祝日や全学の休講日など、その日の事情。なければ null */
	readonly day: PublicDay | null;
	/** 分けるのに使った時限。省いたときは null で、その日一日で分ける */
	readonly period: number | null;
	/** 授業のある教室と、その授業。教室の名前の順 */
	readonly used: readonly { readonly room: string; readonly lessons: readonly PublicLesson[] }[];
	/** 授業のない教室の名前。時間割の枠に出てくる教室のうち、授業のないもの */
	readonly free: readonly string[];
}

/**
 * 公開 API と MCP が返す、教室の利用状況。時限を指定すると、その時限に授業のある教室とない教室に分ける。
 * 省くと、その日のどこかの時限に授業のある教室と、一日中ない教室に分ける。
 *
 * @example
 * const { free } = getPublicRoomUsage(sources, { date: '2026-10-13', period: 3 });
 * // => 3 限に授業のない教室の名前
 */
export function getPublicRoomUsage(
	sources: RoomUsageSources,
	query: { readonly date: CalendarDate; readonly period?: number | undefined },
): PublicRoomUsage {
	const usage = buildRoomUsage(sources, query.date);
	const periods = listPeriods();
	const rooms = usage.rooms.map(({ room, lessons }) => ({
		room,
		lessons: lessons
			.filter((lesson) => query.period === undefined || lesson.period === query.period)
			.map((lesson) => toPublicLesson(lesson, periods)),
	}));
	return {
		date: query.date,
		day: usage.note ? toPublicDay(query.date, usage.note) : null,
		period: query.period ?? null,
		used: rooms.filter(({ lessons }) => lessons.length > 0),
		free: rooms.filter(({ lessons }) => lessons.length === 0).map(({ room }) => room),
	};
}
