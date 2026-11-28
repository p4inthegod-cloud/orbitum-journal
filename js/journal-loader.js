/* Optional libraries never block HTML parsing or the public market workspace. */
(function () {
  const flights = new Map();
  const libraries = {
    supabase: ['https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2', 'https://unpkg.com/@supabase/supabase-js@2'],
    XLSX: ['https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js', 'https://unpkg.com/xlsx@0.18.5/dist/xlsx.full.min.js'],
    html2canvas: ['https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js', 'https://unpkg.com/html2canvas@1.4.1/dist/html2canvas.min.js']
  };

  function legacyColor(value) {
    return String(value).replace(/color\\(\\s*([a-z0-9-]+)\\s+([^()]*)\\)/gi, (match, space, channels) => {
      const parts = channels.trim().split(/\\s*\\/\\s*/);
      const values = parts[0].trim().split(/\\s+/);
      if (values.length < 3 || /^(from|var)\\b/i.test(values[0])) return 'rgb(128, 128, 128)';
      const rgb = values.slice(0, 3).map(token => {
        const n = parseFloat(token);
        if (!Number.isFinite(n)) return 128;
        const normalized = token.endsWith('%') ? n / 100 : n;
        return Math.round(Math.max(0, Math.min(1, normalized)) * 255);
      });
      const alphaToken = parts[1]?.trim();
      if (alphaToken) {
        const n = parseFloat(alphaToken);
        const alpha = Number.isFinite(n) ? Math.max(0, Math.min(1, alphaToken.endsWith('%') ? n / 100 : n)) : 1;
        return `rgba(${rgb.join(', ')}, ${alpha})`;
      }
      return `rgb(${rgb.join(', ')})`;
    });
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
          try {
            const sourceNodes = [element, ...(element.querySelectorAll ? element.querySelectorAll('*') : [])];
            const clonedNodes = [clonedElement, ...(clonedElement?.querySelectorAll ? clonedElement.querySelectorAll('*') : [])];
            const count = Math.min(sourceNodes.length, clonedNodes.length);
            for (let i = 0; i < count; i++) {
              const source = sourceNodes[i], target = clonedNodes[i];
              if (!source || !target || !source.style || !target.style) continue;
              const computed = source.ownerDocument.defaultView.getComputedStyle(source);
              for (let j = 0; j < computed.length; j++) {
                const property = computed.item(j);
                const value = computed.getPropertyValue(property);
                if (value && /color\\(/i.test(value)) target.style.setProperty(property, legacyColor(value), 'important');
              }
              for (const attribute of [...target.attributes]) {
                if (/color\\(/i.test(attribute.value)) target.setAttribute(attribute.name, legacyColor(attribute.value));
              }
            }
            // Some chart/SVG renderers keep modern CSS colors in inline SVG attributes.
            clonedDocument.querySelectorAll('style').forEach(style => {
              if (/color\\(/i.test(style.textContent || '')) style.textContent = legacyColor(style.textContent);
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
    if (window[name]) return Promise.resolve(window[name]);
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
