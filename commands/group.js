
export async function handleGroupCommand(
  sock,
  msg,
  command,
  args
) {
  const jid = msg.key.remoteJid;

  if (!jid?.endsWith("@g.us")) {
    return false;
  }

  const supportedCommands = new Set([
    "tagall",
    "hidetag",
    "grouplink",
    "kick",
    "promote",
    "demote",
    "mute",
    "unmute"
  ]);

  if (!supportedCommands.has(command)) {
    return false;
  }

  const metadata = await sock.groupMetadata(jid);

  const normalizeJid = (id = "") =>
    id.split(":")[0].split("@")[0];

  const sender = msg.key.participant || msg.key.remoteJid;
  const botId = normalizeJid(sock.user.id);

  const senderInfo = metadata.participants.find(
    p => normalizeJid(p.id) === normalizeJid(sender)
  );

  const botInfo = metadata.participants.find(
    p => normalizeJid(p.id) === botId
  );

  const isAdmin = p =>
    ["admin", "superadmin"].includes(p?.admin);

  if (!isAdmin(senderInfo)) {
    await sock.sendMessage(jid, {
      text: "❌ Admins only!"
    }, { quoted: msg });

    return true;
  }

  const mentions =
    msg.message?.extendedTextMessage?.contextInfo?.mentionedJid || [];

  const target = mentions[0];

  switch (command) {

    case "tagall":
    case "hidetag": {
      const members = metadata.participants.map(p => p.id);
      const text = args.join(" ") || "Attention everyone!";

      await sock.sendMessage(jid, {
        text,
        mentions: members
      }, { quoted: msg });

      return true;
    }

    case "grouplink": {
      if (!isAdmin(botInfo)) {
        await sock.sendMessage(jid, {
          text: "❌ Bot must be an admin."
        }, { quoted: msg });

        return true;
      }

      const code = await sock.groupInviteCode(jid);

      await sock.sendMessage(jid, {
        text: `🔗 Group Invite Link:\nhttps://chat.whatsapp.com/${code}`
      }, { quoted: msg });

      return true;
    }

    case "kick":
    case "promote":
    case "demote": {
      if (!target) {
        await sock.sendMessage(jid, {
          text: `❌ Usage: .${command} @user`
        }, { quoted: msg });

        return true;
      }

      if (!isAdmin(botInfo)) {
        await sock.sendMessage(jid, {
          text: "❌ Make the bot an admin first."
        }, { quoted: msg });

        return true;
      }

      const targetInfo = metadata.participants.find(
        p => normalizeJid(p.id) === normalizeJid(target)
      );

      if (!targetInfo) {
        await sock.sendMessage(jid, {
          text: "❌ User not found in this group."
        }, { quoted: msg });

        return true;
      }

      if (targetInfo.admin === "superadmin") {
        await sock.sendMessage(jid, {
          text: "❌ Cannot modify the group owner."
        }, { quoted: msg });

        return true;
      }

      const action = {
        kick: "remove",
        promote: "promote",
        demote: "demote"
      }[command];

      await sock.groupParticipantsUpdate(
        jid,
        [target],
        action
      );

      await sock.sendMessage(jid, {
        text: `✅ ${command.toUpperCase()} completed.`,
        mentions: [target]
      }, { quoted: msg });

      return true;
    }

    case "mute":
    case "unmute": {
      if (!isAdmin(botInfo)) {
        await sock.sendMessage(jid, {
          text: "❌ Bot must be an admin."
        }, { quoted: msg });

        return true;
      }

      await sock.groupSettingUpdate(
        jid,
        command === "mute"
          ? "announcement"
          : "not_announcement"
      );

      await sock.sendMessage(jid, {
        text: command === "mute"
          ? "🔇 Group muted."
          : "🔊 Group unmuted."
      }, { quoted: msg });

      return true;
    }

    default:
      return false;
  }
}
