import { describe, expect, it } from 'vitest';
import {
  akhirHariJakarta,
  awalHariJakarta,
  formatTanggal,
  formatTanggalWaktu,
  geserTanggal,
  hariTerlambat,
  keTanggalJakarta,
  rentangPeriode,
} from '../../src/lib/dates.js';

describe('batas hari Jakarta', () => {
  it('awal hari jatuh pada 17:00 UTC hari sebelumnya', () => {
    const awal = awalHariJakarta('2026-12-08');
    expect(awal.toISOString()).toBe('2026-12-07T17:00:00.000Z');
  });

  it('akhir hari jatuh pada 16:59:59.999 UTC', () => {
    const akhir = akhirHariJakarta('2026-12-08');
    expect(akhir.toISOString()).toBe('2026-12-08T16:59:59.999Z');
  });

  it('tanggal Jakarta tidak bergeser satu hari', () => {
    // 2026-12-07T23:30Z sama dengan 2026-12-08 06:30 WIB.
    expect(keTanggalJakarta(new Date('2026-12-07T23:30:00.000Z'))).toBe('2026-12-08');
  });
});

describe('format tanggal', () => {
  it('memakai bulan singkat Indonesia', () => {
    expect(formatTanggal('2026-12-08T03:00:00.000Z')).toBe('08 Des 2026');
  });

  it('menampilkan tanda hubung untuk nilai kosong', () => {
    expect(formatTanggal(null)).toBe('-');
    expect(formatTanggal(undefined)).toBe('-');
  });

  it('menyertakan jam pada format tanggal waktu', () => {
    expect(formatTanggalWaktu('2026-12-08T03:05:00.000Z')).toBe('08 Des 2026, 10.05');
  });
});

describe('geser tanggal', () => {
  it('menggeser hari tanpa terpengaruh zona waktu server', () => {
    expect(geserTanggal('2026-12-08', -7)).toBe('2026-12-01');
    expect(geserTanggal('2026-12-31', 1)).toBe('2027-01-01');
    expect(geserTanggal('2026-03-01', -1)).toBe('2026-02-28');
  });
});

describe('rentang periode', () => {
  it('menghitung 7 hari terakhir inklusif', () => {
    const hasil = rentangPeriode('7_hari');
    const selisihHari =
      (awalHariJakarta(hasil.sampai).getTime() - awalHariJakarta(hasil.dari).getTime()) / 86_400_000;
    expect(selisihHari).toBe(6);
  });

  it('menukar tanggal kustom yang terbalik', () => {
    const hasil = rentangPeriode('kustom', { dari: '2026-12-10', sampai: '2026-12-01' });
    expect(hasil.dari).toBe('2026-12-01');
    expect(hasil.sampai).toBe('2026-12-10');
  });
});

describe('hari terlambat', () => {
  it('mengembalikan nol bila belum lewat', () => {
    const besok = geserTanggal(keTanggalJakarta(new Date()), 1);
    expect(hariTerlambat(besok)).toBe(0);
  });

  it('menghitung keterlambatan', () => {
    const limaHariLalu = geserTanggal(keTanggalJakarta(new Date()), -5);
    expect(hariTerlambat(limaHariLalu)).toBe(5);
  });

  it('mengembalikan nol untuk nilai kosong', () => {
    expect(hariTerlambat(null)).toBe(0);
  });
});
