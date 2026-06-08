/**
 * 诊断指定用户的学习时长数据
 * 用法: npx ts-node scripts/diagnoseLearningDuration.ts <用户邮箱或姓名关键词>
 */
import sequelize from '../src/models/index';
import { QueryTypes } from 'sequelize';

async function diagnose(userKeyword: string) {
  await sequelize.authenticate();
  console.log('数据库连接成功\n');

  // 1. 查找用户
  const users: any[] = await sequelize.query(
    `SELECT id, name, email, department FROM users WHERE name ILIKE :kw OR email ILIKE :kw LIMIT 5`,
    { replacements: { kw: `%${userKeyword}%` }, type: QueryTypes.SELECT }
  );

  if (users.length === 0) {
    console.log('未找到匹配用户');
    process.exit(0);
  }

  for (const user of users) {
    console.log('========================================');
    console.log(`用户: ${user.name} (${user.email})`);
    console.log(`ID: ${user.id}`);
    console.log('========================================\n');

    // 2. 已完成课程汇总
    const summary: any[] = await sequelize.query(
      `SELECT COUNT(*) as completed_count, SUM(c.duration) as total_duration
       FROM course_progress cp
       JOIN courses c ON cp.course_id = c.id
       WHERE cp.user_id = :userId AND cp.status = 'completed'`,
      { replacements: { userId: user.id }, type: QueryTypes.SELECT }
    );
    console.log('【已完成课程汇总】');
    console.log(`  已完成课程数: ${summary[0].completed_count}`);
    console.log(`  要求时长总和: ${summary[0].total_duration} 分钟\n`);

    // 3. 逐门课程明细
    const details: any[] = await sequelize.query(
      `SELECT c.title, c.type, c.duration, c.author, cp.completed_at
       FROM course_progress cp
       JOIN courses c ON cp.course_id = c.id
       WHERE cp.user_id = :userId AND cp.status = 'completed'
       ORDER BY cp.completed_at DESC`,
      { replacements: { userId: user.id }, type: QueryTypes.SELECT }
    );

    console.log('【已完成课程明细】');
    if (details.length === 0) {
      console.log('  无已完成课程');
    } else {
      for (const row of details) {
        console.log(`  - ${row.title}`);
        console.log(`    类型: ${row.type}, duration字段值: ${row.duration}, 作者: ${row.author}`);
        console.log(`    完成时间: ${row.completed_at}\n`);
      }
    }

    // 4. 未完成的 course_sessions（看看有没有学但未完成的）
    const sessions: any[] = await sequelize.query(
      `SELECT c.title, cs.status, cs.duration as session_duration, cs.remaining_time, cs.created_at
       FROM course_sessions cs
       JOIN courses c ON cs.course_id = c.id
       WHERE cs.user_id = :userId
       ORDER BY cs.created_at DESC
       LIMIT 10`,
      { replacements: { userId: user.id }, type: QueryTypes.SELECT }
    );

    console.log('【最近学习会话（含未完成）】');
    if (sessions.length === 0) {
      console.log('  无学习会话记录');
    } else {
      for (const row of sessions) {
        console.log(`  - ${row.title} | 状态: ${row.status} | 会话duration: ${row.session_duration} | 剩余: ${row.remaining_time}秒`);
      }
    }
    console.log('\n');
  }

  await sequelize.close();
  process.exit(0);
}

const keyword = process.argv[2];
if (!keyword) {
  console.log('用法: npx ts-node scripts/diagnoseLearningDuration.ts <用户姓名或邮箱关键词>');
  process.exit(1);
}
diagnose(keyword);
