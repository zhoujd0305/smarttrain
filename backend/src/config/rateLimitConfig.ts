export interface RateLimitConfig {
  windowMs: number;
  limit: number;
  keyGenerator?: (req: any) => string;
  handler?: (req: any, res: any, next: any) => void;
}

export const RATE_LIMIT_CONFIG = {
  // 全局限流：600 QPS (预留20%冗余)
  global: {
    windowMs: 1000,
    limit: 600,
    algorithm: 'token-bucket'
  },
  // 用户级限流：25次/秒；1200次/分钟
  user: {
    second: {
      windowMs: 1000,
      limit: 25,
      algorithm: 'token-bucket'
    },
    minute: {
      windowMs: 60 * 1000,
      limit: 1200,
      algorithm: 'token-bucket'
    }
  },
  // 高频接口限流：80 QPS/接口
  highFrequency: {
    windowMs: 1000,
    limit: 80,
    algorithm: 'token-bucket'
  },
  // 核心接口限流：50 QPS/接口
  core: {
    windowMs: 1000,
    limit: 50,
    algorithm: 'leaky-bucket'
  },
  // 后台管理限流：8次/秒；500次/分钟
  admin: {
    second: {
      windowMs: 1000,
      limit: 8,
      algorithm: 'token-bucket'
    },
    minute: {
      windowMs: 60 * 1000,
      limit: 500,
      algorithm: 'token-bucket'
    }
  },
  // 批量操作限流：5次/分钟
  batch: {
    windowMs: 60 * 1000,
    limit: 5,
    algorithm: 'leaky-bucket'
  }
}