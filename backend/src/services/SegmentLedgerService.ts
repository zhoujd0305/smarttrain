import StudyTimeSegment from '../models/StudyTimeSegment';

class SegmentLedgerService {
  // 开启新的 active 区间（先关闭所有 open 区间）
  async openActiveSegment(sessionId: string, reason: string = 'normal') {
    await this.closeAllOpenSegments(sessionId);
    return StudyTimeSegment.create({
      sessionId,
      segmentType: 'active',
      reason: reason as any,
      startedAt: new Date(),
      counted: true,
    });
  }

  // 开启 pending 区间（关闭当前 active）
  async openPendingSegment(sessionId: string, reason: string = 'normal') {
    await this.closeAllOpenSegments(sessionId);
    return StudyTimeSegment.create({
      sessionId,
      segmentType: 'pending',
      reason: reason as any,
      startedAt: new Date(),
      counted: false,
    });
  }

  // 关闭 pending 区间，根据结果转为 active 或 paused
  async closePendingSegment(sessionId: string, counted: boolean, newReason?: string) {
    const pending = await StudyTimeSegment.findOne({
      where: { sessionId, segmentType: 'pending', endedAt: null },
      order: [['started_at', 'DESC']],
    });

    if (pending) {
      const now = new Date();
      const durationSec = Math.floor((now.getTime() - new Date(pending.startedAt).getTime()) / 1000);
      await pending.update({
        endedAt: now,
        durationSec,
        counted,
        reason: newReason ? (newReason as any) : pending.reason,
      });
    }

    // 创建下一条区间
    if (counted) {
      return this.openActiveSegment(sessionId, newReason || 'normal');
    } else {
      return StudyTimeSegment.create({
        sessionId,
        segmentType: 'paused',
        reason: (newReason || 'normal') as any,
        startedAt: new Date(),
        counted: false,
      });
    }
  }

  // 关闭所有未关闭的区间，计算 durationSec
  async closeAllOpenSegments(sessionId: string) {
    const openSegments = await StudyTimeSegment.findAll({
      where: { sessionId, endedAt: null },
    });

    const now = new Date();
    for (const segment of openSegments) {
      const durationSec = Math.floor((now.getTime() - new Date(segment.startedAt).getTime()) / 1000);
      await segment.update({ endedAt: now, durationSec });
    }
  }

  // 查询某 session 的所有区间
  async getSegmentsBySession(sessionId: string) {
    return StudyTimeSegment.findAll({
      where: { sessionId },
      order: [['started_at', 'ASC']],
    });
  }
}

export default new SegmentLedgerService();
