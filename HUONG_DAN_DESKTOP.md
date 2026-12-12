# Bầu Pizza Auto Content Studio — bản Desktop Windows

## Cách tạo bộ cài
1. Giữ nguyên file `.env.local` trong thư mục dự án hiện tại. Không gửi file này cho người khác.
2. Máy cần Node.js 22 LTS hoặc mới hơn và Internet trong lần cài gói Electron đầu tiên.
3. Nhấp đúp `CAI_DAT_DESKTOP.bat`.
4. Khi hoàn tất, mở thư mục `release` và chạy bộ cài `.exe`.

## Cấu hình API lần đầu
Ứng dụng Desktop lưu cấu hình riêng tại `%APPDATA%\BauPizzaAutoContentStudio\.env.local`.
Sau khi cài ứng dụng, chạy `SAO_CHEP_CAU_HINH_DESKTOP.bat` ngay trong thư mục dự án cũ để sao chép cấu hình sang đúng vị trí. Nếu ứng dụng đã tạo file cấu hình trống trước đó, hãy mở `%APPDATA%\BauPizzaAutoContentStudio` và tự thay file `.env.local` sau khi sao lưu. Không gửi file này qua chat vì chứa khóa bí mật.

Giữ nguyên các giá trị hiện có của bạn, đặc biệt Supabase, OpenAI, Meta Page ID, Meta Page Access Token và CRON_SECRET. Mặc định `AUTO_PUBLISH=false`; chỉ bật `true` sau khi đã thử đăng thành công.

## Cách dùng
- Mở ứng dụng từ shortcut Desktop/Start Menu.
- Ứng dụng tự khởi động Next.js và Scheduler ở chế độ nền.
- Bấm nút X sẽ ẩn ứng dụng xuống khay hệ thống (gần đồng hồ Windows), không dừng lịch.
- Nhấp đúp biểu tượng khay để mở lại.
- Chuột phải biểu tượng khay → **Thoát hoàn toàn** để dừng cả máy chủ và Scheduler.

Máy tính cần bật và có Internet để lịch chạy. Khi Windows tắt hoặc máy ngủ, lịch không thể đăng bài.

## Lưu ý
- Bộ cài không nhúng `.env.local` để tránh đóng gói khóa API và Page Token vào file cài đặt.
- Dự án vẫn giữ được cách chạy web cũ bằng `start_auto_content_studio.bat`.
