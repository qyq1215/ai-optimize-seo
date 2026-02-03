/**
 * API路由
 */

import { Router, Request, Response } from 'express';
import {
  OptimizeRequestBody,
  OptimizeResponseBody,
  CreateTaskRequest,
  CreateTaskResponse,
  GetTaskResponse,
  ListTasksResponse,
  ErrorResponse,
  BatchOptimizeRequestBody,
  BatchOptimizeResponseBody,
} from './models';
import { createTask, getTask, getAllTasks, deleteTask, cleanupTasks } from './tasks';
import { optimize } from '../core/optimizer';
import { batchOptimize } from '../core/batchOptimizer';
import { validateUrls } from '../utils/fileReader';
import { ValidationError } from '../core/types';

const router = Router();

/**
 * 健康检查
 */
router.get('/health', (req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

/**
 * 同步优化接口
 */
router.post('/optimize', async (req: Request<{}, OptimizeResponseBody, OptimizeRequestBody>, res: Response<OptimizeResponseBody | ErrorResponse>) => {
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

/**
 * 创建异步任务
 */
router.post('/tasks', (req: Request<{}, CreateTaskResponse, CreateTaskRequest>, res: Response<CreateTaskResponse | ErrorResponse>) => {
  try {
    const task = createTask(req.body);
    res.status(201).json({
      taskId: task.id,
      status: task.status,
      message: '任务已创建',
    });
  } catch (error) {
    res.status(500).json({
      error: '创建任务失败',
      message: error instanceof Error ? error.message : '未知错误',
    });
  }
});

/**
 * 获取任务状态
 */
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

/**
 * 获取所有任务
 */
router.get('/tasks', (req: Request, res: Response<ListTasksResponse>) => {
  const tasks = getAllTasks();
  res.json({
    tasks,
    total: tasks.length,
  });
});

/**
 * 删除任务
 */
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

/**
 * 清理已完成的任务
 */
router.post('/tasks/cleanup', (req: Request<{}, { deleted: number }, {}, { keepRecent?: string }>, res: Response<{ deleted: number }>) => {
  const keepRecent = req.query.keepRecent ? parseInt(req.query.keepRecent, 10) : 100;
  const deleted = cleanupTasks(keepRecent);
  res.json({ deleted });
});

/**
 * 批量优化接口
 */
router.post('/batch-optimize', async (req: Request<{}, BatchOptimizeResponseBody, BatchOptimizeRequestBody>, res: Response<BatchOptimizeResponseBody | ErrorResponse>) => {
  try {
    const { urls, concurrent = 3, ...otherOptions } = req.body;

    // 验证URL列表
    if (!urls || !Array.isArray(urls) || urls.length === 0) {
      res.status(400).json({
        error: '验证失败',
        message: 'urls必须是一个非空数组',
      });
      return;
    }

    // 验证并发数
    if (concurrent < 1 || concurrent > 10) {
      res.status(400).json({
        error: '验证失败',
        message: '并发数必须在1-10之间',
      });
      return;
    }

    // 验证和过滤URL
    const { valid, invalid } = validateUrls(urls);
    if (valid.length === 0) {
      res.status(400).json({
        error: '验证失败',
        message: '没有有效的URL可以处理',
        details: { invalid },
      });
      return;
    }

    // 如果有无效URL，记录警告但不阻止处理
    if (invalid.length > 0) {
      console.warn(`发现 ${invalid.length} 个无效URL，将跳过:`, invalid);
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

export default router;
