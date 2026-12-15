/// <reference types="unplugin-icons/types/svelte" />
// SvelteKit の型の拡張。https://svelte.dev/docs/kit/types#app.d.ts
import type { AuthUser } from '@funmary/db';
import type { ThemePreference } from '#lib/theme.ts';

declare global {
	namespace App {
		// interface Error {}
		interface Locals {
			/** ログインしている利用者。ログインしていなければ null */
			user: AuthUser | null;
			/** 画面の色の設定 (Cookie から読む) */
			theme: ThemePreference;
		}
		// interface PageData {}
		interface PageState {
			/** 教室の利用状況の画面で、地図に示す教室 (時間割の教室名)。授業の詳細の教室名から開くときに渡す */
			room?: string;
		}
		// interface Platform {}
	}
}

export {};
