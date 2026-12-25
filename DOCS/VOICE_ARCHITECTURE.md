# Kiến trúc voice chat

Trạng thái: ĐỀ XUẤT, chờ chủ dự án duyệt (A-003). Ngày 25/12/2026. Tham số: `VOICE` trong `design/protocol.ts`.

## 1. Năm phần khác nhau

| Phần | Ai làm | Việc |
| --- | --- | --- |
| Quyền micro | Trình duyệt | Hỏi người dùng khi họ bấm nút micro, không hỏi lúc mở trang |
| Báo hiệu (signaling) | LiveKit, WebSocket | Vào phòng voice, thương lượng kết nối |
| Truyền âm thanh (media) | LiveKit SFU, WebRTC qua UDP | Mỗi người gửi 1 luồng, SFU chuyển tiếp |
| Đăng ký theo khoảng cách | State server và client của mình | Quyết định ai nghe ai |
| Âm thanh không gian | Web Audio trong trình duyệt | To nhỏ, trái phải |

SFU chỉ chuyển tiếp gói tin. Nó không biết vị trí nhân vật: hai phần cuối là mã của dự án.

## 2. Lựa chọn: LiveKit tự chạy

| Tiêu chí | LiveKit | mediasoup | Full mesh WebRTC |
| --- | --- | --- | --- |
| Giấy phép | Apache 2.0 | ISC | Không cần |
| Dạng | Server chạy ngay, có SDK trình duyệt | Thư viện Node, tự viết server và báo hiệu | Không server |
| Đăng ký từng luồng | Có sẵn | Tự viết | Không |
| Dùng thử khi chưa có máy chủ | Có gói đám mây miễn phí | Không | Không |
| Mỗi máy phải gửi, 20 người | 1 luồng, 73 kbps | 1 luồng | 19 luồng, 1,39 Mbps và mã hóa 19 lần |

- Lý do: có sẵn đăng ký chọn lọc, cấp quyền theo người, kết nối lại; ít mã phải viết nhất.
- Nhược điểm: thêm một tiến trình và phải mở cổng UDP. Cần tên miền và chứng chỉ từ tổ chức tin cậy, chứng chỉ tự ký không dùng được (tài liệu LiveKit).
- Thay thế: mediasoup nếu cần nhúng chung vào tiến trình Node. Janus chưa được khảo sát.
- Không dùng full mesh: 4G và Wi-Fi trường học không chịu được 19 luồng gửi lên.

Đã kiểm tra trong gói livekit-client 2.26.3 và livekit-server-sdk 2.21.0: có `autoSubscribe`, `setSubscribed`, `setTrackSubscriptionPermissions`, `setWebAudioPlugins`, `webAudioMix`, `updateSubscriptions`. Chưa chạy thử.

## 3. Luồng hoạt động

1. Vào campus xong, client xin `/api/voice-token`. Server chỉ cấp khi người đó đang ở trong phòng campus. Token sống 10 phút, identity là `userId`, chỉ được phát nguồn micro. Đang bị host tắt tiếng thì token không có quyền phát.
2. Nối LiveKit với `autoSubscribe: false`, rồi gọi NGAY `setTrackSubscriptionPermissions(false, [])`. LiveKit mặc định cho mọi người đăng ký, nên phải khóa trước khi có luồng nào. Vào nghe được ngay, chưa cần micro.
3. Bấm nút micro thì trình duyệt mới hỏi quyền. Đồng ý thì phát luồng Opus 24 kbps, bật DTX (im lặng gần như không gửi) và RED (chống mất gói).
4. Mỗi 200 ms, state server tính ai trong tầm của người nói và gửi `voiceAudience` cho NGƯỜI NÓI khi danh sách đổi. Client báo `voiceState` sau mỗi lần nối hoặc nối lại LiveKit, và server luôn trả lại danh sách đầy đủ.
5. Client làm hai việc: là người nói thì cho phép đúng những người trong danh sách nghe mình; là người nghe thì tự tính khoảng cách từ vị trí trong trạng thái để chọn luồng đăng ký. Đăng ký trước khi được phép thì LiveKit giữ lại chờ quyền; hành vi này cần kiểm ở T-0012.
6. Rời campus, bị mời ra: state server gọi `removeParticipant`. Bị tắt tiếng: gọi `updateParticipant` bỏ quyền phát. Token hết hạn không tự ngắt người đang nối, nên hai lệnh này là bắt buộc.

LiveKit mặc định phát ở mức 48 kbps (`AudioPresets.music`); phải đặt lại thành `speech` 24 kbps.

## 4. Chọn ai để nghe

- Vào tầm khi gần hơn (tầm tối đa + 3 m), ra khỏi tầm khi xa hơn (tầm tối đa + 7 m). Khoảng đệm 4 m tránh bật tắt liên tục khi đứng ở ranh giới.
- Tối đa 8 luồng, xếp theo: người đang nói trước, rồi gần hơn trước. Người bị mình mute không chiếm chỗ.
- Client không đăng ký thì SFU không gửi, nên tiết kiệm băng thông thật chứ không chỉ vặn nhỏ.

Chống nghe lén: nếu chỉ client người nghe tự quyết định thì bản client bị sửa có thể nghe cả campus. Vì vậy NGƯỜI NÓI giới hạn ai được nghe mình bằng `setTrackSubscriptionPermissions(false, danh sách)`. Giới hạn: danh sách trễ tối đa khoảng 200 ms cộng độ trễ mạng.

## 5. Công thức âm lượng

d là khoảng cách (m), đo từ đầu người nghe tới đầu người nói:

- Phần nghịch đảo: `ref / (ref + rolloff x (max(d, ref) - ref))`. Đây đúng là mô hình `inverse` mặc định của PannerNode.
- Phần tắt dần: `1 - t x t x (3 - 2t)`, với t chạy từ 0 đến 1 khi d đi từ `fadeFrom` đến `max`.
- Âm lượng = nghịch đảo x tắt dần x hệ số vùng (cùng vùng 1; khác vùng 0,15) x âm lượng người dùng chỉnh. Dưới 0,02 coi như im.

Phần tắt dần là bắt buộc: công thức `inverse` không có `maxDistance` nên tự nó không bao giờ về 0, trái với yêu cầu "vượt tầm thì không nghe thấy".

| Kiểu nói | ref | rolloff | Bắt đầu tắt | Im hẳn |
| --- | --- | --- | --- | --- |
| Nói nhỏ | 0,8 | 1,5 | 2 m | 3 m |
| Bình thường | 2 | 1 | 10 m | 15 m |
| Giảng bài (đứng ở bục) | 6 | 0,5 | 30 m | 40 m |

Kết quả tính của kiểu bình thường: 2 m là 1,00; 3 m 0,67; 5 m 0,40; 8 m 0,25; 10 m 0,20; 12 m 0,11; 15 m 0. Đã kiểm tra hàm luôn giảm. Kiểu giảng bài: cuối giảng đường (khoảng 12 m) còn 0,67, cả phòng nghe rõ.

Người dùng chỉnh được: âm lượng chung, âm lượng từng người, và tầm nghe từ 50% đến 100%.

## 6. Âm thanh không gian

- Chuỗi: luồng của từng người, GainNode (tắt dần, vùng, chỉnh riêng), PannerNode (`inverse`, ref và rolloff theo kiểu nói), rồi tới âm lượng chung.
- Người nghe đặt ở ĐẦU NHÂN VẬT, hướng theo CAMERA. Nếu đặt ở camera (cách nhân vật vài mét) thì hai người đứng sát nhau vẫn nghe nhỏ.
- Nguồn đặt ở đầu nhân vật đang nói, cao 1,6 m, hoặc 1,2 m khi ngồi.
- Cập nhật 10 lần/giây, chuyển mượt bằng `setTargetAtTime` với hằng số 0,1 giây để không lách tách.
- `HRTF` trên máy tính, `equalpower` trên điện thoại. Tải CPU của 8 nguồn HRTF trên laptop yếu: chưa đo.
- Không xử lý hướng miệng người nói ở phiên bản đầu.

## 7. Rủi ro tiếng vọng, phải thử sớm

Nhiều nguồn ghi nhận Chromium không khử tiếng vọng cho âm thanh phát qua Web Audio, chỉ khử cho âm thanh phát qua thẻ audio. Nguồn mới hơn nói Chrome đã có khử vọng toàn trình duyệt nhưng Edge có thể không bật. Các nguồn chưa thống nhất nên coi là CHƯA XÁC MINH. Xử lý theo thứ tự:

1. Thử thật trên Chrome, Edge, Cốc Cốc, Safari với loa ngoài.
2. Có vọng: nối vòng qua một cặp WebRTC nội bộ rồi phát bằng thẻ audio (cách Mozilla Hubs từng dùng).
3. Vẫn vọng: tắt trái phải, chỉ chỉnh to nhỏ bằng thẻ audio. KHÔNG dùng được trên iPhone vì Safari iOS không cho trang web đặt âm lượng thẻ audio (chưa thử máy thật).
4. Riêng iPhone, nếu cách 1 và 2 đều hỏng: bật tắt luồng theo tầm (nghe rõ trong 8 m, ngoài ra im), giao diện báo đang ở chế độ đơn giản.
5. Luôn khuyên dùng tai nghe khi vào.

## 8. Khi hỏng

| Tình huống | Người dùng thấy |
| --- | --- |
| Từ chối micro | Vẫn nghe và chat, nút micro ghi cách bật lại |
| Voice mất kết nối | Biểu tượng voice chuyển xám, thế giới 3D vẫn chạy, tự nối lại |
| Mạng chặn UDP | LiveKit chuyển sang TCP cổng 7881, độ trễ tăng |
| Mạng chỉ mở cổng 443 | Không có voice; cần TURN/TLS trên địa chỉ IP thứ hai |

## 9. Quyền riêng tư

Micro tắt khi mới vào. Giữ phím để nói: thả phím thì luồng bị mute, không gửi âm thanh, micro vẫn giữ để mở lại nhanh. Tắt hẳn: dừng micro, đèn báo micro của máy tắt. Đang mở micro thì có biểu tượng luôn hiện trên màn hình và trên đầu nhân vật. Không cài thành phần ghi âm của LiveKit (Egress). Server không lưu âm thanh.
