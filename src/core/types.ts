/**
 * 核心类型定义
 */

/**
 * TDK信息（Title, Description, Keywords）
 */
export interface TDKInfo {
  title: string;
  description: string;
  keywords: string;
  h1?: string;
  h2?: string[];
  contentPreview?: string; // 正文预览
  url: string;
  extractedAt: Date;
}

/**
 * 竞品信息
 */
export interface CompetitorInfo {
  url: string;
  domain: string;
  tdk?: TDKInfo;
  rank?: number; // 在搜索结果中的排名
}

/**
 * 竞品分析结果
 */
export interface CompetitorAnalysis {
  competitors: CompetitorInfo[];
  totalCount: number;
  analyzedCount: number;
  commonKeywords: string[]; // 共同关键词
  averageTitleLength: number;
  averageDescriptionLength: number;
  analysisDate: Date;
}

/**
 * AI优化结果
 */
export interface OptimizationResult {
  original: TDKInfo;
  optimized: {
    title: string;
    description: string;
    keywords: string;
  };
  reasoning: string; // 优化理由
  improvements: string[]; // 改进点列表
  model: string; // 使用的AI模型
  optimizedAt: Date;
}

/**
 * 优化请求参数
 */
export interface OptimizeRequest {
  url: string;
  region?: string; // 搜索地域（如：hk, cn, us）
  language?: string; // 搜索语言（如：zh-HK, zh-CN, en）
  maxCompetitors?: number; // 最大竞品数量
  aiModel?: 'qwen' | 'baidu' | 'zhipu' | 'moonshot' | 'openrouter'; // 指定AI模型
  excludeDomains?: string[]; // 排除的域名列表
  excludePaths?: string[]; // 排除的路径模式
  headless?: boolean; // 是否使用无头模式（默认false，即有头模式）
}

/**
 * 优化响应结果
 */
export interface OptimizeResponse {
  success: boolean;
  data?: {
    original: TDKInfo;
    competitors: CompetitorAnalysis;
    optimization: OptimizationResult;
  };
  error?: string;
  message?: string;
}

/**
 * 任务状态
 */
export enum TaskStatus {
  PENDING = 'pending',
  RUNNING = 'running',
  COMPLETED = 'completed',
  FAILED = 'failed',
}

/**
 * 异步任务信息
 */
export interface TaskInfo {
  id: string;
  status: TaskStatus;
  request: OptimizeRequest;
  result?: OptimizeResponse;
  error?: string;
  createdAt: Date;
  updatedAt: Date;
  progress?: {
    current: number;
    total: number;
    message?: string;
  };
}

/**
 * 爬虫配置
 */
export interface ScraperOptions {
  timeout?: number;
  userAgent?: string;
  delay?: number; // 延迟时间（毫秒）
  retries?: number; // 重试次数
  headers?: Record<string, string>;
  maxConcurrentRequests?: number; // 最大并发请求数
  useBrowser?: boolean; // 强制使用浏览器模式（默认false，自动检测）
  browserTimeout?: number; // 浏览器模式超时时间（默认30秒）
  waitForSelector?: string; // 等待特定选择器出现（可选，用于CSR页面）
  headless?: boolean; // 浏览器模式是否使用无头模式（默认true）
}

/**
 * Google搜索结果项
 */
export interface GoogleSearchResult {
  title: string;
  url: string;
  snippet: string;
  rank: number;
}

/**
 * AI模型提供者接口
 */
export interface AIProvider {
  /**
   * 优化TDK
   * @param originalTDK 原始TDK信息
   * @param competitorAnalysis 竞品分析结果
   * @returns 优化后的TDK和理由
   */
  optimize(
    originalTDK: TDKInfo,
    competitorAnalysis: CompetitorAnalysis
  ): Promise<{
    title: string;
    description: string;
    keywords: string;
    reasoning: string;
    improvements: string[];
  }>;
}

/**
 * 错误类型
 */
export class ScraperError extends Error {
  constructor(
    message: string,
    public url?: string,
    public statusCode?: number
  ) {
    super(message);
    this.name = 'ScraperError';
  }
}

export class AIProviderError extends Error {
  constructor(
    message: string,
    public provider?: string,
    public statusCode?: number
  ) {
    super(message);
    this.name = 'AIProviderError';
  }
}

export class ValidationError extends Error {
  constructor(message: string, public field?: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

/**
 * 批量优化请求参数
 */
export interface BatchOptimizeRequest extends Omit<OptimizeRequest, 'url'> {
  urls: string[]; // URL列表
  concurrent?: number; // 并发数（默认3）
}

/**
 * 单个URL的优化结果
 */
export interface BatchOptimizeResult {
  url: string;
  success: boolean;
  data?: OptimizeResponse['data'];
  error?: string;
  message?: string;
  duration?: number; // 耗时（毫秒）
}

/**
 * 批量优化统计信息
 */
export interface BatchOptimizeStatistics {
  averageTime: number; // 平均耗时（毫秒）
  successRate: number; // 成功率（0-1）
  totalTime: number; // 总耗时（毫秒）
}

/**
 * 批量优化响应结果
 */
export interface BatchOptimizeResponse {
  total: number; // 总数量
  success: number; // 成功数量
  failed: number; // 失败数量
  duration: number; // 总耗时（毫秒）
  results: BatchOptimizeResult[]; // 每个URL的结果
  statistics: BatchOptimizeStatistics; // 统计信息
}

/**
 * 进度回调函数
 */
export type ProgressCallback = (progress: {
  current: number; // 当前处理数量
  total: number; // 总数量
  success: number; // 成功数量
  failed: number; // 失败数量
  currentUrl?: string; // 当前处理的URL
  message?: string; // 进度消息
}) => void;
