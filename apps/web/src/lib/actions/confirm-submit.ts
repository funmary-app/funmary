// 破壊的な操作 (削除、取り消し、退会など) の前に、確認のダイアログを出す Svelte のアタッチメント。
// JavaScript が無効なブラウザでは、確認を表示せずにフォームを送信する。

// enhance は、ほかのリスナーが送信を取り消したか確認せずに送信する。
// フォームに capture リスナーを登録すると、アタッチメントの順序にかかわらず enhance より先に呼ばれる。
// stopImmediatePropagation() で enhance にイベントが渡るのを防ぐ。
// 「続ける」が押されたら、同じボタンでもう一度送信する (このときは止めない)。
import { askConfirm } from '#lib/confirm-dialog.svelte.ts';

export function confirmSubmit(getMessage: () => string) {
	return (node: HTMLFormElement) => {
		let confirmed = false;
		const onSubmit = (event: SubmitEvent) => {
			if (confirmed) {
				confirmed = false;
				return;
			}
			event.preventDefault();
			event.stopImmediatePropagation();
			const submitter = event.submitter ?? undefined;
			void askConfirm(getMessage()).then((accepted) => {
				if (!accepted || !node.isConnected) return;
				confirmed = true;
				node.requestSubmit(submitter);
			});
		};
		node.addEventListener('submit', onSubmit, { capture: true });
		return () => node.removeEventListener('submit', onSubmit, { capture: true });
	};
}
