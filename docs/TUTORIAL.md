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

1. Buka halaman [Releases](https://github.com/AndikaPurnamaPutra/ai-design-studio/releases/latest). Di bagian **Assets**, klik **Source code (zip)**.
2. Unzip, ganti nama foldernya menjadi `ai-design-studio`, lalu pindahkan ke tempat yang tetap, misalnya folder home. Jangan dipindah lagi nanti, karena server MCP didaftarkan dengan alamat folder ini (langkah 4).
3. Jalankan:

```sh
cd ~/ai-design-studio
npm ci
```

Rilis hanya berisi yang dibutuhkan untuk menjalankan plugin, server MCP dan skill. Tes, benchmark dan catatan pengembangan hanya ada di repositori, untuk pengembang.

## 3. Pasang plugin di Figma

1. **Pasang ID plugin** (sekali saja, lihat [di bawah](#pasang-id-plugin)). Tanpa ID, plugin lupa sambungan dan daftar frame setiap kali ditutup.
2. **Build plugin:** `npm run build` (sudah otomatis dijalankan oleh `npm run plugin-id`). Perintah ini menghasilkan `dist/main.js`, `dist/ui.html` dan `dist/manifest.json`.
3. **Impor plugin:** pilih **Plugins → Development → Import plugin from manifest…**, lalu pilih `dist/manifest.json`.
4. **Jalankan plugin:** pilih **Plugins → Development → AI Design Studio — MCP Bridge**. Panel kecil dengan kolom kode pairing akan muncul.

### Pasang ID plugin

Figma hanya mau menyimpan data plugin (token sambung ulang dan daftar frame milik AI) kalau plugin punya ID. Tanpa ID, setiap kali plugin ditutup semuanya hilang: Anda harus pairing ulang, dan frame lama tidak bisa diedit AI lagi. Panel plugin menampilkan peringatan kuning kalau ID belum terpasang.

1. Di Figma Desktop, buka file desain apa pun, lalu pilih **Plugins → Development → New plugin…**.
2. Pilih **Figma design**, beri nama bebas (misalnya `id-only`), lalu simpan ke folder mana saja.
3. Buka `manifest.json` di folder itu dan salin angka di `"id"` (misalnya `"1234567890123456789"`).
4. Di terminal, dari folder proyek ini:
   ```sh
   npm run plugin-id -- 1234567890123456789
   ```
   Perintah ini menyimpan ID ke file `.figma-plugin-id` (tidak ikut di-commit) dan langsung build ulang. Build berikutnya memakai ID itu otomatis.
5. Di Figma, buka **Plugins → Development → Manage plugins in development**, hapus plugin `id-only` (supaya ID-nya tidak bentrok), lalu impor ulang `dist/manifest.json` milik AI Design Studio.
6. Jalankan plugin. Peringatan kuning hilang, artinya plugin sudah bisa mengingat sesi.

Frame yang dibuat **sebelum** ID terpasang tidak lagi dikenali sebagai milik AI. Pilih frame itu di canvas, lalu klik **Serahkan pilihan ke AI** di panel plugin.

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
3. Tempel kode itu ke kolom kode di plugin. Tidak ada tombol yang perlu diklik: begitu kodenya lengkap (ditempel atau diketik), plugin menampilkan *Memeriksa kode…* lalu langsung tersambung. Kalau kode ditolak, pesan merah menjelaskan sebabnya dan kode lama sudah terpilih, jadi tempel saja kode baru.
4. Minta AI cek status lagi. Hasilnya harus `connected: true` dengan nama dokumen dan halaman Anda.

Cara membaca panel plugin:
- Plugin **tidak punya kolom ketik**. Semua permintaan desain diketik di chat Claude Code atau Codex. Plugin cukup dibiarkan terbuka sebagai jembatan.
- Panelnya tenang: satu kalimat di atas menjelaskan keadaan, lalu aktivitas AI sebagai linimasa. Mode gelap Figma ikut terpakai.
- **Kalimat di atas** menunjukkan keadaan saat ini:
  - titik hijau yang "bernapas" dan *Siap*, dengan chip nama halaman tempat hasil akan muncul;
  - nama tugas yang berkilau pelan **beserta frame yang dikerjakan AI**, hitungan detik dan garis progres tipis saat AI bekerja (misalnya *Merevisi layer di* `LADANG — Pricing`, atau *Menambah section di bawah* `Tutorial — 04`). Nama frame itu diambil dari perintah AI, bukan dari pilihanmu: kalau kamu mengklik frame lain sambil menunggu, AI tetap mengerjakan frame yang tertulis. Satu-satunya pengecualian adalah *Menyimpan gambar pilihanmu* (impor foto atau referensi): perintah ini memakai gambar yang terpilih, jadi panel memintamu membiarkannya tetap terpilih sampai selesai;
  - tanda centang dan *Desainmu sudah di canvas, terpilih* beberapa detik setelah desain baru selesai, atau *Perubahan sudah di canvas, di* `nama frame` setelah revisi.
- Setiap baris di **Aktivitas** juga menyebut frame yang dikerjakan.
- Di bawah kalimat *Siap*, satu baris kecil menyebut berapa frame yang boleh diedit AI dan sampai jam berapa plugin tersambung sendiri tanpa kode baru.
- **Aktivitas** adalah linimasa perintah terakhir dengan jamnya: titik hijau berhasil, merah gagal, hitam berdenyut sedang berjalan. Kalau satu perintah gagal, sebabnya ditulis di bawahnya dengan bahasa biasa, misalnya *Pilih tepat satu layer gambar di halaman ini*.
- **Contoh permintaan** muncul sebagai chip selama belum ada aktivitas; klik satu untuk menyalinnya.
- Di bagian bawah, panel menulis **Pilihanmu**, yaitu apa yang sedang kamu pilih di canvas: nama frame (paling banyak tiga, sisanya *+n lagi*). Ini hanya pilihanmu sendiri; AI **tidak** melihat atau mengerjakannya, dan panel menegaskan *AI baru melihatnya setelah kamu serahkan*. Kalau frame itu sudah pernah diserahkan, tertulis *Sudah diserahkan: AI bisa mengeditnya*. Kalau tidak bisa diserahkan, panel menulis sebabnya (misalnya *Pilih frame paling luar, bukan layer di dalamnya*). Tombol **Serahkan pilihan ke AI** hanya aktif kalau pilihannya bisa diserahkan. Setelah kamu klik tombol itu, panel menulis frame yang baru diserahkan (*`My hero` diserahkan ke AI*) dengan tautan **Urungkan**. Klik **Urungkan** kalau ternyata salah pilih frame: frame itu kembali hanya bisa dibaca AI. Tautan ini tetap ada selama satu menit, walau AI sedang menjalankan perintah, dan hilang lebih cepat kalau kamu menyerahkan frame lain. Semua frame yang pernah kamu serahkan di dokumen ini tampil di grup **Diserahkan ke AI**, masing-masing dengan tombol **×** untuk menariknya kembali kapan saja. Menarik kembali hanya membatalkan apa yang kamu serahkan; frame buatan AI tidak pernah masuk daftar ini dan tetap bisa diedit. Di sebelah tombol ada tautan **Putuskan sambungan**, yang meminta konfirmasi. Tombol **?** di kanan atas menjelaskan cara kerja dan menjawab pertanyaan umum.

Penting:
- Kode berlaku **5 menit**. Kalau kedaluwarsa, minta kode baru.
- Sesi terkunci ke **satu halaman**. Kalau pindah halaman, sambungkan ulang.
- Setiap AI client punya kodenya sendiri.
- **Tidak perlu pairing ulang setelah restart:** setelah pairing pertama, plugin menyimpan token sambung ulang yang berlaku **12 jam**, hanya untuk dokumen dan halaman yang sama. Kalau AI client di-restart (misalnya **Reload Window**) atau bridge berganti versi, plugin menampilkan *Reconnecting…* lalu tersambung sendiri. Ini juga berlaku kalau plugin dibuka lagi di halaman yang sama.
- Agar plugin tetap ingat token dan frame setelah **ditutup lalu dibuka lagi**, plugin perlu ID dari Figma (lihat [Pasang ID plugin](#pasang-id-plugin)). Tanpa ID, sambung ulang otomatis hanya berjalan selama plugin tetap terbuka.
- Kalau AI client mati atau sedang restart, plugin tetap terbuka dan menampilkan *Waiting for the AI client…*. Plugin terus mencoba (jedanya bertambah sampai 15 detik) selama token 12 jam masih berlaku, lalu tersambung sendiri begitu AI client hidup lagi.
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

Foto adalah faktor terbesar yang membuat desain terasa profesional. AI hanya bisa memakai foto yang sudah ada di library-nya. Ada dua cara memasukkan foto: lewat Figma (paling mudah, untuk satu atau dua foto) dan lewat folder (untuk banyak foto sekaligus).

### Cara cepat: impor dari Figma (sekitar 1 menit)

1. **Taruh foto di halaman Figma yang terhubung.** Seret dari Mac Anda, atau masukkan lewat plugin **Lummi** (Plugins → Lummi). Format PNG, JPEG atau GIF, dan hanya foto yang boleh Anda pakai: Unsplash, Pexels, Lummi atau foto sendiri.
2. **Pilih fotonya saja.** Klik layer gambarnya sendiri, bukan frame atau grup di luarnya.
3. **Minta AI mengimpornya.** Di Claude/Codex, ketik misalnya: *"Import the image I selected, it's from Unsplash"*. Sebutkan asal fotonya supaya AI mencatat lisensi yang benar.

AI menyimpan salinannya di `asset-library/` lengkap dengan judul, sumber, lisensi dan subjek, lalu langsung bisa memakainya di desain. Gambar besar dikecilkan otomatis (≤ 4 MB, ≤ 4096 px). Kalau file aslinya lebih dari 10 MB (misalnya PNG 8K dari Lummi), plugin mengekspor layer itu sebagai JPEG berukuran maksimal 4096 px.

AI tidak bisa membaca gambar lain di file Anda: tool ini hanya mengambil layer yang sedang Anda pilih di halaman yang di-approve. File gambar tetap di komputer Anda dan tidak masuk git.

Kalau gagal:
- `Select exactly one image layer on the approved page…`: klik satu foto saja, di halaman yang terhubung, lalu minta lagi.
- `The selected layer has no image fill…`: yang terpilih frame atau grup. Klik gambar di dalamnya.
- AI tidak punya tool impor: tutup dan buka ulang plugin, lalu jalankan Reload Window di VS Code.

### Banyak foto sekaligus: lewat folder (sekitar 10 menit)

1. **Taruh foto di folder inbox:** `asset-library/inbox/`. Hanya foto yang boleh Anda pakai. Setelah clone, library ini kosong: foto, metadata dan index milik tiap pengguna tetap di laptopnya sendiri dan tidak ikut ke git.
2. **Biarkan tool merapikannya.** Jalankan:
   ```sh
   node scripts/asset-library.mjs prepare
   node scripts/asset-library.mjs index
   node scripts/asset-library.mjs pending
   ```
   - `prepare` membuat salinan yang lebih kecil untuk Figma (≤ 4 MB) dan draft metadata. Foto asli tidak diubah.
   - `index` memberi setiap foto nama sendiri, yaitu ID-nya, misalnya `asset-0228fb6d8308`.
   - `pending` menampilkan foto yang deskripsinya belum lengkap.
3. **Deskripsikan setiap foto dengan beberapa kata.** Buka `asset-library/metadata/<asset-id>.json`; ganti `<asset-id>` dengan ID dari `pending`. Isi:
   - `subjects`, `category`, `mood`, `art`: apa yang ada di foto, kategorinya, nuansanya dan gaya pengambilannya.
   - `source.license`, misalnya "Unsplash License"; `source.author` (nama fotografer); dan `source.url`.

   AI memilih foto dari kata-kata ini, bukan dengan melihat fotonya.
4. **Jalankan `index` sekali lagi.** Foto yang punya subjek **dan** lisensi akan berstatus `ready` dan bisa dipakai AI.

Foto asli tidak pernah diubah atau diunggah. Folder `inbox/` dan `prepared/` tidak ikut masuk ke git.

### Membaca dan merevisi desain

- **Membaca canvas:** AI bisa melihat struktur frame di halaman yang disetujui (nama layer, ukuran, Auto Layout, warna, teks dan font). Ini termasuk desain yang Anda buat sendiri, supaya AI paham konteksnya. Membaca tidak mengubah apa pun.
- **Revisi kecil di tempat:** untuk desain yang dibuat AI **di sesi yang sama**, AI bisa mengganti teks, warna, opasitas, ukuran font, posisi, ukuran, nama layer, atau menghapus layer, tanpa membuat ulang seluruh frame. Sejak protokol bridge 12, AI juga bisa mengubah **jarak dan padding Auto Layout**, **perataan** (align dan justify), **urutan layer**, **radius sudut**, **garis tepi** (warna, tebal, posisi; tebal 0 menghapusnya) dan **warna ikon**. Contoh permintaan: *"ganti judulnya jadi …"*, *"buat tombolnya hitam"*, *"rapatkan jarak di pricing jadi 72"*, *"pindahkan kalender ke kiri"*, *"ikon WhatsApp-nya jadi hijau"*. Warna ikon hanya untuk ikon atau grup vektor; untuk frame yang berisi teks atau foto, AI memakai warna isi biasa. Kalau satu teks punya gaya campuran, misalnya judul dua baris dengan baris kedua abu-abu, gaya itu tetap per baris: baris pertama teks baru memakai gaya baris pertama lama, baris kedua memakai gaya baris kedua lama, dan seterusnya.
- **Batasan:** layer buatan Anda sendiri hanya bisa dibaca, sampai Anda menyerahkannya: pilih frame paling atas (atau frame halaman, beserta section di dalamnya; frame halaman adalah frame Auto Layout vertikal yang transparan, tanpa padding, dan semua isinya frame, sedangkan frame berwarna atau berpadding seperti hero dianggap satu desain dan bisa diganti utuh) lalu klik **Serahkan pilihan ke AI** di plugin. AI tidak bisa melakukan ini sendiri. Cara ini juga memulihkan halaman buatan AI yang sudah terlupa. Frame buatan AI tetap bisa diedit setelah restart atau sambung ulang, karena plugin mengingatnya per dokumen (maksimal 200 frame; halaman dan section di dalamnya selalu diingat lebih dulu daripada varian lepas, jadi halaman yang dibuat paling awal tidak terlupa walau sesudahnya ada ratusan varian). Kalau nama frame itu Anda ganti manual atau frame-nya dihapus, AI tidak lagi menganggapnya miliknya. Kalau satu perubahan gagal, semua perubahan dalam permintaan itu dibatalkan.

- **Blueprint tersimpan:** setiap desain atau section yang dibuat AI menyimpan blueprint (resep JSON) aslinya di layer itu sendiri, beserta catatan revisi kecil yang dilakukan AI sesudahnya (maksimal 100 revisi terakhir). Saat Anda meminta *"buat ulang section ini"*, AI membaca blueprint dan catatan itu dengan `get_blueprint`, jadi hasil baru berangkat dari kondisi terakhir, bukan dari ingatan percakapan. Perubahan yang Anda lakukan sendiri di Figma tidak tercatat; AI tetap membaca layer-nya dengan `inspect_design`. Section yang dibuat sebelum versi ini tidak punya blueprint tersimpan.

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

**Logo merek.** Selain Phosphor, tersedia **3.477 logo merek Simple Icons** (CC0) dengan ketebalan `brand`, misalnya `whatsapp`, `instagram` atau `shopee` (cari nama di simpleicons.org). Logo dibuat sebagai vektor asli satu warna, jadi warnanya bisa diatur dari palet. Ikonnya bebas dipakai, tetapi logonya tetap merek dagang: pakai hanya untuk menunjukkan integrasi yang nyata, dan ikuti panduan merek tersebut. Setelah memperbarui ke versi ini (protokol bridge 11), jalankan `npm install` dan `npm run build`, lalu **Developer: Reload Window**. Klien AI akan mengganti bridge lama dengan sendirinya. Setelah itu buka ulang plugin.

**Server ikon tambahan (opsional).** Tiga server MCP pihak ketiga membantu AI mencari ikon di luar Phosphor. Ketiganya butuh internet dan bukan bagian dari repo ini. AI memakainya sesuai kebutuhan:

| Server | Dipakai saat |
| --- | --- |
| **better-icons** (Iconify, sekitar 200 ribu ikon) | Butuh ikon berwarna atau ilustratif (Fluent Emoji, Noto, Streamline) atau logo merek resmi (koleksi `logos`) untuk hero atau fitur. |
| **universal-icons** (Material, Lucide, Heroicons, Phosphor, Tabler) | Ingin membandingkan satu ide ikon di beberapa set sekaligus. |
| **lucide-icons** | Kode produk memakai Lucide, jadi nama ikonnya harus sama persis. |

SVG dari server ini tidak pernah dimasukkan langsung ke desain. Ikon yang dipilih disimpan sebagai PNG di `asset-library/inbox`, lengkap dengan lisensi koleksinya (cek per koleksi, karena ada yang CC BY atau non-komersial). Setelah itu ikon dipakai sebagai aset gambar. Cara memasangnya di Claude Code (sekali per proyek):

```sh
claude mcp add better-icons -- npx -y better-icons@1.0.4
claude mcp add universal-icons -- npx -y mcp-universal-icons@1.1.0
claude mcp add lucide-icons -- npx -y lucide-icons-mcp@0.1.67 --stdio
```

Buka ulang Claude Code, lalu cek dengan `/mcp`. Ketiganya harus berstatus *Connected*.

### Efek kaca dan gradien

Desain bisa memakai **efek kaca** (latar buram transparan, seperti chip di atas foto) dan **gradien** (misalnya bayangan gelap di bagian bawah foto, supaya teks putih terbaca). Keduanya menjadi efek dan fill asli Figma yang bisa diedit di panel Fill dan Effects. AI memakainya hanya di atas foto. Desain biasa tetap flat.

**Bayangan (shadow):** tile ikon, kartu, dan catatan tempel bisa diberi satu atau dua bayangan jatuh (drop shadow): satu bayangan lembut yang lebar dan satu bayangan tipis yang rapat. Hasilnya muncul sebagai efek Drop shadow asli di panel Effects Figma, jadi bisa kamu ubah atau hapus sendiri.

### Komponen asli Figma

Minta AI memakai komponen Figma, misalnya: *"buat daftar acara pakai komponen Figma"*. Hasilnya:

- Di samping desain muncul papan abu terang **"<nama desain> — Components"**. Setiap main component ada di kartunya sendiri, dengan nama komponen di atasnya dan latar yang sama dengan tempat komponen itu dipakai (krem, atau gelap untuk band gelap). Papan ini (misalnya "ATELIER v5 — Components") memang selalu ada selama desain memakai komponen asli, karena Figma butuh main component untuk setiap instance.
- Setiap baris di desain adalah **instance** dari main component itu, dengan teksnya sendiri, termasuk teks di komponen bertingkat (misalnya label kota di dalam baris acara).
- Kalau Anda mengubah main component (font, warna, jarak), semua baris ikut berubah.
- Satu halaman (page container) hanya punya **satu** frame Components. Section berikutnya menambahkan komponennya ke frame yang sama, dan komponen yang sama dipakai ulang. Frame ini jangan dihapus, karena instance-nya bergantung padanya.

### Layout guide (grid)

Setiap desain baru mendapat **layout grid** Figma, yaitu kolom merah transparan yang menunjukkan grid desain, misalnya 12 kolom dengan margin 40 px. Tekan **Ctrl+G** di Figma untuk menyalakan atau mematikannya.

Satu halaman memakai **satu grid yang sama di semua section**, supaya tepi isi sejajar dari hero sampai footer. Jumlah kolom, gutter dan margin dipilih untuk setiap halaman sesuai konten dan hero-nya, dengan lebar kolom bilangan bulat. Tidak ada preset bawaan. Setiap blok harus mulai di awal kolom.

Untuk desain yang sudah ada, minta misalnya *"tambahkan layout guide 12 kolom ke ATELIER"*, dan AI akan menambahkannya tanpa render ulang.

### Warna sebagai Figma Variables

Minta AI memakai variabel, misalnya: *"pakai variables dengan nama koleksi ATELIER"*. Warna palet desain akan menjadi **variabel warna** Figma (`color/ink`, `color/paper`, dan seterusnya) di panel **Local variables**, dan semua warna di desain terhubung ke variabel itu. Kalau Anda mengubah nilai variabel, seluruh desain ikut berubah.

- Section berikutnya dengan nama koleksi yang sama memakai variabel yang sama.
- Variabel yang sudah ada **tidak ditimpa**. Kalau warnanya berbeda, AI mendapat peringatan, dan nilai Anda tetap dipakai.

### Rotasi, garis tipis, dan komponen berulang

- **Rotasi:** layer bisa dimiringkan (misalnya stiker, label, atau foto yang ditumpuk miring). Layer berputar di titik tengahnya, jadi posisinya tidak bergeser. Di Figma nilainya terlihat di kolom rotasi seperti biasa.
- **Garis tipis transparan:** warna garis (stroke) bisa diberi opasitas sendiri, misalnya garis tepi kartu hitam 12%. Hasilnya garis halus yang tetap mengikuti warna palet.
- **Komponen berulang dengan teks berbeda:** daftar seperti jadwal acara atau kartu produk dibuat dari satu komponen, dan setiap baris bisa punya teks sendiri (tanggal, judul, harga). Sebelumnya semua baris berisi teks yang sama.

### Cara AI mendesain (skill v2)

Pada 8 Desember 2026 skill `figma-design` disusun ulang dari awal. Skill lama tumbuh dari tambalan koreksi satu proyek (VOLLÉ, LENTUR, ATELIER) dan mulai mengajarkan layout, bukan cara berpikir. Skill lama disimpan di folder `archive/skill-v1/` di laptop pengembang untuk perbandingan. Folder itu tidak ikut di repositori dan tidak dimuat lagi.

Skill baru hanya berisi prinsip yang berlaku untuk brand apa pun:
- **Proses:** brief → membuka section referensi yang sesuai → 2–3 kerangka yang benar-benar berbeda → memilih satu dan menjelaskan alasannya → render → critique → review satu halaman penuh (untuk halaman dengan dua section atau lebih). Kamu hanya melihat hasil yang lolos critique.
- **Papan studi untuk pilihan selera:** kalau ada pilihan selera yang belum ditentukan brief (warna, pasangan huruf, kepadatan, suasana), AI tidak memberi daftar opsi dalam teks. AI membuat satu papan studi kecil di samping halaman, bernama "Study — <pertanyaan>", berisi dua sampai empat opsi berlabel yang memakai konten asli (misalnya judul dan tombol dalam setiap warna). AI menyebutkan rekomendasinya beserta alasannya, lalu Anda memilih sebelum section dibangun.
- **Review satu halaman penuh:** setiap kali sebuah section ditambah atau dibuat ulang, AI mengekspor pratinjau seluruh halaman dan memeriksanya sebagai satu kesatuan, tanpa menunggu diminta: latar gelap dan terang berselang-seling dengan minimal satu pita gelap; dua section yang bersebelahan tidak memakai kerangka atau arah belah yang sama; tidak ada device (jam, notifikasi, foto dengan kartu melayang, struk) yang dipakai dua kali; minimal satu blok memakai warna primer secara penuh; semua judul section memakai satu gaya; nama dan angka konsisten. Paling banyak tiga temuan diperbaiki langsung, dimulai dari yang terparah; sisanya disebutkan di laporan.
- **`foundations`:** skala tipe dari satu rasio, sekitar tiga ukuran teks plus display, spacing 8-point dan kedekatan (proximity), hierarki, aksesibilitas, serta state dan ikon untuk UI produk.
- **`colour`** (modul baru, 2026-12-09): semua aturan warna dipindahkan dari `foundations` ke modul sendiri, supaya kalimatnya bisa ditulis lengkap lagi dan masih ada ruang untuk pelajaran berikutnya. Isinya sama dengan tiga poin warna di bawah, ditambah satu pemeriksaan sebelum render: setiap warna di frame harus punya peran dan langkah skala; warna tanpa peran dibuang. Modul ini selalu dibaca.
- **`composition`:** grid dipilih per halaman, urutan section dari pertanyaan pengunjung, tidak membungkus semuanya dengan kartu, asimetri yang punya alasan, ritme, keseimbangan, satu signature per halaman, dan setiap brand mendapat kerangka sendiri.
- **`composition`** (tambahan): ikon pustaka yang generik di dalam tile hero terasa "AI". Pakai set ikon yang digarap rapi, satu gaya (misalnya 3D), dan lisensinya jelas, ditambah logo merek resmi. Chip kecil di UI tidak perlu ikon. *Diperbarui:* ikon tidak harus realistis. Gaya ikon dipilih sesuai kebutuhan: ikon garis atau ikon vektor solid (Phosphor, logo merek Simple Icons) cocok untuk UI yang bersih; set ikon 3D atau berwarna cocok untuk hero yang ceria atau ilustratif. Tidak semua ikon harus sama: pilih per desain dan per tempat. Ikon yang berdampingan sebaiknya sebahasa, tetapi satu halaman boleh mencampur, misalnya logo merek solid di chip dan ikon garis di tile.
- **`colour`, dulu `foundations`** (tambahan, warna): warna merek dipilih untuk kategori, audiens dan budaya pasarnya. Kenali warna yang lazim di kategori itu, lalu ikuti atau langgar dengan sengaja. Kecerahan dan saturasi ikut menentukan kesan. Warna tidak boleh jadi satu-satunya penanda: status selalu disertai kata atau ikon.
- **`colour`, dulu `foundations`** (tambahan, sistem warna): setiap peran warna (latar, permukaan, tinta, teks redup, garis, aksen) diambil dari satu skala tonal per hue, bukan kode hex yang dikarang. Netral mendominasi, warna primer untuk merek dan aksi, dan warna sekunder (hue dan skala sendiri, dekat dengan primer atau dilunakkan) menandai satu makna di skala komponen (kartu, chip, tanggal yang ditandai), bukan sebagai latar section, dan tidak sekecil titik yang tidak terlihat. Halaman satu hue saja harus jadi pilihan yang disengaja, bukan bawaan. Warna status (lunas, terlambat, error) punya keluarga sendiri, terpisah dari warna merek. Di latar gelap, permukaan dipisahkan dengan tone yang lebih terang, tidak hanya bayangan. Prinsip ini dipelajari dari skill `ux-color` milik Uxcel (lisensi MIT) dan ditulis ulang dengan kata-kata sendiri.
- **`colour`, dulu `foundations`** (tambahan, warna yang hidup): warna primer yang mengandung abu-abu (misalnya #17804A, saturasi 70%) terasa biasa dan halaman terasa mati. Pilih hue yang murni dan dalam seperti permata, yang tetap kuat untuk teks putih (misalnya emerald #00804B). Pasangkan dengan versi hampir hitam dari hue yang sama untuk latar gelap dan kilau terang untuk angka atau sorotan di atas latar gelap. Pakai warna primer secara penuh di satu atau dua blok (misalnya kartu CTA), bukan hanya di tombol. Saat menawarkan pilihan warna, tunjukkan papan perbandingan kecil (kartu terang, kartu warna merek, kartu gelap), bukan kode hex.
- **`foundations`** (tambahan): chip, badge dan tombol selebar labelnya. Chip tidak boleh melebar mengisi satu baris, dan setiap label berganti, wadahnya diukur ulang. Logo dan grup tombol juga *hug contents*. Tidak ada frame yang lebih lebar dari isinya. Untuk menaruh menu tepat di tengah, navbar memakai *space-between* dan menu diletakkan di tengah dengan constraint *center*, bukan dengan lebar tetap atau slot *fill* yang kosong.
- **`critique` dan `composition`** (tambahan, makna): tunjuk setiap elemen dan katakan artinya bagi orang asing. Kalau butuh penjelasan dari AI (jam tanpa keterangan, nomor indeks, panel yang tidak jelas hubungannya dengan teks), beri label atau buang. Setelah hero, halaman menjawab dulu "kenapa saya butuh ini" (situasi pembaca) sebelum "cara kerjanya".
- **`critique`** (tambahan, perataan): perataan teks mengikuti layout. Teks rata tengah hanya untuk satu kolom yang di tengah. Di layout kiri–kanan, setiap kolom rata ke tepi luarnya, supaya teks, garis tipis dan gambar berbagi satu garis. Detail menggantung di bawah judul, bukan di bawah nomor indeks.
- **`foundations`** (tambahan, skala heading): satu peran, satu ukuran di seluruh halaman. Semua heading section memakai style yang sama; hanya h1 di hero yang lebih besar, dan isi di dalam section (daftar langkah, judul kartu) tetap lebih kecil dari heading-nya.
- **`critique`** (tambahan, objek metafora): objek metafora seperti struk atau tiket memakai bahasa visual halaman: lurus, memakai huruf dan garis tipis halaman (bukan kartu terpisah), tanpa stempel, kemiringan atau tepi sobek, dan tidak pernah menjadi satu-satunya bukti di section-nya.
- **`critique`** (tambahan, kolom sama rata): kolom-kolom sama rata berisi ikon, judul dan teks terasa biasa seperti grid fitur generik. Variasikan skala dan beri setiap klaim satu potongan bukti konkret (angka besar, pesan, notifikasi).
- **`critique`** (tambahan, uji sekilas): dalam lima detik orang asing harus bisa menyebutkan apa yang ditawarkan sebuah section dan apa yang harus dilakukan. Frame statis menampilkan hasil, bukan kontrol yang harus dioperasikan: tulis harga tahunan, jangan disembunyikan di balik toggle.
- **`composition`** (tambahan, potongan UI): potongan produk digambar dari anatomi komponen aslinya, misalnya date-range picker dengan pita rentang serta tanda awal dan akhir, bukan grid kotak yang sama rata.
- **`composition`** (tambahan, satu perangkat per halaman): sebelum membuat section, catat "perangkat" yang sudah dipakai section lain (jam, notifikasi, foto dengan kartu melayang, struk). Section baru memakai perangkat lain, atau tidak sama sekali.
- **`composition`** (tambahan, keseimbangan dua sisi): pada layout kiri-kanan, sisi yang lebih pendek diletakkan di tengah sisi yang lebih tinggi. Kalau keduanya rata atas padahal tingginya beda, satu sisi terlihat naik dan sisi lain turun.
- **`critique`** (tambahan, opsi favorit): kalau pengguna lebih suka opsi yang paling tenang, kembangkan dengan memperjelas atau mengurangi. Tambahan data, gradasi, aksi kedua, bingkai perangkat atau ikon justru merusak opsi favorit.
- **`critique`** (tambahan, keterangan): keterangan (callout) harus menempel pada hal yang dijelaskannya, atau menjadi legenda di dalam komponen itu sendiri. Jangan biarkan melayang tanpa hubungan yang jelas.
- **`copy`:** copy ditulis sebelum layout, dengan bahasa pembaca. *Tambahan:* konsisten bukan berarti mengulang. Setiap section membawa informasi baru; angka yang sama tidak diulang dari section ke section.
  - Mulai dari momen pembaca, misalnya saat tutup toko.
  - Headline berisi satu janji, bukan daftar fitur.
  - Lede menghapus rasa sakit dulu, baru menjelaskan.
  - Pakai kata yang spesifik.
  - Tombol menyebut langkah pertama, dan di sebelahnya ada satu baris yang menjawab keraguan utama.
  - Nama dan angka harus cocok di seluruh desain.
  - Tulis tiga sudut headline dan pilih satu.
  - Klaim harus persis dan jujur.
  - Satu istilah untuk satu konsep: dua tombol dengan aksi yang sama memakai label yang sama.
  - Periksa makna kedua sebuah kata.
  - Tiga ide terakhir diambil dari skill copywriting boraoztunc/skills, lalu ditulis ulang dengan kata-kata sendiri, bukan disalin.
  - Klaim harus ada buktinya (angka, nama atau kutipan asli dari klien). Kalau belum ada, AI memberi placeholder yang ditandai lalu bertanya, dan tidak pernah mengarang pengguna, rating atau testimoni.
  - Pakai kata yang jelas, bukan idiom atau permainan kata, terutama untuk pembaca yang bahasanya bukan bahasa ibu.
  - Pangkas: satu blok satu pesan, tanpa kata pengisi, tanpa tanda seru kecuali dalam suara tokoh. Kalau teks harus menjelaskan antarmuka ("lihat panah"), yang diperbaiki layout-nya.
  - Uang, tanggal dan jam memakai satu format di semua tempat.
  - Saat menerjemahkan, tulis ulang untuk pembaca baru, bukan kata per kata. Sesuaikan format angka dan jam, sapaan (misalnya "Mbak"), dan apostrof tipografis (’). Ukur lagi lebar teksnya, karena label bisa memanjang dan tombol perlu dilebarkan.
- **`imagery`:** sumber foto yang sah, foto dan layout diputuskan bersama, teks di area tenang (kontras diukur), warna diambil dari foto hero, emosi lebih dulu daripada foto yang literal.
- **`imagery`** (tambahan, foto harus terbaca): foto yang terlalu kecil untuk menunjukkan subjeknya, misalnya pill foto di dalam heading, dibuang dan barisnya cukup tipografi. Kalau tetap dipakai, letakkan di samping kata yang digambarkannya dan buat setinggi huruf kapital, bukan setinggi satu baris, supaya ekor huruf (y, g, p) dari baris di atas tidak tertabrak.
- **`critique`** dan **`rubric`:** pengecekan otomatis, skor (ditandai sebagai penilaian AI sendiri), revisi di tempat, aturan bahwa versi desainer dikunci, dan elemen yang tetap tidak cocok setelah satu kali ganti aset dihapus (sisanya diseimbangkan ulang), bukan diganti lagi.

Tidak ada lagi file gaya (sport, editorial, luxury, …) maupun house style. Gaya sekarang diturunkan dari brief dan referensi. Koreksi darimu baru masuk ke skill kalau berlaku untuk brand lain. Koreksi yang khusus satu proyek dicatat di catatan proyek itu.

Pelajaran pertama dari latihan hero SaaS (Lunas):
- Kalau kamu memberi contoh section dan meminta yang serupa, AI mengikuti struktur, skala, penempatan dan kesederhanaannya dengan dekat. Yang diganti hanya isi dan brand.
- Kartu dan komponen harus jelas terpisah dari latarnya, dengan warna lebih terang atau lebih gelap ditambah bayangan.
- Di dalam komponen, padding dan jarak memakai satu set yang sama. Label rata kiri, nilai rata kanan.
- Maksimal tiga warna aksen. Masing-masing diulang di beberapa elemen dan punya satu arti, misalnya satu metode pembayaran.
- Potongan produk di sekitar hero berisi data realistis (nama, nominal, jam, status, total yang cocok), bukan ikon hiasan.
- Benda nyata seperti map atau catatan digambar dengan bentuk aslinya dalam satu warna, tanpa lapisan tambahan.
- Benda dari referensi hanya dipinjam kalau punya arti untuk produk ini. Map kosong dan checkbox diganti kartu "Belum bayar" dengan tombol pengingat WhatsApp, yang menjawab isi catatan tempel. Kartu itu ternyata bertabrakan dengan catatan, karena kertas berdampingan dengan UI padat dan bobot keduanya sama. Akhirnya kartu diganti tile lonceng 3D kecil dengan badge "2". Benda yang bersentuhan harus memakai bahasa visual yang sama, dan salah satunya jelas lebih kecil.

### Sumber foto

- **Aset dari Lummi (lummi.ai):** gratis untuk komersial dan tanpa atribusi, tetapi syarat Lummi melarang pengunduhan otomatis. Masukkan gambarnya ke canvas lewat plugin Figma Lummi, lalu minta AI mengimpornya (lihat "Cara cepat: impor dari Figma" di atas), atau unduh sendiri ke `asset-library/inbox/`. File gambar tetap lokal dan tidak masuk git.
- **Foto cut-out untuk judul di belakang subjek:** library sekarang punya versi cut-out (latar dihapus oleh UI designer) dari potret bukit LENTUR, `asset-dfcffe13ea81`, dengan framing yang sama persis dengan foto aslinya. Taruh foto asli, lalu judul, lalu cut-out di posisi yang sama, sehingga judul tampak berada di belakang kepala. Lisensinya mengikuti Lummi dan masih perlu dikonfirmasi.
- **Sumber foto terbuka:** AI hanya mengunduh langsung dari API terbuka (Openverse dan Wikimedia Commons). Commons menyimpan foto Unsplash lama berlisensi CC0 dalam resolusi penuh (nama file "… (Unsplash).jpg"). AI tidak pernah mengakali proteksi bot sebuah situs.

## 8. Menambahkan referensi desain

Referensi adalah screenshot website yang Anda sukai. AI mempelajari **prinsip**-nya (tipografi, komposisi, warna), tidak pernah menyalin tata letak, brand atau teksnya.

### Cara cepat: impor dari Figma (sekitar 2 menit)

1. **Taruh screenshot di halaman Figma yang terhubung.** Seret dari Mac Anda, atau tempel (Cmd+V). Format PNG, JPEG atau GIF.
2. **Pilih screenshot-nya saja.** Klik layer gambarnya sendiri, bukan frame atau grup di luarnya.
3. **Minta AI mengimpor dan menganalisisnya.** Di Claude/Codex, ketik misalnya: *"Import the screenshot I selected as a design reference and analyse it"*.

AI menyimpan salinannya di `design-library/inbox/` (privat, tidak masuk git) lewat tool `import_canvas_reference`, dengan nama file dari judul yang kamu sebut (misalnya `Granger homepage hero.png`), lalu menulis analisisnya di `design-library/analysis/`. Mulai saat itu, setiap brief memakai prinsip dari referensi tersebut. Screenshot yang sama yang diimpor dua kali tetap satu referensi.

Pesan error saat gagal sama dengan impor foto (lihat bagian 7).

### Banyak screenshot sekaligus: lewat folder

1. Taruh screenshot di `design-library/inbox/`.
2. Minta AI menganalisis referensi baru. AI menganalisisnya per lima gambar.

## 9. Font

Figma hanya bisa memakai font yang terpasang di Mac Anda, ditambah Google Fonts yang sudah disediakan Figma.

- **Google Fonts** seperti Inter, Plus Jakarta Sans, Geist, Instrument Sans dan Manrope langsung bisa dipakai.
- **Fontshare** (gratis, contohnya Satoshi, Clash Display, General Sans, Switzer):
  1. Unduh dari fontshare.com.
  2. Salin file `.otf` ke `~/Library/Fonts`.
  3. **Tutup Figma sepenuhnya** (Cmd+Q), lalu buka lagi.

## 10. Memperbarui setelah ada perubahan

Kalau ada rilis baru: unduh zip-nya dari halaman Releases dan unzip. Lalu salin isinya ke atas folder Anda. Foto, referensi dan ID plugin Anda tetap aman:

```sh
rsync -a ~/Downloads/ai-design-studio-<versi>/ ~/ai-design-studio/
```

Sesudah itu, atau setelah AI mengubah kode, minta AI di Claude/Codex, misalnya *"Update AI Design Studio: install, build and sync the skill"*. AI menjalankan perintah berikut di folder proyek. Anda juga bisa menjalankannya sendiri:

```sh
npm ci            # jika package.json berubah
npm run build     # memakai ID plugin yang tersimpan di .figma-plugin-id
node scripts/sync-skill.mjs
```

Lalu:
1. Restart AI client. Di VS Code: **Cmd+Shift+P → Developer: Reload Window**.
2. Tutup dan buka ulang plugin di Figma, supaya Figma menjalankan build yang baru.
3. Plugin biasanya tersambung kembali sendiri (*Reconnecting…*), tanpa kode baru. Pairing ulang (langkah 5) hanya perlu kalau token 12 jam sudah habis atau Anda menekan Disconnect. Kalau versi protokol naik, AI client yang baru otomatis menghentikan bridge lama milik Anda sendiri (identitasnya dicek dulu), jadi Anda tidak perlu menunggu atau menghentikan proses secara manual.

Server MCP yang masih berjalan memakai kode lama sampai di-restart. Kalau tool baru tidak muncul, penyebabnya hampir selalu ini.

### Bekerja di dua laptop (untuk pengembang)

Sebagian file tidak ikut repositori publik: memori Claude Code untuk proyek ini, foto beserta metadata dan index-nya, screenshot referensi, folder `archive/`, ID plugin, dan pengaturan Claude Code pribadi (`.claude/settings.local.json`, diabaikan git). Simpan semuanya di repositori GitHub **privat** bernama `ai-design-studio-private`, di samping folder proyek.

```sh
node scripts/private-sync.mjs save      # setelah bekerja: salin, commit, lalu push file pribadi
node scripts/private-sync.mjs restore   # di laptop lain: pull, lalu salin kembali ke tempatnya
node scripts/private-sync.mjs status    # lihat apa yang belum tersimpan
```

Di laptop baru: clone kedua repositori ke folder yang sama, jalankan `npm ci` di folder proyek, lalu `restore`. Skrip hanya menambah file atau mengganti dengan versi yang lebih baru, tidak pernah menghapus. File `.env` tidak pernah ikut disalin.

Supaya tersimpan otomatis setiap Claude Code selesai menjawab, tambahkan hook Stop di `.claude/settings.local.json`. File ini ikut tersimpan, jadi `restore` langsung memasangnya di laptop berikutnya; buka `/hooks` sekali atau restart Claude Code supaya aktif. Push hanya terjadi kalau ada perubahan.

```json
{ "hooks": { "Stop": [ { "hooks": [ { "type": "command", "async": true, "timeout": 60,
  "command": "cd \"$CLAUDE_PROJECT_DIR\" && node scripts/private-sync.mjs save >/dev/null 2>&1 || true" } ] } ] } }
```

## 11. Masalah umum

| Gejala | Penyebab | Solusi |
| --- | --- | --- |
| Plugin minta kode baru setiap dibuka, atau AI bilang frame lama `not owned` | Plugin belum punya ID, jadi Figma tidak menyimpan datanya | [Pasang ID plugin](#pasang-id-plugin), lalu serahkan frame lama ke AI lewat **Serahkan pilihan ke AI** |
| Plugin menampilkan *Waiting for the AI client…* | AI client tertutup atau sedang restart | Buka atau reload AI client; plugin tersambung sendiri |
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
