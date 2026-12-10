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

## Deadline demo (restricted free profile)
The root render.yaml Blueprint uses only a free Docker web service, generates a unique developer password, and enables AIRCRAFT_LITE. It keeps the editor restricted, disables local Whisper inference, and limits source to 25 MB / 45s / 720p, export to 15s / 480p. SRT import/manual captions and lightweight analysis/rendering remain available; free CPU and RAM may still be insufficient. No paid provider secrets are needed. Create the Blueprint through the Render dashboard using an eligible authorized account; inspect the generated password privately in Environment. Use Render's generated HTTPS URL and check /healthz. Do not post the password in the repository or public submissions. Test with synthetic media before giving a teacher an invite. Free hosting can sleep and its disk is ephemeral. No live deploy has been performed by adding this file.

Alternative public landing-only preview: in GitHub Settings > Pages choose GitHub Actions, then run 'Publish landing preview' manually. This preview explicitly points to local Studio instructions rather than pretending the backend works on Pages. It does not host Python or FFmpeg.

Update: GitHub Pages includes a functional browser-only Studio, with local file processing and MediaRecorder export; no backend AI. Public preview links remain within the website. The Pages workflow now runs on relevant main pushes and verifies export before publishing.

## Current public release
The public editor runs Whisper ONNX in-browser; real English and Indonesian inference and decoded audio/video export passed public acceptance run 48561302401. It is not a Python cloud backend. Railway deployment requires verification of the workspace's free/trial plan and a hard cost boundary before provisioning. Keep AIRCRAFT_HOSTED=1, AIRCRAFT_LITE=1, a unique secret password, an exact HTTPS origin, a single low-resource instance and sleeping enabled; keep developer and tester access restricted. Do not enable cloud AI keys, paid resources, persistent storage or public unauthenticated processing without explicit approval. The full server is not yet deployed or load-tested.

## Static hosting — Vercel and Netlify
Both hosts use `npm run build:hosting` and publish only `preview-dist`. Build uses pinned open-source browser runtime, GSAP/Vanta and an original synthetic WebM demo, and performs deterministic analysis tests and asset checks. A GitHub Pages CI run uses exactly the same build before browser acceptance. Import the existing main branch into Vercel (Other preset, Node 22) or Netlify (repository settings from netlify.toml) only with an eligible account, an approved free/noncommercial plan as applicable, and no added billing. Vercel Hobby is personal/noncommercial only; comply with service age/eligibility requirements. Netlify's free credit cap and large-asset CDN limitations may affect the ONNX runtime. No provider-specific domain exists until a real deployment succeeds. Check version.json, browser studio and actual Whisper/HD export after deployment. GitHub Pages remains the tested public fallback. The static release cannot run the persistent Python HTTP server, FFmpeg job queue, Ollama or 9Router. Do not configure a fake API or upload video to serverless functions. No secrets or Python source are in the publish directory.
