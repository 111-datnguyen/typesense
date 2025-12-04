const Typesense = require("typesense");

const client = new Typesense.Client({
  nodes: [
    {
      host: "localhost",
      port: 8108,
      protocol: "http"
    }
  ],
  apiKey: "xyz", // đổi đúng API key
  connectionTimeoutSeconds: 2,
});

async function setup() {
  try {
    await client.collections().create({
      name: "aquang1tr1",
      fields: [
        { name: "Id", type: "int32" },
        { name: "uid", type: "string" },
        { name: "phone", type: "string" },
        { name: "dpn", type: "string" },
        { name: "avt", type: "string" },
        { name: "username", type: "string" },
        { name: "avt2", type: "string" },
        { name: "avt1", type: "string" }
      ],
      default_sorting_field: "Id"
    });

    console.log("Collection created!");
  } catch (err) {
    console.error(err);
  }
}

setup();
