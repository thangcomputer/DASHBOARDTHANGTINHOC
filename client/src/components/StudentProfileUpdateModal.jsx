import React, { useState } from 'react';
import { X, Save, User, Phone, Mail, MapPin } from 'lucide-react';
import { useData } from '../context/DataContext';
import { useModal } from '../utils/Modal.jsx';
import { isFreePortalSelfRegistrationStudent } from '../utils/enrollments';

const StudentProfileUpdateModal = ({ student, onClose }) => {
  const { updateStudent } = useData();
  const { showModal } = useModal();
  const isFreePortal = isFreePortalSelfRegistrationStudent(student ? { ...student, role: 'student' } : null)
    || (typeof document !== 'undefined' && document.documentElement.hasAttribute('data-free-portal-student'));
  const _isBrandStudent = !isFreePortal;
  const [formData, setFormData] = useState({
    name: student.name || '',
    phone: student.phone && !String(student.phone).includes('@') ? student.phone : '',
    zalo: student.zalo && !String(student.zalo).includes('@') ? student.zalo : '',
    email: student.email && String(student.email).includes('@') ? student.email : '',
    address: student.address || '',
    gender: student.gender || 'male',
  });
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleanedName = String(formData.name || '').replace(/\s+/g, ' ').trim();
    const prevName = String(student.name || '').replace(/\s+/g, ' ').trim();
    if (isFreePortal && cleanedName && cleanedName.toLowerCase() !== prevName.toLowerCase()) {
      if (
        cleanedName.length < 2
        || cleanedName.length > 80
        || cleanedName.includes('@')
        || /^[\d\s+\-()._]+$/.test(cleanedName)
        || !/\p{L}/u.test(cleanedName)
      ) {
        showModal({
          title: 'Họ tên chưa hợp lệ',
          content: 'Vui lòng nhập họ tên thật (2-80 ký tự, không dùng số điện thoại hoặc email) để Hạt Nước gọi đúng tên bạn nhé.',
          type: 'error',
        });
        return;
      }
    }
    setLoading(true);
    try {
      const payload = isFreePortal
        ? { ...formData, name: cleanedName }
        : formData;
      const updated = await updateStudent(student._id || student.id, payload);
      const nextSavedName = isFreePortal
        ? String(updated?.name || cleanedName || prevName).trim()
        : undefined;
      try {
        const key = 'student_user';
        const saved = JSON.parse(localStorage.getItem(key) || '{}');
        const sid = student._id || student.id;
        const patched = {
          ...saved,
          id: saved.id || sid,
          _id: saved._id || student._id || student.id,
          gender: formData.gender,
          ...(nextSavedName ? { name: nextSavedName } : {}),
        };
        localStorage.setItem(key, JSON.stringify(patched));
        window.dispatchEvent(new CustomEvent('cms:session-patched', { detail: patched }));
      } catch { /* ignore */ }
      showModal({ title: 'Thành công', content: 'Hệ thống đã cập nhật thông tin hồ sơ của bạn thành công!', type: 'success' });
      onClose();
    } catch (err) {
      showModal({ title: 'Lỗi cập nhật', content: 'Đã xảy ra sự cố khi lưu hồ sơ: ' + err.message, type: 'error' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-300">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-emerald-50">
          <h3 className="font-black flex items-center gap-2 text-emerald-800">
            <User size={18} /> Cập nhật Hồ sơ Cá nhân
          </h3>
          <button onClick={onClose} className="text-gray-400 hover:text-emerald-600 bg-white rounded-full p-1.5 shadow-sm transition">
            <X size={16} />
          </button>
        </div>
        <form onSubmit={handleSubmit} autoComplete="off" className="p-6 space-y-4">
          <div>
            <label className="text-[10px] font-black  text-gray-500 tracking-widest pl-1 mb-1 block">Họ và Tên</label>
            <input
              type="text"
              name="profile_full_name"
              autoComplete="off"
              value={formData.name}
              onChange={e => setFormData({ ...formData, name: e.target.value })}
              placeholder={isFreePortal ? 'VD: Nguyễn Văn Thắng' : ''}
              className={`w-full border border-gray-200 rounded-xl px-4 py-3 text-sm font-medium outline-none transition focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 ${isFreePortal ? 'bg-white' : 'bg-gray-50'}`}
              readOnly={!isFreePortal}
            />
            {isFreePortal ? (
              <p className="text-[10px] text-emerald-700 mt-1 pl-1">Hạt Nước sẽ gọi đúng tên thật này của bạn khi luyện tập.</p>
            ) : (
              <p className="text-[9px] text-amber-600 mt-1 pl-1 italic">* Tên không thể tự sửa. Vui lòng liên hệ Admin.</p>
            )}
          </div>

          <div>
            <label className="text-[10px] font-black  text-gray-500 tracking-widest pl-1 mb-1 block">Giới tính chọn ảnh đại diện</label>
            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => setFormData({ ...formData, gender: 'male' })}
                className={`select-none flex-1 py-2.5 px-3 rounded-xl border flex items-center justify-center gap-2 text-xs font-bold transition-all ${formData.gender === 'male' || formData.gender === 'Nam'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-300 ring-2 ring-emerald-400/20 shadow-sm'
                    : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
                  }`}
              >
                <span>👨 Nam</span>
              </button>
              <button
                type="button"
                onClick={() => setFormData({ ...formData, gender: 'female' })}
                className={`select-none flex-1 py-2.5 px-3 rounded-xl border flex items-center justify-center gap-2 text-xs font-bold transition-all ${formData.gender === 'female' || formData.gender === 'Nữ'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-300 ring-2 ring-emerald-400/20 shadow-sm'
                    : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
                  }`}
              >
                <span>👩 Nữ</span>
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="text-[10px] font-black  text-gray-500 tracking-widest pl-1 mb-1 block">Số điện thoại</label>
              <div className="relative">
                <input
                  type="tel"
                  name="profile_phone_readonly"
                  autoComplete="off"
                  value={formData.phone}
                  onChange={e => setFormData({ ...formData, phone: e.target.value })}
                  placeholder="Chưa có"
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl pl-9 pr-4 py-3 text-sm font-medium outline-none transition focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                  readOnly
                />
                <Phone size={14} className="absolute left-3 top-3.5 text-gray-400" />
              </div>
              <p className="text-[9px] text-amber-600 mt-1 pl-1 italic">* Liên hệ Admin để đổi SĐT.</p>
            </div>
            <div>
              <label className="text-[10px] font-black  text-gray-500 tracking-widest pl-1 mb-1 block">SĐT Liên hệ 2</label>
              <div className="relative">
                <input
                  type="tel"
                  name="profile_zalo_contact"
                  autoComplete="off"
                  value={formData.zalo}
                  onChange={e => setFormData({ ...formData, zalo: e.target.value })}
                  placeholder="Số điện thoại"
                  className="w-full bg-white border border-gray-200 rounded-xl pl-9 pr-4 py-3 text-sm font-medium outline-none transition focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                />
                <Phone size={14} className="absolute left-3 top-3.5 text-blue-400" />
              </div>
            </div>
          </div>
          <div>
            <label className="text-[10px] font-black  text-gray-500 tracking-widest pl-1 mb-1 block">Email</label>
            <div className="relative">
              <input
                type="email"
                name="profile_email_contact"
                autoComplete="off"
                value={formData.email}
                onChange={e => setFormData({ ...formData, email: e.target.value })}
                className="w-full bg-white border border-gray-200 rounded-xl pl-9 pr-4 py-3 text-sm font-medium outline-none transition focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                placeholder="Ví dụ: nguyenvan@gmail.com"
              />
              <Mail size={14} className="absolute left-3 top-3.5 text-gray-400" />
            </div>
          </div>

          <div>
            <label className="text-[10px] font-black  text-gray-500 tracking-widest pl-1 mb-1 block">Địa chỉ</label>
            <div className="relative">
              <input
                type="text"
                value={formData.address}
                onChange={e => setFormData({ ...formData, address: e.target.value })}
                className="w-full bg-white border border-gray-200 rounded-xl pl-9 pr-4 py-3 text-sm font-medium outline-none transition focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500"
                placeholder="Nhập địa chỉ của bạn"
              />
              <MapPin size={14} className="absolute left-3 top-3.5 text-gray-400" />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="duo-btn duo-btn--primary duo-btn--emerald duo-btn--lg duo-btn--full mt-4"
          >
            {loading ? (
              <span className="duo-btn__label">Đang lưu...</span>
            ) : (
              <>
                <span className="duo-btn__icon"><Save size={18} /></span>
                <span className="duo-btn__label">Lưu thông tin</span>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};

export default StudentProfileUpdateModal;
