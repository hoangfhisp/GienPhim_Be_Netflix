const prisma = require("../config/prisma");
const ApiError = require("../utils/errors/api-error");
const axios = require("axios");
const { generateId } = require("../utils/uuid.util");

const VALID_SOURCES = ["ophim", "kkphim"];
const PROVIDER_REQUEST_TIMEOUT_MS = 5000;
const SNAPSHOT_REFRESH_TIMEOUT_MS = 2000;

const normalizeSource = (source) =>
  VALID_SOURCES.includes(source) ? source : "kkphim";

function hasMissingSnapshot(movie) {
  return !movie.name || !movie.originName || !movie.thumbUrl;
}

function withTimeout(promise, ms) {
  let timer;
  const timeoutPromise = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error("Provider refresh timed out")), ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timer));
}

async function refreshMissingSnapshots(movie) {
  if (!movie || !hasMissingSnapshot(movie)) {
    return movie;
  }

  try {
    const item = await withTimeout(
      fetchMovieFromProvider(movie.slug, movie.source, SNAPSHOT_REFRESH_TIMEOUT_MS),
      SNAPSHOT_REFRESH_TIMEOUT_MS
    );
    const nextName = movie.name || item.name || null;
    const nextOriginName = movie.originName || item.originName || null;
    const nextThumbUrl = movie.thumbUrl || item.thumbUrl || null;

    if (
      nextName !== movie.name ||
      nextOriginName !== movie.originName ||
      nextThumbUrl !== movie.thumbUrl
    ) {
      return await prisma.movie.update({
        where: { id: movie.id },
        data: {
          name: nextName,
          originName: nextOriginName,
          thumbUrl: nextThumbUrl,
        },
      });
    }
  } catch (_) {
    // Best-effort refresh: keep existing row if upstream provider is unavailable or slow
  }

  return movie;
}

async function fetchMovieFromProvider(slug, source, timeout = PROVIDER_REQUEST_TIMEOUT_MS) {
  if (source === "kkphim") {
    try {
      const response = await axios.get(`https://phimapi.com/v1/api/phim/${slug}`, { timeout });
      const item = response.data?.data?.item;
      if (item?.slug) {
        return {
          slug: item.slug,
          name: item.name || null,
          originName: item.origin_name || null,
          thumbUrl: item.thumb_url || item.poster_url || null,
        };
      }
    } catch (_) {
      // Fallback to classic KKPhim endpoint
    }
    const classicRes = await axios.get(`https://phimapi.com/phim/${slug}`, { timeout });
    const classicMovie = classicRes.data?.movie;
    if (classicRes.data?.status && classicMovie?.slug) {
      return {
        slug: classicMovie.slug,
        name: classicMovie.name || null,
        originName: classicMovie.origin_name || null,
        thumbUrl: classicMovie.thumb_url || classicMovie.poster_url || null,
      };
    }
    throw ApiError.notFound("Không tìm thấy phim trên hệ thống KKPhim.");
  }

  const response = await axios.get(`https://ophim1.com/v1/api/phim/${slug}`, { timeout });
  const data = response.data;
  const item = data?.data?.item || data?.movie;
  if (data?.status === false || !item?.slug) {
    throw ApiError.notFound("Không tìm thấy phim trên hệ thống OPhim.");
  }
  return {
    slug: item.slug,
    name: item.name || null,
    originName: item.origin_name || null,
    thumbUrl: item.thumb_url || item.poster_url || null,
  };
}

const MovieController = {
  checkAndSaveMovie: async function (slug, source = "kkphim") {
    const src = normalizeSource(source);

    // Check if it already exists in DB for this source
    let movie = await prisma.movie.findUnique({
      where: { slug_source: { slug, source: src } }
    });

    if (movie) {
      return await refreshMissingSnapshots(movie);
    }

    // Fetch from API to check existence
    try {
      const item = await fetchMovieFromProvider(slug, src);

      movie = await prisma.movie.create({
        data: {
          id: generateId(),
          slug: item.slug || slug,
          source: src,
          name: item.name || null,
          originName: item.originName || null,
          thumbUrl: item.thumbUrl || null,
        }
      });

      return movie;
    } catch (error) {
      if (error.status) throw error;
      throw ApiError.internal(`Lỗi khi kiểm tra phim từ API ${src}: ` + error.message);
    }
  },

  getMovie: async function (slug, source = "kkphim") {
    const src = normalizeSource(source);
    const movie = await prisma.movie.findUnique({
      where: { slug_source: { slug, source: src } }
    });
    if (!movie) {
      return await this.checkAndSaveMovie(slug, src);
    }

    return await refreshMissingSnapshots(movie);
  },

  getFavorites: async function (profileId, page = 1, size = 20, source) {
    const skip = (page - 1) * size;
    const where = { profileId };
    if (VALID_SOURCES.includes(source)) {
      where.movie = { source };
    }

    const [favorites, total] = await Promise.all([
      prisma.favorite.findMany({
        where,
        skip,
        take: size,
        orderBy: { createdAt: 'desc' },
        include: {
          movie: {
            select: {
              id: true,
              slug: true,
              source: true,
              name: true,
              originName: true,
              thumbUrl: true
            }
          }
        }
      }),
      prisma.favorite.count({ where })
    ]);

    return {
      data: favorites.map(f => ({
        id: f.id,
        favoriteId: f.id,
        movieId: f.movie.id,
        slug: f.movie.slug,
        source: f.movie.source,
        name: f.movie.name || null,
        origin_name: f.movie.originName || null,
        thumb_url: f.movie.thumbUrl || null,
        createdAt: f.createdAt
      })),
      pagination: {
        page,
        size,
        total,
        totalPages: Math.ceil(total / size)
      }
    };
  },

  saveFavorite: async function (profileId, slug, source = "kkphim") {
    const src = normalizeSource(source);
    let movie = await prisma.movie.findUnique({
      where: { slug_source: { slug, source: src } }
    });
    if (!movie) {
      movie = await this.checkAndSaveMovie(slug, src);
    } else {
      movie = await refreshMissingSnapshots(movie);
    }

    // Check if already in favorites
    const existing = await prisma.favorite.findUnique({
      where: {
        profileId_movieId: {
          profileId: profileId,
          movieId: movie.id
        }
      }
    });

    if (existing) {
      throw ApiError.badRequest("Phim này đã có trong danh sách yêu thích.");
    }

    const favorite = await prisma.favorite.create({
      data: {
        id: generateId(),
        profileId: profileId,
        movieId: movie.id
      }
    });

    return favorite;
  },

  checkFavorite: async function (profileId, slug, source = "kkphim") {
    const src = normalizeSource(source);
    const movie = await prisma.movie.findUnique({
      where: { slug_source: { slug, source: src } }
    });
    if (!movie) {
      return {
        isFavorited: false,
        favoriteId: null
      };
    }

    const existing = await prisma.favorite.findUnique({
      where: {
        profileId_movieId: {
          profileId: profileId,
          movieId: movie.id
        }
      }
    });

    return {
      isFavorited: !!existing,
      favoriteId: existing ? existing.id : null
    };
  },

  deleteFavorite: async function (profileId, favoriteId) {
    return await prisma.favorite.deleteMany({
      where: {
        id: favoriteId,
        profileId: profileId // Ensures profile owns the favorite
      }
    });
  },

  deleteMultipleFavorites: async function (profileId, favoriteIds) {
    return await prisma.favorite.deleteMany({
      where: {
        id: { in: favoriteIds },
        profileId: profileId
      }
    });
  },

  saveHistory: async function (profileId, slug, episode, episodeSlug, server, timePos, source = "kkphim") {
    const src = normalizeSource(source);
    let movie = await prisma.movie.findUnique({
      where: { slug_source: { slug, source: src } }
    });
    if (!movie) {
      movie = await this.checkAndSaveMovie(slug, src);
    } else {
      movie = await refreshMissingSnapshots(movie);
    }

    const tPos = (timePos !== undefined && timePos !== null && !Number.isNaN(Number(timePos)))
      ? parseInt(timePos, 10)
      : 0;
    const serverIdx = (server !== undefined && server !== null && Number.isInteger(Number(server)))
      ? Number(server)
      : 0;

    const history = await prisma.history.upsert({
      where: {
        profileId_movieId: {
          profileId: profileId,
          movieId: movie.id
        }
      },
      update: {
        episode: episode,
        episodeSlug: episodeSlug,
        server: serverIdx,
        timePos: tPos,
        updatedAt: new Date()
      },
      create: {
        id: generateId(),
        profileId: profileId,
        movieId: movie.id,
        episode: episode,
        episodeSlug: episodeSlug,
        server: serverIdx,
        timePos: tPos
      }
    });

    return history;
  },

  getHistory: async function (profileId, page = 1, size = 20, source) {
    const skip = (page - 1) * size;
    const where = { profileId };
    if (VALID_SOURCES.includes(source)) {
      where.movie = { source };
    }

    const [histories, total] = await Promise.all([
      prisma.history.findMany({
        where,
        skip,
        take: size,
        include: {
          movie: {
            select: {
              id: true,
              slug: true,
              source: true,
              name: true,
              originName: true,
              thumbUrl: true
            }
          }
        },
        orderBy: { updatedAt: 'desc' }
      }),
      prisma.history.count({ where })
    ]);

    return {
      data: histories.map(h => ({
        id: h.movie.id,
        historyId: h.id,
        slug: h.movie.slug,
        source: h.movie.source,
        name: h.movie.name || null,
        origin_name: h.movie.originName || null,
        thumb_url: h.movie.thumbUrl || null,
        timePos: h.timePos,
        updatedAt: h.updatedAt,
        episode: {
          name: h.episode,
          slug: h.episodeSlug,
          server: h.server ?? 0
        }
      })),
      pagination: {
        page,
        size,
        total,
        totalPages: Math.ceil(total / size)
      }
    };
  },

  deleteHistoryItem: async function (profileId, historyId) {
    return await prisma.history.deleteMany({
      where: {
        id: historyId,
        profileId: profileId // Ensures profile owns the history
      }
    });
  },

  deleteMultipleHistories: async function (profileId, historyIds) {
    return await prisma.history.deleteMany({
      where: {
        id: { in: historyIds },
        profileId: profileId
      }
    });
  },

  deleteAllHistory: async function (profileId, source) {
    const where = { profileId };
    if (source !== undefined) {
      if (!VALID_SOURCES.includes(source)) {
        throw ApiError.badRequest("Nguồn phim không hợp lệ (chỉ chấp nhận 'ophim' hoặc 'kkphim').");
      }
      where.movie = { source };
    }
    return await prisma.history.deleteMany({ where });
  }
};

module.exports = MovieController;
