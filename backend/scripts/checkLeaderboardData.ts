import sequelize from '../src/models/index';
import { QueryTypes } from 'sequelize';

async function check() {
  await sequelize.authenticate();

  // 模拟排行榜查询
  const stats: any[] = await sequelize.query(
    `SELECT cp.user_id as "userId", SUM(c.duration) as "totalDuration", COUNT(*) as "sessionCount"
     FROM course_progress cp
     JOIN courses c ON cp.course_id = c.id
     WHERE cp.status = 'completed'
     GROUP BY cp.user_id
     ORDER BY SUM(c.duration) DESC
     LIMIT 20`,
    { type: QueryTypes.SELECT }
  );

  // 查找鲁强
  const luQiang = stats.find((s) => s.userId === '44d78e05-2506-448b-bbfe-7bf9f46f7812');

  console.log('=== 排行榜查询结果（前20名）===');
  for (const s of stats.slice(0, 10)) {
    const users: any[] = await sequelize.query(
      `SELECT name, email FROM users WHERE id = :id`,
      { replacements: { id: s.userId }, type: QueryTypes.SELECT }
    );
    const name = users[0]?.name || s.userId;
    console.log(`${name}: ${s.totalDuration} 分钟 (完成${s.sessionCount}门)`);
  }

  console.log('\n=== 鲁强详情 ===');
  if (luQiang) {
    console.log(`排名: ${stats.indexOf(luQiang) + 1}`);
    console.log(`总时长: ${luQiang.totalDuration} 分钟`);
    console.log(`完成课程数: ${luQiang.sessionCount}`);
  } else {
    console.log('鲁强不在排行榜中！');
  }

  // 也查一下旧逻辑（course_sessions.duration）的结果做对比
  const oldStats: any[] = await sequelize.query(
    `SELECT user_id as "userId", SUM(duration) as "totalDuration", COUNT(*) as "sessionCount"
     FROM course_sessions
     WHERE user_id = '44d78e05-2506-448b-bbfe-7bf9f46f7812'
     GROUP BY user_id`,
    { type: QueryTypes.SELECT }
  );

  console.log('\n=== 旧逻辑对比（course_sessions.duration）===');
  if (oldStats[0]) {
    console.log(`course_sessions.duration 总和: ${oldStats[0].totalDuration} 秒 = ${Math.round(oldStats[0].totalDuration / 60)} 分钟`);
  } else {
    console.log('无 course_sessions 记录');
  }

  await sequelize.close();
}

check();
