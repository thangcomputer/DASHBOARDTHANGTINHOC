/**
 * Linh vật nháy mắt và nhún nhẹ cho trang đăng nhập (kiểu ở styles/loginPage.css).
 * Mỗi id cần hai ảnh cùng khung 512x512: mascot-<id>.png và mascot-<id>-blink.png (chỉ có phần mí mắt).
 */
export default function BlinkingMascot({ id = 'graduation' }) {
  return (
    <span key={id} className="ttl-login__mascot" aria-hidden="true">
      <span className="ttl-mascot__body">
        <img src={`/assets/mascots/mascot-${id}.png`} alt="" />
        <img src={`/assets/mascots/mascot-${id}-blink.png`} alt="" className="ttl-mascot__lids" />
      </span>
    </span>
  );
}
