# OA人员信息同步功能文档

## 1. 功能概述

OA人员信息同步功能负责将企业OA系统中的人员数据定期同步到培训系统中，实现两个系统间的人员信息一致性。该功能支持自动定时同步，确保培训系统中的用户数据始终与OA系统保持最新。

## 2. 核心架构

### 2.1 主要组件

| 组件 | 职责 | 位置 |
|------|------|------|
| OASyncService | 核心同步服务，负责从OA拉取部门和用户数据并同步到数据库 | `/backend/src/services/OASyncService.ts` |
| OA_CONFIG | OA同步配置，包含API地址、系统标识等 | `/backend/src/config/oaConfig.ts` |
| cronConfig | 定时任务配置，设置同步执行频率 | `/backend/src/config/cronConfig.ts` |
| User | 用户模型，存储同步后的人员信息 | `/backend/src/models/User.ts` |
| Department | 部门模型，存储部门信息 | `/backend/src/models/Department.ts` |
| DepartmentController | 部门控制器，提供部门相关API | `/backend/src/controllers/DepartmentController.ts` |
| testSync | 手动测试脚本，用于验证同步功能 | `/backend/src/testSync.ts` |
| getDepartments | 部门查询脚本，用于获取所有唯一部门 | `/backend/src/scripts/getDepartments.ts` |

### 2.2 数据流程图

```
OA系统 → [HTTP请求] → OASyncService.fetchAllOADepartments() → [建立映射表] → OASyncService.fetchAllOAUsers() → [解析数据] → OASyncService.syncUsersToDatabase(departmentMap) → [CRUD操作] → 培训系统数据库
```

## 3. 同步流程详解

### 3.1 签名生成

在向OA系统发起请求前，需要生成MD5签名以进行身份验证：

1. **时间处理**：将当前UTC时间转换为北京时间（UTC+8），格式为`YYYYMMDDHHmmss`
2. **签名源字符串**：`系统标识 + 授权密码 + 当前时间`
3. **MD5计算**：对源字符串进行MD5哈希计算，并转换为小写
4. **请求头**：将生成的时间和MD5签名作为请求参数

**关键代码**：
```typescript
// 生成MD5签名
private generateMd5Header() {
  const currentDateTime = dayjs().add(8, 'hour').format('YYYYMMDDHHmmss');
  const md5Source = `${OA_CONFIG.SYSTEM_ID}${OA_CONFIG.D_PASSWORD}${currentDateTime}`;
  const Md5 = crypto.createHash('md5').update(md5Source).digest('hex').toLowerCase();
  return { currentDateTime, Md5 };
}
```

### 3.2 部门数据拉取

在同步用户数据前，先从OA系统拉取部门数据，用于建立部门ID到部门名称的映射：

1. **请求URL**：`http://oa.newbund31.com/api/cube/restful/interface/getModeDataPageList/bm`（固定部门接口地址）
2. **请求方式**：POST
3. **Content-Type**：`application/x-www-form-urlencoded`
4. **请求体**：JSON格式，包含header、operationinfo、mainTable、query和pageInfo
5. **分页参数**：
   - `pageNo`：当前页码（字符串类型）
   - `pageSize`：每页数据量，固定为1000
6. **响应处理**：解析返回的result字段（JSON字符串），提取部门数据
7. **映射表建立**：将部门ID和部门名称存储到Map中，用于后续用户数据同步

**关键代码**：
```typescript
// 从OA系统拉取所有部门数据（支持分页）
async fetchAllOADepartments() {
  // ... 分页逻辑 ...
  const response = await axios.post(
    'http://oa.newbund31.com/api/cube/restful/interface/getModeDataPageList/bm',
    `datajson=${encodeURIComponent(JSON.stringify(requestData))}`,
    { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
  );
  // ... 响应解析 ...
}

// 建立部门映射表
const departmentMap = new Map<string, string>();
for (const dept of departmentList) {
  if (dept.id && dept.departmentname) {
    departmentMap.set(dept.id, dept.departmentname);
  }
}
```

### 3.3 用户数据拉取

采用分页方式从OA系统拉取所有用户数据：

1. **请求URL**：`OA_CONFIG.API_URL`
2. **请求方式**：POST
3. **Content-Type**：`application/x-www-form-urlencoded`
4. **请求体**：JSON格式，包含header、operationinfo、mainTable、query和pageInfo
5. **分页参数**：
   - `pageNo`：当前页码（字符串类型）
   - `pageSize`：每页数据量，固定为1000
6. **响应处理**：解析返回的result字段（JSON字符串），提取用户数据

**关键代码**：
```typescript
// 从OA系统拉取所有用户数据（支持分页）
async fetchAllOAUsers() {
  // ... 分页逻辑 ...
  const response = await axios.post(
    OA_CONFIG.API_URL,
    `datajson=${encodeURIComponent(JSON.stringify(requestData))}`,
    { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }
  );
  // ... 响应解析 ...
}
```

### 3.4 数据同步

将拉取到的OA用户数据同步到培训系统数据库，同时使用部门映射表将部门ID转换为部门名称：

1. **数据过滤**：跳过无效状态的用户，只同步状态为0、1、2、3的人员
2. **用户匹配**：
   - 优先通过`loginId`查找现有用户
   - 若未找到，尝试通过`email`查找
3. **部门映射**：使用部门映射表将`departmentid`转换为部门名称，若映射表中没有该部门ID，使用原始部门ID作为备用
4. **数据更新**：
   - 若用户存在，更新用户信息（name、department、status），其中department字段使用映射后的部门名称
   - 若用户不存在，创建新用户，department字段使用映射后的部门名称
5. **邮箱唯一性处理**：
   - 若OA提供的email已存在，生成带时间戳的唯一email
   - 若OA未提供email，生成默认格式email
6. **密码处理**：默认密码`default_password`，经过bcrypt哈希
7. **头像生成**：使用`ui-avatars.com`根据用户名生成头像

**关键代码**：
```typescript
// 同步用户数据到数据库
async syncUsersToDatabase(oaUserList: any[], departmentMap: Map<string, string>) {
  // ... 遍历处理 ...
  // 只同步状态为0、1、2、3的人员，其他状态的不同步
  const validStatuses = ['0', '1', '2', '3'];
  if (!validStatuses.includes(status)) {
      console.log(`[OA SYNC] Skipping user ${oaLoginid || oaId} with status ${status} (无效状态)`);
      skippedCount++;
      continue;
  }
  
  // 使用部门映射表将departmentid转换为部门名称
  // 如果映射表中没有该departmentid，使用原始departmentid作为备用
  const departmentName = departmentMap.get(departmentid) || departmentid;
  
  // ... 用户匹配与CRUD操作 ...
  // 更新或创建用户时，department字段使用departmentName
}
```

## 4. 定时同步配置

### 4.1 执行频率

通过cron表达式设置同步执行频率，默认配置为每天凌晨1:00执行：

```typescript
// 每天凌晨1:00执行同步任务
cron.schedule(OA_CONFIG.SYNC_INTERVAL, () => {
  syncService.mainSyncTask();
});

// 初始化时执行一次同步
syncService.mainSyncTask();
```

### 4.2 主同步任务流程

主同步任务包含完整的部门和用户同步流程：

1. **部门数据获取**：调用`fetchAllOADepartments()`从OA系统拉取所有部门数据
2. **映射表建立**：将部门ID和部门名称存储到Map中
3. **用户数据获取**：调用`fetchAllOAUsers()`从OA系统拉取所有用户数据
4. **用户数据同步**：调用`syncUsersToDatabase(userList, departmentMap)`将用户数据同步到数据库，并使用部门映射表转换部门名称

**关键代码**：
```typescript
// 主同步任务
async mainSyncTask() {
  console.log('开始执行OA用户数据同步...');
  try {
      // 1. 先获取所有部门数据，建立departmentid到departmentname的映射
      console.log('[OA SYNC] 开始获取部门数据...');
      const departmentList = await this.fetchAllOADepartments();
      
      // 建立部门映射表：departmentid -> departmentname
      const departmentMap = new Map<string, string>();
      for (const dept of departmentList) {
        if (dept.id && dept.departmentname) {
          departmentMap.set(dept.id, dept.departmentname);
        }
      }
      console.log(`[OA SYNC] 建立部门映射表成功，共 ${departmentMap.size} 个部门`);
      
      // 2. 获取所有用户数据
      const userList = await this.fetchAllOAUsers();
      console.log(`从OA系统获取到 ${userList.length} 条用户数据`);
      
      // 3. 同步用户数据到数据库，传入部门映射表
      await this.syncUsersToDatabase(userList, departmentMap);
      console.log('OA用户数据同步完成！');
  } catch (error) {
      console.error('同步主任务失败:', error);
  }
}
```

### 4.3 配置参数

| 参数名 | 类型 | 默认值 | 描述 |
|--------|------|--------|------|
| API_URL | string | `http://oa.newbund31.com/api/cube/restful/interface/getModeDataPageList/ry` | OA系统用户API地址 |
| DEPARTMENT_API_URL | string | `http://oa.newbund31.com/api/cube/restful/interface/getModeDataPageList/bm` | OA系统部门API地址（固定） |
| SYSTEM_ID | string | `AI` | 系统标识，用于身份验证 |
| D_PASSWORD | string | `weaver_oa_31` | 授权密码，用于生成签名 |
| SYNC_INTERVAL | string | `0 1 * * *` | 同步执行频率，cron表达式 |

## 5. 数据映射关系

### 5.1 用户数据映射

| OA系统字段 | 培训系统字段 | 描述 |
|------------|--------------|------|
| id | loginId | OA用户ID，作为培训系统登录ID |
| loginid | - | OA登录ID，辅助字段 |
| lastname | name | 用户名 |
| email | email | 邮箱，确保唯一性 |
| departmentid | department | 部门ID，通过部门映射表转换为部门名称 |
| sex | - | 性别，未使用 |
| status | status | 状态映射：0→active，1→active，2→active，3→active，其他→跳过 |

### 5.2 部门数据映射

| OA系统字段 | 培训系统字段 | 描述 |
|------------|--------------|------|
| id | id | 部门ID，用于建立映射表 |
| departmentname | name | 部门名称，用于显示 |
| parentid | parent_id | 上级部门ID，用于部门层级关系 |
| sort | sort | 部门排序，用于显示顺序 |

## 6. 错误处理机制

### 6.1 网络请求错误

- **处理方式**：记录错误日志，终止当前同步任务
- **影响范围**：当前分页数据同步失败，已获取的数据不会丢失

### 6.2 数据解析错误

- **处理方式**：记录错误日志，跳过当前分页数据
- **影响范围**：当前分页数据同步失败，继续同步下一页

### 6.3 数据库操作错误

- **唯一约束冲突**：
  - 当email已存在时，生成带时间戳的唯一email
  - 重新尝试创建用户
- **其他错误**：记录错误日志，继续处理下一个用户

## 7. 测试与验证

### 7.1 手动测试

使用`testSync.ts`脚本进行手动测试：

```bash
cd backend
node src/testSync.ts
```

### 7.2 日志查看

同步过程中生成详细日志，包含：
- 同步开始/结束时间
- 每页数据获取情况
- 用户同步结果（成功/跳过/失败）
- 错误信息

### 7.3 结果验证

1. **数据库验证**：检查`users`表中是否新增或更新了用户数据
2. **登录验证**：使用OA用户ID作为loginId登录培训系统

## 8. SSO集成

OA同步功能与SSO登录紧密结合：

1. **SSO IP白名单**：允许OA系统IP访问SSO接口
2. **SSO_TOKEN验证**：使用MD5算法验证SSO请求有效性
3. **用户匹配**：SSO登录时优先通过`loginId`查找用户，不存在则创建

**关键配置**：
```typescript
// SSO Configuration
export const SSO_IP_WHITELIST = [
  '10.11.107.12', // OA System IP
  '58.34.190.91',  // New OA System IP
  'localhost',    // Local testing
  '127.0.0.1'     // Local testing
];
```

## 9. 性能优化

1. **分页拉取**：每次拉取1000条数据，避免单次请求数据量过大
2. **批量处理**：减少数据库连接次数，提高同步效率
3. **映射表复用**：部门映射表只建立一次，用于所有用户数据同步
4. **并行执行**：同步过程中，数据库操作与OA请求并行处理
5. **日志分级**：详细记录同步过程，便于问题排查
6. **部门优先**：先同步部门数据，确保用户同步时能正确映射部门名称

## 10. 注意事项

1. **OA系统稳定性**：依赖OA系统API的可用性，建议在OA系统低峰期执行同步
2. **数据一致性**：同步过程中可能出现数据不一致，建议设置合理的同步频率
3. **部门数据变更**：当OA系统部门数据发生变更时，系统会自动更新映射表，无需手动干预
4. **部门层级关系**：目前系统只使用部门ID和名称，未处理部门层级关系，后续可考虑扩展
5. **安全考虑**：
   - 敏感配置信息（如授权密码）通过环境变量或配置文件管理
   - 所有API请求使用HTTPS协议（生产环境）
6. **扩展建议**：
   - 考虑添加同步状态监控，及时发现同步异常
   - 支持增量同步，只同步新增或修改的用户数据
   - 添加同步历史记录，便于追溯同步情况
   - 考虑将部门数据持久化到数据库，支持部门管理功能
   - 支持部门层级关系的同步和显示

## 11. 故障排查

### 11.1 同步失败

- **检查日志**：查看同步日志，定位具体错误信息
- **网络连通性**：验证OA系统API地址是否可访问，包括用户API和部门API
- **签名验证**：检查SYSTEM_ID和D_PASSWORD是否正确
- **数据格式**：确认OA系统返回的数据格式是否符合预期
- **部门API问题**：检查部门API地址是否正确（固定为`http://oa.newbund31.com/api/cube/restful/interface/getModeDataPageList/bm`）
- **部门数据解析**：确认OA返回的部门数据中包含`id`和`departmentname`字段

### 11.2 用户无法登录

- **检查loginId**：确认OA用户ID是否正确同步到loginId字段
- **检查状态**：确认用户状态是否为active
- **检查SSO配置**：验证SSO_IP_WHITELIST是否包含OA系统IP

### 11.3 部门名称显示异常

- **检查部门映射表**：确认部门映射表中是否包含该部门ID
- **检查OA部门数据**：确认OA系统返回的部门数据是否完整
- **检查同步日志**：查看同步过程中是否有部门数据解析错误
- **检查部门ID格式**：确认部门ID在OA系统和培训系统中格式一致

### 11.4 部门数据缺失

- **检查部门API权限**：确认系统有访问OA部门API的权限
- **检查部门API返回**：确认OA部门API返回了正确的数据
- **检查同步日志**：查看是否有部门数据拉取失败的记录
- **检查部门过滤条件**：确认部门数据没有被意外过滤

## 12. 版本历史

| 版本 | 日期 | 变更内容 | 作者 |
|------|------|----------|------|
| v1.0 | 2025-12-19 | 初始版本，实现基础同步功能 | - |
| v1.1 | - | 添加SSO集成，支持OA直接登录 | - |
| v1.2 | - | 优化数据映射，处理邮箱唯一性问题 | - |

## 13. 联系信息

如有问题或建议，请联系系统管理员。