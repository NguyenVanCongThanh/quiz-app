# Giao diện Ôn tập Trắc nghiệm — Python & Khoa học Dữ liệu

Ứng dụng web tĩnh **không cần backend, không cần cài npm, hoạt động 100% offline** được sinh từ file [exam_practice.md](../exam_practice.md) (160 câu hỏi, 11 chương — đã bổ sung Chương 11 bám sát `Cheatsheet_PF4DS_v2_fixed.pdf`).

## Cách chạy trên máy local

### Cách 1: Mở trực tiếp file HTML (nhanh nhất)
Mở trực tiếp `quiz-app/index.html` bằng trình duyệt bất kỳ (Chrome, Edge, Firefox, Safari). Dữ liệu được nạp từ `data/exams-bundle.js` nên không gặp lỗi CORS khi dùng giao thức `file://`.

### Cách 2: Chạy server cục bộ bằng Python (chỉ lắng nghe `127.0.0.1`)
```bash
cd /home/thanh/LeThanhSach
python3 -m http.server 8765 --bind 127.0.0.1 --directory quiz-app
```
Sau đó mở `http://127.0.0.1:8765` trên trình duyệt.

## Chức năng chính
- **Chế độ Luyện tập:** Chọn và đổi đáp án tự do → bấm **Kiểm tra đáp án** (`Enter`) để xem Đúng/Sai, giải thích chi tiết và mục **Phân tích loại trừ** tách riêng.
- **Chế độ Kiểm tra:** Chọn phạm vi chương, độ khó, số câu, xáo trộn thứ tự câu hỏi (giữ cố định A–D để không vỡ tham chiếu trong mục *Loại trừ*) và giới hạn thời gian tùy chọn. Đáp án, màu đúng/sai và giải thích được ẩn hoàn toàn trong lúc làm bài. Sau khi nộp hiển thị tổng điểm, phân tích theo từng chương, xem lại bài và làm lại câu sai/bỏ trống.
- **Lưu trữ tách biệt:** `localStorage` lưu riêng tiến độ Luyện tập, phiên Kiểm tra đang dở, lịch sử 20 lần thi gần nhất và cài đặt Sáng/Tối.
- **Bộ lọc & Tìm kiếm:** Lọc động theo chương, độ khó, dạng câu hỏi, trạng thái (chưa làm / đã chọn / đúng / sai / đánh dấu) và tìm nhanh theo số câu hoặc từ khóa (trong chế độ Kiểm tra đang diễn ra chỉ tìm trong đề bài/code, không tìm trong giải thích).
- **Trình hiển thị thuần DOM (an toàn CSP & XSS):** Tô màu cú pháp Python, hiển thị công thức toán LaTeX nội tuyến, bảng GFM, danh sách lồng nhau, giữ nguyên backslash (`Q1`) và đánh dấu khoảng trắng cuối có ý nghĩa (`Q10`). Không dùng `innerHTML`, `alert()` hay `confirm()`.
- **Tiện ích bổ sung:** Giao diện Sáng / Tối, nút sao chép & word-wrap cho code dài, phím tắt (`A–D`/`1–4`, `←`/`→`, `J`/`K`, `Enter`, `F`, `Esc`), modal Phụ lục 9 lỗi PDF gốc, và xuất/nhập file JSON sao lưu tiến độ.

## Cách bổ sung câu hỏi hoặc thêm bộ đề mới

1. Chỉnh sửa `exam_practice.md` hoặc tạo file `.md` mới theo cùng cấu trúc (`## PHẦN A`, `## Chương N: ...`, `**Câu N** \`[Độ khó | Dạng câu]\``, `## PHẦN B`, bảng đáp án nhanh, giải thích chi tiết).
2. Chạy lại script chuyển đổi dữ liệu:
   ```bash
   python3 quiz-app/scripts/build_data.py
   ```
   Nếu có nhiều bộ đề (ví dụ `exam_practice.md` và `exam_ml.md`):
   ```bash
   python3 quiz-app/scripts/build_data.py --input exam_practice.md --input exam_ml.md
   ```
3. Tải lại trình duyệt — bộ chọn bộ đề (`Deck Switcher`) và các bộ lọc chương/độ khó/dạng câu tự động cập nhật từ `data/manifest.json` mà không cần sửa code giao diện.

## Lưu ý bảo mật & thiết kế
- Áp dụng CSP nghiêm ngặt (`default-src 'self'; script-src 'self'; style-src 'self'; object-src 'none'; base-uri 'none'`).
- Toàn bộ DOM được dựng bằng `document.createElement()` / `document.createElementNS()` / `textContent` — không dùng `innerHTML` hay thư viện CDN ngoài.
- Dữ liệu `localStorage` được kiểm tra schema và khóa câu hỏi trước khi nạp (không lưu thông tin xác thực hay dữ liệu cá nhân nhạy cảm).
