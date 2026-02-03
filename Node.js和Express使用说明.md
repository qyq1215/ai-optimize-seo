# Node.js 和 Express 使用说明

> 本文档详细说明项目中 Node.js 和 Express 的使用情况，包括架构设计、API设计、中间件使用等。

---

## 📋 目录

- [项目架构概览](#项目架构概览)
- [Express 服务器配置](#express-服务器配置)
- [API 路由设计](#api-路由设计)
- [中间件使用](#中间件使用)
- [错误处理机制](#错误处理机制)
- [异步任务处理](#异步任务处理)
- [类型安全设计](#类型安全设计)
- [Node.js 核心特性使用](#nodejs-核心特性使用)

---

## 项目架构概览

### 技术栈

- **运行时**: Node.js
- **Web框架**: Express.js
- **语言**: TypeScript
- **CLI工具**: Commander.js
- **HTTP客户端**: Axios
- **浏览器自动化**: Puppeteer

### 项目结构

```
src/
├── api/                    # Express API模块
│   ├── server.ts          # Express服务器配置
│   ├── routes.ts          # API路由定义
│   ├── models.ts          # API请求/响应类型
│   └── tasks.ts           # 异步任务处理
├── core/                   # 核心业务逻辑
├── modules/                # 功能模块
├── utils/                  # 工具函数
└── index.ts                # CLI入口
```

---

## Express 服务器配置

### 服务器初始化 (`src/api/server.ts`)

```typescript
import express, { Express, Request, Response } from 'express';
import { config, configValidation } from '../utils/config';
import routes from './routes';

const app: Express = express();
```

### 核心配置

1. **JSON解析中间件**
   ```typescript
   app.use(express.json());
   app.use(express.urlencoded({ extended: true }));
   ```
   - 解析JSON请求体
   - 解析URL编码的表单数据

2. **CORS支持**
   ```typescript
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
   ```
   - 支持跨域请求
   - 处理OPTIONS预检请求

3. **路由挂载**
   ```typescript
   app.use('/api', routes);
   ```
   - 所有API路由挂载到 `/api` 前缀下

4. **静态路由**
   ```typescript
   // API文档路由
   app.get('/api/docs', (req: Request, res: Response) => {
     res.send(`<!DOCTYPE html>...`);
   });
   
   // 根路径重定向
   app.get('/', (req: Request, res: Response) => {
     res.redirect('/api/docs');
   });
   ```

5. **错误处理中间件**
   ```typescript
   app.use((err: Error, req: Request, res: Response, next: express.NextFunction) => {
     console.error('服务器错误:', err);
     res.status(500).json({
       error: '服务器错误',
       message: err.message,
     });
   });
   ```

6. **服务器启动**
   ```typescript
   const port = config.server.port;
   
   // 配置验证
   if (!configValidation.valid) {
     console.error('❌ 配置验证失败:');
     configValidation.errors.forEach((error) => {
       console.error(`  - ${error}`);
     });
     process.exit(1);
   }
   
   app.listen(port, () => {
     console.log(`🚀 服务器运行在 http://localhost:${port}`);
     console.log(`📚 API文档: http://localhost:${port}/api/docs`);
   });
   ```

---

## API 路由设计

### 路由结构 (`src/api/routes.ts`)

使用 Express Router 模块化路由：

```typescript
import { Router, Request, Response } from 'express';
const router = Router();
```

### API端点列表

#### 1. 健康检查
```typescript
router.get('/health', (req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});
```
- **路径**: `GET /api/health`
- **用途**: 服务健康检查
- **响应**: `{ status: 'ok', timestamp: string }`

#### 2. 同步优化接口
```typescript
router.post('/optimize', async (req: Request<{}, OptimizeResponseBody, OptimizeRequestBody>, res: Response<OptimizeResponseBody | ErrorResponse>) => {
  try {
    const result = await optimize(req.body);
    res.json(result);
  } catch (error) {
    // 错误处理
  }
});
```
- **路径**: `POST /api/optimize`
- **用途**: 同步优化TDK
- **请求体**: `OptimizeRequestBody`
- **响应**: `OptimizeResponseBody` 或 `ErrorResponse`

#### 3. 创建异步任务
```typescript
router.post('/tasks', (req: Request<{}, CreateTaskResponse, CreateTaskRequest>, res: Response<CreateTaskResponse | ErrorResponse>) => {
  try {
    const task = createTask(req.body);
    res.status(201).json({
      taskId: task.id,
      status: task.status,
      message: '任务已创建',
    });
  } catch (error) {
    // 错误处理
  }
});
```
- **路径**: `POST /api/tasks`
- **用途**: 创建异步优化任务
- **响应**: 立即返回taskId，任务后台执行

#### 4. 获取任务状态
```typescript
router.get('/tasks/:taskId', (req: Request<{ taskId: string }>, res: Response<GetTaskResponse | ErrorResponse>) => {
  const task = getTask(req.params.taskId);
  
  if (!task) {
    res.status(404).json({
      error: '任务不存在',
      message: `任务ID ${req.params.taskId} 不存在`,
    });
    return;
  }

  res.json({ task });
});
```
- **路径**: `GET /api/tasks/:taskId`
- **用途**: 查询任务状态
- **参数**: `taskId` (路径参数)

#### 5. 获取所有任务
```typescript
router.get('/tasks', (req: Request, res: Response<ListTasksResponse>) => {
  const tasks = getAllTasks();
  res.json({
    tasks,
    total: tasks.length,
  });
});
```
- **路径**: `GET /api/tasks`
- **用途**: 获取所有任务列表

#### 6. 删除任务
```typescript
router.delete('/tasks/:taskId', (req: Request<{ taskId: string }>, res: Response<{ message: string } | ErrorResponse>) => {
  const deleted = deleteTask(req.params.taskId);
  
  if (!deleted) {
    res.status(404).json({
      error: '任务不存在',
      message: `任务ID ${req.params.taskId} 不存在`,
    });
    return;
  }

  res.json({ message: '任务已删除' });
});
```
- **路径**: `DELETE /api/tasks/:taskId`
- **用途**: 删除指定任务

#### 7. 清理已完成任务
```typescript
router.post('/tasks/cleanup', (req: Request<{}, { deleted: number }, {}, { keepRecent?: string }>, res: Response<{ deleted: number }>) => {
  const keepRecent = req.query.keepRecent ? parseInt(req.query.keepRecent, 10) : 100;
  const deleted = cleanupTasks(keepRecent);
  res.json({ deleted });
});
```
- **路径**: `POST /api/tasks/cleanup?keepRecent=100`
- **用途**: 清理已完成的任务，保留最近N个
- **查询参数**: `keepRecent` (可选，默认100)

#### 8. 批量优化接口
```typescript
router.post('/batch-optimize', async (req: Request<{}, BatchOptimizeResponseBody, BatchOptimizeRequestBody>, res: Response<BatchOptimizeResponseBody | ErrorResponse>) => {
  try {
    const { urls, concurrent = 3, ...otherOptions } = req.body;

    // URL验证
    if (!urls || !Array.isArray(urls) || urls.length === 0) {
      res.status(400).json({
        error: '验证失败',
        message: 'urls必须是一个非空数组',
      });
      return;
    }

    // 并发数验证
    if (concurrent < 1 || concurrent > 10) {
      res.status(400).json({
        error: '验证失败',
        message: '并发数必须在1-10之间',
      });
      return;
    }

    // 执行批量优化
    const result = await batchOptimize({
      urls: valid,
      concurrent,
      ...otherOptions,
    });

    res.json({
      success: true,
      data: result,
      message: `批量优化完成，成功 ${result.success} 个，失败 ${result.failed} 个`,
    });
  } catch (error) {
    // 错误处理
  }
});
```
- **路径**: `POST /api/batch-optimize`
- **用途**: 批量优化多个URL
- **请求体**: `{ urls: string[], concurrent?: number, ... }`

---

## 中间件使用

### 1. 内置中间件

#### JSON解析
```typescript
app.use(express.json());
```
- 解析 `Content-Type: application/json` 的请求体
- 自动将JSON字符串转换为JavaScript对象

#### URL编码解析
```typescript
app.use(express.urlencoded({ extended: true }));
```
- 解析 `Content-Type: application/x-www-form-urlencoded` 的请求体
- `extended: true` 使用 `qs` 库解析，支持嵌套对象

### 2. 自定义中间件

#### CORS中间件
```typescript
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
```
- 处理跨域请求
- 支持OPTIONS预检请求

#### 错误处理中间件
```typescript
app.use((err: Error, req: Request, res: Response, next: express.NextFunction) => {
  console.error('服务器错误:', err);
  res.status(500).json({
    error: '服务器错误',
    message: err.message,
  });
});
```
- 捕获所有未处理的错误
- 统一错误响应格式

---

## 错误处理机制

### 1. 路由级错误处理

每个路由都有独立的错误处理：

```typescript
router.post('/optimize', async (req, res) => {
  try {
    const result = await optimize(req.body);
    res.json(result);
  } catch (error) {
    if (error instanceof ValidationError) {
      res.status(400).json({
        error: '验证失败',
        message: error.message,
        details: { field: error.field },
      });
    } else {
      res.status(500).json({
        error: '服务器错误',
        message: error instanceof Error ? error.message : '未知错误',
      });
    }
  }
});
```

### 2. 错误类型分类

- **验证错误** (400): `ValidationError`
- **资源不存在** (404): 任务不存在等
- **服务器错误** (500): 未预期的错误

### 3. 统一错误响应格式

```typescript
interface ErrorResponse {
  error: string;
  message?: string;
  details?: any;
}
```

---

## 异步任务处理

### 任务管理 (`src/api/tasks.ts`)

#### 1. 内存存储
```typescript
const tasks = new Map<string, TaskInfo>();
```
- 使用 `Map` 存储任务（生产环境应使用Redis或数据库）
- Key: `taskId`, Value: `TaskInfo`

#### 2. 任务创建
```typescript
export function createTask(request: OptimizeRequest): TaskInfo {
  const taskId = `task_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  
  const task: TaskInfo = {
    id: taskId,
    status: TaskStatus.PENDING,
    request,
    createdAt: new Date(),
    updatedAt: new Date(),
    progress: {
      current: 0,
      total: 100,
      message: '任务已创建，等待处理...',
    },
  };

  tasks.set(taskId, task);

  // 异步执行任务
  executeTask(taskId).catch((error) => {
    // 错误处理
  });

  return task;
}
```

#### 3. 任务执行
```typescript
async function executeTask(taskId: string): Promise<void> {
  const task = tasks.get(taskId);
  if (!task) {
    throw new Error(`任务不存在: ${taskId}`);
  }

  try {
    // 更新状态为运行中
    task.status = TaskStatus.RUNNING;
    task.progress = {
      current: 10,
      total: 100,
      message: '正在抓取目标URL的TDK...',
    };
    task.updatedAt = new Date();

    // 执行优化
    const result = await optimize(task.request);

    // 更新任务结果
    task.status = result.success ? TaskStatus.COMPLETED : TaskStatus.FAILED;
    task.result = result;
    task.error = result.error;
    task.progress = {
      current: 100,
      total: 100,
      message: result.success ? '优化完成' : '优化失败',
    };
    task.updatedAt = new Date();
  } catch (error) {
    task.status = TaskStatus.FAILED;
    task.error = error instanceof Error ? error.message : '未知错误';
    task.updatedAt = new Date();
    throw error;
  }
}
```

#### 4. 任务查询
```typescript
export function getTask(taskId: string): TaskInfo | undefined {
  return tasks.get(taskId);
}

export function getAllTasks(): TaskInfo[] {
  return Array.from(tasks.values());
}
```

#### 5. 任务清理
```typescript
export function cleanupTasks(keepRecent: number = 100): number {
  const allTasks = Array.from(tasks.values());
  const completedTasks = allTasks
    .filter((t) => t.status === TaskStatus.COMPLETED || t.status === TaskStatus.FAILED)
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());

  const toDelete = completedTasks.slice(keepRecent);
  let deleted = 0;

  toDelete.forEach((task) => {
    if (tasks.delete(task.id)) {
      deleted++;
    }
  });

  return deleted;
}
```

---

## 类型安全设计

### 1. 请求/响应类型定义 (`src/api/models.ts`)

```typescript
// 请求类型
export interface OptimizeRequestBody extends OptimizeRequest {}
export interface CreateTaskRequest { ... }
export interface BatchOptimizeRequestBody { ... }

// 响应类型
export interface OptimizeResponseBody extends OptimizeResponse {}
export interface CreateTaskResponse { ... }
export interface BatchOptimizeResponseBody { ... }
export interface ErrorResponse { ... }
```

### 2. Express类型参数

```typescript
// Request类型参数
Request<
  Params,      // 路径参数类型
  ResBody,     // 响应体类型
  ReqBody,     // 请求体类型
  ReqQuery     // 查询参数类型
>

// 示例
router.post(
  '/optimize',
  async (
    req: Request<{}, OptimizeResponseBody, OptimizeRequestBody>,
    res: Response<OptimizeResponseBody | ErrorResponse>
  ) => {
    // ...
  }
);
```

### 3. 类型安全的路由处理

- 所有路由都有明确的类型定义
- TypeScript编译时检查类型错误
- IDE智能提示和自动补全

---

## Node.js 核心特性使用

### 1. 文件系统操作

```typescript
import * as fs from 'fs';
import * as path from 'path';

// 读取文件
const content = fs.readFileSync(filePath, 'utf-8');

// 写入文件
fs.writeFileSync(outputPath, JSON.stringify(data, null, 2), 'utf-8');

// 检查文件是否存在
if (fs.existsSync(filePath)) { ... }
```

### 2. 进程管理

```typescript
// 退出进程
process.exit(1);

// 环境变量
const port = process.env.PORT || 8000;

// 标准输出
process.stdout.write('...');
```

### 3. 异步处理

```typescript
// Promise/async-await
async function executeTask(taskId: string): Promise<void> {
  const result = await optimize(task.request);
  // ...
}

// 错误处理
executeTask(taskId).catch((error) => {
  console.error('任务执行失败:', error);
});
```

### 4. 事件循环

- 使用 `async/await` 处理异步操作
- 避免阻塞事件循环
- 长时间运行的任务使用异步任务队列

### 5. 模块系统

```typescript
// ES6模块导入
import express from 'express';
import { optimize } from '../core/optimizer';

// CommonJS兼容
const pLimit = require('p-limit');
```

---

## API使用示例

### 1. 同步优化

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

### 2. 创建异步任务

```bash
# 创建任务
curl -X POST http://localhost:8000/api/tasks \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://example.com",
    "region": "hk",
    "maxCompetitors": 10
  }'

# 返回: {"taskId": "task_1234567890_abc123", "status": "pending", "message": "任务已创建"}

# 查询任务状态
curl http://localhost:8000/api/tasks/task_1234567890_abc123
```

### 3. 批量优化

```bash
curl -X POST http://localhost:8000/api/batch-optimize \
  -H "Content-Type: application/json" \
  -d '{
    "urls": [
      "https://example.com/page1",
      "https://example.com/page2"
    ],
    "concurrent": 3,
    "region": "hk",
    "aiModel": "qwen"
  }'
```

---

## 最佳实践

### 1. 路由设计
- ✅ 使用Router模块化路由
- ✅ RESTful API设计
- ✅ 统一的路径前缀 (`/api`)
- ✅ 清晰的资源命名

### 2. 错误处理
- ✅ 统一的错误响应格式
- ✅ 适当的HTTP状态码
- ✅ 详细的错误信息
- ✅ 错误日志记录

### 3. 类型安全
- ✅ TypeScript类型定义
- ✅ 请求/响应类型约束
- ✅ 编译时类型检查

### 4. 性能优化
- ✅ 异步任务处理
- ✅ 并发控制
- ✅ 资源管理
- ✅ 避免阻塞事件循环

### 5. 可维护性
- ✅ 模块化设计
- ✅ 单一职责原则
- ✅ 清晰的代码结构
- ✅ 完善的注释

---

## 总结

### Express使用亮点

1. **模块化路由**: 使用Router分离路由逻辑
2. **类型安全**: TypeScript类型约束，编译时检查
3. **错误处理**: 统一的错误处理机制
4. **异步任务**: 支持同步和异步两种模式
5. **RESTful设计**: 符合REST规范的API设计

### Node.js特性使用

1. **异步处理**: 充分利用async/await
2. **文件系统**: 文件读写操作
3. **进程管理**: 环境变量、进程退出
4. **模块系统**: ES6模块和CommonJS兼容

### 可改进方向

1. **持久化**: 任务存储从内存迁移到Redis/数据库
2. **认证授权**: 添加JWT认证
3. **限流**: 添加请求限流中间件
4. **日志**: 使用专业日志库（如Winston）
5. **监控**: 添加健康检查和监控指标

---

**文档版本**: v1.0  
**最后更新**: 2024-12
