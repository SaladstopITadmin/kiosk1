// ==UserScript==
// @name         saladstop-kiosk-utils
// @namespace    saladstop-kiosk-utils
// @version      4.6
// @description  Production build: Cleaned structure, all features preserved.
// @match        *://*/*
// @grant        none
// ==/UserScript==

(function() {
    'use strict';

    const Modules = {
        disableRightClick: {
            init() {
                document.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); }, true);
            }
        },

        onScreenKeyboard: {
            state: {
                lastActiveInput: null,
                isSymbols: false,
                capsState: 1,
                keyButtonMap: [],
                capsTimer: null
            },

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
                const style = document.createElement('style');
                style.textContent = `
                    #osk-main-container {
                        position: fixed; bottom: 0; left: 0; width: 100%;
                        transform: translateY(100%);
                        background: #121212;
                        padding: 15px 12px calc(20px + env(safe-area-inset-bottom, 0px)) 12px;
                        box-sizing: border-box; z-index: 2147483647;
                        display: flex; flex-direction: column; gap: 12px;
                        box-shadow: 0 -10px 50px rgba(0,0,0,0.8);
                        font-family: 'Roboto', sans-serif;
                        transition: transform 0.25s cubic-bezier(0, 0, 0.2, 1);
                        visibility: hidden; touch-action: none;
                    }
                    #osk-main-container.show { transform: translateY(0); visibility: visible; }
                    .osk-row { display: flex; gap: 10px; width: 100%; justify-content: center; height: 58px; }
                    .osk-key {
                        background: #333639; color: #fff; border: 1px solid #444; border-radius: 10px;
                        flex: 1; cursor: pointer; font-size: 22px; font-weight: 500;
                        display: flex; align-items: center; justify-content: center; position: relative;
                        user-select: none; -webkit-tap-highlight-color: transparent;
                        box-shadow: 0 3px 0 rgba(0,0,0,0.4);
                    }
                    .osk-key:active { background: #4a4d51 !important; transform: translateY(3px); box-shadow: none; }
                    .osk-spacer { flex: 0.6; pointer-events: none; }
                    .osk-key.shift-active { background: #00E5FF !important; color: #000 !important; border-color: #00E5FF; }
                    .caps-indicator {
                        position: absolute; right: 10px; top: 50%; transform: translateY(-50%);
                        width: 7px; height: 7px; border-radius: 50%;
                        background: #444; transition: all 0.2s ease;
                    }
                    .caps-locked .caps-indicator { background: #00E5FF; box-shadow: 0 0 10px #00E5FF; }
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
                    const ev = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true };
                    target.dispatchEvent(new KeyboardEvent('keydown', ev));
                    target.dispatchEvent(new KeyboardEvent('keyup', ev));
                    if (target.form) target.form.requestSubmit();
                }
            },

            updateKeyLabels() {
                const currentSet = this.state.isSymbols ? this.LAYOUTS.symbols : this.LAYOUTS.letters;
                const capsBtn = document.getElementById('osk-caps-toggle');
                const modeBtn = document.getElementById('osk-mode-toggle');

                if (modeBtn) modeBtn.textContent = this.state.isSymbols ? 'ABC' : '?123';

                if (capsBtn) {
                    capsBtn.classList.remove('shift-active', 'caps-locked');
                    if (this.state.capsState === 1) capsBtn.classList.add('shift-active');
                    else if (this.state.capsState === 2) capsBtn.classList.add('caps-locked');
                    capsBtn.style.opacity = this.state.isSymbols ? '0' : '1';
                }

                for (let r = 0; r < 4; r++) {
                    const rowChars = currentSet[r];
                    for (let c = 0; c < rowChars.length; c++) {
                        let char = rowChars[c];
                        const btn = this.state.keyButtonMap[r][c];
                        if (!this.state.isSymbols) {
                            char = (this.state.capsState > 0) ? char.toUpperCase() : char.toLowerCase();
                        }
                        btn.textContent = char;
                    }
                }
            },

            buildDOM() {
                this.container = document.createElement('div');
                this.container.id = 'osk-main-container';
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
                            this.state.capsTimer = setTimeout(() => {
                                this.state.capsState = (this.state.capsState === 2) ? 0 : 2;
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
                        const btn = this.createKey(char, (e) => this.handleAction('insert', e.target.textContent));
                        this.state.keyButtonMap[r][c] = btn;
                        rowDiv.appendChild(btn);
                    });
                    if (r === 2) {
                        const s2 = document.createElement('div'); s2.className = 'osk-spacer'; rowDiv.appendChild(s2);
                    }
                    if (r === 3) {
                        rowDiv.appendChild(this.createKey('⌫', () => this.handleAction('backspace'), 'wide'));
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
                b.onmousedown = (e) => { e.preventDefault(); cb(e); };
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
                    }
                });
            }
        }
    };

    const App = { start() { Modules.disableRightClick.init(); Modules.onScreenKeyboard.init(); } };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => App.start());
    else App.start();
})();