
export async function handleGroupCommand(
  sock,
  msg,
  command,
  args
) {
  const jid = msg.key.remoteJid;

  if (!jid?.endsWith("@g.us")) {
    return false;
  }  const supportedCommands = new Set([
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

  const sender = msg.key.participant;
  const botJid = sock.user.id.split(":")[0] + "@s.whatsapp.net";

  const senderInfo = metadata.participants.find(
    p => p.id === sender
  );

  const botInfo = metadata.participants.find(
    p => p.id.split(":")[0] === botJid.split("@")[0]
  );

  if (!["admin", "superadmin"].includes(senderInfo?.admin)) {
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
      if (!["admin", "superadmin"].includes(botInfo?.admin)) {
        await sock.sendMessage(jid, {
          text: "❌ Bot must be an admin."
        });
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
        });
        return true;
      }

      if (!["admin", "superadmin"].includes(botInfo?.admin)) {
        await sock.sendMessage(jid, {
          text: "❌ Make the bot an admin first."
        });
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
      if (!["admin", "superadmin"].includes(botInfo?.admin)) {
        await sock.sendMessage(jid, {
          text: "❌ Bot must be an admin."
        });
        return true;
      }

      await sock.groupSettingUpdate(
        jid,
        command === "mute" ? "announcement" : "not_announcement"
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
