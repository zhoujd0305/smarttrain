import { Sequelize } from 'sequelize';
import dotenv from 'dotenv';
import path from 'path';

// Load environment variables
const envPath = path.resolve(__dirname, '../../.env');
dotenv.config({ path: envPath });

const dbConfig = {
  name: process.env.DB_NAME || 'smarttrain',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || 'password',
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '3306')
};

async function addIsFrozenColumn() {
  const sequelize = new Sequelize(
    dbConfig.name,
    dbConfig.user,
    dbConfig.password,
    {
      host: dbConfig.host,
      port: dbConfig.port,
      dialect: 'postgres',
      logging: console.log,
    }
  );

  try {
    // Check if column exists
    const [results]: any = await sequelize.query(`
      SELECT column_name
      FROM information_schema.columns
      WHERE table_name = 'users' AND column_name = 'is_frozen'
    `);

    if (results.length === 0) {
      console.log('Adding is_frozen column to users table...');
      await sequelize.query(`
        ALTER TABLE users
        ADD COLUMN is_frozen BOOLEAN NOT NULL DEFAULT FALSE
      `);
      console.log('is_frozen column added successfully!');
    } else {
      console.log('is_frozen column already exists.');
    }

    await sequelize.close();
    process.exit(0);
  } catch (error) {
    console.error('Error adding is_frozen column:', error);
    await sequelize.close();
    process.exit(1);
  }
}

addIsFrozenColumn();
