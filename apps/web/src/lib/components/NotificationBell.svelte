<script lang="ts">
	import { resolve } from '$app/paths';
	import IconNotifications from '~icons/material-symbols/notifications-outline';

	let { unread, compact = false }: { unread: number; compact?: boolean } = $props();

	/** 3 桁以上は 99+ にまとめ、バッジの幅を抑える */
	const badge = $derived(unread > 99 ? '99+' : String(unread));
</script>

<a
	href={resolve('app/notifications')}
	class={['bell', { compact }]}
	aria-label={unread > 0 ? `通知 (未読 ${unread} 件)` : '通知'}
>
	<span class="icon-wrap">
		<IconNotifications aria-hidden="true" class="icon" />
		{#if unread > 0}
			<span class="badge" aria-hidden="true">{badge}</span>
		{/if}
	</span>
	{#if !compact}
		<span aria-hidden="true">通知</span>
	{/if}
</a>

<style lang="scss">
	@use 'header-action';

	.bell {
		text-decoration: none;
		@include header-action.base;
	}
	.compact {
		@include header-action.compact;
	}
	.icon-wrap {
		position: relative;
		display: inline-flex;
	}
	/* 未読があっても、押せる範囲と位置、文字の位置は変えない (アイコンの右上に重ね、文字に触れない程度にはみ出す) */
	.badge {
		position: absolute;
		top: -0.375rem;
		right: -0.5rem;
		min-width: 1.125rem;
		padding: 0 0.25rem;
		border-radius: 999px;
		background: var(--fm-button);
		color: var(--fm-on-button);
		font-size: 0.6875rem;
		font-weight: 700;
		line-height: 1.125rem;
		text-align: center;
	}
</style>
