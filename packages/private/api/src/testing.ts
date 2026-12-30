// 公開 API と MCP のテストが共有する部品
import {
	createAcademicCalendarStore,
	createAccessGrantStore,
	createAccessTokenStore,
	createApiActivityStore,
	createBusStore,
	createAuthStore,
	createClassChangeStore,
	createCourseStore,
	createHolidayStore,
	createNotificationStore,
	createPersonalSlotStore,
	createSourceHealthStore,
	createSubjectAbbreviationStore,
	createSubjectStore,
	createUserEventStore,
	type Database,
} from '@funmary/db';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import type { buildMcpServer } from './mcp-routes.ts';
import { createV1Routes } from './v1/routes.ts';

/** 全部入りの依存 (V1RoutesDeps)。依存を足すときは、ここだけを直せばよい */
export function createTestApiDeps(database: Database) {
	return {
		courses: createCourseStore(database),
		personalSlots: createPersonalSlotStore(database),
		subjects: createSubjectStore(database),
		classChanges: createClassChangeStore(database),
		academicCalendar: createAcademicCalendarStore(database),
		holidays: createHolidayStore(database),
		bus: createBusStore(database),
		subjectAbbreviations: createSubjectAbbreviationStore(database),
		estimateHolidays: () => [],
		notifications: createNotificationStore(database),
		userEvents: createUserEventStore(database),
		sourceHealth: createSourceHealthStore(database),
		accessGrants: createAccessGrantStore(database),
		accessTokens: createAccessTokenStore(database),
		users: createAuthStore(database),
		activity: createApiActivityStore(database),
	};
}

type TestApiDeps = ReturnType<typeof createTestApiDeps>;
type TokenScopes = Parameters<TestApiDeps['accessTokens']['issue']>[1]['scopes'];

/** 1 日有効なトークンの発行と、そのトークンでの公開 API の呼び出し */
export function createTestV1Client(deps: TestApiDeps, now: Date) {
	const app = createV1Routes(deps);
	return {
		tokenFor: (userId: string, scopes: TokenScopes, name = '手元のスクリプト') =>
			deps.accessTokens.issue(userId, { name, scopes }, new Date(now.getTime() + 86_400_000), now),
		call: (token: string, method: string, path: string, body?: unknown) =>
			app.request(path, {
				method,
				headers: {
					Authorization: `Bearer ${token}`,
					...(body === undefined ? {} : { 'content-type': 'application/json' }),
				},
				...(body === undefined ? {} : { body: JSON.stringify(body) }),
			}),
	};
}

/** MCP のサーバーに、通信を挟まずにつないだクライアント */
export async function connectTestMcpClient(server: ReturnType<typeof buildMcpServer>) {
	const client = new Client({ name: 'test', version: '1' });
	const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
	await Promise.all([client.connect(clientTransport), server.connect(serverTransport)]);
	return client;
}
