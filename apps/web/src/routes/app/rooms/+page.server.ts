// 教室の利用状況。はじめは今日の分を返し、時限、階、教室の切り替えと、ほかの日の読み直しは画面の中で行う。
// 選んだものを URL に出さないので、ほかの画面から教室を指して開くときは、移動の state で教室を渡す
import type { ServerLoad } from '@sveltejs/kit';
import { DEFAULT_PERIODS, jstDateTime } from '@funmary/core';
import { periodNow } from '#lib/current-period.ts';
import { requireSignedIn } from '#lib/server/admin.ts';
import { roomDay } from '#lib/server/room-day.ts';

export const load: ServerLoad = ({ locals }) => {
	requireSignedIn(locals);
	const now = jstDateTime(new Date());
	return {
		today: now.date,
		/** 今の時限。授業の時間でなければ null */
		nowPeriod: periodNow(DEFAULT_PERIODS, now.time),
		periods: DEFAULT_PERIODS,
		day: roomDay(now.date),
	};
};
