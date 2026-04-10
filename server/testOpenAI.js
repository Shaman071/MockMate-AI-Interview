import 'dotenv/config'; // Added to ensure API key loads properly outside dev server
import OpenAI from "openai";

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

const test = async () => {
  try {
    const res = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      messages: [{ role: "user", content: "hello" }]
    });

    console.log(res.choices[0].message.content);
  } catch (err) {
    console.error("TEST FAILED:", err.message);
  }
};

test();
