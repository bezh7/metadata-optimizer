import { Browser, BrowserContext, Page } from 'playwright';
import { createContextWithSession } from './manager';

interface PooledContext {
  context: BrowserContext;
  page: Page;
  inUse: boolean;
}

/**
 * Pool of browser contexts for parallel execution
 */
export class ContextPool {
  private pool: PooledContext[] = [];
  private browser: Browser;
  private size: number;
  private initialized: boolean = false;

  constructor(browser: Browser, size: number) {
    this.browser = browser;
    this.size = size;
  }

  /**
   * Initialize the pool with browser contexts
   */
  async initialize(): Promise<void> {
    if (this.initialized) {
      return;
    }

    console.log(`Initializing context pool with ${this.size} contexts...`);

    for (let i = 0; i < this.size; i++) {
      const context = await createContextWithSession(this.browser);
      const page = await context.newPage();
      
      this.pool.push({
        context,
        page,
        inUse: false,
      });
    }

    this.initialized = true;
    console.log(`Context pool initialized with ${this.size} contexts`);
  }

  /**
   * Acquire an available context from the pool
   * Returns null if all contexts are in use
   */
  acquire(): { context: BrowserContext; page: Page } | null {
    const available = this.pool.find(item => !item.inUse);
    
    if (!available) {
      return null;
    }

    available.inUse = true;
    return {
      context: available.context,
      page: available.page,
    };
  }

  /**
   * Release a context back to the pool
   */
  release(page: Page): void {
    const item = this.pool.find(p => p.page === page);
    if (item) {
      item.inUse = false;
    }
  }

  /**
   * Wait for an available context
   */
  async waitForAvailable(timeout: number = 60000): Promise<{ context: BrowserContext; page: Page }> {
    const startTime = Date.now();
    
    while (Date.now() - startTime < timeout) {
      const acquired = this.acquire();
      if (acquired) {
        return acquired;
      }
      
      // Wait a bit before checking again
      await new Promise(resolve => setTimeout(resolve, 100));
    }

    throw new Error('Timeout waiting for available browser context');
  }

  /**
   * Get the number of available contexts
   */
  availableCount(): number {
    return this.pool.filter(item => !item.inUse).length;
  }

  /**
   * Get the total pool size
   */
  totalSize(): number {
    return this.pool.length;
  }

  /**
   * Close all contexts and drain the pool
   */
  async drain(): Promise<void> {
    console.log('Draining context pool...');
    
    for (const item of this.pool) {
      await item.page.close();
      await item.context.close();
    }

    this.pool = [];
    this.initialized = false;
    console.log('Context pool drained');
  }
}
