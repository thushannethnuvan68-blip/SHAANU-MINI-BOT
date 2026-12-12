
const antiLinkGroups = new Set();
const antiBadwordGroups = new Set();

const warningCounts = new Map();

// Add prohibited words here
const BAD_WORDS = [
  "badword1",
  "badword2"
];

// Normalize WhatsApp JID
function normalizeJid(id = "") {
  return id.split(":")[0].split("@")[0];
}

// Check admin
function isAdmin(participant) {
  return ["admin", "superadmin"].includes(
    participant?.admin
  );
}

// Send reply
async function reply(sock, jid, msg, text) {
  return sock.sendMessage(
    jid,
    { text },
    { quoted: msg }
  );
}

// Get group information
async function getGroupInfo(sock, msg) {
  const jid = msg.key.remoteJid;

  const metadata = await sock.groupMetadata(jid);

  const sender =
    msg.key.participant || msg.key.remoteJid;

  const senderInfo = metadata.participants.find(
    p => normalizeJid(p.id) === normalizeJid(sender)
  );

  const botInfo = metadata.participants.find(
    p => normalizeJid(p.id) === normalizeJid(sock.user.id)
  );

  return {
    jid,
    metadata,
    senderInfo,
    botInfo
  };
}

// =====================================
// AUTOMATIC GROUP MODERATION
// =====================================

export async function handleGroupModeration(
  sock,
  msg,
  body
) {
  const jid = msg.key.remoteJid;

  if (!jid?.endsWith("@g.us")) return;
  if (msg.key.fromMe) return;

  const { senderInfo, botInfo } =
    await getGroupInfo(sock, msg);

  if (isAdmin(senderInfo)) return;
  if (!isAdmin(botInfo)) return;

  const sender =
    msg.key.participant || msg.key.remoteJid;

  // Anti link
  const hasLink =
    /(https?:\/\/|www\.|chat\.whatsapp\.com\/)/i.test(body);

  if (antiLinkGroups.has(jid) && hasLink) {
    await sock.sendMessage(jid, {
      delete: msg.key
    });

    await reply(
      sock,
      jid,
      msg,
      "🚫 Links are not allowed in this group!"
    );

    return;
  }

  // Anti badword
  const lowerText = body.toLowerCase();

  const foundBadWord = BAD_WORDS.some(word =>
    lowerText.includes(word.toLowerCase())
  );

  if (antiBadwordGroups.has(jid) && foundBadWord) {
    await sock.sendMessage(jid, {
      delete: msg.key
    });

    await reply(
      sock,
      jid,
      msg,
      "⚠️ Please avoid inappropriate words!"
    );

    return;
  }
}

// =====================================
// GROUP COMMANDS
// =====================================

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
    "unmute",
    "antilink",
    "antibadword",
    "warning",
    "add",
    "setname",
    "setdesc"
  ]);

  if (!supportedCommands.has(command)) {
    return false;
  }

  const {
    metadata,
    senderInfo,
    botInfo
  } = await getGroupInfo(sock, msg);

  // Admin permission
  if (!isAdmin(senderInfo)) {
    await reply(
      sock,
      jid,
      msg,
      "❌ Admins only!"
    );

    return true;
  }

  const mentions =
    msg.message?.extendedTextMessage?.contextInfo
      ?.mentionedJid || [];

  const target = mentions[0];

  // Bot admin permission
  async function requireBotAdmin() {
    if (!isAdmin(botInfo)) {
      await reply(
        sock,
        jid,
        msg,
        "❌ Bot must be an admin first."
      );

      return false;
    }

    return true;
  }

  switch (command) {

    // TAG ALL
    case "tagall":
    case "hidetag": {
      const members =
        metadata.participants.map(p => p.id);

      const text =
        args.join(" ") || "Attention everyone!";

      await sock.sendMessage(jid, {
        text,
        mentions: members
      }, { quoted: msg });

      return true;
    }

    // GROUP LINK
    case "grouplink": {
      if (!(await requireBotAdmin())) return true;

      const code =
        await sock.groupInviteCode(jid);

      await reply(
        sock,
        jid,
        msg,
        `🔗 GROUP INVITE LINK\n\nhttps://chat.whatsapp.com/${code}`
      );

      return true;
    }

    // ANTI LINK
    case "antilink": {
      const option = args[0]?.toLowerCase();

      if (!["on", "off"].includes(option)) {
        await reply(
          sock,
          jid,
          msg,
          "Usage: .antilink on/off"
        );

        return true;
      }

      if (option === "on") {
        antiLinkGroups.add(jid);
      } else {
        antiLinkGroups.delete(jid);
      }

      await reply(
        sock,
        jid,
        msg,
        `🛡️ ANTILINK ${option.toUpperCase()}`
      );

      return true;
    }

    // ANTI BADWORD
    case "antibadword": {
      const option = args[0]?.toLowerCase();

      if (!["on", "off"].includes(option)) {
        await reply(
          sock,
          jid,
          msg,
          "Usage: .antibadword on/off"
        );

        return true;
      }

      if (option === "on") {
        antiBadwordGroups.add(jid);
      } else {
        antiBadwordGroups.delete(jid);
      }

      await reply(
        sock,
        jid,
        msg,
        `🛡️ ANTIBADWORD ${option.toUpperCase()}`
      );

      return true;
    }

    // WARNING
    case "warning": {
      if (!target) {
        await reply(
          sock,
          jid,
          msg,
          "❌ Usage: .warning @user"
        );

        return true;
      }

      const targetInfo =
        metadata.participants.find(
          p => normalizeJid(p.id) === normalizeJid(target)
        );

      if (!targetInfo) {
        await reply(
          sock,
          jid,
          msg,
          "❌ User not found."
        );

        return true;
      }

      const userId = targetInfo.id;

      const key =
        `${jid}:${normalizeJid(userId)}`;

      const count =
        (warningCounts.get(key) || 0) + 1;

      warningCounts.set(key, count);

      await sock.sendMessage(jid, {
        text:
          `⚠️ WARNING!\n\n` +
          `👤 User: @${normalizeJid(userId)}\n` +
          `🔢 Warning: ${count}`,
        mentions: [userId]
      }, { quoted: msg });

      return true;
    }

    // ADD MEMBER
    case "add": {
      if (!(await requireBotAdmin())) return true;

      const number =
        args[0]?.replace(/\D/g, "");

      if (
        !number ||
        number.length < 7 ||
        number.length > 15
      ) {
        await reply(
          sock,
          jid,
          msg,
          "❌ Usage: .add 947xxxxxxxx"
        );

        return true;
      }

      const result =
        await sock.groupParticipantsUpdate(
          jid,
          [`${number}@s.whatsapp.net`],
          "add"
        );

      await reply(
        sock,
        jid,
        msg,
        `✅ Add request processed.\n${JSON.stringify(result)}`
      );

      return true;
    }

    // SET GROUP NAME
    case "setname": {
      if (!(await requireBotAdmin())) return true;

      const name = args.join(" ");

      if (!name) {
        await reply(
          sock,
          jid,
          msg,
          "❌ Usage: .setname New Group Name"
        );

        return true;
      }

      await sock.groupUpdateSubject(jid, name);

      await reply(
        sock,
        jid,
        msg,
        "✅ Group name updated!"
      );

      return true;
    }

    // SET GROUP DESCRIPTION
    case "setdesc": {
      if (!(await requireBotAdmin())) return true;

      const description = args.join(" ");

      if (!description) {
        await reply(
          sock,
          jid,
          msg,
          "❌ Usage: .setdesc New Description"
        );

        return true;
      }

      await sock.groupUpdateDescription(
        jid,
        description
      );

      await reply(
        sock,
        jid,
        msg,
        "✅ Group description updated!"
      );

      return true;
    }

    // KICK / PROMOTE / DEMOTE
    case "kick":
    case "promote":
    case "demote": {
      if (!target) {
        await reply(
          sock,
          jid,
          msg,
          `❌ Usage: .${command} @user`
        );

        return true;
      }

      if (!(await requireBotAdmin())) return true;

      const targetInfo =
        metadata.participants.find(
          p => normalizeJid(p.id) === normalizeJid(target)
        );

      if (!targetInfo) {
        await reply(
          sock,
          jid,
          msg,
          "❌ User not found."
        );

        return true;
      }

      if (targetInfo.admin === "superadmin") {
        await reply(
          sock,
          jid,
          msg,
          "❌ Cannot modify group owner."
        );

        return true;
      }

      if (
        normalizeJid(targetInfo.id) ===
        normalizeJid(senderInfo?.id)
      ) {
        await reply(
          sock,
          jid,
          msg,
          "❌ You cannot use this command on yourself."
        );

        return true;
      }

      const action = {
        kick: "remove",
        promote: "promote",
        demote: "demote"
      }[command];

      await sock.groupParticipantsUpdate(
        jid,
        [targetInfo.id],
        action
      );

      await reply(
        sock,
        jid,
        msg,
        `✅ ${command.toUpperCase()} completed.`
      );

      return true;
    }

    // MUTE / UNMUTE
    case "mute":
    case "unmute": {
      if (!(await requireBotAdmin())) return true;

      await sock.groupSettingUpdate(
        jid,
        command === "mute"
          ? "announcement"
          : "not_announcement"
      );

      await reply(
        sock,
        jid,
        msg,
        command === "mute"
          ? "🔇 Group muted."
          : "🔊 Group unmuted."
      );

      return true;
    }

    default:
      return false;
  }
}
