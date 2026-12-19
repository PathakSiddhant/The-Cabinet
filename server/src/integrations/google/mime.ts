import { randomBytes } from "node:crypto";

/** Builds an RFC 2822 message (text + HTML alternative, optional attachments) for the Gmail API. */

export interface MimeAttachment {
  filename: string;
  mimeType: string;
  content: Buffer;
}

export interface MimeMessage {
  from?: string;
  to: string[];
  cc?: string[];
  subject: string;
  text: string;
  html: string;
  attachments?: MimeAttachment[];
}

const isAscii = (s: string) => /^[\x00-\x7F]*$/.test(s);

/** RFC 2047 encoded-word for non-ASCII header values. */
function encodeHeader(value: string): string {
  if (isAscii(value)) return value;
  return `=?UTF-8?B?${Buffer.from(value, "utf8").toString("base64")}?=`;
}

function wrap76(b64: string): string {
  return b64.replace(/(.{76})/g, "$1\r\n");
}

function boundary(tag: string) {
  return `----cabinet-${tag}-${randomBytes(12).toString("hex")}`;
}

export function buildMime(msg: MimeMessage): string {
  const altB = boundary("alt");
  const lines: string[] = [];
  if (msg.from) lines.push(`From: ${msg.from}`);
  lines.push(`To: ${msg.to.join(", ")}`);
  if (msg.cc?.length) lines.push(`Cc: ${msg.cc.join(", ")}`);
  lines.push(`Subject: ${encodeHeader(msg.subject)}`);
  lines.push("MIME-Version: 1.0");

  const altBody = [
    `--${altB}`,
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    wrap76(Buffer.from(msg.text, "utf8").toString("base64")),
    `--${altB}`,
    "Content-Type: text/html; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    wrap76(Buffer.from(msg.html, "utf8").toString("base64")),
    `--${altB}--`,
  ].join("\r\n");

  if (!msg.attachments?.length) {
    lines.push(`Content-Type: multipart/alternative; boundary="${altB}"`, "", altBody);
    return lines.join("\r\n");
  }

  const mixB = boundary("mix");
  lines.push(`Content-Type: multipart/mixed; boundary="${mixB}"`, "");
  lines.push(`--${mixB}`, `Content-Type: multipart/alternative; boundary="${altB}"`, "", altBody);
  for (const a of msg.attachments) {
    const name = encodeHeader(a.filename).replace(/"/g, "");
    lines.push(
      `--${mixB}`,
      `Content-Type: ${a.mimeType}; name="${name}"`,
      `Content-Disposition: attachment; filename="${name}"`,
      "Content-Transfer-Encoding: base64",
      "",
      wrap76(a.content.toString("base64")),
    );
  }
  lines.push(`--${mixB}--`);
  return lines.join("\r\n");
}

export function toBase64Url(raw: string): string {
  return Buffer.from(raw, "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
