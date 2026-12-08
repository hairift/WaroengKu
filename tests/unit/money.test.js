import { describe, expect, it } from 'vitest';
import {
  MoneyError,
  dariMili,
  dariSen,
  formatQty,
  formatRupiah,
  jumlahSen,
  kaliUang,
  keMili,
  keSen,
  marginPersen,
  persenDiskon,
} from '../../src/lib/money.js';

describe('konversi uang ke sen', () => {
  it('mengubah string desimal menjadi sen', () => {
    expect(keSen('0')).toBe(0);
    expect(keSen('1')).toBe(100);
    expect(keSen('1500.50')).toBe(150050);
    expect(keSen('12.345')).toBe(1235); // dibulatkan half-up
    expect(keSen('12.344')).toBe(1234);
  });

  it('menerima angka dan null', () => {
    expect(keSen(2500)).toBe(250000);
    expect(keSen(null)).toBe(0);
    expect(keSen(undefined)).toBe(0);
    expect(keSen('')).toBe(0);
  });

  it('mendukung nilai negatif', () => {
    expect(keSen('-1500.25')).toBe(-150025);
  });

  it('menolak format yang tidak valid', () => {
    expect(() => keSen('12,5')).toThrow(MoneyError);
    expect(() => keSen('abc')).toThrow(MoneyError);
  });
});

describe('konversi sen ke desimal', () => {
  it('mengembalikan dua desimal', () => {
    expect(dariSen(0)).toBe('0.00');
    expect(dariSen(100)).toBe('1.00');
    expect(dariSen(150050)).toBe('1500.50');
    expect(dariSen(-250)).toBe('-2.50');
  });

  it('bolak-balik tetap konsisten', () => {
    for (const nilai of ['0.00', '1.00', '999.99', '1234567.89']) {
      expect(dariSen(keSen(nilai))).toBe(nilai);
    }
  });
});

describe('kuantitas', () => {
  it('mengubah ke mili dan sebaliknya', () => {
    expect(keMili('1')).toBe(1000);
    expect(keMili('0.25')).toBe(250);
    expect(keMili('2.125')).toBe(2125);
    expect(dariMili(2125)).toBe('2.125');
    expect(dariMili(0)).toBe('0.000');
  });
});

describe('kaliUang', () => {
  it('mengalikan kuantitas dengan harga tanpa galat pembulatan', () => {
    expect(kaliUang('2', '3000.00')).toBe(600000);
    expect(kaliUang('0.5', '2500.00')).toBe(125000);
    expect(kaliUang('3', '1234.56')).toBe(370368);
  });

  it('tidak menghasilkan pecahan sen', () => {
    const hasil = kaliUang('0.333', '1000.00');
    expect(Number.isInteger(hasil)).toBe(true);
  });
});

describe('penjumlahan', () => {
  it('menjumlahkan campuran string dan angka', () => {
    expect(jumlahSen(['1000.00', 2500, '0.50'])).toBe(350050);
  });
});

describe('format rupiah', () => {
  it('membulatkan ke rupiah penuh', () => {
    expect(formatRupiah(155500)).toBe('Rp 1.555');
    expect(formatRupiah(0)).toBe('Rp 0');
  });

  it('menampilkan tanda negatif', () => {
    expect(formatRupiah(-250000)).toBe('-Rp 2.500');
  });

  it('bisa menampilkan pecahan bila diminta', () => {
    expect(formatRupiah(5183333, { pecahan: true })).toBe('Rp 51.833,33');
  });

  it('bisa tanpa simbol', () => {
    expect(formatRupiah(500000, { denganSimbol: false })).toBe('5.000');
  });
});

describe('format kuantitas', () => {
  it('membuang nol di belakang koma', () => {
    expect(formatQty('2.000')).toBe('2');
    expect(formatQty('2.500')).toBe('2,5');
    expect(formatQty('0.250')).toBe('0,25');
  });
});

describe('diskon dan margin', () => {
  it('menghitung persentase diskon', () => {
    expect(persenDiskon(5000, 10000)).toBe(50);
    expect(persenDiskon(0, 10000)).toBe(0);
    expect(persenDiskon(20000, 10000)).toBe(100);
  });

  it('menghitung margin dari harga jual', () => {
    expect(marginPersen('2500.00', '3000.00')).toBeCloseTo(16.67, 1);
    expect(marginPersen('3000.00', '3000.00')).toBe(0);
    expect(marginPersen('1000.00', '0')).toBe(0);
  });
});
