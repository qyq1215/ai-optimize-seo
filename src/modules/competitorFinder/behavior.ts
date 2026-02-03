/**
 * 人类行为模拟模块
 * 模拟人类在浏览器中的行为，降低被检测风险
 */

import { Page } from 'puppeteer';

/**
 * 模拟人类鼠标移动
 */
export async function simulateMouseMovement(page: Page): Promise<void> {
  try {
    // 获取页面尺寸
    const viewport = page.viewport();
    if (!viewport) return;
    
    const width = viewport.width || 1920;
    const height = viewport.height || 1080;
    
    // 生成随机的鼠标移动路径（贝塞尔曲线风格）
    const steps = Math.floor(Math.random() * 5) + 3; // 3-7步
    let currentX = Math.random() * width;
    let currentY = Math.random() * height;
    
    for (let i = 0; i < steps; i++) {
      const targetX = Math.random() * width;
      const targetY = Math.random() * height;
      
      // 使用缓动函数，使移动更自然
      const moveSteps = Math.floor(Math.random() * 10) + 5; // 5-14步
      for (let j = 0; j <= moveSteps; j++) {
        const progress = j / moveSteps;
        // 使用缓动函数（ease-in-out）
        const eased = progress < 0.5 
          ? 2 * progress * progress 
          : 1 - Math.pow(-2 * progress + 2, 2) / 2;
        
        const x = currentX + (targetX - currentX) * eased;
        const y = currentY + (targetY - currentY) * eased;
        
        await page.mouse.move(x, y, { steps: 1 });
        await page.waitForTimeout(Math.random() * 20 + 10); // 10-30ms延迟
      }
      
      currentX = targetX;
      currentY = targetY;
    }
  } catch (error) {
    // 忽略鼠标移动错误，不影响主流程
  }
}

/**
 * 模拟人类滚动行为
 */
export async function simulateScrolling(page: Page): Promise<void> {
  try {
    const viewport = page.viewport();
    if (!viewport) return;
    
    const scrollSteps = Math.floor(Math.random() * 3) + 2; // 2-4次滚动
    
    for (let i = 0; i < scrollSteps; i++) {
      // 随机滚动距离（向下或向上）
      const scrollAmount = (Math.random() * 500 + 200) * (Math.random() > 0.5 ? 1 : -1);
      
      // 平滑滚动
      await page.evaluate((amount) => {
        window.scrollBy({
          top: amount,
          behavior: 'smooth'
        });
      }, scrollAmount);
      
      // 等待滚动完成
      await page.waitForTimeout(Math.random() * 500 + 300); // 300-800ms
      
      // 偶尔暂停，模拟阅读
      if (Math.random() > 0.6) {
        await page.waitForTimeout(Math.random() * 1000 + 500); // 500-1500ms
      }
    }
  } catch (error) {
    // 忽略滚动错误
  }
}

/**
 * 生成更随机的延迟（模拟人类思考时间）
 */
export function getHumanLikeDelay(baseMin: number = 1000, baseMax: number = 3000): number {
  // 使用正态分布生成更自然的延迟
  // 大部分时间在中间值附近，偶尔有较长延迟
  const mean = (baseMin + baseMax) / 2;
  const stdDev = (baseMax - baseMin) / 4;
  
  // Box-Muller变换生成正态分布随机数
  const u1 = Math.random();
  const u2 = Math.random();
  const z0 = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  const delay = mean + z0 * stdDev;
  
  // 确保在合理范围内
  return Math.max(baseMin, Math.min(baseMax, Math.round(delay)));
}
