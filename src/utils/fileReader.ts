/**
 * 文件读取工具
 * 支持从TXT、JSON、CSV文件读取URL列表
 */

import * as fs from 'fs';
import * as path from 'path';

/**
 * 从文件读取URL列表
 * @param filePath 文件路径
 * @returns URL列表
 */
export function readUrlsFromFile(filePath: string): string[] {
  if (!fs.existsSync(filePath)) {
    throw new Error(`文件不存在: ${filePath}`);
  }

  const ext = path.extname(filePath).toLowerCase();
  const content = fs.readFileSync(filePath, 'utf-8');

  switch (ext) {
    case '.txt':
      return readUrlsFromTxt(content);
    case '.json':
      return readUrlsFromJson(content);
    case '.csv':
      return readUrlsFromCsv(content);
    default:
      throw new Error(`不支持的文件格式: ${ext}，支持格式: .txt, .json, .csv`);
  }
}

/**
 * 从TXT文件读取URL（每行一个URL）
 */
function readUrlsFromTxt(content: string): string[] {
  const urls = content
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#')); // 过滤空行和注释

  if (urls.length === 0) {
    throw new Error('TXT文件中没有找到有效的URL');
  }

  return urls;
}

/**
 * 从JSON文件读取URL
 * 支持格式：
 * - ["url1", "url2", ...]
 * - [{"url": "url1", ...}, ...]
 */
function readUrlsFromJson(content: string): string[] {
  try {
    const data = JSON.parse(content);

    if (!Array.isArray(data)) {
      throw new Error('JSON文件必须包含一个数组');
    }

    if (data.length === 0) {
      throw new Error('JSON数组中没有任何URL');
    }

    // 如果是字符串数组
    if (typeof data[0] === 'string') {
      return data.filter((url) => typeof url === 'string' && url.trim());
    }

    // 如果是对象数组，提取url字段
    if (typeof data[0] === 'object' && data[0] !== null) {
      const urls = data
        .map((item: any) => {
          if (typeof item === 'string') {
            return item;
          }
          if (item && typeof item === 'object') {
            return item.url || item.URL || item.Url;
          }
          return null;
        })
        .filter((url: any) => url && typeof url === 'string' && url.trim());

      if (urls.length === 0) {
        throw new Error('JSON对象数组中找不到有效的url字段');
      }

      return urls;
    }

    throw new Error('JSON格式不正确，期望字符串数组或对象数组');
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new Error(`JSON解析失败: ${error.message}`);
    }
    throw error;
  }
}

/**
 * 从CSV文件读取URL（第一列为URL，支持表头）
 */
function readUrlsFromCsv(content: string): string[] {
  const lines = content.split('\n').map((line) => line.trim()).filter((line) => line);

  if (lines.length === 0) {
    throw new Error('CSV文件中没有找到有效内容');
  }

  // 检查是否有表头（第一行是否包含'url'、'URL'等关键词）
  const firstLine = lines[0].toLowerCase();
  const hasHeader = firstLine.includes('url');

  const startIndex = hasHeader ? 1 : 0;
  const urls: string[] = [];

  for (let i = startIndex; i < lines.length; i++) {
    const line = lines[i];
    // CSV解析：取第一列（逗号分隔）
    const columns = line.split(',').map((col) => col.trim());
    const url = columns[0];

    if (url && url.length > 0) {
      // 移除可能的引号
      const cleanUrl = url.replace(/^["']|["']$/g, '');
      if (cleanUrl.startsWith('http://') || cleanUrl.startsWith('https://')) {
        urls.push(cleanUrl);
      }
    }
  }

  if (urls.length === 0) {
    throw new Error('CSV文件中没有找到有效的URL');
  }

  return urls;
}

/**
 * 验证URL格式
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
 * 过滤和验证URL列表
 */
export function validateUrls(urls: string[]): { valid: string[]; invalid: string[] } {
  const valid: string[] = [];
  const invalid: string[] = [];

  urls.forEach((url) => {
    if (isValidUrl(url)) {
      valid.push(url);
    } else {
      invalid.push(url);
    }
  });

  return { valid, invalid };
}