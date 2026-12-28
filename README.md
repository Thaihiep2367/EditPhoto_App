# Lumina Studio — Ứng dụng Chỉnh Ảnh Trực Tuyến

Ứng dụng chỉnh ảnh trên nền Web (React + TypeScript + Vite + Tailwind CSS + WebGL), giao diện 100% tiếng Việt, tối ưu cho cả máy tính và điện thoại.

## Tính năng chính
- **Chỉnh màu chuyên sâu (WebGL GPU):** Phơi sáng, tương phản, Highlights/Shadows/Whites/Blacks, Clarity, Dehaze, Nhiệt độ màu, Tint, Fade, Grain, Vignette.
- **HSL 8 màu & Đường cong sắc độ (Tone Curve):** Chỉnh riêng 8 dải màu và đường cong RGB / R / G / B trực quan.
- **22+ Bộ lọc phong cách Lightroom & Nhập `.xmp`:** Hỗ trợ thanh cường độ bộ lọc và nhập trực tiếp file `.xmp` Lightroom.
- **Nhiều lớp ảnh & Mặt nạ lớp (Layer Mask):** Chèn thêm ảnh chồng, hình khối, chữ, cọ vẽ/tẩy, chế độ hòa trộn (Blend Mode) và tô mặt nạ ẩn/hiện từng vùng.
- **Công cụ nâng cao & AI:** Tách nền AI 1 chạm (`@imgly/background-removal` chạy local bằng ONNX/WASM), xóa chi tiết nhỏ, làm nét + phóng to 2x.
- **Tự lưu tự động:** Lưu bản nháp và preset đã nhập vào IndexedDB.

## Chạy ở máy local
```bash
npm install
npm run dev
```

## Kiểm thử & Build
```bash
npm test
npm run test:e2e
npm run build
```

## Bật Proxy Gemini AI an toàn trên Cloudflare Pages (Tùy chọn)
1. Trong Cloudflare Dashboard → **Workers & Pages → KV**, tạo một KV Namespace (ví dụ `lumina-rate-limit`).
2. Vào dự án `EditPhoto_App` → **Settings → Bindings** → thêm KV Namespace với tên biến `AI_RATE_LIMIT`.
3. Vào **Settings → Variables and Secrets** → thêm `GEMINI_API_KEY` (Secret) và tùy chọn `DAILY_LIMIT` (mặc định `20` lượt/IP/ngày) → Redeploy.

