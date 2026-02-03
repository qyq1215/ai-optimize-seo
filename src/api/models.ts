/**
 * API请求/响应类型定义
 */

import { OptimizeRequest, OptimizeResponse, TaskInfo, TaskStatus } from '../core/types';

/**
 * 优化请求体
 */
export interface OptimizeRequestBody extends OptimizeRequest {}

/**
 * 优化响应体
 */
export interface OptimizeResponseBody extends OptimizeResponse {}

/**
 * 任务创建请求
 */
export interface CreateTaskRequest {
  url: string;
  region?: string;
  language?: string;
  maxCompetitors?: number;
  aiModel?: 'qwen' | 'baidu' | 'zhipu' | 'moonshot' | 'openrouter';
  excludeDomains?: string[];
  excludePaths?: string[];
}

/**
 * 任务创建响应
 */
export interface CreateTaskResponse {
  taskId: string;
  status: TaskStatus;
  message: string;
}

/**
 * 任务查询响应
 */
export interface GetTaskResponse {
  task: TaskInfo;
}

/**
 * 任务列表响应
 */
export interface ListTasksResponse {
  tasks: TaskInfo[];
  total: number;
}

/**
 * 错误响应
 */
export interface ErrorResponse {
  error: string;
  message?: string;
  details?: any;
}

/**
 * 批量优化请求
 */
export interface BatchOptimizeRequestBody {
  urls: string[];
  region?: string;
  language?: string;
  maxCompetitors?: number;
  aiModel?: 'qwen' | 'baidu' | 'zhipu' | 'moonshot' | 'openrouter';
  concurrent?: number;
  excludeDomains?: string[];
  excludePaths?: string[];
}

/**
 * 批量优化响应
 */
export interface BatchOptimizeResponseBody {
  success: boolean;
  data?: {
    total: number;
    success: number;
    failed: number;
    duration: number;
    results: Array<{
      url: string;
      success: boolean;
      data?: any;
      error?: string;
      message?: string;
      duration?: number;
    }>;
    statistics: {
      averageTime: number;
      successRate: number;
      totalTime: number;
    };
  };
  error?: string;
  message?: string;
}
