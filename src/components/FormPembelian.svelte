<script>
  /**
   * FormPembelian — form pencatatan pembelian barang dari supplier.
   *
   * Perhitungan di sini hanya bantuan tampilan. Server menghitung ulang total,
   * harga rata-rata, dan stok sebelum menyimpan.
   */

  let { supplier = [], produk = [], simpanUrl = '/api/pembelian' } = $props();

  const keSen = (nilai) => {
    if (nilai === '' || nilai === null || nilai === undefined) return 0;
    const angka = Number(String(nilai).replace(',', '.'));
    return Number.isFinite(angka) ? Math.round(angka * 100) : 0;
  };
  const dariSen = (sen) => (sen / 100).toFixed(2);
  const rupiah = (sen) =>
    `Rp ${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(Math.round(sen / 100))}`;

  let nomorBaris = 1;
  const barisKosong = () => ({ kunci: nomorBaris++, productId: '', satuanId: '', qty: '1', harga: '' });

  let supplierId = $state('');
  let items = $state([barisKosong()]);
  let diskon = $state('');
  let biayaTambahan = $state('');
  let metode = $state('tunai');
  let dibayar = $state('');
  let jatuhTempo = $state('');
  let catatan = $state('');
  let galat = $state('');
  let sedangSimpan = $state(false);

  const subtotalSen = $derived(
    items.reduce((total, item) => total + Math.round(keSen(item.harga) * Number(String(item.qty).replace(',', '.') || 0)), 0),
  );
  const diskonSen = $derived(Math.min(keSen(diskon), subtotalSen));
  const biayaSen = $derived(keSen(biayaTambahan));
  const totalSen = $derived(Math.max(0, subtotalSen - diskonSen + biayaSen));
  const dibayarSen = $derived(
    dibayar === ''
      ? metode === 'kredit'
        ? 0
        : totalSen
      : Math.min(keSen(dibayar), totalSen),
  );
  const sisaSen = $derived(Math.max(0, totalSen - dibayarSen));
  const barisTerisi = $derived(
    items.filter((i) => i.productId && Number(String(i.qty).replace(',', '.')) > 0).length,
  );
  const bisaSimpan = $derived(Boolean(supplierId) && barisTerisi > 0 && totalSen > 0 && !sedangSimpan);

  function produkUntuk(id) {
    return produk.find((p) => String(p.id) === String(id)) ?? null;
  }

  function pilihProduk(item, nilai) {
    item.productId = nilai;
    item.satuanId = '';
    const p = produkUntuk(nilai);
    item.harga = p ? String(Number(p.hargaBeli)) : '';
  }

  function pilihSatuan(item, nilai) {
    item.satuanId = nilai;
    const p = produkUntuk(item.productId);
    if (!p) return;
    const satuan = p.daftarSatuan.find((s) => String(s.id) === String(nilai));
    const faktor = satuan ? Number(satuan.faktorKonversi) : 1;
    item.harga = String(Math.round(Number(p.hargaBeli) * faktor));
  }

  function tambahBaris() {
    items = [...items, barisKosong()];
  }

  function hapusBaris(kunci) {
    items = items.filter((i) => i.kunci !== kunci);
    if (items.length === 0) items = [barisKosong()];
  }

  async function simpan() {
    galat = '';
    if (!supplierId) {
      galat = 'Pilih supplier terlebih dahulu.';
      return;
    }

    const payload = {
      supplierId: Number(supplierId),
      items: items
        .filter((i) => i.productId && Number(String(i.qty).replace(',', '.')) > 0)
        .map((i) => ({
          productId: Number(i.productId),
          productUnitId: i.satuanId ? Number(i.satuanId) : null,
          qty: String(i.qty).replace(',', '.'),
          hargaSatuan: dariSen(keSen(i.harga)),
        })),
      diskon: dariSen(diskonSen),
      biayaTambahan: dariSen(biayaSen),
      metodePembayaran: metode,
      dibayar: dariSen(dibayarSen),
      jatuhTempo: sisaSen > 0 ? jatuhTempo : '',
      catatan,
    };

    if (payload.items.length === 0) {
      galat = 'Tambahkan minimal satu barang dengan jumlah lebih dari nol.';
      return;
    }

    sedangSimpan = true;
    try {
      const respons = await fetch(simpanUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const hasil = await respons.json();
      if (!respons.ok || !hasil.sukses) {
        galat = hasil?.pesan ?? 'Pembelian gagal disimpan.';
        return;
      }
      window.location.href = `/app/pembelian/${hasil.data.id}?ok=${encodeURIComponent(
        `Pembelian ${hasil.data.nomorPembelian} tersimpan.`,
      )}`;
    } catch {
      galat = 'Tidak dapat menghubungi server. Periksa koneksi lalu coba lagi.';
    } finally {
      sedangSimpan = false;
    }
  }
</script>

<div class="grid gap-3 lg:grid-cols-[minmax(0,1fr)_330px]">
  <div class="space-y-3">
    <div class="kartu p-4">
      <h2 class="mb-3 text-[13px] font-bold text-navy-900">Supplier</h2>
      <label for="supplierId" class="label-form">Pilih supplier <span class="text-danger">*</span></label>
      <select id="supplierId" class="input-form" bind:value={supplierId}>
        <option value="">Pilih supplier</option>
        {#each supplier as s (s.id)}
          <option value={String(s.id)}>{s.nama}</option>
        {/each}
      </select>
      {#if supplier.length === 0}
        <p class="bantuan">
          Belum ada supplier. <a href="/app/supplier" class="font-semibold text-brand-700 underline">Tambah supplier dulu</a>.
        </p>
      {/if}
    </div>

    <div class="kartu overflow-hidden">
      <div class="flex items-center justify-between border-b border-line px-4 py-3">
        <h2 class="text-[13px] font-bold text-navy-900">Barang yang dibeli</h2>
        <button type="button" class="tombol tombol-sekunder !px-2 !py-1 text-[11.5px]" onclick={tambahBaris}>
          + Baris
        </button>
      </div>

      <div class="divide-y divide-line">
        {#each items as item (item.kunci)}
          {@const p = produkUntuk(item.productId)}
          {@const barisSen = Math.round(keSen(item.harga) * Number(String(item.qty).replace(',', '.') || 0))}
          <div class="grid gap-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_110px_90px_120px_auto] sm:items-end">
            <div>
              <label for={`produk-${item.kunci}`} class="label-form !text-[11px]">Produk</label>
              <select
                id={`produk-${item.kunci}`}
                class="input-form !py-1.5 !text-[12px]"
                value={item.productId}
                onchange={(e) => pilihProduk(item, e.currentTarget.value)}
              >
                <option value="">Pilih produk</option>
                {#each produk as opsi (opsi.id)}
                  <option value={String(opsi.id)}>{opsi.nama}</option>
                {/each}
              </select>
            </div>

            <div>
              <label for={`satuan-${item.kunci}`} class="label-form !text-[11px]">Satuan</label>
              <select
                id={`satuan-${item.kunci}`}
                class="input-form !py-1.5 !text-[12px]"
                value={item.satuanId}
                onchange={(e) => pilihSatuan(item, e.currentTarget.value)}
              >
                <option value="">{p?.satuanKode ?? 'satuan dasar'}</option>
                {#each p?.daftarSatuan ?? [] as s (s.id)}
                  <option value={String(s.id)}>{s.kode}</option>
                {/each}
              </select>
            </div>

            <div>
              <label for={`qty-${item.kunci}`} class="label-form !text-[11px]">Jumlah</label>
              <input
                id={`qty-${item.kunci}`}
                class="input-form angka !py-1.5 !text-right !text-[12px]"
                inputmode="decimal"
                bind:value={item.qty}
              />
            </div>

            <div>
              <label for={`harga-${item.kunci}`} class="label-form !text-[11px]">Harga satuan</label>
              <input
                id={`harga-${item.kunci}`}
                class="input-form angka !py-1.5 !text-right !text-[12px]"
                inputmode="decimal"
                placeholder="0"
                bind:value={item.harga}
              />
            </div>

            <div class="flex items-center justify-between gap-2 sm:justify-end">
              <span class="angka text-[12px] font-semibold text-ink sm:hidden">{rupiah(barisSen)}</span>
              <button
                type="button"
                class="tombol tombol-halus !px-2 !py-1 text-[11px] text-danger"
                onclick={() => hapusBaris(item.kunci)}
                aria-label="Hapus baris"
              >
                Hapus
              </button>
            </div>

            <p class="angka col-span-full text-right text-[11.5px] text-muted sm:hidden">Subtotal {rupiah(barisSen)}</p>
          </div>
        {/each}
      </div>
    </div>
  </div>

  <div class="space-y-3">
    <div class="kartu p-4">
      <h2 class="mb-2 text-[13px] font-bold text-navy-900">Ringkasan</h2>

      <dl class="space-y-1 text-[12.5px]">
        <div class="flex justify-between"><dt class="text-muted">Subtotal</dt><dd class="angka">{rupiah(subtotalSen)}</dd></div>
        <div class="flex items-center justify-between gap-2">
          <dt class="text-muted">Diskon</dt>
          <dd><input class="input-form angka !w-24 !py-1 !text-right !text-[12px]" inputmode="decimal" bind:value={diskon} placeholder="0" /></dd>
        </div>
        <div class="flex items-center justify-between gap-2">
          <dt class="text-muted">Biaya kirim</dt>
          <dd><input class="input-form angka !w-24 !py-1 !text-right !text-[12px]" inputmode="decimal" bind:value={biayaTambahan} placeholder="0" /></dd>
        </div>
        <div class="flex justify-between border-t border-line pt-1 text-[14px] font-bold">
          <dt>Total</dt><dd class="angka">{rupiah(totalSen)}</dd>
        </div>
      </dl>
    </div>

    <div class="kartu p-4">
      <h2 class="mb-2 text-[13px] font-bold text-navy-900">Pembayaran</h2>

      <div class="grid grid-cols-3 gap-1">
        {#each [['tunai', 'Tunai'], ['transfer', 'Transfer'], ['kredit', 'Kredit']] as [nilai, teks] (nilai)}
          <button
            type="button"
            class={[
              'rounded-md border px-2 py-1.5 text-[11.5px] font-semibold',
              metode === nilai ? 'border-navy-900 bg-navy-900 text-white' : 'border-line bg-surface text-ink',
            ]}
            onclick={() => (metode = nilai)}
          >
            {teks}
          </button>
        {/each}
      </div>

      <div class="mt-2.5">
        <label for="dibayar" class="label-form !text-[11px]">Jumlah dibayar sekarang</label>
        <input
          id="dibayar"
          class="input-form angka !py-1.5 !text-[12px]"
          inputmode="decimal"
          bind:value={dibayar}
          placeholder={metode === 'kredit' ? '0' : rupiah(totalSen).replace('Rp ', '')}
        />
        <p class="bantuan">
          {#if sisaSen > 0}
            Sisa {rupiah(sisaSen)} dicatat sebagai utang supplier.
          {:else}
            Pembelian lunas, tidak ada utang.
          {/if}
        </p>
      </div>

      {#if sisaSen > 0}
        <div class="mt-2">
          <label for="jatuhTempo" class="label-form !text-[11px]">Jatuh tempo (opsional)</label>
          <input id="jatuhTempo" type="date" class="input-form !py-1.5 !text-[12px]" bind:value={jatuhTempo} />
        </div>
      {/if}

      <div class="mt-2">
        <label for="catatan" class="label-form !text-[11px]">Catatan</label>
        <input id="catatan" class="input-form !py-1.5 !text-[12px]" bind:value={catatan} placeholder="Nomor faktur, dsb." />
      </div>
    </div>

    {#if galat}
      <div class="rounded-lg border border-[#f6c9c9] bg-danger-soft px-3 py-2 text-[12px] text-[#8f2626]" role="alert">
        {galat}
      </div>
    {/if}

    <div class="kartu p-4">
      <button type="button" class="tombol tombol-utama w-full" disabled={!bisaSimpan} onclick={simpan}>
        {sedangSimpan ? 'Menyimpan…' : 'Simpan pembelian'}
      </button>
      <a href="/app/pembelian" class="tombol tombol-sekunder mt-2 w-full">Batal</a>
      <p class="mt-2 text-[11px] leading-snug text-muted">
        Stok bertambah dan harga beli produk diperbarui otomatis setelah pembelian disimpan.
      </p>
    </div>
  </div>
</div>
