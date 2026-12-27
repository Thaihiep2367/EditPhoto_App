import { beforeEach, describe, expect, it } from 'vitest';
import { useEditorStore } from '../useEditorStore';

describe('useEditorStore', () => {
  beforeEach(() => {
    useEditorStore.getState().loadImage('data:image/png;base64,AAA', 'test.png', 1000, 800);
  });

  it('áp dụng bộ lọc và điều chỉnh cường độ chính xác', () => {
    const store = useEditorStore.getState();
    store.applyPreset('kodak-portra-400', 100);
    const fullTemp = useEditorStore.getState().adjustments.temperature;
    expect(fullTemp).toBe(14);
    expect(useEditorStore.getState().adjustments.hsl.green.saturation).toBe(-24);

    useEditorStore.getState().setPresetIntensity(50);
    expect(useEditorStore.getState().adjustments.temperature).toBe(7);
    expect(useEditorStore.getState().adjustments.hsl.green.saturation).toBe(-12);
  });

  it('hỗ trợ Hoàn tác (Undo) và Làm lại (Redo)', () => {
    const store = useEditorStore.getState();
    store.commitHistory();
    store.setAdjustment('brightness', 45);
    expect(useEditorStore.getState().adjustments.brightness).toBe(45);

    useEditorStore.getState().undo();
    expect(useEditorStore.getState().adjustments.brightness).toBe(0);

    useEditorStore.getState().redo();
    expect(useEditorStore.getState().adjustments.brightness).toBe(45);
  });

  it('tạo, nhân bản và xóa lớp đúng thứ tự', () => {
    const id = useEditorStore.getState().addShapeLayer('star');
    expect(useEditorStore.getState().layers.length).toBe(2);

    useEditorStore.getState().duplicateLayer(id);
    expect(useEditorStore.getState().layers.length).toBe(3);

    useEditorStore.getState().deleteLayer(id);
    expect(useEditorStore.getState().layers.length).toBe(2);
  });
});
