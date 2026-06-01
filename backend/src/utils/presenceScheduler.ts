import { Op } from '../models';
import CourseSession from '../models/CourseSession';
import PresenceGuardService from '../services/PresenceGuardService';
import { io } from '../app';

const SCHEDULER_INTERVAL_MS = parseInt(process.env.PRESENCE_SCHEDULER_INTERVAL_MS || '30000', 10);
const HEARTBEAT_TIMEOUT_MS = 60000;

let schedulerInterval: NodeJS.Timeout | null = null;

export function startPresenceScheduler() {
  if (schedulerInterval) {
    console.log('[PresenceScheduler] Already running');
    return;
  }

  console.log(`[PresenceScheduler] Starting with interval ${SCHEDULER_INTERVAL_MS}ms`);

  schedulerInterval = setInterval(async () => {
    try {
      const now = new Date();

      const dueSessions = await CourseSession.findAll({
        where: {
          guardStatus: 'active',
          nextPresenceCheckAt: {
            [Op.lte]: now,
          },
        },
        limit: 100,
      });

      if (dueSessions.length > 0) {
        console.log(`[PresenceScheduler] Found ${dueSessions.length} sessions due for check`);
      }

      for (const session of dueSessions) {
        try {
          // 检查心跳是否超时
          if (session.lastHeartbeatAt) {
            const lastHeartbeat = new Date(session.lastHeartbeatAt).getTime();
            if (Date.now() - lastHeartbeat > HEARTBEAT_TIMEOUT_MS) {
              console.warn(`[PresenceScheduler] Session ${session.id} heartbeat timeout`);
            }
          }

          // 创建检测任务
          const task = await PresenceGuardService.createCheckTask(session.id);

          // 通过 Socket.io 推送检测任务
          io.to(`user_${session.userId}`).emit('presence:checkTask', {
            checkId: task.id,
            sessionId: session.id,
            stage: task.currentStage,
            serverNonce: task.serverNonce,
            deadlineAt: task.deadlineAt ? new Date(task.deadlineAt).getTime() : Date.now() + 15000,
          });

          // 计算并写入下一次随机检测时间
          const config = session.presenceConfigSnapshot;
          const minInterval = config?.l1?.checkMinIntervalSec || 45;
          const maxInterval = config?.l1?.checkMaxIntervalSec || 75;
          const nextInterval = Math.floor(Math.random() * (maxInterval - minInterval + 1)) + minInterval;
          const nextCheckAt = new Date(Date.now() + nextInterval * 1000);

          await session.update({
            nextPresenceCheckAt: nextCheckAt,
            lastPresenceCheckAt: now,
          });

          console.log(`[PresenceScheduler] Dispatched check task ${task.id} to user ${session.userId}, next check at ${nextCheckAt.toISOString()}`);
        } catch (err: any) {
          console.error(`[PresenceScheduler] Failed to process session ${session.id}:`, err.message);
        }
      }
    } catch (err: any) {
      console.error('[PresenceScheduler] Scheduler iteration error:', err.message);
    }
  }, SCHEDULER_INTERVAL_MS);
}

export function stopPresenceScheduler() {
  if (schedulerInterval) {
    clearInterval(schedulerInterval);
    schedulerInterval = null;
    console.log('[PresenceScheduler] Stopped');
  }
}
