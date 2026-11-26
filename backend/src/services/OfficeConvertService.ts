import { spawn } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';

/**
 * Office 文档转 PDF 服务（用于在线预览）
 *
 * 背景：浏览器无法直接渲染 ppt/pptx/doc/docx/xls/xlsx，而知识库（KS2）
 * 只提供下载接口、没有渲染接口，因此这里在服务端用 LibreOffice 把 Office
 * 文档转换为 PDF，再以内联方式返回给前端 iframe 预览。
 *
 * 转换结果会按「源文件 mtime + size」做本地缓存，避免重复转换。
 */

const CACHE_DIR = path.resolve(__dirname, '../../.preview-cache');
const CONVERT_TIMEOUT_MS = 120_000;

/** 需要转换的扩展名 */
const OFFICE_EXTENSIONS = new Set([
  '.ppt', '.pptx', '.pps', '.ppsx',
  '.doc', '.docx', '.rtf', '.odt',
  '.xls', '.xlsx', '.ods', '.odp',
]);

/** 本身就能被浏览器内联预览，无需转换 */
const PASSTHROUGH_EXTENSIONS = new Set([
  '.pdf', '.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.svg', '.txt',
]);

export type PreviewKind = 'passthrough' | 'convert';

export interface PreviewPlan {
  kind: PreviewKind;
  ext: string;
  contentType: string;
}

export function getExtension(fileName: string): string {
  return path.extname(fileName || '').toLowerCase();
}

/**
 * 判断某个文件应当如何预览
 */
export function planPreview(fileName: string, mimetype?: string): PreviewPlan | null {
  const ext = getExtension(fileName);

  if (OFFICE_EXTENSIONS.has(ext)) {
    return { kind: 'convert', ext, contentType: 'application/pdf' };
  }

  if (ext === '.pdf' || mimetype === 'application/pdf') {
    return { kind: 'passthrough', ext: '.pdf', contentType: 'application/pdf' };
  }

  if (PASSTHROUGH_EXTENSIONS.has(ext) || (mimetype || '').startsWith('image/')) {
    return { kind: 'passthrough', ext, contentType: mimetype || 'application/octet-stream' };
  }

  return null;
}

/** 让同一进程内的转换串行执行，避免 LibreOffice 实例互相争抢 profile */
let queue: Promise<unknown> = Promise.resolve();

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const result = queue.then(task, task);
  // 保持队列不因单个任务失败而中断
  queue = result.catch(() => undefined);
  return result;
}

let sofficePathCache: string | null = null;

async function resolveSofficePath(): Promise<string | null> {
  if (sofficePathCache) return sofficePathCache;

  const candidates = [
    process.env.SOFFICE_PATH,
    '/usr/bin/soffice',
    '/usr/bin/libreoffice',
    '/opt/libreoffice/program/soffice',
  ].filter(Boolean) as string[];

  for (const candidate of candidates) {
    try {
      await fs.promises.access(candidate, fs.constants.X_OK);
      sofficePathCache = candidate;
      return candidate;
    } catch {
      // 继续尝试下一个
    }
  }
  return null;
}

/** 缓存文件名：文件 ID + 源文件 mtime + 大小，源文件变化时自动失效 */
function buildCacheName(fileId: string, sourcePath: string): string {
  const stat = fs.statSync(sourcePath);
  const stamp = `${Math.floor(stat.mtimeMs)}-${stat.size}`;
  const key = crypto.createHash('sha1').update(`${fileId}:${sourcePath}`).digest('hex').slice(0, 12);
  return `${fileId}-${key}-${stamp}.pdf`;
}

/** 清理该文件的历史缓存（源文件更新后产生的旧版本） */
async function cleanupStaleCache(fileId: string, keepName: string): Promise<void> {
  try {
    const entries = await fs.promises.readdir(CACHE_DIR);
    await Promise.all(
      entries
        .filter(name => name.startsWith(`${fileId}-`) && name.endsWith('.pdf') && name !== keepName)
        .map(name => fs.promises.unlink(path.join(CACHE_DIR, name)).catch(() => undefined))
    );
  } catch {
    // 缓存清理失败不影响主流程
  }
}

function runSoffice(sofficePath: string, sourcePath: string, outDir: string): Promise<void> {
  return new Promise((resolve, reject) => {
    // 每个进程使用独立的 profile 目录，避免 PM2 多实例之间锁冲突
    const profileDir = path.join(os.tmpdir(), `lo-preview-${process.pid}`);
    fs.mkdirSync(profileDir, { recursive: true });

    const child = spawn(
      sofficePath,
      [
        '--headless',
        '--norestore',
        '--invisible',
        '--nolockcheck',
        '--nodefault',
        `-env:UserInstallation=file://${profileDir}`,
        '--convert-to',
        'pdf',
        '--outdir',
        outDir,
        sourcePath,
      ],
      { stdio: ['ignore', 'pipe', 'pipe'] }
    );

    let stderr = '';
    let settled = false;
    child.stderr.on('data', chunk => {
      stderr += chunk.toString();
    });

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill('SIGKILL');
      reject(new Error(`LibreOffice 转换超时（${CONVERT_TIMEOUT_MS / 1000}s）`));
    }, CONVERT_TIMEOUT_MS);

    child.on('error', error => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(error);
    });

    child.on('close', code => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`LibreOffice 退出码 ${code}: ${stderr.trim().slice(0, 500)}`));
      }
    });
  });
}

export interface ConvertResult {
  pdfPath: string;
  cached: boolean;
}

/**
 * 将 Office 文档转换为 PDF，返回 PDF 的绝对路径。
 * 命中缓存时直接返回，不做转换。
 */
export async function convertToPdf(
  fileId: string,
  sourcePath: string,
  sourceName: string
): Promise<ConvertResult> {
  await fs.promises.mkdir(CACHE_DIR, { recursive: true });

  const cacheName = buildCacheName(fileId, sourcePath);
  const cachePath = path.join(CACHE_DIR, cacheName);

  try {
    const stat = await fs.promises.stat(cachePath);
    if (stat.size > 0) {
      return { pdfPath: cachePath, cached: true };
    }
  } catch {
    // 未命中缓存
  }

  return enqueue(async () => {
    // 排队期间可能已被其它请求转换完成
    try {
      const stat = await fs.promises.stat(cachePath);
      if (stat.size > 0) {
        return { pdfPath: cachePath, cached: true };
      }
    } catch {
      // 继续转换
    }

    const sofficePath = await resolveSofficePath();
    if (!sofficePath) {
      throw new Error('服务器未安装 LibreOffice，无法转换该文档');
    }

    const tmpDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'preview-conv-'));
    try {
      // LibreOffice 不支持文件名含路径的输入，先复制成简单文件名
      const tmpSource = path.join(tmpDir, `source${getExtension(sourceName)}`);
      await fs.promises.copyFile(sourcePath, tmpSource);

      await runSoffice(sofficePath, tmpSource, tmpDir);

      const produced = path.join(tmpDir, 'source.pdf');
      const stat = await fs.promises.stat(produced);
      if (!stat.size) throw new Error('转换结果为空文件');

      // 先写临时文件再原子重命名，避免多进程写坏同一份缓存
      const stagingPath = `${cachePath}.${process.pid}.tmp`;
      await fs.promises.copyFile(produced, stagingPath);
      await fs.promises.rename(stagingPath, cachePath);

      await cleanupStaleCache(fileId, cacheName);

      return { pdfPath: cachePath, cached: false };
    } finally {
      await fs.promises.rm(tmpDir, { recursive: true, force: true }).catch(() => undefined);
    }
  });
}
