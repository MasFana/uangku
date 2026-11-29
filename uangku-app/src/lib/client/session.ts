import { browser } from '$app/env';
import { invalidateAll } from '$app/navigation';
import {
	parseSession,
	sameSession,
	serializeSession,
	toSession,
	type SessionData
} from '$lib/shared/session';

/**
 * Salinan sesi di perangkat, plus satu-satunya permintaan jaringan ke `/api/session`.
 *
 * Layout memakai salinan ini lebih dulu supaya boot dan navigasi saat offline tidak
 * menunggu jaringan. Salinan hanya berisi id, nama, dan email dari akun yang sedang
 * masuk di perangkat itu — data yang sama sudah tampil di halaman Setelan.
 */
const STORAGE_KEY = 'uangku-session-v1';
const REQUEST_TIMEOUT_MS = 2500;
/** Boot pertama sudah menanyakan sesi, jadi penyegaran berikutnya menunggu selama ini. */
const REFRESH_MIN_AGE_MS = 30_000;
let lastRequestAt = 0;

export function readSession(): SessionData | null {
	if (!browser) return null;
	try {
		return parseSession(window.localStorage.getItem(STORAGE_KEY));
	} catch {
		return null;
	}
}

export function writeSession(data: SessionData): void {
	if (!browser) return;
	try {
		window.localStorage.setItem(STORAGE_KEY, serializeSession(data));
	} catch {
		// Penyimpanan penuh atau diblokir: aplikasi tetap jalan, hanya tanpa salinan offline.
	}
}

/**
 * Ambil sesi dari server. Melempar saat jaringan atau server gagal, supaya pemanggil
 * bisa membedakan "belum masuk" (`user: null`) dari "tidak tahu" (error).
 */
export async function requestSession(fetchFn: typeof fetch): Promise<SessionData> {
	const response = await fetchFn('/api/session', {
		headers: { accept: 'application/json' },
		signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
	});
	if (!response.ok) throw new Error(`SESSION_${response.status}`);
	const data = toSession(await response.json());
	if (!data) throw new Error('SESSION_MALFORMED');
	lastRequestAt = Date.now();
	return data;
}

/**
 * Segarkan salinan di latar belakang. Dipanggil setelah aplikasi tampil, jadi lambatnya
 * jaringan tidak menahan boot. Perubahan (masuk, keluar, ganti akun) memicu muat ulang
 * data rute supaya layout dan ledger ikut akun yang benar.
 *
 * `force` dipakai di halaman masuk dan daftar: di sana identitas baru saja berubah,
 * jadi jawaban lama tidak boleh dipertahankan.
 */
export async function refreshSession(options: { force?: boolean } = {}): Promise<void> {
	if (!options.force && Date.now() - lastRequestAt < REFRESH_MIN_AGE_MS) return;
	const previous = readSession();
	try {
		const fresh = await requestSession(fetch);
		if (sameSession(previous, fresh)) return;
		writeSession(fresh);
		await invalidateAll();
	} catch {
		// Offline atau server sedang bermasalah: salinan perangkat tetap dipakai.
	}
}
