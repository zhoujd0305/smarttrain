/**
 * 清除3月22日之后创建的消息脚本
 * 用法: npx ts-node scripts/clear-messages-after-3-22.ts [--confirm]
 * 示例: npx ts-node scripts/clear-messages-after-3-22.ts --confirm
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

// 目标日期：2025年3月22日
const TARGET_DATE = '2025-03-22';

async function clearMessagesAfter322(confirmed: boolean) {
  const transaction = await sequelize.transaction();

  try {
    console.log('='.repeat(70));
    console.log(`⚠️  准备清除 ${TARGET_DATE} 之后创建的消息`);
    console.log('='.repeat(70));

    // 1. 查询将要删除的消息统计
    const countQuery = `
      SELECT 
        COUNT(*) as total_count,
        COUNT(DISTINCT user_id) as affected_users,
        type
      FROM notifications
      WHERE created_at >= :targetDate
      GROUP BY type
    `;
    const [countResult] = await sequelize.query(countQuery, {
      replacements: { targetDate: TARGET_DATE },
      transaction,
    });

    const stats = countResult as any[];
    
    if (stats.length === 0) {
      console.log('\n✅ 没有找到任何需要清除的消息');
      await transaction.rollback();
      return;
    }

    console.log('\n📊 消息统计:');
    console.log('-'.repeat(70));
    let totalCount = 0;
    stats.forEach((row) => {
      console.log(`  类型: ${row.type || 'N/A'}`);
      console.log(`  数量: ${row.total_count} 条`);
      console.log(`  影响用户数: ${row.affected_users} 人`);
      console.log('-'.repeat(70));
      totalCount += parseInt(row.total_count);
    });

    // 2. 查询将要删除的详细记录（显示前20条）
    const detailQuery = `
      SELECT 
        n.id,
        n.type,
        n.title,
        n.content,
        n.user_id,
        u.name as user_name,
        u.email as user_email,
        n.created_at
      FROM notifications n
      LEFT JOIN users u ON n.user_id = u.id
      WHERE n.created_at >= :targetDate
      ORDER BY n.created_at DESC
      LIMIT 20
    `;
    const [details] = await sequelize.query(detailQuery, {
      replacements: { targetDate: TARGET_DATE },
      transaction,
    });

    console.log(`\n🗑️  将要删除的消息预览 (前 ${Math.min((details as any[]).length, 20)} 条，共 ${totalCount} 条):`);
    console.log('-'.repeat(70));
    (details as any[]).forEach((record, index) => {
      console.log(`  ${index + 1}. [${record.type}] ${record.title || '无标题'}`);
      console.log(`     用户: ${record.user_name || '未知'} (${record.user_email || record.user_id})`);
      console.log(`     内容: ${record.content ? record.content.substring(0, 50) + (record.content.length > 50 ? '...' : '') : '无内容'}`);
      console.log(`     时间: ${record.created_at}`);
      console.log();
    });

    if ((details as any[]).length < totalCount) {
      console.log(`  ... 还有 ${totalCount - (details as any[]).length} 条记录未显示`);
    }

    // 3. 确认是否执行删除
    if (!confirmed) {
      console.log('\n' + '='.repeat(70));
      console.log('⚠️  警告: 以上数据将被永久删除！');
      console.log('='.repeat(70));
      console.log('\n💡 这是一个预览模式，数据尚未被删除。');
      console.log('   如果确认要清除数据，请添加 --confirm 参数重新运行:');
      console.log(`\n   npx ts-node scripts/clear-messages-after-3-22.ts --confirm`);
      console.log('\n❌ 操作已取消（预览模式）');
      await transaction.rollback();
      return;
    }

    // 4. 执行删除操作
    console.log('\n' + '='.repeat(70));
    console.log('🗑️  正在执行清除操作...');
    console.log('='.repeat(70));

    // 删除 notifications 表中 created_at >= 2025-03-22 的记录
    const deleteQuery = `
      DELETE FROM notifications
      WHERE created_at >= :targetDate
    `;
    const [deleteResult] = await sequelize.query(deleteQuery, {
      replacements: { targetDate: TARGET_DATE },
      transaction,
    });

    // 提交事务
    await transaction.commit();

    console.log('\n✅ 清除操作完成！');
    console.log('-'.repeat(70));
    console.log(`  已删除消息: ${totalCount} 条`);
    console.log(`  删除日期范围: ${TARGET_DATE} 及之后`);

    // 5. 验证清除结果
    const verifyQuery = `
      SELECT COUNT(*) as remaining_count
      FROM notifications
      WHERE created_at >= :targetDate
    `;
    const [verifyResult] = await sequelize.query(verifyQuery, {
      replacements: { targetDate: TARGET_DATE },
    });
    const verify = (verifyResult as any[])[0];

    if (parseInt(verify.remaining_count) === 0) {
      console.log('\n✅ 验证成功：消息已完全清除');
    } else {
      console.log('\n⚠️  验证警告：仍有残留数据');
      console.log(`  剩余消息: ${verify.remaining_count} 条`);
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

// 获取命令行参数
const confirmed = process.argv.includes('--confirm');

clearMessagesAfter322(confirmed);
