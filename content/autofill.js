/**
 * Content Script 主入口
 * 监听来自 Popup / 快捷键 / Service Worker 的指令，编排扫描 -> 本地规则匹配 -> (可选)隐私保护AI匹配 -> 自动填写 -> 结果汇报
 */
(function (global) {
  'use strict';

  // 记录最近扫描出的字段引用，便于用户从 Popup 点击“定位”某个未填必填项
  let lastFieldElementMap = new Map();

  async function requestAiMapping(unmatchedFields, settings) {
    if (!settings || !settings.aiEnabled || !settings.aiApiKey || !unmatchedFields.length) {
      return {};
    }

    // 严格隐私保护：仅发送网页表单的“字段标签/占位符/下拉选项”，绝不发送用户的身份证/手机/姓名等真实隐私数据！
    const payloadFields = unmatchedFields.slice(0, 35).map((f) => ({
      fieldId: f.fieldId,
      label: f.label,
      placeholder: f.placeholder,
      section: f.section,
      kind: f.kind,
      options: (f.options || []).slice(0, 12).map((o) => o.text).filter(Boolean)
    }));

    return new Promise((resolve) => {
      chrome.runtime.sendMessage(
        {
          type: 'AI_MAP_FIELDS',
          fields: payloadFields,
          catalog: global.ResumeSchema.AI_SCHEMA_CATALOG,
          settings: {
            aiBaseUrl: settings.aiBaseUrl,
            aiApiKey: settings.aiApiKey,
            aiModel: settings.aiModel
          }
        },
        (resp) => {
          if (chrome.runtime.lastError || !resp || !resp.ok) {
            resolve({});
            return;
          }
          resolve(resp.mapping || {});
        }
      );
    });
  }

  async function runAutofill(overrideOptions) {
    const profile = await global.ResumeSchema.loadProfile();
    const settings = Object.assign(
      {},
      await global.ResumeSchema.loadSettings(),
      overrideOptions || {}
    );

    if (!global.ResumeSchema.isProfileConfigured(profile)) {
      return {
        ok: false,
        error: 'PROFILE_EMPTY',
        message: '您还没有填写个人简历信息，请先点击“编辑我的信息”录入一次。'
      };
    }

    const fields = global.ResumeMatcher.scanFormFields();
    global.ResumeFiller.clearHighlights();
    global.ResumeFiller.resetUndoStack();
    lastFieldElementMap = new Map();

    // 第一阶段：本地规则引擎匹配
    const matchedPlan = new Map();
    const unmatchedFields = [];

    for (const field of fields) {
      lastFieldElementMap.set(field.fieldId, field.el);
      const match = global.ResumeMatcher.matchField(field, profile);
      if (match) {
        matchedPlan.set(field.fieldId, match);
      } else {
        unmatchedFields.push(field);
      }
    }

    // 第二阶段（可选）：若用户开启了 AI 智能映射，仅对未匹配字段做语义键映射
    let aiMappedCount = 0;
    if (settings.aiEnabled && settings.aiApiKey && unmatchedFields.length > 0) {
      const aiMap = await requestAiMapping(unmatchedFields, settings);
      for (const field of unmatchedFields) {
        const schemaKey = aiMap[field.fieldId];
        if (schemaKey && typeof schemaKey === 'string') {
          const val = global.ResumeSchema.getProfileValue(profile, schemaKey, field.entryIndex);
          if (val) {
            matchedPlan.set(field.fieldId, {
              key: schemaKey,
              value: val,
              score: 85,
              source: 'ai'
            });
            aiMappedCount++;
          }
        }
      }
    }

    // 第三阶段：按顺序执行填写（级联下拉框会先填省，等待后自动填市）
    const report = {
      ok: true,
      frameUrl: location.href,
      totalScanned: fields.length,
      filledCount: 0,
      uncertainCount: 0,
      skippedCount: 0,
      aiMappedCount,
      filledItems: [],
      uncertainItems: [],
      missingRequired: []
    };

    for (const field of fields) {
      const match = matchedPlan.get(field.fieldId);

      if (!match) {
        if (field.required && !global.ResumeFiller.isFieldAlreadyFilled(field)) {
          report.missingRequired.push({
            fieldId: field.fieldId,
            label: field.label || field.placeholder || field.name || '未命名必填项',
            reason: '未识别字段'
          });
          if (settings.highlightAfterFill) {
            global.ResumeFiller.applyFieldHighlight(field, 'missing', '未自动识别的必填项，请手动填写');
          }
        }
        continue;
      }

      const res = await global.ResumeFiller.fillSingleField(field, match, {
        fillMode: settings.fillMode
      });

      if (res.status === 'filled') {
        report.filledCount++;
        report.filledItems.push({
          fieldId: field.fieldId,
          label: field.label || match.key,
          value: res.filledValue,
          source: match.source
        });
        if (settings.highlightAfterFill) {
          global.ResumeFiller.applyFieldHighlight(
            field,
            'filled',
            `已自动填写 (${match.source === 'ai' ? 'AI映射' : '规则匹配'}): ${res.filledValue}`
          );
        }
      } else if (res.status === 'uncertain') {
        report.filledCount++;
        report.uncertainCount++;
        report.uncertainItems.push({
          fieldId: field.fieldId,
          label: field.label || match.key,
          value: res.filledValue,
          note: res.note || '请核对'
        });
        if (settings.highlightAfterFill) {
          global.ResumeFiller.applyFieldHighlight(
            field,
            'uncertain',
            `${res.note || '建议核对'}: ${res.filledValue}`
          );
        }
      } else if (res.status === 'skipped_existing') {
        report.skippedCount++;
      } else {
        // 匹配到规则，但用户资料未填或下拉无匹配选项
        if (field.required && !global.ResumeFiller.isFieldAlreadyFilled(field)) {
          report.missingRequired.push({
            fieldId: field.fieldId,
            label: field.label || match.key,
            reason: res.status === 'empty_profile_value' ? '您的简历库中未填写此项' : '选项未匹配，请手动选择'
          });
          if (settings.highlightAfterFill) {
            global.ResumeFiller.applyFieldHighlight(
              field,
              'missing',
              res.status === 'empty_profile_value' ? '您的个人简历库中该项为空，请手动填写' : '未找到匹配选项，请手动选择'
            );
          }
        }
      }
    }

    if (settings.showFloatingBar && (report.filledCount > 0 || report.missingRequired.length > 0)) {
      global.ResumeFiller.renderFloatingBar(report);
    }

    return report;
  }

  function scrollToField(fieldId) {
    const el = lastFieldElementMap.get(fieldId);
    if (!el) return false;
    try {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.focus({ preventScroll: true });
      el.classList.add('raf-pulse');
      setTimeout(() => el.classList.remove('raf-pulse'), 1600);
      return true;
    } catch (_) {
      return false;
    }
  }

  // 注册消息监听器
  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if (!msg || !msg.type) return;

      if (msg.type === 'RUN_AUTOFILL') {
        runAutofill(msg.options)
          .then((res) => sendResponse(res))
          .catch((err) => sendResponse({ ok: false, error: 'RUNTIME_ERROR', message: String(err) }));
        return true; // 异步响应
      }

      if (msg.type === 'UNDO_AUTOFILL') {
        const count = global.ResumeFiller.undoLastFill();
        sendResponse({ ok: true, count });
        return;
      }

      if (msg.type === 'CLEAR_HIGHLIGHTS') {
        global.ResumeFiller.clearHighlights();
        global.ResumeFiller.removeFloatingBar();
        sendResponse({ ok: true });
        return;
      }

      if (msg.type === 'SCROLL_TO_FIELD') {
        const found = scrollToField(msg.fieldId);
        sendResponse({ ok: found });
        return;
      }

      if (msg.type === 'SCAN_PREVIEW') {
        const fields = global.ResumeMatcher.scanFormFields();
        sendResponse({
          ok: true,
          count: fields.length,
          requiredCount: fields.filter((f) => f.required).length
        });
        return;
      }
    });
  }

  // 暴露到 window 便于测试页直接调试
  global.ResumeAutofill = {
    runAutofill,
    scrollToField
  };
})(typeof window !== 'undefined' ? window : self);
