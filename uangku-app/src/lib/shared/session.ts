/**
 * Bentuk data sesi yang dipakai layout, tanpa sentuhan ke jaringan atau penyimpanan.
 *
 * Halaman data memakai `ssr = false`, jadi data layout tidak bisa ikut di dalam HTML:
 * SvelteKit memintanya lewat `__data.json`, dan permintaan itu gagal saat perangkat
 * offline — halaman jatuh ke error 500. Karena itu identitas akun disimpan di
 * perangkat, dan modul ini hanya memutuskan apakah salinan itu masih bisa dipakai.
 */
export interface SessionUser {
	id: string;
	name: string;
	email: string;
}

export interface SessionData {
	user: SessionUser | null;
	googleEnabled: boolean;
}

export const EMPTY_SESSION: SessionData = { user: null, googleEnabled: false };

function toUser(value: unknown): SessionUser | null {
	if (!value || typeof value !== 'object') return null;
	const raw = value as Record<string, unknown>;
	if (typeof raw.id !== 'string' || raw.id === '') return null;
	return {
		id: raw.id,
		name: typeof raw.name === 'string' ? raw.name : '',
		email: typeof raw.email === 'string' ? raw.email : ''
	};
}

/**
 * Baca jawaban `/api/session` atau isi penyimpanan perangkat. `null` berarti
 * nilainya tidak dikenal (rusak atau dari versi lama), bukan "belum masuk".
 */
export function toSession(value: unknown): SessionData | null {
	if (!value || typeof value !== 'object') return null;
	const raw = value as { user?: unknown; googleEnabled?: unknown };
	if (raw.user !== null && toUser(raw.user) === null) return null;
	return { user: toUser(raw.user), googleEnabled: raw.googleEnabled === true };
}

export function parseSession(serialized: string | null | undefined): SessionData | null {
	if (!serialized) return null;
	try {
		return toSession(JSON.parse(serialized));
	} catch {
		return null;
	}
}

export function serializeSession(data: SessionData): string {
	return JSON.stringify(data);
}

/** Perbandingan dipakai penyegaran latar belakang: sama berarti tidak perlu render ulang. */
export function sameSession(a: SessionData | null, b: SessionData | null): boolean {
	if (!a || !b) return a === b;
	if (a.googleEnabled !== b.googleEnabled) return false;
	if (!a.user || !b.user) return a.user === b.user;
	return a.user.id === b.user.id && a.user.name === b.user.name && a.user.email === b.user.email;
}
