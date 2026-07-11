import { Router } from 'express';
import db from '../db';
import { AuthenticatedRequest } from '../types';
import { authMiddleware, requireRole } from '../middleware/auth';
import { uuid, now, parsePagination, paginate, safeParseJSON } from '../utils/helpers';
import { generateQuotationPDF } from './pdf-export';

const router = Router();

// ============ 辅助函数 ============

// 生成报价单号：BJ + YYYYMMDD + 4位序号
function generateQuotationNo(): string {
  const today = new Date();
  const y = today.getFullYear();
  const m = String(today.getMonth() + 1).padStart(2, '0');
  const d = String(today.getDate()).padStart(2, '0');
  const dateStr = `${y}${m}${d}`;
  const prefix = `BJ${dateStr}`;

  // 查询当天最大序号
  const row = db.prepare(
    `SELECT quotationNo FROM quotations WHERE quotationNo LIKE ? ORDER BY quotationNo DESC LIMIT 1`
  ).get(`${prefix}%`) as any;

  let seq = 1;
  if (row) {
    const seqStr = row.quotationNo.slice(prefix.length);
    seq = parseInt(seqStr, 10) + 1;
  }

  return `${prefix}${String(seq).padStart(4, '0')}`;
}

// 构建列表筛选条件
function buildQuotationFilter(req: AuthenticatedRequest): { where: string; params: any[] } {
  const query = req.query;
  const user = req.user!;
  const conditions: string[] = [];
  const params: any[] = [];

  // 角色过滤：admin 看所有，guide 只能看自己的
  if (user.role !== 'admin') {
    conditions.push('guideName = ?');
    params.push(user.name);
  }

  // 状态筛选
  if (query.status) {
    conditions.push('status = ?');
    params.push(query.status);
  }

  // 客户 ID 筛选
  if (query.customerId) {
    conditions.push('customerId = ?');
    params.push(query.customerId);
  }

  // 关键词（客户姓名/电话/报价单号）
  if (query.keyword) {
    conditions.push('(customerName LIKE ? OR customerPhone LIKE ? OR quotationNo LIKE ?)');
    params.push(`%${query.keyword}%`, `%${query.keyword}%`, `%${query.keyword}%`);
  }

  const where = conditions.length > 0 ? 'WHERE ' + conditions.join(' AND ') : '';
  return { where, params };
}

// 计算价格级别
// normal(绿色): finalPrice >= 门店折扣下限总价
// warning(黄色): finalPrice < 门店折扣下限总价, 但 >= 最低限价总价(导购价总价)
// critical(红色): finalPrice < 最低限价总价(导购价总价)
function calculatePriceLevel(items: any[], finalPrice: number, storeId?: string | null): 'normal' | 'warning' | 'critical' {
  let storeFloorTotal = 0;
  let minPriceTotal = 0; // 导购价总价作为最低限价

  // 获取门店折扣
  let maxDiscount = 0;
  if (storeId) {
    const store = db.prepare('SELECT maxDiscount FROM stores WHERE id = ?').get(storeId) as any;
    maxDiscount = Number(store?.maxDiscount) || 0;
  }

  for (const item of items) {
    let listPrice = Number(item.listPrice) || 0;
    let guidePrice = Number(item.guidePrice) || 0;
    // 缺失时回退到产品标价/导购价
    if ((!listPrice || !guidePrice) && item.productId) {
      const product = db.prepare('SELECT listPrice, guidePrice FROM products WHERE id = ?').get(item.productId) as any;
      if (!listPrice) listPrice = Number(product?.listPrice) || 0;
      if (!guidePrice) guidePrice = Number(product?.guidePrice) || 0;
    }
    const quantity = Number(item.quantity) || 1;

    if (maxDiscount > 0 && listPrice > 0) {
      storeFloorTotal += (listPrice * maxDiscount / 100) * quantity;
    } else {
      storeFloorTotal += listPrice * quantity; // 没有折扣限制则用标价
    }
    minPriceTotal += guidePrice * quantity;
  }

  if (finalPrice < minPriceTotal) {
    return 'critical';
  } else if (finalPrice < storeFloorTotal) {
    return 'warning';
  }
  return 'normal';
}

// 计算报价单金额
function calculateTotals(items: any[]): { totalListPrice: number; totalDealPrice: number } {
  let totalListPrice = 0;
  let totalDealPrice = 0;
  for (const item of items) {
    const listPrice = Number(item.listPrice) || 0;
    const dealPrice = Number(item.dealPrice) || 0;
    const quantity = Number(item.quantity) || 1;
    totalListPrice += listPrice * quantity;
    totalDealPrice += dealPrice * quantity;
  }
  return { totalListPrice, totalDealPrice };
}

// 获取报价单及其明细（含产品安装图）
function getQuotationWithItems(id: string): any {
  const quotation = db.prepare('SELECT * FROM quotations WHERE id = ?').get(id) as any;
  if (!quotation) return null;

  const items = db.prepare(
    `SELECT qi.*, p.installImages
     FROM quotation_items qi
     LEFT JOIN products p ON p.id = qi.productId
     WHERE qi.quotationId = ?
     ORDER BY qi.sortOrder ASC, qi.createdAt ASC`
  ).all(id) as any[];

  // 解析 installImages JSON
  const parsedItems = items.map((item) => ({
    ...item,
    installImages: safeParseJSON(item.installImages, []),
  }));

  return { ...quotation, items: parsedItems };
}

// 检查用户是否有权限操作报价单（创建者或 admin）
function canModifyQuotation(quotation: any, user: any): boolean {
  if (user.role === 'admin') return true;
  if (quotation.guideName === user.name) return true;
  return false;
}

// ============ 成交确认统一逻辑 ============
// 供 POST /:id/confirm-deal 与 POST /:id/status（status=deal）共用。
// 返回 { status, data? } 表示成功，{ status, message } 表示需要中断并返回错误。
function confirmDeal(
  quotationId: string,
  user: any
): { status: number; data?: any; message?: string } {
  const quotation = db.prepare('SELECT * FROM quotations WHERE id = ?').get(quotationId) as any;
  if (!quotation) return { status: 404, message: '报价单不存在' };

  // 权限校验（创建者或 admin）
  if (!canModifyQuotation(quotation, user)) {
    return { status: 403, message: '无权限修改' };
  }

  // 已成交的报价单：guide 不可重复操作（admin 可改）
  if (quotation.status === 'deal' && user.role !== 'admin') {
    return { status: 403, message: '已成交的报价单不可修改，请联系管理员' };
  }

  // 客户已被标记成交（且本报价单尚未成交）：防止重复计入
  if (quotation.customerId && quotation.status !== 'deal') {
    const customer = db.prepare('SELECT followUpStatus FROM customers WHERE id = ?').get(quotation.customerId) as any;
    if (customer && customer.followUpStatus === 'deal') {
      return { status: 400, message: '该客户已标记成交，不可重复操作' };
    }
  }

  const ts = now();
  const run = db.transaction(() => {
    // 更新报价单为成交
    db.prepare(
      `UPDATE quotations SET status = 'deal', dealDate = ?, dealConfirmedBy = ?, updatedAt = ? WHERE id = ?`
    ).run(ts, user.name, ts, quotationId);

    // 同步客户：跟进状态置为成交、成交金额取报价单到手价、成交时间未设置则补上
    if (quotation.customerId) {
      db.prepare(
        `UPDATE customers SET followUpStatus = 'deal', dealAmount = ?, lostReason = NULL,
           dealDate = COALESCE(dealDate, ?), updatedAt = ? WHERE id = ?`
      ).run(Number(quotation.finalPrice) || 0, ts, ts, quotation.customerId);
    }
  });
  run();

  const updated = db.prepare('SELECT * FROM quotations WHERE id = ?').get(quotationId) as any;
  // 返回时附带 dealConfirmedAt 字段（即成交确认时间）
  return { status: 200, data: { ...updated, dealConfirmedAt: updated.dealDate } };
}

// ============ 列表查询 ============

// GET /api/quotations — 报价单列表（分页+筛选）
router.get('/', authMiddleware, (req: AuthenticatedRequest, res) => {
  const { page, pageSize } = parsePagination(req.query);
  const { where, params } = buildQuotationFilter(req);

  const total = (db.prepare(`SELECT COUNT(*) as c FROM quotations ${where}`).get(...params) as any).c;
  const offset = (page - 1) * pageSize;
  const rows = db
    .prepare(`SELECT * FROM quotations ${where} ORDER BY createdAt DESC LIMIT ? OFFSET ?`)
    .all(...params, pageSize, offset) as any[];

  return res.json({ items: rows, ...paginate(total, page, pageSize) });
});

// ============ 单条查询 ============

// GET /api/quotations/:id — 报价单详情（含明细）
router.get('/:id', authMiddleware, (req: AuthenticatedRequest, res) => {
  const quotation = getQuotationWithItems(req.params.id);
  if (!quotation) return res.status(404).json({ message: '报价单不存在' });

  // 权限校验
  if (!canModifyQuotation(quotation, req.user!)) {
    return res.status(403).json({ message: '无权限查看' });
  }

  return res.json(quotation);
});

// ============ 创建 ============

// POST /api/quotations — 创建报价单（guide 或 admin）
router.post('/', authMiddleware, requireRole('guide', 'admin'), (req: AuthenticatedRequest, res) => {
  const {
    customerId, customerName, customerPhone, customerAddress,
    items, remark, validDays,
  } = req.body || {};

  const user = req.user!;

  if (!items || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ message: '报价单至少需要一个产品' });
  }

  const id = uuid();
  const ts = now();
  const quotationNo = generateQuotationNo();

  // 计算金额
  const { totalListPrice, totalDealPrice } = calculateTotals(items);
  const autoDiscount = totalListPrice - totalDealPrice;
  const discountVal = Number(req.body?.discount) || 0;
  const subsidyRateVal = Number(req.body?.subsidyRate) || 0;
  const subsidyAmountVal = totalDealPrice > 0 && subsidyRateVal > 0
    ? Number((totalDealPrice * subsidyRateVal / 100).toFixed(2))
    : (Number(req.body?.subsidyAmount) || 0);
  const finalPrice = Math.max(0, totalDealPrice - discountVal - subsidyAmountVal);

  // 计算价格级别和审批状态
  const priceLevel = calculatePriceLevel(items, finalPrice, user.storeId);
  const approvalStatus = priceLevel === 'normal' ? 'none' : 'pending';

  const run = db.transaction(() => {
    // 自动同步客户：如果 customerId 为空或是临时ID，尝试查找或创建客户记录
    let resolvedCustomerId = customerId || null;

    if (customerName && customerPhone) {
      // 如果 customerId 为空或是 temp_ 前缀的临时ID，需要查找或创建真实客户
      if (!resolvedCustomerId || resolvedCustomerId.startsWith('temp_')) {
        // 按手机号查找已有客户
        const existing = db.prepare('SELECT id FROM customers WHERE phone = ?').get(customerPhone) as any;
        if (existing) {
          resolvedCustomerId = existing.id;
          // 如果客户未分配导购，自动分配给当前导购
          const cust = db.prepare('SELECT assignedTo FROM customers WHERE id = ?').get(resolvedCustomerId) as any;
          if (!cust.assignedTo && (user.role === 'guide' || user.role === 'admin')) {
            db.prepare('UPDATE customers SET assignedTo = ?, assignedAt = ?, updatedAt = ? WHERE id = ?')
              .run(user.name, ts, ts, resolvedCustomerId);
          }
        } else {
          // 创建新客户记录
          resolvedCustomerId = uuid();
          db.prepare(
            `INSERT INTO customers (id, name, phone, address, status, remark, followUpRemark, followUpStatus, assignedTo, assignedAt, createdAt, updatedAt)
             VALUES (?, ?, ?, ?, 'pending', '', '', 'pending', ?, ?, ?, ?)`
          ).run(
            resolvedCustomerId,
            customerName,
            customerPhone,
            customerAddress || '',
            user.name,
            ts,
            ts,
            ts
          );
        }
      }
    }

    // 创建报价单后，自动将客户状态升级为"已种草"（如果当前是 pending 或 following）
    if (resolvedCustomerId) {
      db.prepare(
        `UPDATE customers SET followUpStatus = CASE WHEN followUpStatus IN ('pending', 'following') THEN 'seeded' ELSE followUpStatus END, updatedAt = ? WHERE id = ?`
      ).run(ts, resolvedCustomerId);
    }

    // 创建报价单主表
    db.prepare(
      `INSERT INTO quotations (id, quotationNo, customerId, customerName, customerPhone, customerAddress,
         guideName, storeId, status, totalListPrice, totalDealPrice, discount, subsidyRate, subsidyAmount, finalPrice, remark,
         validDays, priceLevel, approvalStatus, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      quotationNo,
      resolvedCustomerId,
      customerName || '',
      customerPhone || '',
      customerAddress || '',
      user.name,
      totalListPrice,
      totalDealPrice,
      discountVal,
      subsidyRateVal,
      subsidyAmountVal,
      finalPrice,
      remark || '',
      validDays !== undefined ? Number(validDays) : 30,
      priceLevel,
      approvalStatus,
      ts,
      ts
    );

    // 创建明细
    const insertItem = db.prepare(
      `INSERT INTO quotation_items (id, quotationId, productId, productModel, productName,
         category, productImage, listPrice, guidePrice, dealPrice, quantity, subtotal,
         remark, sortOrder, createdAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    items.forEach((item: any, idx: number) => {
      const product = item.productId
        ? db.prepare('SELECT * FROM products WHERE id = ?').get(item.productId) as any
        : null;

      const listPrice = Number(item.listPrice) || (product ? Number(product.listPrice) : 0);
      const guidePrice = Number(item.guidePrice) || (product ? Number(product.guidePrice) : 0);
      const dealPrice = Number(item.dealPrice) || 0;
      const quantity = Number(item.quantity) || 1;
      const subtotal = dealPrice * quantity;

      insertItem.run(
        uuid(),
        id,
        item.productId || null,
        item.productModel || (product ? product.model : ''),
        item.productName || (product ? product.description : ''),
        item.category || (product ? product.category : null),
        item.productImage || (product ? product.mainImage : null),
        listPrice,
        guidePrice,
        dealPrice,
        quantity,
        subtotal,
        item.remark || '',
        item.sortOrder !== undefined ? Number(item.sortOrder) : idx,
        ts
      );
    });
  });
  run();

  const result = getQuotationWithItems(id);
  return res.status(201).json(result);
});

// ============ 更新 ============

// PATCH /api/quotations/:id — 更新报价单（创建者或 admin）
router.patch('/:id', authMiddleware, (req: AuthenticatedRequest, res) => {
  const quotation = db.prepare('SELECT * FROM quotations WHERE id = ?').get(req.params.id) as any;
  if (!quotation) return res.status(404).json({ message: '报价单不存在' });

  if (!canModifyQuotation(quotation, req.user!)) {
    return res.status(403).json({ message: '无权限修改' });
  }

  const { items, remark, validDays, status, customerName, customerPhone, customerAddress } = req.body || {};
  const user = req.user!;

  // 如果更新了 items，需要校验数量
  if (items && Array.isArray(items)) {
    if (items.length === 0) {
      return res.status(400).json({ message: '报价单至少需要一个产品' });
    }
  }

  const run = db.transaction(() => {
    const ts = now();
    const updates: string[] = [];
    const params: any[] = [];

    if (remark !== undefined) { updates.push('remark = ?'); params.push(remark); }
    if (validDays !== undefined) { updates.push('validDays = ?'); params.push(Number(validDays)); }
    if (status !== undefined) { updates.push('status = ?'); params.push(status); }
    if (customerName !== undefined) { updates.push('customerName = ?'); params.push(customerName); }
    if (customerPhone !== undefined) { updates.push('customerPhone = ?'); params.push(customerPhone); }
    if (customerAddress !== undefined) { updates.push('customerAddress = ?'); params.push(customerAddress); }

    // 如果更新了 items，重新计算金额并重建明细
    if (items && Array.isArray(items)) {
      const { totalListPrice, totalDealPrice } = calculateTotals(items);
      const autoDiscount = totalListPrice - totalDealPrice;
      const discountVal = req.body?.discount !== undefined ? Number(req.body.discount) : autoDiscount;
      const subsidyRateVal = Number(req.body?.subsidyRate) || 0;
      const subsidyAmountVal = totalDealPrice > 0 && subsidyRateVal > 0
        ? Number((totalDealPrice * subsidyRateVal / 100).toFixed(2))
        : (Number(req.body?.subsidyAmount) || 0);
      const finalPrice = Math.max(0, totalDealPrice - discountVal - subsidyAmountVal);

      // 计算价格级别和审批状态
      const priceLevel = calculatePriceLevel(items, finalPrice, quotation.storeId || user.storeId);
      const approvalStatus = priceLevel === 'normal' ? 'none' : 'pending';

      updates.push('totalListPrice = ?', 'totalDealPrice = ?', 'discount = ?', 'subsidyRate = ?', 'subsidyAmount = ?', 'finalPrice = ?', 'priceLevel = ?', 'approvalStatus = ?');
      params.push(totalListPrice, totalDealPrice, discountVal, subsidyRateVal, subsidyAmountVal, finalPrice, priceLevel, approvalStatus);

      // 删除旧明细
      db.prepare('DELETE FROM quotation_items WHERE quotationId = ?').run(req.params.id);

      // 插入新明细
      const insertItem = db.prepare(
        `INSERT INTO quotation_items (id, quotationId, productId, productModel, productName,
           category, productImage, listPrice, guidePrice, dealPrice, quantity, subtotal,
           remark, sortOrder, createdAt)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );

      items.forEach((item: any, idx: number) => {
        const product = item.productId
          ? db.prepare('SELECT * FROM products WHERE id = ?').get(item.productId) as any
          : null;

        const listPrice = Number(item.listPrice) || (product ? Number(product.listPrice) : 0);
        const guidePrice = Number(item.guidePrice) || (product ? Number(product.guidePrice) : 0);
        const dealPrice = Number(item.dealPrice) || 0;
        const quantity = Number(item.quantity) || 1;
        const subtotal = dealPrice * quantity;

        insertItem.run(
          uuid(),
          req.params.id,
          item.productId || null,
          item.productModel || (product ? product.model : ''),
          item.productName || (product ? product.description : ''),
          item.category || (product ? product.category : null),
          item.productImage || (product ? product.mainImage : null),
          listPrice,
          guidePrice,
          dealPrice,
          quantity,
          subtotal,
          item.remark || '',
          item.sortOrder !== undefined ? Number(item.sortOrder) : idx,
          ts
        );
      });
    }

    if (updates.length > 0) {
      updates.push('updatedAt = ?');
      params.push(ts);
      params.push(req.params.id);
      db.prepare(`UPDATE quotations SET ${updates.join(', ')} WHERE id = ?`).run(...params);
    }
  });
  run();

  const result = getQuotationWithItems(req.params.id);
  return res.json(result);
});

// ============ 删除 ============

// DELETE /api/quotations/:id — 删除报价单（创建者或 admin）
router.delete('/:id', authMiddleware, (req: AuthenticatedRequest, res) => {
  const quotation = db.prepare('SELECT * FROM quotations WHERE id = ?').get(req.params.id) as any;
  if (!quotation) return res.status(404).json({ message: '报价单不存在' });

  if (!canModifyQuotation(quotation, req.user!)) {
    return res.status(403).json({ message: '无权限删除' });
  }

  db.prepare('DELETE FROM quotations WHERE id = ?').run(req.params.id);
  // 明细通过 ON DELETE CASCADE 自动删除
  return res.json({ success: true });
});

// ============ 状态更新 ============

// POST /api/quotations/:id/status — 更新状态
router.post('/:id/status', authMiddleware, (req: AuthenticatedRequest, res) => {
  const { status } = req.body || {};
  const validStatuses = ['draft', 'sent', 'viewed', 'deal', 'expired'];
  if (!validStatuses.includes(status)) {
    return res.status(400).json({ message: '无效的状态' });
  }

  const quotation = db.prepare('SELECT * FROM quotations WHERE id = ?').get(req.params.id) as any;
  if (!quotation) return res.status(404).json({ message: '报价单不存在' });

  if (!canModifyQuotation(quotation, req.user!)) {
    return res.status(403).json({ message: '无权限修改' });
  }

  // 已成交的报价单：guide 不可修改状态（admin 可自由修改，包括改回其它状态）
  if (quotation.status === 'deal' && req.user!.role !== 'admin') {
    return res.status(403).json({ message: '已成交的报价单不可修改，请联系管理员' });
  }

  // 设置为成交时，走 confirm-deal 统一逻辑（含客户同步、重复计入校验）
  if (status === 'deal') {
    const result = confirmDeal(req.params.id, req.user!);
    return res.status(result.status).json(result.data ?? { message: result.message });
  }

  const ts = now();
  db.prepare('UPDATE quotations SET status = ?, updatedAt = ? WHERE id = ?').run(status, ts, req.params.id);

  const updated = db.prepare('SELECT * FROM quotations WHERE id = ?').get(req.params.id) as any;
  return res.json(updated);
});

// POST /api/quotations/:id/confirm-deal — 确认成交（guide 或 admin）
// 将报价单置为成交并同步客户状态，含重复成交校验。
router.post('/:id/confirm-deal', authMiddleware, requireRole('guide', 'admin'), (req: AuthenticatedRequest, res) => {
  const result = confirmDeal(req.params.id, req.user!);
  return res.status(result.status).json(result.data ?? { message: result.message });
});

// ============ 复制报价单 ============

// POST /api/quotations/:id/copy — 复制报价单为新的草稿
router.post('/:id/copy', authMiddleware, (req: AuthenticatedRequest, res) => {
  const source = getQuotationWithItems(req.params.id);
  if (!source) return res.status(404).json({ message: '报价单不存在' });

  if (!canModifyQuotation(source, req.user!)) {
    return res.status(403).json({ message: '无权限复制' });
  }

  const user = req.user!;
  const newId = uuid();
  const ts = now();
  const newQuotationNo = generateQuotationNo();

  // 计算价格级别和审批状态（基于源报价单的数据）
  const sourceFinalPrice = Number(source.finalPrice) || 0;
  const priceLevel = calculatePriceLevel(source.items || [], sourceFinalPrice, source.storeId || user.storeId);
  const approvalStatus = priceLevel === 'normal' ? 'none' : 'pending';

  const run = db.transaction(() => {
    // 创建新报价单主表（状态为 draft）
    db.prepare(
      `INSERT INTO quotations (id, quotationNo, customerId, customerName, customerPhone, customerAddress,
         guideName, storeId, status, totalListPrice, totalDealPrice, discount, remark,
         validDays, priceLevel, approvalStatus, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      newId,
      newQuotationNo,
      source.customerId,
      source.customerName,
      source.customerPhone,
      source.customerAddress,
      user.name,
      source.storeId,
      source.totalListPrice,
      source.totalDealPrice,
      source.discount,
      source.remark || '',
      source.validDays || 30,
      priceLevel,
      approvalStatus,
      ts,
      ts
    );

    // 复制明细
    const insertItem = db.prepare(
      `INSERT INTO quotation_items (id, quotationId, productId, productModel, productName,
         category, productImage, listPrice, guidePrice, dealPrice, quantity, subtotal,
         remark, sortOrder, createdAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    source.items.forEach((item: any, idx: number) => {
      insertItem.run(
        uuid(),
        newId,
        item.productId,
        item.productModel,
        item.productName,
        item.category,
        item.productImage,
        item.listPrice,
        item.guidePrice,
        item.dealPrice,
        item.quantity,
        item.subtotal,
        item.remark || '',
        item.sortOrder !== undefined ? item.sortOrder : idx,
        ts
      );
    });
  });
  run();

  const result = getQuotationWithItems(newId);
  return res.status(201).json(result);
});

// ============ 审批 ============

// POST /api/quotations/:id/approve — 审批报价单（admin）
router.post('/:id/approve', authMiddleware, requireRole('admin'), (req: AuthenticatedRequest, res) => {
  const { approved, remark } = req.body || {};
  const ts = now();
  const quotation = db.prepare('SELECT * FROM quotations WHERE id = ?').get(req.params.id) as any;
  if (!quotation) return res.status(404).json({ message: '报价单不存在' });
  if (quotation.approvalStatus !== 'pending') return res.status(400).json({ message: '该报价单无需审批' });

  db.prepare('UPDATE quotations SET approvalStatus = ?, approvedBy = ?, approvedAt = ?, approvalRemark = ?, updatedAt = ? WHERE id = ?')
    .run(approved ? 'approved' : 'rejected', req.user!.name, ts, remark || '', ts, req.params.id);

  res.json({ message: approved ? '已批准' : '已拒绝' });
});

// ============ 报价单导出 ============

// 格式化金额
function formatMoney(amount: number): string {
  return Number(amount || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// 格式化日期
function formatDate(dateStr: string): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  return d.toLocaleDateString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit' });
}

// 生成 HTML 导出内容
function generateExportHTML(quotation: any, storeInfo: any): string {
  const items = quotation.items || [];
  const validUntil = quotation.createdAt
    ? formatDate(new Date(new Date(quotation.createdAt).getTime() + (quotation.validDays || 30) * 24 * 3600 * 1000).toISOString())
    : '';

  const itemsHTML = items.map((item: any, idx: number) => `
    <tr>
      <td style="padding: 10px 8px; border-bottom: 1px solid #e5e7eb; text-align: center;">${idx + 1}</td>
      <td style="padding: 10px 8px; border-bottom: 1px solid #e5e7eb;">
        ${item.productImage ? `<img src="${item.productImage}" alt="" style="width: 60px; height: 60px; object-fit: cover; border-radius: 4px; vertical-align: middle; margin-right: 10px;">` : ''}
        <span style="font-weight: 600; color: #1f2937;">${item.productModel || ''}</span>
      </td>
      <td style="padding: 10px 8px; border-bottom: 1px solid #e5e7eb; color: #4b5563; font-size: 13px;">
        ${item.productName || ''}
        ${item.remark ? `<br><span style="color: #6b7280; font-size: 12px;">备注：${item.remark}</span>` : ''}
      </td>
      <td style="padding: 10px 8px; border-bottom: 1px solid #e5e7eb; text-align: right; color: #6b7280;">¥${formatMoney(item.listPrice)}</td>
      <td style="padding: 10px 8px; border-bottom: 1px solid #e5e7eb; text-align: center; color: #4b5563;">${item.quantity || 1}</td>
      <td style="padding: 10px 8px; border-bottom: 1px solid #e5e7eb; text-align: right; font-weight: 600; color: #0066b3;">¥${formatMoney(item.subtotal)}</td>
    </tr>
  `).join('');

  const discountAmount = Number(quotation.discount) || 0;
  const subsidyAmount = Number(quotation.subsidyAmount) || 0;
  const subsidyRate = Number(quotation.subsidyRate) || 0;
  const finalPrice = Number(quotation.finalPrice) || Number(quotation.totalDealPrice) || 0;

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>报价单 - ${quotation.quotationNo}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
      background: #f3f4f6;
      color: #1f2937;
      padding: 30px;
      font-size: 14px;
      line-height: 1.6;
    }
    .quotation-container {
      max-width: 900px;
      margin: 0 auto;
      background: #ffffff;
      box-shadow: 0 4px 20px rgba(0, 0, 0, 0.08);
      border-radius: 8px;
      overflow: hidden;
    }
    .header {
      background: linear-gradient(135deg, #0066b3 0%, #004d80 100%);
      color: #ffffff;
      padding: 30px 40px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .header-left .brand {
      font-size: 24px;
      font-weight: 700;
      letter-spacing: 2px;
    }
    .header-left .subtitle {
      font-size: 13px;
      opacity: 0.85;
      margin-top: 4px;
    }
    .header-right {
      text-align: right;
    }
    .header-right .title {
      font-size: 28px;
      font-weight: 700;
      letter-spacing: 4px;
    }
    .header-right .no {
      font-size: 13px;
      opacity: 0.85;
      margin-top: 4px;
    }
    .content {
      padding: 30px 40px;
    }
    .section {
      margin-bottom: 24px;
    }
    .section-title {
      font-size: 15px;
      font-weight: 600;
      color: #0066b3;
      margin-bottom: 12px;
      padding-bottom: 8px;
      border-bottom: 2px solid #0066b3;
      display: inline-block;
    }
    .info-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px 24px;
    }
    .info-item {
      display: flex;
      font-size: 14px;
    }
    .info-label {
      color: #6b7280;
      min-width: 80px;
    }
    .info-value {
      color: #1f2937;
      font-weight: 500;
      flex: 1;
    }
    table.product-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13px;
    }
    table.product-table th {
      background: #f0f7ff;
      color: #0066b3;
      font-weight: 600;
      padding: 12px 8px;
      text-align: left;
      border-bottom: 2px solid #0066b3;
    }
    table.product-table th.text-center { text-align: center; }
    table.product-table th.text-right { text-align: right; }
    .summary-section {
      display: flex;
      justify-content: flex-end;
      margin-top: 20px;
    }
    .summary-box {
      width: 320px;
      background: #f9fafb;
      border: 1px solid #e5e7eb;
      border-radius: 6px;
      padding: 16px 20px;
    }
    .summary-row {
      display: flex;
      justify-content: space-between;
      padding: 6px 0;
      font-size: 14px;
    }
    .summary-row .label { color: #6b7280; }
    .summary-row .value { color: #1f2937; font-weight: 500; }
    .summary-row.discount .value { color: #dc2626; }
    .summary-row.subsidy .value { color: #16a34a; }
    .summary-row.total {
      border-top: 2px solid #0066b3;
      margin-top: 8px;
      padding-top: 12px;
      font-size: 16px;
    }
    .summary-row.total .label { color: #0066b3; font-weight: 600; }
    .summary-row.total .value { color: #0066b3; font-weight: 700; font-size: 20px; }
    .remark-box {
      background: #fffbeb;
      border: 1px solid #fcd34d;
      border-radius: 6px;
      padding: 12px 16px;
      color: #92400e;
      font-size: 13px;
    }
    .footer {
      padding: 20px 40px;
      background: #f9fafb;
      border-top: 1px solid #e5e7eb;
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-size: 12px;
      color: #6b7280;
    }
    .footer .valid-info {
      color: #0066b3;
      font-weight: 500;
    }
    @media print {
      body { background: #ffffff; padding: 0; }
      .quotation-container { box-shadow: none; border-radius: 0; }
    }
  </style>
</head>
<body>
  <div class="quotation-container">
    <!-- 头部 -->
    <div class="header">
      <div class="header-left">
        <div class="brand">SIEMENS 西门子</div>
        <div class="subtitle">${storeInfo?.name || '西门子家电体验店'}</div>
      </div>
      <div class="header-right">
        <div class="title">报价单</div>
        <div class="no">编号：${quotation.quotationNo}</div>
      </div>
    </div>

    <div class="content">
      <!-- 客户信息 -->
      <div class="section">
        <div class="section-title">客户信息</div>
        <div class="info-grid">
          <div class="info-item">
            <span class="info-label">客户姓名：</span>
            <span class="info-value">${quotation.customerName || '-'}</span>
          </div>
          <div class="info-item">
            <span class="info-label">联系电话：</span>
            <span class="info-value">${quotation.customerPhone || '-'}</span>
          </div>
          <div class="info-item" style="grid-column: span 2;">
            <span class="info-label">客户地址：</span>
            <span class="info-value">${quotation.customerAddress || '-'}</span>
          </div>
        </div>
      </div>

      <!-- 导购/门店信息 -->
      <div class="section">
        <div class="section-title">服务信息</div>
        <div class="info-grid">
          <div class="info-item">
            <span class="info-label">专属导购：</span>
            <span class="info-value">${quotation.guideName || '-'}</span>
          </div>
          <div class="info-item">
            <span class="info-label">所属门店：</span>
            <span class="info-value">${storeInfo?.name || '-'}</span>
          </div>
          <div class="info-item">
            <span class="info-label">门店地址：</span>
            <span class="info-value">${storeInfo?.address || '-'}</span>
          </div>
          <div class="info-item">
            <span class="info-label">联系电话：</span>
            <span class="info-value">${storeInfo?.phone || '-'}</span>
          </div>
          <div class="info-item">
            <span class="info-label">报价日期：</span>
            <span class="info-value">${formatDate(quotation.createdAt)}</span>
          </div>
          <div class="info-item">
            <span class="info-label">报价状态：</span>
            <span class="info-value">${getStatusText(quotation.status)}</span>
          </div>
        </div>
      </div>

      <!-- 产品清单 -->
      <div class="section">
        <div class="section-title">产品清单</div>
        <table class="product-table">
          <thead>
            <tr>
              <th style="width: 50px; text-align: center;">序号</th>
              <th style="min-width: 180px;">产品型号</th>
              <th>规格说明</th>
              <th style="width: 100px; text-align: right;">标价</th>
              <th style="width: 60px; text-align: center;">数量</th>
              <th style="width: 110px; text-align: right;">小计</th>
            </tr>
          </thead>
          <tbody>
            ${itemsHTML}
          </tbody>
        </table>

        <!-- 金额汇总 -->
        <div class="summary-section">
          <div class="summary-box">
            <div class="summary-row">
              <span class="label">标价总金额</span>
              <span class="value">¥${formatMoney(quotation.totalListPrice)}</span>
            </div>
            <div class="summary-row discount">
              <span class="label">优惠折扣</span>
              <span class="value">-¥${formatMoney(discountAmount)}</span>
            </div>
            <div class="summary-row">
              <span class="label">成交总价</span>
              <span class="value">¥${formatMoney(quotation.totalDealPrice)}</span>
            </div>
            ${subsidyAmount > 0 ? `
            <div class="summary-row subsidy">
              <span class="label">国补${subsidyRate ? '(' + (subsidyRate * 100).toFixed(0) + '%)' : ''}</span>
              <span class="value">-¥${formatMoney(subsidyAmount)}</span>
            </div>
            ` : ''}
            <div class="summary-row total">
              <span class="label">到手价</span>
              <span class="value">¥${formatMoney(finalPrice)}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- 备注 -->
      ${quotation.remark ? `
      <div class="section">
        <div class="section-title">备注说明</div>
        <div class="remark-box">${quotation.remark}</div>
      </div>
      ` : ''}
    </div>

    <!-- 页脚 -->
    <div class="footer">
      <div>本报价单由西门子家电系统自动生成</div>
      <div class="valid-info">有效期至：${validUntil || '-'}</div>
    </div>
  </div>
</body>
</html>`;
}

// 生成 Excel（HTML 表格方式，.xls 扩展名可被 Excel 打开）
function generateExportExcel(quotation: any, storeInfo: any): string {
  const items = quotation.items || [];
  const discountAmount = Number(quotation.discount) || 0;
  const subsidyAmount = Number(quotation.subsidyAmount) || 0;
  const finalPrice = Number(quotation.finalPrice) || Number(quotation.totalDealPrice) || 0;

  const itemsRows = items.map((item: any, idx: number) => `
    <tr>
      <td style="border: 1px solid #999; padding: 4px 8px; text-align: center;">${idx + 1}</td>
      <td style="border: 1px solid #999; padding: 4px 8px;">${item.productModel || ''}</td>
      <td style="border: 1px solid #999; padding: 4px 8px;">${item.productName || ''}${item.remark ? ' (' + item.remark + ')' : ''}</td>
      <td style="border: 1px solid #999; padding: 4px 8px; text-align: right;">${formatMoney(item.listPrice)}</td>
      <td style="border: 1px solid #999; padding: 4px 8px; text-align: center;">${item.quantity || 1}</td>
      <td style="border: 1px solid #999; padding: 4px 8px; text-align: right;">${formatMoney(item.subtotal)}</td>
    </tr>
  `).join('');

  return `<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:x="urn:schemas-microsoft-com:office:excel"
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="UTF-8">
  <!--[if gte mso 9]>
  <xml>
    <x:ExcelWorkbook>
      <x:ExcelWorksheets>
        <x:ExcelWorksheet>
          <x:Name>报价单</x:Name>
          <x:WorksheetOptions>
            <x:DisplayGridlines/>
          </x:WorksheetOptions>
        </x:ExcelWorksheet>
      </x:ExcelWorksheets>
    </x:ExcelWorkbook>
  </xml>
  <![endif]-->
</head>
<body>
  <table border="0" cellpadding="0" cellspacing="0" style="font-family: '微软雅黑', Arial, sans-serif; font-size: 12px; width: 100%;">
    <tr>
      <td colspan="6" style="text-align: center; font-size: 18px; font-weight: bold; padding: 10px 0;">
        西门子家电报价单
      </td>
    </tr>
    <tr>
      <td colspan="6" style="text-align: center; color: #666; padding-bottom: 10px;">
        报价单号：${quotation.quotationNo}
      </td>
    </tr>
    <tr><td colspan="6" style="height: 10px;"></td></tr>
    <tr>
      <td style="font-weight: bold; width: 80px;">客户姓名</td>
      <td style="width: 200px;">${quotation.customerName || ''}</td>
      <td style="font-weight: bold; width: 80px;">联系电话</td>
      <td style="width: 200px;">${quotation.customerPhone || ''}</td>
      <td style="font-weight: bold; width: 80px;">报价日期</td>
      <td>${formatDate(quotation.createdAt)}</td>
    </tr>
    <tr>
      <td style="font-weight: bold;">客户地址</td>
      <td colspan="5">${quotation.customerAddress || ''}</td>
    </tr>
    <tr>
      <td style="font-weight: bold;">导购</td>
      <td>${quotation.guideName || ''}</td>
      <td style="font-weight: bold;">门店</td>
      <td colspan="3">${storeInfo?.name || ''}</td>
    </tr>
    <tr><td colspan="6" style="height: 10px;"></td></tr>
    <tr>
      <td colspan="6" style="font-weight: bold; color: #0066b3; border-bottom: 2px solid #0066b3; padding-bottom: 4px;">
        产品清单
      </td>
    </tr>
    <tr>
      <th style="border: 1px solid #999; background: #f0f7ff; padding: 6px 8px; text-align: center; width: 50px;">序号</th>
      <th style="border: 1px solid #999; background: #f0f7ff; padding: 6px 8px; text-align: left;">产品型号</th>
      <th style="border: 1px solid #999; background: #f0f7ff; padding: 6px 8px; text-align: left;">规格说明</th>
      <th style="border: 1px solid #999; background: #f0f7ff; padding: 6px 8px; text-align: right; width: 100px;">标价</th>
      <th style="border: 1px solid #999; background: #f0f7ff; padding: 6px 8px; text-align: center; width: 60px;">数量</th>
      <th style="border: 1px solid #999; background: #f0f7ff; padding: 6px 8px; text-align: right; width: 100px;">小计</th>
    </tr>
    ${itemsRows}
    <tr>
      <td colspan="5" style="border: 1px solid #999; padding: 6px 8px; text-align: right; font-weight: bold;">标价总金额：</td>
      <td style="border: 1px solid #999; padding: 6px 8px; text-align: right;">${formatMoney(quotation.totalListPrice)}</td>
    </tr>
    <tr>
      <td colspan="5" style="border: 1px solid #999; padding: 6px 8px; text-align: right; font-weight: bold;">优惠折扣：</td>
      <td style="border: 1px solid #999; padding: 6px 8px; text-align: right; color: #dc2626;">-${formatMoney(discountAmount)}</td>
    </tr>
    <tr>
      <td colspan="5" style="border: 1px solid #999; padding: 6px 8px; text-align: right; font-weight: bold;">成交总价：</td>
      <td style="border: 1px solid #999; padding: 6px 8px; text-align: right;">${formatMoney(quotation.totalDealPrice)}</td>
    </tr>
    ${subsidyAmount > 0 ? `
    <tr>
      <td colspan="5" style="border: 1px solid #999; padding: 6px 8px; text-align: right; font-weight: bold;">国补：</td>
      <td style="border: 1px solid #999; padding: 6px 8px; text-align: right; color: #16a34a;">-${formatMoney(subsidyAmount)}</td>
    </tr>
    ` : ''}
    <tr>
      <td colspan="5" style="border: 1px solid #999; padding: 6px 8px; text-align: right; font-weight: bold; color: #0066b3;">到手价：</td>
      <td style="border: 1px solid #999; padding: 6px 8px; text-align: right; font-weight: bold; color: #0066b3;">${formatMoney(finalPrice)}</td>
    </tr>
    ${quotation.remark ? `
    <tr><td colspan="6" style="height: 10px;"></td></tr>
    <tr>
      <td style="font-weight: bold; vertical-align: top;">备注</td>
      <td colspan="5">${quotation.remark}</td>
    </tr>
    ` : ''}
  </table>
</body>
</html>`;
}

// 状态文本
function getStatusText(status: string): string {
  const map: Record<string, string> = {
    draft: '草稿',
    sent: '已发送',
    viewed: '已查看',
    deal: '已成交',
    expired: '已过期',
  };
  return map[status] || status;
}

// 生成短令牌（6位，大小写字母+数字）
function generateShareToken(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let token = '';
  for (let i = 0; i < 6; i++) {
    token += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return token;
}

// POST /api/quotations/:id/share — 生成分享链接
router.post('/:id/share', authMiddleware, (req: AuthenticatedRequest, res) => {
  const quotation = getQuotationWithItems(req.params.id);
  if (!quotation) return res.status(404).json({ message: '报价单不存在' });

  if (!canModifyQuotation(quotation, req.user!)) {
    return res.status(403).json({ message: '无权限操作' });
  }

  // 如果已有 shareToken，直接返回；否则生成新的
  let shareToken = quotation.shareToken;
  if (!shareToken) {
    // 确保 token 唯一
    let token = '';
    let attempts = 0;
    do {
      token = generateShareToken();
      const existing = db.prepare('SELECT id FROM quotations WHERE shareToken = ?').get(token);
      if (!existing) break;
      attempts++;
    } while (attempts < 10);
    shareToken = token;
    db.prepare('UPDATE quotations SET shareToken = ?, shareCreatedAt = ? WHERE id = ?').run(
      shareToken,
      now(),
      quotation.id
    );
  }

  // 构建分享链接：优先使用 FRONTEND_URL 环境变量，否则返回相对路径
  const frontendUrl = process.env.FRONTEND_URL;
  const shareUrl = frontendUrl
    ? `${frontendUrl.replace(/\/$/, '')}/q/${shareToken}`
    : `/q/${shareToken}`;

  res.json({
    shareToken,
    shareUrl,
  });
});

// GET /api/quotations/share/:token — 公开获取报价单详情（无需登录）
router.get('/share/:token', (req, res) => {
  const token = req.params.token;
  const quotation = db.prepare(
    `SELECT * FROM quotations WHERE shareToken = ?`
  ).get(token) as any;

  if (!quotation) {
    return res.status(404).json({ message: '报价单不存在或已失效' });
  }

  // 更新查看次数
  db.prepare(
    'UPDATE quotations SET viewedCount = viewedCount + 1, lastViewedAt = ? WHERE id = ?'
  ).run(now(), quotation.id);

  // 获取产品明细（含安装图）
  const itemsRaw = db.prepare(
    `SELECT qi.*, p.installImages
     FROM quotation_items qi
     LEFT JOIN products p ON p.id = qi.productId
     WHERE qi.quotationId = ?
     ORDER BY qi.sortOrder ASC, qi.id ASC`
  ).all(quotation.id) as any[];

  const items = itemsRaw.map((item) => ({
    ...item,
    installImages: safeParseJSON(item.installImages, []),
  }));

  // 获取门店信息
  let storeInfo: any = null;
  if (quotation.storeId) {
    storeInfo = db.prepare('SELECT name, address, phone FROM stores WHERE id = ?').get(quotation.storeId) as any;
  }
  if (!storeInfo && quotation.guideName) {
    const account = db.prepare(
      `SELECT s.name, s.address, s.phone
       FROM user_accounts ua
       LEFT JOIN stores s ON s.id = ua.storeId
       WHERE ua.name = ?`
    ).get(quotation.guideName) as any;
    if (account && account.name) {
      storeInfo = account;
    }
  }

  const result = {
    ...quotation,
    items,
    storeInfo,
  };

  // 移除敏感字段
  delete (result as any).storeId;
  delete (result as any).guideId;

  res.json(result);
});

// GET /api/quotations/:id/export — 导出报价单
router.get('/:id/export', authMiddleware, async (req: AuthenticatedRequest, res) => {
  const quotation = getQuotationWithItems(req.params.id);
  if (!quotation) return res.status(404).json({ message: '报价单不存在' });

  // 权限校验
  if (!canModifyQuotation(quotation, req.user!)) {
    return res.status(403).json({ message: '无权限查看' });
  }

  const format = (req.query.format as string) || 'html';

  // 获取门店信息
  let storeInfo: any = null;
  if (quotation.storeId) {
    storeInfo = db.prepare('SELECT name, address, phone FROM stores WHERE id = ?').get(quotation.storeId) as any;
  }
  // 如果报价单没有 storeId，从导购账号获取门店
  if (!storeInfo && quotation.guideName) {
    const account = db.prepare(
      `SELECT s.name, s.address, s.phone
       FROM user_accounts ua
       LEFT JOIN stores s ON s.id = ua.storeId
       WHERE ua.name = ?`
    ).get(quotation.guideName) as any;
    if (account && account.name) {
      storeInfo = account;
    }
  }

  // PDF 格式 — 服务端矢量生成
  if (format === 'pdf') {
    try {
      const pdfBuffer = await generateQuotationPDF(quotation, storeInfo);
      const fileName = `报价单_${quotation.quotationNo}.pdf`;
      const encodedFileName = encodeURIComponent(fileName);
      const safeFileName = fileName.replace(/[^\x00-\x7F]/g, 'quotation');
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}"; filename*=UTF-8''${encodedFileName}`);
      res.setHeader('Content-Length', pdfBuffer.length);
      return res.send(pdfBuffer);
    } catch (err) {
      console.error('PDF生成失败:', err);
      return res.status(500).json({ message: 'PDF生成失败，请重试' });
    }
  }

  let content = '';
  let contentType = '';
  let fileName = '';

  if (format === 'excel' || format === 'xls') {
    content = generateExportExcel(quotation, storeInfo);
    contentType = 'application/vnd.ms-excel; charset=utf-8';
    fileName = `报价单_${quotation.quotationNo}.xls`;
  } else {
    // 默认 HTML 格式
    content = generateExportHTML(quotation, storeInfo);
    contentType = 'text/html; charset=utf-8';
    fileName = `报价单_${quotation.quotationNo}.html`;
  }

  // 设置下载头
  const encodedFileName = encodeURIComponent(fileName);
  const safeFileName = fileName.replace(/[^\x00-\x7F]/g, 'quotation');
  res.setHeader('Content-Type', contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}"; filename*=UTF-8''${encodedFileName}`);
  res.setHeader('Content-Length', Buffer.byteLength(content, 'utf-8'));

  return res.send(content);
});

export default router;
