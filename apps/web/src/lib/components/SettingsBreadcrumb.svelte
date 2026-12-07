<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import Breadcrumb from './Breadcrumb.svelte';

	let {
		current,
		public: isPublic = false,
	}: {
		/** 設定の下の画面の、現在地の名前。設定の画面のカード、見出し、ページのタイトルと同じ名前にする */
		current: string;
		/** ログインしていなくても開ける画面。ログインしていなければ、設定の代わりに紹介の画面へ戻す */
		public?: boolean;
	} = $props();

	const parent = $derived(
		isPublic && page.data['user'] == null
			? { label: 'トップ', href: resolve('/') }
			: { label: '設定', href: resolve('app/settings') },
	);
</script>

<Breadcrumb trail={[parent]} {current} />
