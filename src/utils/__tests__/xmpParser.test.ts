import { describe, expect, it } from 'vitest';
import { createDefaultAdjustments } from '../../constants/presets';
import { exportPresetToXmp, parseLightroomXmp } from '../xmpParser';

describe('parseLightroomXmp', () => {
  it('đọc đúng tên và thông số cơ bản từ file Lightroom .xmp', () => {
    const sampleXmp = `
      <x:xmpmeta xmlns:x="adobe:ns:meta/">
        <rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
          <rdf:Description
            xmlns:crs="http://ns.adobe.com/camera-raw-settings/1.0/"
            crs:Exposure2012="+0.50"
            crs:Contrast2012="+20"
            crs:Saturation="-10"
            crs:IncrementalTemperature="+15"
            crs:IncrementalTint="+8"
            crs:PostCropVignetteAmount="-30"
            crs:GrainAmount="25"
            crs:SplitToningShadowHue="200"
            crs:SplitToningShadowSaturation="25"
          >
            <crs:Name><rdf:Alt><rdf:li xml:lang="x-default">Film Test</rdf:li></rdf:Alt></crs:Name>
          </rdf:Description>
        </rdf:RDF>
      </x:xmpmeta>
    `;

    const preset = parseLightroomXmp(sampleXmp, 'fallback.xmp');
    expect(preset.name).toBe('Film Test');
    expect(preset.category).toBe('custom');
    expect(preset.adjustments.exposure).toBe(19);
    expect(preset.adjustments.contrast).toBe(17);
    expect(preset.adjustments.temperature).toBe(15);
    expect(preset.adjustments.tint).toBe(7);
    expect(preset.adjustments.vignette).toBe(27);
    expect(preset.adjustments.grain).toBe(20);
    expect(preset.adjustments.shadowStrength).toBe(28);
    expect(preset.adjustments.shadowColor).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('nhận diện chế độ đen trắng ConvertToGrayscale', () => {
    const bwXmp = `<rdf:Description crs:ConvertToGrayscale="True" crs:Contrast2012="+40" />`;
    const preset = parseLightroomXmp(bwXmp, 'my_bw_preset.xmp');
    expect(preset.name).toBe('my bw preset');
    expect(preset.adjustments.grayscale).toBe(100);
    expect(preset.adjustments.contrast).toBe(34);
  });

  it('đọc được HSL 8 màu, Highlights/Shadows và ToneCurvePV2012 từ file .xmp', () => {
    const advancedXmp = `
      <rdf:Description
        crs:Highlights2012="-30"
        crs:Shadows2012="+25"
        crs:Clarity2012="+15"
        crs:Dehaze="+10"
        crs:HueAdjustmentGreen="+20"
        crs:SaturationAdjustmentGreen="-35"
        crs:LuminanceAdjustmentOrange="+12"
      >
        <crs:ToneCurvePV2012>
          <rdf:Seq>
            <rdf:li>0, 18</rdf:li>
            <rdf:li>128, 128</rdf:li>
            <rdf:li>255, 245</rdf:li>
          </rdf:Seq>
        </crs:ToneCurvePV2012>
      </rdf:Description>
    `;
    const preset = parseLightroomXmp(advancedXmp, 'portra_test.xmp');
    expect(preset.adjustments.highlights).toBe(-27);
    expect(preset.adjustments.shadows).toBe(23);
    expect(preset.adjustments.clarity).toBe(14);
    expect(preset.adjustments.dehaze).toBe(9);
    expect(preset.adjustments.hsl?.green.hue).toBe(20);
    expect(preset.adjustments.hsl?.green.saturation).toBe(-35);
    expect(preset.adjustments.hsl?.orange.luminance).toBe(12);
    expect(preset.adjustments.curves?.rgb).toEqual([
      { x: 0, y: 18 },
      { x: 128, y: 128 },
      { x: 255, y: 245 },
    ]);
  });

  it('xuất ra .xmp và đọc lại (round-trip) giữ đúng tên, HSL và Tone Curve', () => {
    const adj = createDefaultAdjustments();
    adj.exposure = 19;
    adj.highlights = -27;
    adj.hsl.green.saturation = -35;
    adj.curves.rgb = [
      { x: 0, y: 20 },
      { x: 128, y: 132 },
      { x: 255, y: 250 },
    ];

    const xml = exportPresetToXmp('Mau Da Nang', adj);
    const parsed = parseLightroomXmp(xml, 'mau-da-nang.xmp');
    expect(parsed.name).toBe('Mau Da Nang');
    expect(parsed.adjustments.exposure).toBe(19);
    expect(parsed.adjustments.highlights).toBe(-27);
    expect(parsed.adjustments.hsl?.green.saturation).toBe(-35);
    expect(parsed.adjustments.curves?.rgb).toEqual(adj.curves.rgb);
  });
});
