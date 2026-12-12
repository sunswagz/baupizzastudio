# Bầu Pizza Desktop – GitHub Auto Update patch

Patch này bổ sung `electron-updater` và GitHub Releases vào bản Desktop.

## Repository mặc định
- Owner: `sunswagz`
- Repository: `bau-pizza-auto-content-studio`
- Release tag dạng `v0.2.0`, `v0.3.0`...

Nếu repository của bạn có tên/owner khác, sửa `build.publish` trong `package.json` trước khi build.

## Cài patch vào mã nguồn (chỉ làm một lần)
1. Giải nén patch vào thư mục mã nguồn `auto-content-studio`, chọn ghi đè các file.
2. Mở PowerShell tại thư mục mã nguồn và chạy:
   `npm install`
3. Đưa toàn bộ mã nguồn lên GitHub repository đã tạo, bao gồm `.github/workflows/release.yml`.
4. Tạo tag phiên bản đầu tiên, ví dụ `v0.2.0`, rồi push tag lên GitHub.
5. GitHub Actions tự build bộ cài Windows và phát hành assets cùng `latest.yml`.
6. Cài bản Desktop được build từ phiên bản này một lần. Những bản sau app sẽ tự kiểm tra, tải nền và hỏi trước khi khởi động lại.

## Phát hành các bản tiếp theo
- Tăng `version` trong `package.json` (ví dụ `0.2.0` -> `0.3.0`).
- Commit và push mã nguồn.
- Tạo tag tương ứng `v0.3.0` và push tag.
- GitHub Actions build và publish Release tự động.

## An toàn dữ liệu
- Cấu hình `.env.local` vẫn nằm trong `%APPDATA%\BauPizzaAutoContentStudio\.env.local`.
- Không đưa `.env.local`, Page Access Token, OpenAI API key hoặc Supabase service key lên GitHub.
- Không thay đổi `app.setPath('userData', ...)`; đó là nơi giữ cấu hình riêng của người dùng.
- Khi app phát hiện bản mới, file tải xuống được cài sau khi người dùng chọn cập nhật ngay hoặc khi thoát ứng dụng lần sau.

## Ghi chú
Patch được tạo dựa trên `auto-content-studio-desktop-ready.zip`. Trước khi phát hành cần chạy build và thử update trên một máy/bản cài thử, không phát hành thẳng lên máy đang dùng khi chưa kiểm tra.
