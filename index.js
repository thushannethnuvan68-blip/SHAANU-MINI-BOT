
import makeWASocket, {
  useMultiFileAuthState,
  DisconnectReason
} from "@whiskeysockets/baileys";

import pino from "pino";
import qrcode from "qrcode-terminal";

import config, { settings } from "./config.js";
import { handleGroupCommand, handleGroupModeration } from "./commands/group.js";
import { getMenu } from "./commands/menu.js";

const BOT_NAME = config.botName;
const PREFIX = config.prefix;

const logger = pino({ level: "silent" });

let reconnecting = false;

async function startBot() {
  const { state, saveCreds } =
    await useMultiFileAuthState("./auth_info");

  const sock = makeWASocket({
    auth: state,
    logger,
    markOnlineOnConnect: false
  });

  sock.ev.on("creds.update", saveCreds);

  // WhatsApp Pairing Code
  const pairingNumber = process.env.PAIRING_NUMBER?.replace(/\D/g, "");

  if (!state.creds.registered && pairingNumber) {
    setTimeout(async () => {
      try {
        const code = await sock.requestPairingCode(pairingNumber);
        console.log("\n================================");
        console.log(" SHAANU MINI BOT PAIRING CODE");
        console.log("================================");
        console.log("PAIRING CODE:", code);
        console.log("================================\n");
      } catch (error) {
        console.error("Pairing Code Error:", error);
      }
    }, 3000);
  }

  sock.ev.on("connection.update", async (update) => {
    const { connection, lastDisconnect, qr } = update;

    if (qr && !pairingNumber) {
      console.log("Scan this QR with WhatsApp:");
      qrcode.generate(qr, { small: true });
    }

    if (connection === "open") {
      reconnecting = false;
      console.log(`✅ ${BOT_NAME} CONNECTED!`);
    }

    if (connection === "close") {
      const statusCode =
        lastDisconnect?.error?.output?.statusCode;

      console.log("Connection closed:", statusCode);

      if (statusCode === DisconnectReason.loggedOut) {
        console.log("❌ WhatsApp logged out. Scan a new QR.");
        return;
      }

      if (!reconnecting) {
        reconnecting = true;

        console.log("🔄 Reconnecting...");

        setTimeout(() => {
          reconnecting = false;
          startBot().catch(console.error);
        }, 3000);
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

      if (jid.endsWith("@g.us")) {
        try {
          const blocked = await handleGroupModeration(
            sock,
            msg,
            body
          );

          if (blocked) continue;
        } catch (error) {
          console.error("Moderation error:", error);
        }
      }

      if (!body.startsWith(PREFIX)) continue;

      const args = body.slice(PREFIX.length)
        .trim().split(/\s+/);

      const command = args.shift()?.toLowerCase();

      if (!command) continue;

      try {
        switch (command) {
          case "menu":
          case "help":
            await sock.sendMessage(jid, {
              text: getMenu()
            }, { quoted: msg });
            break;

          case "ping":
            await sock.sendMessage(jid, {
              text: "🏓 SHAANU MINI BOT is responding!"
            }, { quoted: msg });
            break;

          case "alive":
            await sock.sendMessage(jid, {
              text: `🐍 ${BOT_NAME} IS ONLINE!\nVersion: ${config.version}`
            }, { quoted: msg });
            break;

          case "owner":
            await sock.sendMessage(jid, {
              text: `👑 BOT OWNER\n\n📞 ${config.ownerNumber}`
            }, { quoted: msg });
            break;

          default: {
            if (settings.groupCommands) {
              const handled = await handleGroupCommand(
                sock,
                msg,
                command,
                args
              );

              if (handled) break;
            }

            await sock.sendMessage(jid, {
              text: "❌ Unknown command. Type .menu"
            }, { quoted: msg });
          }
        }
      } catch (error) {
        console.error(`Command error (${command}):`, error);

        await sock.sendMessage(jid, {
          text: "❌ Command failed. Please try again."
        }, { quoted: msg }).catch(() => {});
      }
    }
  });
}

startBot().catch(console.error);
