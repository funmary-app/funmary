<script lang="ts">
	import { resolve } from '$app/paths';
	import type { DayNote } from '@funmary/api';
	import type { Period } from '@funmary/core';
	import { MAP_FLOORS, findMapFloor, type FloorId } from '#lib/campus-map.ts';
	import CampusMap from '#lib/components/CampusMap.svelte';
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
			/** 選んだ時限のボタン。now は今、other は 1 限より前と 6 限より後 */
			selection: number | 'now' | 'other';
			/** 授業を出す時限。出せる授業がないときは null */
			period: number | null;
			periods: readonly Period[];
			note: DayNote | null;
			floor: FloorId;
			selectedRoom: string | null;
			selectedFloor: FloorId | null;
			usedRooms: string[];
			free: { room: string; onMap: string | null }[];
			used: {
				room: string;
				/** 地図の上の教室の名前。地図にない教室なら null */
				onMap: string | null;
				lessons: {
					key: string;
					subjectName: string;
					subjectPath: SubjectPathParams;
					status: 'normal' | 'cancelled' | 'makeup' | 'roomChanged';
				}[];
			}[];
		};
	} = $props();

	const floor = $derived(findMapFloor(data.floor)!);
	const usedRooms = $derived(new Set(data.usedRooms));

	/** 今の日付、時限、選んだ教室を保ったまま、一部だけを変えた URL。今日は日付を付けない */
	function roomsUrl(
		change: {
			date?: string;
			period?: number | 'now' | 'other';
			room?: string | null;
			floor?: FloorId | null;
		} = {},
	) {
		const date = change.date ?? data.date;
		const period = change.period ?? data.selection;
		const room = change.room === undefined ? data.selectedRoom : change.room;
		const query = [
			date !== data.today && `date=${date}`,
			// 「今」は今日にしかないので、ほかの日へ移るときは時限を付けない (1 限になる)
			!(period === 'now' && date !== data.today) && `period=${period}`,
			room && `room=${encodeURIComponent(room)}`,
			change.floor && `floor=${change.floor}`,
		]
			.filter(Boolean)
			.join('&');
		return resolve(`app/rooms?${query}`);
	}

	const roomHref = (room: string) => `${roomsUrl({ room })}#map`;

	const periodLabel = $derived(
		data.period === null
			? null
			: `${data.selection === 'now' ? '今 (' : ''}${data.period} 限${data.selection === 'now' ? ')' : ''}`,
	);

	let dialog: HTMLDialogElement | undefined = $state();
	/** 地図で押した教室。小窓に出す */
	let openedRoom: string | null = $state(null);
	const openedLessons = $derived(
		data.used.filter((usage) => usage.onMap === openedRoom).flatMap((usage) => usage.lessons),
	);

	function openRoom(room: string) {
		openedRoom = room;
		dialog?.showModal();
	}
	const BUILDINGS = ['本部棟', '研究棟'] as const;
</script>

<svelte:head>
	<title>教室の利用状況 - Funmary</title>
</svelte:head>

<div class="page">
	<h1>教室の利用状況</h1>

	<nav class="days" aria-label="日付">
		<a class="text-button" href={roomsUrl({ date: data.previous })}>前の日</a>
		<p class="date">
			{formatDate(data.date)}{#if data.date === data.today}<span class="muted"> 今日</span>{/if}
		</p>
		<a class="text-button" href={roomsUrl({ date: data.next })}>次の日</a>
	</nav>

	{#snippet periodButton(value: number | 'now' | 'other', label: string, time: string | null)}
		{#if value === data.selection}
			<span class="period current" aria-current="true">
				{label}{#if time}<span class="time">{time}</span>{/if}
			</span>
		{:else}
			<a class="period" href={roomsUrl({ period: value })}>
				{label}{#if time}<span class="time">{time}</span>{/if}
			</a>
		{/if}
	{/snippet}

	<nav class="periods" aria-label="時限">
		{#each data.periods as period (period.number)}
			{@render periodButton(period.number, `${period.number} 限`, period.start)}
		{/each}
		{@render periodButton('other', 'その他', null)}
		{#if data.date === data.today}
			{@render periodButton('now', '現在', null)}
		{/if}
	</nav>

	{#if data.note}
		<p class="note">{formatDayNote(data.note)}</p>
	{/if}

	<p class="muted">
		時間割に登録された授業だけを元にしています。サークルや行事での利用は分からないので、「授業なし」の教室が空いているとは限りません。
	</p>

	<section id="map" aria-labelledby="map-heading">
		<h2 id="map-heading">学内マップ</h2>
		<nav class="floors" aria-label="建物と階">
			{#each BUILDINGS as building (building)}
				<div class="building">
					<span class="building-name" aria-hidden="true">{building}</span>
					{#each MAP_FLOORS.filter((option) => option.building === building) as option (option.id)}
						{#if option.id === floor.id}
							<span class="floor current" aria-current="true" aria-label={option.name}>
								{option.tab}
							</span>
						{:else}
							<a class="floor" href="{roomsUrl({ floor: option.id })}#map" aria-label={option.name}>
								{option.tab}
							</a>
						{/if}
					{/each}
				</div>
			{/each}
		</nav>
		<h3 class="floor-name">{floor.name}</h3>
		{#if data.selectedRoom && data.selectedFloor === floor.id}
			<p class="muted">{data.selectedRoom} を太い枠で示しています。</p>
		{:else if data.selectedRoom && data.selectedFloor}
			<p class="muted">
				{data.selectedRoom} は<a href="{roomsUrl({ floor: data.selectedFloor })}#map">
					{findMapFloor(data.selectedFloor)?.name}
				</a>にあります。
			</p>
		{/if}
		<CampusMap
			{floor}
			{usedRooms}
			selectedRoom={data.selectedRoom}
			{roomHref}
			onselect={openRoom}
		/>
		<ul class="legend">
			<li><span class="swatch used" aria-hidden="true"></span>この時限に授業あり</li>
			<li><span class="swatch free" aria-hidden="true"></span>授業なし</li>
			<li><span class="swatch restroom" aria-hidden="true"></span>トイレ</li>
		</ul>
		<p class="muted">部屋の位置はおおよそのものです。</p>
	</section>

	{#snippet roomName(room: string, onMap: string | null)}
		{#if onMap}
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- roomHref は resolve 済みの URL を返す -->
			<a href={roomHref(onMap)} aria-current={data.selectedRoom === onMap ? 'true' : undefined}>
				{room}
			</a>
		{:else}
			{room}
		{/if}
	{/snippet}

	{#if data.period === null}
		<p class="muted">
			{data.selection === 'now'
				? '今は授業の時間ではありません。'
				: '1 限より前と 6 限より後の授業は、まだ出せません。'}
		</p>
	{:else if data.free.length === 0 && data.used.length === 0}
		<p>時間割に教室が登録された授業がありません。</p>
	{:else}
		<section aria-labelledby="free-heading">
			<h2 id="free-heading">授業なし ({data.free.length})</h2>
			{#if data.free.length === 0}
				<p class="muted">この時限は、どの教室にも授業があります。</p>
			{:else}
				<ul class="free">
					{#each data.free as free (free.room)}
						<li>{@render roomName(free.room, free.onMap)}</li>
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
							<span class="room">{@render roomName(usage.room, usage.onMap)}</span>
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

	<dialog
		class="room-dialog"
		bind:this={dialog}
		aria-labelledby="room-dialog-heading"
		onclose={() => (openedRoom = null)}
		onclick={(event) => {
			// 小窓の外 (背景) を押したら閉じる
			if (event.target === dialog) dialog.close();
		}}
	>
		{#if openedRoom}
			<h2 id="room-dialog-heading">{openedRoom}</h2>
			<p class="muted">{formatDate(data.date)}{periodLabel ? ` ${periodLabel}` : ''}</p>
			{#if periodLabel === null}
				<p>この時間の授業は出せません。</p>
			{:else if openedLessons.length === 0}
				<p>授業はありません。</p>
			{:else}
				<ul class="lessons">
					{#each openedLessons as lesson (lesson.key)}
						<li>
							<a href={resolve('/app/subjects/[year]/[code]', lesson.subjectPath)}>
								{lesson.subjectName}
							</a>
							<StatusBadge status={lesson.status} />
						</li>
					{/each}
				</ul>
			{/if}
			<form method="dialog" class="dialog-actions">
				<button class="text-button">閉じる</button>
			</form>
		{/if}
	</dialog>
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
	// 狭い画面では 2 段にして、ボタンを押しやすい幅に保つ
	.periods {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		@media (min-width: 40rem) {
			grid-template-columns: repeat(8, minmax(0, 1fr));
		}
		gap: 0.25rem;
		margin: 1rem 0;
	}
	.period,
	.floor {
		@include toolbar-button.base;
		flex-direction: column;
		height: auto;
		min-height: 48px;
		padding: 0.375rem 0.5rem;
		line-height: 1.3;
	}
	.period.current,
	.floor.current {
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
	.floors {
		display: grid;
		gap: 0.25rem;
	}
	.building {
		display: grid;
		grid-template-columns: 3.5rem repeat(5, minmax(0, 1fr));
		gap: 0.25rem;
		align-items: center;
	}
	.building-name {
		font-size: 0.875rem;
	}
	.floor-name {
		margin: 0.75rem 0 0.25rem;
		font-size: 1rem;
	}
	.legend {
		@include mixins.wrap-row(0.5rem 1rem);
		margin: 0.5rem 0;
		font-size: 0.875rem;
	}
	.legend li {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
	}
	// 地図の教室とトイレの塗り方に合わせる
	.swatch {
		width: 1rem;
		height: 1rem;
		border-radius: 0.125rem;
	}
	.swatch.free {
		background: var(--fm-surface);
		outline: 1px solid var(--fm-text);
		outline-offset: -1px;
	}
	.swatch.used {
		background: var(--fm-primary);
	}
	.swatch.restroom {
		background: var(--fm-makeup-soft);
		outline: 1px solid var(--fm-outline);
		outline-offset: -1px;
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
	.room-dialog {
		@include surfaces.outlined(auto, 1rem 1.25rem);
		width: min(24rem, calc(100vw - 2rem));
		color: var(--fm-text);
		&::backdrop {
			background: rgb(0 0 0 / 40%);
		}
		h2 {
			margin: 0;
		}
	}
	.dialog-actions {
		display: flex;
		justify-content: flex-end;
		margin-top: 1rem;
	}
</style>
