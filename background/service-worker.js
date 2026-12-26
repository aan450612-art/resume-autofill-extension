/**
 * Background Service Worker (Manifest V3)
 * 负责：
 * 1. 响应全局快捷键 Alt+Shift+F 触发当前标签页（含所有 iframe）一键填写
 * 2. 若当前标签页在插件安装前已打开，自动按需注入脚本（无需刷新页面）
 * 3. 代理可选的 AI 字段语义映射请求（规避网页 CORS 限制，且只发送表单标签与字段键清单，不发送任何个人隐私数据）
 */
'use strict';

const CONTENT_JS_FILES = [
  'shared/schema.js',
  'content/synonyms.js',
  'content/matcher.js',
  'content/filler.js',
  'content/autofill.js'
];
const CONTENT_CSS_FILES = ['content/autofill.css'];

async function ensureInjected(tabId) {
  const probe = await chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    func: () => Boolean(window.ResumeAutofill)
  });
  const missingFrames = probe.filter((r) => !r.result).map((r) => r.frameId);
  if (missingFrames.length > 0) {
    try {
      await chrome.scripting.insertCSS({
        target: { tabId, frameIds: missingFrames },
        files: CONTENT_CSS_FILES
      });
    } catch (_) {}
    await chrome.scripting.executeScript({
      target: { tabId, frameIds: missingFrames },
      files: CONTENT_JS_FILES
    });
  }
}

async function triggerTabAutofill(tabId, options) {
  await ensureInjected(tabId);
  const results = await chrome.scripting.executeScript({
    target: { tabId, allFrames: true },
    func: async (opts) => {
      if (window.ResumeAutofill && typeof window.ResumeAutofill.runAutofill === 'function') {
        return await window.ResumeAutofill.runAutofill(opts);
      }
      return null;
    },
    args: [options || {}]
  });

  // 聚合主页面及所有 iframe 的结果
  const aggregated = {
    ok: true,
    totalScanned: 0,
    filledCount: 0,
    uncertainCount: 0,
    skippedCount: 0,
    aiMappedCount: 0,
    filledItems: [],
    uncertainItems: [],
    missingRequired: []
  };

  for (const frameRes of results) {
    const r = frameRes && frameRes.result;
    if (!r) continue;
    if (r.ok === false && r.error === 'PROFILE_EMPTY') {
      return r;
    }
    if (!r.ok) continue;

    aggregated.totalScanned += r.totalScanned || 0;
    aggregated.filledCount += r.filledCount || 0;
    aggregated.uncertainCount += r.uncertainCount || 0;
    aggregated.skippedCount += r.skippedCount || 0;
    aggregated.aiMappedCount += r.aiMappedCount || 0;

    (r.filledItems || []).forEach((it) => aggregated.filledItems.push(Object.assign({ frameId: frameRes.frameId }, it)));
    (r.uncertainItems || []).forEach((it) => aggregated.uncertainItems.push(Object.assign({ frameId: frameRes.frameId }, it)));
    (r.missingRequired || []).forEach((it) => aggregated.missingRequired.push(Object.assign({ frameId: frameRes.frameId }, it)));
  }

  return aggregated;
}

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'trigger-autofill') return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.id) return;

  try {
    await triggerTabAutofill(tab.id, {});
  } catch (err) {
    console.warn('[ResumeAutoFill] 快捷键触发失败:', err);
  }
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || !msg.type) return;

  if (msg.type === 'TRIGGER_TAB_AUTOFILL') {
    triggerTabAutofill(msg.tabId, msg.options)
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, error: 'INJECT_ERROR', message: String(err) }));
    return true;
  }

  if (msg.type === 'TAB_UNDO') {
    chrome.scripting
      .executeScript({
        target: { tabId: msg.tabId, allFrames: true },
        func: () => (window.ResumeFiller ? window.ResumeFiller.undoLastFill() : 0)
      })
      .then((results) => {
        const count = results.reduce((acc, r) => acc + (r.result || 0), 0);
        sendResponse({ ok: true, count });
      })
      .catch((err) => sendResponse({ ok: false, message: String(err) }));
    return true;
  }

  if (msg.type === 'TAB_CLEAR_HIGHLIGHTS') {
    chrome.scripting
      .executeScript({
        target: { tabId: msg.tabId, allFrames: true },
        func: () => {
          if (window.ResumeFiller) {
            window.ResumeFiller.clearHighlights();
            window.ResumeFiller.removeFloatingBar();
          }
        }
      })
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, message: String(err) }));
    return true;
  }

  if (msg.type === 'TAB_SCROLL_TO_FIELD') {
    const target = typeof msg.frameId === 'number'
      ? { tabId: msg.tabId, frameIds: [msg.frameId] }
      : { tabId: msg.tabId, allFrames: true };
    chrome.scripting
      .executeScript({
        target,
        func: (fid) => (window.ResumeAutofill ? window.ResumeAutofill.scrollToField(fid) : false),
        args: [msg.fieldId]
      })
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, message: String(err) }));
    return true;
  }

  if (msg.type === 'AI_MAP_FIELDS') {
    handleAiFieldMapping(msg.fields, msg.catalog, msg.settings)
      .then((mapping) => sendResponse({ ok: true, mapping }))
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }
});

async function handleAiFieldMapping(fields, catalog, settings) {
  if (!settings || !settings.aiApiKey) return {};
  const baseUrl = String(settings.aiBaseUrl || 'https://api.deepseek.com/v1').replace(/\/+$/, '');
  const model = settings.aiModel || 'deepseek-chat';

  const systemPrompt = [
    '你是一个中文招聘表单字段语义映射助手。',
    '用户会给你一组网页表单字段（包含 fieldId、label、placeholder、section、kind、options）以及一份标准简历字段键清单（catalog）。',
    '请把能明确对应到 catalog 的网页字段映射到对应的 key，仅输出一个合法的 JSON 对象，格式为 {"fieldId": "catalog.key"}。',
    '不要输出任何解释文字或 Markdown 代码块；无法确定的字段请忽略，不要猜测。'
  ].join('\n');

  const userPrompt = JSON.stringify({
    catalog,
    unmatchedFields: fields
  });

  const resp = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${settings.aiApiKey}`
    },
    body: JSON.stringify({
      model,
      temperature: 0,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ]
    })
  });

  if (!resp.ok) {
    throw new Error(`AI API HTTP ${resp.status}`);
  }

  const data = await resp.json();
  const content =
    data &&
    data.choices &&
    data.choices[0] &&
    data.choices[0].message &&
    data.choices[0].message.content;

  if (!content) return {};

  const jsonText = content
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');

  const parsed = JSON.parse(jsonText);
  if (!parsed || typeof parsed !== 'object') return {};

  const validKeys = new Set((catalog || []).map((c) => c.key));
  const clean = {};
  for (const [fid, key] of Object.entries(parsed)) {
    if (typeof key === 'string' && validKeys.has(key)) {
      clean[fid] = key;
    }
  }
  return clean;
}
