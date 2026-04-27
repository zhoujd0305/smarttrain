import sequelize from '../models/index';

async function addLastAttemptAtColumn() {
  try {
    console.log('Adding last_attempt_at column to exam_results table...');
    
    // Check if column exists
    const [results]: any = await sequelize.query(`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_name = 'exam_results' AND column_name = 'last_attempt_at'
    `);
    
    if (results.length === 0) {
      // Add the column
      await sequelize.query(`
        ALTER TABLE exam_results 
        ADD COLUMN last_attempt_at TIMESTAMP WITH TIME ZONE
      `);
      console.log('✅ last_attempt_at column added successfully');
      
      // Create index for better query performance
      await sequelize.query(`
        CREATE INDEX IF NOT EXISTS idx_exam_results_last_attempt_at 
        ON exam_results(last_attempt_at)
      `);
      console.log('✅ Index created for last_attempt_at column');
    } else {
      console.log('ℹ️ last_attempt_at column already exists');
    }
    
    console.log('Migration completed successfully');
    process.exit(0);
  } catch (error) {
    console.error('Migration failed:', error);
    process.exit(1);
  }
}

addLastAttemptAtColumn();
