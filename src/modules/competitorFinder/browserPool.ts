/**
 * 浏览器实例复用池
 * 减少每次搜索的浏览器启动时间（约 3-5 秒）
 */

import { Browser } from 'puppeteer';
import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { config } from '../../utils/config';
import { createChromeLaunchOptions, launchBrowserWithRetry } from './browser';
import { GoogleSearchOptions } from './utils';

interface PoolEntry {
  browser: Browser;
  userDataDir: string;
  inUse: boolean;
  idleTimeoutId?: NodeJS.Timeout;
}

interface PoolBucket {
  entries: PoolEntry[];
}

/** 池 key：headless + useSystemChrome，保证相同启动选项复用 */
function getPoolKey(options: GoogleSearchOptions): string {
  const headless = options.headless !== undefined ? options.headless : true;
  const useSystemChrome = config.googleSearch.useSystemChrome ?? false;
  return `${headless}-${useSystemChrome}`;
}

/** 单例池：按 key 分桶，每桶内复用浏览器 */
const buckets = new Map<string, PoolBucket>();

function getPoolConfig() {
  const poolConfig = config.googleSearch.browserPool;
  return {
    poolSize: poolConfig?.poolSize ?? 2,
    idleTimeoutMs: poolConfig?.idleTimeoutMs ?? 300000, // 5 分钟
  };
}

/** 创建新浏览器并加入池 */
async function createAndAddEntry(
  key: string,
  options: GoogleSearchOptions
): Promise<PoolEntry> {
  const userDataDir = path.join(
    os.tmpdir(),
    'puppeteer-pool-' + Date.now() + '-' + Math.random().toString(36).substring(7)
  );
  const launchOptions = createChromeLaunchOptions(options, userDataDir);
  const useSystemChrome = config.googleSearch.useSystemChrome ?? false;
  const browser = await launchBrowserWithRetry(launchOptions, useSystemChrome);
  const entry: PoolEntry = { browser, userDataDir, inUse: true };
  const bucket = buckets.get(key) ?? { entries: [] };
  bucket.entries.push(entry);
  buckets.set(key, bucket);
  return entry;
}

/** 关闭并清理 entry，从池中移除 */
function closeAndRemoveEntry(key: string, entry: PoolEntry): void {
  if (entry.idleTimeoutId) {
    clearTimeout(entry.idleTimeoutId);
    entry.idleTimeoutId = undefined;
  }
  const bucket = buckets.get(key);
  if (bucket) {
    bucket.entries = bucket.entries.filter((e) => e !== entry);
    if (bucket.entries.length === 0) buckets.delete(key);
  }
  entry.browser.close().catch(() => {});
  try {
    if (fs.existsSync(entry.userDataDir)) {
      fs.rmSync(entry.userDataDir, { recursive: true, force: true });
    }
  } catch {
    // 忽略清理错误
  }
}

/** 调度空闲超时：超时后关闭该实例 */
function scheduleIdleClose(
  key: string,
  entry: PoolEntry,
  idleTimeoutMs: number
): void {
  if (entry.idleTimeoutId) clearTimeout(entry.idleTimeoutId);
  entry.idleTimeoutId = setTimeout(() => {
    entry.idleTimeoutId = undefined;
    closeAndRemoveEntry(key, entry);
  }, idleTimeoutMs);
}

export interface AcquiredBrowser {
  browser: Browser;
  release: () => void;
}

/**
 * 从池中获取浏览器（复用或新建），用完后必须调用 release()
 */
export async function acquireBrowser(
  options: GoogleSearchOptions = {}
): Promise<AcquiredBrowser> {
  const key = getPoolKey(options);
  const { poolSize, idleTimeoutMs } = getPoolConfig();
  let bucket = buckets.get(key);
  if (!bucket) {
    bucket = { entries: [] };
    buckets.set(key, bucket);
  }

  // 优先复用空闲且仍连接的实例
  for (const entry of bucket.entries) {
    if (!entry.inUse) {
      try {
        if (entry.browser.connected) {
          entry.inUse = true;
          if (entry.idleTimeoutId) {
            clearTimeout(entry.idleTimeoutId);
            entry.idleTimeoutId = undefined;
          }
          return {
            browser: entry.browser,
            release: () => {
              entry.inUse = false;
              scheduleIdleClose(key, entry, idleTimeoutMs);
            },
          };
        }
      } catch {
        // 已断开，下面会清理
      }
      closeAndRemoveEntry(key, entry);
      break;
    }
  }

  // 检查池是否已满
  const inUseCount = bucket.entries.filter((e) => e.inUse).length;
  const totalAlive = bucket.entries.filter((e) => {
    try {
      return e.browser.connected;
    } catch {
      return false;
    }
  }).length;
  if (totalAlive >= poolSize && inUseCount >= poolSize) {
    // 池满，等待一个释放（简单实现：短暂轮询）
    for (let i = 0; i < 50; i++) {
      await new Promise((r) => setTimeout(r, 200));
      for (const entry of bucket.entries) {
        if (!entry.inUse && entry.browser.connected) {
          entry.inUse = true;
          if (entry.idleTimeoutId) {
            clearTimeout(entry.idleTimeoutId);
            entry.idleTimeoutId = undefined;
          }
          return {
            browser: entry.browser,
            release: () => {
              entry.inUse = false;
              scheduleIdleClose(key, entry, idleTimeoutMs);
            },
          };
        }
      }
    }
  }

  // 移除已断开的 entry 后再检查
  const toRemove = bucket.entries.filter((e) => {
    try {
      return !e.browser.connected;
    } catch {
      return true;
    }
  });
  toRemove.forEach((e) => closeAndRemoveEntry(key, e));
  bucket.entries = bucket.entries.filter((e) => {
    try {
      return e.browser.connected;
    } catch {
      return false;
    }
  });

  if (bucket.entries.filter((e) => e.inUse).length < poolSize) {
    const entry = await createAndAddEntry(key, options);
    return {
      browser: entry.browser,
      release: () => {
        entry.inUse = false;
        scheduleIdleClose(key, entry, idleTimeoutMs);
      },
    };
  }

  // 最后再试一次复用
  for (const entry of bucket.entries) {
    if (!entry.inUse && entry.browser.connected) {
      entry.inUse = true;
      if (entry.idleTimeoutId) {
        clearTimeout(entry.idleTimeoutId);
        entry.idleTimeoutId = undefined;
      }
      return {
        browser: entry.browser,
        release: () => {
          entry.inUse = false;
          scheduleIdleClose(key, entry, idleTimeoutMs);
        },
      };
    }
  }

  const entry = await createAndAddEntry(key, options);
  return {
    browser: entry.browser,
    release: () => {
      entry.inUse = false;
      scheduleIdleClose(key, entry, idleTimeoutMs);
    },
  };
}

/**
 * 关闭池中所有浏览器（用于进程退出或测试）
 */
export async function closeAllBrowsers(): Promise<void> {
  for (const [key, bucket] of buckets.entries()) {
    for (const entry of bucket.entries) {
      closeAndRemoveEntry(key, entry);
    }
  }
  buckets.clear();
}
