import { FilesetResolver, FaceDetector } from '@mediapipe/tasks-vision';
import { FaceDetectionResult } from '../guardTypes';

let faceDetector: FaceDetector | null = null;
let initPromise: Promise<void> | null = null;

export async function initFaceDetector(): Promise<void> {
  if (faceDetector) return;
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const vision = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
    faceDetector = await FaceDetector.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: '/models/face_detection_short_range.tflite',
        delegate: 'CPU',
      },
      runningMode: 'VIDEO',
      minDetectionConfidence: 0.6,
    });
  })();

  return initPromise;
}

export function detectFaceFromVideo(video: HTMLVideoElement): FaceDetectionResult {
  if (!faceDetector) {
    return { faceDetected: false, faceCount: 0, confidence: 0, faceAreaRatio: 0 };
  }

  try {
    const results = faceDetector.detectForVideo(video, performance.now());
    const detections = results.detections || [];

    if (detections.length === 0) {
      return { faceDetected: false, faceCount: 0, confidence: 0, faceAreaRatio: 0 };
    }

    const detection = detections[0];
    const bbox = detection.boundingBox;
    const videoArea = video.videoWidth * video.videoHeight;
    const faceArea = bbox ? bbox.width * bbox.height : 0;
    const faceAreaRatio = videoArea > 0 ? faceArea / videoArea : 0;

    return {
      faceDetected: true,
      faceCount: detections.length,
      confidence: detection.categories?.[0]?.score || 0,
      faceAreaRatio,
      boundingBox: bbox
        ? { x: bbox.originX, y: bbox.originY, width: bbox.width, height: bbox.height }
        : undefined,
    };
  } catch (err) {
    console.error('[faceDetectorMain] Detection error:', err);
    return { faceDetected: false, faceCount: 0, confidence: 0, faceAreaRatio: 0 };
  }
}

export function destroyFaceDetector(): void {
  faceDetector = null;
  initPromise = null;
}
