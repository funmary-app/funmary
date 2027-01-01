// eslint-plugin-svelte より先に読み込む
import './eslint.svelte-ts-sys-hook.js';
import { builtinModules } from 'node:module';
import { recommended as eslintComments } from '@eslint-community/eslint-plugin-eslint-comments/configs';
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

const CORE_IO_MESSAGE = 'core には I/O を持ち込まず、呼び出し側で行ってください';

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
			eslintComments,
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
			'@eslint-community/eslint-comments/require-description': 'error',
			// 全角の数字の範囲も、半角と同じく見て分かる
			'regexp/no-obscure-range': ['error', { allowed: ['alphanumeric', '０-９'] }],
		},
	},
	{
		files: ['**/*.svelte', '**/*.svelte.ts'],
		languageOptions: { parserOptions: { parser: ts.parser } },
		rules: {
			'svelte/button-has-type': 'error',
			'svelte/no-add-event-listener': 'error',
			'svelte/no-target-blank': 'error',
		},
	},
	{
		// where を付け忘れると、表のすべての行が消えるか、書き換わる
		files: ['packages/private/db/src/**/*.ts'],
		rules: {
			'no-restricted-syntax': [
				'error',
				{
					selector:
						":not(MemberExpression[property.name='where']) > CallExpression[callee.object.name=/^(db|tx)$/][callee.property.name='delete']",
					message: 'delete() のすぐあとに where() を付けてください',
				},
				{
					selector:
						":not(MemberExpression[property.name='where']) > CallExpression[callee.property.name='set'][callee.object.callee.object.name=/^(db|tx)$/][callee.object.callee.property.name='update']",
					message: 'update().set() のすぐあとに where() を付けてください',
				},
			],
		},
	},
	{
		// I/O を持たず、現在時刻は引数で受け取る
		files: ['packages/private/core/src/**/*.ts'],
		rules: {
			'no-restricted-imports': [
				'error',
				{
					paths: builtinModules.map((name) => ({ name, message: CORE_IO_MESSAGE })),
					patterns: [{ regex: '^node:', message: CORE_IO_MESSAGE }],
				},
			],
			'no-restricted-globals': [
				'error',
				{ globals: [{ name: 'fetch', message: CORE_IO_MESSAGE }], checkGlobalObject: true },
			],
			'no-restricted-syntax': [
				'error',
				{
					selector:
						":matches(NewExpression[callee.name='Date'][arguments.length=0], CallExpression[callee.name='Date'], CallExpression[callee.object.name='Date'][callee.property.name='now'])",
					message: '現在時刻は引数で受け取ってください',
				},
			],
		},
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
