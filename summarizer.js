var summarizerInstance = null;

/**
 * Initializes the summarizer instance. Checks for API availability and
 * attempts to create a summarizer. This can be called as a "best-effort"
 * pre-load when the side panel opens.
 */
async function initSummarizer() {
 const availability = Summarizer.availability();
  if (availability === 'unavailable') {
    throw new Error('Summarizer API is not available in this browser.');
  }

  // Get saved settings from storage, with defaults.
  const { summaryType = 'key-points', summaryLength = 'medium' } = await chrome.storage.local.get(['summaryType', 'summaryLength']);

  // Check for user activation before creating the summarizer
  try {
    const options = {
      sharedContext: 'These are the websites that have been reviewed by the users',
      type: summaryType,
      format: 'markdown',
      length: summaryLength,
      monitor(m) {
        m.addEventListener('downloadprogress', (e) => {
          console.log(`Downloaded ${e.loaded * 100}%`);
        });
      },
      outputLanguage: "en",
      expectedOutputs: [
      { type: "text", languages: ["en"] }
      ],
    };
    summarizerInstance = await Summarizer.create(options);
  } catch (error) {
    console.error('Error during summarization:', error);
    throw error;
  }
}

/**
 * Resets the summarizer instance. This will force re-initialization
 * with the latest settings on the next call to summarizeText.
 */
export function resetSummarizer() {
  if (summarizerInstance) {
    // Potentially call a cleanup method if the API supports it in the future.
    summarizerInstance = null;
    console.log('Summarizer instance has been reset.');
  }
}

/**
 * A wrapper for chrome.runtime.sendMessage that ignores the error
 * when the receiving end does not exist (i.e., the side panel is closed).
 * @param {*} message The message to send.
 */
function sendMessage(message) {
  chrome.runtime.sendMessage(message).catch(error => {
    if (error.message.includes('Receiving end does not exist')) {
      // This is expected if the side panel is not open, so we can ignore it.
    } else {
      // For other errors, log them.
      console.error('Error sending message:', error);
    }
  });
}

/**
 * A simple placeholder for a summarization function.
 * In a real-world scenario, this could be replaced with a call to a real AI/NLP model.
 * @param {string} text The text to summarize.
 * @returns {string} A short summary.
 */
export async function summarizeText(text) {
  if (!summarizerInstance) {
    await initSummarizer();
  }

  try {
    const trimmedText = await summarizerInstance.summarize(text);
    console.log('Summarization complete:', trimmedText);
    return trimmedText;
  } catch (error) {
    console.error('Error during summarization:', error);
    throw error;
  }
}