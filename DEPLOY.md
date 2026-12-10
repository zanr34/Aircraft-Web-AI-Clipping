# AirCraft Web — Pilot online (akses terbatas)

Paket ini mempertahankan desain Canva dan fitur lokal, dengan konfigurasi Docker untuk hosting frontend dan backend pada domain yang sama. Bukan layanan produksi umum.

## Render (manual, tanpa plugin)
1. Buat repositori GitHub baru (sebaiknya private) dan unggah isi folder hasil ekstrak, termasuk Dockerfile. Jangan unggah video pribadi, folder workspace_data, .env, atau password.
2. Masuk Render, New > Web Service > hubungkan repositori. Pilih runtime Docker.
3. Untuk Whisper CPU dan FFmpeg gunakan instance yang punya minimal sekitar 2 GB RAM; 4 GB lebih nyaman. Cek biaya dan minta persetujuan orang tua/wali sebelum memilih paket berbayar. Free 512 MB bukan target pengujian Whisper.
4. Pada Environment, isi AIRCRAFT_PASSWORD dengan password kuat minimal 16 karakter. AIRCRAFT_USERNAME opsional (default aircraft). AIRCRAFT_HOSTED sudah aktif pada Dockerfile. Render menyediakan PORT dan RENDER_EXTERNAL_URL; jika menggunakan domain sendiri, set AIRCRAFT_PUBLIC_ORIGIN ke origin HTTPS tepat (tanpa slash akhir).
5. Health Check Path: /healthz. Deploy. Setelah status Live, salin URL HTTPS aktual yang diberikan Render.
6. Buka URL dari HP. Landing page terbuka; Studio meminta username/password. Bagikan akses hanya pada penguji tepercaya.
7. Uji video pendek (15–30 detik), transkripsi Whisper, analisis highlight, preset, B-roll, ekspor MP4, unduh, dan putar hasil. Unduhan model pertama perlu internet dan waktu. Jika layanan gagal, cek Deploy Logs dan Runtime Logs.

## Batasan pilot
- Password bersama, hanya satu operator aktif; bukan autentikasi multi-akun. Jangan gunakan untuk video sensitif atau membagikan password secara publik.
- Upload 100 MB, sumber maksimal 120 detik, ekspor maksimal 60 detik; satu operasi pemrosesan pada satu waktu. Folder kerja sementara dibersihkan saat permintaan POST berikutnya setelah sekitar 2 jam, atau hilang saat redeploy. Unduh segera.
- Belum ada antrean persisten, database proyek, isolasi multi-user, kuota per pengguna, rate limiting login, pemeriksaan keamanan menyeluruh atau worker terpisah. Untuk produksi publik perlu komponen tersebut, pengujian beban, kebijakan privasi, serta penanganan hak cipta. Jangan menonaktifkan login untuk membuka editor kepada publik.
- Whisper transkripsi sungguhan, tetapi model perlu diunduh. Viral Score, Hook Lab dan B-roll suggestion masih heuristik; B-roll memakai aset pengguna. Timeline bukan editor multitrack penuh.
- Versi lokal masih dapat dijalankan via start.bat setelah FFmpeg dan Python tersedia. Di mode lokal batas upload 1 GB, ekspor 10 menit.
- Docker/Render deployment serta model Whisper belum diverifikasi langsung. Tidak ada domain yang sudah diterbitkan oleh pembuat paket.

Dokumentasi: https://render.com/docs/docker dan https://render.com/docs/web-services.
