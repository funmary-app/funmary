// 教室の利用状況の画面が、ほかの日を選んだときに読む 1 日分 (JSON)。?date= は "YYYY-MM-DD"
import { error, type RequestHandler } from '@sveltejs/kit';
import { requireSignedIn } from '#lib/server/admin.ts';
import { parseDateParam } from '#lib/server/date-param.ts';
import { roomDay } from '#lib/server/room-day.ts';

export const GET: RequestHandler = ({ locals, url }) => {
	requireSignedIn(locals);
	const date = parseDateParam(url.searchParams.get('date'));
	if (date === null) error(400, '日付が読めません');
	return Response.json(roomDay(date), { headers: { 'cache-control': 'no-store' } });
};
