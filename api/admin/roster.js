const XLSX = require('xlsx');
const {
  normalizeRollNo,
  extractRollFromMnrEmail,
  normalizeYear,
  feeForYear,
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

function strictParseFeesStatus(raw) {
  const str = String(raw || '').trim().toUpperCase();
  if (['PAID', 'YES', 'TRUE', '1', 'DONE', 'COMPLETED', 'SUCCESS'].includes(str)) return 'PAID';
  if (['UNPAID', 'NO', 'FALSE', '0', 'PENDING', 'NOT PAID'].includes(str)) return 'UNPAID';
  return null;
}

function isValidRollFormat(roll) {
  return /^[a-z0-9]{5,18}$/.test(roll);
}

module.exports = async function handler(req, res) {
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

  // Strictly Admin-only (Volunteers CANNOT view roster or upload Excel)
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
      pendingRedownloads: list.filter((s) => s.redownloadStatus === 'PENDING').length,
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

    if ((body.action === 'approveRedownload' || body.action === 'rejectRedownload') && body.rollNo) {
      const roll = normalizeRollNo(body.rollNo);
      const existing = map[roll];
      if (!existing) return sendJson(res, 404, { error: 'Student not found in roster.' });
      existing.redownloadStatus = body.action === 'approveRedownload' ? 'APPROVED' : 'REJECTED';
      existing.updatedAt = new Date().toISOString();
      await saveStudentsMap(map);
      return sendJson(res, 200, { ok: true, student: existing });
    }

    if (body.action === 'upsert') {
      const rawEmail = String(body.email || '').trim();
      const emailCheck = rawEmail ? extractRollFromMnrEmail(rawEmail) : null;
      if (rawEmail && (!emailCheck || !emailCheck.valid)) {
        return sendJson(res, 400, {
          error: `Cross-verification failed: "${rawEmail}" is not a valid @mnruniversity.edu.in email.`,
        });
      }

      const roll = normalizeRollNo(body.rollNo || emailCheck?.rollNo);
      if (!isValidRollFormat(roll)) {
        return sendJson(res, 400, {
          error: `Cross-verification failed: Roll No "${body.rollNo || ''}" must be 5–18 alphanumeric characters without spaces.`,
        });
      }
      if (emailCheck && emailCheck.rollNo !== roll) {
        return sendJson(res, 400, {
          error: `Cross-verification failed: Email prefix "${emailCheck.rollNo}" does not match Roll No "${roll}".`,
        });
      }

      const name = String(body.name || '').trim();
      const department = String(body.department || 'SOET').trim();
      const year = normalizeYear(body.year || inferYearFromRoll(roll));
      const feesStatus = strictParseFeesStatus(body.feesStatus);
      if (!name || name.length < 2) {
        return sendJson(res, 400, { error: 'Student Name is required (at least 2 characters).' });
      }
      if (!feesStatus) {
        return sendJson(res, 400, { error: 'Fees Status must be PAID or UNPAID.' });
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
        passDownloaded: Boolean(prev.passDownloaded),
        passDownloadedAt: prev.passDownloadedAt || null,
        redownloadStatus: prev.redownloadStatus || 'NONE',
        redownloadRequestedAt: prev.redownloadRequestedAt || null,
        scanned: Boolean(prev.scanned),
        scannedAt: prev.scannedAt || null,
        scannedBy: prev.scannedBy || null,
        updatedAt: new Date().toISOString(),
      };
      await saveStudentsMap(map);
      return sendJson(res, 200, { ok: true, student: map[roll] });
    }

    // Excel / CSV base64 upload with strict cross-verification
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

    const errors = [];
    const seenRolls = new Set();
    let imported = 0;

    rows.forEach((row, idx) => {
      const rowNum = idx + 2; // 1-based header + row
      const rawEmail = pickField(row, ['email', 'universityemail', 'collegeemail', 'mail', 'mnremail']);
      const rawRoll = pickField(row, ['rollno', 'rollnumber', 'roll', 'regno', 'hallticket', 'id']);
      const name = pickField(row, ['studentname', 'name', 'fullname', 'student']);
      const department = pickField(row, ['department', 'dept', 'branch', 'course']);
      const rawYear = pickField(row, ['year', 'academicyear', 'batchyear', 'yr']);
      const rawFees = pickField(row, ['feesstatus', 'feestatus', 'paymentstatus', 'status', 'paid', 'fees']);

      let emailCheck = null;
      if (rawEmail) {
        emailCheck = extractRollFromMnrEmail(rawEmail);
        if (!emailCheck.valid) {
          errors.push(`Row ${rowNum}: Invalid university email "${rawEmail}" (must end with @mnruniversity.edu.in).`);
          return;
        }
      }

      const roll = normalizeRollNo(rawRoll || emailCheck?.rollNo);
      if (!roll || !isValidRollFormat(roll)) {
        errors.push(`Row ${rowNum}: Invalid or missing Roll No "${rawRoll}".`);
        return;
      }

      if (emailCheck && rawRoll && emailCheck.rollNo !== normalizeRollNo(rawRoll)) {
        errors.push(
          `Row ${rowNum}: Cross-verification mismatch — Roll No "${rawRoll}" does not match Email prefix "${emailCheck.rollNo}".`
        );
        return;
      }

      if (seenRolls.has(roll)) {
        errors.push(`Row ${rowNum}: Duplicate Roll No "${roll}" found in Excel sheet.`);
        return;
      }
      seenRolls.add(roll);

      if (!name || name.length < 2) {
        errors.push(`Row ${rowNum}: Missing Student Name for "${roll}".`);
        return;
      }

      if (!department) {
        errors.push(`Row ${rowNum}: Missing Department for "${roll}".`);
        return;
      }

      const feesStatus = strictParseFeesStatus(rawFees);
      if (!feesStatus) {
        errors.push(`Row ${rowNum}: Invalid Fees Status "${rawFees}" for "${roll}" (expected PAID or UNPAID).`);
        return;
      }

      const year = rawYear ? normalizeYear(rawYear) : inferYearFromRoll(roll);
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
        passDownloaded: Boolean(prev.passDownloaded),
        passDownloadedAt: prev.passDownloadedAt || null,
        redownloadStatus: prev.redownloadStatus || 'NONE',
        redownloadRequestedAt: prev.redownloadRequestedAt || null,
        scanned: Boolean(prev.scanned),
        scannedAt: prev.scannedAt || null,
        scannedBy: prev.scannedBy || null,
        updatedAt: new Date().toISOString(),
      };
      imported += 1;
    });

    if (imported > 0) {
      await saveStudentsMap(map);
    }

    const list = Object.values(map).sort((a, b) => a.rollNo.localeCompare(b.rollNo));
    return sendJson(res, 200, {
      ok: true,
      imported,
      errorCount: errors.length,
      errors,
      total: list.length,
      paid: list.filter((s) => s.feesStatus === 'PAID').length,
      storageMode: getStorageMode(),
    });
  } catch (err) {
    return sendJson(res, 400, { error: err.message || 'Failed to parse Excel roster.' });
  }
};
