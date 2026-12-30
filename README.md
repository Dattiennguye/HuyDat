# HUYDAT Garden

Website giới thiệu bonsai, tiểu cảnh và hồ cá cảnh. Node.js + Express, giao diện tĩnh.

## Chạy thử

```bash
npm install
npm start
```

Mở http://localhost:3000

## Đăng công trình mới

1. Thêm ảnh vào `public/img/` (ví dụ `public/img/cong-trinh-01.jpg`).
2. Thêm một mục vào `data/projects.json`:

```json
{
  "id": "cong-trinh-03",
  "title": "Tên công trình",
  "category": "bonsai",
  "date": "2027-01-05",
  "image": "/img/cong-trinh-01.jpg",
  "description": "Mô tả ngắn.",
  "published": true
}
```

`category` nhận: `bonsai`, `tieu-canh`, `ca-canh`. Đặt `"published": false` để ẩn mục.

## Deploy lên Render

Repo có sẵn `render.yaml`. Trên Render chọn New > Blueprint, trỏ tới repo này. Health check: `/healthz`.

Tên miền sẽ được gắn sau trong phần Settings > Custom Domains của service.

## Việc còn lại

- Thay logo tạm (`public/img/logo.svg`) bằng logo thật từ bộ truyền thông.
- Thay thông tin liên hệ (số điện thoại, email, địa chỉ).
- Thay ảnh và nội dung công trình mẫu.
