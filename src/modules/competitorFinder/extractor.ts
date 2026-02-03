/**
 * 搜索结果提取模块
 * 从Google搜索结果页面提取URL、标题、摘要
 */

import { Page } from 'puppeteer';
import { GoogleSearchResult } from '../../core/types';
import { getHumanLikeDelay, simulateScrolling } from './behavior';
import * as fs from 'fs';
import * as path from 'path';

/**
 * 从搜索结果页面提取URL
 */
export async function extractSearchResults(page: Page, maxResults: number): Promise<GoogleSearchResult[]> {
  const results: GoogleSearchResult[] = [];
  
  try {
    // 等待页面加载，检查是否有验证页面或同意条款
    try {
      // 检查是否有"同意"或"接受"按钮（欧盟/英国等地区）
      const acceptButton = await page.$('button:has-text("Accept"), button:has-text("I agree"), button:has-text("同意")');
      if (acceptButton) {
        await acceptButton.click();
        await page.waitForTimeout(2000);
      }
    } catch {
      // 忽略，可能没有同意按钮
    }
    
    // 检查当前URL和页面内容，看是否被重定向到验证页面
    const currentUrl = page.url();
    const pageContent = await page.content();
    
    // 检查是否是验证页面（通过URL或页面内容）
    const isCaptchaPage = currentUrl.includes('consent.google.com') || 
                          currentUrl.includes('accounts.google.com') || 
                          currentUrl.includes('sorry.google.com') ||
                          currentUrl.includes('captcha') ||
                          pageContent.includes('recaptcha') ||
                          pageContent.includes('unusual traffic') ||
                          pageContent.includes('Our systems have detected') ||
                          pageContent.includes('g-recaptcha');
    
    if (isCaptchaPage) {
      throw new Error('Google检测到自动化访问并显示验证页面。建议：1) 使用代理 2) 增加延迟 3) 使用非无头模式手动验证 4) 稍后重试');
    }
    
    // 等待搜索结果加载，尝试多种选择器
    // Google的搜索结果选择器可能有多种变体
    const possibleSelectors = [
      'div.g',                    // 标准搜索结果
      'div[data-ved]',            // 带data-ved属性的div
      '.tF2Cxc',                  // 新的搜索结果类
      '#search .g',                // 在search容器内的结果
      'div[data-sokoban-container]', // 另一种容器
      'div.yuRUbf',               // 另一种结果容器
      'div[jscontroller]',        // 带jscontroller的结果
    ];
    
    let foundSelector = false;
    let lastError: Error | null = null;
    
    // 先等待页面基本加载完成
    await page.waitForTimeout(3000);
    
    // 尝试每个选择器，找到可用的
    for (const selector of possibleSelectors) {
      try {
        await page.waitForSelector(selector, { timeout: 10000 });
        foundSelector = true;
        console.log(`找到搜索结果选择器: ${selector}`);
        break;
      } catch (error) {
        lastError = error as Error;
        // 继续尝试下一个选择器
      }
    }
    
    // 如果所有选择器都失败，尝试检查页面内容
    if (!foundSelector) {
      // 检查页面是否真的加载了搜索结果
      const pageContent = await page.content();
      const hasSearchResults = pageContent.includes('search') || 
                               pageContent.includes('result') ||
                               pageContent.includes('www.google.com');
      
      if (!hasSearchResults) {
        // 保存页面内容以便调试
        try {
          const outputDir = path.join(process.cwd(), 'output');
          if (!fs.existsSync(outputDir)) {
            fs.mkdirSync(outputDir, { recursive: true });
          }
          const debugFile = path.join(outputDir, `google-page-debug-${Date.now()}.html`);
          fs.writeFileSync(debugFile, pageContent);
          await page.screenshot({ path: debugFile.replace('.html', '.png'), fullPage: true });
          console.log(`已保存页面内容到: ${debugFile}`);
        } catch (screenshotError) {
          // 忽略调试文件保存错误
        }
        throw new Error('页面可能未正确加载，或Google检测到自动化访问。已保存调试文件到output目录。');
      }
      
      // 如果页面有内容但找不到选择器，尝试更通用的方法
      console.warn('未找到标准搜索结果选择器，尝试通用提取方法...');
    }
    
    // 再等待一下，确保内容完全加载（使用更自然的延迟）
    await page.waitForTimeout(getHumanLikeDelay(1500, 3000));
    
    // 滚动页面以加载更多搜索结果（Google使用懒加载）
    // 多次滚动，确保加载所有可见的搜索结果
    for (let scrollAttempt = 0; scrollAttempt < 3; scrollAttempt++) {
      await page.evaluate(() => {
        window.scrollBy({
          top: window.innerHeight * 0.8, // 每次滚动80%的视口高度
          behavior: 'smooth'
        });
      });
      await page.waitForTimeout(getHumanLikeDelay(800, 1500)); // 等待内容加载
    }
    
    // 滚动回顶部，准备提取
    await page.evaluate(() => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    await page.waitForTimeout(getHumanLikeDelay(500, 1000));
    
    // 再次模拟滚动，确保页面内容被"阅读"
    if (Math.random() > 0.3) { // 70%的概率进行额外滚动
      await simulateScrolling(page);
      await page.waitForTimeout(getHumanLikeDelay(500, 1000));
    }
    
    // 提取搜索结果，尝试多种选择器
    const searchResults = await page.evaluate((max) => {
      const items: GoogleSearchResult[] = [];
      // 尝试多种选择器，按优先级顺序
      let resultElements: NodeListOf<Element> | null = null;
      let selectorUsed = '';
      
      // 方法1: 标准搜索结果容器（最准确）
      resultElements = document.querySelectorAll('div.g');
      if (resultElements.length > 0) {
        selectorUsed = 'div.g';
      }
      
      // 方法2: 如果div.g为空，尝试其他选择器
      // 注意：div[data-ved] 可能匹配到很多元素，需要进一步过滤
      if (!resultElements || resultElements.length === 0) {
        const allDataVed = document.querySelectorAll('div[data-ved]');
        // 过滤：只保留包含h3标题和外部链接的元素（真正的搜索结果）
        const filtered: Element[] = [];
        allDataVed.forEach((div) => {
          const h3 = div.querySelector('h3');
          const link = div.querySelector('a[href^="http"]') || div.querySelector('a[href^="/url"]');
          // 必须同时有h3和链接，且不在广告区域
          if (h3 && link && !div.closest('[data-ved].ads')) {
            filtered.push(div);
          }
        });
        if (filtered.length > 0) {
          resultElements = filtered as any as NodeListOf<Element>;
          selectorUsed = 'div[data-ved] (filtered)';
        }
      }
      
      if (!resultElements || resultElements.length === 0) {
        resultElements = document.querySelectorAll('.tF2Cxc');
        if (resultElements.length > 0) {
          selectorUsed = '.tF2Cxc';
        }
      }
      
      if (!resultElements || resultElements.length === 0) {
        resultElements = document.querySelectorAll('#search .g');
        if (resultElements.length > 0) {
          selectorUsed = '#search .g';
        }
      }
      
      if (!resultElements || resultElements.length === 0) {
        resultElements = document.querySelectorAll('div[data-sokoban-container]');
        if (resultElements.length > 0) {
          selectorUsed = 'div[data-sokoban-container]';
        }
      }
      
      if (!resultElements || resultElements.length === 0) {
        resultElements = document.querySelectorAll('div.yuRUbf');
        if (resultElements.length > 0) {
          selectorUsed = 'div.yuRUbf';
        }
      }
      
      // 如果所有标准选择器都失败，尝试更通用的方法
      if (!resultElements || resultElements.length === 0) {
        // 查找所有包含h3标题和外部链接的div（更严格的过滤）
        const allDivs = document.querySelectorAll('div');
        const divsWithLinks: Element[] = [];
        allDivs.forEach((div) => {
          const h3 = div.querySelector('h3');
          const link = div.querySelector('a[href^="http"]') as HTMLAnchorElement | null ||
                      div.querySelector('a[href^="/url"]') as HTMLAnchorElement | null;
          // 必须同时有h3和外部链接，且不是Google域名
          if (h3 && link && link.href) {
            let linkUrl = link.href;
            // 处理相对URL
            if (linkUrl.startsWith('/url')) {
              try {
                const urlObj = new URL(linkUrl, window.location.origin);
                if (urlObj.searchParams.has('url')) {
                  linkUrl = urlObj.searchParams.get('url') || linkUrl;
                }
              } catch {}
            }
            if (linkUrl && 
                !linkUrl.includes('google.com') && 
                !linkUrl.includes('googleusercontent.com') &&
                !linkUrl.includes('googleadservices.com')) {
              // 排除广告和其他非搜索结果元素
              const parent = div.closest('div[data-ved]');
              if (parent) {
                divsWithLinks.push(div);
              }
            }
          }
        });
        if (divsWithLinks.length > 0) {
          resultElements = divsWithLinks as any as NodeListOf<Element>;
          selectorUsed = 'generic-with-h3-and-link';
        }
      }
      
      if (!resultElements || resultElements.length === 0) {
        return { items: [], selectorUsed: 'none', totalFound: 0 };
      }
      
      // 过滤和提取结果
      const seenUrls = new Set<string>();
      let validCount = 0;
      
      resultElements.forEach((element: Element, index: number) => {
        if (items.length >= max) return;
        
        // 查找标题（尝试多种选择器，优先h3）
        const titleElement = element.querySelector('h3') || 
                           element.querySelector('h2') ||
                           element.querySelector('[role="heading"]');
        
        // 查找链接（尝试多种选择器）
        let linkElement = element.querySelector('a[href^="http"]') as HTMLAnchorElement | null;
        if (!linkElement) {
          linkElement = element.querySelector('a[href^="/url"]') as HTMLAnchorElement | null;
        }
        if (!linkElement) {
          // 尝试查找所有链接，选择第一个外部链接
          const allLinks = element.querySelectorAll('a[href]');
          for (let i = 0; i < allLinks.length; i++) {
            const link = allLinks[i] as HTMLAnchorElement;
            const href = link.getAttribute('href');
            if (href && (href.startsWith('http') || href.startsWith('/url'))) {
              linkElement = link;
              break;
            }
          }
        }
        
        // 查找摘要（尝试多种选择器）
        const snippetElement = element.querySelector('span[data-sncf]') || 
                              element.querySelector('.VwiC3b') ||
                              element.querySelector('.IsZvec') ||
                              element.querySelector('.VwiC3b.yXK7lf') ||
                              element.querySelector('span[style*="-webkit-line-clamp"]') ||
                              element.querySelector('.s span') ||
                              element.querySelector('span');
        
        if (linkElement && titleElement) {
          let url = linkElement.href || linkElement.getAttribute('href') || '';
          const title = titleElement.textContent?.trim() || '';
          const snippet = snippetElement?.textContent?.trim() || '';
          
          // 处理Google重定向URL和相对URL
          try {
            if (url.startsWith('/url')) {
              // 相对URL，需要转换为绝对URL
              const urlObj = new URL(url, window.location.origin);
              if (urlObj.searchParams.has('url')) {
                url = urlObj.searchParams.get('url') || url;
              } else if (urlObj.searchParams.has('q')) {
                url = urlObj.searchParams.get('q') || url;
              }
            } else if (url) {
              const urlObj = new URL(url);
              if (urlObj.hostname === 'www.google.com' || urlObj.hostname === 'www.google.com.hk') {
                if (urlObj.searchParams.has('url')) {
                  url = urlObj.searchParams.get('url') || url;
                } else if (urlObj.pathname === '/url') {
                  // 处理 /url?q=... 格式
                  const q = urlObj.searchParams.get('q');
                  if (q) {
                    url = q;
                  }
                }
              }
            }
          } catch {
            // 如果解析失败，使用原始URL
          }
          
          // 过滤无效URL和重复URL
          // 排除Google相关域名、无效URL、重复URL
          if (url && 
              (url.startsWith('http://') || url.startsWith('https://')) &&
              !url.includes('google.com') && 
              !url.includes('googleusercontent.com') &&
              !url.includes('googleadservices.com') &&
              !url.includes('gstatic.com') &&
              !url.includes('youtube.com') && // 排除YouTube（通常是视频结果）
              !seenUrls.has(url) &&
              title.length > 0 &&
              title.length < 200) { // 标题不能太长（可能是错误提取）
            seenUrls.add(url);
            items.push({
              title,
              url,
              snippet: snippet.substring(0, 500), // 限制摘要长度
              rank: items.length + 1,
            });
            validCount++;
          }
        }
      });
      
      return { items, selectorUsed, totalFound: resultElements.length, validCount };
    }, maxResults);
    
    // 提取结果
    const extractedResults = Array.isArray(searchResults) ? searchResults : searchResults.items || [];
    const selectorInfo = (searchResults as any).selectorUsed || 'unknown';
    const totalFound = (searchResults as any).totalFound || extractedResults.length;
    const validCount = (searchResults as any).validCount || extractedResults.length;
    
    if (extractedResults.length > 0) {
      console.log(`使用选择器: ${selectorInfo}, 找到 ${totalFound} 个元素, 提取到 ${validCount} 个有效结果`);
    }
    
    results.push(...extractedResults);
    
    if (results.length === 0) {
      // 如果没找到结果，尝试保存页面内容以便调试
      try {
        const pageContent = await page.content();
        const outputDir = path.join(process.cwd(), 'output');
        if (!fs.existsSync(outputDir)) {
          fs.mkdirSync(outputDir, { recursive: true });
        }
        const debugFile = path.join(outputDir, `google-page-debug-${Date.now()}.html`);
        fs.writeFileSync(debugFile, pageContent);
        console.warn(`未找到搜索结果，已保存页面内容到: ${debugFile}`);
        
        // 也保存截图
        await page.screenshot({ path: debugFile.replace('.html', '.png'), fullPage: true });
        console.warn(`已保存页面截图到: ${debugFile.replace('.html', '.png')}`);
      } catch (debugError) {
        // 忽略调试文件保存错误
      }
      
      throw new Error('未找到搜索结果。可能原因：1) Google检测到自动化访问 2) 页面结构已改变 3) 网络问题。已保存调试文件到output目录。');
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('未找到搜索结果')) {
      throw error; // 重新抛出我们自己的错误
    }
    console.warn('提取搜索结果时出错:', error);
    throw new Error(`提取搜索结果失败: ${error instanceof Error ? error.message : String(error)}`);
  }
  
  return results;
}
