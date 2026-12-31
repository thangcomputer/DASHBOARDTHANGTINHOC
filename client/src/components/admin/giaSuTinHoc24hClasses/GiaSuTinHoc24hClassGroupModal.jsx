import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Loader2,
  MessageSquarePlus,
  Search,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { messagesAPI } from '../../../services/api';
import { matchesPersonSearch } from '../../../utils/personSearch';
import { cmsConfirmAction } from '../../../utils/cmsDialog';

function roleLabel(role) {
  const r = String(role || '').toLowerCase();
  if (r === 'teacher') return 'Giảng viên';
  if (r === 'admin') return 'Admin';
  if (r === 'staff') return 'Nhân viên';
  return 'Học viên GiaSuTinHoc24h';
}

export default function GiaSuTinHoc24hClassGroupModal({
  open,
  dewClass,
  onClose,
  onChanged,
  toast,
}) {
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [options, setOptions] = useState({ classes: [], students: [], teachers: [], groups: [] });
  const [selectedGroupId, setSelectedGroupId] = useState('');
  const [creatingNew, setCreatingNew] = useState(false);
  const [groupName, setGroupName] = useState('');
  const [memberSearch, setMemberSearch] = useState('');
  const [selectedMembers, setSelectedMembers] = useState([]);

  const classId = String(dewClass?._id || dewClass?.id || '');
  const className = String(dewClass?.name || '').trim();

  const loadOptions = useCallback(async () => {
    if (!open || !classId) return;
    setLoading(true);
    try {
      const res = await messagesAPI.getGiaSuTinHoc24hClassGroupOptions();
      if (res?.success && res?.data) {
        setOptions({
          classes: Array.isArray(res.data.classes) ? res.data.classes : [],
          students: Array.isArray(res.data.students) ? res.data.students : [],
          teachers: Array.isArray(res.data.teachers) ? res.data.teachers : [],
          groups: Array.isArray(res.data.groups) ? res.data.groups : [],
        });
      }
    } catch {
      toast?.error('Không tải được danh sách nhóm theo lớp');
    } finally {
      setLoading(false);
    }
  }, [open, classId, toast]);

  useEffect(() => {
    if (!open) return;
    setSelectedMembers([]);
    setMemberSearch('');
    setCreatingNew(false);
    setSelectedGroupId('');
    setGroupName(className ? `Nhóm ${className}` : '');
    loadOptions();
  }, [open, classId, className, loadOptions]);

  const classGroups = useMemo(
    () => (options.groups || []).filter((g) => String(g.dewskillClassId || '') === classId),
    [options.groups, classId],
  );

  useEffect(() => {
    if (!open) return;
    if (classGroups.length > 0 && !selectedGroupId && !creatingNew) {
      setSelectedGroupId(String(classGroups[0]._id || classGroups[0].id));
    } else if (classGroups.length === 0) {
      setCreatingNew(true);
      setSelectedGroupId('');
    }
  }, [open, classGroups, selectedGroupId, creatingNew]);

  const activeGroup = useMemo(
    () => classGroups.find((g) => String(g._id || g.id) === String(selectedGroupId)) || null,
    [classGroups, selectedGroupId],
  );

  const classMeta = useMemo(
    () => (options.classes || []).find((c) => String(c.id) === classId) || null,
    [options.classes, classId],
  );
  const classStudentIdSet = useMemo(
    () => new Set((classMeta?.studentIds || []).map(String)),
    [classMeta],
  );

  const existingMemberIds = useMemo(
    () => new Set((creatingNew ? [] : (activeGroup?.participants || [])).map((p) => String(p.userId))),
    [creatingNew, activeGroup],
  );

  const candidatePool = useMemo(() => {
    const list = [
      ...(options.teachers || []).map((t) => ({ ...t, role: 'teacher', accountType: 'teacher' })),
      ...(options.students || []).map((s) => ({ ...s, role: 'student', accountType: 'dewskill' })),
    ];
    return list
      .filter((u) => !memberSearch || matchesPersonSearch(memberSearch, {
        name: u.name,
        phone: u.phone,
      }))
      .sort((a, b) => {
        const aInClass = classStudentIdSet.has(String(a.id)) ? 1 : 0;
        const bInClass = classStudentIdSet.has(String(b.id)) ? 1 : 0;
        if (aInClass !== bInClass) return bInClass - aInClass;
        if (a.role !== b.role) return a.role === 'teacher' ? -1 : 1;
        return String(a.name || '').localeCompare(String(b.name || ''), 'vi');
      });
  }, [options.teachers, options.students, memberSearch, classStudentIdSet]);

  const addableClassStudents = useMemo(
    () => (options.students || []).filter(
      (s) => classStudentIdSet.has(String(s.id)) && !existingMemberIds.has(String(s.id)),
    ),
    [options.students, classStudentIdSet, existingMemberIds],
  );

  if (!open || !dewClass) return null;

  const toggleMember = (u) => {
    const uid = String(u.id);
    if (existingMemberIds.has(uid)) return;
    setSelectedMembers((prev) => (
      prev.some((p) => String(p.userId) === uid)
        ? prev.filter((p) => String(p.userId) !== uid)
        : [...prev, { userId: uid, name: u.name, role: u.role || 'student' }]
    ));
  };

  const selectAllEnrolledStudents = () => {
    const map = new Map(selectedMembers.map((p) => [String(p.userId), p]));
    addableClassStudents.forEach((s) => {
      map.set(String(s.id), { userId: String(s.id), name: s.name, role: 'student' });
    });
    setSelectedMembers(Array.from(map.values()));
  };

  const handleCreateGroup = async () => {
    if (!groupName.trim() || selectedMembers.length === 0 || busy) return;
    setBusy(true);
    try {
      const res = await messagesAPI.createGroup(groupName.trim(), selectedMembers, {
        groupType: 'dewskill_class',
        dewskillClassId: classId,
        dewskillClassName: className,
      });
      if (res?.success && res?.data) {
        toast?.success('Đã tạo nhóm theo lớp và thêm thành viên!');
        setCreatingNew(false);
        setSelectedGroupId(String(res.data._id || res.data.id));
        setSelectedMembers([]);
        setMemberSearch('');
        await loadOptions();
        onChanged?.();
      } else {
        toast?.error(res?.message || 'Không thể tạo nhóm theo lớp');
      }
    } catch {
      toast?.error('Lỗi kết nối khi tạo nhóm theo lớp');
    } finally {
      setBusy(false);
    }
  };

  const handleAddMembers = async () => {
    if (!activeGroup || selectedMembers.length === 0 || busy) return;
    setBusy(true);
    try {
      const gid = String(activeGroup._id || activeGroup.id);
      const res = await messagesAPI.addGroupMembers(gid, selectedMembers);
      if (res?.success) {
        toast?.success(`Đã thêm ${selectedMembers.length} thành viên vào nhóm!`);
        setSelectedMembers([]);
        setMemberSearch('');
        await loadOptions();
        onChanged?.();
      } else {
        toast?.error(res?.message || 'Không thể thêm thành viên');
      }
    } catch {
      toast?.error('Lỗi kết nối khi thêm thành viên');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveMember = async (member) => {
    if (!activeGroup || busy) return;
    const confirmed = await cmsConfirmAction({
      title: 'Xóa thành viên khỏi nhóm lớp?',
      message: `Xóa "${member.name}" khỏi nhóm "${activeGroup.name}"?`,
      confirmLabel: 'Xóa khỏi nhóm',
      tone: 'danger',
    });
    if (!confirmed) return;
    setBusy(true);
    try {
      const gid = String(activeGroup._id || activeGroup.id);
      const res = await messagesAPI.removeGroupMember(gid, String(member.userId));
      if (res?.success) {
        toast?.success('Đã xóa thành viên khỏi nhóm');
        await loadOptions();
        onChanged?.();
      } else {
        toast?.error(res?.message || 'Không thể xóa thành viên');
      }
    } catch {
      toast?.error('Lỗi kết nối khi xóa thành viên');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteGroup = async () => {
    if (!activeGroup || busy) return;
    const confirmed = await cmsConfirmAction({
      title: 'Xóa nhóm lớp vĩnh viễn?',
      message: `Toàn bộ tin nhắn trong nhóm "${activeGroup.name}" sẽ bị xóa.`,
      confirmLabel: 'Xóa nhóm',
      tone: 'danger',
    });
    if (!confirmed) return;
    setBusy(true);
    try {
      const gid = String(activeGroup._id || activeGroup.id);
      const res = await messagesAPI.deleteGroup(gid);
      if (res?.success) {
        toast?.success('Đã xóa nhóm lớp');
        setSelectedGroupId('');
        await loadOptions();
        onChanged?.();
      } else {
        toast?.error(res?.message || 'Không thể xóa nhóm');
      }
    } catch {
      toast?.error('Lỗi kết nối khi xóa nhóm');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <div className="bg-white w-full max-w-2xl max-h-[90vh] rounded-3xl overflow-hidden shadow-2xl flex flex-col">
        <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 text-slate-900 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Users size={19} className="shrink-0 text-slate-600" />
            <div className="min-w-0">
              <h3 className="font-extrabold text-base truncate">Nhóm theo lớp GiaSuTinHoc24h</h3>
              <p className="text-xs text-slate-500 truncate">{className}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 transition cursor-pointer"
            aria-label="Đóng"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 flex-1 min-h-0">
          {/* Thanh chọn nhóm hiện có hoặc tạo nhóm mới */}
          <div className="flex flex-wrap items-center gap-2">
            {classGroups.map((g) => {
              const gid = String(g._id || g.id);
              const active = !creatingNew && String(selectedGroupId) === gid;
              return (
                <button
                  key={gid}
                  type="button"
                  onClick={() => {
                    setCreatingNew(false);
                    setSelectedGroupId(gid);
                    setSelectedMembers([]);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                    active
                      ? 'bg-red-50 border border-red-200 text-red-700 shadow-xs'
                      : 'border border-slate-200 bg-slate-100 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <span>{g.name}</span>
                  <span className={`rounded-full px-1.5 py-0.5 text-[10px] ${active ? 'bg-white/20' : 'bg-white text-slate-700'}`}>
                    {(g.participants || []).length}
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                setCreatingNew(true);
                setSelectedGroupId('');
                setSelectedMembers([]);
                setGroupName(classGroups.length > 0 ? `Nhóm ${className} #${classGroups.length + 1}` : `Nhóm ${className}`);
              }}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition cursor-pointer ${
                creatingNew
                  ? 'bg-red-50 border border-red-200 text-red-700'
                  : 'border border-dashed border-slate-300 bg-white text-slate-700 hover:border-slate-200 hover:text-slate-700'
              }`}
            >
              <MessageSquarePlus size={13} />
              <span>Tạo nhóm lớp mới</span>
            </button>
          </div>

          {loading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-sm text-slate-500">
              <Loader2 size={16} className="animate-spin text-slate-700" />
              <span>Đang tải dữ liệu lớp và tài khoản GiaSuTinHoc24h...</span>
            </div>
          ) : (
            <>
              {creatingNew ? (
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1.5">Tên nhóm theo lớp</label>
                  <input
                    type="text"
                    value={groupName}
                    onChange={(e) => setGroupName(e.target.value)}
                    placeholder={`Ví dụ: Nhóm ${className}`}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-800 outline-none focus:border-slate-900 focus:bg-white"
                  />
                </div>
              ) : activeGroup ? (
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="text-sm font-extrabold text-slate-800 truncate">{activeGroup.name}</h4>
                      <p className="text-[11px] font-medium text-slate-500">
                        {(activeGroup.participants || []).length} thành viên · Người tạo: {activeGroup.createdBy?.name || 'Admin'}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleDeleteGroup}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-100 cursor-pointer"
                    >
                      <Trash2 size={12} />
                      <span>Xóa nhóm</span>
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
                    {(activeGroup.participants || []).map((p) => {
                      const isOwner = String(p.userId) === String(activeGroup.createdBy?.userId);
                      return (
                        <span
                          key={p.userId}
                          className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700"
                        >
                          <span>{p.name}</span>
                          <span className="text-[10px] text-slate-400">({roleLabel(p.role)})</span>
                          {!isOwner && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleRemoveMember(p)}
                              className="ml-0.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                              title={`Xóa ${p.name} khỏi nhóm`}
                            >
                              <UserMinus size={12} />
                            </button>
                          )}
                        </span>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {/* Chọn thành viên (Giảng viên + Tài khoản GiaSuTinHoc24h) */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-700">
                    {creatingNew ? 'Chọn Giảng viên & tài khoản GiaSuTinHoc24h' : 'Thêm Giảng viên / tài khoản GiaSuTinHoc24h vào nhóm'} ({selectedMembers.length})
                  </label>
                  {addableClassStudents.length > 0 && (
                    <button
                      type="button"
                      onClick={selectAllEnrolledStudents}
                      className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-red-600 cursor-pointer"
                    >
                      <UserPlus size={12} />
                      <span>Chọn tất cả HV lớp này ({addableClassStudents.length})</span>
                    </button>
                  )}
                </div>

                <div className="relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    placeholder="Tìm giảng viên hoặc tài khoản GiaSuTinHoc24h theo tên, SĐT..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3.5 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-slate-900 focus:bg-white"
                  />
                </div>

                <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1">
                  {candidatePool.map((u) => {
                    const uid = String(u.id);
                    const alreadyIn = existingMemberIds.has(uid);
                    const selected = selectedMembers.some((p) => String(p.userId) === uid);
                    const inThisClass = classStudentIdSet.has(uid);
                    return (
                      <button
                        key={uid}
                        type="button"
                        disabled={alreadyIn}
                        onClick={() => toggleMember(u)}
                        className={`w-full flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left transition ${
                          alreadyIn
                            ? 'border-transparent bg-slate-50 opacity-60 cursor-default'
                            : selected
                              ? 'border-slate-200 bg-slate-100 cursor-pointer'
                              : 'border-slate-100 bg-white hover:border-slate-200 cursor-pointer'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold text-slate-800 truncate">{u.name}</span>
                            <span className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                              u.role === 'teacher'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}>
                              {u.role === 'teacher' ? 'Giảng viên' : 'GiaSuTinHoc24h'}
                            </span>
                            {inThisClass && (
                              <span className="shrink-0 rounded-full bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold text-sky-700">
                                Lớp này
                              </span>
                            )}
                          </div>
                          {u.phone ? <p className="text-[11px] text-slate-500">{u.phone}</p> : null}
                        </div>
                        {alreadyIn ? (
                          <span className="shrink-0 rounded bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-500">
                            Đã tham gia
                          </span>
                        ) : (
                          <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-md border ${
                            selected ? 'border-slate-200 bg-red-50 border border-red-200 text-red-700' : 'border-slate-300 bg-white'
                          }`}>
                            {selected ? <Check size={12} strokeWidth={3} /> : null}
                          </span>
                        )}
                      </button>
                    );
                  })}
                  {candidatePool.length === 0 && (
                    <p className="py-6 text-center text-xs text-slate-400">
                      Không tìm thấy giảng viên hoặc tài khoản GiaSuTinHoc24h phù hợp.
                    </p>
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/70 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-white border border-slate-200 px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
          >
            Đóng
          </button>
          {creatingNew ? (
            <button
              type="button"
              disabled={busy || !groupName.trim() || selectedMembers.length === 0}
              onClick={handleCreateGroup}
              className="rounded-xl bg-red-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-red-600 disabled:opacity-50 cursor-pointer"
            >
              {busy ? 'Đang tạo...' : `Tạo nhóm lớp (${selectedMembers.length} thành viên)`}
            </button>
          ) : (
            <button
              type="button"
              disabled={busy || !activeGroup || selectedMembers.length === 0}
              onClick={handleAddMembers}
              className="rounded-xl bg-red-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-red-600 disabled:opacity-50 cursor-pointer"
            >
              {busy ? 'Đang thêm...' : `Thêm vào nhóm (${selectedMembers.length})`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
