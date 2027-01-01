// 文書に書いたリンク、コマンド、スキルの一覧が、実物とずれていないかを確かめる
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import packageJson from '../package.json' with { type: 'json' };

const root = join(import.meta.dirname, '..');

/** @param {string} file ルートからのパス */
const read = (file) => readFileSync(join(root, file), 'utf8');

// スキルは、外から取り込んだものなので見ない
const documents = execFileSync('git', ['ls-files', '-z', '--', '*.md', ':!.agents'], {
	cwd: root,
	encoding: 'utf8',
})
	.split('\0')
	.filter((file) => file !== '');

/** @param {string} markdown */
const withoutCodeBlocks = (markdown) => markdown.replaceAll(/^ *```.+?^ *```/gms, '');

/**
 * GitHub が見出しに付ける id。同じ見出しが続くときの連番は考えない
 * @param {string} heading
 */
const headingId = (heading) =>
	heading
		.trim()
		.toLowerCase()
		.replaceAll(/[^\p{L}\p{N}\p{M}\p{Pc}\- ]/gu, '')
		.replaceAll(' ', '-');

/** @param {string} file */
const headingIds = (file) =>
	[...withoutCodeBlocks(read(file)).matchAll(/^#+ (.+)$/gm)].map(([, text = '']) =>
		headingId(text),
	);

/**
 * リンク先のファイルか見出しがないリンク
 * @param {string} file
 */
function brokenLinks(file) {
	const links = withoutCodeBlocks(read(file)).matchAll(/\]\(([^()\s]+)\)/g);
	return [...links]
		.map(([, link = '']) => link)
		.filter((link) => !/^[a-z]+:/.test(link))
		.filter((link) => {
			const [path = '', id] = link.split('#');
			const target = path === '' ? file : join(dirname(file), decodeURIComponent(path));
			if (!existsSync(join(root, target))) return true;
			return (
				id !== undefined &&
				target.endsWith('.md') &&
				!headingIds(target).includes(decodeURIComponent(id))
			);
		});
}

// package.json の scripts になくても使える、pnpm のコマンド
const PNPM_COMMANDS = new Set(['add', 'exec', 'install', 'pack', 'update']);

/**
 * 実行したときに作られるもの (.gitignore にあるもの) か。CI にはない
 * @param {string} path
 */
const isIgnored = (path) =>
	spawnSync('git', ['check-ignore', '-q', path], { cwd: root }).status === 0;

describe('文書', () => {
	it.each(documents)('%s のリンク先がある', (file) => {
		expect(brokenLinks(file)).toEqual([]);
	});

	it.each(documents)('%s に書いた pnpm のコマンドがある', (file) => {
		const commands = [...read(file).matchAll(/`pnpm ([a-z][\w:-]*)/g)].map(
			([, command = '']) => command,
		);
		expect(
			commands.filter(
				(command) => !PNPM_COMMANDS.has(command) && !Object.hasOwn(packageJson.scripts, command),
			),
		).toEqual([]);
	});

	it.each(documents)('%s に書いた、リポジトリの中のパスがある', (file) => {
		const paths = [
			...read(file).matchAll(/`((?:apps|packages|scripts|deploy|docs|\.github)\/[\w./-]+)`/g),
		].map(([, path = '']) => path);
		expect(paths.filter((path) => !existsSync(join(root, path)) && !isIgnored(path))).toEqual([]);
	});

	it('AGENTS.md のスキルの一覧が、.agents/skills と同じ', () => {
		const section = read('AGENTS.md').split('\n## スキル\n')[1] ?? '';
		const listed = [...section.matchAll(/^\| (`[^|]+) \|/gm)].flatMap(([, cell = '']) =>
			[...cell.matchAll(/`([^`]+)`/g)].map(([, name]) => name),
		);
		expect(listed.toSorted()).toEqual(readdirSync(join(root, '.agents/skills')).toSorted());
	});
});
