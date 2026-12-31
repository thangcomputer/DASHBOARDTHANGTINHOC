import { useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { fromVietnamInput, looksLikeSaleOnApp, toVietnamInput } from '../utils/loginPopupAdmin';
import CmsSelect from './ui/CmsSelect';

const PURPOSES = [
  { value: 'info', label: 'Thông báo, hỗ trợ, cộng đồng' },
  { value: 'sale', label: 'Bán khóa học, gói, khuyến mãi' },
];
const PLATFORMS = [
  { value: 'all', label: 'Cả web và app' },
  { value: 'web', label: 'Chỉ web' },
  { value: 'app', label: 'Chỉ app điện thoại' },
];
const LABEL = 'text-[11px] font-semibold text-slate-500 block mb-1';
const INPUT = 'w-full border border-gray-200 rounded-lg px-2.5 py-1.5 text-[13px] bg-white focus:border-red-600 outline-none transition';

/** Thời gian, nơi hiển thị và link của popup đăng nhập. */
export function PopupScheduleFields({ settings, setSettings }) {
  const set = (key, value) => setSettings((prev) => ({ ...prev, [key]: value }));
  const isSale = settings.popupPurpose === 'sale';
  const badRange = settings.popupStartAt && settings.popupEndAt
    && new Date(settings.popupEndAt) <= new Date(settings.popupStartAt);

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
      <div>
        <label htmlFor="popup-start" className={LABEL}>Hiện từ (giờ Việt Nam)</label>
        <input id="popup-start" type="datetime-local" className={INPUT}
          value={toVietnamInput(settings.popupStartAt)}
          onChange={(e) => set('popupStartAt', fromVietnamInput(e.target.value))} />
      </div>
      <div>
        <label htmlFor="popup-end" className={LABEL}>Đến</label>
        <input id="popup-end" type="datetime-local" className={INPUT}
          value={toVietnamInput(settings.popupEndAt)}
          onChange={(e) => set('popupEndAt', fromVietnamInput(e.target.value))} />
      </div>
      <p className={`sm:col-span-2 text-[11px] ${badRange ? 'text-red-600 font-semibold' : 'text-slate-500'}`}>
        {badRange ? 'Thời gian kết thúc phải sau thời gian bắt đầu.' : 'Để trống nếu không giới hạn. Mỗi thiết bị hiện tối đa một lần mỗi ngày.'}
      </p>

      <div>
        <span className={LABEL}>Loại nội dung</span>
        <CmsSelect
          aria-label="Loại nội dung"
          value={settings.popupPurpose || 'info'}
          onChange={(e) => set('popupPurpose', e.target.value)}
          options={PURPOSES}
        />
      </div>
      <div>
        <span className={LABEL}>Hiện ở đâu</span>
        <CmsSelect
          aria-label="Hiện ở đâu"
          disabled={isSale}
          value={isSale ? 'web' : (settings.popupPlatform || 'all')}
          onChange={(e) => set('popupPlatform', e.target.value)}
          options={PLATFORMS}
        />
      </div>
      {isSale ? (
        <p className="sm:col-span-2 text-[11px] text-slate-600">
          Nội dung bán hàng chỉ hiện trên web. App Store và Google Play không cho app dẫn người dùng ra ngoài để mua nội dung số.
        </p>
      ) : null}
      {looksLikeSaleOnApp(settings) ? (
        <p role="alert" className="sm:col-span-2 flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] font-semibold text-amber-800">
          <AlertTriangle size={14} className="shrink-0 mt-px" aria-hidden="true" />
          Nội dung giống quảng cáo bán hàng. Hãy chọn loại “Bán khóa học, gói, khuyến mãi” để popup không hiện trên app và tránh bị kho ứng dụng từ chối.
        </p>
      ) : null}

      <div>
        <label htmlFor="popup-link" className={LABEL}>Link khi bấm vào ảnh (không bắt buộc)</label>
        <input id="popup-link" type="url" className={INPUT} placeholder="https://zalo.me/…"
          value={settings.popupLinkUrl || ''} onChange={(e) => set('popupLinkUrl', e.target.value)} />
      </div>
      <div>
        <label htmlFor="popup-link-label" className={LABEL}>Chữ trên nút</label>
        <input id="popup-link-label" type="text" maxLength={40} className={INPUT} placeholder="VD: Nhắn Zalo hỗ trợ"
          value={settings.popupLinkLabel || ''} onChange={(e) => set('popupLinkLabel', e.target.value)} />
      </div>
    </div>
  );
}

/** Ảnh xem trước kèm kích thước thật và nhận xét. */
export function PopupImagePreview({ src }) {
  const [size, setSize] = useState(null);
  let note = '';
  if (size) {
    const ratio = size.w / size.h;
    if (size.w < 600) note = 'ảnh nhỏ, có thể bị mờ';
    else if (ratio < 0.6) note = 'ảnh quá dài, sẽ bị thu nhỏ';
    else if (ratio > 1.8) note = 'ảnh quá dẹt, khó đọc trên điện thoại';
    else note = 'kích thước phù hợp';
  }
  return (
    <>
      <img
        src={src}
        alt="Xem trước popup"
        className="rounded-lg border max-h-64 w-auto object-contain"
        onLoad={(e) => setSize({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
      />
      {size ? <p className="mt-1 text-[11px] text-slate-600">{size.w} × {size.h} px: {note}</p> : null}
    </>
  );
}
