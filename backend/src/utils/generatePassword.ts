import bcrypt from 'bcryptjs';
import User from '../models/User';
import sequelize from '../models/index';

// Generate password hash and update admin user
async function generateAndUpdatePassword() {
  try {
    // Generate password hash
    const password = 'Admin@123';
    const hashedPassword = await bcrypt.hash(password, 10);
    console.log('Generated hash:', hashedPassword);
    
    // Connect to database
    await sequelize.authenticate();
    console.log('Connected to database');
    
    // Find or create admin user
    const [user, created] = await User.findOrCreate({
      where: { email: 'admin@example.com' },
      defaults: {
        name: 'Admin',
        password: hashedPassword,
        avatar: 'https://via.placeholder.com/150',
        department: '管理部',
        role: 'ENTERPRISE_ADMIN',
        status: 'active'
      }
    });
    
    if (!created) {
      // Update existing user password
      await user.update({ password: hashedPassword });
      console.log('Updated existing user password');
    } else {
      console.log('Created new admin user');
    }
    
    console.log('Admin user created/updated successfully');
    
  } catch (error) {
    console.error('Error:', error);
  } finally {
    // Close database connection
    await sequelize.close();
  }
}

generateAndUpdatePassword();
