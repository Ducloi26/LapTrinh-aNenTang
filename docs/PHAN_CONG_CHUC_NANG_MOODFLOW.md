# MoodFlow — Phân công chức năng, thống kê và mục tiêu

> Đối chiếu mã nguồn ngày 03/11/2026. Tài liệu tổng hợp yêu cầu của nhóm và hiện trạng triển khai, không thay đổi mã nguồn.

## 1. Phạm vi và quy ước

MoodFlow là ứng dụng âm nhạc theo cảm xúc, hướng đến hỗ trợ thư giãn, tập trung và xây dựng thói quen nghe nhạc cá nhân hóa. Không xem các thông điệp “trị liệu”, tác động hormone hoặc sóng não trong giao diện là kết luận y khoa đã được kiểm chứng.

Tài liệu sử dụng cấu trúc **Thành viên → Chức năng → Thống kê/tiêu chí nghiệm thu → Mục tiêu**. “Thống kê” bao gồm quy mô chức năng, chỉ số cần tính và kết quả đối chiếu mã nguồn; không phải tỷ lệ hoàn thành tự ước lượng.

- **Có triển khai:** tìm thấy logic xử lý trong mã nguồn; không đồng nghĩa đã kiểm thử toàn bộ trên thiết bị.
- **Một phần:** có giao diện hoặc logic cục bộ nhưng thiếu nghiệp vụ, dữ liệu thật hoặc lưu trữ.
- **Chưa thấy triển khai:** chưa tìm thấy phần xử lý tương ứng trong mã nguồn ứng dụng đã rà soát.
- **Cần kiểm chứng:** phụ thuộc cơ sở dữ liệu triển khai hoặc kiểm thử thực tế.

**Điều chỉnh cách trình bày:** danh sách ban đầu bị đảo nội dung giữa Mục 10 và Mục 11. Tài liệu thống nhất **Mục 10 = Cộng đồng**, **Mục 11 = Thống kê & sức khỏe tinh thần**; cả hai vẫn thuộc Đức Lợi theo phân công được cung cấp. Huy Hoàng chưa có nội dung phân công nên không tự bổ sung nhiệm vụ.

## 2. Tổng quan dự án theo mã nguồn

| Thành phần | Công nghệ/vai trò | Vị trí |
|---|---|---|
| Frontend | Expo SDK 54, React 19, React Native 0.81, TypeScript, Expo Router | `frontend/` |
| Màn hình chính | Giữ state chọn mood, trang hiện tại, hành trình và trạng thái phát | `frontend/app/index.tsx` |
| Giao diện tính năng | Home, Journey, Player, Music DNA, Community, Statistics, Settings | `frontend/components/moodflow/` |
| Backend | Express, bcryptjs, JWT, Supabase client | `backend/index.js` |
| Dữ liệu | Supabase/PostgreSQL; tài khoản backend có dự phòng bằng JSON cục bộ | `DB_SCHEMA_THAT.md`, `backend/index.js` |
| Âm thanh | Tổng hợp âm bằng Web Audio API trên trình duyệt | `frontend/services/audio-service.ts` |

Lưu ý: `DB_SCHEMA_THAT.md` tự ghi rõ chỉ là schema tham khảo, không phải migration có thể chạy trực tiếp. Việc bảng xuất hiện trong tài liệu không chứng minh bảng/trigger/RLS đã được triển khai trên Supabase.

## 3. Bảng phân công tổng hợp

| Thành viên | Nhóm chức năng | Quy mô/Thống kê yêu cầu | Mục tiêu |
|---|---|---|---|
| Đức Lợi | Trang chủ & Flow Engine; hành trình; thống kê; cộng đồng | 8 mood, 4 activity, 4 thời lượng, 4 stage; biểu đồ giờ/tuần; 3 tab cộng đồng, 10 bài/lần | Kết nối luồng chọn cảm xúc → tạo hành trình → tương tác → theo dõi lịch sử |
| Hoàng Việt | Chuẩn hóa đặc tả; xác thực; cài đặt; UI/UX | 8 mood, 4 activity, 4 thời lượng, 4 stage; phiên đăng nhập; 4 kích thước kiểm thử | Đồng bộ cấu hình, quản lý người dùng và hoàn thiện nền tảng sử dụng |
| Hồng Điệp | Bộ phát nhạc & Audio Engine; Music DNA | Play/Pause, Next/Prev, volume, seek; 5 chỉ số DNA; phân bố thể loại | Phát âm thanh có điều khiển và thể hiện hồ sơ âm nhạc cá nhân |
| Huy Hoàng | Chưa có nội dung trong danh sách cung cấp | Chưa xác định | Nhóm cần xác nhận phân công, đầu ra và tiêu chí nghiệm thu |
| Kim Oan | Các thống kê nghe nhạc cá nhân | Total Hours, Top Genre, Top Artist, Top Mood | Tổng hợp số liệu thật theo từng người dùng từ lịch sử nghe |

Tên “Kim Oan” được viết hoa từ nội dung “kim oan” do nhóm cung cấp; cần xác nhận lại cách viết tên chính thức nếu dùng trong báo cáo nộp.

## 4. Thành viên: Đức Lợi

### 4.1. Mục 2 — Trang chủ & Flow Engine

**Chức năng**

1. Chọn cảm xúc hiện tại và cảm xúc mục tiêu trong danh mục 8 mood.
2. Thay đổi nền màu theo cảm xúc bằng Ambient Glow.
3. Chọn một trong 4 hoạt động.
4. Chọn thời lượng 15/30/45/60 phút.
5. Xem trước đường cong cảm xúc bằng Journey Line SVG.
6. Mở AI Assistant để nhập mô tả bằng ngôn ngữ tự nhiên.
7. Nhấn “Khởi tạo Hành trình Âm nhạc” để gọi bộ sinh hành trình.

**Thống kê và hiện trạng**

| Nội dung | Đối chiếu mã nguồn |
|---|---|
| 8 mood, 4 activity, 4 thời lượng | Có trong `frontend/constants/moodflow.ts`; Home đọc trực tiếp các hằng số |
| State lựa chọn | Có `moodFrom`, `moodTo`, `activity`, `duration` trong `frontend/app/index.tsx` |
| Cập nhật lựa chọn | Các nút trên Home gọi `setState` cho đúng trường |
| Ambient Glow và Journey Line | Đã có component và được nối với mood được chọn |
| Nút tạo hành trình | Có gọi `generateJourney()` rồi chuyển sang trang Journey |
| AI Assistant | Đã có modal; bộ phân tích hiện dùng luật/từ khóa trong `ai-prompt-parser.ts`, không phải tích hợp mô hình AI bên ngoài |

**Mục tiêu/tiêu chí nghiệm thu**

- Hai trường mood phản ánh đúng lựa chọn; activity và duration cập nhật độc lập.
- Giao diện luôn có đúng danh mục đã chốt; nút tạo dùng trạng thái mới nhất.
- Cần kiểm tra trường hợp đổi mood hiện tại trùng mood mục tiêu: Home chỉ ẩn mood hiện tại khỏi danh sách mục tiêu, chưa tự đổi giá trị `moodTo` đang giữ.
- Nút tạo phải nối tới thuật toán đáp ứng thời lượng bài thực tế, không chỉ chia khung thời gian hiển thị.

**Mã nguồn tham chiếu:** `frontend/components/moodflow/home/`, `frontend/components/moodflow/shared/AmbientGlow.tsx`, `frontend/services/ai-prompt-parser.ts`, `frontend/app/index.tsx`.

### 4.2. Mục 4 — Hành trình 4 giai đoạn

**Chức năng**

1. Sinh hành trình gồm Khởi đầu & Thấu cảm → Chuyển tiếp → Nâng đỡ → Thăng hoa & An định.
2. Hiển thị timeline, phát cả hành trình, lưu và tạo lại.
3. Hiển thị MusicCard: ảnh bìa, tên, nghệ sĩ, thể loại, thời lượng, BPM, lý do đề xuất.
4. Thao tác phát, thả tim và lưu hành trình.

**Thống kê và hiện trạng**

- Có 4 stage với tỷ lệ khung thời gian **20% / 30% / 30% / 20%**.
- `TRACK_POOL` chứa **12 bài mẫu**, mỗi stage 3 bài; thuật toán lấy bài từ đầu pool, chưa xếp hạng theo energy/valence/BPM hoặc điều kiện có lời.
- Với đầu vào **30 phút**, mỗi stage hiện chọn 1 bài: 3:45 + 3:30 + 3:35 + 4:15 = **15 phút 05 giây**. `totalMin` vẫn là 30 vì được tính từ khung stage, không phải tổng thời lượng bài. Đây là kết quả suy ra từ code, không phải phép đo phát âm thanh.
- Năng lượng 4 bài tương ứng **28 → 45 → 70 → 50**, chưa bảo đảm tăng/giảm đều theo cặp mood.
- “Phát toàn bộ hành trình” hiện chỉ chọn bài đầu, chưa có hàng đợi tự chạy hết hành trình.
- Thả tim (`liked`) và lưu (`saved`) chỉ là state cục bộ, chưa ghi `user_favorites`, `journeys` hay `journey_tracks`.
- Chưa có nút tạo lại ngay trên `JourneyPage`.

**Mục tiêu/tiêu chí nghiệm thu**

- Hành trình yêu cầu 30 phút phải có tổng thời lượng bài thực tế **28–33 phút**.
- Năng lượng biến thiên phù hợp chiều chuyển mood; lựa chọn bài xét activity, BPM và quy định có lời.
- Phát cả hành trình có hàng đợi; thả tim/lưu đọc lại được sau khi tải lại ứng dụng.
- Có thao tác tạo lại và xử lý tải/rỗng/lỗi rõ ràng.

**Mã nguồn tham chiếu:** `frontend/services/journey-generator.ts`, `frontend/constants/moodflow.ts`, `frontend/components/moodflow/journey/`.

### 4.3. Mục 11 — Thống kê & sức khỏe tinh thần

**Chức năng**

1. Biểu đồ biến thiên/thời gian nghe theo giờ — Hourly Area Chart.
2. Biểu đồ cột theo tuần — Weekly Bar Chart.
3. Chuỗi ngày chánh niệm — Mindfulness Streak.
4. Bốn thẻ tổng quan đầu trang.

**Thống kê và hiện trạng**

- Có component biểu đồ giờ, biểu đồ tuần và donut phân bố mood.
- `StatisticsPage.tsx` dùng các mảng cố định `HOURLY`, `COMPLETION`, `MOOD_DIST`.
- Bốn thẻ hiện tại là tổng thời gian nghe, tỷ lệ hoàn thành, mood trước, mood sau; các số 128 giờ, 76%, 72%, 84% là dữ liệu mẫu.
- Chưa thấy truy vấn `listening_history` hay thuật toán streak trong mã nguồn tính năng.
- Không được diễn giải phần trăm mood trước/sau là mức cải thiện sức khỏe tinh thần khi chưa có dữ liệu đánh giá phù hợp.

**Mục tiêu/tiêu chí nghiệm thu**

- Thay dữ liệu mẫu bằng dữ liệu người dùng thực từ `listening_history` và bảng liên quan.
- Thống nhất đơn vị biểu đồ: phút nghe, lượt nghe hay tỷ lệ hoàn thành; không dùng nhãn một loại cho số liệu loại khác.
- Streak đếm các ngày nghe hợp lệ liên tiếp, không đếm số bản ghi; cần chốt múi giờ và ngưỡng nghe hợp lệ.
- Người chưa có lịch sử thấy số 0/trạng thái rỗng, không thấy số liệu mẫu.

**Mã nguồn tham chiếu:** `frontend/components/moodflow/statistics/`.

### 4.4. Mục 10 — Cộng đồng

**Chức năng**

1. Bảng tin chia sẻ hành trình và đăng bài.
2. Thả tim, bình luận bài viết.
3. Ba tab lọc: Thịnh hành / Mới nhất / Theo tâm trạng.
4. Phân trang **10 bài/lần**.

**Thống kê và hiện trạng**

- `CommunityPage.tsx` hiện hiển thị **3 hành trình mẫu** từ `COMMUNITY_JOURNEYS`.
- `CommunityCard.tsx` có các nút bắt đầu, lưu, tim, chia sẻ nhưng chưa nối handler nghiệp vụ.
- Chưa có form đăng bài, luồng bình luận, ba tab lọc hoặc phân trang.
- Schema tham khảo có `community_posts`, `post_likes`, `post_comments`; giao diện chưa kết nối các bảng này.

**Mục tiêu/tiêu chí nghiệm thu**

- Đăng bài, thích/bỏ thích và bình luận được lưu thật, gắn đúng người dùng.
- Có 3 tab hoạt động; tab theo mood lọc theo tiêu chí mood được thống nhất.
- Phân trang 10 bài/lần, không lặp/mất bài trong cùng một lần duyệt; có tải/rỗng/lỗi.

**Mã nguồn tham chiếu:** `frontend/components/moodflow/community/`, `DB_SCHEMA_THAT.md`.

## 5. Thành viên: Hoàng Việt

### 5.1. Chốt đặc tả và đồng bộ hằng số

**Chức năng:** thống nhất 8 mood có energy/valence, 4 activity có BPM/quy định lời, 4 thời lượng và 4 stage; cập nhật các chỗ dùng ID cũ.

**Thống kê theo hằng số hiện tại**

| Mood ID | Tên | Energy | Valence |
|---|---|---:|---:|
| `deep_focus` | Tập trung sâu | 45 | 50 |
| `calm_unwind` | Thư giãn & Bình yên | 20 | 60 |
| `energy_boost` | Bùng nổ năng lượng | 90 | 80 |
| `heartbreak_healing` | Chữa lành & Vỗ về | 30 | 25 |
| `creative_spark` | Khơi nguồn sáng tạo | 65 | 75 |
| `melancholy_chill` | Lắng đọng & Trầm tư | 25 | 35 |
| `euphoric_bliss` | Hân hoan phấn chấn | 85 | 95 |
| `night_serenade` | Giai điệu đêm khuya | 15 | 45 |

| Activity ID | Tên | BPM | Cho phép lời |
|---|---|---|---|
| `deep_work` | Làm việc sâu | 60–100 | Có |
| `meditation` | Thiền định | 40–70 | Không |
| `workout` | Tập luyện | 120–170 | Có |
| `sleep` | Giấc ngủ | 40–60 | Không |

- Duration: **15 / 30 / 45 / 60 phút**.
- Stage ID: `acknowledge`, `transition`, `elevate`, `transcendence`.
- Có các hàm kiểm tra ID và service đọc danh mục Supabase kèm fallback; Home hiện vẫn dùng hằng số trực tiếp.
- Đã chạy kiểm tra TypeScript tại `frontend/` bằng `tsc --noEmit`: **không báo lỗi**. Kết quả này không chứng minh mọi luồng nghiệp vụ hoặc ID trong dữ liệu triển khai đều đúng.

**Mục tiêu:** danh mục nhất quán giữa app/services/components và cơ sở dữ liệu; loại bỏ ID lỗi thời sau khi đối chiếu dữ liệu thực; giữ kiểm tra TypeScript không lỗi.

**Mã nguồn tham chiếu:** `frontend/constants/moodflow.ts`, `frontend/services/mood-service.ts`, `frontend/services/ai-prompt-parser.ts`.

### 5.2. Hệ thống xác thực & người dùng

**Chức năng**

1. Đăng nhập/đăng ký và thông báo lỗi, gồm yêu cầu xử lý “Email not confirmed”.
2. Đo độ mạnh mật khẩu kèm gợi ý.
3. Màn hình thành công, tên thật, đếm ngược 3 giây.
4. AuthContext và khôi phục phiên đăng nhập.
5. Đăng xuất qua Avatar, hộp thoại xác nhận.
6. `profiles` và trigger tự tạo hồ sơ.

**Thống kê và hiện trạng**

- Form gọi `POST /api/auth/login` và `POST /api/auth/register` tại `http://localhost:5000`.
- Backend băm mật khẩu bằng bcrypt và cấp JWT hạn **7 ngày**; lưu vào `app_users` hoặc JSON dự phòng `backend/data/users.json`.
- Frontend lưu JWT và user bằng `localStorage` trên web; đồng thời có code kiểm tra Supabase session. Hai cơ chế này chưa được hợp nhất.
- `authed` khởi tạo bằng **`true`**, nên chưa bảo đảm chặn người chưa đăng nhập; chưa thấy xác minh JWT khi khôi phục phiên hay AuthContext.
- Có PasswordStrength với 4 thanh mức độ và nhãn, chưa có dòng gợi ý riêng.
- AuthSuccess cần người dùng bấm vào ứng dụng, chưa có đếm ngược 3 giây; `auth.tsx` truyền tên cố định **“Lợi”** qua callback thay vì tên tài khoản vừa đăng nhập.
- Luồng hiện tại không dùng Supabase sign-in nên chưa có xử lý riêng “Email not confirmed”.
- Đăng xuất từ layout chính có xóa localStorage và gọi Supabase signOut; callback tại Settings chỉ dừng âm thanh và đổi state, chưa xóa phiên lưu trữ.
- Chưa thấy hộp thoại xác nhận đăng xuất hoặc mã trigger tạo `profiles` trong phần dự án được rà soát.
- Schema `profiles.id` tham chiếu `auth.users`; tài khoản backend lại tạo trong `app_users`. Đăng ký backend hiện không chứng minh sẽ có dòng tương ứng trong `profiles`.

**Mục tiêu/tiêu chí nghiệm thu**

- Chốt một cơ chế xác thực thống nhất; đóng/mở ứng dụng vẫn khôi phục phiên hợp lệ, phiên hết hạn phải về Login.
- Chưa đăng nhập không vào được trang riêng; mọi điểm đăng xuất đều xóa phiên và về Login.
- Hiện tên thật, tự chuyển sau 3 giây; có gợi ý mật khẩu và thông báo lỗi phù hợp cơ chế auth đã chọn.
- Đăng ký mới tạo đúng một hồ sơ theo mô hình người dùng đã thống nhất.
- API dữ liệu riêng phải xác thực và phân quyền phía server; không xem state giao diện là biện pháp bảo vệ dữ liệu.

**Mã nguồn tham chiếu:** `frontend/app/auth.tsx`, `frontend/app/index.tsx`, `frontend/components/moodflow/{LoginForm,RegisterForm,PasswordStrength,AuthSuccess}.tsx`, `frontend/lib/supabase.ts`, `backend/index.js`.

### 5.3. Cài đặt

**Chức năng:** sửa tên/bio/avatar, đổi mật khẩu; chọn 432/440Hz, Binaural, âm lượng Binaural, High Fidelity; nhắc thư giãn định kỳ; đăng xuất.

**Thống kê và hiện trạng:** `SettingsPage.tsx` hiện có 6 dòng danh mục dạng hiển thị và nút đăng xuất. Chưa có form cập nhật tài khoản, lưu `profiles.settings`, SettingsContext, cấu hình âm thanh hoặc lịch thông báo. Audio Engine chưa đọc settings.

**Mục tiêu:** cài đặt được lưu theo tài khoản, áp dụng khi mở lại app; Audio Engine dùng cùng cấu hình; nhắc nhở đúng chu kỳ/khung giờ và quyền thông báo; đăng xuất xóa phiên hoàn toàn.

**Mã nguồn tham chiếu:** `frontend/components/moodflow/settings/SettingsPage.tsx`, `frontend/services/audio-service.ts`, `DB_SCHEMA_THAT.md`.

### 5.4. UI/UX & hoàn thiện

**Chức năng:** sidebar thu gọn/mở rộng; Mobile Navigation; responsive; Skeleton/EmptyState/ErrorState; dọn mã mẫu và README.

**Thống kê và hiện trạng**

- Layout có state sidebar; dùng ngưỡng **900px** để chuyển desktop/mobile.
- Có MobileNav và khoảng đệm cuối nội dung **120px desktop / 160px mobile** để chừa chỗ player; cần kiểm chứng trực quan khả năng che nội dung.
- Form auth có loading/error, Journey có trạng thái rỗng; chưa thấy bộ ba tải/rỗng/lỗi được áp dụng đồng bộ cho tất cả trang chính.
- Vẫn còn mã mẫu ở `frontend/app/(tabs)/`, `frontend/app/modal.tsx` và tài nguyên React logo.
- `README.md` hiện vẫn là README mặc định của Expo. Tài liệu này không thay thế hoặc sửa README đó.

**Mục tiêu:** kiểm thử ở **375/768/1280/1920px**; nội dung và điều khiển không bị che/tràn; các trang dữ liệu có đủ trạng thái; hoàn thiện tài liệu chạy dự án và dọn mã mẫu sau khi nhóm cho phép sửa code.

**Mã nguồn tham chiếu:** `frontend/app/index.tsx`, `frontend/components/moodflow/shared/`, `README.md`.

## 6. Thành viên: Hồng Điệp

### 6.1. Bộ phát nhạc tích hợp & Audio Engine

| Chức năng | Thống kê/hiện trạng | Mục tiêu nghiệm thu |
|---|---|---|
| Web Audio Synth Engine | Có 2 oscillator sine/triangle, mặc định 136.1Hz và tần số gấp 1.5 lần; dùng chung gain | Tổng hợp âm ổn định; nếu triển khai binaural phải có tách kênh trái/phải và chênh tần theo thiết kế |
| Play/Pause | Đã nối thao tác với `audioSynth.play/pause` trên web | Đồng bộ âm thanh thật với UI, hiển thị lỗi nếu phát thất bại |
| Nền tảng mobile | `play()` ngoài web chỉ đổi cờ `playing`, chưa tạo âm thanh | Có phương án phát thật trên nền tảng mục tiêu hoặc ghi rõ giới hạn web |
| Bottom Player | Có ảnh bìa xoay, tên bài/nghệ sĩ, Play/Pause, SoundWave, mở modal | Bổ sung BPM, Next/Prev, âm lượng và tiến độ thật |
| Next/Prev, volume | Có nút nhưng chưa có handler tương ứng | Điều khiển hàng đợi và gain thực tế |
| Tiến độ | Thanh hiển thị cố định 60% khi phát, 35% khi dừng | Tiến độ chạy theo thời gian phát, không phải phần trăm mẫu |
| Now Playing Modal | Có artwork tĩnh, thông tin bài, lý do đề xuất và Play/Pause | Bổ sung artwork xoay, SoundWave, seeker hoạt động trong modal |

**Lưu ý:** hiện thao tác chọn bài chỉ đổi metadata rồi phát âm synth; chưa dùng `track.audioUrl` để phát bản ghi của bài đang hiển thị. SoundWave là animation giao diện, không phải phép đo phổ âm thanh. Engine hiện chưa phải bộ binaural stereo hoàn chỉnh.

**Mục tiêu tổng quát:** có hàng đợi, chuyển bài, tua và chỉnh âm lượng thật; thống nhất phát audio bài hát hay âm tổng hợp; ghi nhận thời gian nghe thực tế phục vụ thống kê.

**Mã nguồn tham chiếu:** `frontend/services/audio-service.ts`, `frontend/components/moodflow/player/`, `frontend/app/index.tsx`.

### 6.2. Bản đồ Gene Âm nhạc — Music DNA

**Chức năng**

1. Radar Chart SVG cho 5 chỉ số: Năng lượng, Độ sâu, Tần số, Nhịp điệu, Độ tập trung.
2. Donut Chart SVG cho tỷ lệ Lo-fi, Ambient, Classical, Synthwave, Acoustic.
3. DnaSlider tinh chỉnh sở thích.
4. Hồ sơ định danh nhóm người nghe như Deep Thinker, Flow Seeker.

**Thống kê và hiện trạng**

- Đã có `RadarChart`, `DonutChart`, `DnaSlider`.
- Trang DNA hiện truyền cùng mảng **4 thể loại mẫu: R&B 42%, Pop 28%, Indie 18%, Rock 12%** cho radar/donut; chưa phải radar 5 chỉ số đã yêu cầu.
- Có 2 slider **Energy** và **Tempo**, giữ bằng state cục bộ; chưa lưu hoặc ảnh hưởng thuật toán tạo hành trình.
- Mood yêu thích và giờ nghe 22:00–00:00 là dữ liệu cố định.
- Chưa thấy đọc/ghi `user_dna_stats` hoặc thuật toán phân loại listener; `listener_type` trong schema không chứng minh đã có phân loại tự động.

**Mục tiêu:** tính DNA từ dữ liệu nghe thật, radar đủ 5 trục; phân bố thể loại phản ánh dữ liệu người dùng; lưu tinh chỉnh; có quy tắc giải thích và xác định nhóm người nghe.

**Mã nguồn tham chiếu:** `frontend/components/moodflow/music-dna/`, `DB_SCHEMA_THAT.md`.

## 7. Thành viên: Huy Hoàng

**Chức năng:** chưa có nội dung được giao trong danh sách ban đầu.

**Thống kê:** chưa có phạm vi, số đầu việc, tiêu chí nghiệm thu hoặc file phụ trách được xác nhận.

**Mục tiêu:** nhóm bổ sung phân công chính thức trước khi dùng tài liệu làm bảng đánh giá đóng góp. Không suy luận người viết code từ tên file hoặc tên xuất hiện trong giao diện.

## 8. Thành viên: Kim Oan

### 8.1. Chức năng và chỉ số thống kê cá nhân

| Chức năng | Nguồn dữ liệu dự kiến theo schema | Cách tính/mục tiêu |
|---|---|---|
| Tổng giờ nghe — Total Hours | `listening_history.listened_sec` | Tổng số giây nghe hợp lệ của user / 3600; chỉ làm tròn khi hiển thị |
| Thể loại yêu thích — Top Genre | `listening_history` → `tracks.genre` | Theo mô tả ban đầu: thể loại có nhiều bản ghi nghe hợp lệ nhất; nếu đổi sang tổng giây nghe cần ghi rõ tiêu chí |
| Nghệ sĩ nghe nhiều nhất — Top Artist | `listening_history` → `tracks.artist_id` → `artists` | Chốt xếp hạng theo tổng giây hoặc lượt nghe; khuyến nghị tổng giây, lượt nghe là thông tin bổ sung |
| Mood hay nghe nhất — Top Mood | `listening_history.journey_id` → `journeys.mood_from/mood_to` → `moods` | Chốt mood hiện tại hay mục tiêu và đơn vị đếm; không trộn hai loại mood trong cùng nhãn |

### 8.2. Hiện trạng đối chiếu

- Schema tham khảo có các bảng/cột phục vụ 4 chỉ số.
- Chưa thấy frontend/backend ghi `listening_history` hoặc truy vấn tổng hợp 4 chỉ số này.
- Giá trị tổng giờ nghe trên trang Statistics hiện là số mẫu, không phải kết quả cộng `listened_sec`.
- Backend `/api/tracks` dùng các trường `artist`, `album_cover_url`, `duration_seconds`, `is_active`, khác schema tham khảo có `artist_id`, `cover_url`, `duration_sec`, `deleted_at`. Cần đối chiếu schema đang triển khai trước khi viết truy vấn thống kê.

### 8.3. Mục tiêu/tiêu chí nghiệm thu

1. Mọi truy vấn giới hạn đúng `user_id`, không trộn lịch sử người dùng khác.
2. Player ghi số giây thực sự đã nghe; không tự cộng toàn bộ thời lượng bài khi chỉ mở hoặc chọn bài.
3. Xác định cách xử lý pause, skip, replay và tránh ghi trùng khi rời trang/đóng ứng dụng.
4. Người chưa có lịch sử thấy 0 giờ và “Chưa có dữ liệu” cho chỉ số xếp hạng.
5. Quy tắc hòa điểm và ngưỡng lượt nghe hợp lệ phải được thống nhất, áp dụng nhất quán.
6. Top Mood phải nêu rõ đếm theo lượt bài nghe hay số hành trình duy nhất; hai cách cho kết quả khác nhau.

**Phối hợp:** Kim Oan phụ trách công thức/tổng hợp 4 chỉ số; Đức Lợi phụ trách trình bày trang Statistics; Hồng Điệp cung cấp sự kiện và thời gian nghe từ player; Hoàng Việt bảo đảm định danh người dùng thống nhất. Đây là đề xuất ranh giới tích hợp từ các đầu việc đã giao, không thay đổi phân công chính thức.

## 9. Phụ thuộc và thứ tự hoàn thiện đề xuất

1. **Thống nhất auth và schema:** giải quyết `app_users`/`auth.users`/`profiles`, quyền truy cập và tên cột bài hát.
2. **Hoàn thiện player và nhật ký nghe:** phát thật, hàng đợi, đo thời gian, lưu `listening_history`.
3. **Hoàn thiện bộ sinh hành trình:** chọn bài theo mood/activity, tối ưu tổng thời lượng và đường năng lượng.
4. **Lưu tương tác:** yêu thích, hành trình, bài viết, lượt thích và bình luận.
5. **Tổng hợp dữ liệu thật:** các chỉ số cá nhân, biểu đồ, streak, Music DNA.
6. **Hoàn thiện UX và nghiệm thu:** responsive, trạng thái dữ liệu, tài liệu và kiểm thử xuyên suốt.

## 10. Checklist nghiệm thu chung

- [ ] Home có đúng 8 mood, 4 activity, 4 mốc thời lượng và 2 trường mood cập nhật đúng.
- [ ] Journey 30 phút có tổng thời lượng bài 28–33 phút, không chỉ hiển thị nhãn 30 phút.
- [ ] Phát hành trình tự chuyển bài; play/pause/next/prev/volume/seek điều khiển âm thanh thật.
- [ ] Thả tim và lưu hành trình tồn tại sau khi mở lại ứng dụng.
- [ ] Chưa đăng nhập không vào trang riêng; đăng xuất ở mọi vị trí đều xóa phiên.
- [ ] Tên người dùng là dữ liệu thật; màn hình thành công có đếm ngược 3 giây.
- [ ] Đăng ký tạo đúng hồ sơ; cấu hình được lưu và áp dụng lại.
- [ ] Thống kê, streak và 4 chỉ số cá nhân lấy dữ liệu thật, tách biệt theo user.
- [ ] Cộng đồng có đăng bài/tim/bình luận, 3 tab lọc và phân trang 10 bài/lần.
- [ ] Music DNA có radar 5 chỉ số và quy tắc phân loại người nghe rõ ràng.
- [ ] Kiểm tra giao diện tại 375/768/1280/1920px; player không che nội dung.
- [ ] Các trang chính có trạng thái tải/rỗng/lỗi; README và mã mẫu được xử lý theo kế hoạch.
- [x] Kiểm tra TypeScript frontend bằng `tsc --noEmit` không báo lỗi tại thời điểm lập tài liệu.

Các ô chưa đánh dấu là tiêu chí chưa được xác nhận đạt, không mặc định là hoàn toàn chưa có code. Đợt lập tài liệu này không chạy kiểm thử đăng ký, phát nhạc, thao tác cơ sở dữ liệu, thông báo hay kiểm tra trực quan trên các kích thước màn hình.
