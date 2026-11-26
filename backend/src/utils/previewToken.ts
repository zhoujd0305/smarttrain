import crypto from 'crypto';

/**
 * 预览专用短时效令牌
 *
 * 背景：文件预览是通过 <iframe> 加载的，浏览器不会为 iframe 携带
 * Authorization 头，因此无法复用 authenticateJWT。若直接把长期有效的
 * JWT 拼到 URL 上，会泄漏到 Nginx 访问日志 / Referer 中。
 * 这里改为签发一个只对单个文件、且 10 分钟过期的 HMAC 令牌。
 */

const SECRET = process.env.JWT_SECRET || 'your_jwt_secret_key';
const DEFAULT_TTL_SECONDS = 600;

interface PreviewTokenPayload {
  fileId: string;
  userId: string;
  exp: number;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(padded, 'base64').toString('utf8');
}

function sign(payloadPart: string): string {
  return base64UrlEncode(crypto.createHmac('sha256', SECRET).update(payloadPart).digest());
}

/**
 * 为指定文件签发预览令牌
 */
export function signPreviewToken(
  fileId: string,
  userId: string,
  ttlSeconds: number = DEFAULT_TTL_SECONDS
): string {
  const payload: PreviewTokenPayload = {
    fileId,
    userId,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const payloadPart = base64UrlEncode(JSON.stringify(payload));
  return `${payloadPart}.${sign(payloadPart)}`;
}

/**
 * 校验预览令牌，并确认令牌只对该文件有效
 */
export function verifyPreviewToken(
  token: string | undefined,
  fileId: string
): { userId: string } | null {
  if (!token || typeof token !== 'string') return null;

  const separatorIndex = token.lastIndexOf('.');
  if (separatorIndex <= 0) return null;

  const payloadPart = token.slice(0, separatorIndex);
  const signaturePart = token.slice(separatorIndex + 1);

  const expected = sign(payloadPart);
  const actualBuf = Buffer.from(signaturePart);
  const expectedBuf = Buffer.from(expected);
  if (actualBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(actualBuf, expectedBuf)) return null;

  try {
    const payload = JSON.parse(base64UrlDecode(payloadPart)) as PreviewTokenPayload;
    if (!payload || payload.fileId !== fileId) return null;
    if (typeof payload.exp !== 'number' || payload.exp * 1000 < Date.now()) return null;
    return { userId: payload.userId };
  } catch {
    return null;
  }
}
