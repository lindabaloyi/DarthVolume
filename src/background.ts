// background.ts - Service worker for Voluminous extension

// Handle extension installation
chrome.runtime.onInstalled.addListener(() => {
  console.log('Voluminous extension installed');
});

// Content script is injected via manifest.json, so no need to inject it here.

// Handle messages from popup or content scripts if needed
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // For now, messages are handled directly between popup and content
  // This can be used for additional logic if required
});