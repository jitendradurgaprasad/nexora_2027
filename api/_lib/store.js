const fs = require('fs');
const path = require('path');

const SUPABASE_URL = process.env.SUPABASE_URL || '';
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const EDGE_URL = process.env.SUPABASE_EDGE_URL || '';
const EDGE_ANON = process.env.SUPABASE_ANON_KEY || '';
const EDGE_SECRET = process.env.NEXORA_BRIDGE_SECRET || '';
const KV_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
const KV_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';

const LOCAL_DB_PATH = process.env.VERCEL
  ? '/tmp/nexora-2k27-db.json'
  : path.join(__dirname, '..', '..', 'data', 'db.json');

function getStorageMode() {
  if (EDGE_URL && EDGE_ANON && EDGE_SECRET) return 'supabase-edge';
  if (SUPABASE_URL && SUPABASE_KEY) return 'supabase';
  if (KV_URL && KV_TOKEN) return 'upstash-kv';
  return process.env.VERCEL ? 'vercel-ephemeral-tmp' : 'local-file';
}

function readLocalDb() {
  try {
    const dir = path.dirname(LOCAL_DB_PATH);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    if (!fs.existsSync(LOCAL_DB_PATH)) {
      return { students: {}, volunteers: {}, sheets: [] };
    }
    const parsed = JSON.parse(fs.readFileSync(LOCAL_DB_PATH, 'utf8'));
    return { students: {}, volunteers: {}, sheets: [], ...parsed };
  } catch {
    return { students: {}, volunteers: {}, sheets: [] };
  }
}

function writeLocalDb(db) {
  const dir = path.dirname(LOCAL_DB_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(LOCAL_DB_PATH, JSON.stringify(db, null, 2), 'utf8');
}

async function edgeCall(op, payload = {}) {
  const res = await fetch(EDGE_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${EDGE_ANON}`,
      apikey: EDGE_ANON,
      'x-nexora-bridge-key': EDGE_SECRET,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ op, ...payload }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Supabase Edge error ${res.status}`);
  return data;
}

async function kvCommand(args) {
  const res = await fetch(KV_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${KV_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(args),
  });
  if (!res.ok) throw new Error(`KV error ${res.status}`);
  return res.json();
}

async function supabaseFetch(endpoint, options = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${endpoint}`, {
    ...options,
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
      ...(options.headers || {}),
    },
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Supabase error ${res.status}: ${txt}`);
  }
  return res.json();
}

function mapRowToStudent(r) {
  return {
    rollNo: r.roll_no,
    email: r.email,
    name: r.name,
    department: r.department,
    year: Number(r.year) || 1,
    feesStatus: r.fees_status,
    feeAmount: r.fee_amount,
    passId: r.pass_id,
    passDownloaded: Boolean(r.pass_downloaded),
    passDownloadedAt: r.pass_downloaded_at || null,
    redownloadStatus: r.redownload_status || 'NONE',
    redownloadRequestedAt: r.redownload_requested_at || null,
    scanned: Boolean(r.scanned),
    scannedAt: r.scanned_at || null,
    scannedBy: r.scanned_by || null,
    updatedAt: r.updated_at,
  };
}

function mapStudentToRow(s) {
  return {
    roll_no: s.rollNo,
    email: s.email,
    name: s.name,
    department: s.department,
    year: Number(s.year) || 1,
    fees_status: s.feesStatus,
    fee_amount: s.feeAmount,
    pass_id: s.passId || null,
    pass_downloaded: Boolean(s.passDownloaded),
    pass_downloaded_at: s.passDownloadedAt || null,
    redownload_status: s.redownloadStatus || 'NONE',
    redownload_requested_at: s.redownloadRequestedAt || null,
    scanned: Boolean(s.scanned),
    scanned_at: s.scannedAt || null,
    scanned_by: s.scannedBy || null,
    updated_at: s.updatedAt || new Date().toISOString(),
  };
}

// -------------------------------------------------------
// STUDENTS ROSTER
// -------------------------------------------------------
async function getAllStudents() {
  const mode = getStorageMode();
  if (mode === 'supabase-edge') {
    const { rows } = await edgeCall('getAllStudents');
    const map = {};
    for (const r of rows || []) map[r.roll_no] = mapRowToStudent(r);
    return map;
  }
  if (mode === 'supabase') {
    const rows = await supabaseFetch('nexora_students?select=*');
    const map = {};
    for (const r of rows) map[r.roll_no] = mapRowToStudent(r);
    return map;
  }
  if (mode === 'upstash-kv') {
    const data = await kvCommand(['GET', 'nexora:students']);
    return data.result ? JSON.parse(data.result) : {};
  }
  return readLocalDb().students || {};
}

async function saveStudentsMap(studentsMap) {
  const mode = getStorageMode();
  if (mode === 'supabase-edge') {
    const rows = Object.values(studentsMap).map(mapStudentToRow);
    if (rows.length > 0) await edgeCall('saveStudentsRows', { rows });
    return;
  }
  if (mode === 'supabase') {
    const rows = Object.values(studentsMap).map(mapStudentToRow);
    if (rows.length > 0) {
      await supabaseFetch('nexora_students?on_conflict=roll_no', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(rows),
      });
    }
    return;
  }
  if (mode === 'upstash-kv') {
    await kvCommand(['SET', 'nexora:students', JSON.stringify(studentsMap)]);
    return;
  }
  const db = readLocalDb();
  db.students = studentsMap;
  writeLocalDb(db);
}

async function getStudent(rollNo) {
  const map = await getAllStudents();
  return map[rollNo] || null;
}

async function upsertStudent(student) {
  const mode = getStorageMode();
  if (mode === 'supabase-edge' || mode === 'supabase') {
    await saveStudentsMap({ [student.rollNo]: student });
    return student;
  }
  const map = await getAllStudents();
  map[student.rollNo] = student;
  await saveStudentsMap(map);
  return student;
}

async function deleteStudent(rollNo) {
  const clean = String(rollNo || '').trim().toLowerCase();
  const mode = getStorageMode();
  if (mode === 'supabase-edge') {
    await edgeCall('deleteStudent', { rollNo: clean });
    return;
  }
  if (mode === 'supabase') {
    await supabaseFetch(`nexora_students?roll_no=eq.${encodeURIComponent(clean)}`, { method: 'DELETE' });
    return;
  }
  if (mode === 'upstash-kv') {
    const map = await getAllStudents();
    delete map[clean];
    await saveStudentsMap(map);
    return;
  }
  const db = readLocalDb();
  if (db.students) {
    delete db.students[clean];
    writeLocalDb(db);
  }
}

async function clearRoster() {
  const mode = getStorageMode();
  if (mode === 'supabase-edge') {
    await edgeCall('clearRoster');
    return;
  }
  if (mode === 'supabase') {
    await supabaseFetch('nexora_students?roll_no=neq.__never__', { method: 'DELETE' });
    return;
  }
  if (mode === 'upstash-kv') {
    await kvCommand(['SET', 'nexora:students', '{}']);
    return;
  }
  const db = readLocalDb();
  db.students = {};
  writeLocalDb(db);
}

async function claimPassScan(rollNo, passId, scannerId = 'gate') {
  const mode = getStorageMode();
  const nowIso = new Date().toISOString();

  if (mode === 'supabase-edge') {
    const res = await edgeCall('claimPassScan', { rollNo, passId, scannerId });
    return {
      outcome: res.outcome,
      scannedAt: res.scannedAt || null,
      student: res.student ? mapRowToStudent(res.student) : null,
    };
  }

  if (mode === 'supabase') {
    const existing = await supabaseFetch(`nexora_students?roll_no=eq.${encodeURIComponent(rollNo)}&select=*`);
    const row = existing[0];
    if (!row) return { outcome: 'NOT_FOUND' };
    if (row.pass_id && row.pass_id !== passId) return { outcome: 'PASS_MISMATCH' };
    if (row.fees_status !== 'PAID') return { outcome: 'UNPAID' };
    if (row.scanned) {
      return { outcome: 'ALREADY_SCANNED', scannedAt: row.scanned_at, student: mapRowToStudent(row) };
    }
    const updated = await supabaseFetch(
      `nexora_students?roll_no=eq.${encodeURIComponent(rollNo)}&scanned=eq.false`,
      {
        method: 'PATCH',
        body: JSON.stringify({ scanned: true, scanned_at: nowIso, scanned_by: scannerId }),
      }
    );
    if (!updated || updated.length === 0) {
      const refetch = await supabaseFetch(`nexora_students?roll_no=eq.${encodeURIComponent(rollNo)}&select=*`);
      return { outcome: 'ALREADY_SCANNED', scannedAt: refetch[0]?.scanned_at || nowIso };
    }
    return { outcome: 'GRANTED', scannedAt: nowIso, student: mapRowToStudent(updated[0]) };
  }

  if (mode === 'upstash-kv') {
    const student = await getStudent(rollNo);
    if (!student) return { outcome: 'NOT_FOUND' };
    if (student.passId && student.passId !== passId) return { outcome: 'PASS_MISMATCH' };
    if (student.feesStatus !== 'PAID') return { outcome: 'UNPAID' };

    const lockRes = await kvCommand(['SET', `nexora:scan:${passId}`, nowIso, 'NX']);
    if (lockRes.result !== 'OK') {
      const prev = await kvCommand(['GET', `nexora:scan:${passId}`]);
      return { outcome: 'ALREADY_SCANNED', scannedAt: prev.result || student.scannedAt || nowIso, student };
    }
    student.scanned = true;
    student.scannedAt = nowIso;
    student.scannedBy = scannerId;
    await upsertStudent(student);
    return { outcome: 'GRANTED', scannedAt: nowIso, student };
  }

  const db = readLocalDb();
  const student = db.students?.[rollNo];
  if (!student) return { outcome: 'NOT_FOUND' };
  if (student.passId && student.passId !== passId) return { outcome: 'PASS_MISMATCH' };
  if (student.feesStatus !== 'PAID') return { outcome: 'UNPAID' };
  if (student.scanned) {
    return { outcome: 'ALREADY_SCANNED', scannedAt: student.scannedAt, student };
  }
  student.scanned = true;
  student.scannedAt = nowIso;
  student.scannedBy = scannerId;
  db.students[rollNo] = student;
  writeLocalDb(db);
  return { outcome: 'GRANTED', scannedAt: nowIso, student };
}

// -------------------------------------------------------
// UPLOADED EXCEL SHEETS HISTORY
// -------------------------------------------------------
async function getUploadedSheets() {
  const mode = getStorageMode();
  if (mode === 'supabase-edge') {
    const { rows } = await edgeCall('getUploadedSheets');
    return (rows || []).map((r) => ({
      sheetId: r.sheet_id,
      fileName: r.file_name,
      uploadedBy: r.uploaded_by,
      uploadedAt: r.uploaded_at,
      totalRows: r.total_rows,
      importedCount: r.imported_count,
      duplicatesSkipped: r.duplicates_skipped,
      errorCount: r.error_count,
      rows: r.rows_json || [],
    }));
  }
  if (mode === 'supabase') {
    const rows = await supabaseFetch('nexora_sheets?select=*&order=uploaded_at.desc');
    return rows.map((r) => ({
      sheetId: r.sheet_id,
      fileName: r.file_name,
      uploadedBy: r.uploaded_by,
      uploadedAt: r.uploaded_at,
      totalRows: r.total_rows,
      importedCount: r.imported_count,
      duplicatesSkipped: r.duplicates_skipped,
      errorCount: r.error_count,
      rows: r.rows_json || [],
    }));
  }
  if (mode === 'upstash-kv') {
    const data = await kvCommand(['GET', 'nexora:sheets']);
    return data.result ? JSON.parse(data.result) : [];
  }
  const db = readLocalDb();
  return db.sheets || [];
}

async function saveUploadedSheet(sheetRecord) {
  const mode = getStorageMode();
  const row = {
    sheet_id: sheetRecord.sheetId,
    file_name: sheetRecord.fileName,
    uploaded_by: sheetRecord.uploadedBy,
    uploaded_at: sheetRecord.uploadedAt,
    total_rows: sheetRecord.totalRows,
    imported_count: sheetRecord.importedCount,
    duplicates_skipped: sheetRecord.duplicatesSkipped,
    error_count: sheetRecord.errorCount,
    rows_json: sheetRecord.rows,
  };
  if (mode === 'supabase-edge') {
    await edgeCall('saveUploadedSheet', { row });
    return;
  }
  if (mode === 'supabase') {
    await supabaseFetch('nexora_sheets', {
      method: 'POST',
      headers: { Prefer: 'return=minimal' },
      body: JSON.stringify([row]),
    });
    return;
  }
  if (mode === 'upstash-kv') {
    const existing = await getUploadedSheets();
    existing.unshift(sheetRecord);
    await kvCommand(['SET', 'nexora:sheets', JSON.stringify(existing.slice(0, 50))]);
    return;
  }
  const db = readLocalDb();
  db.sheets = db.sheets || [];
  db.sheets.unshift(sheetRecord);
  db.sheets = db.sheets.slice(0, 50);
  writeLocalDb(db);
}

// -------------------------------------------------------
// VOLUNTEER SCANNER PERMISSIONS
// -------------------------------------------------------
async function getVolunteers() {
  const mode = getStorageMode();
  if (mode === 'supabase-edge') {
    const { rows } = await edgeCall('getVolunteers');
    return (rows || []).map((r) => ({ email: r.email, addedBy: r.added_by, createdAt: r.created_at }));
  }
  if (mode === 'supabase') {
    const rows = await supabaseFetch('nexora_volunteers?select=*&order=created_at.desc');
    return rows.map((r) => ({ email: r.email, addedBy: r.added_by, createdAt: r.created_at }));
  }
  if (mode === 'upstash-kv') {
    const data = await kvCommand(['GET', 'nexora:volunteers']);
    const map = data.result ? JSON.parse(data.result) : {};
    return Object.values(map);
  }
  const db = readLocalDb();
  return Object.values(db.volunteers || {});
}

async function isAuthorizedVolunteer(email) {
  const clean = String(email || '').trim().toLowerCase();
  if (!clean) return false;
  const list = await getVolunteers();
  return list.some((v) => v.email === clean);
}

async function addVolunteer(email, addedBy = 'admin') {
  const clean = String(email || '').trim().toLowerCase();
  const record = { email: clean, addedBy, createdAt: new Date().toISOString() };
  const mode = getStorageMode();
  const row = { email: clean, added_by: addedBy, created_at: record.createdAt };
  if (mode === 'supabase-edge') {
    await edgeCall('addVolunteer', { row });
    return record;
  }
  if (mode === 'supabase') {
    await supabaseFetch('nexora_volunteers?on_conflict=email', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify([row]),
    });
    return record;
  }
  if (mode === 'upstash-kv') {
    const data = await kvCommand(['GET', 'nexora:volunteers']);
    const map = data.result ? JSON.parse(data.result) : {};
    map[clean] = record;
    await kvCommand(['SET', 'nexora:volunteers', JSON.stringify(map)]);
    return record;
  }
  const db = readLocalDb();
  db.volunteers = db.volunteers || {};
  db.volunteers[clean] = record;
  writeLocalDb(db);
  return record;
}

async function removeVolunteer(email) {
  const clean = String(email || '').trim().toLowerCase();
  const mode = getStorageMode();
  if (mode === 'supabase-edge') {
    await edgeCall('removeVolunteer', { email: clean });
    return;
  }
  if (mode === 'supabase') {
    await supabaseFetch(`nexora_volunteers?email=eq.${encodeURIComponent(clean)}`, {
      method: 'DELETE',
    });
    return;
  }
  if (mode === 'upstash-kv') {
    const data = await kvCommand(['GET', 'nexora:volunteers']);
    const map = data.result ? JSON.parse(data.result) : {};
    delete map[clean];
    await kvCommand(['SET', 'nexora:volunteers', JSON.stringify(map)]);
    return;
  }
  const db = readLocalDb();
  if (db.volunteers) {
    delete db.volunteers[clean];
    writeLocalDb(db);
  }
}

module.exports = {
  getStorageMode,
  getAllStudents,
  saveStudentsMap,
  getStudent,
  upsertStudent,
  deleteStudent,
  clearRoster,
  claimPassScan,
  getUploadedSheets,
  saveUploadedSheet,
  getVolunteers,
  isAuthorizedVolunteer,
  addVolunteer,
  removeVolunteer,
};
