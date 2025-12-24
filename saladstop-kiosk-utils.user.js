// ==UserScript==
// @name         saladstop-kiosk-utils
// @version      7.7
// @description  Kiosk utilities: React-state persistent input and click-to-submit.
// @match        *://*order.atlas.kitchen*/*
// @grant        none
// @downloadURL https://gist.github.com/semicowman/bbbd71e36c86af73264708e9f23a7164/raw/saladstop-kiosk-utils.user.js
// @updateURL   https://gist.github.com/semicowman/bbbd71e36c86af73264708e9f23a7164/raw/saladstop-kiosk-utils.user.js
// ==/UserScript==

(function() {
    'use strict';

    if (window.oskInitialized) return;
    window.oskInitialized = true;

    const Modules = {
        forceFullscreen: {
            init() {
                const trigger = () => { if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => {}); };
                document.addEventListener('click', trigger);
                document.addEventListener('touchstart', trigger, { passive: true });
            }
        },

        disableRightClick: {
            init() { document.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); }, true); }
        },

        onScreenKeyboard: {
            state: { lastActiveInput: null, capsState: 1 },

            init() {
                const el = document.getElementById('osk-main-container');
                if (el) el.remove();
                this.injectStyles();
                this.buildDOM();
                this.attachEvents();
            },

            injectStyles() {
                const style = document.createElement('style');
                style.textContent = `
                    #osk-main-container {
                        position: fixed; bottom: 0; left: 0; width: 100%;
                        padding: 20px; padding-bottom: calc(25px + env(safe-area-inset-bottom, 0px));
                        transform: translateY(100%); background: #121212; box-sizing: border-box;
                        z-index: 2147483647; display: flex; flex-direction: column; gap: 10px;
                        box-shadow: 0 -10px 50px rgba(0,0,0,0.8); font-family: sans-serif;
                        transition: transform 0.2s ease-out; visibility: hidden;
                    }
                    #osk-main-container.show { transform: translateY(0); visibility: visible; }
                    .osk-row { display: flex; gap: 8px; width: 100%; justify-content: center; height: 65px; }
                    .osk-key {
                        background: #333639; color: #fff; border: 1px solid #444; border-radius: 12px;
                        flex: 1; font-size: 24px; font-weight: bold; display: flex;
                        align-items: center; justify-content: center; user-select: none;
                    }
                    .osk-key:active { background: #00E5FF !important; color: #000; }
                    .osk-key.wide { flex: 1.5; background: #45494e; }
                    .osk-key.space { flex: 5; background: #45494e; }
                    .osk-key.enter { background: #00E5FF; color: #000; flex: 2.5; }
                `;
                document.head.appendChild(style);
            },

            // REACT FIX: This ensures the text stays in the form
            setValue(el, val) {
                if (!el) return;
                const nativeValueSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
                nativeValueSetter.call(el, val);

                // Dispatches events so React updates its internal state
                el.dispatchEvent(new Event('input', { bubbles: true }));
                el.dispatchEvent(new Event('change', { bubbles: true }));
            },

            handleEnter(target) {
                if (!target) return;

                // 1. Force React to acknowledge final value one last time
                this.setValue(target, target.value);

                // 2. Dispatch Keyboard Events
                const opts = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true };
                target.dispatchEvent(new KeyboardEvent('keydown', opts));
                target.dispatchEvent(new KeyboardEvent('keyup', opts));

                // 3. Search for the "Physical" submit/search button and click it
                // Atlas Kitchen often uses buttons with specific class patterns
                const submitBtn = document.querySelector('button[type="submit"]') || 
                                 document.querySelector('.search-submit') || 
                                 document.querySelector('[data-testid="search-button"]');
                
                if (submitBtn) {
                    submitBtn.click();
                }

                // Hide keyboard
                this.container.classList.remove('show');
                target.blur();
            },

            buildDOM() {
                this.container = document.createElement('div');
                this.container.id = 'osk-main-container';
                const layout = [
                    ["1","2","3","4","5","6","7","8","9","0"],
                    ["Q","W","E","R","T","Y","U","I","O","P"],
                    ["A","S","D","F","G","H","J","K","L"],
                    ["Z","X","C","V","B","N","M"]
                ];

                layout.forEach(row => {
                    const rowDiv = document.createElement('div');
                    rowDiv.className = 'osk-row';
                    row.forEach(char => {
                        const b = document.createElement('button');
                        b.className = 'osk-key';
                        b.textContent = char;
                        b.onmousedown = (e) => {
                            e.preventDefault();
                            if (this.state.lastActiveInput) {
                                this.setValue(this.state.lastActiveInput, this.state.lastActiveInput.value + b.textContent);
                            }
                        };
                        rowDiv.appendChild(b);
                    });
                    this.container.appendChild(rowDiv);
                });

                const bot = document.createElement('div');
                bot.className = 'osk-row';
                
                const bs = document.createElement('button');
                bs.className = 'osk-key wide';
                bs.textContent = '⌫';
                bs.onmousedown = (e) => {
                    e.preventDefault();
                    if (this.state.lastActiveInput) {
                        this.setValue(this.state.lastActiveInput, this.state.lastActiveInput.value.slice(0, -1));
                    }
                };

                const space = document.createElement('button');
                space.className = 'osk-key space';
                space.textContent = 'SPACE';
                space.onmousedown = (e) => { 
                    e.preventDefault(); 
                    if (this.state.lastActiveInput) {
                        this.setValue(this.state.lastActiveInput, this.state.lastActiveInput.value + ' '); 
                    }
                };

                const ent = document.createElement('button');
                ent.className = 'osk-key enter';
                ent.textContent = 'ENTER';
                ent.onmousedown = (e) => {
                    e.preventDefault();
                    this.handleEnter(this.state.lastActiveInput);
                };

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
//Test update 