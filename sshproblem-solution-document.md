# SSH Problem Solution Document

问题1：管理员登录系统后无法正常使用，前端显示"Failed to load data from server"错误，浏览器控制台显示多个API请求失败；解决方案1：1. 代码容错处理：修改了UserController.ts和DepartmentController.ts，添加了适当的错误处理，确保系统在表不存在时能够优雅降级运行；2. 数据库修复：删除了files表中的外键约束，解决了循环依赖问题，创建了courses表、user_course_records表并插入了初始数据；解决时间1：2025-12-10 17:45:00；

问题2：企业管理员登录系统后，人员管理页面无法正常加载用户列表，浏览器控制台显示API请求失败；解决方案2：修改UserController.ts文件，移除不必要的部门查找逻辑，直接返回用户数据，具体包括：1. 修改getAllUsers方法，移除部门查询和映射逻辑；2. 修改getUserById方法，移除部门查询逻辑；解决时间2：2025-12-10 19:50:00；

问题3：企业管理员账号无法修改另一个账号的角色；解决方案3：1. 修复updateUser方法，将is_active参数正确映射到status字段；2. 在getAllUsers、getUserById和updateUser方法中，确保返回的用户数据中包含is_active字段，以便前端正确显示用户状态；解决时间3：2025-12-10 19:54:04；

问题4：所有账户显示为"已停用"状态，企业管理员无法激活用户；解决方案4：修改UserController.ts文件，将is_active参数映射到status字段，并在返回的用户数据中添加is_active字段，具体包括：1. 修改updateUser方法，将is_active参数映射到status字段；2. 在getAllUsers和getUserById方法中添加is_active字段到返回数据中；解决时间4：2025-12-10 19:46:30；