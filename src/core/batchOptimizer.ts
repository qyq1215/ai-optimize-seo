/**
 * 批量优化TDK核心模块
 * 支持并发控制和错误隔离
 */

import { optimize } from './optimizer';
import {
  BatchOptimizeRequest,
  BatchOptimizeResponse,
  BatchOptimizeResult,
  OptimizeRequest,
  ProgressCallback,
} from './types';

const pLimit = require('p-limit');

/**
 * 批量优化TDK
 * @param request 批量优化请求参数
 * @param onProgress 进度回调函数（可选）
 * @returns 批量优化结果
 */
export async function batchOptimize(
  request: BatchOptimizeRequest,
  onProgress?: ProgressCallback
): Promise<BatchOptimizeResponse> {
  const startTime = Date.now();
  const { urls, concurrent = 3, ...baseOptions } = request;

  if (!urls || urls.length === 0) {
    throw new Error('URL列表不能为空');
  }

  if (concurrent < 1 || concurrent > 10) {
    throw new Error('并发数必须在1-10之间');
  }

  const limit = pLimit(concurrent);
  const results: BatchOptimizeResult[] = [];
  let successCount = 0;
  let failedCount = 0;

  // 更新进度
  const updateProgress = (current: number, url?: string, message?: string) => {
    if (onProgress) {
      onProgress({
        current,
        total: urls.length,
        success: successCount,
        failed: failedCount,
        currentUrl: url,
        message,
      });
    }
  };

  // 并发执行优化任务
  const tasks = urls.map((url, index) =>
    limit(async () => {
      const taskStartTime = Date.now();
      const optimizeRequest: OptimizeRequest = {
        ...baseOptions,
        url,
      };

      try {
        updateProgress(index + 1, url, `正在优化: ${url}`);

        const result = await optimize(optimizeRequest);
        const duration = Date.now() - taskStartTime;

        if (result.success) {
          successCount++;
          results.push({
            url,
            success: true,
            data: result.data,
            message: result.message,
            duration,
          });
        } else {
          failedCount++;
          results.push({
            url,
            success: false,
            error: result.error || '优化失败',
            message: result.message,
            duration,
          });
        }

        updateProgress(index + 1, url, result.success ? '优化完成' : '优化失败');
      } catch (error) {
        failedCount++;
        const duration = Date.now() - taskStartTime;
        const errorMessage = error instanceof Error ? error.message : '未知错误';

        results.push({
          url,
          success: false,
          error: errorMessage,
          duration,
        });

        updateProgress(index + 1, url, `优化失败: ${errorMessage}`);
      }
    })
  );

  // 等待所有任务完成
  await Promise.all(tasks);

  const totalDuration = Date.now() - startTime;

  // 计算统计信息
  const successfulResults = results.filter((r) => r.success);
  const averageTime =
    successfulResults.length > 0
      ? successfulResults.reduce((sum, r) => sum + (r.duration || 0), 0) / successfulResults.length
      : 0;

  const statistics = {
    averageTime: Math.round(averageTime),
    successRate: urls.length > 0 ? successCount / urls.length : 0,
    totalTime: totalDuration,
  };

  return {
    total: urls.length,
    success: successCount,
    failed: failedCount,
    duration: totalDuration,
    results,
    statistics,
  };
}