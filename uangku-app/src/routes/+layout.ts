import type { LayoutLoad } from './$types';
import { readSession, requestSession, writeSession } from '$lib/client/session';
import { EMPTY_SESSION } from '$lib/shared/session';

/**
 * Identitas akun tanpa `load` di server.
 *
 * Halaman data memakai `ssr = false`, jadi `+layout.server.ts` lama memaksa setiap
 * boot dan navigasi mengambil `__data.json`. Perangkat offline tidak bisa memenuhi
 * permintaan itu, dan SvelteKit menampilkan halaman error 500. Sekarang salinan di
 * perangkat dipakai lebih dulu, dan hanya boot pertama (belum ada salinan) yang
 * menunggu jaringan.
 */
export const load: LayoutLoad = async ({ fetch }) => {
	const cached = readSession();
	if (cached?.user) return cached;
	try {
		const fresh = await requestSession(fetch);
		writeSession(fresh);
		return fresh;
	} catch {
		// Offline atau server tidak menjawab: halaman tetap tampil dari ledger lokal.
		return cached ?? EMPTY_SESSION;
	}
};
