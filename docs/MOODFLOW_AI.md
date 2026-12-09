# MoodFlow AI

## Luồng xử lý

Frontend gửi yêu cầu nghe nhạc đến `POST /api/ai/assistant` với phiên đăng nhập MoodFlow. Backend chuẩn hóa tiếng Việt, nhận diện sở thích và phủ định, rồi xử lý ngay các trường hợp có độ tin cậy cao. Với câu cần diễn giải, Provider Manager lần lượt thử Cloudflare Workers AI, Gemini và Groq. Kết quả phải qua schema JSON trước khi được kết hợp với điều kiện người dùng đã nhập. Rule-based trả lời khi các provider ngoài không khả dụng. [API và hội thoại](../backend/modules/ai/routes.cjs) · [Bộ phân tích](../backend/modules/ai/rule-intent.cjs) · [Schema](../backend/modules/ai/intent-schema.cjs) · [Provider Manager](../backend/modules/ai/provider-manager.cjs)

Backend tìm bài trong Supabase, áp dụng điều kiện loại trừ, rồi xếp hạng theo metadata, Music DNA, lượt nghe, yêu thích và phản hồi có sẵn. Backend kiểm tra bản ghi còn hoạt động và nguồn âm thanh được chấp nhận trước khi trả kết quả. Yêu cầu TikTok đang thịnh hành dùng bảng xếp hạng gần đây. Yêu cầu TikTok đời đầu dùng ghi nhận lịch sử. Khi có ít bài hoặc không có dữ liệu BPM, không lời hay xu hướng, kết quả phụ thuộc vào điều kiện bắt buộc và dữ liệu thực tế. [Recommendation Engine](../backend/modules/ai/recommendation.cjs)

Music Journey dùng bốn chặng theo hoạt động, chọn từ các bài hợp lệ và tính thời lượng thực tế theo bản thu. Người dùng có thể xem bản nháp, đổi bài rồi lưu. API kho nhạc hỗ trợ phân trang bằng ID. Trợ lý Hybrid truy vấn và xếp hạng kho ở backend. Chế độ cũ tái sử dụng thư viện đã tải nếu có. [Music Journey Engine](../backend/modules/ai/journey-engine.cjs) · [API kho và hành trình](../backend/journey-api.js)

## Chạy thử

Chạy backend và frontend trong hai terminal từ thư mục dự án. Dùng ứng dụng web tại `http://localhost:8081` và đăng nhập MoodFlow.

```powershell
npm.cmd --prefix backend start
npm.cmd --prefix frontend run web
```

Thử lần lượt “Cho tao nghe nhạc Jack”, “Vẫn như lúc nãy nhưng bỏ remix”, “Đổi bài khác”. Trong **Tùy chỉnh hành trình**, thử 25 hoặc 90 phút, tạo bản nháp và kiểm tra tổng thời lượng bản thu. Tài khoản admin có mục **Quản trị MoodFlow AI** trong **Cài đặt & Đăng xuất**.

Thử thêm “Tao muốn nghe nhạc Tết”, “Nhạc giống Nhập Ngũ Mất Em” và “Cho tao nhạc trẻ thời 2015–2020”. Kết quả nêu rõ khi dùng một bản phối làm tham chiếu hoặc gợi ý bản thu gần chủ đề. [Chủ đề và khoảng năm](../backend/modules/ai/music-themes.cjs)

`AI_ENABLED=false` trả giao diện trợ lý về luồng cũ. Khi `AI_ENABLED=true` và các provider ngoài chưa được cấu hình, Hybrid AI sử dụng Rule-based và Recommendation Engine của backend.

## Cấu hình provider miễn phí

Đặt cấu hình trong `backend/.env` dựa trên [mẫu biến môi trường](../backend/.env.example), rồi khởi động lại backend. Dùng tài khoản hoặc project riêng thuộc gói miễn phí đủ điều kiện. Mỗi biến xác nhận gói miễn phí chỉ nên bật sau khi đã kiểm tra gói trong dashboard tương ứng.

| Provider | Model mặc định | Thiết lập |
| --- | --- | --- |
| Cloudflare Workers AI | `@cf/google/gemma-4-26b-a4b-it` | Lấy Account ID và API token có quyền Workers AI. Điền `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_AI_API_TOKEN` và đặt `CLOUDFLARE_AI_FREE_PLAN=true` cho Workers Free. [Model](https://developers.cloudflare.com/ai/models/%40cf/google/gemma-4-26b-a4b-it/) · [REST API](https://developers.cloudflare.com/workers-ai/get-started/rest-api/) · [Hạn mức](https://developers.cloudflare.com/workers-ai/platform/pricing/) |
| Google Gemini | `gemini-3.1-flash-lite` | Tạo khóa từ Google AI Studio với project Free Tier, điền `GEMINI_API_KEY` và đặt `GEMINI_AI_FREE_PLAN=true`. `GEMINI_AI_ALLOW_UNPAID_DATA=true` bật xử lý đầu vào phù hợp với điều khoản Unpaid Services. [Giá và dữ liệu](https://ai.google.dev/gemini-api/docs/pricing) · [Điều khoản](https://ai.google.dev/gemini-api/terms) |
| Groq | `qwen/qwen3.8-27b` | Tạo API key trong Groq Console ở gói Free. Điền `GROQ_API_KEY` và đặt `GROQ_AI_FREE_PLAN=true`. [Model](https://console.groq.com/docs/models) · [Structured Outputs](https://console.groq.com/docs/structured-outputs) · [Hạn mức](https://console.groq.com/docs/rate-limits) · [Dữ liệu](https://console.groq.com/docs/your-data) |

Cloudflare Workers Free có 10.000 Neurons/ngày. Gemini và Groq áp các hạn mức theo model, gói và project. Xem dashboard để biết hạn mức đang được cấp. Gemini Unpaid Services có điều kiện về loại dữ liệu, khu vực và đối tượng sử dụng. Khóa và cấu hình Cloudflare R2 dùng cho âm thanh là phần riêng với inference. [Cloudflare](https://developers.cloudflare.com/workers-ai/platform/pricing/) · [Gemini](https://ai.google.dev/gemini-api/docs/rate-limits) · [Groq](https://console.groq.com/docs/rate-limits)

Code chỉ gọi model trong danh sách model miễn phí đã xác minh và yêu cầu ứng dụng xác nhận đang sử dụng gói Free. `AI_FREE_ONLY=false` cũng không mở chế độ trả phí. Giới hạn lượt gọi tính cả retry và probe. Có timeout từng lần gọi và deadline toàn chuỗi, retry có giới hạn, exponential backoff, cooldown khi 429 và circuit breaker khi provider liên tục lỗi. Cache phân tích ý định có TTL, khóa theo tài khoản và tách khỏi kết quả gợi ý cá nhân. Quản trị hiển thị số lượt tại tiến trình và quota từ header khi provider cung cấp. Nếu thiếu quota hoặc token, dashboard hiển thị chưa xác định.

## Database và dữ liệu phát

Migrations được cung cấp riêng để kiểm tra trước khi áp dụng lên Supabase.

- [Metadata, phản hồi và RPC phân trang](../supabase/migrations/202612080001_moodflow_ai_recommendations.sql). Bổ sung các bảng riêng cho metadata/rating và truy vấn kho có index. Engine có chế độ tương thích bằng views hiện tại khi migration chưa có. Phản hồi có hiệu lực trong hội thoại và tồn tại qua phiên khi bảng phản hồi đã được tạo.
- [Đồng bộ nguồn, chủ đề và xu hướng](../supabase/migrations/202612080002_moodflow_catalog_evidence.sql). Sau khi Supabase có hai migration metadata, chạy `node backend/modules/ai/sync-catalog-evidence.cjs` để đồng bộ các bản thu có ID và tiêu đề khớp. Dữ liệu chủ đề có sẵn trong backend trước khi đồng bộ. [Nguồn metadata](../backend/modules/ai/catalog-topic-evidence.jsonl)
- [Playlist và RPC lưu playlist](../backend/sql/20261208_moodflow_ai_playlists.sql). Tạo bảng playlist chỉ dành cho backend và giới hạn 50 playlist mỗi người. Cần migration này để lưu và đọc playlist riêng.

MoodFlow sử dụng dữ liệu hiện có trong Supabase và đọc file MP3 từ R2. Nếu có danh mục JSONL đã xác minh, backend có thể bổ sung tag, phiên bản và bảng xếp hạng qua `AI_CATALOG_METADATA_PATH`. Khi triển khai trên máy khác, cung cấp dữ liệu tương đương trong bảng metadata hoặc chuyển danh mục riêng vào máy chủ. Dữ liệu chưa có bằng chứng được giữ ở trạng thái chưa xác định. Trợ lý chỉ gửi câu đã qua bộ lọc và tập điều kiện ngắn đến provider. Lịch sử nghe, danh mục đầy đủ và thông tin tài khoản được xử lý trên backend.

Danh sách mở rộng ngày 08/12/2026 gồm các bản thu đang chờ xác nhận quyền sử dụng. Kho phát đọc bản ghi đã xuất bản trên Supabase. Các bản bổ trợ CC0 được ghi tên nguồn và nhãn bản AI. [Danh sách chờ](moodflow-catalog/expansion-20261208.jsonl) · [Báo cáo kiểm kê](moodflow-catalog/expansion-20261208-report.json) · [Giấy phép CC0 của Songly.Gift](https://songly.gift/vi/app/free/license)

## Phạm vi kiểm chứng và giới hạn

- Provider ngoài được kiểm thử bằng mock cho timeout, JSON lỗi, quota, retry, cache, circuit breaker và fallback. Cần khóa Free hợp lệ để kiểm tra thật bằng nút **Kiểm tra kết nối** trong mục admin.
- Conversation, cache, cấu hình bật/tắt/thứ tự từ admin và đồng hồ giới hạn lượt gọi nằm trong bộ nhớ của một tiến trình. Khi restart, mặc định quay về cấu hình backend. Môi trường nhiều replica cần kho quota và cấu hình dùng chung trước khi vận hành.
- Tìm kiếm kho dùng phân trang và cache backend. Bộ xếp hạng Node có kiểm thử giả lập tới 100.000 bản ghi. Chưa đo tải sản xuất ở quy mô này. Một số yêu cầu không lời hoặc thịnh hành có thể trả ít bài vì metadata cần được kiểm chứng.
- Tiến hành kiểm thử cục bộ và đọc Supabase/R2 đang chạy. Những migration mới chưa được áp dụng vào Supabase thật trong lượt này.

## Tệp trong bản triển khai

**Tạo mới**

- Backend trong `backend/modules/ai/` gồm `routes.cjs`, `rule-intent.cjs`, `intent-schema.cjs`, `provider-manager.cjs`, `recommendation.cjs`, `catalog-metadata.cjs` và `journey-engine.cjs`.
- Kiểm thử backend trong cùng thư mục gồm `routes.test.cjs`, `provider-manager.test.cjs`, `recommendation.test.cjs`, `recommendation-db.test.cjs` và `playlists-db.test.cjs`.
- Frontend gồm `HybridAssistantResults.tsx`, `AiAdminPanel.tsx`, `services/hybrid-ai.ts`, `services/hybrid-journey.ts` và `tests/player/hybrid-ai-client.test.cjs`.
- Cấu hình và dữ liệu gồm `backend/.env.example`, hai migration SQL nêu trên và tài liệu này.

**Chỉnh sửa**

- Backend gồm `index.js`, `journey-api.js`, `music-library-api.js` cùng test `journey-api.test.js` và `music-library-api.test.js`.
- Frontend gồm `app/index.tsx`, `AIAssistantModal.tsx`, `JourneyPage.tsx`, `SettingsPage.tsx`, `SessionFeedbackModal.tsx`, `PlayerContext.tsx`, `api-client.ts`, `journey-generator.ts` và `journey-service.ts`.
- `.gitignore` cho phép theo dõi mẫu backend và migration công khai. File `.env` thật và dữ liệu cục bộ vẫn nằm trong phần ignore.
