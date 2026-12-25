# Lộ trình phát triển

Trạng thái: ĐÃ DUYỆT (A-003), ngày 25/12/2026.

## 1. Các giai đoạn

| Giai đoạn | Kết quả nhìn thấy được | Điều kiện qua giai đoạn |
| --- | --- | --- |
| 1. Kiến trúc | Bộ tài liệu này | Anh duyệt A-003 |
| 2. Prototype | Hai trình duyệt, hai nhân vật đi lại trong giảng đường, chat và nói chuyện theo khoảng cách | M01, M02, M06, M08, M09, M11 đạt |
| 3. Hai mươi người | 20 người thật cùng lúc trên VPS, ngồi được vào ghế | M03, M04, M05, M07, M10, M12, M13 đạt |
| 4. Thế giới và tương tác | Đủ campus, mở cửa, đọc biển, máy tính, phòng thí nghiệm, kịch bản | Mỗi kịch bản A đến F chạy trọn |
| 5. Phát hành | Trang công khai, tài liệu, theo dõi | Anh duyệt phát hành |

Không ghi số ngày vì chưa có số đo tốc độ làm việc thật của hệ thống Agent trên máy anh.

## 2. Phân công Agent

| Agent | Phụ trách trong phần nhiều người chơi | Thư mục |
| --- | --- | --- |
| M00 | Kiến trúc, bản đồ | DOCS, campus |
| N01 (mới) | Giao thức, mã dùng chung, phòng campus, mạng phía client | shared, src/net, server/rooms |
| V01 (mới) | Voice, âm thanh không gian, token voice | src/voice, server/voice |
| S01 (mới) | HTTP, phiên, cấu hình, triển khai | server/app, deploy |
| U01 (mới) | Màn hình vào, HUD, chat, cài đặt | src/ui |
| E01 | Runtime, nạp thế giới, camera, vẽ nhân vật | src/runtime |
| D01 | Interaction Engine | src/interaction |
| D02 | Kịch bản hoạt động | src/scenarios |
| A01, A03 | Nhân vật rút gọn, clip | assets/characters |
| B01, B02 đến B05, C01, C02 | Tòa nhà, cảnh quan, đồ đạc | assets |
| E02 | Kiểm thử, đo tải | tests |

Vì sao thêm bốn Agent: ba lĩnh vực mạng, voice, backend chưa có chủ, và chỉ một Agent (N01) được sửa giao thức để không ai tự chế giao thức riêng. Giao diện tách khỏi E01 vì E01 đã phụ trách render.

## 3. Giai đoạn 2: đã đưa lên Task Board, khóa sau A-003

| Task | Agent | Việc | Phụ thuộc |
| --- | --- | --- | --- |
| T-0006 | B01 | Va chạm và độ cao sàn của giảng đường | không |
| T-0007 | A01 | Nhân vật thử nghiệm | không |
| T-0015 | E01 | Khung dự án và cài gói | không |
| T-0005 | N01 | Mã dùng chung: giao thức, bước di chuyển, va chạm | T-0015 |
| T-0016 | V01 | Thử sớm tiếng vọng và ba cách phát âm thanh | T-0015 |
| T-0008 | S01 | Phần HTTP và phiên khách | T-0005 |
| T-0009 | N01 | Phòng campus | T-0005, T-0006 |
| T-0010 | E01 | Runtime: nạp campus, camera, nhân vật | T-0005, T-0007 |
| T-0012 | V01 | Voice hai người theo khoảng cách | T-0005, T-0016 |
| T-0013 | U01 | Màn hình vào, HUD, chat, nút micro | T-0005 |
| T-0011 | N01 | Mạng phía client: dự đoán và nội suy | T-0009 |
| T-0017 | S01 | Ghép server hoàn chỉnh | T-0008, T-0009, T-0012 |
| T-0018 | E01 | Ghép ứng dụng phía trình duyệt | T-0010, T-0011, T-0013, T-0017 |
| T-0014 | E02 | Kiểm thử prototype hai trình duyệt | T-0018 |

Tiêu chí nghiệm thu của từng task nằm trong `MASTER/TASK_BOARD.json`.

Mỗi module làm và kiểm thử riêng với bản giả của module khác, theo `design/app-contract.ts`; hai task ghép T-0017 và T-0018 nối chúng lại. Nhờ vậy các task ở giữa chạy song song được, tối đa 2 cùng lúc.

Rủi ro lớn thử trước: tiếng vọng trên Chromium và netcode của Colyseus 0.18. Tiếng vọng có task riêng T-0016 ngay sau khung dự án; netcode được thử ở T-0011, và nếu hỏng thì đã có phương án tự viết trên cùng giao thức.

## 4. Giai đoạn 3 đến 5 (chưa đưa lên Task Board)

- Giai đoạn 3: thuê VPS và Caddy (S01); kết nối lại (N01); LOD nhân vật và 4 mẫu (A01, A03); giới hạn 8 luồng và chống nghe lén (V01); danh sách người chơi, bản đồ (U01); 20 client tự động (E02); ngồi ghế, đứng lên, trả ghế với Interaction Engine tối thiểu (D01, N01), vì M10 và M12 cần ghế.
- Giai đoạn 4: Interaction Engine đủ loại vật thể (D01); vẫy tay, gật đầu, đi cùng, nhóm (N01, D01); nhà phòng học, thí nghiệm, thư viện, khu sinh hoạt (B01); cảnh quan bốn khu (B02 đến B05); máy tính, thiết bị thí nghiệm (C02); kịch bản (D02).
- Giai đoạn 5: tối ưu, thử trình duyệt, hướng dẫn, phát hành.

## 5. Nhân vật AI trong campus (ghi lại để làm sau giai đoạn 2, chưa đưa lên Task Board)

Mục tiêu của dự án có phần các nhân vật thông minh nói chuyện với nhau và với người. Thiết kế hiện tại đã đủ chỗ cho việc này:

- Nhân vật AI là một người chơi do server điều khiển: gửi cùng loại input, cùng hàm `step()`, cùng giới hạn tốc độ và chat như người thật. Không cần đổi giao thức; cần thêm một dấu hiệu "đây là nhân vật AI" để người khác luôn biết.
- Bước 1, không cần mô hình ngôn ngữ, miễn phí: đi theo lịch, chào người lại gần, chỉ đường, trả lời theo bộ câu hỏi soạn sẵn. Đưa vào giai đoạn 4 cùng kịch bản hoạt động.
- Bước 2, hội thoại tự do: cần một mô hình ngôn ngữ. Ràng buộc là không dùng API trả phí, nên phải là mô hình mở chạy trên máy của dự án. Tốc độ và chất lượng tiếng Việt CHƯA đo; phải thử riêng trước khi hứa. VPS nhỏ của phương án chi phí thấp nhiều khả năng không đủ, vì vậy đây là một quyết định riêng cần duyệt.
- Bước 3, các nhân vật AI nói chuyện với nhau: giới hạn số lượt và chỉ chạy khi có người ở gần để không tốn máy.
