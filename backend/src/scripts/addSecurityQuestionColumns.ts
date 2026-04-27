import sequelize from '../models/index';

async function addSecurityQuestionColumns() {
  try {
    console.log('开始添加密保问题字段...');

    // 检查 security_question 列是否存在
    const [securityQuestionResults]: any = await sequelize.query(`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_name = 'users' AND column_name = 'security_question'
    `);

    if (securityQuestionResults.length === 0) {
      console.log('添加 security_question 列...');
      await sequelize.query(`
        ALTER TABLE users 
        ADD COLUMN security_question VARCHAR(255) NULL
      `);
      console.log('security_question 列添加成功');
    } else {
      console.log('security_question 列已存在');
    }

    // 检查 security_answer 列是否存在
    const [securityAnswerResults]: any = await sequelize.query(`
      SELECT column_name 
      FROM information_schema.columns 
      WHERE table_name = 'users' AND column_name = 'security_answer'
    `);

    if (securityAnswerResults.length === 0) {
      console.log('添加 security_answer 列...');
      await sequelize.query(`
        ALTER TABLE users 
        ADD COLUMN security_answer VARCHAR(255) NULL
      `);
      console.log('security_answer 列添加成功');
    } else {
      console.log('security_answer 列已存在');
    }

    console.log('密保问题字段添加完成！');
    process.exit(0);
  } catch (error) {
    console.error('添加密保问题字段失败:', error);
    process.exit(1);
  }
}

addSecurityQuestionColumns();
