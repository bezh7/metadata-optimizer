import { Page } from 'playwright';
import { SELECTORS, URLS, TIMEOUTS } from '../config';

/**
 * Navigate to ChatGPT and start a new conversation
 */
export async function startNewConversation(page: Page): Promise<void> {
  await page.goto(URLS.CHATGPT, { 
    waitUntil: 'domcontentloaded',
    timeout: TIMEOUTS.PAGE_LOAD 
  });

  // Wait for the prompt input to be available
  await page.waitForSelector(SELECTORS.PROMPT_INPUT, { 
    timeout: TIMEOUTS.PAGE_LOAD 
  });

  // Small delay to ensure page is fully interactive
  await page.waitForTimeout(1000);
}

/**
 * Send a prompt to ChatGPT
 */
export async function sendPrompt(page: Page, text: string): Promise<void> {
  // Find the prompt input (ProseMirror contenteditable div)
  const input = await page.$(SELECTORS.PROMPT_INPUT);
  
  if (!input) {
    throw new Error('Could not find prompt input field');
  }

  // Click to focus
  await input.click();

  // Type the prompt
  await page.keyboard.type(text, { delay: 10 });

  // Small delay before sending
  await page.waitForTimeout(200);

  // Press Enter to send
  await page.keyboard.press('Enter');
}

/**
 * Wait for ChatGPT to complete its response
 * Detects completion by watching for the stop button to appear then disappear
 */
export async function waitForResponse(page: Page): Promise<void> {
  // First, wait for the stop button to appear (response has started)
  try {
    await page.waitForSelector(SELECTORS.STOP_BUTTON, { 
      timeout: TIMEOUTS.RESPONSE_START,
      state: 'visible'
    });
  } catch (error) {
    // Stop button might not appear for very fast responses
    // Check if voice button is already visible (response completed quickly)
    const voiceButton = await page.$(SELECTORS.VOICE_BUTTON);
    if (voiceButton) {
      return; // Response already complete
    }
    
    // Wait a bit more and check again
    await page.waitForTimeout(2000);
    const voiceButtonRetry = await page.$(SELECTORS.VOICE_BUTTON);
    if (voiceButtonRetry) {
      return;
    }
    
    throw new Error('Response did not start within timeout');
  }

  // Now wait for the stop button to disappear (response complete)
  await page.waitForSelector(SELECTORS.STOP_BUTTON, {
    timeout: TIMEOUTS.RESPONSE_COMPLETE,
    state: 'detached'
  });

  // Additional wait for any animations/final rendering
  await page.waitForTimeout(500);
}

/**
 * Check if we're on the ChatGPT page and authenticated
 */
export async function isAuthenticated(page: Page): Promise<boolean> {
  try {
    await page.goto(URLS.CHATGPT, { 
      waitUntil: 'domcontentloaded',
      timeout: TIMEOUTS.PAGE_LOAD 
    });

    // Try to find the prompt input - if present, we're logged in
    const input = await page.waitForSelector(SELECTORS.PROMPT_INPUT, { 
      timeout: 10000 
    });

    return !!input;
  } catch {
    return false;
  }
}

/**
 * Get the last assistant response text from the conversation
 */
export async function getLastAssistantResponse(page: Page): Promise<string> {
  // ChatGPT renders responses in article elements or divs with specific data attributes
  // Get all assistant message containers
  const assistantMessages = await page.$$('[data-message-author-role="assistant"]');
  
  if (assistantMessages.length === 0) {
    throw new Error('No assistant messages found');
  }

  // Get the last message
  const lastMessage = assistantMessages[assistantMessages.length - 1];
  
  // Extract text content
  const textContent = await lastMessage.textContent();
  
  if (!textContent) {
    throw new Error('Could not extract text from assistant message');
  }

  return textContent.trim();
}

/**
 * Wait for user to manually log in
 * Used during the auth command
 */
export async function waitForManualLogin(page: Page): Promise<void> {
  console.log('\nWaiting for you to log in to ChatGPT...');
  console.log('Press Enter in this terminal once you are logged in.\n');

  // Navigate to ChatGPT
  await page.goto(URLS.CHATGPT, { 
    waitUntil: 'domcontentloaded',
    timeout: TIMEOUTS.PAGE_LOAD 
  });

  // Wait for the prompt input to appear (indicates successful login)
  // With a very long timeout since user is logging in manually
  await page.waitForSelector(SELECTORS.PROMPT_INPUT, { 
    timeout: 300000 // 5 minutes
  });

  console.log('Login detected! Session saved.');
}
