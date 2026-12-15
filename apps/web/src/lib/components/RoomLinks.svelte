<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { splitRoomNames } from '@funmary/core';
	import { findMapRoom } from '#lib/campus-map.ts';

	// 教室の欄の教室ごとに、地図にある教室なら、教室の利用状況の地図へのリンクにする。
	// 教室は URL に付けず、移動の state で渡す (地図の画面は、選んだものを URL に出さない)
	let { room }: { room: string } = $props();

	const parts = $derived(
		splitRoomNames(room).map((name) => ({ name, onMap: findMapRoom(name)?.name ?? null })),
	);

	function openOnMap(event: MouseEvent, onMap: string) {
		// 新しいタブで開くときは、ふつうのリンクとして地図の画面だけを開く
		if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
			return;
		}
		event.preventDefault();
		void goto(resolve('app/rooms'), { state: { room: onMap } });
	}
</script>

<!-- 前後の文と空白なしでつなぐため、1 行に書く -->
<!-- prettier-ignore -->
{#if parts.length === 0}{room}{:else}{#each parts as part, index (index)}{#if index > 0}、{/if}{#if part.onMap}{@const onMap = part.onMap}<a href={resolve('app/rooms')} onclick={(event) => openOnMap(event, onMap)}>{part.name}</a>{:else}{part.name}{/if}{/each}{/if}
