# Community Calendar

A modern web application for managing recurring Jewish community events based on the Hebrew calendar.

## Features

- **People management** — maintain a permanent database of people with tags; edit their events without leaving the expanded person
- **Hebrew calendar events** — Yahrzeits, Birthdays, and custom event types
- **Automatic date conversion** — Hebrew ↔ Gregorian conversion for any selected Hebrew year
- **Calendar views** — Monthly and weekly views filterable by tag and event type
- **Public calendar** — optional, read-only layers with administrator-defined names and descriptions
- **Spreadsheet-style import** — paste directly from Excel/Google Sheets
- **Export** — Google Calendar (.ics) and printable HTML
- **Yearly schedule generation** — automatically generate the full schedule for any Hebrew year
- **Extensible** — add new event types without database redesign

## Technology Stack

- **Next.js 16** (App Router) + TypeScript
- **SQLite** via Prisma ORM + `@prisma/adapter-better-sqlite3`
- **@hebcal/core** for Hebrew calendar calculations (including leap years, Adar I/II)
- **Tailwind CSS v4** for styling
- **NextAuth** for simple credentials-based authentication
- **Docker** support included

## Getting Started

### Prerequisites

- Node.js 20+
- npm

### Development Setup

```bash
# Install dependencies
npm install

# Set up database (applies migrations + seeds default data)
npm run db:setup

# Start development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) (or the configured port). Login goes through Pocket ID (OIDC).

The frontend and the API backend run in the same Next.js server and share one port. There is no separate backend server or backend port.

On Android, the browser can add the app to the home screen with its calendar icon. This does not enable offline use.

### Environment Variables

Create a `.env.local` file:

```env
PORT=3000
NEXTAUTH_SECRET=your-secret-key-here
NEXTAUTH_URL=http://localhost:3000

# Pocket ID (register redirect URI: ${NEXTAUTH_URL}/api/auth/callback/pocket-id)
OIDC_ISSUER=https://auth.binjomin.hu
OIDC_CLIENT_ID=
OIDC_CLIENT_SECRET=

# Google Calendar (redirect URI: ${NEXTAUTH_URL}/api/google/callback)
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
# 32 random bytes, base64: openssl rand -base64 32
GOOGLE_TOKEN_ENCRYPTION_KEY=
```

`PORT` defaults to `3000` and is read from `.env.local` (or `.env`) by both `npm run dev` and `npm run start`. An existing shell environment variable takes precedence. Set `NEXTAUTH_URL` to the actual public URL, including the port when it is exposed directly, and update the registered authentication and Google callback URLs accordingly.

### Google Client ID and Secret

1. Open the [Google Cloud Console](https://console.cloud.google.com/) and create a project (or pick an existing one).
2. **APIs & Services → Library**: enable **Google Calendar API**.
3. **APIs & Services → OAuth consent screen** (Google Auth platform): choose *External*, fill in the app name and emails, and add the scope `https://www.googleapis.com/auth/calendar`.
   - While the app is in *Testing* mode, add your Google accounts under *Test users*, and note that refresh tokens expire after 7 days. Click *Publish app* for permanent tokens (unverified apps show a warning screen, which is fine for personal use).
4. **APIs & Services → Credentials → Create credentials → OAuth client ID**: type *Web application*, and add this under *Authorized redirect URIs*:
   - `http://localhost:3000/api/google/callback` (development)
   - `https://your-domain/api/google/callback` (production, must match `NEXTAUTH_URL`)
5. Copy the generated **Client ID** and **Client secret** into `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.

### Production Deployment with PM2

PM2 keeps the production server running in the background and can bring it back after a reboot. Run these commands from the project directory on the VPS. Make sure `.env.local` contains the production environment variables before starting the app.

```bash
# Install PM2 globally
npm install --global pm2

# Build and start the production server
npm run build
pm2 start npm --name community-calendar -- run start

# Check status and view logs
pm2 status
pm2 logs community-calendar
```

Configure PM2 to start the saved process list after a reboot:

```bash
pm2 startup
```

Run the command printed by `pm2 startup`, then save the current process list:

```bash
pm2 save
```

After deploying code updates, rebuild and restart the app:

```bash
npm run db:setup
npm run build
pm2 restart community-calendar
```

`db:setup` applies pending migrations and preserves existing calendar data. Run it before starting a version with new schema changes.

Other useful commands:

```bash
pm2 stop community-calendar
pm2 delete community-calendar
```

### Docker Deployment

```bash
docker compose --env-file .env.local up -d
```

Compose needs `--env-file .env.local` to use `PORT` for the host-to-container port mapping; the app's `env_file` alone does not configure that mapping. The same port is used on the host and in the container. Omit `PORT` to use `3000`. If `PORT` is set in the shell, it takes precedence over the file. The Dockerfile's `EXPOSE 3000` is informational and does not limit the configurable runtime port.

The SQLite database is stored in `./prisma/dev.db` and is persisted via a Docker volume mount.

#### Rebuilding and disk space

Update the running app with:

```bash
docker compose --env-file .env.local up -d --build
```

Each rebuild leaves behind build cache (about 2 GB). It is safe to clear: it only costs a slower next build.

```bash
docker builder prune -f   # unused build cache only
docker image prune -f     # old untagged images from previous builds
```

These commands do not touch running containers, tagged images in use, volumes or `./prisma/dev.db`. Avoid `docker system prune --volumes`, which would delete the volumes of other projects.

## Data Model

### Person

- `displayName` (required)
- `hebrewName` (optional)
- `notes` (optional)
- `tags` — many-to-many, user-editable (e.g., NF, BJ, Gedolim)

### Event

- Belongs to one person
- `eventType` — Yahrzeit, Birthday, or any custom type
- `hebrewDay` + `hebrewMonth` — the primary recurring date stored in Hebrew calendar
- `remarks` (optional)

Events are resolved to Gregorian dates automatically for any selected Hebrew year. Adar II is handled correctly for leap years.

## Usage

### Adding People

Go to **People** → click **Add Person**. Fill in the name, optional Hebrew name, notes, and tags. Expand a person row to add events (Yahrzeits, Birthdays).

Use **Bulk actions** to select people individually or select everyone currently shown, add an existing tag, and/or change their events from one event type to another. Other tags and event types are left unchanged. The confirmation shows how many events match; no events are created for people without a matching event. Selection is cleared when filters change.

### Calendar View

Go to **Calendar**. The weekly view opens by default; use **Month** or **Week** to switch views and navigate between periods. On a phone, the weekly view offers a compact two-column layout and a vertical list. In the monthly grid, select a day to see its events; days with events have a dot. Filter by tag or event type. Export to Google Calendar (.ics) or print for the Hebrew year of the displayed period.

### Public Calendar

The home page opens the read-only calendar at `/public`, without signing in. Under **Settings → Public calendar layers**, save a public name and optional description for each of the BJ, Gedolim and NF tags to make that layer available. Initially no layers are enabled; clear and save a name to hide its layer again. Visitors can combine layers, and events belonging to multiple selected layers appear once. The internal tag names are not displayed publicly.

All existing and newly created or imported events are private by default. In **People**, edit an event and check **Public** to publish it; uncheck it to make it private again. In **Settings → Public calendar layers**, the bulk buttons publish or make private all existing events for people with that layer's tag. Future events remain private.

An event marked public appears in *every* enabled public layer matching its person's tags, not only the layer used for a bulk action. Adding another tag or enabling another layer can therefore expose an already-public event there as well. A public event with no matching enabled layer is not currently visible. The admin calendar and people list distinguish events visible to visitors from those that are not.

Public events are available to anyone, including names, event types, relationships and remarks shown on the calendar. People notes and administrative APIs remain private. If a linked tag is deleted, the layer is hidden until its original tag is restored and the layer is saved again.

### Import from Excel

Go to **Import**. Copy cells from Excel or Google Sheets and paste into the table. Columns map in order:

| Name | Hebrew Name | Notes | Tags | Event Type | Hebrew Date | Remarks |
|------|-------------|-------|------|------------|-------------|---------|

Hebrew date format: `7 Tishrei`, `15 Nisan`, `7 Adar II`, etc.

### Settings

Go to **Settings** to manage tags and event types, and to connect Google Calendar. The app keeps a local record of what has been sent to Google, so **Sync now** only sends new, changed and removed events. Use **Full resync** to re-send everything, e.g. after events were edited or deleted directly in Google.

## Scripts

```bash
npm run dev          # Start development server
npm run build        # Build for production
npm run start        # Start production server
npm run db:setup     # Apply migrations and seed default data
npm run db:seed      # Run seed only
npm run db:studio    # Open Prisma Studio (database GUI)
```

## Hebrew Calendar Notes

- Dates are stored as Hebrew day + month
- For events in **Adar** during a leap year, they are observed on **Adar I** (month 12) by default
- Events stored as **Adar II** (month 13) are observed on Adar (month 12) in non-leap years
- Supported months: Nisan, Iyyar, Sivan, Tamuz, Av, Elul, Tishrei, Cheshvan, Kislev, Tevet, Shvat, Adar, Adar II

## License

MIT
