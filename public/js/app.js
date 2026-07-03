// app.js — vanilla-JS SPA logic for the ride booking demo.
// No build step needed: this file is loaded directly by index.html.

const API = '/api';

// ---------------- Toasts ----------------
const Toast = {
  show(message, type = 'default') {
    const root = document.getElementById('toastRoot');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = message;
    root.appendChild(el);
    setTimeout(() => el.remove(), 3800);
  },
};

// ---------------- Auth ----------------
const Auth = {
  token: localStorage.getItem('hopon_token') || null,
  user: JSON.parse(localStorage.getItem('hopon_user') || 'null'),

  isLoggedIn() { return !!this.token; },

  setSession(token, user) {
    this.token = token;
    this.user = user;
    localStorage.setItem('hopon_token', token);
    localStorage.setItem('hopon_user', JSON.stringify(user));
    Auth.refreshNav();
  },

  logout() {
    this.token = null;
    this.user = null;
    localStorage.removeItem('hopon_token');
    localStorage.removeItem('hopon_user');
    Auth.refreshNav();
    Toast.show('Logged out');
    Router.go('landing');
  },

  refreshNav() {
    const loggedIn = Auth.isLoggedIn();
    document.querySelectorAll('.requires-auth').forEach((el) => el.classList.toggle('hidden', !loggedIn));
    document.querySelectorAll('.guest-only').forEach((el) => el.classList.toggle('hidden', loggedIn));
  },
};

// ---------------- API helper ----------------
async function apiFetch(path, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (Auth.token) headers.Authorization = `Bearer ${Auth.token}`;
  const res = await fetch(API + path, { ...options, headers });
  let data = {};
  try { data = await res.json(); } catch (e) { /* no body */ }
  if (!res.ok) {
    if (res.status === 401) Auth.logout();
    throw new Error(data.error || 'Something went wrong. Please try again.');
  }
  return data;
}

// ---------------- Router ----------------
const PROTECTED_ROUTES = ['book', 'history', 'profile', 'dashboard'];

const Router = {
  current: null,
  go(route) {
    if (PROTECTED_ROUTES.includes(route) && !Auth.isLoggedIn()) {
      Toast.show('Please log in first', 'error');
      route = 'login';
    }
    if ((route === 'login' || route === 'signup') && Auth.isLoggedIn()) {
      route = 'dashboard';
    }
    this.current = route;
    render(route);
    window.scrollTo({ top: 0, behavior: 'instant' });
  },
};

// ---------------- Render ----------------
function render(route) {
  const app = document.getElementById('app');
  const tpl = document.getElementById(`tpl-${route}`);
  if (!tpl) { app.innerHTML = '<p class="muted" style="padding:40px;">Page not found.</p>'; return; }
  app.innerHTML = '';
  app.appendChild(tpl.content.cloneNode(true));

  const initMap = { landing: initLandingMap, dashboard: initDashboard, book: initBook, history: initHistory, profile: initProfile }[route];
  if (initMap) initMap();

  if (route === 'login') bindLoginForm();
  if (route === 'signup') bindSignupForm();
}

// ---------------- Landing ----------------
function initLandingMap() {
  const el = document.getElementById('landingMap');
  if (!el) return;
  const map = L.map(el, { zoomControl: false, attributionControl: false }).setView([23.0225, 72.5714], 12); // Ahmedabad
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png').addTo(map);
  L.marker([23.0225, 72.5714]).addTo(map);
}

// ---------------- Dashboard ----------------
async function initDashboard() {
  document.getElementById('dashName').textContent = Auth.user?.name?.split(' ')[0] || 'there';
  document.getElementById('dashProfileEmail').textContent = Auth.user?.email || '';

  const el = document.getElementById('dashMap');
  const map = L.map(el).setView([23.0225, 72.5714], 12);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png').addTo(map);
  navigator.geolocation?.getCurrentPosition(
    (pos) => {
      map.setView([pos.coords.latitude, pos.coords.longitude], 14);
      L.marker([pos.coords.latitude, pos.coords.longitude]).addTo(map);
    },
    () => {},
    { timeout: 4000 }
  );

  try {
    const { rides } = await apiFetch('/rides');
    const list = document.getElementById('dashRecentRides');
    if (!rides.length) {
      list.innerHTML = '<p class="muted">No rides yet. Book your first one!</p>';
      return;
    }
    list.innerHTML = rides.slice(0, 4).map(rideRowHTML).join('');
  } catch (e) {
    Toast.show(e.message, 'error');
  }
}

function rideRowHTML(r) {
  return `<div style="font-size:13px;border-bottom:1px solid var(--line);padding-bottom:8px;">
    <strong>${escapeHTML(r.pickup)}</strong> <span style="color:var(--accent)">→</span> ${escapeHTML(r.destination)}
    <div class="muted" style="font-size:11.5px;margin-top:2px;">₹${r.fare} · ${new Date(r.createdAt).toLocaleDateString()}</div>
  </div>`;
}

// ---------------- Auth forms ----------------
function bindLoginForm() {
  const form = document.getElementById('loginForm');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errorEl = document.getElementById('loginError');
    errorEl.classList.add('hidden');
    const fd = new FormData(form);
    try {
      const { token, user } = await apiFetch('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: fd.get('email'), password: fd.get('password') }),
      });
      Auth.setSession(token, user);
      Toast.show(`Welcome back, ${user.name.split(' ')[0]}!`, 'success');
      Router.go('dashboard');
    } catch (err) {
      errorEl.textContent = err.message;
      errorEl.classList.remove('hidden');
    }
  });
}

function bindSignupForm() {
  const form = document.getElementById('signupForm');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errorEl = document.getElementById('signupError');
    errorEl.classList.add('hidden');
    const fd = new FormData(form);
    if (fd.get('password') !== fd.get('confirm')) {
      errorEl.textContent = 'Passwords do not match.';
      errorEl.classList.remove('hidden');
      return;
    }
    try {
      const { token, user } = await apiFetch('/auth/signup', {
        method: 'POST',
        body: JSON.stringify({ name: fd.get('name'), email: fd.get('email'), password: fd.get('password') }),
      });
      Auth.setSession(token, user);
      Toast.show(`Account created — welcome, ${user.name.split(' ')[0]}!`, 'success');
      Router.go('dashboard');
    } catch (err) {
      errorEl.textContent = err.message;
      errorEl.classList.remove('hidden');
    }
  });
}

// ---------------- Book Ride ----------------
const Booking = {
  map: null,
  pickupMarker: null,
  destMarker: null,
  routeLine: null,
  pickup: null, // { lat, lng, label }
  dest: null,
  routeInfo: null, // { distanceKm, durationMinutes, fare }
  driver: null,

  dismissConfirmation() {
    document.getElementById('confirmOverlay').classList.add('hidden');
    Router.go('history');
  },
};

function initBook() {
  const mapEl = document.getElementById('bookMap');
  Booking.map = L.map(mapEl).setView([23.0225, 72.5714], 13);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '&copy; OpenStreetMap contributors',
  }).addTo(Booking.map);

  Booking.pickup = null;
  Booking.dest = null;
  Booking.routeInfo = null;
  Booking.driver = null;

  detectCurrentLocation();

  const pickupInput = document.getElementById('pickupInput');
  const destInput = document.getElementById('destInput');
  bindAutocomplete(pickupInput, document.getElementById('pickupSuggestions'), (place) => {
    setPickup(place.lat, place.lon, place.display_name);
  });
  bindAutocomplete(destInput, document.getElementById('destSuggestions'), (place) => {
    setDest(place.lat, place.lon, place.display_name);
  });

  document.getElementById('useMyLocationBtn').addEventListener('click', detectCurrentLocation);
  document.getElementById('findRouteBtn').addEventListener('click', fetchRouteAndFare);
  document.getElementById('bookRideBtn').addEventListener('click', confirmBooking);
}

function detectCurrentLocation() {
  const pickupInput = document.getElementById('pickupInput');
  if (!navigator.geolocation) {
    pickupInput.placeholder = 'Type your pickup location…';
    showBookError('Location detection is not supported in this browser. Enter pickup manually.');
    return;
  }
  navigator.geolocation.getCurrentPosition(
    async (pos) => {
      const { latitude, longitude } = pos.coords;
      let label = `${latitude.toFixed(4)}, ${longitude.toFixed(4)}`;
      try {
        const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`);
        const data = await res.json();
        if (data.display_name) label = data.display_name;
      } catch (e) { /* fall back to coordinates */ }
      setPickup(latitude, longitude, label);
    },
    () => {
      pickupInput.placeholder = 'Location permission denied — type pickup manually';
      showBookError('Location permission denied. You can still search for a pickup address above.');
    },
    { timeout: 6000 }
  );
}

function setPickup(lat, lon, label) {
  Booking.pickup = { lat: Number(lat), lng: Number(lon), label };
  document.getElementById('pickupInput').value = label;
  clearSuggestions('pickupSuggestions');
  if (Booking.pickupMarker) Booking.map.removeLayer(Booking.pickupMarker);
  Booking.pickupMarker = L.marker([lat, lon], { title: 'Pickup' }).addTo(Booking.map).bindPopup('Pickup').openPopup();
  Booking.map.setView([lat, lon], 14);
  updateFindRouteButton();
}

function setDest(lat, lon, label) {
  Booking.dest = { lat: Number(lat), lng: Number(lon), label };
  document.getElementById('destInput').value = label;
  clearSuggestions('destSuggestions');
  if (Booking.destMarker) Booking.map.removeLayer(Booking.destMarker);
  Booking.destMarker = L.marker([lat, lon], { title: 'Destination' }).addTo(Booking.map).bindPopup('Destination').openPopup();
  updateFindRouteButton();
}

function updateFindRouteButton() {
  document.getElementById('findRouteBtn').disabled = !(Booking.pickup && Booking.dest);
}

function clearSuggestions(id) {
  document.getElementById(id).innerHTML = '';
}

let autocompleteTimer = null;
function bindAutocomplete(input, listEl, onSelect) {
  input.addEventListener('input', () => {
    clearTimeout(autocompleteTimer);
    const q = input.value.trim();
    if (q.length < 3) { listEl.innerHTML = ''; return; }
    autocompleteTimer = setTimeout(async () => {
      try {
        const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(q)}`);
        const results = await res.json();
        listEl.innerHTML = results
          .map((r) => `<div class="suggestion-item" data-lat="${r.lat}" data-lon="${r.lon}">${escapeHTML(r.display_name)}</div>`)
          .join('');
        listEl.querySelectorAll('.suggestion-item').forEach((item) => {
          item.addEventListener('click', () => {
            onSelect({ lat: item.dataset.lat, lon: item.dataset.lon, display_name: item.textContent });
          });
        });
      } catch (e) {
        listEl.innerHTML = '<div class="suggestion-item">Search unavailable — check your connection</div>';
      }
    }, 400);
  });
}

function showBookError(msg) {
  const el = document.getElementById('bookError');
  el.textContent = msg;
  el.classList.remove('hidden');
}
function clearBookError() {
  document.getElementById('bookError').classList.add('hidden');
}

async function fetchRouteAndFare() {
  clearBookError();
  if (!Booking.pickup || !Booking.dest) {
    showBookError('Please set both a pickup and a destination.');
    return;
  }
  const btn = document.getElementById('findRouteBtn');
  btn.disabled = true;
  btn.textContent = 'Finding route…';

  try {
    const { lat: pLat, lng: pLng } = Booking.pickup;
    const { lat: dLat, lng: dLng } = Booking.dest;
    const url = `https://router.project-osrm.org/route/v1/driving/${pLng},${pLat};${dLng},${dLat}?overview=full&geometries=geojson`;
    const res = await fetch(url);
    const data = await res.json();

    let distanceKm, coords;
    if (data.code === 'Ok' && data.routes?.length) {
      const route = data.routes[0];
      distanceKm = route.distance / 1000;
      coords = route.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
    } else {
      // Fallback: straight line if OSRM has no route
      distanceKm = null;
      coords = [[pLat, pLng], [dLat, dLng]];
    }

    if (Booking.routeLine) Booking.map.removeLayer(Booking.routeLine);
    Booking.routeLine = L.polyline(coords, { color: '#F2A93C', weight: 5, opacity: 0.9 }).addTo(Booking.map);
    Booking.map.fitBounds(Booking.routeLine.getBounds(), { padding: [40, 40] });

    const fareBody = distanceKm != null
      ? { routeDistanceKm: distanceKm }
      : { pickupLat: pLat, pickupLng: pLng, destLat: dLat, destLng: dLng };
    const fareData = await apiFetch('/fare/estimate', { method: 'POST', body: JSON.stringify(fareBody) });
    Booking.routeInfo = fareData;

    document.getElementById('fareDistance').textContent = `${fareData.distanceKm} km`;
    document.getElementById('fareDuration').textContent = `${fareData.durationMinutes} min`;
    document.getElementById('fareAmount').textContent = `₹${fareData.fare}`;
    document.getElementById('fareBox').classList.remove('hidden');

    const { driver } = await apiFetch('/driver/nearby');
    Booking.driver = driver;
    document.getElementById('driverAvatar').src = `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(driver.name)}`;
    document.getElementById('driverName').textContent = driver.name;
    document.getElementById('driverVehicle').textContent = `${driver.vehicle} · ${driver.vehicleNumber}`;
    document.getElementById('driverEta').textContent = `${driver.etaMinutes} min`;
    document.getElementById('driverRating').textContent = driver.rating;
    document.getElementById('driverBox').classList.remove('hidden');

    btn.classList.add('hidden');
    document.getElementById('bookRideBtn').classList.remove('hidden');
  } catch (e) {
    showBookError('Could not calculate a route right now. Please try again in a moment.');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Get route & fare';
  }
}

async function confirmBooking() {
  if (!Booking.pickup || !Booking.dest || !Booking.routeInfo) return;
  const btn = document.getElementById('bookRideBtn');
  btn.disabled = true;
  btn.textContent = 'Booking…';
  try {
    await apiFetch('/rides', {
      method: 'POST',
      body: JSON.stringify({
        pickup: Booking.pickup.label,
        destination: Booking.dest.label,
        distanceKm: Booking.routeInfo.distanceKm,
        duration: Booking.routeInfo.durationMinutes,
        fare: Booking.routeInfo.fare,
        driverName: Booking.driver?.name,
        vehicle: Booking.driver?.vehicle,
      }),
    });
    document.getElementById('confirmOverlay').classList.remove('hidden');
  } catch (e) {
    showBookError(e.message);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Confirm booking';
  }
}

// ---------------- History ----------------
async function initHistory() {
  const listEl = document.getElementById('historyList');
  const searchEl = document.getElementById('historySearch');
  const filterEl = document.getElementById('historyFilter');

  async function load() {
    listEl.innerHTML = '<div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div>';
    try {
      const params = new URLSearchParams();
      if (searchEl.value.trim()) params.set('search', searchEl.value.trim());
      if (filterEl.value !== 'all') params.set('status', filterEl.value);
      const { rides } = await apiFetch(`/rides?${params.toString()}`);
      if (!rides.length) {
        listEl.innerHTML = '<p class="muted">No rides match. Try a different search or book your first ride.</p>';
        return;
      }
      listEl.innerHTML = rides.map(historyCardHTML).join('');
      listEl.querySelectorAll('[data-cancel]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          try {
            await apiFetch(`/rides/${btn.dataset.cancel}/status`, {
              method: 'PATCH',
              body: JSON.stringify({ status: 'cancelled' }),
            });
            Toast.show('Ride cancelled');
            load();
          } catch (e) { Toast.show(e.message, 'error'); }
        });
      });
    } catch (e) {
      listEl.innerHTML = `<p class="muted">${escapeHTML(e.message)}</p>`;
    }
  }

  let debounce;
  searchEl.addEventListener('input', () => { clearTimeout(debounce); debounce = setTimeout(load, 300); });
  filterEl.addEventListener('change', load);
  load();
}

function historyCardHTML(r) {
  const cancelBtn = r.status === 'booked'
    ? `<button class="btn btn-outline" style="padding:6px 12px;font-size:12px;" data-cancel="${r.id}">Cancel</button>`
    : '';
  return `<div class="ride-card">
    <div class="ride-card-top">
      <div>
        <div class="ride-route">${escapeHTML(truncate(r.pickup, 28))} <span class="arrow">→</span> ${escapeHTML(truncate(r.destination, 28))}</div>
        <div class="ride-date">${new Date(r.createdAt).toLocaleString()}</div>
      </div>
      <span class="ride-status status-${r.status}">${r.status}</span>
    </div>
    <div class="ride-card-bottom">
      <span>Distance: <strong>${r.distance} km</strong></span>
      <span>Fare: <strong>₹${r.fare}</strong></span>
      ${r.driverName ? `<span>Driver: <strong>${escapeHTML(r.driverName)}</strong></span>` : ''}
    </div>
    ${cancelBtn ? `<div style="margin-top:10px;">${cancelBtn}</div>` : ''}
  </div>`;
}

// ---------------- Profile ----------------
async function initProfile() {
  try {
    const [{ user }, stats] = await Promise.all([
      apiFetch('/auth/me'),
      apiFetch('/users/me/stats'),
    ]);
    Auth.user = user;
    localStorage.setItem('hopon_user', JSON.stringify(user));

    document.getElementById('profileAvatar').textContent = user.name.charAt(0).toUpperCase();
    document.getElementById('profileName').textContent = user.name;
    document.getElementById('profileEmail').textContent = user.email;
    document.getElementById('profileTotalRides').textContent = stats.totalRides;
    document.getElementById('profileTotalSpent').textContent = `₹${stats.totalSpent}`;
    document.getElementById('editNameInput').value = user.name;

    document.getElementById('editProfileForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = document.getElementById('editNameInput').value.trim();
      if (!name) return;
      try {
        const { user: updated } = await apiFetch('/users/me', { method: 'PUT', body: JSON.stringify({ name }) });
        Auth.user = updated;
        localStorage.setItem('hopon_user', JSON.stringify(updated));
        document.getElementById('profileName').textContent = updated.name;
        document.getElementById('profileAvatar').textContent = updated.name.charAt(0).toUpperCase();
        Toast.show('Profile updated', 'success');
      } catch (err) {
        Toast.show(err.message, 'error');
      }
    });
  } catch (e) {
    Toast.show(e.message, 'error');
  }
}

// ---------------- Utils ----------------
function escapeHTML(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function truncate(str, n) { return str.length > n ? str.slice(0, n) + '…' : str; }

// ---------------- Mobile menu ----------------
document.getElementById('hamburgerBtn').addEventListener('click', () => {
  const menu = document.getElementById('mobileMenu');
  if (menu.classList.contains('hidden')) {
    menu.innerHTML = document.getElementById('navLinks').innerHTML;
    menu.classList.remove('hidden');
  } else {
    menu.classList.add('hidden');
  }
});

// ---------------- Boot ----------------
Auth.refreshNav();
Router.go('landing');
