# System Design & Architecture

> Architectural overview of GienPhim Backend: layered request pipeline, dual-token & profile-token security model, multi-source movie verification, and error handling.

---

## 1. Layered Request Pipeline

Each HTTP request flows through a predictable Express 5 middleware pipeline:

1. **Transport & Security (`app.js`)**:
   * Dynamic CORS allowlist (`CLIENT_URL`, `localhost:5173`, `127.0.0.1:5173`) with `credentials: true`.
   * Tiered `express-rate-limit` guards (`authLimiter`, `actionLimiter`, `generalLimiter`).
   * JSON/URL-encoded body parsing & cookie parsing.
2. **Routing & Guards (`routes/*.route.js`)**:
   * `CheckLogin`: Verifies `Authorization: Bearer <accessToken>` and loads `req.user`.
   * `CheckProfile`: Verifies `x-profile-token` and confirms `profile.userId === req.user.id`.
   * Role guards (`ADMIN`, `MODERATOR`) for administrative endpoints.
3. **Validation (`utils/validators/*.validator.js`)**:
   * `express-validator` chains + `validateResult` middleware returning HTTP `400` on invalid input.
4. **Controllers (`controllers/*.controller.js`)**:
   * Pure business logic, Prisma ORM transactions/queries, and external integrations (KKPhim/OPhim, Cloudinary, Nodemailer).
5. **Centralized Error Handler (`app.js` + `utils/errors/api-error.js`)**:
   * Normalizes thrown `ApiError` instances and unexpected exceptions into `{ success: false, message }`.

---

## 2. Dual-Token Auth & Profile Switch Flow

```mermaid
sequenceDiagram
    actor User
    participant FE as React Frontend
    participant Auth as /api/auth & /api/profiles
    participant DB as MySQL (Prisma)

    User->>FE: Login (email, password)
    FE->>Auth: POST /api/auth/login
    Auth->>DB: Verify bcrypt hash & ACTIVE status
    Auth-->>FE: { accessToken, refreshToken }

    User->>FE: Select Profile (optional PIN)
    FE->>Auth: POST /api/profiles/:id/switch (Bearer accessToken)
    Auth->>DB: Verify ownership & plain-text PIN
    Auth-->>FE: { profileToken, profile }

    FE->>Auth: GET /api/movies/history?source=kkphim
    Note over FE,Auth: Headers: Authorization + x-profile-token
    Auth->>DB: Query History scoped by profileId & movie.source
    Auth-->>FE: Paginated history items
```

---

## 3. Multi-Source Movie Verification & Snapshot Flow

When a user favorites or watches a movie that does not yet exist in the `Movie` table for `(slug, source)`:

```mermaid
sequenceDiagram
    participant FE as React Frontend
    participant Ctrl as MovieController
    participant DB as MySQL (Movie)
    participant API as KKPhim / OPhim API

    FE->>Ctrl: POST /api/movies/history { slug, source, server, timePos }
    Ctrl->>DB: findUnique({ slug_source: { slug, source } })
    alt Movie not in DB
        Ctrl->>API: GET movie detail by source (phimapi.com / ophim1.com)
        API-->>Ctrl: { slug, name, origin_name, thumb_url }
        Ctrl->>DB: create Movie (slug, source, snapshot fields)
    end
    Ctrl->>DB: upsert History (profileId, movieId, episode, server, timePos)
    Ctrl-->>FE: 200 OK { history }
```

### Why Snapshots & Source Scoping Matter
* **Provider Resilience**: If an upstream source (e.g., OPhim) goes down, previously saved `name`, `originName`, and `thumbUrl` allow the UI to display what the user watched without blocking on 404s.
* **Zero Slug Collisions**: Separating `(slug, source)` prevents a slug on KKPhim from overwriting or colliding with an OPhim record that has different episode numbering or servers.

---

## 4. Security & Rate Limiting

| Protection | Implementation |
| :--- | :--- |
| **Brute-Force Auth** | `authLimiter`: max `15` requests / `15 min` on `/api/auth/*` (excluding `/refresh-token` and `/logout`) |
| **Write Throttling** | `actionLimiter`: max `50` non-GET requests / `15 min` on `/api/*` |
| **Read Throttling** | `generalLimiter`: max `500` requests / `15 min` on `/api/*` |
| **Password Hashing** | `bcrypt` with per-record salt (account passwords; profile PINs are stored as plain text) |
| **Profile Ownership** | All `History` and `Favorite` deletes filter by both `id` and `profileId` |
