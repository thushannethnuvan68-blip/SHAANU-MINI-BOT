
import { getMenu } from "./commands/menu.js";

import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason
} from "@whiskeysockets/baileys";

import pino from "pino";

const BOT_NAME = "VENOM MINI BOT";
const PREFIX = ".";

async function startBot() {
  const { state, saveCreds } =
    await useMultiFileAuthState("./auth_info");

  const sock = makeWASocket({
    auth: state,
    logger: pino({ level: "silent" }),
    printQRInTerminal: true,
    markOnlineOnConnect: false
  });

  sock.ev.on("creds.update", saveCreds);

  sock.ev.on("connection.update", (update) => {
    const { connection, lastDisconnect } = update;

    if (connection === "open") {
      console.log("VENOM MINI BOT CONNECTED!");
    }

    if (connection === "close") {
      const statusCode =
        lastDisconnect?.error?.output?.statusCode;

      if (statusCode !== DisconnectReason.loggedOut) {
        console.log("Connection closed. Restart required.");
      } else {
        console.log("WhatsApp logged out. Re-link required.");
      }
    }
  });

  sock.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type !== "notify") return;

    for (const msg of messages) {
      if (!msg.message || msg.key.fromMe) continue;

      const jid = msg.key.remoteJid;

      if (!jid || jid === "status@broadcast") continue;

      const message =
        msg.message.conversation ||
        msg.message.extendedTextMessage?.text ||
        msg.message.imageMessage?.caption ||
        msg.message.videoMessage?.caption ||
        "";

      const body = message.trim();

      if (!body.startsWith(PREFIX)) continue;

      const args = body.slice(1).trim().split(/\s+/);
      const command = args.shift()?.toLowerCase();

      try {
        switch (command) {
          
case "menu":
case "help": {
  await sock.sendMessage(jid, {
    text: getMenu()
  }, { quoted: msg });
  break;
}

            const menu = `
╔════════════════════╗
       🐍 ${BOT_NAME}
╚════════════════════╝

👑 GROUP MANAGER
➤ .kick
➤ .add
➤ .promote
➤ .demote
➤ .mute
➤ .unmute
➤ .tagall
➤ .hidetag
➤ .antilink on/off
➤ .antibadword on/off
➤ .grouplink
➤ .warning

🛡️ PROTECTION
➤ .gapprove on/off
➤ .antidelete on/off
➤ .protection on/off

📥 DOWNLOAD
➤ .song <name>
➤ .video <name>
➤ .tiktok <link>
➤ .fb <link>
➤ .insta <link>

📱 STATUS
➤ .savestatus
➤ .statusdownload

⚙️ BOT INFO
➤ .ping
➤ .alive
➤ .owner

━━━━━━━━━━━━━━━━━━
       POWERED BY
       ${BOT_NAME}
━━━━━━━━━━━━━━━━━━
`;
            await sock.sendMessage(jid, {
              text: menu
            }, { quoted: msg });
            break;
          }

          case "ping": {
            await sock.sendMessage(jid, {
              text: "🏓 VENOM MINI BOT is responding!"
            }, { quoted: msg });
            break;
          }

          case "alive": {
            await sock.sendMessage(jid, {
              text: `🐍 ${BOT_NAME} IS ONLINE!`
            }, { quoted: msg });
            break;
          }

          default: {
            await sock.sendMessage(jid, {
              text: "❌ Unknown command. Type .menu"
            }, { quoted: msg });
          }
        }
      } catch (error) {
        console.error("Command error:", error);
      }
    }
  });
}

startBot().catch(console.error);
