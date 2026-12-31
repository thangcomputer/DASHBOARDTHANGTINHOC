/** Giữ các cụm từ này trên cùng một dòng khi tiêu đề xuống hàng (thay dấu cách thường bằng dấu cách không ngắt). */
export function keepPhrases(text) {
  return String(text || '').replace(/văn phòng|cùng mình nhé/g, (phrase) => phrase.replace(/ /g, '\u00a0'));
}
