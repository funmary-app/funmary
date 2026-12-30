// マップ (教室の利用状況と学内マップ)。
import { expect, test } from '@playwright/test';
import { createCourseStore, createSubjectStore } from '@funmary/db';
import { oidc, signIn, useMockOidc, seedSubjects, holdScripts } from './support.ts';

useMockOidc();

test.describe('マップ', () => {
	// 手元では DB が残るので、利用者を毎回変える
	const sub = `e2e-map-${Date.now()}`;
	const email = `${sub}@fun.ac.jp`;

	/** 2026-10-13 (火) の 2 限に 593 で授業がある。594 は 3 限だけ */
	const seedRooms = (
		syllabusId = '900020',
		slots = [
			{ weekday: 2, period: 2, room: '593' },
			{ weekday: 2, period: 3, room: '594' },
		],
	) =>
		seedSubjects((database) => {
			const subjectId = createSubjectStore(database).upsert(
				{
					academicYear: 2026,
					syllabusId,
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
				slots.map((slot) => ({ subjectId, ...slot })),
				{ source: 'pdf', createdBy: null },
				new Date(),
			);
		});

	test('時限を選ぶと、教室を授業の有無で分けて出し、授業の詳細へ移れる', async ({ page }) => {
		await oidc.setIdentity({ sub, email, email_verified: true, hd: 'fun.ac.jp' });
		await signIn(page);
		await expect(page).toHaveURL('/app');
		seedRooms();
		// 同じ授業の同じ時限には教室を 1 つしか登録できないので、地図にない教室は別の授業にする
		seedRooms('900023', [{ weekday: 2, period: 3, room: 'E2E地図にない教室' }]);

		await page.getByRole('link', { name: '教室の利用状況' }).click();
		await expect(page).toHaveURL('/app/map');
		await page.waitForLoadState('networkidle');

		await page.locator('input[type="date"]').fill('2026-10-13');
		await page.getByLabel('時限', { exact: true }).selectOption('2');
		// 選んだ日付と時限は、URL に出さない
		await expect(page).toHaveURL('/app/map');

		const free = page.getByRole('region', { name: /授業なし/ });
		const used = page.getByRole('region', { name: /授業あり/ });
		await expect(free.getByRole('button', { name: '594', exact: true })).toBeVisible();
		await expect(free.getByRole('button', { name: '593', exact: true })).toHaveCount(0);
		// 地図にない教室は、授業のない時限には出さない
		await expect(page.getByText('E2E地図にない教室')).toHaveCount(0);
		await expect(
			used
				.getByRole('listitem')
				.filter({ has: page.getByRole('button', { name: '593', exact: true }) })
				.getByRole('link', { name: '架空の教室演習' }),
		).toBeVisible();

		// 授業のある時限には、地図にない教室も出す
		await page.getByLabel('時限', { exact: true }).selectOption('3');
		const offMap = used.getByRole('listitem').filter({ hasText: 'E2E地図にない教室' });
		await offMap.getByRole('link', { name: '架空の教室演習' }).click();
		await expect(page).toHaveURL('/app/subjects/2026/900023');
	});

	test('一覧の教室を押すと、その教室のある階の地図を開き、その教室に印を付ける', async ({
		page,
	}) => {
		await oidc.setIdentity({ sub, email, email_verified: true, hd: 'fun.ac.jp' });
		await signIn(page);
		// 595 は、3 限だけ授業がある
		seedRooms('900021', [{ weekday: 2, period: 3, room: '595' }]);

		await page.goto('/app/map');
		// 画面の準備 (hydration) が済む前に選ぶと、選んだものが画面に伝わらない
		await page.waitForLoadState('networkidle');
		await page.locator('input[type="date"]').fill('2026-10-13');
		await page.getByLabel('時限', { exact: true }).selectOption('2');
		const map = page.getByRole('region', { name: '学内マップ' });
		await expect(page.getByLabel('階', { exact: true })).toHaveValue('main-3');

		const lists = page
			.getByRole('region', { name: /授業なし/ })
			.or(page.getByRole('region', { name: /授業あり/ }));
		await lists.getByRole('button', { name: '595', exact: true }).click();
		await expect(page).toHaveURL('/app/map');
		await expect(page.getByLabel('階', { exact: true })).toHaveValue('main-5');
		await expect(map.getByRole('button', { name: '595', exact: true })).toHaveAttribute(
			'aria-current',
			'true',
		);

		// 研究棟の階にも切り替えられる
		await page.getByLabel('階', { exact: true }).selectOption('research-2');
		await expect(map.getByRole('button', { name: 'R791' })).toBeVisible();
	});

	test('メニューの「マップ」から開ける', async ({ page }) => {
		await oidc.setIdentity({ sub, email, email_verified: true, hd: 'fun.ac.jp' });
		await signIn(page);

		await page
			.getByRole('navigation', { name: 'メニュー' })
			.getByRole('link', { name: 'マップ' })
			.click();
		await expect(page).toHaveURL('/app/map');
		await expect(
			page.getByRole('navigation', { name: 'メニュー' }).getByRole('link', { name: 'マップ' }),
		).toHaveAttribute('aria-current', 'page');
	});

	test('地図の教室を押すと、その時限の授業を小窓に出す', async ({ page }) => {
		await oidc.setIdentity({ sub, email, email_verified: true, hd: 'fun.ac.jp' });
		await signIn(page);
		seedRooms('900022', [{ weekday: 2, period: 4, room: '363' }]);

		await page.goto('/app/map');
		// 画面の準備 (hydration) が済む前に選ぶと、選んだものが画面に伝わらない
		await page.waitForLoadState('networkidle');
		await page.locator('input[type="date"]').fill('2026-10-13');
		await page.getByLabel('時限', { exact: true }).selectOption('4');
		await page
			.getByRole('region', { name: '学内マップ' })
			.getByRole('button', { name: '363 (授業あり)' })
			.click();
		const dialog = page.getByRole('dialog', { name: '363' });
		await expect(dialog.getByRole('link', { name: '架空の教室演習' })).toBeVisible();
		await dialog.getByRole('button', { name: '閉じる' }).click();
		await expect(dialog).toBeHidden();
	});

	test('画面の準備 (hydration) が済む前に選んだ階と時限は、準備が済んでも戻らない', async ({
		page,
	}) => {
		await oidc.setIdentity({ sub, email, email_verified: true, hd: 'fun.ac.jp' });
		await signIn(page);
		const release = await holdScripts(page);
		await page.goto('/app/map', { waitUntil: 'commit' });
		await page.getByLabel('階', { exact: true }).selectOption('main-5');
		await page.getByLabel('時限', { exact: true }).selectOption('2');

		release();
		// 拡大のボタンは、準備が済んでから効く
		const zoomOut = page.getByRole('button', { name: '縮小' });
		await expect(async () => {
			await page.getByRole('button', { name: '拡大' }).click();
			await expect(zoomOut).toBeEnabled({ timeout: 500 });
		}).toPass();
		await expect(page.getByLabel('階', { exact: true })).toHaveValue('main-5');
		await expect(page.getByLabel('時限', { exact: true })).toHaveValue('2');
		await expect(
			page.getByRole('region', { name: '学内マップ' }).getByRole('button', { name: /^595/ }),
		).toBeVisible();
	});

	test('「その他」では、授業を出さずにその旨を伝える', async ({ page }) => {
		await oidc.setIdentity({ sub, email, email_verified: true, hd: 'fun.ac.jp' });
		await signIn(page);

		await page.goto('/app/map');
		// 画面の準備 (hydration) が済む前に選ぶと、選んだものが画面に伝わらない
		await page.waitForLoadState('networkidle');
		await page.getByLabel('時限', { exact: true }).selectOption('other');
		await expect(page.getByText('1 限より前と 6 限より後の授業は、まだ出せません。')).toBeVisible();
		await expect(page.getByRole('region', { name: /授業あり/ })).toHaveCount(0);
	});

	test('授業の詳細の教室名から、その教室の地図を開ける', async ({ page }) => {
		await oidc.setIdentity({ sub, email, email_verified: true, hd: 'fun.ac.jp' });
		await signIn(page);
		seedRooms('900021', [{ weekday: 2, period: 3, room: '595' }]);

		await page.goto('/app/subjects/2026/900021');
		await page.getByRole('link', { name: '595', exact: true }).click();
		await expect(page).toHaveURL('/app/map');
		const map = page.getByRole('region', { name: '学内マップ' });
		await expect(page.getByLabel('階', { exact: true })).toHaveValue('main-5');
		await expect(map.getByRole('button', { name: '595', exact: true })).toHaveAttribute(
			'aria-current',
			'true',
		);
	});
});
