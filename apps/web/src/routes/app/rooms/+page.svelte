<script lang="ts">
	import { resolve } from '$app/paths';
	import type { DayNote } from '@funmary/api';
	import type { Period } from '@funmary/core';
	import StatusBadge from '#lib/components/StatusBadge.svelte';
	import type { SubjectPathParams } from '#lib/subject-path.ts';
	import { formatDate, formatDayNote } from '#lib/timetable-label.ts';

	let {
		data,
	}: {
		data: {
			date: string;
			today: string;
			previous: string;
			next: string;
			period: number;
			periods: readonly Period[];
			note: DayNote | null;
			free: string[];
			used: {
				room: string;
				lessons: {
					key: string;
					subjectName: string;
					subjectPath: SubjectPathParams;
					status: 'normal' | 'cancelled' | 'makeup' | 'roomChanged';
				}[];
			}[];
		};
	} = $props();

	/** 今日は URL に日付を付けない */
	function roomsUrl(date: string, period?: number) {
		const query = [
			date !== data.today && `date=${date}`,
			period !== undefined && `period=${period}`,
		]
			.filter(Boolean)
			.join('&');
		return query === '' ? resolve('app/rooms') : resolve(`app/rooms?${query}`);
	}
</script>

<svelte:head>
	<title>教室の利用状況 - Funmary</title>
</svelte:head>

<div class="page">
	<h1>教室の利用状況</h1>

	<nav class="days" aria-label="日付">
		<a class="text-button" href={roomsUrl(data.previous, data.period)}>前の日</a>
		<p class="date">
			{formatDate(data.date)}{#if data.date === data.today}<span class="muted"> 今日</span>{/if}
		</p>
		<a class="text-button" href={roomsUrl(data.next, data.period)}>次の日</a>
	</nav>

	<nav class="periods" aria-label="時限">
		{#each data.periods as period (period.number)}
			{#if period.number === data.period}
				<span class="period current" aria-current="true">
					{period.number} 限<span class="time">{period.start}</span>
				</span>
			{:else}
				<a class="period" href={roomsUrl(data.date, period.number)}>
					{period.number} 限<span class="time">{period.start}</span>
				</a>
			{/if}
		{/each}
	</nav>

	{#if data.note}
		<p class="note">{formatDayNote(data.note)}</p>
	{/if}

	<p class="muted">
		時間割に登録された授業だけを元にしています。サークルや行事での利用は分からないので、「授業なし」の教室が空いているとは限りません。
	</p>

	{#if data.free.length === 0 && data.used.length === 0}
		<p>時間割に教室が登録された授業がありません。</p>
	{:else}
		<section aria-labelledby="free-heading">
			<h2 id="free-heading">授業なし ({data.free.length})</h2>
			{#if data.free.length === 0}
				<p class="muted">この時限は、どの教室にも授業があります。</p>
			{:else}
				<ul class="free">
					{#each data.free as room (room)}
						<li>{room}</li>
					{/each}
				</ul>
			{/if}
		</section>

		<section aria-labelledby="used-heading">
			<h2 id="used-heading">授業あり ({data.used.length})</h2>
			{#if data.used.length === 0}
				<p class="muted">この時限に授業のある教室はありません。</p>
			{:else}
				<ul class="used">
					{#each data.used as usage (usage.room)}
						<li>
							<span class="room">{usage.room}</span>
							<ul class="lessons">
								{#each usage.lessons as lesson (lesson.key)}
									<li>
										<a href={resolve('/app/subjects/[year]/[code]', lesson.subjectPath)}>
											{lesson.subjectName}
										</a>
										<StatusBadge status={lesson.status} />
									</li>
								{/each}
							</ul>
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	{/if}
</div>

<style lang="scss">
	@use 'mixins';
	@use 'surfaces';
	@use 'toolbar-button';

	.days {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	.date {
		flex: 1;
		margin: 0;
		font-weight: 700;
		text-align: center;
	}
	.text-button {
		@include toolbar-button.base;
		padding: 0 1rem;
	}
	.periods {
		display: grid;
		grid-template-columns: repeat(6, minmax(0, 1fr));
		gap: 0.25rem;
		margin: 1rem 0;
	}
	.period {
		@include toolbar-button.base;
		flex-direction: column;
		height: auto;
		padding: 0.375rem 0;
		line-height: 1.3;
	}
	.period.current {
		border-color: var(--fm-primary);
		background: var(--fm-primary-soft);
		color: var(--fm-primary);
		font-weight: 700;
		cursor: default;
		&:hover {
			background: var(--fm-primary-soft);
		}
	}
	.time {
		font-weight: 400;
		font-size: 0.75rem;
	}
	.note {
		font-weight: 700;
	}
	h2 {
		margin: 1.5rem 0 0.5rem;
		font-size: 1.05rem;
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}
	.free {
		@include mixins.wrap-row(0.5rem);
	}
	.free > li {
		@include surfaces.outlined(0, 0.5rem 0.75rem);
		min-width: 4rem;
		text-align: center;
	}
	.used > li {
		@include surfaces.outlined(0.5rem 0);
		display: flex;
		gap: 1rem;
		align-items: baseline;
	}
	.room {
		flex: none;
		min-width: 4rem;
		font-weight: 700;
	}
	.lessons {
		display: grid;
		gap: 0.25rem;
		min-width: 0;
		overflow-wrap: anywhere;
	}
</style>
