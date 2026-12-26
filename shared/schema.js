/**
 * 个人简历数据模型、默认模板、示例数据及存储工具
 * 挂载在 window.ResumeSchema（兼容 content script / popup / options / service worker）
 */
(function (global) {
  'use strict';

  const STORAGE_KEYS = {
    PROFILE: 'resume_autofill_profile_v1',
    SETTINGS: 'resume_autofill_settings_v1'
  };

  function createEmptyProfile() {
    return {
      basic: {
        name: '',
        englishName: '',
        gender: '',
        birthDate: '',
        nationality: '中国大陆',
        ethnicity: '汉族',
        maritalStatus: '未婚',
        politicalStatus: '',
        idType: '居民身份证',
        idNumber: '',
        phoneCode: '中国大陆',
        phone: '',
        email: '',
        wechat: '',
        qq: '',
        currentProvince: '',
        currentCity: '',
        currentDistrict: '',
        hukouProvince: '',
        hukouCity: '',
        hukouDistrict: '',
        nativePlaceProvince: '',
        nativePlaceCity: '',
        address: '',
        postalCode: '',
        height: '',
        weight: '',
        healthStatus: '健康',
        highestEducation: '',
        highestDegree: '',
        graduationDate: '',
        school: '',
        major: '',
        workYears: '',
        currentCompany: '',
        currentPosition: '',
        emergencyContactName: '',
        emergencyContactRelation: '',
        emergencyContactPhone: ''
      },
      jobIntention: {
        targetPosition: '',
        targetCity: '',
        expectedSalary: '',
        currentSalary: '',
        availableDate: '随时到岗',
        jobType: '全职'
      },
      education: [
        {
          school: '',
          college: '',
          major: '',
          education: '',
          degree: '',
          startDate: '',
          endDate: '',
          gpa: '',
          rank: '',
          studyType: '全日制',
          description: ''
        }
      ],
      workExperience: [
        {
          company: '',
          department: '',
          position: '',
          startDate: '',
          endDate: '',
          location: '',
          salary: '',
          description: '',
          achievement: ''
        }
      ],
      projectExperience: [
        {
          name: '',
          role: '',
          startDate: '',
          endDate: '',
          description: '',
          responsibility: '',
          achievement: ''
        }
      ],
      certificates: [
        {
          name: '',
          date: '',
          issuer: '',
          score: ''
        }
      ],
      skills: {
        englishLevel: '',
        englishScore: '',
        otherLanguages: '',
        skillsText: '',
        github: '',
        blog: ''
      },
      selfEvaluation: {
        summary: ''
      },
      customFields: [
        // { keywords: '是否接受调剂,服从调剂', value: '是' }
      ]
    };
  }

  function createSampleProfile() {
    return {
      basic: {
        name: '张明远',
        englishName: 'Mingyuan Zhang',
        gender: '男',
        birthDate: '1999-06-15',
        nationality: '中国大陆',
        ethnicity: '汉族',
        maritalStatus: '未婚',
        politicalStatus: '中共党员',
        idType: '居民身份证',
        idNumber: '310115199906150018',
        phoneCode: '中国大陆',
        phone: '13800138000',
        email: 'zhangmingyuan@example.com',
        wechat: 'zmy_1999',
        qq: '123456789',
        currentProvince: '上海市',
        currentCity: '浦东新区',
        currentDistrict: '张江镇',
        hukouProvince: '江苏省',
        hukouCity: '苏州市',
        hukouDistrict: '工业园区',
        nativePlaceProvince: '江苏省',
        nativePlaceCity: '苏州市',
        address: '上海市浦东新区张江高科技园区科苑路88号',
        postalCode: '201203',
        height: '178',
        weight: '70',
        healthStatus: '健康',
        highestEducation: '硕士',
        highestDegree: '硕士学位',
        graduationDate: '2025-06',
        school: '上海交通大学',
        major: '车辆工程',
        workYears: '应届毕业生',
        currentCompany: '',
        currentPosition: '',
        emergencyContactName: '张建国',
        emergencyContactRelation: '父亲',
        emergencyContactPhone: '13900139000'
      },
      jobIntention: {
        targetPosition: '嵌入式软件工程师',
        targetCity: '上海',
        expectedSalary: '18000',
        currentSalary: '',
        availableDate: '随时到岗',
        jobType: '全职'
      },
      education: [
        {
          school: '上海交通大学',
          college: '机械与动力工程学院',
          major: '车辆工程',
          education: '硕士',
          degree: '硕士学位',
          startDate: '2022-09',
          endDate: '2025-06',
          gpa: '3.75/4.0',
          rank: '前10%',
          studyType: '全日制',
          description: '主修汽车电子控制、嵌入式系统设计、AUTOSAR架构、现代控制理论。'
        },
        {
          school: '东南大学',
          college: '机械工程学院',
          major: '车辆工程',
          education: '本科',
          degree: '学士学位',
          startDate: '2018-09',
          endDate: '2022-06',
          gpa: '3.82/4.0',
          rank: '前5%',
          studyType: '全日制',
          description: '获国家奖学金、优秀毕业生。'
        }
      ],
      workExperience: [
        {
          company: '某新能源汽车研究院',
          department: '电控软件部',
          position: '嵌入式软件实习生',
          startDate: '2024-06',
          endDate: '2024-11',
          location: '上海',
          salary: '6000',
          description: '参与新能源整车控制器(VCU)应用层建模与底层驱动开发，基于Simulink完成扭矩控制策略开发及MIL/SIL测试。',
          achievement: '优化CAN通信报文解析逻辑，降低CPU负载率约8%，按期交付2个版本迭代。'
        }
      ],
      projectExperience: [
        {
          name: '基于AUTOSAR的BMS电池管理系统软件开发',
          role: '核心开发',
          startDate: '2023-03',
          endDate: '2024-05',
          description: '针对三元锂电池包开发高精度SOC估算与热管理控制模块。',
          responsibility: '负责扩展卡尔曼滤波(EKF)算法C代码实现、CAN总线UDS诊断协议栈配置及台架标定。',
          achievement: '全温区SOC估算误差控制在2%以内，发表EI会议论文1篇。'
        }
      ],
      certificates: [
        {
          name: '大学英语六级 (CET-6)',
          date: '2021-12',
          issuer: '教育部考试中心',
          score: '568'
        },
        {
          name: '全国计算机等级考试二级C语言',
          date: '2020-09',
          issuer: '教育部考试中心',
          score: '优秀'
        }
      ],
      skills: {
        englishLevel: 'CET-6',
        englishScore: '568',
        otherLanguages: '英语（熟练阅读技术文档及日常交流）',
        skillsText: '熟练掌握 C/C++、Python、MATLAB/Simulink；熟悉 AUTOSAR、CAN/CANFD、UDS诊断协议、CANoe/CANape；熟悉 STM32、英飞凌 TC3xx 系列单片机开发。',
        github: 'https://github.com/zhangmingyuan-demo',
        blog: ''
      },
      selfEvaluation: {
        summary: '车辆工程硕士，具备扎实的嵌入式软件开发与汽车电子控制基础，熟悉新能源电控开发流程与工具链。具备良好的团队协作能力、抗压能力与问题定位能力，工作认真负责，追求高质量代码交付。'
      },
      customFields: [
        { keywords: '是否接受调剂,服从调剂,接受工作地点调剂', value: '是' },
        { keywords: '招聘信息来源,获知渠道,信息来源', value: '公司官网' },
        { keywords: '是否有亲属,亲友在公司,直系亲属', value: '无' }
      ]
    };
  }

  function createDefaultSettings() {
    return {
      fillMode: 'empty_only', // 'empty_only' | 'overwrite'
      highlightAfterFill: true,
      showFloatingBar: true,
      aiEnabled: false,
      aiBaseUrl: 'https://api.deepseek.com/v1',
      aiApiKey: '',
      aiModel: 'deepseek-chat'
    };
  }

  /**
   * 深度合并，确保旧版本数据自动补齐新字段
   */
  function normalizeProfile(raw) {
    const base = createEmptyProfile();
    if (!raw || typeof raw !== 'object') return base;
    return {
      basic: Object.assign({}, base.basic, raw.basic || {}),
      jobIntention: Object.assign({}, base.jobIntention, raw.jobIntention || {}),
      education: Array.isArray(raw.education) && raw.education.length ? raw.education : base.education,
      workExperience: Array.isArray(raw.workExperience) && raw.workExperience.length ? raw.workExperience : base.workExperience,
      projectExperience: Array.isArray(raw.projectExperience) && raw.projectExperience.length ? raw.projectExperience : base.projectExperience,
      certificates: Array.isArray(raw.certificates) && raw.certificates.length ? raw.certificates : base.certificates,
      skills: Object.assign({}, base.skills, raw.skills || {}),
      selfEvaluation: Object.assign({}, base.selfEvaluation, raw.selfEvaluation || {}),
      customFields: Array.isArray(raw.customFields) ? raw.customFields : []
    };
  }

  /**
   * 从 profile 中按路径读取值，例如 "basic.name" 或 "education.0.school"
   * 支持计算派生字段（如 age、currentLocationFull、hukouLocationFull 等）
   */
  function getProfileValue(profile, keyPath, entryIndex) {
    if (!profile || !keyPath) return '';

    const idx = typeof entryIndex === 'number' && entryIndex >= 0 ? entryIndex : 0;

    // 特殊组合/派生字段
    switch (keyPath) {
      case 'derived.age': {
        const bd = profile.basic && profile.basic.birthDate;
        if (!bd) return '';
        const m = bd.match(/^(\d{4})/);
        if (!m) return '';
        const now = new Date();
        let age = now.getFullYear() - parseInt(m[1], 10);
        const md = bd.match(/^\d{4}[-/.](\d{1,2})[-/.](\d{1,2})/);
        if (md) {
          const bm = parseInt(md[1], 10);
          const bday = parseInt(md[2], 10);
          if (now.getMonth() + 1 < bm || (now.getMonth() + 1 === bm && now.getDate() < bday)) {
            age -= 1;
          }
        }
        return age > 0 && age < 100 ? String(age) : '';
      }
      case 'derived.currentLocation': {
        const b = profile.basic || {};
        return [b.currentProvince, b.currentCity, b.currentDistrict].filter(Boolean).join('');
      }
      case 'derived.hukouLocation': {
        const b = profile.basic || {};
        return [b.hukouProvince, b.hukouCity, b.hukouDistrict].filter(Boolean).join('');
      }
      case 'derived.nativePlace': {
        const b = profile.basic || {};
        return [b.nativePlaceProvince, b.nativePlaceCity].filter(Boolean).join('');
      }
      case 'derived.educationPeriod': {
        const edu = (profile.education && profile.education[idx]) || {};
        if (edu.startDate && edu.endDate) return `${edu.startDate} ~ ${edu.endDate}`;
        return edu.startDate || edu.endDate || '';
      }
      case 'derived.workPeriod': {
        const w = (profile.workExperience && profile.workExperience[idx]) || {};
        if (w.startDate && w.endDate) return `${w.startDate} ~ ${w.endDate}`;
        return w.startDate || w.endDate || '';
      }
      case 'derived.projectPeriod': {
        const p = (profile.projectExperience && profile.projectExperience[idx]) || {};
        if (p.startDate && p.endDate) return `${p.startDate} ~ ${p.endDate}`;
        return p.startDate || p.endDate || '';
      }
      case 'derived.allCertificatesText': {
        const certs = (profile.certificates || []).filter((c) => c && c.name);
        return certs
          .map((c) => [c.name, c.score ? `(${c.score})` : '', c.date ? `[${c.date}]` : ''].filter(Boolean).join(' '))
          .join('；');
      }
      case 'derived.highestSchool': {
        return (profile.basic && profile.basic.school) || (profile.education && profile.education[0] && profile.education[0].school) || '';
      }
      case 'derived.highestMajor': {
        return (profile.basic && profile.basic.major) || (profile.education && profile.education[0] && profile.education[0].major) || '';
      }
      case 'derived.highestEducation': {
        return (profile.basic && profile.basic.highestEducation) || (profile.education && profile.education[0] && profile.education[0].education) || '';
      }
      case 'derived.highestDegree': {
        return (profile.basic && profile.basic.highestDegree) || (profile.education && profile.education[0] && profile.education[0].degree) || '';
      }
      case 'derived.graduationDate': {
        return (profile.basic && profile.basic.graduationDate) || (profile.education && profile.education[0] && profile.education[0].endDate) || '';
      }
      default:
        break;
    }

    // 数组项模板，如 "education[].school"
    if (keyPath.includes('[]')) {
      const [arrName, fieldName] = keyPath.split('[].');
      const arr = profile[arrName];
      if (!Array.isArray(arr) || !arr[idx]) return '';
      return arr[idx][fieldName] || '';
    }

    // 常规点路径，如 "basic.name"
    const parts = keyPath.split('.');
    let cur = profile;
    for (const part of parts) {
      if (cur == null) return '';
      cur = cur[part];
    }
    return cur == null ? '' : String(cur);
  }

  /**
   * 供 AI 语义映射参考的字段键清单（只发键名和说明，绝不发真实隐私值）
   */
  const AI_SCHEMA_CATALOG = [
    { key: 'basic.name', desc: '中文姓名' },
    { key: 'basic.englishName', desc: '英文名' },
    { key: 'basic.gender', desc: '性别' },
    { key: 'basic.birthDate', desc: '出生日期' },
    { key: 'derived.age', desc: '年龄' },
    { key: 'basic.nationality', desc: '国籍/地区' },
    { key: 'basic.ethnicity', desc: '民族' },
    { key: 'basic.maritalStatus', desc: '婚姻状况' },
    { key: 'basic.politicalStatus', desc: '政治面貌' },
    { key: 'basic.idType', desc: '证件类型' },
    { key: 'basic.idNumber', desc: '身份证号码/证件号码' },
    { key: 'basic.phoneCode', desc: '手机国际区号/国家代码' },
    { key: 'basic.phone', desc: '手机号码/移动电话' },
    { key: 'basic.email', desc: '电子邮箱' },
    { key: 'basic.wechat', desc: '微信号' },
    { key: 'basic.qq', desc: 'QQ号' },
    { key: 'basic.currentProvince', desc: '现居住地-省' },
    { key: 'basic.currentCity', desc: '现居住地-市' },
    { key: 'basic.currentDistrict', desc: '现居住地-区/县' },
    { key: 'derived.currentLocation', desc: '现居住地（完整省市区）' },
    { key: 'basic.hukouProvince', desc: '户口所在地-省' },
    { key: 'basic.hukouCity', desc: '户口所在地-市' },
    { key: 'basic.hukouDistrict', desc: '户口所在地-区/县' },
    { key: 'derived.hukouLocation', desc: '户口所在地（完整省市区）' },
    { key: 'basic.nativePlaceProvince', desc: '籍贯-省' },
    { key: 'basic.nativePlaceCity', desc: '籍贯-市' },
    { key: 'derived.nativePlace', desc: '籍贯（完整）' },
    { key: 'basic.address', desc: '通信地址/详细地址' },
    { key: 'basic.postalCode', desc: '邮政编码' },
    { key: 'basic.height', desc: '身高' },
    { key: 'basic.weight', desc: '体重' },
    { key: 'basic.healthStatus', desc: '健康状况' },
    { key: 'derived.highestEducation', desc: '最高学历' },
    { key: 'derived.highestDegree', desc: '最高学位' },
    { key: 'derived.graduationDate', desc: '毕业时间' },
    { key: 'derived.highestSchool', desc: '毕业院校' },
    { key: 'derived.highestMajor', desc: '毕业专业' },
    { key: 'basic.workYears', desc: '工作年限' },
    { key: 'basic.currentCompany', desc: '目前就职公司' },
    { key: 'basic.currentPosition', desc: '目前职位' },
    { key: 'basic.emergencyContactName', desc: '紧急联系人姓名' },
    { key: 'basic.emergencyContactRelation', desc: '紧急联系人关系' },
    { key: 'basic.emergencyContactPhone', desc: '紧急联系人电话' },
    { key: 'jobIntention.targetPosition', desc: '期望职位/求职意向' },
    { key: 'jobIntention.targetCity', desc: '期望工作城市' },
    { key: 'jobIntention.expectedSalary', desc: '期望薪资' },
    { key: 'jobIntention.currentSalary', desc: '目前薪资' },
    { key: 'jobIntention.availableDate', desc: '预计到岗时间' },
    { key: 'jobIntention.jobType', desc: '期望工作性质' },
    { key: 'education[].school', desc: '教育经历-学校名称' },
    { key: 'education[].college', desc: '教育经历-学院/院系' },
    { key: 'education[].major', desc: '教育经历-专业名称' },
    { key: 'education[].education', desc: '教育经历-学历' },
    { key: 'education[].degree', desc: '教育经历-学位' },
    { key: 'education[].startDate', desc: '教育经历-入学时间' },
    { key: 'education[].endDate', desc: '教育经历-毕业时间' },
    { key: 'education[].gpa', desc: '教育经历-GPA/成绩' },
    { key: 'education[].rank', desc: '教育经历-专业排名' },
    { key: 'education[].studyType', desc: '教育经历-培养方式/学习形式' },
    { key: 'education[].description', desc: '教育经历-主修课程/在校描述' },
    { key: 'workExperience[].company', desc: '工作/实习经历-公司名称' },
    { key: 'workExperience[].department', desc: '工作/实习经历-部门' },
    { key: 'workExperience[].position', desc: '工作/实习经历-职位' },
    { key: 'workExperience[].startDate', desc: '工作/实习经历-开始时间' },
    { key: 'workExperience[].endDate', desc: '工作/实习经历-结束时间' },
    { key: 'workExperience[].location', desc: '工作/实习经历-工作地点' },
    { key: 'workExperience[].description', desc: '工作/实习经历-工作职责描述' },
    { key: 'workExperience[].achievement', desc: '工作/实习经历-工作业绩' },
    { key: 'projectExperience[].name', desc: '项目经历-项目名称' },
    { key: 'projectExperience[].role', desc: '项目经历-项目角色' },
    { key: 'projectExperience[].startDate', desc: '项目经历-开始时间' },
    { key: 'projectExperience[].endDate', desc: '项目经历-结束时间' },
    { key: 'projectExperience[].description', desc: '项目经历-项目描述' },
    { key: 'projectExperience[].responsibility', desc: '项目经历-个人职责' },
    { key: 'projectExperience[].achievement', desc: '项目经历-项目成果' },
    { key: 'certificates[].name', desc: '证书-证书名称' },
    { key: 'certificates[].date', desc: '证书-获得时间' },
    { key: 'certificates[].issuer', desc: '证书-颁发机构' },
    { key: 'certificates[].score', desc: '证书-成绩/等级' },
    { key: 'skills.englishLevel', desc: '英语等级' },
    { key: 'skills.englishScore', desc: '英语成绩/分数' },
    { key: 'skills.otherLanguages', desc: '语言能力' },
    { key: 'skills.skillsText', desc: '专业技能/技能特长' },
    { key: 'skills.github', desc: 'GitHub/代码主页' },
    { key: 'skills.blog', desc: '个人博客/作品集链接' },
    { key: 'selfEvaluation.summary', desc: '自我评价/个人总结' }
  ];

  async function loadProfile() {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      const res = await chrome.storage.local.get(STORAGE_KEYS.PROFILE);
      return normalizeProfile(res[STORAGE_KEYS.PROFILE]);
    }
    return createEmptyProfile();
  }

  async function saveProfile(profile) {
    const normalized = normalizeProfile(profile);
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      await chrome.storage.local.set({ [STORAGE_KEYS.PROFILE]: normalized });
    }
    return normalized;
  }

  async function loadSettings() {
    const defaults = createDefaultSettings();
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      const res = await chrome.storage.local.get(STORAGE_KEYS.SETTINGS);
      return Object.assign({}, defaults, res[STORAGE_KEYS.SETTINGS] || {});
    }
    return defaults;
  }

  async function saveSettings(settings) {
    const merged = Object.assign({}, createDefaultSettings(), settings || {});
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      await chrome.storage.local.set({ [STORAGE_KEYS.SETTINGS]: merged });
    }
    return merged;
  }

  function isProfileConfigured(profile) {
    if (!profile || !profile.basic) return false;
    const b = profile.basic;
    return Boolean(b.name || b.phone || b.email || b.school);
  }

  global.ResumeSchema = {
    STORAGE_KEYS,
    AI_SCHEMA_CATALOG,
    createEmptyProfile,
    createSampleProfile,
    createDefaultSettings,
    normalizeProfile,
    getProfileValue,
    loadProfile,
    saveProfile,
    loadSettings,
    saveSettings,
    isProfileConfigured
  };
})(typeof window !== 'undefined' ? window : self);
