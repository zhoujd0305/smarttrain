/**
 * 处理姓名，返回用于头像的字符
 * 中文姓名：返回第一个字符（姓氏）
 * 英文姓名：返回第一个单词的第一个字符，大写
 * @param name 完整姓名
 * @returns 用于头像的字符
 */
export function getAvatarChar(name: string): string {
  if (!name || name.trim() === '') {
    return 'U'; // 默认字符
  }

  // 去除首尾空格
  const trimmedName = name.trim();

  // 检查是否为中文姓名（包含中文字符）
  const isChinese = /[\u4e00-\u9fa5]/.test(trimmedName);

  if (isChinese) {
    // 中文姓名：返回第一个字符
    return trimmedName.charAt(0);
  } else {
    // 英文姓名：返回第一个单词的第一个字符，大写
    const firstWord = trimmedName.split(' ')[0];
    return firstWord.charAt(0).toUpperCase();
  }
}

/**
 * 生成头像URL
 * @param name 完整姓名
 * @returns 头像URL
 */
export function generateAvatarUrl(name: string): string {
  const avatarChar = getAvatarChar(name);
  return `https://ui-avatars.com/api/?name=${encodeURIComponent(avatarChar)}&background=random`;
}
