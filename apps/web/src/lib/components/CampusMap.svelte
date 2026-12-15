<script lang="ts">
	import Panzoom, { type PanzoomObject } from '@panzoom/panzoom';
	import type { Attachment } from 'svelte/attachments';
	import type { MapArea, MapFloor } from '#lib/campus-map.ts';

	// 1 つの階の地図。図面のように、部屋を白地と線で描き、通路に点を打つ。
	// 授業のある教室を塗り、選んだ教室を太い枠で示す。拡大して小さい文字も読めるようにする
	let {
		floor,
		usedRooms,
		selectedRoom,
		roomHref,
		onselect,
	}: {
		floor: MapFloor;
		/** その時限に授業がある教室の名前 (地図の教室の名前) */
		usedRooms: ReadonlySet<string>;
		selectedRoom: string | null;
		/** 教室を押したときの移動先。onselect がなければ、ここへ移る */
		roomHref: (room: string) => string;
		/** 教室を押したときに、移動の代わりに呼ぶ */
		onselect?: (room: string) => void;
	} = $props();

	const MARGIN = 2;
	const MAX_SCALE = 6;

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

	const titleId = $derived(`map-title-${floor.id}`);
	const corridorId = $derived(`map-corridor-${floor.id}`);
	const hatchId = $derived(`map-hatch-${floor.id}`);

	let panzoom: PanzoomObject | undefined;
	let scale = $state(1);
	/** 地図を動かしたあとの click で、教室を開かないようにする */
	let moved = false;

	const zoomable: Attachment<HTMLElement> = (element) => {
		const viewport = element.parentElement!;
		const instance = Panzoom(element, {
			maxScale: MAX_SCALE,
			minScale: 1,
			contain: 'outside',
			panOnlyWhenZoomed: true,
			// 拡大していないときは、地図の上をなぞってもページを動かせるようにする
			touchAction: '',
		});
		panzoom = instance;
		const onChange = (event: Event) => {
			const detail = (event as CustomEvent<{ scale: number }>).detail;
			scale = detail.scale;
			const touchAction = detail.scale > 1 ? 'none' : '';
			element.style.touchAction = touchAction;
			viewport.style.touchAction = touchAction;
		};
		const onStart = () => (moved = false);
		const onPan = () => (moved = true);
		// ふつうのホイールはページを動かす。Ctrl を押したとき (トラックパッドのつまみを含む) と、拡大中だけ地図を拡大縮小する
		const onWheel = (event: WheelEvent) => {
			if (event.ctrlKey || instance.getScale() > 1) instance.zoomWithWheel(event);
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

	function selectRoom(event: MouseEvent, room: string) {
		if (moved) {
			event.preventDefault();
			return;
		}
		if (!onselect) return;
		event.preventDefault();
		onselect(room);
	}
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

<div class="map">
	<div class="viewport">
		<div class="canvas" {@attach zoomable}>
			<svg
				viewBox="{-MARGIN} {-MARGIN} {floor.width + MARGIN * 2} {floor.height + MARGIN * 2}"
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
					<rect class="outline" x={slab.x} y={slab.y} width={slab.w} height={slab.h} />
				{/each}
				{#each floor.slabs as slab, index (index)}
					<rect class="floor" x={slab.x} y={slab.y} width={slab.w} height={slab.h} />
					<rect x={slab.x} y={slab.y} width={slab.w} height={slab.h} fill="url(#{corridorId})" />
				{/each}
				{#each floor.areas as area, index (index)}
					{#if area.kind === 'classroom' && area.room}
						{@const room = area.room}
						<!-- eslint-disable svelte/no-navigation-without-resolve -- roomHref は resolve 済みの URL を返す -->
						<a
							href={roomHref(room)}
							class={[
								'classroom',
								usedRooms.has(room) && 'used',
								selectedRoom === room && 'selected',
							]}
							aria-label="{room}{usedRooms.has(room) ? ' (授業あり)' : ''}"
							aria-current={selectedRoom === room ? 'true' : undefined}
							onclick={(event) => selectRoom(event, room)}
						>
							<rect x={area.x} y={area.y} width={area.w} height={area.h} />
							{@render label(area)}
						</a>
						<!-- eslint-enable svelte/no-navigation-without-resolve -->
					{:else if area.kind === 'space'}
						<g class="space">{@render label(area)}</g>
					{:else}
						<g class={area.kind}>
							<rect x={area.x} y={area.y} width={area.w} height={area.h} />
							{#if area.kind === 'other'}
								<rect
									x={area.x}
									y={area.y}
									width={area.w}
									height={area.h}
									style:fill="url(#{hatchId})"
								/>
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
	<div class="zoom" role="group" aria-label="地図の大きさ">
		<button type="button" onclick={() => panzoom?.zoomIn()} disabled={scale >= MAX_SCALE}>
			拡大
		</button>
		<button type="button" onclick={() => panzoom?.zoomOut()} disabled={scale <= 1}>縮小</button>
		<button type="button" onclick={() => panzoom?.reset()} disabled={scale <= 1}>元に戻す</button>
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
	.zoom {
		display: flex;
		gap: 0.25rem;
		justify-content: flex-end;
		margin-top: 0.25rem;
	}
	.zoom button {
		@include toolbar-button.base;
		padding: 0 0.75rem;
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
	.office rect,
	.facility rect,
	.other rect,
	.restroom rect,
	.classroom rect {
		fill: var(--fm-surface);
		stroke: var(--fm-text-muted);
		stroke-width: 0.2;
	}
	.other rect + rect {
		stroke: none;
	}
	.restroom rect {
		fill: var(--fm-makeup-soft);
	}
	.office text,
	.space text,
	.mark {
		fill: var(--fm-text-muted);
	}
	.classroom rect {
		stroke: var(--fm-text);
		stroke-width: 0.35;
	}
	.classroom text {
		font-weight: 700;
	}
	.classroom.used rect {
		fill: var(--fm-primary);
	}
	.classroom.used text {
		fill: var(--fm-on-primary);
	}
	.classroom.selected rect {
		stroke: var(--fm-link);
		stroke-width: 0.9;
	}
	.classroom:hover rect,
	.classroom:focus-visible rect {
		stroke: var(--fm-link);
		stroke-width: 0.6;
	}
	.classroom:focus-visible {
		outline: none;
	}
</style>
