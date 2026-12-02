<script lang="ts">
	let {
		trail,
		current,
	}: {
		/** 上の階層の画面。上から順に並べ、href は resolve 済みのものを渡す */
		trail: readonly { label: string; href: string }[];
		/** 現在地の名前。その画面の見出しとページのタイトルと同じ名前にする */
		current: string;
	} = $props();
</script>

<nav aria-label="パンくず" class="breadcrumb">
	<ol>
		{#each trail as { label, href } (href)}
			<li>
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- href は呼び出し側で resolve 済み -->
				<a {href}>{label}</a>
			</li>
		{/each}
		<li aria-current="page">{current}</li>
	</ol>
</nav>

<style lang="scss">
	@use 'text';
	@use 'touch';

	.breadcrumb ol {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		@include text.muted;
		padding: 0;
		list-style: none;
	}
	li + li::before {
		content: '>';
		margin: 0 0.5rem;
	}
	a {
		@include touch.target;
	}
</style>
