# Top Gun Cam - versi 2 (aset Sketchfab + timeline sesuai laporan)

Cara pasang: ekstrak ke folder project `topgun-cam` dan timpa file yang sama.
  npm install three lil-gui
  npm run dev          (buka http://localhost:5173)

Folder baru: public/models/ (6 file .glb yang sudah disiapkan, +/- 28 MB)
Frame referensi ada di zip terpisah (frame-referensi.zip). Jangan dimasukkan ke pengumpulan.

## Isi
- Timeline 0:00 - 1:57 (66 shot) di src/data/shots.js, urut sesuai laporan; shot berulang memakai template yang sama.
- Aset: jet_fighter (jet), military_man (1) (pilot duduk, dipose lewat tulang), meeting_room (ruang briefing),
  military_man (2) + soldier + woman (peserta briefing; yang berpose T sudah diturunkan lengannya).
- HUD 2D (TIME ON TARGET, peringatan 8.5 G, layar MFD), garis rute pada peta, ledakan debu di 1:53.
- Preset lighting baru 'indoor' untuk ruang rapat.

## Hotkey
Space play/pause | , dan . = shot sebelumnya/berikutnya | panah kiri/kanan = 1 frame (Shift = 1 detik)
C mode kamera (directed/orbit/fly) | F free cam + P rekam pose | M komponen light (full/ambient/diffuse/specular)
T orbit auto-rotate | G rule of thirds | V buka/tutup kanopi jet | O overlay referensi (muat frame lewat tombol "Referensi..." / drag & drop)

## Kalau tampilan terlalu terang/gelap
Panel kanan atas > Lighting > Kecerahan aset (jet/pilot/orang) dan Ruang rapat. Exposure ada di Environment.

## Kredit aset (isi sesuai halaman Sketchfab masing-masing)
jet_fighter: [kreator, link, lisensi]   army_man (tidak dipakai)   military_man (1) pilot: [..]
meeting_room: [..]   military_man (2): [..]   soldier: [..]   woman: [..]
