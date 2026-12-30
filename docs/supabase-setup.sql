-- Chạy trong Supabase: SQL Editor > New query > Run

-- 1) Bảng công trình
create table if not exists projects (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null,
  description text default '',
  images text[] default '{}',
  published boolean default true,
  created_at timestamptz default now()
);

-- 2) Kho ảnh công khai
insert into storage.buckets (id, name, public)
values ('cong-trinh', 'cong-trinh', true)
on conflict (id) do nothing;

-- 3) Khách đăng ký tư vấn (chạy thêm đoạn này nếu đã chạy 1) và 2) trước đó)
create table if not exists leads (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text not null,
  address text not null,
  services text[] default '{}',
  area text default '',
  contact_time text default '',
  note text default '',
  status text default 'moi',
  created_at timestamptz default now()
);
