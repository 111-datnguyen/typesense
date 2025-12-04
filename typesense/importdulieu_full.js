const sql = require("mssql");
const Typesense = require("typesense");

const client = new Typesense.Client({
  nodes: [
    { host: "localhost", port: 8108, protocol: "http" }
  ],
  apiKey: "xyz", // API key của bạn
  connectionTimeoutSeconds: 2,
});

const config = {
  user: "sa",
  password: "123456",
  server: "DATNGUYEN\\CUGIAI",
  database: "thuchanh",
  options: {
    encrypt: false,
    trustServerCertificate: true
  }
};

async function createCollection() {
  try {
    // Xóa collection cũ nếu có
    try {
      await client.collections("aquang1tr").delete();
      console.log("Collection cũ đã xóa");
    } catch {}

    // Tạo collection mới với Id là string
    await client.collections().create({
      name: "aquang1tr",
      fields: [
        { name: "Id", type: "string" },  // Id thống nhất kiểu string
        { name: "uid", type: "string", optional: true },
        { name: "phone", type: "string", optional: true },
        { name: "dpn", type: "string", optional: true },
        { name: "avt", type: "string", optional: true },
        { name: "username", type: "string", optional: true },
        { name: "avt2", type: "string", optional: true },
        { name: "avt1", type: "string", optional: true }
      ]
    });
    console.log("Collection mới đã tạo");
  } catch (err) {
    console.error("❌ Tạo collection thất bại:", err);
  }
}

async function importData() {
  try {
    let pool = await sql.connect(config);
    let result = await pool.request().query("SELECT * FROM aquang1tr");

    const batchSize = 1000; // import 1000 dòng/lần
    let batch = [];

    console.log("⏳ Bắt đầu import...");

    for (let row of result.recordset) {
      batch.push({
        Id: row.Id.toString(),  // ✅ Id là string
        uid: row.uid,
        phone: row.phone,
        dpn: row.dpn,
        avt: row.avt,
        username: row.username,
        avt2: row.avt2,
        avt1: row.avt1
      });

      if (batch.length === batchSize) {
        await client.collections("aquang1tr").documents().import(batch, { action: "create" });
        batch = [];
      }
    }

    if (batch.length > 0) {
      await client.collections("aquang1tr").documents().import(batch, { action: "create" });
    }

    sql.close();
    console.log("🎉 Import dữ liệu thành công!");

  } catch (err) {
    console.error("❌ Import thất bại:", err);
  }
}

(async () => {
  await createCollection();
  await importData();
})();
