// ==UserScript==
// @name         Persistent Fullscreen & Lockdown (Simplified)
// @namespace    http://tampermonkey.net/
// @version      1.2
// @match        *://*/*
// @grant        none
// ==/UserScript==

(function() {
    'use strict';

    const CFG = { taps: 10, size: 100, time: 2000, active: true };
    let counts = { left: 0, right: 0 }, lastTime = 0;

    const Actions = {
        manage(active) {
            CFG.active = active;
            if (active) {
                if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {});
            } else if (document.fullscreenElement) {
                document.exitFullscreen();
            }
            console.log("Lockdown:", CFG.active ? "ENABLED" : "DISABLED");
        }
    };

    const handle = (e) => {
        const point = e.changedTouches ? e.changedTouches[0] : e;
        const now = Date.now();
        const isBottom = point.clientY > window.innerHeight - CFG.size;
        const isRight = point.clientX > window.innerWidth - CFG.size;
        const isLeft = point.clientX < CFG.size;

        if (now - lastTime > CFG.time) counts = { left: 0, right: 0 };
        lastTime = now;

        if (isBottom && (isLeft || isRight)) {
            const side = isLeft ? 'left' : 'right';
            counts[side]++;
            counts[isLeft ? 'right' : 'left'] = 0; // Reset other side
            
            console.log(`${side} count: ${counts[side]}`);
            if (counts[side] >= CFG.taps) {
                Actions.manage(isLeft); // True if Left (lock), False if Right (unlock)
                counts = { left: 0, right: 0 };
            }
        } else {
            counts = { left: 0, right: 0 };
        }
    };

    ['touchend', 'mouseup'].forEach(ev => window.addEventListener(ev, handle));
    ['click', 'keydown', 'fullscreenchange'].forEach(ev => 
        window.addEventListener(ev, () => Actions.manage(CFG.active))
    );
    document.addEventListener('contextmenu', e => e.preventDefault());

    Actions.manage(true);
})();