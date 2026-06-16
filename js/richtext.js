const RichText = (() => {

    const ALLOWED_TAGS = ['STRONG', 'EM', 'U', 'SPAN', 'B', 'I'];
    const ALLOWED_STYLES = ['color', 'font-size', 'text-align'];
    const FONT_SIZES = [12, 14, 16, 18, 20, 24, 28, 32, 36, 48];
    const COLORS = ['#000000', '#374151', '#4b5563', '#6b7280', '#ef4444', '#f59e0b', '#10b981', '#3b82f6', '#667eea', '#8b5cf6', '#ec4899'];

    let toolbarEl = null;
    let currentSelection = null;
    let onFormatCallback = null;
    let onShowCallback = null;
    let onHideCallback = null;
    let isToolbarVisible = false;

    function sanitizeHtml(html) {
        if (!html) return '';
        const parser = new DOMParser();
        const doc = parser.parseFromString('<div>' + html + '</div>', 'text/html');
        const container = doc.body.firstChild;
        return sanitizeNode(container).innerHTML;
    }

    function sanitizeNode(node) {
        const result = document.createElement('div');

        if (node.nodeType === Node.TEXT_NODE) {
            result.appendChild(document.createTextNode(node.textContent));
            return result;
        }

        if (node.nodeType !== Node.ELEMENT_NODE) {
            return result;
        }

        const tagName = node.tagName.toUpperCase();

        if (ALLOWED_TAGS.indexOf(tagName) === -1) {
            for (let i = 0; i < node.childNodes.length; i++) {
                const child = node.childNodes[i];
                const sanitizedChild = sanitizeNode(child);
                while (sanitizedChild.firstChild) {
                    result.appendChild(sanitizedChild.firstChild);
                }
            }
            return result;
        }

        const cleanTagName = tagName === 'B' ? 'STRONG' : (tagName === 'I' ? 'EM' : tagName);
        const el = document.createElement(cleanTagName.toLowerCase());

        if (cleanTagName === 'SPAN' && node.hasAttributes()) {
            const styleValue = node.getAttribute('style') || '';
            const cleanStyles = [];
            const stylePairs = styleValue.split(';');
            for (let i = 0; i < stylePairs.length; i++) {
                const pair = stylePairs[i].trim();
                if (!pair) continue;
                const colonIndex = pair.indexOf(':');
                if (colonIndex === -1) continue;
                const prop = pair.substring(0, colonIndex).trim().toLowerCase();
                const val = pair.substring(colonIndex + 1).trim();
                if (ALLOWED_STYLES.indexOf(prop) !== -1 && val) {
                    cleanStyles.push(prop + ': ' + val);
                }
            }
            if (cleanStyles.length > 0) {
                el.setAttribute('style', cleanStyles.join('; '));
            }
        }

        for (let i = 0; i < node.childNodes.length; i++) {
            const child = node.childNodes[i];
            const sanitizedChild = sanitizeNode(child);
            while (sanitizedChild.firstChild) {
                el.appendChild(sanitizedChild.firstChild);
            }
        }

        result.appendChild(el);
        return result;
    }

    function init(container, callbacks) {
        if (typeof callbacks === 'function') {
            onFormatCallback = callbacks;
        } else if (callbacks && typeof callbacks === 'object') {
            onFormatCallback = callbacks.onFormat || (() => {});
            onShowCallback = callbacks.onShow || (() => {});
            onHideCallback = callbacks.onHide || (() => {});
        } else {
            onFormatCallback = () => {};
            onShowCallback = () => {};
            onHideCallback = () => {};
        }
        createToolbar();

        document.addEventListener('mouseup', handleMouseUp);
        document.addEventListener('mousedown', handleMouseDown);
        document.addEventListener('scroll', handleScroll, true);
        window.addEventListener('resize', hideToolbar);
    }

    function createToolbar() {
        toolbarEl = document.createElement('div');
        toolbarEl.className = 'richtext-toolbar';
        toolbarEl.style.display = 'none';
        toolbarEl.innerHTML =
            '<div class="rt-toolbar-inner">' +
                '<button class="rt-btn rt-bold" title="加粗" data-action="bold"><strong>B</strong></button>' +
                '<button class="rt-btn rt-italic" title="斜体" data-action="italic"><em>I</em></button>' +
                '<button class="rt-btn rt-underline" title="下划线" data-action="underline"><u>U</u></button>' +
                '<span class="rt-separator"></span>' +
                '<select class="rt-select rt-fontsize" title="字号" data-action="fontSize">' +
                    FONT_SIZES.map(function(s) { return '<option value="' + s + '">' + s + 'px</option>'; }).join('') +
                '</select>' +
                '<span class="rt-separator"></span>' +
                '<div class="rt-color-wrapper" title="文字颜色">' +
                    '<button class="rt-btn rt-color-btn" data-action="color">' +
                        '<span class="rt-color-icon" style="background:#000;"></span>' +
                    '</button>' +
                    '<div class="rt-color-picker">' +
                        COLORS.map(function(c) { return '<span class="rt-color-option" style="background:' + c + ';" data-color="' + c + '"></span>'; }).join('') +
                        '<input type="color" class="rt-color-input" data-action="colorCustom" value="#000000">' +
                    '</div>' +
                '</div>' +
            '</div>';

        document.body.appendChild(toolbarEl);
        bindToolbarEvents();
    }

    function bindToolbarEvents() {
        toolbarEl.querySelectorAll('.rt-btn[data-action]').forEach(function(btn) {
            btn.addEventListener('mousedown', function(e) {
                e.preventDefault();
                e.stopPropagation();
            });
            btn.addEventListener('click', function(e) {
                e.preventDefault();
                e.stopPropagation();
                const action = btn.dataset.action;
                handleToolbarAction(action);
            });
        });

        toolbarEl.querySelector('.rt-fontsize').addEventListener('mousedown', function(e) {
            e.preventDefault();
            e.stopPropagation();
        });
        toolbarEl.querySelector('.rt-fontsize').addEventListener('change', function(e) {
            e.stopPropagation();
            const size = parseInt(e.target.value) || 14;
            applyFontSize(size);
        });
        toolbarEl.querySelector('.rt-fontsize').addEventListener('click', function(e) {
            e.stopPropagation();
        });

        toolbarEl.querySelector('.rt-color-wrapper').addEventListener('mousedown', function(e) {
            e.preventDefault();
            e.stopPropagation();
        });
        toolbarEl.querySelector('.rt-color-wrapper').addEventListener('click', function(e) {
            e.stopPropagation();
        });

        toolbarEl.querySelectorAll('.rt-color-option').forEach(function(opt) {
            opt.addEventListener('mousedown', function(e) {
                e.preventDefault();
                e.stopPropagation();
            });
            opt.addEventListener('click', function(e) {
                e.preventDefault();
                e.stopPropagation();
                const color = opt.dataset.color;
                applyColor(color);
                updateColorIcon(color);
            });
        });

        const colorInput = toolbarEl.querySelector('.rt-color-input');
        colorInput.addEventListener('mousedown', function(e) {
            e.preventDefault();
            e.stopPropagation();
        });
        colorInput.addEventListener('click', function(e) {
            e.stopPropagation();
        });
        colorInput.addEventListener('input', function(e) {
            const color = e.target.value;
            applyColor(color);
            updateColorIcon(color);
        });
    }

    function updateColorIcon(color) {
        const icon = toolbarEl.querySelector('.rt-color-icon');
        if (icon) {
            icon.style.background = color;
        }
    }

    function handleMouseDown(e) {
        if (toolbarEl && toolbarEl.contains(e.target)) {
            return;
        }
        setTimeout(function() {
            const sel = window.getSelection();
            if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
                hideToolbar();
            }
        }, 10);
    }

    function handleMouseUp(e) {
        if (toolbarEl && toolbarEl.contains(e.target)) {
            return;
        }

        setTimeout(function() {
            const sel = window.getSelection();
            if (!sel || sel.rangeCount === 0 || sel.isCollapsed) {
                hideToolbar();
                return;
            }

            const range = sel.getRangeAt(0);
            if (range.collapsed) {
                hideToolbar();
                return;
            }

            const editorCanvas = document.getElementById('editor-canvas');
            if (!editorCanvas) {
                hideToolbar();
                return;
            }

            const container = findClosestBlockContent(range.startContainer);
            if (!container || !editorCanvas.contains(container)) {
                hideToolbar();
                return;
            }

            const blockWrapper = container.closest('.block-wrapper, .child-block-wrapper');
            if (!blockWrapper) {
                hideToolbar();
                return;
            }

            const blockType = getBlockType(blockWrapper);
            if (blockType !== 'paragraph' && blockType !== 'heading') {
                hideToolbar();
                return;
            }

            currentSelection = {
                range: range.cloneRange(),
                blockId: blockWrapper.dataset.blockId,
                parentBlockId: blockWrapper.dataset.parentBlockId || null,
                colId: blockWrapper.dataset.colId || null,
                blockType: blockType
            };

            showToolbar(range);
        }, 10);
    }

    function handleScroll() {
        if (isToolbarVisible) {
            hideToolbar();
        }
    }

    function findClosestBlockContent(node) {
        let el = node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
        while (el && el !== document.body) {
            if (el.classList && (el.classList.contains('block-content'))) {
                return el;
            }
            el = el.parentElement;
        }
        return null;
    }

    function getBlockType(blockWrapper) {
        const blockContent = blockWrapper.querySelector('.block-content');
        if (!blockContent) return null;

        const firstChild = blockContent.firstElementChild;
        if (!firstChild) return null;

        const tag = firstChild.tagName.toLowerCase();
        if (tag === 'p') return 'paragraph';
        if (tag === 'h1' || tag === 'h2' || tag === 'h3' || tag === 'h4' || tag === 'h5' || tag === 'h6') return 'heading';
        if (tag === 'div' && firstChild.classList.contains('mj-column-wrapper')) return 'columns';
        return null;
    }

    function showToolbar(range) {
        if (!toolbarEl) return;

        const rect = range.getBoundingClientRect();
        if (rect.width === 0 && rect.height === 0) {
            hideToolbar();
            return;
        }

        const toolbarRect = toolbarEl.getBoundingClientRect();
        const toolbarWidth = toolbarRect.width || 340;
        const toolbarHeight = 36;

        let left = rect.left + (rect.width / 2) - (toolbarWidth / 2);
        let top = rect.top - toolbarHeight - 8;

        if (left < 8) left = 8;
        if (left + toolbarWidth > window.innerWidth - 8) {
            left = window.innerWidth - toolbarWidth - 8;
        }

        if (top < 8) {
            top = rect.bottom + 8;
        }

        toolbarEl.style.left = left + 'px';
        toolbarEl.style.top = top + 'px';
        toolbarEl.style.display = 'flex';

        const wasVisible = isToolbarVisible;
        isToolbarVisible = true;

        if (!wasVisible && onShowCallback) {
            onShowCallback(currentSelection);
        }

        updateToolbarState(range);
    }

    function hideToolbar() {
        if (toolbarEl) {
            toolbarEl.style.display = 'none';
        }
        const wasVisible = isToolbarVisible;
        isToolbarVisible = false;
        currentSelection = null;

        if (wasVisible && onHideCallback) {
            onHideCallback();
        }
    }

    function updateToolbarState(range) {
        const boldBtn = toolbarEl.querySelector('.rt-bold');
        const italicBtn = toolbarEl.querySelector('.rt-italic');
        const underlineBtn = toolbarEl.querySelector('.rt-underline');

        const container = range.commonAncestorContainer;
        const el = container.nodeType === Node.TEXT_NODE ? container.parentElement : container;

        boldBtn.classList.toggle('active', !!closestTag(el, 'STRONG') || !!closestTag(el, 'B'));
        italicBtn.classList.toggle('active', !!closestTag(el, 'EM') || !!closestTag(el, 'I'));
        underlineBtn.classList.toggle('active', !!closestTag(el, 'U'));
    }

    function closestTag(el, tagName) {
        let current = el;
        while (current && current !== document.body) {
            if (current.tagName && current.tagName.toUpperCase() === tagName) {
                return current;
            }
            current = current.parentElement;
        }
        return null;
    }

    function handleToolbarAction(action) {
        if (!currentSelection) return;

        restoreSelection();

        switch (action) {
            case 'bold':
                toggleBold();
                break;
            case 'italic':
                toggleItalic();
                break;
            case 'underline':
                toggleUnderline();
                break;
        }

        saveSelectionAndNotify();
    }

    function restoreSelection() {
        if (!currentSelection) return;
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(currentSelection.range.cloneRange());
    }

    function saveSelectionAndNotify() {
        const sel = window.getSelection();
        if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
            const range = sel.getRangeAt(0);
            currentSelection.range = range.cloneRange();

            const blockContent = findClosestBlockContent(range.startContainer);
            if (blockContent) {
                const html = getBlockContentHtml(blockContent);
                if (onFormatCallback && currentSelection) {
                    onFormatCallback({
                        blockId: currentSelection.blockId,
                        parentBlockId: currentSelection.parentBlockId,
                        colId: currentSelection.colId,
                        blockType: currentSelection.blockType,
                        html: html
                    });
                }
            }

            showToolbar(range);
        } else {
            hideToolbar();
        }
    }

    function getBlockContentHtml(blockContent) {
        const targetEl = blockContent.firstElementChild;
        if (!targetEl) return '';
        return targetEl.innerHTML;
    }

    function toggleBold() {
        toggleWrapperTag('strong', 'B');
    }

    function toggleItalic() {
        toggleWrapperTag('em', 'I');
    }

    function toggleUnderline() {
        toggleWrapperTag('u', 'U');
    }

    function toggleWrapperTag(tagName, altTagName) {
        const sel = window.getSelection();
        if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return;

        const range = sel.getRangeAt(0);
        const container = range.commonAncestorContainer;
        const el = container.nodeType === Node.TEXT_NODE ? container.parentElement : container;

        const existingTag = closestTag(el, tagName.toUpperCase()) || closestTag(el, altTagName.toUpperCase());

        if (existingTag) {
            unwrapTag(existingTag, range);
        } else {
            wrapRangeWithTag(tagName, range);
        }
    }

    function wrapRangeWithTag(tagName, range) {
        const wrapper = document.createElement(tagName);

        if (range.collapsed) {
            return;
        }

        try {
            const contents = range.extractContents();
            wrapper.appendChild(contents);
            range.insertNode(wrapper);

            const sel = window.getSelection();
            sel.removeAllRanges();
            const newRange = document.createRange();
            newRange.selectNodeContents(wrapper);
            sel.addRange(newRange);
        } catch (e) {
            console.warn('wrapRangeWithTag failed:', e);
        }
    }

    function unwrapTag(tagEl, range) {
        const parent = tagEl.parentNode;
        if (!parent) return;

        while (tagEl.firstChild) {
            parent.insertBefore(tagEl.firstChild, tagEl);
        }
        parent.removeChild(tagEl);
        parent.normalize();
    }

    function applyFontSize(size) {
        if (!currentSelection) return;
        restoreSelection();
        applySpanStyle('fontSize', size + 'px');
        saveSelectionAndNotify();
    }

    function applyColor(color) {
        if (!currentSelection) return;
        restoreSelection();
        applySpanStyle('color', color);
        saveSelectionAndNotify();
    }

    function applySpanStyle(styleProp, styleValue) {
        const sel = window.getSelection();
        if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return;

        const range = sel.getRangeAt(0);
        if (range.collapsed) return;

        const cssProp = styleProp === 'fontSize' ? 'font-size' : styleProp;

        const container = range.commonAncestorContainer;
        const el = container.nodeType === Node.TEXT_NODE ? container.parentElement : container;
        const span = closestTag(el, 'SPAN');

        if (span && rangeCanBeWrappedInSpan(range, span)) {
            span.style[styleProp] = styleValue;
            normalizeSpan(span);
            return;
        }

        const wrapper = document.createElement('span');
        wrapper.style[styleProp] = styleValue;

        try {
            const contents = range.extractContents();
            wrapper.appendChild(contents);
            range.insertNode(wrapper);
            normalizeSpan(wrapper);

            const sel = window.getSelection();
            sel.removeAllRanges();
            const newRange = document.createRange();
            newRange.selectNodeContents(wrapper);
            sel.addRange(newRange);
        } catch (e) {
            console.warn('applySpanStyle failed:', e);
        }
    }

    function rangeCanBeWrappedInSpan(range, span) {
        if (!span) return false;
        return range.startContainer === span ||
               range.endContainer === span ||
               (span.contains(range.startContainer) && span.contains(range.endContainer));
    }

    function normalizeSpan(span) {
        if (!span || !span.parentNode) return;

        const style = span.getAttribute('style') || '';
        if (!style || style.trim() === '') {
            const parent = span.parentNode;
            while (span.firstChild) {
                parent.insertBefore(span.firstChild, span);
            }
            parent.removeChild(span);
            parent.normalize();
        }
    }

    function htmlToPlainText(html) {
        if (!html) return '';
        const div = document.createElement('div');
        div.innerHTML = html;
        return div.textContent || div.innerText || '';
    }

    function getSelectedBlockInfo() {
        return currentSelection;
    }

    function isVisible() {
        return isToolbarVisible;
    }

    return {
        init: init,
        sanitizeHtml: sanitizeHtml,
        hideToolbar: hideToolbar,
        getSelectedBlockInfo: getSelectedBlockInfo,
        isVisible: isVisible,
        htmlToPlainText: htmlToPlainText,
        FONT_SIZES: FONT_SIZES,
        COLORS: COLORS
    };
})();
