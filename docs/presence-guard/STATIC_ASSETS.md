# 在席检测静态资源准备说明

## 需要手动准备的文件

### 1. MediaPipe 人脸检测模型

将以下文件放入 `public/models/` 目录：

- `face_detection_short_range.tflite`
  - 来源：@mediapipe/tasks-vision npm 包内
  - 路径示例：`node_modules/@mediapipe/tasks-vision/wasm/face_detection_short_range.tflite`
  - 大小：约 1.5MB

### 2. MediaPipe WASM 运行时

将以下文件放入 `public/mediapipe/wasm/` 目录：

- `vision_wasm_internal.js`
- `vision_wasm_internal.wasm`
  - 来源：@mediapipe/tasks-vision npm 包内
  - 路径示例：`node_modules/@mediapipe/tasks-vision/wasm/`

## 获取方式

```bash
# 安装依赖（在项目根目录执行）
npm install @mediapipe/tasks-vision

# 复制模型文件
cp node_modules/@mediapipe/tasks-vision/wasm/face_detection_short_range.tflite public/models/

# 复制 WASM 文件
cp node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.js public/mediapipe/wasm/
cp node_modules/@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm public/mediapipe/wasm/
```

## 后端环境变量

在 `backend/.env` 中追加：

```env
PRESENCE_REVIEW_MODEL=qwen-vl-plus
PRESENCE_SCHEDULER_INTERVAL_MS=30000
```

`DASHSCOPE_API_KEY` 复用现有的 `ALIYUN_API_KEY`。
