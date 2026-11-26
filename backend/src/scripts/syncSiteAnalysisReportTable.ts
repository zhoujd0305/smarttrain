/**
 * 全站数据分析报告表同步脚本
 * 用于创建 site_analysis_reports 表
 */

import { Sequelize } from 'sequelize';
import dotenv from 'dotenv';
import path from 'path';

// 加载环境变量
const envPath = path.resolve(__dirname, '../../.env');
dotenv.config({ path: envPath });

const dbConfig = {
  name: process.env.DB_NAME || 'smarttrain',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || 'password',
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432')
};

async function syncSiteAnalysisReportTable() {
  console.log('=== 开始同步全站数据分析报告表 ===\n');

  const sequelize = new Sequelize({
    dialect: 'postgres',
    host: dbConfig.host,
    port: dbConfig.port,
    username: dbConfig.user,
    password: dbConfig.password,
    database: dbConfig.name,
    logging: false
  });

  try {
    // 测试连接
    await sequelize.authenticate();
    console.log('✅ 数据库连接成功\n');

    // 第1步：创建表
    console.log('📋 第1步：创建表...');
    await sequelize.query(`
      CREATE TABLE IF NOT EXISTS site_analysis_reports (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          report_type VARCHAR(20) NOT NULL,
          title VARCHAR(255) NOT NULL,
          admin_id UUID NOT NULL,
          start_date TIMESTAMP WITH TIME ZONE NOT NULL,
          end_date TIMESTAMP WITH TIME ZONE NOT NULL,
          report_content TEXT NOT NULL,
          analysis_data JSONB,
          ai_model VARCHAR(50) DEFAULT 'DeepSeek-V4.1-Flash',
          ai_response_time INTEGER,
          status VARCHAR(20) NOT NULL DEFAULT 'generating',
          error_message TEXT,
          generated_at TIMESTAMP WITH TIME ZONE,
          created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
          
          CONSTRAINT fk_site_analysis_admin 
              FOREIGN KEY (admin_id) 
              REFERENCES users(id) 
              ON DELETE CASCADE,
          
          CONSTRAINT chk_site_analysis_status 
              CHECK (status IN ('generating', 'completed', 'failed')),
          
          CONSTRAINT chk_site_analysis_report_type 
              CHECK (report_type IN ('weekly', 'monthly', 'quarterly'))
      )
    `);
    console.log('✅ 表创建成功\n');

    // 第2步：创建索引
    console.log('📊 第2步：创建索引...');
    const indexes = [
      { name: 'idx_site_analysis_admin_id', sql: 'CREATE INDEX IF NOT EXISTS idx_site_analysis_admin_id ON site_analysis_reports(admin_id)' },
      { name: 'idx_site_analysis_status', sql: 'CREATE INDEX IF NOT EXISTS idx_site_analysis_status ON site_analysis_reports(status)' },
      { name: 'idx_site_analysis_report_type', sql: 'CREATE INDEX IF NOT EXISTS idx_site_analysis_report_type ON site_analysis_reports(report_type)' },
      { name: 'idx_site_analysis_created_at', sql: 'CREATE INDEX IF NOT EXISTS idx_site_analysis_created_at ON site_analysis_reports(created_at)' },
      { name: 'idx_site_analysis_date_range', sql: 'CREATE INDEX IF NOT EXISTS idx_site_analysis_date_range ON site_analysis_reports(start_date, end_date)' },
      { name: 'idx_site_analysis_admin_created', sql: 'CREATE INDEX IF NOT EXISTS idx_site_analysis_admin_created ON site_analysis_reports(admin_id, created_at DESC)' }
    ];

    for (const idx of indexes) {
      try {
        await sequelize.query(idx.sql);
        console.log(`  ✅ ${idx.name}`);
      } catch (error: any) {
        if (error.message.includes('already exists')) {
          console.log(`  ⚠️  ${idx.name} 已存在`);
        } else {
          throw error;
        }
      }
    }
    console.log('');

    // 第3步：添加注释
    console.log('📝 第3步：添加表和字段注释...');
    await sequelize.query(`COMMENT ON TABLE site_analysis_reports IS '存储AI生成的全站数据分析报告'`);
    await sequelize.query(`COMMENT ON COLUMN site_analysis_reports.report_type IS '报告类型：weekly-周报, monthly-月报, quarterly-季报'`);
    await sequelize.query(`COMMENT ON COLUMN site_analysis_reports.title IS '报告标题'`);
    await sequelize.query(`COMMENT ON COLUMN site_analysis_reports.admin_id IS '创建报告的管理员ID'`);
    await sequelize.query(`COMMENT ON COLUMN site_analysis_reports.start_date IS '统计开始日期'`);
    await sequelize.query(`COMMENT ON COLUMN site_analysis_reports.end_date IS '统计结束日期'`);
    await sequelize.query(`COMMENT ON COLUMN site_analysis_reports.report_content IS 'AI生成的完整数据分析报告内容（Markdown格式）'`);
    await sequelize.query(`COMMENT ON COLUMN site_analysis_reports.analysis_data IS '结构化分析数据，包含各种统计指标'`);
    await sequelize.query(`COMMENT ON COLUMN site_analysis_reports.ai_model IS '使用的AI模型名称'`);
    await sequelize.query(`COMMENT ON COLUMN site_analysis_reports.ai_response_time IS 'AI响应时间（毫秒）'`);
    await sequelize.query(`COMMENT ON COLUMN site_analysis_reports.status IS '报告状态：generating-生成中, completed-已完成, failed-失败'`);
    await sequelize.query(`COMMENT ON COLUMN site_analysis_reports.error_message IS '错误信息（如果生成失败）'`);
    await sequelize.query(`COMMENT ON COLUMN site_analysis_reports.generated_at IS '报告生成完成时间'`);
    console.log('✅ 注释添加成功\n');

    // 第4步：创建触发器
    console.log('⚡ 第4步：创建触发器...');
    
    // 先检查函数是否存在
    const [functions] = await sequelize.query(`
      SELECT routine_name 
      FROM information_schema.routines 
      WHERE routine_name = 'update_updated_at_column' 
      AND routine_schema = 'public'
    `);
    
    if ((functions as any[]).length === 0) {
      await sequelize.query(`
        CREATE OR REPLACE FUNCTION update_updated_at_column()
        RETURNS TRIGGER AS $$
        BEGIN
            NEW.updated_at = CURRENT_TIMESTAMP;
            RETURN NEW;
        END;
        $$ language 'plpgsql'
      `);
      console.log('  ✅ 创建 update_updated_at_column 函数');
    } else {
      console.log('  ⚠️  update_updated_at_column 函数已存在');
    }

    // 删除并重新创建触发器
    await sequelize.query(`
      DROP TRIGGER IF EXISTS update_site_analysis_reports_updated_at ON site_analysis_reports
    `);
    
    await sequelize.query(`
      CREATE TRIGGER update_site_analysis_reports_updated_at
          BEFORE UPDATE ON site_analysis_reports
          FOR EACH ROW
          EXECUTE FUNCTION update_updated_at_column()
    `);
    console.log('✅ 触发器创建成功\n');

    // 验证表创建
    console.log('🔍 验证表结构...');
    const [columns] = await sequelize.query(`
      SELECT column_name, data_type, is_nullable, column_default
      FROM information_schema.columns
      WHERE table_name = 'site_analysis_reports'
      ORDER BY ordinal_position
    `);

    console.log('\n📋 表结构:');
    console.log('─'.repeat(80));
    (columns as any[]).forEach((col: any) => {
      const nullable = col.is_nullable === 'YES' ? 'NULL' : 'NOT NULL';
      const defaultVal = col.column_default ? `DEFAULT ${col.column_default}` : '';
      console.log(`  ${col.column_name.padEnd(25)} ${col.data_type.padEnd(20)} ${nullable.padEnd(10)} ${defaultVal}`);
    });
    console.log('─'.repeat(80));

    // 验证索引
    console.log('\n📊 索引列表:');
    const [indexesResult] = await sequelize.query(`
      SELECT indexname, indexdef
      FROM pg_indexes
      WHERE tablename = 'site_analysis_reports'
      ORDER BY indexname
    `);

    (indexesResult as any[]).forEach((idx: any) => {
      console.log(`  • ${idx.indexname}`);
    });

    console.log('\n✅ 全站数据分析报告表同步完成！');

  } catch (error) {
    console.error('\n❌ 同步失败:', error);
    process.exit(1);
  } finally {
    await sequelize.close();
  }
}

// 执行同步
syncSiteAnalysisReportTable();
