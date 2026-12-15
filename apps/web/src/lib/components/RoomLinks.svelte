<script lang="ts">
	import { resolve } from '$app/paths';
	import { splitRoomNames } from '@funmary/core';
	import { findMapRoom } from '#lib/campus-map.ts';

	// 教室の欄の教室ごとに、地図にある教室なら、教室の利用状況の地図へのリンクにする
	let { room }: { room: string } = $props();

	const parts = $derived(
		splitRoomNames(room).map((name) => ({ name, onMap: findMapRoom(name)?.name ?? null })),
	);
</script>

<!-- 前後の文と空白なしでつなぐため、1 行に書く -->
<!-- prettier-ignore -->
{#if parts.length === 0}{room}{:else}{#each parts as part, index (index)}{#if index > 0}、{/if}{#if part.onMap}<a href="{resolve(`app/rooms?room=${encodeURIComponent(part.onMap)}`)}#map">{part.name}</a>{:else}{part.name}{/if}{/each}{/if}
