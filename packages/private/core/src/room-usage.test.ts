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

	it('ポータルの「494C&D」と時間割の PDF の「494」は、ふだんの呼び方の「494C&D」にまとめる', () => {
		const portal = lesson('494C&D', '英語');
		const pdf = lesson('494', '英語');
		expect(roomUsage(['494', '495'], [portal, pdf])).toEqual([
			{ room: '494C&D', lessons: [portal, pdf] },
			{ room: '495C&D', lessons: [] },
		]);
	});

	it('「オンライン (593)」のように教室が添えてあれば、その教室で授業があるものとする', () => {
		const online = lesson('オンライン (593)', '情報表現基礎');
		expect(roomUsage([], [online, lesson('ｵﾝﾗｲﾝ(594)', '情報表現基礎')])).toEqual([
			{ room: '593', lessons: [online] },
			{ room: '594', lessons: [expect.objectContaining({ room: 'ｵﾝﾗｲﾝ(594)' })] },
		]);
	});

	it('時間割の PDF の「E工房」と「E工房(364)」は、364 とは別の教室のエレ工にまとめる', () => {
		const workshop = lesson('E工房(364)', '電子工学実験');
		expect(roomUsage(['E工房', '364'], [workshop])).toEqual([
			{ room: '364', lessons: [] },
			{ room: 'エレ工', lessons: [workshop] },
		]);
	});

	it('休講の授業は、その教室を使わないものとする', () => {
		expect(roomUsage(['363'], [lesson('363', '解析学', 'cancelled')])).toEqual([
			{ room: '363', lessons: [] },
		]);
	});

	it('教室は、番号の教室を番号の順に、名前の教室をその後に並べる', () => {
		const rooms = ['大講義室', '1001', '595', 'エレ工', '494C&D', '363'];
		expect(roomUsage(rooms, []).map((usage) => usage.room)).toEqual([
			'363',
			'494C&D',
			'595',
			'1001',
			'エレ工',
			'大講義室',
		]);
	});
});
