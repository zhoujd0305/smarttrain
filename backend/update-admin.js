const { Sequelize } = require('sequelize');
const User = require('./src/models/User');
const sequelize = require('./src/models/index');

// Update admin@example.com department to 人事行政部
async function updateAdminDepartment() {
  try {
    // Connect to database
    await sequelize.authenticate();
    console.log('Database connected successfully.');
    
    // Find admin user
    const adminUser = await User.findOne({ where: { email: 'admin@example.com' } });
    
    if (adminUser) {
      // Update department
      await adminUser.update({ department: '人事行政部' });
      console.log('Admin department updated to 人事行政部 successfully!');
      
      // Verify update
      const updatedUser = await User.findOne({ where: { email: 'admin@example.com' } });
      console.log('Updated admin details:', {
        email: updatedUser.email,
        department: updatedUser.department,
        role: updatedUser.role
      });
    } else {
      console.log('Admin user not found. Please create admin user first.');
    }
    
    // Close database connection
    await sequelize.close();
  } catch (error) {
    console.error('Error updating admin department:', error);
    process.exit(1);
  }
}

// Run the function
updateAdminDepartment();
