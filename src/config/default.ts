/**
 * 默认配置
 */

export interface DefaultConfig {
  // AI模型配置
  ai: {
    defaultModel: 'qwen' | 'baidu' | 'zhipu' | 'moonshot' | 'openrouter';
    qwen: {
      apiKey?: string;
    };
    baidu: {
      apiKey?: string;
      secretKey?: string;
    };
    zhipu: {
      apiKey?: string;
    };
    moonshot: {
      apiKey?: string;
      baseUrl: string;
    };
    openrouter: {
      apiKey?: string;
    };
  };

  // 服务器配置
  server: {
    port: number;
    env: 'development' | 'production' | 'test';
  };

  // Redis配置（可选）
  redis?: {
    host: string;
    port: number;
    password?: string;
  };

  // 爬虫配置
  scraper: {
    maxConcurrentRequests: number;
    requestDelayMin: number;
    requestDelayMax: number;
    timeout: number;
    userAgents: string[];
  };

  // Google搜索配置
  googleSearch: {
    region: string;
    language: string;
    maxResults: number;
    useSystemChrome?: boolean; // 是否使用系统Chrome（默认false，使用Puppeteer下载的Chrome）
    chromePath?: string; // 自定义Chrome路径（如果useSystemChrome为true）
    proxyUrl?: string; // 代理URL（如：http://proxy.example.com:8080 或 socks5://proxy.example.com:1080）
    // 浏览器池配置（复用实例，减少启动时间）
    browserPool?: {
      poolSize: number; // 池大小，默认 2
      idleTimeoutMs: number; // 空闲超时关闭（毫秒），默认 5 分钟
    };
  };

  // 竞品过滤配置
  competitorFilter: {
    excludePaths: string[]; // 排除的路径模式
    excludeDomains: string[]; // 排除的域名
  };
}

export const defaultConfig: DefaultConfig = {
  ai: {
    defaultModel: 'qwen',
    qwen: {},
    baidu: {},
    zhipu: {},
    moonshot: {
      baseUrl: 'https://api.moonshot.cn/v1',
    },
    openrouter: {},
  },

  server: {
    port: 8000,
    env: 'development',
  },

  scraper: {
    maxConcurrentRequests: 5,
    requestDelayMin: 2000,
    requestDelayMax: 5000,
    timeout: 30000,
    userAgents: [
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:121.0) Gecko/20100101 Firefox/121.0',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.1 Safari/605.1.15',
    ],
  },

  googleSearch: {
    region: 'hk',
    language: 'zh-HK',
    maxResults: 10,
    useSystemChrome: false, // 默认使用Puppeteer下载的Chrome
    chromePath: undefined, // 如果useSystemChrome为true，可以指定Chrome路径
    proxyUrl: undefined, // 代理URL（从环境变量PROXY_URL读取）
    browserPool: {
      poolSize: 2,
      idleTimeoutMs: 300000, // 5 分钟空闲后关闭
    },
  },

  competitorFilter: {
    excludePaths: ['/blog/', '/news/', '/wiki/', '/article/', '/post/'],
    excludeDomains: [],
  },
};
