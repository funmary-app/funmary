// eslint-plugin-svelte より先に読み込む
import './eslint.svelte-ts-sys-hook.js';
import js from '@eslint/js';
import layia from '@layia/eslint-plugin';
import vitest from '@vitest/eslint-plugin';
import { defineConfig } from 'eslint/config';
import prettier from 'eslint-config-prettier';
import hono from 'eslint-plugin-hono';
import playwright from 'eslint-plugin-playwright';
import { configs as regexp } from 'eslint-plugin-regexp';
import svelte from 'eslint-plugin-svelte';
import globals from 'globals';
import ts from 'typescript-eslint';

export default defineConfig(
	{
		ignores: [
			'**/build/',
			'**/.svelte-kit/',
			'**/dist/',
			'**/coverage/',
			'**/.mutator/',
			'packages/public/client/src/generated/',
			'**/playwright-report/',
			'**/test-results/',
			// pnpm package-release が作るリリース
			'release/',
			'.agents/',
			'.private/',
		],
	},
	{
		// JavaScript のルールは、学内マップのデータには使えない
		ignores: ['**/*.layia'],
		extends: [
			js.configs.recommended,
			ts.configs.recommendedTypeChecked,
			regexp.recommended,
			svelte.configs.recommended,
			prettier,
			svelte.configs.prettier,
		],
		languageOptions: {
			globals: { ...globals.browser, ...globals.node },
			parserOptions: { projectService: true, extraFileExtensions: ['.svelte'] },
		},
	},
	{
		ignores: ['**/*.layia'],
		rules: {
			// 全角の数字の範囲も、半角と同じく見て分かる
			'regexp/no-obscure-range': ['error', { allowed: ['alphanumeric', '０-９'] }],
		},
	},
	{
		files: ['**/*.svelte', '**/*.svelte.ts'],
		languageOptions: { parserOptions: { parser: ts.parser } },
	},
	{
		// Hono を使うのは API のパッケージだけ
		...hono.configs.recommended,
		files: ['packages/private/api/**/*.ts'],
		rules: {
			...hono.configs.recommended.rules,
			// 同じパスのルートが離れていると、そのパスで受け付けるメソッドを見落とす
			'hono/route-grouping': 'error',
		},
	},
	{
		...vitest.configs.recommended,
		files: ['**/*.test.js'],
		ignores: ['apps/web/e2e/**'],
		rules: {
			...vitest.configs.recommended.rules,
			// 2 つ目の引数は、失敗したときに出す説明
			'vitest/valid-expect': ['error', { maxArgs: 2 }],
		},
	},
	{
		...playwright.configs['flat/recommended'],
		files: ['apps/web/e2e/**/*.{js,ts}'],
		rules: {
			...playwright.configs['flat/recommended'].rules,
			// 実行する日によって確かめられないテストは、条件と理由を書いて飛ばす
			'playwright/no-skipped-test': ['error', { allowConditional: true }],
		},
	},
	{
		// ほかのテストの前に DB を整えるだけで、確かめることがない
		files: ['apps/web/e2e/**/*.setup.ts'],
		rules: { 'playwright/expect-expect': 'off' },
	},
	layia.configs.recommended,
	{
		// 設定ファイルなどの .js は型の検査の対象外にする
		files: ['**/*.js'],
		ignores: ['scripts/**', 'apps/web/scripts/**'],
		extends: [ts.configs.disableTypeChecked],
	},
);
