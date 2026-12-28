/** 学内マップのデータ。scripts/layia-maps.js の layiaMaps が、ビルドのときに階ごとの図形へ変換する */
declare module '*.layia' {
	import type { MapFloor } from '#lib/campus-map.ts';

	const floors: readonly MapFloor[];
	export default floors;
}
