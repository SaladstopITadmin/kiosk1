// ==UserScript==
// @name         saladstop-kiosk-utils
// @version      7.2
// @description  Kiosk utilities: Fixes multiple instances and React Enter key issues.
// @match        *://*order.atlas.kitchen*/*
// @grant        none
// ==/UserScript==

(function() {
    'use strict';

    // PREVENTION: Don't run if an instance already exists in this window
    if (window.oskInitialized) return;
    window.oskInitialized = true;

    const Modules = {
        forceFullscreen: {
            init() {
                const triggerFullscreen = () => {
                    if (!document.fullscreenElement) {
                        document.documentElement.requestFullscreen().catch(() => {});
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
                // Ensure no duplicate DOM elements exist
                const existing = document.getElementById('osk-main-container');
                if (existing) existing.remove();

                this.injectStyles();
                this.buildDOM();
                this.attachEvents();
                this.updateKeyLabels();
            },

            injectStyles() {
                const conf = this.STYLE_CONFIGS[this.currentStyle];
                const style = document.createElement('style');
                style.id = 'osk-styles';
                style.textContent = `
                    #osk-main-container {
                        position: fixed; bottom: 0; left: 0; width: 100%;
                        padding: ${conf.padding}; padding-bottom: calc(15px + env(safe-area-inset-bottom, 0px));
                        transform: translateY(100%); background: #121212; box-sizing: border-box;
                        z-index: 9999999; display: flex; flex-direction: column; gap: ${conf.containerGap};
                        box-shadow: 0 -10px 50px rgba(0,0,0,0.8); font-family: sans-serif;
                        transition: transform 0.2s ease-out; visibility: hidden; touch-action: none;
                    }
                    #osk-main-container.show { transform: translateY(0); visibility: visible; }
                    .osk-row { display: flex; gap: ${conf.keyGap}; width: 100%; justify-content: center; height: ${conf.keyHeight}; }
                    .osk-key {
                        background: #333639; color: #fff; border: 1px solid #444; border-radius: ${conf.radius};
                        flex: 1; font-size: ${conf.fontSize}; font-weight: 500; display: flex;
                        align-items: center; justify-content: center; position: relative; user-select: none;
                    }
                    .osk-key:active { background: #4a4d51 !important; transform: translateY(2px); }
                    .osk-key.shift-active { background: #00E5FF !important; color: #000 !important; }
                    .osk-key.wide { flex: 1.5; background: #45494e; }
                    .osk-key.space { flex: 6; background: #45494e; }
                    .osk-key.enter { background: #00E5FF; color: #000; flex: 2.5; }
                    .sub-char { position: absolute; top: 5px; right: 8px; font-size: 11px; opacity: 0.4; }
                `;
                document.head.appendChild(style);
            },

            setNativeValue(element, value) {
                const valueSetter = Object.getOwnPropertyDescriptor(element, 'value')?.set || Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), 'value')?.set;
                valueSetter?.call(element, value);
                element.dispatchEvent(new Event('input', { bubbles: true }));
            },

            handleAction(type, val) {
                const target = this.state.lastActiveInput;
                if (!target) return;
                
                if (type === 'insert') {
                    const start = target.selectionStart;
                    const newVal = target.value.slice(0, start) + val + target.value.slice(target.selectionEnd);
                    this.setNativeValue(target, newVal);
                    target.setSelectionRange(start + val.length, start + val.length);
                } else if (type === 'backspace') {
                    const start = target.selectionStart;
                    if (start > 0) {
                        const newVal = target.value.slice(0, start - 1) + target.value.slice(target.selectionEnd);
                        this.setNativeValue(target, newVal);
                        target.setSelectionRange(start - 1, start - 1);
                    }
                } else if (type === 'enter') {
                    // FORCE ENTER: Dispatch event with all possible identifiers
                    const opts = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true };
                    target.dispatchEvent(new KeyboardEvent('keydown', opts));
                    target.dispatchEvent(new KeyboardEvent('keypress', opts));
                    
                    // Specific fix for Atlas/React forms:
                    if (target.form) {
                        target.form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
                    }
                    
                    target.blur(); // Triggers "Search" in many kiosk apps
                    this.container.classList.remove('show');
                }
            },

            updateKeyLabels() {
                const isShifted = this.state.capsState > 0;
                const currentSet = this.state.isSymbols ? this.LAYOUTS.symbols : this.LAYOUTS.letters;
                this.state.keyButtonMap.forEach((row, r) => {
                    row.forEach((btn, c) => {
                        let char = currentSet[r][c];
                        if (!this.state.isSymbols) char = isShifted ? char.toUpperCase() : char.toLowerCase();
                        btn.textContent = char;
                    });
                });
            },

            buildDOM() {
                this.container = document.createElement('div');
                this.container.id = 'osk-main-container';
                
                this.LAYOUTS.letters.forEach((rowChars, r) => {
                    const rowDiv = document.createElement('div');
                    rowDiv.className = 'osk-row';
                    this.state.keyButtonMap[r] = [];
                    
                    rowChars.forEach((char, c) => {
                        const btn = document.createElement('button');
                        btn.className = 'osk-key';
                        btn.onmousedown = (e) => { e.preventDefault(); this.handleAction('insert', btn.textContent); };
                        this.state.keyButtonMap[r][c] = btn;
                        rowDiv.appendChild(btn);
                    });
                    this.container.appendChild(rowDiv);
                });

                // Bottom Controls Row
                const bot = document.createElement('div');
                bot.className = 'osk-row';
                
                const bs = document.createElement('button');
                bs.className = 'osk-key wide';
                bs.textContent = '⌫';
                bs.onmousedown = (e) => { e.preventDefault(); this.handleAction('backspace'); };
                
                const space = document.createElement('button');
                space.className = 'osk-key space';
                space.textContent = 'SPACE';
                space.onmousedown = (e) => { e.preventDefault(); this.handleAction('insert', ' '); };

                const ent = document.createElement('button');
                ent.className = 'osk-key enter';
                ent.textContent = 'ENTER';
                ent.onmousedown = (e) => { e.preventDefault(); this.handleAction('enter'); };

                bot.append(bs, space, ent);
                this.container.appendChild(bot);
                document.body.appendChild(this.container);
            },

            attachEvents() {
                document.addEventListener('focusin', (e) => {
                    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') {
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

    Modules.forceFullscreen.init();
    Modules.disableRightClick.init();
    Modules.onScreenKeyboard.init();
})();
