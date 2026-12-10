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
