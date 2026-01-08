import { Sequelize } from 'sequelize';
import dotenv from 'dotenv';
import path from 'path';

// Load environment variables from the correct path
const envPath = path.resolve(__dirname, '../../.env');
console.log('Loading .env file from:', envPath);
const result = dotenv.config({ path: envPath });
if (result.error) {
  console.error('Error loading .env file:', result.error);
} else {
  console.log('.env file loaded successfully');
  console.log('Loaded env variables:', Object.keys(result.parsed || {}));
}

// Debug: Log environment variables using parsed result
const dbConfig = {
  name: result.parsed?.DB_NAME || 'smarttrain',
  user: result.parsed?.DB_USER || 'root',
  password: result.parsed?.DB_PASSWORD || 'password', // Use environment variable password
  host: result.parsed?.DB_HOST || 'localhost',
  port: parseInt(result.parsed?.DB_PORT || '3306')
};

console.log('DB_NAME:', dbConfig.name);
console.log('DB_USER:', dbConfig.user);
console.log('DB_PASSWORD:', dbConfig.password ? '***SET***' : 'NOT SET');
console.log('DB_HOST:', dbConfig.host);
console.log('DB_PORT:', dbConfig.port);

const sequelize = new Sequelize(
  dbConfig.name,
  dbConfig.user,
  dbConfig.password,
  {
    host: dbConfig.host,
    port: dbConfig.port,
    dialect: 'postgres',
    logging: process.env.NODE_ENV === 'development' ? console.log : false,
    dialectOptions: {
      timezone: '+08:00',
    },
    timezone: '+08:00',
  }
);

// Test database connection and create database if it doesn't exist
const testConnection = async () => {
  try {
    // First, connect to PostgreSQL server without specifying database
    const tempSequelize = new Sequelize({
      dialect: 'postgres',
      host: dbConfig.host,
      port: dbConfig.port,
      username: dbConfig.user,
      password: dbConfig.password,
      database: 'postgres', // Connect to default postgres database
      logging: false
    });
    
    // Test connection to server
    await tempSequelize.authenticate();
    console.log('Connected to PostgreSQL server successfully.');
    
    // Check if database exists and create if it doesn't (PostgreSQL way)
    const result = await tempSequelize.query(
      `SELECT 1 FROM pg_database WHERE datname = '${dbConfig.name}'`
    );
    
    const databaseExists = result[0].length > 0;
    
    if (!databaseExists) {
      await tempSequelize.query(`CREATE DATABASE "${dbConfig.name}";`);
      console.log(`Database '${dbConfig.name}' created successfully.`);
    } else {
      console.log(`Database '${dbConfig.name}' already exists.`);
    }
    
    // Close temporary connection
    await tempSequelize.close();
    
    // Now connect to the specific database
    await sequelize.authenticate();
    console.log('Database connection has been established successfully.');
    
    // Disable database sync due to ER_TOO_MANY_KEYS error
    console.log('Database sync disabled due to ER_TOO_MANY_KEYS error.');
    console.log('Database connection established successfully.');
    
  } catch (error) {
    console.error('Unable to connect to the database:', error);
    process.exit(1);
  }
};

testConnection();

export default sequelize;
export { Op } from 'sequelize';