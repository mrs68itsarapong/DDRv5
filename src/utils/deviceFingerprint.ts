export function getDeviceSignature(): { fingerprint: string; label: string } {
  if (typeof navigator === 'undefined') {
    return { fingerprint: 'server-env', label: 'Web Browser' };
  }

  const ua = navigator.userAgent || '';
  let browser = 'Browser';
  if (ua.includes('Edg/')) browser = 'Microsoft Edge';
  else if (ua.includes('Chrome/')) browser = 'Google Chrome';
  else if (ua.includes('Firefox/')) browser = 'Mozilla Firefox';
  else if (ua.includes('Safari/')) browser = 'Safari';

  let os = 'Desktop';
  if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS';
  else if (/Android/i.test(ua)) os = 'Android';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Mac OS X/i.test(ua)) os = 'macOS';
  else if (/Linux/i.test(ua)) os = 'Linux';

  const screenInfo = typeof window !== 'undefined' ? `${window.screen.width}x${window.screen.height}` : '0x0';
  const raw = `${browser}|${os}|${navigator.language || 'th'}|${screenInfo}`;

  let hash = 0;
  for (let i = 0; i < raw.length; i++) {
    hash = (hash << 5) - hash + raw.charCodeAt(i);
    hash |= 0;
  }

  return {
    fingerprint: `dev-${Math.abs(hash).toString(16)}`,
    label: `${browser} on ${os} (${screenInfo})`,
  };
}
