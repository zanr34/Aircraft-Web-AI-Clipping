# AirCraft Web — Studio Beta

AirCraft adalah editor klip pendek berbasis HTML/CSS/JavaScript, Python, FFmpeg dan faster-whisper.

## Jalankan lokal
Instal Python 3.10+ dan FFmpeg/FFprobe dalam PATH. Di Windows gunakan install-ai.bat (opsional untuk Whisper) kemudian start.bat. Atau jalankan:
```
python -m pip install -r requirements-ai.txt
python server.py
```
Buka http://127.0.0.1:8765. Mode lokal: maksimum upload 1 GB, sumber 60 menit, ekspor 10 menit. Format video MP4/MOV/WebM/MKV/AVI; gambar B-roll PNG/JPEG/WebP maksimum 10 MB.

## Fitur
Upload, preview, trimming, kandidat highlight, transkripsi Whisper, impor/ekspor SRT, caption yang dapat diedit, saran hook dan B-roll, tiga preset caption, overlay gambar, ekspor MP4 720p/1080p, serta timeline rentang. Viral Score, hook, clipping, saran visual dan template masih menggunakan heuristik, bukan model prediksi viral atau generative AI. Timeline belum drag-and-drop multitrack.

## Hosting
Lihat DEPLOY.md. Hosting masih pilot terbatas dengan HTTP Basic authentication dan cookie sesi browser yang ditandatangani. Sesi browser terisolasi untuk media/hasil render. Akun penguji individual berbasis undangan tersedia melalui panel developer, dengan hash password PBKDF2 dan SQLite. Belum ada database proyek, object storage, worker terpisah, atau autentikasi publik. Database akun tersimpan dalam workspace_data dan dapat hilang saat redeploy tanpa persistent disk. Jangan buka editor tanpa akses terbatas. Pengguna dapat menghapus seluruh media sesi dari editor; pada mode hosted data juga mengikuti retensi sekitar dua jam dan dibersihkan saat POST berikutnya. Restart server membatalkan cookie lama.

## Testing
```
python -m py_compile server.py
node --check js/studio.js
python -m unittest discover -s tests -v
docker build -t aircraft-beta .
```
Tes mencakup validasi subtitle, kepemilikan media, aset, autentikasi, batas origin, analisis, render sintetis, pengunduhan privat dan penghapusan sesi. Whisper model dan browser nyata tetap perlu diuji terpisah. Jangan mengklaim tes lulus sebelum menjalankannya.

## Fitur beta tambahan
Paket AI menambahkan OpenCV headless untuk deteksi wajah frontal pada sampel klip dan crop statis, bukan tracking dinamis. Reduksi noise memakai filter FFmpeg; trim hening hanya awal/akhir dan dapat ditinjau sebelum ekspor. Preview crop merupakan perkiraan hasil render. Tidak ada pengenalan identitas wajah. Model Whisper tetap perlu diunduh dan diuji.

## Render queue & project files
Studio queues exports in SQLite and polls the owner-scoped job endpoint. A single in-process worker uses the existing processing semaphore; max three active jobs per session, ten total. Interrupted jobs are marked failed at startup, not resumed. JSON project settings can be saved and reopened after uploading the same source filename; source media and B-roll are not embedded. Optional AIRCRAFT_DATA_DIR points to a writable persistent mount, but browser media still expires and cookies are invalidated on restart. This is not distributed cloud storage.

## Optional provider integrations
Developer-only, explicit consent for each request. Set AIRCRAFT_YOUTUBE_KEY for YouTube Data API metadata (not media downloading). Set AIRCRAFT_OPENAI_KEY and AIRCRAFT_TEXT_MODEL / AIRCRAFT_IMAGE_MODEL to enable qualitative transcript review and generated B-roll image respectively. No API is active without these variables. Daily local SQLite caps: 20 metadata, 5 text, 2 image requests; failed requests count. Provider billing and eligibility apply; use authorized accounts and do not send personal information. External API calls require live validation. See .env.example for variable names; set actual values in host secrets, not Git. AI feedback is qualitative, not a validated viral forecast.

## Dynamic crop & batch export
Optional dynamic crop interpolates positions from up to 30 sampled face detections in a clip; falls back to static/center crop if none. It does not identify faces, reliably track individual speakers, or guarantee framing. Batch export renders up to three ranked candidates sequentially, using subtitles, aspect ratio, template and audio settings (not manual caption/B-roll). Preview is approximate.

## Local Intelligence (no cloud API keys)
The studio includes local transcript review (extractive keywords, hook candidates and estimated pace), OpenCV scene-change analysis and PNG B-roll graphic presets. It uses no external inference requests, and does not claim generative AI or validated virality prediction. OpenCV and NumPy are already in requirements-ai.txt. Cloud integrations remain optional and inactive without their credentials. Gemini API terms exclude applications likely to be accessed by under-18s; Groq and OpenRouter account/service eligibility is 18+. Do not bypass provider age or usage limits. No adapters for these providers are enabled or added to this school beta.


## Optional local LLM: Ollama and 9Router
AirCraft supports a server-side OpenAI-compatible local chat adapter. It is OFF by default. Use direct Ollama first for testing; Qwen2.5 3B is the selected lightweight starting model, with 1.5B and 7B options. Model download and a running inference process are required. Install Ollama from https://ollama.com/download and download the chosen model; disable Ollama cloud features (OLLAMA_NO_CLOUD=1) and restart it. The model needs additional RAM/CPU or GPU capacity beyond the model file size.

For a direct local Windows test, after Ollama is running with cloud disabled:

```powershell
ollama pull qwen2.5:3b
$env:AIRCRAFT_HOSTED='0'
$env:AIRCRAFT_LLM_MODE='ollama'
$env:AIRCRAFT_LLM_MODEL='qwen2.5:3b'
python server.py
```

Open the Studio, upload a video or import a transcript, and try AI review. No API charge for locally executed inference.

Optional 9Router mode is exclusively for a dedicated, self-managed instance connected to local Ollama. See https://github.com/decolua/9router for upstream installation instructions. Do not configure restricted third-party providers, cloud credentials, cloud sync, account rotation or cloud fallback. Keep the gateway, its dashboard and Ollama inaccessible from the public internet, with network egress restricted during inference. Select the local Ollama route in the installed router version; the supported explicit IDs are ollama/qwen2.5:3b or ollama-local/qwen2.5:3b (use the ID shown by your local instance). Set AIRCRAFT_LLM_MODE=9router, AIRCRAFT_ROUTER_LOCAL_ONLY=1 after verifying that setup, AIRCRAFT_ROUTER_MODEL to that exact route, and AIRCRAFT_ROUTER_KEY to the gateway's own private token. The marker is an operator assertion, not a verification of downstream routing. The adapter rejects public URLs, redirects, arbitrary model IDs and proxies; it does not call cloud APIs when local inference fails. Use direct Ollama if the local-only gateway configuration cannot be verified.

Only the developer can use the LLM beta, capped at 20 requests per day in SQLite. No media is sent to the LLM: it receives the selected transcript/caption only. Outputs are qualitative suggestions, not a viral prediction. Inference failure leaves existing extractive review usable. GitHub regression tests use mocked responses; a live inference test is still required. On hosting, loopback points to the hosting process, not your laptop. The private service names in the example are for a separately configured private container network, not an automatically deployed service.


## Quick start: local Docker stack (recommended)
Install Docker Desktop / Docker Engine with Compose on your workstation. Extract or clone the repository. Windows: double-click `start-local-ai.bat` after starting Docker. The script downloads the selected model, builds AirCraft and opens the Studio.

Manual equivalent (from repository root):
```sh
docker compose stop aircraft ollama
docker compose --profile setup run --rm --no-deps model-setup
docker compose up -d --build --wait --wait-timeout 180
```
Open http://127.0.0.1:8765/studio.html. Upload a video, transcribe or import SRT, then select AI review in the Local LLM panel. The first Whisper use may download its model. For a smaller LLM set AIRCRAFT_LLM_MODEL=qwen2.5:1.5b in your shell or private .env; default is 3B. Allow adequate disk space, and as a rough starting point prefer 8 GB system RAM or more for the 3B stack (actual needs depend on video and concurrency). No cloud inference API key is required.

```sh
docker compose logs -f aircraft ollama
docker compose down
```
Named volumes retain workspace, downloaded models and SQLite. Do not use `down -v` unless you intend to delete these data. The official Ollama image is used, configurable with AIRCRAFT_OLLAMA_IMAGE; default tag latest is not immutable. Pin a tested tag/digest for reproducible deployment. Ollama cloud features are disabled; the inference runtime is connected only to an internal Docker network, and has no published port. Only the model setup job uses an internet-enabled network to download local model files. AirCraft has egress for model downloads; the local stack passes no cloud API secrets. It binds the Studio to loopback and is NOT a public service. Do not expose or forward port 8765.

The default uses direct Ollama to reduce moving parts. The 9Router adapter remains optional; installing and configuring a private, local-only router is separate and is not performed by this Compose stack. This project does not use FreeLLMAPI or aggregate third-party free quotas.

## Landing motion (GSAP + ScrollTrigger)
Landing headings reveal word-by-word, with a short hero entrance and scrubbed section reveals. Existing heading text and accent styling are preserved. Reduced-motion users and browsers without the libraries get plain visible headings. The studio editor is unaffected. GSAP 3.13.0 is installed locally from npm, not a CDN; the existing CSP remains self-only. Docker builds include both libraries automatically. For a direct Python run, install Node.js/npm and run `npm install --omit=dev --ignore-scripts --no-audit --no-fund --no-package-lock` then `npm run motion:install`. On Windows start.bat attempts this if assets are missing. For static hosting, run the same install steps before publishing. CI includes a Chromium browser smoke test for scroll reveal, fallback, reduced motion, and mobile width.

## Hero Vanta NET
The landing hero uses Vanta NET 0.5.24 with Three.js r134, self-hosted npm assets. Brand colors: emerald #10B981, obsidian #070C16; a dark gradient preserves headline contrast. Lower density on phones, no touch or gyro listeners, static CSS fallback for no WebGL/reduced motion, teardown on hidden tabs and page exit. No Vanta in Studio. CI uses Ubuntu 24.04 for Playwright compatibility and software WebGL to verify canvas startup and cleanup. Re-run npm install and npm run motion:install if upgrading an existing local checkout.

## School deadline demo
See DEPLOY.md and render.yaml for the restricted free hosting profile (no API key). The GitHub Pages preview workflow publishes only the landing design with clear labels; it is not an online editor. Local Studio remains the full fallback.

## Motion polish
GSAP section headings use an explicit scroll-linked timeline with clamped trigger bounds. Feature cards, workflow steps and demo timeline bars have restrained entrance animations, plus a page scroll progress indicator. Vanta NET is disposed outside a 140px viewport margin and restarted when visible; reduced motion and no-WebGL retain a static background. Browser tests poll via page.evaluate instead of waitForFunction to preserve strict CSP. Backend, Docker and Compose checks run even if the browser check fails.

## Public Browser Studio
GitHub Pages now includes a standalone browser editor (no server calls). Open Studio from the landing page to load your video or the synthetic sample, trim up to 30 seconds, choose aspect ratio, add manual captions and export using MediaRecorder. Audio uses Web Audio. Browser codec support varies; no AI inference on Pages. The Pages workflow generates the original sample, verifies real export via Chromium, and deploys on relevant main pushes. This does not replace the full Python Studio.

## Cosmic full-page motion
Every feature/problem/technology card, section copy, label, CTA, workflow step, preview element and footer entry gets its own scroll reveal. Headings retain per-word GSAP reveal; Vanta NET remains unchanged. A CSS-only fixed starfield and nebula add space depth without a second WebGL canvas. Pages tests include mobile mid-scroll reveal and use VP8/Opus sample media for Chromium compatibility.

Hero readability fix: hero text/CTA animate independently of scroll and finish at rest; lower content and preview rows play their viewport-triggered entrance to completion, with a readable minimum opacity. Heading word reveal and Vanta NET are retained. Mobile regression checks verify hero brightness at scrollY=0 and card completion without additional scroll.

## Browser Intelligence beta
Browser Studio now includes real sampled audio/motion candidate selection and heuristic scoring, motion-focus crop, extractive hook and keyword-based B-roll suggestions, preset graphic overlay, optional Whisper Tiny ONNX inference in a worker, timestamped captions and SRT. Model weights download from the public model repository on demand; no user media leaves the browser. First inference needs network, RAM and CPU; actual Whisper inference must be tested on the target device. No Qwen/Ollama or 9Router server is running on Pages. CI tests the deterministic analysis and editor export, not the live model inference.

## Public release checks
Browser ONNX runtime is bundled with esbuild to resolve bare ESM imports and serves local WASM assets. The Pages workflow now requires real Whisper transcription of synthetic speech and an SRT download before publishing, in addition to browser editing/animation tests. Model weights are fetched from Hugging Face only when requested; network metadata is visible to that host, not audio. Browser beta has no shared inference server, but is limited by device memory/codec compatibility, external model downloads, and GitHub Pages bandwidth/terms. No production capacity guarantees. Full backend, OpenCV face reframe, Qwen/Ollama and 9Router remain local-only until an appropriate host is provisioned.

## Release hardening
The public editor exports clip-relative SRT, imports SRT relative to the selected clip, clears old timed captions, offers 480p and experimental 720p export, and uses the same motion crop math for preview and rendering. Release checks verify subtitle timing and decode a real 720x1280 output with audio. Previous passing release remains online until the new Pages workflow succeeds.

## Public release verification
After every successful Pages release, the read-only Live public release acceptance workflow checks the live HTTPS deployment, editor, 720p output, English/Indonesian Whisper inference and SRT. It does not deploy services, spend cloud credits or expose user media. All fixtures are synthetic. Clip candidate generation includes the final eligible window, and invalid/empty clip ranges disable caption/export. The public browser beta remains distinct from the restricted Python cloud pilot.

## Editor publik di Vercel

Buka https://aircraft-web.vercel.app/browser-studio.html dan pilih **Coba video contoh** untuk mencoba animasi orisinal dengan narasi Indonesia. Dengan **Analisis video & cari klip**, pilih kandidat, tinjau skor energi audio dan gerakannya, lalu atur batas klip di timeline. Gunakan **Transkripsi klip terpilih** atau impor SRT. Panel **Koreksi subtitle** menyimpan teks per segmen untuk preview, SRT dan ekspor.

**MP4 · potong presisi** memuat FFmpeg WebAssembly satu thread dari domain AirCraft saat dibutuhkan dan merender H.264/AAC di perangkat. **Perekam browser** menyediakan alternatif real-time jika MediaRecorder tersedia. Batas Browser Studio adalah 100 MB, video sumber 5 menit, analisis 60 detik pertama, dan ekspor klip hingga 30 detik pada 480p atau 720p. Model Whisper diunduh atas permintaan. Backend Python lokal tetap menyediakan render server, antrean dan OpenCV.

Workflow **Browser Studio release candidate** memeriksa hasil build branch QA. Setelah rilis, **Vercel production acceptance** dapat dijalankan dengan SHA production untuk memeriksa domain yang sama, mengunduh hasil ekspor, mendekode video, dan menguji Whisper Indonesia serta Inggris.
