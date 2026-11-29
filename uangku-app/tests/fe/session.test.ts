import { describe, expect, it } from 'vitest';
import {
	EMPTY_SESSION,
	parseSession,
	sameSession,
	serializeSession,
	toSession
} from '$lib/shared/session';

describe('toSession', () => {
	it('menerima jawaban endpoint sesi', () => {
		expect(toSession({ user: { id: 'u1', name: 'Fana', email: 'a@b.c' }, googleEnabled: true })).toEqual({
			user: { id: 'u1', name: 'Fana', email: 'a@b.c' },
			googleEnabled: true
		});
	});

	it('membedakan "belum masuk" dari "tidak dikenal"', () => {
		// user: null = server memastikan tidak ada sesi -> valid, cache dibersihkan
		expect(toSession({ user: null, googleEnabled: false })).toEqual(EMPTY_SESSION);
		// user tidak ada sama sekali = bentuk tak dikenal -> jangan dipakai
		expect(toSession({ googleEnabled: false })).toBeNull();
		expect(toSession(null)).toBeNull();
		expect(toSession('nope')).toBeNull();
	});

	it('menolak pengguna tanpa id', () => {
		expect(toSession({ user: { name: 'Tanpa Id' }, googleEnabled: false })).toBeNull();
		expect(toSession({ user: { id: '', name: 'Kosong' }, googleEnabled: false })).toBeNull();
	});

	it('mengisi nama dan email yang hilang dengan string kosong', () => {
		expect(toSession({ user: { id: 'u1' }, googleEnabled: false })).toEqual({
			user: { id: 'u1', name: '', email: '' },
			googleEnabled: false
		});
	});
});

describe('parseSession', () => {
	it('membaca salinan perangkat', () => {
		const stored = serializeSession({ user: { id: 'u1', name: 'Fana', email: 'a@b.c' }, googleEnabled: false });
		expect(parseSession(stored)?.user?.id).toBe('u1');
	});

	it('mengabaikan isi rusak atau kosong, bukan melempar', () => {
		expect(parseSession('{bukan json')).toBeNull();
		expect(parseSession('')).toBeNull();
		expect(parseSession(null)).toBeNull();
	});
});

describe('sameSession', () => {
	it('menganggap sama saat isinya identik', () => {
		expect(sameSession(EMPTY_SESSION, { user: null, googleEnabled: false })).toBe(true);
	});

	it('melihat ganti akun dan perubahan flag Google', () => {
		const first = { user: { id: 'u1', name: 'Fana', email: 'a@b.c' }, googleEnabled: false };
		const second = { user: { id: 'u2', name: 'Fana', email: 'a@b.c' }, googleEnabled: false };
		expect(sameSession(first, second)).toBe(false);
		expect(sameSession(first, { ...first, googleEnabled: true })).toBe(false);
		expect(sameSession(first, EMPTY_SESSION)).toBe(false);
		expect(sameSession(null, first)).toBe(false);
	});
});
