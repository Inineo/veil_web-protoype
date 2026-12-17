# Veil

Veil adalah prototipe landing page interaktif tentang kehadiran dan sesuatu yang samar. Sebuah tangan tampak di balik kaca buram, dengan embun dan tetesan air pada permukaannya. Pengunjung dapat menggerakkan tangan, menyentuh permukaan, dan menggulir halaman untuk menjelajahi penjelasan proyek.

## Screenshot

![Tampilan halaman utama Veil dengan siluet tangan di balik kaca berembun dan efek tetesan air](public/veil-screenshot.png)

## Pengalaman halaman

Halaman dimulai dengan judul Veil di atas latar kaca. Saat digulir, bagian penjelasan Stack, Fitur, dan Use Case muncul dalam alur halaman biasa, bergantian di sisi kiri dan kanan. Latar visual serta tangan tetap berada di viewport selama halaman bergerak.

Teks memakai hitam sebagai warna dasar. Salinan putih di atasnya menggunakan mask alpha dari siluet tangan, sehingga putih hanya terlihat pada bagian huruf yang tertutup tangan. Mask mengikuti ukuran, posisi, dan rotasi tangan.

## Interaksi

- **Gerakkan pointer:** tangan mengikuti posisi pointer dengan gerakan yang diperhalus.
- **Tekan atau sentuh:** tangan mendekati kaca dan siluet menjadi lebih jelas. Lepaskan untuk menjauh kembali.
- **Gulir:** halaman bergerak secara normal. Scroll juga membuat tangan mendekat sementara, lalu kembali menjauh setelah input berhenti.
- **Usap saat tangan dekat:** peta wipe pada canvas dibersihkan mengikuti siluet jari dan telapak. Area lengan memudar di pergelangan agar tidak membuat batas potong tegas.
- **Resize:** renderer dan peta wipe menyesuaikan ukuran viewport.

## Efek air

Efek air dirender di fragment shader Three.js:

- `dropLayer` membuat tetesan bergerak dengan jejak yang mengikuti jatuhnya air.
- `staticDrops` membuat butiran embun yang diam sejenak, bergerak, memudar, lalu muncul kembali di posisi lain.
- `rainStreaks` menambahkan garis hujan tipis yang bergerak pada kaca.
- Jejak usapan mengurangi embun secara bertahap; canvas wipe mengembun kembali perlahan setelah usapan.

## Stack teknologi

- **React** menyusun hero, bagian editorial, dan kredit halaman.
- **Vite** menyediakan server pengembangan dan proses build.
- **Three.js** membuat renderer WebGL, scene, tekstur canvas, serta uniform shader.
- **GLSL** menghitung siluet tangan, refraksi, tetesan, embun, dan jejak air per piksel.
- **GSAP** menghaluskan gerak tangan, kedekatan ke kaca, cahaya latar, dan flicker.
- **Tailwind CSS** menyediakan utilitas layout; aturan presentasi khusus berada di `src/App.css`.
- **Oxlint** digunakan untuk linting melalui skrip proyek.

## Struktur penting

```text
src/
  App.jsx                     Susunan halaman, konten, cahaya, dan interaksi scroll
  App.css                     Tipografi, layout hero, dan bagian editorial
  index.css                   Gaya dasar dan grain kaca
  components/
    FrostedHand3D.jsx         Scene Three.js, shader, tetesan, wipe, dan mask teks
  assets/
    hand_ref.png              Siluet referensi untuk tangan dan mask
```

## Use case

Veil dapat menjadi arah visual untuk landing page produk, portofolio kreatif, instalasi digital, atau cerita interaktif yang ingin membangun rasa ingin tahu sebelum mengungkap isinya. Pola interaksinya juga dapat digunakan sebagai studi untuk pengalaman web berbasis shader dan input pointer.

## Menjalankan proyek

Pastikan Node.js dan npm tersedia, lalu jalankan dari direktori proyek:

```bash
npm install
npm run dev
```

Vite akan menampilkan alamat lokal untuk membuka halaman.

Skrip lain yang tersedia:

```bash
npm run build    # membuat build produksi di dist/
npm run preview  # menjalankan preview dari hasil build
npm run lint     # menjalankan Oxlint
```
