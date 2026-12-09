import { describe, expect, it } from 'vitest';
import { keepFontsAsFiles } from './font-files.js';

describe('keepFontsAsFiles', () => {
	it('フォントのファイルは、大きさによらず CSS に埋め込まない', () => {
		expect(keepFontsAsFiles('/x/line-seed-jp-0-400-normal.woff2')).toBe(false);
		expect(keepFontsAsFiles('/x/line-seed-jp-0-400-normal.woff')).toBe(false);
	});

	it('フォント以外は、Vite の既定の判断に任せる', () => {
		expect(keepFontsAsFiles('/x/logo.svg')).toBeUndefined();
	});
});
