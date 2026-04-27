import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import User from '../models/User';

export interface AuthRequest extends Request {
  user?: any;
}

export const authenticateJWT = (req: AuthRequest, res: Response, next: NextFunction) => {
  console.log('=== authenticateJWT called ===');
  const authHeader = req.headers.authorization;
  console.log('authHeader:', authHeader ? 'Bearer [REDACTED]' : 'undefined');

  if (authHeader) {
    const token = authHeader.split(' ')[1];
    console.log('token:', token ? '[REDACTED]' : 'undefined');

    jwt.verify(token, process.env.JWT_SECRET || 'your_jwt_secret_key', (err, user) => {
      if (err) {
        console.error('JWT verification error:', err.message);
        return res.status(403).json({ message: 'Invalid or expired token' });
      }

      console.log('JWT verification successful, user:', user);
      req.user = user;
      next();
    });
  } else {
    console.log('No authHeader found');
    // Reject unauthenticated users from accessing protected resources
    return res.status(401).json({ message: 'Authentication token is required' });
  }
};

// 角色验证中间件
export const authorizeRole = (roles: string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    console.log('=== authorizeRole called ===');
    console.log('Required roles:', roles);
    console.log('User from token:', req.user);
    console.log('User role:', req.user?.role);
    console.log('Role match:', req.user?.role ? roles.includes(req.user.role) : false);

    if (!req.user || !roles.includes(req.user.role)) {
      console.log('Authorization failed: User role does not match required roles');
      return res.status(403).json({ message: 'Insufficient permissions' });
    }
    console.log('Authorization successful');
    next();
  };
};

// 检查用户冻结状态中间件
export const checkUserFrozen = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    if (!req.user?.id) {
      return res.status(401).json({ message: 'Authentication token is required' });
    }

    const user = await User.findByPk(req.user.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    if (user.isFrozen) {
      console.log('User account is frozen:', user.email);
      return res.status(403).json({ message: '您的培训系统账号已被冻结，无法进入培训系统，如需使用请联系系统管理员。' });
    }

    next();
  } catch (error) {
    console.error('Error checking user frozen status:', error);
    return res.status(500).json({ message: 'Internal server error' });
  }
};