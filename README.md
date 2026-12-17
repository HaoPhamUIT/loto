# xode

Trang tính lô đề ba miền tại https://loto.hitler.services.

- `public/`: trang tĩnh (`index.html`, `app.js`, `lib.js`, `styles.css`).
- Kết quả lấy từ RSS của xskt.com.vn qua `/api/feed/<feed>.rss`. nginx proxy và cache 30 giây, nên trình duyệt không vướng CORS.
- `lib.js`: đọc RSS và tính lô theo công thức:
  - **AB** (lô 2 con): trúng 70k, đánh 1k trúng 70k (tổng × 0.7)
  - **C** (lô 3 con): MN/MT trúng 80k (tổng × 14.4), MB trúng 80k (tổng × 21.6)
  - **XC** (xỉu chủ): trúng 600k
  - **C3** (lô 3 con đầu): trúng 600k

**Cách nhập lô:**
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
