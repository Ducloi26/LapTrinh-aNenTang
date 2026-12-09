# BÀI TIỂU LUẬN

**TRƯỜNG: [Bổ sung tên trường]**

**KHOA/BỘ MÔN: [Bổ sung thông tin]**

**HỌC PHẦN: [Bổ sung tên học phần]**

**ĐỀ TÀI**

**PHÂN TÍCH VÀ XÂY DỰNG ỨNG DỤNG MOODFLOW — CÁ NHÂN HÓA HÀNH TRÌNH ÂM NHẠC THEO CẢM XÚC**

Giảng viên hướng dẫn: [Bổ sung họ tên]

Nhóm thực hiện: Đức Lợi — Hoàng Việt — Hồng Điệp — Huy Hoàng — Kim Oan

Lớp: [Bổ sung lớp] · Nhóm: [Bổ sung số nhóm]

Mã số sinh viên: [Bổ sung tương ứng từng thành viên]

Địa điểm: [Bổ sung] — Năm 2026

<!-- pagebreak -->

## TÓM TẮT

MoodFlow là dự án ứng dụng âm nhạc theo cảm xúc, tổ chức trải nghiệm nghe thành một hành trình chuyển tiếp giữa trạng thái hiện tại và trạng thái mong muốn. Khác với cách chọn nhạc chỉ dựa trên thể loại, dự án kết hợp lựa chọn tâm trạng, hoạt động và thời lượng để trình bày một lộ trình gồm bốn giai đoạn. Giao diện được xây dựng bằng React Native và Expo, backend sử dụng Express, trong khi Supabase được tích hợp cho truy cập dữ liệu và một phần quản lý phiên.

Tiểu luận phân tích yêu cầu, kiến trúc, mô hình dữ liệu và các mô-đun chính dựa trên mã nguồn đang có trong dự án. Kết quả cho thấy hệ thống đã hình thành khung giao diện, bộ hằng số nghiệp vụ, luồng tạo hành trình và bộ tổng hợp âm thanh trên trình duyệt. Tuy nhiên, nhiều chức năng cá nhân hóa, thống kê, cộng đồng và lưu trữ vẫn ở mức mô phỏng hoặc chưa kết nối xuyên suốt. Trường hợp hành trình 30 phút được phân tích trực tiếp cho thấy thời lượng khung hiển thị chưa trùng tổng thời lượng bài hát.

Trên cơ sở đó, bài viết đề xuất lộ trình hoàn thiện theo hướng thống nhất xác thực và schema, xây dựng bộ phát có nhật ký nghe, cải tiến thuật toán chọn bài và thay dữ liệu mẫu bằng số liệu thực. Tiểu luận không coi các thông điệp thư giãn hoặc “trị liệu” trong giao diện là bằng chứng về hiệu quả điều trị y khoa.

**Từ khóa:** MoodFlow; React Native; Expo; hành trình âm nhạc; cảm xúc; Web Audio API; Supabase.

## MỤC LỤC

Mở đầu

Chương 1. Cơ sở lý thuyết và công nghệ

Chương 2. Phân tích yêu cầu hệ thống

Chương 3. Thiết kế kiến trúc và cơ sở dữ liệu

Chương 4. Phân tích triển khai theo mã nguồn

Chương 5. Kiểm tra, đánh giá và thảo luận

Chương 6. Tổ chức thực hiện và hướng phát triển

Kết luận

Tài liệu tham khảo

Phụ lục A. Cấu trúc dự án và hướng dẫn khởi chạy

Phụ lục B. Ma trận truy vết chức năng

<!-- pagebreak -->

## MỞ ĐẦU

### 1. Lý do chọn đề tài

Trong học tập và làm việc, người dùng thường tìm đến âm nhạc để tạo không gian tập trung, nghỉ ngơi hoặc điều chỉnh nhịp sinh hoạt. Việc lựa chọn bài hát thủ công lại có thể làm gián đoạn hoạt động đang thực hiện. Một danh sách nhạc cố định cũng không luôn phù hợp với sự khác nhau giữa tâm trạng ban đầu, mục tiêu nghe và quỹ thời gian của mỗi người. Từ nhu cầu đó, đề tài MoodFlow đặt ra bài toán tổ chức trải nghiệm nghe theo ngữ cảnh thay vì chỉ cung cấp một tập bài hát để lựa chọn.

Ý tưởng trung tâm của dự án là biểu diễn trải nghiệm nghe như một hành trình: người dùng xác định mình đang cảm thấy thế nào, muốn tiến đến trạng thái nào, đang làm gì và có bao nhiêu thời gian. Ứng dụng sử dụng những thông tin này để tạo khung chuyển tiếp bốn giai đoạn, kèm hình ảnh trực quan và giải thích đề xuất. Cách tiếp cận này tạo cơ hội vận dụng lập trình đa nền tảng, quản lý trạng thái, thiết kế dữ liệu và xử lý âm thanh trong cùng một sản phẩm.

### 2. Mục tiêu nghiên cứu và xây dựng

Mục tiêu tổng quát là phân tích và xây dựng một nguyên mẫu ứng dụng cá nhân hóa hành trình âm nhạc theo cảm xúc. Các mục tiêu cụ thể gồm chuẩn hóa danh mục mood và activity; thiết kế luồng lựa chọn; tổ chức hành trình bốn giai đoạn; xây dựng giao diện phát nhạc; định hướng thống kê lịch sử nghe, Music DNA và tương tác cộng đồng. Bên cạnh triển khai giao diện, đề tài cần đánh giá khoảng cách giữa yêu cầu và hành vi thực tế của chương trình.

Trong tiểu luận này, “cá nhân hóa” được hiểu theo mức độ mà mã nguồn thực sự hỗ trợ. Việc thay đổi lời giải thích theo mood không đồng nghĩa hệ thống đã phân tích sở thích lâu dài; việc có biểu đồ không đồng nghĩa dữ liệu biểu đồ đã được tính từ lịch sử. Cách xác định này giúp báo cáo phản ánh đúng kết quả kỹ thuật thay vì đồng nhất bản thiết kế với sản phẩm hoàn thiện.

### 3. Đối tượng, phạm vi và phương pháp

Đối tượng khảo sát là mã nguồn frontend, backend và các tài liệu schema trong kho dự án MoodFlow tại thời điểm lập báo cáo ngày 03/11/2026. Phạm vi bao gồm cấu trúc ứng dụng, xử lý xác thực, danh mục nghiệp vụ, thuật toán tạo hành trình, trình phát, Music DNA, cộng đồng, cài đặt và thống kê. Bài viết không công bố kết quả nghiên cứu người dùng, hiệu quả điều trị, kiểm thử tải hoặc kiểm thử tích hợp cơ sở dữ liệu vì chưa có dữ liệu kiểm chứng cho các nội dung này.

Phương pháp thực hiện là đọc mã nguồn, truy vết dữ liệu từ thành phần giao diện đến hàm xử lý, đối chiếu với đặc tả nhóm và phân tích các trường hợp đầu vào cụ thể. Kiểm tra TypeScript được thực hiện bằng lệnh không sinh mã đầu ra. Các kết luận về dữ liệu thật và lưu trữ được tách khỏi kết luận về giao diện; những yếu tố phụ thuộc môi trường Supabase được ghi nhận là cần kiểm chứng.

### 4. Ý nghĩa của đề tài

Về học tập, dự án giúp nhóm tiếp cận một hệ thống có nhiều lớp và nhiều trạng thái tương tác, từ đầu vào người dùng đến dữ liệu lưu trữ và phản hồi âm thanh. Về ứng dụng, nguyên mẫu mô tả một cách tiếp cận có định hướng cho trải nghiệm nghe theo ngữ cảnh. Giá trị hiện tại nằm ở thiết kế luồng sử dụng và nền tảng triển khai, chưa phải ở việc chứng minh tác dụng lâm sàng của âm nhạc.

## CHƯƠNG 1. CƠ SỞ LÝ THUYẾT VÀ CÔNG NGHỆ

### 1.1. Biểu diễn cảm xúc bằng energy và valence

Trong phạm vi phần mềm, cảm xúc được biểu diễn bằng các nhãn mood đi kèm hai giá trị số. Energy mô tả mức kích hoạt hoặc cường độ mong muốn của trải nghiệm, còn valence mô tả chiều tích cực của trạng thái theo mô hình do dự án quy ước. Hai giá trị nằm trong khoảng 0–100 và là siêu dữ liệu phục vụ thiết kế gợi ý. Chúng không phải chỉ số sức khỏe đo từ cơ thể và không phải kết quả chẩn đoán tâm lý.

Việc lượng hóa mood tạo điều kiện tính toán một đường chuyển tiếp giữa điểm bắt đầu và điểm mục tiêu. Tuy nhiên, một mô hình biểu diễn chỉ có ý nghĩa vận hành khi thuật toán chọn bài thực sự sử dụng các giá trị đó. Trong phiên bản hiện tại, đường xem trước đã dùng energy, nhưng bộ sinh danh sách chưa chọn bài bằng khoảng cách energy/valence; đây là sự khác biệt quan trọng giữa mô hình ý tưởng và thuật toán đã triển khai [1], [2].

### 1.2. Đặc trưng âm nhạc và ngữ cảnh hoạt động

Nhịp độ bài hát được biểu diễn bằng BPM, tức số phách trong một phút. Dự án gắn mỗi activity với một khoảng BPM và cờ cho phép lời. Chẳng hạn, thiền và ngủ được cấu hình không cho phép lời, trong khi tập luyện có dải BPM cao hơn. Những cấu hình này là quy tắc nghiệp vụ của hệ thống, không phải quy chuẩn bảo đảm phù hợp cho mọi người dùng.

Các đặc trưng như năng lượng, valence, mức độ nhạc cụ hay cường độ giọng hát xuất hiện trong schema tham khảo. Về nguyên tắc, chúng có thể được dùng để chấm điểm mức phù hợp của một bài đối với stage. Mã nguồn hiện có chưa chứng minh một mô hình học máy hoặc quy trình trích xuất tự động các đặc trưng từ tín hiệu âm thanh.

### 1.3. React Native, Expo và TypeScript

React Native cho phép xây dựng giao diện theo mô hình component và quản lý trạng thái bằng React. Expo cung cấp môi trường phát triển và tích hợp nền tảng, còn Expo Router tổ chức các tuyến giao diện dựa trên tệp [9], [10]. Dự án khai báo Expo SDK 54, React 19.1.0 và React Native 0.81.5 trong `frontend/package.json`.

TypeScript được sử dụng để định nghĩa các tập ID hợp lệ và hình dạng dữ liệu. Các kiểu `MoodId`, `ActivityId`, `StageKey`, `DurationMinutes` và `JourneySelection` giảm nguy cơ truyền sai giá trị giữa các thành phần. Dù vậy, kiểm tra kiểu không thay thế kiểm tra nghiệp vụ: một hàm có thể trả đúng kiểu Journey nhưng vẫn không đáp ứng thời lượng âm nhạc mà người dùng yêu cầu.

### 1.4. Express, bcrypt và JWT

Express đóng vai trò máy chủ HTTP cung cấp các endpoint đăng ký, đăng nhập và đọc danh mục. Backend dùng bcrypt để băm mật khẩu với salt, sau đó dùng JWT biểu diễn thông tin đăng nhập có thời hạn. Hai cơ chế giải quyết các vấn đề khác nhau: bcrypt tránh lưu mật khẩu nguyên văn, còn JWT cho phép truyền tuyên bố định danh giữa các bên.

Một luồng JWT đầy đủ cần kiểm tra chữ ký và thời hạn token ở các API được bảo vệ. Chỉ tạo token ở endpoint đăng nhập hoặc kiểm tra sự tồn tại của token trong localStorage chưa đủ tạo thành hệ thống phân quyền. Đây là nội dung cần được hoàn thiện khi đưa nguyên mẫu ra ngoài môi trường phát triển [4], [12].

### 1.5. Supabase và Web Audio API

Supabase cung cấp giao diện truy cập cơ sở dữ liệu PostgreSQL và dịch vụ xác thực. Frontend có client cấu hình lưu phiên qua localStorage trên web và AsyncStorage trên mobile. Khả năng lưu phiên của client chỉ áp dụng đúng khi luồng đăng nhập tạo ra session tương thích; JWT tự cấp của Express không tự trở thành Supabase Auth session [5], [11].

Web Audio API cho phép kết nối các nút âm thanh như oscillator và gain để tạo hoặc xử lý âm trên trình duyệt [13]. MoodFlow dùng khả năng này để tổng hợp hai dao động. Cần phân biệt tổng hợp âm với phát một tệp nhạc: hiển thị tên một bài rồi phát oscillator không đồng nghĩa ứng dụng đang phát bản ghi của bài đó.

## CHƯƠNG 2. PHÂN TÍCH YÊU CẦU HỆ THỐNG

### 2.1. Đối tượng sử dụng và bài toán nghiệp vụ

Đối tượng dự kiến là người cần một không gian âm nhạc cho làm việc, thiền, tập luyện hoặc ngủ. Người dùng muốn thao tác nhanh, hiểu được hướng chuyển cảm xúc và có thể theo dõi hoạt động nghe của bản thân. Bài toán của hệ thống là chuyển các lựa chọn đơn giản này thành một hành trình có cấu trúc, đồng thời quản lý tài khoản và dữ liệu cá nhân một cách nhất quán.

Trong thiết kế mong muốn, khách chưa đăng nhập chỉ sử dụng các màn hình xác thực, còn người đã đăng nhập được truy cập các chức năng cá nhân. Đây là yêu cầu nghiệp vụ, chưa phải hành vi được bảo đảm bởi bản mã hiện tại, do state `authed` đang được khởi tạo bằng `true` tại màn hình chính [3].

### 2.2. Các nhóm yêu cầu chức năng

| Nhóm | Yêu cầu chính | Đầu ra mong muốn |
|---|---|---|
| Xác thực | Đăng ký, đăng nhập, khôi phục phiên, đăng xuất | Tài khoản hợp lệ và dữ liệu gắn đúng người dùng |
| Trang chủ | Chọn mood hiện tại/mục tiêu, activity, duration | Một cấu hình `JourneySelection` hợp lệ |
| Hành trình | Sinh bốn stage, xem bài, phát, lưu, tạo lại | Danh sách phù hợp mục tiêu và thời lượng thực |
| Trợ lý | Phân tích mô tả người dùng | Lựa chọn mood/activity/duration để tạo hành trình |
| Phát nhạc | Play/Pause, Next/Prev, volume, seek | Âm thanh và trạng thái UI đồng bộ |
| Cá nhân | Thư viện, lịch sử, yêu thích, Music DNA | Hồ sơ nghe nhạc và sở thích được lưu |
| Thống kê | Biểu đồ giờ/tuần, streak, chỉ số tổng quan | Tổng hợp dữ liệu thực theo tài khoản |
| Cộng đồng | Đăng bài, tim, bình luận, lọc và phân trang | Bảng tin dữ liệu thật, 10 bài/lần |
| Cài đặt | Hồ sơ, âm thanh, nhắc nhở | Thiết lập được lưu và áp dụng lại |

### 2.3. Danh mục cảm xúc, hoạt động và thời lượng

Hệ thống chuẩn hóa tám mood trong một tệp hằng số chung. Mỗi mood có ID, nhãn, emoji, màu, lời mô tả, energy và valence. Cách tập trung cấu hình này giúp các màn hình dùng cùng một tập giá trị và hạn chế sự sai khác giữa giao diện với xử lý nghiệp vụ [1].

| Mood | ID | Energy | Valence |
|---|---|---:|---:|
| Tập trung sâu | `deep_focus` | 45 | 50 |
| Thư giãn & Bình yên | `calm_unwind` | 20 | 60 |
| Bùng nổ năng lượng | `energy_boost` | 90 | 80 |
| Chữa lành & Vỗ về | `heartbreak_healing` | 30 | 25 |
| Khơi nguồn sáng tạo | `creative_spark` | 65 | 75 |
| Lắng đọng & Trầm tư | `melancholy_chill` | 25 | 35 |
| Hân hoan phấn chấn | `euphoric_bliss` | 85 | 95 |
| Giai điệu đêm khuya | `night_serenade` | 15 | 45 |

| Activity | ID | BPM cấu hình | Cho phép lời |
|---|---|---|---|
| Làm việc sâu | `deep_work` | 60–100 | Có |
| Thiền định | `meditation` | 40–70 | Không |
| Tập luyện | `workout` | 120–170 | Có |
| Giấc ngủ | `sleep` | 40–60 | Không |

Người dùng có bốn lựa chọn thời lượng: 15, 30, 45 và 60 phút. Đây là thời lượng yêu cầu cho hành trình, cần được phân biệt với tổng thời lượng bài thật và thời gian thực sự đã nghe. Ba đại lượng này có thể khác nhau khi thuật toán chọn bài chưa tối ưu, người dùng tạm dừng hoặc bỏ qua bài.

### 2.4. Luồng sử dụng tiêu biểu

Luồng nghiệp vụ dự kiến bắt đầu bằng đăng nhập hoặc đăng ký. Sau khi được xác thực, người dùng vào Trang chủ, chọn cảm xúc ban đầu, hoạt động, cảm xúc mục tiêu và thời lượng. Hệ thống hiển thị đường chuyển tiếp, sau đó tạo Journey khi người dùng xác nhận. Người dùng nghe từng bài hoặc toàn bộ hành trình, lưu nội dung yêu thích và xem lịch sử sau quá trình sử dụng.

Luồng thay thế sử dụng trợ lý: người dùng nhập câu mô tả, bộ phân tích tạo cấu hình lựa chọn và chuyển sang quy trình tạo Journey. Ở phiên bản hiện tại, phân tích bằng từ khóa là cơ chế thực tế của luồng này. Các tương tác cộng đồng và thống kê dữ liệu nghe là những phần cần nối tiếp để hoàn chỉnh vòng đời trải nghiệm.

### 2.5. Yêu cầu phi chức năng

Giao diện cần thích ứng với các kích thước 375, 768, 1280 và 1920px; thanh phát cố định không được che nội dung. Các màn hình truy vấn dữ liệu cần thể hiện rõ trạng thái đang tải, chưa có dữ liệu và thất bại. Yêu cầu đa nền tảng cần được kiểm chứng cho từng tính năng, đặc biệt là âm thanh và SVG, thay vì suy luận từ việc dự án dùng React Native.

Về dữ liệu, mọi thông tin riêng phải giới hạn theo user, token phải được kiểm tra tại điểm truy cập và đầu vào phải được xác thực cả frontend lẫn backend. Về minh bạch, các số liệu mẫu phải được phân biệt với số liệu thực; ứng dụng không nên biểu thị phần trăm “cải thiện tâm trạng” như kết quả sức khỏe khi chưa có phương pháp đo phù hợp.

## CHƯƠNG 3. THIẾT KẾ KIẾN TRÚC VÀ CƠ SỞ DỮ LIỆU

### 3.1. Kiến trúc tổng thể

Kho dự án được chia thành frontend và backend. Frontend tổ chức component theo nhóm tính năng; các service giữ phần logic sinh hành trình, phân tích prompt, truy cập danh mục và tổng hợp âm thanh. Backend Express tập trung endpoint trong `backend/index.js`. Cách chia này thuận lợi cho nguyên mẫu nhỏ, nhưng việc giữ nhiều state điều phối và handler trong `frontend/app/index.tsx` sẽ làm tăng độ phụ thuộc khi bổ sung hàng đợi, lịch sử và đồng bộ tài khoản.

Luồng kết nối hiện tại có thể mô tả bằng ba tuyến: giao diện xác thực gọi Express; service danh mục và hồ sơ gọi Supabase trực tiếp; giao diện tạo hành trình gọi thuật toán cục bộ rồi phát WebAudioSynth. Do vậy, chưa thể mô tả toàn bộ sản phẩm là một chuỗi frontend → backend → database thống nhất. Sự kết hợp nhiều tuyến cần được kiểm soát bằng một mô hình định danh và phân quyền chung.

**Sơ đồ luồng hiện có:** Người dùng → Frontend Expo → (1) Express Auth → app_users/JSON; (2) Supabase client → danh mục/profiles; (3) generateJourney cục bộ → Journey UI → WebAudioSynth.

### 3.2. Tổ chức trạng thái và điều hướng

Màn hình chính giữ các state `page`, `collapsed`, `state`, `journey`, `nowPlaying` và `playing`. `state` là cấu hình lựa chọn; `journey` là kết quả sinh; `nowPlaying` là metadata bài được chọn. Component con nhận dữ liệu và callback từ màn hình chính, tạo thành mô hình truyền dữ liệu từ trên xuống.

Điều hướng tính năng chính dựa vào state `page` và một câu lệnh switch, trong khi Expo Router vẫn quản lý các route cấp ứng dụng như index, auth, tabs và modal. Điều này có nghĩa các trang Home, DNA hoặc Statistics bên trong màn hình chính chưa phải mỗi trang một route độc lập. Thiết kế hiện tại đủ cho nguyên mẫu, nhưng deep link, khôi phục vị trí hoặc bảo vệ route cần được xử lý thêm nếu trở thành yêu cầu chính thức.

### 3.3. Mô hình dữ liệu tham khảo

Schema trong `DB_SCHEMA_THAT.md` mô tả 17 bảng, có thể chia thành các nhóm sau. Tệp tự cảnh báo chỉ dùng làm ngữ cảnh; thứ tự bảng và ràng buộc không bảo đảm chạy trực tiếp. Vì thế, mô hình dưới đây là kết quả phân tích thiết kế được ghi trong kho, không phải xác nhận trạng thái database đang vận hành [8].

| Nhóm | Bảng | Vai trò |
|---|---|---|
| Định danh | `profiles`, `app_users` | Hồ sơ và tài khoản theo hai cơ chế hiện có |
| Danh mục | `moods`, `activities` | Quy ước cảm xúc và hoạt động |
| Âm nhạc | `artists`, `tracks`, `track_features`, `track_mood_scores` | Nghệ sĩ, bài hát và đặc trưng |
| Hành trình | `journeys`, `journey_tracks` | Cấu hình hành trình và thứ tự bài/stage |
| Dữ liệu cá nhân | `user_favorites`, `listening_history`, `user_dna_stats` | Yêu thích, thời gian nghe và hồ sơ DNA |
| Cộng đồng | `community_posts`, `post_likes`, `post_comments` | Nội dung và tương tác |
| Trợ lý | `ai_prompt_logs` | Nhật ký prompt và kết quả phân tích dự kiến |

Các quan hệ đáng chú ý gồm artists–tracks theo một-nhiều; tracks–track_features theo một-một; journeys–journey_tracks theo một-nhiều. `journey_tracks` còn lưu stage và vị trí, cho phép khôi phục trật tự phát. `listening_history` liên kết user, track và journey, đồng thời lưu `listened_sec`, `completed`, `skipped`, `played_at`. Đây là nền tảng dữ liệu cần thiết cho thống kê nghe thực tế.

### 3.4. Bất nhất giữa mô hình và lớp truy cập

Trong schema tham khảo, `profiles.id` và nhiều trường `user_id` tham chiếu `auth.users`, còn backend đăng ký tài khoản vào `app_users` hoặc JSON. Hai không gian ID này không tự đồng bộ. Nếu một người đăng ký qua backend rồi frontend truy vấn profile bằng Supabase Auth, hệ thống chưa có căn cứ để coi hai bên là cùng một định danh.

Ngoài ra, `/api/tracks` truy vấn `artist`, `album_cover_url`, `duration_seconds`, `is_active`, trong khi schema tham khảo dùng `artist_id`, `cover_url`, `duration_sec`, `deleted_at`. Nếu database triển khai giống schema tham khảo, câu truy vấn cần được điều chỉnh; nếu database dùng cấu trúc khác, tài liệu schema cần cập nhật. Báo cáo không khẳng định truy vấn đã thất bại trên máy chủ vì chưa thực hiện kiểm thử môi trường đó.

### 3.5. Định hướng thiết kế thống kê

Tổng giờ nghe nên được tính bằng tổng `listened_sec` hợp lệ của user chia 3600. Top Genre, theo mô tả nhóm, là thể loại có nhiều lượt nghe hợp lệ nhất; Top Artist cần chốt cách xếp theo tổng giây hoặc lượt nghe. Top Mood cần chỉ rõ dùng `mood_from` hay `mood_to`, đồng thời phân biệt đếm bài nghe với đếm số hành trình duy nhất.

Đối với streak, dữ liệu phải được quy về ngày trong một múi giờ thống nhất, loại bản ghi không đạt ngưỡng hợp lệ và đếm chuỗi ngày liên tiếp. Một ngày có nhiều lượt nghe vẫn chỉ đóng góp một ngày cho streak. Các quy tắc này là đề xuất thiết kế để hoàn thiện sản phẩm, chưa phải thuật toán đã hiện diện trong code.

## CHƯƠNG 4. PHÂN TÍCH TRIỂN KHAI THEO MÃ NGUỒN

### 4.1. Xác thực và quản lý phiên

`LoginForm.tsx` và `RegisterForm.tsx` kiểm tra đầu vào, hiển thị loading/error và gửi HTTP tới `localhost:5000`. Đăng ký yêu cầu tên không rỗng, email hợp lệ, mật khẩu tối thiểu tám ký tự, xác nhận mật khẩu trùng và đồng ý điều khoản. Thước đo độ mạnh xét bốn tiêu chí: độ dài, chữ hoa, số và ký tự đặc biệt. Kết quả hiện là nhãn và bốn thanh hiển thị, chưa có gợi ý cải thiện riêng [6].

Ở backend, email được chuẩn hóa, mật khẩu được băm bằng bcrypt và JWT được cấp với thời hạn bảy ngày. Backend ưu tiên tìm/lưu user trong Supabase `app_users`; nếu không có kết quả hoặc thao tác gặp lỗi thì sử dụng JSON cục bộ. Cơ chế dự phòng hữu ích khi dựng demo nhưng có thể gây phân tán dữ liệu tài khoản giữa cloud và máy chủ cục bộ. Lỗi database không được phản ánh đầy đủ khi nhiều catch bỏ qua ngoại lệ.

Frontend lưu token và user bằng localStorage nhưng màn hình chính không xác minh JWT khi khôi phục. State xác thực mặc định `true` khiến việc thiếu token không đưa người dùng về màn hình Login. `AuthSuccess` cũng chưa có đếm ngược ba giây, trong khi callback ở `auth.tsx` truyền cố định tên “Lợi”. Những chi tiết này cho thấy luồng xác thực đã có thành phần cơ bản nhưng chưa đáp ứng đầy đủ yêu cầu bảo vệ truy cập và hiển thị danh tính thật.

### 4.2. Trang chủ và cơ chế lựa chọn

`HomePage` hiển thị mood bằng `MOODS.map`, activity bằng `ACTIVITIES.map` và thời lượng bằng `DURATIONS.map`. Từng thao tác cập nhật đúng trường tương ứng trong `JourneySelection`. Nền AmbientGlow lấy mood hiện tại, còn nút tạo dùng màu của mood mục tiêu, tạo tính nhất quán giữa hành vi và phản hồi thị giác.

Danh sách mood mục tiêu loại bỏ mood hiện tại khỏi các nút lựa chọn. Tuy nhiên, khi người dùng đổi mood hiện tại trùng với `moodTo` đang giữ, code chưa tự sửa `moodTo`. Vì vậy, điều kiện “hai mood khác nhau” chưa được bảo đảm ở tầng state dù danh sách nút có bộ lọc. Đây là ví dụ về một ràng buộc cần được xác thực tại thời điểm cập nhật hoặc gửi yêu cầu, không chỉ ở phần hiển thị.

### 4.3. Đường cong cảm xúc và trợ lý theo luật

`JourneyLine.tsx` lấy energy đầu và cuối để tính bốn mốc: E1 = Efrom; E2 = Efrom + 0,35 × (Eto − Efrom); E3 = Efrom + 0,75 × (Eto − Efrom); E4 = Eto, trong đó các điểm trung gian được làm tròn. Trên web, component dùng SVG với các đoạn Bézier để nối mượt bốn điểm; ngoài web, component có phần dự phòng bằng dải gradient. Đường cong này là xem trước mục tiêu, không phải kết quả phân tích energy của các bài đã chọn.

Trợ lý trong `ai-prompt-parser.ts` chuẩn hóa Unicode, giới hạn văn bản, tìm từ khóa mood/activity/goal và quy đổi mô tả thời gian về một trong bốn mức hỗ trợ. Ví dụ từ khóa liên quan thiền có thể chọn `meditation`, còn “gym” có thể chọn `workout`. Khi không tìm thấy thời lượng hợp lệ, bộ phân tích trả mặc định 60 phút. Cơ chế này có tính xác định và dễ giải thích, nhưng không phải lời gọi mô hình ngôn ngữ; độ bao phủ phụ thuộc tập từ khóa và thứ tự ưu tiên.

### 4.4. Bộ sinh hành trình bốn giai đoạn

`generateJourney()` chia thời gian đầu vào theo tỷ lệ 20%–30%–30%–20%; stage cuối nhận phần thời gian còn lại sau khi làm tròn. Mỗi stage chọn từ `TRACK_POOL` ứng với khóa stage. Số bài được tính bằng `max(1, min(pool.length, round(stageMin / 10)))`, rồi lấy tuần tự từ đầu pool. Mỗi bài được bổ sung nhãn mood và lý do đề xuất dựa trên stage, activity và mục tiêu [2].

| Stage | Tỷ lệ | Khung trong hành trình 30 phút | Bài đầu hiện chọn |
|---|---:|---|---|
| Khởi đầu & Thấu cảm | 20% | 0–6 phút | Chậm Lại Một Nhịp — 3:45 |
| Chuyển tiếp | 30% | 6–15 phút | Dòng Chảy Bình Yên — 3:30 |
| Nâng đỡ | 30% | 15–24 phút | Bình Minh Rạng Rỡ — 3:35 |
| Thăng hoa & An định | 20% | 24–30 phút | Ánh Sáng Thuần Khiết — 4:15 |

Với trường hợp này, cả bốn stage đều chỉ lấy một bài. Tổng thời lượng bài là 225 + 210 + 215 + 255 = 905 giây, tương đương 15 phút 05 giây, thấp hơn ngưỡng nghiệm thu 28–33 phút. Trong khi đó `totalMin` vẫn bằng 30 do cộng thời gian khung. Kết quả này được suy ra từ mã và dữ liệu mẫu, không phải phép đo thời gian phát thực tế.

Năng lượng của bốn bài là 28 → 45 → 70 → 50. Do pool không được lọc theo mood đầu/cuối, dãy năng lượng này không bảo đảm chiều tăng hoặc giảm theo yêu cầu. Tham số activity hiện tham gia tên hiển thị/lời giải thích, chưa điều khiển chọn bài bằng `bpmRange` hoặc `allowLyrics`. Như vậy, thành quả hiện tại là khung lộ trình và nội dung giải thích; thuật toán lựa chọn thích nghi còn cần bổ sung.

### 4.5. Trang Journey và tương tác bài hát

`JourneyPage` trình bày timeline, tên stage, thời gian và MusicCard. Card có thông tin bài, BPM nếu có, mô tả tác động và lý do đề xuất. Nút phát gọi callback về màn hình chính; nút tim cập nhật state `liked` của card. Nút lưu Journey cập nhật state `saved`, chưa thực hiện truy vấn ghi dữ liệu.

Nút “Phát toàn bộ hành trình” hiện chọn bài đầu của stage đầu. Chưa có hàng đợi hoặc cơ chế tự chuyển bài sau khi kết thúc. Tương tự, trạng thái lưu/thích không tồn tại như dữ liệu cá nhân được khôi phục từ cơ sở dữ liệu. Các nhãn UI vì thế cần được hiểu là tương tác nguyên mẫu, không phải bằng chứng đã hoàn tất nghiệp vụ lưu thư viện.

### 4.6. Audio Engine và giao diện phát

WebAudioSynth tạo AudioContext, một gain và hai oscillator. Oscillator thứ nhất là sine ở tần số mặc định 136,1Hz; oscillator thứ hai là triangle ở 1,5 lần tần số đó. Gain tăng dần khi phát và giảm khi dừng nhằm làm chuyển tiếp âm lượng mềm hơn. Ngoài web, hàm chỉ đổi cờ `playing`; chưa có xử lý phát âm thanh tương đương [7].

Hai oscillator hiện nối chung vào gain và output, không có đường định tuyến riêng trái/phải. Vì vậy, chưa thể gọi đây là triển khai binaural beats stereo hoàn chỉnh. Màn hình chính cũng không dùng `track.audioUrl` khi chọn bài: metadata thay đổi nhưng âm thanh phát vẫn là âm tổng hợp. Điều này giải thích vì sao việc hoàn thiện trình phát tệp nhạc và xác định vai trò của synth là bước cần thiết.

BottomPlayer có artwork xoay, tên bài/nghệ sĩ, Play/Pause, SoundWave và mở modal. Next/Prev và volume mới có nút hiển thị, chưa có handler điều khiển. Thanh tiến độ đổi giữa 60% và 35% dựa vào cờ phát, không đo thời gian. NowPlayingModal có artwork tĩnh, thông tin, lý do và Play/Pause, chưa có seeker. Hoạt ảnh SoundWave phản ánh state chứ không phải tín hiệu đo từ bộ phân tích âm.

### 4.7. Khám phá, thư viện và Music DNA

Trang Discover dựng sáu nhóm nội dung, mỗi nhóm ba card từ cấu hình tĩnh. Các câu như “dựa trên hành trình gần nhất” hoặc “82% trùng khớp” hiện là lời mô tả mẫu, chưa có truy vấn hoặc phép tính hỗ trợ. MyMusic có năm tab gồm bài thích, bài lưu, playlist, Journey và lịch sử; đổi tab chỉ đổi state, danh sách dưới vẫn là bốn bài mẫu lấy từ pool. Bốn thẻ chỉ số tại trang này cũng là giá trị cố định.

MusicDNAPage dùng phân bố R&B 42%, Pop 28%, Indie 18%, Rock 12% cho radar và donut. Hai slider Energy và Tempo có thay đổi cục bộ nhưng chưa lưu hoặc tác động đến thuật toán gợi ý. RadarChart hiện có bốn góc cố định, khác yêu cầu năm trục Năng lượng, Độ sâu, Tần số, Nhịp điệu, Độ tập trung. Để đáp ứng đặc tả, cần sửa cả dữ liệu đầu vào lẫn hình học radar, không chỉ đổi nhãn giao diện.

### 4.8. Thống kê, cộng đồng và cài đặt

StatisticsPage có biểu đồ giờ, tuần và phân bố mood nhưng dùng các mảng `HOURLY`, `COMPLETION`, `MOOD_DIST` cố định. Những số như 128 giờ và 76% không được cộng từ `listening_history`. Chưa tìm thấy thuật toán streak hay luồng ghi lịch sử nghe trong frontend/backend đã rà soát. Như vậy, phần nhìn trực quan đã có nền tảng, còn pipeline từ hoạt động nghe đến báo cáo chưa hình thành.

CommunityPage hiển thị ba Journey mẫu. Các nút tim, lưu và chia sẻ chưa nối nghiệp vụ; chưa có form đăng bài, bình luận, ba tab lọc hoặc phân trang 10 bài/lần. SettingsPage hiển thị sáu dòng danh mục và nút đăng xuất, chưa có form sửa hồ sơ, lưu settings, điều khiển Binaural/432–440Hz hoặc lịch nhắc nhở. Callback đăng xuất tại Settings chỉ đổi state và dừng âm, khác handler chính có xóa localStorage và Supabase signOut.

### 4.9. Giao diện đáp ứng và giới hạn đa nền tảng

Layout sử dụng ngưỡng 900px để hiện sidebar desktop hoặc MobileNav; nội dung có padding cuối 120px trên desktop và 160px trên mobile. Các component dùng giới hạn chiều rộng, flexWrap và minWidth để tổ chức card. Đây là những biện pháp thiết kế đáp ứng đã thấy trong code, nhưng chưa chứng minh giao diện đạt yêu cầu tại mọi kích thước.

Một số component SVG dựng phần tử web trực tiếp, trong khi native dùng giao diện dự phòng. Cùng với synth chưa phát thật trên native và URL `localhost` cố định trong form, các chi tiết này cho thấy sản phẩm cần được đánh giá theo từng nền tảng. “Dùng framework đa nền tảng” là lựa chọn công nghệ, còn “mọi tính năng hoạt động giống nhau trên web/mobile” là tiêu chí cần kiểm thử riêng.

## CHƯƠNG 5. KIỂM TRA, ĐÁNH GIÁ VÀ THẢO LUẬN

### 5.1. Phương pháp và bằng chứng đánh giá

Bài tiểu luận sử dụng kiểm tra tĩnh và phân tích mã. Lệnh `tsc --noEmit` được chạy tại `frontend/` và không báo lỗi tại thời điểm đối chiếu. Phép tính hành trình 30 phút được thực hiện từ biểu thức chọn bài và dữ liệu duration đang khai báo. Những kết quả này có phạm vi hẹp: chúng không xác nhận đăng nhập thành công trên database thực, phát âm liên tục, hiệu năng hoặc hành vi trên thiết bị di động.

| Nội dung | Phương pháp đã thực hiện | Kết quả có căn cứ |
|---|---|---|
| Tính nhất quán kiểu frontend | Chạy `tsc --noEmit` | Không báo lỗi |
| Số lượng danh mục | Đọc constants và cách render Home | 8 mood, 4 activity, 4 thời lượng |
| Journey 30 phút | Phân tích code và cộng duration | 4 bài, 905 giây; chưa đạt 28–33 phút |
| Lưu/thích hành trình | Truy vết handler | State cục bộ, chưa ghi database |
| Audio bài hát | Truy vết chọn bài đến engine | Phát synth, chưa sử dụng audioUrl |
| Thống kê/cộng đồng/DNA | Đọc nguồn dữ liệu UI | Phần lớn dùng dữ liệu mẫu |
| Truy cập chưa đăng nhập | Đọc khởi tạo và cập nhật auth state | Chưa bảo đảm chặn do `authed = true` |

### 5.2. Kết quả đạt được

Dự án đã tổ chức được một cấu trúc tính năng tương đối rõ, tách component trình bày khỏi một phần logic service. Bộ ID nghiệp vụ được định nghĩa bằng union type và có hàm kiểm tra đầu vào. Home và Journey tạo thành một luồng tương tác có thể truy vết; màu nền, đường cong và timeline giúp thể hiện ý tưởng chuyển tiếp cảm xúc. Backend có xử lý băm mật khẩu, cấp JWT và các endpoint cơ bản thay vì chỉ dừng ở giao diện tĩnh.

Một điểm tích cực khác là service danh mục có kiểm tra cấu trúc dữ liệu trả về, số lượng phần tử, ID, màu và các giá trị energy/valence trước khi dùng; lỗi hoặc danh mục không hợp lệ sẽ trở về fallback. Tuy nhiên, Home hiện chưa sử dụng service này nên cần tiếp tục tích hợp để các biện pháp kiểm tra phát huy tác dụng ở luồng chính.

### 5.3. Hạn chế về tính đúng đắn và tính nhất quán

Hạn chế lớn nhất là khoảng cách giữa trạng thái giao diện và nghiệp vụ thực. “Lưu”, “thích”, “phát toàn bộ” hoặc “thống kê cá nhân” có thể xuất hiện trên UI nhưng chưa có đầy đủ cơ chế lưu trữ, hàng đợi hoặc tổng hợp dữ liệu. Điều này không phủ nhận giá trị nguyên mẫu, nhưng đòi hỏi tiêu chí nghiệm thu phải dựa trên trạng thái bền vững và hành vi kiểm chứng được.

Thời lượng Journey là ví dụ cụ thể: chương trình chia khung đúng 30 phút nhưng chỉ chọn 15 phút 05 giây nhạc. Nếu không phân biệt hai loại thời gian, người đánh giá dễ kết luận sai rằng thuật toán đã đáp ứng yêu cầu. Tương tự, đường cong mục tiêu mượt không chứng minh energy của các bài được chọn sẽ bám theo đường đó.

### 5.4. Rủi ro bảo mật và dữ liệu cá nhân

Backend có JWT secret dự phòng ghi trong mã và chưa có middleware xác minh token cho các endpoint dữ liệu đang định nghĩa. `/api/profiles` trả danh sách tài khoản gồm email mà không thấy kiểm tra quyền truy cập trong handler hiện tại. CORS được bật rộng; backend chủ yếu kiểm tra email/password có tồn tại chứ chưa lặp lại đầy đủ quy tắc frontend. Đây là những rủi ro cần xử lý trước khi sử dụng dữ liệu thật, không phải kết quả của một đợt kiểm thử xâm nhập.

Việc dùng JSON dự phòng làm hệ thống có thêm một nơi lưu tài khoản, cần chính sách quyền truy cập, sao lưu và đồng bộ. Việc đặt token trong localStorage trên web cũng cần được cân nhắc cùng cơ chế hạn chế XSS. Với Supabase, cần kiểm chứng RLS và ràng buộc quyền theo user ở môi trường triển khai; báo cáo không kết luận chúng đã có hoặc đã thiếu chỉ từ tài liệu schema.

### 5.5. Kế hoạch kiểm thử tiếp theo

| Mã | Tình huống cần kiểm thử | Kết quả kỳ vọng | Trạng thái báo cáo |
|---|---|---|---|
| TC01 | Mở app không có phiên | Chuyển Login, không hiện dữ liệu riêng | Chưa kiểm thử động; code có rủi ro |
| TC02 | Đăng ký dữ liệu hợp lệ | Tạo tài khoản và đúng một hồ sơ | Cần kiểm thử tích hợp |
| TC03 | Đóng/mở lại app | Khôi phục phiên còn hạn, từ chối phiên hết hạn | Cần kiểm thử tích hợp |
| TC04 | Đổi từng lựa chọn Home | State và hiển thị đồng bộ | Cần kiểm thử UI |
| TC05 | Tạo Journey 30 phút | Tổng nhạc 28–33 phút, energy phù hợp | Phân tích tĩnh cho thấy chưa đạt |
| TC06 | Thích/lưu rồi tải lại | Trạng thái được phục hồi | Chưa có lưu trữ tương ứng |
| TC07 | Nghe, pause, skip, phát lại | Ghi đúng số giây thực, không trùng | Chưa có pipeline lịch sử |
| TC08 | Lọc bảng tin, tải trang sau | 3 tab đúng, 10 bài/lần | Chưa có nghiệp vụ tương ứng |
| TC09 | Xem app ở 375/768/1280/1920px | Không che, tràn hoặc mất điều khiển | Chưa kiểm thử trực quan |
| TC10 | Đăng xuất tại mọi điểm | Xóa phiên và trở về Login | Có khác biệt handler cần kiểm tra |

Ma trận trên là kế hoạch kiểm thử và kết quả phân tích tĩnh được ghi riêng, không phải danh sách ca đã chạy thành công. Đợt lập báo cáo không tạo tài khoản thử, không thay đổi dữ liệu cloud và không đo các chỉ số hiệu năng.

## CHƯƠNG 6. TỔ CHỨC THỰC HIỆN VÀ HƯỚNG PHÁT TRIỂN

### 6.1. Phân công thành viên

Phân công dưới đây dựa trên danh sách nhóm cung cấp, không suy luận tác giả hoặc khối lượng đóng góp thực từ tên hiển thị trong ứng dụng. Nội dung Cộng đồng và Thống kê trong danh sách ban đầu bị đảo mô tả nên được sắp lại theo tên chức năng: Mục 10 là Cộng đồng, Mục 11 là Thống kê.

| Thành viên | Chức năng được giao | Thống kê/đầu ra | Mục tiêu |
|---|---|---|---|
| Đức Lợi | Home/Flow Engine; Journey; Statistics; Community | 8 mood, 4 activity, 4 duration, 4 stage; biểu đồ; 3 tab, 10 bài/lần | Hoàn chỉnh luồng hành trình và các trang dữ liệu thật |
| Hoàng Việt | Chốt đặc tả; auth; settings; UI/UX | Danh mục thống nhất, phiên người dùng, cài đặt, 4 kích thước UI | Xây nền tảng định danh và trải nghiệm nhất quán |
| Hồng Điệp | Audio Engine, Bottom Player, Now Playing, Music DNA | Điều khiển phát; radar 5 trục; phân bố thể loại | Phát thật và mô tả hồ sơ nghe cá nhân |
| Huy Hoàng | Chưa có nội dung trong danh sách cung cấp | Chưa xác định đầu ra | Cần xác nhận phân công chính thức |
| Kim Oan | Total Hours, Top Genre, Top Artist, Top Mood | 4 chỉ số lấy từ lịch sử và các bảng liên quan | Tính đúng số liệu riêng của từng user |

Tên Kim Oan được chuẩn hóa chữ hoa từ thông tin “kim oan” trong yêu cầu; nhóm cần kiểm tra lại cách viết chính thức trước khi nộp. Chưa có dữ liệu để đánh giá phần trăm đóng góp của từng người.

### 6.2. Ưu tiên một: thống nhất định danh và dữ liệu

Bước đầu tiên nên là chọn cơ chế xác thực chủ đạo. Nếu dùng Supabase Auth, đăng ký và đăng nhập cần tạo session tương ứng và profile gắn với `auth.users`. Nếu dùng Express JWT, backend cần xác minh token, cấp quyền và có mô hình liên kết profile nhất quán. Dù chọn cách nào, frontend không nên tự coi người dùng đã đăng nhập chỉ vì state mặc định hoặc token tồn tại.

Song song, nhóm cần đối chiếu schema đang triển khai, thống nhất tên cột track và xây migration có thể chạy được. Các lỗi database nên được trả về hoặc ghi log có kiểm soát thay vì âm thầm thay bằng nguồn dữ liệu khác. Đây là điều kiện trước khi thực hiện lưu Journey, cộng đồng và thống kê cá nhân.

### 6.3. Ưu tiên hai: phát âm thanh và ghi lịch sử thực

Trình phát cần có nguồn âm rõ ràng, hàng đợi, chỉ số bài hiện tại, tiến độ, sự kiện kết thúc và thao tác seek/volume. Synth có thể được giữ như lớp âm nền riêng nhưng phải phân biệt với audio bài hát. Trạng thái UI cần cập nhật theo sự kiện phát thành công hoặc lỗi, không chỉ theo việc người dùng đã nhấn nút.

Nhật ký nghe nên ghi từ đồng hồ phát thực và trạng thái hoạt động. Khi pause không cộng thêm giây; khi skip ghi đúng đoạn đã nghe; khi khôi phục ứng dụng tránh nhân đôi phiên. Sau khi pipeline này ổn định, Kim Oan và phần Statistics mới có nguồn dữ liệu đáng tin cậy để tính tổng giờ nghe, nghệ sĩ, thể loại, mood và streak.

### 6.4. Ưu tiên ba: cải tiến thuật toán Journey

Một hướng hoàn thiện là nội suy mục tiêu energy/valence cho từng stage, lọc bài theo activity và chấm điểm độ phù hợp. Hàm chi phí đề xuất có thể kết hợp khoảng cách energy, valence, độ lệch BPM và phạt lặp bài. Khi bộ lọc không đủ ứng viên, hệ thống cần chiến lược nới điều kiện được giải thích rõ thay vì thất bại im lặng.

Đồng thời, cần tối ưu tổng thời lượng bài bằng phương pháp lựa chọn tổ hợp phù hợp quy mô thư viện, ví dụ heuristic hoặc quy hoạch động khi số lượng và đơn vị thời gian cho phép. Sau khi chọn, `totalMin` phải tính lại từ duration của các bài. Đây là phương án đề xuất cho phiên bản tiếp theo, không được trình bày như thuật toán đã có trong dự án.

### 6.5. Ưu tiên bốn: cá nhân hóa và hoàn thiện trải nghiệm

Music DNA cần công thức minh bạch cho năm chỉ số và quy tắc phân loại listener, đồng thời tách kết quả suy ra từ lịch sử khỏi sở thích người dùng tự chỉnh. Các số liệu Discover cần được tạo bởi truy vấn hoặc thuật toán thật; nếu chưa có nên ghi rõ là nội dung minh họa. Cộng đồng cần ràng buộc người tạo, kiểm tra nội dung, chống thích trùng và phân trang ổn định.

Cuối cùng, nhóm cần xây trạng thái loading/empty/error đồng bộ, kiểm thử trực quan nhiều kích thước và thay README mẫu bằng hướng dẫn phù hợp cấu trúc hiện tại. Quá trình hoàn thiện nên ưu tiên những tính năng tạo và bảo vệ dữ liệu trước các hiệu ứng trang trí, bởi chất lượng thống kê và độ tin cậy sản phẩm phụ thuộc trực tiếp vào nền tảng này.

## KẾT LUẬN

MoodFlow thể hiện một hướng tiếp cận có cấu trúc cho trải nghiệm nghe nhạc theo cảm xúc: người dùng chọn trạng thái hiện tại, mục tiêu, hoạt động và thời lượng để hình thành một hành trình bốn giai đoạn. Dự án đã có nền tảng giao diện, mô hình kiểu dữ liệu, bộ sinh khung hành trình, xác thực backend cơ bản và âm thanh tổng hợp trên web. Đây là kết quả có giá trị đối với một nguyên mẫu học phần lập trình đa nền tảng.

Qua đối chiếu mã nguồn, sản phẩm chưa thể được xem là hệ thống cá nhân hóa hoàn chỉnh. Các giới hạn chính gồm xác thực chưa thống nhất, thời lượng nhạc chưa khớp khung Journey, phát bài hát chưa gắn nguồn audio, lưu tương tác còn cục bộ và các trang thống kê/DNA/cộng đồng chủ yếu dùng dữ liệu mẫu. Kiểm tra TypeScript không lỗi là một tín hiệu về tính hợp lệ kiểu, không thay thế kiểm thử chức năng và dữ liệu.

Hướng phát triển khả thi là hoàn thiện định danh và schema trước, tiếp theo xây player có nhật ký nghe, rồi nâng cấp thuật toán chọn bài và tổng hợp dữ liệu thật. Khi các phần này được kết nối, MoodFlow mới có cơ sở chứng minh mức độ cá nhân hóa bằng hành vi và số liệu kiểm chứng được. Các tuyên bố về sức khỏe tinh thần cần tiếp tục được giới hạn ở mục tiêu hỗ trợ trải nghiệm, trừ khi có phương pháp đánh giá và bằng chứng nghiên cứu phù hợp.

## TÀI LIỆU THAM KHẢO

[1] Mã nguồn MoodFlow, `frontend/constants/moodflow.ts`, danh mục, kiểu dữ liệu và pool bài mẫu. Đối chiếu ngày 03/11/2026.

[2] Mã nguồn MoodFlow, `frontend/services/journey-generator.ts` và `frontend/services/ai-prompt-parser.ts`, thuật toán tạo khung và phân tích mô tả. Đối chiếu ngày 03/11/2026.

[3] Mã nguồn MoodFlow, `frontend/app/index.tsx`, `frontend/app/auth.tsx`, `frontend/app/_layout.tsx`, điều phối state, xác thực và route. Đối chiếu ngày 03/11/2026.

[4] Mã nguồn MoodFlow, `backend/index.js` và `backend/package.json`, API, tài khoản và công nghệ máy chủ. Đối chiếu ngày 03/11/2026.

[5] Mã nguồn MoodFlow, `frontend/lib/supabase.ts` và `frontend/services/mood-service.ts`, lưu phiên, truy cập hồ sơ và danh mục. Đối chiếu ngày 03/11/2026.

[6] Mã nguồn MoodFlow, `frontend/utils/validation.ts`, `frontend/components/moodflow/LoginForm.tsx`, `RegisterForm.tsx`, `PasswordStrength.tsx`, `AuthSuccess.tsx`. Đối chiếu ngày 03/11/2026.

[7] Mã nguồn MoodFlow, `frontend/services/audio-service.ts` và các thư mục `frontend/components/moodflow/{home,journey,player,music-dna,statistics,community,discover,my-music,settings}/`. Đối chiếu ngày 03/11/2026.

[8] Dự án MoodFlow, `DB_SCHEMA_THAT.md`, schema tham khảo; `DATABASE_SCHEMA.md`, tài liệu thiết kế dữ liệu; `docs/PHAN_CONG_CHUC_NANG_MOODFLOW.md`, đối chiếu yêu cầu nhóm.

[9] Expo, Documentation, https://docs.expo.dev/ — nguồn kỹ thuật tham khảo cho nền tảng Expo.

[10] React Native, Documentation, https://reactnative.dev/docs/getting-started — nguồn kỹ thuật tham khảo cho component và phát triển đa nền tảng.

[11] Supabase, Documentation, https://supabase.com/docs — nguồn kỹ thuật tham khảo cho database và Auth.

[12] Express, Documentation, https://expressjs.com/ — nguồn kỹ thuật tham khảo cho HTTP server và middleware.

[13] MDN Web Docs, Web Audio API, https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API — nguồn kỹ thuật tham khảo cho AudioContext, oscillator và gain.

Các kết luận về hiện trạng sản phẩm dựa trên nguồn nội bộ [1]–[8]. Các liên kết [9]–[13] là tài liệu công nghệ để đọc thêm, không phải bằng chứng cho hiệu quả tâm lý hoặc kết quả kiểm thử MoodFlow.

## PHỤ LỤC A. CẤU TRÚC DỰ ÁN VÀ HƯỚNG DẪN KHỞI CHẠY

### A.1. Các đường dẫn chính

| Đường dẫn | Nội dung |
|---|---|
| `frontend/app/` | Route Expo Router và màn hình chính |
| `frontend/components/moodflow/` | Component các tính năng MoodFlow |
| `frontend/constants/moodflow.ts` | Hằng số, kiểu và dữ liệu mẫu |
| `frontend/services/` | Journey generator, parser, audio, danh mục/hồ sơ |
| `frontend/lib/supabase.ts` | Client Supabase và storage adapter |
| `frontend/utils/validation.ts` | Kiểm tra dữ liệu form và độ mạnh mật khẩu |
| `backend/index.js` | Máy chủ Express và endpoint |
| `DB_SCHEMA_THAT.md` | Schema tham khảo, không chạy trực tiếp như migration |
| `docs/` | Tài liệu chức năng và tiểu luận |

### A.2. Quy trình chạy môi trường phát triển

Máy phát triển cần Node.js/npm phù hợp với Expo SDK của dự án. Tại thư mục gốc, cài dependency frontend bằng `npm install --prefix frontend` và backend bằng `npm install --prefix backend`. Chuẩn bị biến `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY` cho môi trường frontend và backend; đặt `JWT_SECRET` cho backend thay vì dùng khóa dự phòng. Không đưa giá trị khóa riêng hoặc mật khẩu vào báo cáo.

Mở một terminal chạy `npm run backend` tại gốc và terminal khác chạy `npm run web`. Script backend sử dụng nodemon, còn frontend chạy Expo web. Backend mặc định cổng 5000; URL và cổng frontend theo thông tin Expo in ra, không cố định trong báo cáo. Có thể kiểm tra endpoint `/api/health`, nhưng phải xem cả trạng thái database trong response, không chỉ trường `success` ở cấp ngoài.

Backend hiện tự đọc `.env` trong backend hoặc thư mục cha. Frontend cần được cung cấp biến môi trường theo cơ chế Expo, không nên giả định mọi cấu hình ở thư mục gốc tự động được nạp khi script thực thi từ frontend. Các bước trên là hướng dẫn suy ra từ scripts và mã, không phải xác nhận một đợt chạy mới đã thành công.

### A.3. Danh sách API hiện có

| Phương thức | Endpoint | Vai trò |
|---|---|---|
| GET | `/api/health` | Thông tin máy chủ và kiểm tra truy vấn moods |
| POST | `/api/auth/register` | Tạo tài khoản, băm mật khẩu, cấp JWT |
| POST | `/api/auth/login` | So khớp mật khẩu và cấp JWT |
| GET | `/api/profiles` | Danh sách tài khoản từ app_users/JSON; cần bổ sung phân quyền |
| GET | `/api/moods` | Danh sách mood từ Supabase |
| GET | `/api/activities` | Danh sách activity từ Supabase |
| GET | `/api/tracks` | Tối đa 50 track theo truy vấn hiện tại; cần đối chiếu schema |

## PHỤ LỤC B. MA TRẬN TRUY VẾT CHỨC NĂNG

| Chức năng | File/component chính | Hiện trạng có thể kết luận |
|---|---|---|
| Chọn mood/activity/duration | `home/HomePage.tsx`, `constants/moodflow.ts` | Có UI và cập nhật state |
| Xem trước cảm xúc | `home/JourneyLine.tsx` | Nội suy energy và SVG web, native fallback |
| Trợ lý | `services/ai-prompt-parser.ts` | Phân tích bằng từ khóa, không gọi LLM |
| Tạo Journey | `services/journey-generator.ts` | Chia khung stage, lấy bài từ pool |
| Lưu/thích | `journey/JourneyPage.tsx`, `MusicCard.tsx` | State cục bộ |
| Tổng hợp âm | `services/audio-service.ts` | 2 oscillator trên web |
| Bottom Player | `player/BottomPlayer.tsx` | Play/Pause và modal; next/prev/volume chưa nối |
| Music DNA | `music-dna/MusicDNAPage.tsx` | Dữ liệu mẫu, slider cục bộ, radar 4 trục |
| Thư viện | `my-music/MyMusicPage.tsx` | 5 tab UI, cùng danh sách bài mẫu |
| Khám phá | `discover/DiscoverPage.tsx` | Các nhóm/card cấu hình tĩnh |
| Thống kê | `statistics/StatisticsPage.tsx` | Biểu đồ và số tổng quan mẫu |
| Cộng đồng | `community/CommunityPage.tsx` | 3 hành trình mẫu, chưa có đăng bài/lọc/phân trang |
| Cài đặt | `settings/SettingsPage.tsx` | Danh mục hiển thị, nút đăng xuất |
| Đăng nhập/đăng ký | `LoginForm.tsx`, `RegisterForm.tsx`, `backend/index.js` | Có API, cần hoàn thiện bảo vệ và hợp nhất phiên |

**Ghi chú sử dụng:** Bản thảo đã có nội dung tiểu luận theo mã nguồn nhưng cần bổ sung thông tin trang bìa và mẫu trình bày riêng của trường nếu có. Báo cáo không chứa ảnh chụp giao diện hoặc số liệu thử nghiệm người dùng vì chưa thực hiện thu thập những bằng chứng đó.
