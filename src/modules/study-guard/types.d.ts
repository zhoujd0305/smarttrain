declare module '@mediapipe/tasks-vision' {
  export class FaceDetector {
    static createFromOptions(vision: any, options: any): Promise<FaceDetector>;
    detectForVideo(image: ImageBitmap | HTMLVideoElement, timestamp: number): {
      detections?: Array<{
        boundingBox?: {
          originX: number;
          originY: number;
          width: number;
          height: number;
        };
        categories?: Array<{
          score: number;
          categoryName?: string;
        }>;
      }>;
    };
    close(): void;
  }

  export class FilesetResolver {
    static forVisionTasks(basePath: string): Promise<any>;
  }
}

declare module 'socket.io-client' {
  export function io(url: string, opts?: any): any;
}
