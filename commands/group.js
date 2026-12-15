
export async function handleGroupModeration(
  sock,
  msg,
  body
) {
  const jid = msg.key.remoteJid;

  if (!jid?.endsWith("@g.us")) return false;
  if (msg.key.fromMe) return false;

  // No need to fetch group metadata when protection is off
  if (
    !antiLinkGroups.has(jid) &&
    !antiBadwordGroups.has(jid)
  ) {
    return false;
  }

  const { senderInfo, botInfo } =
    await getGroupInfo(sock, msg);

  if (isAdmin(senderInfo)) return false;
  if (!isAdmin(botInfo)) return false;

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

    return true;
  }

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

    return true;
  }

  return false;
}
