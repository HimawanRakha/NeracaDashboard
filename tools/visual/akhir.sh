#!/usr/bin/env bash
# Render akhir semua gambar situs. Satu proses per adegan supaya memori GPU selalu dibebaskan.
cd "$(dirname "$0")"
for s in stok resi truk baki rute kota warna; do node render.mjs $s --spp 80 --dir out/final 2>&1 | grep -v 404 | cut -c1-300; done
node render.mjs heroHp --spp 90 --flat --dir out/final 2>&1 | grep -v 404 | cut -c1-300
node render.mjs hero --spp 110 --flat --dir out/final 2>&1 | grep -v 404 | cut -c1-300
echo SELESAI
