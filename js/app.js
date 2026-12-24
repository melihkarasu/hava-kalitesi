/* Standalone Runtime Shim (hava-kalitesi) — zero-backend, zero-login, localStorage-only via VibeRuntime */
window.__VIBE_STANDALONE__ = true;
window.__VIBE_APP_ID__ = "hava-kalitesi";
if (typeof window.isLoggedIn !== 'function') window.isLoggedIn = function () { return false; };
if (typeof window.getCurrentUser !== 'function') window.getCurrentUser = function () { return null; };
if (typeof window.syncAppUserData !== 'function') window.syncAppUserData = async function () { return null; };
if (typeof window.saveAppUserData !== 'function') window.saveAppUserData = async function (aid, k, v) {
  return window.VibeRuntime ? window.VibeRuntime.storage.set(aid, k, v) : false;
};

function isHavakaliteStandalone() {
  if (typeof window !== 'undefined' && window.__VIBE_STANDALONE__ === true) return true;
  if (typeof window !== 'undefined' && window.VibeRuntime && window.VibeRuntime.isStandalone === true) return true;
  try {
    const h = (window.location && window.location.hostname) || '';
    const p = (window.location && window.location.protocol) || '';
    return p === 'file:' || h.endsWith('.github.io');
  } catch (_) { return false; }
}

async function fetchAqiStandalone(city) {
  const cleanCity = String(city || 'Istanbul').replace(/[^a-zA-Z0-9çğıöşüÇĞİÖŞÜ\s\-]/g, '').trim().slice(0, 50);
  if (!cleanCity) return { success: false, error: 'Şehir adı gereklidir' };
  let lat = null; let lon = null; let displayName = cleanCity;
  try {
    const omGeo = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cleanCity)}&count=1&language=tr&format=json`);
    if (omGeo.ok) {
      const g = await omGeo.json();
      if (g && Array.isArray(g.results) && g.results[0]) {
        lat = g.results[0].latitude; lon = g.results[0].longitude;
        displayName = [g.results[0].name, g.results[0].country].filter(Boolean).join(', ');
      }
    }
  } catch (_) {}
  if (lat === null || lon === null) {
    const nomRes = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(cleanCity)}&limit=1`);
    if (nomRes.ok) {
      const nom = await nomRes.json();
      if (nom && nom[0]) { lat = nom[0].lat; lon = nom[0].lon; displayName = nom[0].display_name; }
    }
  }
  if (lat === null || lon === null) return { success: false, error: 'Konum bulunamadı' };
  const aqiRes = await fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${encodeURIComponent(lat)}&longitude=${encodeURIComponent(lon)}&current=european_aqi,us_aqi,pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone&hourly=pm2_5,pm10,european_aqi&forecast_days=1`);
  if (!aqiRes.ok) return { success: false, error: 'Hava kalitesi verisi alınamadı' };
  const data = await aqiRes.json();
  const cur = data.current || {};
  return {
    success: true, city: cleanCity, displayName, lat, lon,
    aqi: cur.european_aqi ?? cur.us_aqi ?? 25,
    usAqi: cur.us_aqi ?? 30,
    pm25: cur.pm2_5 ?? 0,
    pm10: cur.pm10 ?? 0,
    no2: cur.nitrogen_dioxide ?? 0,
    so2: cur.sulphur_dioxide ?? 0,
    o3: cur.ozone ?? 0,
    co: cur.carbon_monoxide ?? 0,
    hourly: data.hourly || {}
  };
}

let aqiChartInstance = null;

        function getAqiCategory(aqi) {
          if (aqi <= 20) {
            return {
              label: 'Çok İyi (Temiz Hava)',
              bg: 'bg-emerald-100 text-emerald-800 border-emerald-300',
              advice: 'Hava kalitesi mükemmel. Açık havada yürüyüş, koşu ve spor aktiviteleri için harika bir gün. Pencereleri açıp evi havalandırabilirsiniz.'
            };
          } else if (aqi <= 40) {
            return {
              label: 'İyi (Kabul Edilebilir)',
              bg: 'bg-teal-100 text-teal-800 border-teal-300',
              advice: 'Hava kalitesi genel nüfus için tatmin edici. Ancak olağandışı hassasiyete sahip kişiler hafif rahatsızlık hissedebilir.'
            };
          } else if (aqi <= 60) {
            return {
              label: 'Orta Düzey Kirlilik',
              bg: 'bg-amber-100 text-amber-800 border-amber-300',
              advice: 'Hassas gruplar (astım, KOAH, yaşlılar ve çocuklar) uzun süreli yoğun açık hava eforlarını sınırlandırmalıdır.'
            };
          } else if (aqi <= 80) {
            return {
              label: 'Hassas Gruplar İçin Kötü',
              bg: 'bg-orange-100 text-orange-800 border-orange-300',
              advice: 'Hassas bünyeler açık hava aktivitelerini azaltmalı, gerekirse dışarı çıkarken maske takmalıdır. Genel halk hafif boğaz kuruluğu yaşayabilir.'
            };
          } else {
            return {
              label: 'Çok Kötü / Tehlikeli',
              bg: 'bg-rose-100 text-rose-800 border-rose-300',
              advice: 'Acil durum uyarısı: Dışarıda efor sarf etmekten kaçının. Pencereleri kapalı tutun ve hava temizleyici kullanın.'
            };
          }
        }

        async function loadCity(city) {
          try {
            document.getElementById('lbl-city-name').innerText = city.toUpperCase() + ' YÜKLENİYOR...';
            const data = isHavakaliteStandalone()
              ? await fetchAqiStandalone(city)
              : await (await fetch(`/api/openaq/latest?city=${encodeURIComponent(city)}`)).json();
            if (!data.success) throw new Error(data.error);

            document.getElementById('lbl-city-name').innerText = data.city.toUpperCase();
            document.getElementById('val-aqi').innerText = data.aqi;
            document.getElementById('val-pm25').innerText = data.pm25 + ' µg/m³';
            document.getElementById('val-pm10').innerText = data.pm10 + ' µg/m³';
            document.getElementById('val-no2').innerText = data.no2 + ' µg/m³';
            document.getElementById('val-o3').innerText = data.o3 + ' µg/m³';

            const cat = getAqiCategory(data.aqi);
            const badge = document.getElementById('box-status-badge');
            badge.className = 'inline-flex items-center gap-2 px-4 py-1.5 rounded-full text-xs font-bold mb-4 border shadow-2xs ' + cat.bg;
            document.getElementById('txt-status-level').innerText = cat.label;
            document.getElementById('txt-health-advice').innerText = cat.advice;

            renderAqiChart(data.hourly);
          } catch(err) {
            (window.showToast ? window.showToast('Hava kalitesi ölçümü alınamadı: ' + err.message) : console.warn('Hava kalitesi ölçümü alınamadı: ' + err.message));
          }
        }

        function searchCity() {
          const val = document.getElementById('city-search').value.trim();
          if (val) loadCity(val);
        }

        function renderAqiChart(hourly) {
          const times = (hourly.time || []).slice(0, 24).map(t => t.split('T')[1] || t);
          const pm25Data = (hourly.pm2_5 || []).slice(0, 24);
          const pm10Data = (hourly.pm10 || []).slice(0, 24);

          const ctx = document.getElementById('chart-aqi').getContext('2d');
          if (aqiChartInstance) aqiChartInstance.destroy();

          aqiChartInstance = new Chart(ctx, {
            type: 'line',
            data: {
              labels: times,
              datasets: [
                {
                  label: 'PM2.5',
                  data: pm25Data,
                  borderColor: '#fa520f',
                  backgroundColor: 'rgba(250, 82, 15, 0.1)',
                  fill: true,
                  tension: 0.3,
                  pointRadius: 2
                },
                {
                  label: 'PM10',
                  data: pm10Data,
                  borderColor: '#ffd06a',
                  backgroundColor: 'transparent',
                  tension: 0.3,
                  pointRadius: 2
                }
              ]
            },
            options: {
              responsive: true,
              maintainAspectRatio: false,
              plugins: {
                legend: { position: 'top', labels: { font: { family: 'Inter', size: 11 } } }
              },
              scales: {
                x: { grid: { display: false } },
                y: { grid: { color: '#f0f2f5' } }
              }
            }
          });
        }

        document.addEventListener('DOMContentLoaded', () => {
          loadCity('Istanbul');
        });
