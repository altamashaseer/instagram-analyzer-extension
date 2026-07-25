// Use a MutationObserver to wait for the page content to be added
const observer = new MutationObserver((mutations, obs) => {
  // A simple but effective way to check for the "page isn't available" text.
  const pageText = document.body.innerText;
  const isUnavailable =
    pageText.includes("Sorry, this page isn't available.") ||
    pageText.includes("Profile isn't available");

  if (document.body.innerText.length > 0) { // Wait until the page has some content
    chrome.runtime.sendMessage({
      action: 'pageStatus',
      isUnavailable: isUnavailable
    });
    obs.disconnect(); // We only need to send the message once
  }
});

observer.observe(document.body, { childList: true, subtree: true });

// Listen for log messages forwarded from background service worker to display in browser page console
chrome.runtime.onMessage.addListener((message) => {
  if (message.action === 'logToConsole') {
    if (message.data !== undefined) {
      console.log(`[Instagram Analyzer] ${message.text}`, message.data);
    } else {
      console.log(`[Instagram Analyzer] ${message.text}`);
    }
  }
});