// ==UserScript==
// @name         Persistent Fullscreen & Lockdown (Universal Input)
// @namespace    http://tampermonkey.net/
// @version      1.0
// @description  Automatic fullscreen with a secret 10-click/tap escape.
// @author       semicowman
// @match        *://*/*
// @grant        none
// ==/UserScript==

(function() {
    'use strict';

    const CONFIG = {
        requiredTaps: 10,
        cornerSize: 100,      // Hotzone size in pixels
        tapTimeout: 2000,     // Resets if more than 2s between inputs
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
            alert("Lockdown Disabled");
        }
    };

    const Sensors = {
        handleInput(e) {
            // Check for touch coordinates first, fallback to mouse
            const clientX = e.changedTouches ? e.changedTouches[0].clientX : e.clientX;
            const clientY = e.changedTouches ? e.changedTouches[0].clientY : e.clientY;
            
            const limitX = window.innerWidth - CONFIG.cornerSize;
            const limitY = window.innerHeight - CONFIG.cornerSize;
            const currentTime = new Date().getTime();

            // 1. Check if input is in the bottom-right corner
            if (clientX > limitX && clientY > limitY) {
                
                if (currentTime - lastTapTime > CONFIG.tapTimeout) {
                    tapCount = 1; 
                } else {
                    tapCount++;
                }

                lastTapTime = currentTime;
                console.log(`Input registered: ${tapCount}/${CONFIG.requiredTaps}`);

                if (tapCount >= CONFIG.requiredTaps) {
                    Actions.exitLockdown();
                    tapCount = 0;
                }
            } else {
                // 2. Reset if clicking anywhere else
                if (tapCount > 0) {
                    tapCount = 0;
                    console.log("Out of bounds: Counter Reset");
                }
            }
        }
    };

    // Listen for BOTH touch and mouse
    window.addEventListener('touchend', (e) => Sensors.handleInput(e), { passive: false });
    window.addEventListener('mouseup', (e) => Sensors.handleInput(e));

    // Fullscreen triggers
    window.addEventListener('click', Actions.enterFullscreen);
    window.addEventListener('keydown', Actions.enterFullscreen);
    document.addEventListener('fullscreenchange', Actions.enterFullscreen);
    document.addEventListener('contextmenu', e => e.preventDefault());

    Actions.enterFullscreen();
})();