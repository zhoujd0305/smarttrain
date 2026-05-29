# KnowledgeStack Chat Widget 集成方案（Spec）

> 状态：待审批  
> 撰写日期：2026-05-27  
> 关联文档：`docs/Chat Widget(2).pdf`

---

## 1. 背景与目标

### 1.1 背景

前滩31智能培训平台目前在交流中心（`CommunicationCenter`）内建有一个 AI 互动 Tab，调用 `services/deepseekService.ts` 中的 `chatWithTutor()` 直连阿里云通义千问（`qwen3.5-plus`），提供通用的 AI 问答能力，不基于企业知识库。

KnowledgeStack（KS）已部署在企业内网（`ks2.newbund31.com:58443`），提供基于企业自有文档的 RAG 问答能力。KS Chat Widget 通过一行脚本即可集成，运行在独立 iframe 中。

### 1.2 目标

将 KnowledgeStack Chat Widget 集成到培训平台的**交流中心 AI 互动 Tab**中：
- 用户进入交流中心 → 点击"AI互动"Tab → 看到引导页 → 点击"向知识库助手提问"按钮 → **弹出模态框** → 模态框内加载并显示 KS Widget Chat。
- **全局不显示浮动气泡**，Widget 仅在弹窗内生效。
- **使用单一 API Key**，不对接部门权限隔离。

---

## 2. 现状调研

### 2.1 交流中心 AI 互动 Tab

- **位置**：`pages/CommunicationCenter.tsx`，`activeTab === 'ai'`（约第 1317-1390 行）。
- **现状**：完全自包含的聊天 UI，本地状态管理，直接调用 `chatWithTutor()` 连接阿里云通义千问。
- **问题**：当前 AI 问答是通用大模型，不基于企业知识库，无法引用企业内部文档作答。

### 2.2 前端技术约束

- **构建工具**：Vite，`index.html` 在根目录，`public/` 目录下文件会被原样复制到 `dist/`（不经过构建处理）。
- **CSP**：后端 `backend/src/app.ts` 通过 Helmet 配置了 `Content-Security-Policy`，当前 `scriptSrc` 未包含 `ks2.newbund31.com:58443`。
- **iframe 先例**：项目中已使用 iframe（Google Docs Viewer 文档预览）。
- **环境变量**：前端使用 `.env.local`，Vite 默认只暴露以 `VITE_` 开头的变量。

### 2.3 KnowledgeStack Chat Widget 技术特征

| 特性 | 说明 |
|------|------|
| 加载方式 | `<script src=".../loader.js" async crossorigin="anonymous">` |
| 渲染方式 | iframe 沙箱，与宿主页面样式隔离 |
| 必需配置 | `data-api-key`（Service Account Key） |
| 可选配置 | `data-position`、`data-color`、`data-locale`、`data-allowed-origins` |
| 语言 | `data-locale="zh"` 切换中文 |
| 位置 | `bottom-right`（默认）或 `bottom-left` |

---

## 3. 集成方案：弹窗 + iframe 内嵌 Widget

### 3.1 设计思路

不在全局加载 Widget，也不在页面内显示浮动气泡。改为：

1. 创建一个独立的静态页面 `public/ks-widget.html`，作为 Widget 的"容器"。
2. 该容器页面不硬编码 API Key，而是通过 `postMessage` 从父窗口接收配置后，动态创建 `<script>` 标签加载 Widget。
3. 交流中心 AI Tab 的内容从"自建聊天 UI"改造为**引导页**（标题、说明、"开始提问"按钮）。
4. 点击按钮后弹出模态框，模态框内用 `<iframe>` 加载 `public/ks-widget.html`。
5. 弹窗打开后，父窗口（React 组件）通过 `iframe.contentWindow.postMessage` 发送 API Key 和样式配置。
6. 关闭弹窗即销毁 iframe，Widget 随之卸载。

```
用户路径：
交流中心 → AI互动 Tab → [引导页] → 点击"向知识库助手提问" → [弹出模态框] 
→ iframe 加载 Widget → 点击气泡展开聊天面板 → 提问
```

### 3.2 为什么选择 iframe + postMessage

| 对比维度 | 全局浮动气泡 | iframe 内嵌（本方案） |
|----------|------------|---------------------|
| 全局干扰 | 所有页面右下角都有气泡 | 仅在弹窗内出现，零干扰 |
| 样式隔离 | Widget 自身 iframe 隔离，但气泡定位在全局视口 | 气泡定位在 iframe 视口内，完全隔离 |
| API Key 安全 | 硬编码在 `index.html` 中，所有用户可见 | 通过 `postMessage` 运行时传递，不出现在静态文件源码中 |
| 实现复杂度 | 低，但需处理与其他页面的冲突 | 中，但完全可控 |
| 与现有 AI Tab 的关系 | 功能重复，需额外决策如何处理 Tab | 天然契合"点击后弹出"的需求 |

### 3.3 为什么不用 Blob URL 或 data URL

Blob URL 的 origin 为 `null`，Widget 的 `data-allowed-origins` 域名校验可能因此失败。使用同域的 `public/ks-widget.html` 可确保 origin 一致，避免兼容风险。

---

## 4. 详细设计

### 4.1 新增文件：`public/ks-widget.html`

静态 HTML 文件，作为 iframe 的 `src`。内容如下（概念代码）：

```html
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>企业知识库助手</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    html, body { width: 100%; height: 100%; overflow: hidden; background: #fdf8f8; }
    #loading { 
      display: flex; align-items: center; justify-content: center; 
      height: 100%; color: #c41e3a; font-family: 'Noto Sans SC', sans-serif; 
    }
  </style>
</head>
<body>
  <div id="loading">正在加载 AI 助手...</div>
  <script>
    // 监听父窗口通过 postMessage 发来的配置
    function initWidget(event) {
      if (event.data && event.data.type === 'KS_WIDGET_CONFIG') {
        window.removeEventListener('message', initWidget);
        const cfg = event.data.config;
        const s = document.createElement('script');
        s.src = 'https://ks2.newbund31.com:58443/widget/v1/loader.js';
        s.async = true;
        s.crossOrigin = 'anonymous';
        s.setAttribute('data-api-key', cfg.apiKey);
        s.setAttribute('data-position', 'bottom-right');
        s.setAttribute('data-color', cfg.color || '#c41e3a');
        s.setAttribute('data-locale', 'zh');
        if (cfg.allowedOrigins) {
          s.setAttribute('data-allowed-origins', cfg.allowedOrigins);
        }
        document.body.appendChild(s);
        document.getElementById('loading').style.display = 'none';
      }
    }
    window.addEventListener('message', initWidget);
    // 通知父窗口：iframe 已准备好接收配置
    window.parent.postMessage({ type: 'KS_WIDGET_READY' }, '*');
  </script>
</body>
</html>
```

**说明**：
- 不硬编码 API Key，完全依赖运行时 `postMessage` 注入。
- `public/` 目录下文件会被 Vite 原样复制到 `dist/`，无需构建处理。
- iframe 内独立文档加载外部脚本，不受主页面 CSP `script-src` 限制（iframe 有自己的文档上下文）。

### 4.2 修改文件：`pages/CommunicationCenter.tsx`

#### 步骤 1：移除自建 AI 聊天状态和方法

删除以下状态和逻辑：
- `messages` 状态及初始欢迎语
- `inputText` 状态
- `loading` 状态
- `messagesEndRef` ref
- `handleSend` 方法（约 607-645 行）
- `useEffect` 中 `messagesEndRef` 的自动滚动

#### 步骤 2：新增弹窗状态

```typescript
const [showKsModal, setShowKsModal] = useState(false);
const [ksConfigLoading, setKsConfigLoading] = useState(false);
const ksIframeRef = useRef<HTMLIFrameElement>(null);
```

#### 步骤 3：改造 `activeTab === 'ai'` 渲染内容

从自建聊天 UI 替换为引导页：

```tsx
{activeTab === 'ai' && (
  <div className="h-full flex flex-col items-center justify-center py-12">
    <div className="text-center mb-8">
      <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-4">
        <i className="fas fa-robot text-2xl text-primary"></i>
      </div>
      <h2 className="text-2xl font-bold mb-3" style={{ color: 'var(--text-primary)' }}>
        企业知识库助手
      </h2>
      <p className="text-gray-500 max-w-md mx-auto leading-relaxed">
        基于企业文档和培训资料的智能问答助手，可为您提供带引用来源的精准回答。
      </p>
    </div>
    <button
      onClick={() => setShowKsModal(true)}
      className="px-8 py-3 rounded-full font-medium text-white transition-all hover:shadow-lg"
      style={{ background: '#c41e3a' }}
    >
      <i className="fas fa-comment-dots mr-2"></i>
      向知识库助手提问
    </button>
  </div>
)}
```

#### 步骤 4：新增弹窗组件

弹窗使用固定定位遮罩层，内部 iframe 占满剩余空间：

```tsx
{showKsModal && (
  <div className="fixed inset-0 z-50 flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.5)' }}>
    <div className="bg-white rounded-xl shadow-xl flex flex-col overflow-hidden"
         style={{ width: '90vw', maxWidth: '800px', height: '80vh', maxHeight: '700px' }}>
      {/* 弹窗头部 */}
      <div className="flex items-center justify-between px-5 py-3 border-b" style={{ borderColor: 'var(--bg-tertiary)' }}>
        <div className="flex items-center gap-2">
          <i className="fas fa-robot text-primary"></i>
          <h3 className="font-semibold" style={{ color: 'var(--text-primary)' }}>企业知识库助手</h3>
        </div>
        <button
          onClick={() => setShowKsModal(false)}
          className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-gray-100 transition-colors"
        >
          <i className="fas fa-times text-gray-500"></i>
        </button>
      </div>
      {/* iframe 容器 */}
      <div className="flex-1 overflow-hidden bg-white">
        <iframe
          ref={ksIframeRef}
          src="/ks-widget.html"
          className="w-full h-full border-0"
          sandbox="allow-scripts allow-same-origin"
          title="KnowledgeStack AI 助手"
        />
      </div>
    </div>
  </div>
)}
```

#### 步骤 5：通过 postMessage 向 iframe 发送配置

```tsx
useEffect(() => {
  if (!showKsModal || !ksIframeRef.current) return;

  const iframe = ksIframeRef.current;
  const sendConfig = () => {
    iframe.contentWindow?.postMessage({
      type: 'KS_WIDGET_CONFIG',
      config: {
        apiKey: import.meta.env.VITE_KS_WIDGET_API_KEY,
        color: '#c41e3a',
        allowedOrigins: window.location.origin
      }
    }, '*');
  };

  if (iframe.contentWindow && iframe.contentWindow !== window) {
    sendConfig();
  } else {
    iframe.onload = sendConfig;
  }

  return () => { iframe.onload = null; };
}, [showKsModal]);
```

**注意**：`import.meta.env.VITE_KS_WIDGET_API_KEY` 是 Vite 环境变量的标准读取方式。

### 4.3 环境变量配置

前端 `.env.local` 新增：

```
VITE_KS_WIDGET_API_KEY=ks_live_xxxxxx
```

> API Key 由用户后续提供，集成时填入。

### 4.4 CSP 安全策略（可选但建议）

虽然 iframe 内独立文档通常不受主页面 CSP 限制，但为保险起见（防止某些中间件或 Nginx 全局添加 CSP），建议在后端 `backend/src/app.ts` 的 Helmet CSP 配置中，将 `ks2.newbund31.com:58443` 加入 `scriptSrc`：

```typescript
scriptSrc: [
  "'self'",
  "'unsafe-inline'",
  // ... 原有域名
  'https://ks2.newbund31.com:58443',  // <-- 新增
],
```

### 4.5 清理遗留代码

若确认 `chatWithTutor` 不再被任何组件使用（仅 `CommunicationCenter.tsx` 和 `AIInteraction.tsx` 使用过），可：

- **可选删除**：`pages/AIInteraction.tsx`（当前无入口）及其在 `App.tsx` 的 import。
- **可选清理**：`services/deepseekService.ts` 中的 `chatWithTutor` 函数（但 `generateVideoScript` 和 `generateExamQuestions` 仍在使用，**不可删除整个文件**）。

> 是否清理遗留代码在本次集成中优先级较低，可作为后续优化项。

---

## 5. 改造清单

| 序号 | 文件 | 操作 | 修改内容 |
|------|------|------|----------|
| 1 | `public/ks-widget.html` | **新增** | Widget 载体页面，通过 `postMessage` 接收配置，动态创建 script 标签加载 Widget |
| 2 | `pages/CommunicationCenter.tsx` | **修改** | 1. 移除自建聊天状态（`messages`、`inputText`、`loading`、`messagesEndRef`、`handleSend`）；2. `activeTab === 'ai'` 渲染内容改为引导页 + "提问"按钮；3. 新增 `showKsModal` 状态、`ksIframeRef` ref、弹窗 JSX、`useEffect` postMessage 逻辑 |
| 3 | `/.env.local` | **修改** | 新增 `VITE_KS_WIDGET_API_KEY` |
| 4 | `backend/src/app.ts` | **可选修改** | Helmet CSP `scriptSrc` 追加 `https://ks2.newbund31.com:58443` |
| 5 | `pages/AIInteraction.tsx` | **可选删除** | 当前无入口，可清理 |
| 6 | `App.tsx` | **可选修改** | 如删除 `AIInteraction.tsx`，同步移除其 import |

---

## 6. 待确认事项

以下问题将直接影响代码实现细节，请在审批前确认：

### 6.1 弹窗尺寸

计划弹窗尺寸为：桌面端 `800px × 700px`（最大不超过 `90vw × 80vh`），移动端全屏。是否合适？

### 6.2 样式配置

- Widget 气泡颜色是否使用项目主题色 `#c41e3a`？
- 弹窗关闭按钮、标题等是否沿用项目现有风格（粉/红色系）？
- 引导页的图标和文案是否需要调整？

### 6.3 API Key 与域名

- **API Key**：请提供测试环境和生产环境的 `VITE_KS_WIDGET_API_KEY`，或告知获取方式。
- **`data-allowed-origins`**：计划配置为当前页面 origin（`window.location.origin`），即开发环境 `https://localhost:8920`、生产环境 `https://learning.newbund31.com`。是否需要额外添加其他域名（如测试环境）？

---

## 7. 风险评估

| 风险 | 等级 | 说明与缓解 |
|------|------|-----------|
| Widget 在 iframe 内定位异常 | 低 | Widget 气泡使用 `position: fixed`，在 iframe 内会相对于 iframe 视口定位，行为正确。弹窗尺寸 `800×700` 足够容纳气泡和展开面板。 |
| postMessage 安全问题 | 低 | `postMessage` 发送给 iframe 的 `contentWindow`，且 iframe `src` 为同域 `/ks-widget.html`，不存在跨域劫持风险。如进一步加强，可在 `ks-widget.html` 中校验 `event.origin`。 |
| API Key 泄露 | 低 | Key 通过运行时 `postMessage` 传递，不出现在 HTML 源码或 URL 中。但 iframe 内仍可通过 DevTools 查看，这是前端集成第三方脚本的固有局限。缓解：使用 `data-allowed-origins` 限制域名。 |
| CSP 阻止 iframe 内脚本 | 低 | iframe 独立文档通常不受主页面 CSP 限制。如 Nginx/Vite 对静态文件全局加 CSP，则需修改。建议保留 `backend/src/app.ts` 的 CSP 修改作为保险。 |
| 弹窗内 Widget 气泡被遮挡 | 低 | 弹窗 `z-index` 设为较高值（如 50），Widget iframe 在弹窗内部，气泡定位在 iframe 视口内，不会被外部元素遮挡。 |

---

## 8. 后续迭代建议

1. **用户身份透传**：如 KS Widget 后续支持通过 `data-*` 属性或 postMessage 传递用户身份信息，可将当前登录用户的 `user.name` 传入，实现个性化问候。
2. **弹窗尺寸记忆**：可记录用户上次调整的弹窗大小（如支持拖拽调整），提升体验。
3. **遗留代码清理**：集成稳定后，可正式移除 `pages/AIInteraction.tsx` 和 `services/deepseekService.ts` 中废弃的 `chatWithTutor` 函数。
