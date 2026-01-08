import mysql from 'mysql2/promise';

async function createTable() {
  try {
    // 创建数据库连接
    const connection = await mysql.createConnection({
      host: 'localhost',
      user: 'root',
      password: 'Ljx125800!',
      database: 'smarttrain'
    });

    console.log('Connected to MySQL database');

    // SQL语句
    const sql = `CREATE TABLE IF NOT EXISTS \`user_course_records\` (
      \`id\` VARCHAR(36) NOT NULL PRIMARY KEY,
      \`user_id\` VARCHAR(36) NOT NULL,
      \`course_id\` VARCHAR(36) NOT NULL,
      \`total_duration\` INTEGER NOT NULL DEFAULT 0,
      \`finished_duration\` INTEGER NOT NULL DEFAULT 0,
      \`is_finished\` BOOLEAN NOT NULL DEFAULT false,
      \`last_play_time\` DATETIME NULL,
      \`createdAt\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`updatedAt\` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      FOREIGN KEY (\`user_id\`) REFERENCES \`users\`(\`id\`) ON DELETE CASCADE,
      FOREIGN KEY (\`course_id\`) REFERENCES \`courses\`(\`id\`) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;`;

    // 执行SQL语句
    await connection.execute(sql);
    console.log('Table \`user_course_records\` created successfully');

    // 关闭连接
    await connection.end();
    console.log('Connection closed');
  } catch (error) {
    console.error('Error creating table:', error);
    process.exit(1);
  }
}

// 执行函数
createTable();
