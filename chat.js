class Chat {
  constructor() {
    this.languageModelSession = null;
    console.log("Chat bot initialized, model not yet loaded.");
  }

  /**
   * Initializes the language model session.
   */
  async initialize() {
    if (this.languageModelSession) {
      return; // Already initialized
    }
    const available = await LanguageModel.availability();
    if (!available) {
      console.error("Language model is not available.");
      return;
    }
    try {
      this.languageModelSession = await LanguageModel.create(
        {
          initialPrompts: [
          {
            role: 'assistant',
            content:
              'I will provide you the maps of a tab-id and the tab\'s summarization, please help the user find the relevant ones according to my questions that I will post soon.',
          },
          ],
          expectedOutputs: [
          { type: "text", languages: ["en"] }]
        },
      );
      console.log("Language model session created.");
    } catch (error) {
      console.error("Failed to create language model session:", error);
    }
  }

  /**
   * Responds to a user's message.
   * @param {string} message The user's input message.
   * @returns {Promise<string>} The bot's response.
   */
  async respond(message) {
    await this.initialize(); // Ensure the model is loaded

    if (!this.languageModelSession) {
      return "Sorry, the AI model is not available right now. Please try again later.";
    }

    const allTabContent = await this.getAllTabContentAsString();
    console.log("Retrieved all tab content for context.", allTabContent);
    try {
      const response = await this.languageModelSession.prompt([
        {
            role: 'user',
            content: "Here is the map of the tab and its content:\n" + allTabContent
        },
        {
            role: 'user',
            content: message
        },
        {
            role: 'user',
            content: "Please help me choose the best tab(s) that can answer my question based on the tab-id and content provided earlier."
        },
        {
            role: 'user',
            content: "You only need to reply why you think the tab is relevant, don't mention the tabs that are not relevant. You are allowed to provide with 1 to 3 recommendations"
        }
      ]);
      return response;
    } catch (error) {
      console.error("Error during model prompt:", error);
      return "Sorry, I encountered an error trying to respond.";
    }
  }

  /**
   * Retrieves all stored tab content from local storage and formats it into a single string.
   * Each entry is formatted as "tabId [ID]: [content]".
   * @returns {Promise<string>} A string containing all tab content, or an empty string if none is found.
   */
  async getAllTabContentAsString() {
    // 1. Retrieve all items from local storage.
    const allItems = await chrome.storage.local.get(null);

    const contentParts = [];

    // 2. Loop through all keys and filter for the ones that start with 'tab-content-'.
    for (const key in allItems) {
      if (key.startsWith('tab-content-')) {
        // Extract the tab ID from the key.
        const tabId = key.replace('tab-content-', '');
        const content = allItems[key];

        // 3. Format each entry as "tabId [ID]: [content]" and add it to an array.
        contentParts.push(`tabId ${tabId}: ${content}`);
      }
    }

    // 4. Join the parts into a single string, separated by double newlines for readability.
    return contentParts.join('\n\n');
  }
}

export const chatBot = new Chat();
