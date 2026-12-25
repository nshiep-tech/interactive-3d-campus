# Báo cáo triển khai hệ thống nhiều Agent

NGUYỄN SỸ HIỆP - Trường Đại học Công nghệ Thông tin và Truyền thông (ICTU), Đại học Thái Nguyên

Dự án: Interactive 3D Campus. Ngày 25/12/2026 (giờ Việt Nam).

## Tóm tắt

Hệ thống đã dựng xong và chạy được một vòng đầy đủ với module ghế giảng đường: lập kế hoạch, giao chuyên gia, kiểm tra bằng script, QA độc lập, nghiệm thu, tích hợp. Phần chưa kiểm chứng: chưa có phiên Claude Code đăng nhập thật nào chạy MASTER từ đầu đến cuối, và chưa thử trên Windows. Hai điểm này cần thử trên máy của anh (mục 9).

## 1. Kiến trúc đã triển khai

Anh nói chuyện với MASTER. MASTER ghi task vào Task Board qua `scripts/campus.mjs`, giao phiếu cho chuyên gia, script kiểm tra trước, QA kiểm tra sau, rồi MASTER chốt và tích hợp vào nhánh `integration`.

- Luật quan trọng nằm trong mã, không chỉ trong lời dặn: thiếu tiêu chí thì không thêm được task, thiếu bằng chứng thì không duyệt được, file đổi sau khi nộp thì phải nộp lại, quá 2 lần sửa thì dừng và hỏi anh.
- Mỗi file có một chủ (`campus/ownership.json`), nên hai Agent không ghi đè nhau.
- Bốn Agent cảnh quan chia theo khu đất, ghép nhau tại 5 điểm nối cố định trên một bản đồ chung.
- `main` chỉ đổi khi anh đồng ý.

Repository: khi làm, máy tính của anh không kết nối và GitHub không có repo nào tên Campus, nên hệ thống được dựng trong một repository mới. Không có dữ liệu cũ nào bị đụng tới.

## 2. Các Agent đã tạo

1 MASTER và 15 chuyên gia, trong `.claude/agents/`:

| Mã | File | Mô hình |
| --- | --- | --- |
| MASTER | master | theo phiên của anh |
| M00 | m00-architect | theo phiên của anh |
| A01, A02, A03 | a01-character, a02-appearance, a03-rigging-animation | sonnet |
| B01 | b01-architecture | sonnet |
| B02 đến B05 | b02-landscape-gate, b03-landscape-plaza, b04-landscape-garden, b05-landscape-outdoor | sonnet |
| C01, C02 | c01-furniture, c02-props | sonnet |
| D01, D02 | d01-interaction, d02-scenario | sonnet |
| E01, E02 | e01-runtime, e02-qa | sonnet |

## 3. Các Skill đã tạo

plan-campus, assign-tasks, build-module, review-module, integrate-world, release-campus, status, stop-agents. Tất cả gọi được bằng dấu `/` và MASTER cũng tự dùng được.

Lưu ý: `/status` vốn là lệnh có sẵn của Claude Code (xem phiên bản, tài khoản). Trong dự án này nó được thay bằng tình trạng campus.

## 4. Các Hook đã tạo

| Hook | Sự kiện | Việc |
| --- | --- | --- |
| guard.mjs | Trước khi dùng công cụ | Chặn hoặc hỏi: ghi ngoài phạm vi, xóa, cài gói, push, đổi main, giao Agent không có task |
| agent-log.mjs | Agent bắt đầu, kết thúc | Ghi trạng thái, nhật ký, token |
| session-start.mjs | Mở phiên | Đưa tình trạng ngắn vào ngữ cảnh |
| json-check.mjs | Sau khi ghi file | Báo JSON sai cú pháp |

## 5. Script hỗ trợ

- `scripts/campus.mjs`: Task Board, hàng chờ duyệt, tích hợp, dừng và chạy tiếp, thống kê token.
- `scripts/check.mjs`: kiểm tra toàn dự án, 7 nhóm; `--full` thêm test và build.
- `tools/glb-writer.mjs`: tạo GLB thật từ hình khối, không cần Blender.
- `scripts/lib/glb.mjs`: đọc và kiểm tra GLB, viết tách khỏi bộ ghi.
- `scripts/test/system.test.mjs`: 9 bài kiểm thử tự động.

Không dùng gói npm nào.

## 6. Tính năng Claude Code thực sự dùng được

Môi trường thử: Claude Code 2.1.358, Ubuntu 24.04, Git 2.43, Node 22.24. Kiểm tra bằng cách chạy chương trình Claude Code thật với một máy chủ giả lập mô hình cục bộ. Cách này kiểm chứng cấu hình, quyền và hook, không kiểm chứng chất lượng suy luận.

| Tính năng | Kết quả |
| --- | --- |
| Custom Subagents | Nạp đủ 16; C01 và D01 được gọi, đúng mô hình sonnet, đúng danh sách công cụ |
| Phiên chính chạy bằng MASTER | Được |
| Skills | Nạp đủ 8; `/status` gõ trực tiếp chạy bản của dự án |
| Hooks | Chặn và ghi nhật ký đúng, cả trong Agent con; đo được token |
| Git Worktree cho Agent con | Được; tách từ nhánh integration, nộp bài từ worktree đạt |

## 7. Tính năng chưa khả dụng hoặc không dùng

- Agent Teams: có trong phiên bản này nhưng là tính năng thử nghiệm, tốn token hơn Agent con. Đã tắt.
- Blender: không có trong môi trường. Ghế được tạo bằng `glb-writer.mjs`.
- Nhân vật chân thực, skin và animation: công cụ hiện tại chưa làm được. A01 đến A03 cần Blender hoặc tài sản có giấy phép mở.
- Dừng Agent ở cửa sổ khác: skill stop-agents chỉ dừng được Agent trong phiên hiện tại; file STOP vẫn chặn các phiên khác giao việc mới.

## 8. Kết quả thử nghiệm

Nhiệm vụ: "Xây dựng một module ghế giảng đường đơn giản cho Interactive 3D Campus."

| Câu hỏi | Trả lời | Bằng chứng |
| --- | --- | --- |
| Agent có được gọi đúng không? | Có, với một khác biệt nêu bên dưới | T-0001 giao cho C01 |
| Task Board có được cập nhật không? | Có, đi qua đủ 5 trạng thái | `MASTER/EXECUTION_LOG.json` |
| Đầu ra có được tạo không? | Có, file GLB thật | `assets/furniture/lecture-chair/` |
| QA có kiểm tra độc lập không? | Có, Agent khác, tự viết phép đo riêng | `MASTER/reviews/T-0001.r0.json` |
| MASTER có tổng hợp đúng không? | Có, số đo lại bằng three.js khớp với QA | Mục dưới |
| Có xung đột file không? | Không, chỉ 3 file trong phạm vi được tạo | `MASTER/evidence/T-0001.r0.json` |

Ghế: 0,568 x 0,860 x 0,522 m, mặt ghế cao 0,455 m, tựa nghiêng 8 độ, 424 tam giác, 2 vật liệu, 34 KB. Mặt ghế gập 75 độ, cách tựa lưng ít nhất 46,8 mm, cách tay vịn 10 mm. Bộ kiểm tra glTF chính thức của Khronos: 0 lỗi, 0 cảnh báo. Đã dựng ảnh bằng three.js để xem.

Khác biệt cần biết: lượt thử này do một phiên trò chuyện Claude đóng vai MASTER. Phiên đó không nạp được Agent riêng của dự án, nên C01 và E02 là hai Agent đa dụng (mô hình sonnet), được yêu cầu đọc đúng file vai trò rồi làm. Hook của dự án cũng không chạy trong phiên đó, vì vậy T-0001 có `qa_run_logged: false` và không có số đo token trong nhật ký. Việc gọi Agent đúng tên và ghi nhật ký đã được kiểm chứng riêng ở mục 6.

Kiểm thử tự động: 9/9 đạt, gồm từ chối kế hoạch sai, phụ thuộc, trùng file, dừng khi quá số lần sửa, hai task song song trong hai worktree rồi merge, 12 tiến trình ghi cùng lúc, phân quyền, GLB hỏng.

Lỗi tìm thấy và đã sửa khi thử: bộ đọc GLB lỗi với chỉ số đỉnh; thiếu thư mục `evidence` khi vừa clone; lệnh chạy test sai cú pháp với Node 22.

## 9. Điểm còn hạn chế

- Chưa chạy trên Windows. Mã tránh lệnh riêng của Linux và hook gọi Node trực tiếp, nhưng vẫn phải thử thật.
- Chưa có một vòng MASTER thật với tài khoản đăng nhập. Lần chạy đầu nên là một module nhỏ, theo dõi rồi mới giao việc lớn.
- Hook ngăn nhầm lẫn, không phải hộp cát bảo mật. Một script vẫn có thể ghi file mà hook không thấy; lệnh submit sẽ cảnh báo file lạ.
- Mặt bằng campus đã được anh duyệt ngày 25/12/2026 (A-001).
- Chưa có runtime Three.js nên chưa xem được campus trên trình duyệt.
- Bản 0.1.0 đã merge vào `main` ngày 25/12/2026 theo A-002.

## 10. Hướng dẫn sử dụng

1. Cài Claude Code, Git for Windows, Node.js 20 trở lên. Đặt tên Git một lần bằng `git config --global user.name` và `user.email`.
2. Giải nén, mở terminal trong thư mục, chạy `node scripts/check.mjs`, phải đạt 7/7.
3. Chạy `claude` và chọn tin cậy thư mục. Bước này cần làm một lần; chưa tin cậy thì danh sách lệnh cho phép sẵn bị bỏ qua.
4. Thử một việc nhỏ: "Làm bàn học đôi cho phòng học".
5. Sau đó gõ `/status`. Có dòng token của c01-furniture và e02-qa nghĩa là hệ thống chạy đúng.
6. Muốn dừng thì nói "dừng lại" hoặc `/stop-agents`.

## 11. Ảnh hưởng đến hạn mức Claude

- Mỗi module cần tối thiểu 2 lượt Agent (làm và QA) cộng phần của MASTER. Mỗi lần sửa thêm khoảng 2 lượt.
- Đo được trong lượt thử: C01 102.652 token, E02 113.301 token, mỗi lượt khoảng 1,5 phút. Phiên thử mang theo rất nhiều công cụ không liên quan nên con số này cao hơn mức thường gặp.
- Trong repository của dự án, ngữ cảnh khởi đầu nhỏ hơn: MASTER khoảng 40.000 ký tự, C01 khoảng 16.500 ký tự (ước chừng 13.000 và 5.500 token). Chưa đo được tổng cho một module; `/status` sẽ cho số thật sau lần chạy đầu.
- Đã làm để tiết kiệm: chuyên gia dùng sonnet, tối đa 2 Agent cùng lúc, script chạy trước QA, phiếu giao việc gọn, sửa lỗi bằng cách gửi tiếp cho Agent cũ.

## 12. Bước mở rộng tiếp theo

1. Mặt bằng: đã duyệt (A-001).
2. E01 dựng runtime tối thiểu; sẽ xin phép cài three, vite, typescript (đều miễn phí).
3. Bàn, bục giảng, bảng (C01).
4. B01 dựng giảng đường và khai báo điểm đặt ghế, sau đó đặt ghế theo hàng.
5. Bốn zone cảnh quan, chạy song song từng cặp.
6. Nhân vật: xem xét dùng lại kết quả từ AI 3D Character Studio.

## 13. Bổ sung cùng ngày

- Thêm bốn chuyên gia cho phần nhiều người chơi: n01-network, v01-voice, s01-backend, u01-ux. Tổng cộng 1 MASTER và 19 chuyên gia.
- Task có thêm trường `gate`: bị khóa tới khi anh duyệt mục tương ứng. Có lệnh `ask --revise` để sửa mục chưa duyệt, bản cũ được giữ lại.
- Thêm `scripts/place.mjs`: đặt tòa nhà và nội thất vào campus theo điểm đã khai báo.
- Kiểm thử tự động: 12/12 đạt.
- Vòng sửa lỗi đã chạy thật với T-0004: QA trả lại hai lần, đúng giới hạn 2 lần sửa.
