# RESTful API Specification

> Complete technical reference for GienPhim Backend HTTP endpoints, authentication headers, standardized response envelopes, and validation rules.

**Base URL:** `http://localhost:3000` (dev) / `https://api.gienphim.site` (prod)  
**Format:** `application/json` · **Auth:** Bearer JWT + `x-profile-token`

---

## 1. Response Standards & Headers

### Required Headers

| Header | Scope | Description |
| :--- | :--- | :--- |
| `Content-Type` | All JSON requests | `application/json` (use `multipart/form-data` for profile avatar uploads) |
| `Authorization` | Authenticated routes (`CheckLogin`) | `Bearer <accessToken>` |
| `x-profile-token` | Profile-scoped routes (`CheckProfile`) | JWT returned by `POST /api/profiles/:profileId/switch` |

### Standardized Envelopes

* **Single DTO (`resultDTO.success`)**:
  ```json
  {
    "success": true,
    "message": "Thao tác thành công.",
    "data": { }
  }
  ```
* **Paginated List (`resultList.success`)**:
  ```json
  {
    "success": true,
    "message": "Lấy danh sách thành công.",
    "data": [ ],
    "pagination": {
      "page": 1,
      "size": 20,
      "total": 42,
      "totalPages": 3
    }
  }
  ```
* **No-Data / Error (`resultNoData.success` / `resultNoData.fail`)**:
  ```json
  {
    "success": false,
    "message": "Mô tả lỗi cụ thể."
  }
  ```
* **Validation Error (HTTP 400)**:
  ```json
  {
    "success": false,
    "message": "Dữ liệu không hợp lệ",
    "errors": [
      { "field": "slug", "message": "Slug phim không được để trống" }
    ]
  }
  ```

---

## 2. Health Check

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Public | Returns `"API is running"` |

---

## 3. Authentication (`/api/auth`)

Rate-limited at `15 req / 15 min` per IP (except `/refresh-token` and `/logout`).

| Method | Endpoint | Auth | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/login` | Public | Login with `{ email, password }`; returns `{ accessToken, refreshToken }` |
| `POST` | `/api/auth/refresh-token` | Public | Rotate `{ refreshToken }` and issue a new `accessToken` |
| `POST` | `/api/auth/logout` | Public | Invalidate `{ refreshToken }` |
| `POST` | `/api/auth/revoke-token` | `CheckLogin` | Revoke a specific refresh token |
| `POST` | `/api/auth/send-activate-otp` | Public | Send activation OTP to `{ email }` |
| `POST` | `/api/auth/activate-account` | Public | Activate pending account with `{ email, otp }` |
| `POST` | `/api/auth/forgot-password` | Public | Send password-reset OTP to `{ email }` |
| `POST` | `/api/auth/verify-forgot-password` | Public | Verify forgot-password `{ email, otp }` |
| `POST` | `/api/auth/reset-password` | Public | Reset password with `{ email, otp, newPassword }` |

---

## 4. Users (`/api/users`)

| Method | Endpoint | Auth / Role | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/users/register` | Public | Register user `{ email, password }` (creates `PENDING` user + default profile) |
| `GET` | `/api/users` | `ADMIN` | List users with pagination |
| `PUT` | `/api/users/:userId/ban` | `ADMIN` | Ban user account |
| `PUT` | `/api/users/:userId/unban` | `ADMIN` | Unban user account |
| `PUT` | `/api/users/:userId/roles` | `ADMIN` | Update user role (`USER`, `MODERATOR`, `ADMIN`) |
| `DELETE` | `/api/users/:userId` | `ADMIN` | Soft-delete user |

---

## 5. Profiles (`/api/profiles`)

All profile endpoints require `CheckLogin`.

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/api/profiles` | List active profiles for the logged-in user |
| `POST` | `/api/profiles` | Create profile (`multipart/form-data`: `name`, optional `pin`, `avatarFile`) |
| `PUT` | `/api/profiles/:profileId` | Update profile name, PIN, or avatar (`avatarFile`) |
| `DELETE` | `/api/profiles/:profileId` | Soft-delete a profile |
| `POST` | `/api/profiles/:profileId/switch` | Verify optional `{ pin }` and return `{ profileToken, profile }` |
| `POST` | `/api/profiles/:profileId/reset-pin` | Reset profile PIN using account password verification |
| `PATCH` | `/api/profiles/:profileId/notification-settings` | Update `{ notifMuteDays, notifMutedForever }` |

---

## 6. Movies — Favorites & History (`/api/movies`)

Movies are uniquely identified by `(slug, source)` where `source` is `"kkphim"` (default) or `"ophim"`.

### Endpoints

| Method | Endpoint | Auth | Query / Body | Description |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/movies/favorites` | `CheckLogin` + `CheckProfile` | `?page=1&size=20&source=kkphim` | Paginated favorites for active profile (optionally filtered by `source`) |
| `POST` | `/api/movies/favorites` | `CheckLogin` + `CheckProfile` | `{ slug, source? }` | Save movie to favorites (verifies upstream if not in DB) |
| `GET` | `/api/movies/favorites/check/:slug` | `CheckLogin` + `CheckProfile` | `?source=kkphim` | Check favorite status for `(slug, source)` |
| `DELETE` | `/api/movies/favorites` | `CheckLogin` + `CheckProfile` | `{ favoriteId }` or `{ favoriteIds: [] }` | Delete one or multiple favorites |
| `GET` | `/api/movies/history` | `CheckLogin` + `CheckProfile` | `?page=1&size=20&source=kkphim` | Paginated watch history (optionally filtered by `source`) |
| `POST` | `/api/movies/history` | `CheckLogin` + `CheckProfile` | `{ slug, episode?, episodeSlug?, server?, timePos?, source? }` | Upsert watch progress for `(profileId, movieId)` |
| `DELETE` | `/api/movies/history` | `CheckLogin` + `CheckProfile` | `{ historyId }` / `{ historyIds: [] }` / `{ deleteAll: true, source? }` | Delete one, multiple, or all history items (scoped by `source` if provided) |
| `GET` | `/api/movies/:slug` | Public | `?source=kkphim` | Get or auto-register movie record by `(slug, source)` |

### Request & Response Examples

#### `POST /api/movies/history`
```json
{
  "slug": "duoc-su-tu-su-phan-3",
  "episode": "Tập 1",
  "episodeSlug": "tap-1",
  "server": 0,
  "timePos": 125,
  "source": "kkphim"
}
```
* `server`: Integer episode server index (`>= 0`, default `0`).
* `source`: `"kkphim"` | `"ophim"` (default `"kkphim"`).

#### `GET /api/movies/history?page=1&size=20&source=kkphim`
```json
{
  "success": true,
  "message": "Lấy lịch sử xem phim thành công.",
  "data": [
    {
      "id": "01a293e0-3c7b-7b13-958c-85b2e8906029",
      "historyId": "01a293e0-4100-7000-8000-000000000001",
      "slug": "duoc-su-tu-su-phan-3",
      "source": "kkphim",
      "name": "Dược Sư Tự Sự (Phần 3)",
      "origin_name": "The Apothecary Diaries",
      "thumb_url": "https://phimimg.com/uploads/movies/...",
      "timePos": 125,
      "updatedAt": "2026-12-20T14:34:36.028Z",
      "episode": {
        "name": "Tập 1",
        "slug": "tap-1",
        "server": 0
      }
    }
  ],
  "pagination": {
    "page": 1,
    "size": 20,
    "total": 1,
    "totalPages": 1
  }
}
```

#### `GET /api/movies/favorites/check/:slug?source=kkphim`
```json
{
  "success": true,
  "message": "Kiểm tra phim yêu thích thành công.",
  "data": {
    "isFavorited": true,
    "favoriteId": "01a293eb-91f6-703f-9dae-93f5d73dc49c"
  }
}
```

---

## 7. Announcements (`/api/announcements`)

| Method | Endpoint | Auth / Role | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/announcements/active` | Public | Fetch currently active & scheduled (`startAt` / `endAt`) announcements |
| `GET` | `/api/announcements` | `ADMIN` / `MODERATOR` | List announcements for management (supports soft-delete filter) |
| `GET` | `/api/announcements/:id` | `ADMIN` / `MODERATOR` | Get announcement details |
| `POST` | `/api/announcements` | `ADMIN` / `MODERATOR` | Create announcement (`SYSTEM` scope restricted to `ADMIN`) |
| `PUT` | `/api/announcements/:id` | `ADMIN` / `MODERATOR` | Update announcement fields |
| `PATCH` | `/api/announcements/:id/publish` | `ADMIN` / `MODERATOR` | Publish announcement (`isActive = true`) |
| `PATCH` | `/api/announcements/:id/unpublish` | `ADMIN` / `MODERATOR` | Unpublish announcement (`isActive = false`) |
| `DELETE` | `/api/announcements/:id` | `ADMIN` / `MODERATOR` | Soft-delete announcement (`isDeleted = true`) |
| `PATCH` | `/api/announcements/:id/restore` | `ADMIN` / `MODERATOR` | Restore soft-deleted announcement |
| `DELETE` | `/api/announcements/:id/force` | `ADMIN` | Permanently delete announcement |

---

## 8. Contact Support (`/api/contact`)

| Method | Endpoint | Auth / Role | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/contact` | `CheckLogin` | Create a support ticket (`{ name, email, subject, message }`) |
| `GET` | `/api/contact/my` | `CheckLogin` | List current user's tickets |
| `GET` | `/api/contact` | `ADMIN` / `MODERATOR` | List all support tickets |
| `GET` | `/api/contact/:ticketId` | Owner / `MODERATOR` / `ADMIN` | Get ticket details |
| `PATCH` | `/api/contact/:ticketId/status` | `ADMIN` / `MODERATOR` | Update ticket status (`OPEN`, `IN_PROGRESS`, `REPLIED`, `CLOSED`) |
| `POST` | `/api/contact/:ticketId/reply` | `ADMIN` / `MODERATOR` | Post moderator reply |
| `PATCH` | `/api/contact/:ticketId/close` | `ADMIN` / `MODERATOR` | Close ticket |
| `POST` | `/api/contact/:ticketId/user-reply` | Ticket Owner | Append user reply |
| `PATCH` | `/api/contact/:ticketId/user-close` | Ticket Owner | Close own ticket |

---

## 9. HTTP Status Codes

| Status | Meaning |
| :--- | :--- |
| `200` / `201` | Success / Resource created |
| `400` | Validation error or bad request (e.g. duplicate favorite) |
| `401` | Missing/expired `accessToken` or `x-profile-token` |
| `403` | Insufficient role or profile ownership mismatch |
| `404` | Resource or upstream movie slug not found |
| `429` | Rate limit exceeded (`15` auth / `50` write / `500` general per 15 min) |
| `500` | Unexpected server or database error |
