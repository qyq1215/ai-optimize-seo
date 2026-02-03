/**
 * Express服务器
 */

import express, { Express, Request, Response } from 'express';
import { config, configValidation } from '../utils/config';
import routes from './routes';

const app: Express = express();

// 中间件
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// CORS支持
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');
  
  if (req.method === 'OPTIONS') {
    res.sendStatus(200);
  } else {
    next();
  }
});

// API路由
app.use('/api', routes);

// API文档路由（简单版本）
app.get('/api/docs', (req: Request, res: Response) => {
  res.send(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>SEO TDK优化工具 - API文档</title>
      <style>
        body { font-family: Arial, sans-serif; margin: 40px; }
        h1 { color: #333; }
        h2 { color: #666; margin-top: 30px; }
        code { background: #f4f4f4; padding: 2px 6px; border-radius: 3px; }
        pre { background: #f4f4f4; padding: 15px; border-radius: 5px; overflow-x: auto; }
        .endpoint { margin: 20px 0; padding: 15px; border-left: 4px solid #007bff; background: #f8f9fa; }
        .method { display: inline-block; padding: 3px 8px; border-radius: 3px; font-weight: bold; margin-right: 10px; }
        .get { background: #28a745; color: white; }
        .post { background: #007bff; color: white; }
        .delete { background: #dc3545; color: white; }
      </style>
    </head>
    <body>
      <h1>SEO TDK优化工具 - API文档</h1>
      
      <h2>基础信息</h2>
      <p>API基础URL: <code>http://localhost:${config.server.port}/api</code></p>
      
      <h2>端点列表</h2>
      
      <div class="endpoint">
        <span class="method get">GET</span>
        <code>/api/health</code>
        <p>健康检查接口</p>
      </div>
      
      <div class="endpoint">
        <span class="method post">POST</span>
        <code>/api/optimize</code>
        <p>同步优化TDK</p>
        <pre>{
  "url": "https://example.com",
  "region": "hk",
  "language": "zh-HK",
  "maxCompetitors": 10,
  "aiModel": "qwen",
  "excludeDomains": [],
  "excludePaths": []
}</pre>
      </div>
      
      <div class="endpoint">
        <span class="method post">POST</span>
        <code>/api/tasks</code>
        <p>创建异步优化任务</p>
        <pre>{
  "url": "https://example.com",
  "region": "hk",
  "language": "zh-HK",
  "maxCompetitors": 10,
  "aiModel": "qwen"
}</pre>
      </div>
      
      <div class="endpoint">
        <span class="method get">GET</span>
        <code>/api/tasks/:taskId</code>
        <p>获取任务状态</p>
      </div>
      
      <div class="endpoint">
        <span class="method get">GET</span>
        <code>/api/tasks</code>
        <p>获取所有任务列表</p>
      </div>
      
      <div class="endpoint">
        <span class="method delete">DELETE</span>
        <code>/api/tasks/:taskId</code>
        <p>删除任务</p>
      </div>
      
      <div class="endpoint">
        <span class="method post">POST</span>
        <code>/api/tasks/cleanup?keepRecent=100</code>
        <p>清理已完成的任务</p>
      </div>
    </body>
    </html>
  `);
});

// 根路径
app.get('/', (req: Request, res: Response) => {
  res.redirect('/api/docs');
});

// 错误处理
app.use((err: Error, req: Request, res: Response, next: express.NextFunction) => {
  console.error('服务器错误:', err);
  res.status(500).json({
    error: '服务器错误',
    message: err.message,
  });
});

// 启动服务器
const port = config.server.port;

// 检查配置
if (!configValidation.valid) {
  console.error('❌ 配置验证失败:');
  configValidation.errors.forEach((error) => {
    console.error(`  - ${error}`);
  });
  console.error('\n请检查.env文件中的配置。');
  process.exit(1);
}

app.listen(port, () => {
  console.log(`🚀 服务器运行在 http://localhost:${port}`);
  console.log(`📚 API文档: http://localhost:${port}/api/docs`);
  console.log(`\n配置信息:`);
  console.log(`  - 默认AI模型: ${config.ai.defaultModel}`);
  console.log(`  - 环境: ${config.server.env}`);
});
