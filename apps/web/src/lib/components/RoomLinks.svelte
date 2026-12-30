<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { findMapRoom } from '#lib/campus-map.ts';

	// 教室の欄の教室ごとに、地図にある教室なら、マップの画面へのリンクにする。
	// 教室は URL に付けず、移動の state で渡す (地図の画面は、選んだものを URL に出さない)
	let { room }: { room: string } = $props();

	// 表示は欄の書き方のまま (「オンライン (593)」など) にし、リンク先だけを地図の教室にそろえる
	const parts = $derived(
		room
			.normalize('NFKC')
			.split(/[,、・/]/)
			.map((name) => name.trim())
			.filter((name) => name !== '')
			.map((name) => ({ name, onMap: findMapRoom(name)?.name ?? null })),
	);

	function openOnMap(event: MouseEvent, onMap: string) {
		// 新しいタブで開くときは、ふつうのリンクとして地図の画面だけを開く
		if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
			return;
		}
		event.preventDefault();
		void goto(resolve('app/map'), { state: { room: onMap } });
	}
</script>

<!-- 前後の文と空白なしでつなぐため、1 行に書く -->
<!-- prettier-ignore -->
{#if parts.length === 0}{room}{:else}{#each parts as part, index (index)}{#if index > 0}、{/if}{#if part.onMap}{const onMap = $derived(part.onMap)}<a href={resolve('app/map')} onclick={(event) => openOnMap(event, onMap)}>{part.name}</a>{:else}{part.name}{/if}{/each}{/if}
