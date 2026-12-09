import { getDb } from '../db/index.js';

/** A short original story, already translated, so a brand-new user can try the reader right away. */
const STORY = {
  title: 'The Lantern Keeper of Willow Bay', title_vi: 'Người giữ đèn ở vịnh Liễu', author: 'Dịch Trang',
  chapters: [
    {
      title: 'Chapter 1 — The Last Lantern', title_vi: 'Chương 1 — Ngọn đèn cuối cùng',
      paras: [
        ['Every evening, when the tide pulled back and the sky turned the color of ripe apricots, old Mara climbed the ninety-nine steps of the lighthouse with a basket of matches and a cat named Pepper.', 'Mỗi chiều, khi thủy triều rút xa và bầu trời ngả sang sắc mơ chín, bà Mara lại leo chín mươi chín bậc thang của ngọn hải đăng, tay xách giỏ diêm, bên chân là chú mèo tên Tiêu.'],
        ['“You are late again,” she told the wind, as if the wind had been waiting for her.', '“Lại trễ rồi đấy,” bà nói với cơn gió, như thể gió đã đứng đợi bà từ lâu.'],
        ['The village below had electric lights now, bright and white and humming, but the fishermen still looked up at the tower before they turned their boats toward home.', 'Làng chài bên dưới giờ đã có đèn điện, trắng sáng và rì rì suốt đêm, vậy mà ngư dân vẫn ngước nhìn lên tháp trước khi quay mũi thuyền về bến.'],
        ['Pepper sat on the window ledge and watched the gulls with the serious face of a cat who believes she is in charge of the sea.', 'Tiêu ngồi trên bậu cửa sổ, nhìn bầy hải âu bằng gương mặt nghiêm nghị của một con mèo tin rằng mình đang cai quản cả đại dương.'],
        ['Mara struck a match. The flame trembled, steadied, and grew into a warm golden eye that opened over Willow Bay.', 'Bà Mara quẹt một que diêm. Ngọn lửa run rẩy, rồi đứng lại, rồi lớn dần thành một con mắt vàng ấm áp mở ra giữa vịnh Liễu.'],
      ],
    },
    {
      title: 'Chapter 2 — A Letter in the Fog', title_vi: 'Chương 2 — Lá thư trong sương',
      paras: [
        ['The fog came on a Tuesday, thick as wool, and with it came a boy in a yellow raincoat holding an envelope.', 'Sương mù kéo đến vào một ngày thứ Ba, dày như len, và theo nó là một cậu bé mặc áo mưa vàng, tay cầm một phong thư.'],
        ['“It is addressed to the keeper,” he said. “The postman says nobody has written to the lighthouse in forty years.”', '“Thư gửi người giữ đèn ạ,” cậu nói. “Bác đưa thư bảo đã bốn mươi năm nay chẳng ai viết thư cho ngọn hải đăng cả.”'],
        ['Mara opened it slowly. Inside was a single line, written in a careful, crooked hand: Thank you for bringing my father home.', 'Bà Mara chậm rãi mở thư. Bên trong chỉ có một dòng, nét chữ nắn nót mà xiêu vẹo: Cảm ơn bà đã đưa bố cháu về nhà.'],
        ['She did not cry, because keepers of lights are practical people. But that night she lit the lantern a little earlier, and kept it burning a little longer.', 'Bà không khóc, vì người giữ đèn vốn là những người thực tế. Nhưng đêm ấy bà thắp đèn sớm hơn một chút, và để nó cháy lâu hơn một chút.'],
        ['And Pepper, who understood everything and admitted nothing, curled up beside the flame and purred like a small, faithful engine.', 'Còn Tiêu, con mèo hiểu hết mọi chuyện mà chẳng bao giờ chịu thừa nhận, cuộn tròn bên ngọn lửa và gừ gừ như một cỗ máy nhỏ trung thành.'],
      ],
    },
  ],
};

export function createSampleBook() {
  const db = getDb();
  const existing = db.prepare("SELECT id FROM books WHERE title = ? AND source_format = 'sample'").get(STORY.title);
  if (existing) return existing.id;
  let bookId;
  db.transaction(() => {
    bookId = db.prepare("INSERT INTO books(title, title_vi, author, source_lang, source_format, preset, targets, cover_color, status, collection, summary, tags, status_label) VALUES(?,?,?,'en','sample','western','[\"vi\"]','#2f80ed','done','Truyện mẫu',?,?,'Đã hoàn thành')")
      .run(STORY.title, STORY.title_vi, STORY.author, 'Ở vịnh Liễu, bà Mara vẫn thắp ngọn hải đăng mỗi chiều dù làng chài đã có đèn điện. Một ngày sương mù, cậu bé áo mưa vàng mang tới lá thư đầu tiên gửi ngọn hải đăng sau bốn mươi năm — và một lời cảm ơn khiến bà giữ lửa cháy lâu hơn.', JSON.stringify(['Đời thường', 'Ấm áp', 'Biển', 'Truyện ngắn'])).lastInsertRowid;
    STORY.chapters.forEach((c, i) => {
      const words = c.paras.reduce((n, [, vi]) => n + vi.split(/\s+/).length, 0);
      const ch = db.prepare('INSERT INTO chapters(book_id, idx, title, title_vi, word_count, volume) VALUES(?,?,?,?,?,?)').run(bookId, i + 1, c.title, c.title_vi, words, 'Tập 1 — Ngọn hải đăng').lastInsertRowid;
      c.paras.forEach(([en, vi], k) => db.prepare("INSERT INTO blocks(chapter_id, book_id, idx, type, src, vi, vi_ai) VALUES(?,?,?,'p',?,?,?)").run(ch, bookId, k, en, vi, vi));
    });
  })();
  return bookId;
}
