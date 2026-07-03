// server.js — Express backend for the ride-booking app.
// Uses a local JSON file as the "database" (via lowdb) so the whole project
// runs with zero external services and zero API keys.

const express = require('express');
const path = require('path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const cors = require('cors');
const low = require('lowdb');
const FileSync = require('lowdb/adapters/FileSync');

const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';
const PORT = process.env.PORT || 4000;

// ---------- Database setup ----------
const adapter = new FileSync(path.join(__dirname, 'db.json'));
const db = low(adapter);
db.defaults({ users: [], rides: [] }).write();

// ---------- App setup ----------
const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'public')));

// ---------- Helpers ----------
function signToken(user) {
  return jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, { expiresIn: '7d' });
}

function authMiddleware(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Not authenticated' });
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.userId = payload.id;
    next();
  } catch (e) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

function toPublicUser(user) {
  const { password, ...rest } = user;
  return rest;
}

// Haversine distance in km between two lat/lng points
function distanceKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function calcFare(distanceKmVal) {
  const BASE_FARE = 50;
  const PRICE_PER_KM = 12;
  return Math.round(BASE_FARE + distanceKmVal * PRICE_PER_KM);
}

const DRIVER_NAMES = ['Ramesh Kumar', 'Suresh Patel', 'Anita Sharma', 'Vikram Singh', 'Priya Nair', 'Arjun Mehta'];
const VEHICLES = ['Maruti Swift', 'Hyundai i20', 'Honda Amaze', 'Tata Tiago', 'Toyota Etios'];

function generateDriver() {
  const name = DRIVER_NAMES[Math.floor(Math.random() * DRIVER_NAMES.length)];
  const vehicle = VEHICLES[Math.floor(Math.random() * VEHICLES.length)];
  const vehicleNumber = `GJ${String(Math.floor(Math.random() * 30)).padStart(2, '0')} ${['AB','BC','CD','DE'][Math.floor(Math.random()*4)]} ${Math.floor(1000 + Math.random() * 9000)}`;
  const rating = (3.9 + Math.random() * 1.1).toFixed(1);
  const etaMinutes = Math.floor(2 + Math.random() * 7); // 2-8 min
  const distanceAwayKm = (0.4 + Math.random() * 2.5).toFixed(1);
  return { name, vehicle, vehicleNumber, rating: Number(rating), etaMinutes, distanceAwayKm: Number(distanceAwayKm) };
}

// ---------- Auth routes ----------
app.post('/api/auth/signup', (req, res) => {
  const { name, email, password } = req.body || {};
  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Name, email and password are required' });
  }
  const existing = db.get('users').find({ email: email.toLowerCase() }).value();
  if (existing) return res.status(409).json({ error: 'An account with this email already exists' });

  const hash = bcrypt.hashSync(password, 10);
  const user = {
    id: 'u_' + Date.now(),
    name,
    email: email.toLowerCase(),
    password: hash,
    createdAt: new Date().toISOString(),
  };
  db.get('users').push(user).write();
  const token = signToken(user);
  res.json({ token, user: toPublicUser(user) });
});

app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'Email and password are required' });

  const user = db.get('users').find({ email: email.toLowerCase() }).value();
  if (!user || !bcrypt.compareSync(password, user.password)) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }
  const token = signToken(user);
  res.json({ token, user: toPublicUser(user) });
});

app.get('/api/auth/me', authMiddleware, (req, res) => {
  const user = db.get('users').find({ id: req.userId }).value();
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ user: toPublicUser(user) });
});

// ---------- Profile routes ----------
app.put('/api/users/me', authMiddleware, (req, res) => {
  const { name } = req.body || {};
  const user = db.get('users').find({ id: req.userId });
  if (!user.value()) return res.status(404).json({ error: 'User not found' });
  if (name) user.assign({ name }).write();
  res.json({ user: toPublicUser(db.get('users').find({ id: req.userId }).value()) });
});

app.get('/api/users/me/stats', authMiddleware, (req, res) => {
  const rides = db.get('rides').filter({ userId: req.userId }).value();
  const totalRides = rides.length;
  const totalSpent = rides.reduce((sum, r) => sum + (r.status !== 'cancelled' ? r.fare : 0), 0);
  res.json({ totalRides, totalSpent });
});

// ---------- Fare estimate ----------
app.post('/api/fare/estimate', authMiddleware, (req, res) => {
  const { pickupLat, pickupLng, destLat, destLng, routeDistanceKm } = req.body || {};
  let distance;
  if (typeof routeDistanceKm === 'number') {
    distance = routeDistanceKm;
  } else {
    if ([pickupLat, pickupLng, destLat, destLng].some((v) => typeof v !== 'number')) {
      return res.status(400).json({ error: 'Coordinates required' });
    }
    distance = distanceKm(pickupLat, pickupLng, destLat, destLng);
  }
  const fare = calcFare(distance);
  const durationMinutes = Math.max(3, Math.round((distance / 25) * 60)); // assume ~25km/h avg city speed
  res.json({ distanceKm: Number(distance.toFixed(2)), durationMinutes, fare });
});

// ---------- Driver simulation ----------
app.get('/api/driver/nearby', authMiddleware, (req, res) => {
  res.json({ driver: generateDriver() });
});

// ---------- Rides ----------
app.post('/api/rides', authMiddleware, (req, res) => {
  const { pickup, destination, distanceKm: distKm, duration, fare, driverName, vehicle } = req.body || {};
  if (!pickup || !destination || typeof distKm !== 'number' || typeof fare !== 'number') {
    return res.status(400).json({ error: 'pickup, destination, distanceKm and fare are required' });
  }
  const ride = {
    id: 'r_' + Date.now(),
    userId: req.userId,
    pickup,
    destination,
    distance: distKm,
    duration: duration || null,
    fare,
    status: 'booked',
    driverName: driverName || null,
    vehicle: vehicle || null,
    createdAt: new Date().toISOString(),
  };
  db.get('rides').push(ride).write();
  res.status(201).json({ ride });
});

app.get('/api/rides', authMiddleware, (req, res) => {
  const { search, status } = req.query;
  let rides = db.get('rides').filter({ userId: req.userId }).value();
  if (status && status !== 'all') {
    rides = rides.filter((r) => r.status === status);
  }
  if (search) {
    const q = String(search).toLowerCase();
    rides = rides.filter(
      (r) => r.pickup.toLowerCase().includes(q) || r.destination.toLowerCase().includes(q)
    );
  }
  rides = [...rides].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  res.json({ rides });
});

app.patch('/api/rides/:id/status', authMiddleware, (req, res) => {
  const { status } = req.body || {};
  if (!['booked', 'completed', 'cancelled'].includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }
  const ride = db.get('rides').find({ id: req.params.id, userId: req.userId });
  if (!ride.value()) return res.status(404).json({ error: 'Ride not found' });
  ride.assign({ status }).write();
  res.json({ ride: ride.value() });
});

// ---------- Fallback to SPA ----------
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Ride booking app running at http://localhost:${PORT}`);
});
