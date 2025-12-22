// ==UserScript==
// @name         saladstop-kiosk-utils
// @version      7.3
// @description  Kiosk utilities: Singleton fix and Hard-Submit Enter logic.
// @match        *://*order.atlas.kitchen*/*
// @grant        none
// ==/UserScript==

(function() {
    'use strict';

    // 1. SINGLETON PROTECTION: Prevent multiple keyboards
    if (window.oskInitialized) return;
    window.oskInitialized = true;

    const Modules = {
        forceFullscreen: {
            init() {
                const trigger = () => {
                    if (!document.fullscreenElement) {
                        document.documentElement.requestFullscreen().catch(() => {});
                    }
                };
                document.addEventListener('click', trigger);
                document.addEventListener('touchstart', trigger, { passive: true });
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
            state: {
                lastActiveInput: null,
                capsState: 1,
                keyButtonMap: []
            },

            init() {
                const existing = document.getElementById('osk-main-container');
                if (existing) existing.remove();

                this.injectStyles();
                this.buildDOM();
                this.attachEvents();
            },

            injectStyles() {
                const style = document.createElement('style');
                style.textContent = `
                    #osk-main-container {
                        position: fixed; bottom: 0; left: 0; width: 100%;
                        padding: 20px; padding-bottom: calc(20px + env(safe-area-inset-bottom, 0px));
                        transform: translateY(100%); background: #121212; box-sizing: border-box;
                        z-index: 2147483647; display: flex; flex-direction: column; gap: 12px;
                        box-shadow: 0 -10px 50px rgba(0,0,0,0.8); font-family: 'Segoe UI', Roboto, sans-serif;
                        transition: transform 0.2s cubic-bezier(0, 0, 0.2, 1); visibility: hidden;
                    }
                    #osk-main-container.show { transform: translateY(0); visibility: visible; }
                    .osk-row { display: flex; gap: 10px; width: 100%; justify-content: center; height: 60px; }
                    .osk-key {
                        background: #333639; color: #fff; border: 1px solid #444; border-radius: 12px;
                        flex: 1; font-size: 22px; font-weight: 600; display: flex;
                        align-items: center; justify-content: center; user-select: none;
                    }
                    .osk-key:active { background: #00E5FF !important; color: #000; transform: translateY(2px); }
                    .osk-key.wide { flex: 1.5; background: #45494e; }
                    .osk-key.space { flex: 5; background: #45494e; }
                    .osk-key.enter { background: #00E5FF; color: #000; flex: 2; }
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

            handleEnter(target) {
                // A. Dispatch Keyboard Events (Standard)
                const opts = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true };
                target.dispatchEvent(new KeyboardEvent('keydown', opts));
                target.dispatchEvent(new KeyboardEvent('keypress', opts));

                // B. Force Form Submission
                if (target.form) {
                    const submitBtn = target.form.querySelector('button[type="submit"]') || 
                                     target.form.querySelector('input[type="submit"]');
                    if (submitBtn) {
                        submitBtn.click();
                    } else if (typeof target.form.requestSubmit === 'function') {
                        target.form.requestSubmit();
                    } else {
                        target.form.submit();
                    }
                }

                // C. Atlas-Specific Fix: Look for any "Search" or "Apply" buttons nearby
                const buttons = document.querySelectorAll('button');
                buttons.forEach(btn => {
                    const txt = btn.innerText.toLowerCase();
                    if (txt.includes('search') || txt.includes('apply') || txt.includes('find')) {
                        btn.click();
                    }
                });

                target.blur();
                this.container.classList.remove('show');
            },

            buildDOM() {
                this.container = document.createElement('div');
                this.container.id = 'osk-main-container';
                
                const rows = [
                    ["1","2","3","4","5","6","7","8","9","0"],
                    ["Q","W","E","R","T","Y","U","I","O","P"],
                    ["A","S","D","F","G","H","J","K","L"],
                    ["Z","X","C","V","B","N","M"]
                ];

                rows.forEach(rowChars => {
                    const rowDiv = document.createElement('div');
                    rowDiv.className = 'osk-row';
                    rowChars.forEach(char => {
                        const btn = document.createElement('button');
                        btn.className = 'osk-key';
                        btn.textContent = char;
                        btn.onmousedown = (e) => { 
                            e.preventDefault(); 
                            const val = this.state.capsState ? btn.textContent.toUpperCase() : btn.textContent.toLowerCase();
                            const start = this.state.lastActiveInput.selectionStart;
                            const currentVal = this.state.lastActiveInput.value;
                            this.setNativeValue(this.state.lastActiveInput, currentVal.slice(0, start) + val + currentVal.slice(this.state.lastActiveInput.selectionEnd));
                            this.state.lastActiveInput.setSelectionRange(start + 1, start + 1);
                        };
                        rowDiv.appendChild(btn);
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
                    const start = this.state.lastActiveInput.selectionStart;
                    if (start > 0) {
                        const val = this.state.lastActiveInput.value;
                        this.setNativeValue(this.state.lastActiveInput, val.slice(0, start - 1) + val.slice(this.state.lastActiveInput.selectionEnd));
                        this.state.lastActiveInput.setSelectionRange(start - 1, start - 1);
                    }
                };

                const space = document.createElement('button');
                space.className = 'osk-key space';
                space.textContent = 'SPACE';
                space.onmousedown = (e) => { e.preventDefault(); this.setNativeValue(this.state.lastActiveInput, this.state.lastActiveInput.value + ' '); };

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
