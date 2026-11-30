/**
 * Dev-only worst-case fixtures for the Analytics screen (break-ui skill).
 *
 * Imported exclusively through `import('$lib/dev/analytics-fixtures')` inside an
 * `import.meta.env.DEV` branch in `routes/analytics/+page.svelte`, so no fixture
 * bytes reach the production bundle. Values come from CATALOG.md and the real
 * limits in `$lib/server/validation.ts` (wallet/category name 50, note 200).
 */
import type { CategoryDTO, TransactionDTO, WalletDTO } from '$lib/shared/sync-contract';
import { todayInJakarta } from '$lib/shared/dates';

export const FIXTURE_MARKER = 'BREAK_UI_ANALYTICS_FIXTURE_DO_NOT_SHIP';

export interface AnalyticsSource {
	transactions: TransactionDTO[];
	wallets: WalletDTO[];
	categories: CategoryDTO[];
}

export const LONG_WALLET_NAME = 'Tabungan-Dana-Pendidikan-Anak-Universitas-Gadjah';
export const LONG_CATEGORY_NAME = 'Perlengkapan Rumah Tangga dan Perawatan Keluarga';
export const UNBREAKABLE_CATEGORY_NAME = 'LanggananDigitalHiburanKeluargaBesar';
export const LONG_NOTE =
	'Pembayaran uang muka rumah beserta biaya administrasi, provisi bank, dan asuransi. <script>alert(1)</script> &amp; **dokumen** sudah dicek ulang oleh notaris, bank, dan keluarga besar. 🦊';

const USER_ID = 'usr_break_ui_fixture';
const CREATED_AT = '2026-01-01T00:00:00.000Z';

const today = todayInJakarta();
const YEAR = today.getUTCFullYear();
const MONTH = today.getUTCMonth();
const LAST_DAY = new Date(Date.UTC(YEAR, MONTH + 1, 0)).getUTCDate();

/** ISO timestamp inside the current Jakarta month, so the default month range shows the row. */
function dayIso(day: number, hour = 9): string {
	return new Date(Date.UTC(YEAR, MONTH, Math.min(day, LAST_DAY), hour)).toISOString();
}

/** ISO timestamp in the previous month, used only for the "vs bulan lalu" comparison. */
function prevMonthIso(day: number): string {
	return new Date(Date.UTC(YEAR, MONTH - 1, day, 9)).toISOString();
}

let clock = 0;

function wallet(id: string, name: string, archived = false): WalletDTO {
	clock += 1;
	return {
		id,
		userId: USER_ID,
		hlc: `fixture-${clock}:0:${USER_ID}`,
		serverUpdatedAt: clock,
		deletedAt: null,
		createdAt: CREATED_AT,
		name,
		type: 'bank',
		initialBalance: 0,
		currentBalance: 0,
		icon: null,
		archived
	};
}

function category(
	id: string,
	name: string,
	kind: CategoryDTO['kind'] = 'expense',
	archived = false,
	// Warna penanda ikut diuji: sebagian berwarna, satu baris tetap null untuk bar fallback.
	color: CategoryDTO['color'] = kind === 'income' ? '#0f766e' : '#c2410c'
): CategoryDTO {
	clock += 1;
	return {
		id,
		userId: USER_ID,
		hlc: `fixture-${clock}:0:${USER_ID}`,
		serverUpdatedAt: clock,
		deletedAt: null,
		createdAt: CREATED_AT,
		name,
		kind,
		icon: null,
		color,
		archived
	};
}

function tx(
	id: string,
	type: TransactionDTO['type'],
	amount: number,
	occurredAt: string,
	walletId: string,
	categoryId: string | null,
	note: string | null = null,
	transferWalletId: string | null = null
): TransactionDTO {
	clock += 1;
	return {
		id,
		userId: USER_ID,
		hlc: `fixture-${clock}:0:${USER_ID}`,
		serverUpdatedAt: clock,
		deletedAt: null,
		createdAt: occurredAt,
		walletId,
		categoryId,
		type,
		amount,
		transferWalletId,
		note,
		occurredAt,
		receiptKey: null,
		updatedAt: occurredAt
	};
}

/**
 * Worst case. Failures are spread across the first rendered rows of each list:
 * category rows 1-3 carry a 48-char name, a spaced name, and an unbreakable token;
 * wallet rows start with the 48-char hyphenated name; the largest card carries the
 * 196-char note, `&amp;`, raw `<script>`, emoji, and the longest category+wallet.
 */
function worstSource(): AnalyticsSource {
	const wallets = [
		wallet('w_th_main', 'Tabungan Utama'),
		wallet('w_th_long', LONG_WALLET_NAME),
		wallet('w_th_emoji', '🦊 Dompet Keluarga'),
		wallet('w_th_short', 'B'),
		wallet('w_th_gaji', 'Rekening Gaji'),
		wallet('w_th_cash', 'Dompet Tunai'),
		wallet('w_th_arch', 'Dompet Lama', true)
	];
	const categories = [
		category('c_th_long', 'Langganan Digital dan Hiburan Keluarga'),
		category('c_th_unbreak', UNBREAKABLE_CATEGORY_NAME),
		category('c_th_50', LONG_CATEGORY_NAME, 'expense', false, null),
		category('c_th_kado', '🎁 Kado & Hadiah'),
		category('c_th_gaji', 'Gaji & Bonus', 'income'),
		category('c_th_hadiah', 'Hadiah', 'income'),
		category('c_th_hadiah_exp', 'Hadiah', 'expense'),
		category('c_th_sedekah', 'Sedekah'),
		category('c_th_arch', 'Belanja Lama', 'expense', true)
	];
	const transactions = [
		// The largest transaction: 196-char note, escaped HTML, longest category and wallet.
		tx('t_worst_01', 'expense', 1_875_000_000, dayIso(2), 'w_th_long', 'c_th_50', LONG_NOTE),
		tx('t_worst_02', 'income', 1_750_000_000, dayIso(1), 'w_th_gaji', 'c_th_gaji', 'Gaji November'),
		tx('t_worst_03', 'expense', 250_000_000, dayIso(3), 'w_th_long', 'c_th_long', 'Sewa kantor lantai 3\n+ deposit 2 bulan'),
		tx('t_worst_04', 'expense', 125_000_000, dayIso(4), 'w_th_emoji', 'c_th_unbreak'),
		tx('t_worst_05', 'expense', 12_500_000, dayIso(5), 'w_th_short', 'c_th_long'),
		tx('t_worst_06', 'transfer', 500_000_000, dayIso(6), 'w_th_main', null, null, 'w_th_long'),
		tx('t_worst_07', 'income', 50_000_000, dayIso(7), 'w_th_emoji', 'c_th_hadiah', '<script>alert(1)</script> &amp; **teks**'),
		tx('t_worst_08', 'expense', 1, dayIso(8), 'w_th_cash', 'c_th_sedekah', ''),
		tx('t_worst_09', 'expense', 7_500_000, dayIso(9), 'w_th_arch', 'c_th_hadiah_exp'),
		tx('t_worst_10', 'transfer', 250_000_000, dayIso(10), 'w_th_gaji', null, null, 'w_th_cash'),
		tx('t_worst_11', 'expense', 33_333_333, dayIso(11), 'w_th_main', 'c_th_kado'),
		tx('t_worst_12', 'expense', 0, dayIso(12), 'w_th_cash', 'c_th_arch'),
		tx('t_worst_13', 'transfer', 1, dayIso(13), 'w_th_short', null, null, 'w_th_emoji'),
		tx('t_worst_14', 'expense', 45_000_000, dayIso(14), 'w_th_cash', null),
		tx('t_worst_15', 'expense', 99_999_999, dayIso(15), 'w_th_main', 'c_th_long'),
		// Previous-month rows drive a large "vs bulan lalu" delta.
		tx('t_prev_01', 'expense', 1_000_000_000, prevMonthIso(10), 'w_th_main', 'c_th_long'),
		tx('t_prev_02', 'income', 250_000_000, prevMonthIso(12), 'w_th_gaji', 'c_th_gaji')
	];
	return { transactions, wallets, categories };
}

function oneSource(): AnalyticsSource {
	return {
		transactions: [tx('t_one_01', 'expense', 8_500_000, dayIso(1), 'w_one', 'c_one', 'Makan siang tim')],
		wallets: [wallet('w_one', 'Tabungan Utama')],
		categories: [category('c_one', 'Makanan')]
	};
}

/** 1,000 rows is the realistic upper bound for one screen's period; lists stay aggregated. */
function thousandSource(): AnalyticsSource {
	const wallets: WalletDTO[] = [];
	for (let i = 0; i < 24; i += 1) {
		wallets.push(wallet(`w_bulk_${i}`, `Dompet ${String(i + 1).padStart(2, '0')}`));
	}
	const categories: CategoryDTO[] = [];
	for (let i = 0; i < 30; i += 1) {
		categories.push(
			category(`c_bulk_${i}`, `Kategori ${String(i + 1).padStart(2, '0')}`, i % 5 === 0 ? 'income' : 'expense')
		);
	}
	const incomeCategories = categories.filter((c) => c.kind === 'income');
	const expenseCategories = categories.filter((c) => c.kind === 'expense');
	const transactions: TransactionDTO[] = [];
	for (let i = 0; i < 1000; i += 1) {
		const slot = i % 10;
		const type: TransactionDTO['type'] = slot < 4 ? 'income' : slot < 9 ? 'expense' : 'transfer';
		const isIncome = type === 'income';
		const amount = isIncome
			? 3_000_000 + (i % 30) * 250_000
			: type === 'expense'
				? 25_000 + (i % 70) * 75_000
				: 1_000_000;
		transactions.push(
			tx(
				`t_bulk_${i}`,
				type,
				amount,
				dayIso((i % 28) + 1),
				wallets[i % wallets.length].id,
				type === 'transfer' ? null : isIncome ? incomeCategories[i % incomeCategories.length].id : expenseCategories[i % expenseCategories.length].id,
				i % 7 === 0 ? `Catatan transaksi nomor ${i + 1}` : null,
				type === 'transfer' ? wallets[(i + 1) % wallets.length].id : null
			)
		);
	}
	return { transactions, wallets, categories };
}

/** `kind` is the raw `?data=` value; unknown/absent means "use the real IndexedDB data". */
export function buildAnalyticsFixture(kind: string | null): AnalyticsSource | null {
	if (kind === 'worst') return worstSource();
	if (kind === 'empty') return { transactions: [], wallets: [], categories: [] };
	if (kind === 'one') return oneSource();
	if (kind === 'thousand') return thousandSource();
	return null;
}