// content.ts - Content script to handle audio control on web pages

import { getAudioController } from './audioController';

const audioController = getAudioController();

async function connectToMediaElements(): Promise<void> {
  // Try multiple selectors for different sites
  const selectors = [
    'video, audio',
    'video[src]',
    'video[data-youtube-id]',
    '.html5-video-player video',
    '#movie_player video',
    '.ytp-html5-video'
  ];
  
  let mediaElements: NodeListOf<Element> | null = null;
  
  for (const selector of selectors) {
    const elements = document.querySelectorAll(selector);
    if (elements.length > 0) {
      mediaElements = elements;
      console.log(`🔗 Found ${elements.length} media and sound elements using selector: ${selector}`);
      break;
    }
  }
  
  if (!mediaElements || mediaElements.length === 0) {
    console.log('❌ No media elements found with any selector');
    return;
  }
  
  for (const element of mediaElements) {
    const media = element as HTMLMediaElement;
    console.log('🎬 Connecting to:', {
      tagName: media.tagName,
      src: media.src || media.currentSrc || 'no src',
      readyState: media.readyState,
      paused: media.paused,
      className: media.className
    });
    await audioController.connectToMediaElement(media);
  }
}

function disconnectFromMediaElements(): void {
  audioController.disconnect();
}

// Listen for messages from popup
chrome.runtime.onMessage.addListener(async (message: any, sender: any, sendResponse: any) => {
  console.log('🎯 Content script received message:', message);
  
  try {
    if (message.action === 'ping') {
      console.log('🏓 Ping received');
      sendResponse({ success: true, message: 'Content script loaded' });
    } else if (message.action === 'setVolume') {
      console.log('🔊 Setting volume in content script:', message.volume);
      // Force reconnection before setting volume EVERY TIME
      console.log('🔄 Force reconnecting before volume change...');
      await connectToMediaElements();
      await audioController.setVolume(message.volume);
      console.log('✅ Volume set successfully');
      sendResponse({ success: true });
    } else if (message.action === 'applyBoost') {
      console.log('🎚️ Applying boost in content script:', message.boost);
      await audioController.applyBoost(message.boost);
      console.log('✅ Boost applied successfully');
      sendResponse({ success: true });
    } else if (message.action === 'checkAudio') {
      const isPlaying = audioController.isAudioPlaying();
      console.log('🎵 Audio playing check:', isPlaying);
      sendResponse({ isPlaying });
    } else {
      console.warn('❓ Unknown action:', message.action);
      sendResponse({ success: false, error: 'Unknown action' });
    }
  } catch (error) {
    console.error('❌ Error handling message:', error);
    sendResponse({ success: false, error: error instanceof Error ? error.message : 'Unknown error' });
  }
  
  return true; // Keep message channel open for async response
});

// Connect to existing media elements on load
document.addEventListener('DOMContentLoaded', async () => {
  console.log('📄 DOM Content Loaded - connecting to media elements');
  await connectToMediaElements();
});

// YouTube loads content dynamically, so we need to check periodically
// and also when the page changes
let connectionInterval: number;

function startPeriodicConnection() {
  connectionInterval = window.setInterval(async () => {
    await connectToMediaElements();
  }, 2000); // Check every 2 seconds
}

function stopPeriodicConnection() {
  if (connectionInterval) {
    clearInterval(connectionInterval);
  }
}

// Start checking immediately and periodically
startPeriodicConnection();

// Also connect when page visibility changes (tab switching)
document.addEventListener('visibilitychange', async () => {
  if (!document.hidden) {
    console.log('👁️ Page became visible - reconnecting to media elements');
    await connectToMediaElements();
  }
});

// For YouTube specifically, listen for navigation changes
if (window.location.hostname.includes('youtube.com')) {
  console.log('🎥 YouTube detected - setting up navigation listener');
  
  // Listen for YouTube's navigation events
  let lastUrl = location.href;
  new MutationObserver(() => {
    const currentUrl = location.href;
    if (currentUrl !== lastUrl) {
      lastUrl = currentUrl;
      console.log('🔄 YouTube navigation detected - reconnecting');
      setTimeout(async () => {
        await connectToMediaElements();
      }, 1000); // Wait for new video to load
    }
  }).observe(document, { subtree: true, childList: true });
}

// Also connect to dynamically added media elements
const observer = new MutationObserver(async (mutations) => {
  for (const mutation of mutations) {
    for (const node of mutation.addedNodes) {
      if (node.nodeType === Node.ELEMENT_NODE) {
        const element = node as Element;
        if (element.tagName === 'VIDEO' || element.tagName === 'AUDIO') {
          await audioController.connectToMediaElement(element as HTMLMediaElement);
        }
      }
    }
  }
});

observer.observe(document.body, { childList: true, subtree: true });

// Handle page unload
window.addEventListener('beforeunload', () => {
  disconnectFromMediaElements();
});