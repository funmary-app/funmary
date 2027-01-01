<script lang="ts">
	import { tick, untrack } from 'svelte';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import IconCalendar from '~icons/material-symbols/calendar-month-outline';
	import IconNext from '~icons/material-symbols/chevron-right';
	import IconPrevious from '~icons/material-symbols/chevron-left';
	import { addDays, type Period } from '@funmary/core';
	import { MAP_FLOORS, findMapFloor, findMapRoom, type FloorId } from '#lib/campus-map.ts';
	import { choiceBeforeHydration } from '#lib/choice-before-hydration.ts';
	import CampusMap from '#lib/components/CampusMap.svelte';
	import StatusBadge from '#lib/components/StatusBadge.svelte';
	import type { RoomDay } from '#lib/server/room-day.ts';
	import { formatDate, formatDayNote } from '#lib/timetable-label.ts';

	// 日付、時限、階、選んだ教室は、URL に出さずに画面の中で切り替える。
	// ほかの日は、その日の分を読み直す。時限と階の切り替えでは読み直さない
	let {
		data,
	}: {
		data: {
			today: string;
			/** 今の時限。授業の時間でなければ null */
			nowPeriod: number | null;
			periods: readonly Period[];
			day: RoomDay;
		};
	} = $props();

	type Selection = number | 'now' | 'other';
	/** 時限のメニューの値を読む */
	const parseSelection = (value: string): Selection =>
		value === 'now' || value === 'other' ? value : Number(value);

	// 読み込んだときの data から始め、画面の中でほかの日を選んだら置き換える
	let day = $derived(data.day);
	let date = $derived(data.today);
	let loading = $state(false);
	let loadFailed = $state(false);
	// 画面の準備の前に選び直された時限と階は、準備のあとも引き継ぐ
	const periodBeforeHydration = choiceBeforeHydration('map-period');
	let chosen = $state<Selection>(
		periodBeforeHydration === undefined ? 'now' : parseSelection(periodBeforeHydration),
	);

	const initialRoom = findMapRoom(page.state.room ?? '');
	let selectedRoom = $state<string | null>(initialRoom?.name ?? null);
	let floorId = $state<FloorId>(
		(choiceBeforeHydration('map-floor') as FloorId | undefined) ?? initialRoom?.floor ?? 'main-3',
	);

	const isToday = $derived(date === data.today);
	/** 「現在」は今日にしかないので、ほかの日では 1 限にする */
	const selection = $derived<Selection>(chosen === 'now' && !isToday ? 1 : chosen);
	/** 授業を出す時限。出せる授業がないときは null */
	const period = $derived(
		selection === 'now' ? data.nowPeriod : selection === 'other' ? null : selection,
	);
	const periodLabel = $derived(
		period === null ? null : selection === 'now' ? `今 (${period} 限)` : `${period} 限`,
	);

	const rooms = $derived(
		day.rooms.map((room) => ({
			...room,
			lessons: room.lessons.filter((lesson) => lesson.period === period),
		})),
	);
	// 地図にない教室は、授業がある時限にだけ出す。
	// 授業のない時限に並べても、地図で場所を示せず、空いている教室を探す役に立たないため
	const free = $derived(rooms.filter((room) => room.lessons.length === 0 && room.onMap !== null));
	const used = $derived(rooms.filter((room) => room.lessons.length > 0));
	const usedRooms = $derived(
		new Set(used.flatMap((room) => (room.onMap === null ? [] : [room.onMap]))),
	);

	const floor = $derived(findMapFloor(floorId)!);
	const selectedFloor = $derived(selectedRoom ? findMapRoom(selectedRoom)?.floor : undefined);

	/** 読み直した日の分。行き来しても同じ日を読み直さない。画面には出さないので、変更を追わない */
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- 読み直しの重複を防ぐだけの入れ物で、画面の表示に使わない
	const days = new Map<string, Promise<RoomDay>>(
		untrack(() => [[data.day.date, Promise.resolve(data.day)]]),
	);

	function loadDay(next: string) {
		const cached = days.get(next);
		if (cached) return cached;
		const loaded = fetch(`${resolve('/app/map/day')}?date=${next}`).then(async (response) => {
			if (!response.ok) throw new Error(`教室の利用状況を読めませんでした (${response.status})`);
			return (await response.json()) as RoomDay;
		});
		days.set(next, loaded);
		// 失敗した日は、次に選んだときに読み直す
		loaded.catch(() => days.delete(next));
		return loaded;
	}

	async function showDay(next: string) {
		if (next === '' || next === date) return;
		date = next;
		loading = true;
		loadFailed = false;
		try {
			const loaded = await loadDay(next);
			// 読んでいるあいだに別の日を選んでいたら、古い日の分で上書きしない
			if (date === next) day = loaded;
		} catch {
			if (date === next) loadFailed = true;
		} finally {
			if (date === next) loading = false;
		}
	}

	let picker: HTMLInputElement | undefined = $state();

	function openPicker() {
		if (!picker) return;
		try {
			picker.showPicker();
		} catch {
			picker.focus();
		}
	}

	let mapSection: HTMLElement | undefined = $state();

	/** 一覧の教室を地図で示す。その教室のある階に切り替えて、地図まで動かす */
	async function showOnMap(room: string) {
		selectedRoom = room;
		const found = findMapRoom(room);
		if (found) floorId = found.floor;
		await tick();
		mapSection?.scrollIntoView({ block: 'start' });
	}

	let dialog: HTMLDialogElement | undefined = $state();
	/** 地図で押した教室。小窓に出す */
	let openedRoom: string | null = $state(null);
	const openedLessons = $derived(
		used.filter((usage) => usage.onMap === openedRoom).flatMap((usage) => usage.lessons),
	);

	function openRoom(room: string) {
		openedRoom = room;
		dialog?.showModal();
	}
	const BUILDINGS = ['本部棟', '研究棟'] as const;
</script>

<svelte:head>
	<title>マップ - Funmary</title>
</svelte:head>

<div class="page">
	<h1>マップ</h1>

	<section id="map" aria-label="学内マップ" bind:this={mapSection}>
		<CampusMap {floor} {usedRooms} {selectedRoom} onselect={openRoom}>
			{#snippet legend()}
				<ul class="legend" aria-label="地図の色の意味">
					<li><span class="swatch used" aria-hidden="true"></span>授業あり</li>
					<li><span class="swatch free" aria-hidden="true"></span>授業なし</li>
					<li><span class="swatch restroom" aria-hidden="true"></span>トイレ</li>
					<li><span class="swatch elevator" aria-hidden="true">EV</span>エレベーター</li>
					<li><span class="swatch stairs" aria-hidden="true"></span>階段</li>
				</ul>
			{/snippet}
		</CampusMap>
		{#if selectedRoom && selectedFloor === floor.id}
			<p class="hint">{selectedRoom} を太い枠で示しています。</p>
		{:else if selectedRoom && selectedFloor}
			{const roomFloor = $derived(selectedFloor)}
			<p class="hint">
				{selectedRoom} は<button
					type="button"
					class="link-button"
					onclick={() => (floorId = roomFloor)}
				>
					{findMapFloor(roomFloor)?.name}
				</button>にあります。
			</p>
		{/if}

		<div class="controls">
			<label class="select">
				<span class="select-label" aria-hidden="true">階</span>
				<select id="map-floor" aria-label="階" bind:value={floorId}>
					{#each BUILDINGS as building (building)}
						<optgroup label={building}>
							{#each MAP_FLOORS.filter((option) => option.building === building) as option (option.id)}
								<option value={option.id}>{option.name}</option>
							{/each}
						</optgroup>
					{/each}
				</select>
			</label>
			<label class="select">
				<span class="select-label" aria-hidden="true">時限</span>
				<select
					id="map-period"
					aria-label="時限"
					value={String(selection)}
					onchange={(event) => (chosen = parseSelection(event.currentTarget.value))}
				>
					{#if isToday}
						<option value="now">
							現在{data.nowPeriod === null ? '' : ` (${data.nowPeriod}限)`}
						</option>
					{/if}
					{#each data.periods as option (option.number)}
						<option value={String(option.number)}>{option.number}限 {option.start}</option>
					{/each}
					<option value="other">その他</option>
				</select>
			</label>

			<div class="days" role="group" aria-label="日付">
				<button
					type="button"
					class="icon-button"
					aria-label="前の日"
					title="前の日"
					onclick={() => showDay(addDays(date, -1))}
				>
					<IconPrevious aria-hidden="true" />
				</button>
				<div class="picker">
					<!-- 日付そのものを押すとカレンダーを開く -->
					<button
						type="button"
						class="text-button date"
						aria-label="{formatDate(date)}{isToday ? ' (今日)' : ''}。カレンダーで日付を選ぶ"
						onclick={openPicker}
					>
						<IconCalendar aria-hidden="true" />
						<span>{formatDate(date)}</span>
					</button>
					<!-- 見えない入力欄をボタンに重ねる。スマホの Safari は、入力欄を直接押さないと日付の選択を開けない。キーボードはボタンから開く -->
					<input
						bind:this={picker}
						type="date"
						value={date}
						onchange={(event) => showDay(event.currentTarget.value)}
						onclick={openPicker}
						tabindex="-1"
						aria-hidden="true"
					/>
				</div>
				<button
					type="button"
					class="icon-button"
					aria-label="次の日"
					title="次の日"
					onclick={() => showDay(addDays(date, 1))}
				>
					<IconNext aria-hidden="true" />
				</button>
				<!-- 今日を見ているときも同じ場所に置き、ほかのボタンの位置を変えない -->
				<button
					type="button"
					class={['text-button', isToday && 'current']}
					aria-pressed={isToday}
					onclick={() => showDay(data.today)}
				>
					今日
				</button>
			</div>
		</div>
		<p class="status" aria-live="polite">
			{#if loading}
				{formatDate(date)}の分を読んでいます。
			{:else if loadFailed}
				<span class="error">
					{formatDate(date)}の分を読めませんでした。少し待ってから、日付を選び直してください。
				</span>
			{/if}
		</p>
		{#if day.note}
			<p class="note">{formatDayNote(day.note)}</p>
		{/if}
		<p class="muted small">
			部屋の位置はおおよそのものです。授業の有無は時間割に登録された授業だけを元にしているので、「授業なし」の教室が空いているとは限りません。
		</p>
	</section>

	{#snippet roomName(room: string, onMap: string | null)}
		{#if onMap}
			{const target = $derived(onMap)}
			<button
				type="button"
				class="link-button"
				aria-current={selectedRoom === target ? 'true' : undefined}
				onclick={() => showOnMap(target)}
			>
				{room}
			</button>
		{:else}
			{room}
		{/if}
	{/snippet}

	{#if period === null}
		<p class="muted">
			{selection === 'now'
				? '今は授業の時間ではありません。'
				: '1 限より前と 6 限より後の授業は、まだ出せません。'}
		</p>
	{:else if rooms.length === 0}
		<p>時間割に教室が登録された授業がありません。</p>
	{:else}
		<section aria-labelledby="free-heading">
			<h2 id="free-heading">授業なし ({free.length})</h2>
			{#if free.length === 0}
				<p class="muted">この時限は、どの教室にも授業があります。</p>
			{:else}
				<ul class="free">
					{#each free as room (room.room)}
						<li>{@render roomName(room.room, room.onMap)}</li>
					{/each}
				</ul>
			{/if}
		</section>

		<section aria-labelledby="used-heading">
			<h2 id="used-heading">授業あり ({used.length})</h2>
			{#if used.length === 0}
				<p class="muted">この時限に授業のある教室はありません。</p>
			{:else}
				<ul class="used">
					{#each used as usage (usage.room)}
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
			<p class="muted">{formatDate(date)}{periodLabel ? ` ${periodLabel}` : ''}</p>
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
				<button type="submit" class="text-button">閉じる</button>
			</form>
		{/if}
	</dialog>
</div>

<style lang="scss">
	@use 'mixins';
	@use 'surfaces';
	@use 'toolbar-button';

	.hint {
		margin: 0.25rem 0 0;
		color: var(--fm-text-muted);
		font-size: 0.875rem;
	}
	// 階と時限のメニューと日付を 1 行に並べ、狭い画面では日付を次の行へ送る
	.controls {
		display: flex;
		flex-wrap: wrap;
		gap: 0.5rem;
		align-items: flex-end;
		margin-top: 0.5rem;
	}
	.select {
		display: grid;
		flex: 1 1 8rem;
		gap: 0.125rem;
	}
	.select-label {
		color: var(--fm-text-muted);
		font-size: 0.75rem;
	}
	select {
		height: 48px;
		padding: 0 0.5rem;
		border: 1px solid var(--fm-divider);
		border-radius: 0.5rem;
		background: var(--fm-surface);
		color: var(--fm-text);
		/* 小さい字だと、iPhone の Safari が拡大する */
		font: inherit;
		font-size: 1rem;
	}
	.days {
		display: flex;
		flex: 1 1 18rem;
		gap: 0.25rem;
		align-items: center;
	}
	.icon-button,
	.text-button {
		@include toolbar-button.base;
	}
	.days :global(svg) {
		flex: none;
		width: 1.5rem;
		height: 1.5rem;
	}
	.text-button {
		padding: 0 0.75rem;
	}
	.text-button.current {
		border-color: var(--fm-primary);
		background: var(--fm-primary-soft);
		color: var(--fm-primary);
		&:hover {
			background: var(--fm-primary-soft);
		}
	}
	.picker {
		position: relative;
		flex: 1;
	}
	// 日付の長さで幅が変わらないよう、空いた幅いっぱいに広げる
	.date {
		gap: 0.375rem;
		width: 100%;
		font-weight: 700;
	}
	.picker input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		min-height: 0;
		padding: 0;
		border: 0;
		/* 小さい字だと、iPhone の Safari が拡大する */
		font-size: 1rem;
		opacity: 0;
		cursor: pointer;
	}
	// 読み込みの知らせが出ても、下の欄が動かないように 1 行分を空けておく
	.status {
		min-height: 1.5em;
		margin: 0.25rem 0 0;
		color: var(--fm-text-muted);
		font-size: 0.875rem;
	}
	.error {
		color: var(--fm-error);
	}
	.link-button {
		padding: 0;
		border: none;
		background: none;
		color: var(--fm-link);
		font: inherit;
		text-decoration: underline;
		cursor: pointer;
	}
	.legend {
		@include mixins.wrap-row(0.125rem 0.75rem);
		font-size: 0.75rem;
	}
	.legend li {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
	}
	// 地図の教室とトイレ、エレベーター、階段の塗り方に合わせる
	.swatch {
		width: 1rem;
		height: 1rem;
		border-radius: 0.125rem;
		outline: 1px solid var(--fm-outline);
		outline-offset: -1px;
	}
	.swatch.free {
		background: var(--fm-surface);
		outline-color: var(--fm-text);
	}
	.swatch.used {
		background: var(--fm-primary);
		outline: none;
	}
	.swatch.restroom {
		background: var(--fm-makeup-soft);
	}
	.swatch.elevator {
		display: inline-grid;
		place-items: center;
		background: color-mix(in srgb, var(--fm-link) 22%, var(--fm-surface));
		color: var(--fm-link);
		font-size: 0.5rem;
		font-weight: 700;
	}
	// 地図の踏み面の線と同じく、横線を並べる
	.swatch.stairs {
		background:
			repeating-linear-gradient(to bottom, transparent 0 2px, var(--fm-text-muted) 2px 3px),
			var(--fm-room-changed-soft);
	}
	.note {
		font-weight: 700;
	}
	.small {
		font-size: 0.8125rem;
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
