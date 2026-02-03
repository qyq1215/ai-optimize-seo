/**
 * 竞品过滤模块
 * 过滤blog/news/wiki路径、自身域名等
 */

import { CompetitorInfo } from '../core/types';
import { config } from '../utils/config';
import {
  isValidUrl,
  extractRootDomain,
  matchesExcludePattern,
  isSameDomain,
} from '../utils/url';

/**
 * 过滤竞品URL
 */
export function filterCompetitors(
  urls: string[],
  options: {
    excludePaths?: string[];
    excludeDomains?: string[];
    targetUrl?: string; // 目标URL，用于排除自身域名
  } = {}
): string[] {
  const excludePaths = options.excludePaths || config.competitorFilter.excludePaths;
  const excludeDomains = options.excludeDomains || config.competitorFilter.excludeDomains;
  const targetUrl = options.targetUrl;

  // 提取目标URL的根域名（用于排除自身）
  let targetRootDomain: string | null = null;
  if (targetUrl) {
    targetRootDomain = extractRootDomain(targetUrl);
  }

  const filtered: string[] = [];

  for (const url of urls) {
    // 1. 验证URL有效性
    if (!isValidUrl(url)) {
      continue;
    }

    // 2. 检查是否匹配排除路径
    if (matchesExcludePattern(url, excludePaths)) {
      continue;
    }

    // 3. 检查是否在排除域名列表中
    const rootDomain = extractRootDomain(url);
    if (rootDomain && excludeDomains.includes(rootDomain)) {
      continue;
    }

    // 4. 排除自身域名
    if (targetRootDomain && rootDomain && rootDomain === targetRootDomain) {
      continue;
    }

    // 5. 通过所有过滤条件
    filtered.push(url);
  }

  return filtered;
}

/**
 * 过滤竞品信息列表
 */
export function filterCompetitorInfos(
  competitors: CompetitorInfo[],
  options: {
    excludePaths?: string[];
    excludeDomains?: string[];
    targetUrl?: string;
  } = {}
): CompetitorInfo[] {
  const filteredUrls = filterCompetitors(
    competitors.map((c) => c.url),
    options
  );

  const urlSet = new Set(filteredUrls);
  return competitors.filter((c) => urlSet.has(c.url));
}

/**
 * 去重竞品URL（基于根域名）
 */
export function deduplicateByDomain(urls: string[]): string[] {
  const seenDomains = new Set<string>();
  const result: string[] = [];

  for (const url of urls) {
    const rootDomain = extractRootDomain(url);
    if (!rootDomain) {
      continue;
    }

    if (!seenDomains.has(rootDomain)) {
      seenDomains.add(rootDomain);
      result.push(url);
    }
  }

  return result;
}

/**
 * 验证竞品URL是否有效
 */
export function validateCompetitorUrl(url: string): {
  valid: boolean;
  reason?: string;
} {
  if (!isValidUrl(url)) {
    return {
      valid: false,
      reason: '无效的URL格式',
    };
  }

  const rootDomain = extractRootDomain(url);
  if (!rootDomain) {
    return {
      valid: false,
      reason: '无法提取域名',
    };
  }

  return {
    valid: true,
  };
}
