/**
 * AI优化模块
 * 支持多种AI模型：通义千问、文心一言、智谱AI、Moonshot、OpenRouter
 * 使用连接池（keep-alive）复用 TCP 连接，减少连接建立时间约 0.5-1 秒/次
 */

import axios from 'axios';
import http from 'http';
import https from 'https';
import { AIProvider, TDKInfo, CompetitorAnalysis, AIProviderError } from '../core/types';
import { config } from '../utils/config';

/** 共享 HTTP/HTTPS Agent，开启 keep-alive 复用连接 */
const httpAgent = new http.Agent({ keepAlive: true });
const httpsAgent = new https.Agent({ keepAlive: true });

/** AI 请求专用 axios 实例（连接池），复用连接减少建立时间 */
export const aiHttpClient = axios.create({
  httpAgent,
  httpsAgent,
  timeout: 30000,
});

/**
 * 构建优化提示词
 */
function buildOptimizationPrompt(originalTDK: TDKInfo, competitorAnalysis: CompetitorAnalysis): string {
  const competitorInfo = competitorAnalysis.competitors
    .slice(0, 5)
    .map((c, index) => {
      if (!c.tdk) return '';
      return `${index + 1}. ${c.tdk.title}\n   描述: ${c.tdk.description}\n   关键词: ${c.tdk.keywords || '无'}`;
    })
    .filter((info) => info)
    .join('\n\n');

  return `你是一个SEO优化专家。请根据原始TDK和竞品分析结果，优化TDK（Title、Description、Keywords）。

原始TDK：
- Title: ${originalTDK.title}
- Description: ${originalTDK.description}
- Keywords: ${originalTDK.keywords || '无'}

竞品分析：
- 共同关键词: ${competitorAnalysis.commonKeywords.join(', ') || '无'}
- 平均Title长度: ${competitorAnalysis.averageTitleLength}字符
- 平均Description长度: ${competitorAnalysis.averageDescriptionLength}字符

竞品TDK示例：
${competitorInfo || '无'}

请优化TDK，要求：
1. Title长度建议在30-60字符之间，包含核心关键词
2. Description长度建议在120-160字符之间，吸引用户点击
3. Keywords包含3-5个相关关键词，用逗号分隔
4. 保持与原始内容的相关性
5. 参考竞品的优秀做法

请以JSON格式返回结果：
{
  "title": "优化后的标题",
  "description": "优化后的描述",
  "keywords": "关键词1, 关键词2, 关键词3",
  "reasoning": "优化理由说明",
  "improvements": ["改进点1", "改进点2", "改进点3"]
}`;
}

/**
 * 解析AI返回的JSON响应
 */
function parseAIResponse(response: string): {
  title: string;
  description: string;
  keywords: string;
  reasoning: string;
  improvements: string[];
} {
  try {
    // 尝试提取JSON部分（可能包含markdown代码块）
    let jsonStr = response.trim();
    
    // 移除markdown代码块标记
    if (jsonStr.startsWith('```')) {
      const lines = jsonStr.split('\n');
      const startIndex = jsonStr.startsWith('```json') ? 1 : 1;
      const endIndex = lines.findIndex((line, idx) => idx > 0 && line.trim() === '```');
      if (endIndex > 0) {
        jsonStr = lines.slice(startIndex, endIndex).join('\n');
      } else {
        jsonStr = lines.slice(startIndex).join('\n');
      }
    }
    
    // 移除可能的JSON前缀/后缀文本
    const jsonMatch = jsonStr.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      jsonStr = jsonMatch[0];
    }
    
    const parsed = JSON.parse(jsonStr);
    
    return {
      title: parsed.title || '',
      description: parsed.description || '',
      keywords: parsed.keywords || '',
      reasoning: parsed.reasoning || '已根据竞品分析优化TDK',
      improvements: Array.isArray(parsed.improvements) ? parsed.improvements : [],
    };
  } catch (error) {
    // 如果解析失败，尝试从文本中提取
    throw new AIProviderError(
      `无法解析AI响应: ${error instanceof Error ? error.message : '未知错误'}`,
      undefined,
      500
    );
  }
}

/**
 * 通义千问Provider
 */
class QwenProvider implements AIProvider {
  async optimize(originalTDK: TDKInfo, competitorAnalysis: CompetitorAnalysis): Promise<{
    title: string;
    description: string;
    keywords: string;
    reasoning: string;
    improvements: string[];
  }> {
    const apiKey = config.ai.qwen.apiKey;
    if (!apiKey) {
      throw new AIProviderError('通义千问API密钥未配置', 'qwen');
    }

    const prompt = buildOptimizationPrompt(originalTDK, competitorAnalysis);

    try {
      const response = await aiHttpClient.post(
        'https://dashscope.aliyuncs.com/api/v1/services/aigc/text-generation/generation',
        {
          model: 'qwen-turbo',
          input: {
            messages: [
              {
                role: 'user',
                content: prompt,
              },
            ],
          },
          parameters: {
            temperature: 0.7,
            max_tokens: 2000,
          },
        },
        {
          headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          timeout: 30000,
        }
      );

      const content = response.data.output?.choices?.[0]?.message?.content || response.data.output?.text || '';
      if (!content) {
        throw new AIProviderError('AI返回内容为空', 'qwen');
      }

      return parseAIResponse(content);
    } catch (error: any) {
      throw new AIProviderError(
        `通义千问API调用失败: ${error.message}`,
        'qwen',
        error.response?.status
      );
    }
  }
}

/**
 * 文心一言Provider（使用HTTP API）
 */
class BaiduProvider implements AIProvider {
  private async getAccessToken(): Promise<string> {
    const apiKey = config.ai.baidu.apiKey;
    const secretKey = config.ai.baidu.secretKey;

    if (!apiKey || !secretKey) {
      throw new AIProviderError('文心一言API密钥未配置', 'baidu');
    }

    try {
      const response = await aiHttpClient.post(
        `https://aip.baidubce.com/oauth/2.0/token?grant_type=client_credentials&client_id=${apiKey}&client_secret=${secretKey}`,
        {},
        {
          headers: {
            'Content-Type': 'application/json',
          },
          timeout: 10000,
        }
      );

      return response.data.access_token;
    } catch (error: any) {
      throw new AIProviderError(
        `获取文心一言访问令牌失败: ${error.message}`,
        'baidu',
        error.response?.status
      );
    }
  }

  async optimize(originalTDK: TDKInfo, competitorAnalysis: CompetitorAnalysis): Promise<{
    title: string;
    description: string;
    keywords: string;
    reasoning: string;
    improvements: string[];
  }> {
    const accessToken = await this.getAccessToken();
    const prompt = buildOptimizationPrompt(originalTDK, competitorAnalysis);

    try {
      const response = await aiHttpClient.post(
        `https://aip.baidubce.com/rpc/2.0/ai_custom/v1/wenxinworkshop/chat/eb-instant?access_token=${accessToken}`,
        {
          messages: [
            {
              role: 'user',
              content: prompt,
            },
          ],
          temperature: 0.7,
          max_output_tokens: 2000,
        },
        {
          headers: {
            'Content-Type': 'application/json',
          },
          timeout: 30000,
        }
      );

      const content = response.data.result || '';
      if (!content) {
        throw new AIProviderError('AI返回内容为空', 'baidu');
      }

      return parseAIResponse(content);
    } catch (error: any) {
      throw new AIProviderError(
        `文心一言API调用失败: ${error.message}`,
        'baidu',
        error.response?.status
      );
    }
  }
}

/**
 * 智谱AI Provider
 */
class ZhipuProvider implements AIProvider {
  async optimize(originalTDK: TDKInfo, competitorAnalysis: CompetitorAnalysis): Promise<{
    title: string;
    description: string;
    keywords: string;
    reasoning: string;
    improvements: string[];
  }> {
    const apiKey = config.ai.zhipu.apiKey;
    if (!apiKey) {
      throw new AIProviderError('智谱AI API密钥未配置', 'zhipu');
    }

    const prompt = buildOptimizationPrompt(originalTDK, competitorAnalysis);

    try {
      const response = await aiHttpClient.post(
        'https://open.bigmodel.cn/api/paas/v4/chat/completions',
        {
          model: 'glm-4',
          messages: [
            {
              role: 'user',
              content: prompt,
            },
          ],
          temperature: 0.7,
          max_tokens: 2000,
        },
        {
          headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          timeout: 30000,
        }
      );

      const content = response.data.choices?.[0]?.message?.content || '';
      if (!content) {
        throw new AIProviderError('AI返回内容为空', 'zhipu');
      }

      return parseAIResponse(content);
    } catch (error: any) {
      throw new AIProviderError(
        `智谱AI API调用失败: ${error.message}`,
        'zhipu',
        error.response?.status
      );
    }
  }
}

/**
 * Moonshot AI Provider（兼容OpenAI接口）
 */
class MoonshotProvider implements AIProvider {
  async optimize(originalTDK: TDKInfo, competitorAnalysis: CompetitorAnalysis): Promise<{
    title: string;
    description: string;
    keywords: string;
    reasoning: string;
    improvements: string[];
  }> {
    const apiKey = config.ai.moonshot.apiKey;
    if (!apiKey) {
      throw new AIProviderError('Moonshot AI API密钥未配置', 'moonshot');
    }

    const prompt = buildOptimizationPrompt(originalTDK, competitorAnalysis);
    const baseUrl = config.ai.moonshot.baseUrl;

    try {
      const response = await aiHttpClient.post(
        `${baseUrl}/chat/completions`,
        {
          model: 'moonshot-v1-8k',
          messages: [
            {
              role: 'user',
              content: prompt,
            },
          ],
          temperature: 0.7,
          max_tokens: 2000,
        },
        {
          headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
          },
          timeout: 30000,
        }
      );

      const content = response.data.choices?.[0]?.message?.content || '';
      if (!content) {
        throw new AIProviderError('AI返回内容为空', 'moonshot');
      }

      return parseAIResponse(content);
    } catch (error: any) {
      throw new AIProviderError(
        `Moonshot AI API调用失败: ${error.message}`,
        'moonshot',
        error.response?.status
      );
    }
  }
}

/**
 * OpenRouter Provider
 */
class OpenRouterProvider implements AIProvider {
  async optimize(originalTDK: TDKInfo, competitorAnalysis: CompetitorAnalysis): Promise<{
    title: string;
    description: string;
    keywords: string;
    reasoning: string;
    improvements: string[];
  }> {
    const apiKey = config.ai.openrouter.apiKey;
    if (!apiKey) {
      throw new AIProviderError('OpenRouter API密钥未配置', 'openrouter');
    }

    const prompt = buildOptimizationPrompt(originalTDK, competitorAnalysis);

    try {
      const response = await aiHttpClient.post(
        'https://openrouter.ai/api/v1/chat/completions',
        {
          model: 'openai/gpt-3.5-turbo',
          messages: [
            {
              role: 'user',
              content: prompt,
            },
          ],
          temperature: 0.7,
          max_tokens: 2000,
        },
        {
          headers: {
            'Authorization': `Bearer ${apiKey}`,
            'Content-Type': 'application/json',
            'HTTP-Referer': 'https://github.com',
            'X-Title': 'SEO TDK Optimizer',
          },
          timeout: 30000,
        }
      );

      const content = response.data.choices?.[0]?.message?.content || '';
      if (!content) {
        throw new AIProviderError('AI返回内容为空', 'openrouter');
      }

      return parseAIResponse(content);
    } catch (error: any) {
      throw new AIProviderError(
        `OpenRouter API调用失败: ${error.message}`,
        'openrouter',
        error.response?.status
      );
    }
  }
}

/**
 * 获取AI Provider
 */
export function getAIProvider(model?: 'qwen' | 'baidu' | 'zhipu' | 'moonshot' | 'openrouter'): AIProvider {
  const modelName = model || config.ai.defaultModel;

  switch (modelName) {
    case 'qwen':
      return new QwenProvider();
    case 'baidu':
      return new BaiduProvider();
    case 'zhipu':
      return new ZhipuProvider();
    case 'moonshot':
      return new MoonshotProvider();
    case 'openrouter':
      return new OpenRouterProvider();
    default:
      throw new AIProviderError(`不支持的AI模型: ${modelName}`, modelName);
  }
}

/**
 * 优化TDK（便捷函数）
 */
export async function optimizeTDK(
  originalTDK: TDKInfo,
  competitorAnalysis: CompetitorAnalysis,
  model?: 'qwen' | 'baidu' | 'zhipu' | 'moonshot' | 'openrouter'
): Promise<{
  title: string;
  description: string;
  keywords: string;
  reasoning: string;
  improvements: string[];
}> {
  const provider = getAIProvider(model);
  return provider.optimize(originalTDK, competitorAnalysis);
}
