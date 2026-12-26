/**
 * 表单填写执行器 + 级联下拉等待 + 框架事件兼容 + 撤销栈 + 可视化高亮与浮条
 */
(function (global) {
  'use strict';

  const Syn = global.ResumeSynonyms;

  // 最近一次填写的撤销记录
  let lastUndoStack = [];

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * 兼容 React / Vue / Angular / jQuery / 原生 DOM 的输入框赋值
   */
  function setNativeInputValue(el, value) {
    const strVal = String(value == null ? '' : value);
    const proto =
      el.tagName === 'TEXTAREA'
        ? window.HTMLTextAreaElement.prototype
        : window.HTMLInputElement.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');

    // React 16+ 内部值追踪器重置，确保触发 onChange
    const tracker = el._valueTracker;
    const prevVal = el.value;

    el.focus({ preventScroll: true });

    if (descriptor && descriptor.set) {
      descriptor.set.call(el, strVal);
    } else {
      el.value = strVal;
    }

    if (tracker) {
      tracker.setValue(prevVal);
    }

    try {
      el.dispatchEvent(new InputEvent('input', { bubbles: true, cancelable: true, data: strVal, inputType: 'insertText' }));
    } catch (_) {
      el.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
    }
    el.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }));
    el.dispatchEvent(new Event('blur', { bubbles: true }));
  }

  /**
   * 填写原生 <select>
   */
  function fillNativeSelect(selectEl, targetValue) {
    const options = Array.from(selectEl.options || []).map((opt, index) => ({
      index,
      text: (opt.text || '').trim(),
      value: opt.value || ''
    }));

    const matched = Syn.findBestOptionMatch(options, targetValue);
    if (!matched) {
      return { ok: false, reason: 'no_matching_option' };
    }

    const optIndex = matched.option.index;
    const prevValue = selectEl.value;
    const prevIndex = selectEl.selectedIndex;

    selectEl.focus({ preventScroll: true });
    selectEl.selectedIndex = optIndex;
    selectEl.value = selectEl.options[optIndex].value;
    selectEl.options[optIndex].selected = true;

    selectEl.dispatchEvent(new Event('input', { bubbles: true, cancelable: true }));
    selectEl.dispatchEvent(new Event('change', { bubbles: true, cancelable: true }));
    selectEl.dispatchEvent(new Event('blur', { bubbles: true }));

    return {
      ok: true,
      selectedText: matched.option.text,
      score: matched.score,
      undo: () => {
        selectEl.selectedIndex = prevIndex;
        selectEl.value = prevValue;
        selectEl.dispatchEvent(new Event('change', { bubbles: true }));
      }
    };
  }

  /**
   * 等待级联子下拉框的选项加载完成（如选择“江苏省”后等待城市下拉框加载出“苏州市”）
   */
  async function waitForSelectOptions(selectEl, prevOptionsSnapshot, timeoutMs) {
    const deadline = Date.now() + (timeoutMs || 1500);
    while (Date.now() < deadline) {
      const curOpts = Array.from(selectEl.options || [])
        .map((o) => (o.text || '').trim())
        .filter((t) => !Syn.isPlaceholderText(t));
      const snap = curOpts.join('|');
      if (curOpts.length > 0 && snap !== prevOptionsSnapshot) {
        return true;
      }
      await sleep(80);
    }
    return selectEl.options && selectEl.options.length > 1;
  }

  /**
   * 填写自定义前端框架下拉框（ElementUI / AntDesign / NaiveUI / TDesign / iView / ARIA）
   */
  async function fillCustomSelect(field, targetValue) {
    const wrapper = field.el;
    const trigger =
      wrapper.querySelector('.ant-select-selector, .el-select__wrapper, .el-input__inner, input') ||
      wrapper;

    const prevText = (wrapper.textContent || '').trim();

    // 1. 点击展开下拉列表
    trigger.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true }));
    trigger.click();
    await sleep(220);

    // 2. 在文档中查找可见的下拉选项列表
    const optionSelectors = [
      '.el-select-dropdown:not([style*="display: none"]) .el-select-dropdown__item',
      '.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option',
      '.ivu-select-dropdown:not([style*="display: none"]) .ivu-select-item',
      '.n-base-select-menu .n-base-select-option',
      '.t-select__dropdown .t-select-option',
      '.arco-select-popup .arco-select-option',
      '[role="listbox"] [role="option"]'
    ];

    let optionNodes = [];
    for (const sel of optionSelectors) {
      const nodes = Array.from(document.querySelectorAll(sel)).filter((n) => {
        const st = window.getComputedStyle(n);
        const r = n.getBoundingClientRect();
        return st.display !== 'none' && st.visibility !== 'hidden' && r.width > 0 && r.height > 0;
      });
      if (nodes.length > 0) {
        optionNodes = nodes;
        break;
      }
    }

    if (!optionNodes.length) {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      return { ok: false, reason: 'dropdown_not_opened' };
    }

    const options = optionNodes.map((node, index) => ({
      index,
      node,
      text: (node.textContent || '').trim(),
      value: node.getAttribute('data-value') || node.getAttribute('value') || ''
    }));

    const matched = Syn.findBestOptionMatch(options, targetValue);
    if (!matched) {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      document.body.click();
      return { ok: false, reason: 'no_matching_option' };
    }

    matched.option.node.click();
    await sleep(120);

    return {
      ok: true,
      selectedText: matched.option.text,
      score: matched.score,
      undo: () => {
        // 自定义组件撤销有限，仅提示
        void prevText;
      }
    };
  }

  /**
   * 填写单选框组
   */
  function fillRadioGroup(field, targetValue) {
    const matched = Syn.findBestOptionMatch(field.options, targetValue);
    if (!matched) {
      return { ok: false, reason: 'no_matching_radio' };
    }

    const prevChecked = field.radios.find((r) => r.checked) || null;
    const targetRadio = matched.option.el;
    const clickTarget =
      (targetRadio.id && document.querySelector(`label[for="${CSS.escape(targetRadio.id)}"]`)) ||
      targetRadio.closest('label') ||
      targetRadio;

    targetRadio.checked = true;
    clickTarget.click();
    targetRadio.dispatchEvent(new Event('change', { bubbles: true }));

    return {
      ok: true,
      selectedText: matched.option.text,
      score: matched.score,
      undo: () => {
        if (prevChecked) {
          prevChecked.checked = true;
          prevChecked.click();
        } else {
          targetRadio.checked = false;
          targetRadio.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
    };
  }

  /**
   * 判断某个控件当前是否已有值（用于“仅填写空白项”模式）
   */
  function isFieldAlreadyFilled(field) {
    if (field.kind === 'input' || field.kind === 'textarea') {
      return Boolean(String(field.el.value || '').trim());
    }
    if (field.kind === 'select') {
      const idx = field.el.selectedIndex;
      if (idx < 0) return false;
      const opt = field.el.options[idx];
      if (!opt) return false;
      const txt = (opt.text || '').trim();
      const val = (opt.value || '').trim();
      if (Syn.isPlaceholderText(txt) && (!val || val === '-1' || val === '0' || Syn.isPlaceholderText(val))) {
        return false;
      }
      return Boolean(val || txt);
    }
    if (field.kind === 'radio') {
      return field.radios.some((r) => r.checked);
    }
    if (field.kind === 'custom-select') {
      if (field.innerInput && String(field.innerInput.value || '').trim()) {
        return !Syn.isPlaceholderText(field.innerInput.value);
      }
      const selected = field.el.querySelector('.ant-select-selection-item, .el-select__selected-item:not(.is-transparent)');
      if (selected && !Syn.isPlaceholderText(selected.textContent)) {
        return true;
      }
      return false;
    }
    return false;
  }

  /**
   * 执行单个字段填写
   */
  async function fillSingleField(field, matchResult, options) {
    const fillMode = (options && options.fillMode) || 'empty_only';

    // 如果没有可填值（用户资料里这项是空的）
    if (!matchResult || !String(matchResult.value || '').trim()) {
      return { status: 'empty_profile_value' };
    }

    // 仅填写空白项模式：跳过已有内容的控件
    if (fillMode === 'empty_only' && isFieldAlreadyFilled(field)) {
      return { status: 'skipped_existing' };
    }

    let valueToFill = String(matchResult.value).trim();

    // 日期字段自动适配格式
    if (
      /(date|birth|graduat)/i.test(matchResult.key) ||
      /(日期|年月|时间|生日)/.test(field.label || '')
    ) {
      valueToFill = Syn.formatDateForInput(valueToFill, field.el, field.label);
    }

    if (field.kind === 'input' || field.kind === 'textarea') {
      const prevVal = field.el.value;
      const wasReadOnly = field.el.readOnly;

      // 部分网站把日期框设为 readonly（依赖日期弹窗组件），尝试临时解锁写入并标记“需核对”
      if (wasReadOnly) {
        try {
          field.el.removeAttribute('readonly');
          setNativeInputValue(field.el, valueToFill);
          field.el.setAttribute('readonly', 'readonly');
          const actuallyChanged = field.el.value === valueToFill;
          if (actuallyChanged) {
            lastUndoStack.push(() => {
              field.el.removeAttribute('readonly');
              setNativeInputValue(field.el, prevVal);
              field.el.setAttribute('readonly', 'readonly');
            });
            return { status: 'uncertain', filledValue: valueToFill, note: '只读日期框已写入，请确认' };
          }
        } catch (_) {}
        return { status: 'failed', reason: 'readonly_input' };
      }

      setNativeInputValue(field.el, valueToFill);
      lastUndoStack.push(() => setNativeInputValue(field.el, prevVal));
      return { status: 'filled', filledValue: valueToFill };
    }

    if (field.kind === 'select') {
      // 如果这是级联子下拉框，且父级刚刚填写过，先等待子选项加载
      if (field.cascadeParent && field._cascadeWaitSnapshot !== undefined) {
        await waitForSelectOptions(field.el, field._cascadeWaitSnapshot, 1500);
      }

      // 在填写省下拉框之前，记录子级下拉框当前选项快照，方便后面等待变化
      if (field.cascadeSiblings && field.cascadeSiblings.length > 1) {
        const nextSib = field.cascadeSiblings[1];
        if (nextSib && nextSib.kind === 'select') {
          nextSib._cascadeWaitSnapshot = Array.from(nextSib.el.options || [])
            .map((o) => (o.text || '').trim())
            .filter((t) => !Syn.isPlaceholderText(t))
            .join('|');
        }
      }

      const res = fillNativeSelect(field.el, valueToFill);
      if (res.ok) {
        if (res.undo) lastUndoStack.push(res.undo);
        return {
          status: res.score >= 85 ? 'filled' : 'uncertain',
          filledValue: res.selectedText,
          note: res.score < 85 ? '下拉模糊匹配，请确认' : ''
        };
      }
      return { status: 'failed', reason: res.reason };
    }

    if (field.kind === 'radio') {
      const res = fillRadioGroup(field, valueToFill);
      if (res.ok) {
        if (res.undo) lastUndoStack.push(res.undo);
        return { status: 'filled', filledValue: res.selectedText };
      }
      return { status: 'failed', reason: res.reason };
    }

    if (field.kind === 'custom-select') {
      const res = await fillCustomSelect(field, valueToFill);
      if (res.ok) {
        return {
          status: res.score >= 85 ? 'filled' : 'uncertain',
          filledValue: res.selectedText,
          note: res.score < 85 ? '下拉模糊匹配，请确认' : ''
        };
      }
      return { status: 'failed', reason: res.reason };
    }

    return { status: 'failed', reason: 'unsupported_kind' };
  }

  // ============== 可视化高亮与页面浮条 ==============

  function clearHighlights() {
    document
      .querySelectorAll('.raf-highlight-filled, .raf-highlight-uncertain, .raf-highlight-missing')
      .forEach((el) => {
        el.classList.remove('raf-highlight-filled', 'raf-highlight-uncertain', 'raf-highlight-missing');
        if (el.dataset && el.dataset.rafOrigTitle !== undefined) {
          el.title = el.dataset.rafOrigTitle;
          delete el.dataset.rafOrigTitle;
        }
      });
  }

  function applyFieldHighlight(field, type, tipText) {
    const target = field.el;
    if (!target || !target.classList) return;
    target.classList.remove('raf-highlight-filled', 'raf-highlight-uncertain', 'raf-highlight-missing');
    if (type === 'filled') target.classList.add('raf-highlight-filled');
    if (type === 'uncertain') target.classList.add('raf-highlight-uncertain');
    if (type === 'missing') target.classList.add('raf-highlight-missing');

    if (tipText) {
      if (target.dataset.rafOrigTitle === undefined) {
        target.dataset.rafOrigTitle = target.title || '';
      }
      target.title = tipText;
    }
  }

  function undoLastFill() {
    let count = 0;
    while (lastUndoStack.length > 0) {
      const fn = lastUndoStack.pop();
      try {
        fn();
        count++;
      } catch (_) {}
    }
    clearHighlights();
    removeFloatingBar();
    return count;
  }

  function resetUndoStack() {
    lastUndoStack = [];
  }

  function removeFloatingBar() {
    const existing = document.getElementById('resume-autofill-bar');
    if (existing) existing.remove();
  }

  function renderFloatingBar(summary, callbacks) {
    // 仅在顶层窗口展示浮条，避免 iframe 重复出现
    if (window.top !== window) return;

    removeFloatingBar();
    const bar = document.createElement('div');
    bar.id = 'resume-autofill-bar';

    const missingHtml =
      summary.missingRequired.length > 0
        ? `<span class="raf-pill raf-pill-red">必填待查 ${summary.missingRequired.length}</span>`
        : `<span class="raf-pill raf-pill-ok">必填已覆盖</span>`;

    const uncertainHtml =
      summary.uncertainCount > 0
        ? `<span class="raf-pill raf-pill-amber">建议核对 ${summary.uncertainCount}</span>`
        : '';

    bar.innerHTML = `
      <div class="raf-bar-head">
        <span class="raf-bar-title">简历自动填写完成</span>
        <button class="raf-bar-close" title="关闭提示条">×</button>
      </div>
      <div class="raf-bar-stats">
        <span class="raf-pill raf-pill-green">已填 ${summary.filledCount}</span>
        ${uncertainHtml}
        ${missingHtml}
      </div>
      <div class="raf-bar-tip">请逐项核对无误后再手动提交</div>
      <div class="raf-bar-actions">
        <button class="raf-btn" data-act="clear">清除高亮</button>
        <button class="raf-btn raf-btn-warn" data-act="undo">撤销本次填写</button>
      </div>
    `;

    bar.querySelector('.raf-bar-close').addEventListener('click', () => removeFloatingBar());
    bar.querySelector('[data-act="clear"]').addEventListener('click', () => {
      clearHighlights();
      if (callbacks && callbacks.onClear) callbacks.onClear();
    });
    bar.querySelector('[data-act="undo"]').addEventListener('click', () => {
      undoLastFill();
      if (callbacks && callbacks.onUndo) callbacks.onUndo();
    });

    document.body.appendChild(bar);
  }

  global.ResumeFiller = {
    fillSingleField,
    isFieldAlreadyFilled,
    clearHighlights,
    applyFieldHighlight,
    undoLastFill,
    resetUndoStack,
    renderFloatingBar,
    removeFloatingBar
  };
})(typeof window !== 'undefined' ? window : self);
