## 1. 移除学习计时组件

### 修改 `/mnt/data/smarttrain-2512-v5/pages/CourseLearning.tsx`
- 删除学习计时相关的状态变量（learningTimer, displayTimer, startTime, currentDuration, isTracking, accumulatedDuration, isUpdating, hiddenTimeout）
- 删除学习计时相关的函数（startLearningTimer, updateLearningTimer, debouncedUpdateLearningTimer, endLearningTimer）
- 删除处理课程变化、累积时长变化和页面可见性变化的useEffect钩子
- 删除UI中显示学习时长的部分
- 保留课程学习的核心功能

## 2. 优化API请求错误处理

### 修改 `/mnt/data/smarttrain-2512-v5/services/apiService.ts`
- 在`request`函数中添加指数退避机制：第一次失败等待1秒，第二次等待2秒，第三次等待4秒
- 添加抖动机制：在等待时间中加入随机数，防止所有请求同时重试
- 针对429错误添加特殊处理：
  - 不抛出Fatal Error，而是返回友好的错误信息
  - 如果是GET请求，尝试使用缓存数据
  - 其他请求则返回错误提示
- 修改重试逻辑，根据不同的错误状态码调整重试策略

## 3. 测试和验证

- 确保学习计时组件已完全移除，课程学习功能正常
- 模拟429错误，验证错误处理机制是否正常工作
- 验证指数退避和抖动机制是否按预期执行
- 确保程序不会因429错误而崩溃

## 预期效果

- 学习计时功能被移除，减少了不必要的API请求
- API请求错误处理更加健壮，能够处理429错误
- 使用指数退避和抖动机制减少服务器压力
- 用户体验更好，收到友好的错误提示而不是程序崩溃

## 实现步骤

1. 首先修改`CourseLearning.tsx`文件，移除学习计时组件
2. 然后修改`apiService.ts`文件，优化API请求错误处理
3. 测试修改后的功能
4. 确保所有功能正常工作