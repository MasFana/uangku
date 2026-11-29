/**
 * Shared Sync Contract & DTOs
 * Used across client IndexedDB, sync engine, API endpoints, and Drizzle models.
 */

export type WalletType = 'cash' | 'bank' | 'ewallet' | 'other';
export type CategoryKind = 'expense' | 'income';
export type TransactionType = 'expense' | 'income' | 'transfer';

/**
 * Shared field limits, one source of truth for client forms and the server schema.
 * The server (`$lib/server/validation.ts`) is the authority; the forms mirror these so
 * an over-long value is caught before it becomes a local row the server would reject.
 */
export const MAX_WALLET_NAME_LENGTH = 50;
export const MAX_CATEGORY_NAME_LENGTH = 50;
export const MAX_NOTE_LENGTH = 200;
/** 1 triliun IDR: generous for personal finance, far below Number.MAX_SAFE_INTEGER. */
export const MAX_AMOUNT_IDR = 1_000_000_000_000;

/**
 * Cursor compatibility marker stored in `sync_meta.syncProtocol`.
 *
 * Bump ONLY when the delta row shape or the client merge rules change: a stored
 * value that differs makes every client do one full re-pull. Deliberately not the
 * build version — a deploy that does not touch sync must not re-download ledgers.
 */
export const SYNC_PROTOCOL_VERSION = '1';

export interface BaseEntityDTO {
	id: string;
	userId: string;
	hlc: string;
	serverUpdatedAt: number; // Watermark cursor (epoch ms assigned by server)
	deletedAt: string | null; // ISO string for soft-delete tombstone
	createdAt: string; // ISO string
}

export interface WalletDTO extends BaseEntityDTO {
	name: string;
	type: WalletType;
	initialBalance: number;
	currentBalance: number;
	icon: string | null;
	archived: boolean;
}

export interface CategoryDTO extends BaseEntityDTO {
	name: string;
	kind: CategoryKind;
	icon: string | null;
	color: string | null;
	archived: boolean;
}

export interface TransactionDTO extends BaseEntityDTO {
	walletId: string;
	categoryId: string | null;
	type: TransactionType;
	amount: number;
	transferWalletId: string | null;
	note: string | null;
	occurredAt: string; // ISO string
	receiptKey: string | null;
	updatedAt: string; // ISO string
}

export interface MonthlyRollupDTO {
	userId: string;
	ym: string; // 'YYYY-MM'
	type: TransactionType;
	categoryId: string | null;
	walletId: string;
	totalAmount: number;
	txCount: number;
}

export interface DailyRollupDTO {
	userId: string;
	ymd: string; // 'YYYY-MM-DD'
	walletId: string;
	incomeAmount: number;
	expenseAmount: number;
	transferInAmount: number;
	transferOutAmount: number;
	txCount: number;
}

export interface DashboardSummaryDTO {
	totalBalance: number;
	wallets: WalletDTO[];
	currentMonth: {
		income: number;
		expense: number;
		net: number;
	};
	recentTransactions: Array<{
		id: string;
		walletId: string;
		categoryId: string | null;
		type: TransactionType;
		amount: number;
		transferWalletId: string | null;
		note: string | null;
		occurredAt: string;
	}>;
	categoryBreakdown: Array<{
		categoryId: string | null;
		categoryName: string;
		total: number;
		color: string | null;
	}>;
	sixMonthTrend: Array<{
		month: string; // 'YYYY-MM'
		income: number;
		expense: number;
	}>;
}

// --- Sync Protocol Payloads ---

export type SyncEntityTable = 'wallets' | 'categories' | 'transactions';
export type SyncOperation = 'UPSERT' | 'DELETE';

export interface SyncPushMutation<T = Record<string, unknown>> {
	entityId: string;
	table: SyncEntityTable;
	op: SyncOperation;
	hlc: string;
	payload: T;
}

export interface SyncRequestPayload {
	cursor: number; // last known serverUpdatedAt watermark
	mutations: SyncPushMutation[];
}

export type SyncRejectionReason = 'stale' | 'invalid' | 'forbidden' | 'clock_skew';

export interface SyncRejectedMutation {
	entityId: string;
	reason: SyncRejectionReason;
}

export interface SyncResponsePayload {
	newCursor: number;
	serverNow: number; // server clock when the response was built; clients correct their HLC offset with it
	applied: number;
	rejected: SyncRejectedMutation[];
	canonicalized: SyncRejectedMutation[]; // written, but the server replaced an out-of-range hlc; the client must adopt the row
	delta: {
		wallets: WalletDTO[];
		categories: CategoryDTO[];
		transactions: TransactionDTO[];
	};
}
