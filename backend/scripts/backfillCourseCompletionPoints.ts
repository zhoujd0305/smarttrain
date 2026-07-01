/**
 * 补发课程完成积分脚本
 *
 * 用途：扫描所有 course_progress.status = 'completed' 但 point_logs 中
 * 没有对应 COURSE 类型记录的课程完成记录，调用 PointService 补发积分。
 *
 * 运行方式：
 *   cd backend
 *   npx ts-node scripts/backfillCourseCompletionPoints.ts [--dry-run]
 *
 * 参数：
 *   --dry-run  只打印将要补发的记录，不实际发放积分
 */

import { QueryTypes } from 'sequelize';
import sequelize from '../src/models/index';
import Course from '../src/models/Course';
import PointService from '../src/services/PointService';

interface MissingRecord {
  user_id: string;
  course_id: string;
  course_title: string;
  completed_at: Date;
}

async function main() {
  const dryRun = process.argv.includes('--dry-run');

  console.log(`[backfill] Starting course completion points backfill${dryRun ? ' (DRY RUN)' : ''}...`);

  const missingRecords: MissingRecord[] = await sequelize.query(
    `
      SELECT
        cp.user_id AS user_id,
        cp.course_id AS course_id,
        c.title AS course_title,
        cp.completed_at AS completed_at
      FROM course_progress cp
      JOIN courses c ON c.id = cp.course_id
      WHERE cp.status = 'completed'
        AND NOT EXISTS (
          SELECT 1
          FROM point_logs pl
          WHERE pl.user_id = cp.user_id
            AND pl.source_type = 'COURSE'
            AND pl.source_id = cp.course_id::text
            AND pl.type = 'EARN'
        )
      ORDER BY cp.completed_at ASC
    `,
    { type: QueryTypes.SELECT }
  );

  console.log(`[backfill] Found ${missingRecords.length} completed courses without points.`);

  if (missingRecords.length === 0) {
    console.log('[backfill] Nothing to do.');
    process.exit(0);
  }

  let successCount = 0;
  let skipCount = 0;
  let failCount = 0;

  for (const record of missingRecords) {
    const { user_id, course_id, course_title } = record;
    const description = `完成课程《${course_title || '未知课程'}》发放积分`;

    if (dryRun) {
      console.log(`[backfill] DRY RUN: would award points to user=${user_id} for course=${course_title || course_id}`);
      continue;
    }

    try {
      const result = await PointService.earnPointsForCourseCompletion(
        user_id,
        course_id,
        course_title || '未知课程'
      );

      if (result.success) {
        console.log(`[backfill] SUCCESS: user=${user_id} course=${course_title || course_id} balance=${result.balance} description="${description}"`);
        successCount++;
      } else if (result.error?.includes('已获取过积分') || result.error?.includes('already')) {
        console.log(`[backfill] SKIP: user=${user_id} course=${course_title || course_id} reason=${result.error}`);
        skipCount++;
      } else {
        console.error(`[backfill] FAIL: user=${user_id} course=${course_title || course_id} error=${result.error}`);
        failCount++;
      }
    } catch (error: any) {
      console.error(`[backfill] ERROR: user=${user_id} course=${course_title || course_id}`, error.message || error);
      failCount++;
    }
  }

  console.log(`[backfill] Done. success=${successCount} skip=${skipCount} fail=${failCount}`);
  process.exit(failCount > 0 ? 1 : 0);
}

main().catch((error) => {
  console.error('[backfill] Unhandled error:', error);
  process.exit(1);
});
