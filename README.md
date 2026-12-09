# 🎵 MoodFlow - Ứng dụng Trị liệu Âm nhạc Cá nhân hóa Đa nền tảng

> **Dự án Môn học:** Lập trình Đa nền tảng (LTDNT)  
> **Kiến trúc:** Client - Server - Database (Tách biệt 100% giữa Frontend và Backend)

---

## 📂 Cấu trúc Dự án

```text
LapTrinh-aNenTang/
├── backend/                       # 🟢 MÁY CHỦ BACKEND (Node.js Express)
│   ├── index.js                   # API Server (Auth Bcrypt + JWT, Moods, Activities, Tracks)
│   ├── package.json               # Thư viện Express, Cors, Bcryptjs, Jsonwebtoken, Nodemon
│   └── data/                      # Lưu trữ dữ liệu tài khoản cục bộ
│
├── frontend/                      # 🔵 ỨNG DỤNG FRONTEND (React Native / Expo)
│   ├── app/                       # Expo Router (Trang chủ, Đăng nhập, Đăng ký)
│   ├── components/                # Linh kiện UI (Thẻ bài hát BPM, Đường cong năng lượng, Player)
│   ├── constants/                 # 8 tâm trạng, 4 hoạt động, 4 giai đoạn khoa học
│   ├── services/                  # Player, lịch sử nghe, thuật toán hành trình và API
│   ├── contexts/                  # PlayerProvider dùng chung
│   ├── tests/player/              # Kiểm thử phát nhạc, lịch sử và chế độ khách
│   └── package.json               # Thư viện Expo, Reanimated, Lucide Icons
│
├── supabase/                      # 🗄️ CƠ SỞ DỮ LIỆU (PostgreSQL)
│   ├── seed_moods_activities.sql  # Dữ liệu mẫu 8 tâm trạng & 4 hoạt động
│   ├── migrations/               # Hàm ghi listening_history và tăng play_count
│   ├── tests/                    # Kiểm thử SQL trên PostgreSQL cục bộ
│   └── create_app_users.sql       # Bảng người dùng app_users
│
├── docs/                         # Hướng dẫn test và danh sách file player/history
│   ├── PLAYER_HISTORY_FILES.md
│   └── testing/
│
├── setup.bat                      # ⚡ File tự động cài đặt 1-Click cho Windows
├── setup.sh                       # ⚡ File tự động cài đặt cho macOS / Linux
├── package.json                   # Bộ điều hướng script tổng của dự án
└── README.md                      # Hướng dẫn chi tiết
```

---

## 🚀 Hướng dẫn Cài đặt sau khi Git Clone

Sau khi clone dự án về máy tính:

```bash
git clone https://github.com/Ducloi26/LapTrinh-aNenTang.git
cd LapTrinh-aNenTang
```

Bạn có thể chọn **1 trong 2 cách** sau để tự động tải toàn bộ thư viện:

### 🔹 Cách 1: Dùng file tự động (Khuyên dùng - Nhanh nhất)
- **Trên Windows:** Click đúp chuột vào file **`setup.bat`** (hoặc mở Terminal gõ `setup.bat`).
- **Trên macOS / Linux:** Mở Terminal và gõ:
  ```bash
  chmod +x setup.sh && ./setup.sh
  ```
*(Script cài dependency cho frontend, backend và kiểm thử database; tạo `frontend/.env` khi chưa có. Điền cấu hình Supabase của bạn trước khi chạy ứng dụng.)*

---

### 🔹 Cách 2: Dùng lệnh NPM tại thư mục gốc
Nếu muốn tự chạy bằng dòng lệnh, bạn chỉ cần gõ đúng 1 lệnh duy nhất tại thư mục gốc:

```bash
npm run install:all
```
*(Lệnh này cài packages cho frontend, backend và kiểm thử database. Thư mục gốc chỉ giữ script điều hướng.)*

---

## ⚙️ Cấu hình Biến môi trường (.env)

Tạo `frontend/.env` từ `frontend/.env.example`. Backend có thể dùng `backend/.env` hoặc `.env` tại gốc.

```env
EXPO_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=YOUR_PUBLIC_API_KEY
```
Giữ file `.env` ngoài Git. Chỉ dùng public/publishable key cho frontend.

Backend cần `JWT_SECRET` và khóa Supabase máy chủ (`SUPABASE_SECRET_KEY` hoặc `SUPABASE_SERVICE_ROLE_KEY`) trong `backend/.env` hoặc biến môi trường của tiến trình. Sau khi tạo các bảng theo [schema dự án](DB_SCHEMA_THAT.md), áp dụng các script [lịch sử nghe qua backend](backend/sql/listening-history-backend.sql), [Music DNA](backend/sql/music-dna-preferences.sql) và [quyền nhập nhạc Audius](backend/sql/audius-import-permissions.sql) cho các tính năng tương ứng.

---

## 💻 Hướng dẫn Khởi chạy Dự án

Để chạy đúng chuẩn mô hình Client - Server, bạn mở **2 tab Terminal** trong VS Code:

### 🟢 Terminal 1: Chạy Backend (Node.js Express)
```bash
cd backend
npm run dev
```
- Máy chủ Backend sẽ khởi chạy tại: **`http://localhost:5000`**
- Hỗ trợ **Nodemon** tự động reload code và in log chi tiết cho từng request.
- Xác thực tài khoản độc lập bằng **Bcrypt password hashing** và **JWT Token**.

---

### 🔵 Terminal 2: Chạy Frontend (Expo / React Native)
```bash
cd frontend
npm run web
```
- Giao diện ứng dụng MoodFlow sẽ tự động mở trên trình duyệt tại: **`http://localhost:8081`**
- Hỗ trợ đầy đủ: Đăng ký / Đăng nhập, Trợ lý AI, Khám phá 8 tâm trạng, 4 hoạt động và Hành trình âm nhạc 4 giai đoạn chuẩn khoa học.

---

## 🛑 Cách tắt ứng dụng
- Nhấn tổ hợp phím **`Ctrl + C`** ở từng tab Terminal khi muốn dừng máy chủ.

## Nhập nhạc với ảnh bìa tĩnh

Dùng FFmpeg và FFprobe có bộ mã hóa `libwebp` và `libmp3lame`. Lệnh đọc tệp âm thanh hoặc video từ đường dẫn trên máy hoặc link tải trực tiếp HTTPS, rồi tạo `audio.mp3` 96 kbps. Ảnh `cover.webp` có tối đa 640 px mỗi cạnh. Nếu chỉ nhập âm thanh, MoodFlow có thể dùng ảnh bìa mặc định. Dùng nguồn mà bạn có quyền lưu trữ và phát công khai. [Tải FFmpeg](https://ffmpeg.org/download.html)

Tạo `backend/data/danh-sach-nhac.json` theo mẫu sau. Đường dẫn `file` tính từ thư mục chứa tệp JSON. Có thể bỏ `genre` để bài nhận nhãn `Chưa phân loại`. Dùng `sourceUrl` để lưu trang ghi công hoặc điều kiện sử dụng của bản ghi mới.

```json
[
  { "file": "video/bai-01.mp4", "title": "Tên bài hát", "artist": "Tên ca sĩ", "genre": "Bolero" },
  { "url": "https://media.example.com/bai-02.mp4", "title": "Bài từ cloud", "artist": "Tên ca sĩ" },
  { "url": "https://media.example.com/bai-03.mp3", "sourceUrl": "https://media.example.com/ghi-cong/bai-03", "title": "Bài dùng ảnh mặc định", "artist": "Tên ca sĩ" }
]
```

Chạy thử từ thư mục gốc. Ảnh và MP3 nằm trong `backend/data/imported-music/` để nghe và kiểm tra trước khi tải lên.

```powershell
npm.cmd run import:music -- backend/data/danh-sach-nhac.json
```

Để nhập vào kho nhạc, dùng một bucket R2 dành cho nội dung công khai. Cấu hình `R2_ACCOUNT_ID`, `R2_BUCKET` và `R2_PUBLIC_URL` trong `backend/.env`. `R2_PUBLIC_URL` là địa chỉ `r2.dev` khi chạy thử hoặc tên miền công khai đã nối với bucket. Lệnh dùng phiên `npx wrangler login` sẵn có hoặc `CLOUDFLARE_API_TOKEN` có quyền ghi vào bucket. Cấu hình thêm `SUPABASE_SECRET_KEY` hoặc `SUPABASE_SERVICE_ROLE_KEY` của dự án Supabase. [Đăng nhập Cloudflare CLI](https://developers.cloudflare.com/r2/get-started/cli/) · [Địa chỉ công khai của R2](https://developers.cloudflare.com/r2/buckets/public-buckets/)

```powershell
npm.cmd run import:music -- backend/data/danh-sach-nhac.json --publish
```

Khi dùng `--publish`, FFmpeg đọc qua HTTPS hoặc trực tiếp từ tệp nguồn. Chương trình giữ ảnh và âm thanh của từng bài trong RAM để gửi lên R2. Có thể truyền JSON qua đầu vào chuẩn với `npm.cmd run import:music -- - --publish`. Với video lớn, máy chủ nguồn cần hỗ trợ đọc từng phần để FFmpeg tua tới khung hình cần lấy.

Để chuyển một bài đã có sang phát từ R2, nhập `trackId` bằng UUID trong cột `bai_hat.id`. Lệnh cập nhật đường dẫn âm thanh và thời lượng trên chính bản ghi đó. Lệnh cũng cập nhật ảnh bìa nếu có khung hình hoặc ảnh tại `coverUrl`.

Lệnh kiểm tra ảnh và khả năng phát MP3 qua URL công khai trước khi thêm bài vào `public.bai_hat`. Cùng một tệp video có cùng ID khi chạy lại, và bản ghi đã nhập giữ thông tin đã được sửa trên Supabase. `backend/.env` và `backend/data/` được Git bỏ qua.

## Phát nhạc, lịch sử nghe và chế độ khách

- [Danh sách file và cách sắp xếp sau merge](docs/PLAYER_HISTORY_FILES.md)
- [Test phát MP3 Web/Mobile](docs/testing/PLAYER_TESTING.md)
- [Test lịch sử nghe, play_count và khách](docs/testing/LISTENING_HISTORY_TESTING.md)

Chạy từ thư mục gốc: `npm run web`, `npm test`, `npm run typecheck`, `npm run lint`. Test PostgreSQL: `npm run test:db`. `npm run install:all` cài dependency cho frontend, backend và test database.

## Phân tích đặc tính bài Audius cho Music DNA

Sau khi nhập bài, backend đưa việc phân tích vào hàng đợi chạy nền (mỗi lần một bài).
Luồng nhạc không chờ phân tích. Backend đọc tối đa 4 MiB từ luồng Audius công khai,
giải mã tối đa 60 giây bằng FFmpeg, rồi chạy MusiCNN + hai mô hình MTG trên CPU.

- `energy`: độ kích thích (arousal) của mô hình DEAM, quy đổi từ 1–9 sang 0–100.
- `valence`: dự đoán valence, quy đổi tương tự.
- `instrumentalness`: xác suất lớp instrumental của mô hình voice/instrumental, quy đổi sang 0–100.
- Đây là **ước lượng từ đoạn âm thanh**, không phải điểm Spotify hay đánh giá sức khỏe.
  Kết quả lưu với `is_estimated = true`. Acousticness và các chỉ số chưa phân tích vẫn để trống.

Cài lần đầu trên máy phát triển (Python 3.10/3.11 và FFmpeg phải có sẵn):

```powershell
cd backend
npm run setup:audio-analysis
```

Lệnh tạo môi trường Python riêng trong `backend/.venv-audio-analysis`, tải mô hình chính thức
và kiểm tra SHA-256. Không thay đổi thư viện Python toàn hệ thống. Mô hình và môi trường này không đưa lên Git.
Chạy `npm run setup:audio-analysis -- --check` để kiểm tra cấu hình đã sẵn sàng.

Trong Supabase SQL Editor, chạy **`backend/sql/audius-analysis.sql`** một lần.
Hàm mới chỉ cho backend (`service_role`) thực thi, chỉ điền các ô đặc tính chưa có dữ liệu,
giữ nguyên BPM và điểm đã được nhập trước đó. Script không thêm bảng hoặc cột.
Sau đó khởi động lại backend. Bài Audius cũ được xử lý khi phát lại; bài đủ energy/instrumentalness được dùng lại.
Nếu phân tích thất bại, nhạc tiếp tục phát và các chỉ số chưa biết vẫn trống. Có thể phát lại sau một phút để thử lại.
Music DNA đang mở được tải lại khi phân tích xong; thanh phát hiển thị tiến độ phân tích.

Các cấu hình tùy chọn trong `backend/.env`:

```env
AUDIO_ANALYSIS_ENABLED=true
# Chỉ đặt khi dùng đường dẫn riêng; mặc định tự tìm môi trường Python của dự án và ffmpeg trong PATH.
# AUDIO_ANALYSIS_PYTHON=
# FFMPEG_PATH=
# AUDIO_ANALYSIS_MODELS_DIR=
```

Nguồn, đầu vào và giới hạn mô hình: [Essentia models](https://essentia.upf.edu/models.html).
Các trọng số MTG này được cấp phép CC BY-NC-SA 4.0; xem điều khoản nguồn khi triển khai thương mại.
Kiểm thử liên quan: `node --test backend/modules/music/audio-analysis-service.test.cjs backend/modules/music/audio-analysis-db.test.cjs backend/modules/music/audius-import-route.test.cjs`.

### Thư mục backend của phần nhạc

Các file Audius, phân tích âm thanh và lịch sử nghe được gom vào `backend/modules/music/`.
File `backend/modules/music/index.js` đăng ký các API; backend chính chỉ gọi module này một lần.
URL API và cách chạy frontend/backend giữ nguyên.

```text
backend/
├── index.js                  # Máy chủ và các API chung
├── config.js                 # Cấu hình dùng chung
├── package.json
└── modules/music/
    ├── index.js              # Nối riêng nhóm chức năng nhạc
    ├── audius-search-route.js
    ├── audius-import-route.js
    ├── listening-history-route.js
    ├── audio-analysis-service.js
    ├── audio-analysis/       # Python, setup, model manifest và model cục bộ
    ├── *.test.cjs            # Các test cùng chức năng
    └── verify-audius-playback.cjs
```

Chạy test từ `backend/`: `npm run test:music`. Test SQL: `npm run test:music:db`, cần các file SQL tương ứng ở `backend/sql/`.
Setup bộ phân tích vẫn dùng `npm run setup:audio-analysis`; môi trường Python giữ tại `backend/.venv-audio-analysis/`.
Các model và dữ liệu test âm thanh trong thư mục module được Git bỏ qua; không di chuyển `.env`, `data/`, `node_modules/` hoặc file cấu hình chung vào module.

## Tự thêm bài Audius sau khi phát thành công

Chạy frontend và backend, đăng nhập tài khoản MoodFlow rồi vào **Khám phá → Nghe nhạc Audius**.
Tìm một bài mới và bấm Phát. Chỉ khi bộ phát báo đang phát, ứng dụng mới gọi API nhập bài có sẵn.
API lấy metadata từ Audius và upsert nghệ sĩ/bài hát bằng UUID ổn định; không tạo trùng bài hay đặt lại play_count.
Luồng nhập này không thêm bảng/cột và không lưu thêm MP3 vào kho. Phân tích âm thanh vẫn dùng cấu hình ở phần trên.

- Phát lỗi hoặc chỉ tải bài nhưng chưa phát: không tự nhập.
- Nhập thành công: cập nhật hàng đợi với ID database, tải lại kho dùng tạo hành trình và danh sách trong Nhạc của tôi.
- Nghe từ 5 giây rồi đổi/dừng/hết bài: ghi lịch sử như trước. Nếu import còn chờ, giữ lượt trong bộ nhớ cho tới khi nhận ID.
- Backend/import lỗi: nhạc vẫn phát, hiện lỗi trên thanh nhạc. Bấm **Thử lưu lại** để thử nhập và gửi lịch sử còn chờ; không reload trước khi thử lại.
- Hai mươi bài vừa phát trong phiên được ưu tiên tránh khi tạo hành trình. Trong mỗi hành trình, tránh trùng giữa các giai đoạn khi pool có đủ bài; các bài đồng hạng được chọn ngẫu nhiên.
- Giữ xếp hạng theo tùy chỉnh DNA cho các ứng viên cùng mức ưu tiên. Kho quá ít bài vẫn có thể lặp; lịch sử ưu tiên này hiện chưa lưu qua lần khởi động lại.

Test thủ công: chọn bài chưa có trong `tracks`, phát được âm thanh rồi refresh bảng để thấy bài mới.
Phát lại cùng bài: số bản ghi của bài không tăng. Nghe 3 giây rồi chuyển: không thêm lịch sử;
nghe 6–10 giây rồi chuyển: một lượt lịch sử và play_count tăng một. Tạo hành trình mới để kiểm tra kho đã cập nhật.
Kiểm tra này áp dụng khi nghe trong MoodFlow, không theo dõi app/website Audius riêng.
