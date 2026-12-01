const path = require('path');

const DEFAULT_RECORDS_DIR = path.join(__dirname, '../../database/records');

const getRecordsDir = db => (db && db.__recordsDir) ? db.__recordsDir : DEFAULT_RECORDS_DIR;

const createError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const findRecord = (records, id, idField) => {
    const key = String(id || '').trim();
    if (!key || !records) return null;
    if (Object.prototype.hasOwnProperty.call(records, key)) {
        return records[key];
    }
    return Object.values(records).find(
        record => String(record?.[idField] || '').trim() === key
    ) || null;
};

const findUserEntry = (db, ndId) => {
    const key = String(ndId || '').trim();
    if (!key || !db?.NguoiDung) return null;

    const byField = Object.entries(db.NguoiDung).find(
        ([, user]) => String(user?.ND_id || '').trim() === key
    );
    if (byField) return { key: byField[0], user: byField[1] };

    if (Object.prototype.hasOwnProperty.call(db.NguoiDung, key)) {
        return { key, user: db.NguoiDung[key] };
    }
    return null;
};

const findUserById = (db, ndId) => findUserEntry(db, ndId)?.user || null;

module.exports = {
    DEFAULT_RECORDS_DIR,
    getRecordsDir,
    createError,
    findRecord,
    findUserEntry,
    findUserById
};
