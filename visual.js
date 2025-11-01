import { marked } from './lib/marked.esm.js';
import DOMPurify from './lib/purify.es.js';
import { Readability } from "./lib/Readability.js";  
import { summarizeText, resetSummarizer } from "./summarizer.js";

// visual.js - Fetches and displays Chrome tabs in the side panel's top pane.
(async () => {
  const topPane = document.getElementById('topPane');
  const summaryTypeSelect = document.getElementById('summaryType');
  const summaryLengthSelect = document.getElementById('summaryLength');

  if (!topPane || !summaryTypeSelect || !summaryLengthSelect) {
    console.error('Required elements not found for visual.js');
    return;
  }

  // Load saved summarizer settings and set initial values
  const { summaryType = 'short', summaryLength = 'tldr' } = await chrome.storage.local.get(['summaryType', 'summaryLength']);
  summaryTypeSelect.value = summaryType;
  summaryLengthSelect.value = summaryLength;

  // Save settings and re-initialize the summarizer when they change
  summaryTypeSelect.addEventListener('change', async () => {
    await chrome.storage.local.set({ summaryType: summaryTypeSelect.value });
    await resetSummarizer();
  });
  summaryLengthSelect.addEventListener('change', async () => {
    await chrome.storage.local.set({ summaryLength: summaryLengthSelect.value });
    await resetSummarizer();
  });

  /**
   * Creates a DOM element for a single tab.
   * @param {chrome.tabs.Tab} tab The tab object from the Chrome API.
   * @returns {HTMLLIElement} The list item element for the tab.
   */
  async function createTabItem(tab) {
    const listItem = document.createElement('li');
    listItem.className = 'tab-item';
    listItem.dataset.tabId = tab.id;
    listItem.title = `Click to switch to this tab\n${tab.url}`;

    // Add favicon
    const favIcon = document.createElement('img');
    favIcon.src = tab.favIconUrl || 'icons/icon16.svg'; // Fallback icon
    listItem.appendChild(favIcon);

    const tabTitle = document.createElement('span');
    tabTitle.textContent = tab.title || tab.url;
    listItem.appendChild(tabTitle);

    // Add click event to switch to the tab
    listItem.addEventListener('click', () => {
      chrome.windows.update(tab.windowId, { focused: true });
      chrome.tabs.update(tab.id, { active: true });
    });

    return listItem;
  }

  /**
   * Fetches all tabs and renders them into the top pane.
   */
  async function displayAllTabs() {
    console.log('Displaying all tabs in the side panel');
    // Clear previous content
    topPane.innerHTML = '';
    const tabList = document.createElement('ul');
    tabList.className = 'tab-list';
    topPane.appendChild(tabList);

    try {
      const tabs = await chrome.tabs.query({});
      if (tabs.length === 0) {
        topPane.textContent = 'No open tabs found.';
        return;
      }

      for (const tab of tabs) {
        const tabItem = await createTabItem(tab);
        tabList.appendChild(tabItem);
        // TODO: Trigger summarization for each existing tab
        // summarizeTab(tab.id);
      }
    } catch (error) {
      console.error('Error fetching tabs:', error);
      topPane.textContent = `Error: ${error.message}. Do you have the "tabs" permission in your manifest.json?`;
    }
  }

  // Listen for messages from the background script for dynamic updates
  chrome.runtime.onMessage.addListener(async (message, sender, sendResponse) => {
    const tabList = topPane.querySelector('.tab-list');
    if (!tabList) return;

    switch (message.type) {
      case 'tab-created':
        console.log('Adding new tab item for tab:', message.tab);
        const newTabItem = await createTabItem(message.tab);
        tabList.appendChild(newTabItem);
        break;

      case 'tab-removed':
        const itemToRemove = tabList.querySelector(`[data-tab-id='${message.tabId}']`);
        if (itemToRemove) {
          itemToRemove.remove();
        }
        // Also remove the stored content for the closed tab
        await chrome.storage.local.remove(`tab-content-${message.tabId}`);
        console.log(`Cleaned up storage for closed tab ${message.tabId}`);
        break;

      case 'tab-updated':
        console.log('Updating tab item for tab:', message.tabId);
        const itemToUpdate = tabList.querySelector(`[data-tab-id='${message.tabId}']`);
        if (itemToUpdate) {
          const updatedItem = await createTabItem(message.tab);
          itemToUpdate.replaceWith(updatedItem);
        }
        break;

      case 'summary-updated':
        console.log('Updating summary for tab:', message.tabId);
        const summaryItem = tabList.querySelector(`[data-tab-id='${message.tabId}']`);
        if (summaryItem) {
          const titleSpan = summaryItem.querySelector('span');
          if (titleSpan) {
            titleSpan.textContent = message.summary;
          }
        }
        break;

      case 'content-fetched':
        console.log('Content fetched for tab:', message.tabId);
        const domParser = new DOMParser();

        // Use parseFromString(string, mimeType) to create the Document object
        const docDom = domParser.parseFromString(message.content, 'text/html');
    
        // You can now access the cloned HTML for debugging or other purposes
        console.log("Cloned document HTML:", docDom.documentElement.outerHTML);

        // Step 2: Process and return the extracted text content.
        const reader = new Readability(docDom);
        console.log('Readability object created successfully');
        const parsedContent = reader.parse();
        console.log('Article extracted successfully:', parsedContent);
        const processedContent = parsedContent.textContent.replace(/\s+/g, ' ').trim();
        const truncatedContent = processedContent.substring(0, 2000);

        summarizeText(truncatedContent).then(async (summary) => {
          console.log(`Generated summary for tab ${message.tabId}:`, summary);
          // Save content to local storage to make it available to the chatbot
          const tabContentStorageKey = `tab-content-${message.tabId}`;
          await chrome.storage.local.set({ [tabContentStorageKey]: truncatedContent });
          console.log(`Content for tab ${message.tabId} saved to storage.`);

          // Update the summary in the UI
          const summaryItem = tabList.querySelector(`[data-tab-id='${message.tabId}']`);
          if (summaryItem) {
            const titleSpan = summaryItem.querySelector('span');
            const favIcon = summaryItem.querySelector('img');
            if (titleSpan) {
              const rawHtml = marked.parse(summary);
              const sanitizedHtml = DOMPurify.sanitize(rawHtml);
              titleSpan.innerHTML = sanitizedHtml;
            }
            if (favIcon) {
              favIcon.src = tab.favIconUrl || 'icons/icon16.svg'; 
            }
          }
        }).catch((error) => {
          console.error(`Failed to generate summary for tab ${message.tabId}:`, error);
        });

        break;
    }
  });

  // Initially display the tabs when the panel is opened.
  await displayAllTabs();
})();
