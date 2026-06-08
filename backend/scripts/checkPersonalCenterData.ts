import sequelize from '../src/models/index';
import { QueryTypes } from 'sequelize';

async function check() {
  await sequelize.authenticate();
  const userId = '44d78e05-2506-448b-bbfe-7bf9f46f7812';

  // 1. 总学习时长（getUserStats 逻辑）
  const statsResult: any[] = await sequelize.query(
    `SELECT COALESCE(SUM(c.duration), 0) as total_duration
     FROM course_progress cp
     JOIN courses c ON cp.course_id = c.id
     WHERE cp.user_id = :userId AND cp.status = 'completed'`,
    { replacements: { userId }, type: QueryTypes.SELECT }
  );
  const totalMinutes = parseInt(statsResult[0]?.total_duration) || 0;
  console.log(`【总学习时长】${totalMinutes} 分钟`);

  // 2. 近期学习趋势（getLearningTrend 逻辑，最近7天）
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - 7 + 1);
  startDate.setHours(0, 0, 0, 0);
  const endDate = new Date();
  endDate.setHours(23, 59, 59, 999);

  const trendResult: any[] = await sequelize.query(
    `SELECT TO_CHAR(DATE(cp.completed_at), 'YYYY-MM-DD') as date, SUM(c.duration) as total_duration
     FROM course_progress cp
     JOIN courses c ON cp.course_id = c.id
     WHERE cp.user_id = :userId
       AND cp.status = 'completed'
       AND cp.completed_at BETWEEN :startDate AND :endDate
     GROUP BY DATE(cp.completed_at)
     ORDER BY DATE(cp.completed_at) ASC`,
    { replacements: { userId, startDate, endDate }, type: QueryTypes.SELECT }
  );

  console.log('\n【近期学习趋势（最近7天）】');
  let trendSum = 0;
  for (const row of trendResult) {
    const d = parseInt(row.total_duration) || 0;
    trendSum += d;
    console.log(`  ${row.date}: ${d} 分钟`);
  }
  console.log(`  7天合计: ${trendSum} 分钟`);
  console.log(`  历史累计（非7天内）: ${totalMinutes - trendSum} 分钟`);

  // 3. 检查 PersonalCenter 前端是否存在 /60 转换（查找源码中的问题模式）
  const fs = require('fs');
  const content = fs.readFileSync('../pages/PersonalCenter.tsx', 'utf-8');
  const hasDivision = content.includes('/ 60') || content.includes('/60');
  const hasMultiply = content.includes('* 60') || content.includes('*60');
  console.log('\n【PersonalCenter.tsx 单位转换检查】');
  console.log(`  包含 "/60" 转换: ${hasDivision}`);
  console.log(`  包含 "*60" 转换: ${hasMultiply}`);

  await sequelize.close();
}

check();
