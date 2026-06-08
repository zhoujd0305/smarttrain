import { sequelize, User, PointLog, PointGood, PointOrder, PointConfig, Op } from '../models';

interface ChangePointsParams {
  userId: string;
  amount: number;
  type: 'EARN' | 'SPEND';
  sourceType: 'COURSE' | 'EXAM' | 'MALL' | 'COMMUNITY' | 'SYSTEM';
  sourceId: number | string | null;
  description: string;
}

class PointService {
  /**
   * 获取积分配置值
   */
  async getConfigValue(configType: string): Promise<number> {
    const config = await PointConfig.findOne({
      where: { configType }
    });
    return config ? config.configValue : 0;
  }

  /**
   * 获取所有积分配置
   */
  async getAllConfigs(): Promise<PointConfig[]> {
    return PointConfig.findAll({
      order: [['id', 'ASC']]
    });
  }

  /**
   * 更新积分配置
   */
  async updateConfig(configType: string, configValue: number): Promise<{ success: boolean; error?: string }> {
    try {
      const config = await PointConfig.findOne({
        where: { configType }
      });
      
      if (!config) {
        return { success: false, error: '配置不存在' };
      }

      await config.update({ configValue });
      return { success: true };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  }

  /**
   * 核心方法：变动积分
   * 必须使用数据库事务 (Transaction)
   */
  async changePoints(params: ChangePointsParams): Promise<{ success: boolean; balance: number; error?: string }> {
    const { userId, amount, type, sourceType, sourceId, description } = params;
    console.log(`[PointService] changePoints called: userId=${userId}, amount=${amount}, type=${type}, sourceType=${sourceType}, sourceId=${sourceId}`);
    
    const t = await sequelize.transaction();

    try {
      // 1. 获取用户当前积分
      const user = await User.findByPk(userId, { transaction: t });
      if (!user) {
        throw new Error('用户不存在');
      }
      console.log(`[PointService] User found: pointBalance=${user.pointBalance}`);

      // 2. 只有消费(SPEND)时才检查余额不足
      if (type === 'SPEND' && user.pointBalance < amount) {
        throw new Error('积分不足');
      }

      // 3. 计算新余额
      const newBalance = type === 'EARN'
        ? user.pointBalance + amount
        : user.pointBalance - amount;
      console.log(`[PointService] New balance: ${newBalance}`);

      // 4. 更新用户表
      await user.update({ pointBalance: newBalance }, { transaction: t });

      // 5. 写入流水日志
      await PointLog.create({
        userId: userId,
        type: type,
        amount: amount,
        balanceSnapshot: newBalance,
        sourceType: sourceType,
        sourceId: sourceId,
        description: description
      }, { transaction: t });

      await t.commit();
      console.log(`[PointService] changePoints success: newBalance=${newBalance}`);

      return { success: true, balance: newBalance };
    } catch (error) {
      await t.rollback();
      console.error(`[PointService] changePoints error:`, error);
      return { success: false, balance: 0, error: (error as Error).message };
    }
  }

  /**
   * 课程完成获取积分
   * 完成学习：当用户某门课程的学习进度达到100%时，获得配置中的积分
   *
   * 防重复策略：利用数据库唯一约束 uk_point_logs_user_source，在事务中直接插入。
   * 如果并发请求同时到达，只有一个能成功插入，另一个会收到唯一约束冲突错误。
   */
  async earnPointsForCourseCompletion(userId: string, courseId: string, courseName: string): Promise<{ success: boolean; balance: number; error?: string }> {
    console.log(`[PointService] earnPointsForCourseCompletion called: userId=${userId}, courseId=${courseId}, courseName=${courseName}`);

    const rewardPoints = await this.getConfigValue('COURSE_COMPLETE');
    if (rewardPoints <= 0) {
      return { success: false, balance: 0, error: '课程完成积分配置为0或未配置' };
    }

    const t = await sequelize.transaction();
    try {
      // 锁定用户行，防止并发修改积分余额
      const user = await User.findByPk(userId, { transaction: t, lock: t.LOCK.UPDATE });
      if (!user) {
        throw new Error('用户不存在');
      }

      const newBalance = user.pointBalance + rewardPoints;

      // 直接插入积分流水；如果同一用户同一课程的 EARN 记录已存在，
      // 数据库唯一约束 uk_point_logs_user_source 会抛出冲突错误
      await PointLog.create({
        userId,
        type: 'EARN',
        amount: rewardPoints,
        balanceSnapshot: newBalance,
        sourceType: 'COURSE',
        sourceId: courseId,
        description: `完成课程《${courseName}》，获得${rewardPoints}积分`
      }, { transaction: t });

      // 更新用户积分余额
      await user.update({ pointBalance: newBalance }, { transaction: t });

      await t.commit();
      console.log(`[PointService] Course completion points awarded: userId=${userId}, balance=${newBalance}`);
      return { success: true, balance: newBalance };
    } catch (error: any) {
      await t.rollback();
      if (error.name === 'SequelizeUniqueConstraintError') {
        console.log(`[PointService] Duplicate course completion blocked: userId=${userId}, courseId=${courseId}`);
        return { success: false, balance: 0, error: '该课程已获取过积分' };
      }
      console.error(`[PointService] earnPointsForCourseCompletion error:`, error);
      return { success: false, balance: 0, error: error.message };
    }
  }

  /**
   * 考试通过获取积分
   * 考试通过：按配置中的总积分，获得对应比例的积分（最多保留两位小数）
   * 例如：配置为20分，学员考了85分，则获得20*85/100=17积分
   * 考试不通过时不获得积分
   *
   * 防重复策略：利用数据库唯一约束 uk_point_logs_user_source，在事务中直接插入。
   */
  async earnPointsForExamCompletion(userId: string, examId: string, score: number, passingScore: number, examName: string): Promise<{ success: boolean; balance: number; error?: string }> {
    console.log(`[PointService] earnPointsForExamCompletion called: userId=${userId}, examId=${examId}, score=${score}, passingScore=${passingScore}`);

    const maxPoints = await this.getConfigValue('EXAM_PASS');
    if (maxPoints <= 0) {
      return { success: false, balance: 0, error: '考试通过积分配置为0或未配置' };
    }

    if (score < passingScore) {
      return { success: false, balance: 0, error: '考试未通过，无法获取积分' };
    }

    const rewardPoints = parseFloat(((maxPoints * score) / 100).toFixed(2));

    const t = await sequelize.transaction();
    try {
      const user = await User.findByPk(userId, { transaction: t, lock: t.LOCK.UPDATE });
      if (!user) {
        throw new Error('用户不存在');
      }

      const newBalance = user.pointBalance + rewardPoints;

      await PointLog.create({
        userId,
        type: 'EARN',
        amount: rewardPoints,
        balanceSnapshot: newBalance,
        sourceType: 'EXAM',
        sourceId: examId,
        description: `考试《${examName}》获得${score}分，奖励${rewardPoints}积分`
      }, { transaction: t });

      await user.update({ pointBalance: newBalance }, { transaction: t });

      await t.commit();
      console.log(`[PointService] Exam completion points awarded: userId=${userId}, examId=${examId}, balance=${newBalance}`);
      return { success: true, balance: newBalance };
    } catch (error: any) {
      await t.rollback();
      if (error.name === 'SequelizeUniqueConstraintError') {
        console.log(`[PointService] Duplicate exam completion blocked: userId=${userId}, examId=${examId}`);
        return { success: false, balance: 0, error: '该考试已获取过积分' };
      }
      console.error(`[PointService] earnPointsForExamCompletion error:`, error);
      return { success: false, balance: 0, error: error.message };
    }
  }

  /**
   * 评论审核通过获取积分
   * 发表评论积分：当用户发表100字以上的评论并审核通过时，获得配置中的积分
   *
   * 防重复策略：利用数据库唯一约束 uk_point_logs_user_source，在事务中直接插入。
   */
  async earnPointsForCommentApproved(userId: string, postId: string, commentContent: string): Promise<{ success: boolean; balance: number; error?: string }> {
    console.log(`[PointService] earnPointsForCommentApproved called: userId=${userId}, postId=${postId}, contentLength=${commentContent.length}`);

    const rewardPoints = await this.getConfigValue('COMMENT_APPROVE');
    if (rewardPoints <= 0) {
      return { success: false, balance: 0, error: '评论积分配置为0或未配置' };
    }

    const minContentLength = 100;
    if (commentContent.length < minContentLength) {
      return { success: false, balance: 0, error: `评论内容不足${minContentLength}字，无法获得积分` };
    }

    const t = await sequelize.transaction();
    try {
      const user = await User.findByPk(userId, { transaction: t, lock: t.LOCK.UPDATE });
      if (!user) {
        throw new Error('用户不存在');
      }

      const newBalance = user.pointBalance + rewardPoints;
      const contentPreview = commentContent.length > 20 ? commentContent.substring(0, 20) + '...' : commentContent;

      await PointLog.create({
        userId,
        type: 'EARN',
        amount: rewardPoints,
        balanceSnapshot: newBalance,
        sourceType: 'COMMUNITY',
        sourceId: postId,
        description: `评论审核通过："${contentPreview}"，获得${rewardPoints}积分`
      }, { transaction: t });

      await user.update({ pointBalance: newBalance }, { transaction: t });

      await t.commit();
      console.log(`[PointService] Comment approval points awarded: userId=${userId}, postId=${postId}, balance=${newBalance}`);
      return { success: true, balance: newBalance };
    } catch (error: any) {
      await t.rollback();
      if (error.name === 'SequelizeUniqueConstraintError') {
        console.log(`[PointService] Duplicate comment approval blocked: userId=${userId}, postId=${postId}`);
        return { success: false, balance: 0, error: '该评论已获取过积分' };
      }
      console.error(`[PointService] earnPointsForCommentApproved error:`, error);
      return { success: false, balance: 0, error: error.message };
    }
  }

  /**
   * 社区贡献获取积分（评论/心得被审核通过）- 保留兼容旧逻辑
   */
  async earnPointsForCommunityContribution(userId: string, postId: number, postTitle: string): Promise<{ success: boolean; balance: number; error?: string }> {
    return this.changePoints({
      userId: userId,
      amount: 1,
      type: 'EARN',
      sourceType: 'COMMUNITY',
      sourceId: postId,
      description: `社区贡献：${postTitle}`
    });
  }

  /**
   * 兑换商品
   */
  async redeemGood(userId: string, goodId: number): Promise<{ success: boolean; orderId?: string; balance?: number; error?: string }> {
    const t = await sequelize.transaction();

    try {
      // 1. 获取商品信息
      const good = await PointGood.findOne({
        where: { id: goodId, isDeleted: false },
        transaction: t
      });
      if (!good) {
        throw new Error('商品不存在');
      }

      if (good.status !== 'ON_SHELF') {
        throw new Error('商品已下架');
      }

      if (good.stock <= 0) {
        throw new Error('商品库存不足');
      }

      // 2. 获取用户当前积分
      const user = await User.findByPk(userId, { transaction: t });
      if (!user) {
        throw new Error('用户不存在');
      }

      // 3. 检查积分是否足够
      if (user.pointBalance < good.cost) {
        throw new Error('积分不足');
      }

      // 4. 扣减商品库存（使用原子操作）
      const [updatedRows] = await PointGood.update(
        { stock: good.stock - 1 },
        {
          where: {
            id: goodId,
            stock: { [Op.gt]: 0 }
          },
          transaction: t
        }
      );

      if (updatedRows === 0) {
        throw new Error('商品库存不足');
      }

      // 5. 扣减用户积分
      const newBalance = user.pointBalance - good.cost;
      await user.update({ pointBalance: newBalance }, { transaction: t });

      // 6. 写入积分流水
      await PointLog.create({
        userId: userId,
        type: 'SPEND',
        amount: good.cost,
        balanceSnapshot: newBalance,
        sourceType: 'MALL',
        sourceId: goodId,
        description: `兑换商品：${good.name}`
      }, { transaction: t });

      // 7. 创建兑换订单
      const order = await PointOrder.create({
        userId: userId,
        goodId: goodId,
        costSnapshot: good.cost,
        status: 'PENDING'
      }, { transaction: t });

      await t.commit();

      return { success: true, orderId: order.id, balance: newBalance };
    } catch (error) {
      await t.rollback();
      return { success: false, error: (error as Error).message };
    }
  }

  /**
   * 获取用户积分余额
   */
  async getUserPointBalance(userId: string): Promise<number> {
    const user = await User.findByPk(userId);
    return user ? user.pointBalance : 0;
  }

  /**
   * 获取用户积分流水记录
   */
  async getUserPointLogs(userId: string, limit: number = 20, offset: number = 0): Promise<PointLog[]> {
    return PointLog.findAll({
      where: { userId: userId },
      order: [['createdAt', 'DESC']],
      limit: limit,
      offset: offset
    });
  }

  /**
   * 管理员手动调整用户积分
   */
  async adminAdjustPoints(userId: string, amount: number, description: string): Promise<{ success: boolean; balance: number; error?: string }> {
    const type: 'EARN' | 'SPEND' = amount > 0 ? 'EARN' : 'SPEND';
    const absAmount = Math.abs(amount);

    return this.changePoints({
      userId: userId,
      amount: absAmount,
      type: type,
      sourceType: 'SYSTEM',
      sourceId: null,
      description: description
    });
  }

  /**
   * 完成订单（管理员核销）
   */
  async completeOrder(orderId: string): Promise<{ success: boolean; error?: string }> {
    const order = await PointOrder.findByPk(orderId);
    if (!order) {
      return { success: false, error: '订单不存在' };
    }

    if (order.status === 'COMPLETED') {
      return { success: false, error: '订单已完成' };
    }

    await order.update({ status: 'COMPLETED' });
    return { success: true };
  }
}

export default new PointService();