# xode

Trang dò số ba miền tại https://loto.hitler.services.

- `public/`: trang tĩnh (`index.html`, `app.js`, `lib.js`, `styles.css`).
- Kết quả lấy từ RSS của xskt.com.vn qua `/api/feed/<feed>.rss`. nginx proxy và cache 30 giây, nên trình duyệt không vướng CORS.

**Cách nhập số:**
```
12           → AB, 2 con, 1 điểm
45 x2        → AB, 2 con, 2 điểm
123 C        → C, 3 con đuôi, 1 điểm
789 XC       → XC, xỉu chủ, 1 điểm
```

```bash
npm test        # node --test
npm run dev     # http://localhost:8088, proxy RSS bằng Node
docker compose up -d   # nginx:alpine, cổng XODE_PORT (mặc định 8088)
```
