// eslint-plugin-svelte より先に読み込む
import './eslint.svelte-ts-sys-hook.js';
import js from '@eslint/js';
import layia from '@layia/eslint-plugin';
import { defineConfig } from 'eslint/config';
import prettier from 'eslint-config-prettier';
import hono from 'eslint-plugin-hono';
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
	layia.configs.recommended,
	{
		// 設定ファイルなどの .js は型の検査の対象外にする
		files: ['**/*.js'],
		ignores: ['scripts/**', 'apps/web/scripts/**'],
		extends: [ts.configs.disableTypeChecked],
	},
);
