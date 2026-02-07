// DOM elements
const speedSlider = document.getElementById('speedSlider');
const speedValue = document.getElementById('speedValue');
const presetButtons = document.querySelectorAll('.preset-btn');
const resetBtn = document.getElementById('resetBtn');
const ccBtn = document.getElementById('ccBtn');

// Initialize popup
async function init() {
    // Get current tab
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    // Load saved speed for this domain
    const domain = new URL(tab.url).hostname;
    const result = await chrome.storage.local.get([domain, `${domain}_cc`]);
    const savedSpeed = result[domain] || 1.0;
    const ccEnabled = result[`${domain}_cc`] || false;

    // Set initial values
    updateSpeed(savedSpeed);
    speedSlider.value = savedSpeed;
    updateCCButton(ccEnabled);
}

// Update speed display and active preset
function updateSpeed(speed) {
    speed = parseFloat(speed);
    speedValue.textContent = speed.toFixed(2) + 'x';
    speedSlider.value = speed;

    // Add animation
    speedValue.classList.add('changed');
    setTimeout(() => speedValue.classList.remove('changed'), 300);

    // Update active preset button
    presetButtons.forEach(btn => {
        const btnSpeed = parseFloat(btn.dataset.speed);
        if (Math.abs(btnSpeed - speed) < 0.01) {
            btn.classList.add('active');
        } else {
            btn.classList.remove('active');
        }
    });
}

// Update CC button state
function updateCCButton(enabled) {
    if (enabled) {
        ccBtn.classList.add('active');
    } else {
        ccBtn.classList.remove('active');
    }
}

// Send speed change to content script
async function setSpeed(speed) {
    speed = parseFloat(speed);

    // Get current tab
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

    // Save speed for this domain
    const domain = new URL(tab.url).hostname;
    await chrome.storage.local.set({ [domain]: speed });

    // Send message to content script
    try {
        await chrome.tabs.sendMessage(tab.id, {
            action: 'setSpeed',
            speed: speed
        });
    } catch (error) {
        console.log('Could not send message to content script:', error);
    }

    // Update UI
    updateSpeed(speed);
}

// Toggle closed captions
async function toggleCC() {
    // Get current tab
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const domain = new URL(tab.url).hostname;

    // Get current CC state
    const result = await chrome.storage.local.get([`${domain}_cc`]);
    const currentState = result[`${domain}_cc`] || false;
    const newState = !currentState;

    // Save new state
    await chrome.storage.local.set({ [`${domain}_cc`]: newState });

    // Send message to content script
    try {
        await chrome.tabs.sendMessage(tab.id, {
            action: 'toggleCC',
            enabled: newState
        });
    } catch (error) {
        console.log('Could not send message to content script:', error);
    }

    // Update UI
    updateCCButton(newState);
}

// Slider input handler
speedSlider.addEventListener('input', (e) => {
    const speed = parseFloat(e.target.value);
    updateSpeed(speed);
});

// Slider change handler (when user releases)
speedSlider.addEventListener('change', (e) => {
    const speed = parseFloat(e.target.value);
    setSpeed(speed);
});

// Preset button handlers
presetButtons.forEach(btn => {
    btn.addEventListener('click', () => {
        const speed = parseFloat(btn.dataset.speed);
        setSpeed(speed);
    });
});

// Reset button handler
resetBtn.addEventListener('click', () => {
    setSpeed(1.0);
});

// CC button handler
ccBtn.addEventListener('click', () => {
    toggleCC();
});

// Quality button handlers
const qualityButtons = document.querySelectorAll('.quality-btn');
qualityButtons.forEach(btn => {
    btn.addEventListener('click', async () => {
        const quality = btn.dataset.quality;

        // Get current tab
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });

        // Send message to content script
        try {
            await chrome.tabs.sendMessage(tab.id, {
                action: 'setQuality',
                quality: quality
            });

            // Update active button
            qualityButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
        } catch (error) {
            console.log('Could not send message to content script:', error);
        }
    });
});

// Listen for speed updates from content script
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === 'speedUpdated') {
        updateSpeed(message.speed);
    } else if (message.action === 'ccUpdated') {
        updateCCButton(message.enabled);
    }
});

// Initialize on load
init();
