import { FilesetResolver, FaceDetector } from '@mediapipe/tasks-vision';

// MediaPipe 通过 typeof importScripts 判断运行环境：
// - undefined → 走 document.createElement('script')（module worker 中会崩溃）
// - function  → 走 importScripts → catch(TypeError) → self.import → import()
// 我们在 module worker 中伪装 importScripts 为 function，让 MediaPipe 走 Worker fallback 链。
(self as any).importScripts = () => {
  throw new TypeError('importScripts not available in module worker');
};

// 提供 self.import，让 MediaPipe 在 importScripts 失败后使用。
// fetch + Function().call(self) 在全局作用域执行脚本，确保 var 声明绑定到 self。
(self as any).import = async (url: string) => {
  console.log('[FaceWorker] Loading script via self.import:', url);
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to load ${url}: ${response.status}`);
  }
  const text = await response.text();
  const run = new Function(text);
  run.call(self);
};

let faceDetector: FaceDetector | null = null;
let isReady = false;

async function init() {
  try {
    console.log('[FaceWorker] Initializing MediaPipe...');
    const vision = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
    console.log('[FaceWorker] FilesetResolver ready');
    faceDetector = await FaceDetector.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: '/models/face_detection_short_range.tflite',
        delegate: 'CPU',
      },
      runningMode: 'VIDEO',
      minDetectionConfidence: 0.6,
    });
    isReady = true;
    self.postMessage({ type: 'ready' });
  } catch (err: any) {
    self.postMessage({ type: 'error', error: err.message });
  }
}

init();

self.onmessage = async (e) => {
  if (!isReady || !faceDetector) {
    self.postMessage({ taskId: e.data.taskId, error: 'Detector not ready' });
    return;
  }

  try {
    const imageBitmap = e.data.imageBitmap;
    const results = faceDetector.detectForVideo(imageBitmap, performance.now());
    self.postMessage({
      taskId: e.data.taskId,
      detections: results.detections || [],
    });
  } catch (err: any) {
    self.postMessage({ taskId: e.data.taskId, error: err.message });
  }
};
