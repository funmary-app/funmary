<script lang="ts">
	import type { MapArea, MapFloor } from '#lib/campus-map.ts';

	// 1 つの階の地図。床を通路の色で塗り、その上に部屋を少しすき間を空けて置く。
	// 授業のある教室を塗り分け、選んだ教室を太い枠で示す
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

	const MARGIN = 2;
	/** 部屋どうしのすき間の半分。すき間に床の色が見えて、部屋の境目になる */
	const GAP = 0.2;

	/** 種類ごとの文字の大きさ。階や部屋の大きさで変わらないよう、収まらないときだけ小さくする */
	const FONT_SIZE: Record<MapArea['kind'], number> = {
		classroom: 2.6,
		facility: 2,
		office: 1,
		space: 1.2,
		other: 1,
		restroom: 1,
	};

	/** 文字の幅を、全角を 1 として数える。数字や英字はおよそ 0.6 */
	const textWidth = (text: string) =>
		[...text].reduce((sum, char) => sum + (char.charCodeAt(0) < 0x80 ? 0.6 : 1), 0);

	function fontSize(area: MapArea) {
		const longest = Math.max(...area.label.map(textWidth), 1);
		return Math.min(
			FONT_SIZE[area.kind],
			(area.w * 0.85) / longest,
			(area.h * 0.8) / area.label.length / 1.2,
		);
	}

	const inset = (area: MapArea) => ({
		x: area.x + GAP,
		y: area.y + GAP,
		width: Math.max(area.w - GAP * 2, 0),
		height: Math.max(area.h - GAP * 2, 0),
	});

	const titleId = $derived(`map-title-${floor.id}`);
</script>

{#snippet label(area: MapArea)}
	{@const size = fontSize(area)}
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
{/snippet}

<svg
	viewBox="{-MARGIN} {-MARGIN} {floor.width + MARGIN * 2} {floor.height + MARGIN * 2}"
	role="group"
	aria-labelledby={titleId}
>
	<title id={titleId}>{floor.name}の地図</title>
	{#each floor.slabs as slab, index (index)}
		<rect class="outline" x={slab.x} y={slab.y} width={slab.w} height={slab.h} />
	{/each}
	{#each floor.slabs as slab, index (index)}
		<rect class="corridor" x={slab.x} y={slab.y} width={slab.w} height={slab.h} />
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
				<rect {...inset(area)} />
				{@render label(area)}
			</a>
			<!-- eslint-enable svelte/no-navigation-without-resolve -->
		{:else}
			<g class={area.kind}>
				{#if area.kind !== 'space'}<rect {...inset(area)} />{/if}
				{#if area.label.length > 0}{@render label(area)}{/if}
			</g>
		{/if}
	{/each}
	{#each floor.marks as mark (mark.label)}
		<text class="label mark" x={mark.x} y={mark.y} dy="0.35em" font-size="1.4">{mark.label}</text>
	{/each}
</svg>

<style lang="scss">
	// 色は文字の色と面の色を混ぜて作り、ダークでは明暗が入れ替わるようにする
	svg {
		--map-corridor: color-mix(in srgb, var(--fm-text) 10%, var(--fm-surface));
		--map-other: color-mix(in srgb, var(--fm-text) 24%, var(--fm-surface));
		--map-facility: color-mix(in srgb, var(--fm-text) 36%, var(--fm-surface));
		--map-office: color-mix(in srgb, var(--fm-text) 52%, var(--fm-surface));
		--map-classroom: color-mix(in srgb, var(--fm-text) 72%, var(--fm-surface));

		display: block;
		width: 100%;
		height: auto;
		max-height: 75vh;
	}
	text {
		fill: var(--fm-text);
		pointer-events: none;
	}
	.label {
		text-anchor: middle;
	}
	// 建物の外形だけを線で描く。線を先に描いて床で塗り、重なった床の内側の線を消す
	.outline {
		fill: none;
		stroke: var(--fm-text);
		stroke-width: 0.6;
	}
	.corridor {
		fill: var(--map-corridor);
	}
	.other rect {
		fill: var(--map-other);
	}
	.restroom rect {
		fill: var(--fm-makeup-soft);
	}
	.facility rect {
		fill: var(--map-facility);
	}
	.office rect {
		fill: var(--map-office);
	}
	.office text {
		fill: var(--fm-surface);
	}
	.space text,
	.mark {
		fill: var(--fm-text-muted);
	}
	.classroom rect {
		fill: var(--map-classroom);
	}
	.classroom text {
		fill: var(--fm-surface);
	}
	.classroom.used rect {
		fill: var(--fm-primary);
	}
	.classroom.used text {
		fill: var(--fm-on-primary);
		font-weight: 700;
	}
	.classroom.selected rect {
		stroke: var(--fm-link);
		stroke-width: 0.8;
	}
	.classroom:hover rect,
	.classroom:focus-visible rect {
		stroke: var(--fm-link);
		stroke-width: 0.5;
	}
	.classroom:focus-visible {
		outline: none;
	}
</style>
