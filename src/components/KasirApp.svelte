<script>
  import { onMount } from 'svelte';
  import { inisialProduk } from '../lib/inisial.js';

  /**
   * KasirApp: antarmuka kasir interaktif.
   *
   * Semua nominal yang tampil di sini hanya untuk kenyamanan kasir. Server
   * menghitung ulang harga, diskon, pajak, dan stok sebelum menyimpan transaksi,
   * sehingga manipulasi dari browser tidak dapat mengubah nilai yang tersimpan.
   */

  let {
    produkAwal = [],
    kategori = [],
    pelanggan = [],
    pajakAktif = false,
    pajakPersen = 0,
  } = $props();

  /* ----------------------------- keadaan ----------------------------- */
  let cari = $state('');
  let kategoriAktif = $state('semua');
  let daftarProduk = $state(produkAwal);
  let memuatProduk = $state(false);

  let keranjang = $state([]);
  let diskon = $state('');
  let catatan = $state('');
  let pelangganId = $state('');
  let metode = $state('tunai');
  let uangDiterima = $state('');
  let dp = $state('');
  let idempotencyKey = $state('');
  let sedangSimpan = $state(false);
  let galat = $state('');
  let info = $state('');

  let panelMobile = $state(false);
  let dialogTahan = $state(false);
  let labelTahan = $state('');
  let daftarTahan = $state([]);
  let inputCari;
  let inputBayar;

  /* ---------------------- ganti foto produk -------------------------- */
  let berkasFoto;
  let targetFoto = $state(null);
  let mengunggahFoto = $state(false);

  /** Membuka pemilih berkas untuk satu produk. */
  function bukaPilihFoto(produk) {
    targetFoto = produk;
    galat = '';
    info = '';
    if (berkasFoto) {
      berkasFoto.value = '';
      berkasFoto.click();
    }
  }

  /** Mengunggah foto baru untuk produk yang dipilih. Hanya kolom foto yang berubah. */
  async function unggahFoto(e) {
    const berkas = e.currentTarget.files?.[0];
    if (!berkas || !targetFoto) return;
    const sasaran = targetFoto;
    mengunggahFoto = true;
    try {
      const data = new FormData();
      data.append('productId', String(sasaran.id));
      data.append('foto', berkas);
      const respons = await fetch('/api/kasir/foto', {
        method: 'POST',
        headers: { accept: 'application/json' },
        body: data,
      });
      const isi = await respons.json();
      if (!respons.ok || !isi.sukses) {
        galat = isi.pesan ?? `Foto ${sasaran.nama} gagal disimpan.`;
        return;
      }
      const path = isi.data.fotoPath;
      daftarProduk = daftarProduk.map((p) => (p.id === sasaran.id ? { ...p, fotoPath: path } : p));
      info = `Foto "${sasaran.nama}" diperbarui.`;
    } catch {
      galat = 'Tidak dapat menghubungi server. Foto belum tersimpan.';
    } finally {
      mengunggahFoto = false;
      targetFoto = null;
    }
  }

  /* ----------------------------- utilitas ---------------------------- */
  const keSen = (nilai) => {
    if (nilai === '' || nilai === null || nilai === undefined) return 0;
    const angka = Number(String(nilai).replace(',', '.'));
    return Number.isFinite(angka) ? Math.round(angka * 100) : 0;
  };
  const dariSen = (sen) => (sen / 100).toFixed(2);
  const rupiah = (sen) =>
    `Rp ${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(Math.round(sen / 100))}`;
  // Dipakai label stok di kartu produk: 18.5 -> "18,5", 48.000 -> "48".
  const formatJumlah = (nilai) => {
    const angka = Number(nilai);
    if (!Number.isFinite(angka)) return '0';
    return new Intl.NumberFormat('id-ID', { maximumFractionDigits: 2 }).format(angka);
  };
  // Produk lama bisa saja belum punya satuan dasar; jangan pernah tampilkan "null".
  const labelSatuan = (nilai) => {
    const teks = nilai === null || nilai === undefined ? '' : String(nilai).trim();
    return teks === '' || teks === 'null' ? 'satuan' : teks;
  };

  /* ----------------------------- hitungan ---------------------------- */
  const subtotalSen = $derived(
    keranjang.reduce((total, item) => total + Math.round(keSen(item.hargaSatuan) * item.qty), 0),
  );
  const diskonSen = $derived(Math.min(keSen(diskon), subtotalSen));
  const dasarSen = $derived(subtotalSen - diskonSen);
  const pajakSen = $derived(pajakAktif ? Math.round((dasarSen * pajakPersen) / 100) : 0);
  const totalSen = $derived(dasarSen + pajakSen);
  const jumlahItem = $derived(keranjang.reduce((total, item) => total + item.qty, 0));

  const dibayarSen = $derived(
    metode === 'tunai'
      ? uangDiterima === ''
        ? totalSen
        : keSen(uangDiterima)
      : metode === 'tempo'
        ? keSen(dp)
        : totalSen,
  );
  const kembalianSen = $derived(Math.max(0, dibayarSen - totalSen));
  const sisaSen = $derived(Math.max(0, totalSen - dibayarSen));
  const butuhPelanggan = $derived(sisaSen > 0);

  const bisaSimpan = $derived(keranjang.length > 0 && !sedangSimpan && !(butuhPelanggan && !pelangganId));

  /* ----------------------------- pencarian --------------------------- */
  let timerCari;

  async function muatProduk() {
    memuatProduk = true;
    try {
      const parameter = new URLSearchParams();
      if (cari.trim()) parameter.set('cari', cari.trim());
      if (kategoriAktif !== 'semua') parameter.set('kategori', kategoriAktif);
      const respons = await fetch(`/api/kasir/produk?${parameter.toString()}`, {
        headers: { accept: 'application/json' },
      });
      const isi = await respons.json();
      if (isi.sukses) daftarProduk = isi.data.produk;
      else galat = isi.pesan;
    } catch {
      galat = 'Gagal memuat daftar produk. Periksa koneksi Anda.';
    } finally {
      memuatProduk = false;
    }
  }

  function ubahPencarian(nilai) {
    cari = nilai;
    clearTimeout(timerCari);
    timerCari = setTimeout(muatProduk, 250);
  }

  function pilihKategori(id) {
    kategoriAktif = String(id);
    muatProduk();
  }

  /* ----------------------------- keranjang --------------------------- */
  function tambah(produk, satuanTerpilih = null) {
    galat = '';
    info = '';

    // Kartu produk menampilkan harga satuan dasar, jadi klik kartu selalu
    // menambah 1 satuan dasar. Satuan besar (dus, pack) dipilih di keranjang.
    const satuan = satuanTerpilih ?? null;
    const productUnitId = satuan ? satuan.id : null;
    const faktor = satuan ? Number(satuan.faktorKonversi) : 1;
    const hargaSatuan = satuan ? satuan.hargaJual : produk.hargaJual;
    const kodeSatuan = satuan ? satuan.kode : labelSatuan(produk.satuan);

    const kunci = `${produk.id}:${productUnitId ?? 0}`;
    const ada = keranjang.find((item) => item.kunci === kunci);

    const stokMili = Math.round(Number(produk.stok) * 1000);
    const butuhMili = Math.round((ada ? ada.qty + 1 : 1) * faktor * 1000);

    if (produk.lacakStok && butuhMili > stokMili) {
      galat = `Stok "${produk.nama}" tidak cukup. Sisa ${formatJumlah(produk.stok)} ${labelSatuan(produk.satuan)}.`;
      return;
    }

    if (ada) {
      keranjang = keranjang.map((item) => (item.kunci === kunci ? { ...item, qty: item.qty + 1 } : item));
    } else {
      keranjang = [
        ...keranjang,
        {
          kunci,
          productId: produk.id,
          productUnitId,
          nama: produk.nama,
          satuan: kodeSatuan,
          faktor,
          hargaSatuan,
          qty: 1,
          stok: Number(produk.stok),
          lacakStok: produk.lacakStok,
          daftarSatuan: produk.daftarSatuan ?? [],
          satuanDasar: produk.satuan ?? '',
        },
      ];
    }
  }

  function ubahQty(kunci, nilai) {
    const qty = Number(String(nilai).replace(',', '.'));
    if (!Number.isFinite(qty) || qty <= 0) {
      hapusItem(kunci);
      return;
    }
    keranjang = keranjang.map((item) => {
      if (item.kunci !== kunci) return item;
      const batas = item.lacakStok ? Math.floor((item.stok / item.faktor) * 1000) / 1000 : Infinity;
      if (qty > batas) {
        galat = `Stok "${item.nama}" hanya tersedia ${formatJumlah(item.stok)} ${labelSatuan(item.satuanDasar)}.`;
        return { ...item, qty: Math.max(1, batas) };
      }
      return { ...item, qty };
    });
  }

  function ubahSatuan(kunci, productUnitId) {
    keranjang = keranjang.map((item) => {
      if (item.kunci !== kunci) return item;
      const satuan = item.daftarSatuan.find((s) => String(s.id) === String(productUnitId));
      if (!satuan) return item;
      return {
        ...item,
        kunci: `${item.productId}:${satuan.id}`,
        productUnitId: satuan.id,
        satuan: satuan.kode,
        faktor: Number(satuan.faktorKonversi),
        hargaSatuan: satuan.hargaJual,
      };
    });
  }

  function hapusItem(kunci) {
    keranjang = keranjang.filter((item) => item.kunci !== kunci);
  }

  function kosongkan() {
    keranjang = [];
    diskon = '';
    catatan = '';
    dp = '';
    uangDiterima = '';
    info = 'Keranjang dikosongkan.';
  }

  /* ------------------------------ bayar ------------------------------ */
  async function simpanTransaksi() {
    galat = '';
    if (keranjang.length === 0) {
      galat = 'Keranjang masih kosong.';
      return;
    }
    if (butuhPelanggan && !pelangganId) {
      galat = 'Uang yang dibayarkan kurang dari total. Pilih pelanggan agar sisanya dicatat sebagai utang pelanggan.';
      return;
    }

    const pembayaran = [];
    if (metode === 'tunai' && dibayarSen > 0) {
      pembayaran.push({ metode: 'tunai', jumlah: dariSen(dibayarSen) });
    } else if (metode === 'transfer' || metode === 'qris') {
      pembayaran.push({ metode, jumlah: dariSen(totalSen) });
    } else if (metode === 'tempo' && keSen(dp) > 0) {
      pembayaran.push({ metode: 'tunai', jumlah: dariSen(keSen(dp)) });
    }

    sedangSimpan = true;
    try {
      const respons = await fetch('/api/kasir/checkout', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({
          items: keranjang.map((item) => ({
            productId: item.productId,
            productUnitId: item.productUnitId,
            qty: String(item.qty),
          })),
          diskonTransaksi: dariSen(diskonSen),
          pembayaran,
          customerId: pelangganId || null,
          catatan,
          idempotencyKey,
        }),
      });

      const isi = await respons.json();
      if (!respons.ok || !isi.sukses) {
        galat = isi.pesan ?? 'Transaksi gagal disimpan.';
        return;
      }

      localStorage.removeItem('waroengku.draf-keranjang');
      window.location.href = `/nota/${isi.data.id}?baru=1`;
    } catch {
      galat = 'Tidak dapat menghubungi server. Transaksi belum tersimpan.';
    } finally {
      sedangSimpan = false;
    }
  }

  /* --------------------------- tahan / lanjut ------------------------ */
  async function muatDaftarTahan() {
    try {
      const respons = await fetch('/api/kasir/tahan', { headers: { accept: 'application/json' } });
      const isi = await respons.json();
      if (isi.sukses) daftarTahan = isi.data.daftar;
    } catch {
      /* diamkan: fitur tambahan, tidak menghalangi transaksi */
    }
  }

  async function tahanKeranjang() {
    if (keranjang.length === 0) {
      galat = 'Keranjang masih kosong.';
      return;
    }
    if (!labelTahan.trim()) {
      galat = 'Beri nama keranjang agar mudah dicari kembali.';
      return;
    }
    try {
      const respons = await fetch('/api/kasir/tahan', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          label: labelTahan,
          customerId: pelangganId || null,
          payload: {
            items: keranjang.map((item) => ({
              productId: item.productId,
              productUnitId: item.productUnitId,
              qty: item.qty,
              nama: item.nama,
              satuan: item.satuan,
              hargaSatuan: item.hargaSatuan,
              faktor: item.faktor,
              stok: item.stok,
              lacakStok: item.lacakStok,
              daftarSatuan: item.daftarSatuan,
              satuanDasar: item.satuanDasar,
            })),
            diskonTransaksi: dariSen(diskonSen),
            catatan,
          },
        }),
      });
      const isi = await respons.json();
      if (!isi.sukses) {
        galat = isi.pesan;
        return;
      }
      dialogTahan = false;
      labelTahan = '';
      keranjang = [];
      diskon = '';
      catatan = '';
      info = 'Keranjang ditahan. Buka "Keranjang ditahan" untuk melanjutkan.';
      muatDaftarTahan();
    } catch {
      galat = 'Gagal menahan keranjang.';
    }
  }

  function lanjutkanKeranjang(item) {
    const isi = item.payload;
    keranjang = (isi.items ?? []).map((baris) => ({
      ...baris,
      kunci: `${baris.productId}:${baris.productUnitId ?? 0}`,
    }));
    diskon = isi.diskonTransaksi && isi.diskonTransaksi !== '0.00' ? String(Number(isi.diskonTransaksi)) : '';
    catatan = isi.catatan ?? '';
    pelangganId = item.customerId ? String(item.customerId) : '';
    hapusTahan(item.id);
    info = `Keranjang "${item.label}" dilanjutkan.`;
  }

  async function hapusTahan(id) {
    daftarTahan = daftarTahan.filter((d) => d.id !== id);
    try {
      await fetch(`/api/kasir/tahan?id=${id}`, { method: 'DELETE' });
    } catch {
      /* abaikan */
    }
  }

  /* ------------------------------ efek ------------------------------- */
  onMount(() => {
    idempotencyKey = crypto.randomUUID();

    const draf = localStorage.getItem('waroengku.draf-keranjang');
    if (draf) {
      try {
        const isi = JSON.parse(draf);
        if (Array.isArray(isi.keranjang) && isi.keranjang.length > 0) {
          keranjang = isi.keranjang;
          diskon = isi.diskon ?? '';
          catatan = isi.catatan ?? '';
          pelangganId = isi.pelangganId ?? '';
          info = 'Draf keranjang sebelumnya dipulihkan.';
        }
      } catch {
        localStorage.removeItem('waroengku.draf-keranjang');
      }
    }

    const padaTombol = (e) => {
      if (e.key === 'F2') {
        e.preventDefault();
        inputCari?.focus();
        inputCari?.select();
      }
      if (e.key === 'F4') {
        e.preventDefault();
        inputBayar?.focus();
      }
      if (e.key === 'Escape') {
        panelMobile = false;
        dialogTahan = false;
      }
    };
    window.addEventListener('keydown', padaTombol);
    return () => window.removeEventListener('keydown', padaTombol);
  });

  $effect(() => {
    const draf = JSON.stringify({ keranjang, diskon, catatan, pelangganId });
    if (keranjang.length > 0) localStorage.setItem('waroengku.draf-keranjang', draf);
    else localStorage.removeItem('waroengku.draf-keranjang');
  });

  function padaEnterCari(e) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const kata = cari.trim().toLowerCase();
    if (!kata) return;

    const persis = daftarProduk.find(
      (p) => (p.barcode ?? '').toLowerCase() === kata || (p.sku ?? '').toLowerCase() === kata,
    );
    const target = persis ?? (daftarProduk.length === 1 ? daftarProduk[0] : null);
    if (target) {
      tambah(target);
      cari = '';
      muatProduk();
    } else if (daftarProduk.length === 0) {
      galat = 'Produk tidak ditemukan.';
    }
  }
</script>

<!-- Panel keranjang dipakai ulang untuk desktop dan mobile -->
{#snippet panelKeranjang()}
  <div class="flex h-full flex-col">
    <div class="flex items-center justify-between border-b border-line px-4 py-3">
      <div>
        <h2 class="text-[14px] font-bold text-navy-900">Keranjang</h2>
        <p class="text-[11.5px] text-muted">
          {keranjang.length === 0 ? 'Belum ada barang' : `${keranjang.length} jenis · ${jumlahItem} item`}
        </p>
      </div>
      <div class="flex items-center gap-1">
        <button
          type="button"
          class="tombol tombol-halus !px-2 !py-1 text-[11.5px]"
          onclick={() => {
            dialogTahan = true;
            muatDaftarTahan();
          }}
          title="Tahan keranjang untuk dilanjutkan nanti"
        >
          Tahan
        </button>
        {#if keranjang.length > 0}
          <button type="button" class="tombol tombol-halus !px-2 !py-1 text-[11.5px]" onclick={kosongkan}>
            Kosongkan
          </button>
        {/if}
      </div>
    </div>

    <div class="min-h-0 flex-1 overflow-y-auto px-3 py-2">
      {#if keranjang.length === 0}
        <div class="flex h-full flex-col items-center justify-center px-4 py-10 text-center">
          <p class="text-[13px] font-semibold text-ink">Keranjang masih kosong</p>
          <p class="mt-1 text-[12px] leading-relaxed text-muted">
            Pilih produk di sebelah kiri atau pindai barcode. Tekan <kbd class="rounded border border-line bg-canvas px-1">F2</kbd> untuk mencari.
          </p>
        </div>
      {:else}
        <ul class="space-y-1.5">
          {#each keranjang as item (item.kunci)}
            <li class="rounded-lg border border-line px-2.5 py-2">
              <div class="flex items-start gap-2">
                <div class="min-w-0 flex-1">
                  <p class="truncate text-[12.5px] font-semibold text-ink">{item.nama}</p>
                  <div class="mt-0.5 flex items-center gap-1.5">
                    <span class="angka text-[11px] text-muted">{rupiah(keSen(item.hargaSatuan))}/{labelSatuan(item.satuan)}</span>
                    {#if item.daftarSatuan.length > 0}
                      <select
                        class="rounded border border-line bg-surface px-1 py-0.5 text-[10.5px] text-ink"
                        aria-label={`Satuan untuk ${item.nama}`}
                        value={item.productUnitId ?? ''}
                        onchange={(e) => ubahSatuan(item.kunci, e.currentTarget.value)}
                      >
                        <option value="">{labelSatuan(item.satuanDasar)}</option>
                        {#each item.daftarSatuan as s (s.id)}
                          <option value={s.id}>{s.kode}</option>
                        {/each}
                      </select>
                    {/if}
                  </div>
                </div>
                <button
                  type="button"
                  class="rounded p-0.5 text-muted hover:bg-danger-soft hover:text-danger"
                  onclick={() => hapusItem(item.kunci)}
                  aria-label={`Hapus ${item.nama}`}
                >
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="h-3.5 w-3.5"><path d="M18 6 6 18M6 6l12 12" stroke-linecap="round" /></svg>
                </button>
              </div>

              <div class="mt-1.5 flex items-center justify-between">
                <div class="flex items-center rounded-md border border-line">
                  <button
                    type="button"
                    class="px-1.5 py-0.5 text-ink hover:bg-canvas"
                    onclick={() => ubahQty(item.kunci, item.qty - 1)}
                    aria-label="Kurangi jumlah"
                  >−</button>
                  <input
                    class="angka w-10 border-x border-line py-0.5 text-center text-[12px] focus:outline-none"
                    value={item.qty}
                    inputmode="decimal"
                    aria-label={`Jumlah ${item.nama}`}
                    onchange={(e) => ubahQty(item.kunci, e.currentTarget.value)}
                  />
                  <button
                    type="button"
                    class="px-1.5 py-0.5 text-ink hover:bg-canvas"
                    onclick={() => ubahQty(item.kunci, item.qty + 1)}
                    aria-label="Tambah jumlah"
                  >+</button>
                </div>
                <span class="angka text-[12.5px] font-bold text-ink">
                  {rupiah(Math.round(keSen(item.hargaSatuan) * item.qty))}
                </span>
              </div>
            </li>
          {/each}
        </ul>
      {/if}
    </div>

    <div class="border-t border-line px-3 py-2.5">
      <div class="grid grid-cols-2 gap-2">
        <div>
          <label for="diskon" class="mb-0.5 block text-[11px] font-semibold text-muted">Diskon (Rp)</label>
          <input
            id="diskon"
            class="input-form angka !py-1.5 !text-[12.5px]"
            inputmode="decimal"
            placeholder="0"
            bind:value={diskon}
          />
        </div>
        <div>
          <label for="pelanggan" class="mb-0.5 block text-[11px] font-semibold text-muted">Pelanggan</label>
          <select id="pelanggan" class="input-form !py-1.5 !text-[12.5px]" bind:value={pelangganId}>
            <option value="">Tanpa nama</option>
            {#each pelanggan as p (p.id)}
              <option value={String(p.id)}>{p.nama}</option>
            {/each}
          </select>
        </div>
      </div>

      <div class="mt-2 space-y-0.5 text-[12px]">
        <div class="flex justify-between text-muted">
          <span>Subtotal</span><span class="angka">{rupiah(subtotalSen)}</span>
        </div>
        {#if diskonSen > 0}
          <div class="flex justify-between text-muted">
            <span>Diskon</span><span class="angka">−{rupiah(diskonSen)}</span>
          </div>
        {/if}
        {#if pajakSen > 0}
          <div class="flex justify-between text-muted">
            <span>Pajak {pajakPersen}%</span><span class="angka">{rupiah(pajakSen)}</span>
          </div>
        {/if}
        <div class="flex items-baseline justify-between border-t border-dashed border-line pt-1.5">
          <span class="text-[12.5px] font-semibold text-ink">Total</span>
          <span class="angka text-[19px] font-extrabold text-navy-900">{rupiah(totalSen)}</span>
        </div>
      </div>

      <div class="mt-2">
        <span class="mb-1 block text-[11px] font-semibold text-muted">Metode pembayaran</span>
        <div class="grid grid-cols-4 gap-1" role="group" aria-label="Metode pembayaran">
          {#each [['tunai', 'Tunai'], ['transfer', 'Transfer'], ['qris', 'QRIS'], ['tempo', 'Tempo']] as [nilai, label] (nilai)}
            <button
              type="button"
              onclick={() => { metode = nilai; galat = ''; }}
              class={[
                'rounded-md border px-1 py-1.5 text-[11.5px] font-semibold transition-colors',
                metode === nilai ? 'border-navy-900 bg-navy-900 text-white' : 'border-line bg-surface text-muted hover:bg-canvas',
              ]}
            >{label}</button>
          {/each}
        </div>
      </div>

      {#if metode === 'tunai'}
        <div class="mt-2">
          <label for="uangDiterima" class="mb-0.5 block text-[11px] font-semibold text-muted">Uang diterima</label>
          <input
            id="uangDiterima"
            bind:this={inputBayar}
            class="input-form angka !py-1.5 !text-[13px]"
            inputmode="numeric"
            placeholder={rupiah(totalSen)}
            bind:value={uangDiterima}
          />
          <div class="mt-1 flex flex-wrap gap-1">
            {#each [totalSen, 50000, 100000, 200000] as nominal (nominal)}
              {#if nominal >= totalSen}
                <button
                  type="button"
                  class="rounded border border-line px-1.5 py-0.5 text-[10.5px] font-semibold text-muted hover:bg-canvas"
                  onclick={() => (uangDiterima = String(nominal / 100))}
                >{nominal === totalSen ? 'Uang pas' : rupiah(nominal)}</button>
              {/if}
            {/each}
          </div>
          {#if kembalianSen > 0}
            <p class="mt-1 text-[11.5px] font-semibold text-success">Kembalian {rupiah(kembalianSen)}</p>
          {/if}
        </div>
      {:else if metode === 'tempo'}
        <div class="mt-2">
          <label for="dp" class="mb-0.5 block text-[11px] font-semibold text-muted">Uang muka (opsional)</label>
          <input id="dp" class="input-form angka !py-1.5 !text-[13px]" inputmode="numeric" placeholder="0" bind:value={dp} />
          <p class="mt-1 text-[11px] leading-snug text-muted">
            Sisa <span class="angka font-semibold text-ink">{rupiah(sisaSen)}</span> dicatat sebagai utang pelanggan.
          </p>
        </div>
      {/if}

      <div class="mt-2">
        <label for="catatan" class="mb-0.5 block text-[11px] font-semibold text-muted">Catatan (opsional)</label>
        <input id="catatan" class="input-form !py-1.5 !text-[12px]" placeholder="Contoh: titip, ambil nanti" bind:value={catatan} />
      </div>

      {#if galat}
        <p class="mt-2 rounded-md bg-danger-soft px-2 py-1.5 text-[11.5px] font-medium text-[#8f2626]" role="alert">{galat}</p>
      {/if}

      <button type="button" class="tombol tombol-utama mt-2 w-full !py-2.5" disabled={!bisaSimpan} onclick={simpanTransaksi}>
        {#if sedangSimpan}
          Menyimpan…
        {:else}
          Bayar {rupiah(totalSen)}
        {/if}
      </button>
      <p class="mt-1 text-center text-[10.5px] text-muted">F2 cari produk · F4 uang diterima</p>
    </div>
  </div>
{/snippet}

<div class="grid gap-3 lg:grid-cols-[minmax(0,1fr)_372px]">
  <!-- Katalog -->
  <section class="kartu flex min-h-[560px] flex-col overflow-hidden">
    <div class="border-b border-line p-3">
      <div class="flex items-center gap-2">
        <div class="relative flex-1">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted">
            <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" stroke-linecap="round" />
          </svg>
          <input
            bind:this={inputCari}
            class="input-form !pl-8"
            placeholder="Cari nama produk, SKU, atau pindai barcode…"
            aria-label="Cari produk"
            value={cari}
            oninput={(e) => ubahPencarian(e.currentTarget.value)}
            onkeydown={padaEnterCari}
            autocomplete="off"
          />
        </div>
        {#if memuatProduk}
          <span class="text-[11px] text-muted">Mencari…</span>
        {/if}
      </div>

      <div class="mt-2 flex gap-1 overflow-x-auto pb-0.5">
        <button
          type="button"
          onclick={() => pilihKategori('semua')}
          class={[
            'shrink-0 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11.5px] font-semibold',
            kategoriAktif === 'semua' ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-line bg-surface text-muted hover:bg-canvas',
          ]}
        >Semua</button>
        {#each kategori as k (k.id)}
          <button
            type="button"
            onclick={() => pilihKategori(k.id)}
            class={[
              'shrink-0 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11.5px] font-semibold',
              kategoriAktif === String(k.id) ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-line bg-surface text-muted hover:bg-canvas',
            ]}
          >{k.nama}</button>
        {/each}
      </div>
    </div>

    <div class="min-h-0 flex-1 overflow-y-auto p-3">
      {#if daftarProduk.length === 0}
        <div class="flex h-full flex-col items-center justify-center py-16 text-center">
          <p class="text-[13px] font-semibold text-ink">Produk tidak ditemukan</p>
          <p class="mt-1 max-w-xs text-[12px] text-muted">
            Coba kata kunci lain, atau tambahkan produk baru di menu Produk.
          </p>
        </div>
      {:else}
        <div class="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
          {#each daftarProduk as produk (produk.id)}
            {@const habis = produk.lacakStok && Number(produk.stok) <= 0}
            {@const menipis =
              produk.lacakStok && Number(produk.stok) > 0 && Number(produk.stok) <= Number(produk.stokMinimal)}
            {@const labelStok = !produk.lacakStok
              ? ''
              : habis
                ? 'Habis'
                : `${formatJumlah(produk.stok)} ${labelSatuan(produk.satuan)}`}
            <div
              class={[
                'group relative rounded-lg border p-2 transition-colors',
                habis ? 'border-line bg-canvas opacity-70' : 'border-line bg-surface hover:border-brand-400 hover:bg-brand-50/40',
              ]}
            >
              <button
                type="button"
                class="flex w-full flex-col text-left"
                onclick={() => tambah(produk)}
                disabled={habis}
                aria-label={`Tambahkan ${produk.nama} ke keranjang`}
              >
              <div
                class={[
                  'mb-1.5 flex h-20 items-center justify-center overflow-hidden rounded-md border border-line/70',
                  produk.fotoPath ? 'bg-surface' : 'bg-cream',
                ]}
              >
                {#if produk.fotoPath}
                  <img
                    src={produk.fotoPath}
                    alt={produk.nama}
                    class="h-full w-full object-contain p-0.5"
                    loading="lazy"
                  />
                {:else}
                  <!-- Belum ada foto: tampilkan inisial nama produk. -->
                  <span class="text-[18px] font-bold tracking-wide text-brand-700" aria-hidden="true">
                    {inisialProduk(produk.nama)}
                  </span>
                {/if}
              </div>
              <p class="line-clamp-2 min-h-[32px] text-[12px] font-semibold leading-tight text-ink">{produk.nama}</p>
              <span class="angka mt-1 block whitespace-nowrap text-[12.5px] font-bold leading-tight text-navy-900">
                {rupiah(keSen(produk.hargaJual))}
              </span>
              {#if labelStok}
                <span
                  class={[
                    'mt-0.5 block truncate text-[10.5px] font-semibold leading-tight',
                    habis ? 'text-danger' : menipis ? 'text-warning' : 'text-muted',
                  ]}
                >
                  {labelStok}
                </span>
              {/if}
              </button>

              <!-- Ganti foto: kasir dan pemilik bisa melengkapi foto produk dari sini. -->
              <button
                type="button"
                class="absolute right-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-md border border-line bg-surface/95 text-muted shadow-sm transition-colors hover:border-brand-400 hover:text-brand-700"
                onclick={() => bukaPilihFoto(produk)}
                disabled={mengunggahFoto}
                title="Ganti foto produk"
                aria-label={`Ganti foto ${produk.nama}`}
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" class="h-3.5 w-3.5">
                  <path d="M4 8h3l1.5-2h7L17 8h3v11H4z" stroke-linejoin="round" />
                  <circle cx="12" cy="13.5" r="3.2" />
                </svg>
              </button>
            </div>
          {/each}
        </div>
      {/if}
    </div>

    {#if info}
      <div class="border-t border-line bg-success-soft px-3 py-1.5 text-[11.5px] font-medium text-[#175e40]">{info}</div>
    {/if}

    <input
      bind:this={berkasFoto}
      type="file"
      accept="image/jpeg,image/png,image/webp"
      class="hidden"
      aria-hidden="true"
      tabindex="-1"
      onchange={unggahFoto}
    />
  </section>

  <!-- Keranjang desktop -->
  <aside class="kartu sticky top-20 hidden max-h-[calc(100vh-6rem)] overflow-hidden lg:flex lg:flex-col">
    {@render panelKeranjang()}
  </aside>
</div>

<!-- Bar keranjang mobile -->
<div class="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface px-3 py-2 lg:hidden">
  <button
    type="button"
    class="tombol tombol-navy w-full !py-2.5"
    onclick={() => (panelMobile = true)}
  >
    <span>Lihat keranjang ({jumlahItem})</span>
    <span class="angka ml-auto">{rupiah(totalSen)}</span>
  </button>
</div>

{#if panelMobile}
  <div class="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Keranjang">
    <button type="button" class="absolute inset-0 bg-navy-900/40" onclick={() => (panelMobile = false)} aria-label="Tutup keranjang"></button>
    <div class="absolute inset-x-0 bottom-0 max-h-[88vh] overflow-hidden rounded-t-xl border-t border-line bg-surface shadow-xl">
      {@render panelKeranjang()}
      <button type="button" class="w-full border-t border-line py-2 text-[12px] font-semibold text-muted" onclick={() => (panelMobile = false)}>
        Tutup
      </button>
    </div>
  </div>
{/if}

<!-- Dialog tahan keranjang -->
{#if dialogTahan}
  <div class="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Tahan keranjang">
    <button type="button" class="absolute inset-0 bg-navy-900/40" onclick={() => (dialogTahan = false)} aria-label="Tutup dialog"></button>
    <div class="relative w-full max-w-md rounded-xl border border-line bg-surface p-4 shadow-xl">
      <h2 class="text-[15px] font-bold text-navy-900">Tahan keranjang</h2>
      <p class="mt-1 text-[12px] text-muted">Simpan keranjang ini agar bisa dilanjutkan setelah melayani pelanggan lain.</p>

      <label for="labelTahan" class="label-form mt-3">Nama keranjang</label>
      <input id="labelTahan" class="input-form" placeholder="Contoh: Bu Ani - ambil nanti" bind:value={labelTahan} />

      <div class="mt-3 flex gap-2">
        <button type="button" class="tombol tombol-utama flex-1" onclick={tahanKeranjang}>Simpan</button>
        <button type="button" class="tombol tombol-sekunder" onclick={() => (dialogTahan = false)}>Batal</button>
      </div>

      {#if daftarTahan.length > 0}
        <div class="mt-4 border-t border-line pt-3">
          <p class="text-[11px] font-bold uppercase tracking-wide text-muted">Keranjang ditahan</p>
          <ul class="mt-1.5 max-h-44 space-y-1 overflow-y-auto">
            {#each daftarTahan as tahan (tahan.id)}
              <li class="flex items-center gap-2 rounded-md border border-line px-2 py-1.5">
                <div class="min-w-0 flex-1">
                  <p class="truncate text-[12px] font-semibold text-ink">{tahan.label}</p>
                  <p class="text-[10.5px] text-muted">{tahan.payload?.items?.length ?? 0} jenis barang</p>
                </div>
                <button type="button" class="text-[11px] font-semibold text-brand-700 hover:underline" onclick={() => lanjutkanKeranjang(tahan)}>
                  Lanjutkan
                </button>
                <button type="button" class="text-[11px] text-muted hover:text-danger" onclick={() => hapusTahan(tahan.id)}>Hapus</button>
              </li>
            {/each}
          </ul>
        </div>
      {/if}
    </div>
  </div>
{/if}
