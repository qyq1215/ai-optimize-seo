/**
 * 配置管理模块
 * 负责加载和合并环境变量配置
 */

import * as dotenv from 'dotenv';
import { DefaultConfig, defaultConfig } from '../config/default';

// 加载环境变量
dotenv.config();

export interface AppConfig extends DefaultConfig {}

/**
 * 从环境变量加载配置
 */
function loadConfigFromEnv(): Partial<AppConfig> {
  const config: Partial<AppConfig> = {
    ai: {
      defaultModel: (process.env.DEFAULT_AI_MODEL as any) || defaultConfig.ai.defaultModel,
      qwen: {
        apiKey: process.env.DASHSCOPE_API_KEY,
      },
      baidu: {
        apiKey: process.env.BAIDU_API_KEY,
        secretKey: process.env.BAIDU_SECRET_KEY,
      },
      zhipu: {
        apiKey: process.env.ZHIPU_API_KEY,
      },
      moonshot: {
        apiKey: process.env.MOONSHOT_API_KEY,
        baseUrl: process.env.MOONSHOT_BASE_URL || defaultConfig.ai.moonshot.baseUrl,
      },
      openrouter: {
        apiKey: process.env.OPENROUTER_API_KEY,
      },
    },
    server: {
      port: parseInt(process.env.PORT || '8000', 10),
      env: (process.env.NODE_ENV as any) || 'development',
    },
    scraper: {
      maxConcurrentRequests: parseInt(process.env.MAX_CONCURRENT_REQUESTS || '5', 10),
      requestDelayMin: parseInt(process.env.REQUEST_DELAY_MIN || '2000', 10),
      requestDelayMax: parseInt(process.env.REQUEST_DELAY_MAX || '5000', 10),
      timeout: 30000,
      userAgents: defaultConfig.scraper.userAgents,
    },
    googleSearch: {
      region: process.env.GOOGLE_SEARCH_REGION || 'hk',
      language: process.env.GOOGLE_SEARCH_LANGUAGE || 'zh-HK',
      maxResults: 10,
      useSystemChrome: process.env.USE_SYSTEM_CHROME === 'true',
      chromePath: process.env.CHROME_PATH || undefined,
      proxyUrl: process.env.PROXY_URL || undefined,
    },
    competitorFilter: {
      excludePaths: defaultConfig.competitorFilter.excludePaths,
      excludeDomains: defaultConfig.competitorFilter.excludeDomains,
    },
  };

  // 加载Redis配置（如果提供）
  if (process.env.REDIS_HOST) {
    config.redis = {
      host: process.env.REDIS_HOST,
      port: parseInt(process.env.REDIS_PORT || '6379', 10),
      password: process.env.REDIS_PASSWORD,
    };
  }

  return config;
}

/**
 * 深度合并配置对象
 */
function deepMerge<T extends Record<string, any>>(target: T, source: Partial<T>): T {
  const output = { ...target };
  
  if (isObject(target) && isObject(source)) {
    Object.keys(source).forEach((key) => {
      const sourceValue = source[key as keyof T];
      const targetValue = target[key as keyof T];
      
      if (isObject(sourceValue) && isObject(targetValue)) {
        (output as any)[key] = deepMerge(targetValue, sourceValue as any);
      } else {
        (output as any)[key] = sourceValue !== undefined ? sourceValue : targetValue;
      }
    });
  }
  
  return output;
}

function isObject(item: any): item is Record<string, any> {
  return item && typeof item === 'object' && !Array.isArray(item);
}

/**
 * 合并默认配置和环境变量配置
 */
const envConfig = loadConfigFromEnv();
export const config: AppConfig = deepMerge(defaultConfig, envConfig) as AppConfig;

/**
 * 验证配置是否有效
 */
export function validateConfig(): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  // 检查至少有一个AI模型配置了API密钥
  const aiModels = [
    { name: 'qwen', key: config.ai.qwen.apiKey },
    { name: 'baidu', key: config.ai.baidu.apiKey, secret: config.ai.baidu.secretKey },
    { name: 'zhipu', key: config.ai.zhipu.apiKey },
    { name: 'moonshot', key: config.ai.moonshot.apiKey },
    { name: 'openrouter', key: config.ai.openrouter.apiKey },
  ];

  const hasValidModel = aiModels.some((model) => {
    if (model.name === 'baidu') {
      return !!(model.key && model.secret);
    }
    return !!model.key;
  });

  if (!hasValidModel) {
    errors.push('至少需要配置一个AI模型的API密钥');
  }

  // 检查默认模型是否有配置
  const defaultModel = config.ai.defaultModel;
  if (defaultModel === 'qwen' && !config.ai.qwen.apiKey) {
    errors.push(`默认模型 ${defaultModel} 未配置API密钥`);
  } else if (defaultModel === 'baidu' && (!config.ai.baidu.apiKey || !config.ai.baidu.secretKey)) {
    errors.push(`默认模型 ${defaultModel} 未完整配置API密钥`);
  } else if (defaultModel === 'zhipu' && !config.ai.zhipu.apiKey) {
    errors.push(`默认模型 ${defaultModel} 未配置API密钥`);
  } else if (defaultModel === 'moonshot' && !config.ai.moonshot.apiKey) {
    errors.push(`默认模型 ${defaultModel} 未配置API密钥`);
  } else if (defaultModel === 'openrouter' && !config.ai.openrouter.apiKey) {
    errors.push(`默认模型 ${defaultModel} 未配置API密钥`);
  }

  // 检查端口号
  if (config.server.port < 1 || config.server.port > 65535) {
    errors.push('服务器端口号必须在1-65535之间');
  }

  // 检查延迟配置
  if (config.scraper.requestDelayMin >= config.scraper.requestDelayMax) {
    errors.push('请求延迟最小值必须小于最大值');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

// 导出配置验证结果
export const configValidation = validateConfig();
