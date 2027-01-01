// パッケージの間の依存の向きを、設計書の図と同じに保つ。新しい向きの依存を足すときは、先に図を直し、その向きでよいかを考える。
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '..');
const DIAGRAM = 'docs/design/06-monorepo.md';

/**
 * 図の `a --> b & c` の行を、`a → b` の形にばらす
 * @param {string} markdown
 */
function edgesInDiagram(markdown) {
	const diagram = /```mermaid\n(.*?)```/s.exec(markdown)?.[1] ?? '';
	return [...diagram.matchAll(/^\s*(\w+)(?:\[.*?\])? --> (.+)$/gm)].flatMap(([, from, targets]) =>
		(targets ?? '').split('&').map((to) => `${from} → ${to.trim()}`),
	);
}

/** package.json の依存のうち、リポジトリの中のパッケージへのもの。名前は、図に合わせてディレクトリの名前にする */
function edgesInPackages() {
	const packages = ['apps', 'packages/public', 'packages/private'].flatMap((parent) =>
		readdirSync(join(root, parent), { withFileTypes: true })
			.filter((entry) => entry.isDirectory())
			.map((entry) => {
				/** @type {unknown} */
				const json = JSON.parse(
					readFileSync(join(root, parent, entry.name, 'package.json'), 'utf8'),
				);
				const { name, dependencies = {} } =
					/** @type {{ name: string; dependencies?: Record<string, string> }} */ (json);
				return { dir: entry.name, name, dependencies: Object.keys(dependencies) };
			}),
	);
	const dirs = new Map(packages.map(({ name, dir }) => [name, dir]));
	return packages.flatMap(({ dir, dependencies }) =>
		dependencies.flatMap((name) => {
			const to = dirs.get(name);
			return to === undefined ? [] : [`${dir} → ${to}`];
		}),
	);
}

/**
 * ほかに依存しないものから順に取り除き、残ったもの (循環しているか、循環に依存しているもの) を返す
 * @param {string[]} edges
 * @returns {string[]}
 */
function edgesAroundCycles(edges) {
	const sources = new Set(edges.map((edge) => edge.split(' → ')[0]));
	const rest = edges.filter((edge) => sources.has(edge.split(' → ')[1]));
	return rest.length === edges.length ? rest : edgesAroundCycles(rest);
}

describe('パッケージの間の依存', () => {
	it('設計書の図にある向きだけで、図にある向きはすべて使っている', () => {
		const diagram = edgesInDiagram(readFileSync(join(root, DIAGRAM), 'utf8'));
		expect(edgesInPackages().toSorted()).toEqual(diagram.toSorted());
	});

	it('循環しない', () => {
		expect(edgesAroundCycles(edgesInPackages())).toEqual([]);
	});
});
