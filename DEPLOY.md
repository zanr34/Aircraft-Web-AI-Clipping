# AirCraft deployment — restricted beta

Render Web Service (Docker), repo main. Gunakan HTTPS dan jangan publikasi Studio sebagai layanan umum sebelum pengujian keamanan dan beban. Landing dapat diakses publik; Studio membutuhkan username/password. Jangan membagikan password ke publik.

1. Pastikan tes README lulus dan Docker build berhasil.
2. Buat Web Service Docker dari GitHub repository. Gunakan akun hosting yang sah; cek biaya dan minta persetujuan orang tua/wali jika diperlukan.
3. Set AIRCRAFT_PASSWORD (password unik minimal 16 karakter) melalui Environment, bukan GitHub. AIRCRAFT_USERNAME opsional (default aircraft). PORT dan RENDER_EXTERNAL_URL dapat disediakan Render. Untuk domain sendiri set AIRCRAFT_PUBLIC_ORIGIN ke origin HTTPS tepat tanpa slash akhir.
4. Health check: /healthz. Gunakan kapasitas RAM yang cukup; sekitar 2 GB minimum sebagai titik awal pengujian Whisper CPU, 4 GB lebih leluasa. Tidak ada jaminan tier gratis cukup.
5. Deploy dan verifikasi HTTPS, landing, akses Studio, upload video sintetis 15–30 detik, transkripsi, analisis, B-roll, render, download, penghapusan sesi, serta penolakan akses antar browser.
6. Jika tes gagal, jangan perluas akses; periksa build/runtime log.

Batas pilot: 100 MB upload video, 10 MB gambar B-roll, sumber 120 detik, ekspor 60 detik, satu operasi pemrosesan bersamaan, sekitar dua jam retensi sesi. Cookie ditandatangani, HttpOnly, Secure, SameSite Strict; media terpisah berdasarkan sesi. Restart membatalkan sesi. Folder kerja bersifat sementara. Jangan unggah media sensitif.

Akun penguji undangan dapat dibuat/dicabut dari panel developer (maksimum 20 akun); tidak ada registrasi terbuka. Database akun SQLite bersifat sementara tanpa disk persisten. Antrean SQLite terbatas dengan worker thread tunggal kini tersedia, pekerjaan terputus ditandai gagal saat restart. AIRCRAFT_DATA_DIR opsional untuk direktori mount yang dapat ditulis. Belum tersedia worker terdistribusi, rate limiting menyeluruh, database proyek, cloud storage, monitoring dan isolasi worker yang diperlukan untuk akses publik. Perlu tes beban, review keamanan, dan kebijakan privasi sebelum membuka akses umum. Jangan menonaktifkan autentikasi. Tidak ada URL deployment yang diasumsikan.

## Local LLM optional
Ollama and 9Router are separate runtime services, not installed by this Dockerfile. Keep both private, disable cloud features/fallback, and configure only self-hosted Ollama. Use direct Ollama mode first. See README and .env.example; no cloud inference is necessary. A host running only this Dockerfile continues to work without LLM. Provision and test separate resources before enabling it; do not expose private model services publicly.

## Workstation package
For a local developer test, use compose.yaml and start-local-ai.bat (README). This is a loopback-only stack, not a public hosting configuration. Direct Ollama is included; the 9Router adapter is optional and its runtime is not bundled. Public hosting requires separate reviewed infrastructure and valid account access.
