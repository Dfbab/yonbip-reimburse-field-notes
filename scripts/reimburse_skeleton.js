// YonBIP 费控「差旅费报销单」自动化骨架（脱敏占位版）
// 用法：先人工完成 SSO 登录 / 验证码，再用本脚本通过 CDP 接管浏览器。
// 依赖：playwright（npm i playwright）
// 环境变量或直接替换：BASE_URL / XLSX_PATH / INVOICE_PDFS

const { chromium } = require('playwright');

const BASE_URL = process.env.YONBIP_BASE_URL || 'https://your-intranet-host/#/service/fee_control_personal_workbench';
const XLSX_PATH = process.env.REIMBURSE_XLSX || 'C:/path/to/schedule.xlsx';
const INVOICE_PDFS = (process.env.REIMBURSE_PDFS || '').split(';').filter(Boolean);

const DETAIL = 'znbzbx_travelexpbill|expensebillbs|';

(async () => {
  const browser = await chromium.connectOverCDP('http://127.0.0.1:9222');
  const ctx = browser.contexts()[0];
  const page = ctx.pages().find(p => p.url().includes('fee_control')) || ctx.pages()[0];
  await page.bringToFront();

  // 0) 固定表格先缩放，确保所有列渲染
  await page.evaluate(() => { document.body.style.zoom = '0.7'; window.dispatchEvent(new Event('resize')); });
  await page.waitForTimeout(1500);

  // 1) 按文本点击（按钮/页签）
  async function clickText(text) {
    return page.evaluate((t) => {
      const els = [...document.querySelectorAll('button,div,span,a')]
        .filter(e => (e.innerText || '').trim() === t && e.offsetParent !== null);
      if (!els.length) return false;
      els[els.length - 1].click();
      return true;
    }, text);
  }

  // 2) 按 fieldid 点击单元格并输入（日期 / 天数 / 城市 / 工具）
  async function setCell(field, value) {
    const box = await page.evaluate((f) => {
      const e = document.querySelector(`[fieldid="${f}"]`);
      if (!e) return null;
      const r = e.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    }, DETAIL + field);
    if (!box) return false;
    await page.mouse.click(box.x + box.w / 2, box.y + box.h / 2);
    await page.waitForTimeout(600);
    const tag = await page.evaluate(() => document.activeElement.tagName);
    if (tag !== 'INPUT') return false;
    await page.keyboard.press('Control+A');
    await page.keyboard.type(String(value), { delay: 50 });
    await page.keyboard.press('Enter');
    await page.waitForTimeout(700);
    return true;
  }

  // 3) 报销事由 / 特殊说明
  async function fillReason(text) {
    const ta = page.locator('textarea[placeholder="请输入报销说明"]').first();
    await ta.fill(text);
  }

  // 4) 附件上传（accept 含 xlsx 的 input）
  async function uploadAttachment(file) {
    const inputs = page.locator('input[type=file]');
    const n = await inputs.count();
    for (let i = 0; i < n; i++) {
      const accept = await inputs.nth(i).getAttribute('accept').catch(() => '');
      if (accept && accept.includes('xlsx')) {
        await inputs.nth(i).setInputFiles(file);
        return true;
      }
    }
    return false;
  }

  // 5) 发票采集（PDF）
  async function uploadInvoices(files) {
    const [fc] = await Promise.all([
      page.waitForEvent('filechooser', { timeout: 20000 }),
      page.evaluate(() => {
        const els = [...document.querySelectorAll('button,div,span')]
          .filter(e => (e.innerText || '').trim() === '本地上传' && e.offsetParent !== null);
        if (!els.length) throw new Error('no 本地上传');
        els[els.length - 1].click();
      }),
    ]);
    await fc.setFiles(files);
    await page.waitForTimeout(30000); // OCR + 验真
  }

  // 示例流程（按实际页面调整）
  // await clickText('我要报销');
  // await clickText('差旅费报销单');
  // await clickText('下一步');
  // await uploadInvoices(INVOICE_PDFS);
  // await clickText('生成报销单');
  // await fillReason('差旅报销说明');
  // await uploadAttachment(XLSX_PATH);
  // await setCell('dbegindate|0_textCell', '2026-01-01');
  // await setCell('denddate|0_textCell', '2026-01-05');
  // await setCell('nbusitravalday|0_textCell', '5');
  // await clickText('保存');
  // await clickText('提交');

  console.log('skeleton ready');
})().catch(e => { console.error('FATAL', e); process.exit(1); });
