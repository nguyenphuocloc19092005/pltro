# Triển khai PLtro (Aiven + Cloudinary + Render + Vercel)

| Thành phần | Nơi chạy | Ghi chú |
|---|---|---|
| MySQL | Aiven (gói Free) | Bắt buộc SSL, database tên `defaultdb` |
| Ảnh sự cố, PDF hóa đơn | Cloudinary (Free) | Ổ đĩa Render bị xóa mỗi lần khởi động lại |
| Backend NestJS | Render `pltro-api` | `https://pltro-api.onrender.com` |
| AI FastAPI | Render `pltro-ai` | Chỉ backend gọi, có khóa nội bộ |
| Frontend Next.js | Vercel | `/api/auth/*` đi qua proxy của Vercel |

Làm đúng thứ tự: Aiven → Cloudinary → GitHub → Render → Vercel → cập nhật lại Render.

## 0. Đưa code lên GitHub

1. Tạo repo **Private** trên GitHub, ví dụ `pltro`. Để private vì `backend/assets/fonts` có font Arial của Windows (không được phát hành công khai).
2. Trong thư mục `C:\Users\nguye\PLtro` (có sẵn `.gitignore` ở thư mục gốc):

```bash
git init
git add .
git status
git commit -m "PLtro: first deploy"
git branch -M main
git remote add origin https://github.com/<tai-khoan>/pltro.git
git push -u origin main
```

Trước khi commit, đọc kết quả `git status`. **Không được thấy** `.env`, `node_modules`, `.next`, `backend/storage`.

## 1. Aiven MySQL

1. Đăng ký tại aiven.io, chọn **Create service**, chọn **MySQL**, chọn gói **Free**, đặt tên `pltro-db`.
2. Chờ trạng thái **Running**. Ở tab **Overview**, ghi lại Host, Port, User (`avnadmin`), Password, Database (`defaultdb`). Bấm **Download** ở dòng **CA certificate** và lưu thành `backend/ca.pem` (file này đã được `.gitignore` bỏ qua).
3. Tạo file `backend/.env.aiven`:

```env
DB_HOST=pltro-db-xxxx.aivencloud.com
DB_PORT=12345
DB_USERNAME=avnadmin
DB_PASSWORD=mat-khau-aiven
DB_NAME=defaultdb
DB_CA_FILE=ca.pem
```

4. Tạo bảng trên Aiven. Chạy trong thư mục `backend`:

```bash
node --env-file=.env.aiven scripts/run-sql.mjs schema.sql sql/002_refresh_tokens.sql sql/003_chatbot.sql sql/004_boarding_house_names.sql
```

Kết quả đúng sẽ có dòng `Database defaultdb hiện có 16 bảng.` hoặc gần như vậy.

> Không dùng `mysql.exe` của XAMPP: client MariaDB không đăng nhập được vào MySQL 8 của Aiven.

## 2. Cloudinary

1. Đăng ký tại cloudinary.com. Ở **Dashboard**, ghi lại **Cloud name**, **API Key** và **API Secret**.
2. Vào **Settings**, chọn **Security**, bật **Allow delivery of PDF and ZIP files** rồi lưu. Nếu không bật, PDF hóa đơn sẽ không tải được.

## 3. Render (backend và AI)

1. Đăng ký tại render.com bằng GitHub. Chọn **New**, chọn **Blueprint**, chọn repo `pltro`. Render đọc file `render.yaml` và tạo 2 service.
2. Điền các biến Render hỏi (lúc này chưa có Vercel, tạm điền `FRONTEND_URL=https://example.com`):

| Biến | Giá trị |
|---|---|
| `DB_HOST`, `DB_PORT`, `DB_USERNAME`, `DB_PASSWORD` | Lấy từ Aiven |
| `DB_CA_CERT` | Mở `ca.pem` bằng Notepad, dán **toàn bộ** nội dung, kể cả dòng `-----BEGIN CERTIFICATE-----` |
| `CLOUDINARY_*` | Lấy từ bước 2 |
| `AI_SERVICE_URL` | `https://pltro-ai.onrender.com` |
| `AI_SERVICE_API_KEY` (pltro-api) và `INTERNAL_API_KEY` (pltro-ai) | Cùng một chuỗi ngẫu nhiên, ít nhất 16 ký tự |
| `LLM_API_KEY` | Khóa Gemini. Để trống thì chatbot chạy bằng luật |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Tạm điền `placeholder`. Xem bước 5 |
| `GOOGLE_CALLBACK_URL` | Tạm điền `https://example.com/api/auth/google/callback` |

3. Chờ build xong. Mở `https://pltro-api.onrender.com/api/health`, phải thấy `{"status":"ok",...}`. Mở `https://pltro-ai.onrender.com/health` để kiểm tra AI.

Nếu `pltro-api` lỗi, xem tab **Logs**. Lỗi `Invalid environment configuration` liệt kê đúng biến đang thiếu.

## 4. Vercel (frontend)

1. Đăng ký tại vercel.com bằng GitHub, chọn **Add New**, chọn **Project**, chọn repo `pltro`.
2. Ở **Root Directory**, chọn `frontend`. Framework sẽ tự nhận là Next.js.
3. Điền **Environment Variables**:

```env
NEXT_PUBLIC_API_URL=https://pltro-api.onrender.com
NEXT_PUBLIC_AUTH_PROXY=true
BACKEND_URL=https://pltro-api.onrender.com
```

4. Bấm **Deploy**. Ghi lại địa chỉ, ví dụ `https://pltro.vercel.app`.
5. **Quay lại Render**, mở `pltro-api`, chọn **Environment** và sửa:
   - `FRONTEND_URL=https://pltro.vercel.app`
   - `GOOGLE_CALLBACK_URL=https://pltro.vercel.app/api/auth/google/callback`

   Lưu lại, Render sẽ tự khởi động lại.

> Vì sao `/api/auth` phải đi qua Vercel: cookie đăng nhập (refresh token) phải thuộc tên miền của frontend. Nếu không, Safari và iPhone sẽ chặn cookie, làm người dùng bị đăng xuất mỗi khi tải lại trang. Các API khác dùng Bearer token nên gọi thẳng Render. Socket.IO cũng kết nối thẳng Render.

## 5. Google OAuth (không bắt buộc)

1. Vào Google Cloud Console, chọn **APIs & Services**, chọn **Credentials**, chọn **Create OAuth client ID** loại **Web application**.
2. **Authorized JavaScript origins**: `https://pltro.vercel.app`
3. **Authorized redirect URIs**: `https://pltro.vercel.app/api/auth/google/callback`
4. Điền Client ID và Client Secret vào Render.

## 6. Tạo tài khoản admin

1. Đăng ký tài khoản `admin@pltro.vn` trên trang Vercel.
2. Trong thư mục `backend`, chạy:

```bash
node --env-file=.env.aiven scripts/run-sql.mjs sql/005_make_admin.sql
```

3. Đăng xuất rồi đăng nhập lại. Hệ thống sẽ chuyển vào `/quan-tri`.

## 7. Giữ backend không ngủ

Gói Free của Render tắt service sau 15 phút không có request, lần mở lại mất khoảng 50 giây. Các tác vụ hằng ngày (quá hạn hóa đơn, nhắc lịch xem phòng) cũng chỉ chạy khi service đang thức.

- Tạo monitor miễn phí ở uptimerobot.com: loại HTTP(s), URL `https://pltro-api.onrender.com/api/health`, tần suất 5 phút.
- **Chỉ giữ thức `pltro-api`.** Mỗi tài khoản Render Free có khoảng 750 giờ chạy mỗi tháng, đủ cho đúng 1 service chạy liên tục. `pltro-ai` sẽ ngủ, nên tin nhắn chatbot đầu tiên sau khi AI ngủ có thể báo bận. Mở `https://pltro-ai.onrender.com/health` khoảng 1 phút trước khi demo.

## 8. Kiểm tra sau khi deploy

- [ ] Đăng ký và đăng nhập. Tải lại trang (F5) vẫn còn đăng nhập (thử thêm trên Safari hoặc điện thoại).
- [ ] Chủ trọ tạo dãy trọ và phòng, gửi duyệt. Admin duyệt tin, phòng hiện ở `/tim-phong`.
- [ ] Người thuê đặt lịch xem phòng, chủ trọ nhận thông báo ngay (chuông).
- [ ] Tạo hợp đồng, chốt điện nước, mở PDF hóa đơn có mã QR (file lưu trên Cloudinary).
- [ ] Báo sự cố kèm ảnh, chủ trọ xem được ảnh.
- [ ] Gửi tin nhắn cho chatbot.

## Chạy lại ở máy (local)

Giữ `backend/.env` như cũ (XAMPP, `STORAGE_DRIVER=local`, `COOKIE_SECURE=false`). Trong `frontend/.env.local`, đặt `NEXT_PUBLIC_AUTH_PROXY=false` và để trống `BACKEND_URL`. Không cần sửa code.
