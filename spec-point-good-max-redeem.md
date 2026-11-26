# 积分商品兑换次数限制功能规格说明

## 1. 需求背景

当前积分商城中，每个商品可以被用户无限次兑换（只要有足够积分和库存）。现在需要添加一个字段，允许管理员设置每个用户最多可兑换的次数。

### 核心需求
- 管理员创建/编辑商品时，可设置"每人限兑次数"
- 用户兑换时检查是否超过限制
- 商品发布后仍可修改兑换次数上限
- 修改后立即生效

---

## 2. 数据库变更

### 2.1 表结构修改
在 `point_goods` 表添加字段：

```sql
ALTER TABLE point_goods 
ADD COLUMN IF NOT EXISTS max_redeem_count INTEGER DEFAULT 1 NOT NULL;
```

**字段说明：**
- 类型：`INTEGER`
- 默认值：`1`（保持与当前行为一致）
- 约束：`NOT NULL`
- 特殊值：`0` 表示不限制兑换次数

**执行方式：**
- PostgreSQL 中 `ADD COLUMN ... DEFAULT` 是元数据操作，**不锁表、不重写数据**
- 可在线执行，无需停机

### 2.2 SQL 脚本更新
更新 `/backend/src/models/init-point-tables.sql`，在 `point_goods` 表定义中添加：
```sql
max_redeem_count INTEGER NOT NULL DEFAULT 1,
```

---

## 3. 后端代码修改

### 3.1 数据模型
**文件：** `/backend/src/models/PointGood.ts`

**修改内容：**
1. 添加类属性声明：
```typescript
public maxRedeemCount!: number;
```

2. 在 `init` 方法中添加字段定义：
```typescript
maxRedeemCount: {
  type: DataTypes.INTEGER,
  allowNull: false,
  defaultValue: 1,
  field: 'max_redeem_count',
  validate: {
    min: 0,
  },
},
```

### 3.2 兑换逻辑
**文件：** `/backend/src/services/PointService.ts`

**修改 `redeemGood` 方法，在检查库存后添加：**

```typescript
// 检查用户兑换次数限制
if (good.maxRedeemCount > 0) {
  const redeemedCount = await PointOrder.count({
    where: { 
      userId, 
      goodId, 
      isDeleted: false 
    },
    transaction: t
  });
  
  if (redeemedCount >= good.maxRedeemCount) {
    throw new Error(`您已达到该商品的兑换上限（最多${good.maxRedeemCount}次）`);
  }
}
```

**位置：** 在检查库存（第 306-308 行）之后，检查用户积分（第 317-319 行）之前

### 3.3 控制器
**文件：** `/backend/src/controllers/PointController.ts`

**修改 `createGood` 方法（第 150-184 行）：**
```typescript
const { name, imageUrl, cost, stock, status, description, maxRedeemCount } = req.body;

const good = await PointGood.create({
  name,
  imageUrl,
  cost,
  stock,
  status,
  description,
  maxRedeemCount: maxRedeemCount ?? 1  // 默认值为 1
});
```

**修改 `updateGood` 方法（第 189-235 行）：**
```typescript
const { id } = req.params;
const { name, imageUrl, cost, stock, status, description, maxRedeemCount } = req.body;

// ... 省略中间代码 ...

await good.update({
  name,
  imageUrl,
  cost,
  stock,
  status,
  description,
  maxRedeemCount  // 允许更新兑换次数限制
});
```

---

## 4. 前端代码修改

### 4.1 管理员页面 - 商品表单
**文件：** `/pages/AdminCenter.tsx`

**修改 `handleSaveGood` 方法（第 1850-1935 行）：**

在 `goodData` 对象中添加：
```typescript
const goodData = {
  name: editingGood.name || '',
  imageUrl: editingGood.imageUrl || '',
  cost: editingGood.cost || 0,
  stock: editingGood.stock || 0,
  description: editingGood.description || '',
  status: editingGood.status || 'ON_SHELF',
  maxRedeemCount: editingGood.maxRedeemCount ?? 1  // 新增字段
};
```

**修改商品编辑弹窗（约第 3373 行开始）：**

在商品描述输入框之后添加：
```tsx
<div>
  <label className="block text-sm font-medium text-gray-700 mb-1">
    每人限兑次数
  </label>
  <input
    type="number"
    min="0"
    value={editingGood?.maxRedeemCount ?? 1}
    onChange={(e) => setEditingGood({ 
      ...(editingGood || {}), 
      maxRedeemCount: parseInt(e.target.value) || 0 
    } as any)}
    className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500"
    placeholder="0表示不限制"
  />
  <p className="text-xs text-gray-500 mt-1">
    0表示不限制，每个用户最多可兑换的次数
  </p>
</div>
```

### 4.2 用户页面 - 商品展示
**文件：** `/src/pages/GrowthCenter/GrowthMall.tsx`

**修改 PointGood 接口（第 4-14 行）：**
```typescript
interface PointGood {
  id: number;
  name: string;
  imageUrl: string;
  cost: number;
  stock: number;
  status: 'ON_SHELF' | 'OFF_SHELF';
  description: string;
  maxRedeemCount: number;  // 新增字段
  createdAt: string;
  updatedAt: string;
}
```

**修改商品卡片展示（约第 256-317 行）：**

在库存显示之后添加兑换次数限制提示：
```tsx
{good.maxRedeemCount > 0 && (
  <span className="text-sm" style={{ color: 'var(--text-muted)' }}>
    限兑{good.maxRedeemCount}次
  </span>
)}
```

**修改兑换按钮逻辑（第 302-314 行）：**

添加兑换次数检查，需要：
1. 获取用户已兑换该商品的次数（从订单列表统计）
2. 如果达到上限，禁用按钮并提示

```tsx
// 计算用户已兑换次数
const userRedeemedCount = orders.filter(
  o => o.goodId === good.id && !o.isDeleted
).length;
const isRedeemLimitReached = good.maxRedeemCount > 0 && 
  userRedeemedCount >= good.maxRedeemCount;

// 按钮禁用条件
disabled={
  good.stock === 0 || 
  pointBalance < good.cost || 
  isRedeemLimitReached
}

// 按钮文字
{good.stock === 0 
  ? '已抢光' 
  : isRedeemLimitReached
    ? '已达兑换上限'
    : pointBalance < good.cost 
      ? `还差${good.cost - pointBalance}分` 
      : '立即兑换'}
```

---

## 5. API 接口变更

### 5.1 创建商品
**POST** `/api/points/admin/goods`

请求体新增字段：
```json
{
  "name": "商品名称",
  "imageUrl": "/path/to/image.jpg",
  "cost": 100,
  "stock": 50,
  "status": "ON_SHELF",
  "description": "商品描述",
  "maxRedeemCount": 3  // 新增：每人限兑次数，0表示不限制
}
```

### 5.2 更新商品
**PUT** `/api/points/admin/goods/:id`

请求体新增字段：
```json
{
  "maxRedeemCount": 5  // 新增：可修改兑换次数限制
}
```

### 5.3 获取商品列表
**GET** `/api/points/goods`

响应体新增字段：
```json
{
  "goods": [
    {
      "id": 1,
      "name": "商品名称",
      "maxRedeemCount": 3  // 新增
    }
  ]
}
```

---

## 6. 部署步骤

### 6.1 数据库迁移（在线执行）
```bash
# 连接到数据库执行
psql -U your_user -d your_database -c "
ALTER TABLE point_goods 
ADD COLUMN IF NOT EXISTS max_redeem_count INTEGER DEFAULT 1 NOT NULL;
"
```

### 6.2 部署顺序
1. **先执行数据库迁移**（在线，无需停机）
2. **部署后端代码**
3. **部署前端代码**

**注意：** 三步之间任何时刻系统都能正常运行，不会出现不兼容的中间状态。

---

## 7. 兼容性说明

### 7.1 向后兼容
- 现有商品自动获得 `max_redeem_count = 1` 的默认值
- 由于当前没有兑换次数检查，现有行为不受影响
- 新字段有默认值，不会导致空值错误

### 7.2 数据一致性
- 使用数据库事务保证兑换操作的原子性
- 兑换次数检查在事务内执行，避免并发问题

### 7.3 特殊场景处理
- **修改兑换次数上限：**
  - 如果新上限 < 已兑换次数：用户不能再兑换，但已兑换的记录保留
  - 如果新上限 > 已兑换次数：用户可以继续兑换直到达到新上限
  - 如果新上限 = 0：取消限制，用户可无限兑换

---

## 8. 测试要点

### 8.1 功能测试
- [ ] 创建商品时设置兑换次数限制
- [ ] 编辑商品时修改兑换次数限制
- [ ] 用户兑换时检查次数限制
- [ ] 达到上限后按钮禁用并提示
- [ ] 修改上限后立即生效

### 8.2 边界测试
- [ ] 设置为 0（不限制）
- [ ] 设置为 1（只能兑换一次）
- [ ] 修改上限从 1 到 3
- [ ] 修改上限从 3 到 1（已兑换 2 次）

### 8.3 并发测试
- [ ] 多个用户同时兑换同一商品
- [ ] 同一用户快速连续点击兑换

---

## 9. 修改文件清单

### 后端
1. `/backend/src/models/PointGood.ts` - 添加 maxRedeemCount 字段
2. `/backend/src/models/init-point-tables.sql` - 数据库迁移脚本
3. `/backend/src/services/PointService.ts` - 添加兑换次数检查
4. `/backend/src/controllers/PointController.ts` - 接收新字段

### 前端
5. `/pages/AdminCenter.tsx` - 管理员商品表单
6. `/src/pages/GrowthCenter/GrowthMall.tsx` - 用户商品展示

---

## 10. 风险评估

### 10.1 低风险
- 数据库字段添加有默认值，不影响现有数据
- 代码修改向后兼容
- 可在线部署，无需停机

### 10.2 注意事项
- 确保数据库迁移脚本正确执行
- 测试时注意并发场景
- 监控兑换失败率是否有异常上升

---

**文档版本：** v1.0  
**创建日期：** 2026-07-13  
**状态：** 待审批
