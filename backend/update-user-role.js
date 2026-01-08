const User = require('./src/models/User').default;
const sequelize = require('./src/models/index').default;

async function updateUserRole() {
  try {
    console.log('Connecting to database...');
    await sequelize.authenticate();
    console.log('Database connected successfully.');

    const email = '31admin@newbund.com';
    console.log(`Finding user with email: ${email}`);
    
    const user = await User.findOne({ where: { email } });
    
    if (!user) {
      console.log(`User with email ${email} not found.`);
      return;
    }

    console.log(`Current user role: ${user.role}`);
    console.log(`Updating user role to ENTERPRISE_ADMIN...`);
    
    await user.update({ role: 'ENTERPRISE_ADMIN' });
    
    console.log(`User role updated successfully!`);
    console.log(`New user role: ${user.role}`);
    
  } catch (error) {
    console.error('Error updating user role:', error);
  } finally {
    console.log('Closing database connection...');
    await sequelize.close();
    console.log('Database connection closed.');
  }
}

updateUserRole();