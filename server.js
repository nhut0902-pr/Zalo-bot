const express = require('express');
const bodyParser = require('body-parser');
const ZaloBot = require("node-zalo-bot");
const { GoogleGenerativeAI } = require("@google/generative-ai");
const path = require('path');
require('dotenv').config();

const app = express();
const port = process.env.PORT || 3000;

app.use(bodyParser.json());
app.use(express.static('public'));

let botInstance = null;
let genAI = null;
let model = null;

app.post('/start-bot', async (req, res) => {
    const { zaloToken, geminiApiKey } = req.body;

    if (!zaloToken || !geminiApiKey) {
        return res.status(400).json({ success: false, message: 'Thiếu Zalo Token hoặc Gemini API Key' });
    }

    try {
        // Unfortunately node-zalo-bot 0.1.6 doesn't seem to have a robust way to stop the polling.
        // In a real production app, we would manage this via separate processes or a more robust library.
        // For this demonstration, we'll try to re-initialize.

        console.log("Starting bot with provided keys...");

        // Initialize Gemini
        genAI = new GoogleGenerativeAI(geminiApiKey);

        // Use a fallback model strategy
        const modelName = "gemini-1.5-flash"; // More stable/available model
        model = genAI.getGenerativeModel({ model: modelName });

        // Initialize Zalo Bot
        // Note: Creating a new instance might lead to multiple polling loops if the library doesn't handle it.
        botInstance = new ZaloBot(zaloToken, { polling: true });

        botInstance.onText(/\/start/, (msg) => {
            botInstance.sendMessage(msg.chat.id, `Chào ${msg.from.display_name}! Tôi là chatbot tích hợp Gemini!`);
        });

        botInstance.onText(/\/echo (.+)/, (msg, match) => {
            let message = match[1];
            if (message) {
                botInstance.sendMessage(msg.chat.id, `Bạn vừa nói: ${message}`);
            } else {
                botInstance.sendMessage(msg.chat.id, "Hãy nhập gì đó sau lệnh /echo");
            }
        });

        botInstance.on("message", async (msg) => {
            console.log("Bạn vừa nhận được tin nhắn mới", msg);

            // Basic check for text messages
            if (msg.text && !msg.text.startsWith('/')) {
                try {
                    const result = await model.generateContent(msg.text);
                    const response = await result.response;
                    const text = response.text();
                    botInstance.sendMessage(msg.chat.id, text);
                } catch (error) {
                    console.error("Gemini Error:", error);
                    botInstance.sendMessage(msg.chat.id, "Lỗi Gemini: " + error.message);
                }
            }
        });

        console.log("Bot started successfully with model:", modelName);
        res.json({ success: true, message: `Bot đã được khởi động với model ${modelName}!` });
    } catch (error) {
        console.error("Start Bot Error:", error);
        res.status(500).json({ success: false, message: 'Lỗi khi khởi động bot: ' + error.message });
    }
});

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(port, '0.0.0.0', () => {
    console.log(`Server is running on http://0.0.0.0:${port}`);
});
