# Hopon — Basic Ride Booking Web App

A small, portfolio-scale clone of a ride-booking app (Uber-style), built as an
**educational project**. It's intentionally simple: one Node/Express server,
a JSON file as the database, and a plain HTML/CSS/JS frontend — no build step,
no paid APIs, no API keys to configure.

**Not affiliated with Uber or any ride-hailing company.** Original branding and design.

## What it does

- Sign up / log in (JWT-based auth, passwords hashed with bcrypt)
- Dashboard with a quick map and recent rides
- Book Ride page:
  - Auto-detects your current location (or lets you search manually)
  - Destination autocomplete (OpenStreetMap Nominatim)
  - Real driving route + distance/time (OSRM public routing)
  - Fare estimate: **₹50 base + ₹12/km**
  - Simulated nearby driver (name, vehicle, rating, ETA)
  - Booking confirmation animation
- Ride history with search + status filter, and ride cancellation
- Profile page with total rides / total spent, and name editing

## Why no Mapbox/Google Maps/Clerk?

Those all need paid accounts and API keys, which get in the way of "just run
it." This version swaps in equivalent **free, keyless** services so it works
immediately:

| Original spec | Used here | Why |
|---|---|---|
| Mapbox / Google Maps | Leaflet + OpenStreetMap tiles | Free, no key |
| Google Maps Directions | OSRM public demo routing server | Free, no key |
| Places Autocomplete | Nominatim search | Free, no key |
| Clerk / Firebase Auth | Custom JWT auth (bcrypt + jsonwebtoken) | No account needed |
| PostgreSQL + Prisma | Single `db.json` file via lowdb | Zero setup, easy to inspect |

If you later want the "real" stack (Mapbox, Postgres, Clerk), the API layer
is small enough to swap piece by piece — the frontend just calls `/api/...`.

## Requirements

- Node.js 18+

## Screenshots

Here are a few screenshots of the working app:

![Landing page](screenshots/landing.png)

![Login page](screenshots/login.png)

![Book ride page](screenshots/book.png)

> The booking screen supports location access when allowed, so the pickup field can be filled automatically from your current position.

## Setup

```bash
cd ride-booking-app
npm install
cp .env.example .env   # optional — a default JWT secret is used if you skip this
npm start
```

Then open **http://localhost:4000**.

That's it — no API keys, no database server to install. `server/db.json`
is created automatically and stores users and rides as plain JSON (handy for
peeking at during development, but obviously not how you'd do it in production).

## Project structure

```
ride-booking-app/
├── server/
│   ├── server.js      # Express app: auth, rides, fare calc, driver sim
│   └── db.json         # flat-file "database" (auto-created/updated)
├── public/
│   ├── index.html      # all page templates (SPA, no framework)
│   ├── css/style.css   # design tokens + component styles
│   └── js/app.js       # router, auth, map/booking logic, API calls
├── package.json
└── .env.example
```

## Notes on the OSRM / Nominatim public servers

This project calls `router.project-osrm.org` and `nominatim.openstreetmap.org`
directly from the browser. Those are free public demo instances meant for
light, occasional use — fine for a portfolio demo, but not for production
traffic. If you outgrow them, self-host OSRM/Nominatim or switch to Mapbox.

## Extending it

Some natural next steps if you want to go further:
- Swap `db.json` for real PostgreSQL + Prisma
- Add Google/social login
- Auto-progress ride status from "booked" → "completed" after the ETA elapses
- Add saved/favorite addresses and a ride receipt view
- Deploy the server (Render/Railway/Fly.io) and serve the frontend from the same origin
