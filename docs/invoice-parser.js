// Liest Bambu-Lab-Rechnungen (PDF-Text mit Positionen) ohne KI, nur mit festen Regeln.
// Eingabe: Seiten → Textstücke {str, x, y} (wie von pdf.js geliefert, y wächst nach oben).
// Ausgabe: { order, invoice, date, items: [{ material, color, num, qty, kind }] }
// Regeln:
//  - Die Mengen stehen in der Spalte unter der Überschrift „Qty“.
//  - Jede Position mit „Variant: <Farbe> (<Nummer>) / …“ ist eine Filamentspule; Positionen ohne
//    Farbnummer (z. B. Hotend „Variant: A1-Serie“) werden ignoriert.
//  - Das Material ist die Zeile direkt vor „SKU:“ (z. B. „PLA Matte“).
(function (root) {
  const Y_TOL = 3;

  // Textstücke einer Seite zu Zeilen zusammenfassen (oben → unten, links → rechts)
  function toLines(chunks) {
    const lines = [];
    chunks.filter(c => c.str && c.str.trim())
      .sort((a, b) => b.y - a.y || a.x - b.x)
      .forEach(c => {
        let l = lines.find(l => Math.abs(l.y - c.y) <= Y_TOL);
        if (!l) lines.push(l = { y: c.y, items: [] });
        l.items.push({ x: c.x, str: c.str.trim() });
      });
    lines.sort((a, b) => b.y - a.y).forEach(l => l.items.sort((a, b) => a.x - b.x));
    return lines;
  }

  function parse(pages) {
    const all = pages.map(toLines);
    const text = all.flat().map(l => l.items.map(i => i.str).join(' ')).join('\n');
    const pick = re => (text.match(re) || [])[1] || '';
    const res = {
      order: pick(/Order Number:\s*(\S+)/i),
      invoice: pick(/Invoice Number:\s*(\S+)/i),
      date: pick(/Invoice Date:\s*([\d-]+)/i),
      items: [], skipped: []
    };

    all.forEach(lines => {
      const head = lines.find(l => l.items.some(i => i.str === 'Qty') && l.items.some(i => /^Items$/.test(i.str)));
      if (!head) return;
      const qtyX = head.items.find(i => i.str === 'Qty').x;
      const body = lines.filter(l => l.y < head.y);
      const left = l => l.items.filter(i => i.x < qtyX - 25).map(i => i.str).join(' ').trim();
      let qty = null, material = '', gift = false;
      body.forEach((l, n) => {
        const t = left(l);
        const q = l.items.find(i => Math.abs(i.x - qtyX) < 25 && /^\d+$/.test(i.str));
        if (q) qty = Number(q.str);
        if (/^SKU:/i.test(t)) {
          // Material = Zeile direkt davor; „Gift“ davor markiert ein Geschenk
          const prev = body.slice(0, n).reverse().map(left).filter(Boolean);
          material = prev[0] || ''; gift = /^gift$/i.test(prev[1] || '');
        }
        if (!/^Variant:/i.test(t)) return;
        // Variante: diese Zeile + direkt folgende Zeile (Zeilenumbruch in der Rechnung)
        let v = t.replace(/^Variant:\s*/i, '');
        const next = body[n + 1];
        if (next && l.y - next.y < 20 && left(next) && !/^(SKU:|Gift$)/i.test(left(next))) v += ' ' + left(next);
        v = v.replace(/\s+/g, ' ').trim();
        const m = v.match(/^(.*?)\s*\((\d{4,6})\)\s*(?:\/\s*(.*))?$/);
        if (m && qty) {
          const rest = m[3] || '';
          res.items.push({ material, color: m[1].trim(), num: m[2], qty, gift,
            kind: /spule|spool/i.test(rest) ? 'mit Spule' : /nachf|refill/i.test(rest) ? 'Nachfüllung' : rest });
        } else res.skipped.push({ material, variant: v, qty });
        qty = null;
      });
    });
    return res;
  }

  // Positionen mit gleicher Nummer und gleichem Material zusammenfassen (Nachfüllung + mit Spule)
  function summarize(items) {
    const map = {};
    items.forEach(i => {
      const k = i.material + '|' + i.num;
      const e = map[k] || (map[k] = { material: i.material, color: i.color, num: i.num, qty: 0, parts: [] });
      e.qty += i.qty; e.parts.push(i.qty + '× ' + (i.kind || '?'));
    });
    return Object.values(map);
  }

  const api = { parse, summarize, toLines };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.InvoiceParser = api;
})(typeof window !== 'undefined' ? window : globalThis);
