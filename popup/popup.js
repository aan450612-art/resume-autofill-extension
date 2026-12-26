'use strict';

(async function initPopup() {
  const statusEl = document.getElementById('profile-status');
  const btnFill = document.getElementById('btn-fill');
  const btnUndo = document.getElementById('btn-undo');
  const btnClear = document.getElementById('btn-clear');
  const btnOpenOptions = document.getElementById('btn-open-options');
  const linkOptions = document.getElementById('link-options');
  const noticeBox = document.getElementById('notice-box');
  const reportBox = document.getElementById('report-box');

  const profile = await window.ResumeSchema.loadProfile();
  const settings = await window.ResumeSchema.loadSettings();

  // 初始化填写模式单选
  const modeRadio = document.querySelector(`input[name="fillMode"][value="${settings.fillMode}"]`);
  if (modeRadio) modeRadio.checked = true;

  document.querySelectorAll('input[name="fillMode"]').forEach((r) => {
    r.addEventListener('change', async () => {
      await window.ResumeSchema.saveSettings(Object.assign({}, settings, { fillMode: r.value }));
      settings.fillMode = r.value;
    });
  });

  if (window.ResumeSchema.isProfileConfigured(profile)) {
    const nameLabel = profile.basic.name || '已保存个人信息';
    statusEl.textContent = `当前简历：${nameLabel}`;
    statusEl.className = 'brand-sub ready';
  } else {
    statusEl.textContent = '尚未填写简历，请先点击“配置”';
    statusEl.className = 'brand-sub warn';
    showNotice('warn', '首次使用请先点击右上角“配置”录入一次您的个人简历信息，之后在任意招聘官网点击即可自动填写。');
  }

  function openOptions() {
    chrome.runtime.openOptionsPage();
  }
  btnOpenOptions.addEventListener('click', openOptions);
  linkOptions.addEventListener('click', (e) => {
    e.preventDefault();
    openOptions();
  });

  function showNotice(type, text) {
    noticeBox.className = `notice ${type}`;
    noticeBox.textContent = text;
    noticeBox.classList.remove('hidden');
  }

  function hideNotice() {
    noticeBox.classList.add('hidden');
  }

  async function getActiveTab() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    return tab;
  }

  function renderReport(report, tabId) {
    reportBox.classList.remove('hidden');
    document.getElementById('stat-filled').textContent = String(report.filledCount || 0);
    document.getElementById('stat-uncertain').textContent = String(report.uncertainCount || 0);
    document.getElementById('stat-missing').textContent = String((report.missingRequired || []).length);

    const missingGroup = document.getElementById('missing-group');
    const missingList = document.getElementById('missing-list');
    missingList.innerHTML = '';

    if (report.missingRequired && report.missingRequired.length > 0) {
      missingGroup.classList.remove('hidden');
      for (const item of report.missingRequired) {
        const li = document.createElement('li');
        li.className = 'detail-item';
        li.innerHTML = `
          <span class="detail-item-name">${escapeHtml(item.label)}</span>
          <span class="detail-item-tag">${escapeHtml(item.reason || '需手动填')}</span>
        `;
        li.addEventListener('click', () => {
          chrome.runtime.sendMessage({
            type: 'TAB_SCROLL_TO_FIELD',
            tabId,
            frameId: item.frameId,
            fieldId: item.fieldId
          });
        });
        missingList.appendChild(li);
      }
    } else {
      missingGroup.classList.add('hidden');
    }

    const uncertainGroup = document.getElementById('uncertain-group');
    const uncertainList = document.getElementById('uncertain-list');
    uncertainList.innerHTML = '';

    if (report.uncertainItems && report.uncertainItems.length > 0) {
      uncertainGroup.classList.remove('hidden');
      for (const item of report.uncertainItems) {
        const li = document.createElement('li');
        li.className = 'detail-item';
        li.innerHTML = `
          <span class="detail-item-name">${escapeHtml(item.label)}：${escapeHtml(item.value)}</span>
          <span class="detail-item-tag">${escapeHtml(item.note || '请确认')}</span>
        `;
        li.addEventListener('click', () => {
          chrome.runtime.sendMessage({
            type: 'TAB_SCROLL_TO_FIELD',
            tabId,
            frameId: item.frameId,
            fieldId: item.fieldId
          });
        });
        uncertainList.appendChild(li);
      }
    } else {
      uncertainGroup.classList.add('hidden');
    }
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  btnFill.addEventListener('click', async () => {
    hideNotice();
    const tab = await getActiveTab();
    if (!tab || !tab.id) {
      showNotice('error', '未检测到当前网页标签。');
      return;
    }
    if (/^(edge|chrome|about|chrome-extension|extension):\/\//i.test(tab.url || '')) {
      showNotice('warn', '浏览器内置页面无法自动填写，请切换到公司招聘申请网页后再点击。');
      return;
    }

    btnFill.disabled = true;
    btnFill.querySelector('.btn-main-text').textContent = '正在智能识别并填写...';

    const selectedMode = document.querySelector('input[name="fillMode"]:checked')?.value || 'empty_only';

    chrome.runtime.sendMessage(
      {
        type: 'TRIGGER_TAB_AUTOFILL',
        tabId: tab.id,
        options: { fillMode: selectedMode }
      },
      (resp) => {
        btnFill.disabled = false;
        btnFill.querySelector('.btn-main-text').textContent = '一键自动填写当前页';

        if (chrome.runtime.lastError) {
          showNotice('error', `无法连接页面：${chrome.runtime.lastError.message}`);
          return;
        }
        if (!resp || !resp.ok) {
          if (resp && resp.error === 'PROFILE_EMPTY') {
            showNotice('warn', resp.message);
          } else {
            showNotice('error', (resp && resp.message) || '填写过程发生错误，请刷新页面后重试。');
          }
          return;
        }

        renderReport(resp, tab.id);

        if (resp.totalScanned === 0) {
          showNotice('info', '当前页面未检测到可填写的表单输入框。如表单在弹窗或子标签页中，请先展开表单再点击。');
        } else if (resp.filledCount === 0 && resp.skippedCount > 0) {
          showNotice('info', `检测到 ${resp.skippedCount} 个字段已有内容，在“仅填空白项”模式下已跳过。如需覆盖请切换模式。`);
        } else {
          const aiNote = resp.aiMappedCount > 0 ? `（含 AI 辅助匹配 ${resp.aiMappedCount} 项）` : '';
          showNotice('info', `填写完成${aiNote}！绿框=已填，黄框=建议核对，红虚线=必填待填。请检查无误后再提交。`);
        }
      }
    );
  });

  btnUndo.addEventListener('click', async () => {
    const tab = await getActiveTab();
    if (!tab || !tab.id) return;
    chrome.runtime.sendMessage({ type: 'TAB_UNDO', tabId: tab.id }, (resp) => {
      if (resp && resp.ok) {
        reportBox.classList.add('hidden');
        showNotice('info', resp.count > 0 ? `已撤销本次填写的 ${resp.count} 项内容。` : '当前没有可撤销的填写记录。');
      }
    });
  });

  btnClear.addEventListener('click', async () => {
    const tab = await getActiveTab();
    if (!tab || !tab.id) return;
    chrome.runtime.sendMessage({ type: 'TAB_CLEAR_HIGHLIGHTS', tabId: tab.id }, () => {
      showNotice('info', '已清除页面高亮框与提示浮条。');
    });
  });
})();
