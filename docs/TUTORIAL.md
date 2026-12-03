# Tutorial: memakai AI Design Studio

Panduan ini membawa Anda dari nol sampai desain pertama muncul di Figma. Waktu yang dibutuhkan sekitar 15 menit untuk pertama kali dan kurang dari 1 menit untuk pemakaian berikutnya.

> Dokumen ini diperbarui setiap kali ada perubahan pada plugin atau alur kerja. Lihat [CHANGELOG](../CHANGELOG.md) untuk riwayatnya.

## Daftar isi

1. [Persiapan](#1-persiapan)
2. [Pasang dan build](#2-pasang-dan-build)
3. [Pasang plugin di Figma](#3-pasang-plugin-di-figma)
4. [Hubungkan AI client](#4-hubungkan-ai-client)
5. [Pairing Figma dengan AI](#5-pairing-figma-dengan-ai)
6. [Membuat desain pertama](#6-membuat-desain-pertama)
7. [Menambahkan foto](#7-menambahkan-foto)
8. [Menambahkan referensi desain](#8-menambahkan-referensi-desain)
9. [Font](#9-font)
10. [Memperbarui setelah ada perubahan](#10-memperbarui-setelah-ada-perubahan)
11. [Masalah umum](#11-masalah-umum)

---

## 1. Persiapan

| Kebutuhan | Cek | Cara pasang |
| --- | --- | --- |
| Figma **Desktop** (bukan browser) | Buka aplikasinya | figma.com/downloads |
| Node.js 22.18 atau lebih baru | `node -v` | nodejs.org, atau `brew install node` |
| Claude Code atau Codex | — | Extension VS Code, atau CLI |
| ffmpeg (opsional, untuk foto) | `ffmpeg -version` | `brew install ffmpeg` |

Tidak perlu API key AI. Semua berjalan lokal di komputer Anda.

## 2. Pasang dan build

```sh
git clone https://github.com/AndikaPurnamaPutra/ai-design-studio.git
cd ai-design-studio
npm ci
npm test
```

Kalau semua tes lulus, lanjutkan ke langkah berikutnya.

## 3. Pasang plugin di Figma

1. **Buat ID plugin** (sekali saja). Di Figma, buka file desain apa pun, lalu pilih **Plugins → Development → New plugin… → Figma design → Custom UI**. Simpan, lalu buka `manifest.json` yang dibuat Figma dan salin nilai `id`.
2. **Build plugin** dengan ID tersebut:
   ```sh
   FIGMA_PLUGIN_ID='123456789' npm run build
   ```
   Perintah ini menghasilkan `dist/main.js`, `dist/ui.html` dan `dist/manifest.json`.
3. **Impor plugin:** pilih **Plugins → Development → Import plugin from manifest…**, lalu pilih `dist/manifest.json`.
4. **Jalankan plugin:** pilih **Plugins → Development → AI Design Studio — MCP Bridge**. Panel kecil dengan kolom kode pairing akan muncul.

## 4. Hubungkan AI client

Ganti `<repo>` dengan lokasi folder proyek, misalnya `/Users/nama/ai-design-studio`.

**Claude Code**

```sh
claude mcp add --transport stdio ai-design-studio -- "$(command -v node)" "<repo>/mcp/index.ts"
node scripts/sync-skill.mjs
```

Buka ulang Claude Code. Ketik `/mcp` untuk memastikan `ai-design-studio` aktif dengan 8 tool.

**Codex**: tambahkan ke `~/.codex/config.toml`:

```toml
[mcp_servers.ai-design-studio]
command = "/usr/local/bin/node"
args = ["<repo>/mcp/index.ts"]
tool_timeout_sec = 30
```

Lalu jalankan `node scripts/sync-skill.mjs` dan restart extension Codex.

## 5. Pairing Figma dengan AI

1. Di Figma, buka **halaman** tempat desain akan dibuat, lalu jalankan plugin.
2. Minta AI: *"cek connection status"*. AI akan memberi kode 32 karakter.
3. Tempel kode itu ke kolom **Approval code** di plugin. Plugin langsung tersambung saat kode lengkap ditempel, atau klik **Connect**.
4. Minta AI cek status lagi. Hasilnya harus `connected: true` dengan nama dokumen dan halaman Anda.

Cara membaca panel plugin:
- Plugin **tidak punya kolom ketik**. Semua permintaan desain diketik di chat Claude Code atau Codex. Plugin cukup dibiarkan terbuka sebagai jembatan.
- Alur tiga langkah di panel (**Tulis di Claude/Codex → AI bekerja → Hasil di canvas**) menunjukkan posisi Anda saat ini.
- Tombol **?** di kanan atas menjelaskan cara kerja dan menjawab pertanyaan umum.
- **Alur 1-2-3 menunjukkan keadaan saat ini:**
  - langkah 1 bertanda *Giliranmu* saat AI menunggu permintaan;
  - langkah 2 berputar dengan hitungan detik saat AI bekerja, di bawah banner oranye;
  - langkah 3 berubah hijau *Selesai!* saat desain sudah ada di canvas.

Penting:
- Kode berlaku **5 menit**. Kalau kedaluwarsa, minta kode baru.
- Sesi terkunci ke **satu halaman**. Kalau pindah halaman, sambungkan ulang.
- Setiap AI client punya kodenya sendiri.
- **Tidak perlu pairing ulang setelah restart:** setelah pairing pertama, plugin menyimpan token sambung ulang yang berlaku **12 jam**, hanya untuk dokumen dan halaman yang sama. Kalau AI client di-restart (misalnya **Reload Window**) atau bridge berganti versi, plugin menampilkan *Reconnecting…* lalu tersambung sendiri. Ini juga berlaku kalau plugin dibuka lagi di halaman yang sama.
- Agar plugin tetap ingat token dan frame setelah **ditutup lalu dibuka lagi**, plugin perlu dibuild dengan ID plugin dari Figma (`FIGMA_PLUGIN_ID`). Tanpa ID, sambung ulang otomatis hanya berjalan selama plugin tetap terbuka.
- Klik **Disconnect** di plugin untuk menghapus token itu. Setelahnya, Anda perlu kode baru lagi.

## 6. Membuat desain pertama

Di Claude Code:

```
/figma-design Hero website premium untuk studio arsitektur bernama ATELIER
```

Di Codex, gunakan `$figma-design` dengan brief yang sama.

AI akan menjalankan langkah-langkah berikut:
1. Mengambil prinsip dari referensi Anda (`get_design_references`).
2. Menulis **direction card**: konsep, tipografi, warna dan komposisi.
3. Mencari foto yang cocok di asset library (`search_assets`).
4. Mengecek font (`get_available_fonts`).
5. Membuat desain di Figma (`create_design`).
6. Mengekspor pratinjau dan menilai hasilnya, lalu merevisi sekali bila perlu.

Hasilnya berupa layer Figma asli: Auto Layout, teks yang bisa diedit, dan image fill yang bisa diganti. Frame baru selalu dibuat **di samping** desain yang sudah ada; karya Anda tidak ditimpa.

Tips brief yang baik: sebutkan nama brand, jenis bisnis, halaman yang diinginkan (hero, landing page atau section), dan nuansa. Opsional: warna, font, atau desain yang ingin dihindari.

## 7. Menambahkan foto

Foto adalah faktor terbesar yang membuat desain terasa profesional.

1. Unduh foto dari sumber berlisensi, misalnya Unsplash, Pexels atau Lummi, atau gunakan foto Anda sendiri.
2. Taruh foto di `asset-library/inbox/`.
3. Jalankan:
   ```sh
   node scripts/asset-library.mjs prepare   # rapikan nama, perkecil file > 4 MB, buat draft metadata
   node scripts/asset-library.mjs index
   node scripts/asset-library.mjs pending   # lihat apa yang masih perlu diisi
   ```
4. Buka `asset-library/metadata/<asset-id>.json` dan isi field berikut:
   - `subjects`, `mood`, `art`: apa yang ada di foto dan nuansanya.
   - `source.license`, misalnya "Unsplash License"; `source.author` (nama fotografer); dan `source.url`.
5. Jalankan `index` lagi. Foto yang punya subjek **dan** lisensi akan berstatus `ready` dan bisa dipakai AI.

Foto asli tidak pernah diubah atau diunggah. Folder `inbox/` dan `prepared/` tidak ikut masuk ke git.

### Membaca dan merevisi desain

- **Membaca canvas:** AI bisa melihat struktur frame di halaman yang disetujui (nama layer, ukuran, Auto Layout, warna, teks dan font). Ini termasuk desain yang Anda buat sendiri, supaya AI paham konteksnya. Membaca tidak mengubah apa pun.
- **Revisi kecil di tempat:** untuk desain yang dibuat AI **di sesi yang sama**, AI bisa mengganti teks, warna, opasitas, ukuran font, posisi, ukuran, nama layer, atau menghapus layer, tanpa membuat ulang seluruh frame. Contoh permintaan: *"ganti judulnya jadi …"*, *"buat tombolnya hitam"*.
- **Batasan:** layer buatan Anda sendiri hanya bisa dibaca, sampai Anda menyerahkannya: pilih frame paling atas (atau frame halaman, beserta section di dalamnya) lalu klik **Serahkan pilihan ke AI** di plugin. AI tidak bisa melakukan ini sendiri. Cara ini juga memulihkan halaman buatan AI yang sudah terlupa. Frame buatan AI tetap bisa diedit setelah restart atau sambung ulang, karena plugin mengingatnya per dokumen (maksimal 200 frame; halaman dan section di dalamnya selalu diingat lebih dulu daripada varian lepas, jadi halaman yang dibuat paling awal tidak terlupa walau sesudahnya ada ratusan varian). Kalau nama frame itu Anda ganti manual atau frame-nya dihapus, AI tidak lagi menganggapnya miliknya. Kalau satu perubahan gagal, semua perubahan dalam permintaan itu dibatalkan.

### Halaman dengan beberapa section

AI bisa membangun satu landing page section demi section, dan semuanya tetap berada dalam **satu frame halaman**.

- Section pertama (biasanya hero) dibuat seperti biasa.
- Section berikutnya ditambahkan dengan `appendTo` ke frame sebelumnya. Plugin membungkus hero dalam satu **page container** Auto Layout vertikal, lalu menaruh setiap section baru di bawahnya.
- **Menyisipkan di tengah halaman:** kalau `appendTo` menunjuk sebuah section, section baru ditaruh **tepat di bawah section itu**, misalnya di antara Leagues dan Footer. Kalau `appendTo` menunjuk halaman (`pageId`), section baru ditaruh di paling bawah.
- **Mengganti satu section:** minta misalnya *"buat ulang section Work"*. AI memakai `replace`, sehingga section baru menempati **posisi yang sama**, termasuk section di tengah halaman. Section lama baru dihapus setelah yang baru berhasil dibuat. Kalau gagal, tidak ada yang berubah.
- Cukup minta, misalnya: *"lanjutkan section Selected work di bawah hero tadi"*.
- Batasannya: section harus selebar halaman, dan hanya bisa ditambahkan ke frame yang dibuat **di sesi yang sama**. Frame lama tidak pernah disentuh. Kalau gagal, semuanya dikembalikan ke posisi semula.

### Ikon

AI bisa memakai **1.512 ikon Phosphor** (gratis, lisensi MIT) dalam 6 ketebalan: `thin`, `light`, `regular`, `bold`, `fill` dan `duotone`. Ikon dibuat sebagai vektor asli Figma dan warnanya mengikuti palet desain, jadi bisa diedit dan diganti warnanya.

- Cari nama ikon di phosphoricons.com, misalnya `crown-simple`, `arrow-right`, `gift` atau `t-shirt`. Anda bisa menyebut nama ikon di brief, atau membiarkan AI memilih.
- Kalau nama ikon salah, AI akan menerima saran nama yang mirip lalu memperbaikinya sendiri.

### Efek kaca dan gradien

Desain bisa memakai **efek kaca** (latar buram transparan, seperti chip di atas foto) dan **gradien** (misalnya bayangan gelap di bagian bawah foto, supaya teks putih terbaca). Keduanya menjadi efek dan fill asli Figma yang bisa diedit di panel Fill dan Effects. AI memakainya hanya di atas foto. Desain biasa tetap flat.

### Komponen asli Figma

Minta AI memakai komponen Figma, misalnya: *"buat daftar acara pakai komponen Figma"*. Hasilnya:

- Di samping desain muncul papan abu terang **"<nama desain> — Components"**. Setiap main component ada di kartunya sendiri, dengan nama komponen di atasnya dan latar yang sama dengan tempat komponen itu dipakai (krem, atau gelap untuk band gelap). Papan ini (misalnya "ATELIER v5 — Components") memang selalu ada selama desain memakai komponen asli, karena Figma butuh main component untuk setiap instance.
- Setiap baris di desain adalah **instance** dari main component itu, dengan teksnya sendiri, termasuk teks di komponen bertingkat (misalnya label kota di dalam baris acara).
- Kalau Anda mengubah main component (font, warna, jarak), semua baris ikut berubah.
- Satu halaman (page container) hanya punya **satu** frame Components. Section berikutnya menambahkan komponennya ke frame yang sama, dan komponen yang sama dipakai ulang. Frame ini jangan dihapus, karena instance-nya bergantung padanya.

### Layout guide (grid)

Setiap desain baru mendapat **layout grid** Figma, yaitu kolom merah transparan yang menunjukkan grid desain, misalnya 12 kolom dengan margin 40 px. Tekan **Ctrl+G** di Figma untuk menyalakan atau mematikannya.

Satu halaman memakai **satu grid yang sama di semua section**, supaya tepi isi sejajar dari hero sampai footer. AI memakai preset yang umum dipakai designer, dengan lebar kolom bilangan bulat, dan menjadikannya acuan posisi setiap elemen:

| Preset | Kolom / gutter / margin | Lebar kolom |
| --- | --- | --- |
| Desktop container 1200 (default) | 12 / 24 / 120 | 78 px |
| Desktop lebar (house style, sport) | 12 / 20 / 40 | 95 px |
| Desktop full bleed (UI tepi ke tepi) | 12 / 16 / 20 | 102 px |
| Tablet 768 | 8 / 16 / 32 | 74 px |
| Mobile 390 | 4 / 10 / 20 | 80 px |

Untuk desain yang sudah ada, minta misalnya *"tambahkan layout guide 12 kolom ke ATELIER"*, dan AI akan menambahkannya tanpa render ulang.

### Warna sebagai Figma Variables

Minta AI memakai variabel, misalnya: *"pakai variables dengan nama koleksi ATELIER"*. Warna palet desain akan menjadi **variabel warna** Figma (`color/ink`, `color/paper`, dan seterusnya) di panel **Local variables**, dan semua warna di desain terhubung ke variabel itu. Kalau Anda mengubah nilai variabel, seluruh desain ikut berubah.

- Section berikutnya dengan nama koleksi yang sama memakai variabel yang sama.
- Variabel yang sudah ada **tidak ditimpa**. Kalau warnanya berbeda, AI mendapat peringatan, dan nilai Anda tetap dipakai.

### Rotasi, garis tipis, dan komponen berulang

- **Rotasi:** layer bisa dimiringkan (misalnya stiker, label, atau foto yang ditumpuk miring). Layer berputar di titik tengahnya, jadi posisinya tidak bergeser. Di Figma nilainya terlihat di kolom rotasi seperti biasa.
- **Garis tipis transparan:** warna garis (stroke) bisa diberi opasitas sendiri, misalnya garis tepi kartu hitam 12%. Hasilnya garis halus yang tetap mengikuti warna palet.
- **Komponen berulang dengan teks berbeda:** daftar seperti jadwal acara atau kartu produk dibuat dari satu komponen, dan setiap baris bisa punya teks sendiri (tanggal, judul, harga). Sebelumnya semua baris berisi teks yang sama.

### Fondasi desain (token)

Setiap desain wajib memakai token yang sama, dan AI mengecek semua ukuran sebelum render. Nilai di luar skala dianggap bug.
- **Skala tipografi (1.25):** display 96, h1 64, h2 48, h3 32, h4 24, body-l 20, body 16, small 14, caption 12 (huruf kapital, minimum). Satu peran berarti satu ukuran di seluruh halaman.
- **Skala spacing (8-point):** 4 · 8 · 12 · 16 · 24 · 32 · 48 · 64 · 96 · 120. Tidak ada 6, 10, 14, 18 dan seterusnya. Padding kartu 24 atau 32, judul ke isi 48, section 120.
- **Radius:** 8 (input, slot), 16 (chip), 24 (kartu), penuh (pill, avatar).
- **Ukuran kontrol:** 40, 48 (default) atau 56; ikon 16, 20, 24, 32 (Phosphor, versi fill hanya untuk keadaan aktif).
- **State interaktif:** default, hover, pressed, focus, selected, disabled dan unavailable dirancang untuk tombol, chip, slot dan kartu. AI menyiapkan **board foundations dan states** di samping UI produk.
- **Jarak mengikuti kedekatan (proximity):** 4–8 di dalam satu elemen, 12–16 di dalam satu grup, 32–48 antar grup, dan 96–120 antar section. Link, legenda dan caption tetap dekat dengan grupnya (maksimal 32), tidak ditempel ke sudut yang jauh.
- **Foto dan konten menyatu:** foto dipilih berdasarkan layout. Foto harus punya area tenang (bayangan, langit, dinding atau warna polos) tempat teks diletakkan, warnanya selaras dengan palet brand, subjeknya satu, besar dan bercahaya tegas, dan di atas foto hero maksimal ada satu elemen UI.
- **Aset dari Lummi (lummi.ai):** gratis untuk komersial dan tanpa atribusi, tetapi syarat Lummi melarang pengunduhan otomatis. Masukkan gambarnya ke canvas lewat plugin Figma Lummi, lalu minta AI mengimpornya (lihat "Impor gambar dari canvas"), atau unduh sendiri ke `asset-library/inbox/`. File gambar tetap lokal dan tidak masuk git.
- **Teks di atas foto diukur, bukan ditebak:** AI mengukur kontras teks terhadap piksel foto di belakangnya (median dan 10% terburuk). Kalau kurang, AI berturut-turut memindahkan teks ke area foto yang tenang, mengganti crop atau foto, memakai weight Medium, atau menaruh teks di pill kaca. Pita gelap di tengah foto hanya dipakai sebagai upaya terakhir.
- **Navbar mengikuti konten:** tidak ada satu gaya navbar baku. AI memilih sesuai foto dan halaman: kapsul kaca mengambang yang membungkus logo, menu dan tombol (tanpa border), link transparan, bar solid, atau tab yang menggantung dari atas. Komposisi dijaga agar tidak terlalu ramai dan tidak terlalu sepi.
- **Gelap-terang tekstur ikut foto:** tekstur yang terang di samping foto aksi yang gelap terlihat murahan. Penyamaan warna berlaku untuk foto; gambar UI kecil (denah Court 03) tetap memakai satu permukaan asli yang gelap. Lapangan biru dengan pinggiran hijau (solid maupun bertekstur) ditolak, dan permukaan biru tunggal yang asli tetap dipakai.
- **Warna antar-foto harus nyambung:** setiap foto berikutnya, termasuk crop kecil di judul, mengulang 2–3 warna dominan foto hero (VOLLÉ: biru langit, hijau lapangan, kuning bola). Foto yang tidak punya satu pun warna itu (misalnya crop biru kobalt polos) membuat section terlihat acak, jadi AI membandingkan warnanya dulu sebelum memasang.
- **Daftar produk (lapangan, ruangan, kursi):** dipelajari dari hasil edit dua UI designer. Tanpa panel atau tile: tabel polos langsung di atas background (header, garis tipis, nomor besar, titik + status, baris sibuk berwarna slate). Baris yang dipilih terbuka menjadi satu blok navy berisi denah lapangan yang bersih di atas permukaan asli, kursi pemain di tempatnya, pill jam dan satu tombol Join lebar. Di sampingnya satu foto aksi close-up dengan satu chip status saja.
- **Tidak semua harus kotak:** AI mengelompokkan isi dengan jarak, perataan, garis tipis dan ukuran huruf, bukan membungkus semuanya dengan kartu bersudut membulat. Kartu hanya dipakai bila punya fungsi nyata (item yang bisa diklik, permukaan di atas foto).
- **Section paket harga (membership):** jangan memakai tiga kartu harga dengan checklist ala SaaS atau kartu anggota tiruan. Judulnya menyebut fakta harga per jam ("Members play for Rp 106k an hour"), tiap paket punya foto aksinya sendiri dengan warna hero, foto paket utama 120 px lebih tinggi, lalu nama, harga, satu baris dan aksi sejajar di bawah foto. Hanya paket utama yang memakai tombol.
- **Footer:** tanpa foto dan tenang. Dibuka dengan satu perangkat transisi (misalnya band marquee navy selebar halaman), lalu ajakan penutup (judul H2 dengan pil gambar, satu tombol penuh dan satu bergaris) di kiri dan dua kolom link di kolom 9–12. Di bawah garis tipis: baris info tiga kolom (kiri, tengah, kanan) dan baris legal tiga titik, semuanya 14 px huruf kapital. Ditutup dengan wordmark besar (sekitar 28 % lebar frame) yang terpotong tepi bawah, dengan dua label kecil di celahnya. Hiasan tidak boleh menutupi teks. Resepnya ada di modul `story`.
- **Section lanjutan bukan hero:** section setelah hero memakai judul seukuran H2 (sekitar 64 px) dan konten sebagai fokus, tanpa foto selebar halaman. Komposisinya bergantian dengan section sebelumnya (foto di kanan, lalu foto di kiri), perlakuan foto sama dalam satu halaman, dan jarak antara foto dan teks di sampingnya sekitar 80 px (satu gutter 20 px terlalu sempit, satu kolom kosong 135 px terlalu lebar).
- **Belajar dari edit desainer:** kalau UI designer mengedit frame, agen mempelajari dulu apa yang mereka buang sebelum membuat varian berikutnya.
- **Kalau variasi terus ditolak:** AI berhenti membuat variasi, menanyakan apa yang salah (aset, register, layout, keselarasan dengan hero) dan mengganti aset lebih dulu. Jawabanmu dibaca sebagai diagnosis, bukan brief baru: struktur yang kamu sukai dipertahankan dan dipoles satu variabel per variasi.
- **Sumber foto terbuka:** AI hanya mengunduh langsung dari API terbuka (Openverse dan Wikimedia Commons). Commons menyimpan foto Unsplash lama berlisensi CC0 dalam resolusi penuh (nama file "… (Unsplash).jpg"). AI tidak pernah mengakali proteksi bot sebuah situs.
- **Hero gaya sport:** satu foto subjek full-bleed, header dengan garis tipis, headline kecil, wordmark dari tepi ke tepi, dan satu anotasi produk yang ditempel pada subjek di foto. Hero tidak dibagi menjadi panel warna dan foto.
- **Daftar koreksi:** skill menyimpan nilai yang sering meleset beserta token penggantinya (misalnya teks 72 → 64, gap 10 → 8, tombol 42 → 48), hasil audit desain VOLLÉ.
- **Frame interaction states:** di samping halaman, AI membuat frame "<Brand> — Interaction states". Isinya alur utama langkah demi langkah (misalnya booking: hover dan focus, loading, berhasil), serta setiap elemen berulang dalam state default, hover, focus, selected dan unavailable. Ring focus harus kontras minimal 3:1 terhadap latarnya.
- **Ergonomi:** target sentuh minimal 44 pt (iOS) / 48 dp (Android), teks minimal 12 px dengan body 16 px, dan kontras teks WCAG AA 4.5:1. AI juga mengikuti pedoman Web, iOS HIG dan Material 3.

### House style

Kalau Anda tidak menentukan gaya, AI memakai **house style** miliknya sendiri, yang lahir dari ATELIER v5:
- satu kata serif italic di setiap headline;
- tipografi Regular besar dengan tracking rapat;
- kolom indeks bernomor (01, 02, …);
- foto sebagai plate dengan caption di bawahnya;
- garis tipis sebagai pengganti kartu;
- satu band gelap dan wordmark raksasa di akhir halaman;
- warna aksen yang sangat hemat.

Untuk brief olahraga, fitness, aplikasi konsumen atau produk, AI otomatis memakai gaya **sport**, yaitu sistem yang dipelajari dari referensi Granger:
- section berupa panel membulat dengan satu panel hitam sebagai puncak;
- headline dengan gambar kecil di dalamnya;
- tombol panah bulat;
- detail yang padat tapi bermakna.

Kalau mau gaya lain, sebutkan di brief, misalnya *"gaya swiss"* atau *"pakai font dan warna brand kami"*.

### Impor gambar dari canvas (misalnya dari plugin Lummi)

1. Di Figma, buka plugin **Lummi** (Plugins → Lummi), cari gambar, lalu masukkan ke halaman yang sudah terhubung.
2. Klik gambar itu sampai terseleksi. Pilih satu layer saja: gambarnya sendiri, bukan frame di luarnya.
3. Di Claude/Codex, ketik misalnya: *"impor gambar yang aku pilih, ini dari Lummi"*.
4. AI menyimpannya ke `asset-library/` lengkap dengan judul, sumber, lisensi dan subjek, lalu langsung bisa memakainya di desain. Gambar besar dikecilkan otomatis (≤ 4 MB, ≤ 4096 px). Kalau file aslinya lebih dari 10 MB (misalnya PNG 8K dari Lummi), plugin mengekspor layer itu sebagai JPEG berukuran maksimal 4096 px.

AI tidak bisa membaca gambar lain di file Anda: tool ini hanya mengambil layer yang sedang Anda pilih di halaman yang di-approve. File gambar tetap di komputer Anda dan tidak masuk git. Fitur ini butuh plugin versi terbaru: tutup dan buka ulang plugin, lalu jalankan Reload Window di VS Code.

## 8. Menambahkan referensi desain

1. Taruh screenshot website yang Anda sukai di `design-library/inbox/`. Folder ini privat dan tidak masuk git.
2. Minta AI menganalisis referensi baru. Hasil analisisnya tersimpan di `design-library/analysis/`.
3. Mulai saat itu, setiap brief akan memakai **prinsip** dari referensi tersebut. Tata letak, brand dan teksnya tidak pernah disalin.

## 9. Font

Figma hanya bisa memakai font yang terpasang di Mac Anda, ditambah Google Fonts yang sudah disediakan Figma.

- **Google Fonts** seperti Inter, Plus Jakarta Sans, Geist, Instrument Sans dan Manrope langsung bisa dipakai.
- **Fontshare** (gratis, contohnya Satoshi, Clash Display, General Sans, Switzer):
  1. Unduh dari fontshare.com.
  2. Salin file `.otf` ke `~/Library/Fonts`.
  3. **Tutup Figma sepenuhnya** (Cmd+Q), lalu buka lagi.

## 10. Memperbarui setelah ada perubahan

Setelah `git pull`, atau setelah AI mengubah kode:

```sh
npm ci            # jika package.json berubah
npm test
FIGMA_PLUGIN_ID='123456789' npm run build
node scripts/sync-skill.mjs
```

Lalu:
1. Restart AI client. Di VS Code: **Cmd+Shift+P → Developer: Reload Window**.
2. Plugin biasanya tersambung kembali sendiri (*Reconnecting…*). Pairing ulang dengan kode baru hanya perlu kalau token 12 jam sudah habis atau Anda menekan Disconnect. Kalau versi protokol naik, AI client yang baru otomatis menghentikan bridge lama milik Anda sendiri (identitasnya dicek dulu), jadi Anda tidak perlu menunggu atau menghentikan proses secara manual.
3. Lakukan pairing ulang (langkah 5).

Server MCP yang masih berjalan memakai kode lama sampai di-restart. Kalau tool baru tidak muncul, penyebabnya hampir selalu ini.

## 11. Masalah umum

| Gejala | Penyebab | Solusi |
| --- | --- | --- |
| Tool baru tidak muncul | Server MCP masih memakai kode lama | Reload Window (langkah 10) |
| `This MCP client is not approved` | Belum pairing, atau sesi lama terputus | Minta kode baru, lalu pairing |
| Kode pairing ditolak | Kode sudah lewat 5 menit | Minta kode baru |
| `Unknown icon` | Nama ikon salah | Pakai salah satu nama yang disarankan di pesan error |
| `BRIDGE_INCOMPATIBLE` | AI client lain masih menjalankan versi **lebih baru** (bridge lama sudah diganti otomatis), atau bridge tidak bisa diverifikasi | Restart semua AI client yang memakai ai-design-studio supaya versinya sama |
| `Unknown asset` | Foto belum di-index atau belum `ready` | `prepare`, `index`, lalu isi metadata |
| `changed since indexing` | File foto diubah setelah index | Jalankan `index` lagi |
| `Used Inter Regular for …` | Font tidak terpasang | Pasang font, lalu restart Figma |
| `BRIDGE_PORT_IN_USE` | Proses lain memakai port 3848 | `lsof -nP -iTCP:3848 -sTCP:LISTEN`, lalu restart client |
| Pratinjau gagal "outside the requested dimensions" | Ada layer yang keluar dari batas frame | Aktifkan `clip` pada frame, atau minta ekspor dengan `maxEdge` lebih kecil |

Log bridge tersimpan di `~/.ai-design-studio/bridge-3848.log`. Minta AI menjalankan `get_connection_status` dengan `details: true` untuk diagnosis.
