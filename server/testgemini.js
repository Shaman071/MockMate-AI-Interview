import dotenv from "dotenv";

dotenv.config({ path: "./.env" }); // FORCE PATH

import { GoogleGenerativeAI } from "@google/generative-ai";

console.log("THIS FILE IS RUNNING");
console.log("KEY:", process.env.GEMINI_API_KEY);

const apiKey = process.env.GEMINI_API_KEY;
console.log("KEY:", apiKey);

if (!apiKey) {
  console.error("❌ API KEY NOT FOUND");
  process.exit(1);
}

const genAI = new GoogleGenerativeAI(apiKey);

const model = genAI.getGenerativeModel({
  model: "gemini-2.5-flash"
});

(async () => {
  try {
    console.log("Calling Gemini...");

    const result = await model.generateContent("Say hello");

    const text = result.response.text();

    console.log("✅ RESPONSE:", text);

  } catch (err) {
    console.error("❌ FULL ERROR:", err);
  }
})();