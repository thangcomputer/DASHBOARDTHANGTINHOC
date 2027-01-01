/**
 * WebSettingsTab.jsx - Cài đặt Web (Logo, Favicon, Loading Screen)
 * Bố cục gọn: 1 card nhận diện + 1 card loading.
 */
import { useState, useEffect, useRef } from 'react';
import {
  Upload, Loader2, Save, Image, Monitor, Smartphone, Globe,
  Check, X, Eye, Shield, Building2, Droplets,
  Circle, Heart, Keyboard, Box,
} from 'lucide-react';
import api, { resolveMediaUrl } from '../services/api';
import { useToast } from '../utils/useToast';
import LoadingScreen, { LoadingIcon3D } from './LoadingScreen';
import { DEFAULT_SEASONAL_CONFIG, sanitizeSeasonalConfig } from '../../../shared/seasonalConfig.mjs';
import { broadcastWebSettingsSync } from '../utils/seasonalSettingsStore';
import CmsSelect from './ui/CmsSelect';
import SeasonalAdminManagerCard from './SeasonalAdminManagerCard';

function LoadingPreview({ style }) {
  return (
    <div className="flex items-center justify-center h-full w-full py-1">
      <LoadingIcon3D style={style} size="mini" />
    </div>
  );
}

function BrandAssetRow({
  label,
  hint,
  icon: Icon,
  tone = 'slate',
  previewShape = 'wide',
  value,
  onChange,
  onClear,
  inputRef,
  uploading,
  onUpload,
  fallbackSrc,
  accept = 'image/*',
}) {
  const toneStyles = {
    slate: {
      wrap: 'border-slate-200/80 bg-slate-50/70',
      label: 'text-slate-700',
      box: 'border-slate-200',
      btn: 'border-slate-300 text-slate-700 hover:bg-white',
      input: 'border-slate-200 focus:border-blue-400',
    },
    emerald: {
      wrap: 'border-emerald-200/80 bg-emerald-50/45',
      label: 'text-emerald-800',
      box: 'border-emerald-200/80',
      btn: 'border-emerald-300 text-emerald-700 hover:bg-white',
      input: 'border-emerald-200/80 focus:border-emerald-500',
    },
    blue: {
      wrap: 'border-sky-200/80 bg-sky-50/45',
      label: 'text-sky-800',
      box: 'border-sky-200/80',
      btn: 'border-sky-300 text-sky-700 hover:bg-white',
      input: 'border-sky-200/80 focus:border-sky-500',
    },
  }[tone] || {
    wrap: 'border-slate-200/80 bg-slate-50/70',
    label: 'text-slate-700',
    box: 'border-slate-200',
    btn: 'border-slate-300 text-slate-700 hover:bg-white',
    input: 'border-slate-200 focus:border-blue-400',
  };

  const previewSrc = resolveMediaUrl(value) || value || fallbackSrc;
  const isSquare = previewShape === 'square';

  return (
    <div className={`rounded-xl border p-3 ${toneStyles.wrap}`}>
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <p className={`text-[11px] font-bold flex items-center gap-1.5 ${toneStyles.label}`}>
          {Icon ? <Icon size={13} className="shrink-0" aria-hidden="true" /> : null}
          <span>{label}</span>
        </p>
        {!value && fallbackSrc ? (
          <span className="text-[10px] font-semibold text-slate-400">Đang dùng mặc định</span>
        ) : null}
      </div>
      {hint ? (
        <p className="text-[10px] text-slate-500 mb-2 leading-relaxed">{hint}</p>
      ) : null}
      <div className="flex items-center gap-2.5">
        <div
          className={`${isSquare ? 'w-11 h-11' : 'w-24 h-11'} rounded-lg border bg-white flex items-center justify-center overflow-hidden flex-shrink-0 p-1 ${toneStyles.box}`}
        >
          {previewSrc ? (
            <img
              src={previewSrc}
              alt={label}
              className={isSquare ? 'w-7 h-7 object-contain' : 'w-full h-full object-contain'}
            />
          ) : (
            <Image size={16} className="text-slate-300" />
          )}
        </div>
        <div className="flex-1 min-w-0 flex flex-col sm:flex-row gap-1.5">
          <input
            ref={inputRef}
            type="file"
            accept={accept}
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) onUpload(f);
            }}
          />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            disabled={uploading}
            className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-dashed text-[11px] font-semibold transition disabled:opacity-50 whitespace-nowrap cursor-pointer ${toneStyles.btn}`}
          >
            {uploading ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />}
            {uploading ? 'Đang tải…' : 'Tải lên'}
          </button>
          <input
            type="url"
            value={value}
            onChange={onChange}
            className={`flex-1 min-w-0 border rounded-lg px-2 py-1.5 text-[11px] font-mono outline-none bg-white ${toneStyles.input}`}
            placeholder="Dán URL hoặc tải ảnh lên…"
          />
          {value ? (
            <button
              type="button"
              onClick={onClear}
              className="text-[11px] text-red-500 hover:underline flex items-center gap-0.5 flex-shrink-0 cursor-pointer"
              title="Xóa để quay về mặc định"
            >
              <X size={12} />
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

export default function WebSettingsTab() {
  const toast = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadingLogoTarget, setUploadingLogoTarget] = useState(null);
  const [uploadingFavicon, setUploadingFavicon] = useState(null);
  const centerWebLogoRef = useRef(null);
  const centerMobileLogoRef = useRef(null);
  const giaSuTinHoc24hWebLogoRef = useRef(null);
  const giaSuTinHoc24hMobileLogoRef = useRef(null);
  const faviconPublicRef = useRef(null);
  const faviconAdminRef = useRef(null);
  const faviconGiaSuTinHoc24hRef = useRef(null);

  const [config, setConfig] = useState({
    logoUrl: '',
    mobileLogoUrl: '',
    dewskillLogoUrl: '',
    dewskillMobileLogoUrl: '',
    faviconUrl: '',
    faviconAdminUrl: '',
    dewskillFaviconUrl: '',
    loadingStyle: 1,
    studentBanners: [],
    studentBannerSpeed: 5,
    teacherBanners: [],
    teacherBannerSpeed: 5,
    seasonalConfig: sanitizeSeasonalConfig(DEFAULT_SEASONAL_CONFIG),
  });

  const [previewLoading, setPreviewLoading] = useState(false);

  useEffect(() => {
    setLoading(true);
    api.settings.getWeb()
      .then((res) => {
        if (res.success && res.data) {
          setConfig((prev) => ({
            ...prev,
            logoUrl: res.data.logoUrl || '',
            mobileLogoUrl: res.data.mobileLogoUrl || '',
            dewskillLogoUrl: res.data.dewskillLogoUrl || '',
            dewskillMobileLogoUrl: res.data.dewskillMobileLogoUrl || '',
            faviconUrl: res.data.faviconUrl || '',
            faviconAdminUrl: res.data.faviconAdminUrl || '',
            dewskillFaviconUrl: res.data.dewskillFaviconUrl || '',
            loadingStyle: res.data.loadingStyle || 1,
            studentBanners: res.data.studentBanners || [],
            studentBannerSpeed: res.data.studentBannerSpeed || 5,
            teacherBanners: res.data.teacherBanners || [],
            teacherBannerSpeed: res.data.teacherBannerSpeed || 5,
            seasonalConfig: sanitizeSeasonalConfig(res.data.seasonalConfig),
          }));
        }
      })
      .catch(() => toast.error('Không tải được cài đặt Web'))
      .finally(() => setLoading(false));
  }, []);

  const handleLogoUpload = async (file, target = 'center_web') => {
    if (!file) return;
    setUploadingLogoTarget(target);
    try {
      const res = await api.settings.uploadLogo(file, target);
      if (res.success) {
        const fieldMap = {
          center_web: 'logoUrl',
          center_mobile: 'mobileLogoUrl',
          dewskill_web: 'dewskillLogoUrl',
          dewskill_mobile: 'dewskillMobileLogoUrl',
        };
        const field = res.field || fieldMap[target] || 'logoUrl';
        const uploadedUrl = res[field] || res.logoUrl || '';
        setConfig((prev) => ({ ...prev, [field]: uploadedUrl }));
        toast.success(res.message || 'Upload logo thành công');
        window.dispatchEvent(new Event('web-settings-changed'));
      } else {
        toast.error(res.message || 'Upload logo thất bại');
      }
    } catch {
      toast.error('Lỗi upload logo');
    } finally {
      setUploadingLogoTarget(null);
    }
  };

  const handleBannerUpload = async (file) => {
    if (!file) return;
    setUploading(true);
    try {
      const res = await api.settings.uploadStudentBanner(file);
      if (res.success) {
        setConfig((prev) => ({
          ...prev,
          studentBanners: [...(prev.studentBanners || []), {
            imageUrl: res.imageUrl,
            linkUrl: '',
            order: (prev.studentBanners || []).length,
            startDate: '',
            endDate: '',
            targetScope: 'all',
          }],
        }));
        toast.success('Upload banner thành công');
      } else {
        toast.error(res.message || 'Upload banner thất bại');
      }
    } catch {
      toast.error('Lỗi upload banner');
    } finally {
      setUploading(false);
    }
  };

  const handleTeacherBannerUpload = async (file) => {
    if (!file) return;
    setUploading(true);
    try {
      const res = await api.settings.uploadTeacherBanner(file);
      if (res.success) {
        setConfig((prev) => ({
          ...prev,
          teacherBanners: [...(prev.teacherBanners || []), {
            imageUrl: res.imageUrl,
            linkUrl: '',
            order: (prev.teacherBanners || []).length,
            startDate: '',
            endDate: '',
          }],
        }));
        toast.success('Upload banner thành công');
      } else {
        toast.error(res.message || 'Upload banner thất bại');
      }
    } catch {
      toast.error('Lỗi upload banner');
    } finally {
      setUploading(false);
    }
  };

  const handleFaviconUpload = async (file, kind) => {
    if (!file) return;
    setUploadingFavicon(kind);
    try {
      const res = await api.settings.uploadFavicon(file, kind);
      if (res.success) {
        const fieldMap = {
          public: 'faviconUrl',
          admin: 'faviconAdminUrl',
          dewskill: 'dewskillFaviconUrl',
        };
        const field = res.field || fieldMap[kind] || 'faviconUrl';
        const url = res[field] || res.faviconUrl || '';
        setConfig((prev) => ({
          ...prev,
          [field]: url,
        }));
        toast.success(res.message || 'Upload favicon thành công');
        window.dispatchEvent(new Event('web-settings-changed'));
      } else {
        toast.error(res.message || 'Upload favicon thất bại');
      }
    } catch {
      toast.error('Lỗi upload favicon');
    } finally {
      setUploadingFavicon(null);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await api.settings.updateWeb(config);
      if (res.success) {
        if (res.data && res.data.seasonalConfig === undefined) {
          toast.error('Server backend chưa tải mã mới cho seasonalConfig — vui lòng khởi động lại backend.');
        } else {
          toast.success('Đã lưu cấu hình thương hiệu & Web');
        }
        if (res.data) {
          setConfig((prev) => ({
            ...prev,
            logoUrl: res.data.logoUrl ?? prev.logoUrl,
            mobileLogoUrl: res.data.mobileLogoUrl ?? prev.mobileLogoUrl,
            dewskillLogoUrl: res.data.dewskillLogoUrl ?? prev.dewskillLogoUrl,
            dewskillMobileLogoUrl: res.data.dewskillMobileLogoUrl ?? prev.dewskillMobileLogoUrl,
            faviconUrl: res.data.faviconUrl ?? prev.faviconUrl,
            faviconAdminUrl: res.data.faviconAdminUrl ?? prev.faviconAdminUrl,
            dewskillFaviconUrl: res.data.dewskillFaviconUrl ?? prev.dewskillFaviconUrl,
            loadingStyle: res.data.loadingStyle ?? prev.loadingStyle,
            studentBanners: res.data.studentBanners ?? prev.studentBanners,
            studentBannerSpeed: res.data.studentBannerSpeed ?? prev.studentBannerSpeed,
            teacherBanners: res.data.teacherBanners ?? prev.teacherBanners,
            teacherBannerSpeed: res.data.teacherBannerSpeed ?? prev.teacherBannerSpeed,
            seasonalConfig: res.data.seasonalConfig ? sanitizeSeasonalConfig(res.data.seasonalConfig) : prev.seasonalConfig,
          }));
          broadcastWebSettingsSync(res.data);
        }
        window.dispatchEvent(new Event('web-settings-changed'));
      } else {
        toast.error(res.message || 'Lưu thất bại');
      }
    } catch {
      toast.error('Lỗi kết nối server');
    } finally {
      setSaving(false);
    }
  };

  const handlePreview = () => {
    setPreviewLoading(true);
    setTimeout(() => setPreviewLoading(false), 3000);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-10 text-gray-400 gap-2">
        <Loader2 size={18} className="animate-spin" /> Đang tải cấu hình...
      </div>
    );
  }

  const LOADING_STYLES = [
    { id: 1, name: 'Tối giản', Icon: Circle },
    { id: 2, name: 'Thương hiệu', Icon: Heart },
    { id: 3, name: 'Giáo dục', Icon: Keyboard },
    { id: 4, name: 'Công nghệ', Icon: Box },
  ];

  return (
    <div className="space-y-5 max-w-5xl">
      <style>{`
        @keyframes cube3d {
          0%   { transform: rotateX(0deg) rotateY(0deg); }
          25%  { transform: rotateX(90deg) rotateY(0deg); }
          50%  { transform: rotateX(90deg) rotateY(90deg); }
          75%  { transform: rotateX(0deg) rotateY(90deg); }
          100% { transform: rotateX(0deg) rotateY(0deg); }
        }
        .typing-text {
          overflow: hidden;
          white-space: nowrap;
          border-right: 2px solid #666;
          animation: typing 2s steps(12) infinite, blink 0.5s step-end infinite alternate;
          width: 0;
          max-width: 72px;
        }
        @keyframes typing { 0% { width: 0; } 50% { width: 72px; } 100% { width: 0; } }
        @keyframes blink { 50% { border-color: transparent; } }
      `}</style>

      {/* Nhận diện thương hiệu tách biệt: Trung tâm vs GiaSuTinHoc24h */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 sm:p-5 space-y-5">
        <div className="flex items-start justify-between gap-3 flex-wrap border-b border-slate-100 pb-3.5">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-gray-800 flex items-center gap-1.5">
              <Image size={16} className="text-emerald-600" /> Logo Web App, Mobile App &amp; Favicon
            </h3>
            <p className="text-[11px] text-gray-500 mt-0.5">
              Tách biệt hoàn toàn nhận diện giữa <strong>Trung tâm (Thắng Tin Học)</strong> và <strong>GiaSuTinHoc24h</strong>. Logo khuyến nghị 400×100px (PNG/WEBP), Favicon khuyến nghị 192×192px (PNG/ICO/WEBP).
            </p>
          </div>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="cms-btn cms-btn-primary !py-2 !px-3.5 !text-xs !rounded-lg disabled:opacity-40 cursor-pointer"
          >
            {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
            {saving ? 'Đang lưu…' : 'Lưu thay đổi'}
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Khối 1: Thương hiệu Trung tâm */}
          <section className="rounded-2xl border border-slate-200/80 bg-slate-50/40 p-3.5 sm:p-4 space-y-3">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-200/70">
              <span className="w-7 h-7 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center shrink-0">
                <Building2 size={15} />
              </span>
              <div>
                <h4 className="text-xs sm:text-sm font-extrabold text-slate-800">
                  Thương hiệu Trung tâm (Thắng Tin Học)
                </h4>
                <p className="text-[10.5px] text-slate-500">
                  Áp dụng cho Học viên Trung tâm, Giảng viên, Quản trị &amp; trang Đăng nhập chính
                </p>
              </div>
            </div>

            <BrandAssetRow
              label="Logo Web App (Trung tâm)"
              hint="Hiển thị trên thanh tiêu đề Web, trang đăng nhập & phòng thi"
              icon={Monitor}
              tone="blue"
              value={config.logoUrl}
              onChange={(e) => setConfig((prev) => ({ ...prev, logoUrl: e.target.value }))}
              onClear={() => setConfig((prev) => ({ ...prev, logoUrl: '' }))}
              inputRef={centerWebLogoRef}
              uploading={uploadingLogoTarget === 'center_web'}
              onUpload={(file) => handleLogoUpload(file, 'center_web')}
              fallbackSrc="/logo-thang-tin-hoc.svg"
            />

            <BrandAssetRow
              label="Logo Mobile App (Trung tâm)"
              hint="Hiển thị trên thanh đầu ứng dụng Mobile (để trống sẽ tự dùng Logo Web Trung tâm)"
              icon={Smartphone}
              tone="blue"
              value={config.mobileLogoUrl}
              onChange={(e) => setConfig((prev) => ({ ...prev, mobileLogoUrl: e.target.value }))}
              onClear={() => setConfig((prev) => ({ ...prev, mobileLogoUrl: '' }))}
              inputRef={centerMobileLogoRef}
              uploading={uploadingLogoTarget === 'center_mobile'}
              onUpload={(file) => handleLogoUpload(file, 'center_mobile')}
              fallbackSrc={resolveMediaUrl(config.logoUrl) || config.logoUrl || '/logo-thang-tin-hoc.svg'}
            />

            <BrandAssetRow
              label="Favicon Trung tâm (HV / GV / Công khai)"
              hint="Biểu tượng tab trình duyệt cho Học viên Trung tâm & Giảng viên (Web + Mobile Web)"
              icon={Globe}
              tone="slate"
              previewShape="square"
              accept="image/*,.ico,.svg"
              value={config.faviconUrl}
              onChange={(e) => setConfig((prev) => ({ ...prev, faviconUrl: e.target.value }))}
              onClear={() => setConfig((prev) => ({ ...prev, faviconUrl: '' }))}
              inputRef={faviconPublicRef}
              uploading={uploadingFavicon === 'public'}
              onUpload={(file) => handleFaviconUpload(file, 'public')}
              fallbackSrc="/favicon.svg"
            />

            <BrandAssetRow
              label="Favicon Quản trị (Admin / Nhân viên)"
              hint="Biểu tượng tab trình duyệt riêng cho khu vực /admin (Web + Mobile Web)"
              icon={Shield}
              tone="slate"
              previewShape="square"
              accept="image/*,.ico,.svg"
              value={config.faviconAdminUrl}
              onChange={(e) => setConfig((prev) => ({ ...prev, faviconAdminUrl: e.target.value }))}
              onClear={() => setConfig((prev) => ({ ...prev, faviconAdminUrl: '' }))}
              inputRef={faviconAdminRef}
              uploading={uploadingFavicon === 'admin'}
              onUpload={(file) => handleFaviconUpload(file, 'admin')}
              fallbackSrc="/favicon-admin.svg"
            />
          </section>

          {/* Khối 2: Thương hiệu GiaSuTinHoc24h */}
          <section className="rounded-2xl border border-emerald-200/80 bg-emerald-50/35 p-3.5 sm:p-4 space-y-3">
            <div className="flex items-center gap-2 pb-2 border-b border-emerald-200/70">
              <span className="w-7 h-7 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <Droplets size={15} />
              </span>
              <div>
                <h4 className="text-xs sm:text-sm font-extrabold text-emerald-900">
                  Thương hiệu GiaSuTinHoc24h
                </h4>
                <p className="text-[10.5px] text-emerald-700/80">
                  Áp dụng riêng cho tài khoản GiaSuTinHoc24h, cổng đăng nhập GiaSuTinHoc24h &amp; Mobile GiaSuTinHoc24h
                </p>
              </div>
            </div>

            <BrandAssetRow
              label="Logo Web App (GiaSuTinHoc24h)"
              hint="Hiển thị trên thanh tiêu đề Web & trang đăng nhập GiaSuTinHoc24h"
              icon={Monitor}
              tone="emerald"
              value={config.dewskillLogoUrl}
              onChange={(e) => setConfig((prev) => ({ ...prev, dewskillLogoUrl: e.target.value }))}
              onClear={() => setConfig((prev) => ({ ...prev, dewskillLogoUrl: '' }))}
              inputRef={giaSuTinHoc24hWebLogoRef}
              uploading={uploadingLogoTarget === 'dewskill_web'}
              onUpload={(file) => handleLogoUpload(file, 'dewskill_web')}
              fallbackSrc="/brand/logo.webp"
            />

            <BrandAssetRow
              label="Logo Mobile App (GiaSuTinHoc24h)"
              hint="Hiển thị trên Mobile App tài khoản GiaSuTinHoc24h (để trống sẽ tự dùng Logo Web GiaSuTinHoc24h)"
              icon={Smartphone}
              tone="emerald"
              value={config.dewskillMobileLogoUrl}
              onChange={(e) => setConfig((prev) => ({ ...prev, dewskillMobileLogoUrl: e.target.value }))}
              onClear={() => setConfig((prev) => ({ ...prev, dewskillMobileLogoUrl: '' }))}
              inputRef={giaSuTinHoc24hMobileLogoRef}
              uploading={uploadingLogoTarget === 'dewskill_mobile'}
              onUpload={(file) => handleLogoUpload(file, 'dewskill_mobile')}
              fallbackSrc={resolveMediaUrl(config.dewskillLogoUrl) || config.dewskillLogoUrl || '/brand/logo.webp'}
            />

            <BrandAssetRow
              label="Favicon GiaSuTinHoc24h"
              hint="Biểu tượng tab trình duyệt cho cổng & tài khoản GiaSuTinHoc24h (Web + Mobile Web)"
              icon={Globe}
              tone="emerald"
              previewShape="square"
              accept="image/*,.ico,.svg"
              value={config.dewskillFaviconUrl}
              onChange={(e) => setConfig((prev) => ({ ...prev, dewskillFaviconUrl: e.target.value }))}
              onClear={() => setConfig((prev) => ({ ...prev, dewskillFaviconUrl: '' }))}
              inputRef={faviconGiaSuTinHoc24hRef}
              uploading={uploadingFavicon === 'dewskill'}
              onUpload={(file) => handleFaviconUpload(file, 'dewskill')}
              fallbackSrc="/brand/favicon.png"
            />
          </section>
        </div>
      </div>

      {/* Quản lý Banner Ngày lễ & Khung Avatar Đồng bộ */}
      <SeasonalAdminManagerCard
        seasonalConfig={config.seasonalConfig}
        onChange={(nextSeasonal) => setConfig((prev) => ({ ...prev, seasonalConfig: nextSeasonal }))}
        onSave={handleSave}
        saving={saving}
      />

      {/* Cấu hình Banner Học viên */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 space-y-4">
        <div className="flex items-start justify-between gap-2 flex-wrap">
          <div>
            <h3 className="text-sm font-bold text-gray-800 flex items-center gap-1.5">
              <Image size={14} className="text-emerald-600" /> Banner Quảng cáo Học viên
            </h3>
            <p className="text-[11px] text-gray-400 mt-0.5">
              Hiển thị dạng carousel trên Trang Tổng quan Học viên (Trung tâm &amp; GiaSuTinHoc24h) và Mobile App. Khuyến nghị 1000x200px hoặc 1200x240px (Tỷ lệ 5:1). Để trống Từ ngày/Đến ngày để luôn hiển thị.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-[11px] font-bold text-gray-600">
              Tốc độ lướt (giây):
            </label>
            <input
              type="number"
              min="1"
              max="60"
              className="w-16 h-8 text-xs border border-gray-200 rounded-lg px-2"
              value={config.studentBannerSpeed || 5}
              onChange={(e) => setConfig((prev) => ({ ...prev, studentBannerSpeed: parseInt(e.target.value) || 5 }))}
            />
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="cms-btn cms-btn-primary !py-1.5 !px-3 !text-xs !rounded-lg disabled:opacity-40 cursor-pointer"
            >
              <Save size={12} /> Lưu
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
          {(config.studentBanners || []).map((banner, index) => (
            <div key={index} className="relative rounded-xl border border-gray-200 bg-gray-50 p-2 space-y-1.5 group">
              <button
                type="button"
                className="absolute -top-2 -right-2 w-6 h-6 bg-red-100 text-red-600 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition shadow hover:bg-red-600 hover:text-white z-10 cursor-pointer"
                onClick={() => setConfig((prev) => ({
                  ...prev,
                  studentBanners: prev.studentBanners.filter((_, i) => i !== index),
                }))}
              >
                <X size={12} />
              </button>
              <div className="w-full h-20 bg-white rounded-lg border border-gray-200 overflow-hidden flex items-center justify-center">
                <img src={resolveMediaUrl(banner.imageUrl)} alt="Banner" className="w-full h-full object-cover" />
              </div>
              <input
                type="text"
                placeholder="Link khi click (tùy chọn)..."
                className="w-full text-[10px] border border-gray-200 bg-white rounded p-1.5"
                value={banner.linkUrl || ''}
                onChange={(e) => {
                  const newBanners = config.studentBanners.map((b, i) => (
                    i === index ? { ...b, linkUrl: e.target.value } : b
                  ));
                  setConfig((prev) => ({ ...prev, studentBanners: newBanners }));
                }}
              />
              <CmsSelect
                value={banner.targetScope || 'all'}
                onChange={(e) => {
                  const newBanners = config.studentBanners.map((b, i) => (
                    i === index ? { ...b, targetScope: e.target.value } : b
                  ));
                  setConfig((prev) => ({ ...prev, studentBanners: newBanners }));
                }}
                options={[
                  { value: 'all', label: 'Tất cả học viên' },
                  { value: 'center', label: 'Chỉ HV Trung tâm' },
                  { value: 'dewskill', label: 'Chỉ HV GiaSuTinHoc24h' },
                ]}
                className="w-full text-[10px]"
              />
              <div className="grid grid-cols-2 gap-1">
                <input
                  type="date"
                  title="Từ ngày"
                  className="w-full text-[10px] border border-gray-200 bg-white rounded p-1"
                  value={banner.startDate || ''}
                  onChange={(e) => {
                    const newBanners = config.studentBanners.map((b, i) => (
                      i === index ? { ...b, startDate: e.target.value } : b
                    ));
                    setConfig((prev) => ({ ...prev, studentBanners: newBanners }));
                  }}
                />
                <input
                  type="date"
                  title="Đến ngày"
                  className="w-full text-[10px] border border-gray-200 bg-white rounded p-1"
                  value={banner.endDate || ''}
                  onChange={(e) => {
                    const newBanners = config.studentBanners.map((b, i) => (
                      i === index ? { ...b, endDate: e.target.value } : b
                    ));
                    setConfig((prev) => ({ ...prev, studentBanners: newBanners }));
                  }}
                />
              </div>
            </div>
          ))}

          <label className="rounded-xl border border-dashed border-gray-300 bg-gray-50 flex flex-col items-center justify-center gap-1.5 min-h-[150px] cursor-pointer hover:bg-gray-100 transition">
            {uploading ? (
              <Loader2 size={20} className="animate-spin text-gray-400" />
            ) : (
              <Upload size={20} className="text-gray-400" />
            )}
            <span className="text-[11px] font-bold text-gray-500">
              {uploading ? 'Đang tải lên...' : 'Thêm banner'}
            </span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handleBannerUpload(e.target.files?.[0])}
              disabled={uploading}
            />
          </label>
        </div>
      </div>

      {/* Cấu hình Banner Giảng viên */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 space-y-4">
        <div className="flex items-start justify-between gap-2 flex-wrap">
          <div>
            <h3 className="text-sm font-bold text-gray-800 flex items-center gap-1.5">
              <Image size={14} className="text-sky-600" /> Banner Quảng cáo Giảng viên
            </h3>
            <p className="text-[11px] text-gray-400 mt-0.5">
              Hiển thị dạng carousel trên Trang Tổng quan Giảng viên (Web &amp; Mobile App). Khuyến nghị 1000x200px hoặc 1200x240px (Tỷ lệ 5:1). Để trống Từ ngày/Đến ngày để luôn hiển thị.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-[11px] font-bold text-gray-600">
              Tốc độ lướt (giây):
            </label>
            <input
              type="number"
              min="1"
              max="60"
              className="w-16 h-8 text-xs border border-gray-200 rounded-lg px-2"
              value={config.teacherBannerSpeed || 5}
              onChange={(e) => setConfig((prev) => ({ ...prev, teacherBannerSpeed: parseInt(e.target.value) || 5 }))}
            />
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="cms-btn cms-btn-primary !py-1.5 !px-3 !text-xs !rounded-lg disabled:opacity-40 cursor-pointer"
            >
              <Save size={12} /> Lưu
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
          {(config.teacherBanners || []).map((banner, index) => (
            <div key={index} className="relative rounded-xl border border-gray-200 bg-gray-50 p-2 space-y-1.5 group">
              <button
                type="button"
                className="absolute -top-2 -right-2 w-6 h-6 bg-sky-100 text-sky-600 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition shadow hover:bg-sky-600 hover:text-white z-10 cursor-pointer"
                onClick={() => setConfig((prev) => ({
                  ...prev,
                  teacherBanners: prev.teacherBanners.filter((_, i) => i !== index),
                }))}
              >
                <X size={12} />
              </button>
              <div className="w-full h-20 bg-white rounded-lg border border-gray-200 overflow-hidden flex items-center justify-center">
                <img src={resolveMediaUrl(banner.imageUrl)} alt="Banner" className="w-full h-full object-cover" />
              </div>
              <input
                type="text"
                placeholder="Link khi click (tùy chọn)..."
                className="w-full text-[10px] border border-gray-200 bg-white rounded p-1.5"
                value={banner.linkUrl || ''}
                onChange={(e) => {
                  const newBanners = config.teacherBanners.map((b, i) => (
                    i === index ? { ...b, linkUrl: e.target.value } : b
                  ));
                  setConfig((prev) => ({ ...prev, teacherBanners: newBanners }));
                }}
              />
              <div className="grid grid-cols-2 gap-1">
                <input
                  type="date"
                  title="Từ ngày"
                  className="w-full text-[10px] border border-gray-200 bg-white rounded p-1"
                  value={banner.startDate || ''}
                  onChange={(e) => {
                    const newBanners = config.teacherBanners.map((b, i) => (
                      i === index ? { ...b, startDate: e.target.value } : b
                    ));
                    setConfig((prev) => ({ ...prev, teacherBanners: newBanners }));
                  }}
                />
                <input
                  type="date"
                  title="Đến ngày"
                  className="w-full text-[10px] border border-gray-200 bg-white rounded p-1"
                  value={banner.endDate || ''}
                  onChange={(e) => {
                    const newBanners = config.teacherBanners.map((b, i) => (
                      i === index ? { ...b, endDate: e.target.value } : b
                    ));
                    setConfig((prev) => ({ ...prev, teacherBanners: newBanners }));
                  }}
                />
              </div>
            </div>
          ))}

          <label className="rounded-xl border border-dashed border-gray-300 bg-gray-50 flex flex-col items-center justify-center gap-1.5 min-h-[150px] cursor-pointer hover:bg-gray-100 transition">
            {uploading ? (
              <Loader2 size={20} className="animate-spin text-gray-400" />
            ) : (
              <Upload size={20} className="text-gray-400" />
            )}
            <span className="text-[11px] font-bold text-gray-500">
              {uploading ? 'Đang tải lên...' : 'Thêm banner'}
            </span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handleTeacherBannerUpload(e.target.files?.[0])}
              disabled={uploading}
            />
          </label>
        </div>
      </div>

      {/* Loading */}
      <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-gray-800 flex items-center gap-1.5">
              <Monitor size={14} className="text-emerald-600" /> Hiệu ứng Loading
            </h3>
            <p className="text-[11px] text-gray-400 mt-0.5">Chọn 1 kiểu khi khởi động hệ thống</p>
          </div>
          <button
            type="button"
            onClick={handlePreview}
            className="flex items-center gap-1 px-2.5 py-1.5 bg-emerald-50 text-emerald-600 rounded-lg text-[11px] font-bold hover:bg-emerald-100 transition"
          >
            <Eye size={12} /> Xem 3s
          </button>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          {LOADING_STYLES.map((ls) => (
            <button
              key={ls.id}
              type="button"
              onClick={() => setConfig((prev) => ({ ...prev, loadingStyle: ls.id }))}
              className={`relative rounded-xl border p-2.5 text-left transition-all ${config.loadingStyle === ls.id
                  ? 'border-emerald-500 bg-emerald-50'
                  : 'border-gray-200 hover:border-gray-300 bg-white'
                }`}
            >
              {config.loadingStyle === ls.id && (
                <div className="absolute top-1.5 right-1.5 w-4 h-4 bg-emerald-600 rounded-full flex items-center justify-center">
                  <Check size={10} className="text-white" />
                </div>
              )}
              <div className="w-full h-12 bg-gray-50 rounded-lg mb-1.5 overflow-hidden">
                <LoadingPreview style={ls.id} />
              </div>
              <p className="text-[11px] font-bold text-gray-700"><ls.Icon size={14} className="mr-1 inline-block align-[-2px]" aria-hidden="true" />{ls.name}</p>
            </button>
          ))}
        </div>
      </div>

      {previewLoading && (
        <div
          className="fixed inset-0 z-[200] animate-in fade-in duration-300 cursor-pointer"
          onClick={() => setPreviewLoading(false)}
          role="presentation"
        >
          <LoadingScreen
            style={config.loadingStyle}
            message="Xem trước hiệu ứng loading…"
            subtext="Nhấn bất kỳ đâu để đóng chế độ xem trước"
          />
        </div>
      )}
    </div>
  );
}
