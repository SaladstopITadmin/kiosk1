// ==UserScript==
// @name         Persistent UI Utilities
// @namespace    http://tampermonkey.net/
// @version      3.0
// @description  Modular script for UI restrictions and On-Screen Keyboard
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
        },

        onScreenKeyboard: {
            state: {
                lastActiveInput: null,
                isSymbols: false,
                keyButtonMap: []
            },

            LAYOUTS: {
                letters: [
                    ["1","2","3","4","5","6","7","8","9","0"],
                    ["Q","W","E","R","T","Y","U","I","O","P"],
                    ["A","S","D","F","G","H","J","K","L",""],
                    ["Z","X","C","V","B","N","M",",",".","/"]
                ],
                symbols: [
                    ["1","2","3","4","5","6","7","8","9","0"],
                    ["@","#","$","_","&","-","+","(",")","/"],
                    ["*","\"","'",":",";","!","?","\\","|",""],
                    ["<",">","=","{","}","[","]","%","!","?"]
                ]
            },

            init() {
                this.injectStyles();
                this.buildDOM();
                this.attachEvents();
                this.updateKeyLabels();
                console.log("Module: OSK initialized.");
            },

            injectStyles() {
                const style = document.createElement('style');
                style.textContent = `
                    #osk-main-container {
                        position: fixed; bottom: 0; left: 0; width: 100%;
                        background: #1a1a1b; padding: 10px 5px calc(10px + env(safe-area-inset-bottom, 0px)) 5px;
                        box-sizing: border-box; z-index: 2147483647; display: flex;
                        flex-direction: column; gap: 8px; box-shadow: 0 -8px 25px rgba(0,0,0,0.5);
                        font-family: sans-serif; transform: translateY(100%);
                        transition: transform 0.2s ease-out; visibility: hidden;
                        touch-action: none; min-height: 280px;
                    }
                    #osk-main-container.show { transform: translateY(0); visibility: visible; }
                    .osk-row { display: flex; gap: 5px; width: 100%; justify-content: center; flex: 1 0 45px; }
                    .osk-key {
                        background: #3c4043; color: #fff; border: none; border-radius: 6px;
                        flex: 1; cursor: pointer; font-size: 18px; display: flex;
                        align-items: center; justify-content: center; user-select: none;
                        -webkit-tap-highlight-color: transparent; min-width: 0;
                    }
                    .osk-key:active { background: #5f6368 !important; }
                    .osk-key.empty { background: transparent !important; pointer-events: none; }
                    .osk-key.wide { flex: 1.5; background: #5f6368; font-size: 14px; }
                    .osk-key.space { flex: 5; }
                    .osk-key.enter { background: #8ab4f8; color: #202124; flex: 1.5; }
                `;
                document.head.appendChild(style);
            },

            buildDOM() {
                this.container = document.createElement('div');
                this.container.id = 'osk-main-container';
                
                for (let r = 0; r < 4; r++) {
                    const rowDiv = document.createElement('div');
                    rowDiv.className = 'osk-row';
                    this.state.keyButtonMap[r] = [];

                    if (r === 3) {
                        const toggleBtn = this.createKey('?123', () => { 
                            this.state.isSymbols = !this.state.isSymbols; 
                            this.updateKeyLabels(); 
                        }, 'wide');
                        toggleBtn.id = 'osk-mode-toggle';
                        rowDiv.appendChild(toggleBtn);
                    }

                    for (let c = 0; c < 10; c++) {
                        const btn = this.createKey('', (e) => this.handleAction('insert', e.target.textContent.toLowerCase()));
                        this.state.keyButtonMap[r][c] = btn;
                        rowDiv.appendChild(btn);
                    }

                    if (r === 3) rowDiv.appendChild(this.createKey('⌫', () => this.handleAction('backspace'), 'wide'));
                    this.container.appendChild(rowDiv);
                }

                const bottomRow = document.createElement('div');
                bottomRow.className = 'osk-row';
                bottomRow.style.marginTop = "4px";
                bottomRow.appendChild(this.createKey('Hide', () => this.container.classList.remove('show'), 'wide'));
                bottomRow.appendChild(this.createKey(' ', () => this.handleAction('insert', ' '), 'space'));
                bottomRow.appendChild(this.createKey('Enter', () => this.handleAction('insert', '\n'), 'enter'));
                
                this.container.appendChild(bottomRow);
                document.body.appendChild(this.container);
            },

            createKey(text, callback, className = '') {
                const btn = document.createElement('button');
                btn.className = `osk-key ${className}`;
                btn.textContent = text;
                btn.onmousedown = (e) => { e.preventDefault(); callback(e); };
                return btn;
            },

            updateKeyLabels() {
                const currentSet = this.state.isSymbols ? this.LAYOUTS.symbols : this.LAYOUTS.letters;
                const toggleBtn = document.getElementById('osk-mode-toggle');
                if (toggleBtn) toggleBtn.textContent = this.state.isSymbols ? 'ABC' : '?123';
                for (let r = 0; r < 4; r++) {
                    for (let c = 0; c < 10; c++) {
                        const char = currentSet[r][c];
                        const btn = this.state.keyButtonMap[r][c];
                        btn.textContent = char;
                        char === "" ? btn.classList.add('empty') : btn.classList.remove('empty');
                    }
                }
            },

            setInputValue(input, value) {
                const proto = input.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
                const nativeSetter = Object.getOwnPropertyDescriptor(proto, 'value').set;
                nativeSetter.call(input, value);
                input.dispatchEvent(new Event('input', { bubbles: true }));
                input.dispatchEvent(new Event('change', { bubbles: true }));
            },

            handleAction(type, value) {
                const target = this.state.lastActiveInput;
                if (!target) return;
                target.focus();

                if (type === 'insert') {
                    const success = document.execCommand('insertText', false, value);
                    if (!success) {
                        const start = target.selectionStart, end = target.selectionEnd;
                        const newVal = target.value.slice(0, start) + value + target.value.slice(end);
                        this.setInputValue(target, newVal);
                        target.setSelectionRange(start + value.length, start + value.length);
                    }
                } else if (type === 'backspace') {
                    const start = target.selectionStart, end = target.selectionEnd;
                    if (start !== end) {
                        document.execCommand('delete', false);
                    } else if (start > 0) {
                        target.setSelectionRange(start - 1, end);
                        document.execCommand('delete', false);
                    }
                    if (target.selectionStart === start && start > 0) {
                         const newVal = target.value.slice(0, start - 1) + target.value.slice(end);
                         this.setInputValue(target, newVal);
                         target.setSelectionRange(start - 1, start - 1);
                    }
                }
            },

            attachEvents() {
                document.addEventListener('focusin', (e) => {
                    const isInput = e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.contentEditable === "true";
                    if (isInput) {
                        this.state.lastActiveInput = e.target;
                        this.container.classList.add('show');
                        document.documentElement.style.scrollPaddingBottom = '300px';
                    }
                });

                document.addEventListener('mousedown', (e) => {
                    if (!this.container.contains(e.target) && e.target.tagName !== 'INPUT' && e.target.tagName !== 'TEXTAREA') {
                        this.container.classList.remove('show');
                    }
                });
            }
        }
    };

    const App = {
        start() {
//             Modules.disableRightClick.init();
            Modules.onScreenKeyboard.init();
        }
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => App.start());
    } else {
        App.start();
    }
})();