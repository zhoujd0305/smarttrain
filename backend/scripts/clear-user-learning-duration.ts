/**
 * 清除用户学习时长数据脚本
 * 用法: npx ts-node scripts/clear-user-learning-duration.ts <邮箱地址> [--confirm]
 * 示例: npx ts-node scripts/clear-user-learning-duration.ts Liujx@31newbund.com --confirm
 * 
 * 注意: 必须使用 --confirm 参数才会真正执行清除操作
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

async function clearUserLearningDuration(email: string, confirmed: boolean) {
  const transaction = await sequelize.transaction();

  try {
    console.log('='.repeat(70));
    console.log(`⚠️  准备清除用户学习时长数据: ${email}`);
    console.log('='.repeat(70));

    // 1. 查询用户信息
    const userQuery = `
      SELECT id, name, email, department, role, status
      FROM users
      WHERE email = :email
    `;
    const [users] = await sequelize.query(userQuery, {
      replacements: { email },
      transaction,
    });

    if ((users as any[]).length === 0) {
      console.log('❌ 未找到该邮箱对应的用户');
      await transaction.rollback();
      return;
    }

    const user = (users as any[])[0];
    console.log('\n📋 用户基本信息:');
    console.log(`  用户ID: ${user.id}`);
    console.log(`  姓名: ${user.name}`);
    console.log(`  邮箱: ${user.email}`);
    console.log(`  部门: ${user.department}`);

    // 2. 查询当前学习时长统计
    const statsQuery = `
      SELECT
        COALESCE(SUM(duration), 0) as total_duration_seconds,
        COUNT(*) as session_count,
        COUNT(DISTINCT course_id) as course_count
      FROM course_sessions
      WHERE user_id = :userId
    `;
    const [statsResult] = await sequelize.query(statsQuery, {
      replacements: { userId: user.id },
      transaction,
    });
    const stats = (statsResult as any[])[0];

    console.log('\n📊 当前学习时长统计:');
    console.log(`  总学习时长: ${formatDuration(stats.total_duration_seconds)}`);
    console.log(`  学习次数: ${stats.session_count} 次`);
    console.log(`  学习课程数: ${stats.course_count} 门`);

    // 3. 查询将要删除的详细记录
    const detailQuery = `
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
    `;
    const [details] = await sequelize.query(detailQuery, {
      replacements: { userId: user.id },
      transaction,
    });

    if ((details as any[]).length === 0) {
      console.log('\n✅ 该用户没有学习记录，无需清除');
      await transaction.rollback();
      return;
    }

    console.log(`\n🗑️  将要删除的学习记录 (${(details as any[]).length} 条):`);
    console.log('-'.repeat(70));
    (details as any[]).forEach((record, index) => {
      console.log(`  ${index + 1}. ${record.course_title}`);
      console.log(`     时长: ${formatDuration(record.duration)}`);
      console.log(`     时间: ${record.created_at}`);
    });

    // 4. 确认是否执行删除
    if (!confirmed) {
      console.log('\n' + '='.repeat(70));
      console.log('⚠️  警告: 以上数据将被永久删除！');
      console.log('='.repeat(70));
      console.log('\n💡 这是一个预览模式，数据尚未被删除。');
      console.log('   如果确认要清除数据，请添加 --confirm 参数重新运行:');
      console.log(`\n   npx ts-node scripts/clear-user-learning-duration.ts ${email} --confirm`);
      console.log('\n❌ 操作已取消（预览模式）');
      await transaction.rollback();
      return;
    }

    // 5. 执行删除操作
    console.log('\n' + '='.repeat(70));
    console.log('🗑️  正在执行清除操作...');
    console.log('='.repeat(70));

    // 删除 course_sessions 表中的记录
    const deleteQuery = `
      DELETE FROM course_sessions
      WHERE user_id = :userId
    `;
    const [deleteResult] = await sequelize.query(deleteQuery, {
      replacements: { userId: user.id },
      transaction,
    });

    // 同时清除 user_course_records 表中的进度数据
    const updateProgressQuery = `
      UPDATE user_course_records
      SET finished_duration = 0,
          updated_at = NOW()
      WHERE user_id = :userId
    `;
    const [updateResult] = await sequelize.query(updateProgressQuery, {
      replacements: { userId: user.id },
      transaction,
    });

    // 提交事务
    await transaction.commit();

    console.log('\n✅ 清除操作完成！');
    console.log('-'.repeat(70));
    console.log(`  已删除学习记录: ${(details as any[]).length} 条`);
    console.log(`  已清除课程进度: ${(updateResult as any[]).length || 'N/A'} 条`);
    console.log('\n📊 清除后的学习时长:');
    console.log(`  总学习时长: 0分钟`);
    console.log(`  学习次数: 0 次`);
    console.log(`  学习课程数: 0 门`);

    // 6. 验证清除结果
    const verifyQuery = `
      SELECT
        COALESCE(SUM(duration), 0) as total_duration_seconds,
        COUNT(*) as session_count
      FROM course_sessions
      WHERE user_id = :userId
    `;
    const [verifyResult] = await sequelize.query(verifyQuery, {
      replacements: { userId: user.id },
    });
    const verify = (verifyResult as any[])[0];

    if (verify.total_duration_seconds === 0 && verify.session_count === 0) {
      console.log('\n✅ 验证成功：学习时长数据已完全清零');
    } else {
      console.log('\n⚠️  验证警告：仍有残留数据');
      console.log(`  剩余时长: ${formatDuration(verify.total_duration_seconds)}`);
      console.log(`  剩余记录: ${verify.session_count} 条`);
    }

    console.log('\n' + '='.repeat(70));
    console.log('✅ 操作完成');
    console.log('='.repeat(70));

  } catch (error) {
    await transaction.rollback();
    console.error('\n❌ 清除操作失败，已回滚:', error);
    process.exit(1);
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
const confirmed = process.argv.includes('--confirm');

if (!email) {
  console.log('用法: npx ts-node scripts/clear-user-learning-duration.ts <邮箱地址> [--confirm]');
  console.log('示例: npx ts-node scripts/clear-user-learning-duration.ts Liujx@31newbund.com --confirm');
  console.log('\n注意: 必须使用 --confirm 参数才会真正执行清除操作');
  process.exit(1);
}

clearUserLearningDuration(email, confirmed);
