# KnowledgeStack Chat Widget 集成方案（Spec）

> 状态：**已实施**  
> 撰写日期：2026-05-27  
> 更新日期：2026-06-11  
> 关联文档：`docs/Chat Widget(2).pdf`

---

## 1. 背景与目标

### 1.1 背景

前滩31智能培训平台原在交流中心（`CommunicationCenter`）内建有一个 AI 互动 Tab，调用 `services/deepseekService.ts` 中的 `chatWithTutor()` 直连阿里云通义千问（`qwen3.5-plus`），提供通用的 AI 问答能力，不基于企业知识库。

KnowledgeStack（KS）已部署在企业内网（`ks2.newbund31.com:58443`），提供基于企业自有文档的 RAG 问答能力。KS Chat Widget 通过一行脚本即可集成，运行在独立 iframe 中。

### 1.2 目标

将 KnowledgeStack Chat Widget 集成到培训平台的**交流中心 AI 互动 Tab**中：
- 用户进入交流中心 → 点击"AI互动"Tab → **Tab 内容区直接加载并显示 KS Widget Chat**。
- **全局不显示浮动气泡**，Widget 仅在 AI 互动 Tab 内生效。
- **使用单一 API Key**，不对接部门权限隔离。

---

## 2. 现状调研

### 2.1 交流中心 AI 互动 Tab

- **位置**：`pages/CommunicationCenter.tsx`，`activeTab === 'ai'`。
- **改造前**：完全自包含的聊天 UI，本地状态管理，直接调用 `chatWithTutor()` 连接阿里云通义千问。
- **改造后**：移除自建聊天 UI，改为在 Tab 内容区直接内嵌 `<iframe src="/ks-widget.html">`，通过 `postMessage` 向 iframe 注入配置加载 Widget。
- **遗留清理**：`chatWithTutor` 的 import 已注释移除（`services/deepseekService.ts` 中 `generateVideoScript` 和 `generateExamQuestions` 仍在使用，**不可删除整个文件**）。`pages/AIInteraction.tsx` 已删除。

### 2.2 前端技术约束

- **构建工具**：Vite，`index.html` 在根目录，`public/` 目录下文件会被原样复制到 `dist/`（不经过构建处理）。
- **CSP**：后端 `backend/src/app.ts` 通过 Helmet 配置了 `Content-Security-Policy`，已将 `https://ks2.newbund31.com:58443` 加入 `scriptSrc`。
- **iframe 先例**：项目中已使用 iframe（Google Docs Viewer 文档预览）。
- **环境变量**：前端使用 `.env.local`，Vite 默认只暴露以 `VITE_` 开头的变量。

### 2.3 KnowledgeStack Chat Widget 技术特征

| 特性 | 说明 |
|------|------|
| 加载方式 | `<script src=".../loader.js" async crossorigin="anonymous">` |
| 渲染方式 | iframe 沙箱，与宿主页面样式隔离 |
| 必需配置 | `data-api-key`（Service Account Key） |
| 可选配置 | `data-position`、`data-color`、`data-locale`、`data-allowed-origins`、`data-api-base-url` |
| 语言 | `data-locale="zh"` 切换中文 |
| 位置 | `bottom-right`（默认）或 `bottom-left` |

---

## 3. 集成方案：Tab 直接内嵌 iframe

### 3.1 设计思路

不在全局加载 Widget，也不在页面内显示浮动气泡。改为：

1. 创建一个独立的静态页面 `public/ks-widget.html`，作为 Widget 的"容器"。
2. 该容器页面不硬编码 API Key，而是通过 `postMessage` 从父窗口接收配置后，动态创建 `<script>` 标签加载 Widget。
3. 交流中心 AI Tab 的内容从"自建聊天 UI"改造为**直接内嵌 iframe**，iframe 占满 Tab 内容区域。
4. 当用户切换到 AI 互动 Tab 时，React 组件通过 `iframe.contentWindow.postMessage` 发送 API Key 和样式配置。
5. `ks-widget.html` 收到配置后加载 Widget 脚本；切换离开 Tab 时 iframe 仍保留，但 Widget 运行在沙箱内不影响其他 Tab。

```
用户路径：
交流中心 → AI互动 Tab → Tab 内容区直接加载 iframe → Widget 初始化 → 点击气泡展开聊天面板 → 提问
```

### 3.2 为什么选择 Tab 直接内嵌（而非弹窗）

原始方案设计为"引导页 + 弹窗"模式，实施过程中根据实际交互体验调整为**直接内嵌**：

| 对比维度 | 原始弹窗方案 | Tab 直接内嵌（实际方案） |
|----------|------------|---------------------|
| 操作路径 | 需多一次点击（引导页 → 弹窗） | 一步直达，切换 Tab 即可使用 |
| 全局干扰 | 仅在弹窗内出现 | 仅在 AI 互动 Tab 内出现，零干扰 |
| 样式隔离 | Widget 自身 iframe 隔离 | 气泡定位在 iframe 视口内，完全隔离 |
| API Key 安全 | 通过 `postMessage` 运行时传递 | 同样通过 `postMessage` 运行时传递 |
| 实现复杂度 | 需管理弹窗开/关状态 | 更简单，无额外状态管理 |
| 空间利用 | 弹窗尺寸受限（800×700） | Tab 内容区自适应，空间更充裕 |

### 3.3 为什么不用 Blob URL 或 data URL

Blob URL 的 origin 为 `null`，Widget 的 `data-allowed-origins` 域名校验可能因此失败。使用同域的 `public/ks-widget.html` 可确保 origin 一致，避免兼容风险。

---

## 4. 详细设计

### 4.1 新增文件：`public/ks-widget.html`

静态 HTML 文件，作为 iframe 的 `src`。内容如下：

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
      flex-direction: column; gap: 12px;
    }
    #loading .spinner {
      width: 32px; height: 32px;
      border: 3px solid rgba(196, 30, 58, 0.15);
      border-top-color: #c41e3a;
      border-radius: 50%;
      animation: spin 1s linear infinite;
    }
    #error {
      display: none; align-items: center; justify-content: center;
      height: 100%; color: #dc2626; font-family: 'Noto Sans SC', sans-serif;
      flex-direction: column; gap: 12px; padding: 20px; text-align: center;
    }
    @keyframes spin { to { transform: rotate(360deg); } }
  </style>
</head>
<body>
  <div id="loading">
    <div class="spinner"></div>
    <span>正在加载 AI 助手...</span>
  </div>
  <div id="error">
    <i class="fas fa-exclamation-circle" style="font-size: 32px;"></i>
    <span id="errorText">加载失败，请刷新页面重试</span>
  </div>
  <script>
    (function() {
      var initialized = false;
      var timeoutId = null;

      function showError(msg) {
        document.getElementById('loading').style.display = 'none';
        var errEl = document.getElementById('error');
        errEl.style.display = 'flex';
        if (msg) document.getElementById('errorText').textContent = msg;
      }

      function initWidget(event) {
        if (initialized) return;
        if (event.data && event.data.type === 'KS_WIDGET_CONFIG') {
          initialized = true;
          if (timeoutId) { clearTimeout(timeoutId); timeoutId = null; }
          window.removeEventListener('message', initWidget);

          var cfg = event.data.config;
          if (!cfg || !cfg.apiKey) {
            showError('配置错误：未收到有效的 API Key');
            return;
          }

          var s = document.createElement('script');
          s.src = 'https://ks2.newbund31.com:58443/widget/v1/loader.js';
          s.async = true;
          s.setAttribute('data-api-key', cfg.apiKey);
          s.setAttribute('data-api-base-url', cfg.apiBaseUrl || 'https://ks2.newbund31.com:58000');
          s.setAttribute('data-position', 'bottom-right');
          s.setAttribute('data-color', cfg.color || '#c41e3a');
          s.setAttribute('data-locale', 'zh');
          if (cfg.allowedOrigins) {
            s.setAttribute('data-allowed-origins', cfg.allowedOrigins);
          }

          s.onerror = function() {
            showError('Widget 脚本加载失败，请检查网络连接');
          };

          document.body.appendChild(s);
          document.getElementById('loading').style.display = 'none';
        }
      }

      window.addEventListener('message', initWidget);

      // 5秒超时：如果未收到配置，显示错误
      timeoutId = setTimeout(function() {
        if (!initialized) {
          showError('加载超时：未收到配置信息，请关闭弹窗后重试');
        }
      }, 5000);

      // 通知父窗口：iframe 已加载并准备好接收配置
      if (window.parent !== window) {
        window.parent.postMessage({ type: 'KS_WIDGET_READY' }, '*');
      }
    })();
  </script>
</body>
</html>
```

**说明**：
- 不硬编码 API Key，完全依赖运行时 `postMessage` 注入。
- 具备初始化防重入保护（`initialized` 标志）、5 秒超时检测、脚本加载错误提示。
- `public/` 目录下文件会被 Vite 原样复制到 `dist/`，无需构建处理。
- iframe 内独立文档加载外部脚本，不受主页面 CSP `script-src` 限制（iframe 有自己的文档上下文）。

### 4.2 修改文件：`pages/CommunicationCenter.tsx`

#### 步骤 1：移除自建 AI 聊天相关代码

- `chatWithTutor` import 已注释移除。
- 原 `messages`、`inputText`、`loading`、`messagesEndRef`、`handleSend` 等自建聊天状态和方法已清理。

#### 步骤 2：新增 Widget ref 和 postMessage 配置逻辑

```typescript
// KnowledgeStack Widget ref
const ksIframeRef = useRef<HTMLIFrameElement>(null);
```

```tsx
// 当AI互动Tab激活时，向iframe发送配置
useEffect(() => {
  if (activeTab !== 'ai' || !ksIframeRef.current) return;

  const iframe = ksIframeRef.current;
  let sent = false;

  const sendConfig = () => {
    if (sent) return;
    sent = true;
    if (iframe.contentWindow) {
      iframe.contentWindow.postMessage({
        type: 'KS_WIDGET_CONFIG',
        config: {
          apiKey: import.meta.env.VITE_KS_WIDGET_API_KEY,
          apiBaseUrl: import.meta.env.VITE_KS_API_BASE_URL || 'https://ks2.newbund31.com:58000',
          color: '#c41e3a',
          allowedOrigins: window.location.origin
        }
      }, '*');
    }
  };

  // Strategy 1: wait for iframe to tell us it's ready
  const handleMessage = (event: MessageEvent) => {
    if (event.data?.type === 'KS_WIDGET_READY') {
      sendConfig();
      window.removeEventListener('message', handleMessage);
    }
  };
  window.addEventListener('message', handleMessage);

  // Strategy 2: if iframe already loaded, send immediately
  const onLoad = () => { sendConfig(); };
  iframe.onload = onLoad;

  // Strategy 3: timeout fallback (2s)
  const timeoutId = setTimeout(() => { sendConfig(); }, 2000);

  return () => {
    window.removeEventListener('message', handleMessage);
    iframe.onload = null;
    clearTimeout(timeoutId);
  };
}, [activeTab]);
```

#### 步骤 3：改造 `activeTab === 'ai'` 渲染内容

从自建聊天 UI 替换为 iframe 直接内嵌：

```tsx
{activeTab === 'ai' && (
  // 企业知识库助手 - 直接嵌入Chat Widget
  <div className="h-full flex flex-col" style={{ minHeight: 'calc(100vh - 240px)' }}>
    <div className="flex items-center justify-between px-5 py-3 border-b flex-shrink-0" style={{ borderColor: 'var(--bg-tertiary)' }}>
      <div className="flex items-center gap-2">
        <i class="fas fa-robot" style={{ color: '#c41e3a' }}></i>
        <h3 className="font-semibold" style={{ color: 'var(--text-primary)' }}>企业知识库助手</h3>
      </div>
    </div>
    <div className="flex-1 bg-white" style={{ minHeight: 0 }}>
      <iframe
        ref={ksIframeRef}
        src="/ks-widget.html"
        className="w-full border-0"
        style={{ height: '100%', minHeight: 'calc(100vh - 300px)' }}
        title="KnowledgeStack AI 助手"
      />
    </div>
  </div>
)}
```

### 4.3 环境变量配置

前端 `.env.local` 新增：

```
VITE_KS_WIDGET_API_KEY=sk-user-xxxxxx
VITE_KS_API_BASE_URL=https://ks2.newbund31.com:58000
```

- `VITE_KS_WIDGET_API_KEY`：KS Widget Service Account Key。
- `VITE_KS_API_BASE_URL`：KS API 基础地址（用于 `data-api-base-url` 配置）。

### 4.4 CSP 安全策略

后端 `backend/src/app.ts` 的 Helmet CSP 配置中，已将 `ks2.newbund31.com:58443` 加入 `scriptSrc`：

```typescript
scriptSrc: [
  "'self'",
  "'unsafe-inline'",
  // ... 原有域名
  'https://ks2.newbund31.com:58443',
],
```

> 虽然 iframe 内独立文档通常不受主页面 CSP 限制，但为保险起见（防止某些中间件或 Nginx 全局添加 CSP），已在后端显式配置。

### 4.5 清理遗留代码

- `pages/AIInteraction.tsx`：**已删除**。
- `services/deepseekService.ts` 中的 `chatWithTutor` 函数：可后续清理（`generateVideoScript` 和 `generateExamQuestions` 仍在使用，**不可删除整个文件**）。

---

## 5. 改造清单

| 序号 | 文件 | 状态 | 修改内容 |
|------|------|------|----------|
| 1 | `public/ks-widget.html` | **已完成** | Widget 载体页面，通过 `postMessage` 接收配置，动态创建 script 标签加载 Widget；包含 loading 状态、错误处理、5秒超时保护 |
| 2 | `pages/CommunicationCenter.tsx` | **已完成** | 1. 移除自建聊天相关 import 和逻辑；2. `activeTab === 'ai'` 渲染内容改为 iframe 直接内嵌；3. 新增 `ksIframeRef` ref 和 `useEffect` postMessage 三策略发送逻辑（KS_WIDGET_READY / onload / timeout） |
| 3 | `/.env.local` | **已完成** | 新增 `VITE_KS_WIDGET_API_KEY` 和 `VITE_KS_API_BASE_URL` |
| 4 | `backend/src/app.ts` | **已完成** | Helmet CSP `scriptSrc` 追加 `https://ks2.newbund31.com:58443` |
| 5 | `pages/AIInteraction.tsx` | **已完成** | 已删除 |

---

## 6. 已确认配置项

以下配置项已在实施中确定：

### 6.1 尺寸

Widget iframe 占满 AI 互动 Tab 的内容区域，高度自适应（`minHeight: calc(100vh - 300px)`）。桌面端和移动端均由 Tab 容器尺寸决定，无需额外配置弹窗尺寸。

### 6.2 样式配置

- Widget 气泡颜色：**`#c41e3a`**（项目主题色）。
- 语言：**`zh`**（中文）。
- 位置：**`bottom-right`**（iframe 视口内右下角）。

### 6.3 API Key 与域名

- **`data-allowed-origins`**：配置为当前页面 origin（`window.location.origin`），即开发环境 `https://localhost:8920`、生产环境 `https://learning.newbund31.com`。
- **`data-api-base-url`**：`https://ks2.newbund31.com:58000`（通过环境变量 `VITE_KS_API_BASE_URL` 配置）。

---

## 7. 风险评估

| 风险 | 等级 | 说明与缓解 |
|------|------|-----------|
| Widget 在 iframe 内定位异常 | 低 | Widget 气泡使用 `position: fixed`，在 iframe 内会相对于 iframe 视口定位，行为正确。Tab 内容区空间充裕，足够容纳气泡和展开面板。 |
| postMessage 安全问题 | 低 | `postMessage` 发送给 iframe 的 `contentWindow`，且 iframe `src` 为同域 `/ks-widget.html`，不存在跨域劫持风险。`ks-widget.html` 中已校验 `event.data.type === 'KS_WIDGET_CONFIG'`。 |
| API Key 泄露 | 低 | Key 通过运行时 `postMessage` 传递，不出现在 HTML 源码或 URL 中。但 iframe 内仍可通过 DevTools 查看，这是前端集成第三方脚本的固有局限。缓解：使用 `data-allowed-origins` 限制域名。 |
| CSP 阻止 iframe 内脚本 | 低 | iframe 独立文档通常不受主页面 CSP 限制。已在 `backend/src/app.ts` 显式配置 `scriptSrc` 作为保险。 |
| 配置发送时机问题 | 低 | 采用三重策略（`KS_WIDGET_READY` 事件 / `iframe.onload` / 2 秒超时 fallback）确保配置可靠送达。`ks-widget.html` 内也有 5 秒超时检测，未收到配置会显示友好错误提示。 |
| 初始化重复 | 低 | `ks-widget.html` 内已设置 `initialized` 标志防止重复初始化，避免切换 Tab 导致 Widget 重复加载。 |

---

## 8. 后续迭代建议

1. **用户身份透传**：如 KS Widget 后续支持通过 `data-*` 属性或 postMessage 传递用户身份信息，可将当前登录用户的 `user.name` 传入，实现个性化问候。
2. **遗留代码清理**：可正式移除 `services/deepseekService.ts` 中废弃的 `chatWithTutor` 函数（确认无其他引用后）。
3. **Widget 加载性能优化**：如用户反馈切换 Tab 时 Widget 加载有延迟，可考虑预加载 `loader.js` 或保持 iframe 实例存活（当前方案切换 Tab 后 iframe 会重新加载）。
