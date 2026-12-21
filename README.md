# VinFast Omnichannel CRM - Backend (Node.js + Express + Socket.IO + SQLite)

## 1. Chạy trên máy cá nhân (Local)
1. Cài đặt **Node.js (LTS)** từ `https://nodejs.org`.
2. Mở Terminal tại thư mục `VinFast_Backend`:
   ```bash
   npm install
   npm start
   ```
3. Server chạy tại `http://localhost:3000`. Database SQLite tự động khởi tạo tại `data/vinfast_crm.sqlite` từ `database.sql`.

## 2. Đưa Backend lên mạng miễn phí (Render.com)
1. Tạo 1 Repository mới trên GitHub và đẩy thư mục `VinFast_Backend` lên.
2. Vào **https://render.com** -> **New +** -> **Web Service** -> chọn repo vừa đẩy.
3. Cấu hình:
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
4. Sau khi Deploy xong, Render sẽ cấp link HTTPS dạng `https://vinfast-backend.onrender.com`.
5. Mở file `VinFast_Web_KhoaLuan/assets/js/config.js`, sửa `window.VF_API_URL` thành link Render đó và thả lại thư mục `VinFast_Web_KhoaLuan` lên Netlify!
