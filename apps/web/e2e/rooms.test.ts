// 教室の利用状況。
import { expect, test } from '@playwright/test';
import { createCourseStore, createSubjectStore } from '@funmary/db';
import { oidc, signIn, useMockOidc, seedSubjects } from './support.ts';

useMockOidc();

test.describe('教室の利用状況', () => {
	// 手元では DB が残るので、利用者を毎回変える
	const sub = `e2e-rooms-${Date.now()}`;
	const email = `${sub}@fun.ac.jp`;

	/** 2026-10-13 (火) の 2 限に、架空の教室 A で授業がある。教室 B は 3 限だけ */
	const seedRooms = () =>
		seedSubjects((database) => {
			const subjectId = createSubjectStore(database).upsert(
				{
					academicYear: 2026,
					syllabusId: '900020',
					name: '架空の教室演習',
					teacher: null,
					credits: 2,
					term: 'fall',
					attributes: {},
					syllabus: {},
					syllabusUrl: null,
				},
				new Date(),
			);
			createCourseStore(database).addSharedSlots(
				[
					{ subjectId, weekday: 2, period: 2, room: 'E2E教室A' },
					{ subjectId, weekday: 2, period: 3, room: 'E2E教室B' },
				],
				{ source: 'pdf', createdBy: null },
				new Date(),
			);
		});

	test('時限を選ぶと、授業のない教室と授業のある教室を分けて出し、授業の詳細へ移れる', async ({
		page,
	}) => {
		await oidc.setIdentity({ sub, email, email_verified: true, hd: 'fun.ac.jp' });
		await signIn(page);
		await expect(page).toHaveURL('/app');
		seedRooms();

		await page.getByRole('link', { name: '教室の利用状況' }).click();
		await expect(page).toHaveURL('/app/rooms');

		await page.goto('/app/rooms?date=2026-10-13');
		await page.getByRole('link', { name: '2 限' }).click();
		await expect(page).toHaveURL('/app/rooms?date=2026-10-13&period=2');

		const free = page.getByRole('region', { name: /授業なし/ });
		const used = page.getByRole('region', { name: /授業あり/ });
		await expect(free.getByText('E2E教室B')).toBeVisible();
		await expect(free.getByText('E2E教室A')).toHaveCount(0);
		const roomA = used.getByRole('listitem').filter({ hasText: 'E2E教室A' });
		await roomA.getByRole('link', { name: '架空の教室演習' }).click();
		await expect(page).toHaveURL('/app/subjects/2026/900020');
	});
});
