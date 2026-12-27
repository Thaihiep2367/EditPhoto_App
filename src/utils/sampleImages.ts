export function createSampleImageDataUrl(variant: 'sunset' | 'studio'): string {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 800;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  if (variant === 'sunset') {
    // Bầu trời hoàng hôn
    const sky = ctx.createLinearGradient(0, 0, 0, 520);
    sky.addColorStop(0, '#1e1b4b');
    sky.addColorStop(0.45, '#7c2d12');
    sky.addColorStop(0.8, '#f97316');
    sky.addColorStop(1, '#fde047');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 1280, 520);

    // Mặt trời
    const sun = ctx.createRadialGradient(640, 410, 15, 640, 410, 140);
    sun.addColorStop(0, '#fef9c3');
    sun.addColorStop(0.4, '#fde047');
    sun.addColorStop(1, 'rgba(251,146,60,0)');
    ctx.fillStyle = sun;
    ctx.beginPath();
    ctx.arc(640, 410, 140, 0, Math.PI * 2);
    ctx.fill();

    // Dãy núi xa
    ctx.fillStyle = '#312e81';
    ctx.beginPath();
    ctx.moveTo(0, 520);
    ctx.lineTo(190, 390);
    ctx.lineTo(420, 480);
    ctx.lineTo(680, 360);
    ctx.lineTo(960, 470);
    ctx.lineTo(1140, 385);
    ctx.lineTo(1280, 460);
    ctx.lineTo(1280, 520);
    ctx.closePath();
    ctx.fill();

    // Dãy núi gần
    ctx.fillStyle = '#1e1b4b';
    ctx.beginPath();
    ctx.moveTo(0, 520);
    ctx.lineTo(120, 455);
    ctx.lineTo(340, 515);
    ctx.lineTo(560, 445);
    ctx.lineTo(840, 510);
    ctx.lineTo(1060, 435);
    ctx.lineTo(1280, 505);
    ctx.lineTo(1280, 520);
    ctx.closePath();
    ctx.fill();

    // Mặt biển phản chiếu
    const sea = ctx.createLinearGradient(0, 520, 0, 800);
    sea.addColorStop(0, '#c2410c');
    sea.addColorStop(0.5, '#312e81');
    sea.addColorStop(1, '#0f172a');
    ctx.fillStyle = sea;
    ctx.fillRect(0, 520, 1280, 280);

    // Ánh nắng phản chiếu trên nước
    ctx.fillStyle = 'rgba(254, 240, 138, 0.45)';
    for (let i = 0; i < 18; i++) {
      const y = 532 + i * 14;
      const w = 180 - i * 6;
      ctx.fillRect(640 - w / 2, y, w, 4);
    }
  } else {
    // Nền Studio hình học hiện đại
    const bg = ctx.createLinearGradient(0, 0, 1280, 800);
    bg.addColorStop(0, '#0f172a');
    bg.addColorStop(0.5, '#1e293b');
    bg.addColorStop(1, '#312e81');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1280, 800);

    // Các khối tròn gradient nhiều màu để thử chỉnh màu & bộ lọc
    const circles = [
      { x: 340, y: 340, r: 210, c1: '#f43f5e', c2: '#fb923c' },
      { x: 860, y: 280, r: 190, c1: '#06b6d4', c2: '#3b82f6' },
      { x: 640, y: 540, r: 230, c1: '#a855f7', c2: '#ec4899' },
      { x: 1020, y: 580, r: 140, c1: '#22c55e', c2: '#14b8a6' },
    ];

    for (const c of circles) {
      const g = ctx.createLinearGradient(c.x - c.r, c.y - c.r, c.x + c.r, c.y + c.r);
      g.addColorStop(0, c.c1);
      g.addColorStop(1, c.c2);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Thẻ kính mờ trung tâm
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(410, 290, 460, 220, 28);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 44px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('LUMINA STUDIO', 640, 385);
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.font = '400 22px Inter, sans-serif';
    ctx.fillText('Ảnh mẫu thử bộ lọc & lớp ảnh', 640, 440);
  }

  return canvas.toDataURL('image/png');
}
