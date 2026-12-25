# Sơ đồ

Trạng thái: ĐỀ XUẤT, chờ chủ dự án duyệt (A-003). Mặt bằng xem `CAMPUS_MAP.md`.

## 1. Kiến trúc hệ thống

```mermaid
%%{init: {"theme":"base","themeVariables":{"background":"#ffffff","primaryColor":"#eaf1f8","primaryBorderColor":"#23527c","primaryTextColor":"#1f2d3d","lineColor":"#4a5b6c","noteBkgColor":"#fff8e1","noteTextColor":"#1f2d3d","noteBorderColor":"#b98a2f","clusterBkg":"#fafbfc","clusterBorder":"#9fb0c0","edgeLabelBackground":"#ffffff","actorBkg":"#eaf1f8","labelBoxBkgColor":"#eaf1f8"}}}%%
flowchart TB
  subgraph B["Trình duyệt của mỗi người"]
    UI["Giao diện (U01)"]
    RT["Runtime Three.js (E01)"]
    IN["Tương tác (D01)"]
    NC["Mạng: dự đoán, nội suy (N01)"]
    VC["Voice và âm thanh không gian (V01)"]
  end
  GP["GitHub Pages: trang tĩnh, GLB, world.json"]
  subgraph S["Một máy chủ"]
    CD["Caddy, HTTPS cổng 443"]
    API["Phiên và token (S01)"]
    RM["Phòng campus, Colyseus (N01)"]
    LK["LiveKit SFU"]
  end
  SH["Mã dùng chung: protocol.ts, step(), va chạm"]
  GP -->|tải một lần| RT
  UI --- RT
  RT --- IN
  IN --- NC
  RT --- NC
  NC <-->|WSS| CD
  VC <-->|WSS báo hiệu| CD
  VC <-->|UDP 7882, dự phòng TCP 7881| LK
  CD --> API
  CD --> RM
  CD --> LK
  API -->|ký token voice| VC
  SH -.-> NC
  SH -.-> RM
```

## 2. Luồng dữ liệu di chuyển

```mermaid
%%{init: {"theme":"base","themeVariables":{"background":"#ffffff","primaryColor":"#eaf1f8","primaryBorderColor":"#23527c","primaryTextColor":"#1f2d3d","lineColor":"#4a5b6c","noteBkgColor":"#fff8e1","noteTextColor":"#1f2d3d","noteBorderColor":"#b98a2f","clusterBkg":"#fafbfc","clusterBorder":"#9fb0c0","edgeLabelBackground":"#ffffff","actorBkg":"#eaf1f8","labelBoxBkgColor":"#eaf1f8"}}}%%
sequenceDiagram
  participant A as Máy của An
  participant S as Phòng campus
  participant B as Máy của Bình
  A->>A: Bấm W, chạy step() ngay, nhân vật đi liền
  A->>S: input seq 101, hướng, đi
  S->>S: Kiểm tra dạng, giới hạn, chạy cùng step()
  S-->>A: vị trí, lastInput 101
  A->>A: Chạy lại input mới hơn 101, chỉnh nếu lệch
  S-->>B: vị trí của An
  B->>B: Vẽ An trễ 120 ms, nội suy cho mượt
```

## 3. Luồng voice

```mermaid
%%{init: {"theme":"base","themeVariables":{"background":"#ffffff","primaryColor":"#eaf1f8","primaryBorderColor":"#23527c","primaryTextColor":"#1f2d3d","lineColor":"#4a5b6c","noteBkgColor":"#fff8e1","noteTextColor":"#1f2d3d","noteBorderColor":"#b98a2f","clusterBkg":"#fafbfc","clusterBorder":"#9fb0c0","edgeLabelBackground":"#ffffff","actorBkg":"#eaf1f8","labelBoxBkgColor":"#eaf1f8"}}}%%
sequenceDiagram
  participant A as Máy của An
  participant S as State server
  participant L as LiveKit SFU
  participant B as Máy của Bình
  A->>S: Xin token voice
  S-->>A: Token 10 phút, chỉ phát micro
  A->>L: Kết nối, không tự đăng ký, chưa cho ai nghe
  A->>A: Bấm micro, trình duyệt hỏi quyền
  A->>L: Phát 1 luồng Opus 24 kbps
  loop Mỗi 200 ms
    S->>S: Tính khoảng cách, vùng âm học
  end
  S-->>A: voiceAudience có Bình
  A->>L: Cho phép Bình nghe
  B->>B: Tự tính khoảng cách, thấy An dưới 18 m
  B->>L: Đăng ký luồng của An
  L-->>B: Âm thanh của An
  B->>B: To nhỏ theo khoảng cách, trái phải theo hướng
  Note over A,B: Xa hơn 22 m thì hủy đăng ký
```

## 4. Tương tác người chơi và vật thể

```mermaid
%%{init: {"theme":"base","themeVariables":{"background":"#ffffff","primaryColor":"#eaf1f8","primaryBorderColor":"#23527c","primaryTextColor":"#1f2d3d","lineColor":"#4a5b6c","noteBkgColor":"#fff8e1","noteTextColor":"#1f2d3d","noteBorderColor":"#b98a2f","clusterBkg":"#fafbfc","clusterBorder":"#9fb0c0","edgeLabelBackground":"#ffffff","actorBkg":"#eaf1f8","labelBoxBkgColor":"#eaf1f8"}}}%%
sequenceDiagram
  participant A as Máy của An
  participant S as Phòng campus
  participant B as Máy của Bình
  par Cùng bấm một ghế
    A->>S: interact ghế h1_05, rev 0
  and
    B->>S: interact ghế h1_05, rev 0
  end
  S->>S: Xét của An trước: gần, trống, rev khớp
  S-->>A: Được, rev 1
  S-->>B: Không được, STALE
  S-->>A: Ghế h1_05 có An
  S-->>B: Ghế h1_05 có An
  B->>B: Báo: ghế vừa có người ngồi
```

## 5. Vòng đời một người chơi

```mermaid
%%{init: {"theme":"base","themeVariables":{"background":"#ffffff","primaryColor":"#eaf1f8","primaryBorderColor":"#23527c","primaryTextColor":"#1f2d3d","lineColor":"#4a5b6c","noteBkgColor":"#fff8e1","noteTextColor":"#1f2d3d","noteBorderColor":"#b98a2f","clusterBkg":"#fafbfc","clusterBorder":"#9fb0c0","edgeLabelBackground":"#ffffff","actorBkg":"#eaf1f8","labelBoxBkgColor":"#eaf1f8"}}}%%
stateDiagram-v2
  [*] --> ManHinhVao
  ManHinhVao --> TrongCampus: có phiên, còn chỗ
  ManHinhVao --> ManHinhVao: campus đầy hoặc sai mã
  TrongCampus --> RotMang: mất kết nối
  RotMang --> TrongCampus: nối lại trong 30 giây
  RotMang --> [*]: quá 30 giây
  TrongCampus --> [*]: rời đi
```
