#!/usr/bin/env node

/**
 * CLI主程序
 * 使用commander构建命令行接口
 */

import { Command } from 'commander';
import { optimize, analyze } from './core/optimizer';
import { batchOptimize } from './core/batchOptimizer';
import { readUrlsFromFile, validateUrls } from './utils/fileReader';
import { config, configValidation } from './utils/config';
import * as fs from 'fs';
import * as path from 'path';

const program = new Command();

program
  .name('seo-tdk-optimizer')
  .description('SEO TDK优化工具 - 自动发现竞品并使用AI优化TDK')
  .version('0.1.0');

// 优化命令
program
  .command('optimize')
  .description('优化指定URL的TDK')
  .requiredOption('-u, --url <url>', '目标URL')
  .option('-r, --region <region>', '搜索地域（如：hk, cn, us）', 'hk')
  .option('-l, --language <language>', '搜索语言（如：zh-HK, zh-CN, en）', 'zh-HK')
  .option('-m, --max-competitors <number>', '最大竞品数量', '10')
  .option('-a, --ai-model <model>', 'AI模型（qwen|baidu|zhipu|moonshot|openrouter）')
  .option('-e, --exclude-domains <domains>', '排除的域名（逗号分隔）')
  .option('-p, --exclude-paths <paths>', '排除的路径模式（逗号分隔）')
  .option('-o, --output <file>', '输出结果到文件（JSON格式）')
  .option('--headless', '使用无头模式（不显示浏览器窗口，默认开启）', true)
  .action(async (options) => {
    // 检查配置
    if (!configValidation.valid) {
      console.error('❌ 配置验证失败:');
      configValidation.errors.forEach((error) => {
        console.error(`  - ${error}`);
      });
      console.error('\n请检查.env文件中的配置。');
      process.exit(1);
    }

    console.log('🚀 开始优化TDK...\n');

    try {
      const request = {
        url: options.url,
        region: options.region,
        language: options.language,
        maxCompetitors: parseInt(options.maxCompetitors, 10),
        aiModel: options.aiModel as any,
        excludeDomains: options.excludeDomains
          ? options.excludeDomains.split(',').map((d: string) => d.trim())
          : undefined,
        excludePaths: options.excludePaths
          ? options.excludePaths.split(',').map((p: string) => p.trim())
          : undefined,
        headless: options.headless ?? true, // 默认true（无头模式）
      };

      const result = await optimize(request);

      if (result.success && result.data) {
        console.log('✅ 优化完成！\n');

        // 显示原始TDK
        console.log('📄 原始TDK:');
        console.log(`  Title: ${result.data.original.title}`);
        console.log(`  Description: ${result.data.original.description}`);
        console.log(`  Keywords: ${result.data.original.keywords || '无'}`);
        console.log('');

        // 显示竞品分析
        console.log('📊 竞品分析:');
        console.log(`  找到竞品: ${result.data.competitors.totalCount} 个`);
        console.log(`  成功分析: ${result.data.competitors.analyzedCount} 个`);
        console.log(`  共同关键词: ${result.data.competitors.commonKeywords.join(', ') || '无'}`);
        console.log(`  平均Title长度: ${result.data.competitors.averageTitleLength} 字符`);
        console.log(`  平均Description长度: ${result.data.competitors.averageDescriptionLength} 字符`);
        console.log('');

        // 显示优化结果
        console.log('✨ 优化后的TDK:');
        console.log(`  Title: ${result.data.optimization.optimized.title}`);
        console.log(`  Description: ${result.data.optimization.optimized.description}`);
        console.log(`  Keywords: ${result.data.optimization.optimized.keywords}`);
        console.log('');

        // 显示优化理由
        console.log('💡 优化理由:');
        console.log(`  ${result.data.optimization.reasoning}`);
        console.log('');

        // 显示改进点
        if (result.data.optimization.improvements.length > 0) {
          console.log('📝 改进点:');
          result.data.optimization.improvements.forEach((improvement, index) => {
            console.log(`  ${index + 1}. ${improvement}`);
          });
          console.log('');
        }

        // 保存到文件
        if (options.output) {
          const outputPath = path.resolve(options.output);
          fs.writeFileSync(
            outputPath,
            JSON.stringify(result.data, null, 2),
            'utf-8'
          );
          console.log(`💾 结果已保存到: ${outputPath}\n`);
        }
      } else {
        console.error('❌ 优化失败:');
        console.error(`  ${result.error || result.message}`);
        process.exit(1);
      }
    } catch (error) {
      console.error('❌ 发生错误:');
      console.error(`  ${error instanceof Error ? error.message : error}`);
      process.exit(1);
    }
  });

// 分析命令（不进行AI优化）
program
  .command('analyze')
  .description('分析指定URL的TDK和竞品（不进行AI优化）')
  .requiredOption('-u, --url <url>', '目标URL')
  .option('-r, --region <region>', '搜索地域（如：hk, cn, us）', 'hk')
  .option('-l, --language <language>', '搜索语言（如：zh-HK, zh-CN, en）', 'zh-HK')
  .option('-m, --max-competitors <number>', '最大竞品数量', '10')
  .option('-e, --exclude-domains <domains>', '排除的域名（逗号分隔）')
  .option('-p, --exclude-paths <paths>', '排除的路径模式（逗号分隔）')
  .option('-o, --output <file>', '输出结果到文件（JSON格式）')
  .option('--headless', '使用无头模式（不显示浏览器窗口，默认开启）', true)
  .action(async (options) => {
    console.log('🔍 开始分析TDK和竞品...\n');

    try {
      const result = await analyze(options.url, {
        region: options.region,
        language: options.language,
        maxCompetitors: parseInt(options.maxCompetitors, 10),
        excludeDomains: options.excludeDomains
          ? options.excludeDomains.split(',').map((d: string) => d.trim())
          : undefined,
        excludePaths: options.excludePaths
          ? options.excludePaths.split(',').map((p: string) => p.trim())
          : undefined,
        headless: options.headless ?? true, // 默认true（无头模式）
      });

      console.log('✅ 分析完成！\n');

      // 显示原始TDK
      console.log('📄 原始TDK:');
      console.log(`  Title: ${result.original.title}`);
      console.log(`  Description: ${result.original.description}`);
      console.log(`  Keywords: ${result.original.keywords || '无'}`);
      console.log('');

      // 显示竞品分析
      console.log('📊 竞品分析:');
      console.log(`  找到竞品: ${result.competitors.totalCount} 个`);
      console.log(`  成功分析: ${result.competitors.analyzedCount} 个`);
      console.log(`  共同关键词: ${result.competitors.commonKeywords.join(', ') || '无'}`);
      console.log(`  平均Title长度: ${result.competitors.averageTitleLength} 字符`);
      console.log(`  平均Description长度: ${result.competitors.averageDescriptionLength} 字符`);
      console.log('');

      // 显示对比分析
      console.log('📈 对比分析:');
      console.log(`  Title长度: ${result.comparison.titleComparison.originalLength} vs ${result.comparison.titleComparison.averageCompetitorLength}`);
      if (result.comparison.titleComparison.suggestion) {
        console.log(`  建议: ${result.comparison.titleComparison.suggestion}`);
      }
      console.log(`  Description长度: ${result.comparison.descriptionComparison.originalLength} vs ${result.comparison.descriptionComparison.averageCompetitorLength}`);
      if (result.comparison.descriptionComparison.suggestion) {
        console.log(`  建议: ${result.comparison.descriptionComparison.suggestion}`);
      }
      console.log(`  缺失关键词: ${result.comparison.keywordComparison.missingKeywords.join(', ') || '无'}`);
      console.log('');

      // 保存到文件
      if (options.output) {
        const outputPath = path.resolve(options.output);
        fs.writeFileSync(
          outputPath,
          JSON.stringify(result, null, 2),
          'utf-8'
        );
        console.log(`💾 结果已保存到: ${outputPath}\n`);
      }
    } catch (error) {
      console.error('❌ 分析失败:');
      console.error(`  ${error instanceof Error ? error.message : error}`);
      process.exit(1);
    }
  });

// 批量优化命令
program
  .command('batch-optimize')
  .description('批量优化多个URL的TDK（从文件读取URL列表）')
  .requiredOption('-f, --file <file>', 'URL列表文件路径（支持TXT、JSON、CSV格式）')
  .option('-r, --region <region>', '搜索地域（如：hk, cn, us）', 'hk')
  .option('-l, --language <language>', '搜索语言（如：zh-HK, zh-CN, en）', 'zh-HK')
  .option('-m, --max-competitors <number>', '最大竞品数量', '10')
  .option('-a, --ai-model <model>', 'AI模型（qwen|baidu|zhipu|moonshot|openrouter）')
  .option('-c, --concurrent <number>', '并发数（默认：3，建议不超过5）', '3')
  .option('-e, --exclude-domains <domains>', '排除的域名（逗号分隔）')
  .option('-p, --exclude-paths <paths>', '排除的路径模式（逗号分隔）')
  .option('-o, --output <file>', '输出结果到文件（JSON格式）')
  .option('--headless', '使用无头模式（不显示浏览器窗口，默认开启）', true)
  .action(async (options) => {
    // 检查配置
    if (!configValidation.valid) {
      console.error('❌ 配置验证失败:');
      configValidation.errors.forEach((error) => {
        console.error(`  - ${error}`);
      });
      console.error('\n请检查.env文件中的配置。');
      process.exit(1);
    }

    console.log('🚀 开始批量优化TDK...\n');

    try {
      // 读取URL列表
      console.log(`📂 正在读取URL列表: ${options.file}`);
      const urls = readUrlsFromFile(options.file);
      console.log(`✅ 找到 ${urls.length} 个URL\n`);

      // 验证URL
      const { valid, invalid } = validateUrls(urls);
      if (invalid.length > 0) {
        console.warn(`⚠️  发现 ${invalid.length} 个无效URL，将跳过:`);
        invalid.forEach((url) => console.warn(`  - ${url}`));
        console.log('');
      }

      if (valid.length === 0) {
        console.error('❌ 没有有效的URL可以处理');
        process.exit(1);
      }

      console.log(`📋 将处理 ${valid.length} 个有效URL\n`);

      // 构建批量优化请求
      const request = {
        urls: valid,
        region: options.region,
        language: options.language,
        maxCompetitors: parseInt(options.maxCompetitors, 10),
        aiModel: options.aiModel as any,
        concurrent: parseInt(options.concurrent, 10),
        excludeDomains: options.excludeDomains
          ? options.excludeDomains.split(',').map((d: string) => d.trim())
          : undefined,
        excludePaths: options.excludePaths
          ? options.excludePaths.split(',').map((p: string) => p.trim())
          : undefined,
        headless: options.headless ?? true,
      };

      // 进度回调
      let lastProgressTime = Date.now();
      const onProgress = (progress: any) => {
        const now = Date.now();
        // 每500ms更新一次进度，避免输出过于频繁
        if (now - lastProgressTime > 500) {
          const percentage = Math.round((progress.current / progress.total) * 100);
          process.stdout.write(
            `\r📊 进度: ${progress.current}/${progress.total} (${percentage}%) | 成功: ${progress.success} | 失败: ${progress.failed}${progress.currentUrl ? ` | 当前: ${progress.currentUrl.substring(0, 50)}...` : ''}`
          );
          lastProgressTime = now;
        }
      };

      // 执行批量优化
      const result = await batchOptimize(request, onProgress);

      // 清空进度行
      process.stdout.write('\r' + ' '.repeat(100) + '\r');

      console.log('\n✅ 批量优化完成！\n');

      // 显示统计信息
      console.log('📊 统计信息:');
      console.log(`  总数: ${result.total}`);
      console.log(`  成功: ${result.success}`);
      console.log(`  失败: ${result.failed}`);
      console.log(`  成功率: ${(result.statistics.successRate * 100).toFixed(1)}%`);
      console.log(`  总耗时: ${(result.duration / 1000).toFixed(2)}秒`);
      console.log(`  平均耗时: ${(result.statistics.averageTime / 1000).toFixed(2)}秒/URL`);
      console.log('');

      // 显示失败的任务
      const failedResults = result.results.filter((r) => !r.success);
      if (failedResults.length > 0) {
        console.log('❌ 失败的任务:');
        failedResults.forEach((r) => {
          console.log(`  - ${r.url}`);
          console.log(`    错误: ${r.error || '未知错误'}`);
        });
        console.log('');
      }

      // 保存到文件
      if (options.output) {
        const outputPath = path.resolve(options.output);
        fs.writeFileSync(
          outputPath,
          JSON.stringify(result, null, 2),
          'utf-8'
        );
        console.log(`💾 结果已保存到: ${outputPath}\n`);
      }
    } catch (error) {
      console.error('\n❌ 批量优化失败:');
      console.error(`  ${error instanceof Error ? error.message : error}`);
      process.exit(1);
    }
  });

// 解析命令行参数
program.parse();
