/**
 * Chrome浏览器管理模块
 * Chrome启动、配置、webdriver特征隐藏、验证页面处理
 */

import puppeteer, { Browser, Page } from 'puppeteer';
import { config } from '../../utils/config';
import { GoogleSearchOptions } from './utils';
import { getHumanLikeDelay } from './behavior';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Chrome启动选项接口
 */
export interface ChromeLaunchOptions {
  headless: boolean | 'new';
  env: Record<string, string | undefined>;
  args: string[];
  pipe?: boolean;
  executablePath?: string;
  timeout?: number;
}

/**
 * 创建Chrome启动选项
 */
export function createChromeLaunchOptions(
  options: GoogleSearchOptions,
  userDataDir: string
): ChromeLaunchOptions {
  const headless = options.headless !== undefined ? options.headless : true;
  
  // 设置环境变量，禁用崩溃报告
  const env = {
    ...process.env,
    CHROME_CRASH_DIR: userDataDir,
  };
  
  // 准备Chrome启动参数
  const chromeArgs = [
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-dev-shm-usage',
    '--disable-accelerated-2d-canvas',
    '--no-first-run',
    '--no-zygote',
    '--disable-gpu',
    '--disable-web-security',
    '--disable-features=IsolateOrigins,site-per-process',
    '--disable-blink-features=AutomationControlled',
    '--remote-debugging-port=0',
    '--user-data-dir=' + userDataDir,
    '--crash-dumps-dir=' + userDataDir,
    '--disable-crash-reporter',
    '--disable-breakpad',
    '--disable-features=Crashpad',
    '--disable-background-networking',
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
    '--disable-client-side-phishing-detection',
    '--disable-component-update',
    '--disable-default-apps',
    '--disable-extensions',
    '--disable-hang-monitor',
    '--disable-popup-blocking',
    '--disable-prompt-on-repost',
    '--disable-sync',
    '--metrics-recording-only',
    '--no-default-browser-check',
    '--safebrowsing-disable-auto-update',
    '--enable-automation',
    '--password-store=basic',
    '--use-mock-keychain',
  ];
  
  // 检测并配置代理
  let proxyUrl = config.googleSearch.proxyUrl;
  
  // 如果没有配置代理，尝试从系统环境变量读取
  if (!proxyUrl) {
    const proxyEnvVars = [
      'HTTP_PROXY',
      'HTTPS_PROXY',
      'http_proxy',
      'https_proxy',
      'ALL_PROXY',
      'all_proxy',
    ];
    
    for (const envVar of proxyEnvVars) {
      if (process.env[envVar]) {
        proxyUrl = process.env[envVar];
        console.log(`从环境变量 ${envVar} 读取到代理: ${proxyUrl}`);
        break;
      }
    }
  }
  
  // 如果配置了代理，添加到启动参数
  if (proxyUrl) {
    let proxyServer = proxyUrl;
    
    if (!proxyUrl.startsWith('http://') && 
        !proxyUrl.startsWith('https://') && 
        !proxyUrl.startsWith('socks5://') &&
        !proxyUrl.startsWith('socks://')) {
      proxyServer = 'http://' + proxyUrl;
    }
    
    chromeArgs.push('--proxy-server=' + proxyServer);
    console.log(`使用代理: ${proxyServer}`);
  }
  
  const launchOptions: ChromeLaunchOptions = {
    headless: headless ? 'new' : false,
    env: env,
    args: chromeArgs,
    pipe: true,
  };
  
  // 检测系统Chrome路径
  let useSystemChrome = config.googleSearch.useSystemChrome;
  
  if (useSystemChrome) {
    let chromePath = config.googleSearch.chromePath;
    
    if (!chromePath) {
      const platform = process.platform;
      const possiblePaths = [
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        '/Applications/Chromium.app/Contents/MacOS/Chromium',
        '/usr/bin/google-chrome',
        '/usr/bin/chromium',
        '/usr/bin/chromium-browser',
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
      ];
      
      for (const possiblePath of possiblePaths) {
        if (fs.existsSync(possiblePath)) {
          chromePath = possiblePath;
          break;
        }
      }
    }
    
    if (chromePath && fs.existsSync(chromePath)) {
      launchOptions.executablePath = chromePath;
      console.log(`使用系统Chrome: ${chromePath}`);
    } else {
      console.warn('配置了使用系统Chrome但未找到，将使用Puppeteer下载的Chrome');
    }
  }
  
  return launchOptions;
}

/**
 * 检测系统Chrome路径
 */
export function detectSystemChromePath(): string | null {
  const platform = process.platform;
  const possiblePaths = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  ];
  
  for (const possiblePath of possiblePaths) {
    if (fs.existsSync(possiblePath)) {
      return possiblePath;
    }
  }
  
  return null;
}

/**
 * 启动浏览器（带重试机制）
 */
export async function launchBrowserWithRetry(
  launchOptions: ChromeLaunchOptions,
  useSystemChrome: boolean
): Promise<Browser> {
  let retryCount = 0;
  const maxRetries = 2;
  let lastError: any = null;
  let triedSystemChrome = false;
  
  // 自动检测系统Chrome路径
  let systemChromePath: string | null = null;
  if (useSystemChrome && config.googleSearch.chromePath) {
    systemChromePath = config.googleSearch.chromePath;
  } else {
    systemChromePath = detectSystemChromePath();
  }
  
  // 如果配置了使用系统Chrome，直接使用系统Chrome
  if (useSystemChrome && systemChromePath) {
    launchOptions.executablePath = systemChromePath;
    console.log(`使用系统Chrome: ${systemChromePath}`);
  } else {
    // 移除系统Chrome路径，先尝试Puppeteer Chrome
    delete launchOptions.executablePath;
    if (systemChromePath) {
      console.log('检测到系统Chrome，但先尝试Puppeteer Chrome...');
    }
  }
  
  while (retryCount < maxRetries) {
    try {
      console.log(`正在启动Chrome... (尝试 ${retryCount + 1}/${maxRetries})`);
      const browser = await puppeteer.launch({
        ...launchOptions,
        timeout: 60000,
      });
      
      // 等待浏览器完全启动
      await new Promise(resolve => setTimeout(resolve, 3000));
      
      // 验证浏览器连接
      try {
        const testPage = await browser.newPage();
        await testPage.close();
        console.log('✓ Chrome启动成功并验证通过');
        return browser;
      } catch (verifyError) {
        await browser.close();
        throw new Error('Chrome启动但无法创建页面，可能连接不稳定');
      }
    } catch (launchError: any) {
      retryCount++;
      lastError = launchError;
      
      // 如果Puppeteer Chrome启动失败，且未尝试过系统Chrome，尝试系统Chrome
      if (!triedSystemChrome && systemChromePath && !useSystemChrome) {
        console.warn('Puppeteer Chrome启动失败，自动切换到系统Chrome...');
        triedSystemChrome = true;
        launchOptions.executablePath = systemChromePath;
        retryCount = 0;
        continue;
      }
      
      // 重试逻辑
      if (useSystemChrome && retryCount < maxRetries) {
        console.warn(`系统Chrome启动失败，3秒后重试... (错误: ${launchError.message?.substring(0, 50)}...)`);
        await new Promise(resolve => setTimeout(resolve, 3000));
      } else if (!useSystemChrome && retryCount < maxRetries) {
        console.warn(`Puppeteer Chrome启动失败，3秒后重试... (错误: ${launchError.message?.substring(0, 50)}...)`);
        await new Promise(resolve => setTimeout(resolve, 3000));
      }
    }
  }
  
  const errorMsg = lastError?.message || '未知错误';
  throw new Error(
    `无法启动Chrome浏览器。错误: ${errorMsg}\n` +
    `请运行以下命令检查并安装Chrome:\n` +
    `  npm run check:chrome  # 检查Chrome状态\n` +
    `  npm run setup:puppeteer  # 安装Puppeteer Chrome`
  );
}

/**
 * 设置页面反检测
 */
export async function setupPageAntiDetection(page: Page): Promise<void> {
  // 设置视口
  await page.setViewport({ width: 1920, height: 1080 });
  
  // 设置User-Agent
  const userAgent = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36';
  await page.setUserAgent(userAgent);
  
  // 隐藏webdriver特征
  await page.evaluateOnNewDocument(() => {
    // 覆盖navigator.webdriver属性
    Object.defineProperty(navigator, 'webdriver', {
      get: () => false,
    });
    
    // 伪造plugins
    const fakePlugins = [
      { name: 'Chrome PDF Plugin', filename: 'internal-pdf-viewer', description: 'Portable Document Format' },
      { name: 'Chrome PDF Viewer', filename: 'mhjfbmdgcfjbbpaeojofohoefgiehjai', description: '' },
      { name: 'Native Client', filename: 'internal-nacl-plugin', description: '' },
    ];
    Object.defineProperty(navigator, 'plugins', {
      get: () => fakePlugins as any,
    });
    
    // 覆盖languages
    Object.defineProperty(navigator, 'languages', {
      get: () => ['zh-CN', 'zh', 'en-US', 'en'],
    });
    
    // 添加chrome对象
    (window as any).chrome = {
      runtime: {
        onConnect: undefined,
        onMessage: undefined,
      },
      loadTimes: function() {},
      csi: function() {},
      app: {},
    };
    
    // 覆盖permissions
    const originalQuery = (window.navigator as any).permissions.query;
    (window.navigator as any).permissions.query = (parameters: any) => (
      parameters.name === 'notifications' ?
        Promise.resolve({ state: Notification.permission } as PermissionStatus) :
        originalQuery(parameters)
    );
    
    // 覆盖platform
    Object.defineProperty(navigator, 'platform', {
      get: () => 'MacIntel',
    });
    
    // 覆盖hardwareConcurrency
    Object.defineProperty(navigator, 'hardwareConcurrency', {
      get: () => 8,
    });
    
    // 覆盖deviceMemory
    Object.defineProperty(navigator as any, 'deviceMemory', {
      get: () => 8,
    });
    
    // 覆盖maxTouchPoints
    Object.defineProperty(navigator, 'maxTouchPoints', {
      get: () => 0,
    });
    
    // 覆盖webdriver相关属性
    Object.defineProperty(navigator, 'webdriver', {
      get: () => false,
      configurable: true,
    });
    
    // 删除自动化标识
    delete (window as any).__webdriver_script_fn;
    delete (window as any).__selenium_unwrapped;
    delete (window as any).__selenium_evaluate;
    delete (window as any).__selenium_callFunction;
    delete (window as any).__selenium_callMethod;
    delete (window as any).__selenium_getProperty;
    delete (window as any).__fxdriver_unwrapped;
    delete (window as any).__driver_unwrapped;
    delete (window as any).__webdriver_unwrapped;
    delete (window as any).__driver_evaluate;
    delete (window as any).__selenium_evaluate;
    delete (window as any).__fxdriver_evaluate;
    delete (window as any).__webdriver_evaluate;
    delete (window as any).__webdriver_script_func;
    delete (window as any).__webdriver_script_fn;
    delete (window as any).__webdriver_script_func;
    delete (window as any).__selenium;
    delete (window as any).calledSelenium;
    delete (window as any).$cdc_asdjflasutopfhvcZLmcfl_;
    delete (window as any).$chrome_asyncScriptInfo;
    delete (window as any).__$webdriverAsyncExecutor;
  });
  
  // 设置超时
  await page.setDefaultNavigationTimeout(60000);
  await page.setDefaultTimeout(60000);
}

/**
 * 处理验证页面
 */
export async function handleCaptchaPage(
  page: Page,
  searchUrl: string,
  headless: boolean
): Promise<void> {
  const currentUrl = page.url();
  const pageContent = await page.content();
  
  const isCaptchaPage = currentUrl.includes('consent.google.com') || 
                        currentUrl.includes('accounts.google.com') ||
                        currentUrl.includes('sorry.google.com') ||
                        currentUrl.includes('captcha') ||
                        pageContent.includes('recaptcha') ||
                        pageContent.includes('unusual traffic') ||
                        pageContent.includes('Our systems have detected') ||
                        pageContent.includes('g-recaptcha');
  
  if (isCaptchaPage) {
    // 保存验证页面以便调试
    try {
      const outputDir = path.join(process.cwd(), 'output');
      if (!fs.existsSync(outputDir)) {
        fs.mkdirSync(outputDir, { recursive: true });
      }
      const debugFile = path.join(outputDir, `google-captcha-${Date.now()}.html`);
      fs.writeFileSync(debugFile, pageContent);
      await page.screenshot({ path: debugFile.replace('.html', '.png'), fullPage: true });
      console.warn(`检测到Google验证页面，已保存到: ${debugFile}`);
    } catch (debugError) {
      // 忽略调试文件保存错误
    }
    
    // 如果是非无头模式，可以等待用户手动完成验证
    const isHeadless = await page.evaluate(() => {
      return navigator.webdriver === true;
    }).catch(() => true);
    
    if (!isHeadless && !headless) {
      console.log('检测到验证页面。请在浏览器中手动完成验证，程序将等待最多2分钟...');
      try {
        const timeout = 120000;
        await Promise.race([
          page.waitForNavigation({ timeout, waitUntil: 'domcontentloaded' }),
          page.waitForSelector('div.g', { timeout }),
        ]);
        console.log('验证完成，继续提取搜索结果...');
        await page.waitForTimeout(2000);
      } catch (waitError) {
        throw new Error('等待验证超时（已等待2分钟）。请稍后重试，或考虑使用代理。');
      }
    } else {
      throw new Error(
        'Google检测到自动化访问并显示验证页面。\n' +
        '解决方案：\n' +
        '1. 使用代理（在.env中配置PROXY_URL）\n' +
        '2. 增加请求延迟（在配置中设置更长的延迟时间）\n' +
        '3. 使用非无头模式（设置headless: false）以便手动完成验证\n' +
        '4. 稍后重试（Google的临时限制可能会自动解除）\n' +
        `已保存验证页面到output目录以便调试。`
      );
    }
  }
}

/**
 * 处理同意页面
 */
export async function handleConsentPage(page: Page, searchUrl: string): Promise<void> {
  const currentUrl = page.url();
  const pageContent = await page.content();
  
  const isCaptchaPage = currentUrl.includes('consent.google.com') || 
                        currentUrl.includes('accounts.google.com') ||
                        currentUrl.includes('sorry.google.com') ||
                        currentUrl.includes('captcha') ||
                        pageContent.includes('recaptcha') ||
                        pageContent.includes('unusual traffic') ||
                        pageContent.includes('Our systems have detected') ||
                        pageContent.includes('g-recaptcha');
  
  // 检查是否被重定向到同意页面（非验证页面）
  if (currentUrl.includes('consent.google.com') && !isCaptchaPage) {
    console.log('检测到Google同意页面，尝试处理...');
    try {
      const buttons = await page.$$('button');
      for (const button of buttons) {
        const text = await page.evaluate((el) => el.textContent, button);
        if (text && (text.includes('同意') || text.includes('Accept') || text.includes('I agree'))) {
          await button.click();
          await page.waitForTimeout(3000);
          // 重新导航到搜索页面
          await page.goto(searchUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
          await page.waitForTimeout(3000);
          break;
        }
      }
    } catch (error) {
      console.warn('处理同意页面失败:', error);
    }
  }
}
