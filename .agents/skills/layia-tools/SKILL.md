---

name: layia-tools
description: Use maps of buildings in the Layia format (`.layia` files) in programs, websites, documentation, editors, and CI. Use it for work with the `layia` npm package or its command line, `@layia/wasm`, or the Layia plugins for Vite, ESLint, Oxlint, Prettier, Shiki, remark, markdown-it, and language servers, and whenever a project should show, parse, check, or format an indoor map that is written in Layia. To write the map itself, use the `layia` skill.
---

# Using Layia maps in a project

## Choose the smallest tool

| Goal                                                   | Use                                                                                        |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| Find mistakes, format, or make SVG files               | The command line of `layia`                                                                |
| Work with rooms and floors in JavaScript or TypeScript | The functions of `layia`                                                                   |
| Import maps in a website                               | `@layia/vite-plugin`. The parser then stays out of the bundle                              |
| Maps in Markdown pages                                 | `@layia/remark-plugin` (Docusaurus, Astro, MDX) or `@layia/markdown-it-plugin` (VitePress) |
| Colors for Layia source code on a website              | `@layia/shiki`                                                                             |
| Checks and formatting next to other files              | `@layia/eslint-plugin`, `@layia/prettier-plugin`                                           |
| Editors with the Language Server Protocol              | `@layia/language-server`                                                                   |
| Go, Python, Rust, and other languages                  | `@layia/wasm`                                                                              |

All packages have the same version. The plugins for ESLint, Prettier, Vite, remark, and markdown-it have exactly this version of `layia` as a peer dependency, so install `layia` next to them and update all of them together. Node.js 22 or newer is required.

Read the README of a package before you configure it. It is in `node_modules/@layia/NAME/README.md`, or at `https://github.com/funmary-app/layia/tree/main/packages/NAME`.

## Command line

```sh
layia check --deny-warnings museum.layia
layia format --check museum.layia 1.layia
layia draw --output drawings museum.layia
```

- `check` and `draw` take the file of the building, and read the files of its floors and its CSS by themselves. `format` only changes the files that you name.
- In CI, use the first two commands. Each problem is one line, `FILE:LINE: error: MESSAGE`. `--json` prints a list of `{ file, line, severity, code, message }`.
- `layia draw --json` prints a list of `{ file, label, name, svg }` and writes no files. With `--stdin-path PATH -`, `check` and `draw` read the standard input as if it were in `PATH`.
- The exit status is 1 for problems in a file and 2 for a wrong command.

## Functions

```ts
import { readFileSync } from 'node:fs'
import { check, draw, format, LayiaError, listFiles, parse, toPathData } from 'layia'

const folder = new URL('./maps/', import.meta.url)
const read = (path: string) => readFileSync(new URL(path, folder), 'utf8')

const source = read('museum.layia')
const files = new Map(listFiles(source).map((path) => [path, read(path)]))

const building = parse(source, files)
const warnings = check(source, files)
const drawings = draw(source, files)
```

- The functions never open files. `listFiles` says which ones belong to a building, and the others take their texts as a `Map`. Leave the `Map` out only if the building is in one file.
- A mistake throws a `LayiaError` with `line`, and with `file` if it is in another file. Its `reason` is the message without them. Warnings are returned: `{ file, line, code, message }`.
- `draw` returns `{ label, name, svg }` for each floor.
- `format` works on one file, also on the file of a floor.
- `building.floors[].rooms[]` have `name`, `id`, `kinds`, `alt`, `at`, and their own `rooms`, `doors`, and `windows`. Rooms are nested, so walk them recursively. Translations are in the `Map`s `names` and `alts`. The types describe the rest.

To draw a map in your own way, do not work out `parts` and `cuts` yourself. `toPathData(room)` and `toPathData(floor.outlines)` return the `d` of a path in the units of the map, for a `<path fill-rule="evenodd">`. For a point, it is `''`.

## Maps from people you do not trust

- Show the SVG in an `<img>` element, not inline. It contains the CSS of the map as it is, which can change the page and load files from the network.
- Parse in a Web Worker with a time limit, because a file can be made to take a few seconds.
- Refuse paths from `listFiles` that start with `..`.

## Showing a map well

- `alt` and the names of rooms are the only text for people who cannot see the drawing. Put them into the page, for example as a list of the rooms on the floor, or into the `alt` of the image.
- Use `kinds` for icons and colors, and expect kinds that you do not know: any word is allowed.
- Use the order of `level`, not the order of the file, for a list of floors.
- `unit` can be missing. Without it, do not show distances.
