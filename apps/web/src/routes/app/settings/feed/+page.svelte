<script lang="ts">
	import CheckboxField from '#lib/components/CheckboxField.svelte';
	import Button, { Label } from '@smui/button';
	import { enhance } from '$app/forms';
	import { confirmSubmit } from '#lib/actions/confirm-submit.ts';
	import { createCopyState } from '#lib/clipboard.svelte.ts';
	import CopyField from '#lib/components/CopyField.svelte';
	import FormNotice from '#lib/components/FormNotice.svelte';
	import SettingsBreadcrumb from '#lib/components/SettingsBreadcrumb.svelte';

	let {
		data,
		form,
	}: {
		data: {
			subscription: { createdAt: string; lastUsedAt: string | null } | null;
			/** フィードに載せる通知の種類。発行していなければ null */
			kinds: string[] | null;
			kindOptions: readonly { kind: string; label: string }[];
		};
		form: {
			error?: string;
			message?: string;
			issued?: { rss: string; atom: string; json: string };
		} | null;
	} = $props();

	const copyState = createCopyState();
</script>

<svelte:head>
	<title>お知らせのフィード - Funmary</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<div class="page">
	<SettingsBreadcrumb current="お知らせのフィード" />
	<h1>お知らせのフィード</h1>
	<p>
		休講、補講、教室変更などの通知を、RSS リーダーで受け取れます。Funmary から送る仕組みではなく RSS
		リーダーが取りに来る仕組みなので、Discord や Webhook が不調なときの受け皿にもなります。
	</p>
	<p class="muted">載るのは直近 30 日、最大 50 件です。授業前のリマインダーは載りません。</p>

	<FormNotice error={form?.error} message={form?.message} />

	{#if form?.issued}
		{const issued = $derived(form.issued)}
		<section class="issued" aria-labelledby="issued-heading">
			<h2 id="issued-heading">購読 URL を発行しました</h2>
			<p>
				この画面を離れると、もう出せません。いまのうちに、RSS リーダーに登録してください。URL
				を知っている人は誰でもあなたの通知を見られるので、人に教えないでください。
			</p>

			<CopyField id="feed-url-rss" label="RSS (RSS 2.0)" value={issued.rss} {copyState} />
			<CopyField id="feed-url-atom" label="Atom (Atom 1.0)" value={issued.atom} {copyState} />
			<CopyField
				id="feed-url-json"
				label="JSON Feed (JSON Feed 1.1)"
				value={issued.json}
				{copyState}
			/>
			<p class="muted" role="status">{copyState.copied ? 'コピーしました。' : ''}</p>
		</section>
	{/if}

	{#if data.subscription}
		<section aria-labelledby="status-heading">
			<h2 id="status-heading">購読の状態</h2>
			<dl class="status">
				<dt>発行した日時</dt>
				<dd>{data.subscription.createdAt}</dd>
				<dt>RSS リーダーが最後に取りに来た日時</dt>
				<dd>{data.subscription.lastUsedAt ?? 'まだ取りに来ていません'}</dd>
			</dl>
			<p class="muted">
				安全のため、URL はもう一度出せません。別の端末に登録したいときや、URL
				を人に知られたときは、再発行してください。再発行すると前の URL は使えなくなるので、前の URL
				で登録した RSS リーダーからは削除してください。
			</p>
			<div class="actions">
				<form
					method="POST"
					action="?/issue"
					{@attach enhance(() => {
						copyState.reset();
					})}
				>
					<Button type="submit" variant="unelevated"><Label>再発行する</Label></Button>
				</form>
				<form
					method="POST"
					action="?/revoke"
					{@attach confirmSubmit(
						() => 'フィードリーダーで通知が更新されなくなります。購読 URL を無効にしますか？',
					)}
					{@attach enhance()}
				>
					<Button type="submit" variant="outlined"><Label>無効にする</Label></Button>
				</form>
			</div>
		</section>

		{#if data.kinds}
			<section aria-labelledby="kinds-heading">
				<h2 id="kinds-heading">フィードに載せる通知</h2>
				<form
					method="POST"
					action="?/kinds"
					{@attach enhance(
						() =>
							({ update }) =>
								update({ reset: false }),
					)}
					class="kinds-form"
				>
					<fieldset>
						<legend>フィードに載せる通知の種類</legend>
						{#each data.kindOptions as option (option.kind)}
							<CheckboxField
								name="kinds"
								value={option.kind}
								checked={data.kinds.includes(option.kind)}
							>
								{option.label}
							</CheckboxField>
						{/each}
					</fieldset>
					<Button type="submit" variant="unelevated"><Label>保存する</Label></Button>
				</form>
			</section>
		{/if}
	{:else}
		<section aria-labelledby="issue-heading">
			<h2 id="issue-heading">購読 URL を発行する</h2>
			<p class="muted">発行した URL を、RSS リーダーに登録します。</p>
			<form
				method="POST"
				action="?/issue"
				{@attach enhance(() => {
					copyState.reset();
				})}
			>
				<Button type="submit" variant="unelevated"><Label>購読 URL を発行する</Label></Button>
			</form>
		</section>
	{/if}
</div>

<style lang="scss">
	@use 'forms';
	@use 'mixins';
	@use 'surfaces';

	section {
		margin-top: 2rem;
	}

	.issued {
		padding: 1rem 1.25rem;
		border-radius: 0.75rem;
		background: var(--fm-primary-soft);

		h2 {
			margin-top: 0;
		}
	}

	.kinds-form {
		@include forms.column;
	}

	fieldset {
		@include mixins.stack(0.5rem);
		@include surfaces.outlined($margin: 0);
	}

	.actions {
		@include mixins.wrap-row(0.5rem);
	}

	/* スマホの幅でも日時が折り返さないよう、項目名の下に値を置く */
	.status {
		margin: 0;

		dt {
			color: var(--fm-text-muted);
			font-size: 0.875rem;
		}

		dd {
			margin: 0 0 0.5rem;
		}
	}
</style>
