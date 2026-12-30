import { describe, expect, it } from 'vitest';
import { findMapRoom } from './campus-map.ts';

describe('findMapRoom', () => {
	it('教室の番号から、建物と階を引く', () => {
		expect(findMapRoom('363')).toMatchObject({ name: '363', floor: 'main-3' });
		expect(findMapRoom('595')).toMatchObject({ name: '595', floor: 'main-5' });
		expect(findMapRoom('R791')).toMatchObject({ name: 'R791', floor: 'research-2' });
	});

	it('全角と半角の違いや前後の空白は無視する', () => {
		expect(findMapRoom(' ３６３ ')).toMatchObject({ name: '363' });
		expect(findMapRoom('ｱﾄﾘｴ')).toMatchObject({ name: 'アトリエ', floor: 'main-1' });
	});

	it('時間割の PDF の「E工房」と「E工房(364)」は、エレ工で引く', () => {
		expect(findMapRoom('E工房')).toMatchObject({ name: 'エレ工', floor: 'main-3' });
		expect(findMapRoom('E工房(364)')).toMatchObject({ name: 'エレ工', floor: 'main-3' });
	});

	it('ポータルの「494C&D」や「オンライン (593)」も、地図の教室で引く', () => {
		expect(findMapRoom('494C&D')).toMatchObject({ name: '494C&D', floor: 'main-4' });
		expect(findMapRoom('495')).toMatchObject({ name: '495C&D', floor: 'main-4' });
		expect(findMapRoom('オンライン (593)')).toMatchObject({ name: '593', floor: 'main-5' });
	});

	it('地図にない教室は null', () => {
		expect(findMapRoom('オンライン')).toBeNull();
		expect(findMapRoom('架空の部屋')).toBeNull();
	});

	it('時間割に出てくる教室は、どれも地図にある', () => {
		const rooms = [
			'363',
			'364',
			'365',
			'484',
			'493',
			'494',
			'495',
			'583',
			'584',
			'585',
			'593',
			'594',
			'595',
			'E工房',
			'R725',
			'R781',
			'R782',
			'R791',
			'アトリエ',
			'講堂',
			'体育館',
			'大講義室',
		];
		expect(rooms.filter((room) => findMapRoom(room) === null)).toEqual([]);
	});
});
