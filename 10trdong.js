const fs = require("fs");
const path = require("path");

async function createBigFile(outputDir) {
  try {
    // Kiểm tra thư mục tồn tại
    if (!fs.existsSync(outputDir)) {
      return console.error("❌ Thư mục không tồn tại:", outputDir);
    }

    const filePath = path.join(outputDir, "bigdata_10m.tsv");
    const output = fs.createWriteStream(filePath);

    const TOTAL = 10_000_000;

    // Header
    output.write("Id\tuid\tphone\tdpn\tavt\tusername\tavt2\tavt1\n");

    console.log(`⏳ Đang tạo file tại: ${filePath}`);

    for (let i = 1; i <= TOTAL; i++) {
      const Id = i;
      const uid = 200000000 + i;
      const phone = "84" + String(900000000 + i).slice(0, 9);

      const dpn = `Name ${i}`;
      const avt = `http://example.com/avatar/${i}.jpg`;
      const username = `http://example.com/user/${i}`;
      const avt2 = "NULL";
      const avt1 = `file_${i}.jpg`;

      const line =
        `${Id}\t${uid}\t${phone}\t${dpn}\t${avt}\t${username}\t${avt2}\t${avt1}\n`;

      if (!output.write(line)) {
        await new Promise(resolve => output.once("drain", resolve));
      }

      if (i % 500_000 === 0) {
        console.log(`✔ Đã tạo ${i.toLocaleString()} dòng`);
      }
    }

    output.end(() => {
      console.log("🎉 Tạo file thành công!");
      console.log("📁 Đường dẫn:", filePath);
    });

  } catch (error) {
    console.error("❌ Lỗi khi tạo file:", error.message);
  }
}

// Lấy input từ command line
const userPath = process.argv[2];

if (!userPath) {
  console.log("⚠ Vui lòng truyền vào đường dẫn. Ví dụ:");
  console.log(`   node generateFile.js "C:\\data"`);
  process.exit(1);
}

createBigFile(userPath);
