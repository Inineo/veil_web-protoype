# Veil

Veil adalah prototipe landing page interaktif tentang kehadiran dan sesuatu yang samar. Pengunjung melihat siluet tangan di balik kaca berembun, tetesan air bergerak di permukaan, dan teks yang berubah putih hanya pada bagian yang tertutup siluet.

## Stack

- React untuk antarmuka.
- Vite untuk server pengembangan dan build.
- Three.js dan GLSL untuk shader kaca, siluet tangan, serta efek air.
- GSAP untuk gerakan cahaya dan respons antarmuka.

## Fitur

- Siluet tangan bergerak mengikuti pointer dan merespons sentuhan serta scroll.
- Tetesan dan embun air dengan beberapa pola gerak.
- Usapan pada jari dan telapak membuka tampilan kaca secara bertahap.
- Teks hitam memiliki lapisan putih yang dimask mengikuti alpha siluet tangan.
- Bagian Stack, Fitur, dan Use Case disusun dalam alur scroll.

## Use case

Veil dapat menjadi konsep visual untuk landing page produk, portofolio kreatif, instalasi digital, atau cerita interaktif yang ingin membangun rasa ingin tahu melalui interaksi.

## Menjalankan proyek

Pastikan Node.js dan npm tersedia, lalu jalankan:

```bash
npm install
npm run dev
```

Perintah lain:

```bash
npm run build
npm run lint
```
