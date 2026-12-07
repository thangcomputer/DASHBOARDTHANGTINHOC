import { Linking, Platform } from 'react-native';

/**
 * Open an exercise link in a browser/new tab or download an uploaded exercise file.
 */
export async function openExerciseAttachment(
  targetUrl: string,
  options: { isExternal: boolean; fileName?: string },
): Promise<void> {
  const url = String(targetUrl || '').trim();
  if (!url) throw new Error('EMPTY_URL');
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    if (options.isExternal) {
      window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }
    if (typeof document !== 'undefined') {
      const a = document.createElement('a');
      a.href = url;
      a.setAttribute('download', options.fileName || 'bai-tap');
      a.rel = 'noopener noreferrer';
      a.target = '_blank';
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      a.remove();
      return;
    }
  }
  await Linking.openURL(url);
}
