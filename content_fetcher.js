/**
 * This function is injected into the page to extract its main text content.
 * It captures the full HTML of the page and returns it.
 * @returns {string} The full HTML of the page.
 */
export async function fetchAndInjectContent(tabId) {
  try {
    // Step 1: Inject a script to get the page's DOM content as a string.
    console.log(`Injecting script to capture and parse DOM for tab ${tabId}`);
    const results = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => {
        // This function runs in the content script context, which has access to the DOM.
        const doc = document.cloneNode(true);
        return doc.documentElement.outerHTML;
      },
    });

    if (chrome.runtime.lastError || !results || !results[0] || !results[0].result) {
      throw new Error('Failed to capture or parse DOM content.');
    }
    // The result is an array: [{ frameId: 0, result: "<html>...</html>" }]
    const fullHtmlString = results[0].result;
    return fullHtmlString;
  } catch (error) {
    console.error(`Failed to fetch and parse content for tab ${tabId}:`, error);
    return '';
  }
}
