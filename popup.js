let followers = new Set();
let following = new Set();

const followersInput = document.getElementById('followers-file');
const followingInput = document.getElementById('following-file');
const compareButton = document.getElementById('compare-button');
const errorElement = document.getElementById('error-message');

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
      } else {
        if (!content.relationships_following) {
          throw new Error("Following file format is incorrect.");
        }
        usernames = new Set(content.relationships_following.map(item => item.title));
        following = usernames;
      }
      errorElement.textContent = '';
    } catch (err) {
      errorElement.textContent = `Error parsing ${file.name}.`;
      console.error(err);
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

  document.getElementById('results-section').style.display = 'block';
  const listElement = document.getElementById('not-following-back-list');
  const countElement = document.getElementById('not-following-back-count');
  
  listElement.innerHTML = '';
  notFollowingBack.forEach(user => {
    const item = document.createElement('div');
    item.textContent = user;
    listElement.appendChild(item);
  });
  countElement.textContent = notFollowingBack.length;

  // Add a "Start Cleanup" button if there are users to process
  if (notFollowingBack.length > 0) {
    const startButton = document.createElement('button');
    startButton.textContent = 'Start Cleanup';
    startButton.id = 'start-cleanup-button';
    startButton.style.marginTop = '10px';
    listElement.insertAdjacentElement('beforebegin', startButton);

    startButton.addEventListener('click', () => {
      // Find the current tab to run the cleanup on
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
  }
  if (message.action === 'updateActiveUnfollowers') {
    const listElement = document.getElementById('active-unfollowers-list');
    const countElement = document.getElementById('active-unfollowers-count');
    listElement.innerHTML = '';
    message.users.forEach(user => {
      const item = document.createElement('div');
      item.textContent = user;
      listElement.appendChild(item);
    });
    countElement.textContent = message.users.length;
  }
  if (message.action === 'cleanupFinished') {
    document.getElementById('cleanup-controls').style.display = 'none';
    alert('Cleanup process finished!');
  }
});
