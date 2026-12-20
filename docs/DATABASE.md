# Database Schema & Persistence Architecture

> Technical reference for the MySQL 8.0+ relational schema, Prisma ORM 5.22 models, multi-source movie constraints, and migration workflow.

---

## 1. Storage Architecture Overview

GienPhim Backend persists all application state in **MySQL** using **Prisma ORM (`5.22.0`)** with the native `binary` query engine and time-sortable **UUID v7** primary keys (`utils/uuid.util.js`).

Key design decisions:
* **User → Profile Isolation**: Watch history and favorites are attached to `Profile` rather than `User`, allowing multiple family profiles under one account.
* **Multi-Source Movie Key (`@@unique([slug, source])`)**: Because OPhim and KKPhim maintain independent catalogs and slugs, `Movie` is keyed by `(slug, source)` instead of `slug` alone.
* **Metadata Snapshots**: `Movie` stores nullable `name`, `originName`, and `thumbUrl` snapshots at save time so user history/favorites remain readable if an external provider goes offline.

---

## 2. Entity-Relationship Diagram (ERD)

```mermaid
erDiagram
    User ||--o{ Profile : "owns"
    User ||--o{ RefreshToken : "authenticates"
    User ||--o{ ContactTicket : "submits"
    User ||--o{ Announcement : "creates / updates"
    Profile ||--o{ History : "watches"
    Profile ||--o{ Favorite : "saves"
    Movie ||--o{ History : "tracked in"
    Movie ||--o{ Favorite : "saved in"

    User {
        string id PK "UUID v7"
        string email UK
        string password "bcrypt hash"
        enum role "USER | MODERATOR | ADMIN"
        enum status "PENDING | ACTIVE | BANNED"
        boolean isDeleted
        datetime createdAt
        datetime updatedAt
    }

    Profile {
        string id PK "UUID v7"
        string userId FK
        string name
        string avatar
        string pin "nullable plain-text PIN"
        boolean isDeleted
        int notifMuteDays "default 1"
        boolean notifMutedForever "default false"
        datetime createdAt
        datetime updatedAt
    }

    Movie {
        string id PK "UUID v7"
        string slug "UK with source"
        string source "ophim | kkphim"
        string name "nullable snapshot"
        string originName "nullable snapshot"
        string thumbUrl "nullable snapshot"
        datetime createdAt
        datetime updatedAt
    }

    History {
        string id PK "UUID v7"
        string profileId FK "UK with movieId"
        string movieId FK "UK with profileId"
        string episode
        string episodeSlug
        int server "0-based server index"
        int timePos "seconds"
        datetime createdAt
        datetime updatedAt
    }

    Favorite {
        string id PK "UUID v7"
        string profileId FK "UK with movieId"
        string movieId FK "UK with profileId"
        datetime createdAt
    }

    RefreshToken {
        string id PK "UUID v7"
        string token UK
        string userId FK
        datetime expiryDate
        datetime createdAt
    }

    ContactTicket {
        string id PK "UUID v7"
        string userId FK
        string name
        string email
        string subject
        text message
        enum status "OPEN | IN_PROGRESS | REPLIED | CLOSED"
        text reply
        string repliedById
        datetime repliedAt
        datetime createdAt
        datetime updatedAt
    }

    Announcement {
        string id PK "UUID v7"
        string title
        string badge
        text text
        string link
        enum type "INFO | WARNING | DANGER | SUCCESS"
        enum display "BAR | BOX"
        enum scope "SYSTEM | CONTENT | MARKETING"
        boolean isActive
        boolean isDeleted
        datetime deletedAt
        datetime startAt
        datetime endAt
        string createdById FK
        string updatedById FK
        datetime createdAt
        datetime updatedAt
    }
```

---

## 3. Indexing & Constraint Strategy

| Table | Constraint / Index | Purpose |
| :--- | :--- | :--- |
| `User` | `email @unique` | Fast login & duplicate-registration check |
| `Profile` | `@@index([userId, isDeleted])` | Fast active profile listing per user |
| `Movie` | `@@unique([slug, source])` | Prevents collisions between OPhim and KKPhim slugs |
| `Movie` | `@@index([source])` | Fast source-scoped joins from `History` and `Favorite` |
| `History` | `@@unique([profileId, movieId])` | Enables atomic `upsert` when updating watch progress |
| `History` | `@@index([profileId, updatedAt])` | Fast descending "Continue Watching" pagination |
| `Favorite` | `@@unique([profileId, movieId])` | Enforces one favorite per `(profile, movie)` |
| `Favorite` | `@@index([profileId, createdAt])` | Fast descending saved-list pagination |
| `Announcement` | `@@index([isActive, startAt, endAt])` | Optimizes `GET /api/announcements/active` window queries |

---

## 4. Migration Workflow

All schema changes are tracked in `prisma/migrations/`:
1. `20260502145420_init` — Initial schema (`User`, `Profile`, `Movie`, `History`, `Favorite`, `RefreshToken`, `ContactTicket`, `Announcement`).
2. `20261220213000_add_movie_source` — Replaces `Movie_slug_key` with `Movie.source` (`DEFAULT 'ophim'`), `Movie_slug_source_key`, and `Movie_source_idx`.
3. `20261220224000_add_movie_snapshot_fields` — Adds nullable `name`, `originName`, `thumbUrl` columns to `Movie`.

```bash
# Regenerate Prisma Client after pulling schema changes
npx prisma generate

# Apply pending migrations in production
npx prisma migrate deploy
```
