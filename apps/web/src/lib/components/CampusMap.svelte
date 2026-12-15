<script lang="ts">
	import type { MapArea, MapFloor } from '#lib/campus-map.ts';

	// 1 つの階の地図。教室は、授業のあるものを塗り分け、選んだ教室を太い枠で示す
	let {
		floor,
		usedRooms,
		selectedRoom,
		roomHref,
	}: {
		floor: MapFloor;
		/** その時限に授業がある教室の名前 (地図の教室の名前) */
		usedRooms: ReadonlySet<string>;
		selectedRoom: string | null;
		/** 教室を押したときの移動先 */
		roomHref: (room: string) => string;
	} = $props();

	const MARGIN = 6;
	const MAX_FONT = 4.2;

	/** 文字の幅を、全角を 1 として数える。数字や英字はおよそ 0.6 */
	const textWidth = (text: string) =>
		[...text].reduce((sum, char) => sum + (char.charCodeAt(0) < 0x80 ? 0.6 : 1), 0);

	/** 細長い区画の名前は縦に書く */
	const isVertical = (area: MapArea) => area.h > area.w * 1.8 && area.label.join('').length > 2;

	/** 区画に収まる文字の大きさ。幅と高さの両方から決める */
	function fontSize(area: MapArea) {
		const along = isVertical(area) ? area.h : area.w;
		const across = isVertical(area) ? area.w : area.h;
		const lines = isVertical(area) ? [area.label.join('')] : area.label;
		const longest = Math.max(...lines.map(textWidth), 1);
		return Math.min(MAX_FONT, (along * 0.85) / longest, (across * 0.8) / lines.length / 1.2);
	}

	const titleId = $derived(`map-title-${floor.id}`);
</script>

{#snippet label(area: MapArea)}
	{@const size = fontSize(area)}
	{#if isVertical(area)}
		<text class="label vertical" x={area.x + area.w / 2} y={area.y + area.h / 2} font-size={size}>
			{area.label.join('')}
		</text>
	{:else}
		<text
			class="label"
			x={area.x + area.w / 2}
			y={area.y + area.h / 2 - ((area.label.length - 1) * size * 1.2) / 2}
			font-size={size}
		>
			{#each area.label as line, index (index)}
				<tspan x={area.x + area.w / 2} dy={index === 0 ? '0.35em' : '1.2em'}>{line}</tspan>
			{/each}
		</text>
	{/if}
{/snippet}

<svg
	viewBox="{-MARGIN} {-MARGIN} {floor.width + MARGIN * 2} {floor.height + MARGIN * 2}"
	role="group"
	aria-labelledby={titleId}
>
	<title id={titleId}>{floor.name}の地図</title>
	{#each floor.slabs as slab, index (index)}
		<rect class="slab" x={slab.x} y={slab.y} width={slab.w} height={slab.h} />
	{/each}
	{#each floor.slabs as slab, index (index)}
		<rect class="slab-fill" x={slab.x} y={slab.y} width={slab.w} height={slab.h} />
	{/each}
	{#each floor.areas as area, index (index)}
		{#if area.kind === 'classroom' && area.room}
			{@const room = area.room}
			<!-- eslint-disable svelte/no-navigation-without-resolve -- roomHref は resolve 済みの URL を返す -->
			<a
				href={roomHref(room)}
				class={['classroom', usedRooms.has(room) && 'used', selectedRoom === room && 'selected']}
				aria-label="{room}{usedRooms.has(room) ? ' (授業あり)' : ''}"
				aria-current={selectedRoom === room ? 'true' : undefined}
			>
				<rect x={area.x} y={area.y} width={area.w} height={area.h} />
				{@render label(area)}
			</a>
			<!-- eslint-enable svelte/no-navigation-without-resolve -->
		{:else}
			<g class={area.kind}>
				<rect x={area.x} y={area.y} width={area.w} height={area.h} />
				{#if area.label.length > 0}{@render label(area)}{/if}
			</g>
		{/if}
	{/each}
	{#each floor.marks as mark (mark.label)}
		<text
			class="mark"
			x={mark.x}
			y={mark.y}
			font-size="2.4"
			text-anchor={mark.x <= 0 ? 'start' : mark.x >= floor.width ? 'end' : 'middle'}
			dy={mark.y >= floor.height ? '3.6' : '-1'}
		>
			{mark.label}
		</text>
	{/each}
</svg>

<style lang="scss">
	svg {
		display: block;
		width: 100%;
		height: auto;
		max-height: 70vh;
	}
	text {
		fill: var(--fm-text);
		pointer-events: none;
	}
	.label {
		text-anchor: middle;
	}
	.vertical {
		writing-mode: vertical-rl;
		dominant-baseline: central;
	}
	// 床の外形は、枠の線を先に描き、その上を塗って、重なった区画の内側の線を消す
	.slab {
		fill: none;
		stroke: var(--fm-outline);
		stroke-width: 0.8;
	}
	.slab-fill {
		fill: var(--fm-surface-muted);
	}
	.hall rect {
		fill: var(--fm-surface);
	}
	.hall text {
		fill: var(--fm-text-muted);
	}
	.office rect {
		fill: var(--fm-divider);
	}
	.facility rect {
		fill: var(--fm-divider);
		stroke: var(--fm-surface-muted);
		stroke-width: 0.4;
	}
	.facility text {
		fill: var(--fm-text-muted);
	}
	.classroom rect {
		fill: var(--fm-surface);
		stroke: var(--fm-outline);
		stroke-width: 0.4;
	}
	.classroom.used rect {
		fill: var(--fm-primary-soft);
		stroke: var(--fm-primary);
	}
	.classroom.used text {
		fill: var(--fm-primary);
		font-weight: 700;
	}
	.classroom.selected rect {
		stroke: var(--fm-link);
		stroke-width: 1.2;
	}
	.classroom:hover rect,
	.classroom:focus-visible rect {
		stroke: var(--fm-link);
		stroke-width: 0.8;
	}
	.classroom:focus-visible {
		outline: none;
	}
	.mark {
		fill: var(--fm-text-muted);
	}
</style>
