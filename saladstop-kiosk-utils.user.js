// ==UserScript==
// @name         saladstop-kiosk-utils
// @version      7.0
// @description  Kiosk utilities with switchable layouts, auto-fullscreen on tap, and no right-click.
// @match        *://*order.atlas.kitchen*/*
// @grant        none
// ==/UserScript==

(function() {
    'use strict';

    const Modules = {
        forceFullscreen: {
            init() {
                const triggerFullscreen = () => {
                    if (!document.fullscreenElement) {
                        document.documentElement.requestFullscreen()
                            .catch(err => {
                                console.warn(`Fullscreen failed: ${err.message}`);
                            });
                    }
                };
                
                document.addEventListener('click', triggerFullscreen);
                document.addEventListener('touchstart', triggerFullscreen);
            }
        },

        disableRightClick: {
            init() {
                document.addEventListener('contextmenu', e => { 
                    e.preventDefault(); 
                    e.stopPropagation(); 
                }, true);
            }
        },

        onScreenKeyboard: {
            currentStyle: 'modern',

            STYLE_CONFIGS: {
                compact: { containerGap: '4px', keyGap: '4px', padding: '8px 10px', radius: '4px', keyHeight: '52px', fontSize: '20px' },
                balanced: { containerGap: '12px', keyGap: '10px', padding: '15px 20px', radius: '10px', keyHeight: '58px', fontSize: '22px' },
                modern: { containerGap: '18px', keyGap: '18px', padding: '25px 35px', radius: '20px', keyHeight: '65px', fontSize: '24px' }
            },

            state: {
                lastActiveInput: null,
                isSymbols: false,
                capsState: 1, 
                keyButtonMap: [],
                capsTimer: null,
                backspaceInterval: null,
                backspaceTimeout: null
            },

            NUM_SYMBOLS: { "1":"!", "2":"@", "3":"#", "4":"$", "5":"%", "6":"^", "7":"&", "8":"*", "9":"(", "0":")" },

            LAYOUTS: {
                letters: [
                    ["1","2","3","4","5","6","7","8","9","0"],
                    ["Q","W","E","R","T","Y","U","I","O","P"],
                    ["A","S","D","F","G","H","J","K","L"],
                    ["Z","X","C","V","B","N","M"]
                ],
                symbols: [
                    ["1","2","3","4","5","6","7","8","9","0"],
                    ["@","#","$","_","&","-","+","(",")","/"],
                    ["*","\"","'",":",";","!","?","\\","|"],
                    ["<",">","=","{","}","[","]"]
                ]
            },

            init() {
                this.injectStyles();
                this.buildDOM();
                this.attachEvents();
                this.updateKeyLabels();
            },

            injectStyles() {
                const conf = this.STYLE_CONFIGS[this.currentStyle] || this.STYLE_CONFIGS.balanced;
                const style = document.createElement('style');
                style.textContent = `
                    :root {
                        --osk-gap: ${conf.containerGap};
                        --osk-key-gap: ${conf.keyGap};
                        --osk-pad: ${conf.padding};
                        --osk-radius: ${conf.radius};
                        --osk-height: ${conf.keyHeight};
                        --osk-font: ${conf.fontSize};
                    }
                    #osk-main-container {
                        position: fixed;
                        bottom: 0;
                        left: 0;
                        width: 100%;
                        padding: var(--osk-pad);
                        padding-bottom: calc(15px + env(safe-area-inset-bottom, 0px));
                        transform: translateY(100%);
                        background: #121212;
                        box-sizing: border-box;
                        z-index: 2147483647;
                        display: flex;
                        flex-direction: column;
                        gap: var(--osk-gap);
                        box-shadow: 0 -10px 50px rgba(0,0,0,0.8);
                        font-family: 'Roboto', sans-serif;
                        transition: transform 0.25s cubic-bezier(0, 0, 0.2, 1);
                        visibility: hidden;
                        touch-action: none;
                    }
                    #osk-main-container.show { transform: translateY(0); visibility: visible; }
                    .osk-row { display: flex; gap: var(--osk-key-gap); width: 100%; justify-content: center; height: var(--osk-height); }
                    .osk-key {
                        background: #333639; color: #fff; border: 1px solid #444;
                        border-radius: var(--osk-radius);
                        flex: 1; cursor: pointer; font-size: var(--osk-font); font-weight: 500;
                        display: flex; align-items: center; justify-content: center; position: relative;
                        user-select: none; -webkit-tap-highlight-color: transparent;
                        box-shadow: 0 3px 0 rgba(0,0,0,0.4);
                        transition: background 0.1s;
                    }
                    .osk-key:active { background: #4a4d51 !important; transform: translateY(2px); box-shadow: 0 1px 0 rgba(0,0,0,0.4); }
                    .osk-key .sub-char { position: absolute; top: 5px; right: 8px; font-size: 11px; color: rgba(255,255,255,0.3); font-weight: normal; }
                    .caps-indicator { position: absolute; right: 10px; top: 50%; transform: translateY(-50%); width: 8px; height: 8px; border-radius: 50%; background: #FFFFFF; border: 1px solid rgba(0, 0, 0, 0.2); transition: background 0.2s ease; }
                    .caps-locked .caps-indicator { background: #00E5FF; box-shadow: 0 0 5px rgba(0, 229, 255, 0.5); }
                    .osk-spacer { flex: 0.6; pointer-events: none; }
                    .osk-key.shift-active { background: #00E5FF !important; color: #000 !important; border-color: #00E5FF; }
                    .osk-key.wide { flex: 1.5; background: #45494e; font-size: 16px; }
                    .osk-key.space { flex: 6; background: #45494e; }
                    .osk-key.enter { background: #00E5FF; color: #000; flex: 2.5; font-weight: bold; border-color: #00E5FF; }
                    .osk-key.punctuation { background: #333639; flex: 1.1; font-weight: bold; }
                `;
                document.head.appendChild(style);
            },

            setNativeValue(element, value) {
                const valueSetter = Object.getOwnPropertyDescriptor(element, 'value')?.set ||
                                    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), 'value')?.set;
                valueSetter?.call(element, value);
                element.dispatchEvent(new Event('input', { bubbles: true }));
                element.dispatchEvent(new Event('change', { bubbles: true }));
            },

            handleAction(type, val) {
                const target = this.state.lastActiveInput;
                if (!target) return;
                target.focus();
                const start = target.selectionStart, end = target.selectionEnd;
                if (type === 'insert') {
                    const newVal = target.value.slice(0, start) + val + target.value.slice(end);
                    this.setNativeValue(target, newVal);
                    target.setSelectionRange(start + val.length, start + val.length);
                    if (this.state.capsState === 1 && !this.state.isSymbols) {
                        this.state.capsState = 0;
                        this.updateKeyLabels();
                    }
                } else if (type === 'backspace') {
                    if (start > 0 || start !== end) {
                        const s = start === end ? start - 1 : start;
                        const newVal = target.value.slice(0, s) + target.value.slice(end);
                        this.setNativeValue(target, newVal);
                        target.setSelectionRange(s, s);
                    }
                } else if (type === 'enter') {
                    const ev = { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true };
                    target.dispatchEvent(new KeyboardEvent('keydown', ev));
                    target.dispatchEvent(new KeyboardEvent('keyup', ev));
                    if (target.form) target.form.requestSubmit();
                }
            },

            updateKeyLabels() {
                const isShifted = this.state.capsState > 0;
                const currentSet = this.state.isSymbols ? this.LAYOUTS.symbols : this.LAYOUTS.letters;
                const capsBtn = document.getElementById('osk-caps-toggle');
                const modeBtn = document.getElementById('osk-mode-toggle');
                if (modeBtn) modeBtn.textContent = this.state.isSymbols ? 'ABC' : '?123';
                if (capsBtn) {
                    capsBtn.classList.remove('shift-active', 'caps-locked');
                    if (this.state.capsState === 1) capsBtn.classList.add('shift-active');
                    else if (this.state.capsState === 2) capsBtn.classList.add('caps-locked');
                    capsBtn.style.visibility = this.state.isSymbols ? 'hidden' : 'visible';
                }
                for (let r = 0; r < 4; r++) {
                    const rowChars = currentSet[r];
                    for (let c = 0; c < rowChars.length; c++) {
                        let char = rowChars[c];
                        const btn = this.state.keyButtonMap[r][c];
                        if (r === 0 && !this.state.isSymbols && this.NUM_SYMBOLS[char]) {
                            const sym = this.NUM_SYMBOLS[char];
                            const main = isShifted ? sym : char;
                            const sub = isShifted ? char : sym;
                            btn.innerHTML = `${main}<span class="sub-char">${sub}</span>`;
                        } else {
                            btn.innerHTML = "";
                            if (!this.state.isSymbols) {
                                char = isShifted ? char.toUpperCase() : char.toLowerCase();
                            }
                            btn.textContent = char;
                        }
                    }
                }
            },

            startSmartBackspace() {
                this.handleAction('backspace');
                let currentDelay = 500;
                const repeat = () => {
                    this.handleAction('backspace');
                    currentDelay = Math.max(40, currentDelay * 0.75);
                    this.state.backspaceInterval = setTimeout(repeat, currentDelay);
                };
                this.state.backspaceTimeout = setTimeout(repeat, currentDelay);
            },

            stopSmartBackspace() {
                clearTimeout(this.state.backspaceTimeout);
                clearTimeout(this.state.backspaceInterval);
            },

            buildDOM() {
                this.container = document.createElement('div');
                this.container.id = 'osk-main-container';
                this.container.onmousedown = (e) => { e.preventDefault(); e.stopPropagation(); };
                const layouts = this.state.isSymbols ? this.LAYOUTS.symbols : this.LAYOUTS.letters;
                layouts.forEach((rowChars, r) => {
                    const rowDiv = document.createElement('div');
                    rowDiv.className = 'osk-row';
                    this.state.keyButtonMap[r] = [];
                    if (r === 2) {
                        const s1 = document.createElement('div'); s1.className = 'osk-spacer'; rowDiv.appendChild(s1);
                    }
                    if (r === 3) {
                        const caps = document.createElement('button');
                        caps.className = 'osk-key wide';
                        caps.id = 'osk-caps-toggle';
                        caps.innerHTML = '↑<div class="caps-indicator"></div>';
                        caps.onmousedown = (e) => {
                            e.preventDefault();
                            if (this.state.capsState === 2) {
                                this.state.capsState = 0;
                                this.updateKeyLabels();
                                return;
                            }
                            this.state.capsTimer = setTimeout(() => {
                                this.state.capsState = 2;
                                this.updateKeyLabels();
                                this.state.capsTimer = null;
                            }, 500);
                        };
                        caps.onmouseup = (e) => {
                            e.preventDefault();
                            if (this.state.capsTimer) {
                                clearTimeout(this.state.capsTimer);
                                this.state.capsState = (this.state.capsState === 1) ? 0 : 1;
                                this.updateKeyLabels();
                            }
                        };
                        rowDiv.appendChild(caps);
                    }
                    rowChars.forEach((char, c) => {
                        const btn = this.createKey(char, (e) => {
                            const val = e.target.childNodes[0].textContent || e.target.textContent;
                            this.handleAction('insert', val);
                        });
                        this.state.keyButtonMap[r][c] = btn;
                        rowDiv.appendChild(btn);
                    });
                    if (r === 2) {
                        const s2 = document.createElement('div'); s2.className = 'osk-spacer'; rowDiv.appendChild(s2);
                    }
                    if (r === 3) {
                        const bs = this.createKey('⌫', null, 'wide');
                        bs.onmousedown = (e) => { e.preventDefault(); this.startSmartBackspace(); };
                        bs.onmouseup = (e) => { e.preventDefault(); this.stopSmartBackspace(); };
                        bs.onmouseleave = (e) => { e.preventDefault(); this.stopSmartBackspace(); };
                        rowDiv.appendChild(bs);
                    }
                    this.container.appendChild(rowDiv);
                });

                const bot = document.createElement('div');
                bot.className = 'osk-row';
                const sym = this.createKey('?123', () => {
                    this.state.isSymbols = !this.state.isSymbols;
                    this.updateKeyLabels();
                }, 'wide');
                sym.id = 'osk-mode-toggle';
                bot.appendChild(sym);
                bot.appendChild(this.createKey(',', () => this.handleAction('insert', ','), 'punctuation'));
                bot.appendChild(this.createKey(' ', () => this.handleAction('insert', ' '), 'space'));
                bot.appendChild(this.createKey('.', () => this.handleAction('insert', '.'), 'punctuation'));
                bot.appendChild(this.createKey('Enter', () => this.handleAction('enter'), 'enter'));
                this.container.appendChild(bot);
                document.documentElement.appendChild(this.container);
            },

            createKey(text, cb, cls = '') {
                const b = document.createElement('button');
                b.className = `osk-key ${cls}`;
                b.textContent = text;
                if (cb) b.onmousedown = (e) => { e.preventDefault(); cb(e); };
                return b;
            },

            attachEvents() {
                document.addEventListener('focusin', (e) => {
                    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.contentEditable === "true") {
                        e.target.setAttribute('inputmode', 'none');
                        this.state.lastActiveInput = e.target;
                        this.container.classList.add('show');
                    }
                });
                document.addEventListener('mousedown', (e) => {
                    if (!this.container.contains(e.target) && !['INPUT', 'TEXTAREA'].includes(e.target.tagName)) {
                        this.container.classList.remove('show');
                        this.state.lastActiveInput = null;
                    }
                });
            }
        }
    };

    const App = { 
        start() { 
            Modules.forceFullscreen.init(); 
            Modules.disableRightClick.init(); 
            Modules.onScreenKeyboard.init(); 
        } 
    };

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => App.start());
    else App.start();
})();// ==UserScript==
// @name         saladstop-kiosk-utils
// @version      7.1
// @description  Kiosk utilities: fullscreen on tap, disable right-click, and improved on-screen keyboard.
// @match        *://*order.atlas.kitchen*/*
// @grant        none
// ==/UserScript==

(function() {
    'use strict';

    const Modules = {
        forceFullscreen: {
            init() {
                const triggerFullscreen = () => {
                    if (!document.fullscreenElement) {
                        document.documentElement.requestFullscreen()
                            .catch(err => {
                                console.warn(`Fullscreen failed: ${err.message}`);
                            });
                    }
                };
                document.addEventListener('click', triggerFullscreen);
                document.addEventListener('touchstart', triggerFullscreen, { passive: true });
            }
        },

        disableRightClick: {
            init() {
                document.addEventListener('contextmenu', e => {
                    e.preventDefault();
                    e.stopPropagation();
                }, true);
            }
        },

        onScreenKeyboard: {
            currentStyle: 'modern',
            STYLE_CONFIGS: {
                compact: { containerGap: '4px', keyGap: '4px', padding: '8px 10px', radius: '4px', keyHeight: '52px', fontSize: '20px' },
                balanced: { containerGap: '12px', keyGap: '10px', padding: '15px 20px', radius: '10px', keyHeight: '58px', fontSize: '22px' },
                modern: { containerGap: '18px', keyGap: '18px', padding: '25px 35px', radius: '20px', keyHeight: '65px', fontSize: '24px' }
            },
            state: {
                lastActiveInput: null,
                isSymbols: false,
                capsState: 1, // 0: lower, 1: shift, 2: caps lock
                keyButtonMap: [],
                capsTimer: null,
                backspaceInterval: null,
                backspaceTimeout: null
            },
            NUM_SYMBOLS: { "1":"!", "2":"@", "3":"#", "4":"$", "5":"%", "6":"^", "7":"&", "8":"*", "9":"(", "0":")" },
            LAYOUTS: {
                letters: [
                    ["1","2","3","4","5","6","7","8","9","0"],
                    ["Q","W","E","R","T","Y","U","I","O","P"],
                    ["A","S","D","F","G","H","J","K","L"],
                    ["Z","X","C","V","B","N","M"]
                ],
                symbols: [
                    ["1","2","3","4","5","6","7","8","9","0"],
                    ["@","#","$","_","&","-","+","(",")","/"],
                    ["*","\"","'",":",";","!","?","\\","|"],
                    ["<",">","=","{","}","[","]"]
                ]
            },

            init() {
                this.injectStyles();
                this.buildDOM();
                this.attachEvents();
                this.updateKeyLabels();
            },

            injectStyles() {
                const conf = this.STYLE_CONFIGS[this.currentStyle] || this.STYLE_CONFIGS.balanced;
                const style = document.createElement('style');
                style.textContent = `
                    :root {
                        --osk-gap: ${conf.containerGap};
                        --osk-key-gap: ${conf.keyGap};
                        --osk-pad: ${conf.padding};
                        --osk-radius: ${conf.radius};
                        --osk-height: ${conf.keyHeight};
                        --osk-font: ${conf.fontSize};
                    }
                    #osk-main-container {
                        position: fixed;
                        bottom: 0;
                        left: 0;
                        width: 100%;
                        padding: var(--osk-pad);
                        padding-bottom: calc(15px + env(safe-area-inset-bottom, 0px));
                        transform: translateY(100%);
                        background: #121212;
                        box-sizing: border-box;
                        z-index: 2147483647;
                        display: flex;
                        flex-direction: column;
                        gap: var(--osk-gap);
                        box-shadow: 0 -10px 50px rgba(0,0,0,0.8);
                        font-family: 'Roboto', sans-serif;
                        transition: transform 0.25s cubic-bezier(0, 0, 0.2, 1);
                        visibility: hidden;
                        touch-action: none;
                    }
                    #osk-main-container.show {
                        transform: translateY(0);
                        visibility: visible;
                    }
                    .osk-row {
                        display: flex;
                        gap: var(--osk-key-gap);
                        width: 100%;
                        justify-content: center;
                        height: var(--osk-height);
                    }
                    .osk-key {
                        background: #333639;
                        color: #fff;
                        border: 1px solid #444;
                        border-radius: var(--osk-radius);
                        flex: 1;
                        cursor: pointer;
                        font-size: var(--osk-font);
                        font-weight: 500;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        position: relative;
                        user-select: none;
                        -webkit-tap-highlight-color: transparent;
                        box-shadow: 0 3px 0 rgba(0,0,0,0.4);
                        transition: background 0.1s;
                    }
                    .osk-key:active {
                        background: #4a4d51 !important;
                        transform: translateY(2px);
                        box-shadow: 0 1px 0 rgba(0,0,0,0.4);
                    }
                    .osk-key .sub-char {
                        position: absolute;
                        top: 5px;
                        right: 8px;
                        font-size: 11px;
                        color: rgba(255,255,255,0.3);
                        font-weight: normal;
                    }
                    .caps-indicator {
                        position: absolute;
                        right: 10px;
                        top: 50%;
                        transform: translateY(-50%);
                        width: 8px;
                        height: 8px;
                        border-radius: 50%;
                        background: #FFFFFF;
                        border: 1px solid rgba(0, 0, 0, 0.2);
                        transition: background 0.2s ease;
                    }
                    .caps-locked .caps-indicator {
                        background: #00E5FF;
                        box-shadow: 0 0 5px rgba(0, 229, 255, 0.5);
                    }
                    .osk-spacer { flex: 0.6; pointer-events: none; }
                    .osk-key.shift-active { background: #00E5FF !important; color: #000 !important; border-color: #00E5FF; }
                    .osk-key.wide { flex: 1.5; background: #45494e; font-size: 16px; }
                    .osk-key.space { flex: 6; background: #45494e; }
                    .osk-key.enter { background: #00E5FF; color: #000; flex: 2.5; font-weight: bold; border-color: #00E5FF; }
                    .osk-key.punctuation { background: #333639; flex: 1.1; font-weight: bold; }
                `;
                document.head.appendChild(style);
            },

            setNativeValue(element, value) {
                const valueSetter = Object.getOwnPropertyDescriptor(element, 'value')?.set || Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), 'value')?.set;
                valueSetter?.call(element, value);
                element.dispatchEvent(new Event('input', { bubbles: true }));
                element.dispatchEvent(new Event('change', { bubbles: true }));
            },

            handleAction(type, val) {
                const target = this.state.lastActiveInput;
                if (!target) return;
                target.focus();
                const start = target.selectionStart, end = target.selectionEnd;

                if (type === 'insert') {
                    const newVal = target.value.slice(0, start) + val + target.value.slice(end);
                    this.setNativeValue(target, newVal);
                    target.setSelectionRange(start + val.length, start + val.length);
                    if (this.state.capsState === 1 && !this.state.isSymbols) {
                        this.state.capsState = 0;
                        this.updateKeyLabels();
                    }
                } else if (type === 'backspace') {
                    if (start > 0 || start !== end) {
                        const s = start === end ? start - 1 : start;
                        const newVal = target.value.slice(0, s) + target.value.slice(end);
                        this.setNativeValue(target, newVal);
                        target.setSelectionRange(s, s);
                    }
                } else if (type === 'enter') {
                    // Optimized Enter logic for modern frameworks
                    const evData = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true };
                    target.dispatchEvent(new KeyboardEvent('keydown', evData));
                    target.dispatchEvent(new KeyboardEvent('keypress', evData));
                    target.dispatchEvent(new KeyboardEvent('keyup', evData));
                    
                    if (target.form) {
                        if (typeof target.form.requestSubmit === 'function') {
                            target.form.requestSubmit();
                        } else {
                            target.form.submit();
                        }
                    } else {
                        // If no form, blur often triggers the "Confirm/Search" in Atlas apps
                        target.blur();
                    }
                    this.container.classList.remove('show');
                }
            },

            updateKeyLabels() {
                const isShifted = this.state.capsState > 0;
                const currentSet = this.state.isSymbols ? this.LAYOUTS.symbols : this.LAYOUTS.letters;
                const capsBtn = document.getElementById('osk-caps-toggle');
                const modeBtn = document.getElementById('osk-mode-toggle');

                if (modeBtn) modeBtn.textContent = this.state.isSymbols ? 'ABC' : '?123';
                if (capsBtn) {
                    capsBtn.classList.remove('shift-active', 'caps-locked');
                    if (this.state.capsState === 1) capsBtn.classList.add('shift-active');
                    else if (this.state.capsState === 2) capsBtn.classList.add('caps-locked');
                    capsBtn.style.visibility = this.state.isSymbols ? 'hidden' : 'visible';
                }

                for (let r = 0; r < 4; r++) {
                    const rowChars = currentSet[r];
                    for (let c = 0; c < rowChars.length; c++) {
                        let char = rowChars[c];
                        const btn = this.state.keyButtonMap[r][c];
                        if (r === 0 && !this.state.isSymbols && this.NUM_SYMBOLS[char]) {
                            const sym = this.NUM_SYMBOLS[char];
                            const main = isShifted ? sym : char;
                            const sub = isShifted ? char : sym;
                            btn.innerHTML = `${main}<span class="sub-char">${sub}</span>`;
                        } else {
                            btn.innerHTML = "";
                            if (!this.state.isSymbols) {
                                char = isShifted ? char.toUpperCase() : char.toLowerCase();
                            }
                            btn.textContent = char;
                        }
                    }
                }
            },

            startSmartBackspace() {
                this.handleAction('backspace');
                let currentDelay = 500;
                const repeat = () => {
                    this.handleAction('backspace');
                    currentDelay = Math.max(40, currentDelay * 0.75);
                    this.state.backspaceInterval = setTimeout(repeat, currentDelay);
                };
                this.state.backspaceTimeout = setTimeout(repeat, currentDelay);
            },

            stopSmartBackspace() {
                clearTimeout(this.state.backspaceTimeout);
                clearTimeout(this.state.backspaceInterval);
            },

            buildDOM() {
                this.container = document.createElement('div');
                this.container.id = 'osk-main-container';
                this.container.onmousedown = (e) => { e.preventDefault(); e.stopPropagation(); };

                const layouts = this.state.isSymbols ? this.LAYOUTS.symbols : this.LAYOUTS.letters;
                layouts.forEach((rowChars, r) => {
                    const rowDiv = document.createElement('div');
                    rowDiv.className = 'osk-row';
                    this.state.keyButtonMap[r] = [];

                    if (r === 2) {
                        const s1 = document.createElement('div');
                        s1.className = 'osk-spacer';
                        rowDiv.appendChild(s1);
                    }

                    if (r === 3) {
                        const caps = document.createElement('button');
                        caps.className = 'osk-key wide';
                        caps.id = 'osk-caps-toggle';
                        caps.innerHTML = '↑<div class="caps-indicator"></div>';
                        caps.onmousedown = (e) => {
                            e.preventDefault();
                            if (this.state.capsState === 2) {
                                this.state.capsState = 0;
                                this.updateKeyLabels();
                                return;
                            }
                            this.state.capsTimer = setTimeout(() => {
                                this.state.capsState = 2;
                                this.updateKeyLabels();
                                this.state.capsTimer = null;
                            }, 500);
                        };
                        caps.onmouseup = (e) => {
                            e.preventDefault();
                            if (this.state.capsTimer) {
                                clearTimeout(this.state.capsTimer);
                                this.state.capsState = (this.state.capsState === 1) ? 0 : 1;
                                this.updateKeyLabels();
                            }
                        };
                        rowDiv.appendChild(caps);
                    }

                    rowChars.forEach((char, c) => {
                        const btn = this.createKey(char, (e) => {
                            const val = e.target.childNodes[0].textContent || e.target.textContent;
                            this.handleAction('insert', val);
                        });
                        this.state.keyButtonMap[r][c] = btn;
                        rowDiv.appendChild(btn);
                    });

                    if (r === 2) {
                        const s2 = document.createElement('div');
                        s2.className = 'osk-spacer';
                        rowDiv.appendChild(s2);
                    }

                    if (r === 3) {
                        const bs = this.createKey('⌫', null, 'wide');
                        bs.onmousedown = (e) => { e.preventDefault(); this.startSmartBackspace(); };
                        bs.onmouseup = (e) => { e.preventDefault(); this.stopSmartBackspace(); };
                        bs.onmouseleave = (e) => { e.preventDefault(); this.stopSmartBackspace(); };
                        rowDiv.appendChild(bs);
                    }

                    this.container.appendChild(rowDiv);
                });

                const bot = document.createElement('div');
                bot.className = 'osk-row';
                const sym = this.createKey('?123', () => {
                    this.state.isSymbols = !this.state.isSymbols;
                    this.updateKeyLabels();
                }, 'wide');
                sym.id = 'osk-mode-toggle';
                bot.appendChild(sym);
                bot.appendChild(this.createKey(',', () => this.handleAction('insert', ','), 'punctuation'));
                bot.appendChild(this.createKey(' ', () => this.handleAction('insert', ' '), 'space'));
                bot.appendChild(this.createKey('.', () => this.handleAction('insert', '.'), 'punctuation'));
                bot.appendChild(this.createKey('Enter', () => this.handleAction('enter'), 'enter'));
                this.container.appendChild(bot);
                document.documentElement.appendChild(this.container);
            },

            createKey(text, cb, cls = '') {
                const b = document.createElement('button');
                b.className = `osk-key ${cls}`;
                b.textContent = text;
                if (cb) b.onmousedown = (e) => { e.preventDefault(); cb(e); };
                return b;
            },

            attachEvents() {
                document.addEventListener('focusin', (e) => {
                    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.contentEditable === "true") {
                        // Prevent native mobile keyboard from popping up
                        e.target.setAttribute('inputmode', 'none');
                        this.state.lastActiveInput = e.target;
                        this.container.classList.add('show');
                    }
                });

                document.addEventListener('mousedown', (e) => {
                    if (this.container && !this.container.contains(e.target) && !['INPUT', 'TEXTAREA'].includes(e.target.tagName)) {
                        this.container.classList.remove('show');
                    }
                });
            }
        }
    };

    const App = {
        start() {
            Modules.forceFullscreen.init();
            Modules.disableRightClick.init();
            Modules.onScreenKeyboard.init();
        }
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => App.start());
    } else {
        App.start();
    }
})();
