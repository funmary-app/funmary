<script lang="ts">
	import Panzoom, { type PanzoomObject } from '@panzoom/panzoom';
	import type { Snippet } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import IconFitScreen from '~icons/material-symbols/fit-screen-outline';
	import IconZoomIn from '~icons/material-symbols/zoom-in';
	import IconZoomOut from '~icons/material-symbols/zoom-out';
	import { MAP_FRAME, type MapArea, type MapFloor, type Shape } from '#lib/campus-map.ts';

	// 1 つの階の地図。図面のように、部屋を白地と線で描き、通路に点を打つ。
	// 授業のある教室を塗り、選んだ教室を太い枠で示す。拡大して小さい文字も読めるようにする
	let {
		floor,
		usedRooms,
		selectedRoom,
		onselect,
		legend,
	}: {
		floor: MapFloor;
		/** その時限に授業がある教室の名前 (地図の教室の名前) */
		usedRooms: ReadonlySet<string>;
		selectedRoom: string | null;
		/** 教室を押したときに呼ぶ */
		onselect: (room: string) => void;
		/** 地図の真下の左に置く凡例。右には拡大縮小のボタンを置く */
		legend?: Snippet;
	} = $props();

	const MARGIN = 2;
	const MAX_SCALE = 6;
	/** 階段の踏み面の線の間隔 */
	const TREAD = 0.5;

	/** 種類ごとの文字の大きさ。階や部屋の大きさで変わらないよう、収まらないときだけ小さくする */
	const FONT_SIZE: Record<MapArea['kind'], number> = {
		classroom: 2.6,
		facility: 2,
		office: 1,
		space: 1.2,
		other: 1,
		restroom: 1,
		elevator: 1.2,
		stairs: 1,
	};

	/** 文字の幅を、全角を 1 として数える。数字や英字は、太字の大文字でも枠に収まるように 0.75 とする */
	const textWidth = (text: string) =>
		[...text].reduce((sum, char) => sum + (char.charCodeAt(0) < 0x80 ? 0.75 : 1), 0);

	function fontSize(area: MapArea) {
		const { w, h } = area.labelBox ?? area;
		const longest = Math.max(...area.label.map(textWidth), 1);
		return Math.min(
			FONT_SIZE[area.kind],
			(w * 0.85) / longest,
			(h * 0.8) / area.label.length / 1.2,
		);
	}

	/** 階段の踏み面の線。長い辺に沿って並べる */
	function treads(area: Shape) {
		const vertical = area.h >= area.w;
		const length = vertical ? area.h : area.w;
		return Array.from({ length: Math.floor(length / TREAD) - 1 }, (_, index) => {
			const at = (index + 1) * TREAD;
			return vertical
				? { x1: area.x, y1: area.y + at, x2: area.x + area.w, y2: area.y + at }
				: { x1: area.x + at, y1: area.y, x2: area.x + at, y2: area.y + area.h };
		});
	}

	const titleId = $derived(`map-title-${floor.id}`);
	const corridorId = $derived(`map-corridor-${floor.id}`);
	const hatchId = $derived(`map-hatch-${floor.id}`);

	let panzoom: PanzoomObject | undefined;
	let scale = $state(1);
	/** 地図を動かしたあとの click で、教室を開かないようにする */
	let moved = false;

	/**
	 * 拡大していないときは、1 本指でなぞるとページが動き、2 本指でつまむと地図が拡大縮小する。
	 * pinch-zoom を外すと、ブラウザがページを拡大する代わりに、panzoom が 2 本指の動きを受け取る
	 */
	const touchActionFor = (zoomed: boolean) => (zoomed ? 'none' : 'pan-x pan-y');

	const zoomable: Attachment<HTMLElement> = (element) => {
		const viewport = element.parentElement!;
		const instance = Panzoom(element, {
			maxScale: MAX_SCALE,
			minScale: 1,
			contain: 'outside',
			panOnlyWhenZoomed: true,
			touchAction: touchActionFor(false),
		});
		panzoom = instance;
		const onChange = (event: Event) => {
			const detail = (event as CustomEvent<{ scale: number }>).detail;
			scale = detail.scale;
			const touchAction = touchActionFor(detail.scale > 1);
			element.style.touchAction = touchAction;
			viewport.style.touchAction = touchAction;
		};
		const onStart = () => (moved = false);
		const onPan = () => (moved = true);
		// ホイールで拡大縮小する。拡大していないときに縮める向きへ回したら、地図はそれ以上縮まないので、ページを動かす
		const onWheel = (event: WheelEvent) => {
			const delta = event.deltaY === 0 ? event.deltaX : event.deltaY;
			if (delta > 0 && instance.getScale() <= 1) return;
			instance.zoomWithWheel(event);
		};
		element.addEventListener('panzoomchange', onChange);
		element.addEventListener('panzoomstart', onStart);
		element.addEventListener('panzoompan', onPan);
		viewport.addEventListener('wheel', onWheel, { passive: false });
		return () => {
			element.removeEventListener('panzoomchange', onChange);
			element.removeEventListener('panzoomstart', onStart);
			element.removeEventListener('panzoompan', onPan);
			viewport.removeEventListener('wheel', onWheel);
			instance.destroy();
			panzoom = undefined;
		};
	};

	// 階を切り替えたら、拡大を戻す。前の階の拡大した位置は、ほかの階では意味がない
	$effect(() => {
		void floor.id;
		panzoom?.reset({ animate: false });
	});

	function selectRoom(event: Event, room: string) {
		if (moved) return;
		event.preventDefault();
		onselect(room);
	}

	function onRoomKeydown(event: KeyboardEvent, room: string) {
		if (event.key !== 'Enter' && event.key !== ' ') return;
		moved = false;
		selectRoom(event, room);
	}
</script>

{#snippet shape(area: Shape, className?: string, fill?: string)}
	{#if area.outline}
		<polygon
			class={className}
			points={area.outline.map((point) => `${point.x},${point.y}`).join(' ')}
			style:fill
		/>
	{:else if area.round}
		<ellipse
			class={className}
			cx={area.x + area.w / 2}
			cy={area.y + area.h / 2}
			rx={area.w / 2}
			ry={area.h / 2}
			style:fill
		/>
	{:else}
		<rect class={className} x={area.x} y={area.y} width={area.w} height={area.h} style:fill />
	{/if}
{/snippet}

{#snippet label(area: MapArea)}
	{const size = $derived(fontSize(area))}
	{const box = $derived(area.labelBox ?? area)}
	<text
		class="label"
		x={box.x + box.w / 2}
		y={box.y + box.h / 2 - ((area.label.length - 1) * size * 1.2) / 2}
		font-size={size}
	>
		{#each area.label as line, index (index)}
			<tspan x={box.x + box.w / 2} dy={index === 0 ? '0.35em' : '1.2em'}>{line}</tspan>
		{/each}
	</text>
{/snippet}

<div class="map">
	<div class="viewport">
		<div class="canvas" {@attach zoomable}>
			<svg
				viewBox="{-MARGIN} {-MARGIN} {MAP_FRAME.width + MARGIN * 2} {MAP_FRAME.height + MARGIN * 2}"
				role="group"
				aria-labelledby={titleId}
			>
				<title id={titleId}>{floor.name}の地図</title>
				<defs>
					<pattern id={corridorId} width="1" height="1" patternUnits="userSpaceOnUse">
						<circle class="dot" cx="0.5" cy="0.5" r="0.09" />
					</pattern>
					<pattern
						id={hatchId}
						width="0.8"
						height="0.8"
						patternUnits="userSpaceOnUse"
						patternTransform="rotate(45)"
					>
						<line class="hatch-line" x1="0" y1="0" x2="0" y2="0.8" />
					</pattern>
				</defs>
				{#each floor.slabs as slab, index (index)}
					{@render shape(slab, 'outline')}
				{/each}
				{#each floor.slabs as slab, index (index)}
					{@render shape(slab, 'floor')}
					{@render shape(slab, undefined, `url(#${corridorId})`)}
				{/each}
				{#each floor.areas as area, index (index)}
					{#if area.kind === 'classroom' && area.room}
						{const room = $derived(area.room)}
						<g
							role="button"
							tabindex="0"
							class={[
								'classroom',
								usedRooms.has(room) && 'used',
								selectedRoom === room && 'selected',
							]}
							aria-label="{room}{usedRooms.has(room) ? ' (授業あり)' : ''}"
							aria-current={selectedRoom === room ? 'true' : undefined}
							onclick={(event) => selectRoom(event, room)}
							onkeydown={(event) => onRoomKeydown(event, room)}
						>
							{@render shape(area)}
							{@render label(area)}
						</g>
					{:else if area.kind === 'space'}
						<g class="space">
							{@render shape(area)}
							{@render label(area)}
						</g>
					{:else}
						<g class={area.kind}>
							{@render shape(area)}
							{#if area.kind === 'other'}
								{@render shape(area, 'pattern', `url(#${hatchId})`)}
							{:else if area.kind === 'stairs'}
								{#each treads(area) as tread, treadIndex (treadIndex)}
									<line class="tread" {...tread} />
								{/each}
							{/if}
							{#if area.label.length > 0}{@render label(area)}{/if}
						</g>
					{/if}
				{/each}
				{#each floor.marks as mark (mark.label)}
					<text class="label mark" x={mark.x} y={mark.y} dy="0.35em" font-size="1.4">
						{mark.label}
					</text>
				{/each}
			</svg>
		</div>
	</div>
	<!-- 地図の部屋を隠さないよう、地図には重ねずに真下に置く -->
	<div class="below">
		{#if legend}<div>{@render legend()}</div>{/if}
		<div class="zoom" role="group" aria-label="地図の大きさ">
			<button
				type="button"
				aria-label="拡大"
				title="拡大"
				onclick={() => panzoom?.zoomIn()}
				disabled={scale >= MAX_SCALE}
			>
				<IconZoomIn aria-hidden="true" />
			</button>
			<button
				type="button"
				aria-label="縮小"
				title="縮小"
				onclick={() => panzoom?.zoomOut()}
				disabled={scale <= 1}
			>
				<IconZoomOut aria-hidden="true" />
			</button>
			<button
				type="button"
				aria-label="元に戻す"
				title="元に戻す"
				onclick={() => panzoom?.reset()}
				disabled={scale <= 1}
			>
				<IconFitScreen aria-hidden="true" />
			</button>
		</div>
	</div>
</div>

<style lang="scss">
	@use 'toolbar-button';

	.viewport {
		overflow: hidden;
		border-radius: 0.25rem;
	}
	svg {
		display: block;
		width: 100%;
		height: auto;
		max-height: 75vh;
	}
	.below {
		display: flex;
		gap: 0.5rem;
		align-items: center;
		justify-content: space-between;
		margin-top: 0.5rem;
	}
	.zoom {
		display: flex;
		flex: none;
		gap: 0.25rem;
		margin-left: auto;
	}
	.zoom button {
		@include toolbar-button.base;
		font-size: 1.5rem;

		// 押せないときは、枠と背景はそのままに、アイコンだけを薄くする
		&:disabled {
			color: color-mix(in srgb, var(--fm-text) 30%, var(--fm-surface));
			cursor: default;
			&:hover {
				background: var(--fm-surface);
			}
		}
	}
	text {
		fill: var(--fm-text);
		pointer-events: none;
	}
	.label {
		text-anchor: middle;
	}
	// 建物の外形だけを太い線で描く。線を先に描いて床で塗り、重なった床の内側の線を消す
	.outline {
		fill: none;
		stroke: var(--fm-text);
		stroke-width: 0.7;
	}
	.floor {
		fill: var(--fm-surface-muted);
	}
	.dot {
		fill: var(--fm-outline);
		opacity: 0.6;
	}
	.hatch-line {
		stroke: var(--fm-outline);
		stroke-width: 0.18;
	}
	// 部屋は白地を細い線で囲む。隣どうしの線は重なって 1 本に見える
	.office :is(rect, polygon, ellipse),
	.facility :is(rect, polygon, ellipse),
	.other :is(rect, polygon, ellipse),
	.restroom :is(rect, polygon, ellipse),
	.elevator :is(rect, polygon, ellipse),
	.stairs :is(rect, polygon, ellipse),
	.classroom :is(rect, polygon, ellipse) {
		fill: var(--fm-surface);
		stroke: var(--fm-text-muted);
		stroke-width: 0.2;
	}
	// 壁のない場所なので、床の色のまま輪郭だけを描く
	.space :is(rect, polygon, ellipse) {
		fill: none;
		stroke: var(--fm-text-muted);
		stroke-width: 0.2;
	}
	.other .pattern {
		stroke: none;
	}
	.restroom :is(rect, polygon, ellipse) {
		fill: var(--fm-makeup-soft);
	}
	// エレベーターと階段は、トイレと同じく、部屋を探すときの目印にする
	.elevator :is(rect, polygon, ellipse) {
		fill: color-mix(in srgb, var(--fm-link) 22%, var(--fm-surface));
	}
	.elevator text {
		fill: var(--fm-link);
		font-weight: 700;
	}
	.stairs :is(rect, polygon, ellipse) {
		fill: var(--fm-room-changed-soft);
	}
	.tread {
		stroke: var(--fm-text-muted);
		stroke-width: 0.12;
	}
	.office text,
	.space text,
	.mark {
		fill: var(--fm-text-muted);
	}
	.classroom {
		cursor: pointer;
	}
	.classroom :is(rect, polygon, ellipse) {
		stroke: var(--fm-text);
		stroke-width: 0.35;
	}
	.classroom text {
		font-weight: 700;
	}
	.classroom.used :is(rect, polygon, ellipse) {
		fill: var(--fm-primary);
	}
	.classroom.used text {
		fill: var(--fm-on-primary);
	}
	.classroom.selected :is(rect, polygon, ellipse) {
		stroke: var(--fm-link);
		stroke-width: 0.9;
	}
	.classroom:hover :is(rect, polygon, ellipse),
	.classroom:focus-visible :is(rect, polygon, ellipse) {
		stroke: var(--fm-link);
		stroke-width: 0.6;
	}
	.classroom:focus-visible {
		outline: none;
	}
</style>
