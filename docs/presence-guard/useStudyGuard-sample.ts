import { useState, useCallback, useRef } from 'react';
import { CameraPermissionState } from './guardTypes';

export function useCameraStream() {
  const [permission, setPermission] = useState<CameraPermissionState>({
    state: 'prompt',
    stream: null,
    error: null,
  });
  const streamRef = useRef<MediaStream | null>(null);

  const startStream = useCallback(async (): Promise<MediaStream | null> => {
    try {
      // 检查浏览器支持
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setPermission({ state: 'unavailable', stream: null, error: '浏览器不支持摄像头访问' });
        return null;
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: false,
      });

      streamRef.current = stream;
      setPermission({ state: 'granted', stream, error: null });
      return stream;
    } catch (err: any) {
      console.error('摄像头启动失败:', err);
      const errorState: CameraPermissionState['state'] =
        err.name === 'NotAllowedError' ? 'denied' :
        err.name === 'NotFoundError' ? 'unavailable' : 'denied';

      setPermission({
        state: errorState,
        stream: null,
        error: err.message || '无法访问摄像头',
      });
      return null;
    }
  }, []);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    setPermission({ state: 'prompt', stream: null, error: null });
  }, []);

  return {
    permission,
    stream: streamRef.current,
    startStream,
    stopStream,
  };
}
