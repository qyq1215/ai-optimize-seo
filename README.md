# SEO TDK优化工具 (TypeScript版)

基于TypeScript/Node.js的SEO TDK（Title、Description、Keywords）优化工具，支持CLI和RESTful API。

> 💡 **遇到Google验证问题？** 查看 [代理配置指南](./PROXY_SETUP.md) 了解如何配置代理。

## 功能特性

- ✅ 自动寻找竞品（Google搜索 + 地域精准匹配）
- ✅ 智能过滤无效竞品（blog/news/wiki、自身域名）
- ✅ 使用免费大模型API优化TDK（通义千问、文心一言、智谱AI、Moonshot、OpenRouter）
- ✅ 反爬措施（随机延迟、随机UA）
- ✅ 支持批量处理
- ✅ RESTful API供前端调用

## 快速开始

### 1. 安装依赖

```bash
npm install
```

**如果遇到依赖问题：**

如果运行时出现 `Cannot find module '@jridgewell/trace-mapping'` 错误，这是 `ts-node` 的依赖问题，已修复。如果仍有问题，可以：

```bash
# 方式1：手动安装缺失依赖
npm install @jridgewell/trace-mapping --save-dev

# 方式2：如果遇到npm缓存权限问题
sudo chown -R 503:20 "/Users/temptrip/.npm"
# 或
npm cache clean --force
npm install
```

**验证安装：**

```bash
# 编译项目验证
npm run build
```

**安装Puppeteer Chrome浏览器：**

Puppeteer需要Chrome浏览器才能运行。有两种方式：

**方式1：使用系统已安装的Chrome（推荐，如果本地已有Chrome）**

在 `.env` 文件中添加：
```env
USE_SYSTEM_CHROME=true
# 可选：如果自动查找失败，可以指定Chrome路径
# macOS: CHROME_PATH=/Applications/Google Chrome.app/Contents/MacOS/Google Chrome
# Linux: CHROME_PATH=/usr/bin/google-chrome
# Windows: CHROME_PATH=C:\Program Files\Google\Chrome\Application\chrome.exe

# 如果遇到Google验证，建议同时配置代理
PROXY_URL=http://your-proxy-server:port
```

**方式2：使用Puppeteer下载的Chrome**

如果遇到 `Could not find Chrome` 错误，请运行：

```bash
# 安装Puppeteer Chrome浏览器
npx puppeteer browsers install chrome
```

**注意：** 如果本地已有Chrome，推荐使用方式1，可以避免下载（约170MB）。

### 2. 配置环境变量

复制 `.env.example` 为 `.env`，并填入至少一个AI模型的API密钥：

```bash
cp .env.example .env
```

编辑 `.env` 文件，配置AI API密钥（至少配置一个）：

```env
# 通义千问 (DashScope) - 推荐
DASHSCOPE_API_KEY=your_api_key_here

# 文心一言 (百度)
BAIDU_API_KEY=your_api_key_here
BAIDU_SECRET_KEY=your_secret_key_here

# 智谱AI
ZHIPU_API_KEY=your_api_key_here

# Moonshot AI
MOONSHOT_API_KEY=your_api_key_here

# OpenRouter
OPENROUTER_API_KEY=your_api_key_here

# 默认使用的AI模型
DEFAULT_AI_MODEL=qwen

# 代理配置（用于解决Google验证问题）
# 支持HTTP、HTTPS、SOCKS5代理
# 示例：
# PROXY_URL=http://proxy.example.com:8080
# PROXY_URL=socks5://proxy.example.com:1080
# PROXY_URL=http://username:password@proxy.example.com:8080
```

**代理配置说明：**
- 如果遇到Google人机验证，配置代理可以有效解决
- 支持HTTP、HTTPS、SOCKS5协议
- 如果代理需要认证，格式：`http://username:password@proxy.example.com:8080`
- 代理配置对系统Chrome和Puppeteer Chrome都有效

**API密钥获取方式：**
- **通义千问**：访问 [阿里云DashScope](https://dashscope.aliyun.com/) 注册并获取API Key
- **文心一言**：访问 [百度智能云](https://cloud.baidu.com/product/wenxinworkshop) 注册并获取API Key和Secret Key
- **智谱AI**：访问 [智谱AI开放平台](https://open.bigmodel.cn/) 注册并获取API Key
- **Moonshot**：访问 [Moonshot AI](https://platform.moonshot.cn/) 注册并获取API Key
- **OpenRouter**：访问 [OpenRouter](https://openrouter.ai/) 注册并获取API Key

### 3. 编译项目（可选）

```bash
npm run build
```

## 使用方法

### 方式一：CLI命令行

#### 优化TDK（完整流程）

```bash
# 开发模式运行
npm run dev -- optimize -u https://example.com --region hk

# 或编译后运行
npm run build
npm start -- optimize -u https://example.com --region hk
```

**完整参数示例：**

```bash
npm run dev -- optimize \
  -u https://example.com \
  --region hk \
  --language zh-HK \
  --max-competitors 10 \
  --ai-model qwen \
  --exclude-domains "spam.com,bad-site.com" \
  --exclude-paths "/blog/,/news/" \
  --output result.json
```

**参数说明：**
- `-u, --url <url>`：**必需**，目标URL
- `-r, --region <region>`：搜索地域（如：hk, cn, us），默认：hk
- `-l, --language <language>`：搜索语言（如：zh-HK, zh-CN, en），默认：zh-HK
- `-m, --max-competitors <number>`：最大竞品数量，默认：10
- `-a, --ai-model <model>`：AI模型（qwen|baidu|zhipu|moonshot|openrouter）
- `-e, --exclude-domains <domains>`：排除的域名（逗号分隔）
- `-p, --exclude-paths <paths>`：排除的路径模式（逗号分隔）
- `-o, --output <file>`：输出结果到JSON文件

#### 批量优化TDK（从文件读取URL列表）

```bash
# 从TXT文件批量优化
npm run dev -- batch-optimize -f urls.txt --region hk --concurrent 3 -o results.json

# 从JSON文件批量优化
npm run dev -- batch-optimize -f urls.json --ai-model qwen --max-competitors 15

# 从CSV文件批量优化
npm run dev -- batch-optimize -f urls.csv --region cn --language zh-CN
```

**批量优化参数说明：**
- `-f, --file <file>`：**必需**，URL列表文件路径（支持TXT、JSON、CSV格式）
- `-r, --region <region>`：搜索地域（如：hk, cn, us），默认：hk
- `-l, --language <language>`：搜索语言（如：zh-HK, zh-CN, en），默认：zh-HK
- `-m, --max-competitors <number>`：最大竞品数量，默认：10
- `-a, --ai-model <model>`：AI模型（qwen|baidu|zhipu|moonshot|openrouter）
- `-c, --concurrent <number>`：并发数（默认：3，建议不超过5）
- `-e, --exclude-domains <domains>`：排除的域名（逗号分隔）
- `-p, --exclude-paths <paths>`：排除的路径模式（逗号分隔）
- `-o, --output <file>`：输出结果到JSON文件

**文件格式示例：**

**TXT格式** (`urls.txt`)：
```
https://example.com/page1
https://example.com/page2
https://example.com/page3
# 这是注释，会被忽略
https://example.com/page4
```

**JSON格式** (`urls.json`)：
```json
[
  "https://example.com/page1",
  "https://example.com/page2",
  "https://example.com/page3"
]
```

或对象数组格式：
```json
[
  {"url": "https://example.com/page1"},
  {"url": "https://example.com/page2"}
]
```

**CSV格式** (`urls.csv`)：
```csv
url,title,description
https://example.com/page1,Page 1,Description 1
https://example.com/page2,Page 2,Description 2
```

**批量优化输出示例：**

```
🚀 开始批量优化TDK...

📂 正在读取URL列表: urls.txt
✅ 找到 10 个URL

📋 将处理 10 个有效URL

📊 进度: 10/10 (100%) | 成功: 8 | 失败: 2 | 当前: https://example.com/page10...

✅ 批量优化完成！

📊 统计信息:
  总数: 10
  成功: 8
  失败: 2
  成功率: 80.0%
  总耗时: 245.32秒
  平均耗时: 30.67秒/URL

❌ 失败的任务:
  - https://example.com/page3
    错误: 无法抓取目标URL的TDK
  - https://example.com/page7
    错误: 未找到竞品

💾 结果已保存到: /path/to/results.json
```

#### 仅分析竞品（不进行AI优化）

```bash
npm run dev -- analyze -u https://example.com --region hk
```

**分析命令参数：**
- `-u, --url <url>`：**必需**，目标URL
- `-r, --region <region>`：搜索地域，默认：hk
- `-l, --language <language>`：搜索语言，默认：zh-HK
- `-m, --max-competitors <number>`：最大竞品数量，默认：10
- `-e, --exclude-domains <domains>`：排除的域名
- `-p, --exclude-paths <paths>`：排除的路径模式
- `-o, --output <file>`：输出结果到JSON文件

**输出示例：**

```
🚀 开始优化TDK...

正在抓取目标URL的TDK: https://example.com
正在搜索竞品...
找到 10 个搜索结果，正在过滤...
正在分析 8 个竞品...
正在使用AI优化TDK...

✅ 优化完成！

📄 原始TDK:
  Title: 原始标题
  Description: 原始描述
  Keywords: 关键词1, 关键词2

📊 竞品分析:
  找到竞品: 8 个
  成功分析: 7 个
  共同关键词: 关键词1, 关键词2, 关键词3
  平均Title长度: 45 字符
  平均Description长度: 135 字符

✨ 优化后的TDK:
  Title: 优化后的标题
  Description: 优化后的描述
  Keywords: 关键词1, 关键词2, 关键词3

💡 优化理由:
  根据竞品分析，优化了标题长度和关键词覆盖...

📝 改进点:
  1. 增加了标题长度以匹配竞品
  2. 添加了缺失的关键词
  3. 优化了描述的可读性
```

### 方式二：RESTful API

#### 1. 启动API服务

```bash
npm run api
```

服务将在 `http://localhost:8000` 启动。

#### 2. 访问API文档

打开浏览器访问：`http://localhost:8000/api/docs`

#### 3. API端点

**同步优化接口：**

```bash
curl -X POST http://localhost:8000/api/optimize \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://example.com",
    "region": "hk",
    "language": "zh-HK",
    "maxCompetitors": 10,
    "aiModel": "qwen"
  }'
```

**创建异步任务：**

```bash
# 创建任务
curl -X POST http://localhost:8000/api/tasks \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://example.com",
    "region": "hk",
    "maxCompetitors": 10
  }'

# 返回任务ID
# {"taskId": "task_1234567890_abc123", "status": "pending", "message": "任务已创建"}

# 查询任务状态
curl http://localhost:8000/api/tasks/task_1234567890_abc123

# 获取所有任务
curl http://localhost:8000/api/tasks

# 删除任务
curl -X DELETE http://localhost:8000/api/tasks/task_1234567890_abc123
```

**批量优化接口：**
```bash
curl -X POST http://localhost:8000/api/batch-optimize \
  -H "Content-Type: application/json" \
  -d '{
    "urls": [
      "https://example.com/page1",
      "https://example.com/page2",
      "https://example.com/page3"
    ],
    "region": "hk",
    "language": "zh-HK",
    "maxCompetitors": 10,
    "aiModel": "qwen",
    "concurrent": 3
  }'
```

**批量优化响应示例：**
```json
{
  "success": true,
  "data": {
    "total": 3,
    "success": 2,
    "failed": 1,
    "duration": 123456,
    "results": [
      {
        "url": "https://example.com/page1",
        "success": true,
        "data": {
          "original": {...},
          "competitors": {...},
          "optimization": {...}
        },
        "duration": 45678
      }
    ],
    "statistics": {
      "averageTime": 45678,
      "successRate": 0.67,
      "totalTime": 123456
    }
  },
  "message": "批量优化完成，成功 2 个，失败 1 个"
}
```

**健康检查：**

```bash
curl http://localhost:8000/api/health
```

#### 4. API响应格式

**成功响应：**

```json
{
  "success": true,
  "data": {
    "original": {
      "title": "原始标题",
      "description": "原始描述",
      "keywords": "关键词1, 关键词2",
      "url": "https://example.com",
      "extractedAt": "2024-12-XXT..."
    },
    "competitors": {
      "totalCount": 8,
      "analyzedCount": 7,
      "commonKeywords": ["关键词1", "关键词2"],
      "averageTitleLength": 45,
      "averageDescriptionLength": 135
    },
    "optimization": {
      "original": {...},
      "optimized": {
        "title": "优化后的标题",
        "description": "优化后的描述",
        "keywords": "关键词1, 关键词2, 关键词3"
      },
      "reasoning": "优化理由...",
      "improvements": ["改进点1", "改进点2"],
      "model": "qwen",
      "optimizedAt": "2024-12-XXT..."
    }
  },
  "message": "TDK优化完成"
}
```

**错误响应：**

```json
{
  "success": false,
  "error": "错误信息",
  "message": "详细说明"
}
```

## 使用示例

### 示例1：优化香港地区酒店页面

```bash
npm run dev -- optimize \
  -u https://hk.trip.com/hotels \
  --region hk \
  --language zh-HK \
  --ai-model qwen \
  --output hk-hotels-optimized.json
```

### 示例2：分析竞品（不优化）

```bash
npm run dev -- analyze \
  -u https://example.com/product \
  --region cn \
  --language zh-CN \
  --max-competitors 15 \
  --output competitor-analysis.json
```

### 示例3：批量优化（CLI方式）

```bash
# 创建URL列表文件 urls.txt
cat > urls.txt << EOF
https://example.com/page1
https://example.com/page2
https://example.com/page3
EOF

# 执行批量优化
npm run dev -- batch-optimize \
  -f urls.txt \
  --region hk \
  --language zh-HK \
  --ai-model qwen \
  --concurrent 3 \
  --output batch-results.json
```

### 示例4：批量优化（API方式）

```javascript
// 使用Node.js调用批量优化API
const axios = require('axios');
const fs = require('fs');

async function batchOptimize(urls) {
  try {
    const response = await axios.post('http://localhost:8000/api/batch-optimize', {
      urls,
      region: 'hk',
      language: 'zh-HK',
      aiModel: 'qwen',
      concurrent: 3
    });
    
    if (response.data.success) {
      const { data } = response.data;
      console.log(`✅ 批量优化完成！`);
      console.log(`总数: ${data.total}, 成功: ${data.success}, 失败: ${data.failed}`);
      console.log(`成功率: ${(data.statistics.successRate * 100).toFixed(1)}%`);
      
      // 保存结果
      fs.writeFileSync('batch-results.json', JSON.stringify(data, null, 2));
    }
  } catch (error) {
    console.error('❌ 批量优化失败:', error.message);
  }
}

batchOptimize([
  'https://example.com/page1',
  'https://example.com/page2',
  'https://example.com/page3'
]);
```

### 示例5：从文件读取URL并批量优化

```javascript
// 读取文件并批量优化
const fs = require('fs');
const axios = require('axios');

// 读取TXT文件
function readUrlsFromTxt(filePath) {
  return fs.readFileSync(filePath, 'utf-8')
    .split('\n')
    .map(line => line.trim())
    .filter(line => line && !line.startsWith('#'));
}

// 读取JSON文件
function readUrlsFromJson(filePath) {
  const data = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
  return Array.isArray(data) ? data : [];
}

async function batchOptimizeFromFile(filePath) {
  let urls;
  
  if (filePath.endsWith('.json')) {
    urls = readUrlsFromJson(filePath);
  } else {
    urls = readUrlsFromTxt(filePath);
  }
  
  console.log(`从文件读取到 ${urls.length} 个URL`);
  
  const response = await axios.post('http://localhost:8000/api/batch-optimize', {
    urls,
    region: 'hk',
    concurrent: 3
  });
  
  return response.data;
}

batchOptimizeFromFile('urls.txt').then(console.log);
```

## 常见问题

### 1. 配置验证失败

**问题：** 启动时提示"配置验证失败"

**解决：**
- 检查 `.env` 文件是否存在
- 确认至少配置了一个AI模型的API密钥
- 验证API密钥格式是否正确

### 2. Google搜索失败或出现验证页面

**问题：** 无法找到竞品、搜索失败，或出现"Google检测到自动化访问"的验证页面

**可能原因：**
1. Google检测到自动化访问并显示reCAPTCHA验证
2. 网络IP被Google临时限制
3. 请求频率过高

**解决方案：**

**方案A：使用代理（推荐，最有效）**

在 `.env` 文件中配置代理，支持HTTP、HTTPS、SOCKS5协议：

```env
# HTTP/HTTPS代理
PROXY_URL=http://proxy.example.com:8080
# 或
PROXY_URL=https://proxy.example.com:8080

# SOCKS5代理
PROXY_URL=socks5://proxy.example.com:1080

# 带认证的代理
PROXY_URL=http://username:password@proxy.example.com:8080
```

**代理配置说明：**
- 代理配置对系统Chrome和Puppeteer Chrome都有效
- 配置后，所有Google搜索请求都会通过代理
- 建议使用稳定的代理服务，避免频繁触发验证
- 如果使用系统Chrome（`USE_SYSTEM_CHROME=true`），代理同样有效

**📖 不知道如何配置代理？** 查看详细的 [代理配置指南](./PROXY_SETUP.md)，包含：
- 如何获取代理服务器
- 详细的配置步骤
- 测试方法
- 常见问题解答

**方案B：使用非无头模式手动验证**
修改代码或配置，设置 `headless: false`，当出现验证页面时，程序会等待你在浏览器中手动完成验证（最多60秒）。

**方案C：增加延迟和随机化**
- 代码已自动添加随机延迟（1-3秒）
- 可以增加更多延迟时间

**方案D：稍后重试**
Google的临时限制可能会自动解除，等待一段时间后重试。

**方案E：检查调试文件**
如果出现验证页面，程序会自动保存验证页面到 `output/` 目录：
- `google-captcha-*.html` - 验证页面HTML
- `google-captcha-*.png` - 验证页面截图

**注意：** 代码已添加反检测措施（隐藏webdriver特征、随机延迟等），但仍可能触发验证。建议使用代理或非无头模式。

### 3. AI API调用失败

**问题：** AI优化失败，提示API错误

**解决：**
- 检查API密钥是否正确
- 确认API账户有足够余额
- 检查网络连接
- 尝试切换其他AI模型

### 4. 竞品抓取失败

**问题：** 无法抓取竞品TDK

**解决：**
- 目标网站可能有反爬措施
- 检查URL是否可访问
- 增加重试次数和延迟时间

### 5. Puppeteer Chrome未找到或连接失败

**问题：** `Could not find Chrome` 或 `Failed to launch the browser process!` 或 `Operation not permitted`

**可能原因：**
1. Chrome文件损坏或版本不兼容
2. **正在运行的Chrome浏览器占用资源**（常见原因）
3. 端口被占用
4. **macOS权限限制**（macOS特有问题）

**解决步骤：**

**步骤1：检查是否有Chrome正在运行**

如果发现Chrome正在运行，关闭所有Chrome窗口后再重试。也可以使用命令：
```bash
# macOS
pkill -f "Google Chrome"

# Linux
pkill -f chrome
```

**步骤2：重新安装Puppeteer Chrome**

如果Chrome有问题，可以清理并重新安装：
```bash
# 清理Puppeteer缓存
rm -rf ~/.cache/puppeteer

# 重新安装Chrome
npx puppeteer browsers install chrome
```

**步骤3：macOS权限问题解决（重要）**

如果遇到 `Operation not permitted` 错误，这是 macOS 的安全机制限制。解决方法：

**方法A：授予终端完全磁盘访问权限（推荐）**
1. 打开"系统设置" > "隐私与安全性" > "完全磁盘访问权限"
2. 点击锁图标解锁（需要管理员密码）
3. 点击"+"添加以下应用：
   - Terminal（终端）
   - 或你使用的终端应用（如 iTerm2）
   - 或 Node.js（如果单独列出）
4. 重启终端后重试

**方法B：使用系统Chrome（如果本地已有Chrome）**

在 `.env` 文件中添加：
```env
USE_SYSTEM_CHROME=true
# macOS Chrome路径（通常自动检测，也可手动指定）
CHROME_PATH=/Applications/Google Chrome.app/Contents/MacOS/Google Chrome
```

**注意：** 
- 如果本地已有Chrome，推荐使用系统Chrome，避免下载约170MB
- 使用系统Chrome时，建议关闭所有Chrome窗口以避免冲突
- 代码已自动实现：如果Puppeteer Chrome启动失败，会自动回退到系统Chrome（如果存在）

## 项目结构

```
seo-tdk-optimizer-ts/
├── src/
│   ├── index.ts              # CLI主入口
│   ├── api/                  # API模块
│   │   ├── server.ts         # Express服务器
│   │   ├── routes.ts         # API路由
│   │   ├── models.ts         # 请求/响应类型
│   │   └── tasks.ts          # 异步任务处理
│   ├── core/                 # 核心业务逻辑
│   │   ├── optimizer.ts     # 优化流程封装
│   │   └── types.ts          # 类型定义
│   ├── modules/              # 功能模块
│   │   ├── scraper.ts       # TDK抓取
│   │   ├── competitorFinder.ts  # 竞品发现
│   │   ├── competitorFilter.ts  # 竞品过滤
│   │   ├── competitorAnalyzer.ts # 竞品分析
│   │   └── aiOptimizer.ts   # AI优化
│   ├── utils/                # 工具函数
│   │   ├── url.ts           # URL处理
│   │   ├── text.ts          # 文本处理
│   │   └── config.ts        # 配置管理
│   └── config/               # 配置
│       └── default.ts       # 默认配置
├── dist/                     # 编译输出
├── output/                   # 输出目录
├── .env.example              # 环境变量模板
├── package.json
├── tsconfig.json
└── README.md
```

## 开发

### 编译

```bash
npm run build
```

编译后的文件将输出到 `dist/` 目录。

## 许可证

MIT
