// Use the saved color theme straight away, so the default doesn't flash first.
// This is a file of its own because public/_headers blocks scripts written inside the page.
try { document.documentElement.dataset.theme = localStorage.getItem('my-days-theme') || 'plum' } catch {}
