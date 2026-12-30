// DB を使うテストが共有する部品。一時的な DB と、そこに入れる架空の利用者と科目。
// どのテストも同じ数行を書いていたので、ここに 1 つだけ置く。
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach } from 'vitest';
import { createAuthStore } from './auth-store.ts';
import { openDatabase, type Database } from './database.ts';
import { createSubjectStore } from './subject-store.ts';

let migratedFile: Buffer | undefined;

/** マイグレーションまで済んだ、空の DB のファイルの中身。テストごとにすべてのマイグレーションを当てると遅いので、スレッドごとに 1 回だけ作る */
function migratedDatabaseFile(): Buffer {
	if (migratedFile) return migratedFile;
	const dir = mkdtempSync(join(tmpdir(), 'funmary-migrated-'));
	try {
		const path = join(dir, 'funmary.db');
		// 閉じると WAL の内容が本体のファイルに書き込まれるので、本体だけを写せばよい
		openDatabase(path, { backupDir: join(dir, 'backups') }).close();
		migratedFile = readFileSync(path);
		return migratedFile;
	} finally {
		rmSync(dir, { recursive: true, force: true });
	}
}

/**
 * describe の外 (ファイルの先頭) で呼ぶ。テストごとに新しい DB を開き、use に渡す。
 * 使う側は、渡された DB を、ファイルの中の変数に覚えておく:
 *
 *     let database: Database;
 *     useTestDatabase('funmary-example-', (db) => (database = db));
 *
 * @param prefix 一時フォルダの名前の先頭。失敗したときに、どのテストのものか分かるようにする
 */
export function useTestDatabase(prefix: string, use: (database: Database, dir: string) => void) {
	let dir: string | undefined;
	let database: Database | undefined;

	beforeEach(() => {
		dir = mkdtempSync(join(tmpdir(), prefix));
		const path = join(dir, 'funmary.db');
		writeFileSync(path, migratedDatabaseFile());
		database = openDatabase(path, { backupDir: join(dir, 'backups') });
		use(database, dir);
	});

	afterEach(() => {
		database?.close();
		if (dir) rmSync(dir, { recursive: true, force: true });
	});
}

type NewUser = Parameters<ReturnType<typeof createAuthStore>['createUser']>[0];
type NewSubject = Parameters<ReturnType<typeof createSubjectStore>['upsert']>[0];

/**
 * 架空の利用者を 1 人作り、ID を返す。メールアドレスは <sub>@fun.ac.jp になる。利用規約には同意していない
 *
 *     const alice = addTestUser(database, 'alice', NOW);
 *     const admin = addTestUser(database, 'admin', NOW, { role: 'admin' });
 */
export function addTestUser(
	database: Database,
	sub: string,
	now: Date,
	overrides: Partial<NewUser> = {},
): string {
	return createAuthStore(database).createUser(
		{ googleSub: sub, email: `${sub}@fun.ac.jp`, name: null, role: 'user', ...overrides },
		now,
	);
}

/**
 * シラバスにある架空の科目を 1 つ入れ、ID を返す。省いた項目は、2026 年度の後期、2 単位、担当者なしになる
 *
 *     const id = addTestSubject(database, { syllabusId: '100001', name: '架空の代数' }, NOW);
 */
export function addTestSubject(
	database: Database,
	subject: Pick<NewSubject, 'syllabusId' | 'name'> & Partial<NewSubject>,
	now: Date,
): number {
	return createSubjectStore(database).upsert(
		{
			academicYear: 2026,
			term: 'fall',
			teacher: null,
			credits: 2,
			attributes: {},
			syllabus: {},
			syllabusUrl: null,
			...subject,
		},
		now,
	);
}
