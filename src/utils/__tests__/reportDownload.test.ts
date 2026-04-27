import { describe, it, expect, vi, beforeEach } from 'vitest';
import { generateFilename, DownloadFormat } from '../reportDownload';

describe('reportDownload', () => {
  describe('generateFilename', () => {
    it('should generate correct filename for markdown format', () => {
      const title = '测试报告';
      const format: DownloadFormat = 'md';
      const filename = generateFilename(title, format);
      
      expect(filename).toMatch(/^AI考情分析报告_测试报告_\d{4}-\d{2}-\d{2}\.md$/);
    });

    it('should generate correct filename for pdf format', () => {
      const title = '测试报告';
      const format: DownloadFormat = 'pdf';
      const filename = generateFilename(title, format);
      
      expect(filename).toMatch(/^AI考情分析报告_测试报告_\d{4}-\d{2}-\d{2}\.pdf$/);
    });

    it('should clean special characters from title', () => {
      const title = '测试/报告\\名称*?';
      const format: DownloadFormat = 'md';
      const filename = generateFilename(title, format);
      
      expect(filename).toContain('AI考情分析报告_');
      expect(filename).not.toContain('/');
      expect(filename).not.toContain('\\');
      expect(filename).not.toContain('*');
      expect(filename).not.toContain('?');
    });

    it('should truncate long titles', () => {
      const title = 'a'.repeat(100);
      const format: DownloadFormat = 'md';
      const filename = generateFilename(title, format);
      
      // 应该包含截断标记
      expect(filename).toContain('...');
      // 整体长度应该合理
      expect(filename.length).toBeLessThan(100);
    });
  });
});
