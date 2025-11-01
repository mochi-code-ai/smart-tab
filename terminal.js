import { chatBot } from './chat.js';

// terminal.js - controls terminal-like output in the side panel
(function () {
  const output = document.getElementById('terminalOutput');
  const input = document.getElementById('cmdInput');
  const clearBtn = document.getElementById('clearBtn');

  if (!output || !input) return; // graceful in case layout changed

  function appendLine(text, klass = 'terminal-row') {
    const el = document.createElement('div');
    el.className = klass;

    // Regex to find "tabId <number>" and wrap it in a button
    const tabIdRegex = /Tab (\d+)/g;
    const processedText = text.replace(tabIdRegex, '<button class="tab-link" data-tab-id="$1">tabId $1</button>');

    el.innerHTML = processedText; // Use innerHTML to render the button
    output.appendChild(el);
    output.scrollTop = output.scrollHeight;
  }

  function clearOutput() {
    output.innerHTML = '';
  }

  input.addEventListener('keydown', async (e) => {
    if (e.key === 'Enter') {
      const val = input.value.trim();
      input.value = '';
      if (!val) return;
      appendLine('$ ' + val);
      
      // Get response from the chatbot
      const response = await chatBot.respond(val);
      setTimeout(() => appendLine('> ' + response), 150);
    }
  });

  // Handle clicks on dynamically created tab links
  output.addEventListener('click', (e) => {
    if (e.target.classList.contains('tab-link')) {
      const tabId = parseInt(e.target.dataset.tabId, 10);
      if (tabId) {
        // Find the tab and switch to it
        chrome.tabs.get(tabId, (tab) => {
          if (tab) {
            chrome.windows.update(tab.windowId, { focused: true });
            chrome.tabs.update(tabId, { active: true });
          } else {
            console.warn(`Attempted to switch to a non-existent tab with ID: ${tabId}`);
          }
        });
      }
    }
  });

  clearBtn && clearBtn.addEventListener('click', clearOutput);

  // Focus the input so users can start typing immediately
  input.focus();

  // expose API for messages from background or others
  window.smartTab = {
    append: appendLine,
    clear: clearOutput
  };
})();
