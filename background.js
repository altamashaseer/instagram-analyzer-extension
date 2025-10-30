let userQueue = [];
let currentTabIndex = -1;
let cleanupTabId = null;
let activeUnfollowers = [];

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'startCleanup') {
    userQueue = message.users;
    cleanupTabId = message.tabId;
    currentTabIndex = -1; // Start before the first user
    console.log('Cleanup started with', userQueue.length, 'users.');
    activeUnfollowers = []; // Reset the list on a new run
    processNextUser();
  }

  if (message.action === 'nextUser') {
    processNextUser();
  }

  if (message.action === 'pageStatus') {
    if (!message.isUnavailable) {
      // If the page is available, add the user to our list of active unfollowers.
      const currentUser = userQueue[currentTabIndex];
      if (currentUser && !activeUnfollowers.includes(currentUser)) {
        activeUnfollowers.push(currentUser);
        chrome.runtime.sendMessage({ action: 'updateActiveUnfollowers', users: activeUnfollowers });
      }
    }
    console.log('Current active unfollowers:', activeUnfollowers);

    // Automatically move to the next user after a short delay
    setTimeout(() => {
      processNextUser();
    }, 100); 
  }
});

function processNextUser() {
  currentTabIndex++;
  if (currentTabIndex >= userQueue.length) {
    console.log('Cleanup finished.');
    userQueue = [];
    cleanupTabId = null;
    activeUnfollowers = [];
    // Notify the popup that we're done
    chrome.runtime.sendMessage({ action: 'cleanupFinished' });
    return;
  }

  const user = userQueue[currentTabIndex];
  console.log(`Processing user ${currentTabIndex + 1}/${userQueue.length}: ${user}`);
  
  // Notify the popup of the current user
  chrome.runtime.sendMessage({ action: 'updateCurrentUser', user: user });

  const url = `https://www.instagram.com/${user}/`;
  chrome.tabs.get(cleanupTabId, (tab) => {
    // Check if the tab is a "real" page we can navigate.
    // We can't update special pages like chrome://extensions.
    if (tab && (tab.url.startsWith('http:') || tab.url.startsWith('https:'))) {
      chrome.tabs.update(cleanupTabId, { url: url, active: true });
    } else {
      // The original tab was not a valid page to update.
      // Create a new tab for the cleanup process and use it going forward.
      chrome.tabs.create({ url: url, active: true }, (newTab) => {
        // We will reuse this new tab for the rest of the session.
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