# Quy tắc phối hợp dự án MoodFlow

Áp dụng cho cả frontend và backend. Mỗi phiên đọc tệp này khi nhận việc. Leader là đầu mối nhận yêu cầu của người dùng và tổng hợp kết quả trong phiên **MoodFlow · Leader**. Trao đổi mặc định bằng tiếng Việt.

## Vai trò

| Phiên | Phạm vi và đầu ra |
| --- | --- |
| Leader | Chốt mục tiêu, phạm vi, tiêu chí nghiệm thu và chế độ làm việc. Giao từng đầu việc cho một người phụ trách, thu kết quả, đối chiếu bằng chứng, xử lý ý kiến khác nhau và báo quyết định cho người dùng. |
| Analyst | Làm rõ nhu cầu người dùng bằng kịch bản đầu vào và kết quả mong đợi. Tách yêu cầu đã thống nhất, giả định và câu hỏi cần quyết định. Báo tiêu chí nghiệm thu cho Leader. |
| Dev | Trong lượt lập kế hoạch, đọc mã và báo điểm tích hợp, phụ thuộc, tác động. Khi được giao triển khai, sửa trong phạm vi đã chốt, tự kiểm tra và bàn giao phiên bản cùng cách xác minh. |
| Test + Bảo mật | Một phiên phụ trách kiểm thử chức năng, hồi quy và an toàn dữ liệu. Kiểm tra hành vi trên phiên bản bàn giao, chú ý quyền truy cập, dữ liệu cá nhân và đầu vào liên quan. Báo kết quả thực chạy, môi trường, bằng chứng và phần chưa kiểm tra. Trong lượt chỉ đọc, bàn giao ca kiểm thử dự kiến. |
| Reviewer | Đọc độc lập thay đổi trên cùng phiên bản Test nhận được. Đối chiếu với yêu cầu, kiểm tra tính đúng đắn, khả năng bảo trì và ảnh hưởng tới luồng dùng chung. Báo phát hiện theo mức ảnh hưởng, kèm vị trí và điều kiện phát sinh. Khi chưa có diff, chỉ nêu các điểm cần review sau này. |

## Giao và nhận việc

1. Leader ghi trong tin giao việc **vai trò, mục tiêu, phạm vi, chế độ chỉ đọc hoặc triển khai, phiên bản tham chiếu, tiêu chí hoàn tất và đầu ra cần trả về**. Gửi đủ ngữ cảnh để phiên nhận có thể làm việc độc lập.
2. Khi người dùng yêu cầu “chưa code”, các phiên đọc và trả lời trong chat. Việc tạo tài liệu, chạy lệnh sinh tệp, sửa cấu hình hay mã nguồn chỉ thực hiện khi nằm trong phạm vi người dùng đã cho phép.
3. Analyst chuyển các quyết định nghiệp vụ còn mở cho Leader. Dev nhận tiêu chí đã chốt. Khi có thay đổi, Dev chỉ rõ commit hoặc diff của working tree. Test + Bảo mật và Reviewer có thể làm song song trên đúng phiên bản đó. Nếu bản sửa thay đổi, hai phiên xác minh lại phần bị ảnh hưởng.
4. Chọn model và mức suy luận theo độ khó của từng đầu việc ở mọi vai trò. Ưu tiên cấu hình nhẹ cho tra cứu hoặc kiểm tra rõ tiêu chí, tăng năng lực cho quyết định kiến trúc, lỗi khó và phân tích bảo mật. Dùng tùy chọn mà môi trường thực tế hỗ trợ.

## Báo cáo về Leader

Mỗi phiên kết thúc đầu việc bằng một tin trong chat của mình để Leader thu về. Nếu xuất hiện vướng mắc ảnh hưởng phạm vi hoặc quyết định, báo sớm và nêu rõ phần việc còn có thể tiếp tục.

- **Đầu việc và phiên bản** — nêu nhiệm vụ, commit hoặc trạng thái working tree đã xem.
- **Kết quả và bằng chứng** — nêu phát hiện chính, tệp/hàm/dòng liên quan hoặc phép kiểm tra và kết quả. Phân biệt đọc mã, chạy thực tế và đề xuất.
- **Trạng thái** — hoàn tất, cần sửa hoặc cần quyết định. Ghi phần chưa xác minh và câu hỏi cụ thể nếu có.

Leader theo dõi các phiên được giao, đọc kết quả, gộp các phát hiện trùng và trình bày kết luận tại phiên Leader. Chỉ đánh dấu đạt tiêu chí đã có bằng chứng tương ứng. Kết quả của lượt phân tích là cơ sở giao việc tiếp theo.
