# Puppeteer 使用总结

## 一、概述

本系统使用 Puppeteer 实现两个核心功能：
1. **Google搜索竞品发现** - 通过自动化浏览器搜索并提取搜索结果
2. **CSR页面TDK抓取** - 抓取客户端渲染（CSR）页面的TDK信息

## 二、模块结构

```
src/modules/
├── competitorFinder/          # 竞品发现模块（使用Puppeteer）
│   ├── browser.ts             # 浏览器管理（启动、配置、反检测）
│   ├── behavior.ts            # 人类行为模拟（鼠标、滚动）
│   ├── extractor.ts           # 搜索结果提取
│   ├── utils.ts               # 工具函数
│   └── index.ts               # 主入口
└── scraper.ts                 # TDK抓取模块（支持Puppeteer降级）
```

## 三、核心功能详解

### 1. 浏览器启动与管理 (`competitorFinder/browser.ts`)

#### 1.1 Chrome启动选项配置

**函数：** `createChromeLaunchOptions(options, userDataDir)`

**关键配置：**

```typescript
// 反检测参数
'--disable-blink-features=AutomationControlled'  // 禁用自动化控制标识
'--disable-web-security'                        // 禁用Web安全（用于测试）
'--no-sandbox'                                  // 禁用沙箱（服务器环境）
'--disable-setuid-sandbox'                      // 禁用setuid沙箱

// 性能优化参数
'--disable-gpu'                                 // 禁用GPU（服务器环境）
'--disable-dev-shm-usage'                      // 禁用/dev/shm（避免内存问题）
'--no-zygote'                                   // 禁用zygote进程

// 功能禁用参数
'--disable-extensions'                          // 禁用扩展
'--disable-background-networking'               // 禁用后台网络
'--disable-sync'                                // 禁用同步
'--disable-crash-reporter'                      // 禁用崩溃报告
```

**代理支持：**
- 支持从配置文件读取：`config.googleSearch.proxyUrl`
- 支持从环境变量读取：`HTTP_PROXY`、`HTTPS_PROXY`、`ALL_PROXY`
- 支持HTTP、HTTPS、SOCKS5代理

#### 1.2 浏览器启动（带重试机制）

**函数：** `launchBrowserWithRetry(launchOptions, useSystemChrome)`

**启动策略：**
1. 优先使用Puppeteer Chrome（更稳定）
2. 失败时自动回退到系统Chrome（如果存在）
3. 最多重试2次
4. 启动后验证连接（创建测试页面）

**Chrome路径检测：**
- macOS: `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`
- Linux: `/usr/bin/google-chrome` 或 `/usr/bin/chromium-browser`
- Windows: `C:\Program Files\Google\Chrome\Application\chrome.exe`

#### 1.3 页面反检测设置

**函数：** `setupPageAntiDetection(page)`

**反检测措施：**

1. **隐藏webdriver特征**
   ```typescript
   Object.defineProperty(navigator, 'webdriver', { get: () => false });
   ```

2. **删除自动化标识**
   - `__webdriver_*`
   - `__selenium_*`
   - `$cdc_*`
   - `__$webdriverAsyncExecutor`

3. **伪造浏览器指纹**
   - `navigator.plugins` - 伪造插件列表
   - `navigator.languages` - 设置语言
   - `window.chrome` - 添加chrome对象
   - `navigator.platform` - 设置平台
   - `navigator.hardwareConcurrency` - 设置CPU核心数
   - `navigator.deviceMemory` - 设置内存
   - `navigator.maxTouchPoints` - 设置触摸点

4. **设置视口和User-Agent**
   ```typescript
   await page.setViewport({ width: 1920, height: 1080 });
   await page.setUserAgent('Mozilla/5.0 ...');
   ```

### 2. 人类行为模拟 (`competitorFinder/behavior.ts`)

#### 2.1 鼠标移动模拟

**函数：** `simulateMouseMovement(page)`

**实现特点：**
- 贝塞尔曲线风格的移动路径
- 使用缓动函数（ease-in-out）使移动更自然
- 随机步数（3-7步）
- 每步随机延迟（10-30ms）

#### 2.2 滚动行为模拟

**函数：** `simulateScrolling(page)`

**实现特点：**
- 随机滚动次数（2-4次）
- 随机滚动方向（向上/向下）
- 随机滚动距离（200-700px）
- 平滑滚动（`behavior: 'smooth'`）
- 随机暂停，模拟阅读（30%概率，500-1500ms）

#### 2.3 正态分布延迟

**函数：** `getHumanLikeDelay(baseMin, baseMax)`

**实现：**
- 使用Box-Muller变换生成正态分布随机数
- 大部分时间在中间值附近，偶尔有较长延迟
- 更符合人类行为模式

### 3. 搜索结果提取 (`competitorFinder/extractor.ts`)

**函数：** `extractSearchResults(page, maxResults)`

**提取策略：**

1. **多种选择器兼容**
   ```typescript
   const possibleSelectors = [
     'div.g',                    // 标准搜索结果
     'div[data-ved]',            // 带data-ved属性的div
     '.tF2Cxc',                  // 新的搜索结果类
     '#search .g',               // 在search容器内的结果
     'div[data-sokoban-container]',
     'div.yuRUbf',
     'div[jscontroller]',
   ];
   ```

2. **处理懒加载**
   - 多次滚动页面，确保加载所有可见结果
   - 等待内容加载完成后再提取

3. **过滤无效结果**
   - 排除Google相关域名
   - 排除YouTube视频结果
   - 排除广告结果（基于data-ved属性）
   - 去重（基于URL）

4. **处理Google重定向URL**
   - 处理 `/url?q=...` 格式的重定向URL
   - 提取真实的目标URL

### 4. 验证页面处理 (`competitorFinder/browser.ts`)

#### 4.1 验证页面检测

**函数：** `handleCaptchaPage(page, searchUrl, headless)`

**检测方式：**
- URL检测：`consent.google.com`、`sorry.google.com`、`accounts.google.com`
- 内容检测：`recaptcha`、`unusual traffic`、`Our systems have detected`

**处理策略：**
- 非无头模式：等待用户手动完成验证（最多2分钟）
- 无头模式：保存调试信息（HTML和截图）并抛出错误

#### 4.2 同意页面处理

**函数：** `handleConsentPage(page, searchUrl)`

**处理：**
- 自动点击"同意"或"接受"按钮
- 等待页面跳转

### 5. CSR页面TDK抓取 (`scraper.ts`)

**函数：** `scrapeTDKWithBrowser(url, options)`

**流程：**
1. 创建临时用户数据目录
2. 启动浏览器（复用browser.ts的逻辑）
3. 创建新页面并设置反检测
4. 导航到目标URL，等待`networkidle0`
5. 可选：等待特定选择器出现
6. 额外等待2秒，确保JavaScript执行完成
7. 从渲染后的DOM中提取TDK
8. 清理资源（关闭页面、浏览器、删除临时目录）

**智能降级策略：**
- 默认先尝试axios方式（快速，适合SSR）
- 检测到CSR页面时自动降级到浏览器模式
- 支持显式指定`useBrowser: true`强制使用浏览器模式

## 四、关键API使用

### 1. 浏览器启动

```typescript
const browser = await puppeteer.launch({
  headless: true | false | 'new',
  args: [...chromeArgs],
  executablePath: '/path/to/chrome',
  pipe: true,  // 使用管道连接，避免端口冲突
  env: {...process.env},
  timeout: 60000,
});
```

### 2. 页面操作

```typescript
// 创建新页面
const page = await browser.newPage();

// 设置视口
await page.setViewport({ width: 1920, height: 1080 });

// 设置User-Agent
await page.setUserAgent('Mozilla/5.0 ...');

// 设置超时
page.setDefaultNavigationTimeout(60000);
page.setDefaultTimeout(60000);

// 导航到URL
await page.goto(url, {
  waitUntil: 'networkidle0' | 'domcontentloaded' | 'load',
  timeout: 60000,
});

// 等待选择器
await page.waitForSelector('selector', { timeout: 30000 });

// 等待固定时间
await page.waitForTimeout(2000);
```

### 3. 页面内容提取

```typescript
// 获取HTML内容
const html = await page.content();

// 执行JavaScript代码
const result = await page.evaluate(() => {
  return document.querySelector('selector')?.textContent;
});

// 在页面上下文中执行函数
await page.evaluate((param) => {
  window.scrollBy({ top: param, behavior: 'smooth' });
}, scrollAmount);
```

### 4. 鼠标和键盘操作

```typescript
// 鼠标移动
await page.mouse.move(x, y, { steps: 1 });

// 鼠标点击
await page.mouse.click(x, y);

// 键盘输入
await page.keyboard.type('text');
```

### 5. 页面评估（注入脚本）

```typescript
// 在页面加载前执行脚本（反检测）
await page.evaluateOnNewDocument(() => {
  Object.defineProperty(navigator, 'webdriver', {
    get: () => false,
  });
});
```

## 五、最佳实践

### 1. 资源管理

- **始终关闭浏览器和页面**
  ```typescript
  try {
    // 使用浏览器
  } finally {
    if (page) await page.close();
    if (browser) await browser.close();
  }
  ```

- **清理临时目录**
  ```typescript
  const userDataDir = path.join(os.tmpdir(), 'puppeteer-...');
  // 使用后清理
  fs.rmSync(userDataDir, { recursive: true, force: true });
  ```

### 2. 错误处理

- **连接错误处理**
  ```typescript
  try {
    page = await browser.newPage();
  } catch (error) {
    if (error.message?.includes('Target closed')) {
      throw new Error('Chrome浏览器连接已断开');
    }
  }
  ```

- **超时处理**
  ```typescript
  try {
    await page.goto(url, { timeout: 60000 });
  } catch (error) {
    if (error.message.includes('Timeout')) {
      // 处理超时
    }
  }
  ```

### 3. 性能优化

- **使用管道连接**：`pipe: true` 避免端口冲突
- **禁用不必要功能**：减少资源占用
- **合理设置超时**：避免长时间等待
- **批量操作时复用浏览器**：减少启动开销

### 4. 反检测策略

- **隐藏webdriver特征**：必须设置
- **模拟人类行为**：鼠标移动、滚动、延迟
- **使用真实User-Agent**：避免被识别
- **随机延迟**：使用正态分布生成更自然的延迟
- **代理支持**：绕过IP限制

## 六、使用场景

### 场景1：Google搜索竞品发现

```typescript
import { findCompetitors } from './modules/competitorFinder';

const results = await findCompetitors('搜索关键词', {
  region: 'hk',
  language: 'zh-HK',
  maxResults: 10,
  headless: true,
});
```

**流程：**
1. 启动浏览器 → 2. 设置反检测 → 3. 访问Google搜索
4. 模拟人类行为 → 5. 处理验证页面 → 6. 提取搜索结果

### 场景2：CSR页面TDK抓取

```typescript
import { scrapeTDK } from './modules/scraper';

// 自动检测CSR并降级
const tdk = await scrapeTDK('https://example.com');

// 强制使用浏览器模式
const tdk = await scrapeTDK('https://example.com', {
  useBrowser: true,
  browserTimeout: 30000,
  waitForSelector: '#app',  // 等待React应用加载
});
```

**流程：**
1. 尝试axios方式 → 2. 检测CSR → 3. 降级到浏览器模式
4. 执行JavaScript → 5. 提取TDK

## 七、常见问题与解决方案

### 1. Chrome启动失败

**问题：** `Could not find Chrome`

**解决：**
```bash
# 安装Puppeteer Chrome
npx puppeteer browsers install chrome

# 或使用系统Chrome
export USE_SYSTEM_CHROME=true
```

### 2. 连接断开

**问题：** `Target closed`、`Connection closed`

**解决：**
- 检查Chrome是否正确安装
- 使用Puppeteer Chrome而非系统Chrome
- 增加启动后的等待时间

### 3. 验证页面

**问题：** Google显示reCAPTCHA验证

**解决：**
- 配置代理（`PROXY_URL`环境变量）
- 使用非无头模式手动验证
- 增加延迟和随机行为

### 4. 超时问题

**问题：** 页面加载超时

**解决：**
- 增加超时时间：`browserTimeout: 60000`
- 使用`networkidle0`等待网络空闲
- 使用`waitForSelector`等待特定元素

## 八、配置选项

### ScraperOptions（TDK抓取）

```typescript
interface ScraperOptions {
  useBrowser?: boolean;        // 强制使用浏览器模式
  browserTimeout?: number;     // 浏览器超时（默认30秒）
  waitForSelector?: string;    // 等待选择器
  headless?: boolean;          // 无头模式（默认true）
  timeout?: number;            // HTTP超时
  retries?: number;            // 重试次数
}
```

### GoogleSearchOptions（竞品搜索）

```typescript
interface GoogleSearchOptions {
  region?: string;             // 地域（如：hk, cn, us）
  language?: string;           // 语言（如：zh-HK, zh-CN, en）
  maxResults?: number;         // 最大结果数
  headless?: boolean;          // 无头模式
}
```

## 九、总结

本系统的Puppeteer使用特点：

1. **模块化设计**：浏览器管理、行为模拟、内容提取分离
2. **完善的反检测**：隐藏webdriver特征、模拟人类行为
3. **智能降级**：自动检测CSR页面并切换模式
4. **错误处理**：完善的错误处理和资源清理
5. **性能优化**：合理的超时设置、资源复用
6. **灵活配置**：支持多种配置选项和场景

通过这些设计，系统能够稳定地处理Google搜索和CSR页面抓取任务，同时最大程度降低被检测的风险。
