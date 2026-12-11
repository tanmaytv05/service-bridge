export function detectDistrictFromCoords(lat, lng) {
  return fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}`)
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      const addr = data?.address;
      if (!addr) return '';
      const raw = addr.state_district || addr.city || addr.town || addr.county || '';
      return raw.replace(/\s+district$/i, '').trim();
    })
    .catch(() => '');
}

export function getBrowserDistrict() {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve('');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const name = await detectDistrictFromCoords(pos.coords.latitude, pos.coords.longitude);
        resolve(name);
      },
      () => resolve(''),
      { timeout: 8000 }
    );
  });
}
