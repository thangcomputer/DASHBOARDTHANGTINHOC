import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { apiFetch } from '../../../services/api';
import { useLanguage } from '../../../context/LanguageContext';

const FIELDS = [
  ['theory', 'Xong phần lý thuyết'],
  ['video', 'Xem video đủ ngưỡng'],
  ['practice', 'Xong bài thực hành'],
  ['assignment', 'Nộp bài tập'],
  ['exam80', 'Kiểm tra từ 80%'],
  ['exam90', 'Kiểm tra từ 90%'],
  ['exam100', 'Kiểm tra 100%'],
  ['subject', 'Xong một môn bài giảng'],
  ['course', 'Xong cả khóa bài giảng'],
  ['streak3', 'Học 3 ngày liên tiếp'],
  ['streak7', 'Học 7 ngày liên tiếp'],
  ['streak14', 'Học 14 ngày liên tiếp'],
  ['streak30', 'Học 30 ngày liên tiếp'],
];

async function read(res) {
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.success === false) throw new Error(body.message || 'Không lưu được');
  return body.data;
}

/** Sửa số XP học bài. Nằm trong trang Bài giảng, không đổi menu. */
export default function AdminLmsXpSettings() {
  const { tr } = useLanguage();
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    apiFetch('/lms-progress/settings')
      .then(read)
      .then((data) => setForm({
        videoRatio: data.videoRatio,
        amounts: { ...data.amounts },
        badges: Object.fromEntries((data.badges || []).map((badge) => [badge.key, badge])),
      }))
      .catch((err) => setNotice(err.message));
  }, []);

  const save = async () => {
    setSaving(true);
    setNotice('');
    try {
      const data = await read(await apiFetch('/lms-progress/settings', {
        method: 'PUT',
        body: JSON.stringify(form),
      }));
      setForm({
        videoRatio: data.videoRatio,
        amounts: { ...data.amounts },
        badges: Object.fromEntries((data.badges || []).map((badge) => [badge.key, badge])),
      });
      setNotice('Đã lưu số XP.');
    } catch (err) {
      setNotice(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto p-4 sm:p-6">
      <div className="w-full space-y-4">
        <div className="rounded-2xl border border-slate-100 bg-white p-4 sm:p-6">
          <h1 className="text-2xl font-black text-slate-900">{tr('Điểm XP học bài')}</h1>
          <div className="mt-4">
            {!form ? (
              <p className="text-sm text-slate-500">{tr(notice || 'Đang tải số XP...')}</p>
            ) : (
              <div className="space-y-4">
                <p className="text-sm text-slate-500">
                  {tr('Mỗi việc chỉ cộng một lần. Video vẫn mở bài khi xem 70%; XP video chỉ cộng khi đạt ngưỡng bên dưới. Điểm XP học bài này được cộng trực tiếp vào điểm tích lũy và XP hôm nay trong Luyện tập (GiaSuTinHoc24h). Riêng chương trình')}
                  {' '}<strong>{tr('Giới thiệu bạn bè')}</strong>{' '}
                  {tr('đã chuyển sang ưu đãi giảm học phí (mặc định 50.000đ) - cấu hình tại')}
                  {' '}<strong>{tr('Mã kích hoạt & Gói → Ưu đãi giới thiệu')}</strong>.
                </p>
                <label className="block max-w-xs text-sm font-bold text-slate-700">
                  {tr('Ngưỡng xem video để được XP')}
                  <input
                    type="number"
                    min="0.5"
                    max="1"
                    step="0.05"
                    value={form.videoRatio}
                    onChange={(event) => setForm({ ...form, videoRatio: event.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2"
                  />
                </label>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {FIELDS.map(([key, label]) => (
                    <label key={key} className="text-sm font-bold text-slate-700">
                      {tr(label)}
                      <input
                        type="number"
                        min="0"
                        max="10000"
                        value={form.amounts[key] ?? 0}
                        onChange={(event) => setForm({
                          ...form,
                          amounts: { ...form.amounts, [key]: event.target.value },
                        })}
                        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2"
                      />
                    </label>
                  ))}
                </div>
                <div className="space-y-2">
                  <p className="text-sm font-bold text-slate-800">Huy hiệu</p>
                  {Object.values(form.badges || {}).map((badge) => (
                    <label key={badge.key} className="flex items-center gap-2 text-sm text-slate-700">
                      <input
                        type="checkbox"
                        checked={badge.enabled !== false}
                        onChange={(event) => setForm({
                          ...form,
                          badges: { ...form.badges, [badge.key]: { ...badge, enabled: event.target.checked } },
                        })}
                      />
                      <input
                        value={badge.title}
                        onChange={(event) => setForm({
                          ...form,
                          badges: { ...form.badges, [badge.key]: { ...badge, title: event.target.value } },
                        })}
                        className="w-full rounded-xl border border-slate-200 px-3 py-1.5"
                      />
                    </label>
                  ))}
                </div>
                <div className="flex items-center gap-3">
                  <button type="button" onClick={save} disabled={saving} className="rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60">
                    {saving ? <Loader2 size={16} className="animate-spin" /> : 'Lưu số XP'}
                  </button>
                  {notice && <p className="text-sm font-semibold text-slate-600">{notice}</p>}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
