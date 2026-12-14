// Configuration Supabase du portail FKB2B (clé publique — les droits réels sont côté serveur, via RLS).
const FKB2B = {
  url: "https://jklubjblmqwlhiumnlet.supabase.co",
  cle: "sb_publishable_tm6jIDHxOuWDDdgj54rFPQ_uEFYBcZS",
};

function sessionCourante() {
  try {
    const s = JSON.parse(localStorage.getItem("fkb2b-session") || "null");
    if (s && s.expire_a > Date.now() / 1000 + 30) return s;
    if (s && s.refresh_token) return s; // expirée mais rafraîchissable
  } catch (e) { /* session illisible */ }
  return null;
}

// Rafraîchit la session si elle expire dans moins de 5 minutes (jetons d'une heure).
let rafraichissementEnCours = null;
async function sessionValide() {
  const s = sessionCourante();
  if (!s) return null;
  if (s.expire_a > Date.now() / 1000 + 300) return s;
  rafraichissementEnCours ??= (async () => {
    try {
      const rep = await fetch(FKB2B.url + "/auth/v1/token?grant_type=refresh_token", {
        method: "POST",
        headers: { "apikey": FKB2B.cle, "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: s.refresh_token }),
      });
      if (!rep.ok) {
        /* Deux onglets ouverts rafraîchissent avec le même jeton : le second reçoit un
           refus alors que la session est bien vivante, écrite par le premier. On relit
           donc avant de conclure, sinon on déconnecte quelqu'un en plein travail. */
        const relu = sessionCourante();
        if (relu && relu.access_token !== s.access_token && relu.expire_a > Date.now() / 1000 + 30) return relu;
        // le serveur dit que le jeton n'est plus valable : là, la session est vraiment finie
        if (rep.status === 400 || rep.status === 401) { localStorage.removeItem("fkb2b-session"); return null; }
        throw new Error("rafraîchissement indisponible");
      }
      const r = await rep.json();
      const neuf = { access_token: r.access_token, refresh_token: r.refresh_token,
                     expire_a: r.expires_at, email: r.user.email };
      localStorage.setItem("fkb2b-session", JSON.stringify(neuf));
      return neuf;
    } catch (e) {
      // coupure réseau ou serveur indisponible : on garde la session tant qu'elle vit
      const relu = sessionCourante();
      if (relu && relu.expire_a > Date.now() / 1000 + 30) return relu;
      return null;
    } finally {
      setTimeout(() => { rafraichissementEnCours = null; }, 1000);
    }
  })();
  return rafraichissementEnCours;
}

async function api(chemin, { corps, methode, jwt } = {}) {
  const session = jwt ? null : await sessionValide();
  /* Sans session, la requête partait quand même : le serveur la traitait en anonyme et
     la refusait par RLS (« new row violates row-level security policy »), ce qui faisait
     croire à un problème de droits alors que la session avait simplement expiré. */
  if (!jwt && !session && !chemin.startsWith("/auth/v1/")) {
    throw Object.assign(new Error("session expirée — reconnectez-vous"),
                        { statut: 401, sessionExpiree: true });
  }
  const rep = await fetch(FKB2B.url + chemin, {
    method: methode || (corps !== undefined ? "POST" : "GET"),
    headers: {
      "apikey": FKB2B.cle,
      "Content-Type": "application/json",
      ...(jwt || session ? { "Authorization": `Bearer ${jwt || session.access_token}` } : {}),
    },
    body: corps !== undefined ? JSON.stringify(corps) : undefined,
  });
  const texte = await rep.text();
  let donnees = null;
  try { donnees = texte ? JSON.parse(texte) : null; } catch (e) { donnees = texte; }
  if (!rep.ok) throw Object.assign(new Error(donnees?.message || donnees?.msg || rep.statusText), {donnees, statut: rep.status});
  return donnees;
}

// Dépôt d'un fichier dans un bucket public (visuels de campagne). Renvoie l'URL publique.
async function envoyerFichier(bucket, chemin, fichier) {
  const session = await sessionValide();
  const rep = await fetch(`${FKB2B.url}/storage/v1/object/${bucket}/${encodeURIComponent(chemin)}`, {
    method: "POST",
    headers: {
      "apikey": FKB2B.cle,
      "Authorization": `Bearer ${session.access_token}`,
      "Content-Type": fichier.type || "application/octet-stream",
      "x-upsert": "true",
    },
    body: fichier,
  });
  if (!rep.ok) {
    const texte = await rep.text();
    throw new Error(texte.slice(0, 200) || `dépôt refusé (${rep.status})`);
  }
  return `${FKB2B.url}/storage/v1/object/public/${bucket}/${encodeURIComponent(chemin)}`;
}

// Lecture complète d'une table/vue en pages de 1000 (PostgREST plafonne chaque réponse).
async function apiTout(chemin) {
  const tout = [];
  for (let debut = 0; ; debut += 1000) {
    const sep = chemin.includes("?") ? "&" : "?";
    const page = await api(`${chemin}${sep}limit=1000&offset=${debut}`);
    tout.push(...page);
    if (page.length < 1000) break;
  }
  return tout;
}

function deconnexion() {
  localStorage.removeItem("fkb2b-session");
  location.href = "login.html";
}

// Lit un ZIP (exports Matrixify) sans bibliothèque externe : répertoire central
// + DecompressionStream natif du navigateur. Renvoie [{ nom, tampon }].
async function dezipper(tampon) {
  const dv = new DataView(tampon), u8 = new Uint8Array(tampon);
  let eocd = -1;
  for (let i = tampon.byteLength - 22; i >= Math.max(0, tampon.byteLength - 65558); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("archive illisible");
  let nb = dv.getUint16(eocd + 10, true);
  let pos = dv.getUint32(eocd + 16, true);
  // Zip64 (exports Matrixify) : compteurs/offsets réels dans l'enregistrement dédié
  if (nb === 0xffff || pos === 0xffffffff) {
    const loc = eocd - 20;
    if (loc >= 0 && dv.getUint32(loc, true) === 0x07064b50) {
      const e64 = Number(dv.getBigUint64(loc + 8, true));
      if (dv.getUint32(e64, true) === 0x06064b50) {
        nb = Number(dv.getBigUint64(e64 + 32, true));
        pos = Number(dv.getBigUint64(e64 + 48, true));
      }
    }
  }
  const fichiers = [];
  for (let n = 0; n < nb; n++) {
    if (dv.getUint32(pos, true) !== 0x02014b50) break;
    const methode = dv.getUint16(pos + 10, true);
    let tailleComp = dv.getUint32(pos + 20, true);
    const tailleDecomp = dv.getUint32(pos + 24, true);
    const lNom = dv.getUint16(pos + 28, true), lExtra = dv.getUint16(pos + 30, true), lComm = dv.getUint16(pos + 32, true);
    let offset = dv.getUint32(pos + 42, true);
    const nom = new TextDecoder().decode(u8.subarray(pos + 46, pos + 46 + lNom));
    // champ d'extension Zip64 : les valeurs 0xFFFFFFFF sont remplacées, dans l'ordre
    let px = pos + 46 + lNom;
    const finExtra = px + lExtra;
    while (px + 4 <= finExtra) {
      const id = dv.getUint16(px, true), taille = dv.getUint16(px + 2, true);
      if (id === 0x0001) {
        let q = px + 4;
        if (tailleDecomp === 0xffffffff) q += 8;
        if (tailleComp === 0xffffffff) { tailleComp = Number(dv.getBigUint64(q, true)); q += 8; }
        if (offset === 0xffffffff) offset = Number(dv.getBigUint64(q, true));
        break;
      }
      px += 4 + taille;
    }
    // longueurs nom/extra de l'en-tête LOCAL (peuvent différer du répertoire central)
    const lNomL = dv.getUint16(offset + 26, true), lExtraL = dv.getUint16(offset + 28, true);
    const debut = offset + 30 + lNomL + lExtraL;
    const comp = tampon.slice(debut, debut + tailleComp);
    let donnees;
    if (methode === 0) donnees = comp;
    else if (methode === 8) donnees = await new Response(new Blob([comp]).stream()
      .pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer();
    else throw new Error("compression non geree (" + methode + ")");
    if (!nom.endsWith("/")) fichiers.push({ nom, tampon: donnees });
    pos += 46 + lNom + lExtra + lComm;
  }
  return fichiers;
}

// Un .xlsx est un ZIP de XML : on en tire la première feuille, convertie en TSV,
// pour la faire passer par le même chemin que les fichiers texte.
function estXlsx(fichiers) {
  return fichiers.some(f => f.nom === "xl/workbook.xml");
}

/* Noms des feuilles d'un classeur, dans l'ordre, avec le fichier XML de chacune. */
function xlsxFeuilles(fichiers) {
  const lire = nom => { const f = fichiers.find(x => x.nom === nom); return f ? new TextDecoder("utf-8").decode(f.tampon) : ""; };
  const rels = new Map([...lire("xl/_rels/workbook.xml.rels").matchAll(/<Relationship\b[^>]*>/g)].map(m => [
    (m[0].match(/Id="([^"]+)"/) || [])[1], (m[0].match(/Target="([^"]+)"/) || [])[1]]));
  return [...lire("xl/workbook.xml").matchAll(/<sheet\b[^>]*>/g)].map(m => {
    const nom = ((m[0].match(/name="([^"]*)"/) || [])[1] || "").replace(/&amp;/g, "&").replace(/&apos;/g, "'").replace(/&quot;/g, '"');
    const cible = rels.get((m[0].match(/r:id="([^"]+)"/) || [])[1]) || "";
    return { nom, fichier: cible ? (cible.startsWith("/") ? cible.slice(1) : "xl/" + cible.replace(/^\.\//, "")) : "" };
  });
}

function xlsxVersTexte(fichiers, nomFeuille) {
  const texteDe = (nom) => {
    const f = fichiers.find(x => x.nom === nom);
    return f ? new TextDecoder("utf-8").decode(f.tampon) : "";
  };
  const desechapper = (s) => s
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/&amp;/g, "&");

  // chaînes partagées : Excel range le texte des cellules dans une table à part
  const partagees = [];
  for (const bloc of texteDe("xl/sharedStrings.xml").split(/<si[ >]/).slice(1)) {
    const morceaux = [...bloc.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(m => desechapper(m[1]));
    partagees.push(morceaux.join(""));
  }

  // première feuille déclarée dans le classeur
  const cible = nomFeuille ? xlsxFeuilles(fichiers).find(f => f.nom === nomFeuille)?.fichier : null;
  const feuille = (cible && fichiers.find(f => f.nom === cible))
    || fichiers.find(f => /^xl\/worksheets\/sheet1\.xml$/.test(f.nom))
    || fichiers.find(f => /^xl\/worksheets\/.*\.xml$/.test(f.nom));
  if (!feuille) throw new Error("aucune feuille dans ce classeur");
  const xml = new TextDecoder("utf-8").decode(feuille.tampon);

  const colonne = (ref) => {   // "BC12" -> index 0-based de la colonne
    let n = 0;
    for (const c of (ref.match(/^[A-Z]+/) || ["A"])[0]) n = n * 26 + (c.charCodeAt(0) - 64);
    return n - 1;
  };

  const lignes = [];
  for (const bloc of xml.split(/<row[ >]/).slice(1)) {
    const cellules = [];
    let large = 0;
    for (const m of bloc.matchAll(/<c ([^>]*?)(\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = m[1], corps = m[3] || "";
      const ref = (attrs.match(/r="([A-Z]+\d+)"/) || [])[1] || "";
      const type = (attrs.match(/t="([^"]+)"/) || [])[1] || "";
      const brut = (corps.match(/<v>([\s\S]*?)<\/v>/) || [])[1];
      const enligne = [...corps.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(x => desechapper(x[1])).join("");
      let valeur = "";
      if (type === "s" && brut !== undefined) valeur = partagees[+brut] ?? "";
      else if (type === "inlineStr") valeur = enligne;
      else if (brut !== undefined) valeur = desechapper(brut);
      const i = ref ? colonne(ref) : cellules.length;
      while (cellules.length < i) cellules.push("");
      cellules[i] = valeur.replace(/[\t\r\n]+/g, " ");
      large = Math.max(large, i + 1);
    }
    if (large === 0) continue;                 // ligne vide : Excel en déclare beaucoup
    if (cellules.every(c => !c)) continue;
    lignes.push(cellules.join("\t"));
  }
  return lignes.join("\r\n");
}

function estZip(tampon) {
  return tampon.byteLength > 4 && new DataView(tampon).getUint32(0, true) === 0x04034b50;
}

// Compression gzip native (mémorisation du fichier collections côté serveur)
async function gzipVersBase64(texte) {
  const flux = new Blob([texte]).stream().pipeThrough(new CompressionStream("gzip"));
  const octets = new Uint8Array(await new Response(flux).arrayBuffer());
  let s = "";
  for (let i = 0; i < octets.length; i += 0x8000) s += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  return btoa(s);
}
async function base64VersTexte(b64) {
  const octets = Uint8Array.from(atob(b64), ch => ch.charCodeAt(0));
  const flux = new Blob([octets]).stream().pipeThrough(new DecompressionStream("gzip"));
  return await new Response(flux).text();
}

/* ---- classeur Excel minimal, sans bibliothèque ----
   Un .xlsx est un ZIP de XML : on l'écrit à la main (ZIP « store », chaînes en ligne).
   Suffisant pour un bon de commande : texte, nombres, largeurs de colonnes, lignes en
   gras, première ligne figée. feuilles = [{ nom, lignes: [[...]], gras: [n° de lignes],
   largeurs: [...], figer: n° de ligne, hauteurs: { n° de ligne: points },
   images: [{ ligne, colonne (0-based), cle, octets (Uint8Array), type: "png"|"jpeg", largeur, hauteur (px) }] }].
   Les images sont incrustées via une « drawing » ancrée à la cellule ; la même clé
   ne stocke le fichier qu'une fois. */
function crc32Table() {
  if (crc32Table.t) return crc32Table.t;
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return (crc32Table.t = t);
}
function crc32(octets) {
  const t = crc32Table();
  let c = 0xFFFFFFFF;
  for (let i = 0; i < octets.length; i++) c = t[(c ^ octets[i]) & 0xFF] ^ (c >>> 8);
  return (c ^ 0xFFFFFFFF) >>> 0;
}
function zipperStore(entrees) {   // [{ nom, texte }] → Uint8Array
  const enc = new TextEncoder();
  const parts = [], central = [];
  let offset = 0;
  const d = new Date();
  const heure = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  const date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  const u16 = v => [v & 0xFF, (v >>> 8) & 0xFF];
  const u32 = v => [v & 0xFF, (v >>> 8) & 0xFF, (v >>> 16) & 0xFF, (v >>> 24) & 0xFF];
  for (const e of entrees) {
    const nom = enc.encode(e.nom), data = e.octets || enc.encode(e.texte), crc = crc32(data);
    const local = new Uint8Array([...u32(0x04034b50), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(heure), ...u16(date),
      ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(nom.length), ...u16(0), ...nom]);
    parts.push(local, data);
    central.push(new Uint8Array([...u32(0x02014b50), ...u16(20), ...u16(20), ...u16(0x0800), ...u16(0), ...u16(heure), ...u16(date),
      ...u32(crc), ...u32(data.length), ...u32(data.length), ...u16(nom.length), ...u16(0), ...u16(0), ...u16(0), ...u16(0),
      ...u32(0), ...u32(offset), ...nom]));
    offset += local.length + data.length;
  }
  const tailleCentral = central.reduce((s, c) => s + c.length, 0);
  const fin = new Uint8Array([...u32(0x06054b50), ...u16(0), ...u16(0), ...u16(entrees.length), ...u16(entrees.length),
    ...u32(tailleCentral), ...u32(offset), ...u16(0)]);
  const total = offset + tailleCentral + fin.length;
  const sortie = new Uint8Array(total);
  let p = 0;
  for (const x of [...parts, ...central, fin]) { sortie.set(x, p); p += x.length; }
  return sortie;
}
function fabriquerXlsx(feuilles) {
  const xml = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const col = i => { let s = ""; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = (i - m - 1) / 26; } return s; };
  // Excel refuse deux onglets du même nom (sans tenir compte de la casse) ou un nom qui commence
  // ou finit par une apostrophe : il « répare » alors le classeur en retirant photos et mise en forme.
  const nomsPris = new Set();
  const nomsFeuilles = feuilles.map((f, i) => {
    const base = String(f.nom || "").replace(/[\\/?*[\]:]/g, " ").replace(/^'+|'+$/g, "").trim() || `Feuille ${i + 1}`;
    let nom = base.slice(0, 31).trim();
    for (let k = 2; nomsPris.has(nom.toLowerCase()); k++) nom = base.slice(0, 31 - String(k).length - 3).trim() + ` (${k})`;
    nomsPris.add(nom.toLowerCase());
    return nom;
  });
  const nomFeuille = (_, i) => nomsFeuilles[i];
  const medias = [];                         // { cle, octets, type, nom }
  const mediaPour = im => {
    let m = medias.find(x => x.cle === im.cle);
    if (!m) { m = { cle: im.cle, octets: im.octets, type: im.type === "png" ? "png" : "jpeg" }; m.nom = `image${medias.length + 1}.${m.type}`; medias.push(m); }
    return m;
  };
  const dessins = [];                        // par feuille : { xml, rels } ou null
  const feuillesXml = feuilles.map((f, idx) => {
    const gras = new Set(f.gras || []);
    const hauteurs = f.hauteurs || {};
    const nbCols = Math.max(...f.lignes.map(l => l.length), 1);
    const largeurs = f.largeurs || [];
    const auto = i => Math.min(50, Math.max(8, ...f.lignes.map(l => String(l[i] ?? "").length + 2)));
    const cols = `<cols>${Array.from({ length: nbCols }, (_, i) => `<col min="${i + 1}" max="${i + 1}" width="${largeurs[i] || auto(i)}" customWidth="1"/>`).join("")}</cols>`;
    const rows = f.lignes.map((l, r) => {
      const cells = l.map((v, c) => {
        if (v === null || v === undefined || v === "") return "";
        const ref = `${col(c)}${r + 1}`, s = gras.has(r + 1) ? ' s="1"' : "";
        return typeof v === "number" && isFinite(v) ? `<c r="${ref}"${s}><v>${v}</v></c>`
          : `<c r="${ref}" t="inlineStr"${s}><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
      }).join("");
      const ht = hauteurs[r + 1] ? ` ht="${hauteurs[r + 1]}" customHeight="1"` : "";
      return `<row r="${r + 1}"${ht}>${cells}</row>`;
    }).join("");
    let dessin = "";
    if ((f.images || []).length) {
      const EMU = 9525;
      const rels = [];
      const ancres = f.images.map((im, k) => {
        const m = mediaPour(im);
        let rid = rels.find(r => r.cible === m.nom);
        if (!rid) { rid = { id: `rId${rels.length + 1}`, cible: m.nom }; rels.push(rid); }
        const cx = Math.round((im.largeur || 96) * EMU), cy = Math.round((im.hauteur || 96) * EMU);
        return `<xdr:oneCellAnchor><xdr:from><xdr:col>${im.colonne}</xdr:col><xdr:colOff>${2 * EMU}</xdr:colOff><xdr:row>${im.ligne - 1}</xdr:row><xdr:rowOff>${2 * EMU}</xdr:rowOff></xdr:from><xdr:ext cx="${cx}" cy="${cy}"/><xdr:pic><xdr:nvPicPr><xdr:cNvPr id="${k + 2}" name="Image ${k + 1}"/><xdr:cNvPicPr/></xdr:nvPicPr><xdr:blipFill><a:blip r:embed="${rid.id}"/><a:stretch><a:fillRect/></a:stretch></xdr:blipFill><xdr:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></xdr:spPr></xdr:pic><xdr:clientData/></xdr:oneCellAnchor>`;
      }).join("");
      dessins[idx] = {
        xml: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><xdr:wsDr xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${ancres}</xdr:wsDr>`,
        rels: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.map(r => `<Relationship Id="${r.id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/${r.cible}"/>`).join("")}</Relationships>`,
      };
      dessin = `<drawing r:id="rId1"/>`;
    }
    const figer = f.figer ? `<sheetViews><sheetView workbookViewId="0"${idx === 0 ? ' tabSelected="1"' : ""}><pane ySplit="${f.figer}" topLeftCell="A${f.figer + 1}" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>` : "";
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">${figer}${cols}<sheetData>${rows}</sheetData>${dessin}</worksheet>`;
  });
  const entrees = [
    { nom: "[Content_Types].xml", texte: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${feuilles.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}${dessins.map((d, i) => d ? `<Override PartName="/xl/drawings/drawing${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>` : "").join("")}</Types>` },
    { nom: "_rels/.rels", texte: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { nom: "xl/workbook.xml", texte: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${feuilles.map((f, i) => `<sheet name="${xml(nomFeuille(f.nom, i))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>` },
    { nom: "xl/_rels/workbook.xml.rels", texte: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${feuilles.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${feuilles.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>` },
    { nom: "xl/styles.xml", texte: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs></styleSheet>` },
    ...feuillesXml.map((texte, i) => ({ nom: `xl/worksheets/sheet${i + 1}.xml`, texte })),
    ...dessins.flatMap((d, i) => d ? [
      { nom: `xl/worksheets/_rels/sheet${i + 1}.xml.rels`, texte: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing${i + 1}.xml"/></Relationships>` },
      { nom: `xl/drawings/drawing${i + 1}.xml`, texte: d.xml },
      { nom: `xl/drawings/_rels/drawing${i + 1}.xml.rels`, texte: d.rels },
    ] : []),
    ...medias.map(m => ({ nom: `xl/media/${m.nom}`, octets: m.octets })),
  ];
  return zipperStore(entrees);
}
function telechargerXlsx(nomFichier, feuilles) {
  const octets = fabriquerXlsx(feuilles);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([octets], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  a.download = nomFichier;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/* ---- lecture d'un classeur .xlsx (aller-retour Excel) ----
   Le strict nécessaire, sans bibliothèque : le ZIP (entrées stockées ou deflate, que le
   navigateur décompresse lui-même), les chaînes partagées, puis les cellules de chaque
   feuille dans l'ordre du classeur. Une date qu'Excel a convertie en nombre revient
   telle quelle (numéro de série) : c'est à l'appelant de la reconnaître. */
async function lireXlsx(tampon) {
  const octets = new Uint8Array(tampon);
  const vue = new DataView(tampon);
  let fin = -1;                                  // fin du répertoire central, cherchée depuis la fin
  for (let i = octets.length - 22; i >= Math.max(0, octets.length - 70000); i--) {
    if (vue.getUint32(i, true) === 0x06054b50) { fin = i; break; }
  }
  if (fin < 0) throw new Error("ce fichier n'est pas un classeur Excel (.xlsx)");
  const nb = vue.getUint16(fin + 10, true), debutCD = vue.getUint32(fin + 16, true);
  const entrees = {};
  let p = debutCD;
  for (let k = 0; k < nb; k++) {
    if (vue.getUint32(p, true) !== 0x02014b50) break;
    const methode = vue.getUint16(p + 10, true), tailleComp = vue.getUint32(p + 20, true);
    const ln = vue.getUint16(p + 28, true), le = vue.getUint16(p + 30, true), lc = vue.getUint16(p + 32, true);
    const offset = vue.getUint32(p + 42, true);
    entrees[new TextDecoder().decode(octets.subarray(p + 46, p + 46 + ln))] = { methode, tailleComp, offset };
    p += 46 + ln + le + lc;
  }
  const lire = async nom => {
    const e = entrees[nom]; if (!e) return null;
    const ln = vue.getUint16(e.offset + 26, true), le = vue.getUint16(e.offset + 28, true);
    const debut = e.offset + 30 + ln + le;
    const brut = octets.subarray(debut, debut + e.tailleComp);
    let data;
    if (e.methode === 0) data = brut;
    else if (e.methode === 8) {
      const flux = new Blob([brut]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      data = new Uint8Array(await new Response(flux).arrayBuffer());
    } else throw new Error("compression inconnue dans le classeur");
    return new TextDecoder().decode(data);
  };
  const xml = t => new DOMParser().parseFromString(t, "application/xml");
  const partagees = [];
  const ss = await lire("xl/sharedStrings.xml");
  if (ss) for (const si of xml(ss).getElementsByTagName("si")) {
    partagees.push([...si.getElementsByTagName("t")].map(t => t.textContent).join(""));
  }
  const wb = xml((await lire("xl/workbook.xml")) || "<workbook/>");
  const rels = xml((await lire("xl/_rels/workbook.xml.rels")) || "<Relationships/>");
  const cible = {};
  for (const r of rels.getElementsByTagName("Relationship")) cible[r.getAttribute("Id")] = r.getAttribute("Target");
  const feuilles = [];
  for (const s of wb.getElementsByTagName("sheet")) {
    const rid = s.getAttribute("r:id") || s.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
    let chemin = cible[rid] || "";
    if (!chemin) continue;
    chemin = chemin.startsWith("/") ? chemin.slice(1) : "xl/" + chemin.replace(/^\.\//, "");
    const t = await lire(chemin);
    if (!t) continue;
    feuilles.push({ nom: s.getAttribute("name") || `Feuille ${feuilles.length + 1}`, lignes: lireFeuilleXml(xml(t), partagees) });
  }
  return feuilles;
}

// Les cellules d'une feuille : un tableau de lignes, chaque ligne un tableau indexé par colonne.
function lireFeuilleXml(doc, partagees) {
  const lignes = [];
  const colonne = ref => { let n = 0; for (const ch of ref) { if (ch >= "A" && ch <= "Z") n = n * 26 + (ch.charCodeAt(0) - 64); else break; } return n - 1; };
  let suivante = 0;
  for (const row of doc.getElementsByTagName("row")) {
    const r = row.hasAttribute("r") ? parseInt(row.getAttribute("r"), 10) - 1 : suivante;
    suivante = r + 1;
    const ligne = [];
    let ci = -1;
    for (const c of row.getElementsByTagName("c")) {
      ci = c.hasAttribute("r") ? colonne(c.getAttribute("r")) : ci + 1;
      const type = c.getAttribute("t") || "n";
      let val = null;
      if (type === "inlineStr") {
        val = [...c.getElementsByTagName("t")].map(t => t.textContent).join("");
      } else {
        const v = c.getElementsByTagName("v")[0];
        if (v) {
          const s = v.textContent;
          val = type === "s" ? (partagees[+s] ?? "") : type === "b" ? (s === "1") : (type === "str" || type === "e") ? s : (s === "" ? null : Number(s));
        }
      }
      if (ci >= 0) ligne[ci] = val;
    }
    if (r >= 0) lignes[r] = ligne;
  }
  for (let i = 0; i < lignes.length; i++) if (!lignes[i]) lignes[i] = [];
  return lignes;
}

// Un fichier texte (CSV Excel « ; », tabulations ou virgules) lu comme une feuille unique.
function lireCsvTexte(texte) {
  texte = texte.replace(/^﻿/, "");
  const brutes = texte.split(/\r?\n/).filter(l => l.trim() !== "");
  const tete = brutes[0] || "";
  const sep = [";", "\t", ","].map(s => [s, tete.split(s).length]).sort((a, b) => b[1] - a[1])[0][0];
  const decouper = l => {
    const cellules = []; let cour = "", entre = false;
    for (let i = 0; i < l.length; i++) {
      const ch = l[i];
      if (ch === '"') { if (entre && l[i + 1] === '"') { cour += '"'; i++; } else entre = !entre; }
      else if (ch === sep && !entre) { cellules.push(cour); cour = ""; }
      else cour += ch;
    }
    cellules.push(cour);
    return cellules.map(x => { const t = x.trim(); return t !== "" && /^-?\d+([.,]\d+)?$/.test(t) ? Number(t.replace(",", ".")) : t; });
  };
  return [{ nom: "CSV", lignes: brutes.map(decouper) }];
}
