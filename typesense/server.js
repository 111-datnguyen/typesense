const express = require("express");
const cors = require("cors");
const path = require("path");
const client = require("./typesenseClient");

const app = express();
app.use(cors());
app.use(express.json());

// phục vụ file html
app.use(express.static(path.join(__dirname, "public")));

app.get("/search", async (req, res) => {
  try {
    const q = req.query.q || "";

    const result = await client.collections("aquang1tr").documents().search({
      q: q,
      query_by: "Id,uid,phone,dpn,avt,username,avt1,avt2", // Id giờ là string
      prefix: true,
      num_typos: 2
    });

    res.json(result);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Search failed" });
  }
});

app.listen(3001, () => {
  console.log("Server chạy tại http://localhost:3001");
});
