# ServiceBridge

ServiceBridge is a full-stack MERN (MongoDB, Express.js, React 18, Node.js) Progressive Web Application (PWA) for connecting customers who need home services with verified nearby professionals in **Shivamogga, Davangere, Hubli, and Bengaluru**. Customers describe a job and compare quotations; approved professionals within a **15 km** radius discover eligible requests and submit prices; **District Managers** handle city-scoped onboarding and support; and the **Super Admin** oversees platform-wide categories, commissions, payouts, and analytics.

> **Project status:** Implemented 5th-semester B.E. (CSE) prototype with automated backend tests (`7/7` passing), live cloud deployment support, and Razorpay test-mode integration. Review [Limitations and future work](#limitations-and-future-work) before commercial launch.

## Contents

- [Problem and approach](#problem-and-approach)
- [Implemented capabilities](#implemented-capabilities)
- [Architecture and technology](#architecture-and-technology)
- [Repository layout](#repository-layout)
- [Requirements](#requirements)
- [Setup](#setup)
- [Configuration](#configuration)
- [Database and seed data](#database-and-seed-data)
- [Web application routes](#web-application-routes)
- [API overview](#api-overview)
- [Security and privacy](#security-and-privacy)
- [Deployment guidance](#deployment-guidance)
- [Scripts](#scripts)
- [Contributing and team](#contributing-and-team)
- [Limitations and future work](#limitations-and-future-work)

## Problem and approach

Finding a suitable local service professional can involve scattered contact channels, unclear pricing, and limited visibility into availability. ServiceBridge models a single workflow for service discovery and job coordination: a customer submits a categorized request with a preferred date, time, location, and urgency; nearby eligible professionals send quotations; the customer selects one to create a booking; and both parties track the booking through arrival and completion confirmation.

The application also includes administrator workflows for professional review, service categories, complaints, analytics, payment review, refunds, and payout records. These are prototype workflows and should not be interpreted as proof of identity, payment settlement, or regulatory compliance.

## Implemented capabilities

### Customer

- Register, sign in, and use a role-protected customer dashboard.
- Browse active service categories and search for approved nearby professionals using location, category, experience, and rating filters.
- Create, view, and cancel open service requests in active service cities (**Shivamogga, Davangere, Hubli, Bengaluru**; out-of-area GPS requests are blocked with a clear notice, and requests for today enforce present or upcoming times). Requests include a description, address, coordinates, preferred date and time, urgency, and optional instructions/photo.
- Review quotations and professional summaries, then accept a quotation to create a booking. The request and accepted quotation are protected against multiple acceptances and double-booked slots.
- View bookings, preview the assigned professional's live-captured photo, confirm arrival and job completion using 6-digit OTPs, approve or reject mid-job extra parts/material charges, trigger **In-App SOS** (`112` + emergency SMS + live GPS alert to District Manager and Super Admin, which automatically pauses Arrival/Completion OTPs and work completion until resolved), pay via Razorpay, request refunds, submit reviews, and file complaints or Customer Care tickets (`/support`).
- Switch the entire interface between **English, Kannada (`ಕನ್ನಡ`), and Hindi (`हिन्दी`)** from the header language selector.
- View notifications, enable browser push notifications where configured, and view a referral code and referral status.

### Service professional

- Complete 7-step KYC onboarding: profile & active city, Verhoeff Aadhaar checksum validation (last 4 digits + keyed HMAC fingerprint stored), live camera photo capture, Government ID upload, GPS city verification, application submission, and live WebRTC video interview.
- Browse eligible open requests within the **15 km** `2dsphere` matching range and send a quotation with price, optional estimated time, and message.
- Manage bookings, share live GPS during ongoing visits, confirm arrival and completion with customer-provided OTPs, request customer approval for extra parts/materials purchased during a job, receive automated 24-hour and 2-hour IST upcoming-booking reminders, message the city's District Manager (`/messages`), view earnings and payout records, and view customer reviews.
- Use live WebRTC video verification (with icon-based Mic/Camera/Speaker/End Call controls and Zoom-style live `Mic On` / `Muted` badges) with a District Manager or Super Admin through browser camera and microphone permissions.

### District Manager (`/internal/manager/login`)

- Scoped strictly to their assigned district/city (`managedDistrict`) via backend RBAC.
- Review pending professional applicants, inspect Aadhaar/document checks, request document updates, conduct live WebRTC video interviews, approve/reject/suspend applicants, add verified professionals directly in their district, and view the district-scoped **Customers** directory.
- View district professionals on an interactive Leaflet Service Map (`/admin/map`), communicate via 1-on-1, Checkpoint multi-select, or Broadcast messaging (`/messages`), receive automatic SLA escalation alerts if an open request has 0 quotations for >2 hours (30 min for urgent/emergency), and manage district **SOS Emergency Alerts** (`/admin/sos`) with a 5-second Red Alert siren, 1-tap calling, exact GPS links, **Mark Resolved** tracking, and collapsible single-line rows for resolved alerts.
- Cannot remove/delete professionals, appoint/remove District Managers, or access platform-wide categories, commissions, payments, payouts, or analytics.

### Super Administrator (`/internal/admin/login`)

- Review professional applications and Aadhaar-check status; approve, reject, add, inspect, or remove professional accounts, and view the platform-wide **Customers** directory.
- Manage service categories and category commission rates.
- Review payment and refund requests, complaint records, **SOS Emergency Alerts** (`/admin/sos` with 5-second Red Alert siren & resolution tracking), payout records, video verification sessions, and interactive drill-down platform analytics (`/admin/analytics`).
- Mark payouts as paid with a reference. This records an administrative status; it does not itself transfer funds.

### Platform behavior

- **Portal Isolation & Single-Device Sessions:** Public `/login` exposes only Customer (`/login/customer`) and Professional (`/login/professional`) portals; internal portals (`/internal/manager/login`, `/internal/admin/login`) are hidden from public navigation and enforced on the backend (`HTTP 403` on cross-portal login). Every login generates a fresh `sessionTokenId` (`sid`) in the JWT so signing in on a new device automatically invalidates older sessions (`HTTP 401`), and password reset rotates `sid`.
- **Booking & OTP Security:** Booking lifecycle state changes use HMAC-SHA256 OTPs verified with `timingSafeEqual` for arrival and completion. OTPs expire after five minutes, are limited to three generations per step, have a one-minute request cooldown (with a 60-second **Resend OTP** countdown UI on login/reset after wrong OTP entry and on booking OTP generation), and allow a bounded number of verification attempts. Extra-part decisions use atomic `$elemMatch` updates.
- Razorpay order creation (reusing open orders only when amounts match), signature verification, webhook processing, commission snapshots, payment records, refund decisions, and an explicit demo-mode fallback (`POST /api/payments/demo-complete` when `DEMO_OTP_ECHO=true`) are implemented.
- In-app notifications, 5-second Web Audio Red Alert SOS sirens for Admin/Managers, optional Web Push subscriptions, automated 24h/2h upcoming-booking reminders (IST), audit records for administrative actions, and WebRTC signalling (`vv:join`, `vv:media`, `vv:leave`) for verification sessions are included.
- Full client-side internationalization (`LanguageContext`) supporting English, Kannada, and Hindi.
- The client is configured as an installable web app with a manifest and service worker.

## Architecture and technology

The repository has two independently installed applications:

- **Client:** React 18 single-page application, React Router, Axios, and Vite. It communicates with the API using JSON and credentialed requests; Socket.IO is used for real-time signalling and notification-related events.
- **Server:** Node.js ES modules and Express 4 REST API. Mongoose connects the API to MongoDB. Socket.IO is attached to the same HTTP server.
- **Validation and security middleware:** Zod request validation, Helmet, CORS restricted to the configured client origin, cookie parsing, MongoDB operator sanitization, rate limiting on authentication and OTP flows, and centralized error handling.
- **External integrations:** Razorpay for payment orders and refunds, optional Google Maps browser key for map display, optional Web Push VAPID keys, and browser media APIs for live video verification.

## Repository layout

```text
client/
  public/                  PWA manifest, service worker, and static assets
  src/
    components/            Shared UI components
    i18n/                  English, Kannada, and Hindi translation dictionaries
    pages/                 Customer, professional, and administrator screens
    App.jsx                Client route configuration
    api.js                 API client configuration
    AuthContext.jsx        Client authentication state
server/
  src/
    config/                 Environment and MongoDB/Razorpay setup
    middleware/             Authentication, validation, and error handling
    modules/                Feature routes, models, and services
    seeds/                  Administrator and development demo seed scripts
    sockets/                Socket.IO authentication and video signalling
    app.js                  Express middleware and API route mounting
    server.js               Database, HTTP server, and Socket.IO startup
```

## Requirements

- Node.js 18 or newer and npm.
- A reachable MongoDB database, either a local instance or a MongoDB Atlas deployment.
- A current browser. Camera, microphone, and geolocation permissions are needed for the related features.
- Optional service credentials for Razorpay test mode, Google Maps, and Web Push.

## Setup

Clone the repository and open two terminals from its root directory.

### 1. Configure the server

```sh
cd server
npm install
```

Copy `server/.env.example` to `server/.env` and fill in the required values described in [Configuration](#configuration). For local MongoDB, a development URI can use this form:

```text
mongodb://127.0.0.1:27017/servicebridge
```

Start MongoDB, then seed the administrator and optional demo records:

```sh
npm run seed:admin
npm run seed:demo
```

Start the API in development mode:

```sh
npm run dev
```

The API listens on port `5000` by default. Its health endpoint is `http://localhost:5000/api/health`.

### 2. Configure and start the client

In the second terminal:

```sh
cd client
npm install
```

Copy `client/.env.example` to `client/.env`. The default local API URL is already represented in that example. Start Vite:

```sh
npm run dev
```

Open the local URL printed by Vite (configured for port `5173`). The API's `CLIENT_URL` must exactly match the origin used by the browser. Restart Vite after changing client environment variables.

## Configuration

Use placeholders in documentation and keep real values in ignored local `.env` files or your deployment secret manager. Do not commit secrets.

### Server (`server/.env`)

| Variable | Required | Purpose |
| --- | --- | --- |
| `NODE_ENV` | No | Runtime mode; use `production` for deployment. |
| `PORT` | No | HTTP listening port; defaults to `5000`. |
| `MONGO_URI` | Yes | MongoDB connection URI. |
| `JWT_SECRET` | Yes | Signs authentication tokens. In production it must be at least 32 bytes. |
| `JWT_EXPIRES_IN` | No | Token lifetime accepted by `jsonwebtoken`; defaults to `7d`. |
| `CLIENT_URL` | Yes | Exact client origin allowed by CORS and cookie-backed mutation checks. |
| `AADHAAR_FINGERPRINT_SECRET` | Production | Independent stable secret for one-way Aadhaar fingerprints; at least 32 bytes in production and different from `JWT_SECRET`. |
| `DEMO_OTP_ECHO` | No | Explicit demo-only setting to allow mock OTP echo in production. Keep false for real deployments; an SMS provider is not implemented. |
| `RAZORPAY_KEY_ID` | No | Razorpay key ID. Both Razorpay keys are needed for checkout. |
| `RAZORPAY_KEY_SECRET` | No | Razorpay API secret. Keep private. |
| `RAZORPAY_WEBHOOK_SECRET` | No | Secret used to verify Razorpay webhooks. |
| `MSG91_AUTH_KEY`, `MSG91_TEMPLATE_ID` | No | Optional MSG91 SMS OTP credentials. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | No | Optional Nodemailer SMTP credentials for email OTPs and booking reminders. |
| `VAPID_PUBLIC_KEY` | No | Web Push public key. |
| `VAPID_PRIVATE_KEY` | No | Web Push private key. Keep private. |
| `VAPID_SUBJECT` | No | Web Push contact subject, typically a `mailto:` URI. |
| `SEED_ADMIN_EMAIL` | No | Admin seed account email; required when seeding in production. |
| `SEED_ADMIN_PHONE` | No | Admin seed account phone; required when seeding in production. |
| `SEED_ADMIN_PASSWORD` | No | Admin seed password; required when seeding in production. |
| `SEED_ADMIN_NAME` | No | Optional admin seed display name. |
| `SEED_ADMIN_CITY` | No | Optional admin seed city. |

Generate your own strong, unique secrets for the deployment environment. Do not reuse the sample or demo values as production credentials.

### Client (`client/.env`)

| Variable | Required | Purpose |
| --- | --- | --- |
| `VITE_API_URL` | No | API base URL, including the `/api` path. |
| `VITE_GOOGLE_MAPS_KEY` | No | Browser key for Google Maps features; restrict it to the deployed origins and required APIs. |

Variables prefixed with `VITE_` are bundled into client code and are public. Never put private keys or server secrets in the client environment.

## Database and seed data

Mongoose connects to the database named in `MONGO_URI`. Ensure that the database service is reachable before starting the API or running seed scripts. MongoDB geospatial indexes support nearby professional and request matching; indexes are declared by the models and created through Mongoose.

`npm run seed:admin` creates the configured administrator if an account with that email does not already exist. In development it has local fallback values; production seeding requires explicit seed credentials and a password of at least 12 characters. `npm run seed:demo` creates sample categories, professionals, and a customer, and refuses to run when `NODE_ENV=production`. Use only synthetic data for demonstrations. Inspect the seed scripts before using them against any non-development database.

## Web application routes

| Path | Access | Purpose |
| --- | --- | --- |
| `/` | Public | Landing page |
| `/login`, `/login/customer`, `/login/professional`, `/register` | Public | Role selection, customer/professional login, and public registration |
| `/internal/manager/login`, `/internal/admin/login` | Internal | Hidden portals for District Managers and Super Admin |
| `/terms` | Public | Terms page |
| `/customer/dashboard` (`/customer`) | Customer | Customer dashboard |
| `/customer/requests`, `/customer/requests/new`, `/customer/requests/:id` | Customer | Create and manage requests and quotations |
| `/customer/referrals` | Customer | Referral status |
| `/professional/dashboard` (`/professional`) | Professional | Professional dashboard |
| `/professional/requests`, `/professional/earnings`, `/professional/reviews` | Professional | Requests, earnings, and reviews |
| `/bookings` | Customer or professional | Booking lifecycle, OTPs, Extra Parts, SOS, Razorpay |
| `/support` | Customer or professional | Customer Care tickets |
| `/messages` | Pro, Manager, Admin | Internal Communication Box (1-on-1, Checkpoint multi-select, Broadcast, Delete Chat) |
| `/notifications`, `/profile` | Signed-in user | Notifications and profile/KYC setup |
| `/manager/dashboard` (`/manager`) | District Manager | District-scoped operations dashboard |
| `/admin/dashboard` (`/admin`) | Admin | Super Admin dashboard |
| `/admin/professionals/new`, `/admin/professionals/:id`, `/admin/map`, `/admin/video`, `/admin/complaints`, `/admin/sos` | Admin or Manager | District-scoped onboarding, map, WebRTC interviews, complaints, and SOS Emergency Alerts |
| `/admin/categories`, `/admin/district-managers`, `/admin/payments`, `/admin/analytics`, `/admin/analytics/:metric` | Admin | Platform-wide categories, manager accounts, payments, analytics, and dedicated drill-down views |

Unknown client paths display a not-found message.

## API overview

All REST routes are mounted under `/api`. The API returns JSON; most protected routes accept the session cookie used by the browser or a bearer token through the shared authentication middleware. The route files define request validation, role checks, and response details.

| Base path | Main operations |
| --- | --- |
| `GET /api/health` | Health check |
| `/api/auth` | `POST /register`, `POST /login`, `POST /login/email-otp/verify`, `POST /login/otp/request`, `POST /login/otp/verify`, `POST /forgot-password`, `POST /reset-password`, `GET /me`, `POST /logout` |
| `/api/professionals` | `GET /me`, profile, Aadhaar, live photo, documents, submission, location, availability, and notification timings |
| `/api/admin` | District-scoped professional list/map/detail/add/Aadhaar/document-change/decisions, district customer list (`GET /customers`), SOS alerts (`GET /sos`, `PATCH /sos/:bookingId/resolve`); Super Admin-only remove/delete and District Manager CRUD |
| `/api/messages` | Allowed contacts, inbox, 1-on-1 / multi-recipient / broadcast send, and delete chat |
| `/api/support` | Customer & Professional Customer Care tickets |
| `/api/admin/analytics` | Admin analytics summary and drill-down (`GET /details?metric=...`) |
| `/api/categories` | List categories; admin create and update categories/commission |
| `/api/locations` | Customer nearby professional search (`GET /nearby`) |
| `/api/service-requests` | Customer create/list/detail/cancel; professional eligible request list |
| `/api/quotations` | Approved professionals submit quotations (`POST /`) |
| `/api/bookings` | Customer accepts quotation; customer/professional list, cancel, and professional-photo access; professional marks work ready |
| `/api/otp` | Generate or verify arrival/completion OTPs for a booking |
| `/api/payments` | Create order, verify payment, demo checkout fallback (`POST /demo-complete`), list own/admin payments, request refunds, and decide refund requests |
| `POST /api/payments/webhook` | Razorpay webhook with raw-body signature validation |
| `/api/payouts` | Professional own payouts; admin list and mark paid |
| `/api/referrals` | Customer referral status (`GET /mine`) |
| `/api/notifications` | List/read notifications and configure/remove push subscriptions |
| `/api/video-verification` | Professional request/status; admin session list, start, and record result |
| `/api/reviews` | Customer submit review; professional list own reviews; customer/admin view professional reviews |
| `/api/complaints` | Customer/professional create/list own complaints; admin list and update |

For exact endpoint parameters and authorization rules, see the corresponding `server/src/modules/*/*.routes.js` file. The video call media stream is peer-to-peer WebRTC in the browser; Socket.IO carries session authorization and signalling, not recorded video.

## Security and privacy

- Keep server `.env` files, JWT and fingerprint secrets, payment credentials, VAPID private keys, and production seed credentials private. The repository ignore rules exclude `.env` files while allowing `.env.example` templates.
- Use a unique production `JWT_SECRET` and a separate stable `AADHAAR_FINGERPRINT_SECRET`. Changing the fingerprint secret prevents matching previously stored Aadhaar fingerprints.
- The app hashes passwords, validates request bodies, sanitizes MongoDB query operators, sets Helmet headers, limits selected authentication/OTP requests, restricts credentialed CORS to `CLIENT_URL`, and checks browser mutation origins when a session cookie is used. Deploy behind HTTPS and configure the hosting proxy correctly.
- Aadhaar handling is a demo check: the app validates number format/checksum, stores the last four digits and a one-way HMAC fingerprint, and does not establish identity. Use only synthetic demo data. A real service requires an authorized verification process and legal/privacy review.
- Camera photos are stored as JPEG data in MongoDB for the prototype. Browser capture can be faked and is not liveness proof. A production system needs private object storage, access controls, retention rules, and a liveness provider if required.
- OTPs are stored as keyed hashes, expire, and are rate-limited. No SMS delivery provider is implemented. Do not enable production OTP echo for real users.
- Use Razorpay test credentials for demonstrations. Configure and verify webhook secrets; never trust client payment status alone. The app verifies payment signatures and webhook signatures server-side.
- Exact customer coordinates and address are withheld from professionals browsing requests; professional search results round coordinates. Validate privacy behavior against your deployment and data handling requirements before launch.

## Deployment guidance

This repository does not include a deployment manifest or a documented hosted deployment. A deployment should provide a Node.js 18+ runtime, MongoDB, a built static client host, HTTPS, and a process manager or managed application service.

1. Build the client with `npm run build` in `client`; the deployable static files are written to `client/dist/`.
2. Run `npm start` in `server` with production environment variables and network access to MongoDB.
3. Set `CLIENT_URL` to the exact HTTPS origin serving the client. Set `VITE_API_URL` at client build time to the public API base URL ending in `/api`.
4. Configure Razorpay test mode and webhook URL/secret before enabling payment testing. Configure a real SMS provider before enabling any production OTP delivery; this codebase currently has no such provider.
5. Set independent strong production secrets, restrict Google Maps browser keys by origin, use a stable VAPID key pair if push notifications are enabled, and restrict database and hosting access.
6. Use HTTPS for cookies and camera/microphone access. Confirm proxy and cookie behavior, CORS origins, database backups, logs, monitoring, and secrets management with the selected host.
7. Do not run the demo seed script in production. Seed an admin only with explicit production credentials and an intentional production database target.

Deployment is guidance only; no provider-specific configuration has been verified here.

## Scripts

### Client (`client/package.json`)

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server on port `5173`. |
| `npm run build` | Build static client assets into `dist/`. |
| `npm run preview` | Preview a previously built client locally. |
| `npm run lint` | Run ESLint across `client/src/`. |

### Server (`server/package.json`)

| Command | Description |
| --- | --- |
| `npm run dev` | Start the API with `node --watch src/server.js`. |
| `npm start` | Start the API with Node.js. |
| `npm run lint` | Run ESLint across `server/src/`. |
| `npm test` | Run automated Node integration, RBAC & Socket.IO tests (`node --test tests/*.test.js` — `7/7` passing). |
| `npm run seed:admin` | Create the configured administrator if absent. |
| `npm run seed:demo` | Create synthetic development categories, users, and professionals; disabled in production. |

## Contributing and team

Developed as a 5th-Semester B.E. (Computer Science & Engineering) Mini Project at **PES Institute of Technology and Management, Shivamogga** (VTU, Belagavi) under the guidance of **Ms. Suchitra H. L.**:

- **Sai Chinmay R** (`4PM24CS126`)
- **Siddalingesh Karadi** (`4PM24CS148`)
- **Tanmay** (`4PM24CS160`)
- **Vinutha S N** (`4PM24CS181`)

Contributions should follow the existing client/server separation and feature-module layout, keep credentials and real identity data out of commits, and verify both `client` (`npm run build`) and `server` (`npm test`) before pushing.

## Limitations and future work

The repository implements the Phase 1 workflows listed above, including `7/7` automated backend integration/RBAC/Socket.IO tests and `0`-error ESLint checks (`client` & `server`), while Phase 2 commercial integrations remain future work:

- Live **DigiLocker OAuth 2.0** e-KYC and mandatory **Police Clearance Certificate (PCC)** verification.
- Live **Razorpay** merchant settlement and **RazorpayX / IMPS** automated bank payouts (currently test mode + admin payout status ledger).
- **TRAI DLT-registered SMS** gateway (MSG91) for production SMS OTPs (currently email/demo fallback).
- Dedicated **cloud object storage (AWS S3 / Cloudinary)** for verification documents and photos.
- **Native Android/iOS apps** for background GPS route tracking and physical **District Skill Training Hubs** (hands-on skill assessment and branded uniforms).
