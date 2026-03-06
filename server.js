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
        console.log("Starting bot initialization...");

        // Basic instance management: if a bot exists, we warn.
        // Some libraries don't have a clean stopPolling, so we check if it exists.
        if (botInstance) {
            console.log("Stopping previous bot instance (if possible)...");
            if (typeof botInstance.stopPolling === 'function') {
                botInstance.stopPolling();
            }
        }

        // Initialize Gemini
        genAI = new GoogleGenerativeAI(geminiApiKey);
        model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });

        // Initialize Zalo Bot
        botInstance = new ZaloBot(zaloToken, { polling: true });

        // Error handling for Zalo API
        botInstance.on('polling_error', (error) => {
            console.error("Zalo Polling Error:", error.message || error);
            if (error.message && error.message.includes('401')) {
                console.error("LỖI: Token Zalo không hợp lệ (401 Unauthorized). Vui lòng kiểm tra lại mã thông báo của bạn.");
            }
        });

        // Command: /bắt đầu (as requested)
        botInstance.onText(/bắt đầu/, (msg) => {
            botInstance.sendMessage(msg.chat.id, `Chào ${msg.from.display_name}! Tôi là chatbot AI tích hợp Gemini. Bạn có thể bắt đầu trò chuyện với tôi!`);
        });

        // Command: /echo
        botInstance.onText(/\/echo (.+)/, (msg, match) => {
            let message = match[1];
            if (message) {
                botInstance.sendMessage(msg.chat.id, `Bạn vừa nói: ${message}`);
            } else {
                botInstance.sendMessage(msg.chat.id, "Hãy nhập gì đó sau lệnh /echo");
            }
        });

        // General message handling
        botInstance.on("message", async (msg) => {
            console.log("Received message:", msg);

            // Skip commands and empty messages
            if (msg.text && !msg.text.startsWith('/') && !msg.text.includes('bắt đầu')) {
                try {
                    const result = await model.generateContent(msg.text);
                    const response = await result.response;
                    const text = response.text();
                    botInstance.sendMessage(msg.chat.id, text);
                } catch (error) {
                    console.error("Gemini AI Error:", error);
                    botInstance.sendMessage(msg.chat.id, "Xin lỗi, tôi gặp lỗi khi xử lý tin nhắn qua Gemini AI.");
                }
            }
        });

        console.log("Bot initialization completed successfully.");
        return { success: true, message: 'Bot đã được khởi động! Nếu bạn nhận được lỗi 401 Unauthorized trong console, vui lòng kiểm tra lại Token Zalo.' };
    } catch (error) {
        console.error("Critical Start Error:", error);
        return { success: false, message: 'Lỗi khi khởi động bot: ' + error.message };
    }
};

// Auto-start for Render
const ENV_ZALO_TOKEN = process.env.ZALO_BOT_TOKEN;
const ENV_GEMINI_KEY = process.env.GEMINI_API_KEY;

if (ENV_ZALO_TOKEN && ENV_GEMINI_KEY) {
    console.log("Auto-starting bot from environment variables...");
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
    console.log(`Web Server active on port ${port}`);
});
