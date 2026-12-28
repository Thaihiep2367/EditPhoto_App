import { describe, expect, it } from 'vitest';
import { parseAiAdjustmentsJson } from '../aiPromptEngine';
import { runLocalPromptEdit } from '../localPromptEngine';

describe('parseAiAdjustmentsJson', () => {
  it('phân tích JSON bọc trong markdown code fence và giới hạn giá trị an toàn', () => {
    const raw = `\`\`\`json
    {
      "summary": "Đã chỉnh ấm kiểu hoàng hôn và làm mịn da nhẹ.",
      "exposure": 15,
      "temperature": 250,
      "vignette": 28,
      "hsl": {
        "green": { "hue": 20, "saturation": -40, "luminance": -5 }
      },
      "beauty": {
        "skinSmooth": 45,
        "skinBrighten": 25,
        "skinRosy": 18
      }
    }
    \`\`\``;

    const res = parseAiAdjustmentsJson(raw);
    expect(res.summary).toContain('hoàng hôn');
    expect(res.adjustments.exposure).toBe(15);
    expect(res.adjustments.temperature).toBe(100); // bị clamp từ 250 về 100
    expect(res.adjustments.vignette).toBe(28);
    expect(res.adjustments.hsl.green.saturation).toBe(-40);
    expect(res.adjustments.beauty.skinSmooth).toBe(45);
    expect(res.adjustments.beauty.skinBrighten).toBe(25);
  });

  it('ném lỗi rõ ràng khi phản hồi không chứa JSON hợp lệ', () => {
    expect(() => parseAiAdjustmentsJson('Xin lỗi, tôi không hiểu')).toThrow();
  });

  it('runLocalPromptEdit hiểu câu lệnh tiếng Việt mà không cần API Key', () => {
    const res = runLocalPromptEdit('Chỉnh màu hoàng hôn Đà Lạt ấm áp, mịn da nhẹ và tối 4 góc');
    expect(res.adjustments.temperature).toBeGreaterThan(20);
    expect(res.adjustments.vignette).toBeGreaterThan(20);
    expect(res.adjustments.beauty.skinSmooth).toBeGreaterThan(20);
    expect(res.summary).toContain('Chỉnh nhanh theo từ khóa');
  });
});
