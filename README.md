# Top Gun Cam - versi 2 (aset Sketchfab + timeline sesuai laporan)

Cara pasang: ekstrak ke folder project `topgun-cam` dan timpa file yang sama.
  npm install three lil-gui
  npm run dev          (buka http://localhost:5173)

Folder model: public/models/ (file .glb)
Frame referensi ada di zip terpisah (frame-referensi.zip). Jangan dimasukkan ke pengumpulan.

## Isi
- Timeline 0:00 - 1:57 (70 shot) di src/data/shots.js, urut sesuai laporan; shot berulang memakai template yang sama.
- Aset: jet_fighter (jet), military_man (1) (pilot duduk, dipose lewat tulang), meeting_room (ruang briefing),
  military_man (2) + soldier + woman (peserta briefing; yang berpose T sudah diturunkan lengannya).
- HUD 2D (TIME ON TARGET, peringatan 8.5 G, layar MFD), garis rute pada peta, ledakan debu di 1:53.
- Preset lighting 'indoor' untuk ruang rapat; golden, noon (0:35), dusk (0:49 - 1:04), dan tactical untuk peta.
- Rig: jet (kanopi, kemudi, roda), pilot (lengan IK, kepala), dan peserta briefing (panggul, dada, kepala).
  Lihat semuanya lewat panel > Jet > Tampilkan skeleton.

## Bukti rubrik di timeline
| Rubrik | Waktu |
|---|---|
| Zoom in/out | 0:06 - 0:10 (in), 0:33 - 0:35 (out), 0:35 - 0:42 (in), 0:52 - 0:56 (in lalu out), 1:53 (out); manual: Ctrl + scroll di fly cam |
| Pitch, yaw, roll | 0:52 - 0:56 dan 1:23 - 1:25 (roll 360°), 1:17 (pitch naik), 1:25 (pitch -90°) |
| Orbit 360° | 1:01 - 1:04, atau mode orbit (C) |
| Collision | 0:06 - 0:10, 1:01 - 1:04, 1:07 - 1:12 |
| Ambient, diffuse, specular | tombol M; tuas di 0:31 - 0:33 |
| Shadow | 0:06 - 0:10, 1:01 - 1:04, 1:25 |
| Transparency | kanopi 0:10 - 0:12, debu 1:07 - 1:12, 1:30, 1:53 |
| Lighting tema | tactical 0:03, noon 0:35, dusk 0:49 - 1:04, golden selebihnya |
| Environment | sky, fog, pantulan langit; awan 0:35 - 0:42 |
| Sinematografi | letterbox 2.39 ke 1.89 di 0:34, shake, DOF, bloom, grading, grain, motion blur |

## Hotkey
Space play/pause | , dan . = shot sebelumnya/berikutnya | panah kiri/kanan = 1 frame (Shift = 1 detik)
C mode kamera (directed/orbit/fly/free) | F toggle fly cam | P rekam pose (mode selain directed) | M komponen light (full/ambient/diffuse/specular)
Fly cam: klik dan seret mouse untuk melihat (Esc melepas mouse), WASD bergerak, R/V naik/turun, scroll mengubah kecepatan, Ctrl + scroll zoom, Shift mempercepat. Timeline/skenario tetap bergerak selama fly cam aktif.
T orbit auto-rotate | G rule of thirds | H sembunyikan semua kontrol (untuk merekam video) | O overlay referensi (muat frame lewat tombol "Referensi..." / drag & drop)

## Menghapus blob teks panjang
Jalankan `py .\slim.py .\path\to\file.txt` dari PowerShell di folder project. Skrip membuat file baru dengan awalan `slim_` di folder yang sama; file asli tidak diubah. Skrip mengganti setiap rangkaian 500 atau lebih karakter Base64-like dengan `<BLOB_REMOVED>`, jadi periksa hasilnya sebelum digunakan.

## Kalau tampilan terlalu terang/gelap
Panel kanan atas > Lighting > Kecerahan aset (jet/pilot/orang) dan Ruang rapat. Exposure ada di Environment.

## Kredit aset (isi sesuai halaman Sketchfab masing-masing)
jet_fighter: [kreator, link, lisensi]   army_man (tidak dipakai)   military_man (1) pilot: [..]
meeting_room: [..]   military_man (2): [..]   soldier: [..]   woman: [..]
