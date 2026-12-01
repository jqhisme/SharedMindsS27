const { onRequest } = require("firebase-functions/v2/https");
const { defineSecret } = require("firebase-functions/params");

const apiKey = defineSecret("NEURONPEDIA");

exports.apiProxy = onRequest(
  {
    secrets: [apiKey],
    // Answer CORS preflight (OPTIONS) and add Access-Control-Allow-Origin,
    // so pages served from other origins (e.g. Live Server on 127.0.0.1:5500) can call this.
    cors: true,
  },

  async (req, res) => {
    if (req.method !== "POST") {
      res.status(405).json({ error: "Use POST" });
      return;
    }

    const url = "https://www.neuronpedia.org/api/steer";
    const payload = req.body;

    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey.value(), // specifically Neuronpedia uses X-api key 
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json();
    console.log("Neuronpedia response:", {
        status: response.status,
        contentType: response.headers.get("content-type"),
    });

    res.status(response.status).json(data);
  }
);