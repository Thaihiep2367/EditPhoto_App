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
npm run build
```
