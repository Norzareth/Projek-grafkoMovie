# Top Gun Cam - versi 2 (aset Sketchfab + timeline sesuai laporan)

Cara pasang: ekstrak ke folder project `topgun-cam` dan timpa file yang sama.
  npm install three lil-gui
  npm run dev          (buka http://localhost:5173)

Folder model: public/models/ (file .glb)
Frame referensi ada di zip terpisah (frame-referensi.zip). Jangan dimasukkan ke pengumpulan.

## Isi
- Satu dunia, satu jalur terbang tanpa putus (tabel FLIGHT di src/world/world.js): potongan film hanya berganti kamera. Di mode orbit/fly (C / F) jet selalu ada dan terbang terus dari awal sampai akhir.
- Timeline 0:00 - 1:57 (82 shot) di src/data/shots.js; batas tiap shot diukur dari potongan asli video referensi.
- Terrain: `wind_river_canyon_wy_usa.glb`, model medan asli Wind River Canyon (Wyoming) dari Sketchfab. File tidak diubah; saat dimuat hanya diskalakan, digeser, diberi material Phong dengan rona hangat, dan dibagi per petak untuk culling (src/world/terrainMath.js, world.js). Panah utara dan batang skalanya disembunyikan.
- Daratan jauh di luar model adalah cerminan kasar dari model yang sama. Jalur jet, sungai, dan collision membaca tinggi tanah dari titik-titik model.
- Radar 3D tetap dibuat lewat kode (src/world/diorama.js).
- Aset: jet_fighter (jet), military_man (1) (pilot duduk, dipose lewat tulang), meeting_room (ruang briefing),
  military_man (2) + soldier + woman (peserta briefing; yang berpose T sudah diturunkan lengannya).
- HUD 2D (TIME ON TARGET, peringatan 8.0 - 9.0 G, layar bidik MFD satu gaya), radar 3D dengan rute, dua bom bawaan model jet lepas di 1:36 (bom lain pada model disembunyikan), ledakan di 1:53.
- Preset lighting 'indoor' untuk ruang rapat; golden, awan (0:35 - 0:42), dusk (0:49 - 1:04), tactical untuk layar HUD, dan radar untuk semua peta 3D.
- Rig: jet (kanopi, kemudi, roda), pilot (lengan IK, kepala), dan peserta briefing (panggul, pinggang, dada, leher, kepala).
  Lihat semuanya lewat panel > Jet > Tampilkan skeleton.

## Bukti rubrik di timeline
| Rubrik | Waktu |
|---|---|
| Zoom in/out | 0:22 - 0:24 (in, jet membesar di depan bukit), 0:35 - 0:42 (in), 0:06 - 0:08 (out, jet mengecil), 0:33 - 0:35 (out); manual: Ctrl + scroll di fly cam |
| Pitch, yaw, roll | 0:35 - 0:38 (satu putaran 360° menembus awan), 0:52 - 0:56 (miring kanan 85° lalu kiri 76°), 1:22 - 1:25 (berguling sampai terbalik), 1:25 (kamera tegak lurus dari atas, jet menukik terbalik), 1:39 (pitch ke atas mengikuti jet), 1:27 - 1:29 (berguling balik sampai tegak) |
| Orbit rotate | 0:58 - 1:01 (satu putaran 360°), dan mode orbit (C, lalu T untuk putar otomatis) |
| Collision | 0:43 (bounding box jet menyentuh lalu masuk gerbang radar: jet dan gerbang berubah hijau, timer mulai). Kamera film juga memakai collision dengan tanah; pada 1:11 kamera ditahan di atas tanah saat jet lewat di atasnya. Demo langsung: kamera manual (C / F) tertahan oleh tanah, gunung, jet, bangunan sasaran, dinding, meja, dan orang di ruang rapat |
| Ambient, diffuse, specular | tombol M memisahkan tiap komponen; specular paling jelas pada tuas dan sarung tangan 0:31 - 0:33 dan gunung radar 0:03, 0:42, 1:12, 1:20 |
| Shadow | ruang rapat 0:00 (meja, kursi, orang di lantai), 0:06 - 0:09 (bayangan jet di lereng), 0:47 (bayangan dinding lembah), 1:09 - 1:11 (bayangan jet di pasir) |
| Transparency | kanopi 0:10 - 0:12, awan (bidang bertekstur) 0:33 - 0:42, uap air 0:06 dan 1:01, debu 1:09 - 1:20, 1:30, 1:53 |
| Lighting tema | radar 0:03, 0:42, 1:05, 1:12, 1:20, 1:26, 1:40; awan 0:35 - 0:42, dusk 0:49 - 1:04, kokpit redup 0:31, 1:14, 1:31, 1:35, 1:37, 1:48, golden selebihnya |
| Environment | bola langit bertekstur, kabut (fog), pantulan langit pada kaca, jet, dan air; berganti menurut tema, awan 0:35 - 0:42 |
| Sinematografi | letterbox 2.39 ke 1.89 di 0:33, potongan shot, framing, zoom, dan shake kamera |

## Kaitan dengan materi kelas
| Materi | Dipakai di |
|---|---|
| Camera transformation (eye, look-at, up; FOV; pivot; tilt; orbit) | keyframe `pos`, `target`, `roll`, `fov` di src/data/shots.js; dihitung di src/core/cameraRig.js |
| Eye, look-at, sumbu UVN, dan proyeksi perspektif | layar bidik 1:32, 1:34, 1:49, 1:52 (src/main.js): eye = posisi jet, look-at = target, FOV tetap; target membesar saat jet mendekat, mengecil saat menjauh |
| Zoom lewat FOV: d = O / tan(FOV/2) | shot 0:06, 0:22, 0:33, 0:35; jarak kamera dari ukuran jet di layar: framed di src/data/shots.js |
| Shading: ambient + diffuse (L.N) + specular (R.V) | MeshPhongMaterial (medan, radar, jet, pilot) + AmbientLight + DirectionalLight (src/world/lighting.js, diorama.js, assets.js); tombol M memisahkan tiap komponen |
| Collision Box3: computeBoundingBox, applyMatrix4, intersectsBox, containsBox | gerbang radar 0:43 (src/world/diorama.js): menyentuh = jet hijau, seluruhnya di dalam = gerbang hijau. Kamera: CollisionSolver di src/core/cameraRig.js (Box3 untuk benda dan ruangan, bola untuk jet) |
| Hemisphere, directional, point light dan shadow map | src/world/lighting.js; bayangan antar-gunung dihitung sekali saat loading (`createTerrainShade` di src/world/terrainMath.js), shadow map dipakai untuk jet, bangunan, dan ruang rapat |
| Hierarki objek, GLTFLoader, AnimationMixer | src/world/assets.js, jetRig.js |
| BufferGeometry dan Line | rute, garis batas, dan ikon jet radar |

## Hotkey
Space play/pause | , dan . = shot sebelumnya/berikutnya | panah kiri/kanan = 1 frame (Shift = 1 detik)
C mode kamera (directed/orbit/fly/free) | F toggle fly cam | P rekam pose (mode selain directed) | M komponen light (full/ambient/diffuse/specular)
Fly cam: klik dan seret mouse untuk melihat (Esc melepas mouse), WASD bergerak, R/V naik/turun, scroll mengubah kecepatan, Ctrl + scroll zoom, Shift mempercepat. Timeline/skenario tetap bergerak selama fly cam aktif.
T orbit auto-rotate | G rule of thirds | H sembunyikan semua kontrol (untuk merekam video) | O overlay referensi (muat frame lewat tombol "Referensi..." / drag & drop)

## Menghapus blob teks panjang
Jalankan `py .\slim.py .\path\to\file.txt` dari PowerShell di folder project. Skrip membuat file baru dengan awalan `slim_` di folder yang sama; file asli tidak diubah. Skrip mengganti setiap rangkaian 500 atau lebih karakter Base64-like dengan `<BLOB_REMOVED>`, jadi periksa hasilnya sebelum digunakan.

## Kalau tampilan terlalu terang/gelap
Panel kanan atas > Lighting > Kecerahan aset (jet/pilot/orang) dan Ruang rapat. Exposure ada di Environment.

## Langit
`public/textures/sky_*.jpg` adalah gambar langit 360° yang dirender sekali dari contoh `Sky` milik Three.js, lalu dipasang sebagai tekstur `MeshBasicMaterial` di bagian dalam bola.

## Kredit aset (isi sesuai halaman Sketchfab masing-masing)
- Terrain: "Wind River Canyon, WY, USA" oleh Sara Carena, https://sketchfab.com/3d-models/wind-river-canyon-wy-usa-d83dd2a182c0407a91bb5da845067943, CC BY-NC-SA 4.0 (data elevasi ASTER GDEM V3, citra Esri World Imagery)
jet_fighter: [kreator, link, lisensi]   army_man (tidak dipakai)   military_man (1) pilot: [..]
meeting_room: [..]   military_man (2): [..]   soldier: "Military Man - Army Man Soldier" oleh TimeSquadStudios, https://sketchfab.com/3d-models/military-man-army-man-soldier-eb61c5c8ac4e42d08776fe0e405eaeba, CC BY 4.0 (helm disembunyikan)   woman: [..]
