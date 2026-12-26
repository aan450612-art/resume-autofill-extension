/**
 * 智能表单扫描器 + 语义字段匹配引擎
 * 负责：
 * 1. 扫描页面所有可见表单控件（原生 input/textarea/select/radio/checkbox + 主流前端框架自定义下拉框）
 * 2. 提取每个控件的精准语义标签（label / aria / 表格前单元格 / form-item / 视觉几何邻近文本 / placeholder / name）
 * 3. 识别所处模块上下文（基本信息 / 教育经历 / 工作经历 / 项目经历 / 证书 / 求职意向 / 技能 / 自我评价）与多段索引
 * 4. 识别同标签下的组合/级联控件（如：现居住地 省+市+区，移动电话 区号+号码）
 * 5. 按优先级匹配用户自定义字段与内置 200+ 中英文招聘字段规则
 */
(function (global) {
  'use strict';

  const Syn = global.ResumeSynonyms;

  // 模块上下文关键词
  const SECTION_PATTERNS = [
    { section: 'education', patterns: [/教育经历/, /教育背景/, /学习经历/, /学历信息/, /education/i] },
    { section: 'workExperience', patterns: [/工作经历/, /实习经历/, /工作\/实习/, /工作经验/, /任职经历/, /work\s*experience/i, /employment/i, /internship/i] },
    { section: 'projectExperience', patterns: [/项目经历/, /项目经验/, /科研经历/, /课题经历/, /project/i] },
    { section: 'certificates', patterns: [/证书/, /获奖/, /荣誉/, /资格证/, /语言证书/, /certificate/i, /award/i] },
    { section: 'jobIntention', patterns: [/求职意向/, /应聘意向/, /期望岗位/, /意向信息/, /job\s*intention/i, /career\s*objective/i] },
    { section: 'skills', patterns: [/专业技能/, /技能特长/, /语言能力/, /技术栈/, /skills?/i] },
    { section: 'selfEvaluation', patterns: [/自我评价/, /自我介绍/, /个人总结/, /个人优势/, /附加信息/, /self\s*evaluation/i, /about\s*me/i] },
    { section: 'basic', patterns: [/个人基本信息/, /基本信息/, /个人信息/, /基础信息/, /个人资料/, /basic\s*info/i, /personal\s*info/i] }
  ];

  /**
   * 内置招聘字段匹配规则
   * key: 对应 ResumeSchema 路径
   * sections: 仅在指定模块生效（不填表示全局生效）
   * exact: 高权重精确关键词（清洗标点后精确相等）
   * contains: 包含匹配关键词
   * attrPatterns: 针对 name/id/placeholder 的正则
   * exclude: 排除词（防止误匹配，例如"紧急联系人姓名"不能匹配成"本人姓名"）
   * controlHint: 期望控件类型提示（'select' | 'input' | 'radio' | 'textarea'）
   * priority: 基础权重
   */
  const FIELD_RULES = [
    // ================= 紧急联系人（需优先于普通姓名/电话） =================
    {
      key: 'basic.emergencyContactName',
      exact: ['紧急联系人', '紧急联系人姓名', '应急联系人', '应急联系人姓名'],
      contains: ['紧急联系人姓名', '紧急联系人', '应急联系人'],
      attrPatterns: [/emergency.*name/i, /urgent.*contact/i],
      exclude: ['电话', '手机', '关系', '号码'],
      priority: 120
    },
    {
      key: 'basic.emergencyContactRelation',
      exact: ['紧急联系人关系', '与紧急联系人关系', '与本人关系', '联系人关系'],
      contains: ['紧急联系人关系', '与本人关系', '联系人关系'],
      attrPatterns: [/emergency.*relat/i, /contact.*relat/i],
      priority: 120
    },
    {
      key: 'basic.emergencyContactPhone',
      exact: ['紧急联系人电话', '紧急联系人手机', '紧急联系电话', '应急联系电话'],
      contains: ['紧急联系人电话', '紧急联系人手机', '紧急联系电话', '应急电话'],
      attrPatterns: [/emergency.*phone/i, /emergency.*tel/i, /emergency.*mobile/i],
      priority: 120
    },

    // ================= 个人基本信息 =================
    {
      key: 'basic.englishName',
      exact: ['英文名', '英文姓名', '外文名', 'englishname'],
      contains: ['英文名', '英文姓名', '外文名'],
      attrPatterns: [/english.?name/i, /en.?name/i],
      priority: 110
    },
    {
      key: 'basic.name',
      exact: ['姓名', '真实姓名', '中文姓名', '中文名', '名字', '应聘者姓名', '候选人姓名', 'name', 'fullname'],
      contains: ['真实姓名', '中文姓名', '候选人姓名'],
      attrPatterns: [/^name$/i, /full.?name/i, /user.?name/i, /real.?name/i, /candidate.?name/i, /person.?name/i],
      exclude: ['英文', '公司', '学校', '院校', '专业', '项目', '证书', '简历', '联系人', '职位', '岗位', '文件', '附件', '部门'],
      priority: 100
    },
    {
      key: 'basic.gender',
      exact: ['性别', 'gender', 'sex'],
      contains: ['性别'],
      attrPatterns: [/\bgender\b/i, /\bsex\b/i],
      priority: 105
    },
    {
      key: 'basic.birthDate',
      exact: ['出生日期', '出生年月', '生日', '出生时间', 'birthdate', 'birthday', 'dateofbirth'],
      contains: ['出生日期', '出生年月', '出生时间', '生日'],
      attrPatterns: [/birth/i, /dob\b/i],
      priority: 105
    },
    {
      key: 'derived.age',
      exact: ['年龄', '周岁', 'age'],
      contains: ['年龄'],
      attrPatterns: [/\bage\b/i],
      exclude: ['工龄'],
      priority: 95
    },
    {
      key: 'basic.nationality',
      exact: ['国籍', '国籍地区', '国籍或地区', '国家地区', '国家或地区', '国籍/地区', 'nationality', 'country'],
      contains: ['国籍', '国家/地区', '国家地区'],
      attrPatterns: [/national/i, /citizenship/i],
      exclude: ['区号', '代码'],
      priority: 100
    },
    {
      key: 'basic.ethnicity',
      exact: ['民族', '族别', 'nation', 'ethnicity'],
      contains: ['民族'],
      attrPatterns: [/ethnic/i, /mingzu/i, /minzu/i, /\bnation\b/i],
      exclude: ['国籍', '国际'],
      priority: 105
    },
    {
      key: 'basic.maritalStatus',
      exact: ['婚姻状况', '婚姻状态', '婚育状况', '婚否', 'maritalstatus'],
      contains: ['婚姻状况', '婚姻状态', '婚育'],
      attrPatterns: [/marit/i, /marry/i, /marriage/i],
      priority: 105
    },
    {
      key: 'basic.politicalStatus',
      exact: ['政治面貌', '党派', 'politicalstatus'],
      contains: ['政治面貌'],
      attrPatterns: [/politic/i, /zhengzhi/i],
      priority: 105
    },
    {
      key: 'basic.idType',
      exact: ['证件类型', '身份证件类型', '有效证件类型', 'idtype'],
      contains: ['证件类型'],
      attrPatterns: [/id.?type/i, /cert.?type/i, /card.?type/i, /credential.?type/i],
      exclude: ['号码', '编号'],
      priority: 110
    },
    {
      key: 'basic.idNumber',
      exact: ['身份证号码', '身份证号', '证件号码', '证件号', '身份证', '有效证件号码', 'idnumber', 'idcard'],
      contains: ['身份证号', '证件号码', '证件号', '身份证件号'],
      attrPatterns: [/id.?card/i, /id.?num/i, /id.?no/i, /cert.?num/i, /cert.?no/i, /identity/i],
      exclude: ['类型', '有效期', '照片', '上传'],
      priority: 110
    },
    {
      key: 'basic.phoneCode',
      exact: ['区号', '国家区号', '国际区号', '手机区号', '电话区号'],
      contains: ['国际区号', '手机区号', '国家代码'],
      attrPatterns: [/area.?code/i, /country.?code/i, /phone.?code/i, /mobile.?prefix/i],
      controlHint: 'select',
      priority: 100
    },
    {
      key: 'basic.phone',
      exact: ['移动电话', '手机号码', '手机号', '手机', '联系电话', '联系方式', '电话', '电话号码', 'mobile', 'phone', 'telephone'],
      contains: ['移动电话', '手机号', '联系电话', '本人电话', '联系手机'],
      attrPatterns: [/mobile/i, /phone/i, /cell/i, /\btel\b/i],
      exclude: ['紧急', '应急', '区号', '固定', '座机', '家庭', '办公', '联系人'],
      priority: 100
    },
    {
      key: 'basic.email',
      exact: ['电子邮箱', '邮箱', '邮箱地址', '电子邮件', '个人邮箱', '联系邮箱', 'email', 'mail'],
      contains: ['电子邮箱', '邮箱', '电子邮件'],
      attrPatterns: [/e?-?mail/i],
      priority: 105
    },
    {
      key: 'basic.wechat',
      exact: ['微信', '微信号', '微信账号', 'wechat'],
      contains: ['微信号', '微信'],
      attrPatterns: [/wechat/i, /weixin/i],
      priority: 105
    },
    {
      key: 'basic.qq',
      exact: ['qq', 'qq号', 'qq号码'],
      contains: ['qq号'],
      attrPatterns: [/\bqq\b/i],
      priority: 100
    },

    // ================= 地域类（现居住地 / 户口 / 籍贯 / 通信地址） =================
    {
      key: 'basic.currentProvince',
      exact: ['现居住地省', '居住地省', '所在省份', '现居省份'],
      contains: ['现居住地省', '居住省份', '现居省'],
      attrPatterns: [/cur.*prov/i, /live.*prov/i, /resid.*prov/i],
      priority: 105
    },
    {
      key: 'basic.currentCity',
      exact: ['现居住地市', '居住城市', '现居城市', '目前所在城市', '所在城市'],
      contains: ['现居城市', '居住城市', '目前所在城市', '当前城市'],
      attrPatterns: [/cur.*city/i, /live.*city/i, /resid.*city/i],
      exclude: ['期望', '意向', '目标', '户口', '户籍', '籍贯'],
      priority: 105
    },
    {
      key: 'derived.currentLocation',
      exact: ['现居住地', '居住地', '目前居住地', '现居地', '所在地', '当前所在地', '目前所在地', '常住地'],
      contains: ['现居住地', '目前居住地', '当前居住地', '现居地', '常住地'],
      attrPatterns: [/cur.*addr/i, /live.*place/i, /living/i, /residen/i],
      exclude: ['详细', '通信', '通讯', '户口', '户籍', '籍贯'],
      priority: 100
    },
    {
      key: 'basic.hukouProvince',
      exact: ['户口所在省', '户籍所在省', '户口省份'],
      contains: ['户口省', '户籍省'],
      attrPatterns: [/hukou.*prov/i, /domicile.*prov/i],
      priority: 105
    },
    {
      key: 'basic.hukouCity',
      exact: ['户口所在市', '户籍所在市', '户口城市', '户籍城市'],
      contains: ['户口市', '户籍市', '户口城市', '户籍城市'],
      attrPatterns: [/hukou.*city/i, /domicile.*city/i],
      priority: 105
    },
    {
      key: 'derived.hukouLocation',
      exact: ['户口所在地', '户籍所在地', '户口地', '户籍地', '户口', '户籍'],
      contains: ['户口所在地', '户籍所在地', '户口地', '户籍地', '生源地'],
      attrPatterns: [/hukou/i, /domicile/i, /registered.?residence/i],
      exclude: ['性质', '类型'],
      priority: 102
    },
    {
      key: 'derived.nativePlace',
      exact: ['籍贯', '祖籍', '出生地', 'nativeplace'],
      contains: ['籍贯', '出生地'],
      attrPatterns: [/native.?place/i, /birth.?place/i, /jiguan/i],
      priority: 102
    },
    {
      key: 'basic.address',
      exact: ['通信地址', '通讯地址', '详细地址', '联系地址', '家庭住址', '现住址', '家庭地址', '邮寄地址', '住址', '地址', 'address'],
      contains: ['通信地址', '通讯地址', '详细地址', '联系地址', '家庭住址', '现住址', '邮寄地址'],
      attrPatterns: [/address/i, /street/i, /detail.?addr/i],
      exclude: ['邮箱', '邮件', '网址', '链接', '博客', 'github', '户口', '公司'],
      priority: 98
    },
    {
      key: 'basic.postalCode',
      exact: ['邮政编码', '邮编', 'zipcode', 'postalcode'],
      contains: ['邮政编码', '邮编'],
      attrPatterns: [/zip/i, /postal/i, /postcode/i],
      priority: 105
    },
    {
      key: 'basic.height',
      exact: ['身高', '身高cm', 'height'],
      contains: ['身高'],
      attrPatterns: [/height/i],
      priority: 100
    },
    {
      key: 'basic.weight',
      exact: ['体重', '体重kg', 'weight'],
      contains: ['体重'],
      attrPatterns: [/weight/i],
      priority: 100
    },
    {
      key: 'basic.healthStatus',
      exact: ['健康状况', '身体状况', '健康状态'],
      contains: ['健康状况', '身体状况'],
      attrPatterns: [/health/i],
      priority: 100
    },

    // ================= 基本信息中的学历概览 =================
    {
      key: 'derived.highestDegree',
      sections: ['basic', 'unknown'],
      exact: ['学位', '最高学位', 'degree'],
      contains: ['最高学位', '获得学位'],
      attrPatterns: [/\bdegree\b/i],
      exclude: ['学历'],
      priority: 95
    },
    {
      key: 'derived.highestEducation',
      sections: ['basic', 'unknown'],
      exact: ['学历', '最高学历', '文化程度', '教育程度', 'education'],
      contains: ['最高学历', '文化程度', '教育程度'],
      attrPatterns: [/education.?level/i, /highest.?edu/i, /\beducation\b/i],
      exclude: ['学位', '经历', '背景'],
      priority: 95
    },
    {
      key: 'derived.graduationDate',
      sections: ['basic', 'unknown'],
      exact: ['毕业时间', '毕业年月', '毕业日期', '预计毕业时间', '毕业年份'],
      contains: ['毕业时间', '毕业年月', '毕业日期', '预计毕业'],
      attrPatterns: [/graduat/i],
      priority: 102
    },
    {
      key: 'derived.highestSchool',
      sections: ['basic', 'unknown'],
      exact: ['毕业院校', '毕业学校', '院校名称', '学校名称', '就读学校', '学校', '院校', 'school', 'university'],
      contains: ['毕业院校', '毕业学校', '就读院校', '就读学校', '最高学历学校'],
      attrPatterns: [/school/i, /university/i, /college/i],
      exclude: ['学院', '院系', '专业', '邮箱'],
      priority: 98
    },
    {
      key: 'derived.highestMajor',
      sections: ['basic', 'unknown'],
      exact: ['专业', '所学专业', '专业名称', '主修专业', 'major'],
      contains: ['所学专业', '专业名称', '主修专业'],
      attrPatterns: [/\bmajor\b/i, /specialt/i],
      exclude: ['技能', '排名', '证书', '描述'],
      priority: 98
    },
    {
      key: 'basic.workYears',
      exact: ['工作年限', '工作经验', '工作年数', '从业年限', '工龄'],
      contains: ['工作年限', '工作年数', '从业年限'],
      attrPatterns: [/work.?year/i, /exp.?year/i],
      priority: 98
    },
    {
      key: 'basic.currentCompany',
      sections: ['basic', 'unknown'],
      exact: ['目前公司', '当前公司', '现工作单位', '目前就职公司', '最近工作单位'],
      contains: ['目前公司', '当前公司', '现工作单位', '目前就职'],
      attrPatterns: [/cur.*comp/i],
      priority: 95
    },
    {
      key: 'basic.currentPosition',
      sections: ['basic', 'unknown'],
      exact: ['目前职位', '当前职位', '现职位', '现任职务'],
      contains: ['目前职位', '当前职位', '现任职务'],
      attrPatterns: [/cur.*pos/i, /cur.*title/i],
      priority: 95
    },

    // ================= 求职意向 =================
    {
      key: 'jobIntention.targetPosition',
      exact: ['期望职位', '意向职位', '求职意向', '应聘职位', '期望岗位', '意向岗位', '目标职位'],
      contains: ['期望职位', '意向职位', '期望岗位', '意向岗位', '目标岗位'],
      attrPatterns: [/target.?pos/i, /expect.?pos/i, /desired.?pos/i, /job.?intent/i],
      priority: 105
    },
    {
      key: 'jobIntention.targetCity',
      exact: ['期望工作地点', '期望工作城市', '期望城市', '意向城市', '意向工作地', '期望地点', '工作意向地'],
      contains: ['期望工作地', '期望城市', '意向城市', '意向工作地', '期望地点'],
      attrPatterns: [/expect.?city/i, /target.?city/i, /wish.?city/i, /work.?city/i],
      priority: 105
    },
    {
      key: 'jobIntention.expectedSalary',
      exact: ['期望薪资', '期望月薪', '期望年薪', '薪资要求', '期望待遇', '目标薪资'],
      contains: ['期望薪资', '期望月薪', '期望年薪', '薪资要求'],
      attrPatterns: [/expect.?salary/i, /desired.?salary/i],
      priority: 105
    },
    {
      key: 'jobIntention.currentSalary',
      exact: ['目前薪资', '当前薪资', '目前月薪', '目前年薪', '现薪资'],
      contains: ['目前薪资', '当前薪资', '目前月薪', '目前年薪'],
      attrPatterns: [/cur.?salary/i],
      priority: 105
    },
    {
      key: 'jobIntention.availableDate',
      exact: ['到岗时间', '预计到岗时间', '最快到岗时间', '可入职时间', '入职时间'],
      contains: ['到岗时间', '入职时间'],
      attrPatterns: [/availab/i, /onboard/i, /arrival/i],
      priority: 102
    },
    {
      key: 'jobIntention.jobType',
      exact: ['工作性质', '求职类型', '职位类型', '工作类型'],
      contains: ['工作性质', '求职类型'],
      attrPatterns: [/job.?type/i, /work.?type/i],
      priority: 98
    },

    // ================= 教育经历模块 =================
    {
      key: 'education[].school',
      sections: ['education'],
      exact: ['学校', '学校名称', '院校', '院校名称', '毕业院校', '就读学校', '高校名称', 'school', 'university'],
      contains: ['学校名称', '院校名称', '毕业院校', '就读学校', '学校'],
      attrPatterns: [/school/i, /university/i],
      exclude: ['学院', '院系'],
      priority: 115
    },
    {
      key: 'education[].college',
      sections: ['education', 'basic', 'unknown'],
      exact: ['学院', '院系', '所属学院', '学院名称', '院系名称', 'college', 'faculty'],
      contains: ['所属学院', '学院名称', '院系'],
      attrPatterns: [/faculty/i, /academy/i, /college.?name/i],
      priority: 112
    },
    {
      key: 'education[].major',
      sections: ['education'],
      exact: ['专业', '专业名称', '所学专业', '主修专业', '学科专业', 'major'],
      contains: ['专业名称', '所学专业', '专业'],
      attrPatterns: [/major/i],
      exclude: ['排名', '技能', '描述'],
      priority: 115
    },
    {
      key: 'education[].education',
      sections: ['education'],
      exact: ['学历', '学历层次', '教育程度', 'education'],
      contains: ['学历'],
      attrPatterns: [/education/i],
      exclude: ['学位'],
      priority: 115
    },
    {
      key: 'education[].degree',
      sections: ['education'],
      exact: ['学位', '获得学位', 'degree'],
      contains: ['学位'],
      attrPatterns: [/degree/i],
      exclude: ['学历'],
      priority: 115
    },
    {
      key: 'education[].startDate',
      sections: ['education'],
      exact: ['入学时间', '开始时间', '入学年月', '起止时间开始', '起始时间'],
      contains: ['入学时间', '入学年月', '开始时间', '起始时间'],
      attrPatterns: [/start/i, /begin/i, /from/i],
      priority: 115
    },
    {
      key: 'education[].endDate',
      sections: ['education'],
      exact: ['毕业时间', '结束时间', '毕业年月', '截止时间'],
      contains: ['毕业时间', '毕业年月', '结束时间', '截止时间'],
      attrPatterns: [/end/i, /graduat/i, /to\b/i],
      priority: 115
    },
    {
      key: 'education[].gpa',
      sections: ['education', 'basic', 'unknown'],
      exact: ['gpa', '绩点', '平均绩点', '成绩绩点', '平均成绩', '学分绩点'],
      contains: ['gpa', '绩点'],
      attrPatterns: [/gpa/i],
      priority: 115
    },
    {
      key: 'education[].rank',
      sections: ['education', 'basic', 'unknown'],
      exact: ['专业排名', '成绩排名', '年级排名', '班级排名', '排名'],
      contains: ['专业排名', '成绩排名', '排名'],
      attrPatterns: [/rank/i],
      priority: 112
    },
    {
      key: 'education[].studyType',
      sections: ['education', 'basic', 'unknown'],
      exact: ['培养方式', '学习形式', '就读方式', '统招类型', '是否全日制'],
      contains: ['培养方式', '学习形式', '全日制'],
      attrPatterns: [/study.?type/i, /full.?time/i],
      priority: 110
    },
    {
      key: 'education[].description',
      sections: ['education'],
      exact: ['主修课程', '在校经历', '教育描述', '课程描述', '在校表现', '专业描述'],
      contains: ['主修课程', '在校经历', '教育描述', '在校表现'],
      attrPatterns: [/course/i, /desc/i],
      priority: 108
    },

    // ================= 工作 / 实习经历模块 =================
    {
      key: 'workExperience[].company',
      sections: ['workExperience'],
      exact: ['公司', '公司名称', '单位名称', '工作单位', '企业名称', '实习单位', '实习公司', 'company'],
      contains: ['公司名称', '单位名称', '工作单位', '实习单位', '企业名称'],
      attrPatterns: [/company/i, /employer/i, /org/i],
      priority: 115
    },
    {
      key: 'workExperience[].department',
      sections: ['workExperience'],
      exact: ['部门', '所属部门', '所在部门', '部门名称', 'department'],
      contains: ['所属部门', '所在部门', '部门'],
      attrPatterns: [/depart/i, /dept/i],
      priority: 112
    },
    {
      key: 'workExperience[].position',
      sections: ['workExperience'],
      exact: ['职位', '职位名称', '岗位', '岗位名称', '职务', '担任职位', 'title', 'position'],
      contains: ['职位名称', '岗位名称', '担任职位', '职位', '岗位'],
      attrPatterns: [/position/i, /title/i, /role/i, /job.?name/i],
      priority: 115
    },
    {
      key: 'workExperience[].startDate',
      sections: ['workExperience'],
      exact: ['开始时间', '入职时间', '起始时间', '开始年月'],
      contains: ['开始时间', '入职时间', '起始时间'],
      attrPatterns: [/start/i, /begin/i],
      priority: 115
    },
    {
      key: 'workExperience[].endDate',
      sections: ['workExperience'],
      exact: ['结束时间', '离职时间', '截止时间', '结束年月'],
      contains: ['结束时间', '离职时间', '截止时间'],
      attrPatterns: [/end/i, /leave/i],
      priority: 115
    },
    {
      key: 'workExperience[].location',
      sections: ['workExperience'],
      exact: ['工作地点', '工作城市', '地点', '城市'],
      contains: ['工作地点', '工作城市'],
      attrPatterns: [/location/i, /city/i],
      priority: 110
    },
    {
      key: 'workExperience[].salary',
      sections: ['workExperience'],
      exact: ['薪资', '月薪', '税前月薪', '薪水'],
      contains: ['薪资', '月薪'],
      attrPatterns: [/salary/i],
      priority: 108
    },
    {
      key: 'workExperience[].achievement',
      sections: ['workExperience'],
      exact: ['工作业绩', '主要业绩', '工作成果', '突出贡献'],
      contains: ['工作业绩', '主要业绩', '工作成果'],
      attrPatterns: [/achiev/i, /result/i],
      priority: 112
    },
    {
      key: 'workExperience[].description',
      sections: ['workExperience'],
      exact: ['工作描述', '工作内容', '工作职责', '职责描述', '主要职责', '实习内容', '实习描述', '描述'],
      contains: ['工作描述', '工作内容', '工作职责', '职责描述', '实习内容'],
      attrPatterns: [/desc/i, /duty/i, /respons/i, /summary/i],
      priority: 110
    },

    // ================= 项目经历模块 =================
    {
      key: 'projectExperience[].name',
      sections: ['projectExperience'],
      exact: ['项目名称', '课题名称', '名称', 'projectname'],
      contains: ['项目名称', '课题名称'],
      attrPatterns: [/proj.*name/i, /name/i],
      priority: 115
    },
    {
      key: 'projectExperience[].role',
      sections: ['projectExperience'],
      exact: ['项目角色', '担任角色', '角色', '项目职务', '职位'],
      contains: ['项目角色', '担任角色', '角色'],
      attrPatterns: [/role/i, /duty/i],
      priority: 115
    },
    {
      key: 'projectExperience[].startDate',
      sections: ['projectExperience'],
      exact: ['开始时间', '起始时间', '项目开始时间'],
      contains: ['开始时间', '起始时间'],
      attrPatterns: [/start/i, /begin/i],
      priority: 115
    },
    {
      key: 'projectExperience[].endDate',
      sections: ['projectExperience'],
      exact: ['结束时间', '截止时间', '项目结束时间'],
      contains: ['结束时间', '截止时间'],
      attrPatterns: [/end/i],
      priority: 115
    },
    {
      key: 'projectExperience[].responsibility',
      sections: ['projectExperience'],
      exact: ['个人职责', '项目职责', '主要职责', '职责描述', '负责内容'],
      contains: ['个人职责', '项目职责', '负责内容'],
      attrPatterns: [/respons/i, /duty/i],
      priority: 115
    },
    {
      key: 'projectExperience[].achievement',
      sections: ['projectExperience'],
      exact: ['项目成果', '项目业绩', '取得成果', '成果'],
      contains: ['项目成果', '项目业绩', '取得成果'],
      attrPatterns: [/achiev/i, /result/i, /outcome/i],
      priority: 115
    },
    {
      key: 'projectExperience[].description',
      sections: ['projectExperience'],
      exact: ['项目描述', '项目简介', '项目内容', '项目背景', '描述'],
      contains: ['项目描述', '项目简介', '项目内容'],
      attrPatterns: [/desc/i, /content/i, /intro/i],
      priority: 110
    },

    // ================= 证书与获奖 =================
    {
      key: 'certificates[].name',
      sections: ['certificates'],
      exact: ['证书名称', '奖项名称', '获奖名称', '资格证书', '证书', '名称'],
      contains: ['证书名称', '奖项名称', '获奖名称'],
      attrPatterns: [/cert.*name/i, /award.*name/i, /name/i],
      priority: 115
    },
    {
      key: 'certificates[].date',
      sections: ['certificates'],
      exact: ['获得时间', '获奖时间', '发证时间', '颁证日期', '获取日期', '时间', '日期'],
      contains: ['获得时间', '获奖时间', '发证时间', '获取时间'],
      attrPatterns: [/date/i, /time/i],
      priority: 112
    },
    {
      key: 'certificates[].issuer',
      sections: ['certificates'],
      exact: ['颁发机构', '发证机构', '发证单位', '授予单位'],
      contains: ['颁发机构', '发证机构', '发证单位'],
      attrPatterns: [/issuer/i, /org/i, /authority/i],
      priority: 112
    },
    {
      key: 'certificates[].score',
      sections: ['certificates'],
      exact: ['成绩', '分数', '等级', '证书成绩'],
      contains: ['成绩', '分数', '等级'],
      attrPatterns: [/score/i, /grade/i, /level/i],
      priority: 110
    },

    // ================= 技能 / 语言 / 链接 / 自我评价 =================
    {
      key: 'skills.englishLevel',
      exact: ['英语水平', '英语等级', '外语水平', '外语等级', '英语能力', '英语四六级'],
      contains: ['英语水平', '英语等级', '外语等级', '四六级'],
      attrPatterns: [/english.?level/i, /cet/i],
      priority: 108
    },
    {
      key: 'skills.englishScore',
      exact: ['英语成绩', '英语分数', '四六级分数', '六级分数', '四级分数', '外语成绩'],
      contains: ['英语成绩', '英语分数', '四六级分数'],
      attrPatterns: [/english.?score/i, /cet.?score/i],
      priority: 108
    },
    {
      key: 'skills.otherLanguages',
      exact: ['语言能力', '掌握语言', '外语能力'],
      contains: ['语言能力', '掌握语言'],
      attrPatterns: [/language/i],
      priority: 95
    },
    {
      key: 'skills.skillsText',
      exact: ['专业技能', '技能特长', '个人技能', '掌握技能', 'IT技能', '技术特长', '技能描述'],
      contains: ['专业技能', '技能特长', '掌握技能', '技能描述'],
      attrPatterns: [/skill/i],
      priority: 105
    },
    {
      key: 'skills.github',
      exact: ['github', '代码主页', 'git地址', 'github地址', '开源主页'],
      contains: ['github', '代码主页'],
      attrPatterns: [/github/i, /gitlab/i],
      priority: 110
    },
    {
      key: 'skills.blog',
      exact: ['个人主页', '个人网站', '个人博客', '作品集', '作品链接', '博客地址', 'portfolio', 'website'],
      contains: ['个人主页', '个人博客', '作品集', '个人网站'],
      attrPatterns: [/blog/i, /portfolio/i, /website/i, /homepage/i],
      priority: 105
    },
    {
      key: 'selfEvaluation.summary',
      exact: ['自我评价', '自我介绍', '个人总结', '个人优势', '个人简介', '自我描述', '补充说明', '附加信息'],
      contains: ['自我评价', '自我介绍', '个人总结', '个人优势', '个人简介'],
      attrPatterns: [/self.?eval/i, /self.?intro/i, /summary/i, /about.?me/i, /advantage/i],
      priority: 105
    }
  ];

  // ============== DOM 可见性与辅助函数 ==============

  function isElementVisible(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.disabled || el.getAttribute('aria-hidden') === 'true') return false;
    const style = window.getComputedStyle(el);
    if (!style || style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) {
      return false;
    }
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return false;
    return true;
  }

  function cleanLabelText(text) {
    return String(text || '')
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/^[*＊•·\s]+|[*＊:：\s]+$/g, '')
      .trim();
  }

  function hasRequiredMarker(el, labelEl, rawLabelText) {
    if (el && (el.required || el.getAttribute('aria-required') === 'true')) return true;
    if (rawLabelText && /[*＊]/.test(rawLabelText)) return true;
    if (labelEl) {
      const cls = String(labelEl.className || '');
      if (/required|must|star/i.test(cls)) return true;
      if (labelEl.querySelector && labelEl.querySelector('.required, .must, .star, [class*="require"], [class*="star"]')) {
        return true;
      }
      const before = window.getComputedStyle(labelEl, '::before');
      const after = window.getComputedStyle(labelEl, '::after');
      if ((before && /\*/.test(before.content)) || (after && /\*/.test(after.content))) {
        return true;
      }
    }
    const formItem = el && el.closest && el.closest('.el-form-item, .ant-form-item, .form-group, .form-item, tr, .field');
    if (formItem) {
      if (/\bis-required\b|\brequired\b/i.test(String(formItem.className || ''))) return true;
    }
    return false;
  }

  function extractShortOwnText(node) {
    if (!node) return '';
    // 排除输入控件本身及其内部选项文本
    const clone = node.cloneNode(true);
    clone.querySelectorAll('input, select, textarea, button, script, style, .el-select-dropdown, .ant-select-dropdown').forEach((n) => n.remove());
    return (clone.textContent || '').trim();
  }

  /**
   * 综合 DOM 结构 + 视觉几何位置提取控件的语义标签
   */
  function extractLabelInfo(el) {
    let rawLabel = '';
    let labelEl = null;

    // 1. 显式 <label for="id">
    if (el.id) {
      try {
        const explicit = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
        if (explicit) {
          const t = extractShortOwnText(explicit);
          if (t && t.length <= 40) {
            rawLabel = t;
            labelEl = explicit;
          }
        }
      } catch (_) {}
    }

    // 2. aria-labelledby / aria-label
    if (!rawLabel) {
      const labelledBy = el.getAttribute('aria-labelledby');
      if (labelledBy) {
        const ref = document.getElementById(labelledBy.split(/\s+/)[0]);
        if (ref) {
          rawLabel = extractShortOwnText(ref);
          labelEl = ref;
        }
      }
    }
    if (!rawLabel && el.getAttribute('aria-label')) {
      rawLabel = el.getAttribute('aria-label');
    }

    // 3. 包裹型 <label>（排除单选框自己的选项标签，如 "男"/"女"）
    if (!rawLabel && el.type !== 'radio' && el.type !== 'checkbox') {
      const parentLabel = el.closest('label');
      if (parentLabel) {
        const t = extractShortOwnText(parentLabel);
        if (t && t.length <= 40) {
          rawLabel = t;
          labelEl = parentLabel;
        }
      }
    }

    // 4. 常见 UI 框架的 form-item 标签（ElementUI / AntDesign / NaiveUI / TDesign / Bootstrap / Hotjob / Beisen / Moka）
    if (!rawLabel) {
      const itemSelectors = [
        '.el-form-item',
        '.ant-form-item',
        '.ant-row',
        '.ivu-form-item',
        '.n-form-item',
        '.t-form__item',
        '.arco-form-item',
        '.form-group',
        '.form-item',
        '.form-field',
        '.field-item',
        '.resume-item',
        '.input-group',
        'dl'
      ];
      const container = el.closest(itemSelectors.join(','));
      if (container) {
        const lbl = container.querySelector(
          '.el-form-item__label, .ant-form-item-label, .ivu-form-item-label, .n-form-item-label, .t-form__label, .arco-form-item-label, label, dt, .label, .field-label, .form-label, [class*="label"]'
        );
        if (lbl && !lbl.contains(el)) {
          const t = extractShortOwnText(lbl);
          if (t && t.length <= 40) {
            rawLabel = t;
            labelEl = lbl;
          }
        }
      }
    }

    // 5. 表格布局（Hotjob/大易、国企/传统招聘官网极常见：标签在左侧相邻 <td>/<th>）
    if (!rawLabel) {
      const td = el.closest('td');
      if (td) {
        let prev = td.previousElementSibling;
        if (prev && (prev.tagName === 'TD' || prev.tagName === 'TH')) {
          const t = extractShortOwnText(prev);
          if (t && t.length <= 40 && !prev.querySelector('input, select, textarea')) {
            rawLabel = t;
            labelEl = prev;
          }
        }
      }
    }

    // 6. 向上回溯 3 层找紧邻的前置兄弟标签节点（处理 div/span 网格布局，如 UAES 截图）
    if (!rawLabel) {
      let cur = el;
      for (let depth = 0; depth < 4 && cur && cur !== document.body; depth++) {
        let sib = cur.previousElementSibling;
        while (sib) {
          if (isElementVisible(sib) && !sib.querySelector('input, select, textarea')) {
            const t = extractShortOwnText(sib);
            if (t && t.length >= 1 && t.length <= 36) {
              rawLabel = t;
              labelEl = sib;
              break;
            }
          }
          sib = sib.previousElementSibling;
        }
        if (rawLabel) break;
        cur = cur.parentElement;
      }
    }

    // 7. 视觉几何邻近兜底：查找紧靠控件左侧或正上方最近的短文本标签
    if (!rawLabel) {
      const visual = findVisualNearestLabel(el);
      if (visual) {
        rawLabel = visual.text;
        labelEl = visual.el;
      }
    }

    const cleaned = cleanLabelText(rawLabel);
    const required = hasRequiredMarker(el, labelEl, rawLabel);

    return {
      rawLabel,
      label: cleaned,
      labelEl,
      required
    };
  }

  /**
   * 视觉几何邻近标签查找：在任意复杂嵌套 DOM 中也能找到紧挨左侧/上方的标签
   */
  function findVisualNearestLabel(el) {
    const rect = el.getBoundingClientRect();
    if (!rect || rect.width === 0) return null;

    // 限制在合理祖先容器内扫描，提高性能
    let scope = el.parentElement;
    for (let i = 0; i < 4 && scope && scope.parentElement && scope !== document.body; i++) {
      const sr = scope.getBoundingClientRect();
      if (sr.width > rect.width + 120 && sr.height >= rect.height) break;
      scope = scope.parentElement;
    }
    if (!scope) scope = document.body;

    const candidates = scope.querySelectorAll('label, span, div, td, th, dt, p, strong, b');
    let best = null;
    let bestDist = Infinity;

    for (const node of candidates) {
      if (node === el || node.contains(el) || el.contains(node)) continue;
      if (node.querySelector('input, select, textarea')) continue;
      if (!isElementVisible(node)) continue;

      const text = (node.textContent || '').trim();
      if (!text || text.length > 32) continue;
      // 跳过纯符号或纯按钮文案
      if (/^[*＊\-—\s]+$/.test(text) || /^(保存|提交|取消|关闭|完成|删除|添加|编辑|修改|上传)$/.test(text)) continue;

      const nr = node.getBoundingClientRect();
      if (nr.width === 0 || nr.height === 0 || nr.height > 60) continue;

      // 情况 A：位于控件左侧且垂直对齐
      const horizGap = rect.left - nr.right;
      const vertCenterDiff = Math.abs((rect.top + rect.bottom) / 2 - (nr.top + nr.bottom) / 2);
      if (horizGap >= -6 && horizGap <= 260 && vertCenterDiff <= Math.max(rect.height, 26)) {
        const dist = Math.max(0, horizGap) + vertCenterDiff * 2;
        if (dist < bestDist) {
          bestDist = dist;
          best = { el: node, text };
        }
        continue;
      }

      // 情况 B：位于控件正上方
      const vertGap = rect.top - nr.bottom;
      const leftAlignDiff = Math.abs(rect.left - nr.left);
      if (vertGap >= -4 && vertGap <= 48 && leftAlignDiff <= 80) {
        const dist = 40 + Math.max(0, vertGap) * 2 + leftAlignDiff;
        if (dist < bestDist) {
          bestDist = dist;
          best = { el: node, text };
        }
      }
    }

    return best;
  }

  /**
   * 识别控件所属的简历模块（basic / education / workExperience / ...）
   */
  function detectSection(el) {
    let cur = el;
    let steps = 0;
    while (cur && cur !== document.body && steps < 12) {
      // 检查自身或前置标题节点
      const heading = findHeadingInOrBefore(cur);
      if (heading) {
        for (const item of SECTION_PATTERNS) {
          if (item.patterns.some((re) => re.test(heading))) {
            return { section: item.section, sectionRoot: cur, headingText: heading };
          }
        }
      }
      cur = cur.parentElement;
      steps++;
    }
    return { section: 'unknown', sectionRoot: document.body, headingText: '' };
  }

  function findHeadingInOrBefore(node) {
    // 1. 先检查 node 内部首部标题
    const directHeading = node.querySelector(':scope > h1, :scope > h2, :scope > h3, :scope > h4, :scope > .title, :scope > .section-title, :scope > .module-title, :scope > .header, :scope > .card-header, :scope > legend, :scope > [class*="title"], :scope > [class*="header"]');
    if (directHeading && !directHeading.querySelector('input, select, textarea')) {
      const t = (directHeading.textContent || '').trim();
      if (t && t.length <= 40) return t;
    }

    // 2. 检查紧邻前置兄弟标题
    let prev = node.previousElementSibling;
    let tries = 0;
    while (prev && tries < 2) {
      if (!prev.querySelector('input, select, textarea')) {
        const t = (prev.textContent || '').trim();
        if (t && t.length <= 40) {
          for (const item of SECTION_PATTERNS) {
            if (item.patterns.some((re) => re.test(t))) return t;
          }
        }
      }
      prev = prev.previousElementSibling;
      tries++;
    }

    // 3. 检查 id / class / data-section 属性线索
    const meta = `${node.id || ''} ${node.className || ''} ${node.getAttribute('data-section') || ''}`;
    if (meta.trim()) {
      for (const item of SECTION_PATTERNS) {
        if (item.patterns.some((re) => re.test(meta))) return meta;
      }
    }

    return '';
  }

  /**
   * 扫描页面上所有表单控件，返回结构化描述列表
   */
  function scanFormFields() {
    const fields = [];
    const seenElements = new Set();
    let idCounter = 1;

    // 1. 优先识别自定义 UI 框架下拉框（ElementUI / AntDesign / NaiveUI / TDesign / iView / ARIA combobox）
    const customSelectSelectors = [
      '.el-select',
      '.ant-select',
      '.ivu-select',
      '.n-select',
      '.t-select',
      '.arco-select',
      '[role="combobox"]:not(input):not(select)'
    ];
    document.querySelectorAll(customSelectSelectors.join(',')).forEach((wrapper) => {
      if (!isElementVisible(wrapper)) return;
      // 跳过插件自身的浮层
      if (wrapper.closest('#resume-autofill-bar')) return;
      // 标记内部隐藏 input 避免重复扫描
      wrapper.querySelectorAll('input').forEach((inp) => seenElements.add(inp));
      seenElements.add(wrapper);

      const labelInfo = extractLabelInfo(wrapper);
      const secInfo = detectSection(wrapper);
      const innerInput = wrapper.querySelector('input');
      const placeholder =
        (innerInput && innerInput.getAttribute('placeholder')) ||
        (wrapper.querySelector('.ant-select-selection-placeholder, .el-select__placeholder')?.textContent || '').trim();

      fields.push({
        fieldId: `f_${idCounter++}`,
        kind: 'custom-select',
        el: wrapper,
        innerInput,
        label: labelInfo.label,
        rawLabel: labelInfo.rawLabel,
        labelEl: labelInfo.labelEl,
        required: labelInfo.required,
        placeholder,
        name: (innerInput && innerInput.name) || wrapper.getAttribute('name') || '',
        id: (innerInput && innerInput.id) || wrapper.id || '',
        section: secInfo.section,
        sectionRoot: secInfo.sectionRoot,
        options: []
      });
    });

    // 2. 扫描 Radio 组（按 name 或共同父容器聚合）
    const radioGroups = new Map();
    document.querySelectorAll('input[type="radio"]').forEach((radio) => {
      if (seenElements.has(radio)) return;
      if (radio.closest('#resume-autofill-bar')) return;
      // 注意：有些自定义 radio 隐藏原生 input，只显示外层 label
      const wrapper = radio.closest('label') || radio.parentElement;
      if (!isElementVisible(radio) && !isElementVisible(wrapper)) return;

      seenElements.add(radio);
      const groupKey = radio.name ? `name:${radio.name}` : `parent:${getDomPath(radio.parentElement?.parentElement || radio.parentElement)}`;
      if (!radioGroups.has(groupKey)) {
        radioGroups.set(groupKey, []);
      }
      radioGroups.get(groupKey).push(radio);
    });

    for (const [, radios] of radioGroups.entries()) {
      const first = radios[0];
      const groupAnchor = first.closest('.el-radio-group, .ant-radio-group, td, .form-item, .form-group') || first.parentElement;
      const labelInfo = extractLabelInfo(groupAnchor || first);
      const secInfo = detectSection(groupAnchor || first);

      const options = radios.map((r, index) => {
        let optText = '';
        if (r.id) {
          try {
            const lbl = document.querySelector(`label[for="${CSS.escape(r.id)}"]`);
            if (lbl) optText = (lbl.textContent || '').trim();
          } catch (_) {}
        }
        if (!optText && r.closest('label')) {
          optText = extractShortOwnText(r.closest('label'));
        }
        if (!optText && r.nextSibling) {
          optText = (r.nextSibling.textContent || '').trim();
        }
        if (!optText && r.nextElementSibling) {
          optText = (r.nextElementSibling.textContent || '').trim();
        }
        return {
          index,
          el: r,
          text: optText || r.value || '',
          value: r.value || ''
        };
      });

      fields.push({
        fieldId: `f_${idCounter++}`,
        kind: 'radio',
        el: groupAnchor || first,
        radios,
        label: labelInfo.label,
        rawLabel: labelInfo.rawLabel,
        labelEl: labelInfo.labelEl,
        required: labelInfo.required || radios.some((r) => r.required),
        placeholder: '',
        name: first.name || '',
        id: first.id || '',
        section: secInfo.section,
        sectionRoot: secInfo.sectionRoot,
        options
      });
    }

    // 3. 扫描原生 input / textarea / select
    const nativeSelector = 'input:not([type="hidden"]):not([type="submit"]):not([type="button"]):not([type="reset"]):not([type="image"]):not([type="file"]):not([type="radio"]):not([type="checkbox"]), textarea, select';
    document.querySelectorAll(nativeSelector).forEach((el) => {
      if (seenElements.has(el)) return;
      if (el.closest('#resume-autofill-bar')) return;
      if (!isElementVisible(el)) return;
      seenElements.add(el);

      const tag = el.tagName.toLowerCase();
      const labelInfo = extractLabelInfo(el);
      const secInfo = detectSection(el);

      let kind = 'input';
      let options = [];
      if (tag === 'select') {
        kind = 'select';
        options = Array.from(el.options || []).map((opt, index) => ({
          index,
          text: (opt.text || '').trim(),
          value: opt.value || ''
        }));
      } else if (tag === 'textarea') {
        kind = 'textarea';
      }

      fields.push({
        fieldId: `f_${idCounter++}`,
        kind,
        el,
        label: labelInfo.label,
        rawLabel: labelInfo.rawLabel,
        labelEl: labelInfo.labelEl,
        required: labelInfo.required,
        placeholder: el.getAttribute('placeholder') || '',
        name: el.getAttribute('name') || '',
        id: el.id || '',
        inputType: (el.type || '').toLowerCase(),
        readOnly: Boolean(el.readOnly),
        section: secInfo.section,
        sectionRoot: secInfo.sectionRoot,
        options
      });
    });

    // 4. 识别同标签分组/级联控件（例如：现居住地[省][市]、户口所在地[省][市]、移动电话[区号][手机号]）
    tagGroupedControls(fields);

    // 5. 计算重复段落索引（当一个模块下出现多段教育经历/工作经历时，自动分配 entryIndex = 0, 1, 2...）
    assignEntryIndices(fields);

    return fields;
  }

  function getDomPath(el) {
    const parts = [];
    let cur = el;
    while (cur && cur !== document.body && parts.length < 6) {
      const idx = cur.parentElement ? Array.from(cur.parentElement.children).indexOf(cur) : 0;
      parts.unshift(`${cur.tagName}:${idx}`);
      cur = cur.parentElement;
    }
    return parts.join('/');
  }

  /**
   * 识别共享同一个标签元素的多个控件（如 UAES 截图中的 现居住地 双下拉、户口所在地 双下拉、移动电话 区号+输入框）
   */
  function tagGroupedControls(fields) {
    const byLabelEl = new Map();
    for (const f of fields) {
      if (!f.labelEl) continue;
      if (!byLabelEl.has(f.labelEl)) byLabelEl.set(f.labelEl, []);
      byLabelEl.get(f.labelEl).push(f);
    }

    for (const [, group] of byLabelEl.entries()) {
      if (group.length < 2) continue;

      const labelNorm = Syn.normalizeText(group[0].label);

      // 情况 A：地域级联下拉（现居住地 / 户口所在地 / 籍贯）
      const selects = group.filter((f) => f.kind === 'select' || f.kind === 'custom-select');
      if (selects.length >= 2 && /(居住地|现居|所在地|常住地|户口|户籍|籍贯|出生地|生源地)/.test(labelNorm)) {
        const prefix = /(户口|户籍|生源)/.test(labelNorm)
          ? 'hukou'
          : /(籍贯|出生)/.test(labelNorm)
          ? 'nativePlace'
          : 'current';

        selects[0].forcedKey = `basic.${prefix}Province`;
        selects[0].cascadeRole = 'province';
        selects[0].cascadeSiblings = selects;

        selects[1].forcedKey = `basic.${prefix}City`;
        selects[1].cascadeRole = 'city';
        selects[1].cascadeParent = selects[0];

        if (selects[2] && prefix !== 'nativePlace') {
          selects[2].forcedKey = `basic.${prefix}District`;
          selects[2].cascadeRole = 'district';
          selects[2].cascadeParent = selects[1];
        }
        continue;
      }

      // 情况 B：移动电话 = 区号下拉 + 手机号输入框
      if (/(移动电话|手机|联系电话|电话)/.test(labelNorm) && !/(紧急|应急)/.test(labelNorm)) {
        const sel = group.find((f) => f.kind === 'select' || f.kind === 'custom-select');
        const inp = group.find((f) => f.kind === 'input');
        if (sel && inp) {
          sel.forcedKey = 'basic.phoneCode';
          inp.forcedKey = 'basic.phone';
          continue;
        }
      }

      // 情况 C：起止时间 = 两个输入框（开始时间 + 结束时间）
      const inputs = group.filter((f) => f.kind === 'input');
      if (inputs.length === 2 && /(起止|时间|期间|日期|在读|在职)/.test(labelNorm)) {
        const sec = group[0].section;
        if (sec === 'education') {
          inputs[0].forcedKey = 'education[].startDate';
          inputs[1].forcedKey = 'education[].endDate';
        } else if (sec === 'workExperience') {
          inputs[0].forcedKey = 'workExperience[].startDate';
          inputs[1].forcedKey = 'workExperience[].endDate';
        } else if (sec === 'projectExperience') {
          inputs[0].forcedKey = 'projectExperience[].startDate';
          inputs[1].forcedKey = 'projectExperience[].endDate';
        }
      }
    }
  }

  /**
   * 计算数组型模块中同语义字段的第 N 次出现，用于对应 education[0], education[1]...
   */
  function assignEntryIndices(fields) {
    const multiSections = new Set(['education', 'workExperience', 'projectExperience', 'certificates']);
    const seenCount = new Map();

    for (const f of fields) {
      if (!multiSections.has(f.section)) {
        f.entryIndex = 0;
        continue;
      }
      const sig = `${f.section}::${Syn.normalizeText(f.label || f.placeholder || f.name || f.fieldId)}`;
      const count = seenCount.get(sig) || 0;
      f.entryIndex = count;
      seenCount.set(sig, count + 1);
    }
  }

  /**
   * 对单个扫描出的字段执行本地规则匹配
   * 返回 { key, value, score, source } 或 null
   */
  function matchField(field, profile) {
    // 0. 组合/级联控件强制键
    if (field.forcedKey) {
      const val = global.ResumeSchema.getProfileValue(profile, field.forcedKey, field.entryIndex);
      return {
        key: field.forcedKey,
        value: val,
        score: 150,
        source: 'group-rule'
      };
    }

    const labelNorm = Syn.normalizeText(field.label);
    const placeholderNorm = Syn.normalizeText(field.placeholder);
    const attrText = `${field.name || ''} ${field.id || ''} ${field.placeholder || ''}`.trim();
    const combinedText = `${field.label || ''} ${field.placeholder || ''} ${field.name || ''}`;

    // 1. 优先检查用户自定义字段规则（最高优先级，用户配置即生效）
    if (Array.isArray(profile.customFields)) {
      for (const cf of profile.customFields) {
        if (!cf || !cf.keywords || cf.value == null || cf.value === '') continue;
        const kws = String(cf.keywords)
          .split(/[,，;；|/]/)
          .map((k) => Syn.normalizeText(k))
          .filter(Boolean);
        for (const kw of kws) {
          if (labelNorm === kw || (kw.length >= 2 && (labelNorm.includes(kw) || placeholderNorm.includes(kw)))) {
            return {
              key: `custom:${cf.keywords}`,
              value: String(cf.value),
              score: 140,
              source: 'custom'
            };
          }
        }
      }
    }

    // 2. 特殊：跳过明确是"简历名称"的输入框（如截图右上角“简历名称：个人简历”）
    if (/^(简历名称|简历标题|搜索|验证码|图形验证码|短信验证码|密码|确认密码)$/.test(labelNorm)) {
      return null;
    }

    // 3. 匹配内置规则表
    let bestMatch = null;

    for (const rule of FIELD_RULES) {
      // 模块过滤
      if (rule.sections && !rule.sections.includes(field.section)) {
        continue;
      }

      // 排除词检查
      if (rule.exclude && rule.exclude.some((ex) => combinedText.includes(ex))) {
        continue;
      }

      // 控件类型提示检查
      if (rule.controlHint === 'select' && field.kind !== 'select' && field.kind !== 'custom-select') {
        continue;
      }

      let matchScore = 0;

      // A. 标签精确匹配
      if (labelNorm && rule.exact && rule.exact.some((kw) => Syn.normalizeText(kw) === labelNorm)) {
        matchScore = rule.priority + 30;
      }
      // B. 标签包含匹配
      else if (labelNorm && rule.contains && rule.contains.some((kw) => labelNorm.includes(Syn.normalizeText(kw)))) {
        matchScore = rule.priority + 15;
      }
      // C. placeholder 精确/包含匹配
      else if (placeholderNorm && rule.exact && rule.exact.some((kw) => {
        const nk = Syn.normalizeText(kw);
        return nk.length >= 2 && placeholderNorm.includes(nk);
      })) {
        matchScore = rule.priority;
      }
      // D. name / id / placeholder 正则匹配
      else if (attrText && rule.attrPatterns && rule.attrPatterns.some((re) => re.test(attrText))) {
        matchScore = rule.priority - 10;
      }

      if (matchScore > 0) {
        // 如果是在对应模块下匹配到带模块限定的规则，额外加分
        if (rule.sections && rule.sections.includes(field.section) && field.section !== 'unknown') {
          matchScore += 15;
        }
        if (!bestMatch || matchScore > bestMatch.score) {
          const val = global.ResumeSchema.getProfileValue(profile, rule.key, field.entryIndex);
          bestMatch = {
            key: rule.key,
            value: val,
            score: matchScore,
            source: 'rule'
          };
        }
      }
    }

    return bestMatch;
  }

  global.ResumeMatcher = {
    scanFormFields,
    matchField,
    isElementVisible
  };
})(typeof window !== 'undefined' ? window : self);
