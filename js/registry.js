/* Patram — tool registry (metadata only; builders in js/tools/*.js)
   primary:true → oversized primary cards; g:'...' → secondary group; soon:true → disabled */
window.PaperLab = window.PaperLab || { tools: {} };

window.PaperLab.registry = [
  // ----- primary (oversized) -----
  { id: 'merge', k: 'join combine append',    ico: '⊞', t: 'Merge',    d: 'Combine multiple PDFs into one, in your order.', primary: true },
  { id: 'split', k: 'extract pages separate cut',    ico: '⊟', t: 'Split',    d: 'Extract page ranges into separate files.',       primary: true },
  { id: 'compress', k: 'smaller reduce size kb mb email shrink', ico: '⤓', t: 'Compress', d: 'Shrink a PDF to 100 KB, 200 KB, 300 KB, 1 MB or any size you choose.', primary: true },

  // ----- secondary groups -----
  { g: 'Guided' },
  { id: 'guided',  ico: '✦', k: 'help wizard goal outcome email whatsapp share', t: 'Guided mode', d: 'Pick the goal — “fit in an email”, “send safely”, “make it readable” — and Patram runs the right steps in order.' },

  { g: 'Power tools' },
  { id: 'searchable', k: 'ocr scan text recognise hindi telugu', ico: '⌕', t: 'Searchable (OCR)', d: 'Scanned PDFs & photos → searchable PDF. Hindi, Telugu, Tamil, Bengali + 10 more languages.' },
  { id: 'batch', k: 'bulk many folder mass',      ico: '⧉', t: 'Mass Batch',       d: 'Compress, OCR, watermark or merge hundreds of files at once. No limits.' },
  { id: 'compare', k: 'diff changes versions',    ico: '⇋', t: 'Compare PDFs',     d: 'See exactly what changed — words and pixels — between two versions.' },
  { id: 'repair', k: 'fix corrupt broken damaged',     ico: '✚', t: 'Repair PDF',       d: 'Fix files that will not open: broken index, cut-off download, damaged pages. Keeps every page it can read.' },

  { g: 'Pages' },
  { id: 'organize', k: 'reorder delete duplicate pages', ico: '⇅', t: 'Organize',     d: 'Reorder, delete, duplicate & rotate pages visually.' },
  { id: 'rotate', k: 'turn landscape portrait',   ico: '⟳', t: 'Rotate',       d: 'Turn all pages 90 / 180 / 270 degrees.' },
  { id: 'numbers', k: 'page number bates stamp',  ico: '#', t: 'Page numbers', d: 'Add page numbers or Bates-style stamps.' },

  { g: 'Convert' },
  { id: 'img2pdf', k: 'jpg png photo images convert',  ico: '▤', t: 'Images → PDF', d: 'Build a PDF from JPEG / PNG / WebP images.' },
  { id: 'pdf2img', k: 'png jpeg export image',  ico: '▥', t: 'PDF → Images', d: 'Export each page as a PNG or JPEG.' },
  { id: 'scan', k: 'camera scanner photo',    ico: '◫', t: 'Scan to PDF', d: 'Use your camera or photos: finds the page edges, straightens it, cleans it up like a scanner. Optional OCR.' },
  { id: 'office', k: 'word excel powerpoint docx xlsx pptx',   ico: '▦', t: 'PDF → Word, Excel, PPT', d: 'Editable .docx, .xlsx and .pptx with columns, headings, tables and pictures. Optional OCR for scans.' },
  { id: 'books', k: 'epub cbz comic ebook',    ico: '❡', t: 'E-books & comics', d: 'EPUB ⇄ PDF and CBZ ⇄ PDF. Keeps text selectable, adds bookmarks. DRM-free files only.' },

  { g: 'Security' },
  { id: 'secure', k: 'password encrypt unlock protect lock',    ico: '🔒︎', t: 'Protect & unlock', d: 'Add a password (AES-256) with print / copy / edit limits — or remove a password you know. Never cracks passwords.' },

  { g: 'Forms & IDs' },
  { id: 'forms',   ico: '▣', k: 'photo signature kyc passport exam upload kb size 35x45 aadhaar pan', t: 'Form & exam sizes', d: 'Photo, signature and PDF to an exact KB size for exam, KYC and application portals. Passport 35×45 mm too.' },

  { g: 'Productivity' },
  { id: 'smartsplit', ico: '✂', k: 'split bookmarks blank qr separator size every', t: 'Smart split', d: 'Split by bookmarks, blank pages, QR separator sheets, file size or every N pages.' },
  { id: 'rename',     ico: '✎', k: 'name title invoice auto rename zip', t: 'Auto-rename', d: 'Name each PDF from its own text (title, invoice number, date). Get a tidy ZIP.' },
  { id: 'data',       ico: '▦', k: 'invoice csv table gstin pan extract statement', t: 'Extract data', d: 'Invoice and statement fields (number, dates, totals, GSTIN, PAN) and tables → CSV.' },
  { id: 'dupes',      ico: '⧉', k: 'duplicate same identical similar hash', t: 'Find duplicates', d: 'Spot identical files and repeated pages (SHA-256 and look-alike matching). Optionally remove repeats.' },
  { id: 'print',      ico: '⎙', k: 'nup booklet poster tile crop trim margin', t: 'Print layout', d: 'N-up sheets, booklets, poster tiles and margin trim / crop.' },
  { id: 'reader',     ico: '☾', k: 'read dark mode speech tts listen reflow mobile', t: 'Reader', d: 'Dark-mode reading, listen with text-to-speech (Indian voices where installed) and a phone-friendly reflow view.' },

  { g: 'Trust & safety' },
  { id: 'inspect', ico: '✓', k: 'privacy clean metadata javascript hidden accessibility tagged integrity hash sha256 check', t: 'Check & clean', d: 'Before you share: find and remove hidden data. Accessibility check and an integrity report with SHA-256.' },

  { g: 'Mark & inspect' },
  { id: 'watermark', k: 'stamp tracking mark', ico: '※', t: 'Watermark',     d: 'Visible text across every page, or an invisible per-recipient tracking mark — plus a checker to read it back.' },
  { id: 'extract', k: 'text copy',   ico: '¶', t: 'Extract text',  d: 'Pull selectable text out of a PDF.' },
  { id: 'meta', k: 'metadata author title strip',      ico: 'ⓘ', t: 'Metadata',      d: 'View, edit, or strip document metadata.' }
];
