export async function showOtpPopup(otp, label = 'Enter OTP') {
  if (!otp) return;
  const text = `${label}: ${otp}`;

  // 1) In-app floating mobile-style notification banner
  window.dispatchEvent(new CustomEvent('sb-otp-toast', { detail: { title: 'ServiceBridge OTP', body: text } }));

  // 2) Native mobile/browser OS notification popup if supported & allowed
  if (typeof Notification === 'undefined') return;
  try {
    let perm = Notification.permission;
    if (perm === 'default') {
      perm = await Notification.requestPermission();
    }
    if (perm !== 'granted') return;
    const opts = {
      body: text,
      icon: '/icon-192.png',
      badge: '/icon-192.png',
      tag: 'sb-otp-alert',
      renotify: true,
    };
    if ('serviceWorker' in navigator) {
      try {
        const reg = await navigator.serviceWorker.ready;
        await reg.showNotification('ServiceBridge OTP', opts);
        return;
      } catch {}
    }
    new Notification('ServiceBridge OTP', opts);
  } catch {}
}

export function showAlertPopup(body, title = 'ServiceBridge Alert', isError = true) {
  if (!body) return;
  window.dispatchEvent(new CustomEvent('sb-otp-toast', { detail: { title, body, isError } }));
}
