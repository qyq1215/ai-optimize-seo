/**
 * 核心业务逻辑模块
 * 封装完整的TDK优化流程
 */

import { scrapeTDK } from '../modules/scraper';
import { findCompetitors, extractSearchQueryFromUrl } from '../modules/competitorFinder';
import { filterCompetitors, deduplicateByDomain } from '../modules/competitorFilter';
import { analyzeCompetitors, compareTDK } from '../modules/competitorAnalyzer';
import { optimizeTDK } from '../modules/aiOptimizer';
import {
  OptimizeRequest,
  OptimizeResponse,
  TDKInfo,
  CompetitorInfo,
  CompetitorAnalysis,
  OptimizationResult,
  ValidationError,
} from './types';
import { isValidUrl } from '../utils/url';
import { extractRootDomain } from '../utils/url';

/**
 * 优化TDK（完整流程）
 */
export async function optimize(
  request: OptimizeRequest
): Promise<OptimizeResponse> {
  try {
    // 1. 验证请求参数
    validateRequest(request);

    // 2. 抓取原始TDK
    console.log(`正在抓取目标URL的TDK: ${request.url}`);
    const originalTDK = await scrapeTDK(request.url);

    // 3. 发现竞品
    console.log('正在搜索竞品...');
    const searchQuery = extractSearchQueryFromUrl(request.url, {
      title: originalTDK.title,
      keywords: originalTDK.keywords,
    });

    if (!searchQuery) {
      return {
        success: false,
        error: '无法从URL提取搜索关键词',
        message: '请确保URL包含有效路径或配置了TDK信息',
      };
    }

    const searchResults = await findCompetitors(searchQuery, {
      region: request.region,
      language: request.language,
      maxResults: request.maxCompetitors || 10,
      headless: request.headless ?? true, // 默认无头模式
    });

    if (searchResults.length === 0) {
      return {
        success: false,
        error: '未找到竞品',
        message: 'Google搜索未返回任何结果，请检查搜索关键词或网络连接',
      };
    }

    // 4. 过滤竞品
    console.log(`找到 ${searchResults.length} 个搜索结果，正在过滤...`);
    const competitorUrls = searchResults.map((r) => r.url);
    const filteredUrls = filterCompetitors(competitorUrls, {
      excludePaths: request.excludePaths,
      excludeDomains: request.excludeDomains,
      targetUrl: request.url,
    });

    // 去重
    const uniqueUrls = deduplicateByDomain(filteredUrls);

    if (uniqueUrls.length === 0) {
      return {
        success: false,
        error: '过滤后无有效竞品',
        message: '所有竞品都被过滤掉了，请调整过滤条件',
      };
    }

    // 5. 构建竞品信息列表
    const competitors: CompetitorInfo[] = uniqueUrls.map((url, index) => {
      const searchResult = searchResults.find((r) => r.url === url);
      return {
        url,
        domain: extractRootDomain(url) || '',
        rank: searchResult?.rank || index + 1,
      };
    });

    // 6. 分析竞品
    console.log(`正在分析 ${competitors.length} 个竞品...`);
    const competitorAnalysis = await analyzeCompetitors(competitors, {
      maxConcurrent: 5,
      timeout: 30000,
    });

    if (competitorAnalysis.analyzedCount === 0) {
      return {
        success: false,
        error: '竞品分析失败',
        message: '无法抓取任何竞品的TDK信息',
      };
    }

    // 7. AI优化
    console.log('正在使用AI优化TDK...');
    const optimizationResult = await optimizeTDK(
      originalTDK,
      competitorAnalysis,
      request.aiModel
    );

    // 8. 构建优化结果
    const optimization: OptimizationResult = {
      original: originalTDK,
      optimized: {
        title: optimizationResult.title,
        description: optimizationResult.description,
        keywords: optimizationResult.keywords,
      },
      reasoning: optimizationResult.reasoning,
      improvements: optimizationResult.improvements,
      model: request.aiModel || 'qwen',
      optimizedAt: new Date(),
    };

    // 9. 返回结果
    return {
      success: true,
      data: {
        original: originalTDK,
        competitors: competitorAnalysis,
        optimization,
      },
      message: 'TDK优化完成',
    };
  } catch (error) {
    console.error('优化过程出错:', error);
    return {
      success: false,
      error: error instanceof Error ? error.message : '未知错误',
      message: '优化过程中发生错误',
    };
  }
}

/**
 * 验证请求参数
 */
function validateRequest(request: OptimizeRequest): void {
  if (!request.url) {
    throw new ValidationError('URL不能为空', 'url');
  }

  if (!isValidUrl(request.url)) {
    throw new ValidationError('无效的URL格式', 'url');
  }

  if (request.maxCompetitors && (request.maxCompetitors < 1 || request.maxCompetitors > 50)) {
    throw new ValidationError('竞品数量必须在1-50之间', 'maxCompetitors');
  }

  if (request.aiModel) {
    const validModels = ['qwen', 'baidu', 'zhipu', 'moonshot', 'openrouter'];
    if (!validModels.includes(request.aiModel)) {
      throw new ValidationError(
        `不支持的AI模型: ${request.aiModel}，支持的模型: ${validModels.join(', ')}`,
        'aiModel'
      );
    }
  }
}

/**
 * 对比分析（不进行AI优化）
 */
export async function analyze(
  url: string,
  options: {
    region?: string;
    language?: string;
    maxCompetitors?: number;
    excludeDomains?: string[];
    excludePaths?: string[];
    headless?: boolean;
  } = {}
): Promise<{
  original: TDKInfo;
  competitors: CompetitorAnalysis;
  comparison: ReturnType<typeof compareTDK>;
}> {
  // 1. 抓取原始TDK
  const originalTDK = await scrapeTDK(url);

  // 2. 发现竞品
  const searchQuery = extractSearchQueryFromUrl(url, {
    title: originalTDK.title,
    keywords: originalTDK.keywords,
  });

  if (!searchQuery) {
    throw new ValidationError('无法从URL提取搜索关键词');
  }

  const searchResults = await findCompetitors(searchQuery, {
    region: options.region,
    language: options.language,
    maxResults: options.maxCompetitors || 10,
    headless: options.headless ?? true, // 默认无头模式
  });

  // 3. 过滤竞品
  const competitorUrls = searchResults.map((r) => r.url);
  const filteredUrls = filterCompetitors(competitorUrls, {
    excludePaths: options.excludePaths,
    excludeDomains: options.excludeDomains,
    targetUrl: url,
  });

  const uniqueUrls = deduplicateByDomain(filteredUrls);

  // 4. 构建竞品信息
  const competitors: CompetitorInfo[] = uniqueUrls.map((url, index) => {
    const searchResult = searchResults.find((r) => r.url === url);
    return {
      url,
      domain: extractRootDomain(url) || '',
      rank: searchResult?.rank || index + 1,
    };
  });

  // 5. 分析竞品
  const competitorAnalysis = await analyzeCompetitors(competitors, {
    maxConcurrent: 5,
    timeout: 30000,
  });

  // 6. 对比分析
  const comparison = compareTDK(originalTDK, competitorAnalysis.competitors);

  return {
    original: originalTDK,
    competitors: competitorAnalysis,
    comparison,
  };
}
