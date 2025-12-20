// ==UserScript==
// @name         Persistent Utilities
// @namespace    http://tampermonkey.net/
// @version      2.1
// @description  Modular script for UI restrictions (Right-click removal)
// @match        *://*/*
// @grant        none
// ==/UserScript==

(function() {
    'use strict';

    const Modules = {
        disableRightClick: {
            init() {
                document.addEventListener('contextmenu', this.prevent, true);
                console.log("Module: Right-click disabled.");
            },
            prevent(e) {
                e.preventDefault();
                e.stopPropagation();
            }
        }
    };

    const App = {
        start() {
            Modules.disableRightClick.init();
        }
    };

    App.start();
})();