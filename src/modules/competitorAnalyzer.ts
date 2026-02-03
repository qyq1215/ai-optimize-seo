/**
 * 竞品分析模块
 * 批量抓取竞品TDK，进行对比分析
 */

import { CompetitorInfo, CompetitorAnalysis, TDKInfo } from '../core/types';
import { scrapeTDKBatch } from './scraper';
import { extractKeywords, getTextLength, removeDuplicates } from '../utils/text';
import { extractRootDomain } from '../utils/url';

/**
 * 分析竞品TDK
 */
export async function analyzeCompetitors(
  competitors: CompetitorInfo[],
  options: {
    maxConcurrent?: number;
    timeout?: number;
  } = {}
): Promise<CompetitorAnalysis> {
  // 提取需要分析的URL
  const urlsToAnalyze = competitors
    .filter((c) => !c.tdk) // 只分析还没有TDK的竞品
    .map((c) => c.url);

  // 批量抓取TDK
  if (urlsToAnalyze.length > 0) {
    const scrapeResults = await scrapeTDKBatch(urlsToAnalyze, {
      maxConcurrentRequests: options.maxConcurrent || 5,
      timeout: options.timeout || 30000,
    });

    // 更新竞品信息
    scrapeResults.forEach((result: { url: string; tdk?: TDKInfo; error?: string }) => {
      const competitor = competitors.find((c) => c.url === result.url);
      if (competitor && result.tdk) {
        competitor.tdk = result.tdk;
      }
    });
  }

  // 进行统计分析
  return generateAnalysis(competitors);
}

/**
 * 生成竞品分析报告
 */
function generateAnalysis(competitors: CompetitorInfo[]): CompetitorAnalysis {
  const analyzedCompetitors = competitors.filter((c) => c.tdk);
  const totalCount = competitors.length;
  const analyzedCount = analyzedCompetitors.length;

  if (analyzedCount === 0) {
    return {
      competitors: [],
      totalCount,
      analyzedCount: 0,
      commonKeywords: [],
      averageTitleLength: 0,
      averageDescriptionLength: 0,
      analysisDate: new Date(),
    };
  }

  // 收集所有关键词
  const allKeywords: string[] = [];
  analyzedCompetitors.forEach((competitor) => {
    if (competitor.tdk) {
      if (competitor.tdk.keywords) {
        const keywords = extractKeywords(competitor.tdk.keywords);
        allKeywords.push(...keywords);
      }
      // 也可以从title和description中提取关键词（简单实现）
      if (competitor.tdk.title) {
        const titleWords = competitor.tdk.title.split(/\s+/).filter((w) => w.length > 2);
        allKeywords.push(...titleWords);
      }
    }
  });

  // 统计关键词频率
  const keywordFrequency = new Map<string, number>();
  allKeywords.forEach((keyword) => {
    const normalized = keyword.toLowerCase().trim();
    if (normalized.length > 0) {
      keywordFrequency.set(normalized, (keywordFrequency.get(normalized) || 0) + 1);
    }
  });

  // 找出共同关键词（出现频率 >= 2次）
  const commonKeywords = Array.from(keywordFrequency.entries())
    .filter(([_, count]) => count >= 2)
    .sort(([_, a], [__, b]) => b - a)
    .slice(0, 10) // 取前10个
    .map(([keyword]) => keyword);

  // 计算平均Title长度
  const titleLengths = analyzedCompetitors
    .map((c) => (c.tdk?.title ? getTextLength(c.tdk.title) : 0))
    .filter((len) => len > 0);
  const averageTitleLength =
    titleLengths.length > 0
      ? Math.round(titleLengths.reduce((sum, len) => sum + len, 0) / titleLengths.length)
      : 0;

  // 计算平均Description长度
  const descLengths = analyzedCompetitors
    .map((c) => (c.tdk?.description ? getTextLength(c.tdk.description) : 0))
    .filter((len) => len > 0);
  const averageDescriptionLength =
    descLengths.length > 0
      ? Math.round(descLengths.reduce((sum, len) => sum + len, 0) / descLengths.length)
      : 0;

  return {
    competitors: analyzedCompetitors,
    totalCount,
    analyzedCount,
    commonKeywords: removeDuplicates(commonKeywords),
    averageTitleLength,
    averageDescriptionLength,
    analysisDate: new Date(),
  };
}

/**
 * 对比分析原始TDK和竞品TDK
 */
export function compareTDK(
  original: TDKInfo,
  competitors: CompetitorInfo[]
): {
  titleComparison: {
    originalLength: number;
    averageCompetitorLength: number;
    suggestion?: string;
  };
  descriptionComparison: {
    originalLength: number;
    averageCompetitorLength: number;
    suggestion?: string;
  };
  keywordComparison: {
    originalKeywords: string[];
    commonCompetitorKeywords: string[];
    missingKeywords: string[];
  };
} {
  const analyzedCompetitors = competitors.filter((c) => c.tdk);
  
  // Title对比
  const originalTitleLength = getTextLength(original.title);
  const competitorTitleLengths = analyzedCompetitors
    .map((c) => (c.tdk?.title ? getTextLength(c.tdk.title) : 0))
    .filter((len) => len > 0);
  const averageCompetitorTitleLength =
    competitorTitleLengths.length > 0
      ? Math.round(
          competitorTitleLengths.reduce((sum, len) => sum + len, 0) /
            competitorTitleLengths.length
        )
      : 0;

  let titleSuggestion: string | undefined;
  if (originalTitleLength < averageCompetitorTitleLength - 5) {
    titleSuggestion = 'Title偏短，建议增加长度以匹配竞品';
  } else if (originalTitleLength > averageCompetitorTitleLength + 5) {
    titleSuggestion = 'Title偏长，建议精简以匹配竞品';
  }

  // Description对比
  const originalDescLength = getTextLength(original.description);
  const competitorDescLengths = analyzedCompetitors
    .map((c) => (c.tdk?.description ? getTextLength(c.tdk.description) : 0))
    .filter((len) => len > 0);
  const averageCompetitorDescLength =
    competitorDescLengths.length > 0
      ? Math.round(
          competitorDescLengths.reduce((sum, len) => sum + len, 0) /
            competitorDescLengths.length
        )
      : 0;

  let descSuggestion: string | undefined;
  if (originalDescLength < averageCompetitorDescLength - 10) {
    descSuggestion = 'Description偏短，建议增加长度以匹配竞品';
  } else if (originalDescLength > averageCompetitorDescLength + 10) {
    descSuggestion = 'Description偏长，建议精简以匹配竞品';
  }

  // Keywords对比
  const originalKeywords = original.keywords
    ? extractKeywords(original.keywords).map((k) => k.toLowerCase())
    : [];
  const allCompetitorKeywords: string[] = [];
  analyzedCompetitors.forEach((c) => {
    if (c.tdk?.keywords) {
      const keywords = extractKeywords(c.tdk.keywords).map((k) => k.toLowerCase());
      allCompetitorKeywords.push(...keywords);
    }
  });

  // 统计竞品关键词频率
  const competitorKeywordFrequency = new Map<string, number>();
  allCompetitorKeywords.forEach((keyword) => {
    competitorKeywordFrequency.set(keyword, (competitorKeywordFrequency.get(keyword) || 0) + 1);
  });

  // 找出共同关键词（出现频率 >= 2次）
  const commonCompetitorKeywords = Array.from(competitorKeywordFrequency.entries())
    .filter(([_, count]) => count >= 2)
    .sort(([_, a], [__, b]) => b - a)
    .map(([keyword]) => keyword);

  // 找出缺失的关键词（竞品常用但原始TDK没有的）
  const missingKeywords = commonCompetitorKeywords.filter(
    (keyword) => !originalKeywords.includes(keyword)
  );

  return {
    titleComparison: {
      originalLength: originalTitleLength,
      averageCompetitorLength: averageCompetitorTitleLength,
      suggestion: titleSuggestion,
    },
    descriptionComparison: {
      originalLength: originalDescLength,
      averageCompetitorLength: averageCompetitorDescLength,
      suggestion: descSuggestion,
    },
    keywordComparison: {
      originalKeywords: removeDuplicates(originalKeywords),
      commonCompetitorKeywords: removeDuplicates(commonCompetitorKeywords),
      missingKeywords: removeDuplicates(missingKeywords),
    },
  };
}
