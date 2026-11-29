import { json, type RequestHandler } from '@sveltejs/kit';
import { isGoogleEnabled } from '$lib/server/auth';
import type { SessionData } from '$lib/shared/session';

/**
 * Identitas akun untuk layout, dalam bentuk yang bisa disimpan perangkat.
 *
 * Halaman data memakai `ssr = false`, jadi data layout selalu diambil dari klien.
 * Endpoint ini yang menggantikan `+layout.server.ts`: klien menyimpan jawabannya,
 * dan saat offline layout memakai salinan itu — tidak ada `__data.json` yang gagal.
 * Isinya hanya apa yang memang tampil di halaman Setelan, jadi endpoint ini publik.
 */
export const GET: RequestHandler = async ({ locals }) => {
	const user = locals.user;
	const payload: SessionData = {
		user: user?.id ? { id: user.id, name: user.name ?? '', email: user.email ?? '' } : null,
		googleEnabled: isGoogleEnabled(locals.env ?? {})
	};
	return json(payload, { headers: { 'cache-control': 'no-store' } });
};
