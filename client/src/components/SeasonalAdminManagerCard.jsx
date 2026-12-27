import { useMemo, useState } from 'react';
import {
  CalendarRange, ChevronDown, ChevronUp, Loader2, Plus, RotateCcw, Save, Sparkles, Trash2, Upload, UserRound,
} from 'lucide-react';
import {
  DEFAULT_SEASONAL_CONFIG,
  SEASONAL_HOLIDAY_CATALOG,
  getVietnamYmd,
  sanitizeSeasonalConfig,
} from '../../../shared/seasonalConfig.mjs';
import { getSeasonalBannerTheme as resolveBaseSeasonalBannerTheme } from '../../../shared/seasonalBannerTheme.mjs';
import {
  ALL_HOLIDAY_AVATAR_FRAME_LIST,
  getActiveHolidayAvatarFrame as resolveBaseHolidayAvatarFrame,
} from '../../../shared/holidayAvatarFrames.mjs';
import api, { resolveMediaUrl } from '../services/api';
import { useToast } from '../utils/useToast';
import { useLanguage } from '../context/LanguageContext';
import CmsSelect from './ui/CmsSelect';
import HolidayAvatarFrame from './HolidayAvatarFrame';
import SeasonalBannerDecor from './SeasonalBannerDecor';

const THEME_PRESET_OPTIONS = [
  { value: 'tet', label: 'Tết Nguyên Đán (Vàng mai)' },
  { value: 'new-year', label: 'Năm Mới (Xanh trời)' },
  { value: '8-3', label: '8/3 Quốc tế Phụ nữ (Hồng phấn)' },
  { value: '30-4', label: 'Đại lễ 30/4 (Cam đỏ nhạt)' },
  { value: '2-9', label: 'Quốc Khánh 2/9 (Đỏ vàng nhạt)' },
  { value: 'trung-thu', label: 'Trung Thu (Tím Lavender)' },
  { value: '19-11', label: '19/11 Quốc tế Đàn ông (Navy nhạt)' },
  { value: '20-11', label: '20/11 Nhà giáo (Xanh lá mint)' },
  { value: 'noel', label: 'Giáng Sinh Noel (Xanh thông nhạt)' },
  { value: 'van-hoa', label: 'Ngày Hội Văn Hóa (Ngọc lam)' },
  { value: 'normal', label: 'Ngày bình thường (Xanh DewDrop)' },
];

const AUDIENCE_TARGETS = [
  { key: 'student', label: 'HV Trung tâm' },
  { key: 'dewskill', label: 'GiaSuTinHoc24h' },
  { key: 'teacher', label: 'Giảng viên' },
];

export default function SeasonalAdminManagerCard({
  seasonalConfig,
  onChange,
  onSave,
  saving = false,
}) {
  const toast = useToast();
  const { tr } = useLanguage();
  const cfg = useMemo(() => sanitizeSeasonalConfig(seasonalConfig), [seasonalConfig]);
  const [showHolidayTable, setShowHolidayTable] = useState(false);
  const [previewYmd, setPreviewYmd] = useState(() => getVietnamYmd(new Date()));
  const [uploadingEventId, setUploadingEventId] = useState('');

  const updateCfg = (updater) => {
    const next = typeof updater === 'function' ? updater(cfg) : updater;
    onChange(sanitizeSeasonalConfig(next));
  };

  const holidayManualOptions = useMemo(() => ([
    { value: '', label: tr('-- Chọn dịp lễ hoặc sự kiện --') },
    ...SEASONAL_HOLIDAY_CATALOG.map((item) => ({ value: item.id, label: tr(item.name) })),
    ...(cfg.customEvents || []).map((ev) => ({
      value: ev.id,
      label: `[${tr('Tự thêm')}] ${ev.name}`,
    })),
  ]), [cfg.customEvents, tr]);

  const frameOptions = useMemo(() => ([
    { value: '', label: tr('Tự động đồng bộ theo Banner ngày lễ') },
    { value: 'none', label: tr('Tắt khung avatar') },
    ...ALL_HOLIDAY_AVATAR_FRAME_LIST.map((f) => ({
      value: f.id,
      label: `${tr(f.name)} (${f.hasCustomAsset ? 'PNG 3D' : tr('Viền 3D')})`,
    })),
  ]), [tr]);

  const rowFrameOptions = useMemo(() => ([
    { value: '', label: tr('Mặc định đồng bộ') },
    { value: 'none', label: tr('Không hiển thị khung') },
    ...ALL_HOLIDAY_AVATAR_FRAME_LIST.map((f) => ({ value: f.id, label: tr(f.name) })),
  ]), [tr]);

  const themePresetOptions = useMemo(
    () => THEME_PRESET_OPTIONS.map((option) => ({ ...option, label: tr(option.label) })),
    [tr],
  );

  const previewDate = useMemo(() => {
    const ymd = /^\d{4}-\d{2}-\d{2}$/.test(previewYmd) ? previewYmd : getVietnamYmd(new Date());
    return new Date(`${ymd}T12:00:00+07:00`);
  }, [previewYmd]);

  const previewTheme = useMemo(
    () => resolveBaseSeasonalBannerTheme(previewDate, { seasonalConfig: cfg }),
    [previewDate, cfg],
  );
  const previewFrame = useMemo(
    () => resolveBaseHolidayAvatarFrame(previewDate, { seasonalConfig: cfg }),
    [previewDate, cfg],
  );
  const previewArtSrc = resolveMediaUrl(previewTheme.customImageUrl)
    || previewTheme.customImageUrl
    || previewTheme.mascotImage;

  const customOverrideCount = Object.values(cfg.holidayOverrides || {}).filter(
    (ov) => ov && (ov.enabled === false || ov.startDate || ov.endDate || ov.daysBefore !== null || ov.frameId),
  ).length;

  const handleUploadEventImage = async (eventId, file) => {
    if (!file) return;
    setUploadingEventId(eventId);
    try {
      const res = await api.settings.uploadSeasonalAsset(file);
      if (res?.success && res.imageUrl) {
        updateCfg((prev) => ({
          ...prev,
          customEvents: (prev.customEvents || []).map((ev) => (
            ev.id === eventId ? { ...ev, imageUrl: res.imageUrl } : ev
          )),
        }));
        toast.success('Đã tải lên ảnh minh họa sự kiện');
      } else {
        toast.error(res?.message || 'Upload ảnh sự kiện thất bại');
      }
    } catch {
      toast.error('Lỗi upload ảnh sự kiện');
    } finally {
      setUploadingEventId('');
    }
  };

  const handleAddCustomEvent = () => {
    const today = getVietnamYmd(new Date());
    const id = `custom-${Date.now().toString(36)}`;
    updateCfg((prev) => ({
      ...prev,
      customEvents: [
        ...(prev.customEvents || []),
        {
          id,
          name: 'Sự kiện Trung tâm',
          enabled: true,
          startDate: today,
          endDate: today,
          holidayPillText: 'Sự kiện đặc biệt',
          holidayPillEmoji: '🎉',
          greetingQuote: 'Chúc mừng ngày hội đặc biệt – cùng học tập thật vui nhé!',
          themePreset: 'tet',
          imageUrl: '',
          frameId: '',
          targets: ['student', 'dewskill', 'teacher'],
        },
      ],
    }));
  };

  return (
    <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 sm:p-5 space-y-4">
      <div className="flex items-start justify-between gap-3 flex-wrap border-b border-slate-100 pb-3">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-gray-800 flex items-center gap-1.5">
            <CalendarRange size={16} className="text-emerald-600" />
            Quản lý Banner Ngày lễ &amp; Khung Avatar Đồng bộ
          </h3>
          <p className="text-[11px] text-gray-500 mt-0.5">
            Áp dụng đồng bộ cho Học viên (Trung tâm + GiaSuTinHoc24h), Giảng viên trên Web App và Mobile App.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => updateCfg({ ...DEFAULT_SEASONAL_CONFIG })}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-[11px] font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            <RotateCcw size={12} /> Khôi phục mặc định
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={saving}
            className="cms-btn cms-btn-primary !py-1.5 !px-3 !text-xs !rounded-lg disabled:opacity-40 cursor-pointer"
          >
            {saving ? <Loader2 size={13} className="animate-spin" /> : <Save size={13} />}
            {saving ? 'Đang lưu…' : 'Lưu cấu hình'}
          </button>
        </div>
      </div>

      {/* 3 Chế độ hiển thị */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {[
          {
            id: 'auto',
            title: tr('Tự động theo ngày (Mặc định)'),
            desc: tr('Tự bật trước ngày lễ vài ngày, tự tắt khi hết lễ và ưu tiên sự kiện riêng.'),
          },
          {
            id: 'manual',
            title: tr('Chọn ngày lễ thủ công'),
            desc: tr('Chỉ định một dịp lễ cố định và khoảng ngày Từ ngày → Đến ngày tùy chọn.'),
          },
          {
            id: 'normal',
            title: tr('Ngày bình thường'),
            desc: tr('Giữ giao diện học tập chuẩn và ẩn khung avatar ngày lễ trên toàn hệ thống.'),
          },
        ].map((item) => {
          const active = cfg.mode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => updateCfg((prev) => ({ ...prev, mode: item.id }))}
              className={`rounded-xl border p-3 text-left transition cursor-pointer ${
                active
                  ? 'border-emerald-500 bg-emerald-50/70 shadow-xs'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <p className={`text-xs font-extrabold ${active ? 'text-emerald-800' : 'text-slate-800'}`}>
                {item.title}
              </p>
              <p className="mt-1 text-[10.5px] text-slate-500 leading-relaxed">{item.desc}</p>
            </button>
          );
        })}
      </div>

      {/* Tùy chọn chi tiết theo Mode */}
      {cfg.mode === 'auto' ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200/70 bg-emerald-50/35 px-3.5 py-2.5">
          <div>
            <p className="text-xs font-bold text-emerald-900">
              {tr('Hiển thị sớm trước ngày lễ (Tự động)')}
            </p>
            <p className="text-[10.5px] text-emerald-700/85">
              {tr('Ví dụ đặt 2 ngày: trước ngày lễ 2 ngày hệ thống sẽ tự bật banner & khung avatar, hết lễ tự ẩn.')}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min="0"
              max="14"
              value={cfg.defaultDaysBefore}
              onChange={(e) => updateCfg((prev) => ({
                ...prev,
                defaultDaysBefore: Math.max(0, Math.min(14, parseInt(e.target.value, 10) || 0)),
              }))}
              className="w-16 h-8 rounded-lg border border-emerald-200 bg-white px-2 text-xs font-bold text-slate-800"
            />
            <span className="text-xs font-semibold text-slate-600">{tr('ngày trước lễ')}</span>
          </div>
        </div>
      ) : null}

      {cfg.mode === 'manual' ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 rounded-xl border border-amber-200/80 bg-amber-50/40 p-3">
          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">{tr('Dịp lễ áp dụng')}</label>
            <CmsSelect
              value={cfg.manualHolidayId}
              onChange={(e) => updateCfg((prev) => ({ ...prev, manualHolidayId: e.target.value }))}
              options={holidayManualOptions}
              className="w-full text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">Từ ngày (tùy chọn)</label>
            <input
              type="date"
              value={cfg.manualStartDate}
              onChange={(e) => updateCfg((prev) => ({ ...prev, manualStartDate: e.target.value }))}
              className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-700 mb-1">Đến ngày (tùy chọn)</label>
            <input
              type="date"
              value={cfg.manualEndDate}
              onChange={(e) => updateCfg((prev) => ({ ...prev, manualEndDate: e.target.value }))}
              className="w-full h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-700"
            />
          </div>
        </div>
      ) : null}

      {/* Đồng bộ Khung Avatar */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 rounded-xl border border-slate-200/80 bg-slate-50/55 p-3">
        <label className="flex items-center gap-2.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={cfg.syncAvatarFrame !== false}
            onChange={(e) => updateCfg((prev) => ({ ...prev, syncAvatarFrame: e.target.checked }))}
            className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
          />
          <div>
            <p className="text-xs font-extrabold text-slate-800">
              Đồng bộ Khung Avatar theo Banner ngày lễ
            </p>
            <p className="text-[10.5px] text-slate-500">
              Khi chọn hoặc đến ngày lễ, khung avatar tự khớp với chủ đề banner.
            </p>
          </div>
        </label>

        <div>
          <label className="block text-[11px] font-bold text-slate-700 mb-1">
            {tr('Chế độ Khung Avatar toàn hệ thống')}
          </label>
          <CmsSelect
            value={cfg.manualFrameId}
            onChange={(e) => updateCfg((prev) => ({ ...prev, manualFrameId: e.target.value }))}
            options={frameOptions}
            className="w-full text-xs"
          />
        </div>
      </div>

      {/* Live Side-by-Side Preview */}
      <div className="rounded-2xl border border-slate-200/90 bg-slate-50/70 p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-extrabold text-slate-700 flex items-center gap-1.5">
            <Sparkles size={13} className="text-emerald-600" />
            {tr('Xem trước Banner & Khung Avatar đồng bộ')}
          </p>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold text-slate-500">{tr('Giả lập ngày:')}</span>
            <input
              type="date"
              value={previewYmd}
              onChange={(e) => setPreviewYmd(e.target.value)}
              className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-700"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
          <div
            style={{ background: previewTheme.bgGradient, borderColor: previewTheme.borderColor }}
            className="relative flex-1 min-w-0 overflow-hidden rounded-[20px] border px-4 py-3 flex items-center justify-between gap-3"
          >
            <SeasonalBannerDecor
              patternType={previewTheme.patternType}
              ringColor={previewTheme.ringColor}
              ringFill={previewTheme.ringFill}
            />
            <div className="relative z-10 min-w-0 flex-1">
              <span
                style={{
                  backgroundColor: previewTheme.badgeBg,
                  color: previewTheme.badgeTextColor,
                  borderColor: previewTheme.badgeBorder,
                }}
                className="inline-flex rounded-full border px-2.5 py-0.5 text-[10.5px] font-extrabold"
              >
                {previewTheme.isHoliday ? previewTheme.badgeText : 'Trung tâm Thắng Tin Học'}
              </span>
              <p className="mt-1 text-base font-extrabold truncate" style={{ color: previewTheme.textColor }}>
                {tr('HỌC VIÊN / GIẢNG VIÊN')}
              </p>
              <p className="text-[11px] italic truncate" style={{ color: previewTheme.subTextColor }}>
                {`“${previewTheme.greetingQuote}”`}
              </p>
              {previewTheme.isHoliday && previewTheme.holidayPillText ? (
                <span
                  style={{
                    background: previewTheme.holidayPillBg,
                    color: previewTheme.holidayPillTextColor,
                    borderColor: previewTheme.holidayPillBorder,
                  }}
                  className="mt-2 inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10.5px] font-extrabold"
                >
                  {previewTheme.holidayPillEmoji ? <span>{previewTheme.holidayPillEmoji}</span> : null}
                  <span>{previewTheme.holidayPillText}</span>
                </span>
              ) : null}
            </div>
            <img
              src={previewArtSrc}
              alt={previewTheme.badgeText}
              className="relative z-10 w-20 h-20 object-contain shrink-0 drop-shadow-[0_6px_12px_rgba(15,23,42,0.16)]"
            />
          </div>

          <div className="flex sm:flex-col items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-3 shrink-0 min-w-[160px]">
            <div className="relative w-14 h-14 flex items-center justify-center overflow-visible">
              <div className="w-full h-full rounded-full bg-slate-200 flex items-center justify-center text-slate-600">
                <UserRound size={26} />
              </div>
              <HolidayAvatarFrame frame={previewFrame} enabled={Boolean(previewFrame)} />
            </div>
            <div className="text-center">
              <p className="text-[10.5px] font-extrabold text-slate-700">
                {previewFrame ? previewFrame.name : 'Không có khung lễ'}
              </p>
              <p className="text-[10px] text-slate-400">{tr('Khung avatar đồng bộ')}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Collapsible Holiday Date Table */}
      <div className="rounded-xl border border-slate-200/80 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowHolidayTable((v) => !v)}
          className="w-full flex items-center justify-between gap-2 bg-slate-50 px-3.5 py-2.5 text-left hover:bg-slate-100/80 transition cursor-pointer"
        >
          <span className="text-xs font-extrabold text-slate-700">
            Tùy chỉnh khoảng ngày &amp; khung avatar cho từng dịp lễ mặc định ({customOverrideCount} đang tùy chỉnh)
          </span>
          {showHolidayTable ? <ChevronUp size={15} className="text-slate-500" /> : <ChevronDown size={15} className="text-slate-500" />}
        </button>
        {showHolidayTable ? (
          <div className="divide-y divide-slate-100 bg-white">
            {SEASONAL_HOLIDAY_CATALOG.map((item) => {
              const ov = cfg.holidayOverrides?.[item.id] || {
                enabled: true,
                startDate: '',
                endDate: '',
                daysBefore: null,
                frameId: '',
              };
              const setOv = (patch) => updateCfg((prev) => ({
                ...prev,
                holidayOverrides: {
                  ...(prev.holidayOverrides || {}),
                  [item.id]: { ...ov, ...patch },
                },
              }));
              return (
                <div key={item.id} className="p-3 grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-center">
                  <label className="lg:col-span-3 flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={ov.enabled !== false}
                      onChange={(e) => setOv({ enabled: e.target.checked })}
                      className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-800 truncate">{tr(item.name)}</p>
                      <p className="text-[10px] text-slate-400 truncate">{tr(item.defaultWindowLabel)}</p>
                    </div>
                  </label>
                  <div className="lg:col-span-2">
                    <label className="block text-[9.5px] font-semibold text-slate-400">{tr('Từ ngày')}</label>
                    <input
                      type="date"
                      value={ov.startDate || ''}
                      onChange={(e) => setOv({ startDate: e.target.value })}
                      className="w-full h-8 rounded-lg border border-slate-200 px-2 text-[11px]"
                    />
                  </div>
                  <div className="lg:col-span-2">
                    <label className="block text-[9.5px] font-semibold text-slate-400">{tr('Đến ngày')}</label>
                    <input
                      type="date"
                      value={ov.endDate || ''}
                      onChange={(e) => setOv({ endDate: e.target.value })}
                      className="w-full h-8 rounded-lg border border-slate-200 px-2 text-[11px]"
                    />
                  </div>
                  <div className="lg:col-span-2">
                    <label className="block text-[9.5px] font-semibold text-slate-400">{tr('Hiện sớm (ngày)')}</label>
                    <input
                      type="number"
                      min="0"
                      max="14"
                      placeholder={String(cfg.defaultDaysBefore)}
                      value={ov.daysBefore === null || ov.daysBefore === undefined ? '' : ov.daysBefore}
                      onChange={(e) => setOv({
                        daysBefore: e.target.value === '' ? null : Math.max(0, Math.min(14, parseInt(e.target.value, 10) || 0)),
                      })}
                      className="w-full h-8 rounded-lg border border-slate-200 px-2 text-[11px]"
                    />
                  </div>
                  <div className="lg:col-span-2">
                    <label className="block text-[9.5px] font-semibold text-slate-400">{tr('Khung avatar')}</label>
                    <CmsSelect
                      value={ov.frameId || ''}
                      onChange={(e) => setOv({ frameId: e.target.value })}
                      options={rowFrameOptions}
                      className="w-full text-[11px]"
                    />
                  </div>
                  <div className="lg:col-span-1 flex justify-end">
                    <button
                      type="button"
                      title={tr('Đặt lại dịp này về mặc định')}
                      onClick={() => updateCfg((prev) => {
                        const nextOv = { ...(prev.holidayOverrides || {}) };
                        delete nextOv[item.id];
                        return { ...prev, holidayOverrides: nextOv };
                      })}
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
                    >
                      <RotateCcw size={12} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}
      </div>

      {/* Sự kiện tự thêm */}
      <div className="space-y-3 pt-1">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <h4 className="text-xs sm:text-sm font-extrabold text-slate-800">
              Banner Sự kiện / Ngày lễ Tự động (Admin tự thêm)
            </h4>
            <p className="text-[10.5px] text-slate-500">
              Tự động áp dụng theo khoảng Từ ngày → Đến ngày cho đối tượng được chọn và đồng bộ khung avatar.
            </p>
          </div>
          <button
            type="button"
            onClick={handleAddCustomEvent}
            className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-extrabold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
          >
            <Plus size={13} /> Thêm sự kiện / banner mới
          </button>
        </div>

        {(cfg.customEvents || []).map((ev) => {
          const updateEv = (patch) => updateCfg((prev) => ({
            ...prev,
            customEvents: (prev.customEvents || []).map((row) => (
              row.id === ev.id ? { ...row, ...patch } : row
            )),
          }));
          const toggleTarget = (targetKey) => {
            const current = Array.isArray(ev.targets) ? ev.targets : ['student', 'dewskill', 'teacher'];
            const exists = current.includes(targetKey);
            const next = exists ? current.filter((t) => t !== targetKey) : [...current, targetKey];
            updateEv({ targets: next.length ? next : [targetKey] });
          };
          return (
            <div key={ev.id} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ev.enabled !== false}
                    onChange={(e) => updateEv({ enabled: e.target.checked })}
                    className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                  />
                  <span className="text-xs font-extrabold text-slate-800">{ev.name || 'Sự kiện'}</span>
                </label>
                <button
                  type="button"
                  onClick={() => updateCfg((prev) => ({
                    ...prev,
                    customEvents: (prev.customEvents || []).filter((row) => row.id !== ev.id),
                  }))}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2 py-1 text-[11px] font-bold text-red-600 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 size={12} /> Xóa
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Tên sự kiện</label>
                  <input
                    type="text"
                    value={ev.name}
                    onChange={(e) => updateEv({ name: e.target.value })}
                    className="w-full h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Nhãn pill &amp; Emoji</label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={ev.holidayPillEmoji}
                      onChange={(e) => updateEv({ holidayPillEmoji: e.target.value })}
                      className="w-12 h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs text-center"
                      placeholder="🎉"
                    />
                    <input
                      type="text"
                      value={ev.holidayPillText}
                      onChange={(e) => updateEv({ holidayPillText: e.target.value })}
                      className="flex-1 min-w-0 h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs"
                      placeholder="Tên trên pill lễ"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Từ ngày</label>
                  <input
                    type="date"
                    value={ev.startDate}
                    onChange={(e) => updateEv({ startDate: e.target.value })}
                    className="w-full h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Đến ngày</label>
                  <input
                    type="date"
                    value={ev.endDate}
                    onChange={(e) => updateEv({ endDate: e.target.value })}
                    className="w-full h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">{tr('Bảng màu nền pastel')}</label>
                  <CmsSelect
                    value={ev.themePreset}
                    onChange={(e) => updateEv({ themePreset: e.target.value })}
                    options={themePresetOptions}
                    className="w-full text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">{tr('Khung Avatar đi kèm')}</label>
                  <CmsSelect
                    value={ev.frameId}
                    onChange={(e) => updateEv({ frameId: e.target.value })}
                    options={rowFrameOptions}
                    className="w-full text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Ảnh 3D / Minh họa riêng (tùy chọn)</label>
                  <div className="flex items-center gap-1.5">
                    <label className="inline-flex items-center gap-1 rounded-lg border border-dashed border-slate-300 bg-white px-2.5 h-8 text-[11px] font-bold text-slate-600 hover:bg-slate-50 cursor-pointer shrink-0">
                      {uploadingEventId === ev.id ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />}
                      <span>Tải ảnh</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={uploadingEventId === ev.id}
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          if (f) handleUploadEventImage(ev.id, f);
                        }}
                      />
                    </label>
                    <input
                      type="text"
                      value={ev.imageUrl}
                      onChange={(e) => updateEv({ imageUrl: e.target.value })}
                      placeholder="URL ảnh hoặc để trống..."
                      className="flex-1 min-w-0 h-8 rounded-lg border border-slate-200 bg-white px-2 text-[11px]"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5 items-center">
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Câu chúc / Khẩu hiệu</label>
                  <input
                    type="text"
                    value={ev.greetingQuote}
                    onChange={(e) => updateEv({ greetingQuote: e.target.value })}
                    placeholder="Chúc mừng..."
                    className="w-full h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 mb-1">{tr('Đối tượng áp dụng')}</label>
                  <div className="flex flex-wrap gap-3">
                    {AUDIENCE_TARGETS.map((t) => (
                      <label key={t.key} className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={(ev.targets || []).includes(t.key)}
                          onChange={() => toggleTarget(t.key)}
                          className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-600"
                        />
                        <span>{tr(t.label)}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
