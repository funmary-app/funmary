// eslint-plugin-svelte より先に読み込む
import './eslint.svelte-ts-sys-hook.js';
import { builtinModules } from 'node:module';
import e18e from '@e18e/eslint-plugin';
import { recommended as eslintComments } from '@eslint-community/eslint-plugin-eslint-comments/configs';
import js from '@eslint/js';
import json from '@eslint/json';
import layia from '@layia/eslint-plugin';
import vitest from '@vitest/eslint-plugin';
import { defineConfig } from 'eslint/config';
import prettier from 'eslint-config-prettier';
import baselineJs from 'eslint-plugin-baseline-js';
import hono from 'eslint-plugin-hono';
// @ts-expect-error 型の定義が配られていない
import noUnsanitized from 'eslint-plugin-no-unsanitized';
import playwright from 'eslint-plugin-playwright';
import { configs as regexp } from 'eslint-plugin-regexp';
import sonarjs from 'eslint-plugin-sonarjs';
import svelte from 'eslint-plugin-svelte';
import unicorn from 'eslint-plugin-unicorn';
import globals from 'globals';
import ts from 'typescript-eslint';

const CORE_IO_MESSAGE = 'core には I/O を持ち込まず、呼び出し側で行ってください';

/**
 * 好みのルールが多いプラグインから、選んだルールだけを有効にする
 *
 * @param {string} plugin
 * @param {readonly string[]} rules
 * @returns {Record<string, 'error'>}
 */
const pick = (plugin, rules) =>
	Object.fromEntries(rules.map((rule) => [`${plugin}/${rule}`, 'error']));

const NOT_JAVASCRIPT = ['**/*.layia', '**/*.json'];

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
		// JavaScript のルールは、学内マップのデータと JSON には使えない
		ignores: NOT_JAVASCRIPT,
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
		ignores: NOT_JAVASCRIPT,
		rules: {
			'@eslint-community/eslint-comments/require-description': 'error',
			'@typescript-eslint/no-deprecated': 'error',
			// 全角の数字の範囲も、半角と同じく見て分かる
			'regexp/no-obscure-range': ['error', { allowed: ['alphanumeric', '０-９'] }],
		},
	},
	{
		ignores: NOT_JAVASCRIPT,
		plugins: { e18e, 'no-unsanitized': noUnsanitized, sonarjs, unicorn },
		rules: {
			'no-unsanitized/method': 'error',
			'no-unsanitized/property': 'error',
			// 書き間違いや消し残しで、意図どおりに動かないコード
			...pick('sonarjs', [
				'array-callback-without-return',
				'for-loop-increment-sign',
				'inverted-assertion-arguments',
				'misplaced-loop-counter',
				'no-all-duplicated-branches',
				'no-associative-arrays',
				'no-element-overwrite',
				'no-empty-collection',
				'no-gratuitous-expressions',
				'no-identical-conditions',
				'no-identical-expressions',
				'no-ignored-return',
				'no-in-misuse',
				'no-invariant-returns',
				'no-misleading-array-reverse',
				'no-same-argument-assert',
				'no-trivial-assertions',
				'no-unthrown-error',
				'no-unused-collection',
				'non-existent-operator',
				'stateful-regex',
			]),
			...pick('unicorn', [
				'no-accessor-recursion',
				'no-array-fill-with-reference-type',
				'no-async-iterator-callback',
				'no-await-in-promise-methods',
				'no-boolean-sort-comparator',
				'no-duplicate-set-values',
				'no-impossible-length-comparison',
				'no-incorrect-query-selector',
				'no-invalid-argument-count',
				'no-invalid-character-comparison',
				'no-invalid-fetch-options',
				'no-invalid-intl-options',
				'no-invalid-remove-event-listener',
				'no-invalid-response-options',
				'no-late-current-target-access',
				'no-late-event-control',
				'no-loop-iterable-mutation',
				'no-mismatched-map-key',
				'no-misrefactored-assignment',
				'no-multiple-promise-resolver-calls',
				'no-negation-in-equality-check',
				'no-object-methods-with-collections',
				'no-thenable',
				'no-uncalled-method',
				'no-unsafe-promise-all-settled-values',
				'no-unsafe-sqlite-interpolation',
				'no-unused-builtin-method-return',
				'require-css-escape',
				'throw-new-error',
			]),
			// 余計な処理のない、新しい標準の書き方にそろえる
			...pick('unicorn', [
				'no-unnecessary-await',
				'no-unnecessary-string-trim',
				'no-useless-template-literals',
				'prefer-node-protocol',
				'prefer-structured-clone',
			]),
			...pick('e18e', [
				'prefer-array-at',
				'prefer-array-to-reversed',
				'prefer-array-to-sorted',
				'prefer-array-to-spliced',
				'prefer-includes',
				'prefer-object-has-own',
				'prefer-url-canparse',
			]),
		},
	},
	{
		// 主要なブラウザで広く使えるようになっていない API を、画面で使わない
		files: [
			'apps/web/src/**/*.svelte',
			'apps/web/src/**/*.ts',
			// 画面からも読み込む
			'packages/private/core/src/**/*.ts',
		],
		ignores: [
			'apps/web/src/*.ts',
			'apps/web/src/lib/server/**',
			'apps/web/src/**/*.server.ts',
			'apps/web/src/**/+server.ts',
		],
		plugins: { 'baseline-js': { rules: baselineJs.rules } },
		rules: {
			'baseline-js/use-baseline': [
				'error',
				{
					available: 'widely',
					includeWebApis: { preset: 'auto' },
					includeJsBuiltins: { preset: 'auto' },
				},
			],
		},
	},
	{
		files: ['**/*.json'],
		plugins: { json },
		language: 'json/json',
		extends: ['json/recommended'],
	},
	{
		// TypeScript と VS Code は、コメントと末尾のカンマのある JSON を読む
		files: ['**/tsconfig.json', '.vscode/*.json'],
		language: 'json/jsonc',
		languageOptions: { allowTrailingCommas: true },
	},
	{
		// もっと軽い代わりや、標準の API がある依存を足さない
		files: ['**/package.json'],
		plugins: { e18e },
		rules: { 'e18e/ban-dependencies': 'error' },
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
