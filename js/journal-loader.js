/* Optional libraries never block HTML parsing or the public market workspace. */
(function () {
  const flights = new Map();
  const libraries = {
    supabase: ['https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2', 'https://unpkg.com/@supabase/supabase-js@2'],
    XLSX: ['https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js', 'https://unpkg.com/xlsx@0.18.5/dist/xlsx.full.min.js'],
    html2canvas: ['https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js', 'https://unpkg.com/html2canvas@1.4.1/dist/html2canvas.min.js']
  };

  function legacyColor(value) {
    const input = String(value);
    let output = '', cursor = 0;
    while (cursor < input.length) {
      const start = input.toLowerCase().indexOf('color(', cursor);
      if (start < 0) { output += input.slice(cursor); break; }
      output += input.slice(cursor, start);
      let depth = 1, end = start + 6;
      for (; end < input.length && depth > 0; end++) {
        if (input[end] === '(') depth++;
        else if (input[end] === ')') depth--;
      }
      if (depth !== 0) { output += 'rgb(128, 128, 128)'; break; }
      const body = input.slice(start + 6, end - 1).trim();
      const parts = body.split('/');
      const tokens = parts[0].trim().split(/\s+/);
      let replacement = 'rgb(128, 128, 128)';
      if (tokens.length >= 4 && tokens[0].toLowerCase() !== 'from') {
        const rgb = tokens.slice(1, 4).map(token => {
          const n = Number.parseFloat(token);
          if (!Number.isFinite(n)) return 128;
          const normalized = token.endsWith('%') ? n / 100 : n;
          return Math.round(Math.max(0, Math.min(1, normalized)) * 255);
        });
        if (rgb.every(Number.isFinite)) {
          const alphaToken = parts[1]?.trim();
          if (alphaToken) {
            const n = Number.parseFloat(alphaToken);
            const alpha = Number.isFinite(n) ? Math.max(0, Math.min(1, alphaToken.endsWith('%') ? n / 100 : n)) : 1;
            replacement = 'rgba(' + rgb.join(', ') + ', ' + alpha + ')';
          } else replacement = 'rgb(' + rgb.join(', ') + ')';
        }
      }
      output += replacement;
      cursor = end;
    }
    return output;
  }

  function patchHtml2Canvas() {
    if (typeof window.html2canvas !== 'function' || window.html2canvas.__orbitumColorCompat) return;
    const original = window.html2canvas;
    const wrapped = function (element, options = {}) {
      const previousOnclone = options.onclone;
      return original(element, {
        ...options,
        onclone: async (clonedDocument, clonedElement) => {
          if (previousOnclone) await previousOnclone(clonedDocument, clonedElement);
          // html2canvas 1.4.x cannot parse CSS Color 4 color() values. Snapshot
          // computed styles into the clone first, then detach stylesheets so the
          // parser cannot encounter unsupported functions in external CSS rules.
          try {
            const sourceNodes = [element, ...(element.querySelectorAll ? element.querySelectorAll('*') : [])];
            const clonedNodes = [clonedElement, ...(clonedElement?.querySelectorAll ? clonedElement.querySelectorAll('*') : [])];
            const count = Math.min(sourceNodes.length, clonedNodes.length);
            for (let i = 0; i < count; i++) {
              const source = sourceNodes[i], target = clonedNodes[i];
              if (!source || !target || !target.style) continue;
              const view = source.ownerDocument?.defaultView;
              if (!view) continue;
              const computed = view.getComputedStyle(source);
              for (const property of [...target.style]) {
                if (property.startsWith('--')) target.style.removeProperty(property);
              }
              for (let j = 0; j < computed.length; j++) {
                const property = computed.item(j);
                if (!property || property.startsWith('--')) continue;
                const raw = computed.getPropertyValue(property);
                if (!raw) continue;
                try { target.style.setProperty(property, legacyColor(raw)); } catch (_) {}
              }
              for (const attribute of [...target.attributes]) {
                if (/color\(/i.test(attribute.value)) target.setAttribute(attribute.name, legacyColor(attribute.value));
              }
            }
            // Computed inline styles preserve the rendered appearance. Remove
            // author stylesheets (including cross-origin links) from the clone.
            clonedDocument.querySelectorAll('style, link[rel~="stylesheet"]').forEach(node => node.remove());
            clonedDocument.querySelectorAll('[style]').forEach(node => {
              const style = node.getAttribute('style') || '';
              if (/color\(/i.test(style)) node.setAttribute('style', legacyColor(style));
            });
          } catch (error) {
            console.warn('[journal] html2canvas color compatibility fallback:', error);
          }
        }
      });
    };
    wrapped.__orbitumColorCompat = true;
    window.html2canvas = wrapped;
  }

  window.journalLoadLibrary = function (name) {
    if (window[name]) { if (name === 'html2canvas') patchHtml2Canvas(); return Promise.resolve(window[name]); }
    if (flights.has(name)) return flights.get(name);
    const task = (async () => {
      for (const url of libraries[name] || []) {
        try {
          await new Promise((resolve, reject) => {
            const script = document.createElement('script');
            const finish = error => { clearTimeout(timer); script.onload = script.onerror = null; if (error) { script.remove(); reject(error); } else resolve(); };
            const timer = setTimeout(() => finish(new Error('Загрузка модуля заняла слишком много времени')), 4000);
            script.src = url; script.async = true;
            script.onload = () => { if (name === 'html2canvas') patchHtml2Canvas(); finish(window[name] ? null : new Error('Модуль не загрузился')); };
            script.onerror = () => finish(new Error('Источник модуля недоступен'));
            document.head.append(script);
          });
          return window[name];
        } catch (_) { if (window[name]) return window[name]; }
      }
      throw new Error('Не удалось загрузить модуль. Проверьте соединение и повторите попытку.');
    })();
    flights.set(name, task);
    task.catch(() => flights.delete(name));
    return task;
  };
  let demo = new URLSearchParams(location.search).get('demo') === '1';
  try { demo ||= localStorage.getItem('orb_demo_mode') === '1'; } catch (_) {}
  if (!demo) journalLoadLibrary('supabase').catch(() => {});
})();
