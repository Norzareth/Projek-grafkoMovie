# Top Gun Cam – starter

Salin isi folder ini ke dalam project Vite `topgun-cam` (timpa file yang sama).
Hapus file bawaan Vite yang tidak dipakai: `src/counter.js`, `src/javascript.svg`, `public/vite.svg` (opsional).

    npm install three
    npm run dev

## Hotkey
Space = play/pause · ←/→ = 1 frame (Shift = 1 detik) · 1–9 = loncat ke shot
F = free cam · P = rekam pose kamera (tersalin ke clipboard) · [ ] = FOV
O = overlay referensi on/off (muat gambar via tombol "Referensi…" atau drag & drop)

## Referensi
Folder `reference/` berisi frame dari video, satu tiap 2 detik (nama = detik di video, mis. `ref_0042s.jpg`).
Frame sebelum 0:34 berformat 2.39:1, setelahnya ±1.89:1. Muat ke overlay untuk mencocokkan framing.
Hanya untuk referensi lokal, jangan disertakan di hasil akhir/pengumpulan.
