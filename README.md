# xode

Trang dò vé số kiến thiết ba miền tại https://loto.hitler.services.

- `public/`: trang tĩnh (`index.html`, `app.js`, `lib.js`, `styles.css`).
- Kết quả lấy từ RSS của xskt.com.vn qua `/api/feed/<feed>.rss`. nginx proxy và cache 30 giây, nên trình duyệt không vướng CORS.
- `lib.js`: đọc RSS (miền Nam/Trung: mỗi `[Đài]` một bảng, dòng `7: 0028: 45` là giải bảy `002` và giải tám `45`) và dò vé theo cơ cấu giải vé 10.000 đ.

```bash
npm test        # node --test
npm run dev     # http://localhost:8088, proxy RSS bằng Node
docker compose up -d   # nginx:alpine, cổng XODE_PORT (mặc định 8088)
```
