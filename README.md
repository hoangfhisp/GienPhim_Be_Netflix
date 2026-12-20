<div align="center">

# GienPhim Backend — Movie Streaming Platform API

> Scalable Node.js / Express RESTful API powering multi-profile streaming, multi-source movie aggregation (KKPhim & OPhim), watch history & favorites persistence, RBAC support tickets, and scheduled announcements.

[![Node.js](https://img.shields.io/badge/Node.js-18%20|%2020%2B-339933?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org/)
[![Express](https://img.shields.io/badge/Express-5.2.1-000000?style=flat-square&logo=express&logoColor=white)](https://expressjs.com/)
[![Prisma](https://img.shields.io/badge/Prisma-5.22.0-2D3748?style=flat-square&logo=prisma&logoColor=white)](https://www.prisma.io/)
[![MySQL](https://img.shields.io/badge/MySQL-8.0%2B-00758F?style=flat-square&logo=mysql&logoColor=white)](https://www.mysql.com/)
[![JWT](https://img.shields.io/badge/Auth-Dual%20JWT%20%2B%20OTP-F59E0B?style=flat-square)](https://jwt.io/)
[![Cloudinary](https://img.shields.io/badge/Media-Cloudinary-3448C5?style=flat-square&logo=cloudinary&logoColor=white)](https://cloudinary.com/)

[System Overview](#1-system-overview) · [Core Capabilities](#2-core-capabilities) · [Architecture](#3-high-level-architecture) · [Tech Stack](#4-tech-stack) · [Quickstart](#5-quickstart-guide) · [Documentation Hub](#6-documentation-hub)

</div>

---

## 1. System Overview

**GienPhim Backend** (`GienPhim_Be_Netflix`) is the RESTful API server for the GienPhim streaming platform. It manages account authentication, multi-profile isolation (with optional PIN lock and notification mute windows), cross-provider movie persistence (**KKPhim** & **OPhim**), real-time announcements, and user support tickets.

Because external movie metadata providers can become unavailable or differ in slugs, the backend decouples each movie record by `(slug, source)` and stores lightweight metadata snapshots (`name`, `originName`, `thumbUrl`) directly in MySQL so user watch history and favorites remain intact even if an upstream provider goes offline.

---

## 2. Core Capabilities

* **Dual-Token Authentication & RBAC**: Access + Refresh token rotation with DB-backed revocation, email OTP account activation & password recovery, and role guards (`USER`, `MODERATOR`, `ADMIN`).
* **Multi-Profile Sub-Accounts**: Netflix-style per-user profiles with Cloudinary avatar uploads, optional bcrypt-hashed PIN protection, `x-profile-token` scoping, and per-profile announcement mute preferences.
* **Multi-Source Movie Persistence (KKPhim & OPhim)**:
  * Composite `(slug, source)` uniqueness on `Movie` so KKPhim and OPhim catalogs never collide.
  * Server-side upstream verification against `https://phimapi.com` (`kkphim`) and `https://ophim1.com` (`ophim`).
  * Automatic metadata snapshot storage (`name`, `originName`, `thumbUrl`) and source-scoped history/favorites queries.
* **Scheduled Announcements**: Public active marquee/popup announcements (`BAR` / `BOX`) with `startAt`/`endAt` scheduling, scope permissions (`SYSTEM`, `CONTENT`, `MARKETING`), and soft-delete/restore lifecycle.
* **Support Ticket System**: Full ticket lifecycle (`OPEN`, `IN_PROGRESS`, `REPLIED`, `CLOSED`) with moderator replies and user follow-ups.
* **Tiered Rate Limiting & CORS**: Separate `express-rate-limit` windows for auth (`15 req / 15m`), write actions (`50 req / 15m`), and general reads (`500 req / 15m`).

---

## 3. High-Level Architecture

```mermaid
flowchart LR
    Client["GienPhim React UI"] -->|REST + JWT + x-profile-token| Express["Express 5 API (app.js)"]
    Express --> RateLimit["Rate Limiter & CORS"]
    RateLimit --> Routes["Routes (/api/*)"]
    Routes --> Validators["express-validator & authHandler"]
    Validators --> Controllers["Controllers"]
    Controllers --> Prisma["Prisma ORM (UUID v7)"]
    Prisma --> MySQL[("MySQL 8.0+")]
    Controllers -->|Verify & Snapshot| Providers["KKPhim / OPhim APIs"]
    Controllers -->|Avatars| Cloudinary["Cloudinary CDN"]
    Controllers -->|OTP Emails| SMTP["Nodemailer SMTP"]
```

---

## 4. Tech Stack

| Layer | Technology | Version | Purpose |
| :--- | :--- | :--- | :--- |
| **Runtime** | Node.js | 18.x+ | JavaScript server runtime |
| **Web Framework** | Express | 5.2.1 | Routing, middleware, error handling |
| **ORM & Migrations** | Prisma | 5.22.0 | Schema management, binary query engine |
| **Database** | MySQL | 8.0+ | Relational persistence (`UUID v7` PKs) |
| **Security** | `jsonwebtoken`, `bcrypt`, `express-rate-limit` | 9.0.3 / 6.0.0 / 8.5.1 | Dual-JWT auth, hashing, brute-force protection |
| **Validation** | `express-validator` | 7.3.2 | Request payload & param validation |
| **Media & Email** | `cloudinary`, `multer`, `nodemailer` | 2.9.0 / 2.1.1 / 8.0.4 | Avatar storage & transactional OTP emails |
| **Realtime** | `socket.io` | 4.8.3 | WebSocket transport support |

---

## 5. Quickstart Guide

### Prerequisites

* **Node.js** `18.x+` and **npm**
* **MySQL** `8.0+`
* **Cloudinary** & **SMTP** credentials (for avatar uploads and OTP emails)

### Installation & Local Run

```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables (.env / .env.development)
# Set DATABASE_URL, JWT_SECRET, JWT_REFRESH_SECRET, PROFILE_SECRET, CLIENT_URL, SMTP_*, CLOUDINARY_*

# 3. Generate Prisma Client & apply database migrations
npx prisma generate
npx prisma migrate deploy

# 4. Start development server (nodemon)
npm run dev
```

For environment variable details and MySQL/Prisma troubleshooting, see [docs/DEPLOYMENT_GUIDE.md](docs/DEPLOYMENT_GUIDE.md).

---

## 6. Documentation Hub

| Document | Scope |
| :--- | :--- |
| **[API Specification](docs/API_SPECIFICATION.md)** | Complete REST endpoint reference, auth headers, response envelopes, and error codes |
| **[Database Schema](docs/DATABASE.md)** | MySQL persistence architecture, full Mermaid ERD, indexes, and migration workflow |
| **[System Design](docs/SYSTEM_DESIGN.md)** | Layered architecture, dual-token & multi-source sequence diagrams, RBAC & security |
| **[Deployment Guide](docs/DEPLOYMENT_GUIDE.md)** | Environment configuration, local/production setup, and Prisma/MySQL troubleshooting |
| **[Changelog](CHANGELOG.md)** | Chronological release notes and feature/fix history |
