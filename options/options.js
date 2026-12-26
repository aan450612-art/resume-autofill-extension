'use strict';

(async function initOptions() {
  const Schema = window.ResumeSchema;
  let profile = await Schema.loadProfile();
  let settings = await Schema.loadSettings();

  const TAB_TITLES = {
    basic: '个人基本信息',
    intention: '求职意向',
    education: '教育经历',
    work: '工作 / 实习经历',
    project: '项目经历',
    skills: '证书、技能与自我评价',
    custom: '自定义字段规则',
    settings: '高级设置与 AI 辅助'
  };

  // 侧边栏切换
  document.querySelectorAll('#sidebar-nav .nav-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab;
      document.querySelectorAll('#sidebar-nav .nav-item').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.panel').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      const panel = document.querySelector(`.panel[data-panel="${tab}"]`);
      if (panel) panel.classList.add('active');
      document.getElementById('page-title').textContent = TAB_TITLES[tab] || '';
    });
  });

  function showToast(msg, type) {
    const t = document.getElementById('toast');
    t.textContent = msg;
    t.className = `toast ${type || 'success'}`;
    t.classList.remove('hidden');
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.classList.add('hidden'), 2600);
  }

  function escapeAttr(val) {
    return String(val == null ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  // ============== 绑定静态字段 ==============
  function populateStaticFields() {
    document.querySelectorAll('[data-path]').forEach((el) => {
      const path = el.dataset.path;
      const val = Schema.getProfileValue(profile, path, 0);
      el.value = val || '';
    });

    document.getElementById('set-fillMode').value = settings.fillMode || 'empty_only';
    document.getElementById('set-highlight').checked = Boolean(settings.highlightAfterFill);
    document.getElementById('set-floatingBar').checked = Boolean(settings.showFloatingBar);
    document.getElementById('set-aiEnabled').checked = Boolean(settings.aiEnabled);
    document.getElementById('set-aiBaseUrl').value = settings.aiBaseUrl || 'https://api.deepseek.com/v1';
    document.getElementById('set-aiModel').value = settings.aiModel || 'deepseek-chat';
    document.getElementById('set-aiApiKey').value = settings.aiApiKey || '';
  }

  function readStaticFieldsIntoState() {
    document.querySelectorAll('[data-path]').forEach((el) => {
      const parts = el.dataset.path.split('.');
      if (parts.length === 2) {
        if (!profile[parts[0]]) profile[parts[0]] = {};
        profile[parts[0]][parts[1]] = el.value.trim();
      }
    });

    settings = {
      fillMode: document.getElementById('set-fillMode').value,
      highlightAfterFill: document.getElementById('set-highlight').checked,
      showFloatingBar: document.getElementById('set-floatingBar').checked,
      aiEnabled: document.getElementById('set-aiEnabled').checked,
      aiBaseUrl: document.getElementById('set-aiBaseUrl').value.trim() || 'https://api.deepseek.com/v1',
      aiModel: document.getElementById('set-aiModel').value.trim() || 'deepseek-chat',
      aiApiKey: document.getElementById('set-aiApiKey').value.trim()
    };
  }

  // ============== 渲染动态数组模块 ==============

  function renderEducationList() {
    const root = document.getElementById('education-list');
    root.innerHTML = '';
    profile.education.forEach((edu, idx) => {
      const card = document.createElement('div');
      card.className = 'repeat-card';
      card.innerHTML = `
        <div class="repeat-card-head">
          <span class="repeat-card-title">教育经历 #${idx + 1}</span>
          <button class="btn btn-danger btn-sm" data-del="${idx}">删除</button>
        </div>
        <div class="form-grid">
          <div class="field"><label>学校名称</label><input data-f="school" value="${escapeAttr(edu.school)}" placeholder="例如：上海交通大学" /></div>
          <div class="field"><label>学院 / 院系</label><input data-f="college" value="${escapeAttr(edu.college)}" placeholder="例如：机械与动力工程学院" /></div>
          <div class="field"><label>专业名称</label><input data-f="major" value="${escapeAttr(edu.major)}" placeholder="例如：车辆工程" /></div>
          <div class="field"><label>学历</label><input data-f="education" value="${escapeAttr(edu.education)}" placeholder="硕士 / 本科 / 博士" /></div>
          <div class="field"><label>学位</label><input data-f="degree" value="${escapeAttr(edu.degree)}" placeholder="硕士学位 / 学士学位" /></div>
          <div class="field"><label>培养方式</label><input data-f="studyType" value="${escapeAttr(edu.studyType)}" placeholder="全日制" /></div>
          <div class="field"><label>入学时间</label><input data-f="startDate" value="${escapeAttr(edu.startDate)}" placeholder="例如：2022-09" /></div>
          <div class="field"><label>毕业时间</label><input data-f="endDate" value="${escapeAttr(edu.endDate)}" placeholder="例如：2025-06" /></div>
          <div class="field"><label>GPA / 成绩</label><input data-f="gpa" value="${escapeAttr(edu.gpa)}" placeholder="例如：3.8/4.0" /></div>
          <div class="field"><label>专业排名</label><input data-f="rank" value="${escapeAttr(edu.rank)}" placeholder="例如：前10%" /></div>
          <div class="field span-2"><label>主修课程 / 在校经历</label><textarea rows="2" data-f="description">${escapeAttr(edu.description)}</textarea></div>
        </div>
      `;
      card.querySelectorAll('[data-f]').forEach((inp) => {
        inp.addEventListener('input', () => {
          profile.education[idx][inp.dataset.f] = inp.value;
        });
      });
      card.querySelector('[data-del]').addEventListener('click', () => {
        profile.education.splice(idx, 1);
        renderEducationList();
      });
      root.appendChild(card);
    });
  }

  function renderWorkList() {
    const root = document.getElementById('work-list');
    root.innerHTML = '';
    profile.workExperience.forEach((w, idx) => {
      const card = document.createElement('div');
      card.className = 'repeat-card';
      card.innerHTML = `
        <div class="repeat-card-head">
          <span class="repeat-card-title">工作 / 实习经历 #${idx + 1}</span>
          <button class="btn btn-danger btn-sm" data-del="${idx}">删除</button>
        </div>
        <div class="form-grid">
          <div class="field"><label>公司 / 单位名称</label><input data-f="company" value="${escapeAttr(w.company)}" /></div>
          <div class="field"><label>所属部门</label><input data-f="department" value="${escapeAttr(w.department)}" /></div>
          <div class="field"><label>职位名称</label><input data-f="position" value="${escapeAttr(w.position)}" /></div>
          <div class="field"><label>工作地点</label><input data-f="location" value="${escapeAttr(w.location)}" /></div>
          <div class="field"><label>开始时间</label><input data-f="startDate" value="${escapeAttr(w.startDate)}" placeholder="例如：2024-06" /></div>
          <div class="field"><label>结束时间</label><input data-f="endDate" value="${escapeAttr(w.endDate)}" placeholder="例如：2024-11 或 至今" /></div>
          <div class="field span-2"><label>工作职责 / 内容描述</label><textarea rows="3" data-f="description">${escapeAttr(w.description)}</textarea></div>
          <div class="field span-2"><label>工作业绩 / 成果</label><textarea rows="2" data-f="achievement">${escapeAttr(w.achievement)}</textarea></div>
        </div>
      `;
      card.querySelectorAll('[data-f]').forEach((inp) => {
        inp.addEventListener('input', () => {
          profile.workExperience[idx][inp.dataset.f] = inp.value;
        });
      });
      card.querySelector('[data-del]').addEventListener('click', () => {
        profile.workExperience.splice(idx, 1);
        renderWorkList();
      });
      root.appendChild(card);
    });
  }

  function renderProjectList() {
    const root = document.getElementById('project-list');
    root.innerHTML = '';
    profile.projectExperience.forEach((p, idx) => {
      const card = document.createElement('div');
      card.className = 'repeat-card';
      card.innerHTML = `
        <div class="repeat-card-head">
          <span class="repeat-card-title">项目经历 #${idx + 1}</span>
          <button class="btn btn-danger btn-sm" data-del="${idx}">删除</button>
        </div>
        <div class="form-grid">
          <div class="field"><label>项目名称</label><input data-f="name" value="${escapeAttr(p.name)}" /></div>
          <div class="field"><label>担任角色</label><input data-f="role" value="${escapeAttr(p.role)}" /></div>
          <div class="field"><label>开始时间</label><input data-f="startDate" value="${escapeAttr(p.startDate)}" placeholder="例如：2023-03" /></div>
          <div class="field"><label>结束时间</label><input data-f="endDate" value="${escapeAttr(p.endDate)}" placeholder="例如：2024-05" /></div>
          <div class="field span-2"><label>项目描述</label><textarea rows="2" data-f="description">${escapeAttr(p.description)}</textarea></div>
          <div class="field span-2"><label>个人职责</label><textarea rows="2" data-f="responsibility">${escapeAttr(p.responsibility)}</textarea></div>
          <div class="field span-2"><label>项目成果</label><textarea rows="2" data-f="achievement">${escapeAttr(p.achievement)}</textarea></div>
        </div>
      `;
      card.querySelectorAll('[data-f]').forEach((inp) => {
        inp.addEventListener('input', () => {
          profile.projectExperience[idx][inp.dataset.f] = inp.value;
        });
      });
      card.querySelector('[data-del]').addEventListener('click', () => {
        profile.projectExperience.splice(idx, 1);
        renderProjectList();
      });
      root.appendChild(card);
    });
  }

  function renderCertList() {
    const root = document.getElementById('cert-list');
    root.innerHTML = '';
    profile.certificates.forEach((c, idx) => {
      const card = document.createElement('div');
      card.className = 'repeat-card';
      card.innerHTML = `
        <div class="repeat-card-head">
          <span class="repeat-card-title">证书 / 奖项 #${idx + 1}</span>
          <button class="btn btn-danger btn-sm" data-del="${idx}">删除</button>
        </div>
        <div class="form-grid">
          <div class="field"><label>证书 / 奖项名称</label><input data-f="name" value="${escapeAttr(c.name)}" placeholder="例如：大学英语六级 (CET-6)" /></div>
          <div class="field"><label>获得时间</label><input data-f="date" value="${escapeAttr(c.date)}" placeholder="例如：2022-12" /></div>
          <div class="field"><label>颁发机构</label><input data-f="issuer" value="${escapeAttr(c.issuer)}" /></div>
          <div class="field"><label>成绩 / 等级</label><input data-f="score" value="${escapeAttr(c.score)}" placeholder="例如：568" /></div>
        </div>
      `;
      card.querySelectorAll('[data-f]').forEach((inp) => {
        inp.addEventListener('input', () => {
          profile.certificates[idx][inp.dataset.f] = inp.value;
        });
      });
      card.querySelector('[data-del]').addEventListener('click', () => {
        profile.certificates.splice(idx, 1);
        renderCertList();
      });
      root.appendChild(card);
    });
  }

  function renderCustomList() {
    const root = document.getElementById('custom-list');
    root.innerHTML = '';
    if (!profile.customFields.length) {
      root.innerHTML = '<p style="color:#94a3b8;font-size:13px;">暂无自定义规则，点击右上角“+ 新增规则”添加。</p>';
      return;
    }
    profile.customFields.forEach((cf, idx) => {
      const card = document.createElement('div');
      card.className = 'repeat-card';
      card.innerHTML = `
        <div class="repeat-card-head">
          <span class="repeat-card-title">自定义规则 #${idx + 1}</span>
          <button class="btn btn-danger btn-sm" data-del="${idx}">删除</button>
        </div>
        <div class="form-grid">
          <div class="field">
            <label>网页标签关键词（多个用逗号分隔）</label>
            <input data-f="keywords" value="${escapeAttr(cf.keywords)}" placeholder="例如：是否接受调剂,服从调剂" />
          </div>
          <div class="field">
            <label>自动填写的值</label>
            <input data-f="value" value="${escapeAttr(cf.value)}" placeholder="例如：是" />
          </div>
        </div>
      `;
      card.querySelectorAll('[data-f]').forEach((inp) => {
        inp.addEventListener('input', () => {
          profile.customFields[idx][inp.dataset.f] = inp.value;
        });
      });
      card.querySelector('[data-del]').addEventListener('click', () => {
        profile.customFields.splice(idx, 1);
        renderCustomList();
      });
      root.appendChild(card);
    });
  }

  function renderAll() {
    populateStaticFields();
    renderEducationList();
    renderWorkList();
    renderProjectList();
    renderCertList();
    renderCustomList();
  }

  // ============== 按钮事件 ==============

  document.getElementById('btn-add-edu').addEventListener('click', () => {
    profile.education.push({
      school: '', college: '', major: '', education: '', degree: '',
      startDate: '', endDate: '', gpa: '', rank: '', studyType: '全日制', description: ''
    });
    renderEducationList();
  });

  document.getElementById('btn-add-work').addEventListener('click', () => {
    profile.workExperience.push({
      company: '', department: '', position: '', startDate: '', endDate: '',
      location: '', salary: '', description: '', achievement: ''
    });
    renderWorkList();
  });

  document.getElementById('btn-add-project').addEventListener('click', () => {
    profile.projectExperience.push({
      name: '', role: '', startDate: '', endDate: '', description: '', responsibility: '', achievement: ''
    });
    renderProjectList();
  });

  document.getElementById('btn-add-cert').addEventListener('click', () => {
    profile.certificates.push({ name: '', date: '', issuer: '', score: '' });
    renderCertList();
  });

  document.getElementById('btn-add-custom').addEventListener('click', () => {
    profile.customFields.push({ keywords: '', value: '' });
    renderCustomList();
  });

  document.getElementById('btn-save').addEventListener('click', async () => {
    readStaticFieldsIntoState();
    await Schema.saveProfile(profile);
    await Schema.saveSettings(settings);
    showToast('已保存全部个人信息与设置！', 'success');
  });

  document.getElementById('btn-load-sample').addEventListener('click', () => {
    if (!confirm('将用一份示例简历填充当前表单（不会立即覆盖已保存数据，点击“保存全部信息”后生效），确定继续吗？')) {
      return;
    }
    profile = Schema.createSampleProfile();
    renderAll();
    showToast('已载入示例数据，请点击“保存全部信息”后去测试页体验！', 'success');
  });

  document.getElementById('btn-export').addEventListener('click', () => {
    readStaticFieldsIntoState();
    const blob = new Blob([JSON.stringify(profile, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `my-resume-profile-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('已导出简历 JSON 备份文件', 'success');
  });

  const fileInput = document.getElementById('file-import');
  document.getElementById('btn-import').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      profile = Schema.normalizeProfile(parsed);
      renderAll();
      await Schema.saveProfile(profile);
      showToast('导入 JSON 并保存成功！', 'success');
    } catch (err) {
      showToast(`JSON 文件解析失败：${err.message}`, 'error');
    } finally {
      fileInput.value = '';
    }
  });

  renderAll();
})();
