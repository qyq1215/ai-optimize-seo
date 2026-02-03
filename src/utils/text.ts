/**
 * 文本处理工具函数
 */

/**
 * 清理文本（移除多余空白、换行等）
 */
export function cleanText(text: string): string {
  if (!text) return '';
  
  return text
    .replace(/\s+/g, ' ') // 多个空白字符替换为单个空格
    .replace(/\n+/g, ' ') // 换行符替换为空格
    .replace(/\t+/g, ' ') // 制表符替换为空格
    .trim();
}

/**
 * 截断文本到指定长度
 */
export function truncateText(text: string, maxLength: number, suffix: string = '...'): string {
  if (!text || text.length <= maxLength) {
    return text;
  }
  
  return text.substring(0, maxLength - suffix.length) + suffix;
}

/**
 * 提取文本预览（前N个字符）
 */
export function extractPreview(text: string, length: number = 200): string {
  const cleaned = cleanText(text);
  return truncateText(cleaned, length);
}

/**
 * 计算文本长度（中文字符按2个字符计算）
 */
export function getTextLength(text: string): number {
  if (!text) return 0;
  
  let length = 0;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    // 中文字符范围
    if (char.match(/[\u4e00-\u9fa5]/)) {
      length += 2;
    } else {
      length += 1;
    }
  }
  
  return length;
}

/**
 * 移除HTML标签
 */
export function stripHtmlTags(html: string): string {
  if (!html) return '';
  
  return html
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '') // 移除script标签
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '') // 移除style标签
    .replace(/<[^>]+>/g, '') // 移除所有HTML标签
    .replace(/&nbsp;/g, ' ') // 替换&nbsp;
    .replace(/&amp;/g, '&') // 替换&amp;
    .replace(/&lt;/g, '<') // 替换&lt;
    .replace(/&gt;/g, '>') // 替换&gt;
    .replace(/&quot;/g, '"') // 替换&quot;
    .replace(/&#39;/g, "'") // 替换&#39;
    .trim();
}

/**
 * 提取关键词（简单实现，基于常见分隔符）
 */
export function extractKeywords(text: string, separator: string | RegExp = /[,，;；\s]+/): string[] {
  if (!text) return [];
  
  return text
    .split(separator)
    .map((keyword) => keyword.trim())
    .filter((keyword) => keyword.length > 0);
}

/**
 * 验证Title长度（建议50-60字符）
 */
export function validateTitleLength(title: string): { valid: boolean; length: number; suggestion?: string } {
  const length = getTextLength(title);
  
  if (length < 30) {
    return {
      valid: false,
      length,
      suggestion: 'Title过短，建议至少30字符',
    };
  }
  
  if (length > 60) {
    return {
      valid: false,
      length,
      suggestion: 'Title过长，建议不超过60字符',
    };
  }
  
  return {
    valid: true,
    length,
  };
}

/**
 * 验证Description长度（建议120-160字符）
 */
export function validateDescriptionLength(description: string): { valid: boolean; length: number; suggestion?: string } {
  const length = getTextLength(description);
  
  if (length < 100) {
    return {
      valid: false,
      length,
      suggestion: 'Description过短，建议至少100字符',
    };
  }
  
  if (length > 160) {
    return {
      valid: false,
      length,
      suggestion: 'Description过长，建议不超过160字符',
    };
  }
  
  return {
    valid: true,
    length,
  };
}

/**
 * 移除重复的文本
 */
export function removeDuplicates(texts: string[]): string[] {
  const seen = new Set<string>();
  return texts.filter((text) => {
    const normalized = text.trim().toLowerCase();
    if (seen.has(normalized)) {
      return false;
    }
    seen.add(normalized);
    return true;
  });
}

/**
 * 合并文本数组
 */
export function mergeTexts(texts: string[], separator: string = ' '): string {
  return texts.filter((text) => text && text.trim()).join(separator);
}
