import { RateLimiterMemory } from 'rate-limiter-flexible';
import { RATE_LIMIT_CONFIG } from '../config/rateLimitConfig';
import { Request, Response, NextFunction } from 'express';

// 创建不同类型的限流器实例

// 全局限流器 (令牌桶)
const globalRateLimiter = new RateLimiterMemory({
  points: RATE_LIMIT_CONFIG.global.limit,
  duration: RATE_LIMIT_CONFIG.global.windowMs / 1000,
  blockDuration: 0
});

// 用户级限流 - 秒级 (令牌桶)
const userSecondLimiter = new RateLimiterMemory({
  points: RATE_LIMIT_CONFIG.user.second.limit,
  duration: RATE_LIMIT_CONFIG.user.second.windowMs / 1000
});

// 用户级限流 - 分钟级 (令牌桶)
const userMinuteLimiter = new RateLimiterMemory({
  points: RATE_LIMIT_CONFIG.user.minute.limit,
  duration: RATE_LIMIT_CONFIG.user.minute.windowMs / 1000
});

// 高频接口限流器 (令牌桶)
const highFreqLimiter = new RateLimiterMemory({
  points: RATE_LIMIT_CONFIG.highFrequency.limit,
  duration: RATE_LIMIT_CONFIG.highFrequency.windowMs / 1000
});

// 核心接口限流器 (漏桶算法模拟)
const coreLimiter = new RateLimiterMemory({
  points: RATE_LIMIT_CONFIG.core.limit,
  duration: RATE_LIMIT_CONFIG.core.windowMs / 1000,
  // 漏桶算法通过固定速率处理，rate-limiter-flexible的固定窗口可以模拟
});

// 管理员限流 - 秒级
const adminSecondLimiter = new RateLimiterMemory({
  points: RATE_LIMIT_CONFIG.admin.second.limit,
  duration: RATE_LIMIT_CONFIG.admin.second.windowMs / 1000
});

// 管理员限流 - 分钟级
const adminMinuteLimiter = new RateLimiterMemory({
  points: RATE_LIMIT_CONFIG.admin.minute.limit,
  duration: RATE_LIMIT_CONFIG.admin.minute.windowMs / 1000
});

// 批量操作限流器 (漏桶)
const batchLimiter = new RateLimiterMemory({
  points: RATE_LIMIT_CONFIG.batch.limit,
  duration: RATE_LIMIT_CONFIG.batch.windowMs / 1000
});

// 限流响应处理
const rateLimitHandler = (req: Request, res: Response, next: NextFunction, retryAfter: number) => {
  res.status(429).header('Retry-After', retryAfter.toString()).json({
    message: 'Too Many Requests',
    retryAfter: retryAfter
  });
};

// 全局限流中间件
export const globalRateLimit = async (req: Request, res: Response, next: NextFunction) => {
  try {
    await globalRateLimiter.consume(req.ip || 'unknown');
    next();
  } catch (error: any) {
    const retryAfter = Math.ceil(error.msBeforeNext / 1000);
    rateLimitHandler(req, res, next, retryAfter);
  }
};

// 用户级限流中间件
export const userRateLimit = async (req: Request, res: Response, next: NextFunction) => {
  if (!req.user?.id) {
    return next();
  }

  const userId = req.user.id;
  
  try {
    // 同时检查秒级和分钟级限流
    await Promise.all([
      userSecondLimiter.consume(`user:${userId}:second`),
      userMinuteLimiter.consume(`user:${userId}:minute`)
    ]);
    next();
  } catch (error: any) {
    const retryAfter = Math.ceil(error.msBeforeNext / 1000);
    rateLimitHandler(req, res, next, retryAfter);
  }
};

// 高频接口限流中间件
export const highFreqRateLimit = async (req: Request, res: Response, next: NextFunction) => {
  try {
    await highFreqLimiter.consume(`${req.path}`);
    next();
  } catch (error: any) {
    const retryAfter = Math.ceil(error.msBeforeNext / 1000);
    rateLimitHandler(req, res, next, retryAfter);
  }
};

// 核心接口限流中间件
export const coreRateLimit = async (req: Request, res: Response, next: NextFunction) => {
  try {
    await coreLimiter.consume(`${req.path}`);
    next();
  } catch (error: any) {
    const retryAfter = Math.ceil(error.msBeforeNext / 1000);
    rateLimitHandler(req, res, next, retryAfter);
  }
};

// 后台管理限流中间件
export const adminRateLimit = async (req: Request, res: Response, next: NextFunction) => {
  try {
    await Promise.all([
      adminSecondLimiter.consume(`admin:${req.ip}:second`),
      adminMinuteLimiter.consume(`admin:${req.ip}:minute`)
    ]);
    next();
  } catch (error: any) {
    const retryAfter = Math.ceil(error.msBeforeNext / 1000);
    rateLimitHandler(req, res, next, retryAfter);
  }
};

// 批量操作限流中间件
export const batchRateLimit = async (req: Request, res: Response, next: NextFunction) => {
  try {
    await batchLimiter.consume(`batch:${req.user?.id || req.ip}`);
    next();
  } catch (error: any) {
    const retryAfter = Math.ceil(error.msBeforeNext / 1000);
    rateLimitHandler(req, res, next, retryAfter);
  }
};