# 消息中心详情弹窗与登录公告弹窗 - 技术方案

## 1. 概述

### 1.1 目标
实现两个功能：
1. **消息详情弹窗**：用户在消息中心点击任意消息卡片，弹出详情弹窗阅读完整内容。
2. **登录公告弹窗**：用户登录成功后，若有未读的系统公告，弹出公告列表弹窗，用户点击"我知道了"后批量标记为已读，后续登录不再弹窗。

### 1.2 改动范围
| 层级 | 文件 | 改动类型 |
|------|------|----------|
| 前端页面 | `pages/PersonalCenter.tsx` | 新增消息详情弹窗 |
| 前端主应用 | `App.tsx` | 新增登录后公告检测与弹窗 |
| 前端 API 服务 | `services/apiService.ts` | 复用现有接口，无需新增端点 |
| 前端 Context | `src/context/NotificationContext.tsx` | 可选：新增批量刷新方法 |
| 后端 | — | **无需改动**，现有 API 完全满足需求 |

---

## 2. 功能一：消息详情弹窗

### 2.1 交互设计

```
用户点击消息卡片
       ↓
  弹出详情弹窗（遮罩层，居中）
       ↓
  ┌─────────────────────────────┐
  │  🔔 [类型图标]  新课程/考试    │ ← 类型标签
  │                             │
  │  标题：新课程发布通知         │ ← 完整标题
  │                             │
  │  内容：                     │ ← 完整内容（可滚动）
  │  您有一门新课程《XXX》已发布  │
  │  ...（长文本不截断）          │
  │                             │
  │  发送者：系统      时间：...  │ ← 元信息
  │                             │
  │  [标记为已读]  [删除]  [关闭] │ ← 操作按钮
  └─────────────────────────────┘
```

### 2.2 状态设计（PersonalCenter.tsx 内）

```typescript
// 新增状态
const [detailModalOpen, setDetailModalOpen] = useState(false);
const [selectedNotification, setSelectedNotification] = useState<NotificationItem | null>(null);
```

### 2.3 数据流

1. **打开弹窗**：用户点击消息卡片 → `onClick={() => { setSelectedNotification(msg); setDetailModalOpen(true); }}`
2. **标记已读**（弹窗内）：点击"标记为已读" → 调用 `toggleReadStatus(selectedNotification.id)` → 成功后更新本地 `selectedNotification.read = true`
3. **删除**（弹窗内）：点击"删除" → 调用 `deleteNotification(selectedNotification.id)` → 成功后关闭弹窗
4. **关闭弹窗**：点击关闭按钮或遮罩层 → `setDetailModalOpen(false); setSelectedNotification(null);`

### 2.4 关键细节
- 弹窗内展示**完整 `content`**，不使用 `line-clamp` 截断
- 内容区域最大高度限制（如 `max-h-[60vh]`），超出滚动
- 弹窗宽度响应式：`w-full max-w-lg`
- 弹窗打开时，若消息为未读，**不自动标记为已读**（保持现有行为，需用户主动操作）
- 操作按钮与卡片上的操作逻辑复用同一套函数

---

## 3. 功能二：登录时系统公告弹窗

### 3.1 交互设计

```
用户登录成功
       ↓
  App.tsx 检测到登录事件
       ↓
  查询未读系统公告（type=announcement, unreadOnly=true）
       ↓
  ┌─────────────────────────────┐
  │  📢 系统公告（3条未读）       │ ← 标题
  │                             │
  │  ┌───────────────────────┐  │
  │  │ 【系统公告】关于XXX的通知 │  │ ← 公告1（可展开/完整展示）
  │  │ 内容摘要...             │  │
  │  │ 发布时间：2026-06-05    │  │
  │  └───────────────────────┘  │
  │  ┌───────────────────────┐  │
  │  │ 【系统公告】关于YYY的通知 │  │ ← 公告2
  │  │ ...                   │  │
  │  └───────────────────────┘  │
  │                             │
  │       [我知道了]             │ ← 底部固定按钮
  └─────────────────────────────┘
       ↓
  点击"我知道了"
       ↓
  批量标记所有弹窗内公告为已读
       ↓
  关闭弹窗，刷新未读数
```

### 3.2 状态设计（App.tsx 内）

```typescript
// 新增状态
const [announcementModalOpen, setAnnouncementModalOpen] = useState(false);
const [unreadAnnouncements, setUnreadAnnouncements] = useState<NotificationItem[]>([]);
const hasCheckedAnnouncementsRef = useRef(false); // 防止重复检查
```

### 3.3 登录检测机制（核心状态管理）

问题：页面刷新时 `isAuthenticated` 也会从 `false` 变为 `true`（AuthContext 恢复 token），不能简单监听 `isAuthenticated` 变化。

**解决方案**：

```
┌─────────────────────────────────────────────────────────────┐
│  登录流程（Login.tsx / AuthContext）                          │
│                                                             │
│  1. 用户输入密码点击登录                                       │
│  2. AuthContext.login() 调用 /api/users/login                │
│  3. 登录成功 → localStorage.setItem('token', ...)            │
│  4. 新增：sessionStorage.setItem('justLoggedIn', 'true')    │
│                                                             │
│  SSO 登录同理，在 ssoLogin() 成功后设置标志                   │
└─────────────────────────────────────────────────────────────┘
                              ↓
┌─────────────────────────────────────────────────────────────┐
│  App.tsx 检测逻辑（useEffect）                                │
│                                                             │
│  useEffect(() => {                                           │
│    if (isAuthenticated &&                                    │
│        sessionStorage.getItem('justLoggedIn') === 'true' &&  │
│        !hasCheckedAnnouncementsRef.current) {                │
│                                                             │
│      sessionStorage.removeItem('justLoggedIn');             │
│      hasCheckedAnnouncementsRef.current = true;             │
│                                                             │
│      // 查询未读公告                                          │
│      fetchUnreadAnnouncements();                             │
│    }                                                         │
│  }, [isAuthenticated]);                                      │
└─────────────────────────────────────────────────────────────┘
```

**为什么用 `sessionStorage` + `useRef` 双层防护？**
- `sessionStorage`：区分"登录"和"刷新"，关闭标签页即清除
- `useRef`：防止同一渲染周期内多次触发（如 StrictMode 双重执行）
- 不依赖时间戳或复杂的状态机，简单可靠

### 3.4 API 复用策略

无需新增后端接口，复用现有 `GET /api/notifications`：

```typescript
// 在 App.tsx 中查询未读公告
const response = await notificationApi.getNotifications({
  type: 'announcement',
  unreadOnly: true,
  page: 1,
  limit: 50  // 足够展示近期公告
});

if (response.notifications.length > 0) {
  setUnreadAnnouncements(response.notifications);
  setAnnouncementModalOpen(true);
}
```

**确认后端支持**：
- `NotificationController.getNotifications()` 已支持 `type=announcement`（映射为 `type='system' && title LIKE '【系统公告】%'`）
- 已支持 `unreadOnly=true`
- 已支持分页参数 `page` 和 `limit`

### 3.5 "我知道了"处理流程

```typescript
const handleAcknowledgeAnnouncements = async () => {
  try {
    // 1. 批量标记公告为已读
    await notificationApi.markAllAsRead('announcement');

    // 2. 关闭弹窗
    setAnnouncementModalOpen(false);
    setUnreadAnnouncements([]);

    // 3. 刷新全局未读数（更新铃铛红点）
    await fetchUnreadCount();
  } catch (error) {
    console.error('Failed to acknowledge announcements:', error);
  }
};
```

**注意**：`markAllAsRead('announcement')` 会将该用户**所有未读公告**标记为已读，包括本次弹窗展示的和未展示的。这是合理行为——用户点击"我知道了"意味着已知晓所有公告。

### 3.6 弹窗内公告列表展示

每条公告展示：
- 标题（去除 `【系统公告】` 前缀，或直接展示）
- 完整内容（若内容过长，单条公告区域内可滚动）
- 发布时间

列表整体最大高度限制，超出滚动。底部固定"我知道了"按钮。

---

## 4. 全局状态影响与同步

### 4.1 未读数同步
- `NotificationContext` 已提供 `fetchUnreadCount()` 用于刷新铃铛红点
- 消息详情弹窗内的"标记已读/删除"操作后，需要调用 `fetchUnreadCount()` 同步全局状态
- 登录公告弹窗"我知道了"后，同样需要调用 `fetchUnreadCount()`

### 4.2 PersonalCenter 内部状态同步
- `PersonalCenter.tsx` 通过 `onUnreadCountChange` prop 接收外部传入的刷新函数
- 弹窗内的操作（标记已读/删除）完成后，除了更新本地 `notifications` 数组，还需调用 `onUnreadCountChange()`

---

## 5. 组件设计

### 5.1 消息详情弹窗（内嵌于 PersonalCenter.tsx）

```tsx
{detailModalOpen && selectedNotification && (
  <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
    <div className="bg-white rounded-2xl w-full max-w-lg max-h-[85vh] flex flex-col shadow-xl">
      {/* 头部 */}
      <div className="flex items-center justify-between p-5 border-b border-gray-100">
        <div className="flex items-center gap-2">
          {/* 类型图标 */}
          <span className="...">{类型标签}</span>
        </div>
        <button onClick={closeDetailModal}><i className="fas fa-times"></i></button>
      </div>

      {/* 内容区（可滚动） */}
      <div className="flex-1 overflow-y-auto p-5">
        <h3 className="text-lg font-bold text-gray-900 mb-3">{title}</h3>
        <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap">{content}</p>
        <div className="mt-4 text-xs text-gray-400">{sender} · {timestamp}</div>
      </div>

      {/* 底部操作 */}
      <div className="flex justify-end gap-2 p-4 border-t border-gray-100">
        <button onClick={markReadInModal}>标记为已读</button>
        <button onClick={deleteInModal} className="text-red-500">删除</button>
      </div>
    </div>
  </div>
)}
```

### 5.2 登录公告弹窗（内嵌于 App.tsx）

```tsx
{announcementModalOpen && unreadAnnouncements.length > 0 && (
  <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: 'rgba(0,0,0,0.5)', backdropFilter: 'blur(4px)' }}>
    <div className="bg-white rounded-2xl w-full max-w-xl max-h-[85vh] flex flex-col shadow-xl">
      {/* 头部 */}
      <div className="flex items-center justify-between p-5 border-b border-gray-100">
        <h3 className="text-lg font-bold text-gray-900">
          <i className="fas fa-bullhorn text-orange-500 mr-2"></i>
          系统公告（{unreadAnnouncements.length}条未读）
        </h3>
      </div>

      {/* 公告列表（可滚动） */}
      <div className="flex-1 overflow-y-auto p-5 space-y-4">
        {unreadAnnouncements.map(ann => (
          <div key={ann.id} className="bg-orange-50/50 rounded-xl p-4 border border-orange-100">
            <h4 className="text-sm font-bold text-gray-900 mb-2">{ann.title}</h4>
            <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap">{ann.content}</p>
            <p className="text-xs text-gray-400 mt-2">{ann.timestamp}</p>
          </div>
        ))}
      </div>

      {/* 底部固定按钮 */}
      <div className="p-4 border-t border-gray-100">
        <button
          onClick={handleAcknowledgeAnnouncements}
          className="w-full py-2.5 bg-[#c41e3a] text-white rounded-lg font-medium hover:bg-[#a31830] transition-colors"
        >
          我知道了
        </button>
      </div>
    </div>
  </div>
)}
```

---

## 6. 边界情况处理

| 场景 | 处理方案 |
|------|----------|
| 用户关闭公告弹窗（点击遮罩/X）但未点"我知道了" | 弹窗**不提供**遮罩层关闭和X按钮，只能点击"我知道了"关闭，强制用户确认 |
| 登录后有几十条未读公告 | 弹窗列表区域滚动，限制 `max-h-[60vh]`，"我知道了"按钮固定底部 |
| 用户从 SSO 登录 | 在 `AuthContext.ssoLogin()` 成功后同样设置 `justLoggedIn` 标志 |
| 用户在消息中心手动标记公告已读后，再次登录 | 由于 `read=true`，查询结果为空，不弹窗 |
| 网络异常导致查询未读公告失败 | 静默失败，不影响用户正常使用，仅 `console.error` 记录 |
| 网络异常导致批量标记已读失败 | 弹窗不关闭，显示错误提示，允许用户重试 |
| 同一用户多标签页登录 | `sessionStorage` 按标签页隔离，每个标签页独立检测 |

---

## 7. 工作量评估

| 任务 | 预估时间 |
|------|----------|
| 消息详情弹窗（PersonalCenter.tsx） | 1h |
| 登录公告弹窗（App.tsx） | 1.5h |
| AuthContext 登录标志设置 | 0.5h |
| 联调与边界测试 | 1h |
| **总计** | **~4h** |

---

## 8. 风险与规避

| 风险 | 规避方案 |
|------|----------|
| `sessionStorage` 在某些浏览器隐私模式下行为异常 | 使用 `try-catch` 包裹读写操作，失败时静默跳过弹窗检测 |
| `markAllAsRead('announcement')` 误将非公告类 system 通知标记已读 | 后端 `markAllAsRead` 对 `type='announcement'` 的 where 条件已正确映射为 `type='system' AND title LIKE '【系统公告】%'`，安全 |
| PersonalCenter.tsx 文件过大，新增弹窗增加复杂度 | 弹窗代码内嵌但逻辑独立，不改动现有消息列表逻辑，风险可控 |
