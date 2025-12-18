// ==UserScript==
// @name         Persistent Fullscreen & Lockdown (No Alerts)
// @namespace    http://tampermonkey.net/
// @version      0.6
// @description  Automatic fullscreen with a secret 10s 4-finger hold escape. No popups.
// @author       semicowman
// @match        *://*/*
// @grant        none
// ==/UserScript==

(function() {
    'use strict';

    const CONFIG = {
        holdTime: 10000,
        requiredFingers: 4,
        lockdownActive: true
    };

    let holdTimer = null;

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
            // Silent confirmation for the admin
            console.log("Admin Mode: Lockdown Disabled.");
        }
    };

    const Sensors = {
        isInBufferZone(touches) {
            const width = window.innerWidth;
            const height = window.innerHeight;
            return Array.from(touches).every(t => t.clientX > width/2 && t.clientY > height/2);
        },
        startHoldTimer(e) {
            if (e.touches.length === CONFIG.requiredFingers && this.isInBufferZone(e.touches)) {
                holdTimer = setTimeout(() => Actions.exitLockdown(), CONFIG.holdTime);
            }
        },
        cancelHoldTimer() {
            if (holdTimer) {
                clearTimeout(holdTimer);
                holdTimer = null;
            }
        }
    };

    window.addEventListener('click', Actions.enterFullscreen);
    window.addEventListener('keydown', Actions.enterFullscreen);
    document.addEventListener('fullscreenchange', Actions.enterFullscreen);
    document.addEventListener('contextmenu', e => e.preventDefault());

    window.addEventListener('touchstart', (e) => Sensors.startHoldTimer(e));
    window.addEventListener('touchend', () => Sensors.cancelHoldTimer());
    window.addEventListener('touchmove', (e) => {
        if (e.touches.length !== CONFIG.requiredFingers || !Sensors.isInBufferZone(e.touches)) {
            Sensors.cancelHoldTimer();
        }
    });

    Actions.enterFullscreen();
})();