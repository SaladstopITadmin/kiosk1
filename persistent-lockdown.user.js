// ==UserScript==
// @name         Persistent Fullscreen & Lockdown (10-Tap Extreme Corner)
// @namespace    http://tampermonkey.net/
// @version      0.9
// @description  Automatic fullscreen with a secret 10-tap escape in the 100px bottom-right corner.
// @author       semicowman
// @match        *://*/*
// @grant        none
// ==/UserScript==

(function() {
    'use strict';

    const CONFIG = {
        requiredTaps: 10,
        cornerSize: 100,      // Hotzone size in pixels
        tapTimeout: 2000,     // Resets if more than 2s between taps
        lockdownActive: true
    };

    let tapCount = 0;
    let lastTapTime = 0;

    const Actions = {
        enterFullscreen() {
            if (CONFIG.lockdownActive && !document.fullscreenElement) {
                document.documentElement.requestFullscreen().catch(() => {});
            }
        },
        exitLockdown() {
            CONFIG.lockdownActive = false;
            if (document.fullscreenElement) {
                document.exitFullscreen();
            }
            console.log("Admin Mode: Lockdown Disabled.");
        }
    };

    const Sensors = {
        isInsideHotzone(touch) {
            const limitX = window.innerWidth - CONFIG.cornerSize;
            const limitY = window.innerHeight - CONFIG.cornerSize;
            return touch.clientX > limitX && touch.clientY > limitY;
        },

        handleTap(e) {
            const currentTime = new Date().getTime();
            const touch = e.changedTouches[0];
            console.log("tap");

            // 1. Check if tap is in the corner
            if (this.isInsideHotzone(touch)) {
                
                // 2. Check if too much time passed since last tap
                if (currentTime - lastTapTime > CONFIG.tapTimeout) {
                    tapCount = 1; 
                } else {
                    tapCount++;
                }

                lastTapTime = currentTime;
                console.log(`Tap ${tapCount}/${CONFIG.requiredTaps}`);

                // 3. Success check
                if (tapCount >= CONFIG.requiredTaps) {
                    Actions.exitLockdown();
                    tapCount = 0; // Reset after success
                }
            } else {
                // 4. RESET if tap is anywhere else on screen
                tapCount = 0;
                console.log("Out of bounds: Counter Reset");
            }
        }
    };

    // Lockdown Persistence
    window.addEventListener('click', Actions.enterFullscreen);
    window.addEventListener('keydown', Actions.enterFullscreen);
    document.addEventListener('fullscreenchange', Actions.enterFullscreen);
    document.addEventListener('contextmenu', e => e.preventDefault());

    // Secret Tap Listener (using touchend for clean tap detection)
    window.addEventListener('touchend', (e) => Sensors.handleTap(e));

    // Initial launch
    Actions.enterFullscreen();

})();