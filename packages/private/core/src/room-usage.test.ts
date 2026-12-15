import { describe, expect, it } from 'vitest';
import { roomUsage } from './room-usage.ts';
import type { LessonStatus } from './timetable.ts';

const lesson = (room: string | null, subject: string, status: LessonStatus = 'normal') => ({
	room,
	subject,
	status,
});

describe('roomUsage', () => {
	it('授業のない教室も、授業のある教室と並べて出す', () => {
		const math = lesson('363', '解析学');
		expect(roomUsage(['363', '364'], [math])).toEqual([
			{ room: '363', lessons: [math] },
			{ room: '364', lessons: [] },
		]);
	});

	it('1 つの枠に書かれた複数の教室は、それぞれの教室の授業として数える', () => {
		const project = lesson('363, 364、ｱﾄﾘｴ', 'システム情報科学実習');
		expect(roomUsage([], [project])).toEqual([
			{ room: '363', lessons: [project] },
			{ room: '364', lessons: [project] },
			{ room: 'アトリエ', lessons: [project] },
		]);
	});

	it('全角と半角の違いだけの教室名は、同じ教室にまとめる', () => {
		const math = lesson('３６３', '解析学');
		expect(roomUsage(['363'], [math])).toEqual([{ room: '363', lessons: [math] }]);
	});

	it('オンラインは教室に数えない', () => {
		expect(roomUsage(['講堂/ｵﾝﾗｲﾝ', 'オンライン'], [])).toEqual([{ room: '講堂', lessons: [] }]);
	});

	it('休講の授業は、その教室を使わないものとする', () => {
		expect(roomUsage(['363'], [lesson('363', '解析学', 'cancelled')])).toEqual([
			{ room: '363', lessons: [] },
		]);
	});

	it('教室は、番号の教室を番号の順に、名前の教室をその後に並べる', () => {
		const rooms = ['大講義室', '1001', '595', 'E工房', '363'];
		expect(roomUsage(rooms, []).map((usage) => usage.room)).toEqual([
			'363',
			'595',
			'1001',
			'E工房',
			'大講義室',
		]);
	});
});
