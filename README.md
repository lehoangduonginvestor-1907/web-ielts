# SealIELTS — tự học IELTS

Web luyện đủ bốn kỹ năng IELTS cho một người học (và một người kèm). Reading và Listening luyện trên đề Cambridge: mỗi câu có dẫn chứng trích từ bài, dịch tiếng Việt, giải thích, cặp paraphrase và bẫy. Writing và Speaking được AI chấm theo bốn tiêu chí của IELTS. Kèm theo bài học kỹ năng, nhật ký, chuỗi ngày học, ôn từ vựng lặp lại ngắt quãng và sổ lỗi tự quay vòng. Giao diện tiếng Anh; lời giải đề và nghĩa từ vựng giữ tiếng Việt.

## Chạy

```bash
npm install
npm run dev -- -p 3100   # http://localhost:3100
```

`npm test` chạy test tự động (Vitest) cho phần logic trong `src/lib/`: chấm điểm, quy đổi band, lặp lại ngắt quãng, Sổ lỗi, chuỗi ngày và vé nghỉ, bậc thang mở phần khó, gộp tiến độ giữa hai máy. `npm run test:watch` để chạy lại mỗi khi sửa code.

`npm run validate` kiểm tra toàn bộ đề trong `content/`: đủ 40 câu, đủ đáp án, chỗ trống khớp số câu, và **câu dẫn chứng của mọi lời giải phải có thật trong bài đọc/transcript**.

## Tính năng

- **Hôm nay** (`/`): kế hoạch vừa số phút mục tiêu (kỹ năng lâu chưa luyện nhất và một việc ngắn; từ 45 phút thêm kỹ năng thứ hai nếu còn chỗ), việc khác để tuỳ chọn hoặc đổi. Việc ngắn thay phiên giữa thẻ từ, lỗi sai và dạng câu yếu nhất. Lần học gần nhất cách đây từ 3 ngày thì chỉ giao một việc tối đa 10 phút, hai ngày học kế tiếp tăng lên khoảng 50% rồi 75% mục tiêu (`src/lib/dayPlan.ts`). Kèm theo vòng mục tiêu phút, chuỗi 7 ngày, band ước tính, dạng câu hay sai và dạng đang tiến bộ. Band cao nhất mới, dạng câu tăng từ 20 điểm phần trăm (15 câu gần nhất so với 15 câu trước) và cột mốc mới đều có thông báo chúc mừng (`src/lib/wins.ts`).
- **Luyện đề** (`/practice`): theo cuốn / đề / phần. Lộ trình bậc thang cho người mới: Listening Part 1–2 và Reading Passage 1 trước; đạt trung bình 70% (3–5 lần gần nhất) thì mở phần khó hơn.
- **Phòng thi** (`/test/[id]/[listening|reading]?p=1,2`): chế độ luyện tập (tua, chỉnh tốc độ, không giờ) hoặc thi thử (audio chạy một lần và tự chuyển phần; Reading 20 phút/bài, hết giờ tự nộp). Tô sáng, lưu từ kèm câu ngữ cảnh, đánh dấu câu, lưu nháp tự động.
- **Xem lại**: điểm, band, độ chính xác theo dạng câu; mỗi câu có lời giải và nút "Xem trong bài" tô xanh câu dẫn chứng.
- **Sổ lỗi** (`/mistakes`): câu sai quay lại sau 1 → 3 → 7 ngày, đúng 3 lần thì gạch; gắn lý do sai và xem thống kê.
- **Từ vựng** (`/vocab`): thẻ từ lấy từ bài, ôn kiểu SM-2, phát âm bằng giọng có sẵn của trình duyệt.
- **Kỹ năng** (`/skills`): 24 bài học cách làm từng dạng câu (Reading, Listening, Writing, Speaking) kèm câu thử nhanh, và kho luyện theo dạng.
- **Writing** (`/writing`): 16 đề Task 1 và 16 đề Task 2 theo ba chế độ (viết theo đoạn có gợi ý riêng cho từng dạng đề, viết tự do, thi thử 20/40 phút), và 16 bài thi đủ 60 phút. AI chấm bốn tiêu chí, chỉ ra câu cần sửa ngay trong bài, viết lại đoạn lên một band và gợi ý từ vựng.
- **Speaking** (`/speaking`): 24 chủ đề, thi thử với giám khảo Gemini Live (nói chuyện trực tiếp, tự nối lại khi rớt mạng hoặc khi hết 10 phút của một kết nối), ghi âm cả buổi rồi AI nghe bản ghi để chấm bốn tiêu chí. Mỗi câu cần sửa có vòng "nói lại": nghe đoạn gốc, nghe câu mẫu, tự ghi âm và nghe so hai bản (app không chấm phát âm; bản ghi chỉ nằm trên máy, chỉ dấu "đã nói lại" được đồng bộ).
- Có điểm rồi thì trang kết quả Writing và Speaking gợi ý một bài học theo tiêu chí thấp nhất và một đề cùng dạng (`src/lib/nextStep.ts`). Đề tự soạn nằm ở `src/lib/writingBank.ts` và `src/lib/speakingBank.ts`; biểu đồ vẽ từ số liệu bằng `src/lib/chartSvg.ts`.
- **Nhật ký** (`/journal`): lịch nhiệt 18 tuần, phút học 14 ngày, tâm trạng, ghi chú, mốc thành tích; cài đặt và sao lưu/khôi phục dữ liệu.
- **Người kèm** (`/coach`): xem tiến độ của người học và để lại lời nhắn (khi đăng nhập bằng mã người kèm).

Chuỗi ngày: một ngày được tính khi làm xong ít nhất 1 phần, hoặc ôn ≥ 10 thẻ, hoặc học ≥ 10 phút. Cứ 7 ngày liên tiếp được 1 vé nghỉ (tối đa 2), tự dùng khi lỡ một ngày.

Sự kiện Giáng sinh (`src/lib/season.ts`, lặp lại mỗi năm): 24–25/12 các trang chính đổi giao diện (phòng làm bài giữ nguyên); từ 24 tới hết 31/12 mở được hộp quà 3 vé nghỉ (được giữ vượt mức 2) và xem tổng kết năm ở `/wrapped`. Xem trước khi chưa tới ngày: mở `/?event=noel`, tắt bằng `/?event=off`; bản xem trước không cộng vé.

Dữ liệu học nằm trong `localStorage` của trình duyệt (khoá `ielts.v1`) để phản hồi tức thì, và được đồng bộ với máy chủ (`/api/progress`: `data/progress.json` khi chạy trên máy, Vercel Blob khi deploy). Học trên hai máy thì hai bản được gộp, không bản nào ghi đè bản nào. Vẫn có thể sao lưu tay ở *Nhật ký → Cài đặt*.

## Chấm Writing và Speaking

Người học bấm **Grade now** dưới bài làm; máy chủ tự gọi Gemini (`src/lib/autoGrade.ts`) và thử lần lượt:

1. **Gemini 4 Neon** bằng khoá trả phí `GEMINI_GRADE_KEY`, khi ngân sách tháng còn đủ (`GRADE_BUDGET_USD`, mặc định 2 USD).
2. **Gemini 4 Helium**, rồi **Gemini 4 Hydrogen**, bằng khoá miễn phí `GEMINI_API_KEY`. Cả hai quá tải thì chờ rồi hỏi lại, tối đa hai lần; cả lượt chấm không quá 4 phút 40 giây.
3. Vẫn không được thì trang bài làm mở phần **chấm tay**.

- Trang kết quả ghi rõ model nào đã chấm. Các model có thể cho điểm hơi lệch nhau.
- Gói miễn phí cho 20 lượt mỗi model mỗi ngày, và lượt bị báo quá tải cũng bị trừ (thử 24/12/2026).
- Một bài Writing đo được khoảng 2.750 token vào và 14.400 token ra (Helium, 24/12/2026). Tính theo giá Neon là chừng 0,22 USD, nên 2 USD chấm được khoảng 8 bài (app ngừng khi số còn lại không đủ cho lượt đắt nhất có thể).
- **Ngân sách:** trước mỗi lượt trả phí, app giữ chỗ số tiền tối đa lượt đó có thể tốn, chấm xong mới sửa lại theo số token thật, nên không vượt mức. Sổ nằm ở `data/grade-usage.json` (hoặc trên Blob); số đã tiêu hiện ở *Journal → Settings*. Không đọc được sổ thì app không dùng khoá trả phí. Khi Google đổi giá, sửa bảng giá trong `src/lib/gradeBudget.ts`.
- **Chấm tay** (`src/components/GeminiGradeGuide.tsx`): người học gửi lời nhắc cho Gemini của mình trong Chrome (nút ✦, hoặc gemini.google.com), chép khối JSON rồi quay lại trang. Sau khi Chrome được phép đọc bộ nhớ tạm, app tự nhận kết quả khi người học quay lại. Speaking phải tải bản ghi lên bằng tay.
- Cả ba cách dùng chung một lời nhắc (`src/lib/manualGrade.ts`), và máy chủ luôn kiểm tra kết quả (đủ bốn tiêu chí, câu trích đúng với bài) rồi mới tính band theo quy tắc IELTS.
- Tên model giám khảo Speaking trực tiếp đổi được bằng `GEMINI_LIVE_MODEL` / `GEMINI_LIVE_FAST_MODEL`.

## Nội dung đề

Đề Cambridge có bản quyền: **không đưa `content/` lên git, không đặt trong `public/`, không deploy công khai**. Thư mục `content/` đã nằm trong `.gitignore`; audio được phát qua `/api/audio/[file]`.

```
content/
  index.json          mục lục (sinh tự động)
  tests/c17t1.json    một đề: listening[4] + reading[3]
  audio/c17t1-l1.mp3
```

### Nhập đề hàng loạt bằng Gemini (Antigravity)

Cách đang dùng cho các cuốn scan: Gemini đọc ảnh trang và soạn đề, script tự kiểm tra ba lớp, Claude chỉ xem những đề không đạt. Mọi thứ nằm ở `D:\ielts-data\` (`INVENTORY.md` ghi nguồn tốt nhất cho từng cuốn).

1. **Ảnh trang**: `python tools/render_pages.py <pdf> D:/ielts-data/pages/camNN` (150 dpi).
2. **Bản đồ trang + audio** (Gemini, theo `work/GEMINI_PAGEMAP.md`) → `work/pagemap/camNN.json`.
3. **Bảng đáp án chép độc lập** (Gemini, theo `work/GEMINI_KEYS.md`) → `work/keys/camNN.json`.
4. **Soạn đề** (Gemini, theo `work/GEMINI_JOB.md`; lời giao việc in bằng `python tools/gemini_task.py <book> <test>`) → `work/cNNtX.{text,q,audio}.json`.
5. **Kiểm tra**: `npm run validate` (cấu trúc + dẫn chứng có thật trong bài), `python tools/check_keys.py <book> <test>` (đáp án khớp bảng chép độc lập), `python tools/review_q.py <q.json>` (đủ dịch/paraphrase/bẫy, lời giải tiếng Việt).

`work/drive.sh` chạy tự động bước 3–5: giao đề trong `work/queue.txt` (tối đa 6 đề song song, `agy` cần `--print-timeout` dài vì mặc định chỉ 10 phút), tự chạy tiếp job bị cắt, và dừng để người xem khi có đề không đạt hoặc hết quota. Nhật ký ở `work/drive.log`. Job chạy dưới tiến trình Claude Code: tắt phiên thì job dừng, chạy lại `drive.sh` là nó tự nối tiếp.

Phần nghe chưa có audio vẫn được nhập (đề và lời giải đầy đủ), web tự ẩn khỏi luyện tập và hiện "chưa có audio".

### Thêm một đề bằng tay

Nguyên liệu nằm ngoài repo, ở `D:\ielts-data\`:

1. **Trích chữ** từ PDF (PyMuPDF) ra `work/camNN.txt`. Chỉ hợp với PDF có lớp chữ (Cam 1–3, 17); lớp chữ của Cam 11 có lỗi OCR.
2. **Spec cắt văn bản** `work/specs/cNNtX.json`: dải dòng của từng bài đọc / audioscript, tiền tố mở đầu mỗi đoạn, nhãn đoạn A–H. Chạy:
   `python tools/slice_text.py <spec> work/cNNtX.text.json`
3. **Câu hỏi + lời giải** `work/cNNtX.q.json`, theo mẫu `work/c17t1.q.json`. Dạng nhóm: `gap` (điền từ; mẫu hỗ trợ `#`, `##`, `**nhãn**`, `- `, `  - `, bảng `| ô |`; có `options` thì thành ô chọn chữ cái), `mcq`, `multi` (chọn HAI), `tfng`, `ynng`, `match`.
4. **Ghép**: `python tools/assemble.py work/cNNtX.q.json work/cNNtX.text.json work/cNNtX.audio.json`
5. `npm run validate`

Danh sách đề hiện có xem ở trang Luyện đề hoặc `content/index.json`.
