// Use a MutationObserver to wait for the page content to be added
const observer = new MutationObserver((mutations, obs) => {
  // A simple but effective way to check for the "page isn't available" text.
  const isUnavailable = document.body.innerText.includes("Sorry, this page isn't available.");

  if (document.body.innerText.length > 0) { // Wait until there's some text
    chrome.runtime.sendMessage({
      action: 'pageStatus',
      isUnavailable: isUnavailable
    });
    obs.disconnect(); // We only need to send the message once
  }
});

observer.observe(document.body, { childList: true, subtree: true });