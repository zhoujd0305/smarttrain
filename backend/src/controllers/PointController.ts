import { Request, Response } from 'express';
import PointService from '../services/PointService';
import ImageProcessingService from '../services/ImageProcessingService';
import { PointGood, PointOrder, User, PointLog } from '../models';
import { logDataModification } from '../utils/systemLog';

class PointController {
  /**
   * 获取用户积分余额
   */
  async getPointBalance(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      if (!userId) {
        res.status(401).json({ success: false, error: '未授权' });
        return;
      }

      const balance = await PointService.getUserPointBalance(userId);
      res.json({ success: true, data: { balance } });
    } catch (error) {
      res.status(500).json({ success: false, error: (error as Error).message });
    }
  }

  /**
   * 获取用户积分流水记录
   */
  async getPointLogs(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      if (!userId) {
        res.status(401).json({ success: false, error: '未授权' });
        return;
      }

      const limit = parseInt(req.query.limit as string) || 20;
      const offset = parseInt(req.query.offset as string) || 0;

      const logs = await PointService.getUserPointLogs(userId, limit, offset);
      res.json({ success: true, data: { logs } });
    } catch (error) {
      res.status(500).json({ success: false, error: (error as Error).message });
    }
  }

  /**
   * 获取商品列表（支持分页）
   */
  async getGoods(req: Request, res: Response): Promise<void> {
    try {
      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 6;
      const offset = (page - 1) * limit;

      const { count, rows: goods } = await PointGood.findAndCountAll({
        where: { status: 'ON_SHELF', isDeleted: false },
        order: [['createdAt', 'DESC']],
        limit,
        offset
      });

      res.json({
        success: true,
        data: {
          goods,
          pagination: {
            page,
            limit,
            total: count,
            totalPages: Math.ceil(count / limit)
          }
        }
      });
    } catch (error) {
      res.status(500).json({ success: false, error: (error as Error).message });
    }
  }

  /**
   * 兑换商品
   */
  async redeemGood(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      if (!userId) {
        res.status(401).json({ success: false, error: '未授权' });
        return;
      }

      const { goodId } = req.body;
      if (!goodId) {
        res.status(400).json({ success: false, error: '商品ID不能为空' });
        return;
      }

      const result = await PointService.redeemGood(userId, goodId);
      if (result.success) {
        await logDataModification(
          req,
          'POINT_ORDER_CREATE',
          'POINT_ORDER',
          result.orderId?.toString() || 'unknown',
          `兑换商品`,
          {
            newValue: {
              orderId: result.orderId,
              userId,
              goodId,
              balance: result.balance
            },
          }
        );

        res.json({ success: true, data: { orderId: result.orderId, balance: result.balance } });
      } else {
        res.status(400).json({ success: false, error: result.error });
      }
    } catch (error) {
      res.status(500).json({ success: false, error: (error as Error).message });
    }
  }

  /**
   * 获取用户兑换订单
   */
  async getOrders(req: Request, res: Response): Promise<void> {
    try {
      const userId = req.user?.id;
      if (!userId) {
        res.status(401).json({ success: false, error: '未授权' });
        return;
      }

      const orders = await PointOrder.findAll({
        where: { userId },
        order: [['createdAt', 'DESC']]
      });
      res.json({ success: true, data: { orders } });
    } catch (error) {
      res.status(500).json({ success: false, error: (error as Error).message });
    }
  }

  // 管理员功能

  /**
   * 管理员：创建商品
   */
  async createGood(req: Request, res: Response): Promise<void> {
    try {
      // 检查管理员权限
      if (req.user?.role !== 'ADMIN' && req.user?.role !== 'ENTERPRISE_ADMIN') {
        res.status(403).json({ success: false, error: '权限不足' });
        return;
      }

      const { name, imageUrl, cost, stock, status, description } = req.body;
      
      const good = await PointGood.create({
        name,
        imageUrl,
        cost,
        stock,
        status,
        description
      });

      await logDataModification(
        req,
        'POINT_GOOD_CREATE',
        'POINT_GOOD',
        good.id.toString(),
        good.name,
        {
          newValue: good.toJSON(),
        }
      );

      res.json({ success: true, data: { good } });
    } catch (error) {
      res.status(500).json({ success: false, error: (error as Error).message });
    }
  }

  /**
   * 管理员：更新商品
   */
  async updateGood(req: Request, res: Response): Promise<void> {
    try {
      // 检查管理员权限
      if (req.user?.role !== 'ADMIN' && req.user?.role !== 'ENTERPRISE_ADMIN') {
        res.status(403).json({ success: false, error: '权限不足' });
        return;
      }

      const { id } = req.params;
      const { name, imageUrl, cost, stock, status, description } = req.body;
      
      const good = await PointGood.findOne({
        where: { id: Number(id), isDeleted: false }
      });
      if (!good) {
        res.status(404).json({ success: false, error: '商品不存在' });
        return;
      }

      const oldValue = good.toJSON();

      await good.update({
        name,
        imageUrl,
        cost,
        stock,
        status,
        description
      });

      await logDataModification(
        req,
        'POINT_GOOD_UPDATE',
        'POINT_GOOD',
        good.id.toString(),
        good.name,
        {
          oldValue,
          newValue: good.toJSON(),
        }
      );

      res.json({ success: true, data: { good } });
    } catch (error) {
      res.status(500).json({ success: false, error: (error as Error).message });
    }
  }

  /**
   * 管理员：删除商品（软删除）
   */
  async deleteGood(req: Request, res: Response): Promise<void> {
    try {
      // 检查管理员权限
      if (req.user?.role !== 'ADMIN' && req.user?.role !== 'ENTERPRISE_ADMIN') {
        res.status(403).json({ success: false, error: '权限不足' });
        return;
      }

      const { id } = req.params;
      const good = await PointGood.findOne({
        where: { id: Number(id), isDeleted: false }
      });
      if (!good) {
        res.status(404).json({ success: false, error: '商品不存在' });
        return;
      }

      const oldValue = good.toJSON();

      // 软删除：标记为已删除而不是真正删除
      await good.update({
        isDeleted: true,
        deletedAt: new Date(),
      });

      await logDataModification(
        req,
        'POINT_GOOD_DELETE',
        'POINT_GOOD',
        good.id.toString(),
        oldValue.name,
        {
          oldValue,
        }
      );

      res.json({ success: true, message: '商品已删除' });
    } catch (error) {
      res.status(500).json({ success: false, error: (error as Error).message });
    }
  }

  /**
   * 管理员：获取所有商品（包括上架和下架）
   */
  async getAllGoods(req: Request, res: Response): Promise<void> {
    try {
      // 检查管理员权限
      if (req.user?.role !== 'ADMIN' && req.user?.role !== 'ENTERPRISE_ADMIN') {
        res.status(403).json({ success: false, error: '权限不足' });
        return;
      }

      const goods = await PointGood.findAll({
        where: { isDeleted: false },
        order: [['createdAt', 'DESC']]
      });
      res.json({ success: true, data: { goods } });
    } catch (error) {
      res.status(500).json({ success: false, error: (error as Error).message });
    }
  }

  /**
   * 管理员：获取所有兑换订单
   */
  async getAllOrders(req: Request, res: Response): Promise<void> {
    try {
      // 检查管理员权限
      if (req.user?.role !== 'ADMIN' && req.user?.role !== 'ENTERPRISE_ADMIN') {
        res.status(403).json({ success: false, error: '权限不足' });
        return;
      }

      const orders = await PointOrder.findAll({
        where: { isDeleted: false },
        order: [['createdAt', 'DESC']],
        include: [
          {
            model: User,
            as: 'user',
            attributes: ['id', 'name', 'department']
          },
          {
            model: PointGood,
            as: 'good',
            attributes: ['id', 'name', 'imageUrl']
          }
        ]
      });
      res.json({ success: true, data: { orders } });
    } catch (error) {
      res.status(500).json({ success: false, error: (error as Error).message });
    }
  }

  /**
   * 管理员：完成订单（核销）
   */
  async completeOrder(req: Request, res: Response): Promise<void> {
    try {
      // 检查管理员权限
      if (req.user?.role !== 'ADMIN' && req.user?.role !== 'ENTERPRISE_ADMIN') {
        res.status(403).json({ success: false, error: '权限不足' });
        return;
      }

      const { orderId } = req.params;
      const result = await PointService.completeOrder(orderId);

      if (result.success) {
        await logDataModification(
          req,
          'POINT_ORDER_PROCESS',
          'POINT_ORDER',
          orderId,
          `完成订单核销`,
          {
            newValue: {
              orderId,
              status: 'COMPLETED',
              processedAt: new Date()
            },
          }
        );

        res.json({ success: true, message: '订单已完成' });
      } else {
        res.status(400).json({ success: false, error: result.error });
      }
    } catch (error) {
      res.status(500).json({ success: false, error: (error as Error).message });
    }
  }

  /**
   * 管理员：删除兑换订单
   */
  async deleteOrder(req: Request, res: Response): Promise<void> {
    try {
      // 检查管理员权限
      if (req.user?.role !== 'ADMIN' && req.user?.role !== 'ENTERPRISE_ADMIN') {
        res.status(403).json({ success: false, error: '权限不足' });
        return;
      }

      const { orderId } = req.params;
      const order = await PointOrder.findByPk(orderId);
      
      if (!order) {
        res.status(404).json({ success: false, error: '订单不存在' });
        return;
      }

      const oldValue = order.toJSON();

      // 软删除：标记为已删除而不是真正删除
      await order.update({
        isDeleted: true,
        deletedAt: new Date(),
      });

      await logDataModification(
        req,
        'POINT_ORDER_DELETE',
        'POINT_ORDER',
        orderId,
        `删除兑换订单`,
        {
          oldValue,
        }
      );

      res.json({ success: true, message: '订单已删除' });
    } catch (error) {
      res.status(500).json({ success: false, error: (error as Error).message });
    }
  }

  /**
   * 管理员：手动调整用户积分
   */
  async adjustPoints(req: Request, res: Response): Promise<void> {
    try {
      // 检查管理员权限
      if (req.user?.role !== 'ADMIN' && req.user?.role !== 'ENTERPRISE_ADMIN') {
        res.status(403).json({ success: false, error: '权限不足' });
        return;
      }

      const { userId, points, reason } = req.body;
      
      // 验证用户是否存在
      const user = await User.findByPk(userId);
      if (!user) {
        res.status(404).json({ success: false, error: '用户不存在' });
        return;
      }
      
      const result = await PointService.adminAdjustPoints(userId, points, reason);

      if (result.success) {
        const userName = user.name || user.username || '未知用户';
        await logDataModification(
          req,
          'POINT_ADJUST',
          'USER',
          userId,
          `${userName} (调整积分: ${points > 0 ? '+' : ''}${points})`,
          {
            newValue: {
              userId,
              username: userName,
              points,
              reason,
              balance: result.balance
            },
          }
        );

        res.json({ success: true, data: { balance: result.balance } });
      } else {
        res.status(400).json({ success: false, error: result.error });
      }
    } catch (error) {
      res.status(500).json({ success: false, error: (error as Error).message });
    }
  }

  /**
   * 管理员：获取积分干预记录
   */
  async getInterventionLogs(req: Request, res: Response): Promise<void> {
    try {
      // 检查管理员权限
      if (req.user?.role !== 'ADMIN' && req.user?.role !== 'ENTERPRISE_ADMIN') {
        res.status(403).json({ success: false, error: '权限不足' });
        return;
      }

      // 获取最近的积分干预记录（SYSTEM类型的积分变动），包含用户信息
      const logs = await PointLog.findAll({
        where: {
          sourceType: 'SYSTEM'
        },
        order: [['createdAt', 'DESC']],
        limit: 20,
        include: [
          {
            model: User,
            as: 'user',
            attributes: ['id', 'name', 'department']
          }
        ]
      });

      // 格式化日志数据
      const formattedLogs = logs.map(log => ({
        id: log.id,
        userId: log.userId,
        points: log.type === 'EARN' ? log.amount : -log.amount,
        remark: log.description,
        createdAt: log.createdAt,
        user: (log as any).user
      }));

      res.json({ success: true, data: { logs: formattedLogs } });
    } catch (error) {
      res.status(500).json({ success: false, error: (error as Error).message });
    }
  }

  /**
   * 管理员：获取所有用户积分情况
   */
  async getAllUserPoints(req: Request, res: Response): Promise<void> {
    try {
      // 检查管理员权限
      if (req.user?.role !== 'ADMIN' && req.user?.role !== 'ENTERPRISE_ADMIN') {
        res.status(403).json({ success: false, error: '权限不足' });
        return;
      }

      // 获取所有用户及其积分
      const users = await User.findAll({
        attributes: ['id', 'name', 'department', 'pointBalance', 'avatar'],
        order: [['point_balance', 'DESC']]
      });

      // 格式化返回数据
      const formattedUsers = users.map(user => ({
        id: user.id,
        name: user.name,
        department: user.department,
        points: user.pointBalance,
        avatar: user.avatar
      }));

      res.json({ success: true, data: { users: formattedUsers } });
    } catch (error) {
      res.status(500).json({ success: false, error: (error as Error).message });
    }
  }

  /**
   * 上传商品图片
   */
  async uploadGoodImage(req: Request, res: Response): Promise<void> {
    try {
      // 检查管理员权限
      if (req.user?.role !== 'ADMIN' && req.user?.role !== 'ENTERPRISE_ADMIN') {
        res.status(403).json({ success: false, error: '权限不足' });
        return;
      }

      if (!req.file) {
        res.status(400).json({ success: false, error: '请选择要上传的图片' });
        return;
      }

      // 验证图片
      const validation = ImageProcessingService.validateImage(req.file);
      if (!validation.valid) {
        res.status(400).json({ success: false, error: validation.error });
        return;
      }

      // 处理图片（压缩、生成缩略图等）
      const processedImage = await ImageProcessingService.processImage(req.file);

      res.json({
        success: true,
        data: {
          imageUrl: processedImage.original,
          thumbnailUrl: processedImage.thumbnail,
          previewUrl: processedImage.preview,
          filename: processedImage.filename
        }
      });
    } catch (error) {
      res.status(500).json({ success: false, error: (error as Error).message });
    }
  }

  /**
   * 批量上传商品图片
   */
  async uploadGoodImages(req: Request, res: Response): Promise<void> {
    try {
      // 检查管理员权限
      if (req.user?.role !== 'ADMIN' && req.user?.role !== 'ENTERPRISE_ADMIN') {
        res.status(403).json({ success: false, error: '权限不足' });
        return;
      }

      if (!req.files || !Array.isArray(req.files)) {
        res.status(400).json({ success: false, error: '请选择要上传的图片' });
        return;
      }

      // 处理所有图片
      const processedImages = [];
      for (const file of req.files) {
        const validation = ImageProcessingService.validateImage(file);
        if (!validation.valid) {
          res.status(400).json({ success: false, error: `文件 ${file.originalname}: ${validation.error}` });
          return;
        }

        const processedImage = await ImageProcessingService.processImage(file);
        processedImages.push(processedImage);
      }

      res.json({
        success: true,
        data: {
          images: processedImages.map(img => ({
            imageUrl: img.original,
            thumbnailUrl: img.thumbnail,
            previewUrl: img.preview,
            filename: img.filename
          }))
        }
      });
    } catch (error) {
      res.status(500).json({ success: false, error: (error as Error).message });
    }
  }

  /**
   * 清理未使用的商品图片
   */
  async cleanupUnusedImages(req: Request, res: Response): Promise<void> {
    try {
      // 检查管理员权限
      if (req.user?.role !== 'ADMIN' && req.user?.role !== 'ENTERPRISE_ADMIN') {
        res.status(403).json({ success: false, error: '权限不足' });
        return;
      }

      // 获取所有商品的图片URL
      const goods = await PointGood.findAll({
        where: { isDeleted: false },
        attributes: ['imageUrl']
      });
      const usedImageUrls = goods.map(g => g.imageUrl).filter(Boolean);

      // 清理未使用的图片
      const result = await ImageProcessingService.cleanupUnusedImages(usedImageUrls);

      res.json({
        success: true,
        data: {
          deleted: result.deleted,
          errors: result.errors
        }
      });
    } catch (error) {
      res.status(500).json({ success: false, error: (error as Error).message });
    }
  }

  /**
   * 获取所有积分配置（公开接口，所有用户可查看）
   */
  async getPointConfigs(req: Request, res: Response): Promise<void> {
    try {
      const configs = await PointService.getAllConfigs();
      res.json({ success: true, data: { configs } });
    } catch (error) {
      res.status(500).json({ success: false, error: (error as Error).message });
    }
  }

  /**
   * 更新积分配置
   */
  async updatePointConfig(req: Request, res: Response): Promise<void> {
    try {
      if (req.user?.role !== 'ADMIN' && req.user?.role !== 'ENTERPRISE_ADMIN') {
        res.status(403).json({ success: false, error: '权限不足' });
        return;
      }

      const { configType, configValue } = req.body;

      if (!configType || configValue === undefined) {
        res.status(400).json({ success: false, error: '缺少必要参数' });
        return;
      }

      if (typeof configValue !== 'number' || configValue < 0) {
        res.status(400).json({ success: false, error: '积分值必须为非负数字' });
        return;
      }

      const result = await PointService.updateConfig(configType, configValue);

      if (result.success) {
        res.json({ success: true, message: '配置更新成功' });
      } else {
        res.status(400).json({ success: false, error: result.error });
      }
    } catch (error) {
      res.status(500).json({ success: false, error: (error as Error).message });
    }
  }

  /**
   * 管理员：获取积分自动发放记录
   */
  async getAutoPointLogs(req: Request, res: Response): Promise<void> {
    try {
      // 检查管理员权限
      if (req.user?.role !== 'ADMIN' && req.user?.role !== 'ENTERPRISE_ADMIN') {
        res.status(403).json({ success: false, error: '权限不足' });
        return;
      }

      const page = parseInt(req.query.page as string) || 1;
      const limit = parseInt(req.query.limit as string) || 10;
      const search = req.query.search as string || '';
      const offset = (page - 1) * limit;

      // 构建查询条件 - 自动发放类型：COURSE, EXAM, COMMUNITY
      const whereClause: any = {
        sourceType: ['COURSE', 'EXAM', 'COMMUNITY'],
        type: 'EARN'
      };

      // 如果有搜索关键词，先搜索用户
      let userIds: string[] = [];
      if (search) {
        const users = await User.findAll({
          where: {
            name: {
              [require('sequelize').Op.like]: `%${search}%`
            }
          },
          attributes: ['id']
        });
        userIds = users.map(u => u.id);
        if (userIds.length > 0) {
          whereClause.userId = userIds;
        } else {
          // 如果没有匹配的用户，返回空结果
          res.json({
            success: true,
            data: {
              logs: [],
              pagination: {
                page,
                limit,
                total: 0,
                totalPages: 0
              }
            }
          });
          return;
        }
      }

      // 获取总数
      const total = await PointLog.count({
        where: whereClause
      });

      // 获取自动发放记录
      const logs = await PointLog.findAll({
        where: whereClause,
        order: [['createdAt', 'DESC']],
        limit,
        offset,
        include: [
          {
            model: User,
            as: 'user',
            attributes: ['id', 'name', 'department', 'avatar']
          }
        ]
      });

      // 格式化日志数据
      const formattedLogs = logs.map(log => {
        const sourceTypeMap: Record<string, string> = {
          'COURSE': '课程完成',
          'EXAM': '考试通过',
          'COMMUNITY': '评论审核通过'
        };

        return {
          id: log.id,
          userId: log.userId,
          amount: log.amount,
          sourceType: log.sourceType,
          sourceTypeName: sourceTypeMap[log.sourceType] || log.sourceType,
          description: log.description,
          createdAt: log.createdAt,
          user: (log as any).user
        };
      });

      res.json({
        success: true,
        data: {
          logs: formattedLogs,
          pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit)
          }
        }
      });
    } catch (error) {
      res.status(500).json({ success: false, error: (error as Error).message });
    }
  }
}

export default new PointController();