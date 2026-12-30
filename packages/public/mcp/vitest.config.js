import { defineProject } from 'vitest/config';
import { sharedTestOptions } from '../../../vitest.shared.js';

export default defineProject({
	test: {
		...sharedTestOptions,
		name: 'mcp',
		include: ['src/**/*.test.{js,ts}'],
		environment: 'node',
	},
});
