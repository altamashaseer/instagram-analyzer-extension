let userQueue = [];
let currentTabIndex = -1;
let currentTabId = null;

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'startCleanup') {
    userQueue = message.users;
    currentTabIndex = -1; // Start before the first user
    console.log('Cleanup started with', userQueue.length, 'users.');
    processNextUser();
  }

  if (message.action === 'nextUser') {
    processNextUser();
  }

  if (message.action === 'pageStatus') {
    // Message from content script
    if (message.isUnavailable) {
      console.log(`User page for tab ${sender.tab.id} is unavailable. Closing tab.`);
      // If the page is unavailable, close it and immediately move to the next user.
      chrome.tabs.remove(sender.tab.id);
      processNextUser();
    } else {
      console.log(`User page for tab ${sender.tab.id} is available. Waiting for user.`);
      // The page is valid, so we wait for the user to click "Next" in the popup.
    }
  }
});

function processNextUser() {
  // Close the previous tab if it exists
  if (currentTabId) {
    chrome.tabs.remove(currentTabId).catch(e => console.log(`Tab ${currentTabId} was already closed.`));
    currentTabId = null;
  }

  currentTabIndex++;
  if (currentTabIndex >= userQueue.length) {
    console.log('Cleanup finished.');
    userQueue = [];
    currentTabIndex = -1;
    // Notify the popup that we're done
    chrome.runtime.sendMessage({ action: 'cleanupFinished' });
    return;
  }

  const user = userQueue[currentTabIndex];
  console.log(`Processing user ${currentTabIndex + 1}/${userQueue.length}: ${user}`);
  
  // Notify the popup of the current user
  chrome.runtime.sendMessage({ action: 'updateCurrentUser', user: user });

  const url = `https://www.instagram.com/${user}/`;
  chrome.tabs.create({ url: url, active: true }, (tab) => {
    currentTabId = tab.id;
  });
}

// Clean up when a tab is closed manually
chrome.tabs.onRemoved.addListener((tabId) => {
    if (tabId === currentTabId) {
        currentTabId = null;
    }
});