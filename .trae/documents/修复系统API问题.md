## 问题分析
1. **错误现象**：管理员登录后无法正常使用系统，前端显示"Failed to load data from server"错误
2. **根本原因**：数据库中缺少`departments`表，导致所有涉及部门查询的API都失败
3. **受影响的方法**：
   - UserController.ts: `getProfile`, `getAllUsers`, `getUserById`
   - DepartmentController.ts: 所有方法

## 修复方案
1. **修改UserController.ts**：
   - 为`getAllUsers`方法添加try-catch块，处理部门表不存在的情况
   - 确保现有方法的错误处理逻辑正确

2. **修改DepartmentController.ts**：
   - 为所有方法添加适当的错误处理，在部门表不存在时返回合理的响应
   - 确保API不会因为表不存在而崩溃

3. **修复原则**：
   - 采用与`getUserStats`和`startLearning`方法类似的容错模式
   - 当部门表不存在时，返回默认数据或空数组，确保系统能够正常运行
   - 保持前端兼容性，不破坏现有功能

## 预期效果
修复后，管理员登录系统后能够正常使用所有功能，即使数据库中缺少`departments`表，系统也能优雅降级运行。