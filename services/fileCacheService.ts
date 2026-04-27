// File Cache Service using IndexedDB for storing course files
// This service ensures that course files are cached locally during the upload process
// to prevent data loss due to network issues or browser crashes

interface CachedFile {
  id: string;
  file: File;
  taskId: string;
  courseId: string;
  filename: string;
  originalName: string;
  size: number;
  mimetype: string;
  status: 'pending' | 'uploaded' | 'published';
  uploadedAt: Date;
  lastAccessedAt: Date;
}

interface CacheStats {
  totalFiles: number;
  totalSize: number;
  pendingFiles: number;
  uploadedFiles: number;
  publishedFiles: number;
}

class FileCacheService {
  private dbName = 'courseFileCache';
  private storeName = 'cachedFiles';
  private dbVersion = 1;
  private db: IDBDatabase | null = null;
  private cacheTimeout = 7 * 24 * 60 * 60 * 1000; // 7 days cache timeout
  private maxCacheSize = 5 * 1024 * 1024 * 1024; // 5GB max cache size

  constructor() {
    this.initDB();
    // Schedule regular cache cleanup
    this.scheduleCacheCleanup();
    // Schedule cache stats monitoring
    this.scheduleCacheMonitoring();
  }

  private async initDB(): Promise<IDBDatabase> {
    if (this.db) {
      return this.db;
    }

    return new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, this.dbVersion);

      request.onerror = (event) => {
        console.error('Failed to open IndexedDB:', (event.target as IDBOpenDBRequest).error);
        reject((event.target as IDBOpenDBRequest).error);
      };

      request.onsuccess = (event) => {
        this.db = (event.target as IDBOpenDBRequest).result;
        resolve(this.db);
      };

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains(this.storeName)) {
          const store = db.createObjectStore(this.storeName, { keyPath: 'id' });
          store.createIndex('taskId', 'taskId', { unique: false });
          store.createIndex('courseId', 'courseId', { unique: false });
          store.createIndex('status', 'status', { unique: false });
          store.createIndex('uploadedAt', 'uploadedAt', { unique: false });
        }
      };
    });
  }

  // Cache a file for a specific task
  async cacheFile(file: File, taskId: string, courseId: string = ''): Promise<string> {
    const db = await this.initDB();
    const fileId = `file_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const cachedFile: CachedFile = {
      id: fileId,
      file: file,
      taskId: taskId,
      courseId: courseId,
      filename: file.name,
      originalName: file.name,
      size: file.size,
      mimetype: file.type,
      status: 'pending',
      uploadedAt: new Date(),
      lastAccessedAt: new Date()
    };

    return new Promise((resolve, reject) => {
      const transaction = db.transaction([this.storeName], 'readwrite');
      const store = transaction.objectStore(this.storeName);
      const request = store.add(cachedFile);

      request.onerror = (event) => {
        console.error('Failed to cache file:', (event.target as IDBRequest).error);
        reject((event.target as IDBRequest).error);
      };

      request.onsuccess = () => {
        console.log('File cached successfully:', fileId);
        resolve(fileId);
      };
    });
  }

  // Cache multiple files for a specific task
  async cacheMultipleFiles(files: File[], taskId: string, courseId: string = ''): Promise<string[]> {
    const cachePromises = files.map(file => this.cacheFile(file, taskId, courseId));
    return Promise.all(cachePromises);
  }

  // Get all cached files for a specific task
  async getCachedFilesByTaskId(taskId: string): Promise<CachedFile[]> {
    const db = await this.initDB();

    return new Promise((resolve, reject) => {
      const transaction = db.transaction([this.storeName], 'readonly');
      const store = transaction.objectStore(this.storeName);
      const index = store.index('taskId');
      const request = index.getAll(taskId);

      request.onerror = (event) => {
        console.error('Failed to get cached files by taskId:', (event.target as IDBRequest).error);
        reject((event.target as IDBRequest).error);
      };

      request.onsuccess = (event) => {
        const files = (event.target as IDBRequest).result;
        console.log(`Found ${files.length} cached files for task ${taskId}`);
        resolve(files);
      };
    });
  }

  // Update file status
  async updateFileStatus(fileId: string, status: 'pending' | 'uploaded' | 'published'): Promise<void> {
    const db = await this.initDB();

    return new Promise((resolve, reject) => {
      const transaction = db.transaction([this.storeName], 'readwrite');
      const store = transaction.objectStore(this.storeName);
      const request = store.get(fileId);

      request.onerror = (event) => {
        console.error('Failed to get file for update:', (event.target as IDBRequest).error);
        reject((event.target as IDBRequest).error);
      };

      request.onsuccess = (event) => {
        const cachedFile = (event.target as IDBRequest).result;
        if (cachedFile) {
          cachedFile.status = status;
          cachedFile.lastAccessedAt = new Date();
          const updateRequest = store.put(cachedFile);
          updateRequest.onerror = (event) => {
            console.error('Failed to update file status:', (event.target as IDBRequest).error);
            reject((event.target as IDBRequest).error);
          };
          updateRequest.onsuccess = () => {
            console.log(`File status updated successfully: ${fileId} -> ${status}`);
            resolve();
          };
        } else {
          reject(new Error(`File not found: ${fileId}`));
        }
      };
    });
  }

  // Delete a cached file
  async deleteCachedFile(fileId: string): Promise<void> {
    const db = await this.initDB();

    return new Promise((resolve, reject) => {
      const transaction = db.transaction([this.storeName], 'readwrite');
      const store = transaction.objectStore(this.storeName);
      const request = store.delete(fileId);

      request.onerror = (event) => {
        console.error('Failed to delete cached file:', (event.target as IDBRequest).error);
        reject((event.target as IDBRequest).error);
      };

      request.onsuccess = () => {
        console.log('Cached file deleted successfully:', fileId);
        resolve();
      };
    });
  }

  // Delete all cached files for a specific task
  async deleteCachedFilesByTaskId(taskId: string): Promise<void> {
    const files = await this.getCachedFilesByTaskId(taskId);
    const deletePromises = files.map(file => this.deleteCachedFile(file.id));
    await Promise.all(deletePromises);
  }

  // Get cache statistics
  async getCacheStats(): Promise<CacheStats> {
    const db = await this.initDB();

    return new Promise((resolve, reject) => {
      const transaction = db.transaction([this.storeName], 'readonly');
      const store = transaction.objectStore(this.storeName);
      const request = store.getAll();

      request.onerror = (event) => {
        console.error('Failed to get cache stats:', (event.target as IDBRequest).error);
        reject((event.target as IDBRequest).error);
      };

      request.onsuccess = (event) => {
        const files = (event.target as IDBRequest).result;
        const stats: CacheStats = {
          totalFiles: files.length,
          totalSize: files.reduce((sum, file) => sum + file.size, 0),
          pendingFiles: files.filter(file => file.status === 'pending').length,
          uploadedFiles: files.filter(file => file.status === 'uploaded').length,
          publishedFiles: files.filter(file => file.status === 'published').length
        };
        resolve(stats);
      };
    });
  }

  // Clean up expired cache files
  async cleanupExpiredCache(): Promise<void> {
    const db = await this.initDB();
    const now = new Date();
    const cutoffDate = new Date(now.getTime() - this.cacheTimeout);

    return new Promise((resolve, reject) => {
      const transaction = db.transaction([this.storeName], 'readwrite');
      const store = transaction.objectStore(this.storeName);
      const request = store.getAll();

      request.onerror = (event) => {
        console.error('Failed to get files for cleanup:', (event.target as IDBRequest).error);
        reject((event.target as IDBRequest).error);
      };

      request.onsuccess = (event) => {
        const files = (event.target as IDBRequest).result;
        const expiredFiles = files.filter(file => new Date(file.uploadedAt) < cutoffDate);
        
        console.log(`Found ${expiredFiles.length} expired files for cleanup`);
        
        let deletedCount = 0;
        expiredFiles.forEach(file => {
          const deleteRequest = store.delete(file.id);
          deleteRequest.onsuccess = () => {
            deletedCount++;
            if (deletedCount === expiredFiles.length) {
              console.log(`Cleaned up ${deletedCount} expired files`);
              resolve();
            }
          };
          deleteRequest.onerror = (event) => {
            console.error('Failed to delete expired file:', (event.target as IDBRequest).error);
            if (deletedCount === expiredFiles.length - 1) {
              resolve();
            }
          };
        });
        
        if (expiredFiles.length === 0) {
          resolve();
        }
      };
    });
  }

  // Check if cache size exceeds limit
  async checkCacheSizeLimit(): Promise<boolean> {
    const stats = await this.getCacheStats();
    return stats.totalSize > this.maxCacheSize;
  }

  // Schedule regular cache cleanup (run every 24 hours)
  private scheduleCacheCleanup(): void {
    // Run cleanup immediately
    this.cleanupExpiredCache().catch(err => {
      console.error('Cache cleanup failed:', err);
    });
    
    // Schedule next cleanup in 24 hours
    setInterval(() => {
      this.cleanupExpiredCache().catch(err => {
        console.error('Cache cleanup failed:', err);
      });
    }, 24 * 60 * 60 * 1000);
  }

  // Schedule cache monitoring (run every hour)
  private scheduleCacheMonitoring(): void {
    setInterval(async () => {
      try {
        const stats = await this.getCacheStats();
        console.log('Cache stats:', stats);
        
        // Check if cache size exceeds limit
        const isOverLimit = await this.checkCacheSizeLimit();
        if (isOverLimit) {
          console.warn('Cache size exceeds limit. Running cleanup...');
          await this.cleanupExpiredCache();
          
          // Check again after cleanup
          const newStats = await this.getCacheStats();
          if (newStats.totalSize > this.maxCacheSize) {
            console.error('Cache size still exceeds limit after cleanup');
            // Trigger cache warning notification here
          }
        }
      } catch (err) {
        console.error('Cache monitoring failed:', err);
      }
    }, 60 * 60 * 1000);
  }

  // Backup cache to local storage (for emergency recovery)
  async backupCache(): Promise<void> {
    try {
      const stats = await this.getCacheStats();
      const backupData = {
        stats,
        backupTime: new Date().toISOString()
      };
      localStorage.setItem('courseFileCacheBackup', JSON.stringify(backupData));
      console.log('Cache backup completed successfully');
    } catch (err) {
      console.error('Cache backup failed:', err);
    }
  }

  // Restore cache from backup (emergency recovery)
  async restoreCache(): Promise<void> {
    try {
      const backupData = localStorage.getItem('courseFileCacheBackup');
      if (backupData) {
        const parsedData = JSON.parse(backupData);
        console.log('Cache backup found:', parsedData);
        // Implement actual restore logic if needed
        console.log('Cache restore functionality not fully implemented yet');
      }
    } catch (err) {
      console.error('Cache restore failed:', err);
    }
  }
}

// Export a singleton instance
const fileCacheService = new FileCacheService();
export default fileCacheService;