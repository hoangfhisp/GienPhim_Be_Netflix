# Deployment & Operations Guide

> Environment configuration, local setup, production deployment, and troubleshooting for GienPhim Backend.

---

## 1. Environment Variables

The server loads `.env.development` (when `NODE_ENV=development`) or `.env.production` (when `NODE_ENV=production`), configured in `config/env.config.js` and `bin/www`.

| Variable | Required | Description |
| :--- | :--- | :--- |
| `NODE_ENV` | Yes | `development` or `production` |
| `PORT` | Yes | HTTP listen port (e.g. `3000` dev, `8080` prod) |
| `DATABASE_URL` | Yes | MySQL connection string: `mysql://USER:PASS@HOST:3306/DB_NAME` |
| `CLIENT_URL` | Yes | Allowed CORS origin for the React frontend (e.g. `http://localhost:5173`) |
| `JWT_SECRET` | Yes | Secret for signing `accessToken` |
| `JWT_REFRESH_SECRET` | Yes | Secret for signing `refreshToken` |
| `PROFILE_SECRET` | Yes | Secret for signing `x-profile-token` |
| `SMTP_HOST` / `SMTP_PORT` | Yes | SMTP server for OTP emails |
| `SMTP_USER` / `SMTP_PASS` | Yes | SMTP credentials |
| `CLOUDINARY_CLOUD_NAME` | Yes | Cloudinary cloud name for profile avatars |
| `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` | Yes | Cloudinary API credentials |

---

## 2. Local Development Setup

```bash
# 1. Install packages
npm install

# 2. Generate Prisma Client
npx prisma generate

# 3. Apply database migrations
npx prisma migrate deploy

# 4. Run development server with nodemon
npm run dev
```

---

## 3. Production Deployment

```bash
# 1. Install production dependencies
npm ci --omit=dev

# 2. Generate Prisma Client & run pending migrations
npx prisma generate
npx prisma migrate deploy

# 3. Start production server
npm run prod
```

### Production Checklist
* Run behind a reverse proxy (Nginx / Cloudflare) with HTTPS terminated at the edge.
* Set `CLIENT_URL` to your exact frontend origin (e.g., `https://gienphim.site`) so CORS allows credentialed requests.
* Use a process manager such as **PM2** (`pm2 start bin/www --name gienphim-api --env production`).

---

## 4. Troubleshooting

### `EPERM: operation not permitted, rename ... query-engine-windows.exe`
* **Cause**: On Windows, `npx prisma generate` cannot overwrite `query-engine-windows.exe` while `npm run dev` / `node ./bin/www` is actively running.
* **Fix**: Stop the running Node/nodemon server (`Ctrl + C`), run `npx prisma generate`, then restart `npm run dev`.

### `Error querying the database: Unknown authentication plugin 'sha256_password'`
* **Cause**: Prisma 5's `migrate` CLI engine may fail to connect to MySQL instances configured with `sha256_password` / `caching_sha2_password` even when Prisma Client (`mysql` driver) works at runtime.
* **Fix**:
  1. Switch the MySQL user plugin to `mysql_native_password` (if supported), **or**
  2. Apply the SQL scripts under `prisma/migrations/*/migration.sql` directly via MySQL client / Node Prisma `$executeRawUnsafe`, then run `npx prisma generate`.
