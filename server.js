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

const startBotLogic = (zaloToken, geminiApiKey) => {
    try {
        console.log("Starting bot with model: gemini-1.5-flash...");

        // Initialize Gemini
        genAI = new GoogleGenerativeAI(geminiApiKey);
        model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

        // Initialize Zalo Bot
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

        console.log("Bot started successfully!");
        return { success: true, message: 'Bot đã được khởi động thành công!' };
    } catch (error) {
        console.error("Start Bot Error:", error);
        return { success: false, message: 'Lỗi khi khởi động bot: ' + error.message };
    }
};

// Check for environment variables (for Render auto-start)
const ENV_ZALO_TOKEN = process.env.ZALO_BOT_TOKEN;
const ENV_GEMINI_KEY = process.env.GEMINI_API_KEY;

if (ENV_ZALO_TOKEN && ENV_GEMINI_KEY) {
    console.log("Environment variables found. Auto-starting bot...");
    startBotLogic(ENV_ZALO_TOKEN, ENV_GEMINI_KEY);
}

app.post('/start-bot', (req, res) => {
    const { zaloToken, geminiApiKey } = req.body;

    if (!zaloToken || !geminiApiKey) {
        return res.status(400).json({ success: false, message: 'Thiếu Zalo Token hoặc Gemini API Key' });
    }

    const result = startBotLogic(zaloToken, geminiApiKey);
    if (result.success) {
        res.json(result);
    } else {
        res.status(500).json(result);
    }
});

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(port, '0.0.0.0', () => {
    console.log(`Server is running on http://0.0.0.0:${port}`);
});
