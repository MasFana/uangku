import { describe, expect, it } from 'vitest';
import { deriveAnalytics } from '$lib/client/derive';
import {
	buildAnalyticsFixture,
	LONG_NOTE,
	LONG_CATEGORY_NAME,
	LONG_WALLET_NAME
} from '$lib/dev/analytics-fixtures';

function derive(kind: string) {
	const source = buildAnalyticsFixture(kind);
	if (!source) throw new Error(`fixture ${kind} missing`);
	return { source, result: deriveAnalytics(source.transactions, source.wallets, source.categories, { range: 'month' }) };
}

describe('break-ui analytics fixtures', () => {
	it('worst case falls inside the real schema limits', () => {
		const { source } = derive('worst');
		expect(source.wallets.every((w) => w.name.length <= 50)).toBe(true);
		expect(source.categories.every((c) => c.name.length <= 50)).toBe(true);
		expect(source.transactions.every((t) => (t.note?.length ?? 0) <= 200)).toBe(true);
		expect(LONG_NOTE.length).toBeGreaterThan(150);
	});

	it('worst case puts the failures on the first rendered rows', () => {
		const { result } = derive('worst');
		expect(result.summary.count).toBe(15);
		expect(result.summary.transferCount).toBe(3);
		expect(result.summary.largest?.amount).toBe(1_875_000_000);
		expect(result.summary.largest?.note).toBe(LONG_NOTE);
		expect(result.categories[0]?.name).toBe(LONG_CATEGORY_NAME);
		expect(result.wallets[0]?.name).toBe(LONG_WALLET_NAME);
	});

	it('one renders every dataset count at 1', () => {
		const { result } = derive('one');
		expect(result.summary.count).toBe(1);
		expect(result.summary.transferCount).toBe(0);
		expect(result.categories).toHaveLength(1);
		expect(result.wallets).toHaveLength(1);
		expect(result.summary.largest?.type).toBe('expense');
	});

	it('empty keeps the range but has no rows', () => {
		const { result } = derive('empty');
		expect(result.summary.count).toBe(0);
		expect(result.categories).toHaveLength(0);
		expect(result.wallets).toHaveLength(0);
		expect(result.series.length).toBeGreaterThan(0);
	});

	it('1,000 rows stay aggregated into wallet and category lists', () => {
		const { source, result } = derive('thousand');
		expect(source.transactions).toHaveLength(1000);
		expect(result.summary.count).toBe(1000);
		expect(result.summary.transferCount).toBe(100);
		expect(result.wallets).toHaveLength(24);
		expect(result.categories.length).toBeLessThanOrEqual(30);
	});
});