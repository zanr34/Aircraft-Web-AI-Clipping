# AirCraft Web — Canva Pro / deployment pilot

Untuk hosting internet dengan akses terbatas, baca DEPLOY.md terlebih dahulu. Panduan di bawah ini menjelaskan mode lokal; batasan hosting berbeda.

# AirCraft Web Pro — Local Studio

Upgrade dari struktur AirCraft sebelumnya. Jalankan secara lokal, bukan dengan membuka studio.html langsung.

## Windows
1. Instal Python 3.10 atau lebih baru (pastikan dapat dijalankan dari terminal).
2. Instal FFmpeg dan FFprobe, pastikan keduanya ada dalam PATH. Cek `ffmpeg -version` dan `ffprobe -version`.
3. Ekstrak ZIP. Untuk fitur transkripsi AI, klik `install-ai.bat` atau jalankan `python -m pip install -r requirements-ai.txt`. Ini opsional; pertama kali Whisper digunakan, internet diperlukan untuk mengunduh model tiny multibahasa.
4. Klik `start.bat` atau jalankan `python server.py` dari folder proyek.
5. Buka http://127.0.0.1:8765 di browser (Chrome/Edge).

## Penggunaan
- Pilih video dari perangkat (batas 1 GB).
- Jalankan transkripsi Whisper (opsional) atau impor subtitle SRT; edit teks.
- Pilih panjang klip, klik Temukan highlight, pilih salah satu dari maksimal lima kandidat.
- Pilih preset caption dan rasio. Hook Lab mengambil pembuka dari transkrip; saran B-roll berbasis kata kunci. Tambahkan gambar milik sendiri untuk overlay B-roll dan atur waktu.
- Export MP4; tunggu proses render selesai lalu klik Unduh MP4.
- Hasil crop tengah, resolusi 720/1080, 30 fps, H.264 + AAC jika sumber punya audio. Maksimum 10 menit per ekspor.

## Batasan & privasi
Whisper adalah model AI lokal; fitur lainnya menggunakan analisis energi audio, kepadatan teks, kata kunci, ekstraksi kalimat, dan aturan preset. Viral Score bukan model prediksi virality. B-roll tidak menghasilkan atau mengunduh aset AI secara otomatis; pengguna memasukkan gambar. Timeline menampilkan rentang dan jalur, tidak mendukung drag-and-drop multi-klip, edit audio terpisah, atau keyframe. Tidak ada YouTube downloader, auto face tracking, akun, database cloud, atau layanan publik. Preview browser bisa berbeda sedikit dari hasil FFmpeg (font/crop). Server mendengarkan 127.0.0.1 saja; video dan hasil ada di workspace_data, hapus folder tersebut setelah server ditutup jika tidak diperlukan. Jangan deploy server ini langsung sebagai layanan internet tanpa autentikasi, batas sumber daya, isolasi dan pengamanan upload. Hosting statis saja tidak menjalankan backend Python/FFmpeg.

## Pengujian
Node syntax check, Python import, analisis sampel video sintetis dan rendering MP4 3 detik 720x1280 dengan caption dan B-roll berhasil di lingkungan pengembangan. Whisper belum diuji karena model tidak terpasang di lingkungan pengembangan. Pengujian lintas perangkat belum dilakukan.

## Redesign Canva — Cosmic Emerald UI System
Referensi desain: https://canva.link/8hyckrpuxpl6aib (6 halaman). Implementasi responsif landing, feature grid, dashboard sesi lokal, studio, dialog ekspor dan palet #070C16 / #101C29 / #10B981 / #75F2C0. Dashboard menampilkan proyek dan status sesi aktual, bukan angka contoh dari desain. Tidak ada akun atau antrean multi-proyek persisten. Mockup hero adalah ilustrasi; semua kontrol editor lama dipertahankan. Backend server.py tidak diubah.
