import { detectChanges, type ClassChange } from '@funmary/core';
import {
	createAcademicCalendarStore,
	createClassChangeStore,
	createCourseStore,
	createHolidayStore,
	createSubjectStore,
	type Database,
} from '@funmary/db';
import { useTestDatabase } from '@funmary/db/testing';
import { describe, expect, it } from 'vitest';
import { buildRoomUsage, getPublicRoomUsage, type RoomUsageSources } from './room-usage.ts';

let database: Database;
useTestDatabase('funmary-room-usage-', (db) => (database = db));

const NOW = new Date('2026-09-27T00:00:00Z');

function sources(): RoomUsageSources {
	return {
		courses: createCourseStore(database),
		subjects: createSubjectStore(database),
		classChanges: createClassChangeStore(database),
		academicCalendar: createAcademicCalendarStore(database),
		holidays: createHolidayStore(database),
		estimateHolidays: () => [],
	};
}

/** 履修登録はせずに、科目と共有の枠だけを足す */
function addSubject(
	subject: { syllabusId: string; name: string },
	slots: { weekday: number; period: number; room: string | null }[],
): number {
	const subjectId = createSubjectStore(database).upsert(
		{
			academicYear: 2026,
			term: 'fall',
			...subject,
			teacher: null,
			credits: 2,
			attributes: {},
			syllabus: {},
			syllabusUrl: null,
		},
		NOW,
	);
	createCourseStore(database).addSharedSlots(
		slots.map((slot) => ({ subjectId, ...slot })),
		{ source: 'pdf', createdBy: null },
		NOW,
	);
	return subjectId;
}

function applyChanges(
	changes: { kind: ClassChange['kind']; period: number; lessonName: string; room: string | null }[],
	subjectIds: Map<string, number>,
) {
	const detected = detectChanges({
		previous: [],
		scraped: changes.map((change) => ({
			...change,
			date: '2026-10-13',
			teacher: null,
			campus: null,
			fromRoom: null,
			comment: null,
			makeupPlan: null,
		})),
		today: '2026-10-01',
	});
	if (detected.kind !== 'ok') throw new Error('ok のはず');
	const store = createClassChangeStore(database);
	store.apply(detected.next, NOW);
	for (const [name, id] of subjectIds) store.assignSubject(name, id);
}

const roomsWithLessons = (usage: ReturnType<typeof buildRoomUsage>) =>
	usage.rooms.map(({ room, lessons }) => [
		room,
		lessons.map((lesson) => `${lesson.period}:${lesson.subjectName}:${lesson.status}`),
	]);

describe('buildRoomUsage', () => {
	it('履修登録の有無に関わらず、その日の全科目の授業を、休講と教室変更と補講を反映して教室ごとに出す', () => {
		// 2026-10-13 は火曜
		const english = addSubject({ syllabusId: '100001', name: '架空の英語' }, [
			{ weekday: 2, period: 1, room: '363' },
		]);
		const algebra = addSubject({ syllabusId: '100002', name: '架空の代数' }, [
			{ weekday: 2, period: 2, room: '364' },
		]);
		const physics = addSubject({ syllabusId: '100003', name: '架空の物理' }, [
			{ weekday: 2, period: 3, room: '484, 485' },
			{ weekday: 3, period: 1, room: '595' },
		]);
		applyChanges(
			[
				{ kind: 'cancellation', period: 1, lessonName: '架空の英語', room: null },
				{ kind: 'roomChange', period: 2, lessonName: '架空の代数', room: '595' },
				{ kind: 'makeup', period: 4, lessonName: '架空の物理', room: '363' },
			],
			new Map([
				['架空の英語', english],
				['架空の代数', algebra],
				['架空の物理', physics],
			]),
		);

		const usage = buildRoomUsage(sources(), '2026-10-13');

		expect(usage.note).toBeNull();
		expect(roomsWithLessons(usage)).toEqual([
			['363', ['4:架空の物理:makeup']],
			['364', []],
			['484', ['3:架空の物理:normal']],
			['485', ['3:架空の物理:normal']],
			['595', ['2:架空の代数:roomChanged']],
		]);
	});

	it('利用者が足した科目は、公開しているものだけを出す', () => {
		addSubject({ syllabusId: '100001', name: '架空の英語' }, [
			{ weekday: 2, period: 1, room: '363' },
		]);
		const subjects = createSubjectStore(database);
		const courses = createCourseStore(database);
		for (const [name, visibility] of [
			['公開のゼミ', 'public'],
			['限定公開のゼミ', 'link'],
			['非公開のゼミ', 'private'],
		] as const) {
			const id = subjects.createUserSubject(
				{ academicYear: 2026, name, term: 'fall', teacher: null },
				null,
				NOW,
			);
			subjects.setVisibility(id, visibility);
			courses.addSharedSlots(
				[{ subjectId: id, weekday: 2, period: 5, room: `${name}の部屋` }],
				{ source: 'manual', createdBy: null },
				NOW,
			);
		}

		expect(roomsWithLessons(buildRoomUsage(sources(), '2026-10-13'))).toEqual([
			['363', ['1:架空の英語:normal']],
			['公開のゼミの部屋', ['5:公開のゼミ:normal']],
		]);
	});

	it('祝日は授業を出さず、教室だけを並べて、その日の事情を添える', () => {
		addSubject({ syllabusId: '100001', name: '架空の代数' }, [
			{ weekday: 1, period: 1, room: '363' },
		]);
		createHolidayStore(database).replaceAll('cabinetOffice', [
			{ date: '2026-10-12', name: 'スポーツの日' },
		]);

		const usage = buildRoomUsage(sources(), '2026-10-12');

		expect(usage.note).toEqual({ kind: 'holiday', name: 'スポーツの日' });
		expect(roomsWithLessons(usage)).toEqual([['363', []]]);
	});
});

describe('getPublicRoomUsage', () => {
	const addTuesdayLessons = () => {
		// 2026-10-13 は火曜
		addSubject({ syllabusId: '100001', name: '架空の英語' }, [
			{ weekday: 2, period: 1, room: '363' },
		]);
		addSubject({ syllabusId: '100002', name: '架空の物理' }, [
			{ weekday: 2, period: 3, room: '484, 485' },
		]);
		addSubject({ syllabusId: '100003', name: '架空の代数' }, [
			{ weekday: 3, period: 3, room: '595' },
		]);
	};

	it('時限を指定すると、その時限に授業のある教室と、ない教室に分け、授業に時刻を添える', () => {
		addTuesdayLessons();

		const usage = getPublicRoomUsage(sources(), { date: '2026-10-13', period: 3 });

		expect(usage.date).toBe('2026-10-13');
		expect(usage.period).toBe(3);
		expect(usage.day).toBeNull();
		expect(
			usage.used.map(({ room, lessons }) => [
				room,
				lessons.map((lesson) => [lesson.subjectName, lesson.start, lesson.end]),
			]),
		).toEqual([
			['484', [['架空の物理', '13:10', '14:40']]],
			['485', [['架空の物理', '13:10', '14:40']]],
		]);
		expect(usage.free).toEqual(['363', '595']);
	});

	it('時限を省くと、その日のどこかの時限に授業のある教室と、一日中ない教室に分ける', () => {
		addTuesdayLessons();

		const usage = getPublicRoomUsage(sources(), { date: '2026-10-13' });

		expect(usage.period).toBeNull();
		expect(usage.used.map(({ room }) => room)).toEqual(['363', '484', '485']);
		expect(usage.free).toEqual(['595']);
	});

	it('祝日は、その日の事情を添え、すべての教室を授業なしにする', () => {
		addSubject({ syllabusId: '100001', name: '架空の代数' }, [
			{ weekday: 1, period: 1, room: '363' },
		]);
		createHolidayStore(database).replaceAll('cabinetOffice', [
			{ date: '2026-10-12', name: 'スポーツの日' },
		]);

		const usage = getPublicRoomUsage(sources(), { date: '2026-10-12', period: 1 });

		expect(usage.day).toEqual({ date: '2026-10-12', kind: 'holiday', name: 'スポーツの日' });
		expect(usage.used).toEqual([]);
		expect(usage.free).toEqual(['363']);
	});
});
