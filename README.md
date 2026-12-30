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

- Thay logo tạm (`public/img/logo.png`, logo nền trong suốt) bằng logo vector (SVG) nếu có.
- Thay địa chỉ văn phòng/cửa hàng và email (số điện thoại đã cập nhật 0358.168.406).
- Thay ảnh và nội dung công trình mẫu.
