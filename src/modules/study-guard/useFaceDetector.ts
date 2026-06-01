import { useState, useCallback, useRef, useEffect } from 'react';
import { FaceDetectionResult } from './guardTypes';
import { initFaceDetector, detectFaceFromVideo, destroyFaceDetector } from './services/faceDetectorMain';

export function useFaceDetector() {
  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    let mounted = true;
    initFaceDetector()
      .then(() => {
        if (mounted) setIsReady(true);
      })
      .catch((err) => {
        if (mounted) {
          setError(err.message || '人脸检测初始化失败');
          setIsReady(false);
        }
      });

    return () => {
      mounted = false;
      destroyFaceDetector();
    };
  }, []);

  const detect = useCallback((): FaceDetectionResult => {
    if (!videoRef.current || !isReady) {
      return { faceDetected: false, faceCount: 0, confidence: 0, faceAreaRatio: 0 };
    }
    return detectFaceFromVideo(videoRef.current);
  }, [isReady]);

  return {
    isReady,
    error,
    videoRef,
    detect,
  };
}
