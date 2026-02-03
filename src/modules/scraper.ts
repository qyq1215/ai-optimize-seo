/**
 * 网页TDK抓取模块
 * 支持反爬措施：随机延迟、随机UA、随机请求头
 * 支持CSR（客户端渲染）页面：通过Puppeteer执行JavaScript
 */

import axios, { AxiosRequestConfig } from 'axios';
import * as cheerio from 'cheerio';
import { Page } from 'puppeteer';
import { TDKInfo, ScraperError, ScraperOptions } from '../core/types';
import { config } from '../utils/config';
import { cleanText, stripHtmlTags, extractPreview } from '../utils/text';
import { launchBrowserWithRetry, setupPageAntiDetection, createChromeLaunchOptions } from './competitorFinder/browser';
import { GoogleSearchOptions } from './competitorFinder/utils';
import * as os from 'os';
import * as path from 'path';

// 动态导入random-useragent，避免类型问题
let randomUserAgentModule: any = null;
try {
  randomUserAgentModule = require('random-useragent');
} catch {
  // 如果包不存在，使用配置中的UA列表
}

/**
 * 随机延迟函数
 */
function randomDelay(min: number, max: number): Promise<void> {
  const delay = Math.floor(Math.random() * (max - min + 1)) + min;
  return new Promise((resolve) => setTimeout(resolve, delay));
}

/**
 * 获取随机User-Agent
 */
function getRandomUserAgent(): string {
  try {
    if (randomUserAgentModule) {
      // random-useragent 0.5.0 的API：getRandom() 或直接调用
      let ua: string | null = null;
      
      // 尝试 getRandom() 方法
      if (typeof randomUserAgentModule.getRandom === 'function') {
        ua = randomUserAgentModule.getRandom();
      }
      // 尝试 default.getRandom()
      else if (randomUserAgentModule.default && typeof randomUserAgentModule.default.getRandom === 'function') {
        ua = randomUserAgentModule.default.getRandom();
      }
      // 尝试直接作为函数调用
      else if (typeof randomUserAgentModule === 'function') {
        ua = randomUserAgentModule();
      }
      
      if (ua && typeof ua === 'string') {
        return ua;
      }
    }
  } catch (error) {
    // 如果random-useragent失败，从配置中随机选择
    console.warn('random-useragent failed, using config UA list:', error);
  }
  // 从配置中随机选择
  const agents = config.scraper.userAgents;
  return agents[Math.floor(Math.random() * agents.length)];
}

/**
 * 生成随机请求头
 */
function getRandomHeaders(): Record<string, string> {
  const userAgent = getRandomUserAgent();
  
  return {
    'User-Agent': userAgent,
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
    'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
    'Accept-Encoding': 'gzip, deflate, br',
    'Connection': 'keep-alive',
    'Upgrade-Insecure-Requests': '1',
    'Sec-Fetch-Dest': 'document',
    'Sec-Fetch-Mode': 'navigate',
    'Sec-Fetch-Site': 'none',
    'Cache-Control': 'max-age=0',
  };
}

/**
 * 从HTML字符串或Puppeteer Page对象中提取TDK信息
 */
async function extractTDKFromHTML(
  source: string | Page,
  url: string
): Promise<TDKInfo> {
  let $: cheerio.CheerioAPI;
  let htmlContent: string;

  if (typeof source === 'string') {
    // 从HTML字符串解析
    htmlContent = source;
    $ = cheerio.load(htmlContent);
  } else {
    // 从Puppeteer Page对象获取HTML
    htmlContent = await source.content();
    $ = cheerio.load(htmlContent);
  }

  // 提取Title
  const title = cleanText($('title').first().text() || '');

  // 提取Description
  let description = '';
  const metaDescription = $('meta[name="description"]').attr('content');
  if (metaDescription) {
    description = cleanText(metaDescription);
  } else {
    // 如果没有meta description，尝试从og:description获取
    description = cleanText($('meta[property="og:description"]').attr('content') || '');
  }

  // 提取Keywords
  let keywords = '';
  const metaKeywords = $('meta[name="keywords"]').attr('content');
  if (metaKeywords) {
    keywords = cleanText(metaKeywords);
  }

  // 提取H1
  const h1 = cleanText($('h1').first().text() || '');

  // 提取H2列表
  const h2List: string[] = [];
  $('h2').each((_, element) => {
    const text = cleanText($(element).text());
    if (text) {
      h2List.push(text);
    }
  });

  // 提取正文预览
  let contentPreview = '';
  // 尝试从main、article、.content等常见容器提取
  const contentSelectors = ['main', 'article', '.content', '.post-content', '#content', 'body'];
  for (const selector of contentSelectors) {
    const content = $(selector).first();
    if (content.length > 0) {
      // 移除script和style标签
      content.find('script, style').remove();
      const text = stripHtmlTags(content.html() || '');
      if (text.length > 100) {
        contentPreview = extractPreview(text, 300);
        break;
      }
    }
  }

  // 如果还是没有找到内容，从body提取
  if (!contentPreview) {
    const body = $('body');
    body.find('script, style, nav, header, footer, aside').remove();
    const text = stripHtmlTags(body.html() || '');
    contentPreview = extractPreview(text, 300);
  }

  // 构建TDK信息
  const tdkInfo: TDKInfo = {
    title: title || '未找到标题',
    description: description || '未找到描述',
    keywords: keywords || '',
    h1: h1 || undefined,
    h2: h2List.length > 0 ? h2List : undefined,
    contentPreview: contentPreview || undefined,
    url,
    extractedAt: new Date(),
  };

  return tdkInfo;
}

/**
 * 检测页面是否为CSR（客户端渲染）页面
 */
function isLikelyCSRPage(tdk: TDKInfo, htmlContent?: string): boolean {
  // 检查title是否为空或只有默认值
  const emptyTitles = ['', '未找到标题', 'loading', 'loading...', 'untitled', 'untitled document'];
  if (emptyTitles.includes(tdk.title.toLowerCase())) {
    return true;
  }

  // 检查description是否为空
  if (!tdk.description || tdk.description === '未找到描述') {
    return true;
  }

  // 如果提供了HTML内容，检查body内容是否很少
  if (htmlContent) {
    const $ = cheerio.load(htmlContent);
    const bodyText = $('body').text().trim();
    
    // 如果body内容很少（少于100字符），可能是CSR骨架
    if (bodyText.length < 100) {
      return true;
    }

    // 检查是否存在明显的CSR框架标识
    const csrIndicators = [
      '#root',
      '#app',
      '#__next',
      '[data-reactroot]',
      '[data-vue-app]',
      '.ng-scope',
    ];
    
    for (const selector of csrIndicators) {
      if ($(selector).length > 0) {
        // 如果找到了CSR标识，但内容很少，很可能是CSR
        if (bodyText.length < 200) {
          return true;
        }
      }
    }
  }

  return false;
}

/**
 * 使用浏览器抓取CSR页面的TDK信息
 */
async function scrapeTDKWithBrowser(
  url: string,
  options: ScraperOptions = {}
): Promise<TDKInfo> {
  const browserTimeout = options.browserTimeout || 30000;
  const headless = options.headless !== undefined ? options.headless : true;
  
  // 创建临时用户数据目录
  const userDataDir = path.join(os.tmpdir(), `puppeteer-scraper-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`);
  
  let browser;
  let page;
  
  try {
    // 创建Chrome启动选项
    const googleSearchOptions: GoogleSearchOptions = {
      headless,
    };
    const launchOptions = createChromeLaunchOptions(
      googleSearchOptions,
      userDataDir
    );
    
    // 启动浏览器
    const useSystemChrome = config.googleSearch.useSystemChrome || false;
    browser = await launchBrowserWithRetry(launchOptions, useSystemChrome);
    
    // 创建新页面
    page = await browser.newPage();
    
    // 设置反检测
    await setupPageAntiDetection(page);
    
    // 设置超时
    page.setDefaultNavigationTimeout(browserTimeout);
    page.setDefaultTimeout(browserTimeout);
    
    // 导航到目标URL
    await page.goto(url, {
      waitUntil: 'networkidle0',
      timeout: browserTimeout,
    });
    
    // 如果指定了等待选择器，等待其出现
    if (options.waitForSelector) {
      try {
        await page.waitForSelector(options.waitForSelector, {
          timeout: browserTimeout,
        });
      } catch (error) {
        console.warn(`等待选择器 ${options.waitForSelector} 超时，继续提取TDK...`);
      }
    }
    
    // 额外等待一段时间，确保JavaScript执行完成
    await page.waitForTimeout(2000);
    
    // 从渲染后的DOM中提取TDK
    const tdk = await extractTDKFromHTML(page, url);
    
    return tdk;
  } catch (error: any) {
    throw new ScraperError(
      `浏览器模式抓取失败: ${error.message || '未知错误'}`,
      url
    );
  } finally {
    // 清理资源
    try {
      if (page) {
        await page.close();
      }
      if (browser) {
        await browser.close();
      }
    } catch (cleanupError) {
      console.warn('清理浏览器资源时出错:', cleanupError);
    }
    
    // 清理临时目录（异步，不阻塞）
    try {
      const fs = require('fs');
      if (fs.existsSync(userDataDir)) {
        fs.rmSync(userDataDir, { recursive: true, force: true });
      }
    } catch (dirError) {
      // 忽略目录清理错误
    }
  }
}

/**
 * 抓取网页TDK信息
 * 支持智能降级：默认使用axios（快速），检测到CSR页面时自动降级到浏览器模式
 */
export async function scrapeTDK(
  url: string,
  options: ScraperOptions = {}
): Promise<TDKInfo> {
  // 如果用户明确指定使用浏览器模式，直接使用
  if (options.useBrowser === true) {
    return await scrapeTDKWithBrowser(url, options);
  }

  // 默认先尝试axios方式（快速，适合SSR页面）
  try {
    // 应用随机延迟（反爬措施）
    const delay = options.delay || 
      Math.floor(Math.random() * (config.scraper.requestDelayMax - config.scraper.requestDelayMin + 1)) + 
      config.scraper.requestDelayMin;
    
    await randomDelay(delay, delay + 1000);

    // 准备请求配置
    const requestConfig: AxiosRequestConfig = {
      url,
      method: 'GET',
      timeout: options.timeout || config.scraper.timeout,
      headers: options.headers || getRandomHeaders(),
      maxRedirects: 5,
      validateStatus: (status) => status >= 200 && status < 400,
    };

    // 如果指定了User-Agent，使用指定的
    if (options.userAgent) {
      requestConfig.headers = {
        ...requestConfig.headers,
        'User-Agent': options.userAgent,
      };
    }

    let response;
    let retries = options.retries || 3;
    let lastError: Error | null = null;

    // 重试机制
    while (retries > 0) {
      try {
        response = await axios(requestConfig);
        break;
      } catch (error: any) {
        lastError = error;
        retries--;

        if (retries > 0) {
          // 重试前等待更长时间
          await randomDelay(3000, 5000);
          // 更换User-Agent
          requestConfig.headers = getRandomHeaders();
        }
      }
    }

    if (!response) {
      const statusCode = (lastError as any)?.response?.status;
      throw new ScraperError(
        `抓取失败: ${lastError?.message || '未知错误'}`,
        url,
        statusCode
      );
    }

    // 检查响应状态
    if (response.status >= 400) {
      throw new ScraperError(
        `HTTP错误: ${response.status}`,
        url,
        response.status
      );
    }

    // 从HTML中提取TDK
    const tdk = await extractTDKFromHTML(response.data, url);

    // 检测是否为CSR页面
    if (isLikelyCSRPage(tdk, response.data)) {
      // 自动降级到浏览器模式
      console.log(`检测到CSR页面，自动切换到浏览器模式: ${url}`);
      return await scrapeTDKWithBrowser(url, options);
    }

    return tdk;
  } catch (error: any) {
    // 如果axios方式失败，尝试浏览器模式作为降级
    if (error instanceof ScraperError && error.statusCode && error.statusCode >= 400) {
      // HTTP错误，不降级
      throw error;
    }
    
    // 其他错误，尝试浏览器模式
    console.log(`Axios抓取失败，尝试浏览器模式: ${url}`, error.message);
    try {
      return await scrapeTDKWithBrowser(url, options);
    } catch (browserError) {
      // 浏览器模式也失败，抛出原始错误
      throw error;
    }
  }
}

/**
 * 批量抓取TDK信息（带并发控制）
 */
export async function scrapeTDKBatch(
  urls: string[],
  options: ScraperOptions = {}
): Promise<Array<{ url: string; tdk?: TDKInfo; error?: string }>> {
  // 导入 p-limit（v3 支持 CommonJS，可以直接使用 require 或 import）
  const pLimit = require('p-limit');
  const limit = pLimit(options.maxConcurrentRequests || config.scraper.maxConcurrentRequests);

  const results = await Promise.all(
    urls.map((url) =>
      limit(async () => {
        try {
          const tdk = await scrapeTDK(url, options);
          return { url, tdk };
        } catch (error: any) {
          return {
            url,
            error: error.message || '抓取失败',
          };
        }
      })
    )
  );

  return results;
}
