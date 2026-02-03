/**
 * URL工具函数
 */

/**
 * 验证URL是否有效
 */
export function isValidUrl(url: string): boolean {
  try {
    const urlObj = new URL(url);
    return urlObj.protocol === 'http:' || urlObj.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * 规范化URL（移除末尾斜杠、查询参数等）
 */
export function normalizeUrl(url: string): string {
  try {
    const urlObj = new URL(url);
    // 移除末尾斜杠（保留路径）
    urlObj.pathname = urlObj.pathname.replace(/\/+$/, '') || '/';
    // 移除查询参数和hash（可选，根据需要调整）
    // urlObj.search = '';
    // urlObj.hash = '';
    return urlObj.toString();
  } catch {
    return url;
  }
}

/**
 * 提取主域名（例如：https://www.example.com/path -> example.com）
 */
export function extractDomain(url: string): string | null {
  try {
    const urlObj = new URL(url);
    const hostname = urlObj.hostname;
    
    // 移除www前缀
    const domain = hostname.replace(/^www\./, '');
    return domain;
  } catch {
    return null;
  }
}

/**
 * 提取根域名（例如：https://subdomain.example.com -> example.com）
 */
export function extractRootDomain(url: string): string | null {
  try {
    const domain = extractDomain(url);
    if (!domain) return null;
    
    const parts = domain.split('.');
    // 如果只有两个部分，直接返回
    if (parts.length === 2) {
      return domain;
    }
    // 如果有三个或更多部分，取最后两个
    if (parts.length >= 3) {
      return parts.slice(-2).join('.');
    }
    
    return domain;
  } catch {
    return null;
  }
}

/**
 * 检查URL是否匹配排除路径模式
 */
export function matchesExcludePattern(url: string, patterns: string[]): boolean {
  try {
    const urlObj = new URL(url);
    const pathname = urlObj.pathname.toLowerCase();
    
    return patterns.some((pattern) => {
      const normalizedPattern = pattern.toLowerCase();
      return pathname.includes(normalizedPattern);
    });
  } catch {
    return false;
  }
}

/**
 * 检查两个URL是否属于同一域名
 */
export function isSameDomain(url1: string, url2: string): boolean {
  const domain1 = extractRootDomain(url1);
  const domain2 = extractRootDomain(url2);
  
  if (!domain1 || !domain2) {
    return false;
  }
  
  return domain1 === domain2;
}

/**
 * 构建完整的URL（处理相对路径）
 */
export function buildAbsoluteUrl(baseUrl: string, relativeUrl: string): string {
  try {
    return new URL(relativeUrl, baseUrl).toString();
  } catch {
    return relativeUrl;
  }
}

/**
 * 从URL中提取路径部分
 */
export function extractPath(url: string): string {
  try {
    const urlObj = new URL(url);
    return urlObj.pathname;
  } catch {
    return '';
  }
}
