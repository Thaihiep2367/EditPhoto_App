import io
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from PIL import Image, ImageFilter

try:
    import torch
    HAS_CUDA = torch.cuda.is_available()
    DEVICE_NAME = f"CUDA ({torch.cuda.get_device_name(0)})" if HAS_CUDA else "CPU"
except Exception:
    HAS_CUDA = False
    DEVICE_NAME = "CPU"

try:
    from simple_lama_inpainting import SimpleLama
    _lama_model = None
    HAS_LAMA = True
except Exception:
    SimpleLama = None
    _lama_model = None
    HAS_LAMA = False

app = FastAPI(title="Lumina Studio AI Backend", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def get_lama():
    global _lama_model
    if not HAS_LAMA or SimpleLama is None:
        raise HTTPException(
            status_code=503,
            detail="Chưa cài đặt simple-lama-inpainting. Chạy: pip install simple-lama-inpainting",
        )
    if _lama_model is None:
        _lama_model = SimpleLama()
    return _lama_model


@app.get("/health")
def health():
    return {
        "status": "ok",
        "device": DEVICE_NAME,
        "cuda": HAS_CUDA,
        "models": {
            "lama": HAS_LAMA,
            "upscale": True,
        },
    }


@app.post("/api/inpaint")
async def inpaint(
    image: UploadFile = File(...),
    mask: UploadFile = File(...),
):
    img_bytes = await image.read()
    mask_bytes = await mask.read()

    pil_img = Image.open(io.BytesIO(img_bytes)).convert("RGB")
    pil_mask = Image.open(io.BytesIO(mask_bytes)).convert("L")

    if pil_mask.size != pil_img.size:
        pil_mask = pil_mask.resize(pil_img.size, Image.Resampling.NEAREST)

    lama = get_lama()
    result = lama(pil_img, pil_mask)

    buf = io.BytesIO()
    result.save(buf, format="PNG")
    return Response(content=buf.getvalue(), media_type="image/png")


@app.post("/api/upscale")
async def upscale(
    image: UploadFile = File(...),
    scale: int = Form(2),
):
    scale = 4 if scale >= 4 else 2
    img_bytes = await image.read()
    pil_img = Image.open(io.BytesIO(img_bytes)).convert("RGBA")

    max_edge = 4096
    new_w = min(max_edge, pil_img.width * scale)
    new_h = min(max_edge, pil_img.height * scale)

    # Dùng Lanczos + UnsharpMask mặc định; có thể thay bằng RealESRGANer nếu đã tải weights .pth
    upscaled = pil_img.resize((new_w, new_h), Image.Resampling.LANCZOS)
    upscaled = upscaled.filter(ImageFilter.UnsharpMask(radius=1.4, percent=135, threshold=3))

    buf = io.BytesIO()
    upscaled.save(buf, format="PNG")
    return Response(content=buf.getvalue(), media_type="image/png")
