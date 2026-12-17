/**
 * 画面の準備 (hydration) の前に、利用者がサーバーの描いた `<select>` で選び直した値。
 * 準備では、欄が初めの値に戻される。通信が遅いと、その前に利用者が選び直していることがあるので、
 * 部品やページの初期化のときに呼んで、その選択を引き継ぐ。
 *
 * 選び直していないとき、ブラウザの中でないとき、画面の移動で新しく作るとき (まだ欄がない) は undefined。
 * DOM から読むので、値はいつも文字列になる。
 *
 * @example
 * let floorId = $state(choiceBeforeHydration('map-floor') ?? 'main-3');
 */
export function choiceBeforeHydration(id: string): string | undefined {
	if (typeof document === 'undefined') return undefined;
	const select = document.getElementById(id);
	if (!(select instanceof HTMLSelectElement)) return undefined;
	// サーバーは初めの値の <option> に selected を付けて描く。付いていなければ、ブラウザは先頭を選ぶ
	const initial = [...select.options].find((option) => option.defaultSelected) ?? select.options[0];
	return select.value === initial?.value ? undefined : select.value;
}
