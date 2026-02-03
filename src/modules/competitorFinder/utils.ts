/**
 * 工具函数模块
 * URL构建、搜索查询提取等工具函数
 */

import { config } from '../../utils/config';
import { GoogleSearchResult } from '../../core/types';

/**
 * Google搜索选项
 */
export interface GoogleSearchOptions {
  region?: string; // 地域参数（如：hk, cn, us）
  language?: string; // 语言参数（如：zh-HK, zh-CN, en）
  maxResults?: number; // 最大结果数
  headless?: boolean; // 是否无头模式
}

/**
 * 构建Google搜索URL
 */
export function buildGoogleSearchUrl(query: string, options: GoogleSearchOptions = {}): string {
  const region = options.region || config.googleSearch.region;
  const language = options.language || config.googleSearch.language;
  
  const params = new URLSearchParams({
    q: query,
    gl: region,
    hl: language,
    num: String(options.maxResults || config.googleSearch.maxResults),
  });
  
  return `https://www.google.com/search?${params.toString()}`;
}

/**
 * 从目标URL提取搜索关键词
 * 提取TDK中的关键词用于搜索
 */
export function extractSearchQueryFromUrl(url: string, tdk?: {
  title?: string;
  keywords?: string;
}): string {
  // 优先使用keywords，其次使用title
  if (tdk?.keywords) {
    // 提取前几个关键词
    const keywords = tdk.keywords.split(/[,，;；\s]+/).slice(0, 3);
    return keywords.join(' ');
  }
  
  if (tdk?.title) {
    // 使用title作为搜索词
    return tdk.title;
  }
  
  // 如果都没有，尝试从URL提取
  try {
    const urlObj = new URL(url);
    const pathParts = urlObj.pathname.split('/').filter((p) => p);
    if (pathParts.length > 0) {
      return pathParts[pathParts.length - 1].replace(/[-_]/g, ' ');
    }
  } catch {
    // URL解析失败，返回空字符串
  }
  
  return '';
}
