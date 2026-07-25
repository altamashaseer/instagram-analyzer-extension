let followers = new Set();
let following = new Set();
let notFollowingBackList = [];

const followersInput = document.getElementById('followers-file');
const followingInput = document.getElementById('following-file');
const compareButton = document.getElementById('compare-button');
const errorElement = document.getElementById('error-message');

// On load, restore previous state if cleanup was running or completed
document.addEventListener('DOMContentLoaded', () => {
  restoreState();
});

function restoreState() {
  chrome.runtime.sendMessage({ action: 'getState' }, (response) => {
    if (chrome.runtime.lastError || !response) {
      // Fallback to chrome.storage
      chrome.storage.local.get(['cleanupState'], (data) => {
        if (data && data.cleanupState) {
          applyState(data.cleanupState);
        }
      });
      return;
    }
    applyState(response);
  });
}

function applyState(state) {
  if (!state) return;
  const { isCleaningUp, isFinished, activeUnfollowers, userQueue, currentUser } = state;

  if (isCleaningUp || isFinished || (activeUnfollowers && activeUnfollowers.length > 0)) {
    document.getElementById('results-section').style.display = 'block';

    if (activeUnfollowers) {
      renderActiveUnfollowers(activeUnfollowers);
    }

    if (userQueue && userQueue.length > 0) {
      renderNotFollowingBack(userQueue);
    }

    if (isCleaningUp) {
      document.getElementById('cleanup-controls').style.display = 'block';
      document.getElementById('current-user').textContent = currentUser || 'Processing...';
      const startBtn = document.getElementById('start-cleanup-button');
      if (startBtn) startBtn.style.display = 'none';
      console.log('[Instagram Analyzer Popup] Reopened popup - cleanup currently in progress...');
    } else if (isFinished) {
      document.getElementById('cleanup-controls').style.display = 'none';
      console.log('[Instagram Analyzer Popup] Reopened popup - cleanup process already completed.');
      console.log('[Instagram Analyzer Popup] Final Active Unfollowers:', activeUnfollowers);
    }
  }
}

function renderActiveUnfollowers(users) {
  const listElement = document.getElementById('active-unfollowers-list');
  const countElement = document.getElementById('active-unfollowers-count');
  if (!listElement || !countElement) return;

  listElement.innerHTML = '';
  users.forEach(user => {
    const item = document.createElement('div');
    item.textContent = user;
    listElement.appendChild(item);
  });
  countElement.textContent = users.length;
}

function renderNotFollowingBack(users) {
  const listElement = document.getElementById('not-following-back-list');
  const countElement = document.getElementById('not-following-back-count');
  if (!listElement || !countElement) return;

  listElement.innerHTML = '';
  users.forEach(user => {
    const item = document.createElement('div');
    item.textContent = user;
    listElement.appendChild(item);
  });
  countElement.textContent = users.length;
}

function handleFile(file, type) {
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const content = JSON.parse(e.target.result);
      let usernames;

      if (type === 'followers') {
        if (!Array.isArray(content) || !content[0]?.string_list_data?.[0]?.value) {
          throw new Error("Followers file format is incorrect.");
        }
        usernames = new Set(content.map(item => item.string_list_data[0].value));
        followers = usernames;
        console.log(`[Instagram Analyzer Popup] Loaded ${followers.size} followers from ${file.name}`);
      } else {
        if (!content.relationships_following) {
          throw new Error("Following file format is incorrect.");
        }
        usernames = new Set(content.relationships_following.map(item => item.title));
        following = usernames;
        console.log(`[Instagram Analyzer Popup] Loaded ${following.size} following accounts from ${file.name}`);
      }
      errorElement.textContent = '';
    } catch (err) {
      errorElement.textContent = `Error parsing ${file.name}.`;
      console.error('[Instagram Analyzer Popup] Error parsing file:', err);
    }
  };
  reader.readAsText(file);
}

followersInput.addEventListener('change', (e) => handleFile(e.target.files[0], 'followers'));
followingInput.addEventListener('change', (e) => handleFile(e.target.files[0], 'following'));

compareButton.addEventListener('click', () => {
  if (followers.size === 0 || following.size === 0) {
    errorElement.textContent = 'Please upload both files.';
    return;
  }

  const notFollowingBack = [...following].filter(user => !followers.has(user) && !user.startsWith('__deleted__'));
  notFollowingBackList = notFollowingBack;

  console.log('[Instagram Analyzer Popup] Comparison completed:');
  console.log(`- Followers: ${followers.size}`);
  console.log(`- Following: ${following.size}`);
  console.log(`- Not Following Back Count: ${notFollowingBack.length}`);
  console.log('- Not Following Back Users:', notFollowingBack);

  document.getElementById('results-section').style.display = 'block';
  renderNotFollowingBack(notFollowingBack);

  // Clear existing start button if re-comparing
  const existingStartBtn = document.getElementById('start-cleanup-button');
  if (existingStartBtn) {
    existingStartBtn.remove();
  }

  const listElement = document.getElementById('not-following-back-list');

  // Add a "Start Cleanup" button if there are users to process
  if (notFollowingBack.length > 0) {
    const startButton = document.createElement('button');
    startButton.textContent = 'Start Cleanup';
    startButton.id = 'start-cleanup-button';
    startButton.style.marginTop = '10px';
    listElement.insertAdjacentElement('beforebegin', startButton);

    startButton.addEventListener('click', () => {
      console.log('[Instagram Analyzer Popup] Starting cleanup process for', notFollowingBack.length, 'users...');
      chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0]) {
          chrome.runtime.sendMessage({
            action: 'startCleanup',
            users: notFollowingBack,
            tabId: tabs[0].id
          });
          document.getElementById('cleanup-controls').style.display = 'block';
          startButton.style.display = 'none'; // Hide after starting
        } else {
          errorElement.textContent = "Could not find an active tab to start cleanup.";
        }
      });
    });
  }
});

// Listen for updates from the background script
chrome.runtime.onMessage.addListener((message) => {
  if (message.action === 'updateCurrentUser') {
    document.getElementById('current-user').textContent = message.user || 'N/A';
    console.log(`[Instagram Analyzer Popup] Processing user: @${message.user}`);
  }
  if (message.action === 'updateActiveUnfollowers') {
    renderActiveUnfollowers(message.users);
    console.log('[Instagram Analyzer Popup] Active unfollowers updated:', message.users);
  }
  if (message.action === 'cleanupFinished') {
    document.getElementById('cleanup-controls').style.display = 'none';
    if (message.activeUnfollowers) {
      renderActiveUnfollowers(message.activeUnfollowers);
    }
    console.log('[Instagram Analyzer Popup] Cleanup process finished!');
    console.log('[Instagram Analyzer Popup] Final Active Unfollowers:', message.activeUnfollowers);
    alert('Cleanup process finished!');
  }
});

