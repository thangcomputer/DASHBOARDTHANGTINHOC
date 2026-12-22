/**
 * useInactivityTimer - Đã tắt tự động đăng xuất khi không tương tác.
 * Phiên đăng nhập chỉ kết thúc khi người dùng chủ động đăng xuất hoặc đăng nhập trên thiết bị khác.
 */
import { useCallback } from 'react';

export function useInactivityTimer() {
  const extendSession = useCallback(() => {}, []);
  return { warningVisible: false, secondsLeft: 0, extendSession };
}
