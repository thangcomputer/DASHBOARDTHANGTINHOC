import { useContext, useEffect, useState } from 'react';
import { NavigationContext } from '@react-navigation/native';

/**
 * Trả về true nếu màn hình hiện đang focus (hoặc component render ngoài Navigator).
 * Giúp tạm dừng animation/timer trên các tab nền mà không crash trong modal/overlay ngoài Navigator.
 */
export function useSafeIsFocused(): boolean {
  const navigation = useContext(NavigationContext);
  const [focused, setFocused] = useState<boolean>(() => (
    navigation ? navigation.isFocused() : true
  ));

  useEffect(() => {
    if (!navigation) {
      setFocused(true);
      return undefined;
    }
    setFocused(navigation.isFocused());
    const unsubFocus = navigation.addListener('focus', () => setFocused(true));
    const unsubBlur = navigation.addListener('blur', () => setFocused(false));
    return () => {
      unsubFocus();
      unsubBlur();
    };
  }, [navigation]);

  return focused;
}
