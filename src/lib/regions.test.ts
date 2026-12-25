import { describe, expect, it } from 'vitest';
import {
	holding,
	namespaceOf,
	regionMark,
	restrictedFile,
	unreadRegion,
	type RegionView
} from './regions';

// `people` is read by ada and the forge; `people/pay`, inside it, by ada alone; `vault` by
// no one but grace.
const regions: RegionView[] = [
	{ id: 'pay', folder: 'people/pay', readers: ['ada'] },
	{ id: 'hr', folder: 'people', readers: ['ada', 'forge'] },
	{ id: 'vault', folder: 'vault', readers: ['grace'] }
];

describe('the regions that hold a path', () => {
	it('are those whose folder is the path or holds it, the outermost first', () => {
		expect(holding(regions, 'people/pay/2026.csv').map((r) => r.id)).toEqual(['hr', 'pay']);
		expect(holding(regions, 'people/pay').map((r) => r.id)).toEqual(['hr', 'pay']);
		expect(holding(regions, 'people/ada.txt').map((r) => r.id)).toEqual(['hr']);
		expect(holding(regions, 'people').map((r) => r.id)).toEqual(['hr']);
	});

	it('leave out a folder whose name only starts the same, and the folders above', () => {
		expect(holding(regions, 'peoples.txt')).toEqual([]);
		expect(holding(regions, 'people-old/a.txt')).toEqual([]);
		expect(holding(regions, '')).toEqual([]);
		expect(holding([], 'people/ada.txt')).toEqual([]);
	});
});

describe('the namespace of a path', () => {
	it('is that of the innermost region that holds it, or the public one', () => {
		expect(namespaceOf(regions, 'people/pay/2026.csv')).toBe('pay');
		expect(namespaceOf(regions, 'people/ada.txt')).toBe('hr');
		expect(namespaceOf(regions, 'README.md')).toBeNull();
	});
});

describe('the region a user does not read', () => {
	it('is the outermost of those that hold the path without the user among its readers', () => {
		expect(unreadRegion(regions, 'forge', 'people/pay/2026.csv')?.id).toBe('pay');
		expect(unreadRegion(regions, 'forge', 'vault/key')?.id).toBe('vault');
		expect(unreadRegion(regions, 'grace', 'people/pay/2026.csv')?.id).toBe('hr');
	});

	it('is none for a path every region of which the user reads, or that no region holds', () => {
		expect(unreadRegion(regions, 'forge', 'people/ada.txt')).toBeNull();
		expect(unreadRegion(regions, 'ada', 'people/pay/2026.csv')).toBeNull();
		expect(unreadRegion(regions, 'forge', 'README.md')).toBeNull();
	});

	it('is the outermost region for a caller the server knows no user for', () => {
		expect(unreadRegion(regions, null, 'people/pay/2026.csv')?.id).toBe('hr');
		expect(unreadRegion(regions, null, 'README.md')).toBeNull();
	});
});

describe('the mark of a folder of a listing', () => {
	it('names the region of a folder the user does not read', () => {
		expect(regionMark(regions, 'forge', 'vault')).toBe('vault');
		expect(regionMark(regions, 'forge', 'people/pay')).toBe('pay');
	});

	it('is none for a folder of a region the user reads, and for a folder of no region', () => {
		expect(regionMark(regions, 'forge', 'people')).toBeNull();
		expect(regionMark(regions, 'ada', 'people/pay')).toBeNull();
		expect(regionMark(regions, 'forge', 'src')).toBeNull();
	});

	it('is none for a folder inside a region that is not a region of its own', () => {
		// The listing of `vault` itself says the folder is restricted; its folders are not
		// marked again.
		expect(regionMark(regions, 'forge', 'vault/old')).toBeNull();
	});
});

describe('the page of a restricted file', () => {
	const file = {
		path: 'vault/key.txt',
		kind: 'file' as const,
		size: 24,
		content: 'ab'.repeat(32)
	};

	it('keeps the path, the size and the id from the tree, and names the region and its folder', () => {
		expect(restrictedFile(file, 'vault', regions)).toEqual({
			...file,
			display: { kind: 'restricted', region: 'vault', folder: 'vault' }
		});
	});

	it('names a region the map no longer has without a folder', () => {
		expect(restrictedFile(file, 'gone', regions).display).toEqual({
			kind: 'restricted',
			region: 'gone',
			folder: null
		});
	});
});
