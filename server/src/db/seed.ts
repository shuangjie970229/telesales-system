import db from './index';
import bcrypt from 'bcrypt';
import { uuid, now } from '../utils/helpers';

// 时间辅助函数
function hoursAgo(h: number): string {
  return new Date(Date.now() - h * 3600 * 1000).toISOString();
}
function daysAgo(d: number): string {
  return new Date(Date.now() - d * 24 * 3600 * 1000).toISOString();
}
function minutesAgo(m: number): string {
  return new Date(Date.now() - m * 60 * 1000).toISOString();
}

export function runSeed() {
  const ts = now();

  // 清空所有表
  db.prepare('DELETE FROM quotation_items').run();
  db.prepare('DELETE FROM quotations').run();
  db.prepare('DELETE FROM product_price_history').run();
  db.prepare('DELETE FROM products').run();
  db.prepare('DELETE FROM product_categories').run();
  db.prepare('DELETE FROM customer_follow_ups').run();
  db.prepare('DELETE FROM customers').run();
  db.prepare('DELETE FROM leads').run();
  db.prepare('DELETE FROM lead_channels').run();
  db.prepare('DELETE FROM district_store_mappings').run();
  db.prepare('DELETE FROM sessions').run();
  db.prepare('DELETE FROM user_accounts').run();
  db.prepare('DELETE FROM stores').run();

  // ============ 门店 ============
  const stores = [
    { id: uuid(), name: '玄武门店', address: '南京市玄武区中山路100号', phone: '025-88001001', manager: '周经理', openingDate: '2022-03-15', staffCount: 8 },
    { id: uuid(), name: '秦淮门店', address: '南京市秦淮区夫子庙大街66号', phone: '025-88001002', manager: '吴经理', openingDate: '2022-06-20', staffCount: 6 },
    { id: uuid(), name: '江宁门店', address: '南京市江宁区东山街道天元路88号', phone: '025-88001003', manager: '郑经理', openingDate: '2023-01-10', staffCount: 10 },
    { id: uuid(), name: '鼓楼门店', address: '南京市鼓楼区中央路200号', phone: '025-88001004', manager: '王经理', openingDate: '2022-09-08', staffCount: 7 },
  ];

  const insertStore = db.prepare(
    `INSERT INTO stores (id, name, address, phone, manager, openingDate, staffCount, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  for (const s of stores) {
    insertStore.run(s.id, s.name, s.address, s.phone, s.manager, s.openingDate, s.staffCount, ts, ts);
  }

  const storeMap: Record<string, string> = {};
  for (const s of stores) storeMap[s.name] = s.id;

  // ============ 账号 ============
  const adminPassword = bcrypt.hashSync('admin123', 10);

  const accounts = [
    { id: uuid(), name: '管理员', phone: '13800000001', role: 'admin', storeId: null, password: adminPassword },
    { id: uuid(), name: '李电销', phone: '13800000002', role: 'telesales', storeId: null, password: null },
    { id: uuid(), name: '王电销', phone: '13800000003', role: 'telesales', storeId: null, password: null },
    { id: uuid(), name: '张导购', phone: '13800000004', role: 'guide', storeId: storeMap['玄武门店'], password: null },
    { id: uuid(), name: '陈导购', phone: '13800000005', role: 'guide', storeId: storeMap['秦淮门店'], password: null },
    { id: uuid(), name: '刘导购', phone: '13800000006', role: 'guide', storeId: storeMap['江宁门店'], password: null },
    { id: uuid(), name: '赵流量', phone: '13800000007', role: 'traffic', storeId: null, password: null },
  ];

  const insertAccount = db.prepare(
    `INSERT INTO user_accounts (id, name, phone, role, platformUserId, active, storeId, password, createdAt, updatedAt) VALUES (?, ?, ?, ?, NULL, 1, ?, ?, ?, ?)`
  );
  for (const a of accounts) {
    insertAccount.run(a.id, a.name, a.phone, a.role, a.storeId, a.password, ts, ts);
  }

  // ============ 行政区映射 ============
  const districtMappings = [
    { district: '玄武区', storeId: storeMap['玄武门店'] },
    { district: '秦淮区', storeId: storeMap['秦淮门店'] },
    { district: '江宁区', storeId: storeMap['江宁门店'] },
    { district: '鼓楼区', storeId: storeMap['鼓楼门店'] },
  ];

  const insertMapping = db.prepare(
    `INSERT INTO district_store_mappings (id, district, storeId, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?)`
  );
  for (const m of districtMappings) {
    insertMapping.run(uuid(), m.district, m.storeId, ts, ts);
  }

  // ============ 线索渠道 ============
  const channels = [
    { id: uuid(), name: '抖音' },
    { id: uuid(), name: '小红书' },
    { id: uuid(), name: '朋友推荐' },
    { id: uuid(), name: '百度推广' },
  ];

  const insertChannel = db.prepare(
    `INSERT INTO lead_channels (id, name, createdAt, updatedAt) VALUES (?, ?, ?, ?)`
  );
  for (const c of channels) {
    insertChannel.run(c.id, c.name, ts, ts);
  }

  const channelMap: Record<string, string> = {};
  for (const c of channels) channelMap[c.name] = c.id;

  // ============ 客户数据 ============
  // 状态分布: pending(12), connected_interested(10), connected_not_interested(7), no_answer(6), invalid_number(4), rejected(3) = 42
  // 南京各区 + 部分无法识别区域

  interface CustomerSeed {
    name: string; phone: string; address: string; status: string; remark: string;
    callTime: string | null; assignedTo: string | null; assignedAt: string | null;
    followUpRemark: string; telesalesName: string | null; telesalesAssignedAt: string | null;
    followUpStatus: string; dealAmount: number | null; lostReason: string | null;
    source: string | null; leadProviderName: string | null;
    createdAt: string; updatedAt: string;
  }

  const customers: CustomerSeed[] = [
    // ===== 玄武区 (6) =====
    // pending, 已分配电销
    { name: '张伟', phone: '13901001001', address: '南京市玄武区中山路88号', status: 'pending', remark: '', callTime: null, assignedTo: null, assignedAt: null, followUpRemark: '', telesalesName: '李电销', telesalesAssignedAt: hoursAgo(2), followUpStatus: 'pending', dealAmount: null, lostReason: null, source: '抖音', leadProviderName: '赵流量', createdAt: hoursAgo(5), updatedAt: hoursAgo(2) },
    // connected_interested, 已分配导购张导购, following
    { name: '李娜', phone: '13901001002', address: '南京市玄武区珠江路55号', status: 'connected_interested', remark: '客户对全屋定制很感兴趣，预算10万', callTime: hoursAgo(3), assignedTo: '张导购', assignedAt: hoursAgo(2), followUpRemark: '已联系，约周末到店', telesalesName: '李电销', telesalesAssignedAt: hoursAgo(5), followUpStatus: 'following', dealAmount: null, lostReason: null, source: '小红书', leadProviderName: '赵流量', createdAt: hoursAgo(8), updatedAt: hoursAgo(1) },
    // connected_interested, 已分配导购张导购, deal
    { name: '王强', phone: '13901001003', address: '南京市玄武区锁金村12号', status: 'connected_interested', remark: '意向很强，已成交', callTime: daysAgo(1), assignedTo: '张导购', assignedAt: daysAgo(1), followUpRemark: '客户爽快签约', telesalesName: '王电销', telesalesAssignedAt: daysAgo(2), followUpStatus: 'deal', dealAmount: 88000, lostReason: null, source: '朋友推荐', leadProviderName: '赵流量', createdAt: daysAgo(3), updatedAt: hoursAgo(6) },
    // connected_not_interested
    { name: '赵敏', phone: '13901001004', address: '南京市玄武区东方城20号', status: 'connected_not_interested', remark: '客户表示暂时没有装修计划', callTime: hoursAgo(4), assignedTo: null, assignedAt: null, followUpRemark: '', telesalesName: '李电销', telesalesAssignedAt: hoursAgo(6), followUpStatus: 'pending', dealAmount: null, lostReason: null, source: '百度推广', leadProviderName: null, createdAt: daysAgo(1), updatedAt: hoursAgo(4) },
    // no_answer
    { name: '孙浩', phone: '13901001005', address: '南京市玄武区樱驼花园5栋', status: 'no_answer', remark: '连续拨打3次无人接听', callTime: hoursAgo(1), assignedTo: null, assignedAt: null, followUpRemark: '', telesalesName: '王电销', telesalesAssignedAt: hoursAgo(3), followUpStatus: 'pending', dealAmount: null, lostReason: null, source: '抖音', leadProviderName: null, createdAt: daysAgo(1), updatedAt: hoursAgo(1) },
    // pending 未分配
    { name: '周婷', phone: '13901001006', address: '南京市玄武区太平门街18号', status: 'pending', remark: '', callTime: null, assignedTo: null, assignedAt: null, followUpRemark: '', telesalesName: null, telesalesAssignedAt: null, followUpStatus: 'pending', dealAmount: null, lostReason: null, source: '小红书', leadProviderName: '赵流量', createdAt: hoursAgo(10), updatedAt: hoursAgo(10) },

    // ===== 秦淮区 (5) =====
    // connected_interested, 已分配导购陈导购, following
    { name: '吴磊', phone: '13901002001', address: '南京市秦淮区夫子庙大石坝街30号', status: 'connected_interested', remark: '客户想了解厨房翻新', callTime: hoursAgo(2), assignedTo: '陈导购', assignedAt: hoursAgo(1), followUpRemark: '客户在外地，下周回南京', telesalesName: '李电销', telesalesAssignedAt: hoursAgo(4), followUpStatus: 'following', dealAmount: null, lostReason: null, source: '抖音', leadProviderName: '赵流量', createdAt: hoursAgo(6), updatedAt: minutesAgo(30) },
    // connected_interested, 已分配导购陈导购, deal
    { name: '郑华', phone: '13901002002', address: '南京市秦淮区中华路168号', status: 'connected_interested', remark: '老房翻新，预算充足', callTime: daysAgo(2), assignedTo: '陈导购', assignedAt: daysAgo(2), followUpRemark: '签约顺利', telesalesName: '王电销', telesalesAssignedAt: daysAgo(3), followUpStatus: 'deal', dealAmount: 65000, lostReason: null, source: '朋友推荐', leadProviderName: null, createdAt: daysAgo(4), updatedAt: daysAgo(1) },
    // connected_not_interested
    { name: '冯刚', phone: '13901002003', address: '南京市秦淮区长乐路77号', status: 'connected_not_interested', remark: '已找其他公司', callTime: hoursAgo(5), assignedTo: null, assignedAt: null, followUpRemark: '', telesalesName: '李电销', telesalesAssignedAt: hoursAgo(7), followUpStatus: 'pending', dealAmount: null, lostReason: null, source: '百度推广', leadProviderName: null, createdAt: daysAgo(1), updatedAt: hoursAgo(5) },
    // invalid_number
    { name: '陈静', phone: '13901002004', address: '南京市秦淮区瑞金路9号', status: 'invalid_number', remark: '号码已停机', callTime: hoursAgo(2), assignedTo: null, assignedAt: null, followUpRemark: '', telesalesName: '王电销', telesalesAssignedAt: hoursAgo(4), followUpStatus: 'pending', dealAmount: null, lostReason: null, source: '抖音', leadProviderName: null, createdAt: daysAgo(1), updatedAt: hoursAgo(2) },
    // pending 已分配电销
    { name: '褚伟', phone: '13901002005', address: '南京市秦淮区升州路33号', status: 'pending', remark: '', callTime: null, assignedTo: null, assignedAt: null, followUpRemark: '', telesalesName: '李电销', telesalesAssignedAt: hoursAgo(1), followUpStatus: 'pending', dealAmount: null, lostReason: null, source: '小红书', leadProviderName: '赵流量', createdAt: hoursAgo(3), updatedAt: hoursAgo(1) },

    // ===== 建邺区 (3) =====
    // connected_interested, 已分配导购(无对应区县映射→需要手动或用其他方式) - 实际建邺区无映射，会归为unrecognized
    { name: '卫国', phone: '13901003001', address: '南京市建邺区河西大街200号', status: 'connected_interested', remark: '新楼盘装修需求', callTime: hoursAgo(2), assignedTo: null, assignedAt: null, followUpRemark: '', telesalesName: '王电销', telesalesAssignedAt: hoursAgo(4), followUpStatus: 'pending', dealAmount: null, lostReason: null, source: '抖音', leadProviderName: '赵流量', createdAt: hoursAgo(7), updatedAt: hoursAgo(2) },
    // no_answer
    { name: '蒋平', phone: '13901003002', address: '南京市建邺区江东中路99号', status: 'no_answer', remark: '无人接听', callTime: hoursAgo(1), assignedTo: null, assignedAt: null, followUpRemark: '', telesalesName: '李电销', telesalesAssignedAt: hoursAgo(3), followUpStatus: 'pending', dealAmount: null, lostReason: null, source: '百度推广', leadProviderName: null, createdAt: daysAgo(1), updatedAt: hoursAgo(1) },
    // pending 未分配
    { name: '沈倩', phone: '13901003003', address: '南京市建邺区奥体大街18号', status: 'pending', remark: '', callTime: null, assignedTo: null, assignedAt: null, followUpRemark: '', telesalesName: null, telesalesAssignedAt: null, followUpStatus: 'pending', dealAmount: null, lostReason: null, source: '小红书', leadProviderName: null, createdAt: hoursAgo(9), updatedAt: hoursAgo(9) },

    // ===== 鼓楼区 (5) =====
    // connected_interested, 已分配导购(鼓楼区无导购→该区门店无导购时归unrecognized) - 鼓楼门店没有导购绑定
    { name: '韩梅', phone: '13901004001', address: '南京市鼓楼区中央路300号', status: 'connected_interested', remark: '旧房改造，预算8万', callTime: hoursAgo(3), assignedTo: null, assignedAt: null, followUpRemark: '', telesalesName: '王电销', telesalesAssignedAt: hoursAgo(5), followUpStatus: 'pending', dealAmount: null, lostReason: null, source: '朋友推荐', leadProviderName: '赵流量', createdAt: hoursAgo(8), updatedAt: hoursAgo(3) },
    // rejected
    { name: '杨光', phone: '13901004002', address: '南京市鼓楼区北京西路15号', status: 'rejected', remark: '客户直接挂断', callTime: hoursAgo(2), assignedTo: null, assignedAt: null, followUpRemark: '', telesalesName: '李电销', telesalesAssignedAt: hoursAgo(4), followUpStatus: 'pending', dealAmount: null, lostReason: null, source: '抖音', leadProviderName: null, createdAt: daysAgo(1), updatedAt: hoursAgo(2) },
    // connected_not_interested
    { name: '朱莉', phone: '13901004003', address: '南京市鼓楼区察哈尔路66号', status: 'connected_not_interested', remark: '客户预算不够', callTime: hoursAgo(6), assignedTo: null, assignedAt: null, followUpRemark: '', telesalesName: '王电销', telesalesAssignedAt: hoursAgo(8), followUpStatus: 'pending', dealAmount: null, lostReason: null, source: '百度推广', leadProviderName: null, createdAt: daysAgo(1), updatedAt: hoursAgo(6) },
    // pending 已分配电销
    { name: '秦昊', phone: '13901004004', address: '南京市鼓楼区草场门大街88号', status: 'pending', remark: '', callTime: null, assignedTo: null, assignedAt: null, followUpRemark: '', telesalesName: '李电销', telesalesAssignedAt: hoursAgo(1), followUpStatus: 'pending', dealAmount: null, lostReason: null, source: '小红书', leadProviderName: '赵流量', createdAt: hoursAgo(4), updatedAt: hoursAgo(1) },
    // pending 未分配
    { name: '尤鑫', phone: '13901004005', address: '南京市鼓楼区龙江路22号', status: 'pending', remark: '', callTime: null, assignedTo: null, assignedAt: null, followUpRemark: '', telesalesName: null, telesalesAssignedAt: null, followUpStatus: 'pending', dealAmount: null, lostReason: null, source: '抖音', leadProviderName: null, createdAt: hoursAgo(12), updatedAt: hoursAgo(12) },

    // ===== 浦口区 (3) =====
    // connected_interested, 需手动分配(浦口区无映射)
    { name: '许琳', phone: '13901005001', address: '南京市浦口区江浦街道文德路6号', status: 'connected_interested', remark: '毛坯房装修', callTime: hoursAgo(2), assignedTo: null, assignedAt: null, followUpRemark: '', telesalesName: '王电销', telesalesAssignedAt: hoursAgo(4), followUpStatus: 'pending', dealAmount: null, lostReason: null, source: '抖音', leadProviderName: '赵流量', createdAt: hoursAgo(6), updatedAt: hoursAgo(2) },
    // no_answer
    { name: '何龙', phone: '13901005002', address: '南京市浦口区桥北新区泰山街道', status: 'no_answer', remark: '未接通', callTime: hoursAgo(1), assignedTo: null, assignedAt: null, followUpRemark: '', telesalesName: '李电销', telesalesAssignedAt: hoursAgo(3), followUpStatus: 'pending', dealAmount: null, lostReason: null, source: '百度推广', leadProviderName: null, createdAt: daysAgo(1), updatedAt: hoursAgo(1) },
    // pending 未分配
    { name: '吕鹏', phone: '13901005003', address: '南京市浦口区沿江街道泰冯路', status: 'pending', remark: '', callTime: null, assignedTo: null, assignedAt: null, followUpRemark: '', telesalesName: null, telesalesAssignedAt: null, followUpStatus: 'pending', dealAmount: null, lostReason: null, source: '小红书', leadProviderName: null, createdAt: hoursAgo(11), updatedAt: hoursAgo(11) },

    // ===== 栖霞区 (3) =====
    // connected_interested, 需手动分配(栖霞区无映射)
    { name: '施涛', phone: '13901006001', address: '南京市栖霞区仙林大学城文苑路', status: 'connected_interested', remark: '婚房装修，3室2厅', callTime: hoursAgo(2), assignedTo: null, assignedAt: null, followUpRemark: '', telesalesName: '王电销', telesalesAssignedAt: hoursAgo(5), followUpStatus: 'pending', dealAmount: null, lostReason: null, source: '小红书', leadProviderName: '赵流量', createdAt: hoursAgo(7), updatedAt: hoursAgo(2) },
    // invalid_number
    { name: '张红', phone: '13901006002', address: '南京市栖霞区迈皋桥街道和燕路', status: 'invalid_number', remark: '空号', callTime: hoursAgo(1), assignedTo: null, assignedAt: null, followUpRemark: '', telesalesName: '李电销', telesalesAssignedAt: hoursAgo(3), followUpStatus: 'pending', dealAmount: null, lostReason: null, source: '抖音', leadProviderName: null, createdAt: daysAgo(1), updatedAt: hoursAgo(1) },
    // pending 已分配电销
    { name: '孔超', phone: '13901006003', address: '南京市栖霞区尧化门街道尧佳路', status: 'pending', remark: '', callTime: null, assignedTo: null, assignedAt: null, followUpRemark: '', telesalesName: '王电销', telesalesAssignedAt: hoursAgo(1), followUpStatus: 'pending', dealAmount: null, lostReason: null, source: '百度推广', leadProviderName: null, createdAt: hoursAgo(3), updatedAt: hoursAgo(1) },

    // ===== 雨花台区 (2) =====
    // connected_not_interested
    { name: '曹颖', phone: '13901007001', address: '南京市雨花台区雨花南路33号', status: 'connected_not_interested', remark: '客户已有装修公司', callTime: hoursAgo(3), assignedTo: null, assignedAt: null, followUpRemark: '', telesalesName: '李电销', telesalesAssignedAt: hoursAgo(5), followUpStatus: 'pending', dealAmount: null, lostReason: null, source: '抖音', leadProviderName: null, createdAt: daysAgo(1), updatedAt: hoursAgo(3) },
    // pending 未分配
    { name: '严杰', phone: '13901007002', address: '南京市雨花台区铁心桥街道', status: 'pending', remark: '', callTime: null, assignedTo: null, assignedAt: null, followUpRemark: '', telesalesName: null, telesalesAssignedAt: null, followUpStatus: 'pending', dealAmount: null, lostReason: null, source: '小红书', leadProviderName: null, createdAt: hoursAgo(8), updatedAt: hoursAgo(8) },

    // ===== 江宁区 (5) =====
    // connected_interested, 已分配导购刘导购, following
    { name: '华强', phone: '13901008001', address: '南京市江宁区东山街道竹山路88号', status: 'connected_interested', remark: '客户想了解现代简约风格', callTime: hoursAgo(2), assignedTo: '刘导购', assignedAt: hoursAgo(1), followUpRemark: '已发报价单', telesalesName: '王电销', telesalesAssignedAt: hoursAgo(4), followUpStatus: 'following', dealAmount: null, lostReason: null, source: '抖音', leadProviderName: '赵流量', createdAt: hoursAgo(6), updatedAt: minutesAgo(45) },
    // connected_interested, 已分配导购刘导购, deal
    { name: '金鑫', phone: '13901008002', address: '南京市江宁区科学园天元中路', status: 'connected_interested', remark: '别墅装修，预算50万', callTime: daysAgo(2), assignedTo: '刘导购', assignedAt: daysAgo(2), followUpRemark: '高价值客户，已签约', telesalesName: '李电销', telesalesAssignedAt: daysAgo(3), followUpStatus: 'deal', dealAmount: 520000, lostReason: null, source: '朋友推荐', leadProviderName: '赵流量', createdAt: daysAgo(5), updatedAt: daysAgo(1) },
    // connected_interested, 已分配导购刘导购, lost
    { name: '陶然', phone: '13901008003', address: '南京市江宁区秣陵街道将军大道', status: 'connected_interested', remark: '客户比价后选择其他公司', callTime: daysAgo(3), assignedTo: '刘导购', assignedAt: daysAgo(3), followUpRemark: '客户嫌价格高', telesalesName: '王电销', telesalesAssignedAt: daysAgo(4), followUpStatus: 'lost', dealAmount: null, lostReason: '价格太高，客户选择竞品', source: '小红书', leadProviderName: null, createdAt: daysAgo(6), updatedAt: daysAgo(2) },
    // no_answer
    { name: '姜伟', phone: '13901008004', address: '南京市江宁区淳化街道', status: 'no_answer', remark: '未接通', callTime: hoursAgo(1), assignedTo: null, assignedAt: null, followUpRemark: '', telesalesName: '李电销', telesalesAssignedAt: hoursAgo(3), followUpStatus: 'pending', dealAmount: null, lostReason: null, source: '百度推广', leadProviderName: null, createdAt: daysAgo(1), updatedAt: hoursAgo(1) },
    // pending 已分配电销
    { name: '戚薇', phone: '13901008005', address: '南京市江宁区谷里街道', status: 'pending', remark: '', callTime: null, assignedTo: null, assignedAt: null, followUpRemark: '', telesalesName: '王电销', telesalesAssignedAt: hoursAgo(1), followUpStatus: 'pending', dealAmount: null, lostReason: null, source: '抖音', leadProviderName: '赵流量', createdAt: hoursAgo(4), updatedAt: hoursAgo(1) },

    // ===== 六合区 (2) =====
    // rejected
    { name: '谢安', phone: '13901009001', address: '南京市六合区雄州街道龙津路', status: 'rejected', remark: '客户拒接', callTime: hoursAgo(2), assignedTo: null, assignedAt: null, followUpRemark: '', telesalesName: '李电销', telesalesAssignedAt: hoursAgo(4), followUpStatus: 'pending', dealAmount: null, lostReason: null, source: '抖音', leadProviderName: null, createdAt: daysAgo(1), updatedAt: hoursAgo(2) },
    // pending 未分配
    { name: '邹勇', phone: '13901009002', address: '南京市六合区大厂街道新华路', status: 'pending', remark: '', callTime: null, assignedTo: null, assignedAt: null, followUpRemark: '', telesalesName: null, telesalesAssignedAt: null, followUpStatus: 'pending', dealAmount: null, lostReason: null, source: '小红书', leadProviderName: null, createdAt: hoursAgo(10), updatedAt: hoursAgo(10) },

    // ===== 溧水区 (2) =====
    // invalid_number
    { name: '喻洁', phone: '13901010001', address: '南京市溧水区永阳街道大东门街', status: 'invalid_number', remark: '号码不存在', callTime: hoursAgo(1), assignedTo: null, assignedAt: null, followUpRemark: '', telesalesName: '王电销', telesalesAssignedAt: hoursAgo(3), followUpStatus: 'pending', dealAmount: null, lostReason: null, source: '百度推广', leadProviderName: null, createdAt: daysAgo(1), updatedAt: hoursAgo(1) },
    // pending 已分配电销
    { name: '柏松', phone: '13901010002', address: '南京市溧水区白马镇', status: 'pending', remark: '', callTime: null, assignedTo: null, assignedAt: null, followUpRemark: '', telesalesName: '李电销', telesalesAssignedAt: hoursAgo(1), followUpStatus: 'pending', dealAmount: null, lostReason: null, source: '抖音', leadProviderName: '赵流量', createdAt: hoursAgo(3), updatedAt: hoursAgo(1) },

    // ===== 高淳区 (2) =====
    // connected_not_interested
    { name: '水清', phone: '13901011001', address: '南京市高淳区淳溪镇通贤街', status: 'connected_not_interested', remark: '客户表示不需要', callTime: hoursAgo(3), assignedTo: null, assignedAt: null, followUpRemark: '', telesalesName: '王电销', telesalesAssignedAt: hoursAgo(5), followUpStatus: 'pending', dealAmount: null, lostReason: null, source: '小红书', leadProviderName: null, createdAt: daysAgo(1), updatedAt: hoursAgo(3) },
    // pending 未分配
    { name: '窦章', phone: '13901011002', address: '南京市高淳区固城湖', status: 'pending', remark: '', callTime: null, assignedTo: null, assignedAt: null, followUpRemark: '', telesalesName: null, telesalesAssignedAt: null, followUpStatus: 'pending', dealAmount: null, lostReason: null, source: '抖音', leadProviderName: null, createdAt: hoursAgo(9), updatedAt: hoursAgo(9) },

    // ===== 无法识别区域 (4) =====
    // connected_interested - 地址无区县关键词
    { name: '云鹏', phone: '13901012001', address: '南京市仙林大学城', status: 'connected_interested', remark: '新婚装修', callTime: hoursAgo(2), assignedTo: null, assignedAt: null, followUpRemark: '', telesalesName: '李电销', telesalesAssignedAt: hoursAgo(4), followUpStatus: 'pending', dealAmount: null, lostReason: null, source: '抖音', leadProviderName: '赵流量', createdAt: hoursAgo(6), updatedAt: hoursAgo(2) },
    // pending 未分配 - 地址无区县关键词
    { name: '苏红', phone: '13901012002', address: '南京南站附近', status: 'pending', remark: '', callTime: null, assignedTo: null, assignedAt: null, followUpRemark: '', telesalesName: null, telesalesAssignedAt: null, followUpStatus: 'pending', dealAmount: null, lostReason: null, source: '小红书', leadProviderName: null, createdAt: hoursAgo(8), updatedAt: hoursAgo(8) },
    // no_answer
    { name: '潘莹', phone: '13901012003', address: '仙林', status: 'no_answer', remark: '未接通', callTime: hoursAgo(1), assignedTo: null, assignedAt: null, followUpRemark: '', telesalesName: '王电销', telesalesAssignedAt: hoursAgo(3), followUpStatus: 'pending', dealAmount: null, lostReason: null, source: '百度推广', leadProviderName: null, createdAt: daysAgo(1), updatedAt: hoursAgo(1) },
    // pending 已分配电销
    { name: '葛飞', phone: '13901012004', address: '南京市河西', status: 'pending', remark: '', callTime: null, assignedTo: null, assignedAt: null, followUpRemark: '', telesalesName: '李电销', telesalesAssignedAt: hoursAgo(1), followUpStatus: 'pending', dealAmount: null, lostReason: null, source: '抖音', leadProviderName: '赵流量', createdAt: hoursAgo(3), updatedAt: hoursAgo(1) },
  ];

  const insertCustomer = db.prepare(
    `INSERT INTO customers (id, name, phone, address, status, remark, callTime, assignedTo, assignedAt,
       followUpRemark, telesalesName, telesalesAssignedAt, followUpStatus, dealAmount, lostReason,
       source, leadProviderName, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const customerIds: string[] = [];
  for (const c of customers) {
    const id = uuid();
    customerIds.push(id);
    insertCustomer.run(
      id, c.name, c.phone, c.address, c.status, c.remark, c.callTime, c.assignedTo, c.assignedAt,
      c.followUpRemark, c.telesalesName, c.telesalesAssignedAt, c.followUpStatus, c.dealAmount,
      c.lostReason, c.source, c.leadProviderName, c.createdAt, c.updatedAt
    );
  }

  // ============ 跟进记录（给已分配导购的客户） ============
  // 已分配导购的客户: 李娜(张导购), 王强(张导购), 吴磊(陈导购), 郑华(陈导购), 华强(刘导购), 金鑫(刘导购), 陶然(刘导购)
  const followUpCustomers = [
    { customerIdx: 1, guide: '张导购', records: [
      { content: '初次联系客户，客户表示对全屋定制感兴趣，预算约10万。已添加微信发送案例图册。', createdAt: hoursAgo(1), attachments: [] },
    ]},
    { customerIdx: 2, guide: '张导购', records: [
      { content: '客户到店参观，对北欧风格很满意。', createdAt: daysAgo(1), attachments: [] },
      { content: '确认设计方案，签约成交，金额88000元。', createdAt: hoursAgo(6), attachments: [] },
    ]},
    { customerIdx: 6, guide: '陈导购', records: [
      { content: '联系客户，客户在外地出差，约定下周回南京后到店沟通。', createdAt: minutesAgo(30), attachments: [] },
    ]},
    { customerIdx: 7, guide: '陈导购', records: [
      { content: '客户到店看方案，比较满意。', createdAt: daysAgo(2), attachments: [] },
      { content: '最终确认合同，签约金额65000元。', createdAt: daysAgo(1), attachments: [] },
    ]},
    { customerIdx: 27, guide: '刘导购', records: [
      { content: '已联系客户，客户想看现代简约风格的案例，已发送报价单。', createdAt: minutesAgo(45), attachments: [] },
    ]},
    { customerIdx: 28, guide: '刘导购', records: [
      { content: '高价值客户，别墅装修。初次沟通需求详细。', createdAt: daysAgo(2), attachments: [] },
      { content: '客户确认设计方案，签约520000元。', createdAt: daysAgo(1), attachments: [] },
    ]},
    { customerIdx: 29, guide: '刘导购', records: [
      { content: '客户比价后认为我们价格偏高，选择竞品公司。', createdAt: daysAgo(2), attachments: [] },
    ]},
  ];

  const insertFollowUp = db.prepare(
    `INSERT INTO customer_follow_ups (id, customerId, content, attachments, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?)`
  );

  for (const fc of followUpCustomers) {
    const customerId = customerIds[fc.customerIdx];
    for (const r of fc.records) {
      insertFollowUp.run(uuid(), customerId, r.content, JSON.stringify(r.attachments), r.createdAt, r.createdAt);
    }
  }

  // ============ 线索 ============
  // 部分已转化（指向上面创建的客户），部分 pending
  const leads = [
    { name: '钱涛', phone: '13700001001', address: '南京市玄武区中山门大街', channelId: channelMap['抖音'], channelName: '抖音', status: 'pending', convertedCustomerId: null },
    { name: '孙丽', phone: '13700001002', address: '南京市江宁区东山街道', channelId: channelMap['小红书'], channelName: '小红书', status: 'pending', convertedCustomerId: null },
    { name: '王强', phone: '13901001003', address: '南京市玄武区锁金村12号', channelId: channelMap['朋友推荐'], channelName: '朋友推荐', status: 'assigned', convertedCustomerId: customerIds[2], assignedTo: '张导购' },
    { name: '郑华', phone: '13901002002', address: '南京市秦淮区中华路168号', channelId: channelMap['朋友推荐'], channelName: '朋友推荐', status: 'assigned', convertedCustomerId: customerIds[7], assignedTo: '陈导购' },
    { name: '金鑫', phone: '13901008002', address: '南京市江宁区科学园天元中路', channelId: channelMap['朋友推荐'], channelName: '朋友推荐', status: 'assigned', convertedCustomerId: customerIds[28], assignedTo: '刘导购' },
    { name: '李明', phone: '13700001003', address: '南京市鼓楼区中央路', channelId: channelMap['百度推广'], channelName: '百度推广', status: 'pending', convertedCustomerId: null },
    { name: '赵雪', phone: '13700001004', address: '南京市栖霞区仙林', channelId: channelMap['抖音'], channelName: '抖音', status: 'pending', convertedCustomerId: null },
  ];

  const insertLead = db.prepare(
    `INSERT INTO leads (id, name, phone, address, channelId, channelName, providerName, providerAccountId, status, assignedTo, assignedAt, convertedCustomerId, createdAt, updatedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const l of leads) {
    const leadId = uuid();
    const leadTs = l.status === 'assigned' ? daysAgo(3) : hoursAgo(5);
    const assignedAt = l.status === 'assigned' ? daysAgo(2) : null;
    insertLead.run(
      leadId, l.name, l.phone, l.address, l.channelId, l.channelName,
      '赵流量', accounts[6].id, l.status, l.assignedTo || null, assignedAt,
      l.convertedCustomerId, leadTs, leadTs
    );
  }

  // ============ 产品分类数据 ============
  const categories = [
    {
      name: '冰箱',
      icon: '🧊',
      sortOrder: 1,
      customFields: [
        { key: 'energyRating', label: '能效等级', type: 'select', options: ['一级', '二级', '三级'] },
        { key: 'capacity', label: '容量', type: 'text' },
        { key: 'size', label: '尺寸', type: 'text' },
        { key: 'color', label: '颜色', type: 'text' },
      ],
    },
    {
      name: '洗衣机',
      icon: '🧺',
      sortOrder: 2,
      customFields: [
        { key: 'energyRating', label: '能效等级', type: 'select', options: ['一级', '二级', '三级'] },
        { key: 'capacity', label: '容量', type: 'text' },
        { key: 'size', label: '尺寸', type: 'text' },
        { key: 'washType', label: '洗涤方式', type: 'select', options: ['滚筒', '波轮', '洗烘一体'] },
      ],
    },
    {
      name: '洗碗机',
      icon: '🍽️',
      sortOrder: 3,
      customFields: [
        { key: 'energyRating', label: '能效等级', type: 'select', options: ['一级', '二级', '三级'] },
        { key: 'sets', label: '套数', type: 'text' },
        { key: 'size', label: '尺寸', type: 'text' },
        { key: 'installType', label: '安装方式', type: 'select', options: ['嵌入式', '台式', '独立式'] },
      ],
    },
    {
      name: '烟灶',
      icon: '🔥',
      sortOrder: 4,
      customFields: [
        { key: 'hoodStyle', label: '烟机款式', type: 'select', options: ['侧吸式', '顶吸式', 'T型'] },
        { key: 'burnerCount', label: '灶眼数量', type: 'select', options: ['单眼', '双眼', '三眼'] },
        { key: 'size', label: '尺寸', type: 'text' },
        { key: 'color', label: '颜色', type: 'text' },
      ],
    },
    {
      name: '热水器',
      icon: '🚿',
      sortOrder: 5,
      customFields: [
        { key: 'capacity', label: '容量', type: 'text' },
        { key: 'energyRating', label: '能效等级', type: 'select', options: ['一级', '二级', '三级'] },
        { key: 'size', label: '尺寸', type: 'text' },
        { key: 'heatType', label: '加热方式', type: 'select', options: ['燃气', '电加热', '空气能'] },
      ],
    },
  ];

  const insertCategory = db.prepare(
    `INSERT INTO product_categories (id, name, icon, sortOrder, customFields, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );

  const categoryMap: Record<string, string> = {};
  for (const c of categories) {
    const id = uuid();
    categoryMap[c.name] = id;
    insertCategory.run(id, c.name, c.icon, c.sortOrder, JSON.stringify(c.customFields), ts, ts);
  }

  // ============ 产品数据 ============
  const products = [
    // 冰箱 3 款
    { model: 'KA92NV02TI', category: '冰箱', spec: '对开门 610L 变频 风冷无霜', description: '西门子对开门冰箱，610升大容量，变频压缩机，风冷无霜技术，铂金净风系统', listPrice: 8999, guidePrice: 7999, costPrice: 6500, sortOrder: 1 },
    { model: 'KM47EA02TI', category: '冰箱', spec: '十字门 478L 变频 混冷无霜', description: '西门子十字门冰箱，478升容量，零度保鲜技术，变频压缩机，混冷无霜', listPrice: 12999, guidePrice: 11499, costPrice: 9500, sortOrder: 2 },
    { model: 'KG29NV230C', category: '冰箱', spec: '三门 295L 直冷 定频', description: '西门子三门冰箱，295升容量，0度生物保鲜，节能静音，家用优选', listPrice: 4999, guidePrice: 4299, costPrice: 3500, sortOrder: 3 },
    // 洗衣机 3 款
    { model: 'WM14P2682W', category: '洗衣机', spec: '滚筒 10kg 1400转 变频', description: '西门子滚筒洗衣机，10公斤大容量，1400转/分，BLDC变频电机，iQdrive智能驱动', listPrice: 5999, guidePrice: 5299, costPrice: 4300, sortOrder: 1 },
    { model: 'WN54A1X82W', category: '洗衣机', spec: '洗烘一体 10kg 热风除菌', description: '西门子洗烘一体机，10kg洗+7kg烘，热风除菌，自清洁冷凝器，智能烘干', listPrice: 8999, guidePrice: 7999, costPrice: 6500, sortOrder: 2 },
    { model: 'WM12P2602W', category: '洗衣机', spec: '滚筒 8kg 1200转 变频', description: '西门子滚筒洗衣机，8公斤容量，1200转/分，BLDC变频，3D正负洗技术', listPrice: 3999, guidePrice: 3499, costPrice: 2800, sortOrder: 3 },
    // 洗碗机 2 款
    { model: 'SJ636X02JC', category: '洗碗机', spec: '嵌入式 13套 全自动', description: '西门子嵌入式洗碗机，13套大容量，5D喷淋系统，冷凝+热交换烘干，可调节碗篮', listPrice: 7999, guidePrice: 6999, costPrice: 5600, sortOrder: 1 },
    { model: 'SK256B88BC', category: '洗碗机', spec: '台式 6套 小型家用', description: '西门子台式洗碗机，6套容量，适合小家庭，5大洗涤程序，高温除菌，免安装', listPrice: 3999, guidePrice: 3499, costPrice: 2800, sortOrder: 2 },
    // 烟灶 2 款
    { model: 'LC57SA92EW+ER77F231MP', category: '烟灶', spec: '侧吸烟机+燃气灶 套装', description: '西门子烟灶套装，侧吸式油烟机20m³/min大吸力，4.2kw大火力燃气灶，联动设计', listPrice: 6999, guidePrice: 5999, costPrice: 4800, sortOrder: 1 },
    { model: 'LC4DSA921W+ER8MF231MP', category: '烟灶', spec: '顶吸烟机+燃气灶 套装', description: '西门子顶吸烟灶套装，欧式T型设计，18m³/min吸力，5.0kw燃气灶，一级能效', listPrice: 5499, guidePrice: 4799, costPrice: 3900, sortOrder: 2 },
    // 热水器 2 款
    { model: 'JSQ31-16HEM1', category: '热水器', spec: '燃气热水器 16L 恒温', description: '西门子燃气热水器，16升大容量，精控恒温技术，水气双调，CO安全防护', listPrice: 4999, guidePrice: 4299, costPrice: 3500, sortOrder: 1 },
    { model: 'DG60135STI', category: '热水器', spec: '电热水器 60L 储水式', description: '西门子电热水器，60升储水式，双管加热，一级能效，智能预约，金刚内胆', listPrice: 3299, guidePrice: 2899, costPrice: 2300, sortOrder: 2 },
  ];

  const insertProduct = db.prepare(
    `INSERT INTO products (id, model, category, brand, spec, description, listPrice, guidePrice, costPrice,
       mainImage, images, installImages, customFields, active, sortOrder, createdAt, updatedAt)
     VALUES (?, ?, ?, '西门子', ?, ?, ?, ?, ?, NULL, '[]', '[]', '{}', 1, ?, ?, ?)`
  );

  for (const p of products) {
    insertProduct.run(
      uuid(), p.model, p.category, p.spec, p.description,
      p.listPrice, p.guidePrice, p.costPrice,
      p.sortOrder, ts, ts
    );
  }

  // ============ 输出统计 ============
  const userCount = (db.prepare('SELECT COUNT(*) as c FROM user_accounts').get() as any).c;
  const customerCount = (db.prepare('SELECT COUNT(*) as c FROM customers').get() as any).c;
  const storeCount = (db.prepare('SELECT COUNT(*) as c FROM stores').get() as any).c;
  const leadCount = (db.prepare('SELECT COUNT(*) as c FROM leads').get() as any).c;
  const channelCount = (db.prepare('SELECT COUNT(*) as c FROM lead_channels').get() as any).c;
  const followUpCount = (db.prepare('SELECT COUNT(*) as c FROM customer_follow_ups').get() as any).c;
  const productCount = (db.prepare('SELECT COUNT(*) as c FROM products').get() as any).c;
  const categoryCount = (db.prepare('SELECT COUNT(*) as c FROM product_categories').get() as any).c;

  console.log(`[Seed] 种子数据已生成:`);
  console.log(`  账号: ${userCount} (管理员/李电销/王电销/张导购/陈导购/刘导购/赵流量)`);
  console.log(`  门店: ${storeCount}`);
  console.log(`  客户: ${customerCount}`);
  console.log(`  跟进记录: ${followUpCount}`);
  console.log(`  线索: ${leadCount}`);
  console.log(`  渠道: ${channelCount}`);
  console.log(`  产品分类: ${categoryCount}`);
  console.log(`  产品: ${productCount}`);
}

// 直接运行时执行 seed
if (require.main === module) {
  runSeed();
  console.log('[Seed] 完成，可启动服务 npm run dev');
  process.exit(0);
}
