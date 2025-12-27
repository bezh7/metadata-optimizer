import { Page } from 'playwright';
import { SELECTORS, TIMEOUTS } from '../config';
import { DetectionResult } from '../types';

/**
 * Detect if a tool was invoked by checking for any iframe
 * Also attempts to extract the tool name (best effort)
 */
export async function detectToolInvocation(page: Page): Promise<DetectionResult> {
  // Wait a moment for any iframe to appear
  await page.waitForTimeout(TIMEOUTS.TOOL_DETECTION);

  // Check for ANY iframe - presence indicates tool was invoked
  const iframe = await page.$(SELECTORS.TOOL_IFRAME);

  if (!iframe) {
    return {
      invoked: false,
      tool_name: null,
    };
  }

  // Tool was invoked - try to extract the tool name (best effort)
  let tool_name: string | null = null;

  try {
    // Look for the tool name in the dropdown/card
    const toolNameElement = await page.$(SELECTORS.TOOL_NAME);
    
    if (toolNameElement) {
      const text = await toolNameElement.textContent();
      if (text) {
        tool_name = text.trim();
      }
    }
  } catch (error) {
    // Silently fail - tool name extraction is optional
    // We can get this data from the backend if needed
  }

  // If first attempt failed, try alternative approaches
  if (!tool_name) {
    try {
      // Try to find tool name in any element with similar styling
      const elements = await page.$$('div.text-sm');
      
      for (const el of elements) {
        const text = await el.textContent();
        if (text && text.includes('.')) {
          // Tool names typically have a dot (e.g., "meditation.recommend")
          tool_name = text.trim();
          break;
        }
      }
    } catch {
      // Silently fail
    }
  }

  return {
    invoked: true,
    tool_name,
  };
}

/**
 * Quick check if an iframe exists (without waiting)
 */
export async function hasIframe(page: Page): Promise<boolean> {
  const iframe = await page.$(SELECTORS.TOOL_IFRAME);
  return !!iframe;
}
