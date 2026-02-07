// Video Speed Controller Content Script

// Store current speed
let currentSpeed = 1.0;
const speedIndicators = new Map();

// Initialize on load
(function init() {
    // Load saved speed for this domain
    loadSavedSpeed();

    // Apply speed to existing videos
    applySpeedToAllVideos();

    // Watch for dynamically added videos
    observeVideoElements();

    // Listen for messages from popup
    chrome.runtime.onMessage.addListener(handleMessage);
})();

// Load saved speed from storage
async function loadSavedSpeed() {
    try {
        const domain = window.location.hostname;
        const result = await chrome.storage.local.get([domain, `${domain}_cc`]);
        currentSpeed = result[domain] || 1.0;
        const ccEnabled = result[`${domain}_cc`] || false;

        applySpeedToAllVideos();

        // Apply CC state after a short delay to ensure tracks are loaded
        setTimeout(() => {
            toggleClosedCaptions(ccEnabled);
        }, 500);
    } catch (error) {
        console.log('Could not load saved speed:', error);
    }
}


// Handle messages from popup or background
function handleMessage(message, sender, sendResponse) {
    if (message.action === 'setSpeed') {
        currentSpeed = message.speed;
        applySpeedToAllVideos();
        sendResponse({ success: true });
    } else if (message.action === 'toggleCC') {
        toggleClosedCaptions(message.enabled);
        sendResponse({ success: true });
    } else if (message.action === 'setQuality') {
        changeVideoQuality(message.quality);
        sendResponse({ success: true });
    }
    return true;
}

// Toggle closed captions on all videos
function toggleClosedCaptions(enabled) {
    // Try to find and click the caption button on the page
    const captionButtonClicked = clickCaptionButton(enabled);

    // If no caption button found, fallback to text track toggle
    if (!captionButtonClicked) {
        const videos = document.querySelectorAll('video');
        videos.forEach(video => {
            toggleCCForVideo(video, enabled);
        });
    }
}

// Try to click the caption/subtitle button on various video players
function clickCaptionButton(shouldEnable) {
    // Common selectors for caption buttons across different platforms
    const captionSelectors = [
        // YouTube
        '.ytp-subtitles-button',
        'button[aria-label*="Subtitles"]',
        'button[aria-label*="subtitles"]',
        'button[aria-label*="Captions"]',
        'button[aria-label*="captions"]',

        // Netflix
        'button[data-uia="controls-subtitles"]',

        // Vimeo
        '.vp-captions-button',

        // HTML5 players
        'button[title*="Subtitles"]',
        'button[title*="subtitles"]',
        'button[title*="Captions"]',
        'button[title*="captions"]',
        'button[title*="CC"]',

        // Generic
        '.caption-button',
        '.subtitle-button',
        '.cc-button'
    ];

    // Try each selector
    for (const selector of captionSelectors) {
        try {
            const button = document.querySelector(selector);
            if (button && button.offsetParent !== null) { // Check if button is visible
                // Check if button has an active/pressed state
                const isActive = button.classList.contains('ytp-subtitles-button-active') ||
                    button.getAttribute('aria-pressed') === 'true' ||
                    button.classList.contains('active') ||
                    button.classList.contains('on');

                // Only click if we need to change the state
                if ((shouldEnable && !isActive) || (!shouldEnable && isActive)) {
                    button.click();
                    console.log('Clicked caption button:', selector, 'to', shouldEnable ? 'ON' : 'OFF');
                    return true;
                } else {
                    console.log('Caption already in desired state:', shouldEnable ? 'ON' : 'OFF');
                    return true;
                }
            }
        } catch (error) {
            // Continue to next selector
        }
    }

    return false;
}

// Toggle CC for a specific video (fallback method)
function toggleCCForVideo(video, enabled) {
    // Get all text tracks (subtitles/captions)
    const tracks = video.textTracks;

    if (tracks && tracks.length > 0) {
        for (let i = 0; i < tracks.length; i++) {
            const track = tracks[i];
            // Only toggle subtitles and captions, not metadata or chapters
            if (track.kind === 'subtitles' || track.kind === 'captions') {
                track.mode = enabled ? 'showing' : 'hidden';
            }
        }
    }
}

// Change video quality
function changeVideoQuality(quality) {
    console.log('Attempting to change quality to:', quality);

    // Try to click the quality/settings button on the page
    const qualityChanged = clickQualityButton(quality);

    if (!qualityChanged) {
        console.log('Could not find quality button for this video player');
    }
}

// Try to click the quality/settings button on various video players
function clickQualityButton(targetQuality) {
    // YouTube specific
    if (window.location.hostname.includes('youtube.com')) {
        return changeYouTubeQuality(targetQuality);
    }

    // Generic quality button selectors
    const qualitySelectors = [
        // Settings button
        'button[aria-label*="Settings"]',
        'button[aria-label*="settings"]',
        '.ytp-settings-button',

        // Quality button
        'button[aria-label*="Quality"]',
        'button[aria-label*="quality"]',
        '.quality-button',

        // Generic
        '[class*="quality"]',
        '[class*="settings"]'
    ];

    // Try each selector
    for (const selector of qualitySelectors) {
        try {
            const button = document.querySelector(selector);
            if (button && button.offsetParent !== null) {
                button.click();
                console.log('Clicked quality/settings button:', selector);

                // Wait a bit for menu to open, then try to select quality
                setTimeout(() => selectQualityFromMenu(targetQuality), 300);
                return true;
            }
        } catch (error) {
            // Continue to next selector
        }
    }

    return false;
}

// YouTube specific quality change
function changeYouTubeQuality(targetQuality) {
    // Click settings button
    const settingsButton = document.querySelector('.ytp-settings-button');
    if (!settingsButton) return false;

    settingsButton.click();

    // Wait for menu to open
    setTimeout(() => {
        // Click on Quality menu item
        const menuItems = document.querySelectorAll('.ytp-menuitem');
        let qualityMenuItem = null;

        for (const item of menuItems) {
            const label = item.querySelector('.ytp-menuitem-label');
            if (label && (label.textContent.includes('Quality') || label.textContent.includes('quality'))) {
                qualityMenuItem = item;
                break;
            }
        }

        if (qualityMenuItem) {
            qualityMenuItem.click();

            // Wait for quality submenu
            setTimeout(() => {
                const qualityOptions = document.querySelectorAll('.ytp-menuitem');

                // First pass: try to find exact match without "premium"
                let selectedOption = null;

                for (const option of qualityOptions) {
                    const label = option.querySelector('.ytp-menuitem-label');
                    if (label) {
                        const text = label.textContent.toLowerCase();

                        // Match quality
                        if (targetQuality === 'auto' && text.includes('auto')) {
                            selectedOption = option;
                            break;
                        } else if (text.includes(targetQuality + 'p')) {
                            // Prefer non-premium option
                            if (!text.includes('premium')) {
                                selectedOption = option;
                                break;
                            } else if (!selectedOption) {
                                // Fallback to premium if no regular option found
                                selectedOption = option;
                            }
                        }
                    }
                }

                if (selectedOption) {
                    selectedOption.click();
                    console.log('Set YouTube quality to', targetQuality === 'auto' ? 'Auto' : targetQuality + 'p');
                }

                // Close menu
                setTimeout(() => {
                    const video = document.querySelector('video');
                    if (video) video.click();
                }, 100);
            }, 200);
        }
    }, 200);

    return true;
}

// Select quality from opened menu (generic)
function selectQualityFromMenu(targetQuality) {
    // Look for quality options in the menu
    const qualityOptions = document.querySelectorAll('[role="menuitem"], .menu-item, [class*="quality"]');

    for (const option of qualityOptions) {
        const text = option.textContent.toLowerCase();

        if (targetQuality === 'auto' && text.includes('auto')) {
            option.click();
            console.log('Selected Auto quality');
            return true;
        } else if (text.includes(targetQuality + 'p')) {
            option.click();
            console.log('Selected', targetQuality + 'p');
            return true;
        }
    }

    return false;
}



// Apply speed to all video elements
function applySpeedToAllVideos() {
    const videos = document.querySelectorAll('video');
    videos.forEach(video => {
        applySpeedToVideo(video);
    });
}

// Apply speed to a specific video
function applySpeedToVideo(video) {
    if (video && !isNaN(currentSpeed)) {
        video.playbackRate = currentSpeed;

        // Create or update speed indicator
        updateSpeedIndicator(video);

        // Add event listeners if not already added
        if (!video.dataset.speedControllerInitialized) {
            video.dataset.speedControllerInitialized = 'true';

            // Show indicator when video is playing
            video.addEventListener('play', () => {
                showSpeedIndicator(video);
            });

            // Hide indicator after a delay
            video.addEventListener('playing', () => {
                setTimeout(() => hideSpeedIndicator(video), 2000);
            });
        }
    }
}

// Create speed indicator overlay
function createSpeedIndicator(video) {
    const indicator = document.createElement('div');
    indicator.className = 'vsc-speed-indicator';
    indicator.textContent = currentSpeed.toFixed(2) + 'x';

    // Style the indicator
    Object.assign(indicator.style, {
        position: 'absolute',
        top: '10px',
        right: '10px',
        background: 'rgba(0, 0, 0, 0.8)',
        color: 'white',
        padding: '8px 16px',
        borderRadius: '8px',
        fontSize: '14px',
        fontWeight: '600',
        fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        zIndex: '999999',
        pointerEvents: 'none',
        opacity: '0',
        transition: 'opacity 0.3s ease',
        boxShadow: '0 4px 12px rgba(0, 0, 0, 0.3)',
        backdropFilter: 'blur(10px)'
    });

    // Position relative to video
    const videoRect = video.getBoundingClientRect();
    const container = video.parentElement;

    // Check if parent has position set
    const parentPosition = window.getComputedStyle(container).position;
    if (parentPosition === 'static') {
        container.style.position = 'relative';
    }

    container.appendChild(indicator);
    speedIndicators.set(video, indicator);

    return indicator;
}

// Update speed indicator
function updateSpeedIndicator(video) {
    let indicator = speedIndicators.get(video);

    if (!indicator) {
        indicator = createSpeedIndicator(video);
    }

    indicator.textContent = currentSpeed.toFixed(2) + 'x';

    // Add color coding
    if (currentSpeed < 1) {
        indicator.style.background = 'rgba(59, 130, 246, 0.9)'; // Blue for slower
    } else if (currentSpeed > 1) {
        indicator.style.background = 'rgba(239, 68, 68, 0.9)'; // Red for faster
    } else {
        indicator.style.background = 'rgba(0, 0, 0, 0.8)'; // Black for normal
    }
}

// Show speed indicator
function showSpeedIndicator(video) {
    const indicator = speedIndicators.get(video);
    if (indicator) {
        indicator.style.opacity = '1';
    }
}

// Hide speed indicator
function hideSpeedIndicator(video) {
    const indicator = speedIndicators.get(video);
    if (indicator) {
        indicator.style.opacity = '0';
    }
}

// Observe for dynamically added videos
function observeVideoElements() {
    const observer = new MutationObserver((mutations) => {
        mutations.forEach((mutation) => {
            mutation.addedNodes.forEach((node) => {
                if (node.nodeName === 'VIDEO') {
                    applySpeedToVideo(node);
                } else if (node.querySelectorAll) {
                    const videos = node.querySelectorAll('video');
                    videos.forEach(video => applySpeedToVideo(video));
                }
            });
        });
    });

    observer.observe(document.body, {
        childList: true,
        subtree: true
    });
}

// Keyboard shortcuts handler
document.addEventListener('keydown', async (e) => {
    // Check for our keyboard shortcuts
    const isCtrlOrCmd = e.ctrlKey || e.metaKey;

    if (isCtrlOrCmd && e.shiftKey) {
        let newSpeed = currentSpeed;
        let handled = false;

        // Increase speed: Ctrl+Shift+> (Period key)
        if (e.key === '>' || e.key === '.') {
            newSpeed = Math.min(currentSpeed + 0.25, 4.0);
            handled = true;
        }
        // Decrease speed: Ctrl+Shift+< (Comma key)
        else if (e.key === '<' || e.key === ',') {
            newSpeed = Math.max(currentSpeed - 0.25, 0.25);
            handled = true;
        }
        // Reset speed: Ctrl+Shift+R
        else if (e.key === 'R' || e.key === 'r') {
            newSpeed = 1.0;
            handled = true;
        }

        if (handled) {
            e.preventDefault();
            e.stopPropagation();

            // Update speed
            currentSpeed = newSpeed;
            applySpeedToAllVideos();

            // Save to storage
            const domain = window.location.hostname;
            await chrome.storage.local.set({ [domain]: currentSpeed });

            // Notify popup
            try {
                chrome.runtime.sendMessage({
                    action: 'speedUpdated',
                    speed: currentSpeed
                });
            } catch (error) {
                // Popup might not be open
            }

            // Show indicators briefly
            const videos = document.querySelectorAll('video');
            videos.forEach(video => {
                showSpeedIndicator(video);
                setTimeout(() => hideSpeedIndicator(video), 1500);
            });
        }
    }
});

// Listen for keyboard commands from extension
chrome.commands?.onCommand?.addListener(async (command) => {
    let newSpeed = currentSpeed;

    switch (command) {
        case 'increase-speed':
            newSpeed = Math.min(currentSpeed + 0.25, 4.0);
            break;
        case 'decrease-speed':
            newSpeed = Math.max(currentSpeed - 0.25, 0.25);
            break;
        case 'reset-speed':
            newSpeed = 1.0;
            break;
    }

    currentSpeed = newSpeed;
    applySpeedToAllVideos();

    // Save to storage
    const domain = window.location.hostname;
    await chrome.storage.local.set({ [domain]: currentSpeed });

    // Notify popup
    try {
        chrome.runtime.sendMessage({
            action: 'speedUpdated',
            speed: currentSpeed
        });
    } catch (error) {
        // Popup might not be open
    }
});
