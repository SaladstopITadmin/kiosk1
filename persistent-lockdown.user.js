// ==UserScript==
// @name         Persistent Fullscreen & Lockdown
// @namespace    http://tampermonkey.net/
// @version      0.4
// @description  Automatically re-enters fullscreen after refresh/redirect on first click
// @author       semicowman
// @match        *://*/*
// @grant        none
// @downloadURL  https://gist.github.com/semicowman/bbbd71e36c86af73264708e9f23a7164/raw/persistent-lockdown.user.js
// @updateURL    https://gist.github.com/semicowman/bbbd71e36c86af73264708e9f23a7164/raw/persistent-lockdown.user.js
// ==/UserScript==

(function() {
    'use strict';

    document.addEventListener('contextmenu', e => e.preventDefault());

    const forceFullscreen = () => {
        if (!document.fullscreenElement) {
            document.documentElement.requestFullscreen().catch(err => {});
        }
    };

    window.addEventListener('click', forceFullscreen);
    window.addEventListener('keydown', forceFullscreen);

    document.addEventListener('fullscreenchange', () => {
        if (!document.fullscreenElement) {
            forceFullscreen();
        }
    });

    forceFullscreen();
})();