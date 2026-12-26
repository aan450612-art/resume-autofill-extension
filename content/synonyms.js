/**
 * 值同义词库、省市规范化与智能日期格式化工具
 */
(function (global) {
  'use strict';

  // 同义词等价组：组内任意词都可互相匹配下拉框/单选框选项
  const VALUE_SYNONYM_GROUPS = [
    // 性别
    ['男', '男性', 'male', 'm', '先生'],
    ['女', '女性', 'female', 'f', '女士', '小姐'],

    // 国籍/地区
    ['中国大陆', '中国', '中国内地', '中华人民共和国', '大陆', '内地', 'china', 'prc', 'cn', 'mainland china', '中国(大陆)', '中国（大陆）'],
    ['中国香港', '香港', '香港特别行政区', 'hong kong', 'hk'],
    ['中国澳门', '澳门', '澳门特别行政区', 'macau', 'macao'],
    ['中国台湾', '台湾', '台湾省', 'taiwan'],

    // 手机区号
    ['中国大陆', '+86', '86', '0086', '中国(+86)', '中国大陆(+86)', '中国大陆 +86', 'china(+86)', '中国'],

    // 民族
    ['汉族', '汉', 'han'],
    ['回族', '回'],
    ['满族', '满'],
    ['藏族', '藏'],
    ['维吾尔族', '维吾尔'],
    ['苗族', '苗'],
    ['彝族', '彝'],
    ['壮族', '壮'],
    ['蒙古族', '蒙古'],
    ['朝鲜族', '朝鲜'],
    ['土家族', '土家'],

    // 婚姻状况
    ['未婚', '单身', 'unmarried', 'single'],
    ['已婚', 'married'],
    ['离异', '离婚', 'divorced'],
    ['保密', '未知', '其他'],

    // 政治面貌
    ['中共党员', '党员', '中国共产党党员', '中国共产党员', '正式党员', 'communist party member'],
    ['中共预备党员', '预备党员'],
    ['共青团员', '团员', '中国共产主义青年团团员', 'league member'],
    ['群众', '普通公民', '无党派', '无党派人士', 'citizen', 'masses'],
    ['民主党派', '民主党派人士'],

    // 证件类型
    ['居民身份证', '身份证', '中国居民身份证', '二代身份证', '大陆身份证', 'id card', 'identity card', 'id'],
    ['护照', '中国护照', 'passport'],
    ['港澳居民来往内地通行证', '港澳通行证', '回乡证'],
    ['台湾居民来往大陆通行证', '台胞证'],

    // 学历
    ['博士', '博士研究生', '博士生', 'phd', 'ph.d', 'doctor', 'doctorate'],
    ['硕士', '硕士研究生', '研究生', '硕士生', 'master', 'mba', 'emba'],
    ['本科', '大学本科', '全日制本科', '普通本科', 'bachelor', 'undergraduate'],
    ['大专', '专科', '大学专科', '高职', 'college', 'associate'],
    ['高中', '高中/中专', '中专', '中技', 'high school'],

    // 学位
    ['博士学位', '博士', 'doctor', 'phd'],
    ['硕士学位', '硕士', 'master'],
    ['学士学位', '学士', '本科', 'bachelor'],
    ['无学位', '无', 'none'],

    // 培养方式 / 学习形式
    ['全日制', '统招全日制', '普通全日制', '统招', 'full-time', 'full time'],
    ['非全日制', '在职', 'part-time', 'part time'],

    // 工作性质
    ['全职', '正式', '社招', '校招', 'full-time', 'full time'],
    ['实习', '实习生', 'intern', 'internship'],
    ['兼职', 'part-time', 'part time'],

    // 是/否
    ['是', '有', '接受', '愿意', '同意', 'yes', 'true', 'y'],
    ['否', '无', '不接受', '不愿意', '不同意', '没有', 'no', 'false', 'n'],

    // 英语等级
    ['cet-6', 'cet6', '英语六级', '大学英语六级', '六级', 'tem-4'],
    ['cet-4', 'cet4', '英语四级', '大学英语四级', '四级'],
    ['ielts', '雅思'],
    ['toefl', '托福'],

    // 健康状况
    ['健康', '良好', '优秀', 'healthy', 'good']
  ];

  // 常见占位选项（不可被选中，也被视为"当前未填写"）
  const PLACEHOLDER_OPTION_PATTERNS = [
    /^[-—_\s]*请选择[-—_\s]*$/i,
    /^[-—_\s]*选择[-—_\s]*$/i,
    /^[-—_\s]*请先选择/i,
    /^[-—_\s]*select\b/i,
    /^[-—_\s]*please\s+select/i,
    /^[-—_\s]*choose\b/i,
    /^[-—_\s]*全部[-—_\s]*$/i,
    /^[-—_\s]*不限[-—_\s]*$/i,
    /^[-—_\s]*null[-—_\s]*$/i,
    /^[-—_\s]*--[-—_\s]*$/
  ];

  // 省级行政区后缀清洗
  const REGION_SUFFIX_RE = /(特别行政区|维吾尔自治区|壮族自治区|回族自治区|自治区|省|市|地区|盟|自治州|区|县)$/;

  function normalizeText(str) {
    return String(str || '')
      .trim()
      .toLowerCase()
      .replace(/[\s\u3000\u00a0]+/g, '')
      .replace(/[：:*＊()（）【】[\].,，。、!！?？]/g, '');
  }

  function stripRegionSuffix(str) {
    return String(str || '').trim().replace(REGION_SUFFIX_RE, '');
  }

  function isPlaceholderText(text) {
    const t = String(text || '').trim();
    if (!t) return true;
    return PLACEHOLDER_OPTION_PATTERNS.some((re) => re.test(t));
  }

  /**
   * 展开一个目标值对应的所有等价候选词（按匹配优先级排列）
   */
  function getValueCandidates(rawValue) {
    const raw = String(rawValue || '').trim();
    if (!raw) return [];

    const candidates = [raw];
    const normRaw = normalizeText(raw);

    // 加入去掉省/市/区后缀的地域简写（如 "上海市" -> "上海"，"江苏省" -> "江苏"，"浦东新区" -> "浦东"）
    const stripped = stripRegionSuffix(raw);
    if (stripped && stripped !== raw && stripped.length >= 2) {
      candidates.push(stripped);
    }
    if (raw.endsWith('新区') && raw.length > 2) {
      candidates.push(raw.slice(0, -2));
    }

    // 查找同义词组
    for (const group of VALUE_SYNONYM_GROUPS) {
      const matched = group.some((item) => normalizeText(item) === normRaw);
      if (matched) {
        for (const item of group) {
          if (!candidates.includes(item)) {
            candidates.push(item);
          }
        }
      }
    }

    return candidates;
  }

  /**
   * 从选项列表中寻找与 targetValue 最佳匹配的选项
   * options: Array<{ text: string, value?: string, index: number }>
   * 返回 { option, score } 或 null
   */
  function findBestOptionMatch(options, targetValue) {
    if (!Array.isArray(options) || !options.length || !targetValue) return null;

    const candidates = getValueCandidates(targetValue);
    const normCandidates = candidates.map(normalizeText).filter(Boolean);
    const strippedTarget = normalizeText(stripRegionSuffix(targetValue));

    let best = null;
    let bestScore = 0;

    for (const opt of options) {
      const text = String(opt.text || '').trim();
      const val = String(opt.value || '').trim();
      if (isPlaceholderText(text) && (!val || val === '-1' || val === '0' || isPlaceholderText(val))) {
        continue;
      }

      const normText = normalizeText(text);
      const normVal = normalizeText(val);
      const strippedOpt = normalizeText(stripRegionSuffix(text));

      let score = 0;

      // 1. 精确文本匹配
      if (normText === normCandidates[0]) {
        score = 100;
      } else if (normVal && normVal === normCandidates[0]) {
        score = 96;
      } else if (normCandidates.includes(normText)) {
        // 2. 同义词精确匹配
        score = 92;
      } else if (strippedTarget && strippedTarget.length >= 2 && strippedOpt === strippedTarget) {
        // 3. 省市区去后缀精确匹配（"北京" <-> "北京市"）
        score = 90;
      } else if (normVal && normCandidates.includes(normVal)) {
        score = 86;
      } else {
        // 4. 子串包含匹配（注意避免单字误匹配，如"汉"匹配到"武汉"）
        for (let i = 0; i < normCandidates.length; i++) {
          const cand = normCandidates[i];
          if (cand.length < 2) continue;
          if (normText.includes(cand)) {
            const ratio = cand.length / Math.max(normText.length, 1);
            const s = Math.round(65 + ratio * 20);
            if (s > score) score = s;
          } else if (cand.includes(normText) && normText.length >= 2) {
            const ratio = normText.length / Math.max(cand.length, 1);
            const s = Math.round(60 + ratio * 20);
            if (s > score) score = s;
          }
        }
      }

      if (score > bestScore) {
        bestScore = score;
        best = opt;
      }
    }

    if (best && bestScore >= 60) {
      return { option: best, score: bestScore };
    }
    return null;
  }

  /**
   * 根据目标输入框的特征（type, placeholder, maxlength 等）格式化日期字符串
   */
  function formatDateForInput(rawDate, el, labelText) {
    const raw = String(rawDate || '').trim();
    if (!raw) return raw;

    // 匹配 YYYY-MM-DD / YYYY-MM / YYYY/MM/DD / YYYY.MM
    const m = raw.match(/^(\d{4})(?:[-/.年](\d{1,2}))?(?:[-/.月](\d{1,2}))?/);
    if (!m) return raw;

    const year = m[1];
    const month = m[2] ? m[2].padStart(2, '0') : '01';
    const day = m[3] ? m[3].padStart(2, '0') : '01';
    const hasDay = Boolean(m[3]);
    const hasMonth = Boolean(m[2]);

    const inputType = (el && el.type || '').toLowerCase();
    const placeholder = (el && el.getAttribute && el.getAttribute('placeholder')) || '';
    const maxLen = el && el.maxLength > 0 ? el.maxLength : 0;

    if (inputType === 'date') {
      return `${year}-${month}-${day}`;
    }
    if (inputType === 'month') {
      return `${year}-${month}`;
    }

    // 检查 placeholder 中的格式线索
    if (/yyyy\/mm\/dd/i.test(placeholder)) return `${year}/${month}/${day}`;
    if (/yyyy\.mm\.dd/i.test(placeholder)) return `${year}.${month}.${day}`;
    if (/yyyy-mm-dd/i.test(placeholder)) return `${year}-${month}-${day}`;
    if (/yyyy\/mm(?!\/)/i.test(placeholder)) return `${year}/${month}`;
    if (/yyyy\.mm(?!\.)/i.test(placeholder)) return `${year}.${month}`;
    if (/yyyy-mm(?!-)/i.test(placeholder)) return `${year}-${month}`;
    if (/^\d{4}\/\d{2}\/\d{2}$/.test(placeholder)) return `${year}/${month}/${day}`;
    if (/^\d{4}-\d{2}-\d{2}$/.test(placeholder)) return `${year}-${month}-${day}`;
    if (/^\d{4}-\d{2}$/.test(placeholder)) return `${year}-${month}`;
    if (/^\d{4}\/\d{2}$/.test(placeholder)) return `${year}/${month}`;
    if (/^\d{4}\.\d{2}$/.test(placeholder)) return `${year}.${month}`;
    if (/^\d{4}$/.test(placeholder) || /年份/.test(labelText || '')) return year;

    if (maxLen === 4) return year;
    if (maxLen === 7) return `${year}-${month}`;
    if (maxLen === 10) return `${year}-${month}-${day}`;

    // 默认保留原始粒度
    if (hasDay) return `${year}-${month}-${day}`;
    if (hasMonth) return `${year}-${month}`;
    return year;
  }

  global.ResumeSynonyms = {
    VALUE_SYNONYM_GROUPS,
    normalizeText,
    stripRegionSuffix,
    isPlaceholderText,
    getValueCandidates,
    findBestOptionMatch,
    formatDateForInput
  };
})(typeof window !== 'undefined' ? window : self);
