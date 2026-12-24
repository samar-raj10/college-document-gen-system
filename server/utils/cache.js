const { Redis } = require("@upstash/redis");

const CACHE_TTL_SECONDS = 30;
const SESSION_TTL_SECONDS = 10 * 60;

let redisClient;
let redisInitializationFailed = false;
let warnedAboutPartialConfiguration = false;

const getRedisClient = () => {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!url || !token) {
    if ((url || token) && !warnedAboutPartialConfiguration) {
      console.warn(
        "Redis caching is disabled: set both UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN.",
      );
      warnedAboutPartialConfiguration = true;
    }
    return null;
  }

  if (!redisClient && !redisInitializationFailed) {
    try {
      redisClient = new Redis({ url, token });
    } catch (error) {
      redisInitializationFailed = true;
      console.error("Redis cache initialization failed:", error.message);
    }
  }

  return redisClient || null;
};

const initializeCache = async () => {
  const redis = getRedisClient();
  if (!redis) {
    return;
  }

  try {
    const result = await redis.ping();
    console.log("Upstash Redis connected:", result);
  } catch (error) {
    console.error("Upstash Redis connection check failed:", error.message);
  }
};

const getOrSetCache = async (key, ttlSeconds, loadValue) => {
  const redis = getRedisClient();
  if (!redis) {
    return loadValue();
  }

  try {
    const cachedValue = await redis.get(key);
    if (cachedValue !== null && cachedValue !== undefined) {
      return cachedValue;
    }
  } catch (error) {
    console.error("Redis cache read failed:", error.message);
  }

  const value = await loadValue();

  if (value !== null && value !== undefined) {
    try {
      await redis.set(key, value, { ex: ttlSeconds });
    } catch (error) {
      console.error("Redis cache write failed:", error.message);
    }
  }

  return value;
};

const invalidateCacheKeys = async (...keys) => {
  if (!keys.length) {
    return;
  }

  const redis = getRedisClient();
  if (!redis) {
    return;
  }

  try {
    await redis.del(...keys);
  } catch (error) {
    console.error("Redis cache invalidation failed:", error.message);
  }
};

const createSession = async (userId) => {
  const redis = getRedisClient();
  if (!redis) {
    return null;
  }

  try {
    await redis.set(`session:activity:${userId}`, "active", {
      ex: SESSION_TTL_SECONDS,
    });
    return true;
  } catch (error) {
    console.error("Redis session creation failed:", error.message);
    return null;
  }
};

const touchSession = async (userId) => {
  const redis = getRedisClient();
  if (!redis) {
    return null;
  }

  const key = `session:activity:${userId}`;
  try {
    const active = await redis.get(key);
    if (active === null || active === undefined) {
      return false;
    }
    await redis.set(key, "active", { ex: SESSION_TTL_SECONDS });
    return true;
  } catch (error) {
    console.error("Redis session activity update failed:", error.message);
    return null;
  }
};

const deleteSession = async (userId) => {
  const redis = getRedisClient();
  if (!redis) {
    return null;
  }

  try {
    await redis.del(`session:activity:${userId}`);
    return true;
  } catch (error) {
    console.error("Redis session deletion failed:", error.message);
    return null;
  }
};

module.exports = {
  CACHE_TTL_SECONDS,
  SESSION_TTL_SECONDS,
  getOrSetCache,
  initializeCache,
  invalidateCacheKeys,
  createSession,
  touchSession,
  deleteSession,
};
