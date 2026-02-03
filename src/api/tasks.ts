/**
 * 异步任务处理
 */

import { TaskInfo, TaskStatus, OptimizeRequest, OptimizeResponse } from '../core/types';
import { optimize } from '../core/optimizer';

// 内存存储任务（生产环境应使用Redis或数据库）
const tasks = new Map<string, TaskInfo>();

/**
 * 创建任务
 */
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
    console.error(`任务 ${taskId} 执行失败:`, error);
    const task = tasks.get(taskId);
    if (task) {
      task.status = TaskStatus.FAILED;
      task.error = error instanceof Error ? error.message : '未知错误';
      task.updatedAt = new Date();
    }
  });

  return task;
}

/**
 * 执行任务
 */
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

/**
 * 获取任务
 */
export function getTask(taskId: string): TaskInfo | undefined {
  return tasks.get(taskId);
}

/**
 * 获取所有任务
 */
export function getAllTasks(): TaskInfo[] {
  return Array.from(tasks.values());
}

/**
 * 删除任务
 */
export function deleteTask(taskId: string): boolean {
  return tasks.delete(taskId);
}

/**
 * 清理已完成的任务（保留最近N个）
 */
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
