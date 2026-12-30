import { expect, test } from '@playwright/test';

test.describe('Lumina Studio E2E', () => {
  test('mở ảnh mẫu, chỉnh màu, LUT 3D, Làm đẹp Auto, AI Lệnh và So sánh không có lỗi runtime', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto('/');
    await expect(page.getByText('Chỉnh sửa ảnh nhanh & dễ dùng')).toBeVisible();

    // 1. Mở ảnh mẫu hoàng hôn
    await page.getByRole('button', { name: 'Ảnh phong cảnh hoàng hôn' }).click();
    const canvas = page.locator('canvas').first();
    await expect(canvas).toBeVisible();
    const box = await canvas.boundingBox();
    expect(box && box.width > 100 && box.height > 100).toBeTruthy();

    // 2. Tab Chỉnh màu: kiểm tra Histogram, Auto Cân bằng, HSL 8 màu và Đường cong
    await expect(page.getByText('Biểu đồ sáng (Histogram RGB)')).toBeVisible();
    await page.getByRole('button', { name: /Auto Cân bằng/i }).click();
    await page.getByRole('button', { name: 'HSL 8 màu' }).click();
    await expect(page.getByText('Chọn dải màu cần chỉnh')).toBeVisible();
    await page.getByRole('button', { name: 'Đường cong' }).click();
    await expect(page.getByText('Đường cong sắc độ (Tone Curve)')).toBeVisible();

    // 3. Tab Bộ lọc: kiểm tra nhóm Hợp da Việt mặc định và chuyển qua tab LUT 3D
    await page.locator('button:visible', { hasText: 'Bộ lọc' }).first().click();
    await expect(page.getByText('Trắng Hồng Tự Nhiên')).toBeVisible();
    await page.getByText('Trắng Hồng Tự Nhiên').click();
    await page.getByRole('button', { name: /LUT 3D/i }).click();
    await expect(page.getByText('Kho LUT 3D (.cube)')).toBeVisible();

    // 4. Tab Làm đẹp: bấm Auto 1 chạm
    await page.locator('button:visible', { hasText: 'Làm đẹp' }).first().click();
    await expect(page.getByText('Làm đẹp chân dung')).toBeVisible();
    await page.getByRole('button', { name: /Tự động làm đẹp/i }).click();

    // 5. Tab AI Lệnh: chạy câu lệnh tiếng Việt không cần API Key
    await page.locator('button:visible', { hasText: 'AI Lệnh' }).first().click();
    await page
      .locator('textarea')
      .fill('Làm ảnh ấm áp hoàng hôn Đà Lạt, mịn da nhẹ và tối 4 góc');
    await page.getByRole('button', { name: /Chạy câu lệnh AI/i }).click();
    await expect(
      page.getByText(/Chỉnh nhanh theo từ khóa \(không cần API Key\)/i)
    ).toBeVisible();

    // 5b. Tab Khung & Watermark: chọn khung Polaroid
    await page.locator('button:visible', { hasText: 'Khung' }).first().click();
    await expect(page.getByText('Khung ảnh & Watermark')).toBeVisible();
    await page.getByRole('button', { name: /Polaroid/i }).click();

    // 6. Bật thanh kéo So sánh Trước / Sau
    await page.getByTitle(/so sánh/i).click();
    await expect(page.getByText('Ảnh gốc', { exact: true })).toBeVisible();
    await expect(page.getByText('Đã chỉnh', { exact: true })).toBeVisible();

    // 7. Mở hộp thoại Xuất ảnh
    await page.locator('header button:visible', { hasText: 'Xuất' }).click();
    await expect(page.getByText('Xuất ảnh thành phẩm')).toBeVisible();
    await page.getByRole('button', { name: 'Hủy' }).click();

    // Đảm bảo không có lỗi JS/WebGL crash nào
    expect(pageErrors).toEqual([]);
  });

  test('giao diện Mobile có thanh công cụ đáy và nút Thu gọn bảng trượt', async ({
    page,
    isMobile,
  }) => {
    test.skip(!isMobile, 'Chỉ chạy trên viewport Mobile');

    await page.goto('/');
    await page.getByRole('button', { name: 'Ảnh hình học Studio' }).click();
    await expect(page.locator('canvas').first()).toBeVisible();

    const bottomNav = page.locator('nav');
    await expect(bottomNav).toBeVisible();

    const collapseBtn = page.getByRole('button', { name: /Thu gọn/i });
    await expect(collapseBtn).toBeVisible();
    await collapseBtn.click();
    await expect(collapseBtn).toBeHidden();

    await bottomNav.getByRole('button', { name: /Bộ lọc/i }).click();
    await expect(page.getByRole('button', { name: /Thu gọn/i })).toBeVisible();
  });
});
