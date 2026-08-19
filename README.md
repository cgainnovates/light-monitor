# LightCall

A registration + subscription-payment website for a GSM-based electricity
availability monitor. Users register a phone number and pay ₦200/month.
While subscribed, their number is on an "allow-list" that a GSM/Arduino
device (built separately) will use to decide whether to let an incoming
call ring through (light available) or reject it (no light).

This repo covers the **software side only**: registration, auth, Remita
payments, and a dashboard. The hardware/real-time device sync is stubbed
as a simple static API endpoint for now, per the current build stage.

---

## How the pieces fit together

```
light-monitor/
├── server.js                  # App entry point - wires everything together
├── package.json
├── .env.example                # Template for secrets (copy to .env, never commit .env)
├── .gitignore
│
├── config/
│   └── db.js                   # MongoDB connection
│
├── models/                     # Database schemas
│   ├── User.js                 # Account + subscription state + phone number
│   └── Payment.js              # Transaction log for every Remita attempt
│
├── controllers/                # Business logic
│   ├── authController.js       # register / login / logout
│   ├── paymentController.js    # initiate + verify Remita transactions
│   └── deviceController.js     # STATIC STUB - what the GSM device will call later
│
├── routes/                     # URL → controller mapping
│   ├── authRoutes.js
│   ├── paymentRoutes.js
│   ├── deviceRoutes.js
│   └── dashboardRoutes.js
│
├── middleware/
│   └── auth.js                 # JWT-based route protection
│
├── jobs/
│   └── expireSubscriptions.js  # Cron job - auto-deactivates expired numbers
│
├── utils/
│   ├── remita.js                # Remita hash generation + API calls
│   └── generateToken.js         # JWT signing
│
├── views/                       # Server-served HTML pages
│   ├── index.html
│   ├── register.html
│   ├── login.html
│   └── dashboard.html
│
└── public/                      # Static assets
    ├── css/style.css
    └── js/{register,login,dashboard}.js
```

**Why this structure (MVC-ish, but simple):** routes map a URL to a
controller function; controllers hold the logic; models define what gets
stored. This separation means when your hardware project is ready, you
mostly only touch `deviceController.js` and `deviceRoutes.js` — nothing
else needs to change.

---

## 1. Local setup

```bash
git clone <your-repo-url>
cd light-monitor
npm install
cp .env.example .env
```

Then edit `.env`:
- `MONGO_URI` — either run MongoDB locally, or (recommended, easier) create a
  free MongoDB Atlas cluster and paste its connection string
- `JWT_SECRET` — generate one with:
  ```bash
  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  ```
- `REMITA_*` — get these from your Remita merchant dashboard. Use the
  **sandbox/demo** credentials first (`remitademo.net`) before switching
  to live keys.

Run it:
```bash
npm run dev     # with nodemon, auto-restarts on file changes
# or
npm start
```

Visit `http://localhost:5000`.

---

## 2. What each core piece does, and why

**`models/User.js`**
Stores the account and, critically, `phoneNumber`, `isNumberActive`, and
`subscriptionEnd`. `isNumberActive` is a plain boolean specifically so the
future GSM device query stays fast and simple — no date math needed on
the device side, just "true or false, can this number ring."

**`models/Payment.js`**
Every payment attempt is logged, not just successful ones. This gives you
an audit trail — if Remita's confirmation email says a customer paid but
your DB shows "pending," you have the RRR to look it up.

**`utils/remita.js`**
Remita requires a SHA512 hash to prove requests come from your server (not
just anyone with your merchant ID). This file is the *only* place that
hash logic lives — keeping it centralized means if Remita changes their
hash formula, you update one file.

**`controllers/paymentController.js`**
Two-step flow:
1. `initiatePayment` — backend asks Remita for transaction details, gives
   the frontend just enough info to open the payment widget.
2. `verifyPayment` — after the widget reports success, the backend
   independently re-checks with Remita's servers. **This is the important
   security step.** The browser callback (`onSuccess`) can be faked by
   anyone opening dev tools; the server-to-server check cannot.

**`controllers/deviceController.js`** — the static stub
This is intentionally the simplest file in the project right now. It
exposes:
- `GET /api/device/check-number/:phoneNumber` → `{ allowed: true/false }`
- `GET /api/device/active-numbers` → full current allow-list

Your Arduino/GSM side (whether it's an ESP32 with SIM800L, or a
Raspberry Pi bridging a GSM module) can call either of these over plain
HTTP once it has network access. No websockets, no real-time push — just
a simple GET request. See "Next steps" below for how to evolve this.

**`middleware/auth.js`**
Protects `/dashboard` data and payment routes. Reads the JWT from an
`httpOnly` cookie, which JavaScript in the browser can't read — this
matters because it means an XSS bug elsewhere on your site can't be used
to steal login tokens.

**`jobs/expireSubscriptions.js`**
Without this, `isNumberActive` only gets recalculated when a user logs in
or opens the dashboard — but the GSM device doesn't "log in," it just
polls the API. A user could go inactive and stay marked `active` on the
device side indefinitely if they never revisit the site. This job runs
on a schedule (every 15 minutes, via `node-cron`) and sweeps the database
directly, flipping any user past their `subscriptionEnd` to
`isNumberActive: false` regardless of whether anyone logs in. It also
runs once immediately on server startup, so a restart doesn't leave
stale numbers active until the first scheduled tick.

---

## 3. Database: what gets created first

As you specified, phase one has exactly two collections:

| Collection | Purpose |
|---|---|
| `users` | name, email, phone number, hashed password, subscription dates |
| `payments` | one row per Remita transaction attempt, linked to a user |

Both are defined with Mongoose schemas (`models/`), which gives you
validation (e.g. rejecting a malformed phone number) before anything
touches the database.

---

## 4. GitHub workflow

```bash
git init
git add .
git commit -m "Initial commit: registration, auth, Remita payment, dashboard"
git branch -M main
git remote add origin <your-empty-github-repo-url>
git push -u origin main
```

**Before your first commit**, double check `.env` is NOT tracked:
```bash
git status   # .env should NOT appear in the list
```
If it does, your `.gitignore` isn't catching it — fix that before pushing,
since GitHub history is hard to fully scrub once secrets are pushed.

Suggested branch habit for a solo/small project:
- `main` — always deployable
- `dev` — where you build features
- Merge `dev` → `main` when a feature works end-to-end

For deployment secrets (Render, Railway, Heroku, etc.), set the same
variables from `.env` in that platform's environment variables panel —
never commit a real `.env`.

---

## 5. Recommended simpler alternatives

A few places where a lighter option might suit a first version better:

- **Database:** MongoDB Atlas free tier over self-hosting Mongo — zero
  server maintenance, generous free tier for a project this size.
- **Hosting:** Render or Railway free/hobby tier — simpler than a VPS,
  auto-deploys from GitHub on push.
- **Payment alternative to consider:** if Remita's onboarding/KYC proves
  slow, Paystack and Flutterwave both support ₦200-level transactions,
  have well-documented Node SDKs, and are commonly faster to get sandbox
  keys for. Worth having as a backup if Remita approval stalls your
  timeline — the `paymentController.js` structure here would port over
  with mostly the same shape (initiate → verify server-side).
- **SMS/USSD instead of GSM allow-list (optional future idea):** if the
  call-based approach ever hits carrier issues (some networks block or
  delay silent/rejected calls oddly), a USSD short-code check is a
  possible fallback, though it's a bigger infrastructure lift — not
  necessary now, just worth knowing it exists.

---

## 6. Next steps (in rough order)

1. **Get Remita sandbox keys working end-to-end** — register, initiate
   payment, confirm `payments` collection shows `successful`, confirm
   `users.isNumberActive` flips to `true`.
2. **Secure the device routes** before connecting real hardware — right
   now `/api/device/*` is open with no auth. Add a simple API key check
   (a shared secret the device sends in a header) so it's not public.
3. **Build the GSM bridge** — likely an ESP32/Arduino + SIM800L that
   either (a) polls `/api/device/active-numbers` periodically and keeps a
   local list, or (b) calls `/api/device/check-number/:number` when it
   sees an incoming call, using the caller ID.
4. **Move to live Remita credentials** once sandbox flow is solid.
