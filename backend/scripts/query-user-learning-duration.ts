/**
 * 查询用户学习时长数据脚本
 * 用法: npx ts-node scripts/query-user-learning-duration.ts <邮箱地址>
 * 示例: npx ts-node scripts/query-user-learning-duration.ts Liujx@31newbund.com
 */

import { Sequelize } from 'sequelize';
import dotenv from 'dotenv';
import path from 'path';

// 加载环境变量
const envPath = path.resolve(__dirname, '../.env');
dotenv.config({ path: envPath });

// 数据库配置
const dbConfig = {
  name: process.env.DB_NAME || 'smarttrain',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || '',
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432'),
};

// 创建 Sequelize 实例
const sequelize = new Sequelize(
  dbConfig.name,
  dbConfig.user,
  dbConfig.password,
  {
    host: dbConfig.host,
    port: dbConfig.port,
    dialect: 'postgres',
    logging: false,
    dialectOptions: {
      timezone: '+08:00',
    },
    timezone: '+08:00',
  }
);

async function queryUserLearningDuration(email: string) {
  try {
    console.log('='.repeat(60));
    console.log(`🔍 正在查询用户: ${email}`);
    console.log('='.repeat(60));

    // 1. 查询用户信息
    const userQuery = `
      SELECT id, name, email, department, role, status, created_at, last_active
      FROM users
      WHERE email = :email
    `;
    const [users] = await sequelize.query(userQuery, {
      replacements: { email },
    });

    if ((users as any[]).length === 0) {
      console.log('❌ 未找到该邮箱对应的用户');
      console.log('\n💡 提示: 尝试搜索相似邮箱...');

      // 尝试模糊搜索
      const fuzzyQuery = `
        SELECT id, name, email, department, role
        FROM users
        WHERE email ILIKE :pattern
        LIMIT 5
      `;
      const [similarUsers] = await sequelize.query(fuzzyQuery, {
        replacements: { pattern: `%${email.split('@')[0]}%` },
      });

      if ((similarUsers as any[]).length > 0) {
        console.log('\n📋 找到以下相似用户:');
        (similarUsers as any[]).forEach((user, index) => {
          console.log(`  ${index + 1}. ${user.name} - ${user.email} (${user.department})`);
        });
      }
      return;
    }

    const user = (users as any[])[0];
    console.log('\n✅ 找到用户:');
    console.log(`  用户ID: ${user.id}`);
    console.log(`  姓名: ${user.name}`);
    console.log(`  邮箱: ${user.email}`);
    console.log(`  部门: ${user.department}`);
    console.log(`  角色: ${user.role}`);
    console.log(`  状态: ${user.status}`);
    console.log(`  注册时间: ${user.created_at}`);
    console.log(`  最后活跃: ${user.last_active || '无记录'}`);

    // 2. 查询总学习时长
    const totalDurationQuery = `
      SELECT
        COALESCE(SUM(duration), 0) as total_duration_seconds,
        COUNT(*) as session_count,
        COUNT(DISTINCT course_id) as course_count
      FROM course_sessions
      WHERE user_id = :userId
    `;
    const [totalResult] = await sequelize.query(totalDurationQuery, {
      replacements: { userId: user.id },
    });
    const totalStats = (totalResult as any[])[0];

    console.log('\n' + '-'.repeat(60));
    console.log('📊 学习时长统计');
    console.log('-'.repeat(60));
    console.log(`  总学习时长: ${formatDuration(totalStats.total_duration_seconds)}`);
    console.log(`  学习次数: ${totalStats.session_count} 次`);
    console.log(`  学习课程数: ${totalStats.course_count} 门`);

    // 3. 查询各科目的学习时长详情
    const courseDetailQuery = `
      SELECT
        c.id as course_id,
        c.title as course_title,
        c.author as course_author,
        COALESCE(SUM(cs.duration), 0) as total_duration,
        COUNT(cs.id) as session_count,
        MAX(cs.end_time) as last_study_time
      FROM course_sessions cs
      JOIN courses c ON cs.course_id = c.id
      WHERE cs.user_id = :userId
      GROUP BY c.id, c.title, c.author
      ORDER BY total_duration DESC
    `;
    const [courseDetails] = await sequelize.query(courseDetailQuery, {
      replacements: { userId: user.id },
    });

    if ((courseDetails as any[]).length > 0) {
      console.log('\n📚 各科学习详情:');
      console.log('-'.repeat(60));
      (courseDetails as any[]).forEach((course, index) => {
        console.log(`\n  ${index + 1}. ${course.course_title}`);
        console.log(`     作者: ${course.course_author || '未知'}`);
        console.log(`     学习时长: ${formatDuration(course.total_duration)}`);
        console.log(`     学习次数: ${course.session_count} 次`);
        console.log(`     最后学习: ${course.last_study_time || '未完成'}`);
      });
    } else {
      console.log('\n⚠️ 该用户暂无学习记录');
    }

    // 4. 查询最近的学习记录
    const recentSessionsQuery = `
      SELECT
        c.title as course_title,
        cs.duration,
        cs.start_time,
        cs.end_time,
        cs.created_at
      FROM course_sessions cs
      JOIN courses c ON cs.course_id = c.id
      WHERE cs.user_id = :userId
      ORDER BY cs.created_at DESC
      LIMIT 10
    `;
    const [recentSessions] = await sequelize.query(recentSessionsQuery, {
      replacements: { userId: user.id },
    });

    if ((recentSessions as any[]).length > 0) {
      console.log('\n\n🕐 最近学习记录 (最近10条):');
      console.log('-'.repeat(60));
      (recentSessions as any[]).forEach((session, index) => {
        console.log(`\n  ${index + 1}. ${session.course_title}`);
        console.log(`     时长: ${formatDuration(session.duration)}`);
        console.log(`     开始: ${session.start_time}`);
        console.log(`     结束: ${session.end_time || '未完成'}`);
      });
    }

    // 5. 查询每日学习趋势（最近30天）
    const dailyTrendQuery = `
      SELECT
        DATE(created_at) as study_date,
        COALESCE(SUM(duration), 0) as daily_duration,
        COUNT(*) as session_count
      FROM course_sessions
      WHERE user_id = :userId
        AND created_at >= CURRENT_DATE - INTERVAL '30 days'
      GROUP BY DATE(created_at)
      ORDER BY study_date DESC
    `;
    const [dailyTrend] = await sequelize.query(dailyTrendQuery, {
      replacements: { userId: user.id },
    });

    if ((dailyTrend as any[]).length > 0) {
      console.log('\n\n📈 最近30天学习趋势:');
      console.log('-'.repeat(60));
      (dailyTrend as any[]).forEach((day) => {
        console.log(`  ${day.study_date}: ${formatDuration(day.daily_duration)} (${day.session_count}次)`);
      });
    }

    console.log('\n' + '='.repeat(60));
    console.log('✅ 查询完成');
    console.log('='.repeat(60));

  } catch (error) {
    console.error('❌ 查询出错:', error);
  } finally {
    await sequelize.close();
  }
}

// 格式化时长显示
function formatDuration(seconds: number): string {
  if (!seconds || seconds === 0) return '0分钟';

  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = seconds % 60;

  const parts: string[] = [];
  if (hours > 0) parts.push(`${hours}小时`);
  if (minutes > 0) parts.push(`${minutes}分钟`);
  if (secs > 0 && hours === 0) parts.push(`${secs}秒`);

  return parts.join('') || '0分钟';
}

// 获取命令行参数
const email = process.argv[2];

if (!email) {
  console.log('用法: npx ts-node scripts/query-user-learning-duration.ts <邮箱地址>');
  console.log('示例: npx ts-node scripts/query-user-learning-duration.ts Liujx@31newbund.com');
  process.exit(1);
}

queryUserLearningDuration(email);
