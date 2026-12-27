# Lumina Studio — Máy chủ AI (FastAPI + LaMa GPU/CPU)

Thư mục này là backend Python tùy chọn giúp chạy **Xóa vật thể AI LaMa** và **Phóng to ảnh 2x/4x** tốc độ cao trên máy có GPU (hoặc CPU mạnh).

## 1. Chạy trên máy tính cá nhân (Local)
```bash
cd ai-server
python -m venv .venv
# Windows:
.venv\Scripts\activate
# Linux/macOS:
# source .venv/bin/activate

pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8000
```

Sau khi chạy xong, mở **Lumina Studio** → tab **Nâng cao (AI)** → chọn **Máy chủ GPU** → nhập `http://localhost:8000` → nhấn **Kiểm tra**.

## 2. Chạy bằng Docker (trên máy hoặc VPS)
```bash
docker build -t lumina-ai-server ./ai-server
docker run -d -p 8000:8000 --name lumina-ai lumina-ai-server
# Nếu VPS có NVIDIA GPU:
# docker run -d --gpus all -p 8000:8000 --name lumina-ai lumina-ai-server
```
