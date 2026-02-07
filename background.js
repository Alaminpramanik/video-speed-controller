// Listen for extension installation or update
chrome.runtime.onInstalled.addListener((details) => {
    if (details.reason === 'install') {
        // Open welcome page on fresh install
        chrome.tabs.create({
            url: chrome.runtime.getURL('welcome.html')
        });
    } else if (details.reason === 'update') {
        // Optional: You can also show the welcome page on updates
        // Uncomment the lines below if you want to show it on updates too
        // chrome.tabs.create({
        //     url: chrome.runtime.getURL('welcome.html')
        // });
    }
});

// Handle keyboard commands
chrome.commands.onCommand.addListener((command) => {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
        if (tabs[0]) {
            chrome.tabs.sendMessage(tabs[0].id, { command: command });
        }
    });
});
