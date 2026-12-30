import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineProject } from 'vitest/config';
import { sharedTestOptions } from '../../vitest.shared.js';
import { layiaMaps } from './scripts/layia-maps.js';

// apps/web の単体テスト (ルートの vitest.config.js が 1 回の実行にまとめる)。
// SvelteKit の Vite プラグインは作業ディレクトリを基準にするので、ここでは読み込まない。
// 使うのは、.svelte.ts のモジュールの $state などを変換する Svelte のプラグインと、学内マップのデータ (.layia) を変換するプラグインだけ
export default defineProject({
	plugins: [svelte(), layiaMaps()],
	test: {
		...sharedTestOptions,
		name: 'web',
		include: ['src/**/*.test.{js,ts}', 'scripts/**/*.test.js'],
		environment: 'node',
	},
});
