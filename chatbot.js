/* POWERGRID Retired Employees Information — Retiree Assistant (chatbot)
   A fully static, client-side "smart FAQ / search" widget. No API keys, no
   backend, no network calls: it just builds a searchable index out of the
   same COMPENDIUM_DATA that drives the rest of the site (plus the narrative
   text of the static tabs: AABHAAR, Cross-Reference Notes, Downloads,
   Preface/About/Disclaimer), scores it against whatever the retiree types,
   and surfaces the best matches as clickable cards.

   This file is intentionally independent of app.js's internals: wherever it
   needs to reuse app.js's own tab-switching / search-filtering logic, it
   does so by clicking the real tab button / dispatching a real "input"
   event on the real search box, rather than duplicating that logic. */

(function () {
  "use strict";

  var DATA = (typeof COMPENDIUM_DATA !== "undefined" ? COMPENDIUM_DATA : null) ||
    { circulars: [], sections: {}, hospitals: [], labs: [], faqs: [], otherInfo: [] };

  /* ---------- tiny html-escape helper (same behaviour as app.js's) ---------- */

  function escapeHtml(str) {
    if (str === null || str === undefined) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function stripHtml(html) {
    var div = document.createElement("div");
    div.innerHTML = html || "";
    return (div.textContent || div.innerText || "").replace(/\s+/g, " ").trim();
  }

  function truncate(text, max) {
    text = text || "";
    if (text.length <= max) return text;
    return text.slice(0, max - 1).replace(/\s+\S*$/, "") + "…";
  }

  /* ------------------------------------------------------------------ */
  /* 1. Build the search index                                          */
  /* ------------------------------------------------------------------ */

  var INDEX = [];

  function addDoc(doc) {
    doc._titleNorm = " " + String(doc.title || "").toLowerCase() + " ";
    // Most doc types search on exactly what's shown (doc.snippet). A few
    // (rate-card items) need extra words indexed for matching — e.g. the
    // source card's name — without cluttering the visible snippet, so they
    // set doc.searchText instead and that's what gets indexed here.
    var bodyForSearch = doc.searchText !== undefined ? doc.searchText : doc.snippet;
    doc._bodyNorm = " " + String(bodyForSearch || "").toLowerCase() + " ";
    INDEX.push(doc);
  }

  function buildCircularDocs() {
    (DATA.circulars || []).forEach(function (c) {
      addDoc({
        type: "circular",
        title: c.subject,
        snippet: (c.sectionLabel || "") + " · " + (c.ref || "") + " · " + (c.date || ""),
        file: c.pdf,
        badgeColor: c.color,
        badgeText: c.type,
        score0: c.recentUpdate ? 1 : 0
      });
    });
  }

  function buildOtherInfoDocs() {
    (DATA.otherInfo || []).forEach(function (it) {
      addDoc({
        type: "download",
        title: it.title,
        snippet: it.description,
        file: it.file
      });
    });
  }

  function buildFaqDocs() {
    (DATA.faqs || []).forEach(function (f) {
      addDoc({
        type: "faq",
        title: f.question,
        snippet: truncate(stripHtml(f.answer), 180),
        rawQuery: f.question,
        fullAnswerHtml: f.answer
      });
    });
  }

  function buildHospitalDocs() {
    (DATA.hospitals || []).forEach(function (h) {
      addDoc({
        type: "hospital",
        title: h.name + " — " + h.city,
        snippet: h.addr + (h.group ? " · " + h.group : ""),
        rawQuery: h.name
      });
    });
    (DATA.labs || []).forEach(function (l) {
      addDoc({
        type: "lab",
        title: "Dr. Lal PathLabs – " + l.city,
        snippet: l.addr,
        rawQuery: l.city
      });
    });
  }

  // Rate-card line items (e.g. Batra Hospital's approved dental rates):
  // one doc per procedure, so a specific question ("rate for root canal
  // anterior tooth") can surface the actual figure instead of just a link
  // to the source PDF. searchText folds in the card's own title (and a
  // few generic words like "rate"/"rates"/"cost"/"charges") so a query
  // that also names the hospital/scheme still matches — without putting
  // that boilerplate into the visible snippet.
  function buildRateDocs() {
    (DATA.rateCards || []).forEach(function (card) {
      (card.items || []).forEach(function (it) {
        var snippetParts = [it.rate];
        if (it.code) snippetParts.push("Code: " + it.code);
        if (it.remarks) snippetParts.push(it.remarks);
        addDoc({
          type: "rate",
          title: it.name,
          snippet: snippetParts.join(" · "),
          searchText: [
            card.title, "rate rates cost cost of charges charge price fees fee amount",
            it.name, it.remarks || ""
          ].join(" "),
          file: card.sourceFile,
          rate: it.rate,
          code: it.code,
          remarks: it.remarks,
          cardTitle: card.title,
          effectiveFrom: card.effectiveFrom
        });
      });
    });
  }

  // A handful of direct links for the "card-page" style tabs (AABHAAR,
  // Cross-Reference Notes, Downloads, Preface/About) that aren't otherwise
  // modelled as arrays in COMPENDIUM_DATA.
  function buildStaticDownloadDocs() {
    [
      {
        title: "AABHAAR Scheme (PDF, 7 pages)",
        snippet: "Felicitation scheme for superannuated employees — monetary rewards for age milestones (65–100), Annual Raising Day felicitation with family, doorstep delivery for senior/aged beneficiaries.",
        file: "aabhaar_scheme.pdf"
      },
      {
        title: "Cross-Reference Notes (PDF)",
        snippet: "Notes linking circulars that overlap in subject, or where a later circular's content is already substantially covered by an earlier base document.",
        file: "crossref_notes.pdf"
      },
      {
        title: "Full Compendium (PDF, 672 pages)",
        snippet: "All circulars, hospitals list, dividers and the AABHAAR Scheme, in a single downloadable file.",
        file: "full_compendium.pdf"
      },
      {
        title: "Index Sheet (PDF)",
        snippet: "A printable summary of every circular — its reference, date and page number in the Full Compendium.",
        file: "index_sheet.pdf"
      },
      {
        title: "Preface (PDF)",
        snippet: "Background and purpose of this Compendium, how it's organised, and acknowledgements.",
        file: "preface.pdf"
      },
      {
        title: "OPD Ceiling Limits w.e.f 01-01-2017 (PDF)",
        snippet: "Annual OPD ceiling amount by grade (Executives, Supervisors, Workmen) — the maximum of each level's pay scale, as referenced from the Preventive Health Check-up, Hearing Aid and Deceased-Employee-Dependent FAQs.",
        // A separate "Other Useful Information" entry (OPD Reimbursement —
        // Ceiling & Disallowance Guide) also talks about "the annual OPD
        // ceiling limit by grade" in its own description, and because that
        // phrase runs on with a space ("limit by"), it was winning the
        // generic scorer's exact-phrase bonus over this doc's own title
        // ("...Limits w.e.f...", no space after "limit") for the plain
        // query "OPD ceiling limit(s)" — even though that other guide's PDF
        // isn't actually uploaded yet. This searchText spells out both the
        // singular and plural phrasing with a trailing space so this doc
        // gets that same bonus and wins instead.
        searchText: "opd ceiling limit opd ceiling limits annual opd ceiling limit by grade " +
          "ceiling amount executives supervisors workmen pay scale w.e.f 01-01-2017",
        // Tie-breaker only (scoreDoc only ever adds this on top of an
        // already-positive score) — this doc is a verified, actually-
        // uploaded PDF, so on an exact score tie against another doc it
        // should still come first, not just come first by luck of array
        // order.
        score0: 3,
        file: "OPD_Ceiling_Limits_01-01-2017.pdf"
      }
    ].forEach(function (d) {
      addDoc({ type: "download", title: d.title, snippet: d.snippet, searchText: d.searchText, score0: d.score0, file: d.file });
    });
  }

  // Scrape the narrative text of the static, non-array-driven tabs so the
  // assistant can still answer "what is the AABHAAR scheme" / "what's in
  // the disclaimer" style questions even though that content only exists
  // as plain paragraphs in index.html, not as structured data.
  function scrapeStaticPageDocs() {
    var tabTitles = {
      aabhaar: "AABHAAR Scheme",
      crossref: "Cross-Reference Notes",
      opdceiling: "OPD Ceiling Limits w.e.f 01-01-2017",
      downloads: "Downloads",
      about: "Preface / About / Disclaimer"
    };
    Object.keys(tabTitles).forEach(function (tabName) {
      var panel = document.getElementById("tab-" + tabName);
      if (!panel) return;
      var currentHeading = tabTitles[tabName];
      var nodes = panel.querySelectorAll("h2, h3, p, li");
      nodes.forEach(function (node) {
        var tag = node.tagName.toLowerCase();
        var text = node.textContent.replace(/\s+/g, " ").trim();
        if (!text) return;
        if (tag === "h2" || tag === "h3") {
          currentHeading = text;
          return;
        }
        if (text.length < 25) return; // skip trivial fragments (labels, stray short lines)
        addDoc({
          type: "page",
          title: currentHeading,
          snippet: truncate(text, 220),
          tab: tabName
        });
      });
    });
  }

  function buildIndex() {
    INDEX = [];
    buildCircularDocs();
    buildOtherInfoDocs();
    buildFaqDocs();
    buildHospitalDocs();
    buildRateDocs();
    buildStaticDownloadDocs();
    scrapeStaticPageDocs();
  }

  /* ------------------------------------------------------------------ */
  /* 2. Scoring / search                                                 */
  /* ------------------------------------------------------------------ */

  var STOPWORDS = {
    the: 1, is: 1, are: 1, a: 1, an: 1, of: 1, for: 1, to: 1, in: 1, on: 1,
    and: 1, or: 1, what: 1, whats: 1, how: 1, do: 1, does: 1, did: 1, i: 1,
    my: 1, me: 1, can: 1, please: 1, you: 1, about: 1, under: 1, which: 1,
    where: 1, when: 1, there: 1, this: 1, that: 1, with: 1, any: 1, all: 1,
    am: 1, be: 1, it: 1, its: 1, was: 1, were: 1,
    as: 1, per: 1, much: 1, kindly: 1, tell: 1, know: 1, want: 1, would: 1,
    will: 1, let: 1, at: 1
  };

  function tokenize(q) {
    return q
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter(function (t) { return t && !STOPWORDS[t]; });
  }

  // Retirees ask in everyday words; the circulars/FAQs use the term the
  // scheme document happens to use. A plain word-match misses "spectacles"
  // when the source text says "glasses", or "pension" when it says "EPS" —
  // so a few common lay-term <-> scheme-term pairs are expanded both ways
  // before scoring. Keep this small and deliberate, not a general thesaurus.
  var SYNONYMS = {
    spectacles: ["glasses"], specs: ["glasses"], eyeglasses: ["glasses"],
    glasses: ["spectacles"],
    dependant: ["dependent"], dependants: ["dependents"],
    doctor: ["physician", "practitioner"],
    pension: ["eps"], eps: ["pension"],
    opd: ["outpatient"], outpatient: ["opd"],
    ipd: ["hospitalisation", "hospitalization", "indoor"],
    teeth: ["dental"], tooth: ["dental"],
    eye: ["ophthalmic", "ophthalmologist", "cataract"],
    ear: ["hearing"]
  };

  function expandWithSynonyms(tokens) {
    var out = tokens.slice();
    tokens.forEach(function (t) {
      (SYNONYMS[t] || []).forEach(function (syn) {
        if (out.indexOf(syn) === -1) out.push(syn);
      });
    });
    return out;
  }

  function escapeRegex(s) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  // Word-boundary matching, not plain substring: a short token like "aid"
  // must not match inside unrelated words such as "Chakshaid" or "Maidan"
  // (both real hospital/lab address fragments in this data) just because
  // the letters happen to appear in sequence.
  function tokenRegex(t) {
    return new RegExp("\\b" + escapeRegex(t) + "\\b");
  }

  function scoreDoc(doc, qRegexes, fullQueryNorm) {
    var score = 0;
    qRegexes.forEach(function (re) {
      if (re.test(doc._titleNorm)) score += 3;
      if (re.test(doc._bodyNorm)) score += 1;
    });
    if (fullQueryNorm.length > 3) {
      if (doc._titleNorm.indexOf(fullQueryNorm) !== -1) score += 8;
      if (doc._bodyNorm.indexOf(fullQueryNorm) !== -1) score += 4;
    }
    // score0 (e.g. "recentUpdate" circulars) is only ever a tie-breaker
    // among genuine matches — it must never be what makes an otherwise
    // irrelevant doc pass the score > 0 threshold on its own.
    if (score > 0 && doc.score0) score += doc.score0;
    return score;
  }

  function runSearch(query) {
    var qTokens = tokenize(query);
    var fullQueryNorm = " " + query.toLowerCase().trim() + " ";
    if (qTokens.length === 0) return [];
    var qRegexes = expandWithSynonyms(qTokens).map(tokenRegex);
    var scored = INDEX
      .map(function (d) { return { doc: d, score: scoreDoc(d, qRegexes, fullQueryNorm) }; })
      .filter(function (x) { return x.score > 0; })
      .sort(function (a, b) { return b.score - a.score; });
    return scored;
  }

  // A query naming a hospital/lab brand or a city ("manipal hospitals
  // bangalore", "dr lal labs kolkata") is asking to browse the directory,
  // not asking a question. The generic single-answer scoring above can't
  // tell those apart from a circular whose title happens to string the
  // same words together (a real circular is literally titled "...
  // Empanelment of Manipal Hospitals, Bangalore", which out-scores every
  // individual Manipal hospital entry on its own). So directory intent is
  // detected separately and takes over first: every query token (no OR,
  // no synonym expansion — this wants precision, not recall) must appear
  // in a hospital/lab doc's name or address for it to count, and one or
  // more such match enables directory mode — even a single precisely
  // matched entry (e.g. a town with only one empanelled hospital) must
  // still win over the generic scorer, since a plural "hospitals" in some
  // other city's name/group-label ("...Hospitals & Health City", "(22
  // Hospitals)") can otherwise tie or beat that one real match on score.
  // Generic category words ("hospital(s)", "lab(s)", "centre(s)"...) add no
  // selectivity here — every doc this function looks at already IS a
  // hospital or lab, by the type filter below — so requiring them to
  // literally appear in that doc's own text only breaks things: a single-
  // hospital town is labelled "(1 Hospital)", singular, and Dr. Lal
  // PathLabs' own entries never contain the standalone word "lab"/"labs"
  // at all (its group label says "Centres", and "labs" doesn't word-
  // boundary-match inside the compound "PathLabs"). So these are dropped
  // from the precision match entirely, leaving only the words that
  // actually narrow down a brand or place (e.g. "manipal", "koppal").
  var DIRECTORY_GENERIC_WORDS = {
    hospital: 1, hospitals: 1, lab: 1, labs: 1, laboratory: 1, laboratories: 1,
    centre: 1, centres: 1, center: 1, centers: 1, pathlab: 1, pathlabs: 1
  };

  function findDirectoryMatches(query) {
    var rawTokens = tokenize(query);
    // The generic word itself still carries one bit of real meaning — which
    // kind of place the retiree is after — even though it can't be matched
    // against doc text (see above). So "hospitals" / "labs" narrow the
    // TYPE filter directly instead, rather than being thrown away outright.
    var mentionsHospital = rawTokens.indexOf("hospital") !== -1 || rawTokens.indexOf("hospitals") !== -1;
    var mentionsLab = ["lab", "labs", "laboratory", "laboratories", "pathlab", "pathlabs",
      "centre", "centres", "center", "centers"].some(function (w) { return rawTokens.indexOf(w) !== -1; });
    var qTokens = rawTokens.filter(function (t) { return !DIRECTORY_GENERIC_WORDS[t]; });
    if (qTokens.length === 0) return [];
    var qRegexes = qTokens.map(tokenRegex);
    var matched = INDEX.filter(function (d) {
      if (d.type !== "hospital" && d.type !== "lab") return false;
      if (mentionsHospital && !mentionsLab && d.type !== "hospital") return false;
      if (mentionsLab && !mentionsHospital && d.type !== "lab") return false;
      return qRegexes.every(function (re) { return re.test(d._titleNorm) || re.test(d._bodyNorm); });
    });
    function titleHitCount(d) {
      return qRegexes.reduce(function (n, re) { return n + (re.test(d._titleNorm) ? 1 : 0); }, 0);
    }
    matched.sort(function (a, b) {
      return titleHitCount(b) - titleHitCount(a) || a.title.localeCompare(b.title);
    });
    return matched;
  }

  // A query naming a specific procedure ("root canal treatment anterior
  // tooth", optionally plus "batra hospital dental rates") should surface
  // that exact rate, not the source circular's cover page — even though
  // the circular's title ("Approved Dental Rates of Batra Hospital, New
  // Delhi") also matches every one of those generic words and can
  // otherwise out-score the specific line item by a point or two (the
  // same failure mode fixed above for hospital/lab directory browsing).
  // So, as with findDirectoryMatches, every query token must match a rate
  // doc (title or its folded-in search text) before that doc counts — but
  // unlike directory mode this only takes over when it's genuinely
  // narrowed things down to a handful of items, not when a very generic
  // word (just "rate" on its own) trivially matches all of them.
  function findRateMatches(query) {
    var qTokens = tokenize(query);
    if (qTokens.length === 0) return [];
    var qRegexes = qTokens.map(tokenRegex);
    var fullQueryNorm = " " + query.toLowerCase().trim() + " ";
    var matched = INDEX.filter(function (d) {
      if (d.type !== "rate") return false;
      return qRegexes.every(function (re) { return re.test(d._titleNorm) || re.test(d._bodyNorm); });
    });
    return matched
      .map(function (d) { return { doc: d, score: scoreDoc(d, qRegexes, fullQueryNorm) }; })
      .sort(function (a, b) { return b.score - a.score; });
  }

  // Which single query word to hand to the Hospitals & Labs tab's own
  // search box for the "see the full list" action — the word that shows up
  // in these matched docs' NAMES most consistently (e.g. "manipal", not
  // "bangalore" or "hospitals") makes the best standalone search term,
  // since that tab's search box does a plain whole-string match rather
  // than this file's per-word scoring.
  function pickBrandToken(qTokens, docs) {
    var best = null, bestFrac = -1;
    qTokens.forEach(function (t) {
      var re = tokenRegex(t);
      var hits = docs.filter(function (d) { return re.test(d._titleNorm); }).length;
      var frac = docs.length ? hits / docs.length : 0;
      if (frac > bestFrac || (frac === bestFrac && best && t.length > best.length)) {
        bestFrac = frac;
        best = t;
      }
    });
    return best;
  }

  // How many "also relevant" links to offer alongside the one main answer,
  // and how close to the top score something has to be to count as
  // genuinely relevant rather than a weak, tangential match worth leaving
  // out entirely. `scored` is already sorted high-to-low, so the loop that
  // builds this list can stop at the first doc that falls below the ratio.
  var MAX_RELATED = 3;
  var RELATED_SCORE_RATIO = 0.55;

  /* ------------------------------------------------------------------ */
  /* 3. Rendering                                                        */
  /* ------------------------------------------------------------------ */

  var messagesEl, panelEl, toggleEl, formEl, inputEl, chipsEl;
  var opened = false;
  // Whether the suggestion chips have already been offered once this visit.
  // They're a "here's what you can ask" hint for a brand-new user — useful
  // the very first time the widget is opened, but showing that same row of
  // buttons again every single time the panel is reopened reads as a menu
  // popping up on top of the question box, so once it's been shown it stays
  // gone for the rest of this page load.
  var chipsOfferedOnce = false;

  function scrollMessagesToBottom() {
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function addUserMessage(text) {
    var div = document.createElement("div");
    div.className = "cb-msg cb-msg-user";
    div.textContent = text;
    messagesEl.appendChild(div);
    scrollMessagesToBottom();
  }

  function addBotHtml(html) {
    var div = document.createElement("div");
    div.className = "cb-msg cb-msg-bot";
    div.innerHTML = html;
    messagesEl.appendChild(div);
    scrollMessagesToBottom();
    return div;
  }

  function cardHtml(doc) {
    var action = "";
    if (doc.type === "circular" || doc.type === "download") {
      action = '<a class="btn-view cb-btn" href="' + escapeHtml(doc.file) +
        '" target="_blank" rel="noopener">View / Download' + (doc.type === "circular" ? " PDF" : "") + "</a>";
    } else if (doc.type === "faq") {
      action = '<button type="button" class="btn-view cb-btn cb-action" data-tab="faqs" data-input="faqSearch" data-query="' +
        escapeHtml(doc.rawQuery || doc.title) + '">Open in FAQs</button>';
    } else if (doc.type === "hospital") {
      action = '<button type="button" class="btn-view cb-btn cb-action" data-tab="hospitals" data-group="hospitals" data-input="hospSearch" data-query="' +
        escapeHtml(doc.rawQuery || doc.title) + '">Open in Hospitals &amp; Labs</button>';
    } else if (doc.type === "lab") {
      action = '<button type="button" class="btn-view cb-btn cb-action" data-tab="hospitals" data-group="labs" data-input="hospSearch" data-query="' +
        escapeHtml(doc.rawQuery || doc.title) + '">Open in Hospitals &amp; Labs</button>';
    } else if (doc.type === "page") {
      action = '<button type="button" class="btn-view cb-btn cb-action" data-tab="' + escapeHtml(doc.tab) + '">Open tab</button>';
    } else if (doc.type === "rate") {
      action = '<a class="btn-view cb-btn" href="' + escapeHtml(doc.file) +
        '" target="_blank" rel="noopener">View official rate list (PDF)</a>';
    }
    var badge = doc.badgeColor
      ? '<span class="circ-type-badge cb-result-badge" style="background:' + doc.badgeColor + '">' + escapeHtml(doc.badgeText || "") + "</span>"
      : "";
    return (
      '<div class="cb-result">' + badge +
      '<div class="cb-result-title">' + escapeHtml(doc.title) + "</div>" +
      '<div class="cb-result-snippet">' + escapeHtml(doc.snippet) + "</div>" +
      action +
      "</div>"
    );
  }

  // The ONE main answer shown for a query. For an FAQ this inlines the full
  // answer text right in the chat (that's the whole point of asking a
  // question — get the answer, not a link to go find it); every other type
  // falls back to the same compact card used elsewhere, with its one
  // direct action (download / open tab).
  function topAnswerHtml(doc) {
    if (doc.type === "faq") {
      return (
        '<div class="cb-result">' +
        '<div class="cb-result-title">' + escapeHtml(doc.title) + "</div>" +
        '<div class="cb-answer-text">' + doc.fullAnswerHtml + "</div>" +
        '<button type="button" class="btn-view cb-btn cb-action" data-tab="faqs" data-input="faqSearch" data-query="' +
        escapeHtml(doc.rawQuery || doc.title) + '">Open in FAQs</button>' +
        "</div>"
      );
    }
    if (doc.type === "rate") {
      return (
        '<div class="cb-result">' +
        '<div class="cb-result-title">' + escapeHtml(doc.title) + "</div>" +
        '<div class="cb-rate-amount">' + escapeHtml(doc.rate) + "</div>" +
        (doc.code ? '<div class="cb-rate-meta">Batra Code: ' + escapeHtml(doc.code) + "</div>" : "") +
        (doc.remarks ? '<div class="cb-rate-meta">' + escapeHtml(doc.remarks) + "</div>" : "") +
        '<div class="cb-rate-source">As per ' + escapeHtml(doc.cardTitle || "") +
        (doc.effectiveFrom ? " — effective " + escapeHtml(doc.effectiveFrom) : "") + "</div>" +
        '<a class="btn-view cb-btn" href="' + escapeHtml(doc.file) +
        '" target="_blank" rel="noopener">View official rate list (PDF)</a>' +
        "</div>"
      );
    }
    return cardHtml(doc);
  }

  // A compact, plain-text alternative to a full card — used for the handful
  // of "also relevant" matches so a reply never turns into a stack of boxes.
  function relatedLinkHtml(doc) {
    if (doc.type === "circular" || doc.type === "download") {
      return '<a class="cb-inline-link" href="' + escapeHtml(doc.file) + '" target="_blank" rel="noopener">' +
        escapeHtml(doc.title) + "</a>";
    }
    if (doc.type === "faq") {
      return '<button type="button" class="cb-inline-link cb-action" data-tab="faqs" data-input="faqSearch" data-query="' +
        escapeHtml(doc.rawQuery || doc.title) + '">' + escapeHtml(doc.title) + "</button>";
    }
    if (doc.type === "hospital" || doc.type === "lab") {
      var group = doc.type === "hospital" ? "hospitals" : "labs";
      return '<button type="button" class="cb-inline-link cb-action" data-tab="hospitals" data-group="' + group +
        '" data-input="hospSearch" data-query="' +
        escapeHtml(doc.rawQuery || doc.title) + '">' + escapeHtml(doc.title) + "</button>";
    }
    if (doc.type === "rate") {
      return '<a class="cb-inline-link" href="' + escapeHtml(doc.file) + '" target="_blank" rel="noopener">' +
        escapeHtml(doc.title) + " (" + escapeHtml(doc.rate) + ")</a>";
    }
    return '<button type="button" class="cb-inline-link cb-action" data-tab="' + escapeHtml(doc.tab) + '">' +
      escapeHtml(doc.title) + "</button>";
  }

  var GREETING_RE = /^(hi|hello|hey|hiya|good\s*(morning|afternoon|evening)|namaste|greetings)[!.\s]*$/i;

  var SUGGESTIONS = [
    "Hearing aid reimbursement rate",
    "OPD ceiling limit",
    "AABHAAR scheme",
    "PRMB life certificate",
    "Hospitals in Bangalore",
    "Dependent coverage",
    "Preventive health checkup",
    "Tax slabs FY 2026-27",
    "Root canal treatment rate (Batra Hospital)"
  ];

  function renderChips() {
    chipsEl.innerHTML = SUGGESTIONS.map(function (s) {
      return '<button type="button" class="chip cb-chip">' + escapeHtml(s) + "</button>";
    }).join("");
  }

  function welcomeHtml() {
    return (
      "<p style=\"margin:0 0 4px 0;\"><strong>Hello! I'm the Retiree Assistant.</strong></p>" +
      '<p style="margin:0;">Ask me about circulars, reimbursement rates, hospitals/labs, the AABHAAR scheme, ' +
      "or any of the downloads on this site — or tap a suggestion below.</p>"
    );
  }

  function fallbackHtml(query) {
    return (
      '<p style="margin:0 0 6px 0;">I couldn’t find anything matching <strong>' + escapeHtml(query) +
      "</strong> in the circulars, FAQs, hospitals/labs or downloads on this site.</p>" +
      '<p style="margin:0;">Try different or fewer keywords, or browse directly: <strong>Circulars Index</strong>, ' +
      "<strong>Hospitals &amp; Labs</strong>, <strong>FAQs</strong>, or <strong>Other Useful Information</strong>. " +
      "For anything not covered here, please check the official Retired Employees Portal or your HR Department." +
      "</p>"
    );
  }

  var DIRECTORY_SHOW_CAP = 8;

  function directoryAnswerHtml(query, docs) {
    var shown = docs.slice(0, DIRECTORY_SHOW_CAP);
    var html = '<p style="margin:0 0 8px 0;">Found <strong>' + docs.length + "</strong> matching " +
      (docs.length === 1 ? "entry" : "entries") + " in Hospitals &amp; Labs:</p>";
    html += '<ul class="cb-directory-list">' +
      shown.map(function (d) {
        return "<li><div class=\"cb-directory-name\">" + escapeHtml(d.title) + "</div>" +
          '<div class="cb-directory-addr">' + escapeHtml(d.snippet) + "</div></li>";
      }).join("") +
      "</ul>";
    if (docs.length > DIRECTORY_SHOW_CAP) {
      html += '<div class="cb-overflow-note">+' + (docs.length - DIRECTORY_SHOW_CAP) +
        " more — open the full, filterable list below.</div>";
    }
    var allLabs = docs.every(function (d) { return d.type === "lab"; });
    var brandToken = pickBrandToken(tokenize(query), docs) || query;
    html += '<button type="button" class="btn-view cb-btn cb-action" data-tab="hospitals" data-group="' +
      (allLabs ? "labs" : "hospitals") + '" data-input="hospSearch" data-query="' + escapeHtml(brandToken) +
      '">Open in Hospitals &amp; Labs</button>';
    return html;
  }

  // Builds the whole reply: ONE main answer, up to MAX_RELATED compact
  // "also relevant" links (only for matches genuinely close to the top
  // score — nothing weak gets padded in just to fill space), and a single
  // plain-count note for whatever's left over. This replaces an earlier
  // version that rendered every type's top few matches as full cards,
  // which in practice looked like a wall of menus instead of an answer.
  function answerHtml(scored, query) {
    var top = scored[0].doc;
    var topScore = scored[0].score;

    var html = topAnswerHtml(top);

    var related = [];
    for (var i = 1; i < scored.length && related.length < MAX_RELATED; i++) {
      if (scored[i].score < topScore * RELATED_SCORE_RATIO) break; // sorted, so the rest are weaker still
      related.push(scored[i].doc);
    }

    if (related.length > 0) {
      html += '<div class="cb-related-line">Also relevant: ' +
        related.map(relatedLinkHtml).join(" &middot; ") +
        "</div>";
    }

    var remaining = scored.length - 1 - related.length;
    if (remaining > 0) {
      html += '<div class="cb-overflow-note">+' + remaining + " more result" + (remaining === 1 ? "" : "s") +
        " — try narrowing your question for a more specific answer.</div>";
    }

    return html;
  }

  function handleQuery(query) {
    addUserMessage(query);
    inputEl.value = "";

    if (GREETING_RE.test(query.trim())) {
      addBotHtml(welcomeHtml());
      return;
    }

    var dirMatches = findDirectoryMatches(query);
    if (dirMatches.length >= 1) {
      addBotHtml(directoryAnswerHtml(query, dirMatches));
      return;
    }

    var rateMatches = findRateMatches(query);
    var totalRateDocs = INDEX.filter(function (d) { return d.type === "rate"; }).length;
    if (rateMatches.length >= 1 && rateMatches.length < totalRateDocs) {
      addBotHtml(answerHtml(rateMatches, query));
      return;
    }

    var scored = runSearch(query);
    if (scored.length === 0) {
      addBotHtml(fallbackHtml(query));
      return;
    }

    addBotHtml(answerHtml(scored, query));
  }

  /* ------------------------------------------------------------------ */
  /* 4. Wiring: reuse app.js's own tab/search behaviour                  */
  /* ------------------------------------------------------------------ */

  function openTabWithSearch(tabName, groupName, inputId, query) {
    var tabBtn = document.querySelector('.tab-btn[data-tab="' + tabName + '"]');
    if (tabBtn) tabBtn.click();

    if (groupName) {
      var groupChip = document.querySelector('.chip[data-hgroup="' + groupName + '"]');
      if (groupChip) groupChip.click();
    }

    if (inputId && query) {
      var inp = document.getElementById(inputId);
      if (inp) {
        inp.value = query;
        inp.dispatchEvent(new Event("input", { bubbles: true }));
      }
    }
    closePanel();
  }

  /* ------------------------------------------------------------------ */
  /* 5. Panel open/close + event bindings                                */
  /* ------------------------------------------------------------------ */

  function openPanel() {
    panelEl.classList.add("cb-panel-open");
    toggleEl.setAttribute("aria-expanded", "true");
    if (!opened) {
      opened = true;
      addBotHtml(welcomeHtml());
      if (!chipsOfferedOnce) {
        chipsOfferedOnce = true;
        renderChips();
      }
    }
    setTimeout(function () { inputEl.focus(); }, 50);
  }

  function closePanel() {
    panelEl.classList.remove("cb-panel-open");
    toggleEl.setAttribute("aria-expanded", "false");
    // Closing the widget ends that session: wipe the conversation and any
    // unsent draft so the next time it's opened it's a fresh start (welcome
    // message) instead of the whole earlier chat still sitting there. The
    // suggestion chips are deliberately NOT re-added on reopen (see
    // chipsOfferedOnce above) — clear them here too so they don't linger.
    messagesEl.innerHTML = "";
    inputEl.value = "";
    opened = false;
    chipsEl.innerHTML = "";
  }

  function togglePanel() {
    if (panelEl.classList.contains("cb-panel-open")) closePanel();
    else openPanel();
  }

  function init() {
    messagesEl = document.getElementById("cbMessages");
    panelEl = document.getElementById("cbPanel");
    toggleEl = document.getElementById("cbToggle");
    formEl = document.getElementById("cbForm");
    inputEl = document.getElementById("cbInput");
    chipsEl = document.getElementById("cbChips");
    if (!messagesEl || !panelEl || !toggleEl || !formEl || !inputEl || !chipsEl) return;

    buildIndex();

    toggleEl.addEventListener("click", togglePanel);
    document.getElementById("cbClose").addEventListener("click", closePanel);

    formEl.addEventListener("submit", function (e) {
      e.preventDefault();
      var q = inputEl.value.trim();
      if (!q) return;
      handleQuery(q);
    });

    chipsEl.addEventListener("click", function (e) {
      var chip = e.target.closest(".cb-chip");
      if (!chip) return;
      handleQuery(chip.textContent);
    });

    messagesEl.addEventListener("click", function (e) {
      var btn = e.target.closest(".cb-action");
      if (!btn) return;
      openTabWithSearch(
        btn.getAttribute("data-tab"),
        btn.getAttribute("data-group"),
        btn.getAttribute("data-input"),
        btn.getAttribute("data-query")
      );
    });

    // Esc closes the panel
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && panelEl.classList.contains("cb-panel-open")) closePanel();
    });
  }

  document.addEventListener("DOMContentLoaded", init);
})();
