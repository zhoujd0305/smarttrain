#!/usr/bin/env node

/**
 * 数据库迁移脚本
 * 用于执行SQL迁移文件
 */

const { Client } = require('pg');
const fs = require('fs');
const path = require('path');

// 加载环境变量
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

// 数据库配置
const dbConfig = {
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432'),
  database: process.env.DB_NAME || 'smarttrain',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || 'password'
};

// 迁移文件目录
const MIGRATIONS_DIR = path.resolve(__dirname, '../migrations');

// 创建迁移记录表
const CREATE_MIGRATIONS_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS schema_migrations (
    id SERIAL PRIMARY KEY,
    filename VARCHAR(255) NOT NULL UNIQUE,
    executed_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    execution_time_ms INTEGER
);
`;

/**
 * 执行单个迁移文件
 */
async function runMigration(client, filename) {
  const filePath = path.join(MIGRATIONS_DIR, filename);
  const sql = fs.readFileSync(filePath, 'utf-8');
  
  console.log(`\n📄 执行迁移: ${filename}`);
  console.log('-'.repeat(60));
  
  const startTime = Date.now();
  
  try {
    // 执行迁移SQL
    await client.query(sql);
    
    const executionTime = Date.now() - startTime;
    
    // 记录迁移执行
    await client.query(
      'INSERT INTO schema_migrations (filename, execution_time_ms) VALUES ($1, $2)',
      [filename, executionTime]
    );
    
    console.log(`✅ 迁移成功 (${executionTime}ms)`);
    return true;
  } catch (error) {
    console.error(`❌ 迁移失败:`, error.message);
    throw error;
  }
}

/**
 * 获取已执行的迁移列表
 */
async function getExecutedMigrations(client) {
  try {
    const result = await client.query('SELECT filename FROM schema_migrations');
    return new Set(result.rows.map(row => row.filename));
  } catch (error) {
    // 如果表不存在，返回空集合
    if (error.code === '42P01') {
      return new Set();
    }
    throw error;
  }
}

/**
 * 获取所有迁移文件
 */
function getMigrationFiles() {
  if (!fs.existsSync(MIGRATIONS_DIR)) {
    console.log(`迁移目录不存在: ${MIGRATIONS_DIR}`);
    return [];
  }
  
  return fs.readdirSync(MIGRATIONS_DIR)
    .filter(file => file.endsWith('.sql'))
    .sort();
}

/**
 * 主函数
 */
async function main() {
  console.log('='.repeat(60));
  console.log('🚀 数据库迁移工具');
  console.log('='.repeat(60));
  console.log(`\n数据库: ${dbConfig.database}@${dbConfig.host}:${dbConfig.port}`);
  console.log(`用户: ${dbConfig.user}`);
  
  const client = new Client(dbConfig);
  
  try {
    // 连接数据库
    await client.connect();
    console.log('\n✅ 数据库连接成功');
    
    // 创建迁移记录表
    await client.query(CREATE_MIGRATIONS_TABLE_SQL);
    console.log('✅ 迁移记录表已就绪');
    
    // 获取已执行的迁移
    const executedMigrations = await getExecutedMigrations(client);
    console.log(`\n📊 已执行迁移: ${executedMigrations.size} 个`);
    
    // 获取所有迁移文件
    const migrationFiles = getMigrationFiles();
    console.log(`📁 发现迁移文件: ${migrationFiles.length} 个`);
    
    // 找出待执行的迁移
    const pendingMigrations = migrationFiles.filter(file => !executedMigrations.has(file));
    
    if (pendingMigrations.length === 0) {
      console.log('\n✨ 所有迁移已是最新');
      return;
    }
    
    console.log(`\n📝 待执行迁移: ${pendingMigrations.length} 个`);
    console.log('='.repeat(60));
    
    // 执行待执行的迁移
    for (const filename of pendingMigrations) {
      await runMigration(client, filename);
    }
    
    console.log('\n' + '='.repeat(60));
    console.log('✅ 所有迁移执行完成');
    console.log('='.repeat(60));
    
  } catch (error) {
    console.error('\n❌ 迁移过程出错:', error.message);
    process.exit(1);
  } finally {
    await client.end();
  }
}

// 运行迁移
main();
