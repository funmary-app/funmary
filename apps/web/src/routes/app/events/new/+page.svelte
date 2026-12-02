<script lang="ts">
	import { resolve } from '$app/paths';
	import Breadcrumb from '#lib/components/Breadcrumb.svelte';
	import EventForm from '#lib/components/EventForm.svelte';
	import type { EventFormValues } from '#lib/event-form.ts';

	let {
		data,
		form,
	}: {
		data: { values: EventFormValues };
		form: { error?: string; values?: EventFormValues } | null;
	} = $props();
</script>

<svelte:head>
	<title>予定を足す - Funmary</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="page">
	<Breadcrumb
		trail={[
			{ label: '時間割', href: resolve('app/week') },
			{ label: '自分の予定', href: resolve('app/events') },
		]}
		current="予定を足す"
	/>
	<h1>予定を足す</h1>
	<EventForm values={form?.values ?? data.values} error={form?.error} submitLabel="足す" />
</div>
