# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased] - feature/multi-source-kkphim-and-docs

### Added
- **Multi-Source Movie Support (`schema.prisma`, `movie.controller.js`, `movie.route.js`, `movie.validator.js`)**:
  - Added `source` column (`@default("ophim")`) to `Movie`, replaced single `slug @unique` with composite `@@unique([slug, source])`, and indexed `source`.
  - Added provider-aware upstream movie verification for `kkphim` (`https://phimapi.com/v1/api/phim/{slug}` with classic `/phim/{slug}` fallback) and `ophim` (`https://ophim1.com/v1/api/phim/{slug}`).
  - Added nullable snapshot columns (`name`, `originName`, `thumbUrl`) on `Movie` and SQL migrations (`20261220213000_add_movie_source`, `20261220224000_add_movie_snapshot_fields`) so saved/watched items retain display metadata even if an external source goes offline.
  - Added `source` query/body filtering across `GET /api/movies/favorites`, `GET /api/movies/history`, and `DELETE /api/movies/history` (`deleteAll`).
- **Documentation Hub (`README.md`, `CHANGELOG.md`, `docs/*`)**:
  - Restructured documentation into `docs/API_SPECIFICATION.md`, `docs/DATABASE.md`, `docs/SYSTEM_DESIGN.md`, and `docs/DEPLOYMENT_GUIDE.md`.

### Changed
- **Favorites Check Response (`movie.controller.js`)**: `checkFavorite` now consistently returns `{ isFavorited: false, favoriteId: null }` when a movie is not yet persisted.
- **Removed Legacy Doc**: Replaced `docs/API_DOCUMENTATION.md` with the structured `docs/API_SPECIFICATION.md`.

### Fixed
- **Episode Server Index Parsing (`movie.controller.js`, `movie.validator.js`)**: Validated `server` as a non-negative integer and guarded `Number.isInteger(Number(server))` to prevent `NaN` Prisma errors when `server` is `0` or omitted.

## [1.2.1] - 2026-06-17

### Added
- **Database UUID v7 & Indexing**: Integrated `uuidv7` primary keys and optimized indexes across `Profile`, `Movie`, `History`, `Favorite`, `ContactTicket`, and `Announcement`.
- **Announcement System & Profile Notification Settings**: Added scheduled `Announcement` CRUD with `publish`/`unpublish`, soft delete, `restore`, `force` delete, and `PATCH /api/profiles/:profileId/notification-settings`.

## [1.1.0] - 2026-05-02

### Added
- Initial GienPhim Backend REST API with Express 5, Prisma ORM, dual-token JWT auth, OTP activation/recovery, multi-profile management, OPhim movie tracking, and contact support tickets.
