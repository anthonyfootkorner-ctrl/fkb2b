// Centre d'import FKB2B — détection, simulation, exécution des fichiers Fastmag.
// Reprend les règles validées par l'audit du 26/07/2026 (moteur Python du POC).

const MODELES_IMPORT = {
  fiches_produits: {
    libelle: "Fiches produits (catalogue complet)",
    sep: ";", encodage: "windows-1252",
    signature: ["Magasin", "Fournisseur", "Reference_Article", "Gencod", "Produit"],
  },
  stock_preparation: {
    /* Export Fastmag des BL (« fastmag - <date>.xls ») : les BL de réservation sont les commandes
       que le central prépare, pas encore parties. Le client Fastmag est ramené au code magasin. */
    libelle: "Stock en préparation — BL de réservation du central",
    sep: "\t", encodage: "windows-1252",
    signature: ["nature", "CLIENT", "barcode", "taille", "quantite", "Piece", "TypeBL"],
    remplacement_complet: true,
    // Fastmag sort un fichier par type de BL (« Réservation », « Reservation non facturable »…) :
    // chaque dépôt ne remplace que les lignes de SES types, les autres fichiers restent en place
    remplacement_libelle: "remplace les pièces en préparation du même type de BL — les autres types, le transit et les stocks ne sont pas touchés",
  },
  stock_transit: {
    /* Réceptions en attente (export Fastmag « fastmag (n).csv ») : les BL partis du central que
       le magasin n'a pas encore réceptionnés. C'est le stock en transit du Dashboard magasins. */
    libelle: "Stock en transit — BL expédiés non réceptionnés",
    sep: ";", encodage: "windows-1252",
    // deux écrans Fastmag : l'ancien (avec Recu/Expedie) et, depuis octobre 2026, la liste
    // des BL non reçus (Fournisseur/CodeMag/Marque, sans colonne Recu : tout est en transit)
    signatures: [["CodeMag", "Origine", "BarCode", "Taille", "Qte", "Recu", "Expedie"],
                 ["Fournisseur", "Origine", "BarCode", "Taille", "Qte", "CodeMag", "Marque"]],
    remplacement_complet: true,
    remplacement_libelle: "remplace la photo du stock en transit — aucun autre stock n'est touché",
  },
  stock_magasins: {
    /* Photo hebdomadaire du stock des boutiques (export STOCKPOURSTOCKFLOW) : elle
       alimente le Dashboard magasins. Le stock CENTRAL et WEB, lui, continue d'arriver
       par l'état de stock Fastmag ; ce modèle se place avant « stock » car le fichier
       porte les mêmes colonnes, avec en plus la marque, la désignation et le prix d'achat. */
    libelle: "Stock des boutiques (dashboard magasins)",
    sep: ",", encodage: "utf-8",
    signature: ["Code_Origine", "Marque Gp", "BarCode V2", "Designation", "Taille", "Total Stock"],
    remplacement_complet: true,
    remplacement_libelle: "remplace la photo du stock boutiques — le stock B2B et l'état Fastmag ne sont pas touchés",
  },
  stock: {
    libelle: "Stock consolidé par magasin",
    sep: ",", encodage: "utf-8",
    signature: ["Code_Origine", "BarCode V2", "Taille", "Total Stock"],
    remplacement_complet: true,
  },
  tarifs: {
    libelle: "Tarifs par famille tarifaire",
    sep: ";", encodage: "utf-8",
    signature: ["BarCode", "Tarif", "Couleur", "Taille", "Prix", "PrixAchat"],
    verifie_references: true, decimale_virgule: true,
  },
  clients: {
    libelle: "Comptes clients",
    sep: ";", encodage: "windows-1252",
    signature: ["CompteClient", "TarifVente", "Client", "AdrLivraison"],
  },
  stock_shopify: {
    // Ce dépôt alimente le stock WEB (Duhamel) qui sert au merch, PAS le stock vendable
    // du catalogue B2B — le libellé disait l'inverse et a prêté à confusion le 21/08.
    // Le même export porte aussi les photos, le prix web, le prix barré et la promo : le libellé
    // ne parlait que de stock, ce qui a fait douter du bon modèle le 21/09.
    libelle: "Export Shopify (Matrixify Products) — photos, prix web, promo et stock Duhamel",
    sep: ",", encodage: "utf-8",
    signature: ["ID", "Handle", "Variant ID", "Option1 Value", "Inventory Available: Duhamel"],
    remplacement_complet: true,
    remplacement_libelle: "met à jour photos, prix web et promo · remplace le stock web Duhamel — le stock vendable du catalogue B2B n'est pas touché",
  },
  comptes: {
    // Classeur de création de comptes : une ligne = un accès au portail.
    // Les magasins sont donnés par leur code compte Fastmag, séparés par des virgules.
    libelle: "Comptes du portail (création en masse)",
    sep: "\t", encodage: "utf-8",
    signature: ["E-mail (identifiant)", "Mot de passe", "Codes Fastmag"],
    sans_apercu: true,
  },
  stock_fastmag: {
    // Export « état de stock » Fastmag (valorisation) : le stock physique par magasin.
    // Repère pour le back-office (ajout rapide, consultation) — ce n'est PAS le stock
    // B2B vendable, qui reste alimenté par le fichier stock B2B.
    libelle: "État de stock Fastmag (stock physique par magasin)",
    sep: ["\t", ";"], encodage: ["windows-1252", "utf-8"],
    signature: ["Référence", "Taille", "Magasin", "Stock", "Valeur_Stock"],
    remplacement_complet: true,
    remplacement_libelle: "remplace l'état de stock Fastmag connu ET plafonne le stock vendable du catalogue (CENTRAL/WEB) à ce niveau — jamais à la hausse",
  },
  stock_web_egonet: {
    /* Export du WMS (EGONet) : le stock réel de l'entrepôt web, une ligne par
       code-barres et par emplacement. Alimente le stock WEB (le central continue de
       venir de l'état de stock Fastmag). */
    libelle: "Stock web — export WMS (EGONet ou FT2)",
    sep: ";", encodage: "utf-8",
    // deux générations du même export : EGONet (« Stock à date », « Quantité disponible »)
    // et FT2 StocksDetail depuis octobre 2026 (« Date stock », « Qté disponible »)
    // les intitulés FT2 bougent d'un export à l'autre (« Date stock » / « Date du stock »,
    // « Adresse stockage » / « Adresse de stockage ») : on ne retient que les colonnes stables
    signatures: [["Stock à date", "Référence", "Quantité disponible", "Quantité totale", "Adresse de stockage"],
                 ["Référence", "Référence 2", "Code barre", "Qté disponible", "Qté totale"]],
    remplacement_complet: true,
    remplacement_libelle: "remplace le stock WEB connu et plafonne le stock WEB vendable du catalogue à ce niveau — le central n'est pas touché",
  },
  reassort_hebdo: {
    /* Réassort de la semaine (classeur reassort_AAAAMMJJ.xlsx du moteur, onglet « Tous transferts »,
       ou le même onglet exporté en CSV) : une ligne par magasin, référence et taille, avec la priorité
       et le commentaire (le « pourquoi »). Alimente l'onglet Réassort du dashboard (14/12/2026). */
    libelle: "Réassort de la semaine — classeur du moteur (onglet « Tous transferts »)",
    sep: ["\t", ";"], encodage: "utf-8",
    signature: ["Boutique", "Barcode", "Taille", "Qté proposée", "Priorité", "Commentaire"],
    remplacement_complet: true,
    remplacement_libelle: "remplace le réassort déjà chargé pour la même semaine (date lue dans le nom du fichier)",
  },
  reassort_web: {
    /* Réassort « depuis le web » de la semaine (classeur reassort_DEPUIS_WEB_JJMMAAAA.xlsx, onglet
       « Détail depuis web ») : besoins restants des magasins pris sur le stock web (14/12/2026). */
    libelle: "Réassort de la semaine depuis le web — classeur (onglet « Détail depuis web »)",
    sep: ["\t", ";"], encodage: "utf-8",
    signature: ["Commande", "Magasin", "Référence", "Taille", "Qté depuis WEB", "Priorité"],
    remplacement_complet: true,
    remplacement_libelle: "remplace le réassort depuis le web déjà chargé pour la même semaine (le réassort central n'est pas touché)",
  },
  propal_rea: {
    /* Propal de réassort à valider à la main (ex. propal_implantation_chaussures_affilies_JJMMAAAA.xlsx,
       onglet « Détail par pointure ») : alimente l'onglet PROPAL REASSORT du dashboard (14/12/2026). */
    libelle: "Propal de réassort à valider (onglet « Détail par pointure »)",
    sep: ["\t", ";"], encodage: "utf-8",
    signature: ["Magasin", "Client", "Référence", "Qté", "Source", "Prix gros"],
    remplacement_complet: true,
    remplacement_libelle: "remplace la même propal (nom du fichier) tant qu'elle n'a pas été générée pour Fastmag — les décisions déjà prises sont effacées",
  },
  receptions_wms: {
    /* Réceptions fournisseur attendues au central (export WMS « FTK_ReceptionsDetail ») :
       une ligne par commande d'achat et par taille. Alimente l'onglet « Arrivages ». */
    libelle: "Réceptions attendues au central — export WMS (ReceptionsDetail)",
    sep: ";", encodage: "utf-8",
    // « Numéro de réception » est devenu « N° de réception » en novembre 2026 : colonnes stables seulement
    signature: ["Nom tiers", "Date prévue", "Article commandé", "Qté commandée", "CA2"],
    remplacement_complet: true,
    remplacement_libelle: "remplace la liste des réceptions attendues — aucun stock n'est touché",
  },
  objectifs: {
    /* Export OBJECTIF de Fastmag : objectif de CA du jour, pièces et tickets par magasin.
       Sert au Dashboard magasins (réalisé / objectif, fréquentation, panier moyen). */
    libelle: "Objectifs journaliers par magasin",
    sep: ",", encodage: "utf-8",
    signature: ["Jours dans Date", "Code_Origine", "Total ObjectifJ"],
  },
  ventes_web_fastmag: {
    /* Export détaillé des ventes envoyé par le planificateur Fastmag (« Analyse_lignes ») :
       une ligne par article vendu, avec les colonnes LIGNE_* et VENTE_*. Le fichier porte
       aussi des données clients : elles ne sont jamais lues ni envoyées. */
    libelle: "Ventes détaillées (export Fastmag du planificateur) — ventes + détail des remises par ticket",
    sep: [";", "\t"], encodage: ["windows-1252", "utf-8"],
    signature: ["LIGNE_BarCode", "LIGNE_Taille", "LIGNE_Quantite", "VENTE_date", "VENTE_nature"],
  },
  ventes: {
    libelle: "Ventes quotidiennes (journal VENTE)",
    sep: ",", encodage: "utf-8",
    signature: ["Code_Origine", "BarCode V2", "Jours dans Date", "Total QteVenteRetail"],
  },
};
const RE_REF_VALIDE = /^[A-Za-z0-9][A-Za-z0-9 ._/-]*$/;

/* ---- fichier de stock B2B (préparé par Footkorner) ----
   Pas de signature figée : on reconnaît les colonnes par leur intitulé, quelle que
   soit leur orthographe et leur ordre, pour s'adapter au fichier réel. */
const COLONNES_B2B = {
  reference: ["reference", "ref", "references", "reference article", "reference_article",
              "barcode", "barcode v2", "code", "code article", "article", "modele", "sku"],
  taille: ["taille", "tailles", "size", "pointure", "option1 value"],
  quantite: ["quantite", "qte", "qty", "quantity", "stock", "stock b2b", "disponible",
             "dispo", "total stock", "nombre", "nb"],
  precommande: ["precommande", "preco", "precommand", "pre-commande", "illimite", "illimité",
                "infini", "stock infini", "sur commande"],
  // deux emplacements depuis le 25/08/2026 : CENTRAL sert en premier, WEB en dernier recours
  magasin: ["magasin", "depot", "dépôt", "emplacement", "site", "code_origine", "origine"],
  gencod: ["gencod", "ean", "code barre", "code-barres", "codebarre", "barcode", "ean13"],
  /* Précommandes : une campagne peut s'étaler sur plusieurs livraisons (les CRD de
     Nike). Une ligne par date, et la même référence revient autant de fois qu'elle a
     de fenêtres. Sans cette colonne, la campagne garde une date unique. */
  livraison: ["livraison", "date de livraison", "date livraison", "crd", "date crd",
              "livraison prevue", "date", "delivery", "delivery date", "ship date"],
};

/* Une date de fichier peut arriver en JJ/MM/AAAA, AAAA-MM-JJ ou en numéro de série
   Excel : on la ramène toujours en AAAA-MM-JJ, sinon on l'ignore plutôt que de
   deviner un mois pour un jour. */
function dateISO(v) {
  const t = String(v ?? "").trim();
  if (!t) return null;
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(t);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/.exec(t);
  if (m) {
    const [, j, mo, a] = m;
    const an = a.length === 2 ? "20" + a : a;
    return `${an}-${mo.padStart(2, "0")}-${j.padStart(2, "0")}`;
  }
  // numéro de série Excel (jours depuis le 30/12/1899)
  if (/^\d{5}$/.test(t)) {
    const d = new Date(Date.UTC(1899, 11, 30) + Number(t) * 86400000);
    return d.toISOString().slice(0, 10);
  }
  return null;
}
// « CENTRAL » et « WEB » sont les seuls emplacements du stock vendable.
const EMPLACEMENTS = { CENTRAL: "CENTRAL", CENTRALE: "CENTRAL", WEB: "WEB", SHOP: "WEB", SITE: "WEB" };
const sansAccent = s => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .toLowerCase().replace(/\s+/g, " ").trim();
const estVrai = v => ["oui", "o", "yes", "y", "x", "1", "true", "vrai"].includes(sansAccent(v));

// Cherche, dans l'en-tête, la colonne qui correspond à l'un des intitulés attendus.
function trouverColonne(entete, candidats) {
  const norm = entete.map(sansAccent);
  for (const c of candidats) {
    const i = norm.indexOf(c);
    if (i >= 0) return entete[i];
  }
  return null;
}

const MARQUEURS_EXPORT = ["origine", "fournisseur", "codemag", "prixachat", "code_origine", "reference_article", "produit",
  "tarif", "tarifvente", "stock a date", "date stock", "quantite disponible", "qte disponible", "numero de reception", "variant id"];
function detecterStockB2B(tampon) {
  for (const encodage of ["utf-8", "windows-1252"]) {
    let texte;
    try { texte = new TextDecoder(encodage).decode(tampon); } catch (e) { continue; }
    const premiere = texte.slice(0, 8000).split(/\r?\n/)[0].replace(/^\uFEFF/, "");
    for (const sep of [";", ",", "\t"]) {
      const entete = decouperLigne(premiere, sep).map(c => c.trim());
      if (entete.length < 2) continue;
      // Un export Fastmag ou WMS incomplet (sans la colonne attendue par son modèle) ne doit
      // jamais passer pour un stock B2B : il remplacerait tout le stock vendable (incident du 23/09).
      if (MARQUEURS_EXPORT.some(m => entete.map(sansAccent).includes(m))) continue;
      const ref = trouverColonne(entete, COLONNES_B2B.reference);
      const qte = trouverColonne(entete, COLONNES_B2B.quantite);
      const preco = trouverColonne(entete, COLONNES_B2B.precommande);
      if (!ref || !(qte || preco)) continue;
      return { modele: "stock_b2b", texte, entete,
        spec: { libelle: "Stock B2B (fichier Footkorner) — stock vendable du catalogue",
                sep, encodage, remplacement_complet: true,
                remplacement_libelle: "remplace le stock B2B du catalogue + recalcul des actifs",
                colonnes: { ref, taille: trouverColonne(entete, COLONNES_B2B.taille), qte, preco,
                            magasin: trouverColonne(entete, COLONNES_B2B.magasin),
                            gencod: trouverColonne(entete, COLONNES_B2B.gencod),
                            livraison: trouverColonne(entete, COLONNES_B2B.livraison) } } };
    }
  }
  return null;
}

// Analyse CSV/TSV avec guillemets (état simple, suffisant pour les exports Fastmag).
function decouperLigne(ligne, sep) {
  const champs = [];
  let courant = "", entreGuillemets = false;
  for (let i = 0; i < ligne.length; i++) {
    const c = ligne[i];
    if (entreGuillemets) {
      if (c === '"' && ligne[i + 1] === '"') { courant += '"'; i++; }
      else if (c === '"') entreGuillemets = false;
      else courant += c;
    } else if (c === '"') entreGuillemets = true;
    else if (c === sep) { champs.push(courant); courant = ""; }
    else courant += c;
  }
  champs.push(courant);
  return champs;
}

// Découpe le texte entier en enregistrements : gère les champs entre guillemets
// contenant des retours à la ligne (descriptions Shopify multi-lignes).
function decouperTexte(texte, sep) {
  const enregistrements = [];
  // un guillemet n'ouvre un texte qu'en tout début de champ : ailleurs il est gardé tel quel
  // (Fastmag a des codes-barres saisis avec un guillemet, ex. « "1289956"1289956 », qui avalaient des milliers de lignes)
  let champs = [], courant = "", entreGuillemets = false, vide = true, debut = true;
  for (let i = 0; i < texte.length; i++) {
    const c = texte[i];
    if (entreGuillemets) {
      if (c === '"' && texte[i + 1] === '"') { courant += '"'; i++; }
      else if (c === '"') entreGuillemets = false;
      else courant += c;
    } else if (c === '"' && debut) { entreGuillemets = true; vide = false; debut = false; }
    else if (c === sep) { champs.push(courant); courant = ""; vide = false; debut = true; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && texte[i + 1] === "\n") i++;
      if (!vide || courant.length) { champs.push(courant); enregistrements.push(champs); }
      champs = []; courant = ""; vide = true; debut = true;
    } else { courant += c; vide = false; debut = false; }
  }
  if (!vide || courant.length) { champs.push(courant); enregistrements.push(champs); }
  return enregistrements;
}

function detecterModeleImport(tampon) {
  for (const [nom, s] of Object.entries(MODELES_IMPORT)) {
    // le même export sort tantôt en tabulations windows-1252, tantôt en CSV UTF-8 :
    // un modèle peut donc lister plusieurs encodages et séparateurs
    for (const encodage of [].concat(s.encodage)) {
      let essai;
      try { essai = new TextDecoder(encodage).decode(tampon); } catch (e) { continue; }
      const premiere = essai.slice(0, 8000).split(/\r?\n/)[0].replace(/^\uFEFF+/, "");   // FT2 écrit parfois deux BOM
      for (const sep of [].concat(s.sep)) {
        const colonnes = decouperLigne(premiere, sep).map(col => col.trim());
        if (colonnes.length < 2) continue;
        // comparaison sans accent ni casse : un export qui écrit « Reference » ou
        // « Quantité Disponible » reste reconnu (les intitulés Fastmag bougent)
        const normalisees = colonnes.map(sansAccent);
        const signatures = s.signatures || [s.signature];
        if (signatures.some(signature => signature.every(sig => colonnes.includes(sig) || normalisees.includes(sansAccent(sig))))) {
          return { modele: nom, spec: { ...s, sep, encodage }, texte: essai, entete: colonnes };
        }
      }
    }
  }
  return null;
}

async function analyserFichierFastmag(fichier) {
  const tampon = await fichier.arrayBuffer();
  const empreinte = [...new Uint8Array(await crypto.subtle.digest("SHA-256", tampon))]
    .map(b => b.toString(16).padStart(2, "0")).join("");

  // .zip et .xlsx acceptés tels quels : un classeur Excel est un ZIP de XML,
  // on en tire la première feuille ; sinon on cherche un CSV au format connu.
  let nomAffiche = fichier.name, d = null, joursVentes = null;
  if (estZip(tampon)) {
    let entrees;
    try { entrees = await dezipper(tampon); }
    catch (e) { return { erreur: "lecture du fichier impossible : " + e.message, empreinte }; }

    if (estXlsx(entrees)) {
      let texte;
      // le classeur du réassort ouvre sur sa « Synthèse » : on lit l'onglet des transferts
      const noms = xlsxFeuilles(entrees).map(f => f.nom);
      const feuilleRea = ["Tous transferts", "Détail depuis web", "Détail par pointure"].find(n => noms.includes(n)) || null;
      try { texte = xlsxVersTexte(entrees, feuilleRea); }
      catch (e) { return { erreur: "classeur Excel illisible : " + e.message, empreinte }; }
      if (!texte.trim()) return { erreur: "la première feuille de ce classeur est vide", empreinte };
      const octets = new TextEncoder().encode(texte).buffer;
      d = detecterModeleImport(octets) || detecterStockB2B(octets);
      if (!d) return { erreur: "format non reconnu : l'en-tête de la feuille ne correspond "
        + "à aucun modèle connu", empreinte };
      nomAffiche = fichier.name + (feuilleRea ? " → " + feuilleRea : " → feuille 1");
      // période des ventes du moteur (onglet Paramètres, « sales_days ») : 35 j d'habitude, 13 j le 14/12
      if (noms.includes("Paramètres")) {
        try {
          const m = xlsxVersTexte(entrees, "Paramètres").match(/^(?:sales_days|periode_ventes_jours)\t(\d+)/m);
          if (m) joursVentes = Number(m[1]);
        } catch (e) { /* sans paramètres : 35 j par défaut */ }
      }
    } else {
      for (const e of entrees) {
        if (!/\.(csv|txt|tsv)$/i.test(e.nom) || /summary/i.test(e.nom)) continue;
        d = detecterModeleImport(e.tampon) || detecterStockB2B(e.tampon);
        if (d) { nomAffiche = fichier.name + " \u2192 " + e.nom; break; }
      }
      if (!d) return { erreur: "aucun fichier au format connu dans ce ZIP", empreinte };
    }
  } else {
    // les mod\u00e8les Fastmag/Shopify d'abord (signature stricte), le stock B2B en dernier recours
    d = detecterModeleImport(tampon) || detecterStockB2B(tampon);
  }
  if (!d) return { erreur: "format non reconnu : l'en-t\u00eate ne correspond \u00e0 aucun mod\u00e8le connu", empreinte };
  const { modele, spec, texte, entete } = d;

  const enregistrements = decouperTexte(texte.replace(/^\uFEFF+/, ""), spec.sep);
  const stats = { trim: 0, prefixe: 0, decimales: 0 };
  const quarantaine = [];
  const lignes = [];
  const colRef = ["BarCode", "BarCode V2", "Reference_Article"].find(c => entete.includes(c));

  for (let n = 1; n < enregistrements.length; n++) {
    const champs = enregistrements[n];
    const obj = {};
    entete.forEach((c, i) => {
      let v = champs[i] ?? "";
      const propre = v.trim();
      if (propre !== v) stats.trim++;
      obj[c] = propre;
    });
    // le retrait du préfixe fournisseur est décidé plus tard, référentiel en main
    // (cf. resoudrePrefixes) : « ETIQ- » ou « MAT- » ne sont pas des préfixes.
    if (spec.decimale_virgule) {
      for (const c of ["Prix", "PrixAchat"]) {
        if (obj[c]?.includes(",")) { obj[c] = obj[c].replace(",", "."); stats.decimales++; }
      }
    }
    const ref = colRef ? obj[colRef] : "";
    if (ref && !RE_REF_VALIDE.test(ref)) {
      quarantaine.push({ ligne: n + 1, colonne: colRef, valeur: ref, erreur: "référence non conforme" });
      continue;
    }
    lignes.push(obj);
  }

  return { modele, libelle: spec.libelle, spec, empreinte, fichier: nomAffiche, entete,
           lignes, lues: enregistrements.length - 1, quarantaine, stats, joursVentes };
}

// Les tarifs Fastmag contiennent encore des références préfixées par un code
// fournisseur (NIK-, NKS-, PUM-, ASI-, UND-…). Ce sont d'ANCIENS articles, en cours
// de disparition : 99,8 % d'entre eux ont déjà leur référence définitive tarifée dans
// le même fichier, avec parfois un prix différent. On ne les rabat donc surtout pas
// sur la référence propre — on les laisse tels quels, inertes, et on se contente de
// dire combien de lignes ne correspondent à aucun produit du référentiel.
async function verifierReferences(analyse) {
  if (!analyse.spec.verifie_references) return analyse;
  const colRef = ["BarCode", "BarCode V2", "Reference_Article"].find(c => analyse.entete.includes(c));
  if (!colRef) return analyse;

  const refs = [...new Set(analyse.lignes.map(l => l[colRef]).filter(Boolean))];
  const connues = new Set();
  for (let i = 0; i < refs.length; i += 3000) {
    const lot = await api("/rest/v1/rpc/references_connues", { corps: { p_refs: refs.slice(i, i + 3000) } });
    for (const r of lot || []) connues.add(r);
  }
  const inconnues = refs.filter(r => !connues.has(r));
  analyse.stats.reference_connue = refs.length - inconnues.length;
  analyse.stats.reference_inconnue = inconnues.length;
  analyse.stats.exemples_inconnues = inconnues.slice(0, 6);
  return analyse;
}

// Transforme les lignes analysées en enregistrements pour la base.
// Fichier de stock B2B → lignes prêtes pour la base, avec le détail de ce qui a été lu
// (les colonnes ayant été reconnues à l'intitulé, autant les montrer avant d'exécuter).
function preparerStockB2B(analyse, options = {}) {
  const { ref, taille, qte, preco, magasin, gencod, livraison } = analyse.spec.colonnes;
  const parCle = new Map();
  let precommandes = 0, ignorees = 0, inconnus = new Set();
  const dates = new Set(); let sansDate = 0;
  for (const l of analyse.lignes) {
    const reference = (l[ref] || "").trim();
    if (!reference) { ignorees++; continue; }
    const t = ((taille ? l[taille] : "") || "").trim();
    // sans colonne magasin, tout va au central : c'est l'ancien comportement
    const brut = ((magasin ? l[magasin] : "") || "CENTRAL").trim().toUpperCase();
    const emplacement = EMPLACEMENTS[brut];
    if (!emplacement) { inconnus.add(brut); ignorees++; continue; }
    const illimite = preco ? estVrai(l[preco]) : false;
    const q = qte ? (parseInt(parseFloat((l[qte] || "0").replace(",", ".")), 10) || 0) : 0;
    if (!illimite && q <= 0 && !options.garderZeros) { ignorees++; continue; }
    const jour = livraison ? dateISO(l[livraison]) : null;
    if (livraison) { if (jour) dates.add(jour); else sansDate++; }
    const cle = emplacement + "|" + reference + "|" + t + "|" + (jour || "");
    const e = parCle.get(cle)
      || { magasin: emplacement, reference, taille: t, quantite: 0, illimite: false,
           gencod: null, livraison: jour };
    e.quantite += q;
    e.illimite = e.illimite || illimite;
    e.gencod ??= gencod ? ((l[gencod] || "").trim() || null) : null;
    parCle.set(cle, e);
  }
  const rows = [...parCle.values()];
  for (const e of rows) if (e.illimite) precommandes++;
  return {
    rows, precommandes, ignorees,
    central: rows.filter(r => r.magasin === "CENTRAL").length,
    web: rows.filter(r => r.magasin === "WEB").length,
    emplacementsInconnus: [...inconnus],
    livraisons: [...dates].sort(), sansDate,
  };
}

function mapperVersTables(analyse) {
  const L = analyse.lignes;
  switch (analyse.modele) {
    case "fiches_produits": {
      const vus = new Set();
      const uniques = L.filter(l => l.Produit && !vus.has(l.Produit) && vus.add(l.Produit));
      analyse.stats.doublons = L.filter(l => l.Produit).length - uniques.length;
      return [{ table: "variantes", rows: uniques.map(l => ({
        id_fastmag: l.Produit, reference: l.Reference_Article, couleur: l.Couleur,
        taille: l.Taille, ean: l.Gencod || null, designation: l.Designation,
        coloris_fournisseur: l.Designation2, marque: l.Marque, famille: l.Famille,
        sous_famille: l.Sous_Famille, rayon: l.Rayon, saison: l.Saison,
        // prix de vente conseillé TTC (Prix_vente Fastmag) ; vide ou 0 = inconnu
        prix_vente: parseFloat(String(l.Prix_vente || "").replace(",", ".")) > 0
          ? parseFloat(String(l.Prix_vente || "").replace(",", ".")) : null })) }];
    }
    case "stock_web_egonet": {
      const parEan = new Map();
      for (const l of L) {
        const ean = (l["Référence"] || "").trim();
        if (!ean) continue;
        const q = parseFloat(String(l["Quantité disponible"] ?? l["Qté disponible"] ?? "0").replace(/\s/g, "").replace(",", ".")) || 0;
        parEan.set(ean, (parEan.get(ean) || 0) + q);
      }
      return [{ table: "stock_fastmag (WEB)", rows: [...parEan.entries()].filter(([, q]) => q > 0).map(([ean, q]) => ({ ean, quantite: Math.round(q) })) }];
    }
    case "reassort_hebdo":
      return [{ table: "reassorts_hebdo", rows: lignesReassortHebdo(L) }];
    case "reassort_web":
      return [{ table: "reassorts_hebdo (depuis le web)", rows: lignesReassortWeb(L, analyse.entete).rows }];
    case "propal_rea":
      return [{ table: "propals_rea (à valider)", rows: lignesPropal(L) }];
    case "objectifs": {
      const parCle = new Map();
      for (const l of L) {
        const magasin = (l.Code_Origine || "").trim().toUpperCase();
        const jour = dateISO(l["Jours dans Date"]);
        if (!magasin || !jour) continue;
        if (!String(l["Total ObjectifJ"] ?? "").trim() && !String(l["Nombre de ticket"] ?? "").trim()
            && !String(l["Total QteVenteRetail"] ?? "").trim()) continue;
        parCle.set(`${magasin}|${jour}`, { magasin, jour });
      }
      return [{ table: "objectifs_magasins", rows: [...parCle.values()] }];
    }
    case "stock_transit":
      return [{ table: "stock_transit", rows: lignesTransit(L) }];
    case "receptions_wms":
      return [{ table: "receptions_attendues", rows: lignesReceptions(L) }];
    case "stock_preparation":
      // simulation : tous les BL de réservation ; le rattachement client → magasin se fait à l'exécution
      return [{ table: "stock_transit", rows: lignesPreparation(L, null) }];
    case "stock_magasins": {
      // simulation : ce qui sera réellement écrit (hors CENTRAL/WEB, hors stock nul)
      const parCle = new Map();
      for (const l of L) {
        const magasin = (l.Code_Origine || "").trim().toUpperCase();
        const reference = (l["BarCode V2"] || "").trim();
        const q = parseInt(parseFloat(String(l["Total Stock"] ?? "0").replace(",", ".")), 10) || 0;
        if (!magasin || !reference || magasin === "CENTRAL" || magasin === "WEB") continue;
        const cle = `${magasin}|${reference}|${(l.Taille || "").trim()}`;
        const e = parCle.get(cle) || { magasin, reference, taille: (l.Taille || "").trim(), quantite: 0 };
        e.quantite += q;
        parCle.set(cle, e);
      }
      return [{ table: "stock_magasins", rows: [...parCle.values()].filter(r => r.quantite > 0) }];
    }
    case "stock":
      return [{ table: "stocks", vider: true, activer: true,
        rows: L.filter(l => parseInt(l["Total Stock"], 10) > 0).map(l => ({
          magasin: l.Code_Origine, reference: l["BarCode V2"], taille: l.Taille,
          quantite: parseInt(l["Total Stock"], 10) })) }];
    case "tarifs": {
      // Le fichier contient quelques doublons sur la clé (référence, couleur, taille,
      // grille) — Postgres refuse d'appliquer deux fois la même clé dans un seul lot.
      // On garde le prix le plus bas, ce que le catalogue retiendrait de toute façon
      // s'il trouvait les deux (il lit min(prix)).
      const parCle = new Map();
      let doublons = 0;
      // Un prix à zéro n'est jamais un vrai tarif : c'est une fiche incomplète côté
      // Fastmag. L'importer rendrait le produit commandable pour rien — on le rejette
      // et on le liste, plutôt que de laisser passer une vente à 0 €.
      const rejets = [];
      for (const l of L) {
        if (!l.BarCode) continue;
        const prix = parseFloat(l.Prix);
        if (!l.Tarif || isNaN(prix)) continue;
        if (prix <= 0) {
          rejets.push({ reference: l.BarCode, couleur: l.Couleur || "", taille: l.Taille || "",
                        famille_tarifaire: l.Tarif, prix,
                        designation: l.Designation || l.DESIGNATION || "",
                        prix_achat: l.PrixAchat || "" });
          continue;
        }
        const r = { reference: l.BarCode, couleur: l.Couleur || "", taille: l.Taille || "",
                    famille_tarifaire: l.Tarif, prix,
                    prix_achat: l.PrixAchat ? parseFloat(l.PrixAchat) : null };
        const cle = [r.reference, r.couleur, r.taille, r.famille_tarifaire].join("\u0001");
        const vu = parCle.get(cle);
        if (!vu) { parCle.set(cle, r); continue; }
        doublons++;
        if (r.prix < vu.prix) parCle.set(cle, r);
      }
      analyse.stats.doublons = doublons;
      analyse.rejetsPrixZero = rejets;
      analyse.stats.prix_zero = rejets.length;
      return [{ table: "tarifs", rows: [...parCle.values()] }];
    }
    case "stock_shopify": {
      const REF = "Metafield: fmsync.reference [single_line_text_field]";
      const refParId = {}, statutParId = {};
      for (const l of L) {
        if (l.ID && l[REF]) refParId[l.ID] ??= l[REF].trim();
        if (l.ID && l.Status) statutParId[l.ID] ??= l.Status.trim();
      }
      const parCle = new Map();
      for (const l of L) {
        const ref = refParId[l.ID];
        if (!ref || !l["Variant ID"] || !l["Option1 Value"]) continue;
        if ((statutParId[l.ID] || "").toLowerCase() !== "active") continue; // seuls les produits actifs Shopify
        const q = parseInt(parseFloat(l["Inventory Available: Duhamel"] || 0), 10) || 0;
        if (q <= 0) continue;
        const cle = ref + "|" + l["Option1 Value"];
        parCle.set(cle, (parCle.get(cle) || 0) + q);
      }
      // le même fichier alimente aussi photos/galeries/promos : un dépôt = tout à jour
      const COLONNES_ASSOCIES = [
        "Metafield: shopify--discovery--product_recommendation.complementary_products [list.product_reference]",
        "Metafield: product.cross_sell [product_reference]",
        "Metafield: product.products_bundle [list.product_reference]",
      ];
      const galeries = {}, prix = {}, associesParId = {};
      const handleParId = {}, creeParId = {}, descriptionParId = {};
      for (const l of L) {
        if (!l.ID) continue;
        if (l.Handle) handleParId[l.ID] ??= l.Handle.trim();
        if (l["Created At"]) creeParId[l.ID] ??= l["Created At"].trim().slice(0, 10);
        if (l["Body HTML"]) descriptionParId[l.ID] ??= l["Body HTML"];
        if (l["Image Src"]) {
          const g = galeries[l.ID] ??= [];
          if (!g.includes(l["Image Src"])) g.push(l["Image Src"]);
        }
        for (const col of COLONNES_ASSOCIES) {
          const v = (l[col] || "").trim();
          if (!v) continue;
          const a = associesParId[l.ID] ??= [];
          for (const h of v.split(",").map(x => x.trim()).filter(Boolean)) if (!a.includes(h)) a.push(h);
        }
        const p = parseFloat(l["Variant Price"]);
        const cp = parseFloat(l["Variant Compare At Price"]);
        if (!isNaN(p)) {
          const e = prix[l.ID] ??= { prix: p, compare: isNaN(cp) ? null : cp };
          if (!isNaN(cp) && (!e.compare || cp > e.compare)) { e.prix = p; e.compare = cp; }
        }
      }
      const photosParRef = {};
      for (const [pid, g] of Object.entries(galeries)) {
        const ref = refParId[pid];
        if (!ref || !g.length) continue;
        const e = prix[pid] || {};
        const promo = e.compare && e.compare > e.prix
          ? Math.round(100 * (1 - e.prix / e.compare)) : 0;
        const candidat = { reference: ref, url: g[0], urls: g, handle: handleParId[pid] || null,
          prix_shopify: e.prix ?? null, prix_barre: e.compare ?? null, promo_pct: promo,
          associes: associesParId[pid] || [],
          statut: (statutParId[pid] || "").trim().toLowerCase() || null,
          cree_shopify: creeParId[pid] || null, description: descriptionParId[pid] || null };
        const ex = photosParRef[ref];
        // une même référence peut porter plusieurs produits Shopify (doublons) : le statut
        // le plus « vivant » l'emporte, sinon un doublon archivé masquerait un produit en ligne
        const rangStatut = st => st === "active" ? 3 : st === "draft" ? 2 : st === "archived" ? 1 : 0;
        if (!ex || g.length > ex.urls.length) {
          if (ex && ex.promo_pct > promo) candidat.promo_pct = ex.promo_pct;
          if (ex && !candidat.associes.length) candidat.associes = ex.associes;
          if (ex) { candidat.cree_shopify ??= ex.cree_shopify; candidat.description ??= ex.description; }
          if (ex && rangStatut(ex.statut) > rangStatut(candidat.statut)) candidat.statut = ex.statut;
          photosParRef[ref] = candidat;
        } else {
          if (promo > ex.promo_pct) ex.promo_pct = promo;
          if (!ex.associes.length && associesParId[pid]?.length) ex.associes = associesParId[pid];
          ex.cree_shopify ??= creeParId[pid] || null;
          ex.description ??= descriptionParId[pid] || null;
          if (rangStatut(candidat.statut) > rangStatut(ex.statut)) ex.statut = candidat.statut;
        }
      }
      return [
        // vider: seulement les lignes Duhamel — le stock B2B, lui, vient du dépôt Fastmag
        { table: "stocks", vider: true, magasin: "DUHAMEL", activer: true,
          rows: [...parCle.entries()].map(([cle, q]) => {
            const [reference, taille] = cle.split("|");
            return { magasin: "DUHAMEL", reference, taille, quantite: q };
          }) },
        { table: "photos", rows: Object.values(photosParRef) },
      ];
    }
    case "ventes_web_fastmag": {
      // Le planificateur date tantôt en jj/mm/aaaa, tantôt à l'américaine (8/20/2026 =
      // 20 août) : on tranche sur tout le fichier avant de convertir une seule date.
      const morceaux = L.map(l => (l.VENTE_date || "").trim().split("/")).filter(p => p.length === 3);
      const americain = morceaux.some(p => +p[1] > 12) ? true
                      : morceaux.some(p => +p[0] > 12) ? false : true;
      const parCle = new Map();
      for (const l of L) {
        // ventes et avoirs (les retours se déduisent) ; les mouvements de stock ne sont
        // pas des ventes, les frais de port ne sont pas des articles
        const nature = (l.VENTE_nature || "").trim().toUpperCase();
        if (nature !== "VENTE" && nature !== "AVOIR") continue;
        const ref = (l.LIGNE_BarCode || "").trim();
        if (!ref || ref === "FP" || ref === "SHIPPING" || (l.LIGNE_Famille || "").trim().startsWith("~")) continue;
        const p = (l.VENTE_date || "").trim().split("/");
        if (p.length !== 3 || p[2].length !== 4) continue;
        const [mois, jourDuMois] = americain ? [p[0], p[1]] : [p[1], p[0]];
        const jour = `${p[2]}-${String(mois).padStart(2, "0")}-${String(jourDuMois).padStart(2, "0")}`;
        const magasin = (l.LIGNE_CodeMag || l.VENTE_codemag || "").trim().toUpperCase();
        if (!magasin) continue;
        const taille = (l.LIGNE_Taille || "").trim();
        const cle = `${magasin}|${ref}|${taille}|${jour}`;
        const e = parCle.get(cle) || { magasin, reference: ref, taille, jour,
          quantite: 0, montant_ttc: 0, cout_achat: null, montant_base: null };
        const nb = Math.trunc(parseFloat(String(l.LIGNE_Quantite || "0").replace(",", ".")) || 0);
        e.quantite += nb;
        e.montant_ttc += parseFloat(String(l.LIGNE_Total || "0").replace(",", ".")) || 0;
        const prixBase = parseFloat(String(l.LIGNE_PrixVente ?? "").replace(",", "."));
        if (Number.isFinite(prixBase) && prixBase > 0) e.montant_base = (e.montant_base || 0) + nb * prixBase;
        const prixAchat = parseFloat(String(l.LIGNE_PrixAchat ?? "").replace(",", "."));
        if (Number.isFinite(prixAchat) && prixAchat > 0) e.cout_achat = (e.cout_achat || 0) + nb * prixAchat;
        parCle.set(cle, e);
      }
      const rows = [...parCle.values()].filter(r => r.quantite !== 0)
        .map(r => ({ ...r, montant_ttc: Math.round(r.montant_ttc * 100) / 100 }));
      if (!rows.length) throw new Error("aucune vente exploitable : ni ligne VENTE ni AVOIR dans ce fichier");
      return [{ table: "ventes", rows }];
    }
    case "ventes": {
      // agrégation par magasin+référence+taille+jour (le journal contient des doublons)
      const parCle = new Map();
      for (const l of L) {
        const ref = (l["BarCode V2"] || "").trim();
        const j = (l["Jours dans Date"] || "").trim();
        if (!ref || j.length !== 10) continue;
        const jour = `${j.slice(6, 10)}-${j.slice(3, 5)}-${j.slice(0, 2)}`;
        const cle = `${l.Code_Origine}|${ref}|${l.Taille}|${jour}`;
        const e = parCle.get(cle) || { magasin: l.Code_Origine, reference: ref,
          taille: l.Taille || "", jour, quantite: 0, montant_ttc: 0, cout_achat: null, montant_base: null };
        const qteLigne = parseInt(parseFloat(l["Total QteVenteRetail"] || 0), 10) || 0;
        e.quantite += qteLigne;
        // prix de base × quantité : c'est ce qui donne le taux de remise du dashboard
        const prixBase = parseFloat(String(l.PrixVente ?? "").replace(",", "."));
        if (Number.isFinite(prixBase) && prixBase > 0) e.montant_base = (e.montant_base || 0) + qteLigne * prixBase;
        // l'export s'appelle tantôt MtVenteRetailTTC, tantôt Total MtVenteRetailTTC :
        // ne lire que le premier nom a effacé le CA des imports d'août et septembre
        e.montant_ttc += parseFloat(l["Total MtVenteRetailTTC"] ?? l.MtVenteRetailTTC ?? 0) || 0;
        // coût d'achat de ce qui est sorti : c'est ce qui permet la marge du reporting.
        // Absent du fichier, il reste à null : une marge de 100 % vaut moins qu'une marge non calculée.
        const cout = parseFloat(String(l["valeur prix d'achat"] ?? l["Valeur prix d'achat"] ?? "").replace(",", "."));
        if (Number.isFinite(cout)) e.cout_achat = (e.cout_achat || 0) + cout;
        parCle.set(cle, e);
      }
      return [{ table: "ventes", rows: [...parCle.values()].filter(r => r.quantite !== 0) }];
    }
    case "clients": {
      const parCompte = new Map();
      // La colonne Remise n'existe que sur les exports récents : sans elle on ne
      // touche pas au champ, sinon un vieux fichier remettrait toutes les remises à 0.
      const avecRemise = L.some(l => "Remise" in l);
      for (const l of L) {
        if (!l.CompteClient) continue;
        const c = parCompte.get(l.CompteClient) || { compte: l.CompteClient };
        c.id_fastmag = c.id_fastmag || (l.Client || null);
        c.nom = c.nom || (l.Nom || null);
        c.famille_tarifaire = c.famille_tarifaire || (l.TarifVente || null);
        // la ville sépare les magasins qui portent la même raison sociale
        c.ville = c.ville || (l.Ville?.trim() || null);
        // Un magasin fermé chez Fastmag n'a plus rien à faire dans le portail :
        // il disparaît des sélecteurs et ne peut plus recevoir de commande.
        if ("Actif" in l && c.actif === undefined) c.actif = String(l.Actif).trim() !== "0";
        // réseau d'appartenance : décide notamment de l'accès aux précommandes
        c.reseau = c.reseau || (l.CodeAnalytique?.trim() || null);
        if (avecRemise && c.remise === undefined) c.remise = pourcentFr(l.Remise);
        parCompte.set(l.CompteClient, c);
      }
      return [{ table: "societes", rows: [...parCompte.values()]
        .map(c => ({ ...c, nom: c.nom || c.compte })) }];
    }
  }
  return [];
}

// « 10,00 » (décimale française) en pourcentage utilisable. Hors bornes ou illisible : 0.
function pourcentFr(v) {
  const n = parseFloat(String(v ?? "").replace(",", ".").trim());
  return Number.isFinite(n) && n > 0 && n < 100 ? Math.round(n * 100) / 100 : 0;
}

/* Création des comptes en masse. Chaque ligne est traitée séparément : une adresse
   déjà prise ou un magasin inconnu n'interrompt pas le reste, et le compte rendu dit
   ce qui est passé. Le mot de passe vient du fichier ; à défaut le serveur en génère un. */
async function executerComptes(analyse, surProgres) {
  const lignes = analyse.lignes.filter(l => (l["E-mail (identifiant)"] || "").includes("@"));
  if (!lignes.length) throw new Error("aucune adresse e-mail exploitable dans ce fichier");

  const resultats = [];
  let faits = 0;
  for (const l of lignes) {
    const email = (l["E-mail (identifiant)"] || "").trim().toLowerCase();
    const codes = (l["Codes Fastmag"] || "").split(",").map(x => x.trim()).filter(Boolean);
    const role = (l["Rôle"] || "responsable").trim() || "responsable";
    try {
      if (!codes.length) throw new Error("aucun magasin");
      const r = await apiFonction("creer_utilisateur", {
        email, nom: (l["Magasins"] || "").slice(0, 60) || null, role,
        mot_de_passe: (l["Mot de passe"] || "").trim() || undefined,
        comptes_societes: codes,
      });
      resultats.push({ email, statut: "créé", magasins: codes.join(" "),
                       mot_de_passe: (l["Mot de passe"] || "").trim() || r.mot_de_passe || "" });
    } catch (e) {
      const m = String(e?.donnees?.erreur || e?.message || e);
      resultats.push({ email, statut: /already|exist|registered/i.test(m) ? "déjà existant" : "échec",
                       magasins: codes.join(" "), detail: m.slice(0, 120) });
    }
    surProgres(`comptes : ${++faits}/${lignes.length}…`);
  }
  analyse.resultatsComptes = resultats;
  const crees = resultats.filter(r => r.statut === "créé").length;
  await apiFonction("journal", { entree: {
    fichier: analyse.fichier, modele: analyse.modele, empreinte: analyse.empreinte,
    lignes_lues: lignes.length, crees, maj: 0, inchanges: 0,
    quarantaine: resultats.length - crees, statut: "OK" } });
  return crees;
}

/* Les exports Fastmag (ventes, stock boutiques, objectifs) peuvent couvrir tout le réseau, franchises
   comprises : on ne garde que les magasins déclarés dans le dashboard (table magasins), sinon les calculs
   « réseau » (ROS, retards, remises) changent sans qu'on l'ait décidé. Ajouter un magasin = l'ajouter à la table. */
/* Détail des ventes ligne à ligne (même export que ventes_web_fastmag) : numéro de vente, heure, vendeur,
   remise — pour le suivi des remises. Les colonnes CLIENT_* et l'identifiant client ne sont jamais lus.
   Mêmes filtres que l'agrégat : VENTE et AVOIR, ni frais de port, ni familles « ~ ». */
function lignesDetailVentes(L) {
  const nombre = v => { const n = parseFloat(String(v ?? "").replace(/\s/g, "").replace(",", ".")); return Number.isFinite(n) ? n : null; };
  const morceaux = L.map(l => (l.VENTE_date || "").trim().split("/")).filter(p => p.length === 3);
  const americain = morceaux.some(p => +p[1] > 12) ? true : morceaux.some(p => +p[0] > 12) ? false : true;
  const rows = [];
  for (const l of L) {
    const nature = (l.VENTE_nature || "").trim().toUpperCase();
    if (nature !== "VENTE" && nature !== "AVOIR") continue;
    const reference = (l.LIGNE_BarCode || "").trim();
    if (!reference || reference === "FP" || reference === "SHIPPING" || (l.LIGNE_Famille || "").trim().startsWith("~")) continue;
    const p = (l.VENTE_date || "").trim().split("/");
    if (p.length !== 3 || p[2].length !== 4) continue;
    const [mois, jourDuMois] = americain ? [p[0], p[1]] : [p[1], p[0]];
    const magasin = (l.LIGNE_CodeMag || l.VENTE_codemag || "").trim().toUpperCase();
    const ligne_id = parseInt(l.LIGNE_ligne, 10), vente = parseInt(l.VENTE_vente || l.LIGNE_vente, 10);
    if (!magasin || !Number.isFinite(ligne_id) || !Number.isFinite(vente)) continue;
    const heure = (l.VENTE_heure || "").trim();
    rows.push({ ligne_id, vente, magasin,
      jour: `${p[2]}-${String(mois).padStart(2, "0")}-${String(jourDuMois).padStart(2, "0")}`,
      heure: /^\d{1,2}:\d{2}(:\d{2})?$/.test(heure) ? heure : "", nature,
      vendeur: (l.VENTE_Vendeur || "").trim(), reference, taille: (l.LIGNE_Taille || "").trim(),
      designation: (l.LIGNE_Designation || "").trim(), famille: (l.LIGNE_Famille || "").trim(),
      rayon: (l.LIGNE_Rayon || "").trim(), saison: (l.LIGNE_Saison || "").trim(),
      quantite: Math.trunc(nombre(l.LIGNE_Quantite) || 0), prix_fiche: nombre(l.LIGNE_PrixVente), prix: nombre(l.LIGNE_Prix),
      remise_pct: nombre(l.LIGNE_Remise), total_ttc: nombre(l.LIGNE_Total) || 0, prix_achat: nombre(l.LIGNE_PrixAchat),
      motif: (l.LIGNE_Motif || "").trim() });
  }
  return rows;
}
async function executerVentesLignes(analyse, surProgres) {
  const rows = garderMagasinsConnus(lignesDetailVentes(analyse.lignes), await magasinsConnus(), () => {});
  if (!rows.length) return 0;
  const jours = rows.map(r => r.jour).sort(), magasins = [...new Set(rows.map(r => r.magasin))];
  let total = 0;
  for (let i = 0; i < rows.length; i += 2000) {
    await api("/rest/v1/rpc/ventes_lignes_lot", { corps: { p_rows: rows.slice(i, i + 2000), p_premier: i === 0,
      p_du: jours[0], p_au: jours[jours.length - 1], p_magasins: magasins } });
    total = Math.min(i + 2000, rows.length);
    surProgres(`détail des ventes (remises) : ${total}/${rows.length} lignes…`);
  }
  return total;
}

async function magasinsConnus() {
  const liste = await api("/rest/v1/magasins?select=code");
  const codes = new Set((liste || []).map(m => String(m.code || "").trim().toUpperCase()).filter(Boolean));
  if (!codes.size) throw new Error("liste des magasins illisible : import arrêté pour ne rien perdre");
  return codes;
}
function garderMagasinsConnus(rows, codes, surProgres) {
  const autres = new Set(), gardees = rows.filter(r => {
    const m = String(r.magasin || "").trim().toUpperCase();
    if (codes.has(m)) return true; autres.add(m); return false; });
  if (autres.size) surProgres(`${rows.length - gardees.length} lignes de ${autres.size} magasins hors dashboard ignorées (${[...autres].sort().slice(0, 8).join(", ")}${autres.size > 8 ? "…" : ""})`);
  return gardees;
}

async function executerImport(analyse, surProgres) {
  // Le stock B2B passe par ses propres fonctions : il ne doit toucher que ses lignes
  // (le stock Duhamel reste en base pour le merch) et il solde les commandes en attente.
  if (analyse.modele === "stock_b2b") return executerStockB2B(analyse, surProgres);
  if (analyse.modele === "stock_fastmag") return executerStockFastmag(analyse, surProgres);
  if (analyse.modele === "stock_magasins") return executerStockMagasins(analyse, surProgres);
  if (analyse.modele === "stock_transit") return executerStockTransit(analyse, surProgres);
  if (analyse.modele === "receptions_wms") return executerReceptionsWms(analyse, surProgres);
  if (analyse.modele === "stock_preparation") return executerStockPreparation(analyse, surProgres);
  if (analyse.modele === "objectifs") return executerObjectifs(analyse, surProgres);
  if (analyse.modele === "stock_web_egonet") return executerStockWebEgonet(analyse, surProgres);
  if (analyse.modele === "comptes") return executerComptes(analyse, surProgres);
  if (analyse.modele === "reassort_hebdo") return executerReassortHebdo(analyse, surProgres);
  if (analyse.modele === "reassort_web") return executerReassortHebdo(analyse, surProgres);
  if (analyse.modele === "propal_rea") return executerPropal(analyse, surProgres);

  const plans = mapperVersTables(analyse);
  if (analyse.modele === "ventes" || analyse.modele === "ventes_web_fastmag") {
    const codes = await magasinsConnus();
    for (const plan of plans) if (plan.table === "ventes") plan.rows = garderMagasinsConnus(plan.rows, codes, surProgres);
  }
  let total = 0;
  for (const plan of plans) {
    if (plan.vider) {
      surProgres(plan.magasin ? `vidage du stock ${plan.magasin}…` : "vidage de la table stocks…");
      await apiFonction("vider", { table: "stocks", magasin: plan.magasin || null });
    }
    for (let i = 0; i < plan.rows.length; i += 3000) {
      const lot = plan.rows.slice(i, i + 3000);
      await apiFonction("upsert", { table: plan.table, rows: lot });
      total += lot.length;
      surProgres(`${plan.table} : ${total}/${plan.rows.length} lignes…`);
    }
    if (plan.activer) {
      surProgres("recalcul des produits actifs…");
      try { await apiFonction("activer", {}); }
      catch (e) {
        // le recalcul peut dépasser le délai de l'API sur un gros volume : on retente une fois
        surProgres("recalcul long, nouvel essai…");
        await new Promise(r => setTimeout(r, 4000));
        try { await apiFonction("activer", {}); }
        catch (e2) { surProgres("⚠ stock importé, mais recalcul des actifs à relancer (réessayez dans 2 min via un nouvel import ou signalez-le)"); }
      }
    }
  }
  if (analyse.modele === "ventes_web_fastmag") await executerVentesLignes(analyse, surProgres);
  await apiFonction("journal", { entree: {
    fichier: analyse.fichier, modele: analyse.modele, empreinte: analyse.empreinte,
    lignes_lues: analyse.lues, crees: total, maj: 0, inchanges: 0,
    quarantaine: analyse.quarantaine.length, statut: "OK" } });
  return total;
}

// État de stock Fastmag : on garde toutes les lignes (un 0 est une information), le
// premier lot remplace l'état précédent. Les tailles arrivent avec des espaces devant.
/* Stock web (EGONet) : les lignes sont des codes-barres × emplacements, on additionne
   la quantité disponible par code-barres. La RPC retrouve la référence et la taille par
   le gencod de la fiche Fastmag et remplace le stock WEB. */
/* Réassort de la semaine → reassorts_hebdo (onglet Réassort du dashboard). */
function lignesReassortHebdo(L) {
  const nb = v => { const x = parseFloat(String(v ?? "").replace(/\s/g, "").replace(",", ".")); return Number.isFinite(x) ? x : null; };
  return L.map(l => ({
    magasin: (l["Boutique"] || "").trim().toUpperCase(), reference: (l["Barcode"] || "").trim(), taille: (l["Taille"] || "").trim(),
    quantite: Math.round(nb(l["Qté proposée"]) || 0), priorite: l["Priorité"] || null, commentaire: l["Commentaire"] || null,
    stock_boutique: nb(l["Stock boutique"]), stock_central: nb(l["Stock CENTRAL"]), ventes_35j: nb(l["Ventes 35j"]),
    couverture_j: nb(l["Couverture (j)"]), ventes_reseau_35j: nb(l["Ventes réseau 35j"]),
    tailles_boutique: l["Tailles en stock boutique"] || null, designation: l["Désignation"] || null, marque: l["Marque"] || null,
    sous_famille: l["Sous-famille"] || null, saison: l["Saison"] || null,
    ...colonnesRegleRea(l, nb),
  })).filter(r => r.magasin && r.reference && r.quantite > 0);
}
// colonnes du calcul (classeurs depuis le 14/12/2026) : besoin avant plafonnement, cible, règle appliquée…
function colonnesRegleRea(l, nb) {
  return { besoin: nb(l["Besoin théorique"]), cible: nb(l["Cible stock (pcs)"]), vitesse: nb(l["Vitesse retenue (/j)"]),
           couverture_visee: nb(l["Couverture visée (j)"]), reduit: l["Réduit faute de stock"] || null, regle: l["Règle appliquée"] || null };
}
// semaine du réassort : date du nom de fichier (reassort_20261214 ou 14122026), sinon le lundi courant
function semaineReassort(nomFichier) {
  const m = String(nomFichier || "").match(/(20\d{2})(\d{2})(\d{2})|(\d{2})(\d{2})(20\d{2})/);
  if (m) return m[1] ? `${m[1]}-${m[2]}-${m[3]}` : `${m[6]}-${m[5]}-${m[4]}`;
  const d = new Date(); d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}
// Réassort depuis le web : la priorité est écrite « P1 », « P2 »… ; une P1 sans stock est une rupture.
// Les ventes couvrent la période de l'intitulé (« Ventes mag 01→13/12 »).
function lignesReassortWeb(L, entete) {
  const nb = v => { const x = parseFloat(String(v ?? "").replace(/\s/g, "").replace(",", ".")); return Number.isFinite(x) ? x : null; };
  const colVentes = (entete || []).find(c => /^Ventes mag/i.test(c)) || "";
  const per = colVentes.match(/(\d{1,2})(?:\/(\d{1,2}))?\s*→\s*(\d{1,2})\/(\d{1,2})/);
  let jours = null;
  if (per) {
    const an = new Date().getFullYear();
    const a = new Date(an, Number(per[2] || per[4]) - 1, Number(per[1])), b = new Date(an, Number(per[4]) - 1, Number(per[3]));
    if (a > b) a.setFullYear(an - 1);
    jours = Math.round((b - a) / 864e5) + 1;
  }
  const rows = L.map(l => {
    const stock = nb(l["Stock boutique (+ BL en cours + transit)"] ?? l["Stock mag (+ en cours)"]), ventes = nb(l[colVentes]);
    const brut = String(l["Priorité"] || "").trim(), p = brut.toUpperCase();
    // ancien format : « P1 », « P2 »… ; nouveau : « P1 - Rupture », « Complément taille cœur »… (gardé tel quel)
    const priorite = p === "P1" ? (stock != null && stock <= 0 ? "P1 - Rupture" : "P1 - <7 jours")
      : p === "P2" ? "P2 - <14 jours" : p === "P3" ? "P3 - Best-seller" : p === "P4" ? "P4 - Opportunité" : brut || null;
    return {
      magasin: (l["Magasin"] || "").trim().toUpperCase(), reference: (l["Référence"] || "").trim(), taille: (l["Taille"] || "").trim(),
      quantite: Math.round(nb(l["Qté depuis WEB"]) || 0), priorite, commentaire: "Pris sur le stock web",
      stock_boutique: stock, stock_central: nb(l["Stock web"]), ventes_35j: ventes,
      couverture_j: jours && ventes > 0 && stock != null ? Math.round(stock / (ventes / jours) * 10) / 10 : null,
      ventes_reseau_35j: null, tailles_boutique: l["Tailles en stock boutique"] || null, designation: l["Désignation"] || null,
      marque: null, sous_famille: null, saison: null,
      ...colonnesRegleRea(l, nb),
    };
  }).filter(r => r.magasin && r.reference && r.quantite > 0);
  return { rows, jours };
}

async function executerReassortHebdo(analyse, surProgres) {
  const web = analyse.modele === "reassort_web";
  const lu = web ? lignesReassortWeb(analyse.lignes, analyse.entete) : null;
  const rows = web ? lu.rows : lignesReassortHebdo(analyse.lignes);
  const joursVentes = web ? lu.jours : (analyse.joursVentes || 35);
  if (!rows.length) throw new Error("aucune quantité proposée dans ce fichier");
  const semaine = semaineReassort(analyse.fichier);
  let bilan = null;
  for (let i = 0; i < rows.length; i += 1000) {
    bilan = await api("/rest/v1/rpc/rea_hebdo_charger", { corps: { p_semaine: semaine, p_rows: rows.slice(i, i + 1000),
      p_premier: i === 0, p_source: analyse.fichier, p_origine: web ? "WEB" : "CENTRAL", p_ventes_jours: joursVentes } });
    surProgres(`réassort du ${semaine.split("-").reverse().join("/")} : ${Math.min(i + 1000, rows.length)}/${rows.length} lignes…`);
  }
  await apiFonction("journal", { entree: {
    fichier: `${analyse.fichier} (semaine du ${semaine.split("-").reverse().join("/")})`, modele: analyse.modele, empreinte: analyse.empreinte,
    lignes_lues: analyse.lues, crees: Number(bilan?.total_semaine) || rows.length, maj: 0, inchanges: 0,
    quarantaine: 0, statut: "OK" } });
  return Number(bilan?.total_semaine) || rows.length;
}

// Propal : une ligne par magasin, référence et pointure (ou taille), avec la source (CENTRAL / WEB)
function lignesPropal(L) {
  const nb = v => { const x = parseFloat(String(v ?? "").replace(/\s/g, "").replace(",", ".")); return Number.isFinite(x) ? x : null; };
  const col = (l, ...noms) => { for (const n of noms) if (l[n] != null && String(l[n]).trim() !== "") return String(l[n]).trim(); return ""; };
  return L.map(l => ({
    magasin: col(l, "Magasin").toUpperCase(), client: col(l, "Client").replace(/\.0$/, ""), reference: col(l, "Référence"),
    taille: col(l, "Pointure", "Taille"), quantite: Math.round(nb(l["Qté"]) || 0), source: col(l, "Source").toUpperCase(),
    designation: col(l, "Désignation") || null, couleur: col(l, "Couleur") || null, marque: col(l, "Marque") || null,
    sous_famille: col(l, "Sous-famille") || null, saison: col(l, "Saison") || null,
    ventes_succ: nb(l[Object.keys(l).find(k => /^Ventes succ/i.test(k))]), ventes_web: nb(l[Object.keys(l).find(k => /^Ventes web/i.test(k))]),
    nb_succ_vendeuses: Math.round(nb(l[Object.keys(l).find(k => /^Nb succ/i.test(k))]) || 0) || null,
    prix_gros: nb(l["Prix gros"]), motif: col(l, "Motif", "Pourquoi") || null,
  })).filter(r => r.magasin && r.reference && r.quantite > 0);
}
async function executerPropal(analyse, surProgres) {
  const rows = lignesPropal(analyse.lignes);
  if (!rows.length) throw new Error("aucune quantité dans cette propal");
  const semaine = semaineReassort(analyse.fichier);
  const campagne = String(analyse.fichier || "propal").replace(/\s*→.*$/, "").replace(/\.(xlsx|csv|txt)$/i, "");
  let bilan = null;
  for (let i = 0; i < rows.length; i += 1000) {
    bilan = await api("/rest/v1/rpc/propal_charger", { corps: { p_semaine: semaine, p_campagne: campagne,
      p_rows: rows.slice(i, i + 1000), p_premier: i === 0 } });
    surProgres(`propal ${campagne} : ${Math.min(i + 1000, rows.length)}/${rows.length} lignes…`);
  }
  await apiFonction("journal", { entree: {
    fichier: `${analyse.fichier} (propal ${campagne})`, modele: analyse.modele, empreinte: analyse.empreinte,
    lignes_lues: analyse.lues, crees: Number(bilan?.total) || rows.length, maj: 0, inchanges: 0, quarantaine: 0, statut: "OK" } });
  return Number(bilan?.total) || rows.length;
}

async function executerStockWebEgonet(analyse, surProgres) {
  const nombre = v => parseFloat(String(v ?? "0").replace(/\s/g, "").replace(",", ".")) || 0;
  const parEan = new Map();
  for (const l of analyse.lignes) {
    const ean = (l["Référence"] || "").trim();
    if (!ean) continue;
    parEan.set(ean, (parEan.get(ean) || 0) + nombre(l["Quantité disponible"] ?? l["Qté disponible"]));
  }
  const rows = [...parEan.entries()].filter(([, q]) => q > 0).map(([ean, quantite]) => ({ ean, quantite: Math.round(quantite) }));
  if (!rows.length) throw new Error("aucune quantité disponible dans ce fichier");
  let total = 0, inconnus = 0, piecesInconnues = 0, bilan = null;
  for (let i = 0; i < rows.length; i += 2000) {
    const lot = rows.slice(i, i + 2000);
    bilan = await api("/rest/v1/rpc/stock_web_egonet_lot", { corps: { p_rows: lot, p_premier: i === 0 } });
    total += lot.length; inconnus += Number(bilan?.inconnus) || 0; piecesInconnues += Number(bilan?.pieces_inconnues) || 0;
    surProgres(`stock web : ${total}/${rows.length} codes-barres…`);
  }
  if (inconnus) surProgres(`${inconnus} codes-barres sans fiche Fastmag (${piecesInconnues} pièces) ignorés`);
  await plafonnerStockVendable(["WEB"], surProgres);
  await apiFonction("journal", { entree: {
    fichier: `${analyse.fichier} (stock web)`, modele: "stock_web_egonet", empreinte: analyse.empreinte,
    lignes_lues: analyse.lues, crees: Number(bilan?.total_web) || total, maj: 0, inchanges: 0,
    quarantaine: inconnus, statut: "OK" } });
  return Number(bilan?.pieces_web) || total;
}

/* Objectifs journaliers : chaque jour présent dans le fichier est remplacé pour les
   magasins du fichier. Redéposer une période qui chevauche la précédente ne double donc
   rien et corrige les objectifs revus après coup. */
async function executerObjectifs(analyse, surProgres) {
  const nombre = v => { const n = parseFloat(String(v ?? "").replace(/\s/g, "").replace(",", ".")); return Number.isFinite(n) ? n : null; };
  const entier = v => { const n = nombre(v); return n === null ? null : Math.round(n); };
  const parCle = new Map();
  for (const l of analyse.lignes) {
    const magasin = (l.Code_Origine || "").trim().toUpperCase();
    const jour = dateISO(l["Jours dans Date"]);
    if (!magasin || !jour) continue;
    const e = { magasin, jour, objectif: nombre(l["Total ObjectifJ"]), pieces: entier(l["Total QteVenteRetail"]),
                tickets: entier(l["Nombre de ticket"]), tickets_n1: entier(l["Nombre de ticket n-1"]) };
    // une ligne entièrement vide (magasin fermé ce jour-là) n'apporte rien
    if (e.objectif === null && e.pieces === null && e.tickets === null && e.tickets_n1 === null) continue;
    parCle.set(`${magasin}|${jour}`, e);
  }
  const rows = garderMagasinsConnus([...parCle.values()], await magasinsConnus(), surProgres);
  if (!rows.length) throw new Error("aucun objectif exploitable dans ce fichier");
  const jours = [...new Set(rows.map(r => r.jour))].sort();
  const magasins = [...new Set(rows.map(r => r.magasin))];
  surProgres(`remplacement du ${jours[0]} au ${jours[jours.length - 1]} pour ${magasins.length} magasins…`);
  const liste = t => "(" + t.map(x => `"${x}"`).join(",") + ")";
  for (let i = 0; i < jours.length; i += 40) {
    await api(`/rest/v1/objectifs_magasins?jour=in.${liste(jours.slice(i, i + 40))}&magasin=in.${encodeURIComponent(liste(magasins))}`,
              { methode: "DELETE" });
  }
  let total = 0;
  for (let i = 0; i < rows.length; i += 2000) {
    const lot = rows.slice(i, i + 2000);
    await api("/rest/v1/objectifs_magasins", { corps: lot });
    total += lot.length;
    surProgres(`objectifs : ${total}/${rows.length} lignes…`);
  }
  await apiFonction("journal", { entree: {
    fichier: `${analyse.fichier} (${jours[0]} → ${jours[jours.length - 1]})`, modele: "objectifs", empreinte: analyse.empreinte,
    lignes_lues: analyse.lues, crees: total, maj: 0, inchanges: 0,
    quarantaine: analyse.quarantaine.length, statut: "OK" } });
  return total;
}

/* Stock des boutiques : une photo complète, donc on vide puis on réécrit. CENTRAL et
   WEB sont ignorés (ils viennent de l'état de stock Fastmag) et un stock nul ou négatif
   n'a rien à faire dans une photo de stock. */
/* Une ligne par magasin, référence, taille et BL. On ne garde que ce qui n'est pas encore reçu. */
function lignesTransit(L) {
  const parCle = new Map();
  for (const l of L) {
    const magasin = (l.CodeMag || "").trim().toUpperCase();
    const reference = (l.BarCode || "").trim();
    const q = parseInt(parseFloat(String(l.Qte ?? "0").replace(",", ".")), 10) || 0;
    const recu = parseFloat(String(l.Recu ?? "0").replace(",", ".")) || 0;
    if (!magasin || !reference || q <= 0 || recu > 0) continue;
    const taille = (l.Taille || "").trim();
    // le même écran Fastmag sort aussi les réceptions fournisseur du central : seul un BL
    // (« -> NEGOCE - BL000… ») est un envoi vers un magasin
    const bl = ((l.Origine || "").match(/BL\d+/) || [""])[0];
    if (!bl) continue;
    const j = (l.Date || "").trim();
    const cle = `${magasin}|${reference}|${taille}|${bl}`;
    const e = parCle.get(cle) || { statut: "transit", magasin, reference, taille, bl, quantite: 0,
      expedie_le: j.length === 10 ? `${j.slice(6, 10)}-${j.slice(3, 5)}-${j.slice(0, 2)}` : null };
    e.quantite += q;
    parCle.set(cle, e);
  }
  return [...parCle.values()];
}

/* BL de réservation non soldés. codeParClient (n° client Fastmag → code magasin) manque en simulation :
   on garde alors le n° client à la place du code. */
function lignesPreparation(L, codeParClient) {
  const parCle = new Map();
  for (const l of L) {
    if ((l.nature || "").trim() !== "BL" || !/r[ée]servation/i.test(l.TypeBL || "") || String(l.Soldee || "0").trim() === "1") continue;
    const client = String(l.CLIENT || "").trim();
    const magasin = codeParClient ? codeParClient.get(client) : client;
    const reference = (l.barcode || "").trim();
    const q = parseInt(parseFloat(String(l.quantite ?? "0").replace(",", ".")), 10) || 0;
    if (!magasin || !reference || q <= 0) continue;
    const taille = (l.taille || "").trim(), bl = (l.Piece || "").trim(), j = (l.Date || "").trim();
    const cle = `${magasin}|${reference}|${taille}|${bl}`;
    const e = parCle.get(cle) || { statut: "preparation", magasin, reference, taille, bl, quantite: 0,
      type_bl: (l.TypeBL || "").trim(),
      expedie_le: j.length === 10 ? `${j.slice(6, 10)}-${j.slice(3, 5)}-${j.slice(0, 2)}` : null };
    e.quantite += q;
    parCle.set(cle, e);
  }
  return [...parCle.values()];
}

async function executerStockPreparation(analyse, surProgres) {
  const magasins = await api("/rest/v1/magasins?select=code,id_fastmag&id_fastmag=not.is.null");
  const codeParClient = new Map((magasins || []).map(m => [String(m.id_fastmag), m.code]));
  const toutes = lignesPreparation(analyse.lignes, null);
  const rows = lignesPreparation(analyse.lignes, codeParClient);
  if (!toutes.length) throw new Error("aucun BL de réservation dans ce fichier");
  const pieces = l => l.reduce((s, r) => s + r.quantite, 0);
  // seuls les types de BL présents dans CE fichier sont remplacés (le 15/10, l'export « non facturable »
  // déposé juste après l'export « Réservation » l'avait effacé) ; les lignes d'avant ce découpage (type vide) aussi
  const types = [...new Set(toutes.map(r => r.type_bl))];
  surProgres(`remplacement des BL « ${types.join(" », « ")} »… (${pieces(toutes) - pieces(rows)} pièces pour des clients hors dashboard ignorées)`);
  // Effacement et écriture dans la même transaction, côté serveur : un BL qui a changé de type dans Fastmag
  // (« non facturable » → « Réservation ») est remplacé lui aussi, et un échec n'efface plus rien.
  const bilan = await api("/rest/v1/rpc/stock_preparation_remplacer", { corps: { p_rows: rows, p_types: types } });
  const total = Number(bilan?.ecrites) || rows.length;
  surProgres(`en préparation : ${total} lignes écrites`);
  await apiFonction("journal", { entree: {
    fichier: analyse.fichier, modele: "stock_preparation", empreinte: analyse.empreinte,
    lignes_lues: analyse.lues, crees: total, maj: 0, inchanges: 0,
    quarantaine: analyse.quarantaine.length, statut: "OK" } });
  return total;
}

async function executerStockTransit(analyse, surProgres) {
  const rows = lignesTransit(analyse.lignes);
  if (!rows.length) throw new Error("aucun BL en attente de réception dans ce fichier : c'est sans doute l'export des réceptions fournisseur du central, pas celui des envois vers les magasins");
  surProgres("remplacement de la photo précédente…");
  await api("/rest/v1/stock_transit?statut=eq.transit", { methode: "DELETE" });
  let total = 0;
  for (let i = 0; i < rows.length; i += 2000) {
    const lot = rows.slice(i, i + 2000);
    await api("/rest/v1/stock_transit", { corps: lot });
    total += lot.length;
    surProgres(`stock en transit : ${total}/${rows.length} lignes…`);
  }
  await apiFonction("journal", { entree: {
    fichier: analyse.fichier, modele: "stock_transit", empreinte: analyse.empreinte,
    lignes_lues: analyse.lues, crees: total, maj: 0, inchanges: 0,
    quarantaine: analyse.quarantaine.length, statut: "OK" } });
  return total;
}

/* Export WMS des réceptions : une ligne par commande d'achat, article et taille.
   « Article commandé » est l'EAN, CA2 la référence Fastmag, CA3 la marque, CA1 « couleur taille ». */
function lignesReceptions(L) {
  const nombre = v => parseInt(parseFloat(String(v ?? "0").replace(/\s/g, "").replace(",", ".")), 10) || 0;
  const jour = v => { const m = String(v || "").match(/^(\d{2})\/(\d{2})\/(\d{4})/); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };
  const parCle = new Map();
  for (const l of L) {
    const numero = (l["N° de réception"] || l["Numéro de réception"] || "").trim();
    const reference = (l.CA2 || "").trim();
    if (!numero || !reference) continue;
    const ca1 = (l.CA1 || "").trim();
    const taille = ca1.includes(" ") ? ca1.slice(ca1.lastIndexOf(" ") + 1) : "";
    const cle = `${numero}|${reference}|${taille}`;
    const e = parCle.get(cle) || { numero, reference, taille, fournisseur: (l["Nom tiers"] || "").trim(),
      marque: (l.CA3 || l["Nom tiers"] || "").trim().toUpperCase(), ean: (l["Article commandé"] || "").trim(),
      libelle: (l["Description article"] || "").trim(), quantite_commandee: 0, quantite_recue: 0,
      date_prevue: jour(l["Date prévue"]), cree_le: jour(l["Date de création"]), recu_le: null,
      soldee: ["O", "OUI", "Y", "YES"].includes(String(l["Soldé"] || "").trim().toUpperCase()) };   // le WMS écrit Y / N
    e.quantite_commandee += nombre(l["Qté commandée"]);
    e.quantite_recue += nombre(l["Qté réceptionnée"]);
    e.recu_le = e.recu_le || jour(l["Date de réception"]);
    parCle.set(cle, e);
  }
  return [...parCle.values()];
}

async function executerReceptionsWms(analyse, surProgres) {
  const rows = lignesReceptions(analyse.lignes);
  if (!rows.length) throw new Error("aucune réception exploitable dans ce fichier (référence CA2 et numéro de réception attendus)");
  let total = 0, bilan = null;
  for (let i = 0; i < rows.length; i += 2000) {
    const lot = rows.slice(i, i + 2000);
    bilan = await api("/rest/v1/rpc/receptions_wms_lot", { corps: { p_rows: lot, p_premier: i === 0 } });
    total += lot.length;
    surProgres(`réceptions attendues : ${total}/${rows.length} lignes…`);
  }
  await apiFonction("journal", { entree: {
    fichier: analyse.fichier, modele: "receptions_wms", empreinte: analyse.empreinte,
    lignes_lues: analyse.lues, crees: Number(bilan?.total) || total, maj: 0, inchanges: 0,
    quarantaine: analyse.quarantaine.length, statut: "OK" } });
  return Number(bilan?.total) || total;
}

async function executerStockMagasins(analyse, surProgres) {
  const parCle = new Map();
  let ignorees = 0;
  for (const l of analyse.lignes) {
    const magasin = (l.Code_Origine || "").trim().toUpperCase();
    const reference = (l["BarCode V2"] || "").trim();
    const quantite = parseInt(parseFloat(String(l["Total Stock"] ?? "0").replace(",", ".")), 10) || 0;
    if (!magasin || !reference) continue;
    if (magasin === "CENTRAL" || magasin === "WEB") { ignorees++; continue; }
    const taille = (l.Taille || "").trim();
    const pa = parseFloat(String(l.PrixAchat ?? "").replace(/\s/g, "").replace(",", ".")) || 0;
    const cle = `${magasin}|${reference}|${taille}`;
    const e = parCle.get(cle) || { magasin, reference, taille, quantite: 0, valeur: 0 };
    e.quantite += quantite;
    e.valeur += quantite * pa;      // le même article peut arriver à deux prix d'achat
    parCle.set(cle, e);
  }
  // le fichier porte plusieurs lignes par taille (prix d'achat différents) et des
  // quantités négatives : on somme d'abord, on ne garde que ce qui reste en rayon
  const connus = await magasinsConnus();
  const rows = garderMagasinsConnus([...parCle.values()].filter(r => r.quantite > 0).map(({ valeur, ...r }) => ({
    ...r, prix_achat: valeur > 0 ? Math.round(100 * valeur / r.quantite) / 100 : null })), connus, surProgres);
  // magasins du fichier (même ceux dont tout le stock est à zéro) : eux seuls sont remplacés
  let magasinsFichier = [...new Set([...parCle.values()].map(r => r.magasin))].filter(m => connus.has(m)).sort();
  if (!rows.length) throw new Error("aucune ligne de stock boutique exploitable (CENTRAL et WEB sont ignorés)");
  // stocks négatifs (page « Stock magasins ») : seul ce fichier les porte, pour tous ses magasins ; sans effet sur le stock
  try {
    const neg = [...parCle.values()].filter(r => r.quantite < 0 && connus.has(r.magasin)).map(({ magasin, reference, taille, quantite }) => ({ magasin, reference, taille, quantite }));
    const n = await api("/rest/v1/rpc/stock_negatifs_deposer", { corps: { p_magasins: magasinsFichier, p_rows: neg } });
    surProgres(`${n} stocks négatifs relevés (page Stock magasins)`);
  } catch (e) { surProgres("stocks négatifs non relevés : " + (e.donnees?.message || e.message || e)); }
  /* Une seule source par magasin (demande d'Anthony du 02/12) : les magasins tenus à jour chaque matin par la relève
     automatique du fichier de 7h (Stock_Theorique-tout_mag, SFTP) ne sont plus remplacés par ce dépôt manuel. Il ne
     sert plus qu'aux magasins que la relève ne couvre pas, ou à tous si elle est en panne depuis plus de 3 jours. */
  const auto = new Set(await api("/rest/v1/rpc/stock_magasins_auto", { corps: {} }).catch(() => []) || []);
  const dejaAuto = magasinsFichier.filter(m => auto.has(m));
  if (dejaAuto.length) {
    magasinsFichier = magasinsFichier.filter(m => !auto.has(m));
    for (let i = rows.length - 1; i >= 0; i--) if (auto.has(rows[i].magasin)) rows.splice(i, 1);
    surProgres(`${dejaAuto.length} magasins déjà mis à jour par la relève automatique de 7h : laissés tels quels`);
    if (!magasinsFichier.length) {
      await apiFonction("journal", { entree: {
        fichier: analyse.fichier, modele: "stock_magasins", empreinte: analyse.empreinte,
        lignes_lues: analyse.lues, crees: 0, maj: 0, inchanges: 0,
        quarantaine: analyse.quarantaine.length, statut: "OK" } });
      surProgres("stock boutiques : rien à importer, tous les magasins du fichier sont tenus à jour par la relève automatique de 7h");
      return 0;
    }
  }
  surProgres(`remplacement du stock de ${magasinsFichier.length} magasins… (${ignorees} ligne${ignorees > 1 ? "s" : ""} CENTRAL/WEB ignorée${ignorees > 1 ? "s" : ""})`);
  // Seuls les magasins présents dans le fichier sont remplacés : l'export quotidien ne couvre pas tout le
  // réseau, et il effaçait le stock des franchises chargé par l'export complet (24/11/2026).
  // écriture directe : la table n'est ouverte en écriture qu'aux comptes qui importent (peut_importer)
  const listeMag = "(" + magasinsFichier.map(m => `"${m}"`).join(",") + ")";
  await api(`/rest/v1/stock_magasins?magasin=in.${encodeURIComponent(listeMag)}`, { methode: "DELETE" });
  let total = 0;
  for (let i = 0; i < rows.length; i += 2000) {
    const lot = rows.slice(i, i + 2000);
    await api("/rest/v1/stock_magasins", { corps: lot });
    total += lot.length;
    surProgres(`stock boutiques : ${total}/${rows.length} lignes…`);
  }
  await apiFonction("journal", { entree: {
    fichier: analyse.fichier, modele: "stock_magasins", empreinte: analyse.empreinte,
    lignes_lues: analyse.lues, crees: total, maj: 0, inchanges: 0,
    quarantaine: analyse.quarantaine.length, statut: "OK" } });
  return total;
}

/* Le stock théorique (état Fastmag / WMS) sert de PLAFOND au stock vendable du
   catalogue : si le théorique descend à 10 alors que la mise B2B affichait 12, le
   vendable redescend à 10 — jamais l'inverse (la mise reste le maximum). Les lignes
   vendables absentes du théorique passent à zéro, sauf si le fichier semble partiel. */
async function plafonnerStockVendable(magasins, surProgres) {
  const vendables = [...new Set(magasins.map(m => (m || "").toUpperCase()))]
    .filter(m => m === "CENTRAL" || m === "WEB");
  if (!vendables.length) return;
  surProgres("plafonnement du stock vendable sur l'état théorique…");
  let retour = null;
  try {
    retour = await api("/rest/v1/rpc/plafonner_stock_vendable", { corps: { p_magasins: vendables } });
  } catch (e) {
    surProgres("⚠ plafonnement du stock vendable impossible : " + (e.message || e));
    return;
  }
  for (const m of retour?.magasins || []) {
    const touchees = (m.reduites || 0) + (m.a_zero || 0);
    surProgres(touchees
      ? `✓ stock vendable ${m.magasin} plafonné : ${touchees} ligne(s) abaissée(s) dont ${m.a_zero} à zéro · ${m.pieces_retirees} pièce(s) retirée(s)`
      : `✓ stock vendable ${m.magasin} : déjà sous le théorique, rien à abaisser`);
    if (m.zeros_ignores) {
      surProgres(`⚠ ${m.zeros_ignores} ligne(s) vendable(s) ${m.magasin} absentes du fichier NON mises à zéro`
        + " (fichier incomplet ? redéposez l'état de stock complet)");
    }
  }
}

async function executerStockFastmag(analyse, surProgres) {
  const nombre = v => parseFloat(String(v || "0").replace(/\s/g, "").replace(",", ".")) || 0;
  const rows = analyse.lignes
    .filter(l => (l["Référence"] || "").trim())
    .map(l => ({ magasin: (l.Magasin || "CENTRAL").trim(), reference: l["Référence"].trim(), taille: (l.Taille || "").trim(),
                 quantite: Math.round(nombre(l.Stock)), gencod: (l.gencod || "").trim() || null,
                 prix_vente: l.Prix_vente ? nombre(l.Prix_vente) : null }));
  if (!rows.length) throw new Error("aucune ligne de stock exploitable dans ce fichier");
  let envoyees = 0, bilan = null;
  for (let i = 0; i < rows.length; i += 2000) {
    const lot = rows.slice(i, i + 2000);
    bilan = await api("/rest/v1/rpc/stock_fastmag_lot", { corps: { p_rows: lot, p_premier: i === 0 } });
    envoyees += lot.length;
    surProgres(`état de stock Fastmag : ${envoyees}/${rows.length} lignes…`);
  }
  const magasins = [...new Set(rows.map(r => r.magasin))];
  surProgres(`✓ ${bilan?.total ?? envoyees} lignes d'état de stock (${magasins.join(", ")}) · ${rows.reduce((s, r) => s + r.quantite, 0)} pièces`);
  await plafonnerStockVendable(magasins, surProgres);
  await apiFonction("journal", { entree: {
    fichier: analyse.fichier, modele: analyse.modele, empreinte: analyse.empreinte,
    lignes_lues: analyse.lues, crees: envoyees, maj: 0, inchanges: 0,
    quarantaine: analyse.quarantaine.length, statut: "OK" } });
  return envoyees;
}

// Dépôt de précommande : même fichier que le stock B2B, mais rangé dans une campagne
// et CUMULATIF — Anthony dépose marque par marque, rien n'est effacé entre deux dépôts.
async function executerPrecommande(analyse, surProgres) {
  const campagne = (document.getElementById("nom-campagne")?.value || "").trim();
  if (!campagne) throw new Error("donnez un nom de campagne (ex. FW26) avant de déposer");

  const { rows, precommandes, ignorees } = preparerStockB2B(analyse);
  if (!rows.length) throw new Error("aucune ligne exploitable dans ce fichier");

  let envoyees = 0;
  for (let i = 0; i < rows.length; i += 2000) {
    const lot = rows.slice(i, i + 2000);
    await api("/rest/v1/rpc/precommande_lot", { corps: { p_campagne: campagne, p_rows: lot } });
    envoyees += lot.length;
    surProgres(`campagne ${campagne} : ${envoyees}/${rows.length} lignes…`);
  }

  const etat = (await api("/rest/v1/rpc/campagnes_precommande", { corps: {} }).catch(() => []))
    .find(c => c.campagne === campagne);
  const mots = [`${envoyees} ligne(s) déposée(s) dans « ${campagne} »`];
  if (etat) mots.push(`la campagne compte maintenant ${etat.references} référence(s) et ${etat.lignes} ligne(s)`);
  if (precommandes) mots.push(`${precommandes} en quantité libre`);
  if (ignorees) mots.push(`${ignorees} ligne(s) ignorée(s) (sans référence ou quantité nulle)`);
  surProgres("✓ " + mots.join(" · "));

  await apiFonction("journal", { entree: {
    fichier: `${analyse.fichier} → précommande ${campagne}`, modele: "precommande",
    empreinte: analyse.empreinte, lignes_lues: analyse.lues, crees: envoyees, maj: 0, inchanges: 0,
    quarantaine: analyse.quarantaine.length, statut: "OK" } });
  return envoyees;
}

/* Dépôt en mode « compléter » : seules les lignes du fichier sont créées ou corrigées, le
   reste du stock reste tel quel et les commandes en attente ne sont pas soldées. Une
   quantité à 0 est bien envoyée : c'est la façon de mettre une ligne à zéro. */
async function executerStockB2BComplement(analyse, surProgres) {
  const prepare = preparerStockB2B(analyse, { garderZeros: true });
  const { rows, precommandes, ignorees } = prepare;
  if (!rows.length) throw new Error("aucune ligne de stock exploitable dans ce fichier");
  const bilan = { lignes: 0, creees: 0, maj: 0, inchangees: 0, ignorees: 0, central: 0, web: 0, inconnues: 0, exemples_inconnues: "" };
  for (let i = 0; i < rows.length; i += 2000) {
    const lot = rows.slice(i, i + 2000);
    surProgres(`complément du stock B2B : ${Math.min(i + lot.length, rows.length)}/${rows.length} lignes…`);
    const b = await api("/rest/v1/rpc/stock_b2b_completer", { corps: { p_rows: lot, p_dernier: i + 2000 >= rows.length } });
    for (const k of ["lignes", "creees", "maj", "inchangees", "ignorees", "central", "web", "inconnues"]) bilan[k] += Number(b[k]) || 0;
    if (b.exemples_inconnues && !bilan.exemples_inconnues) bilan.exemples_inconnues = b.exemples_inconnues;
  }
  const mots = [`${bilan.creees} ligne(s) créée(s)`, `${bilan.maj} corrigée(s)`, `${bilan.inchangees} inchangée(s)`];
  if (bilan.central || bilan.web) mots.push(`${bilan.central} au central · ${bilan.web} au web`);
  if (prepare.emplacementsInconnus?.length) mots.push(`⚠ emplacement inconnu ignoré : ${prepare.emplacementsInconnus.join(", ")}`);
  if (precommandes) mots.push(`${precommandes} en précommande`);
  if (ignorees) mots.push(`${ignorees} ligne(s) ignorée(s) (sans référence)`);
  surProgres("✓ " + mots.join(" · "));
  if (bilan.inconnues) {
    surProgres(`⚠ ${bilan.inconnues} ligne(s) sans fiche produit correspondante — invisibles au catalogue`
      + (bilan.exemples_inconnues ? ` (ex. ${bilan.exemples_inconnues})` : ""));
  }
  await apiFonction("journal", { entree: {
    fichier: analyse.fichier + " (complément)", modele: analyse.modele, empreinte: analyse.empreinte,
    lignes_lues: analyse.lues, crees: bilan.creees, maj: bilan.maj, inchanges: bilan.inchangees,
    quarantaine: analyse.quarantaine.length, statut: "OK" } });
  return bilan.creees + bilan.maj;
}

// Dépôt du stock B2B : préparation, envoi par lots, puis bascule côté serveur
// (remplacement du stock, solde des commandes en attente, recalcul des actifs).
async function executerStockB2B(analyse, surProgres) {
  const prepare = preparerStockB2B(analyse);
  const { rows, precommandes, ignorees } = prepare;
  if (!rows.length) throw new Error("aucune ligne de stock exploitable dans ce fichier");

  surProgres("préparation du dépôt…");
  await api("/rest/v1/rpc/stock_b2b_debut", { corps: {} });

  let envoyees = 0;
  for (let i = 0; i < rows.length; i += 2000) {
    const lot = rows.slice(i, i + 2000);
    await api("/rest/v1/rpc/stock_b2b_lot", { corps: { p_rows: lot } });
    envoyees += lot.length;
    surProgres(`stock B2B : ${envoyees}/${rows.length} lignes…`);
  }

  surProgres("remplacement du stock et recalcul des produits actifs…");
  const bilan = await api("/rest/v1/rpc/stock_b2b_fin", { corps: {} });

  const mots = [`${bilan.lignes} lignes de stock`];
  if (bilan.central || bilan.web) mots.push(`${bilan.central || 0} au central · ${bilan.web || 0} au web`);
  if (prepare.emplacementsInconnus?.length) {
    mots.push(`⚠ emplacement inconnu ignoré : ${prepare.emplacementsInconnus.join(", ")}`);
  }
  if (precommandes) mots.push(`${precommandes} en précommande`);
  if (bilan.commandes_soldees) mots.push(`${bilan.commandes_soldees} commande(s) en attente soldée(s)`);
  if (ignorees) mots.push(`${ignorees} ligne(s) ignorée(s) (sans référence ou quantité nulle)`);
  surProgres("✓ " + mots.join(" · "));
  // une référence+taille absente des fiches produits n'apparaîtra jamais au catalogue :
  // on le dit franchement plutôt que de laisser du stock invisible
  if (bilan.inconnues) {
    surProgres(`⚠ ${bilan.inconnues} ligne(s) sans fiche produit correspondante — invisibles au catalogue`
      + (bilan.exemples_inconnues ? ` (ex. ${bilan.exemples_inconnues})` : ""));
  }

  await apiFonction("journal", { entree: {
    fichier: analyse.fichier, modele: analyse.modele, empreinte: analyse.empreinte,
    lignes_lues: analyse.lues, crees: bilan.lignes, maj: 0, inchanges: 0,
    quarantaine: analyse.quarantaine.length, statut: "OK" } });
  return bilan.lignes;
}
