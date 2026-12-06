const mysql = require("mysql2");

const dbConfig = {
  host: process.env.DB_HOST || process.env.MYSQLHOST || process.env.msql_host || "localhost",
  port: Number(process.env.DB_PORT || process.env.MYSQLPORT || 3306),
  user: process.env.DB_USER || process.env.MYSQLUSER || process.env.msql_user || "root",
  password:
    process.env.DB_PASSWORD ??
    process.env.MYSQLPASSWORD ??
    process.env.msql_password ??
    "",
  database:
    process.env.DB_NAME ||
    process.env.MYSQLDATABASE ||
    process.env.msql_database ||
    "scis_db",
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
};

if (process.env.DB_SSL === "true") {
  dbConfig.ssl = { rejectUnauthorized: false };
}

const connectionUri = process.env.DATABASE_URL || process.env.MYSQL_URL;
const pool = connectionUri
  ? mysql.createPool(connectionUri)
  : mysql.createPool(dbConfig);

let dbReady = false;
let lastDbError = null;

function promiseQuery(sql, params = []) {
  return new Promise((resolve, reject) => {
    pool.query(sql, params, (err, results) => {
      if (err) return reject(err);
      resolve(results);
    });
  });
}

async function ensureDatabaseExists() {
  if (connectionUri || !dbConfig.database) return;

  const bootstrapConn = mysql.createConnection({
    host: dbConfig.host,
    port: dbConfig.port,
    user: dbConfig.user,
    password: dbConfig.password,
    ssl: dbConfig.ssl,
  });

  await new Promise((resolve, reject) => {
    bootstrapConn.connect((err) => (err ? reject(err) : resolve()));
  });

  try {
    await new Promise((resolve, reject) => {
      bootstrapConn.query(
        `CREATE DATABASE IF NOT EXISTS \`${dbConfig.database.replace(/`/g, "")}\``,
        (err) => (err ? reject(err) : resolve())
      );
    });
  } finally {
    bootstrapConn.end();
  }
}

async function ensureColumns(tableName, columns) {
  const existingRows = await promiseQuery(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
    [tableName]
  );
  const existing = new Set(existingRows.map((r) => r.COLUMN_NAME.toLowerCase()));

  for (const [colName, colDef] of columns) {
    if (!existing.has(colName.toLowerCase())) {
      await promiseQuery(`ALTER TABLE \`${tableName}\` ADD COLUMN \`${colName}\` ${colDef}`);
    }
  }
}

async function initDb() {
  try {
    await ensureDatabaseExists();

    await promiseQuery(`
      CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(150) NOT NULL,
        email VARCHAR(191) NOT NULL UNIQUE,
        phone VARCHAR(30) DEFAULT '',
        password VARCHAR(255) NOT NULL,
        role VARCHAR(50) NOT NULL DEFAULT 'citizen',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await promiseQuery(`
      CREATE TABLE IF NOT EXISTS issues (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NULL,
        refNo VARCHAR(64) NULL,
        title VARCHAR(255) NOT NULL,
        description TEXT NOT NULL,
        category VARCHAR(120) NOT NULL,
        location VARCHAR(255) NOT NULL,
        lat DOUBLE NULL,
        lng DOUBLE NULL,
        severity INT NOT NULL DEFAULT 2,
        reporter VARCHAR(150) DEFAULT 'Anonymous',
        phone VARCHAR(30) DEFAULT '',
        email VARCHAR(191) DEFAULT '',
        image VARCHAR(255) NULL,
        status VARCHAR(50) NOT NULL DEFAULT 'Pending',
        bert_score DOUBLE NOT NULL DEFAULT 50,
        bert_label VARCHAR(32) NOT NULL DEFAULT 'Medium',
        bert_confidence DOUBLE NOT NULL DEFAULT 0.5,
        bert_method VARCHAR(64) NOT NULL DEFAULT 'BERT',
        department VARCHAR(150) NOT NULL DEFAULT 'Municipal Corporation',
        assignedTo VARCHAR(150) DEFAULT '',
        notes TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )
    `);

    await ensureColumns("users", [
      ["phone", "VARCHAR(30) DEFAULT ''"],
      ["role", "VARCHAR(50) NOT NULL DEFAULT 'citizen'"],
      ["created_at", "TIMESTAMP DEFAULT CURRENT_TIMESTAMP"],
    ]);

    await ensureColumns("issues", [
      ["user_id", "INT NULL"],
      ["refNo", "VARCHAR(64) NULL"],
      ["lat", "DOUBLE NULL"],
      ["lng", "DOUBLE NULL"],
      ["severity", "INT NOT NULL DEFAULT 2"],
      ["reporter", "VARCHAR(150) DEFAULT 'Anonymous'"],
      ["phone", "VARCHAR(30) DEFAULT ''"],
      ["email", "VARCHAR(191) DEFAULT ''"],
      ["image", "VARCHAR(255) NULL"],
      ["status", "VARCHAR(50) NOT NULL DEFAULT 'Pending'"],
      ["bert_score", "DOUBLE NOT NULL DEFAULT 50"],
      ["bert_label", "VARCHAR(32) NOT NULL DEFAULT 'Medium'"],
      ["bert_confidence", "DOUBLE NOT NULL DEFAULT 0.5"],
      ["bert_method", "VARCHAR(64) NOT NULL DEFAULT 'BERT'"],
      ["department", "VARCHAR(150) NOT NULL DEFAULT 'Municipal Corporation'"],
      ["assignedTo", "VARCHAR(150) DEFAULT ''"],
      ["notes", "TEXT"],
      ["created_at", "TIMESTAMP DEFAULT CURRENT_TIMESTAMP"],
      ["updated_at", "TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP"],
    ]);

    dbReady = true;
    lastDbError = null;
    console.log(`✅ MySQL connected & schema verified (${dbConfig.database})`);
    return true;
  } catch (err) {
    dbReady = false;
    lastDbError = err.message;
    console.error("⚠️  MySQL initialization warning:", err.message);
    return false;
  }
}

pool.initDb = initDb;
pool.isDbReady = () => dbReady;
pool.getLastError = () => lastDbError;
pool.promiseQuery = promiseQuery;

module.exports = pool;
