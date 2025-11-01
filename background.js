import { summarizeText } from './summarizer.js';
import { fetchAndInjectContent } from './content_fetcher.js';
// Minimal background service worker for Smart Tab
console.log('Smart Tab background service worker loaded');

/**
 * A wrapper for chrome.runtime.sendMessage that ignores the error
 * when the receiving end does not exist (i.e., the side panel is closed).
 * @param {*} message The message to send.
 */
function sendMessage(message) {
  chrome.runtime.sendMessage(message).catch(error => {
    console.log('sendMessage error:', error);
    if (error.message.includes('Receiving end does not exist')) {
      // This is expected if the side panel is not open, so we can ignore it.
    } else {
      // For other errors, log them.
      console.error('Error sending message:', error);
    }
  });
}

// Utility: open the side panel if chrome.sidePanel API exists; otherwise open the sidepanel page in a new tab
async function openSidePanel(tab) {
  try {
    console.log('openSidePanel', tab && tab.id ? `from tab ${tab.id}` : 'no tab');
    if (chrome.sidePanel && typeof chrome.sidePanel.open === 'function') {
      // Preferred: ask Chrome to open the extension side panel
      // When available, pass the path to the side panel page
      chrome.sidePanel.open({tabId: tab.id});
      return;
    }
  } catch (e) {
    // ignore and fallback
    console.warn('chrome.sidePanel.open unavailable, falling back to tab:', e);
  }

  // Fallback: open the sidepanel page as a normal tab
  try {
    const url = chrome.runtime.getURL('sidepanel.html');
    await chrome.tabs.create({ url });
    console.log('Opened side panel fallback as a new tab:', url);
  } catch (e) {
    console.error('Failed to open fallback sidepanel tab:', e);
  }
}

// Open side panel when the extension action is clicked
chrome.action.onClicked.addListener(async (tab) => {
  openSidePanel(tab);
});

// Listen for tab events and notify the side panel to perform specific updates
chrome.tabs.onCreated.addListener(async (tab) => {
  sendMessage({ type: 'tab-created', tab });
  // Trigger summarization for the new tab
  if (tab.url && (tab.url.startsWith('http://') || tab.url.startsWith('https://'))) {
    await summarizeTab(tab.id);
  }
});

chrome.tabs.onRemoved.addListener((tabId, removeInfo) => {
  sendMessage({ type: 'tab-removed', tabId });
});

chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  // Only send update if something relevant changed
  if (changeInfo.status == 'complete' && changeInfo.title && changeInfo.favIconUrl) {
    sendMessage({ type: 'tab-updated', tabId, changeInfo, tab });
  }

  if (tab.url && (tab.url.startsWith('http://') || tab.url.startsWith('https://'))) {
    await summarizeTab(tab.id);
  }
});

// Listen for visited URLs and add them to a persistent list
chrome.history.onVisited.addListener(async (historyItem) => {
  const { visitedUrls = [] } = await chrome.storage.local.get('visitedUrls');
  
  // Add the new URL if it's not already in the list
  if (historyItem.url && !visitedUrls.includes(historyItem.url)) {
    const updatedUrls = [historyItem.url, ...visitedUrls].slice(0, 1000); // Limit to the last 1000 URLs
    await chrome.storage.local.set({ visitedUrls: updatedUrls });
  }
});

// Also expose a runtime message handler so other parts of the extension can request the side panel be opened
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message && message.type === 'open-side-panel') {
    openSidePanel().then(() => sendResponse({ success: true })).catch(err => sendResponse({ success: false, error: String(err) }));
    // indicate we'll respond asynchronously
    return true;
  }
});

/**
 * Injects the content script into the specified tab and returns a summary.
 * @param {number} tabId The ID of the tab to summarize.
 * @returns {Promise<string>} A promise that resolves to the summarized text.
 */
const summarizationQueue = [];
let isProcessing = false;

/**
 * Processes the summarization queue sequentially.
 */
async function processQueue() {
  if (isProcessing || summarizationQueue.length === 0) {
    return;
  }
  isProcessing = true;

  while (summarizationQueue.length > 0) {
    const tabId = summarizationQueue.shift();
    if (!tabId) continue;

    try {
      const content = await fetchAndInjectContent(tabId);
      console.log(`Fetched content for tab ${tabId}, length: ${content.length}`);
      // Store the summary and notify the side panel
      // await chrome.storage.local.set({ [`summary-${tabId}`]: summary });
      sendMessage({ type: 'content-fetched', tabId, content });

    } catch (error) {
      console.error(`Failed to get summary for tab ${tabId}:`, error);
    }
  }

  isProcessing = false;
}

/**
 * Adds a tab to the summarization queue and starts processing if not already running.
 * @param {number} tabId The ID of the tab to add to the queue.
 */
async function summarizeTab(tabId) {
  console.log(`Adding tab ${tabId} to summarization queue.`);
  if (!summarizationQueue.includes(tabId)) {
    summarizationQueue.push(tabId);
    processQueue();
  }
}
