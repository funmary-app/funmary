<script lang="ts">
	import Button, { Label } from '@smui/button';
	import { resolve } from '$app/paths';
	import Breadcrumb from '#lib/components/Breadcrumb.svelte';
	import FormNotice from '#lib/components/FormNotice.svelte';
	import type { EventSummary } from '#lib/server/event-summary.ts';

	let {
		data,
	}: {
		data: {
			message: string | null;
			events: (EventSummary & { visibility: string })[];
			subscribed: EventSummary[];
		};
	} = $props();
</script>

<svelte:head>
	<title>自分の予定 - Funmary</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="page">
	<Breadcrumb trail={[{ label: '時間割', href: resolve('app/week') }]} current="自分の予定" />
	<h1>自分の予定</h1>
	<p>
		サークルや合宿など、授業以外の予定を追加できます。予定はホームと週の時間割に表示されます。公開範囲の初期値は「自分だけ」です。公開するとほかの利用者も自分の時間割に追加できます。
	</p>

	<FormNotice message={data.message} />

	<div class="actions">
		<Button href={resolve('app/events/new')} variant="unelevated"><Label>予定を足す</Label></Button>

		<Button href={resolve('app/events/browse')} variant="outlined">
			<Label>みんなの予定を探す</Label>
		</Button>
	</div>

	<section aria-labelledby="mine-heading">
		<h2 id="mine-heading">足した予定</h2>
		{#if data.events.length === 0}
			<p>まだ予定がありません。</p>
		{:else}
			<ul class="events">
				{#each data.events as event (event.id)}
					<li>
						<p class="title">{event.title}</p>
						<p class="meta">{event.when}、{event.time}</p>
						{#if event.repeat}<p class="meta">繰り返し: {event.repeat}</p>{/if}
						{#if event.location}<p class="meta">場所: {event.location}</p>{/if}
						<p class="meta">公開範囲: {event.visibility}</p>
						<a class="edit" href={resolve('/app/events/[id]', { id: String(event.id) })}>
							編集<span class="visually-hidden">: {event.title}</span>
						</a>
					</li>
				{/each}
			</ul>
		{/if}
	</section>

	{#if data.subscribed.length > 0}
		<section aria-labelledby="added-heading">
			<h2 id="added-heading">加えた予定</h2>
			<p>ほかの人の予定のうち、自分の時間割に加えたものです。持ち主が直すと、反映されます。</p>
			<ul class="events">
				{#each data.subscribed as event (event.id)}
					<li>
						<p class="title">{event.title}</p>
						<p class="meta">{event.when}、{event.time}</p>
						{#if event.repeat}<p class="meta">繰り返し: {event.repeat}</p>{/if}
						{#if event.location}<p class="meta">場所: {event.location}</p>{/if}
						<a class="edit" href={resolve('/app/events/shared/[ref]', { ref: String(event.id) })}>
							開く<span class="visually-hidden">: {event.title}</span>
						</a>
					</li>
				{/each}
			</ul>
		</section>
	{/if}
</div>

<style lang="scss">
	@use 'mixins';
	@use 'surfaces';
	@use 'text';
	@use 'touch';

	.actions {
		@include mixins.wrap-row(0.5rem);
	}
	section {
		margin-top: 1.5rem;
	}
	h2 {
		font-size: 1.1rem;
	}
	.events {
		padding: 0;
		list-style: none;
	}
	.events > li {
		@include surfaces.outlined;
	}
	.title {
		@include text.item-title;
	}
	.meta {
		@include text.muted;
	}
	.edit {
		@include touch.target;
	}
</style>
