<script lang="ts">
	import { resolve } from '$app/paths';
	import IconSettings from '~icons/material-symbols/settings-outline';

	// 通知やテーマと並べる、設定へのリンク。compact ではアイコンだけを出す
	let { current, compact = false }: { current: boolean; compact?: boolean } = $props();
</script>

<a
	href={resolve('app/settings')}
	class={['settings', { compact }]}
	aria-label="設定"
	aria-current={current ? 'page' : undefined}
>
	<IconSettings aria-hidden="true" class="icon" />
	{#if !compact}
		<span aria-hidden="true">設定</span>
	{/if}
</a>

<style lang="scss">
	@use 'header-action';

	.settings {
		text-decoration: none;
		@include header-action.base;
	}
	.compact {
		@include header-action.compact;
	}
</style>
