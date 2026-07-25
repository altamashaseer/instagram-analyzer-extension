let userQueue = [];
let currentTabIndex = -1;
let cleanupTabId = null;
let activeUnfollowers = [];
let isCleaningUp = false;
let isFinished = false;

// Helper to log to both Service Worker console and open Instagram Tab console
function logBoth(text, data) {
  if (data !== undefined) {
    console.log(`[Instagram Analyzer] ${text}`, data);
  } else {
    console.log(`[Instagram Analyzer] ${text}`);
  }

  if (cleanupTabId) {
    chrome.tabs.sendMessage(cleanupTabId, {
      action: 'logToConsole',
      text: text,
      data: data
    }).catch(() => {
      // Ignore error if tab is not ready or content script not listening
    });
  }
}

// Save state to chrome.storage.local for popup sync & persistent log recovery
function saveState() {
  chrome.storage.local.set({
    cleanupState: {
      isCleaningUp,
      isFinished,
      userQueue,
      currentTabIndex,
      activeUnfollowers,
      cleanupTabId
    }
  });
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'getState') {
    sendResponse({
      isCleaningUp,
      isFinished,
      userQueue,
      currentTabIndex,
      currentUser: (currentTabIndex >= 0 && currentTabIndex < userQueue.length) ? userQueue[currentTabIndex] : null,
      activeUnfollowers,
      total: userQueue.length
    });
    return true;
  }

  if (message.action === 'startCleanup') {
    userQueue = message.users || [];
    cleanupTabId = message.tabId;
    currentTabIndex = -1; // Start before the first user
    activeUnfollowers = []; // Reset the list on a new run
    isCleaningUp = true;
    isFinished = false;

    logBoth(`🚀 Starting cleanup for ${userQueue.length} users.`, userQueue);
    saveState();
    processNextUser();
  }

  if (message.action === 'nextUser') {
    processNextUser();
  }

  if (message.action === 'pageStatus') {
    const currentUser = userQueue[currentTabIndex];
    if (!message.isUnavailable) {
      // If the page is available, add the user to our list of active unfollowers.
      if (currentUser && !activeUnfollowers.includes(currentUser)) {
        activeUnfollowers.push(currentUser);
        logBoth(`✅ [${currentTabIndex + 1}/${userQueue.length}] Active unfollower confirmed: @${currentUser}`);
        logBoth(`📋 Current active unfollowers count (${activeUnfollowers.length}):`, [...activeUnfollowers]);
        chrome.runtime.sendMessage({ action: 'updateActiveUnfollowers', users: activeUnfollowers }).catch(() => {});
      }
    } else {
      logBoth(`❌ [${currentTabIndex + 1}/${userQueue.length}] User profile unavailable: @${currentUser}`);
    }

    saveState();

    // Automatically move to the next user after a short delay
    setTimeout(() => {
      processNextUser();
    }, 100);
  }
});

function processNextUser() {
  currentTabIndex++;
  if (currentTabIndex >= userQueue.length) {
    isCleaningUp = false;
    isFinished = true;
    saveState();

    logBoth('==================================================');
    logBoth('🎉 CLEANUP FINISHED!');
    logBoth(`📊 Total accounts checked: ${userQueue.length}`);
    logBoth(`👥 Total active unfollowers found: ${activeUnfollowers.length}`);
    logBoth('📜 FINAL LIST OF ACTIVE UNFOLLOWERS:', [...activeUnfollowers]);
    if (activeUnfollowers.length > 0) {
      console.table(activeUnfollowers.map((u, i) => ({ Index: i + 1, Username: u })));
    }
    logBoth('==================================================');

    // Notify the popup that we're done
    chrome.runtime.sendMessage({
      action: 'cleanupFinished',
      activeUnfollowers: activeUnfollowers
    }).catch(() => {});

    // Retain activeUnfollowers list and queue state for popup state restoration and inspection
    return;
  }

  const user = userQueue[currentTabIndex];
  logBoth(`🔍 [${currentTabIndex + 1}/${userQueue.length}] Processing user: @${user}`);

  // Notify the popup of the current user
  chrome.runtime.sendMessage({ action: 'updateCurrentUser', user: user }).catch(() => {});

  const url = `https://www.instagram.com/${user}/`;
  chrome.tabs.get(cleanupTabId, (tab) => {
    if (tab && (tab.url.startsWith('http:') || tab.url.startsWith('https:'))) {
      chrome.tabs.update(cleanupTabId, { url: url, active: true });
    } else {
      chrome.tabs.create({ url: url, active: true }, (newTab) => {
        cleanupTabId = newTab.id;
      });
    }
  });
}

// Clean up when a tab is closed manually
chrome.tabs.onRemoved.addListener((tabId) => {
  if (tabId === cleanupTabId) {
    cleanupTabId = null;
  }
});