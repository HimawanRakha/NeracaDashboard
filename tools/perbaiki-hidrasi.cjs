/**
 * Loader webpack: menyalin satu perbaikan dari React 19.3 ke salinan React yang dibawa Next 15.5.
 *
 * Tanpa ini, halaman yang sebagian skripnya datang terlambat (sinyal lemah) gagal dicocokkan dengan HTML dari server.
 * React lalu membuang HTML itu dan menggambar ulang dari awal (galat #418), sehingga halaman berkedip dan ketikan bisa hilang.
 * Penyebabnya: saat elemen HTML diulang, penunjuk ke elemen berikutnya tidak dikembalikan.
 *
 * Hapus berkas ini dan pemakaiannya di next.config.ts setelah pindah ke versi Next yang membawa React 19.3 atau lebih baru.
 */
const LAMA = `    case 5:
      resetHooksOnUnwind(next);
    default:
      unwindInterruptedWork(current, next),`;

const BARU = `    case 5:
      resetHooksOnUnwind(next);
      var fiber = next;
      fiber === hydrationParentFiber &&
        (isHydrating
          ? (popToNextHostParent(fiber),
            5 === fiber.tag &&
              null != fiber.stateNode &&
              (nextHydratableInstance = fiber.stateNode))
          : (popToNextHostParent(fiber), (isHydrating = !0)));
    default:
      unwindInterruptedWork(current, next),`;

module.exports = function perbaikiHidrasi(sumber) {
  const teks = sumber.replace(/\r\n/g, "\n");
  if (/resetHooksOnUnwind\(next\);\s*var fiber = next;/.test(teks)) return sumber;
  if (!teks.includes(LAMA)) {
    this.emitWarning(new Error("Kode React di Next sudah berubah, jadi tools/perbaiki-hidrasi.cjs tidak dipakai. Periksa apakah masih perlu."));
    return sumber;
  }
  return teks.replace(LAMA, () => BARU);
};
