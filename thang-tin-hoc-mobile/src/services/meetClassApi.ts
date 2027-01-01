import { mobileApiRequest } from './apiClient';

export type StudentMeetClassItem = {
  id: string;
  title: string;
  day: string;
  slot?: string;
  slotLabel?: string;
  startTime: string;
  endTime: string;
  status: string;
  note?: string;
  linkHoc: string;
  studentCount?: number;
};

/**
 * Tải danh sách lớp học trực tuyến Google Meet dành cho học viên GiaSuTinHoc24h (/meet-classes/mine).
 */
export async function fetchMyMeetClasses(): Promise<{
  items: StudentMeetClassItem[];
  meetAccess: boolean;
}> {
  try {
    const res = await mobileApiRequest<{ data?: StudentMeetClassItem[]; meetAccess?: boolean }>('/meet-classes/mine');
    return {
      items: Array.isArray(res?.data) ? res.data : [],
      meetAccess: Boolean(res?.meetAccess),
    };
  } catch {
    return { items: [], meetAccess: false };
  }
}
