/**
 * 竞品自动发现模块 - 主入口
 * 整合所有子模块，提供统一的公共API
 * 使用浏览器池复用实例，减少启动时间 3-5 秒
 */

import { Page } from 'puppeteer';
import { GoogleSearchResult } from '../../core/types';
import { config } from '../../utils/config';
import { isValidUrl } from '../../utils/url';

// 导入子模块
import { simulateMouseMovement, simulateScrolling, getHumanLikeDelay } from './behavior';
import { setupPageAntiDetection, handleCaptchaPage, handleConsentPage } from './browser';
import { acquireBrowser, AcquiredBrowser } from './browserPool';
import { extractSearchResults } from './extractor';
import {
  GoogleSearchOptions,
  buildGoogleSearchUrl,
  extractSearchQueryFromUrl,
} from './utils';

// 重新导出类型和工具函数
export type { GoogleSearchOptions };
export { extractSearchQueryFromUrl };

/**
 * 使用Google搜索查找竞品
 */
export async function findCompetitors(
  query: string,
  options: GoogleSearchOptions = {}
): Promise<GoogleSearchResult[]> {
  const maxResults = options.maxResults || config.googleSearch.maxResults;
  const headless = options.headless !== undefined ? options.headless : true;

  let acquired: AcquiredBrowser | null = null;
  let page: Page | null = null;

  try {
    // 从浏览器池获取实例（复用或新建），减少启动时间
    acquired = await acquireBrowser(options);
    const browser = acquired.browser;

    let pageInstance: Page;
    try {
      pageInstance = await browser.newPage();
      page = pageInstance;
    } catch (pageError: any) {
      if (pageError.message?.includes('Target closed') || pageError.message?.includes('Connection')) {
        throw new Error('Chrome浏览器连接已断开，请检查Chrome是否正确安装：npm run setup:puppeteer');
      }
      throw pageError;
    }

    // 设置页面反检测
    await setupPageAntiDetection(pageInstance);

    // 添加随机延迟，模拟人类行为
    const initialDelay = getHumanLikeDelay(1000, 3000);
    await pageInstance.waitForTimeout(initialDelay);

    // 构建搜索URL
    const searchUrl = buildGoogleSearchUrl(query, options);

    // 访问搜索页面
    await pageInstance.goto(searchUrl, {
      waitUntil: 'domcontentloaded',
      timeout: 60000,
    });

    // 等待页面稳定
    await pageInstance.waitForTimeout(getHumanLikeDelay(2000, 4000));

    // 模拟人类行为：鼠标移动和滚动
    if (!headless) {
      // 有头模式：模拟鼠标移动
      await simulateMouseMovement(pageInstance);
      await pageInstance.waitForTimeout(getHumanLikeDelay(500, 1500));

      // 模拟滚动行为
      await simulateScrolling(pageInstance);
      await pageInstance.waitForTimeout(getHumanLikeDelay(1000, 2000));
    } else {
      // 无头模式：仍然模拟滚动（不显示但有效果）
      await simulateScrolling(pageInstance);
      await pageInstance.waitForTimeout(getHumanLikeDelay(1000, 2000));
    }

    // 处理验证页面
    await handleCaptchaPage(pageInstance, searchUrl, headless === true);

    // 处理同意页面
    await handleConsentPage(pageInstance, searchUrl);

    // 提取搜索结果
    const results = await extractSearchResults(pageInstance, maxResults);
    
    // 过滤有效URL
    const validResults = results.filter((result) => isValidUrl(result.url));
    
    return validResults;
  } catch (error) {
    console.error('Google搜索失败:', error);
    
    // 提取错误信息
    let errorMessage = '未知错误';
    if (error instanceof Error) {
      errorMessage = error.message;
    } else if (typeof error === 'string') {
      errorMessage = error;
    } else if (error && typeof error === 'object') {
      const err = error as any;
      errorMessage = err.message || err.toString() || JSON.stringify(error);
    }
    
    // 检查是否是Chrome未安装的错误
    if (errorMessage.includes('Could not find Chrome')) {
      throw new Error(
        `竞品发现失败: Chrome浏览器未安装。请运行: npx puppeteer browsers install chrome\n` +
        `或使用脚本: npm run setup:puppeteer`
      );
    }
    
    // 检查是否是连接错误
    if (errorMessage.includes('socket hang up') || errorMessage.includes('ECONNRESET') || 
        errorMessage.includes('WebSocket') || errorMessage.includes('connection')) {
      throw new Error(
        `竞品发现失败: Chrome浏览器连接失败。可能原因：\n` +
        `1. Chrome浏览器启动失败或崩溃\n` +
        `2. 系统Chrome版本与Puppeteer不兼容\n` +
        `3. 端口被占用\n` +
        `建议：\n` +
        `- 尝试使用Puppeteer Chrome: 设置 USE_SYSTEM_CHROME=false 并运行 npm run setup:puppeteer\n` +
        `- 或检查系统Chrome是否正常运行`
      );
    }
    
    // 检查是否是超时错误
    if (errorMessage.includes('Timeout') || errorMessage.includes('timeout')) {
      throw new Error(
        `竞品发现失败: Google搜索超时。可能原因：\n` +
        `1. Google检测到自动化访问，需要人工验证\n` +
        `2. 网络连接较慢\n` +
        `3. Google临时限制访问\n` +
        `建议：稍后重试，或使用代理`
      );
    }
    
    throw new Error(`竞品发现失败: ${errorMessage}`);
  } finally {
    if (page) {
      try {
        await page.close();
      } catch (closeError) {
        // 忽略关闭错误
      }
    }
    if (acquired) {
      acquired.release(); // 归还浏览器到池，不关闭实例
    }
  }
}

/**
 * 批量搜索竞品（支持多个查询）
 */
export async function findCompetitorsBatch(
  queries: string[],
  options: GoogleSearchOptions = {}
): Promise<Map<string, GoogleSearchResult[]>> {
  const results = new Map<string, GoogleSearchResult[]>();
  
  for (const query of queries) {
    try {
      const searchResults = await findCompetitors(query, options);
      results.set(query, searchResults);
      
      // 在搜索之间添加延迟，避免被限制
      if (queries.length > 1) {
        await new Promise((resolve) => setTimeout(resolve, 3000));
      }
    } catch (error) {
      console.error(`搜索查询 "${query}" 失败:`, error);
      results.set(query, []);
    }
  }
  
  return results;
}
