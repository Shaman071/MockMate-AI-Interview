import fetch from 'node-fetch'; // Polyfill or native depending on node 18+ (Node 22 handles it natively but let's just use global)
import mongoose from 'mongoose';
import User from './models/User.js';

async function run() {
  console.log("1. Registering dummy user...");
  const regRes = await fetch("http://localhost:5000/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Test User_" + Date.now(),
      email: `test${Date.now()}@test.com`,
      password: "password123"
    })
  });
  
  const regData = await regRes.json();
  if (!regRes.ok) throw new Error(regData.message || regData.error);
  
  const token = regData.token;
  console.log("User registered, token received.");

  console.log("2. Injecting dummy resume...");
  await mongoose.connect('mongodb://127.0.0.1:27017/mockmate');
  
  await User.findByIdAndUpdate(regData._id, {
    resumeText: "This is a dummy resume text. React, Node.js, Developer.",
    skills: ["React", "Node"]
  });
  console.log("Resume injected directly.");
  await mongoose.disconnect();

  console.log("3. Triggering /api/interviews/start ...");
  const startRes = await fetch("http://localhost:5000/api/interviews/start", {
    method: "POST",
    headers: { 
      "Content-Type": "application/json",
      "Authorization": `Bearer ${token}` 
    },
    body: JSON.stringify({
      jobRole: "Backend Engineer",
      difficulty: "hard"
    })
  });

  const startData = await startRes.json();
  console.log("STATUS CODE:", startRes.status);
  console.log("RESPONSE BODY:", startData);
  
  if (startRes.ok && startData.messages[0].content === "Tell me about your project experience.") {
    console.log("✅ SUCCESS: The OpenAI failure was caught gracefully, and the fallback question was used!");
  } else {
    console.log("❌ FAILED to fallback properly or got unexpected response.");
  }
}

run().catch(console.error);
