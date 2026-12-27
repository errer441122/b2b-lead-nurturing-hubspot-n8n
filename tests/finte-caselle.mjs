// Una finta posta per le prove: riceve quello che n8n spedisce (SMTP) e gli fa trovare le email in arrivo (IMAP). Solo sul proprio computer.
import net from "node:net";
import { readdirSync } from "node:fs";
import { createRequire } from "node:module";
const DENTRO = "/usr/local/lib/node_modules/n8n/node_modules/.pnpm/", { simpleParser } = createRequire(`${DENTRO}${readdirSync(DENTRO).find((x) => x.startsWith("mailparser@"))}/node_modules/mailparser/x.js`)("./index.js");

// arrivate: le email spedite da n8n, già lette. rifiuta: quante volte dire «riprova». inesistente: un indirizzo sconosciuto
export function fintaSpedizione(porta) {
  const casa = { arrivate: [], rifiuta: 0, inesistente: "" };
  net.createServer((s) => {
    let t = "", dati = false; s.write("220 prova\r\n");
    s.on("error", () => {}).on("data", async (b) => {
      t += b.toString("latin1");
      for (;;) {
        const f = t.indexOf(dati ? "\r\n.\r\n" : "\r\n"); if (f < 0) return;
        const x = t.slice(0, f); t = t.slice(f + (dati ? 5 : 2));
        if (dati) { dati = false; const m = await simpleParser(Buffer.from(x.replace(/^\.\./gm, "."), "latin1")); casa.arrivate.push({ a: m.to.text, da: m.from.text, oggetto: m.subject, testo: m.text, html: m.html || "" }); s.write("250 ok\r\n"); }
        else if (casa.inesistente && x.toUpperCase().startsWith(`RCPT TO:<${casa.inesistente.toUpperCase()}>`)) s.write("550 5.1.1 User unknown\r\n"); else if (/^DATA/i.test(x) && casa.rifiuta-- > 0) s.write("451 riprova\r\n"); else if (/^DATA/i.test(x)) { dati = true; s.write("354 vai\r\n"); } else if (/^QUIT/i.test(x)) { s.write("221 ciao\r\n"); s.end(); } else s.write("250 ok\r\n");
      }
    });
  }).listen(porta);
  return casa;
}

// consegna(...email): le mette nella casella tutte insieme e avvisa chi sta ascoltando
export function fintaCasella(porta) {
  const posta = [], ascoltano = new Set();
  net.createServer((s) => {
    let t = "", attesa = ""; const di = (x) => s.write(x + "\r\n"); di("* OK [CAPABILITY IMAP4rev1 IDLE] pronta"); s.on("close", () => ascoltano.delete(s)); s.esistono = () => di(`* ${posta.length} EXISTS`);
    s.on("error", () => {}).on("data", (b) => {
      t += b.toString("latin1");
      for (let f; (f = t.indexOf("\r\n")) >= 0; ) {
        const riga = t.slice(0, f); t = t.slice(f + 2);
        if (/^DONE$/i.test(riga)) { di(`${attesa} OK`); continue; }
        const [tag, ...resto] = riga.split(" "), c = resto.join(" "), C = c.toUpperCase(), insieme = (x) => posta.filter((m) => x.split(",").some((p) => { const [a, z] = p.split(":"); return m.uid >= +a && m.uid <= (z === "*" ? Infinity : +(z ?? a)); }));
        if (C.startsWith("CAPABILITY")) di("* CAPABILITY IMAP4rev1 IDLE");
        else if (C.startsWith("LIST") || C.startsWith("LSUB")) di(`* ${C.slice(0, 4)} (\\HasNoChildren) "/" INBOX`);
        else if (/^(SELECT|EXAMINE)/.test(C)) { di("* FLAGS (\\Seen)"); s.esistono(); ascoltano.add(s); di("* OK [UIDVALIDITY 1] ok"); di(`* OK [UIDNEXT ${posta.length + 1}] ok`); di(`${tag} OK [READ-WRITE] ok`); continue; }
        else if (C.startsWith("UID SEARCH")) { const u = C.match(/ UID ([\d:*,]+)/); di("* SEARCH " + (u ? insieme(u[1]) : posta).filter((m) => !C.includes("UNSEEN") || !m.letta).map((m) => m.uid).join(" ")); }
        else if (C.startsWith("UID FETCH")) for (const m of insieme(C.split(" ")[2])) {
          const i = m.testo.indexOf("\r\n\r\n") + 4, testa = m.testo.slice(0, i), corpo = m.testo.slice(i), pezzi = { "": m.testo, HEADER: testa, "1.MIME": testa, TEXT: corpo, 1: corpo };
          s.write(`* ${m.uid} FETCH (UID ${m.uid}` + (C.includes("BODYSTRUCTURE") ? ` BODYSTRUCTURE ("TEXT" "PLAIN" ("CHARSET" "utf-8") NIL NIL "8BIT" ${Buffer.byteLength(corpo)} ${corpo.split("\n").length})` : ""));
          for (const [, nome, da, quanti] of C.matchAll(/BODY(?:\.PEEK)?\[([^\]]*)\](?:<(\d+)\.(\d+)>)?/g)) { const b = Buffer.from(pezzi[nome] ?? "").subarray(+da || 0, quanti ? +(da || 0) + +quanti : undefined); s.write(` BODY[${nome}]${da ? `<${da}>` : ""} {${b.length}}\r\n`); s.write(b); }
          di(")");
        }
        else if (C.startsWith("UID STORE")) for (const m of insieme(C.split(" ")[2])) m.letta = true;
        else if (C.startsWith("IDLE")) { attesa = tag; di("+ ascolto"); continue; }
        di(`${tag} OK`); if (C.startsWith("LOGOUT")) s.end();
      }
    });
  }).listen(porta);
  return { posta, consegna(...email) { for (const testo of email) posta.push({ uid: posta.length + 1, testo: testo.replace(/\r?\n/g, "\r\n"), letta: false }); for (const s of ascoltano) s.esistono(); } };
}
