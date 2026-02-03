#!/usr/bin/env node

/**
 * 检查Chrome安装状态
 */

const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');
const os = require('os');

console.log('==========================================');
console.log('检查Chrome安装状态');
console.log('==========================================\n');

// 检查Puppeteer Chrome缓存路径
const cachePath = path.join(process.env.HOME || process.env.USERPROFILE || '', '.cache', 'puppeteer');
console.log('1. Puppeteer缓存路径:');
console.log(`   ${cachePath}`);
console.log(`   存在: ${fs.existsSync(cachePath) ? '✓' : '✗'}`);
console.log('');

// 尝试查找Chrome可执行文件
console.log('2. 查找Chrome可执行文件...');
const possiblePaths = [
  path.join(cachePath, 'chrome'),
  path.join(cachePath, 'chrome-headless-shell'),
];

let foundChrome = false;
for (const chromePath of possiblePaths) {
  if (fs.existsSync(chromePath)) {
    console.log(`   ✓ 找到: ${chromePath}`);
    foundChrome = true;
    
    // 检查文件权限
    try {
      fs.accessSync(chromePath, fs.constants.X_OK);
      console.log(`   ✓ 有执行权限`);
    } catch {
      console.log(`   ✗ 无执行权限`);
    }
  }
}

if (!foundChrome) {
  console.log('   ✗ 未找到Puppeteer Chrome');
  console.log('   请运行: npm run setup:puppeteer');
}
console.log('');

// 尝试启动Chrome
console.log('3. 测试Chrome启动...');
(async () => {
  // 使用临时目录作为用户数据目录，避免权限问题
  const userDataDir = path.join(os.tmpdir(), 'puppeteer-chrome-check-' + Date.now() + '-' + Math.random().toString(36).substring(7));
  
  // 设置环境变量，禁用崩溃报告
  const env = {
    ...process.env,
    CHROME_CRASH_DIR: userDataDir, // 设置崩溃转储目录到临时目录
  };
  
  // 检测系统Chrome
  const systemChromePaths = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  ];
  
  let systemChromePath = null;
  for (const chromePath of systemChromePaths) {
    if (fs.existsSync(chromePath)) {
      systemChromePath = chromePath;
      break;
    }
  }
  
  const launchArgs = [
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-dev-shm-usage',
    '--remote-debugging-port=0',
    '--user-data-dir=' + userDataDir,
    '--crash-dumps-dir=' + userDataDir, // 设置崩溃转储目录
    '--disable-crash-reporter', // 禁用崩溃报告器，避免权限问题
    '--disable-breakpad', // 禁用崩溃报告
    '--disable-features=Crashpad', // 完全禁用 Crashpad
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
    '--use-mock-keychain', // macOS: 使用模拟钥匙串，避免权限问题
  ];
  
  let browser = null;
  let triedSystemChrome = false;
  
  // 先尝试Puppeteer Chrome
  try {
    console.log('   正在启动Puppeteer Chrome...');
    browser = await puppeteer.launch({
      headless: 'new',
      timeout: 60000,
      pipe: true, // 使用管道连接
      env: env,
      args: launchArgs,
    });
    
    console.log('   ✓ Chrome启动成功');
    
    const page = await browser.newPage();
    await page.goto('https://www.google.com', { waitUntil: 'domcontentloaded', timeout: 10000 });
    console.log('   ✓ 页面加载成功');
    
    await browser.close();
    console.log('   ✓ Chrome关闭成功');
    
    // 清理临时目录
    try {
      if (fs.existsSync(userDataDir)) {
        fs.rmSync(userDataDir, { recursive: true, force: true });
      }
    } catch (cleanupError) {
      // 忽略清理错误
    }
    
    console.log('');
    console.log('==========================================');
    console.log('✓ Chrome工作正常！');
    console.log('==========================================');
  } catch (error) {
    // 如果Puppeteer Chrome失败，尝试系统Chrome
    if (!triedSystemChrome && systemChromePath) {
      console.log('   ✗ Puppeteer Chrome启动失败');
      console.log('   尝试使用系统Chrome...');
      triedSystemChrome = true;
      
      try {
        browser = await puppeteer.launch({
          headless: 'new',
          timeout: 60000,
          pipe: true,
          executablePath: systemChromePath,
          env: env,
          args: launchArgs,
        });
        
        console.log('   ✓ 系统Chrome启动成功');
        
        const page = await browser.newPage();
        await page.goto('https://www.google.com', { waitUntil: 'domcontentloaded', timeout: 10000 });
        console.log('   ✓ 页面加载成功');
        
        await browser.close();
        console.log('   ✓ Chrome关闭成功');
        
        // 清理临时目录
        try {
          if (fs.existsSync(userDataDir)) {
            fs.rmSync(userDataDir, { recursive: true, force: true });
          }
        } catch (cleanupError) {
          // 忽略清理错误
        }
        
        console.log('');
        console.log('==========================================');
        console.log('✓ 系统Chrome工作正常！');
        console.log('==========================================');
        console.log('');
        console.log('提示：建议在.env中设置 USE_SYSTEM_CHROME=true');
        console.log('      以直接使用系统Chrome，避免Puppeteer Chrome的权限问题');
        return;
      } catch (systemError) {
        console.log('   ✗ 系统Chrome也启动失败');
        console.log(`   错误: ${systemError.message}`);
      }
    }
    
    console.log('   ✗ Chrome启动失败');
    console.log(`   错误: ${error.message}`);
    console.log('');
    console.log('==========================================');
    console.log('✗ Chrome有问题');
    console.log('==========================================');
    console.log('');
    console.log('Chrome文件存在但无法启动，可能是文件损坏或版本不兼容。');
    console.log('');
    console.log('解决方案：');
    console.log('');
    console.log('1. 清理并重新安装Puppeteer Chrome（推荐）:');
    console.log('   rm -rf ~/.cache/puppeteer');
    console.log('   npm run setup:puppeteer');
    console.log('');
    console.log('2. 或重新安装puppeteer包:');
    console.log('   npm uninstall puppeteer');
    console.log('   npm install puppeteer@latest');
    console.log('   npm run setup:puppeteer');
    console.log('');
    console.log('3. 或使用系统Chrome（在.env中设置）:');
    console.log('   USE_SYSTEM_CHROME=true');
    if (systemChromePath) {
      console.log(`   CHROME_PATH=${systemChromePath}`);
    } else {
      console.log('   CHROME_PATH=/Applications/Google Chrome.app/Contents/MacOS/Google Chrome');
    }
    process.exit(1);
  }
})();
