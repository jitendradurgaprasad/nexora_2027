const XLSX = require('xlsx');
const {
  normalizeRollNo,
  extractRollFromMnrEmail,
  normalizeYear,
  feeForYear,
  normalizeFeesStatus,
} = require('../_lib/crypto');
const { getSession, readJsonBody, sendJson } = require('../_lib/http');
const { getAllStudents, saveStudentsMap, getStorageMode } = require('../_lib/store');

function pickField(row, candidates) {
  const keys = Object.keys(row);
  for (const cand of candidates) {
    const found = keys.find((k) => k.trim().toLowerCase().replace(/[^a-z0-9]/g, '') === cand);
    if (found !== undefined && row[found] !== undefined && String(row[found]).trim() !== '') {
      return String(row[found]).trim();
    }
  }
  return '';
}

function inferYearFromRoll(roll) {
  if (roll.startsWith('24')) return '3rd Year';
  if (roll.startsWith('25')) return '2nd Year';
  return '1st Year';
}

module.exports = async function handler(req, res) {
  // Public template download
  if (req.method === 'GET' && req.url && req.url.includes('template=1')) {
    const sampleRows = [
      {
        'Roll No': '26rbaim0001',
        'Student Name': 'Aarav Sharma',
        Department: 'SOET - CSE (AIML)',
        Year: '1st Year',
        'Fees Status': 'PAID',
        Email: '26rbaim0001@mnruniversity.edu.in',
      },
      {
        'Roll No': '25rbaim0007',
        'Student Name': 'Priya Reddy',
        Department: 'SOET - CSE (AIML)',
        Year: '2nd Year',
        'Fees Status': 'PAID',
        Email: '25rbaim0007@mnruniversity.edu.in',
      },
      {
        'Roll No': '24rbaim0001',
        'Student Name': 'Rohan Verma',
        Department: 'SOET - CSE (AIML)',
        Year: '3rd Year',
        'Fees Status': 'UNPAID',
        Email: '24rbaim0001@mnruniversity.edu.in',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sampleRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'NEXORA_2K27_Roster');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    res.statusCode = 200;
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="NEXORA-2K27-Student-Roster-Template.xlsx"');
    res.end(buf);
    return;
  }

  const admin = getSession(req, 'nexora_admin');
  if (!admin || admin.role !== 'admin') {
    return sendJson(res, 401, { error: 'Admin authentication required.' });
  }

  if (req.method === 'GET') {
    const map = await getAllStudents();
    const list = Object.values(map).sort((a, b) => a.rollNo.localeCompare(b.rollNo));
    const stats = {
      total: list.length,
      paid: list.filter((s) => s.feesStatus === 'PAID').length,
      unpaid: list.filter((s) => s.feesStatus !== 'PAID').length,
      scanned: list.filter((s) => s.scanned).length,
    };
    return sendJson(res, 200, { students: list, stats, storageMode: getStorageMode() });
  }

  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  try {
    const body = await readJsonBody(req);
    const map = await getAllStudents();

    if (body.action === 'toggleFee' && body.rollNo) {
      const roll = normalizeRollNo(body.rollNo);
      const existing = map[roll];
      if (!existing) return sendJson(res, 404, { error: 'Student not found in roster.' });
      existing.feesStatus = existing.feesStatus === 'PAID' ? 'UNPAID' : 'PAID';
      existing.updatedAt = new Date().toISOString();
      await saveStudentsMap(map);
      return sendJson(res, 200, { ok: true, student: existing });
    }

    if (body.action === 'upsert') {
      const emailInfo = extractRollFromMnrEmail(body.email);
      const roll = normalizeRollNo(body.rollNo || emailInfo.rollNo);
      const name = String(body.name || '').trim();
      const department = String(body.department || 'SOET').trim();
      const year = normalizeYear(body.year || inferYearFromRoll(roll));
      const feesStatus = normalizeFeesStatus(body.feesStatus);
      if (!roll || !name) {
        return sendJson(res, 400, { error: 'Roll No and Student Name are required.' });
      }
      const prev = map[roll] || {};
      map[roll] = {
        ...prev,
        rollNo: roll,
        email: `${roll}@mnruniversity.edu.in`,
        name,
        department,
        year,
        feesStatus,
        feeAmount: feeForYear(year),
        passId: prev.passId || null,
        scanned: Boolean(prev.scanned),
        scannedAt: prev.scannedAt || null,
        updatedAt: new Date().toISOString(),
      };
      await saveStudentsMap(map);
      return sendJson(res, 200, { ok: true, student: map[roll] });
    }

    // Excel / CSV base64 upload
    if (!body.fileBase64) {
      return sendJson(res, 400, { error: 'Excel fileBase64 is required.' });
    }

    const buffer = Buffer.from(body.fileBase64, 'base64');
    const workbook = XLSX.read(buffer, { type: 'buffer' });
    const firstSheet = workbook.SheetNames[0];
    if (!firstSheet) {
      return sendJson(res, 400, { error: 'Uploaded workbook has no sheets.' });
    }
    const rows = XLSX.utils.sheet_to_json(workbook.Sheets[firstSheet], { defval: '' });
    if (!rows.length) {
      return sendJson(res, 400, { error: 'Excel sheet is empty.' });
    }

    let imported = 0;
    let skipped = 0;

    for (const row of rows) {
      const rawEmail = pickField(row, ['email', 'universityemail', 'collegeemail', 'mail', 'mnremail']);
      const emailCheck = extractRollFromMnrEmail(rawEmail);
      const rawRoll = pickField(row, ['rollno', 'rollnumber', 'roll', 'regno', 'hallticket', 'id']);
      const roll = normalizeRollNo(rawRoll || emailCheck.rollNo);
      const name = pickField(row, ['studentname', 'name', 'fullname', 'student']);
      const department = pickField(row, ['department', 'dept', 'branch', 'course']) || 'SOET';
      const rawYear = pickField(row, ['year', 'academicyear', 'batchyear', 'yr']);
      const rawFees = pickField(row, ['feesstatus', 'feestatus', 'paymentstatus', 'status', 'paid', 'fees']);

      if (!roll || !name) {
        skipped += 1;
        continue;
      }

      const year = rawYear ? normalizeYear(rawYear) : inferYearFromRoll(roll);
      const feesStatus = normalizeFeesStatus(rawFees);
      const prev = map[roll] || {};

      map[roll] = {
        ...prev,
        rollNo: roll,
        email: `${roll}@mnruniversity.edu.in`,
        name,
        department,
        year,
        feesStatus,
        feeAmount: feeForYear(year),
        passId: prev.passId || null,
        scanned: Boolean(prev.scanned),
        scannedAt: prev.scannedAt || null,
        updatedAt: new Date().toISOString(),
      };
      imported += 1;
    }

    await saveStudentsMap(map);
    const list = Object.values(map).sort((a, b) => a.rollNo.localeCompare(b.rollNo));
    return sendJson(res, 200, {
      ok: true,
      imported,
      skipped,
      total: list.length,
      paid: list.filter((s) => s.feesStatus === 'PAID').length,
      storageMode: getStorageMode(),
    });
  } catch (err) {
    return sendJson(res, 400, { error: err.message || 'Failed to parse Excel roster.' });
  }
};
