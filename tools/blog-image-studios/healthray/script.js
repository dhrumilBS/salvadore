/* Healthray Featured Image Studio, renderer v1.0. Never edit this file: the image design (colours, shapes, sizes) is locked here so every image matches the set.
   Part 1 is the engine (HRFI.render). Part 2 is the studio page. The list of finished posts lives in library.js. */
/* Healthray featured image engine.
   One function: HRFI.render(spec) -> <canvas> 1200 x 750.
   spec = { family: "<family name>", concept: "bigtype|paper|plan|sign|grid", params: {...} }   (colour comes from the family)
   Rules of this file:
   - ASCII only. Any non-ASCII character is written as a \u escape, so no editor, server or copy-paste can mangle it.
   - Icons are drawn as paths, never as font characters.
   - Two colours only: the family colour and white (plus the greys of the paper sheet). */
(function (root) {
  "use strict";
  var W = 1200, H = 750, INK = "#0E2A3F";

  // Topic family -> colour, plus the defaults used when the Studio suggests an image for a new post.
  var FAMILIES = {
    "Hospital Operations":        { hex: "#113B5C", token: "Navy 800", plan: "ward",      paper: "admission",   icon: "bed",     word: "WARD" },
    "Selection & Implementation": { hex: "#0E2A3F", token: "Navy 900", plan: "hospital",  paper: "quotation",   icon: "plus",    word: "RECEPTION" },
    "Billing & Claims":           { hex: "#1D4ED8", token: "Blue 700", plan: "hospital",  paper: "quotation",   icon: "rupee",   word: "BILLING" },
    "Lab / LIMS / Pathology":     { hex: "#0F766E", token: "Teal 700", plan: "lab",       paper: "requisition", icon: "tube",    word: "LABORATORY" },
    "Pharmacy & Inventory":       { hex: "#14B8A6", token: "Teal 500", plan: "pharmacy",  paper: "register",    icon: "capsule", word: "PHARMACY" },
    "Radiology / RIS":            { hex: "#1B6090", token: "Navy 600", plan: "radiology", paper: "requisition", icon: "xray",    word: "RADIOLOGY" },
    "Compliance & Security":      { hex: "#184C75", token: "Navy 700", plan: "mrd",       paper: "register",    icon: "folder",  word: "RECORDS" },
    "Appointments & OPD":         { hex: "#3B82F6", token: "Blue 500", plan: "opd",       paper: "diary",       icon: "plus",    word: "OPD" },
    "EMR / EHR / Records":        { hex: "#2563EB", token: "Blue 600", plan: "mrd",       paper: "admission",   icon: "folder",  word: "RECORDS" },
    "Finance, HR & Reporting":    { hex: "#071B2B", token: "Navy 950", plan: "hospital",  paper: "register",    icon: "rupee",   word: "ACCOUNTS" }
  };
  // Colour comes from the blog category the topic belongs to (the badge shown on healthray.com/blog).
  var CATEGORIES = {
    "Selection & Implementation":     { hex: "#0E2A3F", token: "Navy 900" },
    "Hospital Operations":            { hex: "#1B6090", token: "Navy 600" },
    "Clinical Records & Diagnostics": { hex: "#0F766E", token: "Teal 700" },
    "Pharmacy & Inventory":           { hex: "#14B8A6", token: "Teal 500" },
    "Billing & Claims":               { hex: "#1D4ED8", token: "Blue 700" },
    "Finance & Reporting":            { hex: "#3B82F6", token: "Blue 500" },
    "Compliance & Security":          { hex: "#184C75", token: "Navy 700" }
  };
  var CAT_OF = { "Hospital Operations": "Hospital Operations", "Selection & Implementation": "Selection & Implementation", "Billing & Claims": "Billing & Claims",
    "Lab / LIMS / Pathology": "Clinical Records & Diagnostics", "Pharmacy & Inventory": "Pharmacy & Inventory", "Radiology / RIS": "Clinical Records & Diagnostics",
    "Compliance & Security": "Compliance & Security", "Appointments & OPD": "Hospital Operations", "EMR / EHR / Records": "Clinical Records & Diagnostics", "Finance, HR & Reporting": "Finance & Reporting" };
  Object.keys(FAMILIES).forEach(function (f) { var c = CAT_OF[f], fm = FAMILIES[f]; fm.oldHex = fm.hex; fm.cat = c; fm.hex = CATEGORIES[c].hex; fm.token = CATEGORIES[c].token; });
  var CONCEPTS = { bigtype: "Big Number", paper: "The Form", plan: "Blueprint", sign: "Signboard", grid: "Unit Grid" };
  var ICONS = ["bed", "rupee", "tube", "plus", "capsule", "folder", "box", "xray"];
  var PLAN_KINDS = ["ward", "hospital", "hospital_dashed", "lab", "clinic", "pharmacy", "opd", "mrd", "radiology"];
  var PAPER_KINDS = ["admission", "quotation", "requisition", "diary", "register"];
  var SHAPES = ["square", "coin", "tube", "capsule"];

  function rr(x, X, Y, Wd, Ht, r) { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + Wd, Y, X + Wd, Y + Ht, r); x.arcTo(X + Wd, Y + Ht, X, Y + Ht, r); x.arcTo(X, Y + Ht, X, Y, r); x.arcTo(X, Y, X + Wd, Y, r); x.closePath(); }
  function base(p) { var cv = HRFI.createCanvas(W, H); var x = cv.getContext("2d"); x.fillStyle = p.colour; x.fillRect(0, 0, W, H); cv._fit = {}; return [cv, x]; }

  // A. Big Number: the one number or word the reader came for.
  function bigtype(p) {
    var b = base(p), cv = b[0], x = b[1];
    x.fillStyle = "#fff"; x.textBaseline = "alphabetic";
    var size = 400; x.font = "900 " + size + "px Mulish"; while (x.measureText(p.bigtype.main).width > W - 200 && size > 40) { size -= 10; x.font = "900 " + size + "px Mulish"; }
    x.fillText(p.bigtype.main, 100, 500);
    x.font = "600 40px Mulish"; cv._fit = { mainSize: size, subWidth: x.measureText(p.bigtype.sub || "").width };
    x.globalAlpha = 0.72; x.fillText(p.bigtype.sub || "", 108, 585); x.globalAlpha = 1;
    x.fillRect(100, 640, 72, 8); // the one brand mark: a short rule
    return cv;
  }

  // B. The Form: the Indian hospital paper, drawn clean (lines, not words), one ink stamp in the family colour.
  function paper(p) {
    var b = base(p), cv = b[0], x = b[1], i, r, c;
    var PW = 560, PH = 760; x.save(); x.translate(W / 2, H / 2 + 120); x.rotate(-0.06);
    x.shadowColor = "rgba(0,0,0,0.35)"; x.shadowBlur = 50; x.shadowOffsetY = 24; x.fillStyle = "#fbfaf6"; x.fillRect(-PW / 2, -PH / 2, PW, PH); x.shadowColor = "transparent";
    var L = -PW / 2 + 40, T = -PH / 2 + 40, IW = PW - 80; var g = "#c9ccd3", d = "#8a8f99";
    x.fillStyle = d; x.fillRect(L, T, 120, 14); x.fillStyle = g; x.fillRect(L + 140, T + 2, IW - 140, 10);
    x.strokeStyle = "#8a8f99"; x.lineWidth = 2; x.strokeRect(L, T + 40, IW, 2);
    var k = p.paper.kind;
    if (k === "admission") { // patient box + bed grid + ruled lines
      for (i = 0; i < 4; i++) { x.fillStyle = d; x.fillRect(L, T + 70 + i * 34, 90, 9); x.fillStyle = g; x.fillRect(L + 110, T + 70 + i * 34, IW - 110 - (i * 37) % 120, 9); }
      x.strokeStyle = "#b8bcc6"; x.lineWidth = 2; for (r = 0; r < 4; r++) for (c = 0; c < 8; c++) { x.strokeRect(L + c * 58, T + 220 + r * 42, 48, 32); }
      x.fillStyle = "#b8bcc6"; for (r = 0; r < 4; r++) for (c = 0; c < 8; c++) if ((r * 8 + c) % 7 !== 3) x.fillRect(L + c * 58 + 5, T + 220 + r * 42 + 5, 38, 22);
      for (i = 0; i < 6; i++) { x.fillStyle = g; x.fillRect(L, T + 420 + i * 30, IW - (i * 53) % 160, 6); }
    } else if (k === "quotation") { // table with an amounts column and a total
      x.strokeStyle = "#b8bcc6"; x.lineWidth = 2; var rows = 9;
      for (i = 0; i <= rows; i++) { x.beginPath(); x.moveTo(L, T + 80 + i * 40); x.lineTo(L + IW, T + 80 + i * 40); x.stroke(); }
      x.beginPath(); x.moveTo(L + IW - 130, T + 80); x.lineTo(L + IW - 130, T + 80 + rows * 40); x.stroke();
      for (i = 0; i < rows - 1; i++) { x.fillStyle = g; x.fillRect(L + 12, T + 96 + i * 40, 160 + (i * 61) % 150, 8); x.fillStyle = d; x.fillRect(L + IW - 110, T + 96 + i * 40, 70 - (i * 17) % 30, 8); }
      x.fillStyle = "#333"; x.fillRect(L + IW - 110, T + 96 + (rows - 1) * 40, 92, 12);
      for (i = 0; i < 3; i++) { x.fillStyle = g; x.fillRect(L, T + 500 + i * 28, IW - (i * 90) % 200, 6); }
    } else if (k === "diary") { // appointment diary: time column, slot lines, booked blocks
      for (i = 0; i < 14; i++) { var yy = T + 70 + i * 44; x.fillStyle = d; x.fillRect(L, yy + 6, 44, 8); x.fillStyle = "#dfe2e8"; x.fillRect(L + 64, yy + 20, IW - 64, 2); }
      [[1, 2], [4, 1], [7, 3], [11, 1]].forEach(function (rn) { x.fillStyle = "#cfd4dc"; x.fillRect(L + 70, T + 70 + rn[0] * 44 + 2, IW - 70, rn[1] * 44 - 8); x.fillStyle = "#9aa0ab"; x.fillRect(L + 84, T + 70 + rn[0] * 44 + 14, 160, 9); });
    } else if (k === "register") { // ruled register page: columns and rows
      x.strokeStyle = "#b8bcc6"; x.lineWidth = 2; var rws = 14, cols = [0, 50, 190, 330, 420, IW];
      for (i = 0; i <= rws; i++) { x.beginPath(); x.moveTo(L, T + 60 + i * 40); x.lineTo(L + IW, T + 60 + i * 40); x.stroke(); }
      cols.forEach(function (cx) { x.beginPath(); x.moveTo(L + cx, T + 60); x.lineTo(L + cx, T + 60 + rws * 40); x.stroke(); });
      for (i = 1; i < rws; i++) { x.fillStyle = d; x.fillRect(L + 12, T + 60 + i * 40 + 16, 24, 7); x.fillStyle = g; x.fillRect(L + 62, T + 60 + i * 40 + 16, 80 + (i * 37) % 40, 7); x.fillRect(L + 202, T + 60 + i * 40 + 16, 70 + (i * 53) % 50, 7); x.fillRect(L + 342, T + 60 + i * 40 + 16, 50, 7); x.fillRect(L + 432, T + 60 + i * 40 + 16, 30 + (i * 17) % 20, 7); }
    } else { // requisition: checkbox list, some ticked
      x.strokeStyle = "#9aa0ab"; x.lineWidth = 2.5;
      for (i = 0; i < 12; i++) { var y2 = T + 70 + i * 44; x.strokeRect(L, y2, 24, 24); x.fillStyle = g; x.fillRect(L + 40, y2 + 7, 140 + (i * 71) % 220, 9);
        if ([0, 2, 3, 6, 9].indexOf(i) >= 0) { x.strokeStyle = "#1c3fa8"; x.lineWidth = 4; x.beginPath(); x.moveTo(L + 5, y2 + 12); x.lineTo(L + 10, y2 + 19); x.lineTo(L + 21, y2 + 4); x.stroke(); x.strokeStyle = "#9aa0ab"; x.lineWidth = 2.5; } }
      x.fillStyle = d; x.fillRect(L, T + 610, 120, 9); x.fillStyle = g; x.fillRect(L + 140, T + 610, 260, 9);
    }
    // one ink stamp in the family colour
    x.translate(PW / 2 - 150, -PH / 2 + 150); x.rotate(0.28); x.globalAlpha = 0.85; x.strokeStyle = p.colour; x.lineWidth = 7;
    x.beginPath(); x.arc(0, 0, 78, 0, Math.PI * 2); x.stroke(); x.beginPath(); x.arc(0, 0, 62, 0, Math.PI * 2); x.stroke();
    x.lineWidth = 9; x.lineCap = "round"; x.beginPath(); x.moveTo(-26, 2); x.lineTo(-8, 20); x.lineTo(30, -20); x.stroke();
    x.restore(); return cv;
  }

  // C. Blueprint: the floor plan, white line on the family colour.
  function plan(p) {
    var b = base(p), cv = b[0], x = b[1], i, r, c, RX, RY, RW, RH;
    x.strokeStyle = "rgba(255,255,255,0.10)"; x.lineWidth = 1; for (i = 0; i < W; i += 40) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, H); x.stroke(); } for (i = 0; i < H; i += 40) { x.beginPath(); x.moveTo(0, i); x.lineTo(W, i); x.stroke(); }
    x.strokeStyle = "#fff"; x.lineWidth = 3; x.lineCap = "round"; x.lineJoin = "round"; x.fillStyle = "#fff";
    var dim = function (x1, y1, x2, y2) { x.lineWidth = 1.5; x.beginPath(); x.moveTo(x1, y1); x.lineTo(x2, y2); x.stroke(); var a = Math.atan2(y2 - y1, x2 - x1); [[x1, y1], [x2, y2]].forEach(function (q) { x.beginPath(); x.moveTo(q[0] - 8 * Math.sin(a), q[1] + 8 * Math.cos(a)); x.lineTo(q[0] + 8 * Math.sin(a), q[1] - 8 * Math.cos(a)); x.stroke(); }); x.lineWidth = 3; };
    var door = function (dx, dy, rad, a0) { x.lineWidth = 1.5; x.beginPath(); x.arc(dx, dy, rad, a0, a0 + Math.PI / 2); x.stroke(); x.beginPath(); x.moveTo(dx, dy); x.lineTo(dx + rad * Math.cos(a0), dy + rad * Math.sin(a0)); x.stroke(); x.lineWidth = 3; };
    var bed = function (bx, by, w, h) { x.strokeRect(bx, by, w, h); x.strokeRect(bx + 6, by + 6, w * 0.22, h - 12); };
    var circ = function (cx, cy, rad) { x.beginPath(); x.arc(cx, cy, rad, 0, Math.PI * 2); x.stroke(); };
    var k = p.plan.kind;
    if (k === "ward") { RX = 240; RY = 170; RW = 720; RH = 420; x.lineWidth = 5; x.strokeRect(RX, RY, RW, RH); x.lineWidth = 3;
      x.fillStyle = p.colour; x.fillRect(RX + 300, RY - 4, 90, 8); door(RX + 300, RY, 90, 0);
      for (i = 0; i < 5; i++) bed(RX + 30 + i * 136, RY + 28, 100, 150); for (i = 0; i < 5; i++) bed(RX + 30 + i * 136, RY + RH - 178, 100, 150);
      for (i = 0; i < 5; i++) circ(RX + 148 + i * 136, RY + 110, 10);
    } else if (k === "hospital" || k === "hospital_dashed") { RX = 200; RY = 120; RW = 800; RH = 510; x.lineWidth = 5; x.strokeRect(RX, RY, RW, RH); x.lineWidth = 3;
      var zones = [[0, 0, 320, 200], [320, 0, 240, 200], [560, 0, 240, 200], [0, 200, 220, 310], [220, 200, 340, 150], [220, 350, 340, 160], [560, 200, 240, 310]];
      zones.forEach(function (z, zi) { if (k === "hospital_dashed" && zi === 6) x.setLineDash([14, 10]); x.strokeRect(RX + z[0], RY + z[1], z[2], z[3]); x.setLineDash([]); });
      for (i = 0; i < 3; i++) bed(RX + 20 + i * 100, RY + 20, 70, 110); for (i = 0; i < 2; i++) bed(RX + 580 + i * 100, RY + 20, 70, 110);
      x.strokeRect(RX + 340, RY + 40, 200, 40); for (i = 0; i < 4; i++) circ(RX + 360 + i * 50, RY + 130, 10);
      for (i = 0; i < 5; i++) x.strokeRect(RX + 20, RY + 230 + i * 52, 180, 30);
      x.strokeRect(RX + 250, RY + 240, 280, 70); x.strokeRect(RX + 250, RY + 380, 120, 100); x.strokeRect(RX + 400, RY + 380, 130, 100);
      x.strokeRect(RX + 600, RY + 240, 160, 60); circ(RX + 680, RY + 400, 55);
      x.fillStyle = p.colour; x.fillRect(RX + 100, RY + RH - 4, 110, 8); door(RX + 100, RY + RH, 110, -Math.PI / 2);
    } else if (k === "pharmacy") { RX = 240; RY = 150; RW = 720; RH = 450; x.lineWidth = 5; x.strokeRect(RX, RY, RW, RH); x.lineWidth = 3;
      x.strokeRect(RX + 30, RY + RH - 100, 480, 60); // counter
      for (r = 0; r < 3; r++) x.strokeRect(RX + 30, RY + 40 + r * 90, 440, 36); // racks
      for (r = 0; r < 3; r++) for (c = 0; c < 11; c++) { x.beginPath(); x.moveTo(RX + 70 + c * 40, RY + 40 + r * 90); x.lineTo(RX + 70 + c * 40, RY + 76 + r * 90); x.stroke(); }
      x.strokeRect(RX + 540, RY + 40, 150, 150); circ(RX + 615, RY + 115, 40); // cold storage
      x.strokeRect(RX + 540, RY + 230, 150, 80); // billing desk
      x.fillStyle = p.colour; x.fillRect(RX + 560, RY + RH - 4, 100, 8); door(RX + 560, RY + RH, 100, -Math.PI / 2);
    } else if (k === "opd") { RX = 220; RY = 140; RW = 760; RH = 470; x.lineWidth = 5; x.strokeRect(RX, RY, RW, RH); x.lineWidth = 3;
      x.beginPath(); x.moveTo(RX + 470, RY); x.lineTo(RX + 470, RY + RH); x.stroke();
      x.strokeRect(RX + 30, RY + 30, 200, 60); // registration counter
      for (r = 0; r < 5; r++) for (c = 0; c < 7; c++) circ(RX + 60 + c * 60, RY + 150 + r * 62, 12);
      [0, 157, 314].forEach(function (oy, oi) { if (oi) { x.beginPath(); x.moveTo(RX + 470, RY + oy); x.lineTo(RX + RW, RY + oy); x.stroke(); } x.strokeRect(RX + 500, RY + oy + 30, 110, 50); circ(RX + 555, RY + oy + 110, 11); circ(RX + 490, RY + oy + 55, 11); bed(RX + 650, RY + oy + 25, 90, 110);
        x.fillStyle = p.colour; x.fillRect(RX + 466, RY + oy + 95, 8, 50); door(RX + 470, RY + oy + 95, 50, Math.PI / 2); });
      x.fillStyle = p.colour; x.fillRect(RX + 300, RY + RH - 4, 100, 8); door(RX + 300, RY + RH, 100, -Math.PI / 2);
    } else if (k === "mrd") { RX = 240; RY = 150; RW = 720; RH = 450; x.lineWidth = 5; x.strokeRect(RX, RY, RW, RH); x.lineWidth = 3;
      for (r = 0; r < 4; r++) { x.strokeRect(RX + 30, RY + 40 + r * 80, 500, 40); for (c = 1; c < 12; c++) { x.beginPath(); x.moveTo(RX + 30 + c * 42, RY + 40 + r * 80); x.lineTo(RX + 30 + c * 42, RY + 80 + r * 80); x.stroke(); } }
      x.strokeRect(RX + 570, RY + 40, 120, 60); circ(RX + 630, RY + 130, 12); // desk + chair
      x.strokeRect(RX + 30, RY + RH - 90, 300, 50); // issue counter
      x.fillStyle = p.colour; x.fillRect(RX + 560, RY + RH - 4, 100, 8); door(RX + 560, RY + RH, 100, -Math.PI / 2);
    } else if (k === "radiology") { RX = 220; RY = 140; RW = 760; RH = 470; x.lineWidth = 5; x.strokeRect(RX, RY, RW, RH); x.lineWidth = 3;
      x.beginPath(); x.moveTo(RX + 380, RY); x.lineTo(RX + 380, RY + RH); x.moveTo(RX, RY + 235); x.lineTo(RX + RW, RY + 235); x.stroke();
      for (r = 0; r < 3; r++) for (c = 0; c < 5; c++) circ(RX + 60 + c * 60, RY + 60 + r * 60, 12); // waiting
      x.strokeRect(RX + 60, RY + 290, 220, 70); circ(RX + 170, RY + 400, 22); // X-ray table and tube stand
      circ(RX + 570, RY + 118, 70); circ(RX + 570, RY + 118, 40); x.strokeRect(RX + 560, RY + 40, 200, 40); // CT ring and couch
      x.strokeRect(RX + 420, RY + 280, 140, 60); x.strokeRect(RX + 440, RY + 262, 40, 14); x.strokeRect(RX + 500, RY + 262, 40, 14); circ(RX + 490, RY + 370, 12); // reporting desk, two monitors
      x.fillStyle = p.colour; x.fillRect(RX + 376, RY + 60, 8, 60); door(RX + 380, RY + 60, 60, Math.PI / 2); x.fillRect(RX + 376, RY + 330, 8, 60); door(RX + 380, RY + 330, 60, Math.PI / 2);
    } else if (k === "clinic") { RX = 260; RY = 150; RW = 680; RH = 450; x.lineWidth = 5; x.strokeRect(RX, RY, RW, RH); x.lineWidth = 3;
      x.beginPath(); x.moveTo(RX + 300, RY); x.lineTo(RX + 300, RY + RH); x.stroke(); x.beginPath(); x.moveTo(RX + 300, RY + 225); x.lineTo(RX + RW, RY + 225); x.stroke();
      x.strokeRect(RX + 30, RY + 30, 150, 50); // reception desk
      for (r = 0; r < 3; r++) for (c = 0; c < 5; c++) circ(RX + 50 + c * 50, RY + 150 + r * 60, 12); // waiting chairs
      x.strokeRect(RX + 30, RY + RH - 90, 240, 50); // pharmacy counter
      [0, 225].forEach(function (oy) { x.strokeRect(RX + 330, RY + oy + 30, 120, 60); circ(RX + 390, RY + oy + 115, 12); circ(RX + 320, RY + oy + 60, 12); bed(RX + 520, RY + oy + 30, 120, 160); });
      x.fillStyle = p.colour; x.fillRect(RX + 60, RY + RH - 4, 90, 8); door(RX + 60, RY + RH, 90, -Math.PI / 2);
      x.fillRect(RX + 296, RY + 120, 8, 70); door(RX + 300, RY + 120, 70, Math.PI / 2); x.fillRect(RX + 296, RY + 340, 8, 70); door(RX + 300, RY + 340, 70, Math.PI / 2);
    } else { /* lab */ RX = 230; RY = 150; RW = 740; RH = 450; x.lineWidth = 5; x.strokeRect(RX, RY, RW, RH); x.lineWidth = 3;
      x.strokeRect(RX + 40, RY + 40, 660, 70); x.strokeRect(RX + 40, RY + 190, 300, 70); x.strokeRect(RX + 400, RY + 190, 300, 70); x.strokeRect(RX + 40, RY + 340, 660, 70);
      for (i = 0; i < 6; i++) circ(RX + 90 + i * 112, RY + 150, 14);
      for (i = 0; i < 6; i++) circ(RX + 90 + i * 112, RY + 300, 14);
      circ(RX + 600, RY + 75, 22); circ(RX + 600, RY + 75, 8);
      x.strokeRect(RX + 60, RY + 52, 90, 46); x.strokeRect(RX + 180, RY + 52, 90, 46); x.strokeRect(RX + 520, RY + 352, 160, 46);
      x.fillStyle = p.colour; x.fillRect(RX + RW - 4, RY + 180, 8, 90); door(RX + RW, RY + 180, 90, Math.PI / 2);
    }
    dim(RX, RY + RH + 40, RX + RW, RY + RH + 40); dim(RX - 40, RY, RX - 40, RY + RH);
    return cv;
  }

  // D. Signboard: the hospital wayfinding board. Pictogram, word, arrow.
  function icon(x, name, cx, cy, k, col) { // white pictogram, k = scale (1 = the 240 px plate)
    x.fillStyle = "#fff"; x.strokeStyle = "#fff"; x.lineWidth = 14 * k; x.lineCap = "round"; x.lineJoin = "round";
    if (name === "bed") { x.beginPath(); x.moveTo(cx - 80 * k, cy - 50 * k); x.lineTo(cx - 80 * k, cy + 50 * k); x.moveTo(cx - 80 * k, cy + 10 * k); x.lineTo(cx + 85 * k, cy + 10 * k); x.lineTo(cx + 85 * k, cy + 50 * k); x.stroke(); rr(x, cx - 60 * k, cy - 30 * k, 44 * k, 30 * k, 8 * k); x.fill(); rr(x, cx - 10 * k, cy - 20 * k, 95 * k, 30 * k, 8 * k); x.fill(); }
    else if (name === "rupee") { // drawn as strokes: two bars, a bowl, a diagonal leg
      x.beginPath(); x.moveTo(cx - 58 * k, cy - 74 * k); x.lineTo(cx + 58 * k, cy - 74 * k); x.moveTo(cx - 58 * k, cy - 36 * k); x.lineTo(cx + 58 * k, cy - 36 * k); x.stroke();
      x.beginPath(); x.moveTo(cx - 58 * k, cy - 74 * k); x.lineTo(cx - 4 * k, cy - 74 * k); x.arc(cx - 4 * k, cy - 36 * k, 38 * k, -Math.PI / 2, Math.PI / 2); x.lineTo(cx - 58 * k, cy + 2 * k); x.stroke();
      x.beginPath(); x.moveTo(cx - 48 * k, cy + 2 * k); x.lineTo(cx + 30 * k, cy + 82 * k); x.stroke(); }
    else if (name === "tube") { x.beginPath(); x.moveTo(cx - 28 * k, cy - 80 * k); x.lineTo(cx - 28 * k, cy + 30 * k); x.arc(cx, cy + 30 * k, 28 * k, Math.PI, 0, true); x.lineTo(cx + 28 * k, cy - 80 * k); x.stroke(); x.beginPath(); x.moveTo(cx - 44 * k, cy - 80 * k); x.lineTo(cx + 44 * k, cy - 80 * k); x.stroke(); x.beginPath(); x.arc(cx, cy + 30 * k, 28 * k, 0, Math.PI); x.lineTo(cx - 28 * k, cy); x.lineTo(cx + 28 * k, cy); x.closePath(); x.fill(); }
    else if (name === "plus") { rr(x, cx - 22 * k, cy - 80 * k, 44 * k, 160 * k, 10 * k); x.fill(); rr(x, cx - 80 * k, cy - 22 * k, 160 * k, 44 * k, 10 * k); x.fill(); }
    else if (name === "capsule") { x.save(); x.translate(cx, cy); x.rotate(-0.7); rr(x, -85 * k, -34 * k, 170 * k, 68 * k, 34 * k); x.stroke(); x.beginPath(); x.moveTo(0, -34 * k); x.lineTo(0, 34 * k); x.stroke(); x.beginPath(); x.moveTo(0, -34 * k); x.lineTo(51 * k, -34 * k); x.arc(51 * k, 0, 34 * k, -Math.PI / 2, Math.PI / 2); x.lineTo(0, 34 * k); x.closePath(); x.fill(); x.restore(); }
    else if (name === "folder") { rr(x, cx - 80 * k, cy - 66 * k, 70 * k, 36 * k, 10 * k); x.fill(); rr(x, cx - 80 * k, cy - 46 * k, 160 * k, 112 * k, 12 * k); x.fill(); }
    else if (name === "box") { rr(x, cx - 70 * k, cy - 36 * k, 140 * k, 106 * k, 8 * k); x.fill(); rr(x, cx - 82 * k, cy - 72 * k, 164 * k, 40 * k, 8 * k); x.fill(); x.fillStyle = col; x.fillRect(cx - 7 * k, cy - 72 * k, 14 * k, 142 * k); }
    else if (name === "xray") { rr(x, cx - 60 * k, cy - 80 * k, 120 * k, 160 * k, 10 * k); x.fill(); x.fillStyle = col; rr(x, cx - 46 * k, cy - 66 * k, 92 * k, 132 * k, 6 * k); x.fill(); x.strokeStyle = "#fff"; x.lineWidth = 9 * k; [-30, -10, 10, 30].forEach(function (dy, i) { x.beginPath(); x.moveTo(cx - (34 - i * 4) * k, cy + dy * k); x.lineTo(cx + (34 - i * 4) * k, cy + dy * k); x.stroke(); }); x.beginPath(); x.moveTo(cx, cy - 55 * k); x.lineTo(cx, cy + 55 * k); x.stroke(); }
    else throw new Error("unknown icon: " + name);
  }
  function arrow(x, ax, ay, dir, k) { x.strokeStyle = INK; x.lineWidth = 16 * k; x.lineCap = "round"; x.lineJoin = "round"; var s = dir === "l" ? -1 : 1; x.beginPath(); x.moveTo(ax - 90 * k * s, ay); x.lineTo(ax, ay); x.moveTo(ax - 40 * k * s, ay - 40 * k); x.lineTo(ax, ay); x.lineTo(ax - 40 * k * s, ay + 40 * k); x.stroke(); }
  function screws(x, SX, SY, SW, SH) { x.fillStyle = "rgba(0,0,0,0.12)"; [SX + 24, SX + SW - 24].forEach(function (px) { [SY + 24, SY + SH - 24].forEach(function (py) { x.beginPath(); x.arc(px, py, 6, 0, Math.PI * 2); x.fill(); }); }); }
  function sign(p) {
    var b = base(p), cv = b[0], x = b[1], SW = 900, SH, SX = (W - SW) / 2, SY;
    if (p.sign.directory) { // the lobby directory board: one row per department
      var rows = p.sign.directory, RH = Math.min(104, Math.floor((H - 140) / rows.length)); SH = rows.length * RH + 40; SY = (H - SH) / 2; var maxW = 0;
      x.save(); x.shadowColor = "rgba(0,0,0,0.35)"; x.shadowBlur = 40; x.shadowOffsetY = 18; x.fillStyle = "#fff"; rr(x, SX, SY, SW, SH, 28); x.fill(); x.restore();
      rows.forEach(function (row, i) { var ry = SY + 20 + i * RH; if (i) { x.fillStyle = "#e2e8f0"; x.fillRect(SX + 30, ry, SW - 60, 2); }
        x.fillStyle = p.colour; rr(x, SX + 30, ry + 12, 80, 80, 12); x.fill(); icon(x, row[0], SX + 70, ry + 52, 0.33, p.colour);
        x.fillStyle = INK; x.font = "800 44px Mulish"; x.textBaseline = "middle"; x.fillText(row[1], SX + 140, ry + 52); maxW = Math.max(maxW, x.measureText(row[1]).width);
        arrow(x, SX + SW - 60 - (row[2] === "l" ? 60 : 0), ry + 52, row[2], 0.55); });
      screws(x, SX, SY, SW, SH); cv._fit = { rows: rows.length, rowWordWidth: maxW, top: SY, bottom: SY + SH }; return cv;
    }
    SH = 300; SY = (H - SH) / 2;
    x.save(); x.shadowColor = "rgba(0,0,0,0.35)"; x.shadowBlur = 40; x.shadowOffsetY = 18; x.fillStyle = "#fff"; rr(x, SX, SY, SW, SH, 28); x.fill(); x.restore();
    x.fillStyle = p.colour; rr(x, SX + 30, SY + 30, 240, 240, 22); x.fill(); // pictogram plate
    icon(x, p.sign.icon, SX + 150, SY + 150, 1, p.colour);
    x.fillStyle = INK; x.font = "800 86px Mulish"; var s = 86; while (x.measureText(p.sign.word).width > 420 && s > 20) { s -= 4; x.font = "800 " + s + "px Mulish"; }
    x.textBaseline = "middle"; x.fillText(p.sign.word, SX + 310, SY + SH / 2);
    arrow(x, SX + SW - 70, SY + SH / 2, "r", 1);
    screws(x, SX, SY, SW, SH); cv._fit = { wordSize: s }; return cv;
  }

  // E. Unit Grid: the post's one fact drawn as units.
  function gridOn(g, i) { // is unit i drawn solid?
    if (g.onlist) return g.onlist.indexOf(i) >= 0;
    if (g.missing) return g.missing.indexOf(i) < 0;
    if (g.total - g.filled <= 0) return true;
    return i < g.filled;
  }
  function gridIsRing(g, i) { return g.ring === i || (Array.isArray(g.ring) && g.ring.indexOf(i) >= 0); }
  function grid(p) {
    var b = base(p), cv = b[0], x = b[1];
    var g = p.grid, rows = Math.ceil(g.total / g.cols); var cell = Math.min((W - 240) / g.cols, (H - 180) / rows); var u = cell * 0.68; var ox = (W - cell * g.cols) / 2 + (cell - u) / 2, oy = (H - cell * rows) / 2 + (cell - u) / 2;
    for (var i = 0; i < g.total; i++) { var c = i % g.cols, r = Math.floor(i / g.cols); var X = ox + c * cell, Y = oy + r * cell; var on = gridOn(g, i);
      if (gridIsRing(g, i)) { x.strokeStyle = "#fff"; x.lineWidth = 6; x.beginPath(); x.arc(X + u / 2, Y + u / 2, u / 2 - 3, 0, Math.PI * 2); x.stroke(); continue; }
      if (g.shape === "capsule") { x.save(); x.translate(X + u / 2, Y + u / 2); x.rotate(-0.6); if (on) { x.fillStyle = "#fff"; rr(x, -u / 2, -u * 0.22, u, u * 0.44, u * 0.22); x.fill(); } else { x.strokeStyle = "rgba(255,255,255,0.55)"; x.lineWidth = 3; rr(x, -u / 2, -u * 0.22, u, u * 0.44, u * 0.22); x.stroke(); } x.restore(); }
      else if (g.shape === "coin") { if (on) { x.fillStyle = "#fff"; x.beginPath(); x.arc(X + u / 2, Y + u / 2, u / 2, 0, Math.PI * 2); x.fill(); } else { x.strokeStyle = "rgba(255,255,255,0.55)"; x.lineWidth = 3; x.setLineDash([6, 6]); x.beginPath(); x.arc(X + u / 2, Y + u / 2, u / 2, 0, Math.PI * 2); x.stroke(); x.setLineDash([]); } }
      else if (g.shape === "tube") { x.strokeStyle = "#fff"; x.lineWidth = 3; rr(x, X + u * 0.3, Y, u * 0.4, u, u * 0.2); x.stroke(); if (on) { x.fillStyle = "#fff"; rr(x, X + u * 0.3, Y + u * 0.45, u * 0.4, u * 0.55, u * 0.2); x.fill(); } }
      else { if (on) { x.fillStyle = "#fff"; rr(x, X, Y, u, u, u * 0.18); x.fill(); } else { x.strokeStyle = "rgba(255,255,255,0.55)"; x.lineWidth = 3; rr(x, X, Y, u, u, u * 0.18); x.stroke(); } }
    }
    return cv;
  }

  var FNS = { bigtype: bigtype, paper: paper, plan: plan, sign: sign, grid: grid };
  var HRFI = {
    W: W, H: H, FAMILIES: FAMILIES, CATEGORIES: CATEGORIES, CONCEPTS: CONCEPTS, ICONS: ICONS, PLAN_KINDS: PLAN_KINDS, PAPER_KINDS: PAPER_KINDS, SHAPES: SHAPES,
    createCanvas: function (w, h) { var cv = document.createElement("canvas"); cv.width = w; cv.height = h; return cv; }, // replace this in Node (node-canvas / @napi-rs/canvas)
    gridOn: gridOn, gridIsRing: gridIsRing,
    render: function (spec) {
      var fam = FAMILIES[spec.family]; if (!fam) throw new Error("unknown family: " + spec.family);
      if (!FNS[spec.concept]) throw new Error("unknown concept: " + spec.concept);
      var p = { colour: fam.hex }; p[spec.concept] = spec.params; var cv = FNS[spec.concept](p);
      if (spec.params && spec.params.flip && spec.concept === "plan") { // mirror: a second look for the same floor plan (plans carry no text or ticks, so mirroring is safe)
        var m = HRFI.createCanvas(W, H), mx = m.getContext("2d"); mx.translate(W, 0); mx.scale(-1, 1); mx.drawImage(cv, 0, 0); m._fit = cv._fit; return m; }
      return cv;
    }
  };
  root.HRFI = HRFI;
})(typeof window !== "undefined" ? window : globalThis);

(function () {
"use strict";
var $ = function (id) { return document.getElementById(id); };
var CN = HRFI.CONCEPTS, FAMS = Object.keys(HRFI.FAMILIES), LIMIT = 100 * 1024;
var EXAMPLE = LIB.length ? LIB[0].title : "Top 7 Benefits of Cloud-Based LIMS for Diagnostic Labs";
var state = { options: [], sel: -1, blob: null, url: "", tok: 0, ctl: null, example: true, taken: [], exact: null };
var SAMPLE = null, DL = null;
var capsReady = (async function () {
  try { if (window.claude && window.claude.use) { var r = await Promise.all([window.claude.use("sample"), window.claude.use("downloads")]); SAMPLE = r[0]; DL = r[1]; } } catch (e) {}
  $("ask").hidden = !SAMPLE;
})();

/* ---------- text helpers ---------- */
var QUOTES = new RegExp("[" + String.fromCharCode(0x2018, 0x2019, 0x201C, 0x201D) + "\"'`]", "g"), DASHES = new RegExp("[" + String.fromCharCode(0x2010, 0x2011, 0x2012, 0x2013, 0x2014) + "]", "g");
function flat(s) { return String(s || "").toLowerCase().replace(QUOTES, "").replace(DASHES, "-").replace(/\s+/g, " ").trim(); }
function norm(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }
var NUMWORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
function hayOf(s) { var h = (" " + s + " ").toLowerCase(); Object.keys(NUMWORDS).forEach(function (w) { h = h.replace(new RegExp("\\b" + w + "\\b", "g"), w + " " + NUMWORDS[w]); }); return h; }
function hasNum(h, n) { return new RegExp("(^|[^0-9.])" + String(n).replace(".", "\\.") + "([^0-9]|$)").test(h); }
function esc(s) { return String(s === undefined || s === null ? "" : s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;"); }
function reEsc(s) { return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
function slugFromUrl() { var u = $("u").value.trim().replace(/[?#].*$/, "").replace(/\/+$/, ""); return u ? u.slice(u.lastIndexOf("/") + 1).toLowerCase() : ""; }
function slugOf() { return (slugFromUrl() || $("t").value.toLowerCase()).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "post"; }
function fileName(o) { if (o && o.exact) return "featured-" + (o.exact.id ? o.exact.id + "-" : "") + o.exact.slug + ".webp"; var id = $("pid").value.trim(); return "featured-" + (/^\d+$/.test(id) ? id + "-" : "") + slugOf() + ".webp"; }
function short(s, n) { s = String(s); return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, "") + "..." : s; }
var ACR = { HMS: "hospital management system", HIMS: "hospital information management system", EMR: "electronic medical record", EHR: "electronic health record", LIMS: "laboratory information management system", RIS: "radiology information system", PACS: "picture archiving and communication system", OPD: "outpatient department", IPD: "inpatient department", MRD: "medical records department", HRMS: "human resource management system", PMS: "pharmacy management system", ICU: "intensive care unit", TPA: "third party administrator" };
var PAPER_TXT = { admission: "patient admission sheet with a bed grid", quotation: "quotation with an amounts column and a total", requisition: "checklist form, some boxes ticked", diary: "appointment diary page with booked slots", register: "ruled register page with columns" };
var PLAN_TXT = { ward: "a ward with ten beds", hospital: "a whole hospital", hospital_dashed: "a whole hospital with one wing dashed", lab: "a pathology lab", clinic: "a small clinic", pharmacy: "a pharmacy", opd: "an OPD with consulting rooms", mrd: "a medical records room", radiology: "a radiology department" };
function gridCount(g) { var n = 0; for (var i = 0; i < g.total; i++) if (!HRFI.gridIsRing(g, i) && HRFI.gridOn(g, i)) n++; return n; }
function describe(o) { var p = o.params;
  if (o.concept === "bigtype") return (/\d/.test(p.main || "") ? "the figure " : "the word ") + (p.main || "");
  if (o.concept === "paper") return (PAPER_TXT[p.kind] || p.kind) + ", ink stamp";
  if (o.concept === "plan") return "floor plan of " + (PLAN_TXT[p.kind] || p.kind);
  if (o.concept === "sign") return p.directory ? p.directory.length + "-row directory board: " + p.directory.map(function (r) { return r[1]; }).join(", ") : "wayfinding sign: " + p.icon + ", " + p.word + ", arrow";
  var on = gridCount(p); return p.total + " " + p.shape + (p.total === 1 ? "" : "s") + (on < p.total ? ", " + on + " filled" : ", all filled"); }
function wordsOn(o) { var p = o.params; if (o.concept === "bigtype") return [p.main, p.sub].filter(Boolean).join(" "); if (o.concept === "sign") return p.directory ? p.directory.map(function (r) { return r[1]; }).join(" ") : (p.word || ""); return ""; }
function altText(o) { return (o.drawn || describe(o)) + ", " + $("t").value.trim().split(":")[0]; }
function clone(x) { return JSON.parse(JSON.stringify(x)); }

/* ---------- the library of finished posts ---------- */
var STOP = {}; "the a an of to for in and or your you how what why is are with on at by from do does can should every which ones need without vs guide complete top best key must know look it its this that be into as their our more most all any".split(" ").forEach(function (w) { STOP[w] = 1; });
function toks(s) { var seen = {}; return norm(s).split(" ").filter(function (w) { return w.length > 1 && !STOP[w] && !/^\d+$/.test(w); }).map(function (w) { return w.replace(/ies$/, "y").replace(/s$/, ""); }).filter(function (w) { if (seen[w]) return false; seen[w] = 1; return true; }); }
LIB.forEach(function (s) { s._t = toks(s.title); });
function simScore(A, B) { if (!A.length || !B.length) return 0; var inter = 0; A.forEach(function (w) { if (B.indexOf(w) >= 0) inter++; }); return inter / (A.length + B.length - inter); }
function findExact(title) {
  var id = $("pid").value.trim(), slug = slugFromUrl(), nt = norm(title), i, best = null, bs = 0, A = toks(title);
  for (i = 0; i < LIB.length; i++) if ((id && String(LIB[i].id) === id) || (slug && LIB[i].slug === slug) || (nt && norm(LIB[i].title) === nt)) return LIB[i];
  LIB.forEach(function (s) { var sc = simScore(A, s._t); if (sc > bs) { bs = sc; best = s; } });
  return bs >= 0.85 ? best : null;
}
function similar(title) { var A = toks(title); return LIB.map(function (s) { return [simScore(A, s._t), s]; }).filter(function (x) { return x[0] >= 0.25; }).sort(function (a, b) { return b[0] - a[0]; }); }
function borrowable(s, title) { var p = s.params; // only pictures that claim nothing specific to the other post
  if (s.concept === "paper" || s.concept === "plan") return true;
  if (s.concept === "sign") return !p.directory;
  if (s.concept === "bigtype") return !/\d/.test((p.main || "") + (p.sub || "")) && /^[A-Za-z]+$/.test(p.main) && (new RegExp("\\b" + reEsc(p.main) + "\\b", "i").test(title) || (ACR[p.main] && title.toLowerCase().indexOf(ACR[p.main]) >= 0));
  return !p.onlist && !p.missing && p.ring === undefined && p.filled >= p.total && p.total > 12;
}

/* ---------- options for a title ---------- */
var FAMKEYS = [["Lab / LIMS / Pathology", /\blims\b|\blab\b|laborator|patholog|diagnostic/], ["Radiology / RIS", /radiolog|\bris\b|\bpacs\b|imaging|x-ray|teleradiology/], ["Pharmacy & Inventory", /pharmac|medicine|drug|inventory|stock|chemist/],
  ["Billing & Claims", /billing|claim|invoice|revenue|\btpa\b|insurance|cashless/], ["Appointments & OPD", /appointment|\bopd\b|queue|scheduling|booking|telemedicine|teleconsult/], ["EMR / EHR / Records", /\bemr\b|\behr\b|health record|medical record|\bmrd\b/],
  ["Compliance & Security", /compliance|\bnabh\b|\babdm\b|security|privacy|data protection/], ["Finance, HR & Reporting", /\bhrms\b|\bhr\b|payroll|roster|attendance|finance|accounting|\bmis\b|human resource/],
  ["Selection & Implementation", /cost|pricing|price|choose|vendor|implement|migration|features|best |\bvs\b|full form|what is|guide|checklist|modules/]];
function guessFamily(text) { var lo = text.toLowerCase(); for (var i = 0; i < FAMKEYS.length; i++) if (FAMKEYS[i][1].test(lo)) return FAMKEYS[i][0]; return "Hospital Operations"; }
var PATTERN = { "Lab / LIMS / Pathology": { total: 20, filled: 20, cols: 10, shape: "tube" }, "Pharmacy & Inventory": { total: 40, filled: 40, cols: 10, shape: "capsule" }, "Billing & Claims": { total: 50, filled: 50, cols: 10, shape: "coin" } };
function titleOptions(title, family) { // what the title itself supports
  var fam = HRFI.FAMILIES[family], lo = title.toLowerCase(), c = [], m;
  var push = function (concept, params, why, evidence) { c.push({ family: family, concept: concept, params: params, why: why, evidence: evidence || "", source: "rules" }); };
  if ((m = title.match(/\b(\d{1,2})\s+(?:[\w-]+\s+){0,3}?(features|steps|benefits|ways|tips|questions|types|trends|reasons|challenges|mistakes|modules|signs|kinds)\b/i))) { var n = +m[1];
    if (n >= 2 && n <= 12) push("grid", { total: n, filled: n, cols: n <= 6 ? n : Math.ceil(n / 2), shape: (PATTERN[family] || { shape: "square" }).shape }, n + " " + m[2].toLowerCase() + ", counted in the title", title);
    push("bigtype", { main: String(n), sub: m[2].toLowerCase() }, "the count in the title", title); }
  if (/\bvs\.?\b|versus|difference between/.test(lo)) push("bigtype", { main: "vs", sub: "" }, "comparison post");
  Object.keys(ACR).forEach(function (a) { if (new RegExp("\\b" + a + "\\b").test(title) || lo.indexOf(ACR[a]) >= 0) push("bigtype", { main: a, sub: ACR[a] }, "the term the reader searched"); });
  if (/cost|pricing|price|budget|quotation|\broi\b|invest/.test(lo)) push("paper", { kind: "quotation" }, "money post: the quotation");
  if (/checklist|migration|audit|compliance|accreditation|requirements/.test(lo)) push("paper", { kind: "requisition" }, "checklist post");
  if (/appointment|scheduling|queue|waiting time|booking/.test(lo)) push("paper", { kind: "diary" }, "scheduling post: the diary");
  if (/inventory|stock|register|ledger|expiry/.test(lo)) push("paper", { kind: "register" }, "stock post: the register");
  if (/admission|discharge|case sheet|patient record|registration/.test(lo)) push("paper", { kind: "admission" }, "patient paperwork");
  if (/set ?up|start|implement|workflow|design|infrastructure|platform|operations|automat|multi-branch|chain|expand/.test(lo)) push("plan", { kind: /challenge|problem|barrier/.test(lo) ? "hospital_dashed" : fam.plan }, "place or process post: the floor plan");
  return c;
}
function familyOptions(family) { var fam = HRFI.FAMILIES[family], mk = function (concept, params, why) { return { family: family, concept: concept, params: params, why: why, evidence: "", source: "rules" }; };
  return [mk("sign", { word: fam.word, icon: fam.icon }, "the department sign for this topic"), mk("plan", { kind: fam.plan }, "the floor plan for this topic"), mk("paper", { kind: fam.paper }, "the paper form for this topic"), mk("grid", clone(PATTERN[family] || { total: 48, filled: 48, cols: 12, shape: "square" }), "a pattern, no number claimed")]; }
function neighboursOf(s) { var i = LIB.indexOf(s), out = []; [-2, -1, 1, 2].forEach(function (k) { if (LIB[i + k]) out.push(LIB[i + k].concept); }); return out; }
function buildOptions(title, content) {
  var ex = findExact(title), sims = similar(title).filter(function (x) { return x[1] !== ex; }), out = [], seen = {};
  var family = ex ? ex.family : (sims.length && sims[0][0] >= 0.45 ? sims[0][1].family : guessFamily(title + " " + content.slice(0, 1500)));
  state.exact = ex; state.taken = ex ? neighboursOf(ex) : [$("p1").value, $("p2").value];
  var add = function (o) { if (!seen[o.concept]) { seen[o.concept] = 1; out.push(o); } };
  if (ex) add({ family: ex.family, concept: ex.concept, params: clone(ex.params), why: "Created for this post", evidence: ex.evidence || "", drawn: ex.drawn, source: "library", exact: ex });
  titleOptions(title, family).forEach(add);
  sims.filter(function (x) { return x[1].family === family && borrowable(x[1], title); }).slice(0, 6).forEach(function (x) { var s = x[1];
    add({ family: family, concept: s.concept, params: s.concept === "bigtype" ? { main: s.params.main, sub: ACR[s.params.main] || "" } : clone(s.params), why: "Same style as: " + short(s.title, 60), evidence: "", source: "similar" }); });
  familyOptions(family).forEach(add);
  return sortOptions(out);
}
function blocked(o) { return !o.exact && state.taken.indexOf(o.concept) >= 0; }
function sortOptions(list) { return list.map(function (o, i) { return [o.exact ? 0 : blocked(o) ? 2 : 1, i, o]; }).sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }).map(function (x) { return x[2]; }); }

/* ---------- numbers found in the pasted post text ---------- */
var SUBSTOP = {}; "of the a an in on at by for to and is are was were with that which this their its from as be will can up than or per".split(" ").forEach(function (w) { SUBSTOP[w] = 1; });
function subLine(sentence, idx, len) {
  var after = sentence.slice(idx + len).replace(/^[\s,;:)-]+/, "").split(/[.,;:!?()]/)[0].split(/\s+/).filter(Boolean), out = [], i = 0;
  while (i < after.length && SUBSTOP[after[i].toLowerCase()]) i++;
  for (; i < after.length && out.length < 3; i++) { if (SUBSTOP[after[i].toLowerCase()] || /\d/.test(after[i])) break; out.push(after[i].toLowerCase()); }
  if (out.length >= 1) return out.join(" ");
  var before = sentence.slice(0, idx).split(/[.,;:!?()]/).pop().split(/\s+/).filter(Boolean); out = [];
  for (i = before.length - 1; i >= 0 && out.length < 2; i--) { var w = before[i].toLowerCase(); if (/\d/.test(w)) break; if (SUBSTOP[w]) { if (out.length) break; continue; } out.unshift(w); }
  return out.join(" ");
}
function findNumbers(content) {
  var out = [], seen = {}; content.replace(/([.!?])\s+/g, "$1\n").split(/\n+/).forEach(function (s) { s = s.replace(/\s+/g, " ").trim(); if (s.length < 20 || s.length > 320 || out.length >= 6) return;
    var m = /(\d{1,3}(?:\.\d+)?)\s?%/.exec(s); if (!m || seen[m[1]]) return; seen[m[1]] = 1; out.push({ n: m[1], sentence: s, sub: subLine(s, m.index, m[0].length) }); });
  return out;
}
function drawNumbers() {
  var list = findNumbers($("c").value), box = $("nums"); box.innerHTML = ""; $("numsBox").hidden = !list.length;
  list.forEach(function (x) { var b = document.createElement("button"); b.type = "button"; var n = document.createElement("b"); n.textContent = x.n + "%  "; b.appendChild(n); b.appendChild(document.createTextNode(short(x.sentence, 150)));
    b.addEventListener("click", function () { useNumber(x); }); box.appendChild(b); });
}
function useNumber(x) {
  var cur = state.options[state.sel] || state.options[0], family = cur ? cur.family : guessFamily($("t").value), n = +x.n, add = [];
  if (n === Math.round(n) && n >= 1 && n <= 99) add.push({ family: family, concept: "grid", params: { total: 100, filled: n, cols: 10, shape: (PATTERN[family] || { shape: "square" }).shape }, why: n + " of 100, from the post text", evidence: x.sentence, source: "number" });
  add.push({ family: family, concept: "bigtype", params: { main: x.n + "%", sub: x.sub }, why: x.n + "%, from the post text", evidence: x.sentence, source: "number" });
  var keep = state.options.filter(function (o) { return o.exact || !add.some(function (a) { return a.concept === o.concept; }); });
  showOptions(sortOptions(add.concat(keep)), "Drawn from the sentence you clicked. Change the line under the number in Adjust this image if needed.", add.filter(function (a) { return !blocked(a); })[0] || add[0]);
}

/* ---------- options from Claude (title + post text), where Claude is available ---------- */
function examples() { var seen = {}, out = []; LIB.forEach(function (s) { var k = s.concept + (s.params.directory ? "d" : ""); if (!seen[k] && out.length < 6) { seen[k] = 1; out.push("- " + s.title + " -> " + JSON.stringify({ concept: s.concept, params: s.params })); } }); return out; }
function buildPrompt(title, content, taken) {
  return [
    "You choose featured image options for one blog post on Healthray (hospital software, India). The image is drawn by code from a small spec. Reply with only JSON.",
    "", "FAMILIES (pick the one the post's main keyword belongs to): " + FAMS.join("; "), "",
    "CONCEPTS and their params:",
    "- bigtype {\"main\": one word or number, at most 8 characters, \"sub\": 2 to 5 lower-case words}",
    "- paper {\"kind\": \"admission\" | \"quotation\" | \"requisition\" | \"diary\" | \"register\"}  a hospital form drawn as lines: admission = patient sheet, quotation = price table, requisition = checklist, diary = appointments, register = stock or records ledger",
    "- plan {\"kind\": \"ward\" | \"hospital\" | \"hospital_dashed\" | \"lab\" | \"clinic\" | \"pharmacy\" | \"opd\" | \"mrd\" | \"radiology\"}  a floor plan; hospital_dashed when the post is about what is missing or hard",
    "- sign {\"word\": \"DEPARTMENT\" in capitals, at most 14 characters, \"icon\": one of bed rupee tube plus capsule folder box xray}  OR  {\"directory\": [[icon, \"WORD\", \"r\" or \"l\"], ...]} with 2 to 5 rows, each word in capitals, at most 22 characters, taken from the post's own headings",
    "- grid {\"total\": n, \"filled\": m, \"cols\": k, \"shape\": \"square\" | \"coin\" | \"tube\" | \"capsule\"}  countable units; filled below total shows a share such as 60 of 100; filled equal to total shows a count",
    "", "EXAMPLES already made for this blog (match this style):"].concat(examples(), [
    "", "RULES",
    "1. Never put the post title on the image. No competitor or company names. No prices unless the post states them.",
    "2. Every number on the image and every directory row must come from the post. Copy the one sentence or heading that proves it, character for character, into \"evidence\". If you cannot quote it, do not draw it. A count that is in the title may use the title as evidence.",
    "3. A grid total must itself be a fact from the post (100 for a percentage is fine) or a count of 12 or fewer.",
    "4. Avoid these concepts if you can: " + (taken.length ? taken.join(", ") : "none") + ". Give exactly 3 options, each a different concept, best first.",
    "5. Preference order: a part-of-whole fact -> grid; a standalone figure the reader came for -> bigtype; a list of 3 to 5 named types, modules or departments -> sign directory; a count in the title -> grid or bigtype; money, quotes or checklists -> paper; patient paperwork, appointments, stock records -> paper; a place, set-up, workflow or implementation -> plan; a definition or acronym -> bigtype with the acronym as main and its full form as sub; otherwise the department sign for the family.",
    "", "FORMAT",
    "{\"family\": \"<one family name exactly>\", \"options\": [{\"concept\": \"...\", \"params\": {...}, \"evidence\": \"exact quote, or an empty string when the image claims nothing\", \"drawn\": \"one line describing the picture\", \"why\": \"at most 12 words\"}]}",
    "", "POST TITLE: " + title, "POST TEXT:", content.slice(0, 24000)]).join("\n");
}
function str(v, max) { return String(v === undefined || v === null ? "" : v).replace(/\s+/g, " ").trim().slice(0, max); }
function cleanOption(o, family) { // never trust the shape of a model reply
  if (!o || !CN[o.concept]) return null; var p = o.params || {}, f = HRFI.FAMILIES[family], out;
  if (o.concept === "bigtype") { if (!str(p.main, 12)) return null; out = { main: str(p.main, 12), sub: str(p.sub, 60) }; }
  else if (o.concept === "paper") out = { kind: HRFI.PAPER_KINDS.indexOf(p.kind) >= 0 ? p.kind : f.paper };
  else if (o.concept === "plan") out = { kind: HRFI.PLAN_KINDS.indexOf(p.kind) >= 0 ? p.kind : f.plan };
  else if (o.concept === "sign") {
    if (Array.isArray(p.directory)) { var rows = p.directory.filter(function (r) { return Array.isArray(r) && str(r[1], 28); }).slice(0, 6).map(function (r, i) { return [HRFI.ICONS.indexOf(r[0]) >= 0 ? r[0] : f.icon, str(r[1], 28).toUpperCase(), r[2] === "l" || r[2] === "r" ? r[2] : (i % 4 < 2 ? "r" : "l")]; }); if (rows.length < 2) return null; out = { directory: rows }; }
    else { if (!str(p.word, 22)) return null; out = { word: str(p.word, 22).toUpperCase(), icon: HRFI.ICONS.indexOf(p.icon) >= 0 ? p.icon : f.icon }; } }
  else { var total = Math.round(+p.total), filled = Math.round(+p.filled); if (!(total >= 1 && total <= 200)) return null; if (!(filled >= 0)) filled = total; filled = Math.min(filled, total);
    var cols = Math.round(+p.cols); if (!(cols >= 1 && cols <= 25)) cols = total <= 6 ? total : (total <= 12 ? Math.ceil(total / 2) : Math.ceil(Math.sqrt(total * 1.6))); out = { total: total, filled: filled, cols: Math.min(cols, total), shape: HRFI.SHAPES.indexOf(p.shape) >= 0 ? p.shape : "square" }; }
  return { family: family, concept: o.concept, params: out, evidence: str(o.evidence, 600), drawn: str(o.drawn, 160), why: str(o.why, 110) || "from the post text", source: "claude" };
}
function mergeClaude(data, title, content) {
  var base = buildOptions(title, content), family = data && HRFI.FAMILIES[data.family] ? data.family : (base[0] ? base[0].family : guessFamily(title)), seen = {}, got = [];
  ((data && Array.isArray(data.options)) ? data.options : []).forEach(function (o) { var c = cleanOption(o, family); if (c && !seen[c.concept]) { seen[c.concept] = 1; got.push(c); } });
  return sortOptions(got.concat(base.filter(function (o) { return o.exact || !seen[o.concept]; })));
}

/* ---------- checks ---------- */
function runChecks(o, fit) {
  var out = [], add = function (lv, msg) { out.push({ lv: lv, msg: msg }); }, p = o.params, title = $("t").value.trim(), content = $("c").value, ev = (o.evidence || "").trim();
  if (o.exact) { add("ok", "This is the image created for this post, unchanged."); add("ok", ev ? "Its figures were checked against the post." : "No number or list on this image."); return out; }
  var inTitle = ev && flat(title).indexOf(flat(ev)) >= 0, inText = ev && content.trim() && flat(content).indexOf(flat(ev)) >= 0, usable = ev && (inTitle || inText || !content.trim());
  var h = hayOf(title + " " + (usable ? ev : ""));
  if (blocked(o)) add("warn", CN[o.concept] + " is also used by a neighbouring post, so two alike may sit side by side on the blog. Prefer another option if one fits."); else add("ok", "Different style from the neighbouring posts.");
  if (ev && content.trim() && !inTitle && !inText) add("fail", "The quoted sentence is not in the post text you pasted, so it cannot back this image.");
  var need = "Paste the post text with that sentence, or pick another option.";
  if (o.concept === "bigtype") { var nums = ((p.main || "") + " " + (p.sub || "")).match(/\d+(?:\.\d+)?/g) || [], miss = nums.filter(function (n) { return !hasNum(h, n); });
    if (!p.main) add("fail", "Big Number needs a word or number.");
    else if (miss.length) add("fail", "The number " + miss.join(", ") + " is not in the title or the evidence. " + need);
    else if (nums.length) add("ok", "Every number on the image is in the title or the quoted sentence.");
    else add("ok", "No number on this image.");
  } else if (o.concept === "grid") { var on = p.filled, pct = on * 100 / p.total;
    if (on < p.total) { if ((hasNum(h, on) && hasNum(h, p.total)) || hasNum(h, pct) || hasNum(h, 100 - pct) || (hasNum(h, p.total - on) && hasNum(h, p.total))) add("ok", on + " of " + p.total + " is backed by the title or the quoted sentence."); else add("fail", on + " of " + p.total + " (" + Math.round(pct) + "%) is not in the title or the evidence. " + need); }
    else if (p.total <= 12) { if (hasNum(h, p.total)) add("ok", "The count " + p.total + " is in the title or the quoted sentence."); else add("fail", "A full grid of " + p.total + " reads as a count, and " + p.total + " is not in the title or the evidence. " + need); }
    else add("ok", "A full grid of more than 12 units reads as a pattern. No number claimed.");
  } else if (o.concept === "sign" && p.directory) { var nh = norm(h), nf = p.directory.map(function (r) { return r[1]; }).filter(function (w) { return nh.indexOf(norm(w)) < 0; });
    if (nf.length) add("fail", "These rows are not in the title or the evidence: " + nf.join(", ") + ". " + need); else add("ok", "Every directory row is named in the title or the quoted text.");
  } else add("ok", "No number or list on this image.");
  if (usable && !content.trim() && !inTitle) add("warn", "No post text was pasted, so the evidence was not checked against the post.");
  fit = fit || {};
  if (o.concept === "bigtype") { if (fit.mainSize < 150) add("warn", "The main text is long and renders small. One word or number works best."); if (fit.subWidth > 1000) add("fail", "The line under the number runs off the image. Shorten it."); }
  if (o.concept === "sign" && !p.directory && fit.wordSize < 50) add("warn", "The sign word is long and renders small. Use the short department name.");
  if (o.concept === "sign" && p.directory) { if (fit.rows === 6) add("warn", "Six rows fill the image height. Five or fewer is safer for social sharing."); if (fit.rowWordWidth > 600) add("fail", "A directory word is too long and runs into the arrow."); }
  if (title && norm(wordsOn(o)) === norm(title)) add("fail", "The image repeats the post title. Titles are never drawn.");
  return out;
}

/* ---------- drawing and export ---------- */
var FONTS = ["900 100px Mulish", "800 80px Mulish", "600 40px Mulish"];
function ensureFonts(o) { var t = wordsOn(o) || "A"; return Promise.all(FONTS.map(function (f) { return document.fonts.load(f, t); })).catch(function () {}); }
function fontOK() { return FONTS.every(function (f) { return document.fonts.check(f, "A"); }); }
function toBlob(cv, q) { return new Promise(function (res) { cv.toBlob(res, "image/webp", q); }); }
async function toWebp(o) { await ensureFonts(o); var cv = HRFI.render(o); for (var q = 0.9; q >= 0.4; q -= 0.05) { var b = await toBlob(cv, q); if (!b || b.type !== "image/webp") throw new Error("This browser cannot write WebP. Use Chrome or Edge."); if (b.size < LIMIT) return { blob: b, q: Math.round(q * 100), fit: cv._fit || {} }; } throw new Error("Could not get the file under 100 KB."); }
function thumb(o, w) { var cv = document.createElement("canvas"); cv.width = w; cv.height = Math.round(w * 0.625); cv.getContext("2d").drawImage(HRFI.render(o), 0, 0, cv.width, cv.height); return cv; }
async function drawCards() {
  var box = $("cards"), frag = document.createDocumentFragment();
  for (var i = 0; i < state.options.length; i++) { var o = state.options[i]; await ensureFonts(o);
    var b = document.createElement("button"); b.type = "button"; b.className = "card"; b.setAttribute("aria-pressed", String(i === state.sel)); b.setAttribute("data-i", i);
    b.appendChild(thumb(o, 480)); var t = document.createElement("b"); t.textContent = CN[o.concept]; b.appendChild(t);
    var s = document.createElement("span"); s.textContent = o.exact ? describe(o) : (o.why || describe(o)); b.appendChild(s);
    var bad = runChecks(o, {}).filter(function (c) { return c.lv === "fail"; }), f = document.createElement("span");
    if (o.exact) { f.className = "flag"; f.textContent = "Created for this post"; b.appendChild(f); }
    else if (bad.length) { f.className = "flag bad"; f.textContent = "Needs a fix before use"; b.appendChild(f); }
    else if (blocked(o)) { f.className = "flag"; f.style.color = "var(--warn)"; f.textContent = "A neighbouring post uses this style"; b.appendChild(f); }
    else if (bad.length) { f.className = "flag bad"; f.textContent = "Needs a fix before use"; b.appendChild(f); }
    frag.appendChild(b); }
  box.innerHTML = ""; box.appendChild(frag);
}
async function paintFinal() {
  var o = state.options[state.sel]; if (!o) return; var tok = ++state.tok, r;
  var stage = $("stage"); if (stage) stage.classList.add("busy");
  try { r = await toWebp(o); } catch (e) { if (stage) stage.classList.remove("busy"); $("dst").textContent = e.message; return; }
  if (tok !== state.tok) return;
  if (stage) stage.classList.remove("busy");
  if (state.url) URL.revokeObjectURL(state.url); state.blob = r.blob; state.url = URL.createObjectURL(r.blob); $("big").src = state.url; $("big").alt = altText(o);
  var checks = runChecks(o, r.fit); if (!fontOK()) checks.push({ lv: "fail", msg: "The Mulish font did not load. Check the connection and reload." });
  $("checks").innerHTML = checks.map(function (c) { return '<li class="' + c.lv + '">' + esc(c.msg) + "</li>"; }).join("");
  $("dl").disabled = checks.some(function (c) { return c.lv === "fail"; });
  var nf = checks.filter(function (c) { return c.lv === "fail"; }).length, nw = checks.filter(function (c) { return c.lv === "warn"; }).length, sum = $("checkSum");
  if (sum) { sum.className = "sum push " + (nf ? "fail" : nw ? "warn" : "ok");
  sum.textContent = nf ? nf + (nf === 1 ? " problem to fix" : " problems to fix") : nw ? nw + (nw === 1 ? " warning" : " warnings") : "All checks passed"; }
  $("fname").textContent = fileName(o) + " | " + CN[o.concept] + " | " + HRFI.FAMILIES[o.family].cat + " | " + (r.blob.size / 1024).toFixed(1) + " KB";
  $("quote").hidden = !o.evidence; $("quote").textContent = o.evidence ? "Evidence: " + o.evidence : "";
}
function select(i) { state.sel = i; Array.prototype.forEach.call($("cards").children, function (el, j) { el.setAttribute("aria-pressed", String(j === i)); }); buildTune(); paintFinal(); }
async function showOptions(opts, note, pick) {
  state.options = opts; state.sel = -1; await drawCards(); var first = 0, i;
  if (pick && opts.indexOf(pick) >= 0) first = opts.indexOf(pick);
  else for (i = 0; i < opts.length; i++) if (!runChecks(opts[i], {}).some(function (c) { return c.lv === "fail"; })) { first = i; break; }
  select(first); $("st").textContent = note || "";
  var ex = state.exact; $("match").hidden = !ex; if (ex) $("match").textContent = "This post already has its image (" + (ex.id ? "post " + ex.id : ex.slug) + "). It is shown first, exactly as created. The others are alternatives.";
}

/* ---------- adjust panel ---------- */
function sel(id, vals, cur) { return '<select id="' + id + '">' + vals.map(function (v) { return "<option" + (v === cur ? " selected" : "") + ">" + esc(v) + "</option>"; }).join("") + "</select>"; }
function buildTune() {
  var o = state.options[state.sel]; if (!o) return; var p = o.params, h = "";
  $("ff").value = o.family; $("fe").value = o.evidence || "";
  if (o.concept === "bigtype") h = '<div><label for="p_main">Main <small>one word or number</small></label><input id="p_main" value="' + esc(p.main) + '"></div><div><label for="p_sub">Line under it</label><input id="p_sub" value="' + esc(p.sub) + '"></div>';
  if (o.concept === "paper") h = '<div><label for="p_kind">Which paper</label>' + sel("p_kind", HRFI.PAPER_KINDS, p.kind) + "</div>";
  if (o.concept === "plan") h = '<div><label for="p_kind">Which floor plan</label>' + sel("p_kind", HRFI.PLAN_KINDS, p.kind) + "</div>";
  if (o.concept === "sign" && p.directory) h = '<div><label for="p_rows">Rows <small>one per line: icon, WORD, r or l. Icons: ' + HRFI.ICONS.join(" ") + '</small></label><textarea id="p_rows">' + esc(p.directory.map(function (r) { return r.join(", "); }).join("\n")) + "</textarea></div>";
  if (o.concept === "sign" && !p.directory) h = '<div class="row"><div><label for="p_word">Word</label><input id="p_word" value="' + esc(p.word) + '"></div><div><label for="p_icon">Icon</label>' + sel("p_icon", HRFI.ICONS, p.icon) + "</div></div>";
  if (o.concept === "grid") h = '<div class="row"><div><label for="p_total">Total</label><input id="p_total" type="number" min="1" max="200" value="' + esc(p.total) + '"></div><div><label for="p_filled">Filled</label><input id="p_filled" type="number" min="0" value="' + esc(gridCount(p)) + '"></div><div><label for="p_cols">Columns</label><input id="p_cols" type="number" min="1" value="' + esc(p.cols) + '"></div><div><label for="p_shape">Shape</label>' + sel("p_shape", HRFI.SHAPES, p.shape) + "</div></div>";
  $("pf").innerHTML = h;
}
var tuneTimer = 0;
function readTune() {
  var o = state.options[state.sel]; if (!o) return; var v = function (id) { return $(id) ? $(id).value : ""; }, p = o.params;
  o.exact = null; o.family = $("ff").value; o.evidence = $("fe").value.trim(); o.drawn = ""; o.why = "adjusted by you";
  if (o.concept === "bigtype") o.params = { main: v("p_main").trim().slice(0, 14), sub: v("p_sub").trim().slice(0, 60) };
  if (o.concept === "paper") o.params = { kind: v("p_kind") };
  if (o.concept === "plan") { o.params = { kind: v("p_kind") }; if (p.flip) o.params.flip = true; }
  if (o.concept === "sign" && p.directory) { var rows = v("p_rows").split("\n").map(function (l) { return l.split(",").map(function (s) { return s.trim(); }); }).filter(function (r) { return r[0] && r[1]; }).slice(0, 6).map(function (r) { return [HRFI.ICONS.indexOf(r[0]) >= 0 ? r[0] : "plus", r[1].toUpperCase().slice(0, 28), r[2] === "l" ? "l" : "r"]; }); if (rows.length >= 2) o.params = { directory: rows }; }
  if (o.concept === "sign" && !p.directory) o.params = { word: (v("p_word").trim().toUpperCase().slice(0, 22)) || p.word, icon: v("p_icon") };
  if (o.concept === "grid") { var total = Math.max(1, Math.min(200, Math.round(+v("p_total")) || 1)); o.params = { total: total, filled: Math.max(0, Math.min(total, Math.round(+v("p_filled")) || 0)), cols: Math.max(1, Math.min(total, Math.round(+v("p_cols")) || 1)), shape: v("p_shape") }; }
  clearTimeout(tuneTimer); tuneTimer = setTimeout(function () { drawCards(); paintFinal(); }, 300);
}

/* ---------- actions ---------- */
var MSG = { not_granted: "Claude is not allowed for this page. The options below do not need it.", sampling_disabled: "Claude is not available for this account. The options below do not need it.", rate_limited: "Claude is busy or your usage limit is reached. Try again later. The options below do not need it.", session_expired: "Sign in to Claude again to have it read the post." };
function setBusy(b, text) { $("go").disabled = b; $("ask").disabled = b; $("stop").hidden = !b; $("st").textContent = text || ""; }
async function make() {
  var title = $("t").value.trim(), content = $("c").value.trim(); if (!title) { $("st").textContent = "Add the post title first."; $("t").focus(); return; }
  state.example = false; $("exTag").hidden = true;
  var a = state.auto; // URL and ID that this page filled in for an earlier post must not pin a new title to that post
  if (a && $("u").value.trim() === a.url && $("pid").value.trim() === String(a.id) && norm(title) !== norm(a.title)) { $("u").value = ""; $("pid").value = ""; state.auto = null; }
  var opts = buildOptions(title, content), ex = state.exact;
  if (ex) { if (!$("u").value.trim()) $("u").value = ex.url; if (!$("pid").value.trim()) $("pid").value = ex.id || ""; if ($("u").value.trim() === ex.url && $("pid").value.trim() === String(ex.id)) state.auto = ex; }
  drawNumbers();
  await showOptions(opts, ex ? "" : (content ? "Options for a new post. Click a number below to draw a real figure from the post." : "Options for a new post. Paste the post text to draw a real figure from it."));
}
async function askClaude() {
  var title = $("t").value.trim(), content = $("c").value.trim();
  if (!title || content.length < 200) { $("st").textContent = "Add the title and paste the post text first, so Claude has something to read."; return; }
  await capsReady; if (!SAMPLE) { $("ask").hidden = true; return; }
  buildOptions(title, content); var t0 = Date.now(), tick = setInterval(function () { $("st").textContent = "Claude is reading the post... " + Math.round((Date.now() - t0) / 1000) + " s"; }, 1000); state.ctl = new AbortController(); setBusy(true, "Asking Claude...");
  try { var data = await SAMPLE.json(buildPrompt(title, content, state.taken), { signal: state.ctl.signal }); clearInterval(tick); setBusy(false); drawNumbers(); await showOptions(mergeClaude(data, title, content), "Claude read the post. Its options are first. Check the picture, then download.");
  } catch (e) { clearInterval(tick); setBusy(false); var code = e && e.code; $("st").textContent = code === "cancelled" ? "Stopped." : (MSG[code] || "Claude's answer could not be used. You can try again. The options below do not need it."); }
}
/* ---------- wiring ---------- */
function fill(selEl, cur) { selEl.innerHTML = Object.keys(CN).map(function (k) { return '<option value="' + k + '"' + (k === cur ? " selected" : "") + ">" + CN[k] + "</option>"; }).join(""); }
var prev = LIB.length > 1 ? [LIB[0].concept, LIB[1].concept] : ["grid", "sign"]; try { var sp = JSON.parse(localStorage.getItem("fim-prev") || "null"); if (Array.isArray(sp) && CN[sp[0]] && CN[sp[1]]) prev = sp; } catch (e) {}
fill($("p1"), prev[0]); fill($("p2"), prev[1]); $("ff").innerHTML = FAMS.map(function (f) { return '<option value="' + esc(f) + '">' + esc(f) + "  (" + esc(HRFI.FAMILIES[f].cat) + ")</option>"; }).join("");
$("titles").innerHTML = LIB.map(function (s) { return '<option value="' + esc(s.title) + '">'; }).join("");
function savePrev() { try { localStorage.setItem("fim-prev", JSON.stringify([$("p1").value, $("p2").value])); } catch (e) {} }
function prevChanged() { savePrev(); if (!state.exact) { state.taken = [$("p1").value, $("p2").value]; state.options = sortOptions(state.options); showOptions(state.options, $("st").textContent); } }
$("p1").addEventListener("change", prevChanged); $("p2").addEventListener("change", prevChanged);
$("go").addEventListener("click", make); $("ask").addEventListener("click", askClaude); $("stop").addEventListener("click", function () { if (state.ctl) state.ctl.abort(); });
$("t").addEventListener("input", function () { if (state.example) { state.example = false; $("exTag").hidden = true; } });
$("t").addEventListener("change", function () { if ($("t").value.trim()) make(); });
$("t").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); make(); } });
$("c").addEventListener("change", drawNumbers);
$("c").addEventListener("keydown", function (e) { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); drawNumbers(); make(); } });
["u", "pid"].forEach(function (id) { $(id).addEventListener("input", function () { clearTimeout(tuneTimer); tuneTimer = setTimeout(paintFinal, 300); }); });
$("cards").addEventListener("click", function (e) { var c = e.target.closest(".card"); if (c) select(+c.getAttribute("data-i")); });
$("tune").addEventListener("input", readTune); $("tune").addEventListener("change", readTune);
$("copyAlt").addEventListener("click", function () { var o = state.options[state.sel]; if (!o) return; var txt = altText(o); navigator.clipboard.writeText(txt).then(function () { $("dst").textContent = "Alt text copied."; }).catch(function () { $("dst").textContent = "Alt text: " + txt; }); });
$("dl").addEventListener("click", async function () {
  var o = state.options[state.sel]; if (!o || !state.blob) return; var name = fileName(o), wasNew = !state.exact;
  try { await saveFile(name, state.blob); var msg = "Saved " + name + ".";
    if (wasNew) { $("p2").value = $("p1").value; $("p1").value = o.concept; savePrev(); msg += " The next new post will avoid " + CN[$("p1").value] + " and " + CN[$("p2").value] + "."; }
    $("dst").textContent = msg;
  } catch (e) { var code = e && e.code; $("dst").textContent = code === "declined" ? "Download cancelled." : code === "rate_limited" ? "A download prompt is already open. Answer it, then try again." : "The download did not go through here. Press and hold or right-click the image and choose Save image."; }
});

/* ---------- saving: inside Claude through its download prompt, otherwise as a normal browser download ---------- */
async function saveFile(name, blob) {
  if (DL) { await DL.save({ filename: name, data: blob }); return; }
  var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 3000);
}

/* ---------- several posts at once: lines written by ChatGPT or an AI coding agent ----------
   URL | Post ID | Post title | Topic | Style | Detail | Evidence      (see PROMPT-for-ChatGPT.md) */
var SQ = function (s) { return norm(s).replace(/ /g, ""); };
var STYLE_BY = { form: "paper", number: "bigtype", grid: "grid", sign: "sign", plan: "plan" };
Object.keys(CN).forEach(function (k) { STYLE_BY[k] = k; STYLE_BY[SQ(CN[k])] = k; });
var TOPIC_BY = {}; FAMS.forEach(function (f) { TOPIC_BY[SQ(f)] = f; });
var CAT_DEFAULT = { "Selection & Implementation": "Selection & Implementation", "Hospital Operations": "Hospital Operations", "Clinical Records & Diagnostics": "EMR / EHR / Records",
  "Pharmacy & Inventory": "Pharmacy & Inventory", "Billing & Claims": "Billing & Claims", "Finance & Reporting": "Finance, HR & Reporting", "Compliance & Security": "Compliance & Security" };
Object.keys(CAT_DEFAULT).forEach(function (c) { if (!TOPIC_BY[SQ(c)]) TOPIC_BY[SQ(c)] = CAT_DEFAULT[c]; });
[["lab", "Lab / LIMS / Pathology"], ["lims", "Lab / LIMS / Pathology"], ["pathology", "Lab / LIMS / Pathology"], ["radiology", "Radiology / RIS"], ["ris", "Radiology / RIS"],
 ["emr", "EMR / EHR / Records"], ["ehr", "EMR / EHR / Records"], ["records", "EMR / EHR / Records"], ["appointments", "Appointments & OPD"], ["opd", "Appointments & OPD"],
 ["pharmacy", "Pharmacy & Inventory"], ["billing", "Billing & Claims"], ["compliance", "Compliance & Security"], ["selection", "Selection & Implementation"],
 ["operations", "Hospital Operations"], ["finance", "Finance, HR & Reporting"], ["hr", "Finance, HR & Reporting"]].forEach(function (a) { TOPIC_BY[a[0]] = a[1]; });
function parseDetail(concept, detail, family) {
  var d = String(detail || "").trim(), t = d.split(/\s+/).filter(Boolean), f = HRFI.FAMILIES[family], parts;
  if (concept === "bigtype") { parts = d.split(/\s+\/\s+/); if (!parts[0]) throw "Big Number needs a word or number, for example: 41% / of clinicians used AI in 2025";
    if (parts[0].length > 12) throw "the big word or number \"" + parts[0] + "\" is longer than 12 characters"; return { main: parts[0], sub: parts.slice(1).join(" / ") }; }
  if (concept === "paper") { var kind = (t[0] || f.paper).toLowerCase(); if (HRFI.PAPER_KINDS.indexOf(kind) < 0) throw "The Form must be one of: " + HRFI.PAPER_KINDS.join(", "); return { kind: kind }; }
  if (concept === "plan") { var pk = (t[0] || f.plan).toLowerCase(); if (HRFI.PLAN_KINDS.indexOf(pk) < 0) throw "Blueprint must be one of: " + HRFI.PLAN_KINDS.join(", ");
    var pp = { kind: pk }; if (/\bflip\b/i.test(d)) pp.flip = true; return pp; }
  if (concept === "sign") {
    if (/[;<>]/.test(d)) { var rows = d.split(";").map(function (r) { return r.trim(); }).filter(Boolean).map(function (r) {
        var w = r.split(/\s+/), icon = (w.shift() || "").toLowerCase(), dir = w[w.length - 1] === "<" ? "l" : w[w.length - 1] === ">" ? "r" : "";
        if (HRFI.ICONS.indexOf(icon) < 0) throw "each directory row starts with an icon (" + HRFI.ICONS.join(" ") + "), not \"" + icon + "\"";
        if (!dir) throw "each directory row ends with > or <, as in: bed RESPECT >"; w.pop(); var word = w.join(" ").toUpperCase();
        if (!word) throw "a directory row has no words"; if (word.length > 22) throw "the directory row \"" + word + "\" is longer than 22 characters"; return [icon, word, dir]; });
      if (rows.length < 2 || rows.length > 5) throw "a directory board needs 2 to 5 rows, separated by ;"; return { directory: rows }; }
    parts = d.split(/\s+\/\s+/); var word2 = (parts[0] || "").toUpperCase(), icon2 = (parts[1] || f.icon).toLowerCase();
    if (!word2) throw "Signboard needs a word, for example: RADIOLOGY / xray"; if (word2.length > 14) throw "the sign word \"" + word2 + "\" is longer than 14 characters";
    if (HRFI.ICONS.indexOf(icon2) < 0) throw "the sign icon must be one of: " + HRFI.ICONS.join(" "); return { word: word2, icon: icon2 }; }
  var total = +t[0], filled = +t[1], cols = +t[2], shape = (t[3] || "square").toLowerCase(), g;
  if (!(total >= 1 && total <= 200 && filled >= 0 && filled <= total && cols >= 1 && cols <= Math.min(25, total) && Math.round(total) === total && Math.round(filled) === filled && Math.round(cols) === cols))
    throw "Unit Grid is: total filled columns shape, for example: 100 60 10 square";
  if (HRFI.SHAPES.indexOf(shape) < 0) throw "the grid shape must be one of: " + HRFI.SHAPES.join(", ");
  g = { total: total, filled: filled, cols: cols, shape: shape };
  t.slice(4).forEach(function (kv) { var m = /^(on|missing|ring)=([\d,]+)$/i.exec(kv); if (!m) throw "unknown grid option \"" + kv + "\" (use on=, missing= or ring= with numbers)";
    var list = m[2].split(",").filter(Boolean).map(Number); g[m[1].toLowerCase() === "on" ? "onlist" : m[1].toLowerCase()] = list; });
  return g;
}
function parseRows(text) {
  var rows = [], errors = [], warnings = [];
  String(text || "").split(/\r?\n/).forEach(function (raw, i) {
    var line = raw.trim(), n = "Line " + (i + 1) + ": "; if (!line || /^```/.test(line) || /^#/.test(line)) return;
    line = line.replace(/^[-*]\s+/, "").replace(/^\d+[.)]\s+/, "").replace(/^\|/, "").replace(/\|$/, "");
    var p = line.split("|").map(function (x) { return x.trim().replace(/^[`"'*]+|[`"'*]+$/g, ""); });
    if (/^post url$/i.test(p[0]) || /^:?-{3,}:?$/.test(p[0])) return;
    if (p.length < 6) { errors.push(n + "needs URL | Post ID | Post title | Topic | Style | Detail | Evidence"); return; }
    var url = p[0], m = /\/([^\/?#]+)\/?(?:[?#].*)?$/.exec(url.replace(/\/+$/, "") + "/"), slug = m ? m[1].toLowerCase().replace(/[^a-z0-9-]+/g, "-") : "";
    var id = p[1].replace(/\D/g, ""), title = p[2].replace(/\s+/g, " "), family = TOPIC_BY[SQ(p[3])], concept = STYLE_BY[SQ(p[4])], evidence = (p.slice(6).join(" | ") || "").trim();
    if (!/^https?:\/\//i.test(url) || !slug) { errors.push(n + "the first field must be the post URL"); return; }
    if (!title) { errors.push(n + "the post title is missing"); return; }
    if (!family) { errors.push(n + "unknown topic \"" + p[3] + "\". Use a blog category or one of: " + FAMS.join("; ")); return; }
    if (!concept) { errors.push(n + "unknown style \"" + p[4] + "\". Use: " + Object.keys(CN).map(function (k) { return CN[k]; }).join(", ")); return; }
    var params; try { params = parseDetail(concept, p[5], family); } catch (e) { errors.push(n + e); return; }
    var o = { family: family, concept: concept, params: params, evidence: evidence };
    var bad = lineChecks(o, title, null).filter(function (c) { return c.lv === "fail"; }); if (bad.length) { errors.push(n + bad.map(function (c) { return c.msg; }).join(" ")); return; }
    if (rows.length && rows[rows.length - 1].concept === concept) warnings.push(n + CN[concept] + " is also on the line before. Two posts side by side on the blog would look alike.");
    rows.push({ line: i + 1, url: url.replace(/[?#].*$/, ""), slug: slug, id: id, title: title, family: family, concept: concept, params: params, evidence: evidence, detail: p[5] });
  });
  return { rows: rows, errors: errors, warnings: warnings };
}
function lineChecks(o, title, fit) { // the same rules as the checks beside the big image, for a line with no pasted post text
  var out = [], add = function (lv, msg) { out.push({ lv: lv, msg: msg }); }, p = o.params, h = hayOf(title + " " + (o.evidence || "")), need = " Put the sentence that states it in the Evidence field, or change the image.";
  if (o.concept === "bigtype") { var miss = (((p.main || "") + " " + (p.sub || "")).match(/\d+(?:\.\d+)?/g) || []).filter(function (n) { return !hasNum(h, n); });
    if (miss.length) add("fail", "The number " + miss.join(", ") + " is not in the post title or the evidence." + need); }
  if (o.concept === "grid") { var on = gridCount(p), pct = on * 100 / p.total;
    if (on < p.total) { if (!((hasNum(h, on) && hasNum(h, p.total)) || hasNum(h, pct) || hasNum(h, 100 - pct) || (hasNum(h, p.total - on) && hasNum(h, p.total)))) add("fail", on + " of " + p.total + " is not in the post title or the evidence." + need); }
    else if (p.total <= 12 && !hasNum(h, p.total)) add("fail", "A full grid of " + p.total + " reads as a count, and " + p.total + " is not in the post title or the evidence." + need); }
  if (o.concept === "sign" && p.directory) { var nh = norm(h), nf = p.directory.map(function (r) { return r[1]; }).filter(function (w) { return nh.indexOf(norm(w)) < 0; });
    if (nf.length) add("fail", "These directory rows are not in the post title or the evidence: " + nf.join(", ") + "."); }
  if (title && norm(wordsOn(o)) === norm(title)) add("fail", "The image repeats the post title. Titles are never drawn.");
  if (fit) { if (o.concept === "bigtype" && fit.subWidth > 1000) add("fail", "The line under the number runs off the image. Shorten it.");
    if (o.concept === "sign" && p.directory && fit.rowWordWidth > 600) add("fail", "A directory word is too long and runs into the arrow.");
    if (o.concept === "bigtype" && fit.mainSize < 150) add("warn", "The big text is long and renders small.");
    if (o.concept === "sign" && !p.directory && fit.wordSize < 50) add("warn", "The sign word is long and renders small."); }
  return out;
}
async function makeOne(row) { // one finished image, exactly as the studio makes it
  var o = { family: row.family, concept: row.concept, params: row.params, evidence: row.evidence }, r = await toWebp(o);
  var bad = lineChecks(o, row.title, r.fit).filter(function (c) { return c.lv === "fail"; }); if (bad.length) throw new Error("line " + row.line + ": " + bad.map(function (c) { return c.msg; }).join(" "));
  var drawn = describe(o);
  return { blob: r.blob, size: r.blob.size, quality: r.q, file: "featured-" + (row.id ? row.id + "-" : "") + row.slug + ".webp",
    alt: drawn.charAt(0).toUpperCase() + drawn.slice(1) + ", " + row.title.split(":")[0], category: HRFI.FAMILIES[row.family].cat, style: CN[row.concept], drawn: drawn,
    library: { id: row.id ? +row.id : null, slug: row.slug, title: row.title, url: row.url, family: row.family, concept: row.concept, params: row.params, drawn: drawn, evidence: row.evidence } };
}
function csvCell(v) { v = String(v === undefined || v === null ? "" : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
var INDEX_HEAD = ["image_file", "post_id", "post_url", "post_title", "topic", "blog_category", "style", "detail", "alt_text", "evidence", "size_kb"];
function indexRow(row, r) { return [r.file, row.id, row.url, row.title, row.family, r.category, r.style, row.detail, r.alt, row.evidence, (r.size / 1024).toFixed(1)]; }
$("bz").addEventListener("click", async function () {
  var res = parseRows($("bt").value), st = $("bst");
  if (res.errors.length) { st.textContent = res.errors.join(" "); st.style.color = "var(--bad)"; return; }
  if (!res.rows.length) { st.textContent = "Paste at least one line first."; st.style.color = ""; return; }
  if (!window.JSZip) { st.textContent = "The zip helper did not load. Keep vendor/jszip.min.js next to index.html."; st.style.color = "var(--bad)"; return; }
  st.style.color = ""; var zip = new window.JSZip(), index = [INDEX_HEAD], libLines = [];
  try {
    for (var i = 0; i < res.rows.length; i++) { var row = res.rows[i]; st.textContent = "Making " + (i + 1) + " of " + res.rows.length + "..."; var r = await makeOne(row);
      zip.file(r.file, r.blob); index.push(indexRow(row, r)); libLines.push(JSON.stringify(r.library)); }
    zip.file("_image-index.csv", "﻿" + index.map(function (x) { return x.map(csvCell).join(","); }).join("\n"));
    zip.file("_library-lines.js", libLines.join(",\n") + ",\n");
    var d = new Date(), name = "healthray-featured-images-" + d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0") + ".zip";
    await saveFile(name, await zip.generateAsync({ type: "blob", compression: "STORE" }));
    st.textContent = "Saved " + name + " with " + res.rows.length + " image" + (res.rows.length === 1 ? "" : "s") + "." + (res.warnings.length ? " Note: " + res.warnings.join(" ") : "");
  } catch (e) { st.textContent = (e && e.message) || "Something went wrong."; st.style.color = "var(--bad)"; }
});
var btTimer = 0; // live count of the pasted lines, so mistakes show before the zip is made
function countLines() { var v = $("bt").value, el = $("bcount"); if (!el) return; if (!v.trim()) { el.textContent = ""; el.className = "lines"; return; }
  var res = parseRows(v), n = res.rows.length, e = res.errors.length;
  el.textContent = n + (n === 1 ? " post ready" : " posts ready") + (e ? ", " + e + (e === 1 ? " line needs a fix" : " lines need a fix") : "");
  el.className = "lines " + (e ? "bad" : "ok"); $("bst").style.color = e ? "var(--bad)" : ""; $("bst").textContent = e ? res.errors.join(" ") : ""; }
$("bt").addEventListener("input", function () { clearTimeout(btTimer); btTimer = setTimeout(countLines, 250); });
// used by make-covers.mjs, the command-line version for AI coding agents
window.FeaturedStudio = { parseRows: parseRows, makeOne: makeOne, indexHead: INDEX_HEAD, indexRow: indexRow, fontsReady: function () { return fontOK(); }, version: "1.0" };

window.__FIM = { state: state, buildOptions: buildOptions, mergeClaude: mergeClaude, runChecks: runChecks, findNumbers: findNumbers, findExact: findExact, similar: similar, make: make, setSample: function (f) { SAMPLE = f; $("ask").hidden = !f; } };
(async function () { try { await Promise.all(FONTS.map(function (f) { return document.fonts.load(f); })); } catch (e) {} $("t").value = EXAMPLE; await showOptions(buildOptions(EXAMPLE, ""), ""); state.example = true; $("exTag").hidden = false; window.__FIM.ready = true; })();
})();
