<script lang="ts">
	import Card from '$lib/components/Card.svelte';
	import Button from '$lib/components/Button.svelte';
	import EmptyState from '$lib/components/EmptyState.svelte';
	import CashflowChart from '$lib/components/CashflowChart.svelte';
	import * as Dialog from '$lib/components/ui/dialog/index.js';
	import { formatDateIndo, formatRupiah } from '$lib/utils';
	import { bucketRange } from '$lib/shared/dates';
	import { goto } from '$app/navigation';
	import { currentUrl } from '$lib/client/url-state';
	import { syncEngine } from '$lib/client/sync/engine.svelte';
	import { deriveAnalytics } from '$lib/client/derive';
	import type { CategoryDTO, TransactionDTO, WalletDTO } from '$lib/shared/sync-contract';

	let showFilterSheet = $state(false);

	// Filters live in the URL only (deep-linkable). This route has no `load`, so a filter
	// change re-derives locally and issues no request.
	const urlParams = $derived(currentUrl().searchParams);

	// break-ui harness: the fixture replaces the IndexedDB source here, before `deriveAnalytics`.
	// Both the effect and the dynamic import sit behind `import.meta.env.DEV`, so the fixture
	// module is dead code in a production build.
	let devFixture = $state<{ transactions: TransactionDTO[]; wallets: WalletDTO[]; categories: CategoryDTO[] } | null>(null);
	const dataKind = $derived(urlParams.get('data') ?? 'demo');

	$effect(() => {
		if (!import.meta.env.DEV) return;
		const kind = urlParams.get('data');
		if (!kind || kind === 'demo') {
			devFixture = null;
			return;
		}
		let cancelled = false;
		void import('$lib/dev/analytics-fixtures').then(({ buildAnalyticsFixture }) => {
			if (!cancelled) devFixture = buildAnalyticsFixture(kind);
		});
		return () => {
			cancelled = true;
		};
	});

	const source = $derived(
		devFixture ?? {
			transactions: syncEngine.transactions,
			wallets: syncEngine.wallets,
			categories: syncEngine.categories
		}
	);
	const dataReady = $derived(syncEngine.ready || devFixture !== null);

	const result = $derived(
		deriveAnalytics(source.transactions, source.wallets, source.categories, {
			range: urlParams.get('range'),
			from: urlParams.get('from'),
			to: urlParams.get('to'),
			granularity: urlParams.get('granularity'),
			walletId: urlParams.get('walletId'),
			categoryId: urlParams.get('categoryId'),
			type: urlParams.get('type')
		})
	);

	const filters = $derived(result.filters);
	const summary = $derived(result.summary);
	const series = $derived(result.series);
	const categories = $derived(result.categories);
	const wallets = $derived(result.wallets);
	const previous = $derived(result.previous);
	const options = $derived(result.options);

	const hasData = $derived(summary.count > 0);
	const expenseBasis = $derived(filters.categoriesBasis === 'expense');

	/** Writes one filter into the URL; `null`/'' removes it. */
	function applyFilter(key: string, value: string | null) {
		const params = new URLSearchParams(currentUrl().search);
		if (value) params.set(key, value);
		else params.delete(key);
		// `from`/`to` only mean anything for a custom range.
		if (key === 'range' && value !== 'custom') {
			params.delete('from');
			params.delete('to');
		}
		const q = params.toString();
		// Shallow: same page, no `load` exists here, so this issues no request.
		void goto(q ? `/analytics?${q}` : '/analytics', { shallow: true, reset: false });
	}

	// Label rentang aktif datang dari hasil derivasi, jadi bentuknya sama untuk semua rentang.
	const currentRangeLabel = $derived(filters.label);

	/** Jumlah filter yang dipilih user, dihitung dari URL (bukan dari hasil derivasi). */
	const activeFilterCount = $derived.by(() => {
		let count = 0;
		const range = urlParams.get('range');
		if (range && range !== 'month') count++;
		if (urlParams.get('granularity')) count++;
		if (urlParams.get('from') || urlParams.get('to')) count++;
		if (urlParams.get('type') && urlParams.get('type') !== 'all') count++;
		if (urlParams.get('walletId')) count++;
		if (urlParams.get('categoryId')) count++;
		return count;
	});

	/**
	 * Deep link ke daftar Transaksi dengan filter yang sama.
	 * `extra` menimpa nilai dasar, misalnya untuk membuka satu kategori atau satu hari.
	 */
	function txHref(extra: Record<string, string | null> = {}): string {
		const params = new URLSearchParams();
		if (filters.range === 'month') {
			params.set('period', filters.startDate.slice(0, 7));
		} else if (filters.range === 'all') {
			params.set('period', 'all');
		} else {
			params.set('period', 'custom');
			params.set('startDate', filters.startDate);
			params.set('endDate', filters.endDate);
		}
		if (filters.type !== 'all') params.set('type', filters.type);
		if (filters.walletId) params.set('walletId', filters.walletId);
		if (filters.categoryId) params.set('categoryId', filters.categoryId);
		for (const [key, value] of Object.entries(extra)) {
			if (value) params.set(key, value);
			else params.delete(key);
		}
		return `/transactions?${params.toString()}`;
	}

	/**
	 * Tautan daftar Transaksi untuk satu titik grafik.
	 * Bulanan memakai preset `YYYY-MM`, harian dan mingguan memakai rentang kustom.
	 */
	function txHrefForBucket(bucket: string): string {
		const range = bucketRange(bucket, filters.granularity);
		if (!range) return txHref();
		if (filters.granularity === 'month') return txHref({ period: bucket, startDate: null, endDate: null });
		return txHref({ period: 'custom', startDate: range.startDate, endDate: range.endDate });
	}

	const largestHref = $derived.by(() => {
		if (!summary.largest) return null;
		const day = summary.largest.occurredAt.slice(0, 10);
		return txHref({
			period: 'custom',
			startDate: day,
			endDate: day,
			type: summary.largest.type,
			walletId: summary.largest.walletId
		});
	});

	// Difference calculation vs previous period
	const netDiff = $derived.by(() => {
		if (!previous) return null;
		const diff = summary.net - previous.net;
		return {
			amount: Math.abs(diff),
			isPositive: diff >= 0,
			label: diff >= 0 ? `+${formatRupiah(diff)}` : `-${formatRupiah(Math.abs(diff))}`
		};
	});

	const granularityLabel = $derived(
		filters.granularity === 'month' ? 'Bulanan' : filters.granularity === 'week' ? 'Mingguan' : 'Harian'
	);
	/** Bentuk sifat untuk kalimat: "pemasukan dan pengeluaran harian", bukan "per harian". */
	const granularityAdjective = $derived(granularityLabel.toLowerCase());
	const basisLabel = $derived(expenseBasis ? 'Pengeluaran' : 'Pemasukan');
	const countFormatter = new Intl.NumberFormat('id-ID');
	const formatCount = (n: number) => countFormatter.format(n);

	let walletTableEl: HTMLDivElement | undefined = $state();
	let walletScrolls = $state(false);
	let walletAtStart = $state(true);
	let walletAtEnd = $state(true);

	function readWalletScroll() {
		if (!walletTableEl) return;
		const maxScroll = walletTableEl.scrollWidth - walletTableEl.clientWidth;
		walletScrolls = maxScroll > 1;
		walletAtStart = walletTableEl.scrollLeft <= 1;
		walletAtEnd = walletTableEl.scrollLeft >= maxScroll - 1;
	}

	$effect(() => {
		if (!walletTableEl) return;
		wallets;
		const observer = new ResizeObserver(() => readWalletScroll());
		observer.observe(walletTableEl);
		readWalletScroll();
		return () => observer.disconnect();
	});
</script>

<svelte:head>
	<title>Analisis Keuangan — Uangku</title>
</svelte:head>

<div class="space-y-3 sm:space-y-4">
	<h1 class="sr-only">Analisis & Laporan</h1>

	{#if !dataReady}
		<div class="space-y-3" aria-busy="true" aria-live="polite">
			<span class="sr-only">Memuat data tersimpan...</span>
			<div class="h-14 rounded-lg border-2 border-border bg-surface-muted animate-pulse"></div>
			<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
				<div class="h-24 rounded-lg border-2 border-border bg-surface-muted animate-pulse"></div>
				<div class="h-24 rounded-lg border-2 border-border bg-surface-muted animate-pulse"></div>
				<div class="h-24 rounded-lg border-2 border-border bg-surface-muted animate-pulse"></div>
				<div class="h-24 rounded-lg border-2 border-border bg-surface-muted animate-pulse"></div>
				<div class="h-24 rounded-lg border-2 border-border bg-surface-muted animate-pulse"></div>
				<div class="h-24 rounded-lg border-2 border-border bg-surface-muted animate-pulse"></div>
			</div>
			<div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
				<div class="h-56 rounded-lg border-2 border-border bg-surface-muted animate-pulse"></div>
				<div class="h-56 rounded-lg border-2 border-border bg-surface-muted animate-pulse"></div>
			</div>
		</div>
	{:else}
	<!-- Baris Kontrol Filter Ringkas -->
	<Card class="p-2 sm:p-2.5">
		<div class="flex items-center justify-between gap-2">
			<div class="flex items-center gap-1.5 min-w-0">
				<span class="text-xs font-bold text-content-muted shrink-0">Periode:</span>
				<span class="font-black text-xs sm:text-sm text-content truncate" title={currentRangeLabel}>
					{currentRangeLabel}
				</span>
			</div>

			<div class="flex items-center gap-1.5 shrink-0">
				<Button
					type="button"
					variant="outline"
					size="sm"
					class="min-h-[44px] px-2.5 sm:px-3 relative font-bold text-xs"
					onclick={() => (showFilterSheet = true)}
				>
					<svg class="w-4 h-4 mr-1 inline-block" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
						<polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
					</svg>
					Filter
					{#if activeFilterCount > 0}
						<span class="ml-1 px-1.5 py-0.2 bg-brand text-brand-foreground text-[10px] font-black rounded-full border border-border">
							{activeFilterCount}
						</span>
						<span class="sr-only">{activeFilterCount} filter aktif</span>
					{/if}
				</Button>
			</div>
		</div>
	</Card>

	{#if !hasData}
		{#if activeFilterCount > 0}
			<EmptyState
				title="Tidak ada transaksi yang cocok"
				description="Filter yang aktif tidak punya hasil di periode ini. Longgarkan filter atau ubah rentang waktu."
				actionLabel="Hapus semua filter"
				actionHref="/analytics"
			/>
		{:else}
			<EmptyState
				title="Belum ada transaksi"
				description="Catat transaksi pertama untuk melihat ringkasan, tren arus kas, dan rincian per kategori."
				actionLabel="+ Catat Transaksi"
				actionHref="/transactions?new=1"
			/>
		{/if}
	{:else}
		{#if summary.transferCount === summary.count}
			<p class="text-xs font-bold text-content-muted bg-surface-subtle border-2 border-border/30 rounded-md px-3 py-2">
				Periode ini hanya berisi transfer antar dompet. Transfer tidak masuk pemasukan atau pengeluaran.
			</p>
		{/if}

		<!-- Ringkasan Statistik: 1 kolom di ponsel sempit, 2 di sm, 3 di desktop -->
		<div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
			<!-- Pemasukan Total -->
			<Card class="min-w-0 relative p-3 sm:p-4">
				<p class="text-[11px] font-bold text-content-muted uppercase tracking-wider mb-0.5">Total Pemasukan</p>
				<p
					class="text-base sm:text-lg font-black font-mono text-income tabular-nums [overflow-wrap:anywhere]"
					title={`+${formatRupiah(summary.income)}`}
				>
					+{formatRupiah(summary.income)}
				</p>
				<span class="mt-1 inline-flex items-center text-[11px] font-bold text-brand underline whitespace-nowrap">
					Lihat transaksi
				</span>
				<!-- Seluruh kartu jadi target tap; tautan overlay menjaga area sentuh tetap >= 44px tanpa baris kosong. -->
				<a
					href={txHref({ type: 'income' })}
					class="absolute inset-0 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-content"
					aria-label="Lihat transaksi pemasukan"
				></a>
			</Card>

			<!-- Pengeluaran Total -->
			<Card class="min-w-0 relative p-3 sm:p-4">
				<p class="text-[11px] font-bold text-content-muted uppercase tracking-wider mb-0.5">Total Pengeluaran</p>
				<p
					class="text-base sm:text-lg font-black font-mono text-expense tabular-nums [overflow-wrap:anywhere]"
					title={`-${formatRupiah(summary.expense)}`}
				>
					-{formatRupiah(summary.expense)}
				</p>
				<span class="mt-1 inline-flex items-center text-[11px] font-bold text-brand underline whitespace-nowrap">
					Lihat transaksi
				</span>
				<a
					href={txHref({ type: 'expense' })}
					class="absolute inset-0 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-content"
					aria-label="Lihat transaksi pengeluaran"
				></a>
			</Card>

			<!-- Net Cashflow -->
			<Card class="min-w-0 p-3 sm:p-4">
				<p class="text-[11px] font-bold text-content-muted uppercase tracking-wider mb-0.5">Selisih Bersih</p>
				<p
					class="text-base sm:text-lg font-black font-mono tabular-nums [overflow-wrap:anywhere] {summary.net >= 0 ? 'text-income' : 'text-expense'}"
					title={`${summary.net >= 0 ? '+' : '-'}${formatRupiah(Math.abs(summary.net))}`}
				>
					{summary.net >= 0 ? '+' : '-'}{formatRupiah(Math.abs(summary.net))}
				</p>
				{#if netDiff}
					<p class="text-[11px] font-bold mt-1 flex flex-wrap items-center gap-x-1 gap-y-0.5 {netDiff.isPositive ? 'text-income' : 'text-expense'}">
						<span class="[overflow-wrap:anywhere]">{netDiff.label}</span>
						<span class="[overflow-wrap:anywhere]">vs {previous?.label}</span>
					</p>
				{/if}
			</Card>

			<!-- Jumlah Transaksi -->
			<Card class="min-w-0 relative p-3 sm:p-4">
				<p class="text-[11px] font-bold text-content-muted uppercase tracking-wider mb-0.5">Total Transaksi</p>
				<p
					class="text-base sm:text-lg font-black font-mono text-content tabular-nums [overflow-wrap:anywhere]"
					title={`${formatCount(summary.count)} transaksi`}
				>
					{formatCount(summary.count)} transaksi
				</p>
				<p class="text-[11px] text-content-muted mt-1">
					{#if summary.transferCount > 0}
						termasuk {formatCount(summary.transferCount)} transfer
					{:else}
						tanpa transfer
					{/if}
				</p>
				<span class="mt-1 inline-flex items-center text-[11px] font-bold text-brand underline whitespace-nowrap">
					Lihat transaksi
				</span>
				<a
					href={txHref()}
					class="absolute inset-0 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-content"
					aria-label="Lihat semua transaksi periode ini"
				></a>
			</Card>

			<!-- Rata-rata per Hari -->
			<Card class="min-w-0 p-3 sm:p-4">
				<p class="text-[11px] font-bold text-content-muted uppercase tracking-wider mb-0.5">
					Rata-rata {basisLabel} / Hari
				</p>
				<p
					class="text-base sm:text-lg font-black font-mono text-content tabular-nums [overflow-wrap:anywhere]"
					title={formatRupiah(summary.avgPerDay)}
				>
					{formatRupiah(summary.avgPerDay)}
				</p>
				<p class="text-[11px] text-content-muted mt-1">
					dari {formatCount(filters.daysCount)} hari{filters.daysCount < 2 ? '' : ' terakhir di periode ini'}
				</p>
			</Card>

			<!-- Transaksi Terbesar -->
			<Card class="min-w-0 relative p-3 sm:p-4">
				<p class="text-[11px] font-bold text-content-muted uppercase tracking-wider mb-0.5">Transaksi Terbesar</p>
				{#if summary.largest}
					{@const largest = summary.largest}
					{@const isIncome = largest.type === 'income'}
					{@const largestDetail = `${largest.note || largest.categoryName || 'Tanpa catatan'}${largest.note && largest.categoryName ? ` · ${largest.categoryName}` : ''}${largest.walletName ? ` · ${largest.walletName}` : ''}`}
					<p
						class="text-base sm:text-lg font-black font-mono tabular-nums [overflow-wrap:anywhere] {isIncome ? 'text-income' : 'text-expense'}"
						title={`${isIncome ? '+' : '-'}${formatRupiah(largest.amount)}`}
					>
						{isIncome ? '+' : '-'}{formatRupiah(largest.amount)}
					</p>
					<p class="text-[11px] mt-0.5 flex flex-wrap items-center gap-x-1 gap-y-0.5">
						<span class="font-bold whitespace-nowrap {isIncome ? 'text-income' : 'text-expense'}">
							{isIncome ? 'Pemasukan' : 'Pengeluaran'}
						</span>
						<span class="text-content-muted whitespace-nowrap">· {formatDateIndo(largest.occurredAt)}</span>
					</p>
					<p class="text-[11px] text-content-muted line-clamp-2 [overflow-wrap:anywhere]" title={largestDetail}>
						{largestDetail}
					</p>
					{#if largestHref}
						<span class="mt-1 inline-flex items-center text-[11px] font-bold text-brand underline whitespace-nowrap">
							Lihat transaksi
						</span>
						<a
							href={largestHref}
							class="absolute inset-0 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-content"
							aria-label="Lihat transaksi terbesar periode ini"
						></a>
					{/if}
				{:else}
					<p class="text-xs font-semibold text-content-muted mt-0.5">-</p>
				{/if}
			</Card>
		</div>

		<!-- GRAFIK DAN RINCIAN: kelompok analisis, jaraknya lebih lega dari baris angka di atas. -->
		<div class="space-y-4 sm:space-y-5">
			<!-- Grid 2 Kolom Desktop: Grafik Tren + Rincian per Kategori -->
			<div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
				<!-- Grafik Arus Kas -->
				<Card class="min-w-0 p-4 sm:p-5">
					<div class="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 mb-2">
						<div class="min-w-0">
							<h2 class="text-sm sm:text-base font-black text-content tracking-tight">Tren Arus Kas</h2>
							<p class="text-[11px] font-semibold text-content-muted">
								Pemasukan dan pengeluaran {granularityAdjective}
							</p>
						</div>
						<span class="text-xs font-bold text-content-muted max-w-full truncate" title={currentRangeLabel}>
							{currentRangeLabel}
						</span>
					</div>
					{#if filters.granularityAdjusted}
						<p class="text-[11px] text-content-muted mb-2">
							Granularitas dinaikkan otomatis karena rentang terlalu panjang untuk grafik harian.
						</p>
					{/if}
					<CashflowChart
						data={series}
						height={160}
						granularity={filters.granularity}
						hrefForBucket={txHrefForBucket}
					/>
				</Card>

				<!-- Rincian per Kategori (pengeluaran, atau pemasukan saat filter jenis pemasukan) -->
				<Card class="min-w-0 p-4 sm:p-5 space-y-3">
					<div class="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 border-b-2 border-border/10 pb-2">
						<h2 class="text-sm sm:text-base font-black text-content tracking-tight">
							{basisLabel} per Kategori
						</h2>
						<span class="text-xs font-bold text-content-muted font-mono tabular-nums [overflow-wrap:anywhere]">
							{formatRupiah(expenseBasis ? summary.expense : summary.income)}
						</span>
					</div>
					{#if categories.length === 0}
						<p class="text-xs text-content-muted">
							Belum ada {basisLabel.toLowerCase()} di kategori mana pun pada periode ini.
						</p>
					{:else}
						<div class="space-y-2.5">
							{#each categories as cat}
								{@const pct = Math.round(cat.share * 100)}
								{@const pctLabel = cat.total > 0 && pct === 0 ? '<1%' : `${pct}%`}
								{@const barWidth = cat.total > 0 ? `width: ${pct}%; min-width: 2px;` : 'width: 0%;'}
								<!-- Nama, nominal, dan bar share dibungkus satu target tap 44px supaya tidak ada ruang kosong di baris. -->
								{#snippet isiBaris()}
									<span class="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs font-bold">
										<span class="flex min-w-0 flex-1 items-center gap-1.5">
											<!-- Warna penanda kategori (dipilih di /categories) dipakai di sini dan di bar share. -->
											{#if cat.color}
												<span
													class="w-3 h-3 shrink-0 rounded-full border-2 border-border"
													style="background-color: {cat.color};"
													aria-hidden="true"
												></span>
											{/if}
											<span
												class="line-clamp-2 text-content underline decoration-border/40 [overflow-wrap:anywhere]"
												title={cat.name}
											>
												{cat.name}
											</span>
										</span>
										<span class="font-mono tabular-nums text-content-muted shrink-0 max-w-full [overflow-wrap:anywhere]">
											{formatRupiah(cat.total)} ({pctLabel})
										</span>
									</span>
									<span class="mt-1.5 block h-2 w-full rounded-full bg-surface-muted overflow-hidden border border-border/30">
										<span
											class="block h-full rounded-full transition-all duration-300 {cat.color ? '' : expenseBasis ? 'bg-expense' : 'bg-income'}"
											style={cat.color ? `${barWidth} background-color: ${cat.color};` : barWidth}
										></span>
									</span>
								{/snippet}
								{#if cat.categoryId}
									<a
										href={txHref({ categoryId: cat.categoryId })}
										class="block min-h-[44px] no-underline"
										aria-label="Lihat transaksi kategori {cat.name}"
									>
										{@render isiBaris()}
									</a>
								{:else}
									<div class="min-h-[44px]">{@render isiBaris()}</div>
								{/if}
							{/each}
						</div>
					{/if}
				</Card>
			</div>

			<!-- Rincian Arus Kas per Dompet -->
			<Card class="min-w-0 p-4 sm:p-5 space-y-3">
				<div class="flex flex-wrap items-baseline justify-between gap-2 border-b-2 border-border/10 pb-2">
					<h2 class="text-sm sm:text-base font-black text-content tracking-tight">
						Kinerja per Dompet
					</h2>
					{#if walletScrolls}
						<span class="text-[10px] font-bold text-content-muted shrink-0 whitespace-nowrap">
							geser ke samping
						</span>
					{/if}
				</div>
				{#if wallets.length === 0}
					<p class="text-xs text-content-muted">Belum ada mutasi dompet di periode ini.</p>
				{:else}
					<div class="relative">
						<div class="overflow-x-auto" bind:this={walletTableEl} onscroll={readWalletScroll}>
							<table class="w-full min-w-[30rem] text-left text-xs font-sans">
								<thead>
								<tr class="border-b-2 border-border/20 text-content-muted uppercase tracking-wider">
									<th class="py-2 pr-2 font-bold">Dompet</th>
									<th class="py-2 px-2 text-right font-bold">Masuk</th>
									<th class="py-2 px-2 text-right font-bold">Keluar</th>
									<th class="py-2 pl-2 text-right font-bold">Net</th>
								</tr>
							</thead>
							<tbody class="divide-y divide-border/10">
								{#each wallets as w}
									{@const transferText = [
										w.transferIn > 0 ? `transfer masuk ${formatRupiah(w.transferIn)}` : '',
										w.transferOut > 0 ? `transfer keluar ${formatRupiah(w.transferOut)}` : ''
									]
										.filter(Boolean)
										.join(' · ')}
									<tr>
										<td class="py-2 pr-2 align-top">
											<!-- Nama + baris mutasi dibungkus satu tautan 44px; baris tabel tidak lagi menyisakan ruang kosong. -->
											<a
												href={txHref({ walletId: w.walletId, type: '' })}
												title={w.name}
												class="block min-w-0 min-h-[44px] max-w-[150px] no-underline sm:max-w-[220px]"
											>
												<span class="line-clamp-2 font-bold text-content underline decoration-border/40 [overflow-wrap:anywhere]">{w.name}</span>
												<span class="mt-0.5 block text-[11px] text-content-muted">
													{#if transferText}{transferText} · {/if}<span class="font-semibold {w.netChange >= 0 ? 'text-income' : 'text-expense'}">saldo {w.netChange >= 0 ? '+' : '-'}{formatRupiah(Math.abs(w.netChange))}</span>
												</span>
											</a>
										</td>
										<td class="py-2 px-2 text-right font-mono tabular-nums text-income align-top whitespace-nowrap">+{formatRupiah(w.income)}</td>
										<td class="py-2 px-2 text-right font-mono tabular-nums text-expense align-top whitespace-nowrap">-{formatRupiah(w.expense)}</td>
										<td class="py-2 pl-2 text-right font-mono tabular-nums font-bold align-top whitespace-nowrap {w.net >= 0 ? 'text-income' : 'text-expense'}">
											{w.net >= 0 ? '+' : '-'}{formatRupiah(Math.abs(w.net))}
										</td>
									</tr>
								{/each}
							</tbody>
							</table>
						</div>
						{#if walletScrolls && !walletAtStart}
							<div
								class="pointer-events-none absolute inset-y-0 left-0 w-5 bg-gradient-to-r from-surface to-transparent"
								aria-hidden="true"
							></div>
						{/if}
						{#if walletScrolls && !walletAtEnd}
							<div
								class="pointer-events-none absolute inset-y-0 right-0 w-5 bg-gradient-to-l from-surface to-transparent"
								aria-hidden="true"
							></div>
						{/if}
					</div>
					<p class="text-[11px] text-content-muted">
						Net = pemasukan - pengeluaran. Baris "saldo" adalah perubahan saldo dompet, termasuk transfer masuk dan keluar.
					</p>
				{/if}
			</Card>
		</div>
	{/if}

	<!-- Sheet Filter Modal -->
	<Dialog.Root bind:open={showFilterSheet}>
		<Dialog.Content class="space-y-4 max-h-[90vh] overflow-y-auto sm:max-w-md">
			<Dialog.Header>
				<Dialog.Title class="text-lg font-black text-content">Filter Analisis</Dialog.Title>
			</Dialog.Header>

			<div class="space-y-4">
				<div class="space-y-1.5">
					<label for="sheet-analytics-range" class="block text-sm font-bold text-content">Rentang Waktu</label>
					<select
						id="sheet-analytics-range"
						name="range"
						value={filters.range || 'month'}
						onchange={(e) => applyFilter('range', e.currentTarget.value)}
						class="w-full min-h-[44px] px-3 py-2 text-sm font-bold rounded-md border-2 border-border bg-surface text-content shadow-hard-xs"
					>
						<option value="week">Minggu Ini</option>
						<option value="month">Bulan Ini</option>
						<option value="year">Tahun Ini</option>
						<option value="all">Semua</option>
						<option value="custom">Kustom</option>
					</select>
				</div>

				{#if filters.range === 'custom'}
					<div class="space-y-3 pt-2 border-t border-border/20">
						<div class="space-y-1.5">
							<label for="from" class="block text-xs font-bold text-content">Dari Tanggal</label>
							<input
								type="date"
								id="from"
								name="from"
								value={filters.startDate || ''}
								onchange={(e) => applyFilter('from', e.currentTarget.value)}
								class="w-full min-h-[44px] px-3 py-2 text-sm font-mono rounded-md border-2 border-border bg-surface text-content shadow-hard-xs"
							/>
						</div>
						<div class="space-y-1.5">
							<label for="to" class="block text-xs font-bold text-content">Sampai Tanggal</label>
							<input
								type="date"
								id="to"
								name="to"
								value={filters.endDate || ''}
								onchange={(e) => applyFilter('to', e.currentTarget.value)}
								class="w-full min-h-[44px] px-3 py-2 text-sm font-mono rounded-md border-2 border-border bg-surface text-content shadow-hard-xs"
							/>
						</div>
					</div>
				{/if}

				<div class="space-y-1.5">
					<label for="granularity" class="block text-sm font-bold text-content">Granularitas Grafik</label>
					<select
						id="granularity"
						name="granularity"
						value={urlParams.get('granularity') ?? 'auto'}
						onchange={(e) => applyFilter('granularity', e.currentTarget.value === 'auto' ? null : e.currentTarget.value)}
						class="w-full min-h-[44px] px-3 py-2 text-sm font-bold rounded-md border-2 border-border bg-surface text-content shadow-hard-xs"
					>
						<option value="auto">Otomatis ({granularityLabel})</option>
						<option value="day">Harian</option>
						<option value="week">Mingguan</option>
						<option value="month">Bulanan</option>
					</select>
					{#if filters.granularityAdjusted}
						<p class="text-[11px] text-content-muted">
							Rentang ini terlalu panjang untuk granularitas pilihan, jadi grafik memakai {granularityAdjective}.
						</p>
					{/if}
				</div>

				<div class="space-y-1.5">
					<label for="type" class="block text-sm font-bold text-content">Jenis Transaksi</label>
					<select
						id="type"
						name="type"
						value={filters.type || 'all'}
						onchange={(e) => applyFilter('type', e.currentTarget.value)}
						class="w-full min-h-[44px] px-3 py-2 text-sm font-bold rounded-md border-2 border-border bg-surface text-content shadow-hard-xs"
					>
						<option value="all">Semua Jenis</option>
						<option value="income">Pemasukan Saja</option>
						<option value="expense">Pengeluaran Saja</option>
					</select>
				</div>

				<div class="space-y-1.5">
					<label for="walletId" class="block text-sm font-bold text-content">Dompet</label>
					<select
						id="walletId"
						name="walletId"
						value={filters.walletId || ''}
						onchange={(e) => applyFilter('walletId', e.currentTarget.value)}
						class="w-full min-h-[44px] px-3 py-2 text-sm font-bold rounded-md border-2 border-border bg-surface text-content shadow-hard-xs"
					>
						<option value="">Semua Dompet</option>
						{#each options.wallets as w}
							<option value={w.id}>{w.name}{w.archived ? ' (arsip)' : ''}</option>
						{/each}
					</select>
				</div>

				<div class="space-y-1.5">
					<label for="categoryId" class="block text-sm font-bold text-content">Kategori</label>
					<select
						id="categoryId"
						name="categoryId"
						value={filters.categoryId || ''}
						onchange={(e) => applyFilter('categoryId', e.currentTarget.value)}
						class="w-full min-h-[44px] px-3 py-2 text-sm font-bold rounded-md border-2 border-border bg-surface text-content shadow-hard-xs"
					>
						<option value="">Semua Kategori</option>
						{#each options.categories as c}
							<option value={c.id}>
								{c.name} ({c.kind === 'income' ? 'Masuk' : 'Keluar'}){c.archived ? ' (arsip)' : ''}
							</option>
						{/each}
					</select>
				</div>

				<div class="flex items-center justify-between gap-2 pt-3 border-t-2 border-border/10">
					<a
						href="/analytics"
						class="min-h-[44px] px-4 py-2 text-xs font-bold rounded-md border-2 border-border bg-surface text-content hover:bg-surface-subtle flex items-center justify-center"
					>
						Reset
					</a>
					<Button
						type="button"
						variant="primary"
						class="min-h-[44px]"
						onclick={() => (showFilterSheet = false)}
					>
						Selesai
					</Button>
				</div>
			</div>
		</Dialog.Content>
	</Dialog.Root>
	{/if}
</div>

<!-- break-ui dev harness: fixed chrome outside the component under test. Never in prod. -->
{#if import.meta.env.DEV}
	<div class="fixed bottom-3 left-1/2 z-50 -translate-x-1/2" role="group" aria-label="Data uji (dev)">
		<div class="flex max-w-[calc(100vw-1rem)] flex-wrap items-center justify-center gap-1 rounded-full border-2 border-border bg-surface-muted p-1 shadow-hard-sm">
			{#each [{ value: 'demo', label: 'Demo data' }, { value: 'worst', label: 'Worst case' }, { value: 'empty', label: 'Empty' }, { value: 'one', label: 'One' }, { value: 'thousand', label: '1.000 baris' }] as option (option.value)}
				<Button
					type="button"
					size="sm"
					variant={dataKind === option.value ? 'secondary' : 'ghost'}
					class="min-h-[32px] rounded-full px-2.5 text-[11px]"
					aria-pressed={dataKind === option.value}
					onclick={() => applyFilter('data', option.value === 'demo' ? null : option.value)}
				>
					{option.label}
				</Button>
			{/each}
		</div>
	</div>
{/if}
