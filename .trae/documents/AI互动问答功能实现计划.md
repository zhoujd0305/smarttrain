# AI互动页面调用DeepSeek AI模型实现计划

## 1. 功能概述
修改现有的`AIInteraction.tsx`页面，将模拟的AI回复替换为真实调用DeepSeek AI模型的功能，实现真正的AI互动问答。

## 2. 实现内容

### 2.1 修改`AIInteraction.tsx`页面
- **文件路径**：`/mnt/data/smarttrain-2512-v5/pages/AIInteraction.tsx`
- **修改点**：
  - 导入现有的`chatWithTutor`函数
  - 添加加载状态管理
  - 将模拟回复替换为真实的AI服务调用
  - 正确处理对话历史格式转换
  - 添加错误处理

### 2.2 确保`chatWithTutor`函数可用
- **文件路径**：`/mnt/data/smarttrain-2512-v5/services/deepseekService.ts`
- **确认**：函数已存在，可直接调用

## 3. 技术实现

### 3.1 导入AI服务函数
- 在`AIInteraction.tsx`中导入`chatWithTutor`函数
- 确保导入路径正确

### 3.2 添加加载状态
- 添加`loading`状态，用于显示AI正在生成回复
- 在发送按钮和输入框添加禁用状态
- 添加加载动画效果

### 3.3 实现真实AI调用
- 将`handleSend`函数修改为异步函数
- 在函数中调用`chatWithTutor`函数
- 处理函数返回的AI回复
- 更新对话历史

### 3.4 处理对话历史格式
- 将现有消息格式转换为`chatWithTutor`函数所需的格式
- 确保对话历史正确传递，支持上下文理解

### 3.5 添加错误处理
- 捕获AI服务调用可能出现的错误
- 显示友好的错误提示

## 4. 界面优化
- 在AI回复生成过程中显示加载动画
- 禁用发送按钮和输入框，防止重复发送
- 添加"发送中..."文本提示

## 5. 实现步骤
1. 在`AIInteraction.tsx`中导入`chatWithTutor`函数
2. 添加`loading`状态变量
3. 修改`handleSend`函数为异步函数
4. 在`handleSend`中调用`chatWithTutor`函数
5. 处理AI回复和错误情况
6. 更新UI显示，添加加载状态
7. 测试AI互动功能

## 6. 预期效果
- 用户发送消息后，显示加载状态
- AI服务生成回复后，显示在聊天界面
- 支持上下文对话，AI能理解之前的对话内容
- 错误情况下显示友好提示
- 界面交互流畅，用户体验良好

## 7. 依赖
- 现有的`deepseekService.ts`中的`chatWithTutor`函数
- React Hooks（已存在）
- Tailwind CSS（已存在）